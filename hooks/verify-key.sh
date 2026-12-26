#!/usr/bin/env bash
# Sourced helper: the key that says whether verify-completion.sh has already passed on exactly this tree.
#
# hooks/stop-verify.sh writes the key to .tasks/<task>/verify-pass after a pass, and skips the checks when the
# key still matches. bin/quorum-verify-stamp reads the same key, so a stage that has just watched a builder's
# SubagentStop make the checks pass can tell that re-running them would prove nothing new.
#
# The caller sets, before calling verify_key:
#   KTREE      the tree the checks run in (the repo two levels above the verify script)
#   VERIFY     the path of the verify-completion.sh that runs
#   timeout_s  the timeout the checks run under, which is part of the key
#   keyf       a writable temporary path; verify_key also writes "$keyf.paths", ".diff" and ".others"
#   kgit       a function running git in KTREE
#   kscope     the scope the checks run at: changed or full (QUORUM_CHECK_SCOPE), part of the key, so a pass of the
#              changed scope never stands for a full run
#   kbase      the commit a changed run compares against (QUORUM_CHECK_BASE), empty for full; part of the key
#
# verify_key prints the key, or returns 1 when there is none. Every failure here only turns the skip off:
# nothing is opened that isn't a readable regular file, and no object is written. Bash 3.2 compatible.

# shellcheck disable=SC2154  # KTREE, VERIFY, timeout_s, keyf, kgit, kscope and kbase come from the caller

case ${BASH_SOURCE[0]} in
  */*) QUORUM_VERIFY_KEY_ROOT=$(cd "${BASH_SOURCE[0]%/*}/.." && pwd) ;;
  *) QUORUM_VERIFY_KEY_ROOT=$(cd .. && pwd) ;;
esac

verify_key() {
  local h p t x n nl
  nl='
'
  case "$KTREE$VERIFY" in *"$nl"*) return 1 ;; esac
  : >"$keyf" && : >"$keyf.paths" || return 1
  h=$(kgit rev-parse --verify -q HEAD 2>/dev/null) && [ -n "$h" ] || return 1
  printf 'HEAD %s\n' "$h" >>"$keyf"
  for x in '' --cached; do
    # shellcheck disable=SC2086  # $x is empty or one flag
    kgit diff $x --binary --no-color --no-ext-diff --no-textconv --ignore-submodules=none HEAD -- . ':(exclude).tasks' \
      >"$keyf.diff" 2>/dev/null || return 1
    # A submodule shows as its commit line, which doesn't change with further edits inside it.
    if grep -q '^[-+]Subproject commit ' "$keyf.diff"; then return 1; fi
    n=$(wc -c <"$keyf.diff" | tr -d ' ')
    printf 'DIFF%s %s\n' "$x" "$n" >>"$keyf" && cat "$keyf.diff" >>"$keyf" || return 1
  done
  kgit ls-files -z --others --exclude-standard -- . ':(exclude).tasks' >"$keyf.others" 2>/dev/null || return 1
  # Each path is relative to KTREE, so every test is on "$KTREE/$p", never on the session's directory.
  while IFS= read -r -d '' p; do
    case "$p" in
      *"$nl"*|'"'*) return 1 ;;   # hash-object --stdin-paths would read a leading quote as C-quoting
      */) return 1 ;;             # an untracked nested repository, whose contents git doesn't list
    esac
    if [ -L "$KTREE/$p" ]; then
      t=$(readlink "$KTREE/$p" && printf x) || return 1
      t=${t%x}; t=${t%"$nl"}
      case "$t" in *"$nl"*) return 1 ;; esac
      printf 'L %s %s\n' "$p" "$t"
    elif [ -f "$KTREE/$p" ]; then
      [ -r "$KTREE/$p" ] || return 1
      x=-; [ -x "$KTREE/$p" ] && x=x
      printf 'F %s %s\n' "$p" "$x"
      printf '%s\n' "$p" >>"$keyf.paths"
    else
      t=other
      if [ -d "$KTREE/$p" ]; then t=dir; elif [ -p "$KTREE/$p" ]; then t=fifo; elif [ -S "$KTREE/$p" ]; then t=socket; fi
      printf 'T %s %s\n' "$p" "$t"
    fi
  done <"$keyf.others" >>"$keyf" || return 1
  printf 'VERIFY %s\n' "$VERIFY" >>"$keyf"
  printf '%s\n' "$VERIFY" >>"$keyf.paths"
  kgit hash-object --no-filters --stdin-paths <"$keyf.paths" >>"$keyf" 2>/dev/null || return 1
  # On stdin: under Git Bash a path holding a ' (a user folder's, say) reaches jq.exe unconverted.
  t=$(jq -r .version < "$QUORUM_VERIFY_KEY_ROOT/.claude-plugin/plugin.json" 2>/dev/null) || return 1
  printf 'KTREE %s\ntimeout %s\nversion %s\nscope %s %s\n' "$KTREE" "$timeout_s" "$t" "${kscope:-full}" "${kbase:-}" \
    >>"$keyf" || return 1
  t=$(kgit hash-object --stdin <"$keyf" 2>/dev/null) && [ -n "$t" ] || return 1
  printf '%s\n' "$t"
}

