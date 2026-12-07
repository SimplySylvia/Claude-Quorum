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
  [[ "$output" == *"uncommitted changes"* ]] || return 1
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
  [[ "$stderr" == *"task other is BUILDING; review-r1 is being fixed (/quorum:review --fix). Build demo"* ]] || return 1
  untouched
  rm -f .tasks/.review-fix-active
  git checkout -q a.txt

  # With --fix, the command in the message keeps it.
  run --separate-stderr "$BIN/quorum-branch" start demo --fix
  [ "$status" -eq 5 ]
  [ -z "$output" ]
  [[ "$stderr" == *"(quorum-branch start demo --fix --worktree, or /quorum:build --worktree)"* ]] || return 1
  untouched

  # The helper cannot answer (its sort fails): start stops with exit 1, after the helper's own line.
  shim="$BATS_TEST_TMPDIR/no-sort"; mkdir -p "$shim"
  printf '#!/bin/sh\nexit 3\n' > "$shim/sort"; chmod +x "$shim/sort"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-branch" start demo
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [[ "$stderr" == *"could not tell whether the main working tree is busy"* ]] || return 1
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
  [[ "$stderr" == *"uncommitted changes"* ]] || return 1
  [[ "$stderr" != *"switched"* ]] || return 1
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
  [[ "${stderr_lines[0]}" == "quorum-state: "* ]] || return 1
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
  [[ "$stderr" != *"switched the main working tree"* ]] || return 1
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

# in_dir DIR ARGS...: run quorum-branch with ARGS from inside DIR, stdout and stderr kept apart.
in_dir() {
  local dir=$1; shift
  run --separate-stderr bash -c 'cd "$1" && shift && "$@"' _ "$dir" "$BIN/quorum-branch" "$@"
}
no_ref() { run git show-ref --verify --quiet "refs/heads/$1"; [ "$status" -ne 0 ]; }

@test "branch-of: the worktree's branch, when the worktree key names a folder that exists" {
  git branch feat/demo
  wt="$BATS_TEST_TMPDIR/wt"
  git worktree add -q -b side "$wt" main
  "$BIN/quorum-state" --task demo set worktree "$(git_root "$wt")"
  run --separate-stderr "$BIN/quorum-branch" branch-of demo
  [ "$status" -eq 0 ]
  [ "$output" = "side" ]
  [ -z "$stderr" ]
  # No branch is checked out there: none, and feat/demo is not tried.
  git -C "$wt" checkout -q --detach
  run --separate-stderr "$BIN/quorum-branch" branch-of demo
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
}

@test "branch-of: feat/<slug> when that branch exists" {
  git branch feat/demo
  git branch fix/demo
  run --separate-stderr "$BIN/quorum-branch" branch-of demo
  [ "$status" -eq 0 ]
  [ "$output" = "feat/demo" ]
  [ -z "$stderr" ]
  # A worktree key that names a folder that is gone: the branch is found by name.
  "$BIN/quorum-state" --task demo set worktree "$BATS_TEST_TMPDIR/gone"
  [ ! -e "$BATS_TEST_TMPDIR/gone" ]
  run --separate-stderr "$BIN/quorum-branch" branch-of demo
  [ "$status" -eq 0 ]
  [ "$output" = "feat/demo" ]
  [ -z "$stderr" ]
}

@test "branch-of: fix/<slug> when only that branch exists" {
  git branch fix/demo
  [ "$("$BIN/quorum-state" --task demo get bug)" != true ]
  run --separate-stderr "$BIN/quorum-branch" branch-of demo
  [ "$status" -eq 0 ]
  [ "$output" = "fix/demo" ]
  [ -z "$stderr" ]
}

@test "branch-of: no branch, or no state file, prints nothing and exits 1" {
  run --separate-stderr "$BIN/quorum-branch" branch-of demo
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  git branch feat/nope
  run --separate-stderr "$BIN/quorum-branch" branch-of nope
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  # A missing or invalid slug is a usage error: one line.
  run --separate-stderr "$BIN/quorum-branch" branch-of
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [ "$stderr" = "quorum-branch: branch-of needs a slug" ]
  run --separate-stderr "$BIN/quorum-branch" branch-of 'bad slug'
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [ "$stderr" = "quorum-branch: invalid slug: bad slug" ]
}

