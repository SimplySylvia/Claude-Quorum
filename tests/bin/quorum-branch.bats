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
  printf '#!/bin/sh\ncat > /dev/null\nexit 3\n' > "$shim/sort"; chmod +x "$shim/sort"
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
  printf '#!/bin/sh\ncat > /dev/null\nexit 3\n' > "$shim/sort"; chmod +x "$shim/sort"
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

@test "start --worktree: git unable to make the worktree exits 4, keeps no branch, and records nothing" {
  # A file where git keeps its worktrees stands in for a sandbox that won't let git write .git/worktrees.
  rm -rf "$(git rev-parse --git-common-dir)/worktrees"
  : > "$(git rev-parse --git-common-dir)/worktrees"
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 4 ]
  [[ "$stderr" == *"couldn't make a worktree at "*"the task can be built in the main working tree"* ]]
  no_ref feat/demo
  [ -z "$("$BIN/quorum-state" --task demo get base_sha)" ]
  [ -z "$("$BIN/quorum-state" --task demo get worktree)" ]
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

# ready_task SLUG STATUS FILE TEXT [FILE TEXT]...: a started task whose branch feat/SLUG has one commit writing each
# TEXT to its FILE, a passing proof of that commit, and STATUS, set while the branch is checked out (a READY proof is
# checked against HEAD). The branch the call started on is checked out again.
ready_task() {
  local slug=$1 st=$2 back
  shift 2
  back=$(git branch --show-current)
  started "$slug" BUILDING
  git switch -q "feat/$slug"
  while [ $# -gt 0 ]; do
    mkdir -p "$(dirname "$1")"; printf '%s\n' "$2" > "$1"; git add "$1"; shift 2
  done
  git commit -qm "$slug"
  printf 'Proof: %s at %s\nResult: ALL PASS\n' "$slug" "$(git rev-parse HEAD)" > ".tasks/$slug/proof-final.md"
  "$BIN/quorum-state" --task "$slug" set status "$st"
  git switch -q "$back"
}

# merge_tpl [NAME]: copy the merge: tests' repo to $BATS_TEST_TMPDIR/NAME (default m) and cd there. The repo is built
# once per file, in a folder of its own that is then moved into place. Its tasks: a and c READY and b AWAITING-HUMAN,
# each with one new file; clash READY, changing app.txt and b.txt; frag READY, editing changelog.d/old.md; untr
# READY, adding new.txt; stale READY, with a commit after its proof; bad READY, its proof then rewritten to FAIL; done
# READY and merged with --no-ff; withpr READY with a pr; failed READY with merge_check failed; order HALTED with a pr;
# hold HALTED, started. Last, main changes app.txt and b.txt, deletes changelog.d/old.md and adds only-main.txt. No
# task is busy, and nothing in it holds an absolute path.
merge_tpl() {
  local tpl="$BATS_FILE_TMPDIR/merge-tpl" tmp
  if [ ! -d "$tpl" ]; then
    tmp="$tpl.$$"
    mkdir "$tmp"
    (
      set -e
      cd "$tmp"
      git init -q -b main
      git config user.name t; git config user.email t@example.com; git config core.autocrlf false
      printf 'one\ntwo\nthree\n' > app.txt; echo b > b.txt; echo ".tasks/" > .gitignore
      mkdir changelog.d; echo keep > changelog.d/keep.md; echo note > changelog.d/old.md
      git add -A; git commit -qm base
      ready_task done READY done.txt done
      git merge -q --no-ff -m "Merge feat/done" feat/done
      ready_task a READY a.txt a
      ready_task b AWAITING-HUMAN bb.txt b
      ready_task c READY c.txt c
      ready_task clash READY app.txt clash b.txt "clash b"
      ready_task frag READY changelog.d/old.md edited
      ready_task untr READY new.txt "from the branch"
      ready_task stale READY s.txt s
      git switch -q feat/stale; echo later >> s.txt; git commit -qam later; git switch -q main
      ready_task bad READY bad.txt bad
      printf 'Proof: bad at %s\nResult: 1 FAIL\n' "$(git rev-parse feat/bad)" > .tasks/bad/proof-final.md
      ready_task withpr READY pr.txt pr
      "$BIN/quorum-state" --task withpr set pr https://example.invalid/pull/1
      ready_task failed READY f.txt f
      "$BIN/quorum-state" --task failed set merge_check failed
      ready_task order HALTED o.txt o
      "$BIN/quorum-state" --task order set pr https://example.invalid/pull/2
      started hold HALTED
      printf 'ONE\ntwo\nthree\n' > app.txt; echo "main b" > b.txt; echo only > only-main.txt
      git rm -q changelog.d/old.md; git add -A; git commit -qm "main moves"
    )
    mv "$tmp" "$tpl"
  fi
  cp -R "$tpl" "$BATS_TEST_TMPDIR/${1:-m}"
  cd "$BATS_TEST_TMPDIR/${1:-m}"
}

# mrun ARGS...: quorum-branch merge ARGS, stdout and stderr kept apart.
mrun() { run --separate-stderr "$BIN/quorum-branch" merge "$@"; }
# refused CODE [TEXT]: the last run exited CODE with nothing on stdout and one stderr line, holding TEXT when given.
refused() {
  [ "$status" -eq "$1" ]
  [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [[ "$stderr" == *"${2:-}"* ]] || return 1
}
# stub_bin: a copy of bin/ and libexec/ under $BATS_TEST_TMPDIR/stub, to replace one script in. Sets S to its bin/.
stub_bin() {
  mkdir "$BATS_TEST_TMPDIR/stub"
  cp -R "$BIN" "$BATS_TEST_TMPDIR/stub/bin"; cp -R "$REPO_ROOT/libexec" "$BATS_TEST_TMPDIR/stub/libexec"
  S="$BATS_TEST_TMPDIR/stub/bin"
}
parents() { git log -1 --format=%P "$1" | wc -w | tr -d ' '; }

@test "merge: argument errors exit 1 with one stderr line, before any check" {
  merge_tpl
  tip=$(git rev-parse main)
  none="$BATS_TEST_TMPDIR/none.txt"; empty="$BATS_TEST_TMPDIR/empty.txt"; : > "$empty"
  "$BIN/quorum-state" --task nobr init MEDIUM BUILDING
  mrun; refused 1 "merge needs a slug"
  mrun ../x; refused 1 "../x"
  mrun nostate; refused 1 "nostate"
  mrun nobr; refused 1 "nobr"
  # failed (merge_check, 7) and order (status, 2) would be refused later: the arguments come first.
  for s in a failed order; do
    mrun "$s" --now; refused 1 "--now"
    mrun "$s" --message-file; refused 1 "--message-file"
    mrun "$s" --message-file "$none"; refused 1 "none.txt"
    mrun "$s" --message-file "$empty"; refused 1 "empty.txt"
    [[ "$stderr" != *"usage:"* ]] || return 1
  done
  [ "$(git rev-parse main)" = "$tip" ]
  [ "$(git branch --show-current)" = main ]
}

@test "merge: --no-ff makes a two-parent merge where a fast-forward was possible, as Merge <branch> or the file" {
  git config user.name t; git config user.email t@example.com
  ready_task x READY x.txt x
  mrun x
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'main\t%s' "$(git rev-parse main)")" ]
  [ -z "$stderr" ]
  [ "$(parents main)" = 2 ]
  [ "$(git log -1 --format=%s main)" = "Merge feat/x" ]
  # A merge.log setting adds no shortlog, and a line starting with # is kept: the file arrives as written.
  ready_task y READY y.txt y
  git config merge.log true
  git config commit.cleanup strip
  msg="$BATS_TEST_TMPDIR/msg.txt"
  printf 'Merge feat/y: the y task\n\n# kept as written\nAdds y.\n\nCo-Authored-By: T <t@example.com>\n' > "$msg"
  mrun y --message-file "$msg"
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'main\t%s' "$(git rev-parse main)")" ]
  [ -z "$stderr" ]
  [ "$(parents main)" = 2 ]
  [ "$(git log -1 --format=%B main)" = "$(cat "$msg")" ]
}

