#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  printf '%s\n' 1 2 3 4 5 6 7 8 9 > f.txt
  printf '%s\n' 1 2 3 4 5 6 7 8 9 > g.txt
  git add f.txt g.txt && git commit -qm files
  echo ".tasks/" >> .git/info/exclude
}
teardown() { cleanup_repo; }

# ov ARGS: run the helper; its stdout is $output and its stderr is $stderr.
ov() { run --separate-stderr "$BIN/quorum-overlap" "$@"; }
# says and not_says read the last call's stderr; they are `case`, not `[[ ]]`, which bash 3.2 does not count as a
# failure in the middle of a test.
says() { case "$stderr" in *"$1"*) return 0 ;; esac; return 1; }
not_says() { case "$stderr" in *"$1"*) return 1 ;; esac; return 0; }
one_stderr_line() { [ -n "$stderr" ] && [ "$(printf '%s\n' "$stderr" | grep -c '')" -eq 1 ]; }
# branch_edit BRANCH FROM FILE LINE TEXT: on BRANCH (made from FROM when it does not exist), replace line LINE of
# FILE with TEXT and commit; then back to main.
branch_edit() {
  if git show-ref --verify --quiet "refs/heads/$1"; then git checkout -q "$1" || return 1
  else git checkout -q -b "$1" "$2" || return 1
  fi
  awk -v n="$4" -v t="$5" 'NR == n { print t; next } { print }' "$3" > "$3.new" || return 1
  mv "$3.new" "$3" || return 1
  git commit -qam "$1: line $4 of $3" || return 1
  git checkout -q main
}
# old_git DIR: write DIR/git, a git that says it is 2.37.0. It appends its arguments to $GIT_LOG as one line (as
# git_shim does), answers --version itself, and runs the git that was on PATH for everything else.
old_git() {
  local real; real=$(command -v git)
  mkdir -p "$1"
  printf '#!/bin/sh\nprintf "%%s\\n" "$*" >> "${GIT_LOG:-/dev/null}"\nif [ "${1:-}" = --version ]; then echo "git version 2.37.0"; exit 0; fi\nexec "%s" "$@"\n' "$real" > "$1/git"
  chmod +x "$1/git"
}
# merge_tree_fails DIR: write DIR/git, a git that exits 128 for `merge-tree`, so no merge can be tried, and runs the
# git that was on PATH for everything else.
merge_tree_fails() {
  local real; real=$(command -v git)
  mkdir -p "$1"
  printf '#!/bin/sh\nif [ "${1:-}" = merge-tree ]; then exit 128; fi\nexec "%s" "$@"\n' "$real" > "$1/git"
  chmod +x "$1/git"
}
# fragments_on_main: commit changelog.d/x.md on main, so the repo keeps release notes as fragments and the three
# release paths are left out. It leaves main checked out.
fragments_on_main() {
  git checkout -q main || return 1
  mkdir -p changelog.d || return 1
  echo '### Added' > changelog.d/x.md || return 1
  git add changelog.d/x.md || return 1
  git commit -qm "changelog.d on main"
}
# task SLUG...: a task folder with a state file, for each slug.
task() { local s; for s in "$@"; do "$BIN/quorum-state" --task "$s" init MEDIUM BUILDING || return 1; done; }
# row N SLUG: line N of the task's overlap.tsv. rows SLUG: how many lines it has.
row() { sed -n "${1}p" ".tasks/$2/overlap.tsv"; }
rows() { grep -c '' ".tasks/$1/overlap.tsv"; }
# header MODE SLUG: line 1 of the task's overlap.tsv is the header for MODE.
header() { row 1 "$2" | grep -q -E "^# quorum-overlap 1 mode=$1 recorded=[0-9]+\$"; }
# header_alone SLUG: the task's overlap.tsv is the branch mode's header and nothing else.
header_alone() { header branch "$1" && [ "$(rows "$1")" -eq 1 ]; }
# ends WORDS: the last call's first stdout line ends with WORDS.
ends() { case "${lines[0]}" in *"$1") return 0 ;; esac; echo "line 1 is: ${lines[0]:-}"; return 1; }
LISTED="overlap: the files are listed in .tasks/mine/overlap.tsv"
# err_is LINE...: the last call's stderr is exactly these lines.
err_is() {
  local want; want=$(printf '%s\n' "$@")
  if [ "$stderr" = "$want" ]; then return 0; fi
  printf 'stderr was:\n%s\nwanted:\n%s\n' "$stderr" "$want"
  return 1
}
# usage_said REASON: the last call's stderr is the one usage-error line for REASON.
usage_said() { err_is "quorum-overlap: $1; run quorum-overlap --help for the usage"; }
# alone SLUG: how the line that says nothing was shared ends, for the task SLUG.
alone() { printf '.tasks/%s/overlap.tsv has the header alone' "$1"; }
MOVED="quorum-overlap: base moved: main has commits feat/mine lacks"
UNPRINTED=" in the name are not printed"

@test "conflict mode: exit 0 clean, 1 with the paths, 2 for a bad ref" {
  branch_edit feat/a main f.txt 1 a
  branch_edit feat/b main f.txt 1 b
  branch_edit feat/c main f.txt 9 c
  before=$(git status --porcelain)

  # Line 1 against line 9: a clean merge.
  ov conflict feat/a feat/c
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]

  # Line 1 on both sides: the path, and nothing else.
  ov conflict feat/a feat/b
  [ "$status" -eq 1 ]
  [ "$output" = "f.txt" ]
  err_is "quorum-overlap: the merge of feat/a and feat/b conflicts in 1 path(s)"

  # A ref that names no commit.
  ov conflict feat/a nope
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  one_stderr_line
  says "quorum-overlap: not a commit: nope"

  # After `conflict` every word is a ref, also one spelled like a subcommand or an option.
  ov conflict plan branch
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  says "not a commit: plan"
  not_says "usage"
  ov conflict --task feat/a
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  says "not a commit: --task"

  # A merge that conflicts in a left-out path alone reads as clean (main keeps release notes as fragments).
  fragments_on_main
  printf '%s\n' 1 2 3 > CHANGELOG.md
  git add CHANGELOG.md && git commit -qm changelog
  branch_edit feat/d main CHANGELOG.md 1 d
  branch_edit feat/e main CHANGELOG.md 1 e
  ov conflict feat/d feat/e
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]

  # Fewer or more than two refs, and an option before the subcommand.
  ov conflict HEAD
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  one_stderr_line
  usage_said "conflict needs two REFs, got 1"
  ov conflict HEAD HEAD HEAD
  [ "$status" -eq 2 ]
  usage_said "conflict needs two REFs, got 3"
  ov --task demo conflict HEAD HEAD
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  one_stderr_line
  usage_said "conflict takes no --task"

  # It reads no task and writes no file.
  [ "$(git status --porcelain)" = "$before" ]
  [ "$(git branch --show-current)" = main ]
  [ ! -e .tasks ]
}

@test "older git: shared files are unchecked and the merge is not tried" {
  branch_edit feat/a main f.txt 1 a
  branch_edit feat/b main f.txt 1 b
  shim="$BATS_TEST_TMPDIR/old-git"; old_git "$shim"
  export GIT_LOG="$BATS_TEST_TMPDIR/git.log"

  # These two conflict (the test above), so only the version stops the merge.
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" conflict feat/a feat/b
  [ "$status" -eq 3 ]
  [ -z "$output" ]
  one_stderr_line
  says "skipped"
  says "2.37.0"
  grep -q -e '--version' "$GIT_LOG"
  if grep -q 'merge-tree' "$GIT_LOG"; then echo "the merge was tried: $(grep 'merge-tree' "$GIT_LOG")"; return 1; fi

  # branch mode: the shared file is a row, its state is unchecked, and the line says why.
  task a b
  : > "$GIT_LOG"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task a branch
  [ "$status" -eq 0 ]
  [ "$(rows a)" -eq 2 ]
  [ "$(row 2 a)" = "$(printf 'b\tfeat/b\tf.txt\tunchecked')" ]
  [ "${lines[0]}" = "overlap: b (feat/b) changes files this branch changes: 1 shared, conflict check skipped (git 2.37.0 is older than 2.38)" ]
  [ "${lines[1]}" = "overlap: the files are listed in .tasks/a/overlap.tsv" ]
  [ "${#lines[@]}" -eq 2 ]
  [ -z "$stderr" ]
  grep -q -e 'diff' "$GIT_LOG"
  if grep -q 'merge-tree' "$GIT_LOG"; then echo "the merge was tried: $(grep 'merge-tree' "$GIT_LOG")"; return 1; fi
}

