#!/usr/bin/env bash
# PostToolUse hook on Bash: record the task's pull request.
#
# When a Bash call runs `gh pr create` and its output names a pull request URL, save that URL as the active task's
# `pr` in state.md, so the dashboard and later commands know the PR exists. The task is the one
# quorum-active-task resolves for the input's session_id: its feat/ or fix/ branch, then this session's pointer, or
# .tasks/.active when there is no session id or that session has no pointer under `quorum-active-task --root`.
# Anything else, or any failure, exits 0 without a word: this hook only records, it never blocks.
# Bash 3.2 compatible.
set -uo pipefail

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
# shellcheck source=hooks/task-context.sh
. "$HERE/task-context.sh"
# shellcheck source=libexec/git-probe.sh
. "$HERE/../libexec/git-probe.sh"

input=$(cat 2>/dev/null || true)
command=$(printf '%s' "$input" | jq -r '.tool_input.command // empty' 2>/dev/null) || exit 0
printf '%s' "$command" | grep -Eq '(^|[^[:alnum:]_-])gh[[:space:]]+pr[[:space:]]+create([[:space:]]|$)' || exit 0

# Bash's tool_response is an object with stdout and stderr; take any string in it, so a version that sends text works too.
output=$(printf '%s' "$input" | jq -r '.tool_response | if type == "object" then [.stdout, .stderr] | map(strings) | join("\n") else tostring end' 2>/dev/null) || exit 0
url=$(printf '%s' "$output" | grep -Eo 'https?://[^[:space:]"]+/pull/[0-9]+' | head -n 1)
[ -n "$url" ] || exit 0

# The task of the directory the command ran in: a task's worktree resolves to that task.
cwd=$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null)
if [ -n "$cwd" ] && [ -d "$cwd" ]; then cd "$cwd" 2>/dev/null || exit 0; fi
quorum_git_probe
task_session "$input" "$BIN"
task=$("$BIN/quorum-active-task" 2>/dev/null) || exit 0
"$BIN/quorum-state" --task "$task" set pr "$url" >/dev/null 2>&1 || true
exit 0
