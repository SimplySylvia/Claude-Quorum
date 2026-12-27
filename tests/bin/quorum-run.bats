#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() { make_repo; }
teardown() { cleanup_repo; }

@test "enter marks a session, sessions lists it with when it started, and leave removes it" {
  "$BIN/quorum-run" enter s1
  [ -f .tasks/.run-sessions/s1 ]
  run "$BIN/quorum-run" sessions; [ "$status" -eq 0 ]
  [[ "$output" =~ ^s1$'\t'[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]
  "$BIN/quorum-run" leave s1
  [ ! -e .tasks/.run-sessions/s1 ]
  [ -z "$("$BIN/quorum-run" sessions)" ]
}

@test "a bad session id or command is refused" {
  run "$BIN/quorum-run" enter '../x'; [ "$status" -eq 2 ]
  run "$BIN/quorum-run" leave;        [ "$status" -eq 2 ]
  run "$BIN/quorum-run" nope;         [ "$status" -eq 2 ]
}

@test "enter records --until and --yes below the start time, in either order" {
  "$BIN/quorum-run" enter s1 --until review --yes
  "$BIN/quorum-run" enter s2 --yes --until review
  for s in s1 s2; do
    [ "$(wc -l < ".tasks/.run-sessions/$s" | tr -d ' ')" = 3 ]
    [[ "$(sed -n 1p ".tasks/.run-sessions/$s")" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]
    [ "$(sed -n 2p ".tasks/.run-sessions/$s")" = "until review" ]
    [ "$(sed -n 3p ".tasks/.run-sessions/$s")" = "yes" ]
  done
  for stage in spec plan build review blind pr; do
    "$BIN/quorum-run" enter s3 --until "$stage"
    [ "$(sed -n 2p .tasks/.run-sessions/s3)" = "until $stage" ]
    [ "$(wc -l < .tasks/.run-sessions/s3 | tr -d ' ')" = 2 ]
  done
  "$BIN/quorum-run" enter s4 --yes
  [ "$(sed -n 2p .tasks/.run-sessions/s4)" = "yes" ]
  [ "$(wc -l < .tasks/.run-sessions/s4 | tr -d ' ')" = 2 ]
}

@test "enter with no flags writes the start time alone, and sessions prints the session and the time only" {
  "$BIN/quorum-run" enter s1
  [ "$(wc -l < .tasks/.run-sessions/s1 | tr -d ' ')" = 1 ]
  [[ "$(cat .tasks/.run-sessions/s1)" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]
  "$BIN/quorum-run" enter s2 --until review --yes
  run "$BIN/quorum-run" sessions; [ "$status" -eq 0 ]
  [ "${#lines[@]}" -eq 2 ]
  [[ "${lines[0]}" =~ ^s1$'\t'[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]
  [[ "${lines[1]}" =~ ^s2$'\t'[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]
}

@test "enter refuses an unknown stage, --until with no stage, and an unknown argument, and leaves the marker as it was" {
  "$BIN/quorum-run" enter s1 --until plan
  printf 'sentinel\n' > .tasks/.run-sessions/s1
  run "$BIN/quorum-run" enter s1 --until nope
  [ "$status" -eq 2 ]; [[ "$output" == quorum-run:* ]]
  [ "$(cat .tasks/.run-sessions/s1)" = "sentinel" ]
  run "$BIN/quorum-run" enter s1 --until
  [ "$status" -eq 2 ]; [[ "$output" == quorum-run:* ]]
  [ "$(cat .tasks/.run-sessions/s1)" = "sentinel" ]
  run "$BIN/quorum-run" enter s1 --yes --until
  [ "$status" -eq 2 ]; [[ "$output" == quorum-run:* ]]
  [ "$(cat .tasks/.run-sessions/s1)" = "sentinel" ]
  run "$BIN/quorum-run" enter s1 --bogus
  [ "$status" -eq 2 ]; [[ "$output" == quorum-run:* ]]
  [ "$(cat .tasks/.run-sessions/s1)" = "sentinel" ]
  run "$BIN/quorum-run" enter s1 --yes extra
  [ "$status" -eq 2 ]; [[ "$output" == quorum-run:* ]]
  [ "$(cat .tasks/.run-sessions/s1)" = "sentinel" ]
  run "$BIN/quorum-run" enter fresh --until nope
  [ "$status" -eq 2 ]
  [ ! -e .tasks/.run-sessions/fresh ]
}

@test "escalated adds its line to a marker once, sessions still prints line 1, and enter writes the marker afresh" {
  "$BIN/quorum-run" enter s1 --until review --yes
  "$BIN/quorum-run" escalated s1
  "$BIN/quorum-run" escalated s1
  [ "$(wc -l < .tasks/.run-sessions/s1 | tr -d ' ')" = 4 ]
  [ "$(sed -n 2p .tasks/.run-sessions/s1)" = "until review" ]
  [ "$(sed -n 3p .tasks/.run-sessions/s1)" = "yes" ]
  [ "$(sed -n 4p .tasks/.run-sessions/s1)" = "escalated" ]
  run "$BIN/quorum-run" sessions; [ "$status" -eq 0 ]
  [[ "$output" =~ ^s1$'\t'[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]
  "$BIN/quorum-run" enter s1
  [ "$(wc -l < .tasks/.run-sessions/s1 | tr -d ' ')" = 1 ]
  "$BIN/quorum-run" escalated s1
  "$BIN/quorum-run" leave s1
  [ ! -e .tasks/.run-sessions/s1 ]
}

@test "escalated writes nothing for a session with no marker, and refuses a bad session id" {
  run "$BIN/quorum-run" escalated fresh; [ "$status" -eq 0 ]; [ -z "$output" ]
  [ ! -e .tasks/.run-sessions/fresh ]
  run "$BIN/quorum-run" escalated;        [ "$status" -eq 2 ]
  run "$BIN/quorum-run" escalated '../x'; [ "$status" -eq 2 ]
}

# A start-time line, as enter writes line 1.
is_start_time() { [[ "$1" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]; }

@test "saved: enter writes research, no-research, deep-research deep and models lines below until and yes, in a fixed order" {
  "$BIN/quorum-run" enter s1 --models --deep-research deep --no-research --research --yes --until build
  is_start_time "$(sed -n 1p .tasks/.run-sessions/s1)"
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'until build\nyes\nresearch\nno-research\ndeep-research deep\nmodels')" ]
  "$BIN/quorum-run" enter s2 --deep-research quick
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s2)" = "deep-research quick" ]
}

@test "saved: enter --deep-research with no level writes deep-research standard" {
  "$BIN/quorum-run" enter s1 --deep-research --yes
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'yes\ndeep-research standard')" ]
  "$BIN/quorum-run" enter s2 --deep-research
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s2)" = "deep-research standard" ]
}

@test "saved: enter with no flags on a marker with adopted keeps the saved lines, writes carried in its place, drops escalated and writes a new start time" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\r\nuntil review\r\nyes\r\nresearch\r\nescalated\r\nslug x\r\nstages 2\r\nadopted\r\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" enter s1
  line1=$(sed -n 1p .tasks/.run-sessions/s1)
  is_start_time "$line1"; [ "$line1" != "2001-01-01 00:00" ]
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'until review\nyes\nresearch\nslug x\nstages 2\ncarried')" ]
  [ ! -e .tasks/.run-sessions/.s1.tmp ]
}

@test "saved: enter on a marker with carried and adopted writes one carried line" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nyes\nslug x\ncarried\nadopted\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" enter s1
  [ "$(grep -cx carried .tasks/.run-sessions/s1)" = 1 ]
  [ "$(grep -cE '^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}$' .tasks/.run-sessions/s1)" = 1 ]
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'yes\nslug x\ncarried')" ]
}

@test "saved: enter with no flags on a marker with escalated and yes but no adopted writes the start time alone" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nyes\nslug x\nescalated\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" enter s1
  [ "$(wc -l < .tasks/.run-sessions/s1 | tr -d ' ')" = 1 ]
  is_start_time "$(cat .tasks/.run-sessions/s1)"
}

@test "saved: enter with a flag on a marker with adopted writes only that flag" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nuntil review\nyes\nslug x\nadopted\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" enter s1 --models
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "models" ]
}