@test "overlap: two task branches change one file in different places" {
  task mine other
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main f.txt 9 other

  ov --task mine branch
  [ "$status" -eq 0 ]
  header branch mine
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tf.txt\tclean')" ]
  [ "$(rows mine)" -eq 2 ]
  [ "$output" = "$(printf '%s\n%s' "overlap: other (feat/other) changes files this branch changes: 1 shared, 0 in conflict" "$LISTED")" ]
  [ -z "$stderr" ]
}

@test "conflict: two task branches change the same lines" {
  task mine other
  # feat/other starts at the first commit; main then changes line 1 of g.txt; feat/mine starts after that.
  branch_edit feat/other main f.txt 1 other
  branch_edit feat/other main g.txt 1 other
  branch_edit main main g.txt 1 main
  branch_edit feat/mine main f.txt 1 mine

  # The merge conflicts in both files, and feat/mine changes only f.txt.
  ov conflict feat/mine feat/other
  [ "$status" -eq 1 ]
  [ "$output" = "$(printf 'f.txt\ng.txt')" ]

  ov --task mine branch
  [ "$status" -eq 0 ]
  header branch mine
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tf.txt\tconflict')" ]
  [ "$(rows mine)" -eq 2 ]
  if grep -q -F 'g.txt' .tasks/mine/overlap.tsv; then echo "g.txt is a row"; return 1; fi
  [ "${lines[0]}" = "overlap: other (feat/other) changes files this branch changes: 1 shared, 1 in conflict" ]
  [ "${lines[1]}" = "$LISTED" ]
  [ "${#lines[@]}" -eq 2 ]
  [ -z "$stderr" ]
}

@test "renamed: the other branch renames a file this branch changes" {
  task mine other third
  # feat/other renames f.txt and changes its line 1; feat/third renames g.txt and changes its line 9.
  git checkout -q -b feat/other main
  git mv f.txt h.txt
  awk 'NR == 1 { print "other"; next } { print }' h.txt > h.new && mv h.new h.txt
  git commit -qam "feat/other: f.txt is h.txt"
  git checkout -q main
  git checkout -q -b feat/third main
  git mv g.txt k.txt
  awk 'NR == 9 { print "third"; next } { print }' k.txt > k.new && mv k.new k.txt
  git commit -qam "feat/third: g.txt is k.txt"
  git checkout -q main
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/mine main g.txt 1 mine

  # Git follows the rename of g.txt and merges line 1 with line 9: the g.txt row below is not the merge's doing.
  ov conflict feat/mine feat/third
  [ "$status" -eq 0 ]
  [ -z "$output" ]

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ "$(rows mine)" -eq 3 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tf.txt\tconflict')" ]
  [ "$(row 3 mine)" = "$(printf 'third\tfeat/third\tg.txt\tconflict')" ]
  if grep -q -E 'h\.txt|k\.txt' .tasks/mine/overlap.tsv; then echo "a new name is a row"; return 1; fi
  [ "${lines[0]}" = "overlap: other (feat/other) changes files this branch changes: 1 shared, 1 in conflict" ]
  [ "${lines[1]}" = "overlap: third (feat/third) changes files this branch changes: 1 shared, 1 in conflict" ]
  [ "${lines[2]}" = "$LISTED" ]
  [ -z "$stderr" ]

  # The same pair from the other side: the file is gone from this task's own tip.
  ov --task other branch
  [ "$status" -eq 0 ]
  [ "$(rows other)" -eq 2 ]
  [ "$(row 2 other)" = "$(printf 'mine\tfeat/mine\tf.txt\tconflict')" ]
}

@test "odd names: a space and a non-ASCII letter are a row, a newline is skipped" {
  task mine other
  # A space and a two-byte letter, written as bytes so this file stays ASCII.
  name=$(printf 'sp ace \303\251.txt')
  printf '%s\n' 1 2 3 4 5 6 7 8 9 > "$name"
  git add "$name" && git commit -qm odd
  branch_edit feat/mine main "$name" 1 mine
  branch_edit feat/mine main g.txt 1 mine
  branch_edit feat/other main "$name" 9 other

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ "$(rows mine)" -eq 2 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\t%s\tclean' "$name")" ]
  ends "1 shared, 0 in conflict"
  [ -z "$stderr" ]

  # feat/other gains two paths no file system is asked to hold: `x<NL>A<NL>g.txt` and `t<TAB>ab.txt`. Printed as
  # they are, the first would read as two changed files, `x` and `g.txt`, and feat/mine changes g.txt.
  built=1
  blob=$(printf 'x\n' | git hash-object -w --stdin) || built="hash-object"
  if [ "$built" = 1 ]; then
    tree=$( { git ls-tree -z feat/other; printf '100644 blob %s\tx\nA\ng.txt\0' "$blob"; printf '100644 blob %s\tt\tab.txt\0' "$blob"; } | git mktree -z) || built="mktree -z"
  fi
  if [ "$built" = 1 ]; then c=$(git commit-tree -p feat/other -m nl "$tree") || built="commit-tree"; fi
  if [ "$built" = 1 ]; then git update-ref refs/heads/feat/other "$c" || built="update-ref"; fi
  if [ "$built" != 1 ]; then
    case "$(uname -s)" in MINGW*|MSYS*) skip 'git cannot hold a path with a newline or a tab here' ;; esac
    echo "git $built failed"
    return 1
  fi

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ "$(rows mine)" -eq 2 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\t%s\tclean' "$name")" ]
  if grep -q -F 'g.txt' .tasks/mine/overlap.tsv; then echo "g.txt is a row"; return 1; fi
  one_stderr_line
  says "skipped 2 path(s)"
  says "tab or newline"
}

@test "no overlap: two task branches change different files" {
  task mine other idle
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main g.txt 1 other
  # A task whose branch has no commit of its own shares nothing.
  git branch feat/idle main

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "quorum-overlap: no file shared with the other tasks' branches (2 compared); $(alone mine)"
  header_alone mine
}

@test "two other tasks: rows and lines are sorted by slug" {
  task mine zed abe
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/mine main g.txt 1 mine
  branch_edit feat/zed main g.txt 9 zed
  branch_edit feat/abe main g.txt 5 abe
  branch_edit feat/abe main f.txt 9 abe

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ "$(rows mine)" -eq 4 ]
  [ "$(row 2 mine)" = "$(printf 'abe\tfeat/abe\tf.txt\tclean')" ]
  [ "$(row 3 mine)" = "$(printf 'abe\tfeat/abe\tg.txt\tclean')" ]
  [ "$(row 4 mine)" = "$(printf 'zed\tfeat/zed\tg.txt\tclean')" ]
  [ "${lines[0]}" = "overlap: abe (feat/abe) changes files this branch changes: 2 shared, 0 in conflict" ]
  [ "${lines[1]}" = "overlap: zed (feat/zed) changes files this branch changes: 1 shared, 0 in conflict" ]
  [ "${lines[2]}" = "$LISTED" ]
  [ "${#lines[@]}" -eq 3 ]
  [ -z "$stderr" ]
}

