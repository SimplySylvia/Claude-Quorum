#!/usr/bin/env bash
# Stop and SubagentStop hook: block "done" until the repo's fast checks pass.
#
# 1. Exit 0 if stop_hook_enabled is off, the repo has no .claude/hooks/verify-completion.sh, there is no active
#    task, or the task's status isn't BUILDING, IN_REVIEW, or ESCALATED. Also exit 0 for the main session (Stop)
#    while the task has pending_findings: those failures are already queued for the builder, and its
#    SubagentStop check still has to pass.
#    While /quorum:review --fix runs its builder, .tasks/.review-fix-active names the review and the session that
#    wrote it: the builder's SubagentStop is checked against that review's state instead of the active task's. A
#    marker from another session, or naming a review that isn't FIXING, is left over from an interrupted --fix: it's
#    ignored, and the active task is checked as usual.
#    The task is the one the session's directory (the input's cwd) resolves: in a task's git worktree, that
#    worktree's. Its checks run in the task's worktree when it has one, with that worktree's verify-completion.sh.
# 2. Skip: compute a key for the tree the checks run in (the repo two levels above the verify script chosen) from
#    HEAD, the unstaged and staged diffs, the untracked files outside .tasks/ (contents and executable bits, a link
#    by its target text, anything else by type only, never opened), the verify script's path and content, that
#    tree's path, verify_timeout_s and the plugin version. When it equals .tasks/<task>/verify-pass, exit 0 with no
#    output and don't run the checks. Ignored files and tool versions aren't in the key. An unborn HEAD, a git
#    error, a dirty or moved submodule, an untracked nested repo, an unreadable untracked file, or an untracked name
#    with a newline or a leading quote gives no key, which only turns the skip off. There's no maximum age.
# 3. Run verify-completion.sh in its own process group with a timeout (verify_timeout_s, t, default 300). A run that
#    times out has its whole group ended (TERM, then KILL), children and grandchildren too. Unless the task is
#    ESCALATED, a timeout is retried once with r = min(2t, H - 60 - E) seconds, where H is the timeout of this
#    event's stop-verify.sh entry in hooks.json (1800 when unreadable) and E the seconds the hook has run; when
#    r <= t there's no room, and the retry is skipped. After a pass (first run or retry) whose key is the same
#    before and after the run, write the key, which holds t, never r, to the stamp atomically; otherwise, and on any
#    block, delete it. A TERM, HUP or INT to the hook ends the run's group and the watchdog before it exits.
# 4. The last run's kind: a timeout (the watchdog stopped it), killed (status 137, KILL, or 143, TERM: a script's
#    own exit 137 or 143 reads the same), or failed (any other non-zero status). A failed run counts in
#    stop_blocks, a timeout or a killed run in stop_timeouts; neither resets the other. Exit 2 with the kind's
#    reason and the last run's output, so Claude keeps working.
# 5. Loop guard: when stop_blocks or stop_timeouts reaches stop_block_limit (default 3), let the stop through, save
#    the status in escalated_from, set ESCALATED, record escalated_cause (the kind of the run this stop counted),
#    log a line naming the cause, the count, stop_block_limit and verify_timeout_s, and warn the user, naming the
#    cause. A broken environment can't trap a session. A task already ESCALATED when the hook started gets no retry,
#    and every run that doesn't pass lets the stop through, with a warning that says the task is already ESCALATED and
#    names the stored cause, and no new log line.
# 6. On success (a pass or a skip), reset stop_blocks and stop_timeouts where they aren't 0, clear escalated_cause
#    when it's set, and restore the status from escalated_from.
# Bash 3.2 compatible.
set -uo pipefail

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
# shellcheck source=hooks/task-context.sh
. "$HERE/task-context.sh"
# shellcheck source=libexec/git-probe.sh
. "$HERE/../libexec/git-probe.sh"

input=$(cat 2>/dev/null || true)
event=$(printf '%s' "$input" | jq -r '.hook_event_name // "Stop"' 2>/dev/null || echo Stop)

