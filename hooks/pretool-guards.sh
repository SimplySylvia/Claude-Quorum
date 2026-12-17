#!/usr/bin/env bash
# PreToolUse hook: every Quorum guard, in one process. It is the only PreToolUse entry in hooks.json, on
# Read|Grep|Glob|Bash|Edit|Write|NotebookEdit|WebSearch|WebFetch, the tools its guards watch between them:
#
#   block-source-read.sh   Read Grep Glob Bash Edit Write NotebookEdit   (the blind user)
#   protect-checks.sh      Bash Edit Write NotebookEdit                  (the task's checks)
#   map-guard.sh           Bash Edit Write NotebookEdit                  (a map session)
#   run-guard.sh           Bash Edit Write NotebookEdit                  (/quorum:run before the build)
#   secret-guard.sh        Read Grep Bash WebSearch WebFetch             (credentials)
#
# They were three entries, one for block-source-read, this file for the middle three, one for secret-guard, so a Bash
# call started three processes that each read stdin and ran their own jq calls. Under Git Bash every process start is
# tens of milliseconds. Now one process reads the input once, with one jq (hook-input.sh), and runs each guard whose
# tools take the call, in that order, in a subshell: a fork, not a process start, that inherits the input, the helpers
# and whatever has been resolved by then. A subshell, not a function call, so each guard keeps its own `block`,
# `in_repo`, `TREES` and exits to itself: the five define those names differently.
#
# For the middle three the task is resolved before them when it can be, with its status, base_sha and unlocked
# (guard-prelude.sh's guard_context), so all three subshells inherit it. The exception is a report-writing agent's
# Write: protect-checks.sh refuses one outside every report folder by string tests alone, before any lookup, so for
# those this leaves the resolution to it and resolves afterwards for the other two.
#
# The first guard to block ends the hook, where separate entries could print two refusals for one call. Each guard is
# still its own script and still runs on its own: QUORUM_HOOK_INPUT and QUORUM_GUARD_DISPATCH (neither exported, so a
# process a guard starts never sees them) tell it that this file has read the input for it. Without them, each reads
# its own, which is how the tests run them. On any failure to tell, every guard exits 0, as it did alone.
# Bash 3.2 compatible.
set -uo pipefail

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
# shellcheck source=hooks/hook-input.sh
. "$HERE/hook-input.sh"
hook_input || exit 0

# shellcheck disable=SC2034  # the guards sourced below read it; shellcheck can't follow a sourced variable name
QUORUM_GUARD_DISPATCH=1

# run_guard NAME: NAME's checks in a subshell; a block (exit 2) ends the hook with it.
run_guard() {
  [ -f "$HERE/$1" ] || return 0
  # shellcheck source=/dev/null
  ( . "$HERE/$1" ) || exit $?
}

# block-source-read first, from the folder the hook started in: it reads CLAUDE_PROJECT_DIR, else that folder.
case "$tool" in Read|Grep|Glob|Bash|Edit|Write|NotebookEdit) run_guard block-source-read.sh ;; esac

case "$tool" in
  Edit|Write|NotebookEdit|Bash)
    # The prelude sources the helpers and cds to the call's folder; it reads no input, which is already read.
    # shellcheck source=hooks/guard-prelude.sh
    . "$HERE/guard-prelude.sh"
    # report_rows is a string test, no subprocess: it says whether protect-checks.sh has a report gate to run first.
    if [ "$tool" = Write ] && report_rows "$agent"; then :; else guard_context; fi
    for guard in protect-checks.sh map-guard.sh run-guard.sh; do
      run_guard "$guard"
      guard_context  # protect-checks may have been left to resolve it; map-guard and run-guard both need it
    done ;;
esac

case "$tool" in Read|Grep|Bash|WebSearch|WebFetch) run_guard secret-guard.sh ;; esac
exit 0