@test "merged: gh decides whether a squash-merged task is compared" {
  task mine other
  "$BIN/quorum-state" --task other set pr https://example.com/o/r/pull/12
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main f.txt 9 other
  # A squash merge: the branch is not an ancestor of the default branch.
  run git merge-base --is-ancestor feat/other main
  [ "$status" -ne 0 ]
  shim="$BATS_TEST_TMPDIR/gh"; mkdir -p "$shim"

  printf '#!/bin/sh\necho MERGED\n' > "$shim/gh"; chmod +x "$shim/gh"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "quorum-overlap: no other task's branch was compared (each was skipped or has merged); $(alone mine)"
  header_alone mine

  printf '#!/bin/sh\necho OPEN\n' > "$shim/gh"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine branch
  [ "$status" -eq 0 ]
  [ "$(rows mine)" -eq 2 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tf.txt\tclean')" ]
  ends "1 shared, 0 in conflict"
}

@test "left out: the changelog, the manifest, changelog.d and .tasks are never shared" {
  mkdir -p .claude-plugin changelog.d .tasks
  for f in CHANGELOG.md .claude-plugin/plugin.json changelog.d/x.md .tasks/note.md; do printf '%s\n' 1 2 3 > "$f"; done
  git add CHANGELOG.md .claude-plugin/plugin.json changelog.d/x.md
  git add -f .tasks/note.md
  git commit -qm "the left-out paths"
  task mine other
  for f in CHANGELOG.md .claude-plugin/plugin.json changelog.d/x.md .tasks/note.md; do
    branch_edit feat/mine main "$f" 1 mine
    branch_edit feat/other main "$f" 3 other
  done
  # Both branches change all four.
  [ "$(git diff --name-only main feat/mine | grep -c '')" -eq 4 ]
  [ "$(git diff --name-only main feat/mine)" = "$(git diff --name-only main feat/other)" ]

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "quorum-overlap: no file shared with the other tasks' branches (1 compared); $(alone mine)"
  header_alone mine
}

@test "plan mode: the files come from files.tsv rows that name a step" {
  task mine other
  # f.txt is a file a step names; g.txt is a changed file no step names.
  printf '# quorum-files 1 head=x base=- since=- recorded=1\nM\t-\t-\tf.txt\t-\t1\t-\nM\t1\t1\tg.txt\t-\t-\t-\n' > .tasks/mine/files.tsv
  branch_edit feat/other main f.txt 1 other
  branch_edit feat/other main g.txt 1 other
  [ ! -e .tasks/mine/plan.md ]
  run git show-ref --verify --quiet refs/heads/feat/mine
  [ "$status" -ne 0 ]

  ov --task mine plan
  [ "$status" -eq 0 ]
  header plan mine
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tf.txt\tshared')" ]
  [ "$(rows mine)" -eq 2 ]
  [ "$output" = "$(printf '%s\n%s' "overlap: other (feat/other) changes files this plan names: 1 shared" "$LISTED")" ]
  [ -z "$stderr" ]

  # With no files.tsv there are no plan files: it says so and writes nothing.
  rm .tasks/mine/files.tsv .tasks/mine/overlap.tsv
  ov --task mine plan
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  one_stderr_line
  says "no files.tsv for task mine"
  [ ! -e .tasks/mine/overlap.tsv ]
}

@test "fix branch: a task on fix/<slug> with no bug key is compared" {
  task mine other
  branch_edit feat/mine main f.txt 1 mine
  branch_edit fix/other main f.txt 9 other
  [ "$("$BIN/quorum-state" --task other get bug)" != true ]

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ "$(rows mine)" -eq 2 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfix/other\tf.txt\tclean')" ]
  [ "${lines[0]}" = "overlap: other (fix/other) changes files this branch changes: 1 shared, 0 in conflict" ]
}

@test "from a worktree: the other task is found and the list is in this task's folder" {
  task mine other
  branch_edit feat/other main f.txt 9 other
  # Where a junction is made, start's stderr has lines: only its stdout is read.
  run --separate-stderr "$BIN/quorum-branch" start mine --worktree
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = "feat/mine" ]
  wt=${lines[1]}
  awk 'NR == 1 { print "mine"; next } { print }' "$wt/f.txt" > "$wt/f.new" && mv "$wt/f.new" "$wt/f.txt"
  git -C "$wt" commit -qam "feat/mine: line 1 of f.txt"

  # Inside the worktree, with no --task: the task is the worktree's own.
  run --separate-stderr bash -c 'cd "$1" && shift && "$@"' _ "$wt" "$BIN/quorum-overlap" branch
  [ "$status" -eq 0 ]
  [ -f "$wt/.tasks/mine/overlap.tsv" ]
  [ "$(sed -n 2p "$wt/.tasks/mine/overlap.tsv")" = "$(printf 'other\tfeat/other\tf.txt\tclean')" ]
  [ "$(grep -c '' "$wt/.tasks/mine/overlap.tsv")" -eq 2 ]
  [ "${lines[0]}" = "overlap: other (feat/other) changes files this branch changes: 1 shared, 0 in conflict" ]
  [ "${lines[1]}" = "$LISTED" ]
  [ "${#lines[@]}" -eq 2 ]
  [ -z "$stderr" ]
}

@test "never blocks: plan and branch exit 0 when they cannot report" {
  # Outside any git repo.
  mkdir "$BATS_TEST_TMPDIR/norepo"
  for mode in plan branch; do
    run --separate-stderr env GIT_CEILING_DIRECTORIES="$BATS_TEST_TMPDIR" bash -c 'cd "$1" && shift && "$@"' _ "$BATS_TEST_TMPDIR/norepo" "$BIN/quorum-overlap" "$mode"
    [ "$status" -eq 0 ]
    [ -z "$output" ]
    one_stderr_line
    says "quorum-overlap: "
  done

  # A task with no branch yet: branch mode writes nothing.
  task mine other
  ov --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  one_stderr_line
  says "task mine has no branch yet"
  [ ! -e .tasks/mine/overlap.tsv ]

  # A fixture on which neither mode leaves early: a files.tsv row that names a step, a branch for this task, and a
  # shared file. Without the shim, plan replaces an earlier overlap.tsv.
  printf '# quorum-files 1 head=x base=- since=- recorded=1\nM\t1\t1\tf.txt\t-\t1\t-\n' > .tasks/mine/files.tsv
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main f.txt 9 other
  old="$BATS_TEST_TMPDIR/old.tsv"
  echo old > "$old"
  cp "$old" .tasks/mine/overlap.tsv
  ov --task mine plan
  [ "$status" -eq 0 ]
  header plan mine
  cp "$old" .tasks/mine/overlap.tsv

  # The move into place fails: one line, exit 0, the earlier file as it was, and no temporary file left.
  shim="$BATS_TEST_TMPDIR/no-mv"; mkdir -p "$shim"
  printf '#!/bin/sh\nexit 1\n' > "$shim/mv"; chmod +x "$shim/mv"
  for mode in plan branch; do
    run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine "$mode"
    [ "$status" -eq 0 ]
    [ -z "$output" ]
    one_stderr_line
    says "can't write .tasks/mine/overlap.tsv"
    cmp "$old" .tasks/mine/overlap.tsv
    [ "$(ls -A .tasks/mine | grep -c -F '.overlap.tsv.' || true)" -eq 0 ]
  done

  # Only a usage error exits 2.
  ov frobnicate
  [ "$status" -eq 2 ]
  one_stderr_line
  usage_said "unknown argument: frobnicate"
  ov
  [ "$status" -eq 2 ]
  one_stderr_line
  usage_said "give one of plan, branch, conflict or base"
  ov plan branch
  [ "$status" -eq 2 ]
  usage_said "give one of plan, branch, conflict or base"
  ov branch extra
  [ "$status" -eq 2 ]
  usage_said "unknown argument: extra"
  ov plan --task
  [ "$status" -eq 2 ]
  usage_said "--task needs a SLUG"
  ov --task 'bad slug' plan
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-overlap: invalid slug: bad slug" ]
  cmp "$old" .tasks/mine/overlap.tsv
}

@test "writes nothing else: the tree, the branch and the state file are as before" {
  task mine other
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main f.txt 1 other
  status_before=$(git status --porcelain)
  sums_before=$(cksum .tasks/mine/state.md .tasks/other/state.md)
  refs_before=$(git for-each-ref)
  folder_before=$(ls -A .tasks/mine)

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tf.txt\tconflict')" ]

  [ "$(git status --porcelain)" = "$status_before" ]
  [ "$(git branch --show-current)" = main ]
  [ "$(cksum .tasks/mine/state.md .tasks/other/state.md)" = "$sums_before" ]
  [ "$(git for-each-ref)" = "$refs_before" ]
  # The task's folder gained overlap.tsv and nothing else; the other task's folder gained nothing.
  [ "$(ls -A .tasks/mine | sort)" = "$( { printf '%s\n' "$folder_before"; echo overlap.tsv; } | sort)" ]
  [ ! -e .tasks/other/overlap.tsv ]
}