@test "saved: stage counts 1, 2, 3" {
  "$BIN/quorum-run" enter s1 --yes
  for n in 1 2 3; do
    run "$BIN/quorum-run" stage s1; [ "$status" -eq 0 ]; [ -z "$output" ]
    [ "$(grep -c '^stages ' .tasks/.run-sessions/s1)" = 1 ]
    grep -qx "stages $n" .tasks/.run-sessions/s1
  done
  [ "$(sed -n 2p .tasks/.run-sessions/s1)" = "yes" ]
}

@test "saved: slug saves the slug, refuses Bad/Slug with exit 2, and saved prints every line but the start time" {
  "$BIN/quorum-run" enter s1 --until plan --yes
  "$BIN/quorum-run" slug s1 my-task
  "$BIN/quorum-run" slug s1 my-task.2
  [ "$(grep -c '^slug ' .tasks/.run-sessions/s1)" = 1 ]
  run "$BIN/quorum-run" slug s1 Bad/Slug
  [ "$status" -eq 2 ]; [[ "$output" == quorum-run:* ]]
  run "$BIN/quorum-run" saved s1
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'until plan\nyes\nslug my-task.2')" ]
}

@test "saved: saved strips the CR from each line" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\r\nyes\r\nslug x\r\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" saved s1 > "$WORK/saved.out"
  # Compared byte for byte: a command substitution can drop the CR on some shells.
  printf 'yes\nslug x\n' | cmp - "$WORK/saved.out"
}

