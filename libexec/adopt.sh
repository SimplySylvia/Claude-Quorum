#!/usr/bin/env bash
# shellcheck disable=SC2034  # QA_LINE, QA_CMD, QA_SLUG, QA_STAGE, QA_N, QA_MOVED, QA_NEW: set for the sourcing scripts
# Sourced by hooks/prompt-adopt.sh and hooks/session-laws.sh (for quorum_adopt_command only), and for the fallback by
# quorum-active-task --adopt, quorum-run enter and quorum-map enter: after a clear, move the cleared session's files
# to the new session id and build the line that says so. Not run on its own. This file only defines functions;
# sourcing it runs nothing.
#
# A session's files are its pointer (.tasks/.active-sessions/<id>), its run marker (.tasks/.run-sessions/<id>) and its
# map marker (.tasks/.map-sessions/<id>), all in the main working tree. hooks/session-end.sh keeps them on a clear, and
# the new session's transcript names the old id in a `derived-from` record with a `via: clear` entry.
#
# quorum_adopt_old_id FILE NEW
#     prints the old id of the first via-clear entry in FILE's first 10 lines, read with one jq pass that skips a line
#     that isn't JSON. The id must match ^[A-Za-z0-9][A-Za-z0-9_-]*$ (checked in jq and again here, with a trailing CR
#     stripped) and differ from NEW. Returns 1 when no line holds one, 2 when FILE can't be read. Never waits: a
#     missing file is a read failure.
# quorum_adopt_log BIN ROOT ID
#     prints the path `CLAUDE_PROJECT_DIR=ROOT BIN/quorum-session path ID` prints (the current project's folder first,
#     then every project's), or nothing, and returns that command's status.
# quorum_adopt BIN OLD NEW
#     One hop: only OLD's files move, and no other id's file is read. Sets QA_ROOT and QA_MAIN from
#     `CLAUDE_CODE_SESSION_ID=OLD BIN/quorum-active-task --all` (returns 3 when that fails). Returns 1, moving nothing,
#     when NEW already has a file in QA_MAIN/.tasks or OLD has none. Otherwise it renames each of OLD's files, the
#     pointer, then the run marker, then the map marker, with `mv -n`, and checks that the source is gone and the
#     target is there. When one move fails it moves back every file it moved (returns 2). When all moved, it appends
#     `adopted` to the run marker unless it has the line, sets QA_LOG to OLD's transcript (quorum_adopt_log) and
#     QA_LINE to the line, and returns 0:
#       Cleared <N> requests · <slug> carried over at <status> · next <command>
#     <N> is `quorum-session requests QA_LOG`, else the line opens `Cleared the context`. <slug> is the moved
#     pointer's line 1, else the moved run marker's `slug` line; <status> is its state.md status, `?` when unreadable.
#     A moved run marker gives `next /quorum:run` (`the run carried over` with no slug). A moved pointer alone names
#     the command for its status; with no valid slug it reads `the task carried over · next /quorum:run`. A moved map
#     marker alone gives `map <map> carried over · next /quorum:map <map>`. It also sets, for quorum_adopt_record,
#     QA_NEW (NEW), QA_MOVED (the kinds moved, space separated), QA_SLUG and QA_STAGE (the status, only with a slug)
#     and QA_N (the request count, only when all digits); each is empty otherwise, and all are reset at its start.
#     It removes OLD's cleared record (QA_MAIN/.tasks/.cleared-sessions/OLD) once a file has moved, and only then.
# quorum_adopt_record LINE BY
#     after quorum_adopt returned 0, writes QA_MAIN/.tasks/.cleared-sessions/QA_NEW: the keys line, slug, stage,
#     requests, moved, by and at (epoch seconds), one per line. slug and stage are left out with no QA_SLUG, requests
#     with no QA_N. A control character in a value becomes a space. It writes `.QA_NEW.tmp` beside it and renames it;
#     on any failure it removes the .tmp and returns 1.
# quorum_adopt_fallback BIN NEW BY [ROOT MAIN]
#     the adoption a command makes when the first prompt's hook hasn't (the desktop app writes the transcript only
#     after that hook runs). ROOT and MAIN are the new session's, else read from
#     `CLAUDE_CODE_SESSION_ID=NEW BIN/quorum-active-task --all`. When NEW is a valid id with no file in MAIN/.tasks, it
#     reads the old id from NEW's own transcript (quorum_adopt_log, then quorum_adopt_old_id) and runs quorum_adopt on
#     that one id. After an adoption it writes the cleared record (quorum_adopt_record, a failure ignored), prints
#     `QA_LINE · found by BY` on stderr and returns 0. Every other case returns
#     1 and prints nothing. It writes no usage row: the hook does.
# quorum_adopt_command STATUS SLUG
#     sets QA_CMD to the command a task at STATUS takes next: `/quorum:spec-and-eval SLUG` at SPECCING, /quorum:plan at
#     PLANNING or DRAFT-AWAITING-VISUAL-SIGNOFF, /quorum:review-loop at IN_REVIEW, /quorum:blind-test at CONVERGED,
#     else /quorum:run. It prints nothing and starts no subshell. quorum_adopt uses it for a moved pointer.
# Every helper's stderr goes to /dev/null. Bash 3.2 compatible.

