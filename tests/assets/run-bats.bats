#!/usr/bin/env bats
load ../helpers

# Each case runs the runner with PATH holding only $FAKE: a grep that runs the real one by its full path, and #!/bin/sh
# fakes of bats, getconf and, when the case needs it, parallel. The fake bats logs its arguments, one per line, to
# $BATS_LOG. (Not a link to grep: where `ln -s` copies, as in Git Bash, a copy of grep.exe outside its folder can't
# load its DLLs with only $FAKE on PATH.)
setup() {
  FAKE="$BATS_TEST_TMPDIR/fake"
  mkdir -p "$FAKE"
  printf '#!/bin/sh\nexec "%s" "$@"\n' "$(command -v grep)" > "$FAKE/grep"
  chmod +x "$FAKE/grep"
  BATS_LOG="$BATS_TEST_TMPDIR/bats.log"
  printf '#!/bin/sh\nfor a in "$@"; do printf "%%s\\n" "$a"; done > "%s"\n' "$BATS_LOG" > "$FAKE/bats"
  chmod +x "$FAKE/bats"
}

# fake NAME BODY: write $FAKE/NAME, a #!/bin/sh script running BODY.
fake() { printf '#!/bin/sh\n%s\n' "$2" > "$FAKE/$1"; chmod +x "$FAKE/$1"; }

# runner: run the runner under PATH=$FAKE with the arguments `-r tests/` and `a b`, then print what bats got.
runner() {
  rm -f "$BATS_LOG"
  PATH="$FAKE" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" -r tests/ 'a b' || return 1
  cat "$BATS_LOG"
}

SERIAL=$'-r\ntests/\na b'

@test "run-bats uses --jobs only when GNU parallel is on PATH and the CPU count is a positive integer" {
  # GNU parallel and 6 CPUs: bats --jobs 6, then the same arguments.
  fake parallel 'echo "GNU parallel 20240122"'
  fake getconf 'echo 6'
  run runner
  [ "$status" -eq 0 ]
  [ "$output" = $'--jobs\n6\n'"$SERIAL" ]

  # A parallel that isn't GNU parallel: plain bats.
  fake parallel 'echo "parallel from moreutils"'
  run runner
  [ "$status" -eq 0 ]
  [ "$output" = "$SERIAL" ]

  # No parallel on PATH: plain bats.
  rm -f "$FAKE/parallel"
  run runner
  [ "$status" -eq 0 ]
  [ "$output" = "$SERIAL" ]

  # GNU parallel, but getconf fails, prints 0, or prints something that isn't a number: plain bats.
  fake parallel 'echo "GNU parallel 20240122"'
  fake getconf 'exit 1'
  run runner
  [ "$status" -eq 0 ]
  [ "$output" = "$SERIAL" ]
  fake getconf 'echo 0'
  run runner
  [ "$status" -eq 0 ]
  [ "$output" = "$SERIAL" ]
  fake getconf 'echo 4x'
  run runner
  [ "$status" -eq 0 ]
  [ "$output" = "$SERIAL" ]
}

@test "run-bats runs npm's bats script by its path when bats is npm's launcher" {
  # npm's layout: the launcher, with node_modules/bats/bin/bats beside it. The script logs a marker, then its arguments.
  mkdir -p "$FAKE/node_modules/bats/bin"
  printf '#!/bin/sh\n{ echo npm-script; for a in "$@"; do printf "%%s\\n" "$a"; done; } > "%s"\n' "$BATS_LOG" \
    > "$FAKE/node_modules/bats/bin/bats"
  fake getconf 'echo 6'
  run runner
  [ "$status" -eq 0 ]
  [ "$output" = "npm-script"$'\n'"$SERIAL" ]
  fake parallel 'echo "GNU parallel 20240122"'
  run runner
  [ "$status" -eq 0 ]
  [ "$output" = "npm-script"$'\n--jobs\n6\n'"$SERIAL" ]
}

# per_file_fixture: $SUITE holds a.bats, sub/b.bats and sub/c.bats, and $FAKE's bats prints TAP by the file's name:
# a name with "bad" fails its second test, one with "noplan" prints nothing and exits 0, any other passes one test.
# It logs its arguments to $BATS_LOG.<file name>.
per_file_fixture() {
  SUITE="$BATS_TEST_TMPDIR/suite"
  mkdir -p "$SUITE/sub"
  touch "$SUITE/a.bats" "$SUITE/sub/b.bats" "$SUITE/sub/c.bats" "$SUITE/sub/notes.txt"
  fake bats 'for f; do :; done; n=${f##*/}; printf "%s\n" "$@" > "'"$BATS_LOG"'.$n"
case $n in
  *bad*) printf "1..2\nok 1 one\nnot ok 2 two\n# (in test file %s, line 3)\n#   failed\n" "$f"; exit 1 ;;
  *noplan*) exit 0 ;;
  *) printf "1..1\nok 1 one\n" ;;
esac'
}

@test "run-bats --per-file runs each .bats file once, lists every failure in file order, and sums up" {
  per_file_fixture
  run env PATH="$FAKE:$PATH" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --per-file -j 2 "$SUITE"
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | grep -c '^ok ')" -eq 3 ]
  [[ "${output##*$'\n'}" == "3 files, 3 tests, 0 failed, in "*" s with -j 2" ]]
  [ "$(cat "$BATS_LOG.a.bats")" = $'-T\n-F\ntap\n'"$SUITE/a.bats" ]
  [[ "$output" != *"=="* ]]

  mv "$SUITE/sub/b.bats" "$SUITE/sub/bad.bats"; mv "$SUITE/a.bats" "$SUITE/a-noplan.bats"
  run env PATH="$FAKE:$PATH" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --per-file -j 2 "$SUITE"
  [ "$status" -eq 1 ]
  report=${output#*$'\n\n'}
  [ "$report" = "== $SUITE/a-noplan.bats (exit 0, no plan line)

== $SUITE/sub/bad.bats (exit 1, 1 of 2 failed)
not ok 2 two
# (in test file $SUITE/sub/bad.bats, line 3)
#   failed

${output##*$'\n'}" ]
  [[ "${output##*$'\n'}" == "3 files, 3 tests, 1 failed, in "*" s with -j 2" ]]
  [ "$(printf '%s\n' "$output" | grep -c '^FAIL ')" -eq 2 ]
}

@test "run-bats --per-file refuses a bad -j, an option it doesn't take, no path, and a path with no .bats file" {
  per_file_fixture
  for args in "-j 0 $SUITE" "-j x $SUITE" "-j" "-T $SUITE" "" "$SUITE/sub/notes.txt"; do
    # shellcheck disable=SC2086  # each case is a list of words
    run env PATH="$FAKE:$PATH" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --per-file $args
    [ "$status" -eq 2 ] || { echo "args '$args' gave $status: $output"; return 1; }
    [[ "$output" == "run-bats.sh: "* || "$output" == "usage: "* ]]
  done
  [ ! -e "$BATS_LOG.a.bats" ]
}