@test "saved: slug with another slug on a carried marker drops yes, until and stages" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nuntil review\nyes\nresearch\nslug x\nstages 3\ncarried\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" slug s1 y
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'research\nslug y\ncarried')" ]
  # A carried marker with no saved slug drops them too.
  printf '2001-01-01 00:00\nuntil review\nyes\nstages 3\ncarried\n' > .tasks/.run-sessions/s2
  "$BIN/quorum-run" slug s2 y
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s2)" = "$(printf 'carried\nslug y')" ]
  # A marker written with --yes, not carried, keeps them.
  "$BIN/quorum-run" enter s3 --until review --yes
  "$BIN/quorum-run" stage s3
  "$BIN/quorum-run" slug s3 y
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s3)" = "$(printf 'until review\nyes\nstages 1\nslug y')" ]
}

@test "saved: slug with the saved slug on a carried marker keeps yes, until and stages" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nuntil review\nyes\nslug x\nstages 3\ncarried\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" slug s1 x
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'until review\nyes\nslug x\nstages 3\ncarried')" ]
}

@test "saved: slug, stage, saved and offered with no marker exit 1 and create nothing; a bad session id exits 2" {
  for cmd in "slug fresh x" "stage fresh" "saved fresh" "offered fresh"; do
    # shellcheck disable=SC2086
    run "$BIN/quorum-run" $cmd
    [ "$status" -eq 1 ]; [ -z "$output" ]
    [ ! -e .tasks/.run-sessions/fresh ]
  done
  [ -z "$(ls -A .tasks/.run-sessions 2>/dev/null)" ]
  for cmd in "slug ../x y" "stage ../x" "saved ../x" "offered ../x" "slug" "stage" "saved" "offered"; do
    # shellcheck disable=SC2086
    run "$BIN/quorum-run" $cmd
    [ "$status" -eq 2 ]
  done
}

