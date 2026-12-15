#!/usr/bin/env bats
load ../helpers

setup() {
  make_repo
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-active-task" --set demo
  cat > .tasks/demo/rd.md <<'MD'
# Export CSV

- **Risk tier:** MEDIUM

<!-- Template: say what the change is for.
     Delete this comment. -->

## Requirements

### The export

1. Write a CSV file of the summary.
1b. The file ends with one newline.

2. Add an export command to the CLI.

### The docs

3. Document the command in the README.

## Rollback plan

Revert the one commit.

## User goal for the blind test

Export last month's report.
MD
  cat > .tasks/demo/eval.md <<'MD'
# Checks: Export CSV

## Task checks

| # | Check | How |
| --- | --- | --- |
| 1 | the CSV is written | pytest |
| 1b | it ends with a newline | pytest |
| 2 | the command runs | by hand |
| 2, 3 | the help names the command | grep |
| 3 | the README names it | grep |

## Fast checks

| # | Check | How |
| --- | --- | --- |
| - | lint | shellcheck |

## Owed runs

None.
MD
  cat > .tasks/demo/plan.md <<'MD'
# Plan: Export CSV

## Steps
1. **Add write_csv()** — `app/report.py` · requirements: 1
2. **Document it** — `README.md` · requirements: 3
MD
}
teardown() { cleanup_repo; }
qrb() { "$BIN/quorum-review-brief" "$@"; }
gitc() { git -c user.name=t -c user.email=t@example.com "$@"; }

@test "--help prints the usage without running" {
  run qrb --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"quorum-review-brief [--task SLUG] [RANGE]"* ]]
  [[ "$output" == *"Bash 3.2 compatible."* ]]
}

@test "with no range it keeps every requirement and says so" {
  run qrb
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"Brief of .tasks/demo/rd.md and .tasks/demo/eval.md: every requirement."* ]]
  [[ "$output" == *"1. Write a CSV file of the summary."* ]]
  [[ "$output" == *"1b. The file ends with one newline."* ]]
  [[ "$output" == *"2. Add an export command to the CLI."* ]]
  [[ "$output" == *"3. Document the command in the README."* ]]
}

@test "the title, the risk tier and both requirement groups survive" {
  run qrb
  [[ "$output" == *"# Export CSV"* ]]
  [[ "$output" == *"- **Risk tier:** MEDIUM"* ]]
  [[ "$output" == *"### The export"* ]]
  [[ "$output" == *"### The docs"* ]]
}

@test "the HTML comments, the rollback plan, the blind-test goal, the fast checks and the owed runs are left out" {
  run qrb
  [[ "$output" != *"Delete this comment"* ]]
  [[ "$output" != *"say what the change is for"* ]]
  [[ "$output" != *"## Rollback plan"* ]]
  [[ "$output" != *"Revert the one commit"* ]]
  [[ "$output" != *"## User goal for the blind test"* ]]
  [[ "$output" != *"Export last month's report"* ]]
  [[ "$output" != *"## Fast checks"* ]]
  [[ "$output" != *"shellcheck"* ]]
  [[ "$output" != *"## Owed runs"* ]]
}

@test "a fenced code block's own <!-- is not read as a comment" {
  cat >> .tasks/demo/rd.md <<'MD'

## Notes

```html
<!-- the banner markup -->
<p>hi</p>
```

After the fence.
MD
  run qrb
  [[ "$output" == *"<p>hi</p>"* ]]
  [[ "$output" == *"After the fence."* ]]
}

@test "--requirements keeps the listed numbers and drops the rest" {
  run qrb --requirements 1
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"requirements 1 and their checks."* ]]
  [[ "$output" == *"1. Write a CSV file of the summary."* ]]
  [[ "$output" != *"2. Add an export command"* ]]
  [[ "$output" != *"3. Document the command"* ]]
}

@test "a sub-requirement is kept by its number, letters and all" {
  run qrb --requirements 1b
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"requirements 1 and their checks."* ]]
  [[ "$output" == *"1. Write a CSV file of the summary."* ]]
  [[ "$output" == *"1b. The file ends with one newline."* ]]
}

