#!/usr/bin/env bash
# shellcheck disable=SC2034  # the TASK_* variables are set for the hooks that source this file
# Sourced by the guard hooks, stop-verify and record-pr: resolve the active task's context once per run, and reach its
# state without resolving the root again. Not run on its own.
#
# task_context BIN   sets TASK_SLUG, TASK_ROOT, TASK_CODE and TASK_MAIN from one `quorum-active-task --all`, read
#                    line by line with `IFS= read -r` (never eval, never a whitespace IFS, which would drop an empty
#                    slug). When --all fails (a path holding a newline), it asks the four separate modes instead. A
#                    value it can't get is left empty, and it always returns 0: each hook tests the empty variable
#                    where it used to test the call's exit code.
# task_session JSON BIN
#                    gives the helpers this hook starts the session in its stdin JSON, so quorum-active-task reads that
#                    session's pointer (.tasks/.active-sessions/<id>). When CLAUDE_CODE_SESSION_ID already matches
#                    ^[A-Za-z0-9][A-Za-z0-9_-]*$ it changes nothing (no jq, no git); otherwise it exports the JSON's
#                    session_id as CLAUDE_CODE_SESSION_ID only when that one matches and its pointer exists under
#                    `BIN/quorum-active-task --root` asked with that id, the root whose .tasks/ that helper reads for
#                    the session (above a repo, the root can depend on the id). With no pointer the session's Bash
#                    had no id either (a Claude Code that doesn't set the variable), so the hook resolves .tasks/.active
#                    as that Bash does. Call it after quorum_git_probe, so the helper reuses the probe,
#                    and before task_context. Always returns 0.
# task_session_id ID BIN
#                    task_session with the session id already read from the JSON (hook-input.sh's `session`): no jq.
# task_fields SLUG   sets TASK_STATUS, TASK_BASE_SHA and TASK_UNLOCKED (its items, one per line) from one
#                    `task_state SLUG fields status base_sha unlocked`, where three `get`s cost three processes. A null
#                    scalar is empty, as `get` prints it. Returns 1, with the three empty, when the state can't be read
#                    (where `get status` exited 1). The answer is kept for SLUG, so a second call, or a guard in a
#                    subshell of the shell that made the first, reads it again for free.
# valid_id STRING    exit 0 if STRING is a session id, ^[A-Za-z0-9][A-Za-z0-9_-]*$ over the whole string, tested
#                    without a process.
# task_state SLUG ARGS...
#                    quorum-state --task SLUG --root "$TASK_ROOT" ARGS..., or without --root when TASK_ROOT isn't a
#                    directory, so quorum-state resolves it as before.
# Bash 3.2 compatible.

TASK_SLUG='' TASK_ROOT='' TASK_CODE='' TASK_MAIN='' TASK_BIN=''

task_context() {
  local out
  TASK_BIN=$1 TASK_SLUG='' TASK_ROOT='' TASK_CODE='' TASK_MAIN=''
  if out=$("$TASK_BIN/quorum-active-task" --all 2>/dev/null); then
    { IFS= read -r TASK_SLUG; IFS= read -r TASK_ROOT; IFS= read -r TASK_CODE; IFS= read -r TASK_MAIN; } <<EOF
$out
EOF
  else
    TASK_SLUG=$("$TASK_BIN/quorum-active-task" 2>/dev/null) || TASK_SLUG=''
    TASK_ROOT=$("$TASK_BIN/quorum-active-task" --root 2>/dev/null) || TASK_ROOT=''
    TASK_CODE=$("$TASK_BIN/quorum-active-task" --code 2>/dev/null) || TASK_CODE=''
    TASK_MAIN=$("$TASK_BIN/quorum-active-task" --main 2>/dev/null) || TASK_MAIN=''
  fi
  return 0
}

valid_id() {
  local LC_ALL=C
  case $1 in ''|[!A-Za-z0-9]*|*[!A-Za-z0-9_-]*) return 1 ;; esac
}

task_session() {
  local id
  if valid_id "${CLAUDE_CODE_SESSION_ID:-}"; then return 0; fi
  id=$(printf '%s' "$1" | jq -r '.session_id // empty' 2>/dev/null) || id=''
  task_session_id "$id" "$2"
}

task_session_id() {
  local root
  if valid_id "${CLAUDE_CODE_SESSION_ID:-}"; then return 0; fi
  valid_id "$1" || return 0
  # The folder holding .tasks/, from quorum-active-task itself, so the pointer is looked for where it reads them.
  # Asked with the id: in a session opened on a folder above the repo, only this session's pointer makes the repo
  # the root.
  root=$(CLAUDE_CODE_SESSION_ID="$1" "$2/quorum-active-task" --root 2>/dev/null) || return 0
  if [ -f "$root/.tasks/.active-sessions/$1" ]; then export CLAUDE_CODE_SESSION_ID="$1"; fi
  return 0
}

TASK_STATUS='' TASK_BASE_SHA='' TASK_UNLOCKED='' TASK_FIELDS_FOR='' TASK_FIELDS_RC=1

task_fields() {
  local out k v
  if [ -n "$TASK_FIELDS_FOR" ] && [ "$TASK_FIELDS_FOR" = "$1" ]; then return "$TASK_FIELDS_RC"; fi
  TASK_STATUS='' TASK_BASE_SHA='' TASK_UNLOCKED='' TASK_FIELDS_FOR=$1 TASK_FIELDS_RC=1
  out=$(task_state "$1" fields status base_sha unlocked 2>/dev/null) || return 1
  TASK_FIELDS_RC=0
  while IFS=$'\t' read -r k v; do
    case "$k" in
      status) TASK_STATUS=$v ;;
      base_sha) TASK_BASE_SHA=$v ;;
      unlocked) TASK_UNLOCKED="$TASK_UNLOCKED$v"$'\n' ;;
    esac
  done <<EOF
$out
EOF
  return 0
}

task_state() {
  local slug=$1; shift
  if [ -d "$TASK_ROOT" ]; then
    "$TASK_BIN/quorum-state" --task "$slug" --root "$TASK_ROOT" "$@"
  else
    "$TASK_BIN/quorum-state" --task "$slug" "$@"
  fi
}
