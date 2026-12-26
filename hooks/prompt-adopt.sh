#!/usr/bin/env bash
# UserPromptSubmit hook: at the first prompt after a clear, give the new session the cleared session's task.
#
# A clear keeps the old session's pointer, run marker and map marker (hooks/session-end.sh). The new session's
# transcript names the old id in a `derived-from` record with a `via: clear` entry, but that record reaches the disk
# only after SessionStart, so the first prompt is the earliest point that can link the two ids. In this order:
#   a. <scratchpad_dir>/quorum-adopt-done ends the hook at once. A session_id that isn't a plain id ends it too.
#   b. The transcript's first 10 lines are read, never waiting for the file. A missing or empty transcript writes
#      <scratchpad_dir>/quorum-adopt-tried and exits: the next prompt tries again (the desktop app writes the file
#      only after this hook). With no via-clear record whose old id is a plain id other than this one, it writes the
#      done flag and exits. No git call and no Quorum helper runs before this point.
#   c. It adopts (quorum_adopt, libexec/adopt.sh): the old id's files move to this id, all or nothing, in the main
#      working tree resolved with the old id. One hop: only the id this transcript names. After a move it writes the
#      done flag and prints the line as systemMessage, for the person, and as additionalContext the line, the next
#      command and the card that says where the task left off (quorum_adopt_context), for Claude to show. The line
#      reads `picked up at your second message` when the tried flag exists. Then it writes the cleared record
#      (quorum_adopt_record) the desktop app reads. When nothing was there to move, or this id already has a file, it writes the done flag and prints nothing. Either way it then starts one detached child that writes the old session's
#      usage row (usage_session_row, hooks/usage-scan.sh) from the old transcript, and exits: the scan can take most
#      of a second on a long transcript, and the line must not wait for it. When a move fails, the files moved so far
#      go back, and the hook writes no flag and prints nothing, so the next prompt tries again.
# scratchpad_dir is a separate folder per session, so the flags never outlive it. With no scratchpad_dir, no flag is
# read or written and the steps run on every prompt; the new id then has the files, so a second run moves nothing.
# Any failure (no jq, input that isn't JSON, an unreadable file) exits 0 without a word. Bash 3.2 compatible.
set -uo pipefail

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
command -v jq >/dev/null 2>&1 || exit 0
# shellcheck source=libexec/adopt.sh
. "$HERE/../libexec/adopt.sh" || exit 0

input=$(cat 2>/dev/null || true)
# One jq call, four lines. A field that isn't a string, or holds a newline, reads as empty.
fields=$(printf '%s' "$input" | jq -r '[.scratchpad_dir, .session_id, .transcript_path, .cwd]
  | map(if type == "string" and (contains("\n") | not) then . else "" end) | .[]' 2>/dev/null) || exit 0
{ IFS= read -r scratch; IFS= read -r session; IFS= read -r transcript; IFS= read -r cwd; } <<EOF
$fields
EOF
scratch=${scratch%$'\r'} session=${session%$'\r'} transcript=${transcript%$'\r'} cwd=${cwd%$'\r'}
scratch=${scratch//\\//} transcript=${transcript//\\//}  # on Windows a path has backslashes

# flag NAME: create <scratchpad_dir>/NAME, when scratchpad_dir was given.
flag() { [ -z "$scratch" ] || { mkdir -p "$scratch" && : > "$scratch/$1"; } 2>/dev/null || true; }

# a
if [ -n "$scratch" ] && [ -e "$scratch/quorum-adopt-done" ]; then exit 0; fi
[[ $session =~ $QA_ID_PAT ]] || exit 0
# b
if [ -z "$transcript" ] || [ ! -s "$transcript" ]; then flag quorum-adopt-tried; exit 0; fi
old=$(quorum_adopt_old_id "$transcript" "$session"); rc=$?
if [ "$rc" -eq 1 ]; then flag quorum-adopt-done; exit 0; fi
[ "$rc" -eq 0 ] || exit 0
# c
# shellcheck source=libexec/git-probe.sh
. "$HERE/../libexec/git-probe.sh" || exit 0
# shellcheck source=hooks/usage-scan.sh
. "$HERE/usage-scan.sh" || exit 0
quorum_git_probe
if [ -n "$cwd" ] && [ -d "$cwd" ]; then cd "$cwd" 2>/dev/null || exit 0; fi
quorum_adopt "$BIN" "$old" "$session" 2>/dev/null; rc=$?
case $rc in
  0)
    flag quorum-adopt-done
    by=first-prompt
    if [ -n "$scratch" ] && [ -e "$scratch/quorum-adopt-tried" ]; then by=second-prompt; quorum_adopt_late "$by"; fi
    jq -cn --arg l "$QA_LINE" --arg c "$(quorum_adopt_context "$BIN" 2>/dev/null)" \
      '{systemMessage: $l, hookSpecificOutput: {hookEventName: "UserPromptSubmit", additionalContext: $c}}' 2>/dev/null || true
    quorum_adopt_record "$QA_LINE" "$by" || true
    log=$QA_LOG ;;
  1)
    flag quorum-adopt-done
    log=$(quorum_adopt_log "$BIN" "$QA_ROOT" "$old") || log='' ;;
  *) exit 0 ;;
esac
# The usage row, detached: it leaves the cwd first, so it never holds the repo's folder (every path is absolute).
if [ -n "$log" ] && [ -n "$QA_MAIN" ]; then
  ( cd / && usage_session_row "$QA_MAIN" "$old" "$log" ) </dev/null >/dev/null 2>&1 &
fi
exit 0
