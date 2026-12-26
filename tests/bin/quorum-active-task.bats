#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() { make_repo; }
teardown() { cleanup_repo; }

@test "no task: exits 1 with a hint" {
  run "$BIN/quorum-active-task"
  [ "$status" -eq 1 ]
  [[ "$output" == *"no active task"* ]]
}

@test "feat/<slug> branch with a task folder wins" {
  mkdir -p .tasks/export-csv .tasks/other
  echo other > .tasks/.active
  git checkout -q -b feat/export-csv
  run "$BIN/quorum-active-task"
  [ "$status" -eq 0 ]
  [ "$output" = "export-csv" ]
}

@test "fix/<slug> branch works too" {
  mkdir -p .tasks/null-crash
  git checkout -q -b fix/null-crash
  run "$BIN/quorum-active-task"
  [ "$output" = "null-crash" ]
}

@test "branch without a task folder falls back to .tasks/.active" {
  mkdir -p .tasks/from-file
  echo from-file > .tasks/.active
  git checkout -q -b feat/no-folder
  run "$BIN/quorum-active-task"
  [ "$status" -eq 0 ]
  [ "$output" = "from-file" ]
}

@test ".tasks/.active pointing at a missing folder is ignored" {
  mkdir -p .tasks
  echo gone > .tasks/.active
  run "$BIN/quorum-active-task"
  [ "$status" -eq 1 ]
}

@test "--set writes .tasks/.active, --clear removes it" {
  mkdir -p .tasks/demo
  run "$BIN/quorum-active-task" --set demo
  [ "$status" -eq 0 ]
  [ "$(cat .tasks/.active)" = "demo" ]
  run "$BIN/quorum-active-task" --clear
  [ ! -e .tasks/.active ]
}

@test "--set refuses a missing folder and a bad slug" {
  mkdir -p .tasks
  run "$BIN/quorum-active-task" --set missing
  [ "$status" -eq 1 ]
  run "$BIN/quorum-active-task" --set "../escape"
  [ "$status" -eq 1 ]
  [[ "$output" == *"invalid slug"* ]]
}

@test "CLAUDE_PROJECT_DIR sets the root" {
  other="$(mktemp -d)"; mkdir -p "$other/.tasks/elsewhere"; echo elsewhere > "$other/.tasks/.active"
  CLAUDE_PROJECT_DIR="$other" run "$BIN/quorum-active-task"
  [ "$output" = "elsewhere" ]
  rm -rf "$other"
}

# all_modes LABEL [VAR=VALUE ...]: from the current directory, run each mode once with the counting shim on PATH and
# append "LABEL MODE rc=N" and its output to ACTUAL, with $WORK's physical and logical paths and git's spelling of it
# (C:/... under Git Bash) all written as $WORK.
# After each run, check the shim's log: at most one rev-parse call in all per -C directory, except in the dotgit,
# bare and outside situations, which have a folder with no work tree: there a directory may also get one dirs-only
# call after its one `rev-parse --show-toplevel` call.
all_modes() {
  local label=$1 m out rc w g max=1; shift
  case $label in dotgit|bare|outside) max=2 ;; esac
  w=$(cd "$WORK" && pwd -P); g=$(git_root "$WORK")
  for m in "" --root --code --main --list; do
    : > "$GIT_LOG"
    if out=$(env "$@" PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" "$BIN/quorum-active-task" $m 2>&1); then rc=0; else rc=$?; fi
    ACTUAL="$ACTUAL$label ${m:-default} rc=$rc
$out
"
    ACTUAL=${ACTUAL//"$g"/\$WORK}; ACTUAL=${ACTUAL//"$w"/\$WORK}; ACTUAL=${ACTUAL//"$WORK"/\$WORK}
    if ! awk -v max="$max" '/ rev-parse / { d = ""; for (i = 1; i < NF; i++) if ($i == "-C") { d = $(i + 1); break }
              n[d]++; if (/--show-toplevel/) t[d]++; else o[d]++ }
              END { for (d in n) if (n[d] > max || t[d] > 1 || o[d] > 1) bad = 1; exit bad }' "$GIT_LOG"; then
      echo "too many rev-parse calls for $label ${m:-default}:"; cat "$GIT_LOG"; return 1
    fi
  done
}

