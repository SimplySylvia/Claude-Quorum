#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  echo a > app.txt; git add .; git commit -qm base
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-state" --task demo set base_sha "$(git rev-parse HEAD)"
  T=.tasks/demo R=.tasks/demo/build-report.md
  sleep() { :; }; export -f sleep
}
teardown() { cleanup_repo; }

qs() { run --separate-stderr "$BIN/quorum-step" "$@" --task demo; }
# has LINE: the output holds the whole LINE, with \t read as a tab.
has() { printf '%s\n' "$output" | grep -qxF -- "$(printf '%b' "$1")" || { echo "no line: $1"; echo "$output"; return 1; }; }
built() { "$BIN/quorum-state" --task demo get built_steps | tr '\n' ' '; }
# plan N: a plan.md of N steps, the second of them mechanical.
plan() {
  local i
  { printf '# Plan\n\n## Steps\n\n'
    for ((i = 1; i <= $1; i++)); do
      printf '%s. **Part %s.** Files: `app.txt`.%s\n   - More on %s.\n' "$i" "$i" "$([ "$i" -ne 2 ] || echo ' · mechanical')" "$i"
    done; } > "$T/plan.md"
}
# handed: the builder's report and its stop stamp, as its hooks leave them.
handed() { echo 'Built: 1 commits, last abc1234; Not verified: nothing' > "$R"; : > "$R.last-stop"; }

# Fails if a step is built twice or skipped, or a builder is told the wrong step.
@test "quorum-step: walks a sliced plan a step at a time, and says when every step is built" {
  plan 4; handed
  qs next
  [ "$status" -eq 0 ]
  has 'step\t1'; has 'of\t4'; has 'built\tnone'; has '   - More on 1.'
  [[ "$output" != *mechanical* ]] || return 1
  [ ! -e "$R" ]
  since=$(printf '%s\n' "$output" | sed -n 's/^since.//p')
  handed
  qs built 1 --since "$since"
  [ "$status" -eq 0 ]
  has 'report\tBuilt: 1 commits, last abc1234; Not verified: nothing'
  [[ "$output" == *'Part 1'* ]] || return 1
  [ -f "$T/files.tsv" ]
  qs built 1 --since "$since"
  [ "$(built)" = '1 ' ]
  qs next
  has 'step\t2'; has 'built\t1'; has 'mechanical\tyes'
  for n in 2 3 4; do "$BIN/quorum-state" --task demo push built_steps "$n"; done
  handed
  qs next
  [ "$output" = $'done\tyes' ]
  [ -s "$R" ]
}

# Fails if a report that never came builds a committed step again, or passes for a good one.
@test "quorum-step: a report that fails is an error, and its step still counts as built" {
  plan 4
  qs built 1 --since 1700000000
  [ "$status" -eq 1 ]
  [[ "$output" == $'failed\t'* ]] || return 1
  [ "$(built)" = '1 ' ]
}

# Fails if a step whose checks never passed counts as built.
@test "quorum-step: an escalated task stops, and its step is not built" {
  plan 4; handed
  "$BIN/quorum-state" --task demo set status ESCALATED
  qs built 1 --since 1700000000
  [ "$status" -eq 3 ]
  [ "$output" = $'escalated\tyes' ]
  [ -z "$(built)" ]
}

# Fails if a small plan or a fast task is built in steps, which leaves built_steps on a task that has none.
@test "quorum-step: one builder builds a small plan, or a fast task with no plan" {
  plan 3
  qs next
  has 'whole\tyes'
  handed
  qs built --since 1700000000
  [ "$status" -eq 0 ]
  [ -z "$(built)" ]
  rm "$T/plan.md"
  qs next
  [ "$status" -eq 1 ]
  "$BIN/quorum-state" --task demo set fast true
  qs next
  has 'whole\tyes'
}
