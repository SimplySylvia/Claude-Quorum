#!/usr/bin/env bash
# Run bats with the given arguments, in parallel when it can be.
#
#   assets/src/run-bats.sh [bats args]                 e.g. assets/src/run-bats.sh -r tests/
#   assets/src/run-bats.sh --per-file [-j N] [--shard K/N] PATH...   e.g. assets/src/run-bats.sh --per-file tests/
#   assets/src/run-bats.sh --changed [--base REF] [--list] [-j N]    e.g. assets/src/run-bats.sh --changed
#   assets/src/run-bats.sh --timings < OUTPUT-OF-A-PER-FILE-RUN > tests/timings.tsv
#
# Runs `bats --jobs N ARGS` when `parallel --version` reports GNU parallel (which bats needs for --jobs) and
# N, from `getconf _NPROCESSORS_ONLN`, is a positive integer; plain `bats ARGS` otherwise. Bash 3.2 compatible.
#
# --per-file runs each .bats file under the PATHs (files, or folders searched recursively) as its own
# `bats -T -F tap FILE`, N at a time (default: the CPU count, else 4), without GNU parallel. It prints one line as
# each file ends, then each failing test's TAP lines in file order and any test's `# retried: ` lines (which say that
# it tried something again), then a summary line, and exits 1 when a file failed or printed no plan, 2 on a usage
# error, 0 otherwise. Tests in different files run at the same time, so use it only on files that don't share state
# outside their own temporary folders (this repo's tests/ don't).
#
# --shard K/N (1 <= K <= N) runs only the Kth of N parts of those files, for CI jobs that split the suite between
# them. Each file weighs its seconds in tests/timings.tsv (in the runner's repo; $QRB_TIMINGS names another), found
# by its path as given (run from the repo's top, as `tests/`), or for a file not listed there, 8 seconds per @test.
# Files go to parts heaviest first, each to the lightest part so far (ties to the lower part), so the jobs take
# about as long, and the N parts together are every file once. A stale table only makes the parts less even.
# --timings reads a --per-file run's output on stdin and prints a new table.
#
# --changed runs, the same way, only the test files a change can affect: the files changed since the merge base of
# HEAD and REF (default: origin/main, else main), committed or not, and untracked files. A changed .bats file is
# run. Any other changed file is known by its name (`quorum-state`, `git-probe.sh`; for a file under a fixtures/
# folder, the name of its folder there). A shell script in bin/, hooks/, libexec/ or assets/src/ that runs or sources
# it by a path (the name right after a /, as in "$HERE/quorum-state" or ../libexec/git-probe.sh) is changed too, and
# so on, so a change to a library reaches every script that uses it. Then every test file that names one runs. A
# change to tests/helpers.bash runs every test file. --list prints the test files and runs none. It is for the
# edit-and-test loop: it reads names, not code, so run the whole suite (CI does) before merging.
#
# Where `bats` is npm's launcher (Windows: a `bats` script with node_modules/bats/bin/bats beside it), it runs that
# bats script with this bash instead. npm's launcher starts bats from a C:\ path, and there bats 1.13's DEBUG trap
# forks a subshell for each command it traces, which made each test several times slower under Git Bash.
set -u