@test "branch-of: the same answer from inside another task's worktree" {
  "$BIN/quorum-state" --task other init MEDIUM BUILDING
  git branch fix/other
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  wt=${lines[1]}
  in_dir "$wt" branch-of other
  [ "$status" -eq 0 ]
  [ "$output" = "fix/other" ]
  [ -z "$stderr" ]
  in_dir "$wt" branch-of demo
  [ "$status" -eq 0 ]
  [ "$output" = "feat/demo" ]
  [ -z "$stderr" ]
  run --separate-stderr "$BIN/quorum-branch" branch-of other
  [ "$status" -eq 0 ]
  [ "$output" = "fix/other" ]
  run --separate-stderr "$BIN/quorum-branch" branch-of demo
  [ "$status" -eq 0 ]
  [ "$output" = "feat/demo" ]
}

@test "branches: one line per task with a branch, sorted by slug in byte order" {
  run --separate-stderr "$BIN/quorum-branch" branches
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  for s in Zeta b.c_d idle; do "$BIN/quorum-state" --task "$s" init MEDIUM BUILDING; done
  git branch feat/demo
  git branch fix/Zeta
  git branch feat/b.c_d
  run --separate-stderr "$BIN/quorum-branch" branches
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'Zeta\tfix/Zeta\nb.c_d\tfeat/b.c_d\ndemo\tfeat/demo')" ]
  [ -z "$stderr" ]
}

@test "is-merged: a merged task reads as merged from inside another task's worktree" {
  started other BUILDING
  started third BUILDING
  git switch -q feat/third
  commit third
  git switch -q feat/other
  commit other
  git switch -q main
  git merge -q --ff-only feat/other
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  wt=${lines[1]}
  in_dir "$wt" is-merged other
  [ "$status" -eq 0 ]
  run "$BIN/quorum-branch" is-merged other
  [ "$status" -eq 0 ]
  in_dir "$wt" is-merged third
  [ "$status" -ne 0 ]
}

@test "a merged fix/ task with no bug key reads as merged" {
  "$BIN/quorum-state" --task other init MEDIUM BUILDING
  git branch fix/other
  "$BIN/quorum-state" --task other set base_sha "$(git rev-parse HEAD)"
  git switch -q fix/other
  commit other
  git switch -q main
  git merge -q --ff-only fix/other
  [ "$("$BIN/quorum-state" --task other get bug)" != true ]
  run "$BIN/quorum-branch" is-merged other
  [ "$status" -eq 0 ]
}

@test "start --worktree: an existing fix/<slug> is used with no --fix" {
  git branch fix/demo
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = "fix/demo" ]
  [ "$(git -C "${lines[1]}" branch --show-current)" = "fix/demo" ]
  no_ref feat/demo
}

@test "start --worktree --fix: with no branch it creates fix/<slug>" {
  run --separate-stderr "$BIN/quorum-branch" start demo --fix --worktree
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = "fix/demo" ]
  [ "$(git -C "${lines[1]}" branch --show-current)" = "fix/demo" ]
  no_ref feat/demo
}

@test "merged: default --strict exits 3 on the current-branch fallback" {
  git branch -m main trunk
  run --separate-stderr "$BIN/quorum-branch" default --strict
  [ "$status" -eq 3 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-branch: no default branch is known (no origin/HEAD, main or master)" ]
  run --separate-stderr "$BIN/quorum-branch" default
  [ "$status" -eq 0 ]
  [ "$output" = trunk ]
  [ -z "$stderr" ]
  git branch master
  run --separate-stderr "$BIN/quorum-branch" default --strict
  [ "$status" -eq 0 ]
  [ "$output" = master ]
}

@test "merged: is-merged takes a stored MERGED without gh or comparing branches" {
  "$BIN/quorum-state" --task demo set pr https://github.com/o/r/pull/9
  sed -i.bak 's/^status: .*/status: MERGED/' .tasks/demo/state.md; rm -f .tasks/demo/state.md.bak
  shim="$BATS_TEST_TMPDIR/gh"; mkdir -p "$shim"
  printf '#!/bin/sh\necho "$*" >> "%s"\necho OPEN\n' "$BATS_TEST_TMPDIR/gh.log" > "$shim/gh"; chmod +x "$shim/gh"
  run env PATH="$shim:$PATH" "$BIN/quorum-branch" is-merged demo
  [ "$status" -eq 0 ]
  [ ! -e "$BATS_TEST_TMPDIR/gh.log" ]
}

@test "merged: quorum-branch merged lists a MERGED task's leftover worktree" {
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  wt=${lines[1]}
  sed -i.bak 's/^status: .*/status: MERGED/' .tasks/demo/state.md; rm -f .tasks/demo/state.md.bak
  run "$BIN/quorum-branch" merged
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'demo\t%s' "$wt")" ]
}
