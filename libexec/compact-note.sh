#!/usr/bin/env bash
# shellcheck disable=SC2034  # the CN_* globals are read by the files that source this one
# Direct reads that tell a compaction which task, run and map a session is on. Functions only: sourcing it runs
# nothing, apart from setting every CN_* global to ''. Sourced by hooks/pre-compact.sh and hooks/session-laws.sh.
# Nothing here writes, and no function calls a bin/quorum-* helper: one jq on the hook's input, one git, and
# plain-shell reads. A function that sets a global is never run inside $( ... ): bash 3.2 loses the global there.
#
# cn_input JSON
#     sets CN_SESSION (the input's session_id, else $CLAUDE_CODE_SESSION_ID), CN_CWD (cwd, else $CLAUDE_PROJECT_DIR,
#     else $PWD; backslashes turned to slashes) and CN_SOURCE (source). Returns 1 with no jq, or when JSON is empty
#     or not an object.
# cn_find
#     returns 1, saying nothing, unless the session has something to name. Sets CN_MAIN (main working tree),
#     CN_GITDIR, CN_LINKED (1 in a linked worktree), CN_BRANCH, CN_POINTER (valid slug with a folder), CN_RUN (run
#     marker path), CN_MAP (valid map with a folder), CN_SLUG (the task: feat/ or fix/ branch, then outside a linked
#     worktree the pointer, then the run marker's last `slug` line) and CN_STATUS (state.md's status, '' when
#     unreadable or not ^[A-Za-z_-]+$).
# cn_settings FILE
#     sets CN_SETTINGS (a run marker's until, yes, research, no-research, deep-research and models lines, each cut at
#     200, joined with "; ") and CN_ESCALATED (1 when a line is exactly `escalated`).
# cn_claimed DIR
#     sets CN_TICKETS (the first 20 names of DIR/tickets/* files whose first Status: line is `claimed`, in byte order,
#     joined with ", ") and CN_MORE (how many more).
# cn_row ROOT STATUS
#     prints STATUS's "Next command" cell from ROOT/skills/pipeline-laws/SKILL.md, or nothing. It sets no global.
# Every awk pass strips a CR from each line first, so CRLF files read as LF ones. Bash 3.2 compatible.

CN_SESSION='' CN_CWD='' CN_SOURCE='' CN_MAIN='' CN_GITDIR='' CN_LINKED='' CN_BRANCH='' CN_POINTER='' CN_RUN=''
CN_MAP='' CN_SLUG='' CN_STATUS='' CN_SETTINGS='' CN_ESCALATED='' CN_TICKETS='' CN_MORE=''
# The patterns sit in variables, as bash 3.2's =~ needs (libexec/adopt.sh does the same).
CN_ID_PAT='^[A-Za-z0-9][A-Za-z0-9_-]*$'
CN_SLUG_PAT='^[A-Za-z0-9][A-Za-z0-9._-]*$'
CN_MAP_PAT='^[a-z0-9][a-z0-9.-]*$'
CN_STATUS_PAT='^[A-Za-z_-]+$'

