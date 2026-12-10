#!/usr/bin/env bash
# Run bats with the given arguments, in parallel when it can be.
#
#   assets/src/run-bats.sh [bats args]                 e.g. assets/src/run-bats.sh -r tests/
#   assets/src/run-bats.sh --per-file [-j N] PATH...   e.g. assets/src/run-bats.sh --per-file tests/
#
# Runs `bats --jobs N ARGS` when `parallel --version` reports GNU parallel (which bats needs for --jobs) and
# N, from `getconf _NPROCESSORS_ONLN`, is a positive integer; plain `bats ARGS` otherwise. Bash 3.2 compatible.
#
# --per-file runs each .bats file under the PATHs (files, or folders searched recursively) as its own
# `bats -T -F tap FILE`, N at a time (default: the CPU count, else 4), without GNU parallel. It prints one line as
# each file ends, then each failing test's TAP lines in file order, then a summary line, and exits 1 when a file
# failed or printed no plan, 2 on a usage error, 0 otherwise. Tests in different files run at the same time, so use
# it only on files that don't share state outside their own temporary folders (this repo's tests/ don't).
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

# shellcheck disable=SC2016  # the script xargs runs is single-quoted: its child bash expands it
per_file() {
  local jobs paths=() files out i f rc tests failed total=0 bad=0 nfiles=0 status=0 start
  case "$n" in '' | *[!0-9]* | 0) jobs=4 ;; *) jobs=$n ;; esac
  while [ $# -gt 0 ]; do
    case "$1" in
      -j)
        [ $# -ge 2 ] || { echo "run-bats.sh: -j needs a number" >&2; exit 2; }
        case "$2" in '' | *[!0-9]* | 0) echo "run-bats.sh: -j needs a positive number, not '$2'" >&2; exit 2 ;; esac
        jobs=$2; shift 2 ;;
      -*) echo "run-bats.sh: --per-file takes -j N and paths, not '$1'" >&2; exit 2 ;;
      *) paths+=("$1"); shift ;;
    esac
  done
  [ "${#paths[@]}" -gt 0 ] || { echo "usage: run-bats.sh --per-file [-j N] PATH..." >&2; exit 2; }
  files=$(find "${paths[@]}" -type f -name '*.bats' | LC_ALL=C sort) || exit 2
  [ -n "$files" ] || { echo "run-bats.sh: no .bats file under ${paths[*]}" >&2; exit 2; }
  out=$(mktemp -d) || exit 2
  # shellcheck disable=SC2064  # $out is fixed now
  trap "rm -rf '$out'" EXIT
  start=$(date +%s)
  i=0
  while IFS= read -r f; do printf '%s\0%s\0' "$i" "$f"; i=$((i + 1)); done <<EOF |
$files
EOF
    QRB_OUT=$out QRB_BATS=$bats xargs -0 -n 2 -P "$jobs" "$BASH" -c '
      s=$(date +%s)
      if [ "$QRB_BATS" = bats ]; then bats -T -F tap "$2"; else "$BASH" "$QRB_BATS" -T -F tap "$2"; fi \
        > "$QRB_OUT/$1.tap" 2>&1
      rc=$?
      echo "$rc" > "$QRB_OUT/$1.rc"
      if [ "$rc" -eq 0 ] && grep -q "^1\.\.[0-9]" "$QRB_OUT/$1.tap"; then w=ok; else w=FAIL; fi
      printf "%-4s %s (%s s)\n" "$w" "$2" "$(( $(date +%s) - s ))"' _
  i=0
  while IFS= read -r f; do
    nfiles=$((nfiles + 1))
    rc=$(cat "$out/$i.rc" 2>/dev/null) || rc=1
    tests=$(sed -n 's/^1\.\.\([0-9][0-9]*\)$/\1/p' "$out/$i.tap" | head -n 1)
    failed=$(grep -c '^not ok ' "$out/$i.tap")
    total=$((total + ${tests:-0})); bad=$((bad + failed))
    if [ "$rc" != 0 ] || [ -z "$tests" ]; then
      status=1
      echo
      if [ -n "$tests" ]; then echo "== $f (exit $rc, $failed of $tests failed)"
      else echo "== $f (exit $rc, no plan line)"; fi
      if [ -n "$tests" ] && [ "$failed" -gt 0 ]; then
        awk '/^not ok / { p = 1; print; next } /^(ok|not ok) / { p = 0 } p && /^#/' "$out/$i.tap"
      else
        cat "$out/$i.tap"
      fi
    fi
    i=$((i + 1))
  done <<EOF
$files
EOF
  echo
  echo "$nfiles files, $total tests, $bad failed, in $(( $(date +%s) - start )) s with -j $jobs"
  exit "$status"
}

if [ "${1:-}" = --per-file ]; then shift; per_file "$@"; fi

if parallel --version 2>/dev/null | grep -q 'GNU parallel'; then
  case "$n" in
    '' | *[!0-9]*) ;;
    *[1-9]*) run_bats --jobs "$n" "$@" ;;
  esac
fi
run_bats "$@"
