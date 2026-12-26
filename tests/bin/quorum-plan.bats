#!/usr/bin/env bats
load ../helpers

setup() {
  make_repo
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-active-task" --set demo
  cat > .tasks/demo/plan.md <<'MD'
# Plan: Export CSV

## Steps
1. **Add write_csv()** — `app/report.py` · requirements: 1
   - Reuses: `app/report.py:14` money()
   - Convention: no broad except

2. **Add the export command** — `app/report.py` · requirements: 1, 2
3. **Copy the summary test for export** — `tests/test_report.py` · requirements: 1 · mechanical
   - Reuses: `tests/test_report.py:9` the summary test's setup
4. **Document it** — `README.md` · requirements: 3

## Tests
1. not a step
MD
}
teardown() { cleanup_repo; }
qp() { "$BIN/quorum-plan" "$@"; }

@test "steps lists only the numbered lines under ## Steps" {
  [ "$(qp steps | tr '\n' ' ')" = "1 2 3 4 " ]
}

@test "a plan of 4 or more steps is built in slices, unless it's on the fast path" {
  qp sliced
  "$BIN/quorum-state" --task demo set fast true
  run qp sliced; [ "$status" -eq 1 ]
  "$BIN/quorum-state" --task demo set fast false
  python3 - <<'PY'
p = ".tasks/demo/plan.md"; s = open(p, encoding="utf-8", newline="").read(); s = s.replace("4. **Document it**", "- **Document it**")
open(p, "w", encoding="utf-8", newline="").write(s)
PY
  run qp sliced; [ "$status" -eq 1 ]
}

@test "next is the first step not built yet, and nothing once every step is" {
  [ "$(qp next)" = 1 ]
  "$BIN/quorum-state" --task demo push built_steps 1
  "$BIN/quorum-state" --task demo push built_steps 3
  [ "$(qp next)" = 2 ]
  "$BIN/quorum-state" --task demo push built_steps 2
  "$BIN/quorum-state" --task demo push built_steps 4
  run qp next; [ "$status" -eq 1 ]; [ -z "$output" ]
}

@test "mechanical reads the step's own line, and show prints the step with its details" {
  qp mechanical 3
  run qp mechanical 1; [ "$status" -eq 1 ]
  run qp show 1
  [ "${lines[0]}" = '1. **Add write_csv()** — `app/report.py` · requirements: 1' ]
  [ "${lines[2]}" = '   - Convention: no broad except' ]
  [ "${#lines[@]}" -eq 3 ]
  run qp show 9; [ "$status" -eq 2 ]
}

@test "indented fields and fences keep every step" {
  cat > .tasks/demo/plan.md <<'MD'
# Plan: Export CSV

## At a glance
- **Decide:** none

## Steps
1. **Add write_csv()** — `app/report.py` · requirements: 1
   - Why: the export needs one writer.
   - Depends on: none
   - Reuses: `app/report.py:14` money()
   - Commit: Add write_csv()
2. **Add the export command** — `app/report.py`, `app/old_export.py` (delete) · requirements: 1, 2
   - Why: users run the export from the CLI.
   - Depends on: step 1
   - Convention: no broad except
   - Trade-off: argparse over click, no new dependency
   - Commit: Add the export command
   - Kind: backend
   - Sketch:
     ```python
     # the subcommand
     def export(args):
     2. not a step
         write_csv(args.rows)
     ```
3. **Copy the summary test for export** — `tests/test_report.py` · requirements: 1 · mechanical
   - Why: the export needs the summary's coverage.
   - Depends on: step 2
   - Commit: Test export
   - Diff: `tests/test_report.py`
     ```diff
      def test_summary():
     +def test_export():
     ```
4. **Document it** — `README.md` · requirements: 3
   - Why: the README lists every command.
   - Depends on: steps 2, 3
   - Commit: Document export

## Tests
1. not a step
MD
  [ "$(qp steps | tr '\n' ' ')" = "1 2 3 4 " ]
  qp sliced
  run qp show 2
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = '2. **Add the export command** — `app/report.py`, `app/old_export.py` (delete) · requirements: 1, 2' ]
  [ "${lines[1]}" = '   - Why: users run the export from the CLI.' ]
  [ "${lines[2]}" = '   - Depends on: step 1' ]
  [ "${lines[5]}" = '   - Commit: Add the export command' ]
  [ "${lines[8]}" = '     ```python' ]
  [ "${lines[9]}" = '     # the subcommand' ]
  [ "${lines[11]}" = '     2. not a step' ]
  [ "${lines[13]}" = '     ```' ]
  [ "${#lines[@]}" -eq 14 ]
  [ "$(printf '%s\n' "$output" | grep -c 'Copy the summary test\|test_summary')" -eq 0 ]
}