@test "merge: from a subfolder of a task's worktree, a relative message file is read from that subfolder" {
  merge_tpl
  "$BIN/quorum-state" --task wt init MEDIUM BUILDING
  run --separate-stderr "$BIN/quorum-branch" start wt --worktree
  [ "$status" -eq 0 ]
  wt=${lines[1]}
  mkdir "$wt/sub"; echo wt > "$wt/sub/wt.txt"
  git -C "$wt" add sub/wt.txt; git -C "$wt" commit -qm wt
  printf 'Proof: wt at %s\nResult: ALL PASS\n' "$(git rev-parse feat/wt)" > .tasks/wt/proof-final.md
  "$BIN/quorum-state" --task wt set status AWAITING-HUMAN
  printf 'Merge feat/wt: from the worktree\n\nAdds wt.\n' > "$wt/sub/m.txt"
  run --separate-stderr bash -c 'cd "$1" && "$2/quorum-branch" merge wt --message-file m.txt' _ "$wt/sub" "$BIN"
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'main\t%s' "$(git rev-parse main)")" ]
  [ "$(git branch --show-current)" = main ]
  [ "$(parents main)" = 2 ]
  [ "$(git log -1 --format=%B main)" = "$(cat "$wt/sub/m.txt")" ]
}

@test "merge: status before pr: order is exit 2, withpr is 6, failed is 7" {
  merge_tpl
  tip=$(git rev-parse main)
  sums=$(cksum .tasks/order/state.md .tasks/withpr/state.md .tasks/failed/state.md)
  mrun order; refused 2 "HALTED"
  mrun withpr; refused 6 "PR"
  mrun failed; refused 7 "merge_check"
  [ "$(cksum .tasks/order/state.md .tasks/withpr/state.md .tasks/failed/state.md)" = "$sums" ]
  [ "$(git rev-parse main)" = "$tip" ]
}

