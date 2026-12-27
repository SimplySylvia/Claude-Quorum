#!/usr/bin/env bats
load ../helpers

# Each case runs the runner with PATH holding only $FAKE: a grep that runs the real one by its full path, and #!/bin/sh
# fakes of bats, getconf and, when the case needs it, parallel. The fake bats logs its arguments, one per line, to
# $BATS_LOG. (Not a link to grep: where `ln -s` copies, as in Git Bash, a copy of grep.exe outside its folder can't
# load its DLLs with only $FAKE on PATH.)
setup() {
  # On Windows, run-bats.sh would hand these runs to bats-linux.sh: the cases here are about its own runs.
  export BATS_LINUX=native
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

@test "run-bats --per-file shows a retried line from a file that passed" {
  SUITE="$BATS_TEST_TMPDIR/suite"; mkdir -p "$SUITE"
  printf '%s\n' '@test "one" {' "  echo '# retried: Chrome hung: one' >&3" "  echo '# another line' >&3" '}' > "$SUITE/a.bats"
  run "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --per-file "$SUITE"
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | grep -c '^# retried: Chrome hung: one$')" -eq 1 ]
  [[ "$output" != *"another line"* ]]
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

# ran: the files a --per-file run's output says it ran, in order.
ran() { printf '%s\n' "$output" | awk '$1 == "ok" || $1 == "FAIL" { print $2 }'; }

@test "run-bats --shard splits the files by their seconds in the timings table, every file in one part" {
  per_file_fixture
  cd "$SUITE"
  touch d.bats e.bats
  # Heaviest first, each to the lighter part: a 50 to part 1; d 30 to part 2; e 25 to part 2 (30 < 50), now 55;
  # sub/b 20 to part 1 (50 < 55), now 70; sub/c, not listed and with no @test so 0, to part 2 (55 < 70).
  printf '# seconds\tfile\n50\ta.bats\n30\td.bats\n25\te.bats\n20\tsub/b.bats\n' > "$BATS_TEST_TMPDIR/t.tsv"
  run env QRB_TIMINGS="$BATS_TEST_TMPDIR/t.tsv" PATH="$FAKE:$PATH" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" \
    --per-file -j 1 --shard 1/2 .
  [ "$status" -eq 0 ]
  [ "$(ran)" = $'./a.bats\n./sub/b.bats' ]
  [[ "${output##*$'\n'}" == "2 files, 2 tests, 0 failed, in "*" s with -j 1" ]]
  run env QRB_TIMINGS="$BATS_TEST_TMPDIR/t.tsv" PATH="$FAKE:$PATH" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" \
    --per-file -j 1 --shard 2/2 .
  [ "$status" -eq 0 ]
  [ "$(ran)" = $'./d.bats\n./e.bats\n./sub/c.bats' ]

  # A part with no file says so and passes; a bad K/N is a usage error.
  run env QRB_TIMINGS=/nonexistent PATH="$FAKE:$PATH" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" \
    --per-file --shard 9/9 sub/b.bats
  [ "$status" -eq 0 ]
  [ "$output" = "shard 9/9: no files" ]
  for bad in 0/2 3/2 x 1/ /2 1/2/3 a/b; do
    run env PATH="$FAKE:$PATH" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --per-file --shard "$bad" .
    [ "$status" -eq 2 ] || { echo "--shard $bad gave $status: $output"; return 1; }
    [ "$output" = "run-bats.sh: --shard needs K/N with 1 <= K <= N, not '$bad'" ]
  done
}

@test "run-bats --timings turns a --per-file run's lines into the table --shard reads" {
  run "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --timings <<'OUT'
ok   tests/b.bats (7 s)
FAIL tests/a.bats (120 s)

== tests/a.bats (exit 1, 1 of 2 failed)
not ok 2 two
2 files, 3 tests, 1 failed, in 121 s with -j 4
OUT
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | grep -v '^#')" = $'120\ttests/a.bats\n7\ttests/b.bats' ]
}