@test "show and mechanical read the first step of a large plan" {
  big_plan() {
    awk -v mark="$1" 'BEGIN {
      pad = sprintf("%95s", ""); gsub(/ /, "x", pad)
      print "# Plan: Big"; print ""; print "1. not a step"; print ""; print "## Steps"
      print "1. **First** — `a.sh` · requirements: 1" mark
      print "   - Why: first"
      for (s = 2; s <= 300; s++) {
        print s ". **Step " s "** — `b.sh` · requirements: 1"
        for (i = 1; i <= 40; i++) print "   - " pad
      }
      print ""; print "## Tests"; print "301. not a step"
    }' > .tasks/demo/plan.md
  }
  first='1. **First** — `a.sh` · requirements: 1'
  big_plan ""
  [ "$(wc -c < .tasks/demo/plan.md)" -gt 1100000 ]
  for i in $(seq 20); do
    run qp show 1
    [ "$status" -eq 0 ]
    [ "$output" = "$first"$'\n''   - Why: first' ]
  done
  QP="$BIN/quorum-plan"
  run bash -c '"$0" show 301 2>/dev/null' "$QP"
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  for i in 1 2 3 4 5; do run qp mechanical 1; [ "$status" -eq 1 ]; done
  big_plan " · mechanical"
  for i in 1 2 3 4 5; do run qp mechanical 1; [ "$status" -eq 0 ]; done
  awk 'BEGIN {
    pad = sprintf("%95s", ""); gsub(/ /, "x", pad)
    print "# Plan: Long step"; print ""; print "## Steps"
    print "1. **Long** — `a.sh` · requirements: 1 · mechanical"
    for (i = 1; i <= 2000; i++) print "   - " pad
    print "2. **Short** — `b.sh` · requirements: 1"
  }' > .tasks/demo/plan.md
  run qp mechanical 1
  [ "$status" -eq 0 ]
}

@test "--help lists every command with no active task and no plan" {
  check_help() {
    for c in steps sliced next 'mechanical N' 'show N'; do
      [[ "$output" == *"quorum-plan [--task SLUG] $c"* ]] || { echo "no command $c"; return 1; }
    done
    for d in "the numbers of plan.md's steps" 'exit 0 if the plan is built a step at a time' \
      "the first step not yet in state.md's built_steps" 'exit 0 if step N is marked' "step N's text" \
      'Without --task, the slug comes from quorum-active-task'; do
      [[ "$output" == *"$d"* ]] || { echo "no description: $d"; return 1; }
    done
    [[ "$output" != *'Bash 3.2'* ]] || { echo 'help shows Bash 3.2'; return 1; }
    [[ "$output" != *'set -euo'* ]] || { echo 'help shows set -euo'; return 1; }
    if grep -q '^#' <<< "$output"; then echo 'help has a # line'; return 1; fi
  }
  away=$(mktemp -d)
  for f in --help -h; do
    run bash -c 'cd "$1" && "$2/quorum-plan" "$3"' _ "$away" "$BIN" "$f"
    [ "$status" -eq 0 ]; check_help
  done
  rm -rf "$away"
  rm .tasks/demo/plan.md
  for f in --help -h; do
    run qp "$f"; [ "$status" -eq 0 ]; check_help
  done
  run qp bogus
  [ "$status" -eq 2 ]
  [ "$output" = 'quorum-plan: usage: quorum-plan [--task SLUG] steps | sliced | next | mechanical N | show N | steps-in-range RANGE' ]
}

@test "--help after --task prints the command list" {
  for f in --help -h; do
    run qp --task demo "$f"
    [ "$status" -eq 0 ]
    for c in steps sliced next 'mechanical N' 'show N'; do
      [[ "$output" == *"quorum-plan [--task SLUG] $c"* ]] || { echo "$f: no command $c"; return 1; }
    done
    [ "$output" = "$(qp --help)" ]
  done
}

# steps-in-range: the plan a diff-mode reviewer actually needs.

gitc() { git -c user.name=t -c user.email=t@example.com "$@"; }