@test "a ### group is printed only when a requirement under it is kept" {
  run qrb --requirements 3
  [[ "$output" == *"### The docs"* ]]
  [[ "$output" != *"### The export"* ]]
  run qrb --requirements 1
  [[ "$output" == *"### The export"* ]]
  [[ "$output" != *"### The docs"* ]]
}

@test "the list reads in order however it was written" {
  run qrb --requirements '3, 1'
  [[ "${lines[0]}" == *"requirements 1,3 and their checks."* ]]
}

@test "a check row is kept when its first cell names a kept requirement" {
  run qrb --requirements 1
  [[ "$output" == *"| 1 | the CSV is written | pytest |"* ]]
  [[ "$output" == *"| 1b | it ends with a newline | pytest |"* ]]
  [[ "$output" != *"| 2 | the command runs"* ]]
  [[ "$output" != *"the README names it"* ]]
}

@test "a row whose cell names several requirements is kept when any of them is" {
  run qrb --requirements 3
  [[ "$output" == *"| 2, 3 | the help names the command | grep |"* ]]
  [[ "$output" == *"| 3 | the README names it | grep |"* ]]
  [[ "$output" != *"| 1 | the CSV is written"* ]]
}

@test "the table's header and separator stay, so the rows still read as a table" {
  run qrb --requirements 1
  [[ "$output" == *"| # | Check | How |"* ]]
  [[ "$output" == *"| --- | --- | --- |"* ]]
  [[ "$output" == *"## Task checks"* ]]
}

@test "a range keeps the requirements its plan steps claim" {
  mkdir -p app
  echo one > app/report.py
  echo one > README.md
  gitc add -A && gitc commit -qm one
  echo two >> app/report.py
  gitc commit -qam two
  run qrb HEAD~1..HEAD
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"requirements 1 and their checks."* ]]
  [[ "$output" == *"1. Write a CSV file of the summary."* ]]
  [[ "$output" != *"3. Document the command"* ]]
}

@test "a range that touches no plan step keeps every requirement and says why" {
  echo one > other.txt
  gitc add -A && gitc commit -qm one
  echo two >> other.txt
  gitc commit -qam two
  run qrb HEAD~1..HEAD
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"every requirement: the range HEAD~1..HEAD touches no plan step."* ]]
  [[ "$output" == *"3. Document the command in the README."* ]]
}

@test "with no plan at all a range still keeps every requirement" {
  rm .tasks/demo/plan.md
  echo one > other.txt
  gitc add -A && gitc commit -qm one
  echo two >> other.txt
  gitc commit -qam two
  run qrb HEAD~1..HEAD
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"every requirement: the range HEAD~1..HEAD touches no plan step."* ]]
}

@test "a task with no eval.md still gets its requirements" {
  rm .tasks/demo/eval.md
  run qrb
  [ "$status" -eq 0 ]
  [[ "$output" == *"3. Document the command in the README."* ]]
  [[ "$output" != *"## Task checks"* ]]
}

@test "--task reads another task's files" {
  "$BIN/quorum-state" --task other init LOW BUILDING
  printf '# Other\n\n## Requirements\n\n1. Something else.\n' > .tasks/other/rd.md
  run qrb --task other
  [ "$status" -eq 0 ]
  [[ "$output" == *"1. Something else."* ]]
  [[ "$output" != *"Write a CSV file"* ]]
}

@test "it refuses a bad slug, a missing rd.md, an option in place of a range, and a stray argument" {
  run qrb --task 'ev/il'; [ "$status" -eq 2 ]; [[ "$output" == *"invalid slug"* ]]
  run qrb --task nosuch; [ "$status" -eq 2 ]; [[ "$output" == *"no rd.md"* ]]
  run qrb --oops; [ "$status" -eq 2 ]
  run qrb HEAD~1..HEAD extra; [ "$status" -eq 2 ]; [[ "$output" == *"usage:"* ]]
  run qrb --requirements abc; [ "$status" -eq 2 ]; [[ "$output" == *"at least one number"* ]]
  run qrb --requirements; [ "$status" -eq 2 ]; [[ "$output" == *"needs a list"* ]]
}
