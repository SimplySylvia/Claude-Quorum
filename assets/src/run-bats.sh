#!/usr/bin/env bash
# Run bats with the given arguments, in parallel when it can be.
#
#   assets/src/run-bats.sh [bats args]    e.g. assets/src/run-bats.sh -r tests/
#
# Runs `bats --jobs N ARGS` when `parallel --version` reports GNU parallel (which bats needs for --jobs) and
# N, from `getconf _NPROCESSORS_ONLN`, is a positive integer; plain `bats ARGS` otherwise. Bash 3.2 compatible.
#
# Where `bats` is npm's launcher (Windows: a `bats` script with node_modules/bats/bin/bats beside it), it runs that
# bats script with this bash instead. npm's launcher starts bats from a C:\ path, and there bats 1.13's DEBUG trap
# forks a subshell for each command it traces, which made each test several times slower under Git Bash.
set -u

bats=bats
b=$(command -v bats 2>/dev/null) || b=
case "$b" in
  */*) [ -f "${b%/*}/node_modules/bats/bin/bats" ] && bats="${b%/*}/node_modules/bats/bin/bats" ;;
esac
run_bats() {
  if [ "$bats" = bats ]; then exec bats "$@"; fi
  exec "$BASH" "$bats" "$@"
}

n=$(getconf _NPROCESSORS_ONLN 2>/dev/null) || n=
if parallel --version 2>/dev/null | grep -q 'GNU parallel'; then
  case "$n" in
    '' | *[!0-9]*) ;;
    *[1-9]*) run_bats --jobs "$n" "$@" ;;
  esac
fi
run_bats "$@"