case "$(printf '%s' "${CLAUDE_PLUGIN_OPTION_STOP_HOOK_ENABLED:-true}" | tr '[:upper:]' '[:lower:]')" in
  false|0|no|off) exit 0 ;;
esac

cwd=$(printf '%s' "$input" | jq -r '.cwd // ""' 2>/dev/null || true)
if [ -n "$cwd" ] && [ -d "$cwd" ]; then cd "$cwd" || exit 0; fi
orig=${CLAUDE_PROJECT_DIR:-}
quorum_git_probe
task_session "$input" "$BIN"
task_context "$BIN"
ROOT=${TASK_ROOT:-${CLAUDE_PROJECT_DIR:-$(pwd)}}
CODE=${TASK_CODE:-$ROOT}
export CLAUDE_PROJECT_DIR="$ROOT"
# quorum-state gets the root it would resolve under this export: the same ROOT.
TASK_ROOT=$ROOT
[ -f "$ROOT/.claude/hooks/verify-completion.sh" ] || [ -f "$CODE/.claude/hooks/verify-completion.sh" ] || exit 0

task=""
FIX_MARKER="$ROOT/.tasks/.review-fix-active"
if [ "$event" = SubagentStop ] && [ -f "$FIX_MARKER" ]; then
  task=$(sed -n 1p "$FIX_MARKER" | tr -d '[:space:]')
  writer=$(sed -n 2p "$FIX_MARKER" | tr -d '[:space:]')
  session=$(printf '%s' "$input" | jq -r '.session_id // ""' 2>/dev/null || true)
  if [ -z "$task" ] || [ ! -f "$ROOT/.tasks/$task/state.md" ]; then task=""
  elif [ -n "$writer" ] && [ -n "$session" ] && [ "$writer" != "$session" ]; then task=""
  elif [ "$(task_state "$task" get status 2>/dev/null)" != FIXING ]; then task=""
  fi
fi
if [ -z "$task" ]; then
  # When CLAUDE_PROJECT_DIR already was the root, the export changed nothing, so the slug read above still holds.
  if [ -n "$orig" ] && [ "$orig" = "$ROOT" ]; then task=$TASK_SLUG
  else task=$("$BIN/quorum-active-task" 2>/dev/null) || exit 0
  fi
  [ -n "$task" ] || exit 0
fi
state() { task_state "$task" "$@"; }
status=$(state get status 2>/dev/null) || exit 0
case "$status" in BUILDING|IN_REVIEW|ESCALATED|FIXING) ;; *) exit 0 ;; esac
if [ "$event" = Stop ] && [ -n "$(state get pending_findings 2>/dev/null)" ]; then exit 0; fi
worktree=$(state get worktree 2>/dev/null || true)
if [ -n "$worktree" ] && [ -d "$worktree" ]; then CODE=$worktree; fi
VERIFY="$CODE/.claude/hooks/verify-completion.sh"
[ -f "$VERIFY" ] || VERIFY="$ROOT/.claude/hooks/verify-completion.sh"