@test "merge: exit 3 with no default branch known, or one with no local branch" {
  merge_tpl
  git branch -m main trunk
  tip=$(git rev-parse trunk)
  mrun a; refused 3 "no default branch"
  [ "$(git rev-parse trunk)" = "$tip" ]
  [ "$(git branch --show-current)" = trunk ]
  git branch -m trunk main
  git update-ref refs/remotes/origin/dev main
  git symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/dev
  mrun a; refused 3 "dev"
  no_ref dev
  [ "$(git rev-parse main)" = "$tip" ]
}

@test "merge: exit 13 when every commit of the branch is in the default branch" {
  merge_tpl
  tip=$(git rev-parse main)
  mrun done; refused 13 "quorum-state sweep"
  [ "$(git rev-parse main)" = "$tip" ]
}

@test "merge: exit 4 for an older proof or a branch that moves during the checks, 8 for a failing proof" {
  merge_tpl
  tip=$(git rev-parse main)
  mrun stale; refused 4 "proof-final.md is for"
  mrun bad; refused 8 "1 FAIL"
  # feat/a moves while quorum-overlap runs: what was checked is not what would be merged.
  stub_bin
  printf '#!/usr/bin/env bash\ngit update-ref refs/heads/feat/a "$(git rev-parse main)"\n' > "$S/quorum-overlap"
  printf 'exec "%s/quorum-overlap" "$@"\n' "$BIN" >> "$S/quorum-overlap"
  chmod +x "$S/quorum-overlap"
  run --separate-stderr "$S/quorum-branch" merge a
  refused 4 "moved"
  [ "$(git rev-parse main)" = "$tip" ]
  [ "$(git branch --show-current)" = main ]
}

@test "merge: exit 9 names each conflicting path; exit 10 when the prediction exits 2 or 3" {
  merge_tpl
  tip=$(git rev-parse main)
  mrun clash; refused 9 "app.txt"
  [[ "$stderr" == *"b.txt"* ]] || return 1
  stub_bin
  printf '#!/usr/bin/env bash\necho "quorum-overlap: git 2.30 is older than 2.38" >&2\nexit 3\n' > "$S/quorum-overlap"
  chmod +x "$S/quorum-overlap"
  run --separate-stderr "$S/quorum-branch" merge a
  refused 10 "older than 2.38"
  printf '#!/usr/bin/env bash\necho "quorum-overlap: git could not try the merge" >&2\nexit 2\n' > "$S/quorum-overlap"
  run --separate-stderr "$S/quorum-branch" merge a
  refused 10 "git could not try the merge"
  [ "$(git rev-parse main)" = "$tip" ]
}