@test "one skipped task: a branch with no merge-base is named and the rest are reported" {
  task mine other orphan
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main f.txt 9 other
  # A branch with a history of its own, which changes f.txt too.
  git checkout -q --orphan feat/orphan
  git commit -qm orphan
  git checkout -q main
  run git merge-base feat/orphan main
  [ "$status" -ne 0 ]

  ov --task mine branch
  [ "$status" -eq 0 ]
  one_stderr_line
  says "quorum-overlap: skipped task orphan (feat/orphan)"
  [ "$(rows mine)" -eq 2 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tf.txt\tclean')" ]
  [ "${lines[0]}" = "overlap: other (feat/other) changes files this branch changes: 1 shared, 0 in conflict" ]
  [ "${lines[1]}" = "$LISTED" ]
}

# out_is LINE...: the last call's stdout is exactly these lines.
out_is() {
  local want; want=$(printf '%s\n' "$@")
  if [ "$output" = "$want" ]; then return 0; fi
  printf 'stdout was:\n%s\nwanted:\n%s\n' "$output" "$want"
  return 1
}
# out_has LINE / out_lacks TEXT: one stdout line is LINE; no stdout line holds TEXT.
out_has() { case "$NL$output$NL" in *"$NL$1$NL"*) return 0 ;; esac; printf 'no line "%s" in:\n%s\n' "$1" "$output"; return 1; }
out_lacks() { case "$output" in *"$1"*) printf '"%s" is in:\n%s\n' "$1" "$output"; return 1 ;; esac; return 0; }
NL=$'\n'
# odd_edit REF NAME TEXT: commit on REF a tree that is REF's with the top-level file NAME set to TEXT (and a newline),
# then move REF there. It goes through git's object store alone (ls-tree, mktree, commit-tree), so NAME may hold a
# tab that no file system here is asked to hold. When a git call fails it says which in ODD_FAILED and returns 1.
ODD_FAILED=""
odd_edit() {
  local blob tree c
  blob=$(printf '%s\n' "$3" | git hash-object -w --stdin) || { ODD_FAILED="hash-object"; return 1; }
  tree=$( { git ls-tree -z "$1" | while IFS= read -r -d '' rec; do
              case "$rec" in (*"	$2") ;; (*) printf '%s\0' "$rec" ;; esac
            done
            printf '100644 blob %s\t%s\0' "$blob" "$2"; } | git mktree -z) || { ODD_FAILED="mktree -z"; return 1; }
  c=$(git commit-tree -p "$1" -m "$1: $2" "$tree") || { ODD_FAILED="commit-tree"; return 1; }
  git update-ref "refs/heads/$1" "$c" || { ODD_FAILED="update-ref"; return 1; }
}
# odd_failed: after a failed odd_edit, skip on Git for Windows (as the odd-names test does), and fail elsewhere.
odd_failed() {
  case "$(uname -s)" in MINGW*|MSYS*) skip "git cannot hold a path with a tab here ($ODD_FAILED failed)" ;; esac
  echo "git $ODD_FAILED failed"
  return 1
}

@test "base mode: not moved" {
  task mine
  branch_edit feat/mine main f.txt 1 mine
  before=$(git status --porcelain)

  ov --task mine base main
  [ "$status" -eq 0 ]
  out_is "branch: feat/mine" "base: not moved"
  [ -z "$stderr" ]
  [ ! -e .tasks/mine/overlap.tsv ]
  [ "$(git status --porcelain)" = "$before" ]
  [ "$(git branch --show-current)" = main ]
}

@test "base mode: moved, nothing shared" {
  task mine
  branch_edit feat/mine main f.txt 1 mine
  branch_edit main main g.txt 1 main

  ov --task mine base main
  [ "$status" -eq 0 ]
  out_is "branch: feat/mine" "base: moved"
  err_is "$MOVED"
}

@test "base mode: moved, shared files" {
  fragments_on_main
  printf '%s\n' 1 2 3 4 5 6 7 8 9 > CHANGELOG.md
  git add CHANGELOG.md && git commit -qm changelog
  task mine
  # Two shared files, and CHANGELOG.md, changed on both sides, is left out. g.txt is changed first on the branch;
  # the lines still come in path order, as git lists them.
  branch_edit feat/mine main g.txt 1 mine
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/mine main CHANGELOG.md 1 mine
  branch_edit main main f.txt 9 main
  branch_edit main main g.txt 9 main
  branch_edit main main CHANGELOG.md 9 main

  ov --task mine base main
  [ "$status" -eq 0 ]
  out_is "branch: feat/mine" "base: moved" "shared: f.txt" "shared: g.txt"
  err_is "$MOVED"
}

@test "base mode: conflict" {
  printf '%s\n' a b c d e f g h i > h.txt
  git add h.txt && git commit -qm h
  task mine
  # Both change line 1 of f.txt, and both rename h.txt, each to its own name.
  branch_edit feat/mine main f.txt 1 mine
  git checkout -q feat/mine
  git mv h.txt x.txt
  git commit -qm "feat/mine: h.txt is x.txt"
  git checkout -q main
  branch_edit main main f.txt 1 main
  git mv h.txt y.txt
  git commit -qm "main: h.txt is y.txt"

  ov --task mine base main
  [ "$status" -eq 1 ]
  [ "${lines[0]}" = "branch: feat/mine" ]
  [ "${lines[1]}" = "base: moved" ]
  out_has "shared: f.txt"
  out_has "conflict: f.txt"
  # y.txt is a path only the base changed: a conflict, and not a shared file.
  out_has "conflict: y.txt"
  out_lacks "shared: y.txt"
  k=$(printf '%s\n' "$output" | grep -c '^conflict: ')
  err_is "$MOVED" "quorum-overlap: $k path(s) conflict between feat/mine and main"
}

@test "base mode: conflict only in left-out paths" {
  fragments_on_main
  printf '%s\n' 1 2 3 4 5 6 7 8 9 > CHANGELOG.md
  git add CHANGELOG.md && git commit -qm changelog
  task mine
  branch_edit feat/mine main CHANGELOG.md 1 mine
  branch_edit feat/mine main f.txt 1 mine
  branch_edit main main CHANGELOG.md 1 main
  branch_edit main main f.txt 9 main
  # The merge does conflict, in CHANGELOG.md alone.
  run git merge-tree --write-tree --name-only feat/mine main
  [ "$status" -eq 1 ]

  ov --task mine base main
  [ "$status" -eq 0 ]
  out_is "branch: feat/mine" "base: moved" "shared: f.txt"
  err_is "$MOVED"
}

@test "base mode: older git" {
  task mine
  branch_edit feat/mine main f.txt 1 mine
  branch_edit main main f.txt 1 main
  shim="$BATS_TEST_TMPDIR/old-git"; old_git "$shim"
  export GIT_LOG="$BATS_TEST_TMPDIR/git.log"

  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine base main
  [ "$status" -eq 3 ]
  out_is "branch: feat/mine" "base: moved" "shared: f.txt"
  [ "$(printf '%s\n' "$stderr" | grep -c '')" -eq 2 ]
  [ "${stderr%%"$NL"*}" = "$MOVED" ]
  says "2.37.0"
  if grep -q 'merge-tree' "$GIT_LOG"; then echo "the merge was tried: $(grep 'merge-tree' "$GIT_LOG")"; return 1; fi
}

@test "base mode: a tab-named shared file that merges cleanly" {
  task mine
  name=$(printf 't\tab.txt')
  odd_edit main "$name" "$(printf '%s\n' 1 2 3 4 5 6 7 8 9)" || odd_failed
  git branch feat/mine main
  odd_edit feat/mine "$name" "$(printf '%s\n' mine 2 3 4 5 6 7 8 9)" || odd_failed
  odd_edit main "$name" "$(printf '%s\n' 1 2 3 4 5 6 7 8 main)" || odd_failed

  ov --task mine base main
  [ "$status" -eq 0 ]
  out_is "branch: feat/mine" "base: moved"
  err_is "$MOVED" "quorum-overlap: 1 changed and 0 conflicting path(s) with a tab or newline$UNPRINTED"
  # Both sides changed the one file: it is counted once.
  says "1 changed and 0 conflicting path(s) with a tab or newline"
}

