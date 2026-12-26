#!/usr/bin/env bash
# PostToolUse hook on AskUserQuestion: keep what the person decided, in the active task's record.tsv.
#
# One `decision` row for each question answered: its header, its question and the answer (libexec/task-record.sh). The
# answers are the call's `tool_response.answers`, an object from the question's text to the answer. A question with no
# answer there writes nothing, and neither does a result with `afkTimeoutMs` or `followUp` set: that isn't an answer
# (skills/plan/steps.md, "No answer"). Only the main session's questions count, since only it may ask the person.
#
# Anything else, or any failure, exits 0 without a word: this hook only records, it never blocks. Bash 3.2 compatible.
set -uo pipefail
exec >/dev/null 2>&1

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
# shellcheck source=hooks/task-context.sh
. "$HERE/task-context.sh" || exit 0
# shellcheck source=libexec/git-probe.sh
. "$HERE/../libexec/git-probe.sh" || exit 0
# shellcheck source=libexec/task-record.sh
. "$HERE/../libexec/task-record.sh" || exit 0

command -v jq || exit 0
input=$(cat || true)
# header, question and answer on a line each, with their own newlines as spaces.
rows=$(printf '%s' "$input" | jq -r '
  select(.agent_id == null) | .tool_response as $r | select(($r | type) == "object")
  | select($r.afkTimeoutMs == null and $r.followUp == null)
  | (.tool_input.questions // [])[]
  | . as $q | ($r.answers // {})[$q.question // ""] | select(. != null and . != "")
  | [($q.header // ""), $q.question, (if type == "string" then . else tojson end)]
  | map(gsub("[\\r\\n]+"; " ")) | .[]') || exit 0
[ -n "$rows" ] || exit 0

cwd=$(printf '%s' "$input" | jq -r '.cwd // empty')
cwd=${cwd//\\//}  # on Windows a path has backslashes
if [ -n "$cwd" ] && [ -d "$cwd" ]; then cd "$cwd" || exit 0; fi
quorum_git_probe
task_session "$input" "$BIN"
task_context "$BIN"
[ -n "$TASK_SLUG" ] && [ -d "$TASK_ROOT/.tasks/$TASK_SLUG" ] || exit 0
while IFS= read -r header && IFS= read -r question && IFS= read -r answer; do
  task_record "$TASK_ROOT/.tasks/$TASK_SLUG" decision "${header%$'\r'}" "${question%$'\r'}" "${answer%$'\r'}"
done <<EOF_ROWS
$rows
EOF_ROWS
exit 0
