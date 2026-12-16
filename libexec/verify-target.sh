#!/usr/bin/env bash
# Sourced by bin/quorum-verify-stamp and bin/quorum-checks: find the task, its check script and its stamp, the way
# hooks/stop-verify.sh does. Not run on its own.
#
# The caller sets BIN (the bin/ folder) and SLUG (empty for the active task), and has run quorum_git_probe.
# verify_target sets:
#   ACTIVE  the active task's slug, or empty
#   SLUG    the task: the one given, else the active one, else empty
#   ROOT    the main working tree's root
#   CODE    the tree the checks run in: the task's worktree when it has one, else ROOT
#   VERIFY  CODE's .claude/hooks/verify-completion.sh, else ROOT's (it may not exist)
#   KTREE   the tree two levels above VERIFY, for hooks/verify-key.sh
#   STAMP   ROOT/.tasks/SLUG/verify-pass, or empty with no task
#   BASE    the task's base_sha, or empty
#   timeout_s  verify_timeout_s, default 300
# Bash 3.2 compatible.

# shellcheck disable=SC2034  # the caller reads what this sets
verify_target() {
  local all
  # One lookup for the slug, the root and the code tree, the same lines hooks/task-context.sh reads. The key is of
  # a path as well as of bytes, so the tree has to be spelled the way the Stop hook spelled it: quorum-active-task
  # resolves the code path, and a root read back from the same call keeps the two in step.
  all=$("$BIN/quorum-active-task" --all 2>/dev/null) || all=""
  ACTIVE=$(printf '%s\n' "$all" | sed -n 1p)
  ROOT=$(printf '%s\n' "$all" | sed -n 2p)
  CODE=$(printf '%s\n' "$all" | sed -n 3p)
  [ -n "$SLUG" ] || SLUG=$ACTIVE
  [ -n "$ROOT" ] || ROOT=${CLAUDE_PROJECT_DIR:-$(pwd)}
  STAMP=""; BASE=""
  if [ -n "$SLUG" ]; then
    STAMP="$ROOT/.tasks/$SLUG/verify-pass"
    # For a task that isn't the active one, --all says nothing about its tree, so ask its own state.
    if [ "$SLUG" != "$ACTIVE" ]; then
      CODE=$("$BIN/quorum-state" --task "$SLUG" --root "$ROOT" get worktree 2>/dev/null) || CODE=""
    fi
    BASE=$("$BIN/quorum-state" --task "$SLUG" --root "$ROOT" get base_sha 2>/dev/null) || BASE=""
  fi
  [ -n "$CODE" ] && [ -d "$CODE" ] || CODE=$ROOT
  VERIFY="$CODE/.claude/hooks/verify-completion.sh"
  [ -f "$VERIFY" ] || VERIFY="$ROOT/.claude/hooks/verify-completion.sh"
  KTREE=${VERIFY%/.claude/hooks/verify-completion.sh}
  timeout_s=${CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S:-300}
  case "$timeout_s" in ''|*[!0-9]*) timeout_s=300 ;; esac
}
