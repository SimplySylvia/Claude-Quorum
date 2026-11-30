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
  [ -z "$stderr" ]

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

  # A merge that conflicts in a left-out path alone reads as clean.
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
  says "usage: quorum-overlap"
  ov conflict HEAD HEAD HEAD
  [ "$status" -eq 2 ]
  says "usage: quorum-overlap"
  ov --task demo conflict HEAD HEAD
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  one_stderr_line
  says "usage: quorum-overlap"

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
}
