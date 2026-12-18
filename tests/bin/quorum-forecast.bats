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
NOHIST='; elapsed build time: not enough history; '

@test "req1: wrong arguments exit 2 with one stderr line naming the argument and nothing on stdout" {
  local c word
  # "ARGUMENTS|WORD the stderr line must name" (an empty WORD: the count is what is wrong)
  for c in "|" "LOW|" "MEDIUM|" "medium 5|medium" "MEDIUM 0|'0'" "MEDIUM -1|'-1'" "MEDIUM x|'x'" "MEDIUM 5 x|'x'" \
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
  for i in 1 2; do merged MEDIUM 2 1; merged MEDIUM 5 3 4; merged HIGH 5 9 -; done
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

@test "req3: double-quoted values read as unquoted" {
  local i
  for i in 1 2 3; do
    mkdir -p ".tasks/q$i"
    printf -- '---\nstatus: "MERGED"\nrisk: "MEDIUM"\nround: "3"\nbase_sha: null\nworktree: null\n---\n' > ".tasks/q$i/state.md"
  done
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 3 review rounds (3-3)${NOHIST}from 3 earlier MEDIUM tasks; too few of 1-3 steps" ]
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
  local i
  for i in 1 2 3; do
    task "p$i" MERGED MEDIUM 1 5
    cat > ".tasks/p$i/plan.md" <<'EOF'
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

## Tests
7. after the next heading
8. and another
EOF
  done
  fc MEDIUM 6
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 1 review rounds (1-1)${NOHIST}from 3 earlier MEDIUM tasks of 4-6 steps" ]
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
   - Details:
     4. deeper
EOF
  done
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 1 review rounds (1-1)${NOHIST}from 3 earlier MEDIUM tasks of 1-3 steps" ]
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
  fc MEDIUM 5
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
}

@test "req6: a task with no round and a task with round 0 are left out of the rounds only" {
  merged MEDIUM 2 2 4 6 - 0
  fc MEDIUM 2
  [ "$status" -eq 0 ]
  [ "$output" = "Forecast: 4 review rounds (2-6)${NOHIST}from 5 earlier MEDIUM tasks of 1-3 steps" ]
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
  [[ "$output" =~ ^Forecast:\ [0-9.]+\ review\ rounds\ \([0-9]+-[0-9]+\)\;\ elapsed\ build\ time:\ not\ enough\ history\;\ from\ [0-9]+\ earlier\ MEDIUM\ tasks\ of\ [0-9]+-?[0-9+]*\ steps$ ]]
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
