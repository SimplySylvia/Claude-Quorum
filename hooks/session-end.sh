#!/usr/bin/env bash
# SessionEnd hook: end the session's map session and run session.
#
# /quorum:map ends its map session with `quorum-map leave <session>`, and /quorum:run its run session with
# `quorum-run leave <session>`, before they're done, but a session cut off partway (closed, /clear, logged out)
# never gets there. Its .tasks/.map-sessions/<session id> or .tasks/.run-sessions/<session id> marker would keep
# the map guard or the run guard blocking that session if it's resumed. A run that stopped on an ESCALATED task
# doesn't leave either: its marker stays, with the line `escalated`, for the dashboard to show the stopped run (the
# run guard ignores it). This removes the markers of the session that ended, whatever their lines. A session that crashes doesn't run SessionEnd; `quorum-map sessions` and `quorum-run sessions` list what's
# left, and /quorum:map with no arguments shows its own. It also removes the session's active-task pointer,
# .tasks/.active-sessions/<session id>, and the one for CLAUDE_CODE_SESSION_ID when that is a valid, different id
# (after --resume or --continue it may hold the startup id). Anything else, or any failure, exits 0 without a word.
# Bash 3.2 compatible.
set -uo pipefail

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
# shellcheck source=libexec/git-probe.sh
. "$HERE/../libexec/git-probe.sh"

input=$(cat 2>/dev/null || true)
session=$(printf '%s' "$input" | jq -r '.session_id // empty' 2>/dev/null) || exit 0
printf '%s' "$session" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9_-]*$' || exit 0
cwd=$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null)
if [ -n "$cwd" ] && [ -d "$cwd" ]; then cd "$cwd" 2>/dev/null || exit 0; fi
quorum_git_probe
MAIN=$("$BIN/quorum-active-task" --main 2>/dev/null) || exit 0
if [ -f "$MAIN/.tasks/.map-sessions/$session" ]; then "$BIN/quorum-map" leave "$session" >/dev/null 2>&1 || true; fi
if [ -f "$MAIN/.tasks/.run-sessions/$session" ]; then "$BIN/quorum-run" leave "$session" >/dev/null 2>&1 || true; fi
rm -f "$MAIN/.tasks/.active-sessions/$session"
env_id=${CLAUDE_CODE_SESSION_ID:-}
if [ -n "$env_id" ] && [ "$env_id" != "$session" ] \
  && printf '%s' "$env_id" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9_-]*$'; then
  rm -f "$MAIN/.tasks/.active-sessions/$env_id"
fi
exit 0