# opt_int VALUE: print VALUE as a decimal whole number, or fail. Takes digits, optionally then "." and zeros.
# No input ever reaches $(( )), so 08 is 8 and no text is evaluated.
opt_int() {
  local v=$1
  case $v in *.*) case ${v#*.} in ''|*[!0]*) return 1 ;; esac; v=${v%%.*} ;; esac
  case $v in ''|*[!0-9]*) return 1 ;; esac
  v=${v#"${v%%[!0]*}"}               # drop leading zeros
  [ ${#v} -le 6 ] || v=999999        # past every clamp, with no overflow
  printf '%s\n' "${v:-0}"
}
limit=$(opt_int "${CLAUDE_PLUGIN_OPTION_STOP_BLOCK_LIMIT:-}") || limit=3
if [ "$limit" -lt 1 ]; then limit=1; elif [ "$limit" -gt 10 ]; then limit=10; fi
timeout_s=$(opt_int "${CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S:-}") || timeout_s=300
if [ "$timeout_s" -eq 0 ]; then timeout_s=300; elif [ "$timeout_s" -gt 1700 ]; then timeout_s=1700; fi

out=$(mktemp); marker="$out.timeout"; keyf="$out.key"
# live: the process group of a run still going; watchdog: its watchdog's pid. Both empty while no run is going.
live='' watchdog=''
# stop_run: end the run and the watchdog the hook would leave behind when it's signalled mid-run.
# shellcheck disable=SC2329  # called from the EXIT trap
stop_run() {
  if [ -n "${live:-}" ]; then kill -TERM -- "-$live" 2>/dev/null; kill -KILL -- "-$live" 2>/dev/null; fi
  if [ -n "${watchdog:-}" ]; then kill "$watchdog" 2>/dev/null; fi
}
trap 'stop_run; rm -f "$out" "$marker" "$keyf" "$keyf.paths" "$keyf.diff" "$keyf.others"' EXIT
# Each signal goes through exit, so the EXIT trap runs on every bash, and the hook exits 128 plus its number.
trap 'exit 143' TERM
trap 'exit 129' HUP
trap 'exit 130' INT

KTREE=${VERIFY%/.claude/hooks/verify-completion.sh}
STAMP="$ROOT/.tasks/$task/verify-pass"
NL='
'
kgit() { GIT_OPTIONAL_LOCKS=0 quorum_git_via "$BIN/quorum-git" -C "$KTREE" "$@"; }

# stop_key: print the key of the tree the checks run in, or return 1 when there is none. Every failure here only
# turns the skip off: nothing is opened that isn't a readable regular file, and no object is written.
stop_key() {
  local h p t x n
  case "$KTREE$VERIFY" in *"$NL"*) return 1 ;; esac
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
      *"$NL"*|'"'*) return 1 ;;   # hash-object --stdin-paths would read a leading quote as C-quoting
      */) return 1 ;;             # an untracked nested repository, whose contents git doesn't list
    esac
    if [ -L "$KTREE/$p" ]; then
      t=$(readlink "$KTREE/$p" && printf x) || return 1
      t=${t%x}; t=${t%"$NL"}
      case "$t" in *"$NL"*) return 1 ;; esac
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
  t=$(jq -r .version < "$HERE/../.claude-plugin/plugin.json" 2>/dev/null) || return 1
  printf 'KTREE %s\ntimeout %s\nversion %s\n' "$KTREE" "$timeout_s" "$t" >>"$keyf" || return 1
  t=$(kgit hash-object --stdin <"$keyf" 2>/dev/null) && [ -n "$t" ] || return 1
  printf '%s\n' "$t"
}

# A pass and a skip share this success path.
passed() {
  [ "$(state get stop_blocks)" = "0" ] || state set stop_blocks 0
  case "$(state get stop_timeouts)" in ''|0) ;; *) state set stop_timeouts 0 ;; esac
  [ -z "$(state get escalated_cause)" ] || state clear escalated_cause
  if [ "$status" = ESCALATED ]; then
    prev=$(state get escalated_from)
    state set status "${prev:-IN_REVIEW}"
    state clear escalated_from
  fi
  exit 0
}

before=$(stop_key 2>/dev/null) || before=""
if [ -n "$before" ] && [ -f "$STAMP" ] && [ "$(head -n 1 "$STAMP" 2>/dev/null)" = "$before" ]; then passed; fi