QA_ROOT='' QA_MAIN='' QA_LOG='' QA_LINE='' QA_CMD='' QA_SLUG='' QA_STAGE='' QA_N='' QA_MOVED='' QA_NEW=''
# The patterns sit in variables, as bash 3.2's =~ needs (bin/quorum-active-task does the same).
QA_ID_PAT='^[A-Za-z0-9][A-Za-z0-9_-]*$'
QA_SLUG_PAT='^[A-Za-z0-9][A-Za-z0-9._-]*$'
QA_MAP_PAT='^[a-z0-9][a-z0-9.-]*$'

quorum_adopt_old_id() {
  local file=$1 new=$2 id
  [ -f "$file" ] || return 2
  { : < "$file"; } 2>/dev/null || return 2
  command -v jq >/dev/null 2>&1 || return 2
  # first(): jq stops at the first match, so no reader downstream closes the pipe early. jq itself closes it early,
  # though: head's status is ignored, or under pipefail a head still writing a long line would fail the pipeline and
  # throw away the id jq printed. \A and \z anchor the whole string: jq's ^ and $ also match at a newline inside it.
  id=$({ head -n 10 "$file" 2>/dev/null || true; } | jq -nrR --arg new "$new" 'first(inputs
      | fromjson? // empty
      | select(type == "object" and .type? == "derived-from")
      | (.sessions? // []) | if type == "array" then .[] else empty end
      | select(type == "object" and .via? == "clear")
      | .id? | strings
      | select(test("\\A[A-Za-z0-9][A-Za-z0-9_-]*\\z") and . != $new))' 2>/dev/null) || id=''
  id=${id%$'\r'}
  [[ $id =~ $QA_ID_PAT ]] && [ "$id" != "$new" ] || return 1
  printf '%s\n' "$id"
}

quorum_adopt_log() {
  CLAUDE_PROJECT_DIR="$2" "$1/quorum-session" path "$3" 2>/dev/null
}

# _qa_first_line FILE: sets QA_FIRST to FILE's line 1 without whitespace, read in bash.
_qa_first_line() {
  QA_FIRST=''
  { IFS= read -r QA_FIRST || :; } 2>/dev/null < "$1" || QA_FIRST=''
  QA_FIRST=${QA_FIRST//[[:space:]]/}
}

# quorum_adopt_command STATUS SLUG: sets QA_CMD to the command a task at STATUS takes next.
quorum_adopt_command() {
  case $1 in
    SPECCING) QA_CMD="/quorum:spec-and-eval $2" ;;
    PLANNING|DRAFT-AWAITING-VISUAL-SIGNOFF) QA_CMD=/quorum:plan ;;
    IN_REVIEW) QA_CMD=/quorum:review-loop ;;
    CONVERGED) QA_CMD=/quorum:blind-test ;;
    *) QA_CMD=/quorum:run ;;
  esac
}

