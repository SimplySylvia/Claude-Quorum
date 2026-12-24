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
  [[ "$stderr" == *"$2"* ]] || return 1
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
  [[ "$stderr" == *".tasks/.simplify-active"* ]] || return 1
  [[ "$stderr" == *"quorum-simplify undo"* ]] || return 1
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
  [[ "$stderr" == *"$top"* ]] || return 1
  [[ "$stderr" == *"$other"* ]] || return 1
  [ ! -e "$other/.tasks" ]
  # A subfolder of this one: the helpers would keep their .tasks/ there.
  mkdir sub
  export CLAUDE_PROJECT_DIR="$WORK/sub"
  simplify start
  refused 2 "another repo"
  [[ "$stderr" == *"$top"* ]] || return 1
  [[ "$stderr" == *"$WORK/sub"* ]] || return 1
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
  printf '#!/bin/sh\ncat > /dev/null\nexit 3\n' > "$shim/sort"; chmod +x "$shim/sort"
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
  [[ "$output" =~ ^[0-9a-f]{40}\.\.[0-9a-f]{40}$ ]] || return 1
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
  [[ "$stderr" != *"info/exclude"* ]] || return 1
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
  [[ "$output" =~ ^[0-9a-f]{40}\.\.[0-9a-f]{40}$ ]] || return 1
  [[ "$stderr" == *".tasks/"* ]] || return 1
  [[ "$stderr" == *"info/exclude"* ]] || return 1
  grep -qxF '.tasks/' .git/info/exclude
  [ -s "$REC/head" ]
}

@test "start: a broken quorum.json is exit 2 and leaves no record" {
  printf '{\n' > .claude/quorum.json
  simplify start
  refused 2 "the protected_paths globs are not known: jq cannot read .claude/quorum.json"
  # A fixed path that is there but is not a regular file: the record is begun, then removed.
  rm .claude/quorum.json
  mkdir .claude/quorum.json
  simplify start
  refused 2 ".claude/quorum.json"
}

@test "start: a character device where settings.json would be counts as no file (Claude Code's Linux sandbox)" {
  # The sandbox binds /dev/null over a missing protected settings path while a command runs.
  if git ls-files --error-unmatch .claude/settings.json >/dev/null 2>&1; then
    git rm -q .claude/settings.json && commit -m "no settings file"
  fi
  rm -f .claude/settings.json
  mkdir -p .claude
  mknod .claude/settings.json c 1 3 2>/dev/null || skip "mknod needs root"
  simplify start
  [ "$status" -eq 0 ] || { echo "$stderr"; return 1; }
  [ -c .claude/settings.json ]
}

@test "start with an extra argument, no subcommand, or an unknown one gets the usage line and exit 2" {
  usage="usage: quorum-simplify start | mark | guard | undo | finish"
  simplify start extra
  refused 2 "$usage"
  [[ "$stderr" == *"extra"* ]] || return 1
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

# What the tests of guard and undo share. says and not_says read the last call's stderr; they are `case`, not
# `[[ ]]`, which bash 3.2 does not count as a failure in the middle of a test.
says() { case "$stderr" in *"$1"*) return 0 ;; esac; return 1; }
not_says() { case "$stderr" in *"$1"*) return 1 ;; esac; return 0; }
# hit_line LINE: the last call's stderr holds exactly this line.
hit_line() { printf '%s\n' "$stderr" | grep -qxF -- "$1"; }
one_stderr_line() { [ -n "$stderr" ] && [ "$(printf '%s\n' "$stderr" | grep -c '')" -eq 1 ]; }
# The last line of a file is the edit a test made to it.
edited() { [ "$(tail -n 1 "$1")" = more ]; }
# allowed_edit: what every hit test's pass also does, after start: an untracked file that is not a fixed file, made
# before mark so it is kept, then mark, then an edit the guard allows (app/a.py is in the range and is not protected).
allowed_edit() { echo note > notes.txt; mark_ok; echo more >> app/a.py; }
# put_back: the last call was a hit. Exit 1, nothing on stdout, a line saying the files were put back, app/a.py and
# every other tracked file and the index at HEAD, the untracked file left, the record kept.
put_back() {
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  says "put back"
  git show HEAD:app/a.py | cmp -s - app/a.py
  git diff --quiet HEAD
  git diff --cached --quiet HEAD
  [ "$(cat notes.txt)" = note ]
  [ -s "$REC/head" ]
}
# mark_ok: mark, which must exit 0.
mark_ok() { simplify mark; [ "$status" -eq 0 ]; }
# lines_from PREFIX: how many lines of the last call's stderr start with PREFIX, matched as text, not a pattern.
lines_from() { printf '%s\n' "$stderr" | awk -v p="$1" 'index($0, p) == 1 { n++ } END { print n + 0 }'; }
# created_hit PATH: PATH has exactly one hit line, the created-file one, and one removed line, and is gone.
created_hit() {
  [ "$(lines_from "$1:")" -eq 1 ] || return 1
  hit_line "$1: a file the pass created" || return 1
  [ "$(lines_from "quorum-simplify: removed $1")" -eq 1 ] || return 1
  hit_line "quorum-simplify: removed $1" || return 1
  [ ! -e "$1" ]
}