@test "merge: exit 11 with tracked changes; a switch that fails is exit 1 and changes nothing" {
  merge_tpl
  tip=$(git rev-parse main)
  echo dirty >> app.txt
  mrun a; refused 11
  [ "$(tail -n 1 app.txt)" = dirty ]
  git checkout -q -- app.txt
  # On feat/a, an untracked only-main.txt is in the way of the switch to main.
  git switch -q feat/a
  echo mine > only-main.txt
  mrun a; refused 1 "could not switch"
  [ "$(git branch --show-current)" = feat/a ]
  [ "$(cat only-main.txt)" = mine ]
  [ "$(git rev-parse main)" = "$tip" ]
}

@test "merge: a merge already in progress is exit 12 and is left as it was" {
  merge_tpl
  git merge -q --no-commit -s ours feat/c
  [ "$(git rev-parse MERGE_HEAD)" = "$(git rev-parse feat/c)" ]
  tip=$(git rev-parse main)
  mrun a; refused 12 "already in progress"
  [ "$(git rev-parse MERGE_HEAD)" = "$(git rev-parse feat/c)" ]
  [ "$(git rev-parse main)" = "$tip" ]
}

@test "merge: a busy tree is exit 5 only when it must be switched" {
  merge_tpl
  "$BIN/quorum-state" --task hold set status BUILDING
  git switch -q feat/hold
  tip=$(git rev-parse main)
  mrun a; refused 5 "hold"
  [ "$(git branch --show-current)" = feat/hold ]
  [ "$(git rev-parse main)" = "$tip" ]
  git switch -q main
  mrun a
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ "$(parents main)" = 2 ]
}

@test "merge: --switch-anyway switches a busy tree, or one whose busy can't answer, and says so" {
  merge_tpl
  "$BIN/quorum-state" --task hold set status BUILDING
  git switch -q feat/hold
  mrun a --switch-anyway
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'main\t%s' "$(git rev-parse main)")" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [[ "$stderr" == *"task hold is BUILDING"* ]] || return 1
  [ "$(git branch --show-current)" = main ]
  git switch -q feat/hold
  # quorum-state busy can't answer: exit 1 without the flag; with it, the switch is made and the line says so.
  stub_bin
  printf '#!/usr/bin/env bash\nif [ "$1" = busy ]; then exit 2; fi\n' > "$S/quorum-state"
  printf 'exec "%s/quorum-state" "$@"\n' "$BIN" >> "$S/quorum-state"
  chmod +x "$S/quorum-state"
  tip=$(git rev-parse main)
  run --separate-stderr "$S/quorum-branch" merge c
  refused 1 "could not tell"
  [ "$(git branch --show-current)" = feat/hold ]
  [ "$(git rev-parse main)" = "$tip" ]
  run --separate-stderr "$S/quorum-branch" merge c --switch-anyway
  [ "$status" -eq 0 ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [[ "$stderr" == *"could not tell whether it was busy"* ]] || return 1
  [ "$(git branch --show-current)" = main ]
  [ "$(parents main)" = 2 ]
}

@test "merge: switches the main tree to the default branch, from another branch or a detached HEAD" {
  merge_tpl
  git switch -q feat/c
  mrun c
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'main\t%s' "$(git rev-parse main)")" ]
  [ "$(git branch --show-current)" = main ]
  [ "$(parents main)" = 2 ]
  merge_tpl m2
  old=$(git rev-parse main)
  git switch -q --detach main~1
  mrun b
  [ "$status" -eq 0 ]
  [ "$(git branch --show-current)" = main ]
  [ "$(parents main)" = 2 ]
  [ "$(git rev-parse main^1)" = "$old" ]
}

