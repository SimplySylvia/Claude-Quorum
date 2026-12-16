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
#
# verify_key prints the key, or returns 1 when there is none. Every failure here only turns the skip off:
# nothing is opened that isn't a readable regular file, and no object is written. Bash 3.2 compatible.

# shellcheck disable=SC2154  # KTREE, VERIFY, timeout_s, keyf and kgit come from the caller, as the header says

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
  printf 'KTREE %s\ntimeout %s\nversion %s\n' "$KTREE" "$timeout_s" "$t" >>"$keyf" || return 1
  t=$(kgit hash-object --stdin <"$keyf" 2>/dev/null) && [ -n "$t" ] || return 1
  printf '%s\n' "$t"
}