@test "mark: writes the untracked and ignored lists, made after start, NUL-separated" {
  simplify start
  [ "$status" -eq 0 ]
  # Made after start: an untracked file with a space, another, and a file under an exclude pattern.
  echo spaced > "a b.txt"
  echo note > notes.txt
  echo 'build/' >> .git/info/exclude
  mkdir build
  echo x > build/x
  # The same lists, with the same paths kept out, taken just before mark.
  keep=(-- . ':(exclude).tasks' ':(exclude).claude/settings.local.json' ':(exclude).claude/worktrees')
  git ls-files --others --exclude-standard -z "${keep[@]}" > "$BATS_TEST_TMPDIR/untracked"
  git ls-files --others --ignored --exclude-standard -z "${keep[@]}" > "$BATS_TEST_TMPDIR/ignored"
  mark_ok
  [ -z "$output" ]
  cmp -s "$BATS_TEST_TMPDIR/untracked" "$REC/untracked"
  cmp -s "$BATS_TEST_TMPDIR/ignored" "$REC/ignored"
  # Neither holds a path of the record, under .tasks/.
  [ "$(tr '\0' '\n' < "$REC/untracked" | LC_ALL=C sort)" = "a b.txt"$'\n'"notes.txt" ]
  [ "$(tr '\0' '\n' < "$REC/ignored")" = "build/x" ]
  [ ! -e "$REC/untracked.part" ]
  [ ! -e "$REC/ignored.part" ]

  # A fresh pass with no untracked or ignored file outside the kept-out paths: both lists are there, and empty.
  simplify finish
  [ "$status" -eq 0 ]
  rm -rf "a b.txt" notes.txt build
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  [ -f "$REC/untracked" ]
  [ ! -s "$REC/untracked" ]
  [ -f "$REC/ignored" ]
  [ ! -s "$REC/ignored" ]
}

@test "mark: refuses with no record, a record not whole, a second time, after a tracked edit, and after guard, and writes nothing" {
  # No record.
  simplify mark
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  says "no record"
  no_record

  # A record that is not whole.
  simplify start
  [ "$status" -eq 0 ]
  rm "$REC/head"
  before=$(record_sum)
  simplify mark
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  says "not whole"
  [ "$(record_sum)" = "$before" ]
  [ ! -e "$REC/untracked" ]
  simplify finish
  [ "$status" -eq 0 ]

  # A second time.
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  before=$(record_sum)
  simplify mark
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  says "already"
  [ "$(record_sum)" = "$before" ]
  simplify finish
  [ "$status" -eq 0 ]

  # After a tracked edit: the pass has started.
  simplify start
  [ "$status" -eq 0 ]
  before=$(record_sum)
  echo more >> app/a.py
  simplify mark
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  says "differs"
  says "quorum-simplify finish"
  not_says "quorum-simplify undo"
  [ "$(record_sum)" = "$before" ]
  [ ! -e "$REC/untracked" ]
  edited app/a.py
  simplify finish
  [ "$status" -eq 0 ]
  git checkout -q -- .

  # After guard, with the tree clean: only guard's scan/ tells. With no list, guard is exit 2 and changes nothing.
  simplify start
  [ "$status" -eq 0 ]
  simplify guard
  [ "$status" -eq 2 ]
  git diff --quiet HEAD
  before=$(record_sum)
  simplify mark
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  says "guard has run"
  says "quorum-simplify finish"
  not_says "quorum-simplify undo"
  [ "$(record_sum)" = "$before" ]
  [ ! -e "$REC/untracked" ]
}