# check_scope SCOPE BASE: set kscope and kbase from a scope asked for (changed or full) and the task's base commit.
# changed needs a base: without one it is full, since there is nothing to compare against. It also needs a script that
# names a QUORUM_CHECK_ variable outside a comment line: any other runs everything at both scopes, so it is run, and stamped, as the full run it
# is, and the final proof can use that pass. The caller has set VERIFY.
check_scope() {
  kscope=full; kbase=""
  if [ "$1" = changed ] && [ -n "$2" ] && grep -v '^[[:space:]]*#' "$VERIFY" 2>/dev/null | grep QUORUM_CHECK_ >/dev/null; then kscope=changed; kbase=$2; fi
}

# own_process: true in the script's own process, false in a subshell it forked. A child just forked still has its
# parent's traps, so a watchdog that is ended at once can run the caller's EXIT trap; that trap asks this first, or it
# would delete the run's output before the caller reads it. $$ is the script's pid in a subshell too, and bash 3.2
# has no BASHPID, so a sh that replaces the command substitution names its parent.
own_process() { [ "$(exec sh -c 'echo "$PPID"')" = "$$" ]; }

# watchdog_nap LIMIT: a watchdog's wait, run only in its own subshell. Sleeps LIMIT seconds; a TERM (the caller
# ending the watchdog because its run finished) ends the sleep too and exits the subshell 0, so no sleep is left behind.
# One copy, for verify_run and the Stop hook's run_checks.
watchdog_nap() {
  # $! is the caller's last job until the sleep starts, and the sleep from then on, with no moment in between where a
  # TERM would leave the sleep running. KILL, because a sleep just forked can lose a TERM.
  local before=$!
  trap '[ "$!" = "$before" ] || kill -KILL "$!" 2>/dev/null; exit 0' TERM
  sleep "$1" &
  wait "$!"
}

# verify_run OUT: run VERIFY with QUORUM_CHECK_SCOPE=kscope and QUORUM_CHECK_BASE=kbase in its environment, its
# output to OUT, under timeout_s with a watchdog (macOS has no `timeout` command). Returns the script's exit code,
# or 124 when the watchdog stopped it (and then OUT.timeout exists).
verify_run() {
  local out=$1 pid watchdog rc
  rm -f "$out.timeout"
  QUORUM_CHECK_SCOPE=${kscope:-full} QUORUM_CHECK_BASE=${kbase:-} bash "$VERIFY" >"$out" 2>&1 &
  pid=$!
  # The watchdog's output goes nowhere, so its sleep can't hold the caller's stdout open after the checks finish.
  (
    watchdog_nap "$timeout_s"
    if kill -0 "$pid" 2>/dev/null; then
      : >"$out.timeout"; pkill -TERM -P "$pid" 2>/dev/null; kill -TERM "$pid" 2>/dev/null
    fi
  ) >/dev/null 2>&1 &
  watchdog=$!
  wait "$pid"; rc=$?
  kill "$watchdog" 2>/dev/null; wait "$watchdog" 2>/dev/null
  if [ -e "$out.timeout" ]; then return 124; fi
  return "$rc"
}

# verify_stamp STAMP BEFORE: after a pass, write the key to STAMP atomically when the tree's key is the same as
# BEFORE, the key from before the run; otherwise delete STAMP. Write errors only delete it.
verify_stamp() {
  local after="" tmp
  [ -z "$2" ] || after=$(verify_key 2>/dev/null) || after=""
  if [ -n "$2" ] && [ "$2" = "$after" ]; then
    tmp=$(mktemp "$1.XXXXXX" 2>/dev/null) || tmp=""
    if [ -z "$tmp" ] || ! { printf '%s\n' "$after" >"$tmp" && mv -f "$tmp" "$1"; } 2>/dev/null; then
      rm -f "$tmp" "$1" 2>/dev/null
    fi
  else
    rm -f "$1" 2>/dev/null
  fi
  return 0
}