@test "the branch is read from HEAD without a git call, and git is asked when HEAD can't say" {
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  mkdir -p .tasks/demo .tasks/other; echo other > .tasks/.active
  git checkout -q -b feat/demo
  : > "$GIT_LOG"
  run env PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" "$BIN/quorum-active-task"
  [ "$status" -eq 0 ]; [ "$output" = demo ]
  run ! grep -q 'branch' "$GIT_LOG"
  # Detached: no branch, so the pointer names the task, still without asking git for a branch.
  git checkout -q --detach
  : > "$GIT_LOG"
  run env PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" "$BIN/quorum-active-task"
  [ "$output" = other ]
  run ! grep -q 'branch' "$GIT_LOG"
  # A HEAD this can't read (here, a symbolic ref outside refs/heads/): git answers, as before.
  git checkout -q feat/demo
  printf 'ref: refs/remotes/origin/feat/demo\n' > .git/HEAD
  : > "$GIT_LOG"
  run env PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" "$BIN/quorum-active-task"
  grep -q 'branch --show-current' "$GIT_LOG"
  printf 'ref: refs/heads/feat/demo\n' > .git/HEAD
}

@test "each mode prints the same as the base commit with one rev-parse per directory" {
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  mkdir -p .tasks/demo; "$BIN/quorum-state" --task demo init HIGH; echo demo > .tasks/.active
  git worktree add -q -b feat/demo "$WORK/wt"
  git clone -q --bare "$WORK" "$WORK/bare.git"
  git init -q -b main "$WORK/unborn"; mkdir -p "$WORK/unborn/.tasks/u"; echo u > "$WORK/unborn/.tasks/.active"
  mkdir -p "$WORK/plain/.tasks/p"; echo p > "$WORK/plain/.tasks/.active"
  ACTUAL=
  cd "$WORK"; all_modes main
  cd "$WORK/wt"; all_modes linked
  cd "$WORK/.git"; all_modes dotgit
  cd "$WORK/bare.git"; all_modes bare
  cd "$WORK/unborn"; all_modes unborn
  cd "$WORK"; all_modes plain CLAUDE_PROJECT_DIR="$WORK/plain"
  printf '%s' "$ACTUAL" > "$BATS_TEST_TMPDIR/actual"
  # Recorded by running the base commit's quorum-active-task in each situation.
  cat > "$BATS_TEST_TMPDIR/expected" <<'EOF'
main default rc=0
demo
main --root rc=0
$WORK
main --code rc=0
$WORK
main --main rc=0
$WORK
main --list rc=0
demo	BUILDING	
linked default rc=0
demo
linked --root rc=0
$WORK
linked --code rc=0
$WORK/wt
linked --main rc=0
$WORK
linked --list rc=0
demo	BUILDING	
dotgit default rc=1
quorum-active-task: no active task (use a feat/<slug> or fix/<slug> branch, or run /quorum:spec-and-eval)
dotgit --root rc=0
$WORK/.git
dotgit --code rc=0
$WORK/.git
dotgit --main rc=0
$WORK/.git
dotgit --list rc=0

bare default rc=1
quorum-active-task: no active task (use a feat/<slug> or fix/<slug> branch, or run /quorum:spec-and-eval)
bare --root rc=0
$WORK/bare.git
bare --code rc=0
$WORK/bare.git
bare --main rc=0
$WORK/bare.git
bare --list rc=0

unborn default rc=0
u
unborn --root rc=0
$WORK/unborn
unborn --code rc=0
$WORK/unborn
unborn --main rc=0
$WORK/unborn
unborn --list rc=0

plain default rc=0
p
plain --root rc=0
$WORK/plain
plain --code rc=0
$WORK
plain --main rc=0
$WORK/plain
plain --list rc=0

EOF
  diff "$BATS_TEST_TMPDIR/expected" "$BATS_TEST_TMPDIR/actual"
}