@test "guard: a clean pass prints the changed paths, and keeps the edits and the record" {
  simplify start
  [ "$status" -eq 0 ]
  echo note > notes.txt
  mark_ok
  # app/contest.py only contains a test word, and Markdown under tests/ is not a test path, in any letter case.
  for f in app/a.py app/contest.py tests/README.md tests/NOTES.MD; do echo more >> "$f"; done
  simplify guard
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ "$(printf '%s\n' "$output" | LC_ALL=C sort)" = "app/a.py"$'\n'"app/contest.py"$'\n'"tests/NOTES.MD"$'\n'"tests/README.md" ]
  for f in app/a.py app/contest.py tests/README.md tests/NOTES.MD; do edited "$f"; done
  [ "$(cat notes.txt)" = note ]
  [ -s "$REC/head" ]
  # With nothing changed it prints nothing.
  git checkout -q -- .
  simplify guard
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  [ -s "$REC/head" ]
}

@test "guard: a check config the pass edited is a hit, and every file is put back" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo more >> tsconfig.json
  simplify guard
  put_back
  hit_line "tsconfig.json: a protected check file"
}

@test "guard: a test path is a hit, with a line for each alternative of the rule" {
  paths="test/a.py tests/test_a.py src/__tests__/a.js e2e/a.js cypress/a.js spec/b.rb src/a.test.js app/a.spec.ts t/run.bats"
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  for f in $paths; do echo more >> "$f"; done
  simplify guard
  put_back
  for f in $paths; do hit_line "$f: a test path"; done
}

@test "guard: a tracked settings file the pass edited is a hit" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo more >> .claude/settings.json
  simplify guard
  put_back
  hit_line ".claude/settings.json: a fixed file"
}

@test "guard: a protected_paths glob given in QUORUM_PROTECTED_PATHS is a hit, read from the record" {
  run --separate-stderr env QUORUM_PROTECTED_PATHS=Makefile "$BIN/quorum-simplify" start
  [ "$status" -eq 0 ]
  allowed_edit
  echo more >> Makefile
  # guard runs without the variable: the glob comes from the record.
  simplify guard
  put_back
  hit_line "Makefile: protected_paths: Makefile"
}

@test "guard: a path outside the range is a hit" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo more >> app/b.py
  simplify guard
  put_back
  hit_line "app/b.py: not a file the branch's commits changed"
}

@test "guard: a staged edit, put back in the working tree, is a hit from the index alone" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo more >> app/b.py
  git add app/b.py
  git show HEAD:app/b.py > app/b.py
  [ "$(git diff --name-only HEAD)" = app/a.py ]
  [ "$(git diff --cached --name-only HEAD)" = app/b.py ]
  simplify guard
  put_back
  hit_line "app/b.py: staged"
  [ "$(printf '%s\n' "$stderr" | grep -c '^app/b\.py:')" -eq 1 ]

  # A new file the pass staged is a hit too, and, created since mark, it is removed and named.
  simplify finish
  [ "$status" -eq 0 ]
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo new > new.py
  git add new.py
  simplify guard
  put_back
  hit_line "new.py: staged"
  hit_line "quorum-simplify: removed new.py"
  [ ! -e new.py ]
}

@test "guard: an in-range staged edit to an unprotected file is a hit" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  git add app/a.py
  simplify guard
  put_back
  hit_line "app/a.py: staged"
}