@test "base mode: a tab-named file in conflict" {
  task mine
  name=$(printf 't\tab.txt')
  odd_edit main "$name" "$(printf '%s\n' 1 2 3 4 5 6 7 8 9)" || odd_failed
  git branch feat/mine main
  odd_edit feat/mine "$name" "$(printf '%s\n' mine 2 3 4 5 6 7 8 9)" || odd_failed
  odd_edit main "$name" "$(printf '%s\n' main 2 3 4 5 6 7 8 9)" || odd_failed

  ov --task mine base main
  [ "$status" -eq 1 ]
  out_is "branch: feat/mine" "base: moved"
  err_is "$MOVED" "quorum-overlap: 1 changed and 1 conflicting path(s) with a tab or newline$UNPRINTED" \
    "quorum-overlap: 1 path(s) conflict between feat/mine and main"
  says "1 changed and 1 conflicting path(s) with a tab or newline"
}

@test "base mode: two tab-named paths, one changed only on the default branch" {
  task mine
  both=$(printf 't\tab.txt')
  theirs=$(printf 'u\tab.txt')
  odd_edit main "$both" "$(printf '%s\n' 1 2 3 4 5 6 7 8 9)" || odd_failed
  odd_edit main "$theirs" "$(printf '%s\n' 1 2 3)" || odd_failed
  git branch feat/mine main
  odd_edit feat/mine "$both" "$(printf '%s\n' mine 2 3 4 5 6 7 8 9)" || odd_failed
  odd_edit main "$both" "$(printf '%s\n' 1 2 3 4 5 6 7 8 main)" || odd_failed
  odd_edit main "$theirs" "$(printf '%s\n' 1 2 main)" || odd_failed

  ov --task mine base main
  [ "$status" -eq 0 ]
  out_is "branch: feat/mine" "base: moved"
  err_is "$MOVED" "quorum-overlap: 2 changed and 0 conflicting path(s) with a tab or newline$UNPRINTED"
  # Each side's diff is read: the path only the default branch changed counts, and the shared one counts once.
  says "2 changed and 0 conflicting path(s) with a tab or newline"
}

@test "base mode: errors" {
  task mine nob orphan
  branch_edit feat/mine main f.txt 1 mine
  git checkout -q --orphan feat/orphan
  git commit -qm orphan
  git checkout -q main
  run git merge-base feat/orphan main
  [ "$status" -ne 0 ]

  for args in "base main" "--task mine base" "--task mine base main main"; do
    # shellcheck disable=SC2086
    ov $args
    [ "$status" -eq 2 ]
    [ -z "$output" ]
    one_stderr_line
    case "$args" in
      "base main") reason="base needs --task SLUG" ;;
      "--task mine base") reason="base needs one REF, got 0" ;;
      *) reason="base needs one REF, got 2" ;;
    esac
    usage_said "$reason"
  done
  ov --task ../x base main
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-overlap: invalid slug: ../x" ]
  ov --task mine base -x
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-overlap: not a commit: -x" ]
  ov --task mine base nope
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-overlap: not a commit: nope" ]
  ov --task nob base main
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-overlap: task nob has no branch" ]
  ov --task orphan base main
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-overlap: no merge-base between feat/orphan and main" ]
}

# The release paths are left out only where the default branch has changelog.d/; in the tests below main has none
# unless the test commits one. changelog_both MINE MAIN: commit CHANGELOG.md on main, then feat/mine changes its line
# MINE and main its line MAIN.
changelog_both() {
  printf '%s\n' 1 2 3 4 5 6 7 8 9 > CHANGELOG.md || return 1
  git add CHANGELOG.md || return 1
  git commit -qm changelog || return 1
  branch_edit feat/mine main CHANGELOG.md "$1" mine || return 1
  branch_edit main main CHANGELOG.md "$2" main
}
# broken_default: origin/HEAD names origin/nope, which neither refs/heads/ nor refs/remotes/origin/ has.
broken_default() { git symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/nope; }
# earlier_list: a fixture on which plan and branch mode would write a row (a files.tsv row that names a step, a
# branch for this task, a shared file), and an earlier overlap.tsv, a copy of $old, to keep.
earlier_list() {
  task mine other || return 1
  printf '# quorum-files 1 head=x base=- since=- recorded=1\nM\t1\t1\tf.txt\t-\t1\t-\n' > .tasks/mine/files.tsv ||
    return 1
  branch_edit feat/mine main f.txt 1 mine || return 1
  branch_edit feat/other main f.txt 9 other || return 1
  old="$BATS_TEST_TMPDIR/old.tsv"
  echo old > "$old" || return 1
  cp "$old" .tasks/mine/overlap.tsv
}

@test "base mode: with no changelog.d/, a CHANGELOG.md conflict is listed, exit 1" {
  task mine
  changelog_both 1 1

  ov --task mine base main
  [ "$status" -eq 1 ]
  out_is "branch: feat/mine" "base: moved" "shared: CHANGELOG.md" "conflict: CHANGELOG.md"
  err_is "$MOVED" "quorum-overlap: 1 path(s) conflict between feat/mine and main"
}

@test "branch mode: with no changelog.d/, a shared CHANGELOG.md is a row" {
  task mine other
  printf '%s\n' 1 2 3 4 5 6 7 8 9 > CHANGELOG.md
  git add CHANGELOG.md && git commit -qm changelog
  branch_edit feat/mine main CHANGELOG.md 1 mine
  branch_edit feat/other main CHANGELOG.md 9 other

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ "$(rows mine)" -eq 2 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tCHANGELOG.md\tclean')" ]
  out_is "overlap: other (feat/other) changes files this branch changes: 1 shared, 0 in conflict" "$LISTED"
}

@test "plan mode: with no changelog.d/, a planned CHANGELOG.md another task changed is shared" {
  task mine other
  printf '%s\n' 1 2 3 4 5 6 7 8 9 > CHANGELOG.md
  git add CHANGELOG.md && git commit -qm changelog
  printf '# quorum-files 1 head=x base=- since=- recorded=1\nM\t1\t1\tCHANGELOG.md\t-\t1\t-\n' > .tasks/mine/files.tsv
  branch_edit feat/other main CHANGELOG.md 1 other

  ov --task mine plan
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ "$(rows mine)" -eq 2 ]
  [ "$(row 2 mine)" = "$(printf 'other\tfeat/other\tCHANGELOG.md\tshared')" ]
  out_is "overlap: other (feat/other) changes files this plan names: 1 shared" "$LISTED"
}

@test "conflict mode: with no changelog.d/, a CHANGELOG.md-only conflict is exit 1" {
  changelog_both 1 1

  ov conflict feat/mine main
  [ "$status" -eq 1 ]
  [ "$output" = "CHANGELOG.md" ]
  err_is "quorum-overlap: the merge of feat/mine and main conflicts in 1 path(s)"
}

@test "conflict mode: the default branch's changelog.d decides, not the checkout's" {
  changelog_both 1 1
  mainwas=$(git rev-parse main)

  # (a) main has no changelog.d/; the checkout, side, has one: the CHANGELOG.md conflict counts.
  git checkout -q -b side main
  mkdir changelog.d
  echo '### Added' > changelog.d/x.md
  git add changelog.d/x.md && git commit -qm "side: changelog.d"
  [ -d changelog.d ]
  ov conflict feat/mine "$mainwas"
  [ "$status" -eq 1 ]
  [ "$output" = "CHANGELOG.md" ]
  err_is "quorum-overlap: the merge of feat/mine and $mainwas conflicts in 1 path(s)"

  # (b) main has changelog.d/; the checkout, side2, removed it: CHANGELOG.md is left out.
  fragments_on_main
  git checkout -q -b side2 main
  git rm -q -r changelog.d && git commit -qm "side2: no changelog.d"
  [ ! -e changelog.d ]
  ov conflict feat/mine "$mainwas"
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
}