quorum_adopt() {
  local bin=$1 old=$2 new=$3 out tasks kind moved='' k run slug='' status n head middle='' cmd='' map
  QA_ROOT='' QA_MAIN='' QA_LOG='' QA_LINE='' QA_SLUG='' QA_STAGE='' QA_N='' QA_MOVED='' QA_NEW=''
  # Resolved with the old id: above the repo, only the old id's pointer makes the repo the root.
  out=$(CLAUDE_CODE_SESSION_ID="$old" "$bin/quorum-active-task" --all 2>/dev/null) || return 3
  { IFS= read -r _; IFS= read -r QA_ROOT; IFS= read -r _; IFS= read -r QA_MAIN; } <<EOF
$out
EOF
  [ -n "$QA_MAIN" ] || return 3
  tasks="$QA_MAIN/.tasks"
  for kind in active run map; do
    if [ -e "$tasks/.$kind-sessions/$new" ]; then return 1; fi
  done
  for kind in active run map; do
    [ -f "$tasks/.$kind-sessions/$old" ] || continue
    # mv -n never overwrites a file that appeared meanwhile; the checks after it catch a move that didn't happen.
    if mv -n "$tasks/.$kind-sessions/$old" "$tasks/.$kind-sessions/$new" 2>/dev/null \
      && [ ! -e "$tasks/.$kind-sessions/$old" ] && [ -f "$tasks/.$kind-sessions/$new" ]; then
      moved="$moved $kind"
    else
      for k in $moved; do mv -n "$tasks/.$k-sessions/$new" "$tasks/.$k-sessions/$old" 2>/dev/null; done
      return 2
    fi
  done
  [ -n "$moved" ] || return 1
  rm -f "$tasks/.cleared-sessions/$old" 2>/dev/null

  run="$tasks/.run-sessions/$new"
  case " $moved " in *" run "*)
    # awk, not tr | grep -q: under pipefail, grep closing the pipe early could fail the test and append twice.
    awk '{ sub(/\r$/, "") } $0 == "adopted" { f = 1 } END { exit !f }' "$run" 2>/dev/null \
      || printf 'adopted\n' >> "$run" 2>/dev/null || true ;;
  esac

  QA_LOG=$(quorum_adopt_log "$bin" "$QA_ROOT" "$old") || QA_LOG=''
  n=''
  if [ -n "$QA_LOG" ]; then
    n=$(CLAUDE_PROJECT_DIR="$QA_ROOT" "$bin/quorum-session" requests "$QA_LOG" 2>/dev/null) || n=''
    n=${n%$'\r'}
  fi
  case $n in ''|*[!0-9]*) head='Cleared the context' ;; *) head="Cleared $n requests" ;; esac

  case " $moved " in *" active "*)
    _qa_first_line "$tasks/.active-sessions/$new"
    if [[ $QA_FIRST =~ $QA_SLUG_PAT ]]; then slug=$QA_FIRST; fi ;;
  esac
  case " $moved " in *" run "*)
    if [ -z "$slug" ]; then
      slug=$(awk '{ sub(/\r$/, "") } /^slug / { s = substr($0, 6) } END { print s }' "$run" 2>/dev/null) || slug=''
      [[ $slug =~ $QA_SLUG_PAT ]] || slug=''
    fi ;;
  esac
  status='?'
  if [ -n "$slug" ]; then
    status=$("$bin/quorum-state" --task "$slug" --root "$QA_ROOT" get status 2>/dev/null) || status=''
    status=${status%$'\r'}
    case $status in ''|*[!A-Za-z_-]*) status='?' ;; esac
  fi

  if [ -n "$slug" ]; then middle="$slug carried over at $status"; fi
  case " $moved " in
    *" run "*)
      [ -n "$slug" ] || middle='the run carried over'
      cmd=/quorum:run ;;
    *" active "*)
      if [ -z "$slug" ]; then middle='the task carried over'; cmd=/quorum:run
      else
        quorum_adopt_command "$status" "$slug"; cmd=$QA_CMD
      fi ;;
    *)
      _qa_first_line "$tasks/.map-sessions/$new"
      if [[ $QA_FIRST =~ $QA_MAP_PAT ]]; then map=$QA_FIRST
        middle="map $map carried over"; cmd="/quorum:map $map"
      else middle='the map carried over'; cmd=/quorum:map
      fi ;;
  esac
  QA_LINE="$head · $middle · next $cmd"
  QA_NEW=$new QA_MOVED=${moved# }
  if [ -n "$slug" ]; then QA_SLUG=$slug QA_STAGE=$status; fi
  case $n in ''|*[!0-9]*) ;; *) QA_N=$n ;; esac
  return 0
}

# quorum_adopt_record LINE BY: see the header.
quorum_adopt_record() {
  local line=${1//[[:cntrl:]]/ } by=${2//[[:cntrl:]]/ } dir tmp at
  [ -n "$QA_MAIN" ] && [[ $QA_NEW =~ $QA_ID_PAT ]] || return 1
  dir="$QA_MAIN/.tasks/.cleared-sessions"; tmp="$dir/.$QA_NEW.tmp"
  at=$(date +%s 2>/dev/null) || return 1
  if { mkdir -p "$dir" && { printf 'line %s\n' "$line"
      [ -z "$QA_SLUG" ] || printf 'slug %s\nstage %s\n' "${QA_SLUG//[[:cntrl:]]/ }" "${QA_STAGE//[[:cntrl:]]/ }"
      [ -z "$QA_N" ] || printf 'requests %s\n' "$QA_N"
      printf 'moved %s\nby %s\nat %s\n' "${QA_MOVED//[[:cntrl:]]/ }" "$by" "$at"; } > "$tmp" \
    && mv -f "$tmp" "$dir/$QA_NEW"; } 2>/dev/null; then return 0; fi
  rm -f "$tmp" 2>/dev/null
  return 1
}

quorum_adopt_fallback() {
  local bin=$1 new=$2 by=$3 root=${4:-} main=${5:-} out kind new_log old
  [[ $new =~ $QA_ID_PAT ]] || return 1
  if [ -z "$main" ]; then
    out=$(CLAUDE_CODE_SESSION_ID="$new" "$bin/quorum-active-task" --all 2>/dev/null) || return 1
    { IFS= read -r _; IFS= read -r root; IFS= read -r _; IFS= read -r main; } <<EOF
$out
EOF
    [ -n "$main" ] || return 1
  fi
  for kind in active run map; do
    if [ -e "$main/.tasks/.$kind-sessions/$new" ]; then return 1; fi
  done
  # The new session's own transcript names the old id; QA_LOG, which quorum_adopt sets, is the old id's.
  new_log=$(quorum_adopt_log "$bin" "$root" "$new") || return 1
  old=$(quorum_adopt_old_id "$new_log" "$new") || return 1
  quorum_adopt "$bin" "$old" "$new" || return 1
  quorum_adopt_record "$QA_LINE · found by $by" "$by" || true
  printf '%s · found by %s\n' "$QA_LINE" "$by" >&2 || true
  return 0
}