# run_checks LIMIT: run verify-completion.sh into $out in its own process group, with a LIMIT-second watchdog
# (macOS has no `timeout` command). Sets rc, and timed=yes when the watchdog stopped it. A timed-out run's whole
# group is ended: TERM from the watchdog, then KILL once the script is gone, for what ignored the TERM.
run_checks() {
  rm -f "$marker"
  set -m; bash "$VERIFY" </dev/null >"$out" 2>&1 & pid=$!; set +m; live=$pid
  # The watchdog's output goes nowhere, so its sleep can't hold the hook's stdout open after the checks finish.
  (
    trap 'kill "$nap" 2>/dev/null; exit 0' TERM
    sleep "$1" & nap=$!
    wait "$nap"
    if kill -0 "$pid" 2>/dev/null; then : >"$marker"; kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null; fi
  ) >/dev/null 2>&1 &
  watchdog=$!
  wait "$pid" 2>/dev/null; rc=$?
  kill "$watchdog" 2>/dev/null; wait "$watchdog" 2>/dev/null; watchdog=
  timed=no
  if [ -e "$marker" ]; then timed=yes; kill -KILL -- "-$pid" 2>/dev/null; fi
  live=
}

# hook_limit: print H, the timeout of this event's stop-verify.sh entry in the plugin's hooks.json, else 1800.
hook_limit() {
  local h
  # On stdin, as the plugin.json read above, for a path with a ' under Git Bash.
  h=$(jq -r --arg e "$event" '[.hooks[$e][]?.hooks[]? | select((.command // "") | endswith("/hooks/stop-verify.sh")) | .timeout][0] // empty' \
    2>/dev/null < "$HERE/hooks.json") && h=$(opt_int "$h") && [ "$h" -gt 0 ] || h=1800
  printf '%s\n' "$h"
}

# pass_run: the success path of a run that passed. The stamp gets the key from before the first run, which holds
# verify_timeout_s, never a retry's limit.
pass_run() {
  after=""; [ -z "$before" ] || after=$(stop_key 2>/dev/null) || after=""
  # Stamp-write errors are ignored: the next stop just runs the checks again.
  if [ -n "$before" ] && [ "$before" = "$after" ]; then
    tmp=$(mktemp "$STAMP.XXXXXX" 2>/dev/null) || tmp=""
    if [ -z "$tmp" ] || ! { printf '%s\n' "$after" >"$tmp" && mv -f "$tmp" "$STAMP"; } 2>/dev/null; then
      rm -f "$tmp" "$STAMP" 2>/dev/null
    fi
  else
    rm -f "$STAMP" 2>/dev/null
  fi
  passed
}

retry=no H=0 r=0
run_checks "$timeout_s"
if [ "$rc" -eq 0 ] && [ "$timed" = no ]; then pass_run; fi
if [ "$timed" = yes ] && [ "$status" != ESCALATED ]; then
  H=$(hook_limit)
  r=$(( 2 * timeout_s )); room=$(( H - 60 - SECONDS ))
  if [ "$room" -lt "$r" ]; then r=$room; fi
  if [ "$r" -le "$timeout_s" ]; then retry=skipped
  else
    retry=ran
    run_checks "$r"
    if [ "$rc" -eq 0 ] && [ "$timed" = no ]; then pass_run; fi
  fi
fi

# The last run's kind, and the counter it adds to.
sig=""
if [ "$timed" = yes ]; then kind=timeout
else
  case $rc in 137) kind=killed sig=KILL ;; 143) kind=killed sig=TERM ;; *) kind=failed ;; esac
fi
rm -f "$STAMP" 2>/dev/null
if [ "$kind" = failed ]; then n=$(state incr stop_blocks); other=$(state get stop_timeouts 2>/dev/null)
else n=$(state incr stop_timeouts); other=$(state get stop_blocks 2>/dev/null)
fi
n=${n:-0}

escalate=no already=no
if [ "$status" = ESCALATED ]; then
  # Already escalated: the message names the stored cause (empty reads failed, a task escalated before the key
  # existed) and that cause's counter. The cause and the log stay as they are.
  escalate=yes already=yes
  cause=$(state get escalated_cause 2>/dev/null)
  case $cause in
    timeout|killed) count=$(state get stop_timeouts 2>/dev/null) ;;
    *) cause=failed; count=$(state get stop_blocks 2>/dev/null) ;;
  esac
  count=${count:-0}