@test "conflict mode: the default branch only on origin, with changelog.d, leaves CHANGELOG.md out" {
  changelog_both 1 1
  git checkout -q -b tmp main
  mkdir changelog.d
  echo '### Added' > changelog.d/x.md
  git add changelog.d/x.md && git commit -qm "trunk: changelog.d"
  c=$(git rev-parse HEAD)
  git checkout -q main
  git branch -q -D tmp
  git update-ref refs/remotes/origin/trunk "$c"
  git symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/trunk
  run git show-ref --verify --quiet refs/heads/trunk
  [ "$status" -ne 0 ]

  ov conflict feat/mine main
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
}

@test "base mode: no readable default branch" {
  task mine
  changelog_both 1 1
  broken_default

  ov --task mine base main
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  one_stderr_line
  says "default branch"
}

@test "conflict mode: no readable default branch" {
  changelog_both 1 1
  broken_default

  ov conflict feat/mine main
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  one_stderr_line
  says "default branch"
}

@test "plan mode: no readable default branch" {
  earlier_list
  broken_default

  ov --task mine plan
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  one_stderr_line
  says "default branch"
  cmp "$old" .tasks/mine/overlap.tsv
}

@test "branch mode: no readable default branch" {
  earlier_list
  broken_default

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  one_stderr_line
  says "default branch"
  cmp "$old" .tasks/mine/overlap.tsv
}

@test "conflict mode: reads the default branch of the current directory's repo, not CLAUDE_PROJECT_DIR's" {
  changelog_both 1 1
  other="$BATS_TEST_TMPDIR/other-repo"
  git init -q -b main "$other"
  git -C "$other" -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
  git -C "$other" symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/nope

  run --separate-stderr env CLAUDE_PROJECT_DIR="$other" "$BIN/quorum-overlap" conflict feat/mine main
  [ "$status" -eq 1 ]
  [ "$output" = "CHANGELOG.md" ]
  err_is "quorum-overlap: the merge of feat/mine and main conflicts in 1 path(s)"
}

ONE="give one of plan, branch, conflict or base"
EACH="quorum-overlap: no other task's branch was compared (each was skipped or has merged)"
# usage_is REASON ARGS...: run the helper with ARGS; it exits 2, prints nothing on stdout, and its stderr is the one
# usage-error line for REASON.
usage_is() {
  local reason=$1
  shift
  ov "$@"
  [ "$status" -eq 2 ] || { echo "exit $status for: $*"; return 1; }
  [ -z "$output" ] || { echo "stdout for: $*: $output"; return 1; }
  usage_said "$reason"
}

@test "explains: --help and -h print the header, outside a git repo" {
  norepo="$BATS_TEST_TMPDIR/norepo"
  mkdir "$norepo"
  want=$(sed -n '2,/^set -euo pipefail$/p' "$BIN/quorum-overlap" | sed '$d' | sed -e 's/^# //' -e 's/^#$//')
  first=$(sed -n 2p "$BIN/quorum-overlap")
  for flag in --help -h; do
    run --separate-stderr env GIT_CEILING_DIRECTORIES="$BATS_TEST_TMPDIR" \
      bash -c 'cd "$1" && shift && "$@"' _ "$norepo" "$BIN/quorum-overlap" "$flag"
    [ "$status" -eq 0 ]
    [ -z "$stderr" ]
    [ "$output" = "$want" ]
    [ "${lines[0]}" = "${first#\# }" ]
    printf '%s\n' "$output" | grep -q '^  quorum-overlap conflict REF REF'
    printf '%s\n' "$output" | grep -q '^Exit codes:'
  done
}

@test "explains: help starts with the mode to run first, examples and what in conflict means" {
  ov --help
  [ "$status" -eq 0 ]
  # The start block: from the help's third line (after the first line and a blank one) to the full usage list.
  start=$(printf '%s\n' "$output" | sed -n '3,/^  quorum-overlap \[--task SLUG\] plan /p')
  first="Start here: \`quorum-overlap branch\` compares this task's branch with each other unmerged task's branch"
  [ "$(printf '%s\n' "$start" | sed -n 1p)" = "$first, and tries" ]
  printf '%s\n' "$start" | grep -q '^  quorum-overlap branch '
  printf '%s\n' "$start" | grep -q '^  quorum-overlap --task SLUG branch '
  printf '%s\n' "$start" | grep -q '^  quorum-overlap conflict main HEAD '
  printf '%s\n' "$start" | grep -q '^A shared file is "in conflict" when the merge conflicts in that path, or when one'
  # With no active task, the start block says how to name one.
  printf '%s\n' "$start" | grep -q 'With no active task, name one with --task SLUG: a task.s slug is the name of its$'
  printf '%s\n' "$start" | grep -q '^folder under \.tasks/\.$'
}

@test "explains: with no active task, plan and branch say to name one with --task SLUG" {
  task mine
  for mode in branch plan; do
    ov "$mode"
    [ "$status" -eq 0 ]
    [ -z "$output" ]
    err_is "quorum-overlap: no active task; name one with --task SLUG, the name of its folder under .tasks/"
  done
}

@test "explains: help wins over an unknown word, two commands, a missing command and a bad slug" {
  ov --help
  help=$output
  [ -n "$help" ]
  for args in "bogus --help" "plan branch --help" "--task ../x --help" "--task x --help" "plan --help" "-h bogus"; do
    echo "args: $args"
    # shellcheck disable=SC2086
    ov $args
    [ "$status" -eq 0 ]
    [ -z "$stderr" ]
    [ "$output" = "$help" ]
  done
}

@test "explains: --task --help is a missing slug, conflict --help main is a ref" {
  usage_is "--task needs a SLUG" --task --help
  ov conflict --help main
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  err_is "quorum-overlap: not a commit: --help"
}

@test "explains: usage errors for words and commands" {
  usage_is "--task needs a SLUG" --task
  usage_is "--task needs a SLUG" --task ''
  usage_is "--task needs a SLUG" --task -x
  usage_is "unknown argument: bogus" bogus
  usage_is "$ONE" plan branch
  usage_is "$ONE" branch plan
  usage_is "$ONE" plan conflict a b
  usage_is "$ONE" plan base main
  usage_is "$ONE" --task x plan conflict a b
  usage_is "$ONE"
}

@test "explains: usage errors for conflict and base" {
  usage_is "conflict takes no --task" --task x conflict a b
  usage_is "conflict needs two REFs, got 1" conflict main
  usage_is "conflict needs two REFs, got 3" conflict a b c
  usage_is "base needs --task SLUG" base main
  usage_is "base needs --task SLUG" base
  usage_is "base needs one REF, got 0" --task x base
  usage_is "base needs one REF, got 2" --task x base a b
}

@test "explains: conflict mode counts the paths the merge conflicts in" {
  branch_edit feat/a main f.txt 1 a
  branch_edit feat/a main g.txt 1 a
  branch_edit feat/b main f.txt 1 b
  branch_edit feat/b main g.txt 1 b
  branch_edit feat/c main f.txt 9 c

  ov conflict feat/a feat/b
  [ "$status" -eq 1 ]
  out_is f.txt g.txt
  err_is "quorum-overlap: the merge of feat/a and feat/b conflicts in 2 path(s)"

  ov conflict feat/a feat/c
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
}

@test "explains: base mode says the base moved, then counts the conflicts" {
  task mine
  branch_edit feat/mine main f.txt 1 mine
  branch_edit main main f.txt 1 main

  ov --task mine base main
  [ "$status" -eq 1 ]
  out_is "branch: feat/mine" "base: moved" "shared: f.txt" "conflict: f.txt"
  err_is "$MOVED" "quorum-overlap: 1 path(s) conflict between feat/mine and main"
}

