#!/usr/bin/env bash
# SubagentStop hook: record what the stopping agent spent, in the active task's usage.tsv.
#
# One row is appended to .tasks/<slug>/usage.tsv for each subagent run that made at least one request:
#
#   AGENT<TAB>STARTED<TAB>ENDED<TAB>MODELS<TAB>REQUESTS<TAB>INPUT<TAB>CACHE_WRITE<TAB>CACHE_READ<TAB>OUTPUT
#
# the file opening with the line `# quorum-usage 1`. AGENT is the input's `agent_type`; STARTED and ENDED are
# ISO-8601 UTC, as the transcript wrote them; the rest come from usage-scan.sh, which totals the input's
# `agent_transcript_path` (see there for how a response split across several lines is counted once). Durations are
# left to the reader: `quorum-usage` does the date arithmetic in one place, so this hook needs no `date` at all.
#
# Only counts are recorded. No part of the transcript's text is copied, the agent's prompt and report included,
# and neither is the sibling meta file's free-text `description`.
#
# This is a separate hook from save-report.sh on purpose. That one exits early and silently wherever it cannot
# resolve a report path, which is exactly where a run's usage would be most worth having, and a failure here must
# never be able to block a report or an agent's stop.
#
# Nothing is printed, on any path: stdout is closed before any work, so this hook can neither block a stop nor
# disturb one. Anything unexpected exits 0 without a word: no jq, no readable input, an empty `agent_type`, a
# transcript that isn't there, no active task, a task folder that is missing, or a transcript with no turn to
# count. A row is one short line written with a single append, which the kernel does not split.
# Bash 3.2 compatible.
set -uo pipefail
# This hook never speaks: not a word reaches the agent, and no accidental output can be read as a decision.
exec >/dev/null 2>&1

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
# shellcheck source=hooks/usage-scan.sh
. "$HERE/usage-scan.sh" || exit 0

command -v jq || exit 0
input=$(cat || true)

agent=$(printf '%s' "$input" | jq -r '.agent_type // empty') || exit 0
[ -n "$agent" ] || exit 0
case "$agent" in *[$'\t\n\r']*) exit 0 ;; esac  # a row is one tab-separated line
transcript=$(printf '%s' "$input" | jq -r '.agent_transcript_path // empty') || exit 0
transcript=${transcript//\\//}  # on Windows a path has backslashes
[ -f "$transcript" ] || exit 0
cwd=$(printf '%s' "$input" | jq -r '.cwd // empty') || exit 0
cwd=${cwd//\\//}
[ -d "$cwd" ] || exit 0

cd "$cwd" || exit 0
# --all is one call for both: the slug on line 1, the root that holds .tasks/ on line 2.
all=$("$BIN/quorum-active-task" --all) || exit 0
slug=$(printf '%s\n' "$all" | sed -n 1p)
root=$(printf '%s\n' "$all" | sed -n 2p)
printf '%s' "$slug" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9._-]*$' || exit 0
[ -n "$root" ] && [ -d "$root/.tasks/$slug" ] || exit 0

row=$(usage_scan "$transcript") || exit 0
[ -n "$row" ] || exit 0

file="$root/.tasks/$slug/usage.tsv"
[ -e "$file" ] || printf '# quorum-usage 1\n' >> "$file"
printf '%s\t%s\n' "$agent" "$row" >> "$file"
exit 0
