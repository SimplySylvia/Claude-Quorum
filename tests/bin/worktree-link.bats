#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

# quorum-branch start --worktree: the main tree's .tasks/<slug> becomes a link to the task's one folder in the
# worktree (a symlink or, where `ln -s` copies, a directory junction), or start puts everything back. Each test runs
# in a scratch repo. Every run of quorum-branch is `run --separate-stderr`: $output is stdout, messages are in $stderr.
# A fake tool goes on PATH through `env`, for the one command under test, so bats itself keeps the real tools.
setup() {
  make_repo
  boot "$WORK"
  FAKES="$BATS_TEST_TMPDIR/fakes"
}
teardown() {
  # Unlink first, so no delete goes through a link.
  local e
  for e in "$WORK"/.tasks/* "$WORK"/*/.tasks/*; do
    if [ -L "$e" ]; then rm "$e"; fi
  done
  cleanup_repo
}

# boot DIR: a git repo bootstrapped for Quorum in DIR, with one task, demo, holding a history line. Leaves the shell
# in it and sets the paths the tests name. ROOT_REAL, MAIN_ENTRY, WT and REAL are in the form `pwd -P` prints: the
# folders themselves, quorum-branch's messages and remove's line. WT_GIT is the worktree as git spells it (git_root):
# line 2 of start's stdout and the recorded `worktree`.
boot() {
  mkdir -p "$1/.claude/hooks"
  cd "$1"
  [ -d .git ] || git init -q -b main
  printf '# Project\n' > CLAUDE.md
  printf '# Review\n' > REVIEW.md
  printf '#!/usr/bin/env bash\nexit 0\n' > .claude/hooks/verify-completion.sh
  echo ".tasks/" > .gitignore
  git add -A 2>/dev/null && git -c user.name=t -c user.email=t@example.com commit -qm bootstrap
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-state" --task demo log "## History line"
  ROOT_REAL=$(pwd -P)
  MAIN_ENTRY="$ROOT_REAL/.tasks/demo"
  WT="$ROOT_REAL/.claude/worktrees/demo"
  WT_GIT="$(git_root)/.claude/worktrees/demo"
  REAL="$WT/.tasks/demo"
}

# The fakes, each in its own folder under $FAKES so a test picks which go on PATH.
fake_ln_copy() {
  mkdir -p "$FAKES/ln_copy"
  printf '%s\n' '#!/bin/sh' '# ln -s SRC DST, copying as Git Bash does without native symlinks' \
    'if [ "$1" = "-s" ]; then cp -R "$2" "$3"; else exit 1; fi' > "$FAKES/ln_copy/ln"
  chmod +x "$FAKES/ln_copy/ln"
}
fake_ln_fail() {
  mkdir -p "$FAKES/ln_fail"
  printf '%s\n' '#!/bin/sh' 'echo "ln: failed to create symbolic link" >&2' 'exit 1' > "$FAKES/ln_fail/ln"
  chmod +x "$FAKES/ln_fail/ln"
}
fake_cmd_fail() {
  mkdir -p "$FAKES/cmd_fail"
  printf '%s\n' '#!/bin/sh' 'echo "cmd: not available here" >&2' 'exit 1' > "$FAKES/cmd_fail/cmd"
  chmod +x "$FAKES/cmd_fail/cmd"
}
# An mv that runs the real mv for its first $MV_OK calls (default 0) and exits 1 on every call after.
fake_mv() {
  local real; real=$(command -v mv)
  mkdir -p "$FAKES/mv"
  printf '%s\n' '#!/bin/sh' "c=\"$FAKES/mv/count\"" \
    'n=$(cat "$c" 2>/dev/null || echo 0); n=$((n + 1)); echo "$n" > "$c"' \
    "if [ \"\$n\" -le \"\${MV_OK:-0}\" ]; then exec \"$real\" \"\$@\"; fi" \
    'echo "mv: cannot move (a file is held open)" >&2' 'exit 1' > "$FAKES/mv/mv"
  chmod +x "$FAKES/mv/mv"
}
# An mv that leaves a partial folder at its destination, says nothing, and fails.
fake_mv_partial() {
  mkdir -p "$FAKES/mv_partial"
  printf '%s\n' '#!/bin/sh' 'for a; do d=$a; done' 'mkdir -p "$d" && echo partial > "$d/marker"' 'exit 1' \
    > "$FAKES/mv_partial/mv"
  chmod +x "$FAKES/mv_partial/mv"
}
# A cmd that logs where and how it was called, prints a line on stdout as mklink does, and makes a symlink at
# ./demo to the real folder, with the ln that was on PATH when this fake was written.
fake_cmd_link() {
  local real; real=$(command -v ln)
  CMD_LOG="$FAKES/cmd_link/log"
  mkdir -p "$FAKES/cmd_link"
  printf '%s\n' '#!/bin/sh' \
    "{ printf 'pwd=%s\\n' \"\$(pwd -P)\"; for a; do printf 'arg=%s\\n' \"\$a\"; done; printf 'excl=%s\\n' \"\${MSYS2_ARG_CONV_EXCL-unset}\"; } >> \"$CMD_LOG\"" \
    'echo "Junction created (fake)"' \
    "exec \"$real\" -s \"\$(cd ../.claude/worktrees/demo/.tasks/demo && pwd -P)\" \"\$(pwd -P)/demo\"" \
    > "$FAKES/cmd_link/cmd"
  chmod +x "$FAKES/cmd_link/cmd"
}
# A cmd that leaves a plain folder where the link should be: empty, or holding a file when CMD_FILL=1.
fake_cmd_mkdir() {
  mkdir -p "$FAKES/cmd_mkdir"
  printf '%s\n' '#!/bin/sh' 'mkdir demo' 'if [ "${CMD_FILL:-0}" = 1 ]; then : > demo/left; fi' 'exit "${CMD_EXIT:-0}"' \
    > "$FAKES/cmd_mkdir/cmd"
  chmod +x "$FAKES/cmd_mkdir/cmd"
}
# A git that exits 128 when any argument is --show-prefix, and otherwise runs the git that was on PATH when this fake
# was written, with all its arguments.
fake_git_no_prefix() {
  local real; real=$(command -v git)
  mkdir -p "$FAKES/git_no_prefix"
  printf '%s\n' '#!/bin/sh' 'for a; do if [ "$a" = --show-prefix ]; then exit 128; fi; done' "exec \"$real\" \"\$@\"" \
    > "$FAKES/git_no_prefix/git"
  chmod +x "$FAKES/git_no_prefix/git"
}


has() {
  case "$1" in *"$2"*) return 0 ;; esac
  printf 'expected to find: %s\nin: %s\n' "$2" "$1" >&2
  return 1
}
lacks() {
  case "$1" in *"$2"*) printf 'expected not to find: %s\nin: %s\n' "$2" "$1" >&2; return 1 ;; esac
  return 0
}
wt_count() { git worktree list | wc -l | tr -d ' '; }
get() { "$BIN/quorum-state" --task demo get "$1"; }
absent() { [ ! -e "$1" ] && [ ! -L "$1" ]; }
# The main entry is a plain folder that holds the task's history.
main_is_real_folder() {
  [ -d "$MAIN_ENTRY" ] && [ ! -L "$MAIN_ENTRY" ]
  grep -q '^## History line$' "$MAIN_ENTRY/state.md"
}
# Where a junction is made, stderr says so before cmd's own output and says the result after; stdout has neither.
says_junction() {
  has "$stderr" "quorum-branch: ln -s made no link for .tasks/demo here, so a directory junction is made with mklink"
  has "$stderr" "mklink's own output follows"
  has "$stderr" "quorum-branch: .tasks/demo is now linked to $REAL"
  lacks "$output" "quorum-branch:"
}
# Requirements 2 and 7: one folder, in the worktree, reached from the main tree through a link.
linked_and_recorded() {
  [ -L "$MAIN_ENTRY" ]
  [ -d "$REAL" ] && [ ! -L "$REAL" ]
  echo probe >> "$MAIN_ENTRY/state.md"
  grep -q -x probe "$REAL/state.md"
  grep -q -E '^base_sha: [0-9a-f]{40}$' "$REAL/state.md"
  has "$(grep '^worktree: ' "$REAL/state.md")" "$WT_GIT"
  [ -z "$(git status --porcelain)" ]
  [ -z "$(git -C "$WT" status --porcelain)" ]
}

@test "start refuses an invalid slug before anything happens" {
  local s
  for s in 'a&b' '../x' 'a b' '-x' 'a;b' $'x&y\nok'; do
    run --separate-stderr "$BIN/quorum-branch" start "$s" --worktree
    [ "$status" -eq 1 ]
    has "$stderr" "quorum-branch: invalid slug"
    run --separate-stderr "$BIN/quorum-branch" start "$s"
    [ "$status" -eq 1 ]
    has "$stderr" "quorum-branch: invalid slug"
  done
  [ "$(wt_count)" = 1 ]
  [ "$(ls -A .tasks)" = demo ]
}

@test "start --worktree makes a junction with the machine's own ln and cmd" {
  if ln_links; then skip "ln -s links here"; fi
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'feat/demo\n%s' "$WT_GIT")" ]
  linked_and_recorded
  says_junction
}

@test "start --worktree calls mklink through cmd when ln -s copies" {
  if ! ln_links; then skip "ln -s copies here"; fi
  fake_cmd_link; fake_ln_copy
  run --separate-stderr env PATH="$FAKES/ln_copy:$FAKES/cmd_link:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'feat/demo\n%s' "$WT_GIT")" ]
  linked_and_recorded
  # cmd ran once, from the main tree's .tasks, with a relative target and argument conversion off
  [ "$(grep -c '^pwd=' "$CMD_LOG")" = 1 ]
  grep -q -x -F "pwd=$ROOT_REAL/.tasks" "$CMD_LOG"
  [ "$(grep -c '^arg=' "$CMD_LOG")" = 2 ]
  grep -q -x -F 'arg=/c' "$CMD_LOG"
  grep -q -x -F 'arg=mklink /J demo ..\.claude\worktrees\demo\.tasks\demo' "$CMD_LOG"
  grep -q -x -F 'excl=*' "$CMD_LOG"
  has "$stderr" "Junction created (fake)"
  lacks "$output" "Junction created"
  says_junction
  # cmd's line comes after the one that says what it is, and before the result
  has "${stderr%%Junction created (fake)*}" "mklink's own output follows"
  lacks "${stderr%%Junction created (fake)*}" "is now linked"
}

@test "ln -s fails and a junction is made" {
  local path
  fake_ln_fail
  path="$FAKES/ln_fail:$PATH"
  # The junction itself: the machine's own cmd where ln -s copies, a cmd that links where there is no mklink.
  if ln_links; then fake_cmd_link; path="$FAKES/ln_fail:$FAKES/cmd_link:$PATH"; fi
  run --separate-stderr env PATH="$path" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ -L "$MAIN_ENTRY" ]
  grep -q '^## History line$' "$MAIN_ENTRY/state.md"
  [ -d "$REAL" ] && [ ! -L "$REAL" ]
  [ "$output" = "$(printf 'feat/demo\n%s' "$WT_GIT")" ]
  says_junction
}

@test "start --worktree works in a path with a space" {
  boot "$WORK/sp ace"
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  has "$WT" "sp ace"
  [ "$output" = "$(printf 'feat/demo\n%s' "$WT_GIT")" ]
  [ -L "$MAIN_ENTRY" ]
  grep -q '^## History line$' "$WT/.tasks/demo/state.md"
}

@test "no link: start rolls back and exits 4" {
  fake_ln_copy; fake_cmd_fail
  run --separate-stderr env PATH="$FAKES/ln_copy:$FAKES/cmd_fail:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 4 ]
  [ -z "$output" ]
  has "$stderr" "no link could be made"
  has "$stderr" "main working tree"
  main_is_real_folder
  absent "$WT"
  [ "$(wt_count)" = 1 ]
  [ -z "$(get worktree)" ]
  [ -z "$(get base_sha)" ]
  git show-ref --verify --quiet refs/heads/feat/demo
}

@test "no link: a worktree that was already there is kept" {
  git worktree add -q -b feat/demo .claude/worktrees/demo main
  fake_ln_copy; fake_cmd_fail
  run --separate-stderr env PATH="$FAKES/ln_copy:$FAKES/cmd_fail:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 4 ]
  [ -d "$WT" ]
  [ "$(wt_count)" = 2 ]
  absent "$REAL"
  main_is_real_folder
  has "$stderr" "$WT"
  has "$stderr" "quorum-branch remove demo"
}

@test "ln -s fails: start rolls back and exits 4" {
  fake_ln_fail; fake_cmd_fail
  run --separate-stderr env PATH="$FAKES/ln_fail:$FAKES/cmd_fail:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 4 ]
  main_is_real_folder
  absent "$WT"
  [ -z "$(get worktree)" ]
}

@test "what cmd left is removed before the folder moves back" {
  local code
  fake_ln_copy; fake_cmd_mkdir
  for code in 0 1; do
    boot "$WORK/cmd-exit-$code"
    run --separate-stderr env CMD_EXIT="$code" PATH="$FAKES/ln_copy:$FAKES/cmd_mkdir:$PATH" "$BIN/quorum-branch" start demo --worktree
    [ "$status" -eq 4 ]
    main_is_real_folder
    absent "$MAIN_ENTRY/demo"
  done
}

@test "a folder cmd left that can't be removed stops the move back" {
  fake_ln_copy; fake_cmd_mkdir
  run --separate-stderr env CMD_FILL=1 CMD_EXIT=1 PATH="$FAKES/ln_copy:$FAKES/cmd_mkdir:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  has "$stderr" "$MAIN_ENTRY"
  has "$stderr" "$REAL was the whole folder before the move"
  [ "$(wt_count)" = 2 ]
  grep -q '^## History line$' "$REAL/state.md"
  absent "$MAIN_ENTRY/demo"
  [ -e "$MAIN_ENTRY/left" ]
}

@test "a failed move back exits 1, keeps the worktree and names both paths" {
  fake_mv; fake_ln_copy; fake_cmd_fail
  run --separate-stderr env MV_OK=1 PATH="$FAKES/mv:$FAKES/ln_copy:$FAKES/cmd_fail:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  has "$stderr" "$MAIN_ENTRY"
  has "$stderr" "$REAL is the whole folder"
  has "$stderr" "quorum-branch remove demo"
  [ "$(wt_count)" = 2 ]
  grep -q '^## History line$' "$REAL/state.md"
  absent "$MAIN_ENTRY"
}

@test "a failed first move removes the worktree this run added" {
  fake_mv
  run --separate-stderr env MV_OK=0 PATH="$FAKES/mv:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  has "$stderr" "could not move"
  # no worktree is left to remove, so the message names no such command
  lacks "$stderr" "quorum-branch remove demo"
  main_is_real_folder
  [ "$(wt_count)" = 1 ]
  [ -z "$(get worktree)" ]
  [ -z "$(get base_sha)" ]
}

@test "a failed first move keeps a worktree that was already there" {
  git worktree add -q -b feat/demo .claude/worktrees/demo main
  fake_mv
  run --separate-stderr env MV_OK=0 PATH="$FAKES/mv:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  [ "$(wt_count)" = 2 ]
  [ -d "$WT" ]
  has "$stderr" "quorum-branch remove demo"
  has "$stderr" "feat/demo"
  main_is_real_folder
}

@test "a failed first move in a worktree with other entries is still a clean failure" {
  git worktree add -q -b feat/demo .claude/worktrees/demo main
  mkdir -p "$WT/.tasks/review-abc"
  echo keep > "$WT/.tasks/review-abc/state.md"
  fake_mv
  run --separate-stderr env MV_OK=0 PATH="$FAKES/mv:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  has "$stderr" "could not move"
  has "$stderr" "quorum-branch remove demo"
  has "$stderr" "feat/demo"
  lacks "$stderr" "whole folder"
  [ "$(wt_count)" = 2 ]
  [ "$(cat "$WT/.tasks/review-abc/state.md")" = keep ]
  absent "$REAL"
  main_is_real_folder
}

@test "a first move that left something in the worktree keeps the worktree" {
  fake_mv_partial
  run --separate-stderr env PATH="$FAKES/mv_partial:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  has "$stderr" "$REAL"
  has "$stderr" "$MAIN_ENTRY was the whole folder before the move"
  # neither side is surely whole now: the message calls the worktree's folder neither, and names no command
  lacks "$stderr" "$REAL is the whole folder"
  lacks "$stderr" "$REAL was the whole folder"
  lacks "$stderr" "mv "
  [ "$(wt_count)" = 2 ]
  [ "$(cat "$REAL/marker")" = partial ]
  main_is_real_folder
}

@test "a second start --worktree changes nothing" {
  local first before
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  first=$output
  before=$(cksum < "$REAL/state.md")
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ "$output" = "$first" ]
  [ "$(cksum < "$REAL/state.md")" = "$before" ]
  [ -L "$MAIN_ENTRY" ]
  [ "$(wt_count)" = 2 ]
}

@test "start refuses when both sides hold a real folder" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  # what the old code left where ln -s copies: a copy in the main tree beside the folder in the worktree
  rm "$MAIN_ENTRY"
  cp -R "$REAL" "$MAIN_ENTRY"
  echo main-only > "$MAIN_ENTRY/m.txt"
  echo wt-only > "$REAL/w.txt"
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  has "$stderr" "$MAIN_ENTRY"
  has "$stderr" "$REAL"
  [ "$(cat "$MAIN_ENTRY/m.txt")" = main-only ]
  [ "$(cat "$REAL/w.txt")" = wt-only ]
  [ ! -L "$MAIN_ENTRY" ]
  absent "$MAIN_ENTRY/w.txt"
}

@test "start refuses when only the worktree holds the folder" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  rm "$MAIN_ENTRY"
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  has "$stderr" "$REAL is the whole folder"
  has "$stderr" "mv \"$REAL\" \"$MAIN_ENTRY\""
  absent "$MAIN_ENTRY"
  grep -q '^## History line$' "$REAL/state.md"
  [ "$(wt_count)" = 2 ]
}

# quorum-branch remove: it refuses before it touches anything, moves the one folder back, and deletes only the link,
# an empty .tasks and the worktree.

@test "remove refuses an invalid slug" {
  local s
  for s in 'a&b' '../x' 'a b' '-x' 'a;b' $'x&y\nok'; do
    run --separate-stderr "$BIN/quorum-branch" remove "$s"
    [ "$status" -eq 1 ]
    has "$stderr" "quorum-branch: invalid slug"
  done
}

@test "remove moves the folder back and keeps the branch" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  echo later >> "$REAL/state.md"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 0 ]
  [ "$output" = "removed $WT (the branch stays)" ]
  main_is_real_folder
  grep -q -x later "$MAIN_ENTRY/state.md"
  absent "$WT"
  [ "$(wt_count)" = 1 ]
  git show-ref --verify --quiet refs/heads/feat/demo
  [ -z "$(get worktree)" ]
}

@test "remove works in a path with a space" {
  boot "$WORK/sp ace"
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  echo later >> "$REAL/state.md"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 0 ]
  has "$MAIN_ENTRY" "sp ace"
  main_is_real_folder
  grep -q -x later "$MAIN_ENTRY/state.md"
  absent "$WT"
}

@test "a failed move in remove puts the link back" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  fake_mv
  run --separate-stderr env MV_OK=0 PATH="$FAKES/mv:$PATH" "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" "could not be moved"
  [ -L "$MAIN_ENTRY" ]
  grep -q '^## History line$' "$MAIN_ENTRY/state.md"
  grep -q '^## History line$' "$REAL/state.md"
  [ "$(wt_count)" = 2 ]
}

@test "a failed move and no link: remove names both paths" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  fake_mv; fake_ln_copy; fake_cmd_fail
  run --separate-stderr env MV_OK=0 PATH="$FAKES/mv:$FAKES/ln_copy:$FAKES/cmd_fail:$PATH" "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" "$MAIN_ENTRY"
  has "$stderr" "$REAL is the whole folder"
  grep -q '^## History line$' "$REAL/state.md"
  absent "$MAIN_ENTRY"
  [ "$(wt_count)" = 2 ]
}

@test "a move that left a partial folder: remove deletes nothing" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  fake_mv_partial
  run --separate-stderr env PATH="$FAKES/mv_partial:$PATH" "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" "$MAIN_ENTRY"
  has "$stderr" "$REAL was the whole folder before the move"
  [ "$(cat "$MAIN_ENTRY/marker")" = partial ]
  grep -q '^## History line$' "$REAL/state.md"
  [ "$(wt_count)" = 2 ]
}

@test "after a failed move back and a move by hand, remove finishes the cleanup" {
  fake_mv; fake_ln_copy; fake_cmd_fail
  run --separate-stderr env MV_OK=1 PATH="$FAKES/mv:$FAKES/ln_copy:$FAKES/cmd_fail:$PATH" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  # what the message says to do
  mv "$REAL" "$MAIN_ENTRY"
  [ -z "$(get worktree)" ]
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 0 ]
  [ "$output" = "removed $WT (the branch stays)" ]
  [ "$(wt_count)" = 1 ]
  absent "$WT"
  main_is_real_folder
  git show-ref --verify --quiet refs/heads/feat/demo
}

@test "remove refuses when only the worktree holds the folder" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  rm "$MAIN_ENTRY"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" "$REAL is the whole folder"
  has "$stderr" "mv \"$REAL\" \"$MAIN_ENTRY\""
  absent "$MAIN_ENTRY"
  grep -q '^## History line$' "$REAL/state.md"
  [ "$(wt_count)" = 2 ]
}

@test "remove refuses when both sides hold a real folder" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  rm "$MAIN_ENTRY"
  cp -R "$REAL" "$MAIN_ENTRY"
  echo main-only > "$MAIN_ENTRY/m.txt"
  echo wt-only > "$REAL/w.txt"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" "$MAIN_ENTRY"
  has "$stderr" "$REAL"
  [ "$(cat "$MAIN_ENTRY/m.txt")" = main-only ]
  [ "$(cat "$REAL/w.txt")" = wt-only ]
  absent "$MAIN_ENTRY/w.txt"
  [ "$(wt_count)" = 2 ]
}

@test "remove refuses extra entries: a folder, a dot file and a two-dot name" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  mkdir "$WT/.tasks/review-abc"
  echo keep > "$WT/.tasks/review-abc/state.md"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" " review-abc"
  has "$stderr" "run remove again"
  [ "$(cat "$WT/.tasks/review-abc/state.md")" = keep ]
  mv "$WT/.tasks/review-abc" "$WORK/kept"
  echo demo > "$WT/.tasks/.active"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" " .active"
  [ "$(cat "$WT/.tasks/.active")" = demo ]
  rm "$WT/.tasks/.active"
  echo two > "$WT/.tasks/..keep"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" " ..keep"
  [ "$(cat "$WT/.tasks/..keep")" = two ]
  [ -L "$MAIN_ENTRY" ]
  grep -q '^## History line$' "$REAL/state.md"
  [ "$(wt_count)" = 2 ]
}

@test "remove refuses a dangling link" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  mv "$REAL" "$WORK/moved-away"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" "link target is gone"
  [ -L "$MAIN_ENTRY" ]
  [ -d "$WT" ]
  [ "$(wt_count)" = 2 ]
  grep -q '^## History line$' "$WORK/moved-away/state.md"
}

@test "remove refuses a link that leads elsewhere" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  rm "$MAIN_ENTRY"
  mkdir other
  echo other > other/state.md
  if ln_links; then ln -s "$ROOT_REAL/other" "$MAIN_ENTRY"
  else (cd .tasks && MSYS2_ARG_CONV_EXCL='*' cmd /c "mklink /J demo ..\\other") >/dev/null
  fi
  [ -L "$MAIN_ENTRY" ]
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" "does not lead to"
  [ -L "$MAIN_ENTRY" ]
  [ "$(cat other/state.md)" = other ]
  grep -q '^## History line$' "$REAL/state.md"
  [ "$(wt_count)" = 2 ]
}

@test "the script has one recursive delete, of the main entry" {
  [ "$(grep -c -E 'rm +-[a-zA-Z]*[rR]' "$BIN/quorum-branch")" = 1 ]
  has "$(grep -E 'rm +-[a-zA-Z]*[rR]' "$BIN/quorum-branch")" 'rm -rf "$main_entry"'
}

@test "remove with the worktree folder gone clears worktree" {
  "$BIN/quorum-state" --task demo set worktree "$WT"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 0 ]
  [ -z "$(get worktree)" ]
  main_is_real_folder
}

@test "remove after the folder was moved back by hand" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  rm "$MAIN_ENTRY"
  mv "$REAL" "$MAIN_ENTRY"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 0 ]
  absent "$WT"
  [ "$(wt_count)" = 1 ]
  [ -z "$(get worktree)" ]
  main_is_real_folder
}

@test "remove with nothing recorded and no worktree says so" {
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 1 ]
  has "$stderr" "has no worktree"
  main_is_real_folder
  [ "$(wt_count)" = 1 ]
}

@test "remove from inside the worktree says you're in it" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  cd "$WT"
  run --separate-stderr "$BIN/quorum-branch" remove demo
  cd "$ROOT_REAL"
  [ "$status" -eq 1 ]
  has "$stderr" "you're in"
  [ -L "$MAIN_ENTRY" ]
  [ "$(wt_count)" = 2 ]
}

# The worktree's path as git spells it, and whether the folder is a worktree of its own: git is asked both.

@test "a worktree recorded in the pwd -P spelling: start records git's again, and remove still takes it" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  "$BIN/quorum-state" --task demo set worktree "$WT"
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'feat/demo\n%s' "$WT_GIT")" ]
  [ "$(get worktree)" = "$WT_GIT" ]
  "$BIN/quorum-state" --task demo set worktree "$WT"
  [ "$(get worktree)" = "$WT" ]
  run --separate-stderr "$BIN/quorum-branch" remove demo
  [ "$status" -eq 0 ]
  [ "$output" = "removed $WT (the branch stays)" ]
  main_is_real_folder
  absent "$WT"
  [ "$(wt_count)" = 1 ]
  [ -z "$(get worktree)" ]
}

@test "start refuses a plain folder where the worktree should be, and changes nothing" {
  mkdir -p .claude/worktrees/demo
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  has "$stderr" "$WT is a plain folder inside a working tree, not a worktree of its own"
  main_is_real_folder
  absent "$WT/.tasks"
  [ -d "$WT" ]
  [ "$(wt_count)" = 1 ]
  [ -z "$(get worktree)" ]
  run git show-ref --verify --quiet refs/heads/feat/demo
  [ "$status" -ne 0 ]
  run grep -qxF -- /.tasks .git/info/exclude
  [ "$status" -ne 0 ]
}

@test "start removes the worktree it added when git cannot place it" {
  fake_git_no_prefix
  run --separate-stderr env PATH="$FAKES/git_no_prefix:$PATH" QUORUM_GIT_CANDIDATES="$FAKES/git_no_prefix/git" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  has "$stderr" "git could not say where $WT is in its working tree"
  lacks "$stderr" "still checked out"
  main_is_real_folder
  absent "$WT"
  [ "$(wt_count)" = 1 ]
  [ -z "$(get worktree)" ]
  git show-ref --verify --quiet refs/heads/feat/demo
}

@test "start keeps a worktree that was already there when git cannot place it" {
  git worktree add -q -b feat/demo .claude/worktrees/demo main
  fake_git_no_prefix
  run --separate-stderr env PATH="$FAKES/git_no_prefix:$PATH" QUORUM_GIT_CANDIDATES="$FAKES/git_no_prefix/git" "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 1 ]
  [ -d "$WT" ]
  [ "$(wt_count)" = 2 ]
  has "$stderr" "git could not say where $WT is in its working tree"
  has "$stderr" "quorum-branch remove demo"
  main_is_real_folder
}