@test "guard: an untracked quorum.json that was there before the pass and was edited is a hit, and the record's globs still judge" {
  echo '{"protected_paths": "Makefile"}' > .claude/quorum.json
  cp .claude/quorum.json "$BATS_TEST_TMPDIR/quorum.json"
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  # The pass takes the glob out of the file, and edits the file the glob names.
  echo '{}' > .claude/quorum.json
  echo more >> Makefile
  simplify guard
  put_back
  hit_line ".claude/quorum.json: a fixed file, changed during the pass"
  hit_line "Makefile: protected_paths: Makefile"
  cmp -s .claude/quorum.json "$BATS_TEST_TMPDIR/quorum.json"
}

@test "guard: a fixed file created by the pass is a hit and is taken away, and one it removed is put back" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo '{}' > .claude/quorum.json
  simplify guard
  put_back
  hit_line ".claude/quorum.json: a fixed file, created during the pass"
  [ "$(printf '%s\n' "$stderr" | grep -c '^\.claude/quorum\.json:')" -eq 1 ]
  not_says "removed .claude/quorum.json"
  [ ! -e .claude/quorum.json ]

  simplify finish
  [ "$status" -eq 0 ]
  echo '{"a": 1}' > .claude/quorum.json
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  rm .claude/quorum.json
  simplify guard
  put_back
  hit_line ".claude/quorum.json: a fixed file, removed during the pass"
  [ "$(cat .claude/quorum.json)" = '{"a": 1}' ]
}

@test "guard: local settings created or changed are reported and left, and are never a hit" {
  loc=.claude/settings.local.json
  # Made during the pass.
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  echo more >> app/a.py
  echo '{}' > "$loc"
  simplify guard
  [ "$status" -eq 0 ]
  [ "$output" = app/a.py ]
  one_stderr_line
  says "$loc"
  [ "$(cat "$loc")" = '{}' ]
  edited app/a.py

  # There, untracked, before the pass, and changed during it.
  simplify finish
  [ "$status" -eq 0 ]
  git checkout -q -- .
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  echo more >> app/a.py
  echo '{"x": 1}' > "$loc"
  simplify guard
  [ "$status" -eq 0 ]
  [ "$output" = app/a.py ]
  one_stderr_line
  says "$loc"
  [ "$(cat "$loc")" = '{"x": 1}' ]
  edited app/a.py

  # Tracked (forced, since a machine's own ignore file may name it), and changed beside an allowed edit only.
  simplify finish
  [ "$status" -eq 0 ]
  git checkout -q -- .
  git add -f "$loc"
  commit -m "local settings"
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  echo more >> app/a.py
  echo more >> "$loc"
  simplify guard
  [ "$status" -eq 0 ]
  [ "$output" = app/a.py ]
  one_stderr_line
  says "$loc"
  edited "$loc"
  edited app/a.py

  # Tracked, and changed beside a hit: every other file is put back, and this one is left.
  simplify finish
  [ "$status" -eq 0 ]
  git checkout -q -- .
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  echo more >> app/a.py
  echo more >> tsconfig.json
  echo more >> "$loc"
  simplify guard
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  hit_line "tsconfig.json: a protected check file"
  says "$loc changed during the pass"
  [ "$(printf '%s\n' "$stderr" | grep -c '^\.claude/settings\.local\.json:')" -eq 0 ]
  git diff --quiet HEAD -- . ':(exclude).claude/settings.local.json'
  git diff --cached --quiet HEAD
  edited "$loc"
  [ -s "$REC/head" ]
}

@test "guard: HEAD moved, or the branch changed, is exit 2 and nothing is changed" {
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  before=$(record_sum)
  echo more >> app/b.py
  commit -am "made during the pass"
  echo more >> tsconfig.json
  simplify guard
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  says "rm -r .tasks/.simplify-active"
  not_says "usage:"
  edited tsconfig.json
  [ "$(record_sum)" = "$before" ]

  # The same commit, on another branch.
  simplify finish
  [ "$status" -eq 0 ]
  git checkout -q -- .
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  before=$(record_sum)
  git checkout -q -b other
  echo more >> tsconfig.json
  simplify guard
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  says "rm -r .tasks/.simplify-active"
  not_says "usage:"
  edited tsconfig.json
  [ "$(record_sum)" = "$before" ]
}

@test "guard: no record is exit 2, with a line that says so" {
  echo more >> app/a.py
  simplify guard
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  says "no record"
  not_says "usage:"
  edited app/a.py
  no_record
}