@test "explains: a tab-named conflicting path counts" {
  task mine
  name=$(printf 't\tab.txt')
  nine=$(printf '%s\n' 1 2 3 4 5 6 7 8 9)
  odd_edit main "$name" "$nine" || odd_failed
  git branch feat/mine main
  for f in "$name" f.txt; do
    odd_edit feat/mine "$f" "$(printf '%s\n' mine 2 3 4 5 6 7 8 9)" || odd_failed
    odd_edit main "$f" "$(printf '%s\n' main 2 3 4 5 6 7 8 9)" || odd_failed
  done

  ov conflict feat/mine main
  [ "$status" -eq 1 ]
  out_is f.txt
  err_is "quorum-overlap: 1 conflicting path(s) with a tab or newline in the name are not printed" \
    "quorum-overlap: the merge of feat/mine and main conflicts in 2 path(s)"

  ov --task mine base main
  [ "$status" -eq 1 ]
  out_is "branch: feat/mine" "base: moved" "shared: f.txt" "conflict: f.txt"
  err_is "$MOVED" "quorum-overlap: 1 changed and 1 conflicting path(s) with a tab or newline$UNPRINTED" \
    "quorum-overlap: 2 path(s) conflict between feat/mine and main"

  # On exit 3 no merge is tried: the base-moved line, then the unprintable one, then the one naming the version.
  shim="$BATS_TEST_TMPDIR/old-git"; old_git "$shim"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine base main
  [ "$status" -eq 3 ]
  out_is "branch: feat/mine" "base: moved" "shared: f.txt"
  err_is "$MOVED" "quorum-overlap: 1 changed and 0 conflicting path(s) with a tab or newline$UNPRINTED" \
    "quorum-overlap: conflict check skipped: git 2.37.0 is older than 2.38"
}

@test "explains: base moved on exit 0 and 3, first" {
  task mine
  branch_edit feat/mine main f.txt 1 mine
  branch_edit main main g.txt 1 main

  ov --task mine base main
  [ "$status" -eq 0 ]
  out_is "branch: feat/mine" "base: moved"
  err_is "$MOVED"

  branch_edit main main f.txt 1 main
  shim="$BATS_TEST_TMPDIR/old-git"; old_git "$shim"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine base main
  [ "$status" -eq 3 ]
  out_is "branch: feat/mine" "base: moved" "shared: f.txt"
  err_is "$MOVED" "quorum-overlap: conflict check skipped: git 2.37.0 is older than 2.38"
}

@test "explains: no base-moved line when base exits 2 after base: moved" {
  task mine
  branch_edit feat/mine main f.txt 1 mine
  branch_edit main main f.txt 1 main
  shim="$BATS_TEST_TMPDIR/no-merge"; merge_tree_fails "$shim"

  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine base main
  [ "$status" -eq 2 ]
  out_has "base: moved"
  err_is "quorum-overlap: git could not try the merge of feat/mine and main"
}

@test "explains: no other task has a branch" {
  task a b
  branch_edit feat/a main f.txt 1 a

  ov --task a branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "quorum-overlap: no other task has a branch, so nothing was compared; $(alone a)"
  header_alone a
}

@test "explains: no file shared, n compared, in plan and branch modes" {
  task mine other idle
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main g.txt 1 other
  git branch feat/idle main

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "quorum-overlap: no file shared with the other tasks' branches (2 compared); $(alone mine)"
  header_alone mine

  # Plan mode, with a planned file no other task changed; idle, with no branch, is not compared.
  git branch -D -q feat/idle
  printf '# quorum-files 1 head=x base=- since=- recorded=1\nM\t1\t1\tf.txt\t-\t1\t-\n' > .tasks/mine/files.tsv
  ov --task mine plan
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "quorum-overlap: no file shared with the other tasks' branches (1 compared); $(alone mine)"
  header plan mine
  [ "$(rows mine)" -eq 1 ]

  # A planned file another task changed: a row, and no such line.
  printf '# quorum-files 1 head=x base=- since=- recorded=1\nM\t1\t1\tg.txt\t-\t1\t-\n' > .tasks/mine/files.tsv
  ov --task mine plan
  [ "$status" -eq 0 ]
  [ "$(rows mine)" -eq 2 ]
  not_says "header alone"
  [ -z "$stderr" ]
}

@test "explains: a merged task is not counted" {
  task mine other idle
  "$BIN/quorum-state" --task other set pr https://example.com/o/r/pull/12
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main f.txt 9 other
  branch_edit feat/idle main g.txt 1 idle
  shim="$BATS_TEST_TMPDIR/gh"; mkdir -p "$shim"
  printf '#!/bin/sh\necho MERGED\n' > "$shim/gh"; chmod +x "$shim/gh"

  # other shares f.txt and has merged; idle shares nothing.
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "quorum-overlap: no file shared with the other tasks' branches (1 compared); $(alone mine)"
  header_alone mine

  # With only the merged task left.
  git branch -D -q feat/idle
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "$EACH; $(alone mine)"
  header_alone mine
}

@test "explains: an all-skipped run" {
  task mine orphan
  branch_edit feat/mine main f.txt 1 mine
  git checkout -q --orphan feat/orphan
  git commit -qm orphan
  git checkout -q main

  ov --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  skipped="quorum-overlap: skipped task orphan (feat/orphan): no merge-base with main, or its files could not be listed"
  err_is "$skipped" "$EACH; $(alone mine)"
  header_alone mine
}

@test "explains: a task whose merge git cannot try is not counted" {
  task mine other
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main f.txt 9 other
  shim="$BATS_TEST_TMPDIR/no-merge"; merge_tree_fails "$shim"

  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine branch
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  err_is "quorum-overlap: skipped task other (feat/other): git could not try the merge with feat/mine" \
    "$EACH; $(alone mine)"
  header_alone mine
}

@test "explains: plan with no files.tsv says how to write it" {
  task mine

  ov --task mine plan
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  want="quorum-overlap: no files.tsv for task mine, so there are no plan files to compare;"
  err_is "$want run quorum-files record --task mine to write it"
  [ ! -e .tasks/mine/overlap.tsv ]
}

# The --card tests. The marks are written as bytes so this file stays ASCII. The words are the approved board's.
DOT=$(printf '\302\267'); ELL=$(printf '\342\200\246'); TICK=$(printf '\342\234\223')
CARD_LAST="Only committed work on other tasks' branches is compared."
# two_files: this task changes line 1 of f.txt and g.txt; the other changes f.txt line 9 (a clean merge) and g.txt
# line 1 (a conflict), so the conflict path comes after f.txt in the file and first in the card.
two_files() {
  task mine other || return 1
  branch_edit feat/mine main f.txt 1 mine || return 1
  branch_edit feat/mine main g.txt 1 mine || return 1
  branch_edit feat/other main f.txt 9 other || return 1
  branch_edit feat/other main g.txt 1 other || return 1
}
# many_files N CONFLICTING...: feat/mine and feat/other (made from main) both add n01.txt to nN.txt. The two sides
# hold the same text, except for the files named after N, which hold different text and so conflict on a merge.
many_files() {
  local n=$1 i f c; shift
  task mine other || return 1
  git branch feat/mine main && git branch feat/other main || return 1
  for i in $(seq 1 "$n"); do
    f=$(printf 'n%02d.txt' "$i")
    c=same; case " $* " in *" $f "*) c=diff ;; esac
    odd_edit feat/mine "$f" "$c" || return 1
    if [ "$c" = diff ]; then odd_edit feat/other "$f" other || return 1; else odd_edit feat/other "$f" "$c" || return 1; fi
  done
}
# paths_listed: the number of stdout lines that are a path item.
paths_listed() { printf '%s\n' "$output" | grep -c '^- ' || true; }

@test "card: same" {
  two_files
  task orphan
  git checkout -q --orphan feat/orphan
  git commit -qm orphan
  git checkout -q main
  ov --task mine branch
  [ "$status" -eq 0 ]
  want_rows=$(tail -n +2 .tasks/mine/overlap.tsv)
  want_err=$stderr
  [ -n "$want_err" ]
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  [ "$(tail -n +2 .tasks/mine/overlap.tsv)" = "$want_rows" ]
  [ "$stderr" = "$want_err" ]
  # The card's paths, without their code fences and marks, are the file's PATH column.
  card_paths=$(printf '%s\n' "$output" | grep '^- ' | sed -e 's/: would conflict$//' -e 's/: fine$//' -e 's/^- `//' -e 's/`$//' | sort)
  [ "$card_paths" = "$(printf '%s\n' "$want_rows" | cut -f3 | sort)" ]
}