@test "merge: exit 12 on a conflict quorum-overlap leaves out: aborted, switched back, tip, index and files as before" {
  merge_tpl
  git switch -q feat/frag
  tip=$(git rev-parse main)
  before=$(git status --porcelain)
  mrun frag; refused 12 "changelog.d/old.md"
  run git rev-parse -q --verify MERGE_HEAD
  [ "$status" -ne 0 ]
  [ "$(git branch --show-current)" = feat/frag ]
  [ "$(git rev-parse main)" = "$tip" ]
  [ "$(git status --porcelain)" = "$before" ]
}

@test "merge: exit 12 when an untracked file is in the way, from a detached HEAD: switched back, the file kept" {
  merge_tpl
  git switch -q --detach main~1
  at=$(git rev-parse HEAD)
  tip=$(git rev-parse main)
  echo mine > new.txt
  mrun untr; refused 12
  [ -z "$(git branch --show-current)" ]
  [ "$(git rev-parse HEAD)" = "$at" ]
  [ "$(cat new.txt)" = mine ]
  [ "$(git rev-parse main)" = "$tip" ]
}

@test "merge: runs no push, fetch, rebase, reset or commit, writes no state, and merges the checked sha" {
  merge_tpl
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; log="$BATS_TEST_TMPDIR/git.log"
  want=$(git rev-parse feat/a)
  sum=$(cksum < .tasks/a/state.md)
  root=$(git_root)
  run --separate-stderr env PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" GIT_LOG="$log" \
    "$BIN/quorum-branch" merge a
  [ "$status" -eq 0 ]
  [ -s "$log" ]
  # Each line's git command, past its leading -C DIR and -c K=V pairs (the main tree's path may hold a space).
  subs=$(sed "s#-C $root #-C M #g" "$log" | awk '{ i = 1; while ($i == "-C" || $i == "-c") i += 2; print $i }')
  run grep -xE 'push|fetch|rebase|reset|commit' <<< "$subs"
  [ "$status" -eq 1 ]
  grep -E '(^| )merge --no-ff ' "$log" | awk '{ print $NF }' | grep -qx "$want"
  [ "$(cksum < .tasks/a/state.md)" = "$sum" ]
}

@test "a task with a base_task starts from that task's branch, and can't be merged before it" {
  "$BIN/quorum-state" --task under init LOW BUILDING
  "$BIN/quorum-branch" start under >/dev/null
  commit under
  tip=$(git rev-parse HEAD)
  git switch -q main
  for wt in '' --worktree; do
    top="top${wt:+-wt}"
    "$BIN/quorum-state" --task "$top" init LOW BUILDING
    "$BIN/quorum-state" --task "$top" set base_task under
    # shellcheck disable=SC2086
    "$BIN/quorum-branch" start "$top" $wt >/dev/null 2>&1 || skip "no worktree here"
    [ "$(git rev-parse "feat/$top")" = "$tip" ]
    [ "$("$BIN/quorum-state" --task "$top" --root "$PWD" get base_sha)" = "$tip" ]
    git switch -q main
  done
  # Built on nothing of its own yet: it isn't merged once the task under it is.
  sed -i.bak 's/^status: .*/status: READY/' .tasks/top/state.md
  run --separate-stderr "$BIN/quorum-branch" merge top
  [ "$status" -eq 14 ]; [[ "$stderr" == *"built on under, which hasn't merged"* ]]
  git merge -q --no-ff --no-edit feat/under
  run "$BIN/quorum-branch" is-merged under; [ "$status" -eq 0 ]
  run "$BIN/quorum-branch" is-merged top;   [ "$status" -eq 1 ]
  run "$BIN/quorum-branch" merge top;       [ "$status" -ne 14 ]
}

@test "a base_task with no branch is refused, so its code is never left out unseen" {
  "$BIN/quorum-state" --task top init LOW BUILDING
  "$BIN/quorum-state" --task top set base_task gone
  run --separate-stderr "$BIN/quorum-branch" start top
  [ "$status" -eq 1 ]; [[ "$stderr" == *"built on gone, which has no branch"* ]]
}