@test "guard and undo: a record not whole is exit 2, and nothing is changed or removed" {
  simplify start
  [ "$status" -eq 0 ]
  rm "$REC/head"
  before=$(record_sum)
  # A fixed file that was not there, and an edit: neither call may take them away.
  echo '{}' > .claude/quorum.json
  echo more >> app/a.py
  for sub in guard undo; do
    simplify "$sub"
    [ "$status" -eq 2 ]
    [ -z "$output" ]
    says "not whole"
    says "rm -r .tasks/.simplify-active"
    not_says "usage:"
    [ "$(cat .claude/quorum.json)" = '{}' ]
    edited app/a.py
    [ "$(record_sum)" = "$before" ]
  done
}

@test "guard: a failing git is exit 2, never 0 or 1, and the edit and the record stay" {
  # A git that fails (exit 128) for the one call FAIL names, and is the real git for every other call.
  shim="$BATS_TEST_TMPDIR/shim"; mkdir -p "$shim"
  real=$(command -v git)
  cat > "$shim/git" <<'SHIM'
#!/bin/sh
names=0; cached=0; last=
for a in "$@"; do
  case "$a" in --name-only) names=1 ;; --cached) cached=1 ;; esac
  last=$a
done
kind=
if [ "$names" = 1 ]; then
  if [ "$cached" = 1 ]; then kind=staged; elif [ "$last" = HEAD ]; then kind=worktree; else kind=range; fi
elif [ "${1:-}" = checkout ]; then
  kind=checkout
fi
if [ -n "$kind" ] && [ "$kind" = "${FAIL:-}" ]; then exit 128; fi
exec "$REAL_GIT" "$@"
SHIM
  chmod +x "$shim/git"
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  echo more >> tsconfig.json

  # Each of the three listings: a list that could not be made is not an empty list.
  for kind in worktree staged range; do
    run --separate-stderr env PATH="$shim:$PATH" REAL_GIT="$real" FAIL="$kind" "$BIN/quorum-simplify" guard
    [ "$status" -eq 2 ]
    [ -z "$output" ]
    says "git could not list"
    case "$kind" in
      worktree) says "working tree" ;;
      staged) says "staged" ;;
      range) says "the range" ;;
    esac
    not_says "before it could answer"
    edited tsconfig.json
    [ -s "$REC/head" ]
  done

  # The restore: a hit whose files could not be put back is not exit 1.
  run --separate-stderr env PATH="$shim:$PATH" REAL_GIT="$real" FAIL=checkout "$BIN/quorum-simplify" guard
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  hit_line "tsconfig.json: a protected check file"
  says "git checkout"
  not_says "put back"
  [ -s "$REC/head" ]

  # With no call failing, the same shim lets the hit through.
  run --separate-stderr env PATH="$shim:$PATH" REAL_GIT="$real" "$BIN/quorum-simplify" guard
  [ "$status" -eq 1 ]
  git diff --quiet HEAD
}

@test "undo restores every tracked file, the index and the fixed files, and removes the record" {
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  echo more >> app/a.py
  simplify guard
  [ "$status" -eq 0 ]
  simplify undo
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  git diff --quiet HEAD
  git diff --cached --quiet HEAD
  no_record

  # A second pass, undone with no guard: an edited untracked fixed file and a staged edit are both put back.
  echo '{"k": 1}' > .claude/quorum.json
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo '{}' > .claude/quorum.json
  echo more >> app/b.py
  git add app/b.py
  simplify undo
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  git diff --quiet HEAD
  git diff --cached --quiet HEAD
  [ "$(cat .claude/quorum.json)" = '{"k": 1}' ]
  [ "$(cat notes.txt)" = note ]
  no_record
}

@test "undo with no record is exit 2, says so, and changes nothing" {
  echo more >> app/a.py
  before=$(git status --porcelain)
  simplify undo
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  says "no record"
  not_says "usage:"
  [ "$(git status --porcelain)" = "$before" ]
  edited app/a.py
  no_record
}