@test "steps-in-range prints the title and only the steps whose files the range touches" {
  mkdir -p app tests
  echo one > app/report.py
  echo one > README.md
  gitc add -A && gitc commit -qm one
  echo two >> app/report.py
  gitc commit -qam two
  run qp steps-in-range HEAD~1..HEAD
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = '# Plan: Export CSV' ]
  [ "${lines[1]}" = '## Steps' ]
  [ "${lines[2]}" = '1. **Add write_csv()** — `app/report.py` · requirements: 1' ]
  [ "${lines[3]}" = '   - Reuses: `app/report.py:14` money()' ]
  [ "${lines[4]}" = '   - Convention: no broad except' ]
  [ "${lines[5]}" = '2. **Add the export command** — `app/report.py` · requirements: 1, 2' ]
  [ "${#lines[@]}" -eq 6 ]  # bats drops the blank line between the two steps
  # The blank line is really there: the steps read as a plan, not as one run-on list.
  qp steps-in-range HEAD~1..HEAD > "$BATS_TEST_TMPDIR/out.md"
  [ -z "$(awk '/^2[.] / { print prev; exit } { prev = $0 }' "$BATS_TEST_TMPDIR/out.md")" ]
}

@test "steps-in-range reads the files after a bold title with no dash, and none in the title" {
  printf '%s\n' '# Plan: x' '' '## Steps' '1. **Change it.** Files: `app/a.py` (new) · requirements: 1' \
    '2. **Say why `app/a.py` changed** — `NOTES.md` · requirements: 1' > .tasks/demo/plan.md
  mkdir -p app
  echo one > app/a.py
  gitc add -A && gitc commit -qm one
  echo two >> app/a.py
  gitc commit -qam two
  run qp steps-in-range HEAD~1..HEAD
  [ "$status" -eq 0 ]
  [ "${lines[2]}" = '1. **Change it.** Files: `app/a.py` (new) · requirements: 1' ]
  [ "${#lines[@]}" -eq 3 ]
}

@test "steps-in-range leaves out the plan's other sections and the steps the range doesn't touch" {
  echo one > README.md
  gitc add -A && gitc commit -qm one
  echo two >> README.md
  gitc commit -qam two
  run qp steps-in-range HEAD~1..HEAD
  [ "$status" -eq 0 ]
  [ "${lines[2]}" = '4. **Document it** — `README.md` · requirements: 3' ]
  [ "${#lines[@]}" -eq 3 ]
  [[ "$output" != *"## Tests"* ]]
  [[ "$output" != *"not a step"* ]]
}

@test "steps-in-range prints nothing and exits 1 when no step names a changed file" {
  echo one > other.txt
  gitc add -A && gitc commit -qm one
  echo two >> other.txt
  gitc commit -qam two
  run qp steps-in-range HEAD~1..HEAD
  [ "$status" -eq 1 ]
  [ -z "$output" ]
}

@test "steps-in-range keeps a step that names the old path of a renamed file" {
  mkdir -p app
  echo one > app/report.py
  gitc add -A && gitc commit -qm one
  gitc mv app/report.py app/reporting.py
  gitc commit -qm rename
  run qp steps-in-range HEAD~1..HEAD
  [ "$status" -eq 0 ]
  [[ "$output" == *'1. **Add write_csv()**'* ]]
}

@test "steps-in-range keeps a step that names the folder a changed file sits in" {
  # UTF-8 and no newline translation: Windows' default for open() reads the plan's em dash as three other characters.
  python3 - <<'PY'
p = ".tasks/demo/plan.md"; s = open(p, encoding="utf-8", newline="").read()
s = s.replace("4. **Document it** — `README.md`", "4. **Document it** — `docs`")
open(p, "w", encoding="utf-8", newline="").write(s)
PY
  mkdir -p docs
  echo one > docs/guide.md
  gitc add -A && gitc commit -qm one
  echo two >> docs/guide.md
  gitc commit -qam two
  run qp steps-in-range HEAD~1..HEAD
  [ "$status" -eq 0 ]
  [[ "$output" == *'4. **Document it**'* ]]
  [[ "$output" != *'1. **Add write_csv()**'* ]]
}

@test "steps-in-range needs a range, and never takes one for an option" {
  run qp steps-in-range; [ "$status" -eq 2 ]
  run qp steps-in-range --output=/tmp/x; [ "$status" -eq 2 ]
  run qp steps-in-range no-such-ref..HEAD; [ "$status" -eq 2 ]
  [[ "$output" == *"git diff"* ]]
}