@test "card: branch conflict" {
  two_files
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  out_is \
    '**other changes 2 of the same files**' '' \
    "1 would conflict. Its branch is \`feat/other\`." '' \
    "- \`g.txt\`: would conflict" \
    '- `f.txt`: fine' \
    '' \
    "$CARD_LAST"
  if printf '%s\n' "$output" | grep -q '^[<|]'; then echo "a line starts with < or |"; return 1; fi
  [ -z "$stderr" ]
}

@test "card: branch clean" {
  task mine other
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main f.txt 9 other
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  out_is \
    '**other changes 1 of the same files**' '' \
    "None would conflict. Its branch is \`feat/other\`." '' \
    '- `f.txt`: fine' \
    '' \
    "$CARD_LAST"
  out_lacks ": would conflict"
}

@test "card: plan" {
  task mine other
  printf '# quorum-files 1 head=x base=- since=- recorded=1\nM\t-\t-\tf.txt\t-\t1\t-\n' > .tasks/mine/files.tsv
  branch_edit feat/other main f.txt 1 other
  ov --task mine plan --card
  [ "$status" -eq 0 ]
  out_is \
    '**other changes 1 of the same files**' '' \
    "Conflicts are checked when the build ends. Its branch is \`feat/other\`." '' \
    '- `f.txt`' \
    '' \
    "$CARD_LAST"
  out_lacks "would conflict"
}

@test "card: two tasks" {
  task mine abe zed
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/zed main f.txt 9 zed
  branch_edit feat/abe main f.txt 9 abe
  ov --card --task mine branch
  [ "$status" -eq 0 ]
  out_is \
    '**abe changes 1 of the same files**' '' \
    "None would conflict. Its branch is \`feat/abe\`." '' \
    '- `f.txt`: fine' '' \
    '**zed changes 1 of the same files**' '' \
    "None would conflict. Its branch is \`feat/zed\`." '' \
    '- `f.txt`: fine' \
    '' \
    "$CARD_LAST"
}

@test "card: more than ten" {
  many_files 12 n11.txt n12.txt
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  out_is \
    '**other changes 12 of the same files**' '' \
    "2 would conflict. Its branch is \`feat/other\`." '' \
    "- \`n11.txt\`: would conflict" \
    "- \`n12.txt\`: would conflict" \
    '- `n01.txt`: fine' '- `n02.txt`: fine' '- `n03.txt`: fine' '- `n04.txt`: fine' '- `n05.txt`: fine' '- `n06.txt`: fine' \
    '- `n07.txt`: fine' '- `n08.txt`: fine' \
    "- $ELL and 2 more, in \`.tasks/mine/overlap.tsv\`" \
    '' \
    "$CARD_LAST"
  # 10 paths and the "more" item.
  [ "$(paths_listed)" -eq 11 ]
}

@test "explains: --card lists at most 10 conflict paths" {
  many_files 12 n01.txt n02.txt n03.txt n04.txt n05.txt n06.txt n07.txt n08.txt n09.txt n10.txt n11.txt n12.txt
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  out_has '12 would conflict. Its branch is `feat/other`.'
  out_has "- \`n10.txt\`: would conflict"
  out_lacks 'n11.txt'
  out_has "- $ELL and 2 more, in \`.tasks/mine/overlap.tsv\`"
  [ "$(paths_listed)" -eq 11 ]
}

@test "card: exactly ten" {
  many_files 10 n10.txt
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  [ "$(paths_listed)" -eq 10 ]
  out_has '1 would conflict. Its branch is `feat/other`.'
  out_has "- \`n10.txt\`: would conflict"
  out_has '- `n09.txt`: fine'
  out_lacks "more, in"
}

@test "card: odd names" {
  task mine other
  git branch feat/mine main
  wt="$BATS_TEST_TMPDIR/wt"
  if ! git worktree add -q -b 'wip`x' "$wt" main; then echo "git worktree add -b wip\`x failed"; return 1; fi
  "$BIN/quorum-state" --task other set worktree "$(git_root "$wt")"
  for name in "$(printf '\303\251.txt')" 'a`b' 'a`b``c' '`x' 'x`'; do
    odd_edit feat/mine "$name" same || odd_failed
    odd_edit 'wip`x' "$name" same || odd_failed
  done
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  # Byte order: `x, a`b, a`b``c, x`, then the non-ASCII name.
  out_is \
    '**other changes 5 of the same files**' '' \
    "None would conflict. Its branch is \`\`wip\`x\`\`." '' \
    '- `` `x ``: fine' \
    '- ``a`b``: fine' \
    '- ```a`b``c```: fine' \
    '- `` x` ``: fine' \
    "- \`$(printf '\303\251').txt\`: fine" \
    '' \
    "$CARD_LAST"
}

@test "card: older git" {
  task a b
  branch_edit feat/a main f.txt 1 a
  branch_edit feat/b main f.txt 1 b
  shim="$BATS_TEST_TMPDIR/old-git"; old_git "$shim"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task a branch --card
  [ "$status" -eq 0 ]
  out_is \
    '**b changes 1 of the same files**' '' \
    "Conflicts weren't checked, because git is older than 2.38. Its branch is \`feat/b\`." '' \
    '- `f.txt`' \
    '' \
    "$CARD_LAST"
  out_lacks "would conflict"
}

@test "card: no shared" {
  task mine other
  branch_edit feat/mine main f.txt 1 mine
  branch_edit feat/other main g.txt 1 other
  ov --task mine branch
  [ "$status" -eq 0 ]
  want_err=$stderr
  [ -n "$want_err" ]
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  out_is "$TICK **No other task changes these files** $DOT only committed work on other tasks' branches is compared"
  [ "$stderr" = "$want_err" ]
  header_alone mine
}

@test "card: cannot report" {
  task mine other
  branch_edit feat/other main f.txt 9 other
  old="$BATS_TEST_TMPDIR/old.tsv"
  printf '# quorum-overlap 1 mode=branch recorded=1\nother\tfeat/other\tf.txt\tclean\n' > "$old"
  cp "$old" .tasks/mine/overlap.tsv
  # No branch for this task yet.
  ov --task mine branch --card
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  one_stderr_line
  says "task mine has no branch yet"
  cmp "$old" .tasks/mine/overlap.tsv
  # No files.tsv.
  ov --task mine plan --card
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  one_stderr_line
  says "no files.tsv for task mine"
  cmp "$old" .tasks/mine/overlap.tsv
}

@test "card: usage" {
  ov --card conflict a b
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  usage_said "--card goes only with plan or branch"
  ov --card --task x base main
  [ "$status" -eq 2 ]
  usage_said "--card goes only with plan or branch"
  ov branch --card --card
  [ "$status" -eq 2 ]
  usage_said "--card given twice"
  # After `conflict` every word is a ref.
  ov conflict main --card
  [ "$status" -eq 2 ]
  one_stderr_line
  says "quorum-overlap: not a commit: --card"
}

@test "card: without" {
  two_files
  ov --task mine branch
  [ "$status" -eq 0 ]
  out_is "overlap: other (feat/other) changes files this branch changes: 2 shared, 1 in conflict" "$LISTED"
  out_lacks "**Overlap"
}

@test "explains: --card prints nothing on stdout when the card can't be built" {
  two_files
  # An awk that does its work and then fails, when it is given overlap.tsv: the card is drawn, and then the read fails.
  real=$(command -v awk)
  shim="$BATS_TEST_TMPDIR/bad-awk"; mkdir -p "$shim"
  printf '#!/bin/sh\ncase "$*" in *overlap.tsv*) "%s" "$@"; exit 1 ;; esac\nexec "%s" "$@"\n' "$real" "$real" > "$shim/awk"
  chmod +x "$shim/awk"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-overlap" --task mine branch --card
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ "$(rows mine)" -eq 3 ]
  case "$(printf '%s\n' "$stderr" | tail -n 1)" in
    "quorum-overlap: can't read .tasks/mine/overlap.tsv back"*) ;;
    *) printf 'stderr was:\n%s\n' "$stderr"; return 1 ;;
  esac
}
