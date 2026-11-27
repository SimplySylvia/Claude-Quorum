#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() {
  make_repo
  echo one > a.txt && git add a.txt && git -c user.name=t -c user.email=t@example.com commit -qm one
  mkdir -p .tasks/demo && echo ".tasks/" > .gitignore && git add .gitignore && git -c user.name=t -c user.email=t@example.com commit -qm ignore
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-active-task" --set demo
}
teardown() { cleanup_repo; }
commit() { echo "$1" >> a.txt; git -c user.name=t -c user.email=t@example.com commit -qam "$1"; }

@test "default: main" {
  run "$BIN/quorum-branch" default
  [ "$output" = "main" ]
}

@test "start: creates feat/<slug> from main and records base_sha" {
  main_sha=$(git rev-parse main)
  run "$BIN/quorum-branch" start demo
  [ "$status" -eq 0 ]
  [ "$output" = "feat/demo" ]
  [ "$(git branch --show-current)" = "feat/demo" ]
  [ "$("$BIN/quorum-state" get base_sha)" = "$main_sha" ]
}

@test "start --fix uses fix/<slug>" {
  run "$BIN/quorum-branch" start demo --fix
  [ "$output" = "fix/demo" ]
}

@test "start: refuses with uncommitted changes, allows untracked files" {
  echo dirty >> a.txt
  run "$BIN/quorum-branch" start demo
  [ "$status" -eq 1 ]
  [[ "$output" == *"uncommitted changes"* ]]
  git checkout -q a.txt
  touch untracked.txt
  run "$BIN/quorum-branch" start demo
  [ "$status" -eq 0 ]
}

@test "start: already on the branch keeps it and the base" {
  "$BIN/quorum-branch" start demo
  base=$("$BIN/quorum-state" get base_sha)
  commit two
  run "$BIN/quorum-branch" start demo
  [ "$output" = "feat/demo" ]
  [ "$("$BIN/quorum-state" get base_sha)" = "$base" ]
}

@test "start: needs a state file" {
  run "$BIN/quorum-branch" start nope
  [ "$status" -eq 1 ]
}

@test "range: base..HEAD before any builder round, then the last recorded SHA" {
  "$BIN/quorum-branch" start demo
  base=$("$BIN/quorum-state" get base_sha)
  commit two
  run "$BIN/quorum-branch" range
  [ "$output" = "$base..HEAD" ]
  rec=$("$BIN/quorum-branch" record)
  commit three
  run "$BIN/quorum-branch" range
  [ "$output" = "$rec..HEAD" ]
  [ "$(git diff --name-only "$rec..HEAD")" = "a.txt" ]
}

@test "range: fails before base_sha is set" {
  run "$BIN/quorum-branch" range
  [ "$status" -eq 1 ]
  [[ "$output" == *"/quorum:build"* ]]
}

# started SLUG STATUS: a task that has started in the main working tree: its branch exists, base_sha is set, and the
# status is as given. setup has already run init for demo, so a task that has a state file only gets the status.
started() {
  if "$BIN/quorum-state" --task "$1" get status > /dev/null 2>&1; then
    "$BIN/quorum-state" --task "$1" set status "$2"
  else
    "$BIN/quorum-state" --task "$1" init MEDIUM "$2"
  fi
  git show-ref --verify --quiet "refs/heads/feat/$1" || git branch "feat/$1"
  "$BIN/quorum-state" --task "$1" set base_sha "$(git rev-parse HEAD)"
}