cn_input() {
  local fields ok=''
  CN_SESSION='' CN_CWD='' CN_SOURCE=''
  # A field that isn't a string, or holds a newline, reads as empty. The first line, ok, tells an object from no output.
  fields=$(printf '%s' "$1" | jq -r 'if type == "object" then "ok", (.session_id, .cwd, .source
    | if type == "string" and (contains("\n") | not) then . else "" end) else empty end' 2>/dev/null) || return 1
  { IFS= read -r ok; IFS= read -r CN_SESSION; IFS= read -r CN_CWD; IFS= read -r CN_SOURCE; } <<EOF
$fields
EOF
  ok=${ok%$'\r'} CN_SESSION=${CN_SESSION%$'\r'} CN_CWD=${CN_CWD%$'\r'} CN_SOURCE=${CN_SOURCE%$'\r'}
  [ "$ok" = ok ] || return 1
  [ -n "$CN_SESSION" ] || CN_SESSION=${CLAUDE_CODE_SESSION_ID:-}
  [ -n "$CN_CWD" ] || CN_CWD=${CLAUDE_PROJECT_DIR:-}
  [ -n "$CN_CWD" ] || CN_CWD=$PWD
  CN_CWD=${CN_CWD//\\//}  # on Windows a path has backslashes
  return 0
}

# _cn_first_line FILE: sets CN_FIRST to FILE's line 1 without whitespace (or a CR), read in bash.
_cn_first_line() {
  CN_FIRST=''
  { IFS= read -r CN_FIRST || :; } 2>/dev/null < "$1" || CN_FIRST=''
  CN_FIRST=${CN_FIRST//[[:space:]]/}
}

cn_find() {
  local out l1='' l2='' l3='' l4='' common tasks id h s v
  CN_MAIN='' CN_GITDIR='' CN_LINKED='' CN_BRANCH='' CN_POINTER='' CN_RUN='' CN_MAP='' CN_SLUG='' CN_STATUS=''
  [[ $CN_SESSION =~ $CN_ID_PAT ]] || return 1
  id=$CN_SESSION
  out=$(command git -C "$CN_CWD" rev-parse --is-inside-work-tree --path-format=absolute --git-common-dir --git-dir \
    2>/dev/null) || return 1
  { IFS= read -r l1; IFS= read -r l2; IFS= read -r l3; if IFS= read -r l4; then return 1; fi; } <<EOF
$out
EOF
  l1=${l1%$'\r'} common=${l2%$'\r'} CN_GITDIR=${l3%$'\r'}
  [ "$l1" = true ] && [ -n "$common" ] && [ -n "$CN_GITDIR" ] || return 1
  case $common in */.git) CN_MAIN=${common%/.git} ;; *) return 1 ;; esac
  tasks="$CN_MAIN/.tasks"
  [ -d "$tasks" ] || return 1
  if [ "$CN_GITDIR" != "$common" ]; then CN_LINKED=1; fi

  # The branch, as bin/quorum-active-task's head_branch reads it, with no fallback git call.
  { IFS= read -r h || [ -n "${h:-}" ]; } 2>/dev/null < "$CN_GITDIR/HEAD" || h=''
  h=${h%$'\r'}
  case $h in 'ref: refs/heads/'?*) CN_BRANCH=${h#ref: refs/heads/} ;; esac

  if [ -f "$tasks/.active-sessions/$id" ]; then
    _cn_first_line "$tasks/.active-sessions/$id"
    if [[ $CN_FIRST =~ $CN_SLUG_PAT ]] && [ -d "$tasks/$CN_FIRST" ]; then CN_POINTER=$CN_FIRST; fi
  fi
  if [ -f "$tasks/.run-sessions/$id" ]; then CN_RUN="$tasks/.run-sessions/$id"; fi
  if [ -f "$tasks/.map-sessions/$id" ]; then
    _cn_first_line "$tasks/.map-sessions/$id"
    if [[ $CN_FIRST =~ $CN_MAP_PAT ]] && [ -d "$tasks/map-$CN_FIRST" ]; then CN_MAP=$CN_FIRST; fi
  fi
  [ -n "$CN_POINTER" ] || [ -n "$CN_RUN" ] || [ -n "$CN_MAP" ] || return 1

  # The task: the first of these that gives a valid slug with a folder; each falls through to the next.
  case $CN_BRANCH in
    feat/*|fix/*)
      s=${CN_BRANCH#*/}
      if [[ $s =~ $CN_SLUG_PAT ]] && [ -d "$tasks/$s" ]; then CN_SLUG=$s; fi ;;
  esac
  if [ -z "$CN_SLUG" ] && [ -z "$CN_LINKED" ]; then CN_SLUG=$CN_POINTER; fi
  if [ -z "$CN_SLUG" ] && [ -n "$CN_RUN" ]; then
    s=$(awk '{ sub(/\r$/, "") } /^slug / { s = substr($0, 6) } END { print s }' "$CN_RUN" 2>/dev/null) || s=''
    if [[ $s =~ $CN_SLUG_PAT ]] && [ -d "$tasks/$s" ]; then CN_SLUG=$s; fi
  fi

  if [ -n "$CN_SLUG" ]; then
    # Line 1 must be ---; the first status: line before the next --- gives the value, without outer spaces or quotes.
    v=$(awk -v q="'" 'BEGIN { re = "^[ \t\"" q "]+|[ \t\"" q "]+$" }
      { sub(/\r$/, "") }
      NR == 1 { if ($0 != "---") exit; next }
      $0 == "---" { exit }
      /^status:/ { s = substr($0, 8); gsub(re, "", s); print s; exit }' "$tasks/$CN_SLUG/state.md" 2>/dev/null) || v=''
    v=${v:0:200}
    if [[ $v =~ $CN_STATUS_PAT ]]; then CN_STATUS=$v; fi
  fi
  return 0
}

cn_settings() {
  local out
  CN_SETTINGS='' CN_ESCALATED=''
  out=$(awk '{ sub(/\r$/, "") }
    $0 == "escalated" { esc = 1; next }
    { w = $0; sub(/[ \t].*$/, "", w) }
    w == "until" || w == "yes" || w == "research" || w == "no-research" || w == "deep-research" || w == "models" {
      s = (n++ ? s "; " : "") substr($0, 1, 200) }
    END { printf "%d\t%s\n", esc, s }' "$1" 2>/dev/null) || return 1
  [ -n "$out" ] || return 1
  if [ "${out%%$'\t'*}" = 1 ]; then CN_ESCALATED=1; fi
  CN_SETTINGS=${out#*$'\t'}
  return 0
}

cn_claimed() {
  local LC_ALL=C f out files=()
  CN_TICKETS='' CN_MORE=0
  for f in "$1"/tickets/*; do
    if [ -f "$f" ]; then files+=("$f"); fi
  done
  [ "${#files[@]}" -gt 0 ] || return 0
  out=$(awk 'FNR == 1 { got = 0 }
    { sub(/\r$/, "") }
    !got && /^Status:/ {
      got = 1; v = substr($0, 8); gsub(/^[ \t]+|[ \t]+$/, "", v)
      if (v == "claimed" && ++n <= 20) { m = split(FILENAME, a, "/"); list = (n > 1 ? list ", " : "") substr(a[m], 1, 200) } }
    END { printf "%d\t%s\n", (n > 20 ? n - 20 : 0), list }' "${files[@]}" 2>/dev/null) || return 1
  [ -n "$out" ] || return 1
  CN_MORE=${out%%$'\t'*}
  CN_TICKETS=${out#*$'\t'}
  return 0
}

cn_row() {
  awk -v want="$2" '{ sub(/\r$/, "") }
    !started { if ($0 == "| Status | Next command |") { started = 1; skip = 1 } next }
    skip { skip = 0; next }
    substr($0, 1, 1) != "|" { exit }
    { rest = substr($0, 2); i = index(rest, " | "); if (!i) next
      first = substr(rest, 1, i - 1); cell = substr(rest, i + 3); sub(/ \|$/, "", cell); gsub(/[` ]/, "", first)
      if (first == want) { print cell; exit } }' "$1/skills/pipeline-laws/SKILL.md" 2>/dev/null
}