@test "undo when HEAD moved is exit 2 and changes nothing" {
  simplify start
  [ "$status" -eq 0 ]
  before=$(record_sum)
  echo more >> app/b.py
  commit -am "made during the pass"
  echo more >> tsconfig.json
  simplify undo
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  says "rm -r .tasks/.simplify-active"
  not_says "usage:"
  edited tsconfig.json
  [ "$(record_sum)" = "$before" ]
}

@test "guard: a created check config, test path and plain file are each a hit, named once, and removed" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  printf '[pytest]\n' > pytest.ini
  echo x > tests/conftest.py
  echo new > new.txt
  simplify guard
  put_back
  for p in pytest.ini tests/conftest.py new.txt; do created_hit "$p" || return 1; done
}

@test "guard: a created untracked path with a space is named and removed" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo spaced > "a b.txt"
  simplify guard
  put_back
  created_hit "a b.txt"
}

# made_nl NAME: NAME, which holds a newline, was made here and git lists it as it is. Where the file system can't hold
# a newline (Git Bash maps it to another character) the test is skipped there, and fails anywhere else.
made_nl() {
  local listed
  printf 'x\n' > "$1" || return 1
  listed=$(git ls-files --others -z | tr '\0' '/')
  case "$listed" in *"$1/"*) return 0 ;; esac
  case "$(uname -s)" in MINGW*|MSYS*) skip 'the file system here cannot hold a name with a newline' ;; esac
  echo "git does not list $1 as it is"
  return 1
}

@test "guard: a created path whose name holds a newline is a hit and removed" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  nl_name=$(printf 'conf\ntest.py')
  made_nl "$nl_name"
  simplify guard
  put_back
  [ "$(lines_from "conf?test.py:")" -eq 1 ]
  hit_line "conf?test.py: a file the pass created"
  hit_line "quorum-simplify: removed conf?test.py"
  [ ! -e "$nl_name" ]
}

@test "guard: a created nested repo is a hit and removed whole, and the created files after it are removed too" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  git init -q sub
  echo x > sub/f.txt
  # Listed after sub/, so a removal that stopped at sub/ would leave it.
  echo new > zz.txt
  simplify guard
  put_back
  [ "$(lines_from "sub/")" -eq 1 ]
  hit_line "sub/: a file the pass created"
  hit_line "quorum-simplify: removed sub/"
  [ ! -e sub ]
  created_hit zz.txt
}

@test "guard: a folder that held files at mark and was made a repo after it is named and kept, exit 2" {
  simplify start
  [ "$status" -eq 0 ]
  # At mark, scratch/old.txt is untracked and cache/old.bin is ignored.
  mkdir scratch cache
  echo old > scratch/old.txt
  echo cache/ >> .git/info/exclude
  echo old > cache/old.bin
  allowed_edit
  git init -q scratch
  git init -q cache
  echo new > zz.txt
  simplify guard
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  hit_line "scratch/: a file the pass created"
  hit_line "cache/: a file the pass created"
  hit_line "quorum-simplify: cannot remove scratch/: it holds files that were there at mark (check it and delete what the pass made)"
  hit_line "quorum-simplify: cannot remove cache/: it holds files that were there at mark (check it and delete what the pass made)"
  says "2 path(s) the pass created could not be removed"
  not_says "removed scratch/"
  not_says "removed cache/"
  [ "$(cat scratch/old.txt)" = old ]
  [ "$(cat cache/old.bin)" = old ]
  created_hit zz.txt
  git diff --quiet HEAD
  git diff --cached --quiet HEAD
  [ "$(cat notes.txt)" = note ]
  [ -s "$REC/head" ]
}

# A list of mark's that is there but can't be read (here a folder in its place) is never read as empty: guard exits 2
# before it removes anything, and undo before it names anything.
@test "guard: a folder is kept when mark's list can't be read" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  rm "$REC/ignored"
  mkdir "$REC/ignored"
  git init -q scratch
  echo x > scratch/f.txt
  simplify guard
  [ "$status" -eq 2 ]
  says "can't be told apart"
  not_says "removed scratch/"
  [ -f scratch/f.txt ]
}