@test "offered: appends the offered line once" {
  "$BIN/quorum-run" enter s1 --yes
  run "$BIN/quorum-run" offered s1; [ "$status" -eq 0 ]
  run "$BIN/quorum-run" offered s1; [ "$status" -eq 0 ]
  [ "$(grep -cx offered .tasks/.run-sessions/s1)" = 1 ]
  printf '2001-01-01 00:00\r\nyes\r\noffered\r\n' > .tasks/.run-sessions/s2
  "$BIN/quorum-run" offered s2
  [ "$(grep -c offered .tasks/.run-sessions/s2)" = 1 ]
}

@test "offered: lowers stages by one and never below 0" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nyes\nstages 2\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" offered s1
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'yes\nstages 1\noffered')" ]
  printf '2001-01-01 00:00\nstages 0\n' > .tasks/.run-sessions/s2
  "$BIN/quorum-run" offered s2
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s2)" = "$(printf 'stages 0\noffered')" ]
  printf '2001-01-01 00:00\nyes\n' > .tasks/.run-sessions/s3
  "$BIN/quorum-run" offered s3
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s3)" = "$(printf 'yes\noffered')" ]
}

@test "offered: enter with no flag keeps the saved lines, drops offered and appends carried" {
  "$BIN/quorum-run" enter s1 --until review --research
  "$BIN/quorum-run" slug s1 x
  "$BIN/quorum-run" stage s1
  "$BIN/quorum-run" stage s1
  "$BIN/quorum-run" offered s1
  "$BIN/quorum-run" enter s1
  is_start_time "$(sed -n 1p .tasks/.run-sessions/s1)"
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'until review\nresearch\nslug x\nstages 1\ncarried')" ]
  printf '2001-01-01 00:00\nyes\noffered\nadopted\n' > .tasks/.run-sessions/s2
  "$BIN/quorum-run" enter s2
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s2)" = "$(printf 'yes\ncarried')" ]
}

@test "offered: enter --yes after offered writes the marker afresh" {
  "$BIN/quorum-run" enter s1 --until plan
  "$BIN/quorum-run" offered s1
  "$BIN/quorum-run" enter s1 --yes
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "yes" ]
}

@test "offered: enter --until plan, slug s, offered, enter, slug s keeps until plan" {
  "$BIN/quorum-run" enter s1 --until plan
  "$BIN/quorum-run" slug s1 s
  "$BIN/quorum-run" offered s1
  "$BIN/quorum-run" enter s1
  "$BIN/quorum-run" slug s1 s
  run "$BIN/quorum-run" saved s1
  [ "$output" = "$(printf 'until plan\nslug s\ncarried')" ]
}

@test "saved: --switch-anyway is refused with exit 2 and the marker unchanged" {
  "$BIN/quorum-run" enter s1 --yes
  printf 'sentinel\n' > .tasks/.run-sessions/s1
  run "$BIN/quorum-run" enter s1 --switch-anyway
  [ "$status" -eq 2 ]; [[ "$output" == quorum-run:* ]]
  [ "$(cat .tasks/.run-sessions/s1)" = "sentinel" ]
  run "$BIN/quorum-run" enter s1 --deep-research extreme
  [ "$status" -eq 2 ]
  [ "$(cat .tasks/.run-sessions/s1)" = "sentinel" ]
}

# enter's fallback adoption after a clear: old-1 was cleared with a run marker, and new-1's transcript names old-1
# (clear_fixture).
@test "enter adopts then carries the old run's settings" {
  clear_fixture
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nuntil review\nyes\nslug x\n' > .tasks/.run-sessions/old-1
  git worktree add -q "$BATS_TEST_TMPDIR/wt" -b wt-branch
  cd "$BATS_TEST_TMPDIR/wt"
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=new-1 "$BIN/quorum-run" enter new-1
  cd "$WORK"
  [ "$status" -eq 0 ]
  [ "$stderr" = "Chat cleared · x found when you ran /quorum:run"$'\n''Next: /quorum:run' ]
  [ ! -e .tasks/.run-sessions/old-1 ]
  line1=$(sed -n 1p .tasks/.run-sessions/new-1)
  is_start_time "$line1"
  [ "$line1" != "2001-01-01 00:00" ]
  [ "$(sed -n '2,$p' .tasks/.run-sessions/new-1)" = "$(printf 'until review\nyes\nslug x\ncarried')" ]
  [ ! -e "$BATS_TEST_TMPDIR/wt/.tasks" ]
}

