#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() { make_repo; N_=0; }
teardown() { cleanup_repo; }

# task SLUG STATUS RISK ROUND STEPS [BASE] [WORKTREE]: write .tasks/SLUG/state.md, and plan.md with STEPS numbered
# lines under "## Steps" (no plan.md when STEPS is -). An empty ROUND writes no round key.
task() {
  local d=".tasks/$1" i
  mkdir -p "$d"
  {
    echo '---'
    echo "status: $2"
    echo "risk: $3"
    if [ -n "$4" ]; then echo "round: $4"; fi
    if [ -n "${6:-}" ]; then echo "base_sha: $6"; fi
    if [ -n "${7:-}" ]; then echo "worktree: $7"; fi
    echo '---'
    echo
    echo "body"
  } > "$d/state.md"
  if [ "$5" != - ]; then
    {
      echo "# Plan: x"
      echo
      echo "## Steps"
      for ((i = 1; i <= $5; i++)); do echo "$i. **Step $i** — thing"; echo "   - Why: because"; done
      echo
      echo "## Tests"
    } > "$d/plan.md"
  fi
}
# merged RISK STEPS ROUND...: one MERGED task of RISK with STEPS steps for each ROUND given (- for no round).
merged() {
  local risk=$1 steps=$2 r; shift 2
  for r in "$@"; do
    N_=$((N_ + 1))
    task "t$(printf %02d "$N_")" MERGED "$risk" "$([ "$r" = - ] && echo '' || echo "$r")" "$steps"
  done
}
fc() { run --separate-stderr "$BIN/quorum-forecast" "$@"; }
# stub_bin: a copy of bin/ and libexec/ under $BATS_TEST_TMPDIR/stub, to replace scripts in. Sets S to its bin/.
stub_bin() {
  mkdir "$BATS_TEST_TMPDIR/stub"
  cp -R "$BIN" "$BATS_TEST_TMPDIR/stub/bin"; cp -R "$REPO_ROOT/libexec" "$BATS_TEST_TMPDIR/stub/libexec"
  S="$BATS_TEST_TMPDIR/stub/bin"
}
# The time part when no used task has a build time. The line names how many tasks the time and the rounds come from
# whenever that is fewer than the count at its end.
NOHIST='; elapsed build time: not enough history (0 tasks with a build time); '

# T0 + MINUTE minutes is the committer time of a fixture commit.
T0=1700000000
# commit_at PARENT MINUTE [PARENT2]: print a new empty commit on PARENT's tree, committed MINUTE minutes after T0 (a
# merge when PARENT2 is given). Plumbing, so no checkout runs: Windows runs each git process slowly.
commit_at() {
  local args=(-p "$1")
  if [ -n "${3:-}" ]; then args+=(-p "$3"); fi
  GIT_COMMITTER_DATE="@$((T0 + $2 * 60)) +0000" git -c user.name=t -c user.email=t@example.com \
    commit-tree "$1^{tree}" "${args[@]}" -m x
}
# branch_at NAME BASE MINUTE...: branch NAME from BASE with one empty commit per MINUTE.
branch_at() {
  local name=$1 c=$2 m; shift 2
  for m in "$@"; do c=$(commit_at "$c" "$m"); done
  git update-ref "refs/heads/$name" "$c"
}
# timed SLUG MINUTE...: a MERGED MEDIUM task of 2 steps and round 1, with a base_sha and a feat/SLUG branch.
timed() {
  : "${BASE:=$(git rev-parse HEAD)}"
  task "$1" MERGED MEDIUM 1 2 "$BASE"
  local slug=$1; shift
  branch_at "feat/$slug" "$BASE" "$@"
}
# shim: count every git call in $GIT_LOG (git_shim first on PATH and in QUORUM_GIT_CANDIDATES).
shim() {
  git_shim "$BATS_TEST_TMPDIR/shim"
  export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  : > "$GIT_LOG"
  export PATH="$BATS_TEST_TMPDIR/shim:$PATH" QUORUM_GIT_CANDIDATES="$BATS_TEST_TMPDIR/shim/git"
}
# logged PATTERN: how many $GIT_LOG lines match PATTERN.
logged() { grep -c -e "$1" "$GIT_LOG" || true; }