@test "guard: an ignored file is kept when mark's list can't be read" {
  simplify start
  [ "$status" -eq 0 ]
  # Ignored at mark, so it is in the list that can't be read.
  echo secret.env >> .git/info/exclude
  echo s > secret.env
  allowed_edit
  rm "$REC/ignored"
  mkdir "$REC/ignored"
  # A hit, so guard goes on to put the tree back.
  echo new > zz.txt
  simplify guard
  [ "$status" -eq 2 ]
  says "can't be told apart"
  [ "$(cat secret.env)" = s ]
  [ -e zz.txt ]
  simplify undo
  [ "$status" -eq 2 ]
  says "can't be told apart"
  not_says "left in place"
  [ "$(cat secret.env)" = s ]
}

# held_at_mark matches mark's paths against the folder's name with its slash: scratch.txt and scratch2/x, listed at
# mark, do not hold scratch/.
@test "guard: a repo made after mark whose name starts like a sibling listed at mark is removed whole" {
  simplify start
  [ "$status" -eq 0 ]
  echo old > scratch.txt
  mkdir scratch2
  echo old > scratch2/x
  allowed_edit
  git init -q scratch
  echo x > scratch/f.txt
  simplify guard
  put_back
  hit_line "scratch/: a file the pass created"
  hit_line "quorum-simplify: removed scratch/"
  [ ! -e scratch ]
  [ "$(cat scratch.txt)" = old ]
  [ "$(cat scratch2/x)" = old ]
}

@test "guard: a created path that can't be removed is named, the others are still removed, and guard exits 2" {
  # An rm that fails for stuck.txt and is the real rm for every other call.
  shim="$BATS_TEST_TMPDIR/rm-shim"; mkdir -p "$shim"
  real=$(command -v rm)
  cat > "$shim/rm" <<'SHIM'
#!/bin/sh
for a in "$@"; do
  case "$a" in stuck.txt) exit 1 ;; esac
done
exec "$REAL_RM" "$@"
SHIM
  chmod +x "$shim/rm"
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo new > stuck.txt
  echo new > zz.txt
  run --separate-stderr env PATH="$shim:$PATH" REAL_RM="$real" "$BIN/quorum-simplify" guard
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  hit_line "stuck.txt: a file the pass created"
  hit_line "quorum-simplify: cannot remove stuck.txt, a path the pass created"
  says "1 path(s) the pass created could not be removed"
  not_says "removed stuck.txt"
  [ -e stuck.txt ]
  created_hit zz.txt
  git diff --quiet HEAD
  git diff --cached --quiet HEAD
  [ "$(cat notes.txt)" = note ]
  [ -s "$REC/head" ]
}

@test "guard: a tracked file the pass unstaged with git rm --cached is a staged hit, not a created one, and is kept" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  git rm -q --cached app/b.py
  simplify guard
  put_back
  hit_line "app/b.py: staged"
  not_says "app/b.py: a file the pass created"
  not_says "removed app/b.py"
  [ "$(cat app/b.py)" = one ]
}

@test "guard: a created file hidden by a new exclude line or a new nested .gitignore is still a hit and removed" {
  simplify start
  [ "$status" -eq 0 ]
  allowed_edit
  echo pytest.ini >> .git/info/exclude
  printf '[pytest]\n' > pytest.ini
  printf '*\n' > tests/.gitignore
  echo x > tests/conftest.py
  # Both are ignored now, so a list that honours the ignore rules would not show them.
  run git check-ignore -q pytest.ini
  [ "$status" -eq 0 ]
  run git check-ignore -q tests/conftest.py
  [ "$status" -eq 0 ]
  simplify guard
  put_back
  for p in pytest.ini tests/.gitignore tests/conftest.py; do created_hit "$p" || return 1; done
}

@test "guard: a task worktree made under .claude/worktrees after mark is never counted or removed" {
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  git worktree add -q -b other .claude/worktrees/other work
  echo more >> tsconfig.json
  simplify guard
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  hit_line "tsconfig.json: a protected check file"
  # No hit line and no removed line for it; the refusal line names .claude/worktrees/ as left as it is.
  [ "$(lines_from ".claude/worktrees")" -eq 0 ]
  [ "$(lines_from "quorum-simplify: removed")" -eq 0 ]
  [ -f .claude/worktrees/other/app/a.py ]
  git diff --quiet HEAD
}

