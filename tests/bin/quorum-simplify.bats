#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

# setup makes a scratch repo ($WORK, the current folder) with two commits and the branch `work` checked out:
#   on main:  .gitignore (.tasks/), .claude/hooks/verify-completion.sh (exit 0), .claude/settings.json,
#             app/a.py, app/b.py, app/contest.py, tsconfig.json, Makefile, tests/README.md, tests/NOTES.MD,
#             and one file for each alternative of the test-path rule: test/a.py, tests/test_a.py,
#             src/__tests__/a.js, e2e/a.js, cypress/a.js, spec/b.rb, src/a.test.js, app/a.spec.ts, t/run.bats
#   on work:  one commit that changes app/a.py, app/contest.py, tests/test_a.py, tests/README.md, tests/NOTES.MD,
#             tsconfig.json, .claude/settings.json and Makefile. These eight files are the range.
# No .claude/quorum.json and no .claude/settings.local.json: a test that needs one makes it, untracked.
REC=.tasks/.simplify-active
commit() { git -c user.name=t -c user.email=t@example.com commit -q "$@"; }
setup() {
  make_repo
  # The files are compared byte for byte, so git must not change their line ends where the machine's config says to.
  git config core.autocrlf false
  mkdir -p .claude/hooks app tests test src/__tests__ e2e cypress spec t
  echo ".tasks/" > .gitignore
  echo "exit 0" > .claude/hooks/verify-completion.sh
  echo "{}" > .claude/settings.json
  for f in app/a.py app/b.py app/contest.py tsconfig.json Makefile tests/README.md tests/NOTES.MD test/a.py \
    tests/test_a.py src/__tests__/a.js e2e/a.js cypress/a.js spec/b.rb src/a.test.js app/a.spec.ts t/run.bats; do
    echo one > "$f"
  done
  git add -A
  commit -m base
  git checkout -q -b work
  for f in app/a.py app/contest.py tests/test_a.py tests/README.md tests/NOTES.MD tsconfig.json .claude/settings.json \
    Makefile; do
    echo two >> "$f"
  done
  commit -am work
}
teardown() { cleanup_repo; }

simplify() { run --separate-stderr "$BIN/quorum-simplify" "$@"; }
no_record() { [ ! -e "$REC" ] && [ ! -L "$REC" ]; }
# refused CODE WORDS: the last call exited CODE, printed nothing on stdout, said WORDS on stderr, and wrote no record.
refused() {
  [ "$status" -eq "$1" ]
  [ -z "$output" ]
  [[ "$stderr" == *"$2"* ]]
  no_record
}
# Every file of the record with its checksum, to tell whether a call changed it.
record_sum() { (cd "$REC" && find . -type f -exec cksum {} + | LC_ALL=C sort); }

@test "start: not a git repo is refused, exit 1" {
  outside="$BATS_TEST_TMPDIR/outside"; mkdir -p "$outside"
  run git -C "$outside" rev-parse --git-dir
  [ "$status" -ne 0 ]
  run --separate-stderr bash -c 'cd "$1" && "$2/quorum-simplify" start' _ "$outside" "$BIN"
  refused 1 "not inside a git repo"
  [ ! -e "$outside/.tasks" ]
}

@test "start: a linked worktree is refused, exit 1" {
  wt="$BATS_TEST_TMPDIR/wt"
  git worktree add -q -b side "$wt" work
  run --separate-stderr bash -c 'cd "$1" && "$2/quorum-simplify" start' _ "$wt" "$BIN"
  refused 1 "linked worktree"
  [ ! -e "$wt/.tasks" ]
}

@test "start: when a record exists it refuses, exit 1, and leaves that record as it is" {
  simplify start
  [ "$status" -eq 0 ]
  before=$(record_sum)
  [ -n "$before" ]
  simplify start
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [[ "$stderr" == *".tasks/.simplify-active"* ]]
  [[ "$stderr" == *"quorum-simplify undo"* ]]
  [ "$(record_sum)" = "$before" ]
}

@test "start: another repo than the one the helpers answer for is exit 2, and names both" {
  top=$(git_root)
  # A second repo.
  other="$BATS_TEST_TMPDIR/other"; mkdir -p "$other"
  git -C "$other" init -q -b main
  export CLAUDE_PROJECT_DIR="$other"
  simplify start
  refused 2 "another repo"
  [[ "$stderr" == *"$top"* ]]
  [[ "$stderr" == *"$other"* ]]
  [ ! -e "$other/.tasks" ]
  # A subfolder of this one: the helpers would keep their .tasks/ there.
  mkdir sub
  export CLAUDE_PROJECT_DIR="$WORK/sub"
  simplify start
  refused 2 "another repo"
  [[ "$stderr" == *"$top"* ]]
  [[ "$stderr" == *"$WORK/sub"* ]]
  [ ! -e sub/.tasks ]
  unset CLAUDE_PROJECT_DIR
}

@test "start: a busy main working tree is refused, exit 1, with the holder's own line" {
  "$BIN/quorum-state" --task other init MEDIUM BUILDING
  "$BIN/quorum-state" --task other set base_sha "$(git rev-parse HEAD)"
  simplify start
  refused 1 "busy"
  printf '%s\n' "$stderr" | grep -qxF "task"$'\t'"other"$'\t'"BUILDING"
}

@test "start: when quorum-state busy cannot tell, it is exit 2" {
  shim="$BATS_TEST_TMPDIR/no-sort"; mkdir -p "$shim"
  printf '#!/bin/sh\nexit 3\n' > "$shim/sort"; chmod +x "$shim/sort"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-simplify" start
  refused 2 "cannot tell"
  [[ "$stderr" == *"exited 2"* ]]
}