elif [ "$n" -ge "$limit" ] 2>/dev/null || [ "${other:-0}" -ge "$limit" ] 2>/dev/null; then
  # The cause is the kind of the run this stop counted, whichever counter reached the limit.
  escalate=yes cause=$kind count=$n
  state set escalated_from "$status"
  state set status ESCALATED
  state set escalated_cause "$kind"
  case $kind in timeout) words='repeated timeouts' ;; killed) words='killed runs' ;; *) words='failed checks' ;; esac
  state log "Stop hook: ESCALATED after $words, $n in a row (stop_block_limit $limit, verify_timeout_s ${timeout_s}s)." || true
fi
if [ "$escalate" = yes ]; then
  prev=$(state get escalated_from)
  case $cause in
    timeout) what="verify-completion.sh timed out $count times in a row" ;;
    killed) what="the system ended verify-completion.sh $count times in a row" ;;
    *) what="verification checks have failed $count times in a row" ;;
  esac
  if [ "$already" = yes ]; then
    # The count is the stored cause's counter now, not the one that reached the limit, so it isn't the reason.
    msg="Quorum: task '$task' is already ESCALATED, so the Stop hook is letting this stop through. So far $what."
  else
    msg="Quorum: $what (stop_block_limit $limit), so the Stop hook is letting this stop through and has marked task '$task' ESCALATED."
  fi
  case $cause in
    timeout|killed)
      if [ "$cause" = timeout ]; then msg="$msg A timeout is not a failed check."; else msg="$msg A run can be killed for low memory."; fi
      msg="$msg Raise verify_timeout_s in the plugin options (now $timeout_s, 1700 at most). If the new value isn't picked up, start a new session. The next passing run restores status $prev." ;;
    *)
      msg="$msg Find the cause before changing more code (the quorum:debugging skill: reproduce, read the whole error, check what changed), then fix the environment or the failing checks; the next passing run restores status $prev." ;;
  esac
  jq -n --arg m "$msg" '{systemMessage: $m}'
  exit 0
fi

{
  case $kind in
    timeout)
      echo "BLOCKED: The project's verification checks timed out. A timeout is not a failed check."
      if [ "$retry" = ran ]; then
        echo "verify-completion.sh timed out after ${timeout_s}s (verify_timeout_s), and the retry timed out after ${r}s."
      else
        echo "verify-completion.sh timed out after ${timeout_s}s (verify_timeout_s). The retry was skipped: the hook's own limit (${H}s) leaves no room for a longer run."
      fi
      echo "If the checks are slow on this machine, the user can raise verify_timeout_s (1700 at most)."
      echo "Don't change code or checks for a timeout unless your latest change could make a check hang."
      ;;
    killed)
      echo "BLOCKED: The system ended verify-completion.sh (status $rc, signal $sig) before it finished. This is not a failed check."
      echo "A run can be killed for low memory."
      ;;
    *)
      echo "BLOCKED: Project verification checks failed. Fix all failing tests, typechecks, and linters and output the passing proof before finishing."
      echo "Find the root cause first (the quorum:debugging skill): reproduce the failure, read the whole error, and check what changed. Don't weaken a check to make it pass."
      ;;
  esac
  if [ "$kind" = failed ]; then when="After fixing"; else when="Once the checks pass"; fi
  echo "$when, if your prompt ended with a Report file: line, Write your whole report (what you changed, your commits, and the passing check output) to that file again, then hand back one line as before. Otherwise restate your full report: your next reply replaces your previous one."
  if [ "$kind" = failed ]; then
    echo "Failure $n of $limit in a row for task '$task'. Last 50 lines of the run's output (.claude/hooks/verify-completion.sh):"
  else
    echo "Timeout $n of $limit in a row for task '$task'. Last 50 lines of the run's output (.claude/hooks/verify-completion.sh):"
  fi
  tail -n 50 "$out"
} >&2
exit 2
