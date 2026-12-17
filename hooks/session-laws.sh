#!/usr/bin/env bash
# SessionStart hook: add Quorum's four universal laws to Claude's context.
# A plugin can't ship an always-on CLAUDE.md, so this hook stands in for one. Keep the text short: it loads into
# every session. In a git repo without REVIEW.md, it also suggests /quorum:init-pipeline. It reads its input for a
# `source` of `compact` only: then it adds one line naming the session's task, run or map again, from
# libexec/compact-note.sh and libexec/adopt.sh. Never blocks.
set -uo pipefail

input=$(cat 2>/dev/null || true)   # read for source compact only

root=${CLAUDE_PROJECT_DIR:-$(pwd)}

laws='Quorum laws (from the quorum plugin):
1. Proof before "done": never call a task, fix, or feature complete without running verification (tests, typecheck, build, or a live check) and showing the passing output.
2. Branch hygiene: work on a feat/<slug> or fix/<slug> branch with small commits, so any change can be reverted in one step.
3. Read the repo first: before building or reviewing, read ./CLAUDE.md and the files it imports with @ (for example AGENTS.md), and ./REVIEW.md, and follow them.
4. Root cause before fixes: when something fails, reproduce it and find why before changing code; never make a check pass by weakening it.'

if "$(cd "$(dirname "$0")" && pwd)/../bin/quorum-git" -C "$root" rev-parse --is-inside-work-tree >/dev/null 2>&1 && [ ! -f "$root/REVIEW.md" ]; then
  laws="$laws
This repo has no REVIEW.md yet. If the user wants Quorum's review pipeline here, suggest running /quorum:init-pipeline."
fi

# compact_line: the line for a session after a compaction, or nothing. Run it inside $( ... ) only: it sets globals.
compact_line() {
  local here cmd
  here=$(cd "$(dirname "$0")" && pwd) || return 1
  # shellcheck source=libexec/compact-note.sh
  . "$here/../libexec/compact-note.sh" || return 1
  # shellcheck source=libexec/adopt.sh
  . "$here/../libexec/adopt.sh" || return 1
  cn_input "$input" || return 1
  [ "$CN_SOURCE" = compact ] || return 1
  cn_find || return 1
  if [ -n "$CN_SLUG" ]; then
    if [ -n "$CN_RUN" ]; then cmd=/quorum:run
    else quorum_adopt_command "$CN_STATUS" "$CN_SLUG"; cmd=$QA_CMD; fi
    printf 'Context compacted · %s at %s · next %s\n' "$CN_SLUG" "${CN_STATUS:-?}" "$cmd"
  elif [ -n "$CN_RUN" ]; then
    printf 'Context compacted · the run continues · next /quorum:run\n'
  elif [ -n "$CN_MAP" ]; then
    printf 'Context compacted · map %s · next /quorum:map %s\n' "$CN_MAP" "$CN_MAP"
  else
    return 1
  fi
}

# After a compaction: one line naming the task, run or map again (libexec/compact-note.sh). Reads only.
note=$(compact_line 2>/dev/null) || note=''
if [ -n "$note" ]; then laws="$laws
$note"; fi

jq -n --arg ctx "$laws" '{hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $ctx}}'
exit 0