@test "start: no check script is refused, exit 1" {
  git rm -q .claude/hooks/verify-completion.sh
  commit -m "no check script"
  simplify start
  refused 1 "/quorum:init-pipeline"
}

@test "start: a working tree that is not clean is refused, exit 1" {
  echo more >> app/a.py
  simplify start
  refused 1 "uncommitted changes"
}

@test "start: a detached HEAD is refused, exit 1" {
  git checkout -q --detach
  simplify start
  refused 1 "detached"
}

@test "start: the default branch is refused, exit 1" {
  git checkout -q main
  simplify start
  refused 1 "default branch"
  [[ "$stderr" == *"main"* ]]
}

@test "start: no merge-base with the default branch is exit 2" {
  git checkout -q --orphan lone
  commit -m lone
  simplify start
  refused 2 "merge-base"
  [[ "$stderr" == *"main"* ]]
}

@test "start: a branch with no commits of its own is refused, exit 1" {
  git checkout -q -b fresh main
  simplify start
  refused 1 "no commits of its own"
}

@test "start: prints the range and writes the record" {
  tab=$'\t'
  # Both option globs and the file's glob match files at the repo's top: a split that expands them records file names.
  echo '{"protected_paths": "*.json"}' > .claude/quorum.json
  base=$(git merge-base HEAD main); head=$(git rev-parse HEAD)
  run --separate-stderr env QUORUM_PROTECTED_PATHS='app/*,Makefile' "$BIN/quorum-simplify" start
  [ "$status" -eq 0 ]
  [ "$output" = "$base..$head" ]
  [[ "$output" =~ ^[0-9a-f]{40}\.\.[0-9a-f]{40}$ ]]
  [ "$(cat "$REC/head")" = "$head" ]
  [ "$(cat "$REC/branch")" = work ]
  [ "$(cat "$REC/range")" = "$base..$head" ]
  [ "$(cat "$REC/globs")" = 'app/*'$'\n''Makefile'$'\n''*.json' ]
  [ "$(cat "$REC/fixed")" = "present${tab}.claude/hooks/verify-completion.sh"$'\n'"present${tab}.claude/settings.json"$'\n'"present${tab}.claude/quorum.json" ]
  cmp -s .claude/hooks/verify-completion.sh "$REC/files/1"
  cmp -s .claude/settings.json "$REC/files/2"
  cmp -s .claude/quorum.json "$REC/files/3"
  [ "$(cat "$REC/local")" = absent ]
  [ ! -e "$REC/files/local" ]

  # An unfilled placeholder adds no glob, and a local settings file that is there is copied.
  simplify finish
  [ "$status" -eq 0 ]
  echo '{"permissions": {}}' > .claude/settings.local.json
  run --separate-stderr env QUORUM_PROTECTED_PATHS='${user_config.protected_paths}' "$BIN/quorum-simplify" start
  [ "$status" -eq 0 ]
  [ "$output" = "$base..$head" ]
  [ "$(cat "$REC/globs")" = '*.json' ]
  [ "$(cat "$REC/local")" = present ]
  cmp -s .claude/settings.local.json "$REC/files/local"
}

@test "start: .tasks is ignored, or the line is added to .git/info/exclude" {
  # Ignored by .gitignore: nothing is added and nothing is said.
  simplify start
  [ "$status" -eq 0 ]
  [[ "$stderr" != *"info/exclude"* ]]
  run grep -qxF '.tasks/' .git/info/exclude
  [ "$status" -ne 0 ]
  # A fixed file that is not there is recorded as absent, with no copy.
  [ "$(sed -n 3p "$REC/fixed")" = "absent"$'\t'".claude/quorum.json" ]
  [ ! -e "$REC/files/3" ]
  simplify finish
  [ "$status" -eq 0 ]

  # Not ignored: the line is added, and stderr says so.
  echo '*.log' > .gitignore
  commit -am "ignore logs only"
  simplify start
  [ "$status" -eq 0 ]
  [[ "$output" =~ ^[0-9a-f]{40}\.\.[0-9a-f]{40}$ ]]
  [[ "$stderr" == *".tasks/"* ]]
  [[ "$stderr" == *"info/exclude"* ]]
  grep -qxF '.tasks/' .git/info/exclude
  [ -s "$REC/head" ]
}

@test "start: a broken quorum.json is exit 2 and leaves no record" {
  printf '{\n' > .claude/quorum.json
  simplify start
  refused 2 ".claude/quorum.json"
  # A fixed path that is there but is not a regular file: the record is begun, then removed.
  rm .claude/quorum.json
  mkdir .claude/quorum.json
  simplify start
  refused 2 ".claude/quorum.json"
}

@test "start with an extra argument, no subcommand, or an unknown one gets the usage line and exit 2" {
  usage="usage: quorum-simplify start | guard | undo | finish"
  simplify start extra
  refused 2 "$usage"
  [[ "$stderr" == *"extra"* ]]
  simplify
  refused 2 "$usage"
  simplify nonsense
  refused 2 "$usage"
  [[ "$stderr" == *"nonsense"* ]]
}

@test "finish removes the record and changes no file" {
  simplify start
  [ "$status" -eq 0 ]
  [ -d "$REC" ]
  echo more >> app/a.py
  before=$(git status --porcelain); text=$(cat app/a.py)
  [ -n "$before" ]
  simplify finish
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  no_record
  [ "$(git status --porcelain)" = "$before" ]
  [ "$(cat app/a.py)" = "$text" ]
  # With no record it is still exit 0.
  simplify finish
  [ "$status" -eq 0 ]
  [ "$(git status --porcelain)" = "$before" ]
}