# On Windows, a run that runs tests goes to a Linux container instead: assets/src/bats-linux.sh, where the whole suite
# takes about a minute instead of hours, and which runs this script here when Docker isn't there. --list, --shard and
# --timings stay here. BATS_LINUX=native keeps every run here: CI's Windows jobs set it, since they test Git Bash.
case "$(uname -s 2>/dev/null)" in
  MINGW* | MSYS* | CYGWIN*)
    if [ "${BATS_LINUX:-}" != native ] && [ "${1:-}" != --timings ]; then
      case " $* " in
        *" --list "* | *" --shard "*) ;;
        *) d=.; case "$0" in */*) d=${0%/*} ;; esac; exec "$BASH" "$d/bats-linux.sh" "$@" ;;
      esac
    fi ;;
esac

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

# Under Git Bash the temp folder can be an 8.3 short path (C:\Users\RUNNER~1\..., for a user name over 8
# characters, as on GitHub's Windows runners), while git names the same folder in its long form, so the hooks don't
# see a test's files as inside its repo. The tests run from the long form.
if command -v cygpath >/dev/null 2>&1; then
  if w=$(cygpath -w "${TMPDIR:-/tmp}" 2>/dev/null) && l=$(cygpath -w -l "$w" 2>/dev/null) && [ "$l" != "$w" ]; then
    TMPDIR=$(cygpath -u "$l"); export TMPDIR
  fi
fi

# shellcheck disable=SC2016  # the script xargs runs is single-quoted: its child bash expands it
per_file() {
  local jobs paths=() files out i f rc tests failed total=0 bad=0 nfiles=0 status=0 start shard=''
  case "$n" in '' | *[!0-9]* | 0) jobs=4 ;; *) jobs=$n ;; esac
  while [ $# -gt 0 ]; do
    case "$1" in
      -j)
        [ $# -ge 2 ] || { echo "run-bats.sh: -j needs a number" >&2; exit 2; }
        case "$2" in '' | *[!0-9]* | 0) echo "run-bats.sh: -j needs a positive number, not '$2'" >&2; exit 2 ;; esac
        jobs=$2; shift 2 ;;
      --shard)
        [ $# -ge 2 ] || { echo "run-bats.sh: --shard needs K/N" >&2; exit 2; }
        shard=$2; shift 2 ;;
      -*) echo "run-bats.sh: --per-file takes -j N, --shard K/N and paths, not '$1'" >&2; exit 2 ;;
      *) paths+=("$1"); shift ;;
    esac
  done
  [ "${#paths[@]}" -gt 0 ] || { echo "usage: run-bats.sh --per-file [-j N] [--shard K/N] PATH..." >&2; exit 2; }
  files=$(find "${paths[@]}" -type f -name '*.bats' | LC_ALL=C sort) || exit 2
  [ -n "$files" ] || { echo "run-bats.sh: no .bats file under ${paths[*]}" >&2; exit 2; }
  if [ -n "$shard" ]; then
    files=$(shard_of "$shard" "$files") || exit 2
    if [ -z "$files" ]; then echo "shard $shard: no files"; exit 0; fi
  fi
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
    # Shown for a passing file too: a test that needed a second try should be seen.
    grep '^# retried: ' "$out/$i.tap"
    if [ "$rc" != 0 ] || [ -z "$tests" ]; then
      status=1
      echo
      if [ -n "$tests" ]; then echo "== $f (exit $rc, $failed of $tests failed)"
      else echo "== $f (exit $rc, no plan line)"; fi
      if [ -n "$tests" ] && [ "$failed" -gt 0 ]; then
        awk '/^not ok / { p = 1; print; next } /^(ok|not ok) / { p = 0 } p && /^#/ && !/^# retried: /' "$out/$i.tap"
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

TAB=$(printf '\t')
TIMINGS=${QRB_TIMINGS:-"$(cd "${0%/*}/../.." 2>/dev/null && pwd)/tests/timings.tsv"}

# shard_of K/N FILES: the lines of FILES (paths of .bats files) in part K of N, in their order in FILES.
shard_of() {
  local k=${1%%/*} parts=${1#*/} i=0 f w weights=''
  case "$1" in */*) ;; *) k='' ;; esac
  case "$k/$parts" in
    *[!0-9/]* | /* | */ | */*/*) echo "run-bats.sh: --shard needs K/N with 1 <= K <= N, not '$1'" >&2; return 2 ;;
  esac
  if [ "$k" -lt 1 ] || [ "$k" -gt "$parts" ]; then
    echo "run-bats.sh: --shard needs K/N with 1 <= K <= N, not '$1'" >&2; return 2
  fi
  # "WEIGHT<TAB>INDEX<TAB>PATH", heaviest first, then each file to the lightest part; print part K's, in FILES order.
  while IFS= read -r f; do
    w=''
    if [ -f "$TIMINGS" ]; then w=$(awk -F '\t' -v f="${f#./}" '$2 == f { print $1; exit }' "$TIMINGS"); fi
    case "$w" in '' | *[!0-9]*) w=$(( $(grep -c '^@test ' "$f") * 8 )) ;; esac
    weights="$weights$w$TAB$i$TAB$f"$'\n'; i=$((i + 1))
  done <<< "$2"
  printf '%s' "$weights" | LC_ALL=C sort -t "$TAB" -k1,1nr -k2,2n | awk -F '\t' -v k="$k" -v n="$parts" '
    {
      best = 1
      for (p = 2; p <= n; p++) if (load[p] < load[best]) best = p
      load[best] += $1
      if (best == k) keep[$2] = $3
    }
    END { for (i in keep) print i "\t" keep[i] }' | LC_ALL=C sort -n | cut -f 2-
}

# changed [--base REF] [--list] [-j N]: see --changed above.
changed() {
  local base='' list='' pass=() top mb changed names more grown code tests re
  while [ $# -gt 0 ]; do
    case "$1" in
      --base) [ $# -ge 2 ] || { echo "run-bats.sh: --base needs a ref" >&2; exit 2; }; base=$2; shift 2 ;;
      --list) list=1; shift ;;
      -j) [ $# -ge 2 ] || { echo "run-bats.sh: -j needs a number" >&2; exit 2; }; pass+=(-j "$2"); shift 2 ;;
      *) echo "run-bats.sh: --changed takes --base REF, --list and -j N, not '$1'" >&2; exit 2 ;;
    esac
  done
  top=$(git rev-parse --show-toplevel 2>/dev/null) ||
    { echo "run-bats.sh: --changed needs a git checkout" >&2; exit 2; }
  cd "$top" || exit 2
  if [ -z "$base" ]; then
    if git rev-parse -q --verify origin/main >/dev/null; then base=origin/main; else base=main; fi
  fi
  mb=$(git merge-base HEAD "$base" 2>/dev/null) || { echo "run-bats.sh: no merge base with '$base'" >&2; exit 2; }
  # Every changed path: committed since the merge base, staged, unstaged, or untracked.
  # (git's line-ending warnings, on stderr, are left out.)
  changed=$({ git diff --name-only "$mb" --; git ls-files --others --exclude-standard; } 2>/dev/null | LC_ALL=C sort -u)
  if [ -z "$changed" ]; then echo "run-bats.sh: nothing changed since $base"; exit 0; fi
  if printf '%s\n' "$changed" | grep -qx 'tests/helpers.bash'; then
    tests=$(find tests -type f -name '*.bats' | LC_ALL=C sort)
  else
    # The names: each changed file's name, or for one under a fixtures/ folder, its folder there.
    names=$(printf '%s\n' "$changed" | grep -v '\.bats$' |
      sed -e 's#^.*/fixtures/\([^/]*\)/.*#\1#' -e 's#^.*/##' | LC_ALL=C sort -u)
    code=$(git ls-files -- bin hooks libexec assets/src | grep -Ev '\.(json|js|ts|tsx|py|md)$')
    # Grow the names by every script that runs or sources one by a path, until none is new.
    while [ -n "$names" ] && [ -n "$code" ]; do
      re="/($(printf '%s\n' "$names" | sed 's/[][\.*^$+?(){}|/]/\\&/g' | paste -sd '|' -))([^A-Za-z0-9_.-]|\$)"
      more=$(printf '%s\n' "$code" | tr '\n' '\0' | xargs -0 grep -lE -e "$re" -- 2>/dev/null |
        sed 's#^.*/##' | LC_ALL=C sort -u)
      grown=$(printf '%s\n%s\n' "$names" "$more" | grep -v '^$' | LC_ALL=C sort -u)
      [ "$grown" != "$names" ] || break
      names=$grown
    done
    tests=$({
      printf '%s\n' "$changed" | grep '\.bats$' | while IFS= read -r f; do [ -f "$f" ] && printf '%s\n' "$f"; done
      if [ -n "$names" ]; then find tests -type f -name '*.bats' -print0 | xargs -0 grep -lwF -e "$names" --; fi
    } | LC_ALL=C sort -u)
  fi
  if [ -z "$tests" ]; then
    echo "run-bats.sh: no test file names what changed since $base:"
    printf '%s\n' "$changed" | sed 's/^/  /'
    exit 0
  fi
  if [ -n "$list" ]; then printf '%s\n' "$tests"; exit 0; fi
  echo "$(printf '%s\n' "$tests" | grep -c .) test files name what changed since $base"
  # shellcheck disable=SC2046  # one test file per line, and test paths hold no spaces
  per_file ${pass[@]+"${pass[@]}"} $(printf '%s\n' "$tests")
}

if [ "${1:-}" = --per-file ]; then shift; per_file "$@"; fi
if [ "${1:-}" = --changed ]; then shift; changed "$@"; fi
if [ "${1:-}" = --timings ]; then
  printf "# seconds\tfile: each test file's time in a full run, for run-bats.sh --shard to balance CI jobs by.\n"
  printf '# Refresh from a run: assets/src/run-bats.sh --per-file -j 4 tests/ | assets/src/run-bats.sh --timings'
  printf ' > tests/timings.tsv\n'
  # A --per-file line: "ok   tests/x.bats (12 s)" or "FAIL tests/x.bats (12 s)".
  awk '($1 == "ok" || $1 == "FAIL") && $2 ~ /\.bats$/ && $NF == "s)" {
    t = $(NF - 1); sub(/^\(/, "", t); print t "\t" $2
  }' |
    LC_ALL=C sort -t "$TAB" -k2,2
  exit 0
fi

if parallel --version 2>/dev/null | grep -q 'GNU parallel'; then
  case "$n" in
    '' | *[!0-9]*) ;;
    *[1-9]*) run_bats --jobs "$n" "$@" ;;
  esac
fi
run_bats "$@"
