#!/usr/bin/env bash
# SessionStart hook: add Quorum's four universal laws to Claude's context.
# A plugin can't ship an always-on CLAUDE.md, so this hook stands in for one. Keep the text short: it loads into
# every session. In a git repo without REVIEW.md, it also suggests /quorum:init-pipeline. Never blocks.
# On a `source` of `compact` it adds one line naming the session's task, run or map again, from
# libexec/compact-note.sh and libexec/adopt.sh (their own git call, from the input's cwd first), and shows the person
# `Chat shortened · <task> goes on at <stage>` (systemMessage), in the panels' words (libexec/pickup-card.sh).
# A subagent's own compaction (an input with an `agent_id`) gets the laws alone: the next command is the session's.
# It reads `source`, `session_id`, `cwd` and `agent_id` from its input. On `resume` and `startup` only, when the session_id is
# valid and the main working tree's .tasks/.run-sessions/<id> or .tasks/.map-sessions/<id> exists, it adds one line
# per marker (the run marker first): a closed app session keeps its markers, so a reopened one hears of its own.
# It looks in $CLAUDE_PROJECT_DIR, else the input's cwd, else pwd. The main tree is the parent of that folder's git
# common dir, from one git call (bin/quorum-git rev-parse, which also answers the init-pipeline hint).
# Everything else is file reads. It deletes nothing.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)

# Fields as hooks/prompt-adopt.sh reads them: one jq call; a field that isn't a string, or holds a newline, reads empty.
src='' sid='' cwd='' agent=''
input=$(cat 2>/dev/null || true)
fields=$(printf '%s' "$input" | jq -r '[.source, .session_id, .cwd, .agent_id]
  | map(if type == "string" and (contains("\n") | not) then . else "" end) | .[]' 2>/dev/null) || fields=''
{ IFS= read -r src; IFS= read -r sid; IFS= read -r cwd; IFS= read -r agent; } <<EOF || true
$fields
EOF
src=${src%$'\r'} sid=${sid%$'\r'} cwd=${cwd%$'\r'} agent=${agent%$'\r'}
cwd=${cwd//\\//}  # on Windows a path has backslashes

root=${CLAUDE_PROJECT_DIR:-}
if [ -z "$root" ]; then
  if [ -n "$cwd" ] && [ -d "$cwd" ]; then root=$cwd; else root=$(pwd); fi
fi

laws='Quorum laws (from the quorum plugin):
1. Proof before "done": never call a task, fix, or feature complete without running verification (tests, typecheck, build, or a live check) and showing the passing output.
2. Branch hygiene: work on a feat/<slug> or fix/<slug> branch with small commits, so any change can be reverted in one step.
3. Read the repo first: before building or reviewing, read ./CLAUDE.md and the files it imports with @ (for example AGENTS.md), and ./REVIEW.md, and follow them.
4. Root cause before fixes: when something fails, reproduce it and find why before changing code; never make a check pass by weakening it.'

main=''
if out=$("$HERE/../bin/quorum-git" -C "$root" rev-parse --is-inside-work-tree --path-format=absolute --git-common-dir 2>/dev/null); then
  common=${out#*$'\n'}; common=${common%$'\r'}; main=${common%/*}
  if [ ! -f "$root/REVIEW.md" ]; then
    laws="$laws
This repo has no REVIEW.md yet. If the user wants Quorum's review pipeline here, suggest running /quorum:init-pipeline."
  fi
fi

# own_markers: for each marker file this session holds, a newline and its line; the run marker first.
own_markers() {
  local f t slug l n first
  f="$main/.tasks/.run-sessions/$sid"
  if [ -f "$f" ]; then
    first='' slug='' n=0
    { while IFS= read -r l || [ -n "$l" ]; do
        l=${l%$'\r'}; n=$((n + 1))
        if [ "$n" = 1 ]; then first=$l; fi
        case $l in 'slug '*) slug=${l#slug } ;; esac
      done < "$f"; } 2>/dev/null || true
    slug=${slug//[[:space:]]/}
    [[ $first =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]] || first=-
    printf '\nThis session still holds a run marker from %s for %s: resume that work, or if it is over, run quorum-run leave %s.' "$first" "${slug:--}" "$sid"
  fi
  f="$main/.tasks/.map-sessions/$sid"
  if [ -f "$f" ]; then
    t=$(date -r "$f" '+%Y-%m-%d %H:%M' 2>/dev/null || stat -f '%Sm' -t '%Y-%m-%d %H:%M' "$f" 2>/dev/null || echo -)
    slug=''; { IFS= read -r slug || true; } 2>/dev/null < "$f" || true
    slug=${slug%$'\r'}; slug=${slug//[[:space:]]/}
    printf '\nThis session still holds a map marker from %s for %s: resume that work, or if it is over, run quorum-map leave %s.' "$t" "${slug:--}" "$sid"
  fi
}
case $src in
  resume|startup) if [[ $sid =~ ^[A-Za-z0-9][A-Za-z0-9_-]*$ ]] && [ -n "$main" ]; then laws="$laws$(own_markers)"; fi ;;
esac

# compact_line: two lines for a session after a compaction, the one the person sees and the one for Claude, or nothing.
# Run it inside $( ... ) only: it sets globals.
compact_line() {
  local cmd seen
  # shellcheck source=libexec/compact-note.sh
  . "$HERE/../libexec/compact-note.sh" || return 1
  # shellcheck source=libexec/adopt.sh
  . "$HERE/../libexec/adopt.sh" || return 1
  cn_input "$input" || return 1
  [ "$CN_SOURCE" = compact ] || return 1
  cn_find || return 1
  if [ -n "$CN_SLUG" ]; then
    if [ -n "$CN_RUN" ]; then cmd=/quorum:run
    else quorum_adopt_command "$CN_STATUS" "$CN_SLUG"; cmd=$QA_CMD; fi
    seen="$CN_SLUG goes on"
    if pc_read "$CN_MAIN/.tasks/$CN_SLUG"; then pc_stage 0; seen="$seen$PC_WHERE"; fi
    printf 'Chat shortened · %s\nContext compacted · %s at %s · next %s\n' "$seen" "$CN_SLUG" "${CN_STATUS:-?}" "$cmd"
  elif [ -n "$CN_RUN" ]; then
    printf 'Chat shortened · the run goes on\nContext compacted · the run continues · next /quorum:run\n'
  elif [ -n "$CN_MAP" ]; then
    printf 'Chat shortened · the %s map goes on\nContext compacted · map %s · next /quorum:map %s\n' "$CN_MAP" "$CN_MAP" "$CN_MAP"
  else
    return 1
  fi
}

# After a compaction: one line naming the task, run or map again (libexec/compact-note.sh). Reads only.
seen=''
if [ "$src" = compact ] && [ -z "$agent" ]; then
  note=$(compact_line 2>/dev/null) || note=''
  if [ -n "$note" ]; then seen=${note%%$'\n'*} laws="$laws
${note#*$'\n'}"; fi
fi

jq -n --arg ctx "$laws" --arg seen "$seen" '(if $seen == "" then {} else {systemMessage: $seen} end)
  + {hookSpecificOutput: {hookEventName: "SessionStart", additionalContext: $ctx}}'
exit 0