# changed_fixture: a git repo at $CH, committed on main, with bin/a (which sources libexec/l.sh), bin/b, bin/c (which
# runs bin/a), and tests naming each: a.bats names a, b.bats b, c.bats c, other.bats nothing; and tests/helpers.bash.
changed_fixture() {
  CH="$BATS_TEST_TMPDIR/ch"
  mkdir -p "$CH/bin" "$CH/libexec" "$CH/tests/fixtures/data" "$CH/assets/src"
  cd "$CH"
  git init -q -b main
  printf '#!/bin/sh\n. "$HERE/../libexec/l.sh"\n' > bin/a
  printf '#!/bin/sh\n# mentions a in a comment, but runs nothing\n' > bin/b
  printf '#!/bin/sh\n"$HERE/a" "$@"\n' > bin/c
  printf 'x() { :; }\n' > libexec/l.sh
  printf 'row\n' > tests/fixtures/data/one.txt
  printf '@test "a" { "$BIN/a"; }\n' > tests/a.bats
  printf '@test "b" { "$BIN/b"; }\n' > tests/b.bats
  printf '@test "c" { "$BIN/c"; }\n' > tests/c.bats
  printf '@test "d" { cat "$FIX/data/one.txt"; }\n' > tests/d.bats
  printf '@test "other" { :; }\n' > tests/other.bats
  : > tests/helpers.bash
  git add -A
  git -c user.name=t -c user.email=t@example.com commit -q -m init
}
changed_list() { run "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --changed --base main --list; }

@test "run-bats --changed picks the test files that name a changed file or a script that runs it" {
  changed_fixture
  changed_list
  [ "$status" -eq 0 ]
  [ "$output" = "run-bats.sh: nothing changed since main" ]

  # A library: the script that sources it, the script that runs that one, and their tests. Not bin/b, whose comment
  # names a but doesn't run it by a path.
  echo '# changed' >> libexec/l.sh
  changed_list
  [ "$status" -eq 0 ]
  [ "$output" = $'tests/a.bats\ntests/c.bats' ]
  git checkout -q libexec/l.sh

  # A leaf script: its own test. A changed test file: itself. A fixture file: the tests naming its folder.
  echo '# changed' >> bin/b
  changed_list
  [ "$output" = 'tests/b.bats' ]
  git checkout -q bin/b
  echo '# changed' >> tests/other.bats
  changed_list
  [ "$output" = 'tests/other.bats' ]
  git checkout -q tests/other.bats
  echo 'row 2' >> tests/fixtures/data/one.txt
  changed_list
  [ "$output" = 'tests/d.bats' ]
  git checkout -q tests/fixtures/data/one.txt

  # Committed on a branch, and untracked, count too; tests/helpers.bash runs every test file.
  git checkout -q -b feat
  echo '# changed' >> bin/c
  git -c user.name=t -c user.email=t@example.com commit -qam c
  printf 'new\n' > notes.txt
  changed_list
  [ "$output" = 'tests/c.bats' ]
  echo '# changed' >> tests/helpers.bash
  changed_list
  [ "$output" = $'tests/a.bats\ntests/b.bats\ntests/c.bats\ntests/d.bats\ntests/other.bats' ]
  git checkout -q tests/helpers.bash

  # A change no test names: said, and nothing runs. Without --list, the picked files run as --per-file runs them.
  git checkout -q main; git branch -q -D feat
  changed_list
  [ "$status" -eq 0 ]
  [ "$output" = $'run-bats.sh: no test file names what changed since main:\n  notes.txt' ]
  rm notes.txt
  echo '# changed' >> bin/b
  per_file_fixture
  run env PATH="$FAKE:$PATH" "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --changed --base main -j 1
  [ "$status" -eq 0 ]
  [ "${output%%$'\n'*}" = "1 test files name what changed since main" ]
  [ "$(ran)" = 'tests/b.bats' ]

  # Usage errors.
  for args in "--base" "--frob" "--base nosuchref"; do
    # shellcheck disable=SC2086  # each case is a list of words
    run "$BASH" "$REPO_ROOT/assets/src/run-bats.sh" --changed $args
    [ "$status" -eq 2 ] || { echo "args '$args' gave $status: $output"; return 1; }
  done
}