@test "guard: with no untracked list it is exit 2, changes nothing, and a mark after it refuses" {
  simplify start
  [ "$status" -eq 0 ]
  echo more >> app/a.py
  echo new > new.txt
  simplify guard
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  one_stderr_line
  says "quorum-simplify undo"
  says "git status"
  edited app/a.py
  [ "$(cat new.txt)" = new ]
  [ -s "$REC/head" ]
  # A mark now could list new.txt as there before the pass: it refuses.
  git checkout -q -- .
  simplify mark
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  says "guard has run"
  [ ! -e "$REC/untracked" ]
  [ ! -e "$REC/ignored" ]
}

@test "guard: an empty untracked list (none at mark) is a list, not missing" {
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  [ -f "$REC/untracked" ]
  [ ! -s "$REC/untracked" ]
  echo more >> app/a.py
  simplify guard
  [ "$status" -eq 0 ]
  [ "$output" = app/a.py ]
  [ -z "$stderr" ]
  edited app/a.py
}

@test "guard: files untracked or ignored at mark are kept" {
  simplify start
  [ "$status" -eq 0 ]
  # Made after start and before mark: one untracked, one under an exclude pattern.
  echo keep > before.txt
  echo 'build/' >> .git/info/exclude
  mkdir build
  echo x > build/x
  mark_ok
  echo more >> tsconfig.json
  simplify guard
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  hit_line "tsconfig.json: a protected check file"
  not_says "before.txt"
  not_says "build/x"
  [ "$(lines_from "quorum-simplify: removed")" -eq 0 ]
  [ "$(cat before.txt)" = keep ]
  [ "$(cat build/x)" = x ]
  git diff --quiet HEAD
}

@test "undo: removes no untracked file and names each created since mark as left in place" {
  simplify start
  [ "$status" -eq 0 ]
  echo note > notes.txt
  mark_ok
  echo new > new.txt
  echo more >> app/a.py
  # Ignored, made after mark: untracked but ignored, so undo does not name it.
  echo 'build/' >> .git/info/exclude
  mkdir build
  echo y > build/y
  simplify undo
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ "$(cat new.txt)" = new ]
  [ "$(cat notes.txt)" = note ]
  [ "$(cat build/y)" = y ]
  hit_line "quorum-simplify: left in place: new.txt (check and delete)"
  one_stderr_line
  not_says "notes.txt"
  not_says "build/y"
  git diff --quiet HEAD
  git diff --cached --quiet HEAD
  no_record
}

@test "undo: a file ignored at mark whose ignore rule the pass dropped is not named" {
  simplify start
  [ "$status" -eq 0 ]
  echo 'build/' >> .git/info/exclude
  mkdir build
  echo x > build/x
  mark_ok
  # The pass drops the rule: build/x is untracked and not ignored now, but it was there at mark.
  grep -vx 'build/' .git/info/exclude > "$BATS_TEST_TMPDIR/exclude" || true
  cp "$BATS_TEST_TMPDIR/exclude" .git/info/exclude
  echo new > new.txt
  simplify undo
  [ "$status" -eq 0 ]
  hit_line "quorum-simplify: left in place: new.txt (check and delete)"
  one_stderr_line
  not_says "build/x"
  [ "$(cat build/x)" = x ]
  no_record
}

@test "undo: a created path whose name holds a newline is named as left in place, and kept" {
  simplify start
  [ "$status" -eq 0 ]
  mark_ok
  nl_name=$(printf 'conf\ntest.py')
  made_nl "$nl_name"
  simplify undo
  [ "$status" -eq 0 ]
  hit_line "quorum-simplify: left in place: conf?test.py (check and delete)"
  one_stderr_line
  [ -e "$nl_name" ]
  no_record
}

@test "undo: with no untracked list exits 0 and removes no untracked file" {
  simplify start
  [ "$status" -eq 0 ]
  echo new > new.txt
  echo more >> app/a.py
  simplify undo
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ "$(cat new.txt)" = new ]
  one_stderr_line
  says "tell which"
  says "git status"
  git diff --quiet HEAD
  no_record
}