@test "a repo path with a newline resolves as at the base commit, and --all refuses it" {
  # MSYS maps a newline in a name to another character, which native git then can't find: the path this test is
  # about can't exist on Windows.
  if on_windows; then skip "NTFS holds no newline in a folder name"; fi
  dir="$BATS_TEST_TMPDIR/a
b"
  mkdir -p "$dir/sub"; cd "$dir"
  git init -q -b main; git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
  mkdir -p .tasks/demo; echo demo > .tasks/.active
  cd sub; p=$(cd "$dir" && pwd -P)
  for m in --root --code --main; do
    run "$BIN/quorum-active-task" "$m"
    [ "$status" -eq 0 ]; [ "$output" = "$p" ]
  done
  run "$BIN/quorum-active-task"
  [ "$status" -eq 0 ]; [ "$output" = demo ]
  if out=$("$BIN/quorum-active-task" --all 2>/dev/null); then rc=0; else rc=$?; fi
  [ "$rc" -eq 1 ]; [ -z "$out" ]
}

@test "all prints slug, root, code and main on four lines that read back safely" {
  mkdir -p .tasks/demo; echo demo > .tasks/.active
  git worktree add -q -b feat/demo "$WORK/wt"
  for d in "$WORK" "$WORK/wt"; do
    cd "$d"
    out=$("$BIN/quorum-active-task" --all; echo "rc=$?")
    [ "$out" = "$("$BIN/quorum-active-task")
$("$BIN/quorum-active-task" --root)
$("$BIN/quorum-active-task" --code)
$("$BIN/quorum-active-task" --main)
rc=0" ]
  done
  # No task: an empty first line, exit 0, and each IFS= read -r gets its own field.
  cd "$WORK"; rm .tasks/.active; w=$(git_root)
  out=$("$BIN/quorum-active-task" --all; echo "rc=$?")
  [ "$out" = "
$w
$w
$w
rc=0" ]
  { IFS= read -r s; IFS= read -r r; IFS= read -r c; IFS= read -r m; } <<EOF
$out
EOF
  [ -z "$s" ]; [ "$r" = "$w" ]; [ "$c" = "$w" ]; [ "$m" = "$w" ]
  # A root with a space, a $ and quotes reads back unchanged.
  odd="$BATS_TEST_TMPDIR/sp ace \$x \"dq\" 'sq'"
  mkdir -p "$odd"; cd "$odd"; git init -q -b main; o=$(pwd -P)
  { IFS= read -r s; IFS= read -r r; IFS= read -r c; IFS= read -r m; } <<EOF
$("$BIN/quorum-active-task" --all)
EOF
  [ -z "$s" ]; [ "$r" = "$o" ]; [ "$c" = "$o" ]; [ "$m" = "$o" ]
  # A root with a newline: nothing on stdout or stderr, exit 1.
  nl="$BATS_TEST_TMPDIR/n
l"
  mkdir -p "$nl"; cd "$nl"; git init -q -b main
  run "$BIN/quorum-active-task" --all
  [ "$status" -eq 1 ]; [ -z "$output" ]
}

# Session pointers. point ID SLUG writes .tasks/.active-sessions/ID naming SLUG; as ID ARGS... runs the helper with
# CLAUDE_CODE_SESSION_ID=ID, keeping stdout and stderr apart.
point() { mkdir -p .tasks/.active-sessions; printf '%s\n' "$2" > ".tasks/.active-sessions/$1"; }
as() { local id=$1; shift; run --separate-stderr env CLAUDE_CODE_SESSION_ID="$id" "$BIN/quorum-active-task" "$@"; }
WARN_TAIL='); it may be left over from a session that ended without SessionEnd'
TODAY_LINE='quorum-active-task: no active task (use a feat/<slug> or fix/<slug> branch, or run /quorum:spec-and-eval)'

@test "session: an invalid id counts as none" {
  mkdir -p .tasks/a .tasks/b; echo a > .tasks/.active; point sess-a b
  for id in '' '../x' '-x'; do
    as "$id"
    [ "$status" -eq 0 ]; [ "$output" = a ]; [ -z "$stderr" ]
  done
}

@test "session: an id with a pointer gives its slug" {
  mkdir -p .tasks/a .tasks/b; echo a > .tasks/.active; point sess-a b
  as sess-a
  [ "$status" -eq 0 ]; [ "$output" = b ]
}

@test "session: an id with no pointer gives no task and exit 1" {
  mkdir -p .tasks/a; echo a > .tasks/.active
  as sess-b
  [ "$status" -eq 1 ]; [ -z "$output" ]
}

@test "session: no id falls back to .tasks/.active" {
  mkdir -p .tasks/a .tasks/b; echo a > .tasks/.active; point sess-a b
  run --separate-stderr "$BIN/quorum-active-task"
  [ "$status" -eq 0 ]; [ "$output" = a ]
}

@test "session: the branch beats the pointer" {
  mkdir -p .tasks/b .tasks/c; point sess-a b
  git checkout -q -b feat/c
  as sess-a
  [ "$status" -eq 0 ]; [ "$output" = c ]
}

@test "session: a pointer naming a missing task counts as no pointer" {
  mkdir -p .tasks/a; echo a > .tasks/.active; point sess-a gone
  as sess-a
  [ "$status" -eq 1 ]; [ -z "$output" ]
}

@test "session: a linked worktree ignores the pointer; its --set and --clear touch only .active" {
  mkdir -p .tasks/c2; echo c2 > .tasks/.active
  git worktree add -q -b feat/c2 "$WORK/wt"
  point sess-b c2
  cd "$WORK/wt"
  as sess-z
  [ "$status" -eq 0 ]; [ "$output" = c2 ]
  as sess-z --set c2
  [ "$status" -eq 0 ]; [ -z "$stderr" ]
  [ ! -e "$WORK/.tasks/.active-sessions/sess-z" ]
  as sess-z --clear
  [ "$status" -eq 0 ]
  [ ! -e "$WORK/.tasks/.active" ]
  [ "$(cat "$WORK/.tasks/.active-sessions/sess-b")" = c2 ]
}

@test "session: a detached linked worktree ignores the session's own pointer" {
  mkdir -p .tasks/a; point sess-a a
  git worktree add -q --detach "$WORK/det"
  cd "$WORK/det"
  as sess-a
  [ "$status" -eq 1 ]; [ -z "$output" ]; [ "$stderr" = "$TODAY_LINE" ]
}

@test "session: --set makes the folder and writes the pointer and .active" {
  mkdir -p .tasks/a
  as sess-a --set a
  [ "$status" -eq 0 ]; [ -z "$stderr" ]
  [ "$(cat .tasks/.active-sessions/sess-a)" = a ]
  [ "$(cat .tasks/.active)" = a ]
}

@test "session: --set on a slug another pointer holds prints the one line and exits 0" {
  mkdir -p .tasks/a .tasks/b; point sess-c a; point sess-b a; point sess-d b
  as sess-z --set a
  [ "$status" -eq 0 ]
  [ "${#stderr_lines[@]}" -eq 2 ]
  t='[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}'
  for i in 0 1; do
    id=sess-b; [ "$i" -eq 1 ] && id=sess-c
    line=${stderr_lines[$i]}
    [[ "$line" == "quorum-active-task: session $id also has a as its active task (pointer from "* ]]
    [[ "$line" == *"$WARN_TAIL;"* ]]
    [[ "$line" =~ \(pointer\ from\ $t\)\; ]]
  done
  [[ "$stderr" != *sess-d* ]]
  [ "$(cat .tasks/.active-sessions/sess-z)" = a ]
}

@test "set warning: the line ends with the removal command and the pointer stays" {
  mkdir -p .tasks/a; point sess-b a
  as sess-z --set a
  [ "$status" -eq 0 ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [[ "${stderr_lines[0]}" == *"to remove its files: quorum-session leftovers --remove sess-b" ]]
  [ "$(cat .tasks/.active-sessions/sess-b)" = a ]
}

@test "set warning: a pointer whose name isn't a session id gets no command" {
  mkdir -p .tasks/a; point 'a b' a; point 'x;y' a
  as sess-z --set a
  [ "$status" -eq 0 ]
  [ "${#stderr_lines[@]}" -eq 2 ]
  for i in 0 1; do [[ "${stderr_lines[$i]}" == *"$WARN_TAIL" ]]; done
  [[ "$stderr" != *quorum-session* ]]
  [ -f ".tasks/.active-sessions/a b" ]; [ -f ".tasks/.active-sessions/x;y" ]
}

@test "session: --set again in the same session prints no warning" {
  mkdir -p .tasks/a
  as sess-a --set a
  [ "$status" -eq 0 ]
  as sess-a --set a
  [ "$status" -eq 0 ]; [ -z "$stderr" ]
}

@test "session: --clear removes only its own pointer" {
  mkdir -p .tasks/a .tasks/b; echo a > .tasks/.active; point sess-a a; point sess-b b
  as sess-a --clear
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.active-sessions/sess-a ]
  [ "$(cat .tasks/.active-sessions/sess-b)" = b ]
  [ ! -e .tasks/.active ]
}

@test "session: --clear removes .active only when it named the same slug" {
  mkdir -p .tasks/a .tasks/z; echo z > .tasks/.active; point sess-a a
  as sess-a --clear
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.active-sessions/sess-a ]
  [ "$(cat .tasks/.active)" = z ]
}

@test "session: no task names the candidate" {
  mkdir -p .tasks/a .tasks/b .tasks/c
  line() {
    printf '%s' "quorum-active-task: no active task for this session; another session has $1" \
      " (make it this session's with: quorum-active-task --set $1)"
  }
  reset() { rm -f .tasks/.active; rm -rf .tasks/.active-sessions; }
  # (i) .active names a task.
  reset; echo a > .tasks/.active
  as sess-b
  [ "$status" -eq 1 ]; [ -z "$output" ]; [ "$stderr" = "$(line a)" ]
  # (ii) No .active: the byte-order first slug among other sessions' pointers.
  reset; point sess-c c; point sess-d b
  as sess-b
  [ "$status" -eq 1 ]; [ "$stderr" = "$(line b)" ]
  # (iii) A pointer naming a missing task is skipped, not sorted first.
  reset; point sess-a aaa; point sess-c c
  as sess-b
  [ "$status" -eq 1 ]; [ "$stderr" = "$(line c)" ]
  # (iv) .active naming a missing task gives way to the pointers.
  reset; echo gone > .tasks/.active; point sess-c c
  as sess-b
  [ "$status" -eq 1 ]; [ "$stderr" = "$(line c)" ]
}

@test "session: the no-task line is today's in a linked worktree and with no candidate" {
  mkdir -p .tasks/a; echo a > .tasks/.active
  git worktree add -q --detach "$WORK/det"
  cd "$WORK/det"
  as sess-b
  [ "$status" -eq 1 ]; [ "$stderr" = "$TODAY_LINE" ]
  cd "$WORK"; rm -f .tasks/.active
  as sess-b
  [ "$status" -eq 1 ]; [ "$stderr" = "$TODAY_LINE" ]
}

@test "session: --all keeps four lines with an id" {
  mkdir -p .tasks/a .tasks/b; echo a > .tasks/.active; point sess-a b
  as sess-a --all
  [ "$status" -eq 0 ]
  [ "${#lines[@]}" -eq 4 ]
  w=$(git_root)
  [ "${lines[0]}" = b ]; [ "${lines[1]}" = "$w" ]; [ "${lines[2]}" = "$w" ]; [ "${lines[3]}" = "$w" ]
}

# A session opened on a non-git folder above the repo: Claude Code sets CLAUDE_PROJECT_DIR to that folder ($PARENT,
# from nest_repo), while the session works in the repo inside it.
@test "a non-git CLAUDE_PROJECT_DIR above the repo gives way to the repo" {
  nest_repo; mkdir -p .tasks/demo; point S1 demo
  export CLAUDE_PROJECT_DIR="$PARENT"; w=$(git_root)
  for m in --root --main --code; do
    as S1 "$m"
    [ "$status" -eq 0 ]; [ "$output" = "$w" ]
  done
  as S1
  [ "$status" -eq 0 ]; [ "$output" = demo ]
}

@test "a nested repo without this session's pointer keeps the project folder" {
  nest_repo; mkdir -p .tasks/demo; point S2 demo
  export CLAUDE_PROJECT_DIR="$PARENT"
  as S1 --root
  [ "$status" -eq 0 ]; [ "$output" = "$PARENT" ]
  # With no id, no pointer can gate: the root stays the project folder, and git never looks at the repo.
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"; : > "$GIT_LOG"
  run env PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" "$BIN/quorum-active-task" --root
  [ "$status" -eq 0 ]; [ "$output" = "$PARENT" ]
  w=$(cd "$WORK" && pwd -P)
  run grep -F -- "-C $w " "$GIT_LOG"
  [ "$status" -eq 1 ]
}

@test "a non-git CLAUDE_PROJECT_DIR above the repo gives way to the repo from a linked worktree of the repo" {
  nest_repo; mkdir -p .tasks/demo; point S1 demo
  git worktree add -q -b feat/demo "$PARENT/wt"
  r=$(git_root); cd "$PARENT/wt"; c=$(git_root)
  export CLAUDE_PROJECT_DIR="$PARENT"
  as S1 --root; [ "$status" -eq 0 ]; [ "$output" = "$r" ]
  as S1 --main; [ "$status" -eq 0 ]; [ "$output" = "$r" ]
  as S1 --code; [ "$status" -eq 0 ]; [ "$output" = "$c" ]
  as S1;        [ "$status" -eq 0 ]; [ "$output" = demo ]
}

@test "a repo in a sibling folder <P>x keeps the project folder <P>" {
  nest_repo parentx; mkdir -p .tasks/demo; point S1 demo
  p="$BATS_TEST_TMPDIR/parent"
  mkdir -p "$p/.tasks/elsewhere" "$p/.tasks/.active-sessions"; echo elsewhere > "$p/.tasks/.active-sessions/S1"
  export CLAUDE_PROJECT_DIR="$p"
  as S1 --root; [ "$status" -eq 0 ]; [ "$output" = "$p" ]
  as S1;        [ "$status" -eq 0 ]; [ "$output" = elsewhere ]
}

@test "the repo's task wins over the project folder's own .tasks" {
  nest_repo; mkdir -p .tasks/demo; point S1 demo
  mkdir -p "$PARENT/.tasks/stray" "$PARENT/.tasks/.active-sessions"
  echo stray > "$PARENT/.tasks/.active"; echo stray > "$PARENT/.tasks/.active-sessions/S1"
  export CLAUDE_PROJECT_DIR="$PARENT"
  as S1
  [ "$status" -eq 0 ]; [ "$output" = demo ]
}

@test "a backslash CLAUDE_PROJECT_DIR above the repo resolves the repo (Git Bash only)" {
  on_windows || skip "a backslash path is a Windows spelling"
  nest_repo; mkdir -p .tasks/demo; point S1 demo
  export CLAUDE_PROJECT_DIR="$(cygpath -w "$PARENT")"
  as S1 --root
  [ "$status" -eq 0 ]; [ "$output" = "$(git_root)" ]
}

@test "a project folder above the repo costs one rev-parse per directory" {
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  nest_repo; mkdir -p .tasks/demo; point S1 demo
  o="$BATS_TEST_TMPDIR/outside"; mkdir -p "$o"
  ACTUAL=
  cd "$WORK"; all_modes above CLAUDE_PROJECT_DIR="$PARENT" CLAUDE_CODE_SESSION_ID=S1
  cd "$WORK"; all_modes outside CLAUDE_PROJECT_DIR="$o" CLAUDE_CODE_SESSION_ID=S1
  cd "$o";    all_modes outside CLAUDE_PROJECT_DIR="$o" CLAUDE_CODE_SESSION_ID=S1
}

@test "a git dir as CLAUDE_PROJECT_DIR keeps the base commit's root and code" {
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  ACTUAL=
  cd "$WORK"; all_modes dotgit CLAUDE_PROJECT_DIR="$WORK/.git" CLAUDE_CODE_SESSION_ID=S1
  printf '%s' "$ACTUAL" > "$BATS_TEST_TMPDIR/actual"
  # Recorded by running the base commit's quorum-active-task with the same environment.
  cat > "$BATS_TEST_TMPDIR/expected" <<'EXPECTED'
dotgit default rc=1
quorum-active-task: no active task (use a feat/<slug> or fix/<slug> branch, or run /quorum:spec-and-eval)
dotgit --root rc=0
$WORK/.git
dotgit --code rc=0
$WORK
dotgit --main rc=0
$WORK/.git
dotgit --list rc=0

EXPECTED
  diff "$BATS_TEST_TMPDIR/expected" "$BATS_TEST_TMPDIR/actual"
}

# --adopt: the fallback adoption after a clear, for a session whose first prompt's hook didn't adopt. old-1 was
# cleared with a pointer to demo (BUILDING); new-1's transcript names old-1 (clear_fixture).
adopt_setup() {
  "$BIN/quorum-state" --task demo init LOW BUILDING
  point old-1 demo
  clear_fixture "$@"
}
# first_line: stderr's first line; the rest is what Claude is told (libexec/adopt.sh).
first_line() { printf '%s\n' "${stderr%%$'\n'*}"; }

@test "adopt: --adopt moves the files, prints the slug, and says Quorum found it" {
  adopt_setup
  "$BIN/quorum-run" enter old-1 --yes
  run_before=$(cat .tasks/.run-sessions/old-1)
  as new-1 --adopt
  [ "$status" -eq 0 ]
  [ "$output" = demo ]
  [ "$(first_line)" = 'Chat cleared · demo found by Quorum' ]
  [ ! -e .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.run-sessions/old-1 ]
  [ "$(cat .tasks/.active-sessions/new-1)" = demo ]
  [ "$(cat .tasks/.run-sessions/new-1)" = "$run_before"$'\n'adopted ]
}

@test "adopt: --by /quorum:plan says which command found it" {
  adopt_setup
  as new-1 --adopt --by /quorum:plan
  [ "$status" -eq 0 ]
  [ "$output" = demo ]
  [ "$(first_line)" = 'Chat cleared · demo found when you ran /quorum:plan' ]
}

@test "adopt: cleared-record the fallback's record names its command as by" {
  local by
  for by in 'quorum-active-task --adopt' 'quorum-run enter'; do
    rm -rf .tasks
    adopt_setup
    if [ "$by" = 'quorum-run enter' ]; then as new-1 --adopt --by "$by"; else as new-1 --adopt; fi
    [ "$status" -eq 0 ]
    f=.tasks/.cleared-sessions/new-1
    [ "$(sed -n 's/^by //p' "$f")" = "$by" ]
    [ "$(sed -n 's/^line //p' "$f")" = 'Chat cleared · demo found by Quorum' ]
  done
}

@test "adopt: the card counts the old transcript's requests" {
  adopt_setup
  as new-1 --adopt
  [ "$status" -eq 0 ]
  [[ "$stderr" == *'**Picked up demo** · 2 requests cleared'* ]]
}

@test "adopt: a session that already has a pointer adopts nothing" {
  adopt_setup
  mkdir -p .tasks/mine; point new-1 mine
  as new-1 --adopt
  [ "$status" -eq 0 ]
  [ "$output" = mine ]
  [ -z "$stderr" ]
  [ "$(cat .tasks/.active-sessions/old-1)" = demo ]
}

@test "adopt: no transcript gives plain quorum-active-task's output and exit" {
  adopt_setup
  rm "$LOGS/new-1.jsonl"
  as new-1
  plain_status=$status plain_output=$output plain_stderr=$stderr
  [ "$plain_status" -eq 1 ]
  as new-1 --adopt
  [ "$status" -eq "$plain_status" ]
  [ "$output" = "$plain_output" ]
  [ "$stderr" = "$plain_stderr" ]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
}

@test "adopt: plain, --main, --root, --code and --all move nothing with the same fixture" {
  adopt_setup
  for m in "" --main --root --code --all; do
    as new-1 $m
    [ -f .tasks/.active-sessions/old-1 ]
    [ ! -e .tasks/.active-sessions/new-1 ]
    [[ "$stderr" != *"found "* ]]
  done
}

# The pointer moves into the repo, which then becomes the root: the slug is read with the root resolved again.
@test "adopt: with CLAUDE_PROJECT_DIR set to a folder that holds the repo, --adopt prints the adopted slug" {
  nest_repo
  adopt_setup "$PARENT"
  export CLAUDE_PROJECT_DIR="$PARENT"
  as new-1 --adopt
  [ "$status" -eq 0 ]
  [ "$output" = demo ]
  [ "$(first_line)" = 'Chat cleared · demo found by Quorum' ]
  [ -f .tasks/.active-sessions/new-1 ]
  [ ! -e "$PARENT/.tasks" ]
}

# --adopt finds the session's own transcript with CLAUDE_PROJECT_DIR set, so quorum-session never runs
# quorum-active-task (which would run --adopt's own resolution again).
@test "adopt: a copy of quorum-session beside a quorum-active-task stub that fails still finds the transcript" {
  adopt_setup
  stub="$BATS_TEST_TMPDIR/stub"; mkdir -p "$stub"
  cp "$BIN/quorum-session" "$stub/"
  printf '#!/bin/sh\n: > "%s/called"\nexit 99\n' "$stub" > "$stub/quorum-active-task"
  chmod +x "$stub/quorum-active-task"
  run bash -c '. "$1/../libexec/adopt.sh"; quorum_adopt_log "$2" "$3" new-1' _ "$BIN" "$stub" "$(git_root)"
  [ "$status" -eq 0 ]
  [ "$output" = "$LOGS/new-1.jsonl" ]
  [ ! -e "$stub/called" ]
}

@test "adopt: --by with no command exits 1 and moves nothing" {
  adopt_setup
  as new-1 --adopt --by
  [ "$status" -eq 1 ]
  [[ "$stderr" == quorum-active-task:* ]]
  as new-1 --adopt --by ''
  [ "$status" -eq 1 ]
  [[ "$stderr" == quorum-active-task:* ]]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
}

@test "adopt: an unknown argument after --adopt exits 1 and moves nothing" {
  adopt_setup
  as new-1 --adopt --set demo
  [ "$status" -eq 1 ]
  [[ "$stderr" == quorum-active-task:* ]]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
}
