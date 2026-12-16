#!/usr/bin/env bash
# PreToolUse hook: the three guards that watch Edit, Write, NotebookEdit and Bash, in one process.
#
# protect-checks.sh, map-guard.sh and run-guard.sh share a matcher, and each used to be its own hooks.json entry. So
# every Edit, Write, NotebookEdit and Bash call started three processes, read its stdin three times, ran a dozen jq
# calls, sourced the same four helpers three times, and resolved the active task three times (`quorum-active-task`,
# and the git probe before it). This does all of that once, through guard-prelude.sh, then runs each guard in a
# subshell, in the order they ran in before: protect-checks, map-guard, run-guard.
#
# A subshell, not a function call, so each guard keeps its own `block`, `in_repo` and `TREES` to itself: the three
# define those names differently, and sourcing them into one shell would let the last definition win. A subshell is
# a fork, not a process start, and it inherits the input, the helpers and whatever has been resolved by then.
#
# The task is resolved before the guards when it can be, so all three subshells inherit it. The exception is a
# report-writing agent's Write: protect-checks.sh refuses one outside every report folder by string tests alone,
# before any lookup, so for those this leaves the resolution to it and resolves afterwards for the other two.
#
# Two differences from three entries, both wanted:
#   - The first guard to block ends the hook, where before a call that broke two rules printed two refusals.
#   - map-guard.sh now resolves the task after task_session, as the other two always have, so all three read the
#     task of the session the call came from.
#
# Each guard is still its own script and still runs on its own: QUORUM_GUARD_DISPATCH tells it that this file has
# read the input for it. Without it, each reads its own, which is how the tests run them. On any failure to tell,
# every guard exits 0, as it did alone. Bash 3.2 compatible.
set -uo pipefail

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
# shellcheck source=hooks/guard-prelude.sh
. "$HERE/guard-prelude.sh"

# report_rows is a string test, no subprocess: it says whether protect-checks.sh has a report gate to run first.
if [ "$tool" = Write ] && report_rows "$agent"; then :; else guard_context; fi

# shellcheck disable=SC2034  # the guards sourced below read it; shellcheck can't follow a sourced variable name
QUORUM_GUARD_DISPATCH=1  # not exported: a subshell inherits it, a process a guard starts must not
for guard in protect-checks.sh map-guard.sh run-guard.sh; do
  [ -f "$HERE/$guard" ] || continue
  # shellcheck source=/dev/null
  ( . "$HERE/$guard" ) || exit $?
  guard_context  # protect-checks may have been left to resolve it; map-guard and run-guard both need it
done
exit 0