@test "start: refuses to switch a busy main working tree (exit 5), before the uncommitted-changes check" {
  started other BUILDING
  ways="in its own worktree (quorum-branch start demo --worktree, or /quorum:build --worktree), or pass --switch-anyway to switch the branch here anyway, which leaves what holds the tree on the wrong branch until it is switched back."
  # Nothing was switched, made or recorded.
  untouched() {
    [ "$(git branch --show-current)" = main ]
    run git show-ref --verify --quiet refs/heads/feat/demo
    [ "$status" -ne 0 ]
    run git show-ref --verify --quiet refs/heads/fix/demo
    [ "$status" -ne 0 ]
    [ -z "$("$BIN/quorum-state" --task demo get base_sha)" ]
  }
  run --separate-stderr "$BIN/quorum-branch" start demo
  [ "$status" -eq 5 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-branch: the main working tree is busy, so its branch was not switched: task other is BUILDING. Build demo $ways" ]
  untouched

  # With an uncommitted change too, the busy refusal comes first; a review being fixed is named after the task.
  echo dirty >> a.txt
  printf 'review-r1\nsess\n' > .tasks/.review-fix-active
  run --separate-stderr "$BIN/quorum-branch" start demo
  [ "$status" -eq 5 ]
  [ -z "$output" ]
  [[ "$stderr" == *"task other is BUILDING; review-r1 is being fixed (/quorum:review --fix). Build demo"* ]]
  untouched
  rm -f .tasks/.review-fix-active
  git checkout -q a.txt

  # With --fix, the command in the message keeps it.
  run --separate-stderr "$BIN/quorum-branch" start demo --fix
  [ "$status" -eq 5 ]
  [ -z "$output" ]
  [[ "$stderr" == *"(quorum-branch start demo --fix --worktree, or /quorum:build --worktree)"* ]]
  untouched

  # The helper cannot answer (its sort fails): start stops with exit 1, after the helper's own line.
  shim="$BATS_TEST_TMPDIR/no-sort"; mkdir -p "$shim"
  printf '#!/bin/sh\nexit 3\n' > "$shim/sort"; chmod +x "$shim/sort"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-branch" start demo
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [[ "$stderr" == *"could not tell whether the main working tree is busy"* ]]
  printf '%s\n' "$stderr" | grep -q '^quorum-state: '
  untouched

  # A root spelled differently from git's (a subfolder, whose .tasks then holds the tasks) does not skip the guard.
  mkdir sub
  export CLAUDE_PROJECT_DIR="$WORK/sub"
  started other BUILDING
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  run --separate-stderr "$BIN/quorum-branch" start demo
  [ "$status" -eq 5 ]
  [ -z "$output" ]
  [ "$(git branch --show-current)" = main ]
  unset CLAUDE_PROJECT_DIR
}

@test "start --switch-anyway: switches a busy tree, with --fix on either side, and is accepted with --worktree" {
  started other BUILDING
  for s in two three four five; do "$BIN/quorum-state" --task "$s" init MEDIUM BUILDING; done
  # It overrides the busy refusal only: uncommitted changes still stop it, and nothing says a switch was made.
  echo dirty >> a.txt
  run --separate-stderr "$BIN/quorum-branch" start demo --switch-anyway
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [[ "$stderr" == *"uncommitted changes"* ]]
  [[ "$stderr" != *"switched"* ]]
  [ "$(git branch --show-current)" = main ]
  git checkout -q a.txt
  # A busy tree is switched, and one stderr line says over what; stdout is the branch alone.
  run --separate-stderr "$BIN/quorum-branch" start demo --switch-anyway
  [ "$status" -eq 0 ]
  [ "$output" = "feat/demo" ]
  [ "$stderr" = "quorum-branch: switched the main working tree's branch although it is busy (task other is BUILDING): what holds it is on the wrong branch until this tree is switched back." ]
  [ "$(git branch --show-current)" = feat/demo ]
  git switch -q main
  # demo has now started too: both holders are named, in the helper's order.
  run --separate-stderr "$BIN/quorum-branch" start two --fix --switch-anyway
  [ "$status" -eq 0 ]
  [ "$output" = "fix/two" ]
  [ "$stderr" = "quorum-branch: switched the main working tree's branch although it is busy (task demo is BUILDING; task other is BUILDING): what holds it is on the wrong branch until this tree is switched back." ]
  [ "$(git branch --show-current)" = fix/two ]
  git switch -q main
  # The helper cannot answer (its sort fails): the switch is still made, and the line says so after the helper's own.
  shim="$BATS_TEST_TMPDIR/no-sort"; mkdir -p "$shim"
  printf '#!/bin/sh\nexit 3\n' > "$shim/sort"; chmod +x "$shim/sort"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-branch" start five --switch-anyway
  [ "$status" -eq 0 ]
  [ "$output" = "feat/five" ]
  [ "${#stderr_lines[@]}" -ge 2 ]
  [[ "${stderr_lines[0]}" == "quorum-state: "* ]]
  [ "${stderr_lines[${#stderr_lines[@]}-1]}" = "quorum-branch: switched the main working tree's branch; could not tell whether it was busy (quorum-state busy exited 2)." ]
  [ "$(git branch --show-current)" = feat/five ]
  git switch -q main
  # A free tree: nothing on stderr.
  for s in demo other two five; do "$BIN/quorum-state" --task "$s" set status CONVERGED; done
  run --separate-stderr "$BIN/quorum-branch" start three --switch-anyway --fix
  [ "$status" -eq 0 ]
  [ "$output" = "fix/three" ]
  [ -z "$stderr" ]
  [ "$(git branch --show-current)" = fix/three ]
  git switch -q main
  # With --worktree there is no switch to override: the flag is accepted and changes nothing, though three is busy.
  run --separate-stderr "$BIN/quorum-branch" start four --worktree --switch-anyway
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = "feat/four" ]
  [[ "$stderr" != *"switched the main working tree"* ]]
  [ "$(git branch --show-current)" = main ]
}

@test "start: no busy refusal with --worktree, on the task's branch, from a linked worktree, or for a started task that is the only busy one" {
  for s in two three five; do "$BIN/quorum-state" --task "$s" init MEDIUM BUILDING; done
  # (a) A task never blocks itself: demo has started and is BUILDING, and nothing else is busy.
  started demo BUILDING
  run --separate-stderr "$BIN/quorum-branch" start demo
  [ "$status" -eq 0 ]
  [ "$output" = "feat/demo" ]
  [ "$(git branch --show-current)" = feat/demo ]
  git switch -q main
  # (b) --worktree leaves the main working tree alone, so another task building here does not stop it.
  started other BUILDING
  run --separate-stderr "$BIN/quorum-branch" start two --worktree
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = "feat/two" ]
  [ "$(git branch --show-current)" = main ]
  # (c) Already on the task's branch: nothing to switch.
  git switch -q -c feat/three
  run --separate-stderr "$BIN/quorum-branch" start three
  [ "$status" -eq 0 ]
  [ "$output" = "feat/three" ]
  [ "$(git branch --show-current)" = feat/three ]
  git switch -q main
  # (d) From inside another linked worktree, the branch switched is that worktree's, not the main working tree's.
  wt="$BATS_TEST_TMPDIR/wt"
  git worktree add -q -b side "$wt" main
  run --separate-stderr bash -c 'cd "$1" && "$2/quorum-branch" start five' _ "$wt" "$BIN"
  [ "$status" -eq 0 ]
  [ "$output" = "feat/five" ]
  [ "$(git -C "$wt" branch --show-current)" = feat/five ]
  [ "$(git branch --show-current)" = main ]
}