@test "req1: wrong arguments exit 2 with one stderr line naming the argument and nothing on stdout" {
  local c word
  # "ARGUMENTS|WORD the stderr line must name" (an empty WORD: the count is what is wrong)
  for c in "|" "LOW|" "MEDIUM|" "medium 5|medium" "MEDIUM 0|'0'" "MEDIUM -1|'-1'" "MEDIUM x|'x'" "MEDIUM 5x|'5x'" "MEDIUM 5 x|'x'" \
           "--bogus 5|'--bogus'" "MEDIUM --bogus|'--bogus'" "MEDIUM 1.5|'1.5'"; do
    word=${c#*|}; c=${c%%|*}
    # shellcheck disable=SC2086  # the case is split into words on purpose
    fc $c
    [ "$status" -eq 2 ]
    [ -z "$output" ]
    [ "${#stderr_lines[@]}" -eq 1 ]
    [[ "$stderr" == quorum-forecast:*"usage: quorum-forecast LOW|MEDIUM|HIGH STEPS"* ]]
    [[ "$stderr" == *"$word"* ]]
  done
}

@test "req1: --help and -h print the header comment without its marks, and exit 0" {
  local want
  want=$(awk 'NR == 1 { next } /^#/ { sub(/^# ?/, ""); print; next } { exit }' "$BIN/quorum-forecast")
  for a in --help -h; do
    fc $a
    [ "$status" -eq 0 ]
    [ "$output" = "$want" ]
    [[ "$output" == *"quorum-forecast MEDIUM 5"* ]]
    [[ "$output" == *"not enough history"* ]]
    [[ "$output" != *"# "* ]]
    [[ "$output" != *"set -euo"* ]]
  done
}

@test "req1: a STEPS with a leading zero reads as a whole number" {
  merged MEDIUM 8 1 2 3
  fc MEDIUM 08
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 2 review rounds (1-3)${NOHIST}from 3 earlier MEDIUM tasks of 7-9 steps" ]
}

@test "req2: only MERGED tasks of the tier count, and only in folders with a valid name" {
  task a-ready READY MEDIUM 1 2
  task b-await AWAITING-HUMAN MEDIUM 1 2
  task c-halt HALTED MEDIUM 1 2
  task d-build BUILDING MEDIUM 1 2
  task e-other MERGED HIGH 1 2
  task f-m1 MERGED MEDIUM 1 2
  task f-m2 MERGED MEDIUM 2 2
  task f-m3 MERGED MEDIUM 3 2
  task "my notes" MERGED MEDIUM 9 2
  mkdir -p .tasks/no-state; echo x > .tasks/no-state/plan.md
  : > .tasks/.active
  # An unreadable file is skipped, not fatal. Windows and root still read it, and its READY status leaves it out.
  task g-locked READY MEDIUM 9 2
  chmod 000 .tasks/g-locked/state.md
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 2 review rounds (1-3)${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req2: a task reached through a link to a folder outside .tasks counts" {
  merged MEDIUM 2 1 2
  mkdir -p "$BATS_TEST_TMPDIR/ext"
  task linked MERGED MEDIUM 3 2
  mv .tasks/linked "$BATS_TEST_TMPDIR/ext/linked"
  if ln_links; then
    ln -s "$BATS_TEST_TMPDIR/ext/linked" .tasks/linked
  else
    MSYS2_ARG_CONV_EXCL='*' cmd /c "mklink /J $(cygpath -w "$PWD/.tasks/linked") $(cygpath -w "$BATS_TEST_TMPDIR/ext/linked")" >/dev/null
  fi
  [ -d .tasks/linked ]
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 2 review rounds (1-3)${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req2: run from a second worktree it reads the main tree's tasks" {
  merged MEDIUM 2 1 2 3
  git worktree add -q "$BATS_TEST_TMPDIR/wt2" -b side
  cd "$BATS_TEST_TMPDIR/wt2"
  [ ! -d .tasks ]
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 2 review rounds (1-3)${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req2: a repo path with a space works" {
  nest_repo "with space"
  merged MEDIUM 2 1 2 3
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 2 review rounds (1-3)${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req3: no quorum-state, quorum-plan or quorum-branch process starts" {
  local i
  for i in 1 2; do merged MEDIUM 2 1 2; merged MEDIUM 5 3 4; merged HIGH 5 9 -; done
  fc MEDIUM 5
  [ "$status" -eq 0 ]
  want=$output
  [[ "$want" == "Forecast: 3.5 review rounds (3-4)"* ]]
  stub_bin
  for s in quorum-state quorum-plan quorum-branch; do
    printf '#!/bin/sh\ntouch "%s/marker"\nexit 1\n' "$BATS_TEST_TMPDIR" > "$S/$s"
    chmod +x "$S/$s"
  done
  run --separate-stderr "$S/quorum-forecast" MEDIUM 5
  [ "$status" -eq 0 ]
  [ "$output" = "$want" ]
  [ ! -e "$BATS_TEST_TMPDIR/marker" ]
}

@test "req3: keys after the closing --- are not read, and a state.md without a leading --- is skipped" {
  local i
  merged MEDIUM 2 3 3 3
  for i in 1 2; do
    task "body$i" MERGED MEDIUM 3 2
    printf 'status: HALTED\nround: 9\n' >> ".tasks/body$i/state.md"
  done
  # A plan.md of 2 steps puts nohead in the band, and a first line that is no key leaves its keys for a reader that
  # wrongly reads a state.md without a leading ---.
  task nohead MERGED MEDIUM 9 2
  printf '# notes\nstatus: MERGED\nrisk: MEDIUM\nround: 9\n' > .tasks/nohead/state.md
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [[ "$output" == "Forecast: 3 review rounds (3-3)"* ]]
  [[ "$output" == *"from 5 earlier MEDIUM tasks"* ]]
}

@test "req3: double-quoted values read as unquoted" {
  local i
  for i in 1 2 3; do
    mkdir -p ".tasks/q$i"
    printf -- '---\nstatus: "MERGED"\nrisk: "MEDIUM"\nround: "3"\nbase_sha: null\nworktree: null\n---\n' > ".tasks/q$i/state.md"
  done
  # Unquoted values with a trailing comment or trailing blanks, then a backslash escape and a comment after quotes.
  mkdir -p .tasks/u1 .tasks/q4
  printf -- '---\nstatus: MERGED  \nrisk: MEDIUM # by hand\nround: 5 # by hand\n---\n' > .tasks/u1/state.md
  printf -- '---\nstatus: "MERG\\ED"\nrisk: "MEDIUM" # by hand\nround: "1" # by hand\n---\n' > .tasks/q4/state.md
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 3 review rounds (1-5)${NOHIST}from 5 earlier MEDIUM tasks; too few of 1-3 steps" ]
}

@test "req3: CRLF state.md and plan.md files read the same as LF ones" {
  local f
  merged MEDIUM 5 1 3 7
  fc MEDIUM 5
  [ "$status" -eq 0 ]
  want=$output
  for f in .tasks/*/state.md .tasks/*/plan.md; do
    awk '{ printf "%s\r\n", $0 }' "$f" > "$f.tmp" && mv "$f.tmp" "$f"
  done
  IFS= read -r first < .tasks/t01/state.md
  [[ $first == *$'\r' ]]
  fc MEDIUM 5
  [ "$status" -eq 0 ]
  [ "$output" = "$want" ]
  [ "$output" = "Forecast: 3 review rounds (1-7)${NOHIST}from 3 earlier MEDIUM tasks of 4-6 steps" ]
}

@test "req4: numbered lines outside the Steps section are not counted" {
  local h i
  # The heading after the section: one of level 2, then one of level 1.
  for h in '## Tests' '# Notes'; do
    for i in 1 2 3; do
      task "p$i" MERGED MEDIUM 1 5
      cat > ".tasks/p$i/plan.md" <<EOF
# Plan: x

1. a numbered line before the section
2. another one

## Steps
1. **One** — a
2. **Two** — b
3. **Three** — c
4. **Four** — d
5. **Five** — e
6. **Six** — f
2024 is a year, not a step
3.14 is a number, not a step

$h
7. after the next heading
8. and another
EOF
    done
    fc MEDIUM 6
    [ "$status" -eq 0 ]
    [ "$output" = "Forecast: 1 review rounds (1-1)${NOHIST}from 3 earlier MEDIUM tasks of 4-6 steps" ]
  done
}

@test "req4: indented numbered lines and ### subheads inside the section don't end it or add to it" {
  local i
  for i in 1 2 3; do
    task "p$i" MERGED MEDIUM 1 5
    cat > ".tasks/p$i/plan.md" <<'EOF'
# Plan: x

## Steps
1. **One** — a
   1. an indented one
   2. another indented one
### A subhead
   3. still indented
2. **Two** — b
3.\t**Three** — c
4.\t**Four** — d
   - Details:
     4. deeper
EOF
    # A tab after the dot counts too: the heredoc is literal, so write the tabs in.
    awk '{ gsub(/\\t/, "\t"); print }' ".tasks/p$i/plan.md" > plan.tmp && mv plan.tmp ".tasks/p$i/plan.md"
  done
  fc MEDIUM 4
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 1 review rounds (1-1)${NOHIST}from 3 earlier MEDIUM tasks of 4-6 steps" ]
}

@test "req4: a task with no plan.md counts in the tier fallback and never in a band" {
  merged MEDIUM 5 1 2
  merged MEDIUM - 3 4
  fc MEDIUM 5
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 2.5 review rounds (1-4)${NOHIST}from 4 earlier MEDIUM tasks; too few of 4-6 steps" ]
}

@test "req5: STEPS falls in the bands 1-3, 4-6, 7-9 and 10+, and tasks of that size use the band" {
  local c s label
  for c in 1:1-3 3:1-3 4:4-6 6:4-6 7:7-9 9:7-9 10:10+ 25:10+; do
    s=${c%%:*}; label=${c#*:}
    rm -rf .tasks; N_=0
    merged MEDIUM "$s" 1 2 3
    fc MEDIUM "$s"
    [ "$status" -eq 0 ]
    [ "$output" = "Forecast: 2 review rounds (1-3)${NOHIST}from 3 earlier MEDIUM tasks of $label steps" ]
  done
}

@test "req5: tasks one step over a band edge are not in that band" {
  local c s r
  for c in 3:4 4:3 6:7 7:6 9:10 10:9; do
    s=${c%%:*}; r=${c#*:}
    rm -rf .tasks; N_=0
    merged MEDIUM "$s" 1 2 3
    fc MEDIUM "$r"
    [ "$status" -eq 0 ]
    [[ "$output" == *"from 3 earlier MEDIUM tasks; too few of "* ]]
  done
}

@test "req5: a STEPS too large for bash arithmetic is in the band 10+" {
  local s
  merged MEDIUM 12 1 2 3
  # 2^64+1, which wraps to 1, and 2^63, which wraps to the smallest negative number.
  for s in 18446744073709551617 9223372036854775808; do
    fc MEDIUM "$s"
    [ "$status" -eq 0 ]
    [ "$output" = "Forecast: 2 review rounds (1-3)${NOHIST}from 3 earlier MEDIUM tasks of 10+ steps" ]
  done
}

@test "req5: 2 tasks in the band and 4 in the tier use the tier and say so" {
  merged MEDIUM 5 1 2
  merged MEDIUM 2 3 4
  fc MEDIUM 5
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 2.5 review rounds (1-4)${NOHIST}from 4 earlier MEDIUM tasks; too few of 4-6 steps" ]
}

@test "req5: 2 tasks in the tier print not enough history and exit 1" {
  merged MEDIUM 5 1 2
  merged HIGH 5 1 2 3
  fc MEDIUM 5
  [ "$status" -eq 1 ]
  [ "$output" = "Forecast: not enough history (2 earlier MEDIUM tasks)" ]
  # State files, but none of the asked tier.
  fc LOW 5
  [ "$status" -eq 1 ]
  [ "$output" = "Forecast: not enough history (0 earlier LOW tasks)" ]
}

@test "req5: with no .tasks folder the count is 0 and the exit 1" {
  fc MEDIUM 5
  [ "$status" -eq 1 ]
  [ "$output" = "Forecast: not enough history (0 earlier MEDIUM tasks)" ]
}

@test "req5: an empty .tasks/ gives not enough history with a count of 0" {
  mkdir .tasks
  fc MEDIUM 5
  [ "$status" -eq 1 ]
  [ "$output" = "Forecast: not enough history (0 earlier MEDIUM tasks)" ]
}

@test "req5: a .tasks/ with only .active and a folder with no state.md gives a count of 0" {
  mkdir -p .tasks/empty-one
  : > .tasks/.active
  # With no file to read, stdin is not read in its place.
  fc MEDIUM 5 <<< $'---\nstatus: MERGED\nrisk: MEDIUM\n---'
  [ "$status" -eq 1 ]
  [ "$output" = "Forecast: not enough history (0 earlier MEDIUM tasks)" ]
}

@test "req6: the median and the range of the rounds" {
  merged MEDIUM 2 1 3 7
  fc MEDIUM 2
  [ "$output" = "Forecast: 3 review rounds (1-7)${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
  rm -rf .tasks; N_=0
  merged MEDIUM 2 2 2 3 4
  fc MEDIUM 2
  [ "$output" = "Forecast: 2.5 review rounds (2-4)${NOHIST}from 4 earlier MEDIUM tasks of 1-3 steps" ]
  rm -rf .tasks; N_=0
  merged MEDIUM 2 2 2 4 4
  fc MEDIUM 2
  [ "$output" = "Forecast: 3 review rounds (2-4)${NOHIST}from 4 earlier MEDIUM tasks of 1-3 steps" ]
  rm -rf .tasks; N_=0
  # Rounds sort as numbers: 10 is above 3.
  merged MEDIUM 2 2 10 3
  fc MEDIUM 2
  [ "$output" = "Forecast: 3 review rounds (2-10)${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req6: a task with no round and a task with round 0 are left out of the rounds only" {
  merged MEDIUM 2 2 4 6 - 0 2nd
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 4 review rounds (2-6, from 3 tasks with a round)${NOHIST}from 6 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req6: no task with a round gives review rounds: no data" {
  merged MEDIUM 2 - - 0
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: review rounds: no data${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req9: stdout is one line in the line's shape, and holds no token" {
  merged MEDIUM 5 1 3 7
  fc MEDIUM 5
  [ "$status" -eq 0 ]
  [ "${#lines[@]}" -eq 1 ]
  [ -z "$stderr" ]
  [[ "$output" =~ ^Forecast:\ [0-9.]+\ review\ rounds\ \([0-9]+-[0-9]+\)\;\ elapsed\ build\ time:\ not\ enough\ history\ \(0\ tasks\ with\ a\ build\ time\)\;\ from\ [0-9]+\ earlier\ MEDIUM\ tasks\ of\ [0-9]+-?[0-9+]*\ steps$ ]]
  [[ "$output" != *token* ]]
}

@test "req9: the fallback line is one line in its shape, and holds no token" {
  merged MEDIUM 5 1 3
  merged MEDIUM 2 7
  fc MEDIUM 10
  [ "$status" -eq 0 ]
  [ "${#lines[@]}" -eq 1 ]
  [[ "$output" =~ ^Forecast:\ .*\;\ from\ 3\ earlier\ MEDIUM\ tasks\;\ too\ few\ of\ 10\+\ steps$ ]]
  [[ "$output" != *token* ]]
}

@test "req7: a base_sha that is not a commit name makes no git call and writes no file" {
  shim
  BASE=$(git rev-parse HEAD)
  task a MERGED MEDIUM 1 2 --output=out.txt
  branch_at feat/a "$BASE" 0 5
  timed b 0 10; timed c 0 20
  : > "$GIT_LOG"
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$(logged for-each-ref)" -eq 1 ]
  [ "$(logged '--output')" -eq 0 ]
  [ ! -e "$WORK/out.txt" ]
  [[ "$output" == *"from 3 earlier MEDIUM tasks"* ]]
}

@test "req7: one for-each-ref for the run and one git log per task with a base_sha and a branch" {
  shim
  timed a 0 10; timed b 0 20; timed c 0 30
  task d MERGED MEDIUM 1 2
  task e MERGED MEDIUM 1 2 "$BASE"
  : > "$GIT_LOG"
  fc HIGH 5
  [ "$status" -eq 1 ]
  local base_n; base_n=$(grep -c '' "$GIT_LOG")
  : > "$GIT_LOG"
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$(grep -c '' "$GIT_LOG")" -eq $((base_n + 4)) ]
  [ "$(logged for-each-ref)" -eq 1 ]
  [ "$(logged ' log ')" -eq 3 ]
  # With a git on PATH that doesn't run, every git call goes to the candidate through quorum-git.
  local full=$output
  mkdir "$BATS_TEST_TMPDIR/broken"
  printf '#!/bin/sh\nexit 1\n' > "$BATS_TEST_TMPDIR/broken/git"
  chmod +x "$BATS_TEST_TMPDIR/broken/git"
  PATH="$BATS_TEST_TMPDIR/broken:$PATH" fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "$full" ]
}

@test "req7: a well-formed base_sha git doesn't know counts for rounds only and the tasks after it still count" {
  BASE=$(git rev-parse HEAD)
  task a-unknown MERGED MEDIUM 1 2 0000000000000000000000000000000000000000
  branch_at feat/a-unknown "$BASE" 0 5
  timed b 0 10; timed c 0 20; timed d 0 30
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ "$output" = "Forecast: 1 review rounds (1-1); elapsed build time 20m (middle half 10m-30m, from 3 tasks with a build time); from 4 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req7: a merge of another branch into the task branch doesn't move the start" {
  local side c1 c2 mg
  BASE=$(git rev-parse HEAD)
  side=$(commit_at "$BASE" 1)
  c1=$(commit_at "$BASE" 10); c2=$(commit_at "$c1" 20); mg=$(commit_at "$c2" 30 "$side")
  git update-ref refs/heads/feat/m "$mg"
  task m MERGED MEDIUM 1 2 "$BASE"
  timed x 0 10; timed y 0 40
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [[ "$output" == *"; elapsed build time 20m (middle half 10m-40m); "* ]]
}

@test "req7: feat/<slug> wins over fix/<slug>, and fix/<slug> is found when no feat/ branch exists" {
  BASE=$(git rev-parse HEAD)
  timed a 0 10
  # b has both branches.
  timed b 0 40; branch_at fix/b "$BASE" 0 300
  # A short base_sha.
  task c MERGED MEDIUM 1 2 "$(git rev-parse --short "$BASE")"; branch_at feat/c "$BASE" 0 30
  # f has no round, and two branches that only hold the text feat/f.
  task f MERGED MEDIUM '' 2 "$BASE"
  branch_at fix/f "$BASE" 0 20
  branch_at feat/f-2 "$BASE" 0 500; branch_at wip/feat/f "$BASE" 0 600
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [[ "$output" == *"; elapsed build time 25m (middle half 15m-35m); "* ]]
}

@test "req7: a branch checked out in the task's worktree wins over feat/<slug>" {
  local wt
  BASE=$(git rev-parse HEAD)
  branch_at other "$BASE" 0 50
  git worktree add -q "$BATS_TEST_TMPDIR/wt" other
  wt=$(git_root "$BATS_TEST_TMPDIR/wt")
  task w MERGED MEDIUM 1 2 "$BASE" "$wt"
  branch_at feat/w "$BASE" 0 10
  timed x 0 20; timed y 0 30
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [[ "$output" == *"; elapsed build time 30m (middle half 20m-50m); "* ]]
}

@test "req7: a worktree folder that no longer exists falls back to feat/<slug>" {
  local wt
  shim
  BASE=$(git rev-parse HEAD)
  wt="$(git_root)/gone"
  mkdir "$wt"; rmdir "$wt"
  task d MERGED MEDIUM 1 2 "$BASE" "$wt"
  branch_at feat/d "$BASE" 0 5
  # "worktree: null" is no worktree, even where a folder named null exists.
  mkdir null
  task n MERGED MEDIUM 1 2 "$BASE" null
  branch_at feat/n "$BASE" 0 5
  merged MEDIUM 2 1
  : > "$GIT_LOG"
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$(logged 'log .*refs/heads/feat/d')" -eq 1 ]
  [ "$(logged 'log .*refs/heads/feat/n')" -eq 1 ]
}

@test "req7: a detached worktree folder gives no branch" {
  local wt
  shim
  BASE=$(git rev-parse HEAD)
  git worktree add -q --detach "$BATS_TEST_TMPDIR/wt" "$BASE"
  wt=$(git_root "$BATS_TEST_TMPDIR/wt")
  git worktree add -q "$BATS_TEST_TMPDIR/wt2" -b longer
  task d MERGED MEDIUM 1 2 "$BASE" "$wt"
  branch_at feat/d "$BASE" 0 5
  merged MEDIUM 2 1 1
  : > "$GIT_LOG"
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$(logged ' log ')" -eq 0 ]
}

@test "req7: a one-commit task and a task with no base_sha, a null base_sha or no branch count for rounds only" {
  shim
  BASE=$(git rev-parse HEAD)
  task one MERGED MEDIUM 1 2 "$BASE"; branch_at feat/one "$BASE" 5
  task nosha MERGED MEDIUM 1 2; branch_at feat/nosha "$BASE" 0 5
  task nullsha MERGED MEDIUM 1 2 null; branch_at feat/nullsha "$BASE" 0 5
  task nobr MERGED MEDIUM 1 2 "$BASE"
  timed x 0 10; timed y 0 20; timed z 0 30
  : > "$GIT_LOG"
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 1 review rounds (1-1); elapsed build time 20m (middle half 10m-30m, from 3 tasks with a build time); from 7 earlier MEDIUM tasks of 1-3 steps" ]
  [ "$(logged 'feat/nosha')" -eq 0 ]
  [ "$(logged 'feat/nullsha')" -eq 0 ]
  [ "$(logged 'feat/nobr')" -eq 0 ]
}

@test "req7: two commits at the same time and a tip older than the first commit count as 0m" {
  timed s 0 0
  timed n1 20 10; timed n2 20 10
  timed c 0 30
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [[ "$output" == *"; elapsed build time 0m (middle half 0m-15m); "* ]]
}

@test "req8: times of 10 to 50 minutes give the median and the quartiles of the lower and upper halves" {
  local m
  for m in 10 20 30 40 50; do timed "t$m" 0 "$m"; done
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 1 review rounds (1-1); elapsed build time 30m (middle half 15m-45m); from 5 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req8: six times follow the even-count rule" {
  local m
  for m in 10 20 30 40 50 60; do timed "t$m" 0 "$m"; done
  fc MEDIUM 2
  [[ "$output" == *"; elapsed build time 35m (middle half 20m-50m); "* ]]
}

@test "req8: one 3-day pause among five 1-hour tasks leaves the median and the quartiles at 1h" {
  local m
  for m in 1 2 3 4 5; do timed "t$m" 0 60; done
  timed pause 0 4320
  fc MEDIUM 2
  [[ "$output" == *"; elapsed build time 1h (middle half 1h-1h); "* ]]
}

@test "req8: 3 tasks for rounds but 2 for time print the rounds and not enough history for the time" {
  BASE=$(git rev-parse HEAD)
  task a MERGED MEDIUM 1 2 "$BASE"; branch_at feat/a "$BASE" 0 10
  task b MERGED MEDIUM 3 2 "$BASE"; branch_at feat/b "$BASE" 0 20
  task c MERGED MEDIUM 7 2 "$BASE"
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 3 review rounds (1-7); elapsed build time: not enough history (2 tasks with a build time); from 3 earlier MEDIUM tasks of 1-3 steps" ]
}
@test "req8: one task with a build time and one with a round are each named in the singular" {
  BASE=$(git rev-parse HEAD)
  task a MERGED MEDIUM 2 2 "$BASE"; branch_at feat/a "$BASE" 0 10
  task b MERGED MEDIUM '' 2; task c MERGED MEDIUM 0 2
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 2 review rounds (2-2, from 1 task with a round); elapsed build time: not enough history (1 task with a build time); from 3 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req9: the full line is one line in its shape, and holds no token" {
  timed a 0 10; timed b 0 20; timed c 0 30
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "${#lines[@]}" -eq 1 ]
  [ -z "$stderr" ]
  [[ "$output" =~ ^Forecast:\ [0-9.]+\ review\ rounds\ \([0-9]+-[0-9]+\)\;\ elapsed\ build\ time\ [0-9dhm\ ]+\ \(middle\ half\ [0-9dhm\ ]+-[0-9dhm\ ]+\)\;\ from\ 3\ earlier\ MEDIUM\ tasks\ of\ 1-3\ steps$ ]]
  [[ "$output" != *token* ]]
}

@test "req9: the rounds name their own count when it is smaller than N" {
  merged MEDIUM 2 0 1 2 3
  fc MEDIUM 2
  [ "$output" = "Forecast: 2 review rounds (1-3, from 3 tasks with a round)${NOHIST}from 4 earlier MEDIUM tasks of 1-3 steps" ]
  rm -rf .tasks; N_=0
  merged MEDIUM 2 2 - 0
  fc MEDIUM 2
  [ "$output" = "Forecast: 2 review rounds (2-2, from 1 task with a round)${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req9: the time names its own count when it is smaller than N" {
  timed a 0 10; timed b 0 20; timed c 0 30
  task d MERGED MEDIUM 1 2
  fc MEDIUM 2
  [ "$output" = "Forecast: 1 review rounds (1-1); elapsed build time 20m (middle half 10m-30m, from 3 tasks with a build time); from 4 earlier MEDIUM tasks of 1-3 steps" ]
}

@test "req9: 45 minutes shows as 45m, 60 as 1h and 130 as 2h 10m" {
  timed a 0 45; timed b 0 60; timed c 0 130
  fc MEDIUM 2
  [[ "$output" == *"; elapsed build time 1h (middle half 45m-2h 10m); "* ]]
}

@test "req9: 1440 minutes shows as 1d, 1500 and 1559 as 1d 1h and 4560 as 3d 4h" {
  # 1559 minutes is 1d 1h 59m: the minutes are dropped, not rounded.
  timed a 0 1440; timed b 0 1559; timed c 0 4560
  fc MEDIUM 2
  [[ "$output" == *"; elapsed build time 1d 1h (middle half 1d-3d 4h); "* ]]
  rm -rf .tasks
  timed d 0 1500; timed e 0 1500; timed f 0 1500
  fc MEDIUM 2
  [[ "$output" == *"; elapsed build time 1d 1h (middle half 1d 1h-1d 1h); "* ]]
}

@test "req9: an even-count median of 10m and 25m shows as 18m" {
  timed a 0 5; timed b 0 10; timed c 0 25; timed d 0 30
  fc MEDIUM 2
  [[ "$output" == *"; elapsed build time 18m (middle half 8m-28m); "* ]]
  # 16.5 minutes shows as 17m: a half goes up, also from an even minute.
  rm -rf .tasks
  timed e 0 5; timed f 0 10; timed g 0 23; timed h 0 30
  fc MEDIUM 2
  [[ "$output" == *"; elapsed build time 17m (middle half 8m-27m); "* ]]
}

@test "req1: run outside any git repository it exits 3 with one stderr line and nothing on stdout" {
  cd "$BATS_TEST_TMPDIR"
  mkdir outside && cd outside
  fc MEDIUM 5
  [ "$status" -eq 3 ]
  [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [[ "$stderr" == *"main working tree"* ]]
}

@test "req1: --help names the state.md keys it reads and shows a sample line with a build time" {
  local k flat shape
  fc --help
  for k in status risk round base_sha worktree; do [[ "$output" == *"\`$k\`"* ]]; done
  flat=$(printf '%s' "$output" | tr '\n' ' ' | tr -s ' ')  # the sample wraps over two help lines
  shape='Forecast: [0-9.]+ review rounds \([0-9]+-[0-9]+\); elapsed build time [0-9dhm ]+ \(middle half [0-9dhm ]+-[0-9dhm ]+\); from [0-9]+ earlier MEDIUM tasks of 4-6 steps'
  [[ "$flat" =~ $shape ]]
}