@test "enter refused adopts nothing" {
  clear_fixture
  mkdir -p .tasks/.run-sessions .tasks/.active-sessions
  printf '2001-01-01 00:00\nyes\n' > .tasks/.run-sessions/old-1
  printf 'demo\n' > .tasks/.active-sessions/old-1
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=new-1 "$BIN/quorum-run" enter new-1 --switch-anyway
  [ "$status" -eq 2 ]
  [[ "$stderr" != *"found by"* ]]
  [ "$(cat .tasks/.run-sessions/old-1)" = "$(printf '2001-01-01 00:00\nyes')" ]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.run-sessions/new-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
}

@test "run asked: appends leftovers-asked once, and saved prints it" {
  "$BIN/quorum-run" enter s1 --yes
  run "$BIN/quorum-run" asked s1; [ "$status" -eq 0 ]; [ -z "$output" ]
  "$BIN/quorum-run" asked s1
  [ "$(grep -cx leftovers-asked .tasks/.run-sessions/s1)" = 1 ]
  run "$BIN/quorum-run" saved s1; [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'yes\nleftovers-asked')" ]
}

@test "run asked: with no marker exits 1 and creates nothing" {
  run "$BIN/quorum-run" asked fresh; [ "$status" -eq 1 ]; [ -z "$output" ]
  [ ! -e .tasks/.run-sessions/fresh ]
}

@test "run asked: an invalid id exits 2 and writes nothing" {
  run "$BIN/quorum-run" asked '../x'; [ "$status" -eq 2 ]
  [ ! -e .tasks/x ]
  [ -z "$(ls -A .tasks/.run-sessions 2>/dev/null)" ]
}

@test "run asked: an enter with no flags on an adopted marker keeps the line" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nslug x\nleftovers-asked\nadopted\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" enter s1
  [ "$(sed -n '2,$p' .tasks/.run-sessions/s1)" = "$(printf 'slug x\nleftovers-asked\ncarried')" ]
}

@test "run asked: an enter on a marker without adopted drops the line" {
  mkdir -p .tasks/.run-sessions
  printf '2001-01-01 00:00\nslug x\nleftovers-asked\n' > .tasks/.run-sessions/s1
  "$BIN/quorum-run" enter s1
  [ "$(wc -l < .tasks/.run-sessions/s1 | tr -d ' ')" = 1 ]
}

@test "enter records --step after until, and .claude/quorum.json's step does the same" {
  "$BIN/quorum-run" enter s1 --yes --step --until plan
  [ "$("$BIN/quorum-run" saved s1)" = $'until plan\nstep\nyes' ]
  "$BIN/quorum-run" enter s2
  [ -z "$("$BIN/quorum-run" saved s2)" ]
  mkdir -p .claude; echo '{"step": true}' > .claude/quorum.json
  "$BIN/quorum-run" enter s2
  [ "$("$BIN/quorum-run" saved s2)" = step ]
  # A settings file that can't be read doesn't stop the run.
  echo '{' > .claude/quorum.json
  "$BIN/quorum-run" enter s2
  [ -z "$("$BIN/quorum-run" saved s2)" ]
}

@test "slug with another task drops the stage count, and the same one keeps it" {
  "$BIN/quorum-run" enter s1 --yes
  "$BIN/quorum-run" slug s1 a
  "$BIN/quorum-run" stage s1; "$BIN/quorum-run" stage s1
  "$BIN/quorum-run" slug s1 a
  [ "$("$BIN/quorum-run" saved s1)" = $'yes\nslug a\nstages 2' ]
  "$BIN/quorum-run" slug s1 b
  [ "$("$BIN/quorum-run" saved s1)" = $'yes\nslug b' ]
}
