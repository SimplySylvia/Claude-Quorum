#!/usr/bin/env bash
# Sourced by pretool-guards.sh, and by protect-checks.sh, map-guard.sh or run-guard.sh when one runs on its own:
# everything the three guards that watch Edit, Write, NotebookEdit and Bash do before they look at the call. The
# caller sets HERE (its own folder) and BIN first. Not run on its own.
#
# It sources the helpers all three use, reads the hook's stdin JSON into `input`, sets `tool`, `cwd`, `agent` and
# `session` from it, and cds to the call's folder. It exits 0 for a tool none of them watches, and for input it
# can't read, as each guard did for itself.
#
# guard_context   resolves the active task (quorum_git_probe, then task_session, then task_context) and sets
#                 QUORUM_GUARD_CONTEXT, so a second call does nothing. A guard calls it where it needs the task and
#                 not before: protect-checks.sh refuses a report-writing agent's stray Write by string tests alone,
#                 before any lookup, and resolving here would undo that. Under pretool-guards.sh the answer is
#                 shared, so the three guards resolve it once between them instead of once each.
# Bash 3.2 compatible.

# shellcheck source=hooks/shell-words.sh
. "$HERE/shell-words.sh"
# shellcheck source=hooks/task-context.sh
. "$HERE/task-context.sh"
# shellcheck source=libexec/git-probe.sh
. "$HERE/../libexec/git-probe.sh"
# shellcheck source=hooks/report-scope.sh
. "$HERE/report-scope.sh"

input=$(cat 2>/dev/null || true)
tool=$(printf '%s' "$input" | jq -r '.tool_name // empty' 2>/dev/null) || exit 0
case "$tool" in Edit|Write|NotebookEdit|Bash) ;; *) exit 0 ;; esac
cwd=$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null)
if [ -n "$cwd" ] && [ -d "$cwd" ]; then cd "$cwd" 2>/dev/null || exit 0; fi
agent=$(printf '%s' "$input" | jq -r '.agent_type // empty' 2>/dev/null) || agent=''
session=$(printf '%s' "$input" | jq -r '.session_id // empty' 2>/dev/null) || session=''

guard_context() {
  [ -z "${QUORUM_GUARD_CONTEXT:-}" ] || return 0
  quorum_git_probe
  task_session "$input" "$BIN"
  task_context "$BIN"
  QUORUM_GUARD_CONTEXT=1
}
