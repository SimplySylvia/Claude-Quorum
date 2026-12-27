#!/usr/bin/env bats
load ../helpers

# A repo with an active task; the hook only acts while it's BUILDING or IN_REVIEW.
setup() {
  make_repo
  mkdir -p .claude/hooks .github/workflows packages/web
  echo 'exit 0' > .claude/hooks/verify-completion.sh
  echo '{"strict": true}' > tsconfig.json
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  echo '| 1 | 3 rows |' > .tasks/demo/eval.md
  "$BIN/quorum-active-task" --set demo
  export CLAUDE_PROJECT_DIR="$WORK"
}
teardown() { cleanup_repo; }

edit() { jq -n --arg t "${2:-Edit}" --arg p "$1" '{hook_event_name: "PreToolUse", tool_name: $t, tool_input: {file_path: $p}}' | "$HOOKS/protect-checks.sh"; }
# MSYS2_ARG_CONV_EXCL: Git Bash would otherwise rewrite a command holding /word (as "$BIN"/quorum-state) into a
# Windows path on its way to jq.exe, so the hook would get a command no session sends.
bash_cmd() {
  MSYS2_ARG_CONV_EXCL='*' jq -n --arg c "$1" \
    '{hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: {command: $c}}' | "$HOOKS/protect-checks.sh"
}
# aw AGENT PATH [SESSION] [CONTENT]: AGENT's Write of PATH, from the current folder, in SESSION (default s1).
aw() {
  jq -n --arg a "$1" --arg p "$2" --arg s "${3:-s1}" --arg c "${4:-x}" \
    '{hook_event_name: "PreToolUse", tool_name: "Write", agent_type: $a, session_id: $s,
      tool_input: {file_path: $p, content: $c}}' | "$HOOKS/protect-checks.sh"
}

@test "during a build, the check script, CI, and test and lint configs can't be edited" {
  run edit .claude/hooks/verify-completion.sh;   [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]; [[ "$output" == *"Checks changes"* ]]
  run edit "$WORK/.github/workflows/ci.yml" Write;  [ "$status" -eq 2 ]
  run edit packages/web/tsconfig.json;            [ "$status" -eq 2 ]
  run edit eslint.config.mjs;                     [ "$status" -eq 2 ]
  run edit pytest.ini;                            [ "$status" -eq 2 ]
  run edit app/report.py;                         [ "$status" -eq 0 ]
  run edit tests/test_report.py;                  [ "$status" -eq 0 ]
}

@test "a Windows path with backslashes is matched like one with slashes" {
  win() { printf '%s' "${1//\//\\}"; }
  run edit "$(win "$WORK/.claude/hooks/verify-completion.sh")";  [ "$status" -eq 2 ]
  run edit "$(win "$WORK/.github/workflows/ci.yml")" Write;      [ "$status" -eq 2 ]
  run edit 'packages\web\tsconfig.json';                         [ "$status" -eq 2 ]
  run edit "$(win "$WORK/app/report.py")";                       [ "$status" -eq 0 ]
  "$BIN/quorum-learned-rule" pattern add "app/*.py" "','\\.join\\(" "Use write_csv()." >/dev/null
  write() { jq -n --arg p "$1" --arg c "$2" '{tool_name: "Write", tool_input: {file_path: $p, content: $c}}' | "$HOOKS/protect-checks.sh"; }
  run write "$(win "$WORK/app/report.py")" "print(','.join(row))"
  [ "$status" -eq 2 ]; [[ "$output" == *"Use write_csv()."* ]]
}

@test "only while BUILDING or IN_REVIEW: before the build and when ESCALATED, the checks can change" {
  "$BIN/quorum-state" --task demo set status IN_REVIEW
  run edit pytest.ini; [ "$status" -eq 2 ]
  "$BIN/quorum-state" --task demo set status PLANNING
  run edit pytest.ini; [ "$status" -eq 0 ]
  "$BIN/quorum-state" --task demo set status SPECCING
  run edit pytest.ini; [ "$status" -eq 0 ]
  "$BIN/quorum-state" --task demo set status ESCALATED
  run edit .claude/hooks/verify-completion.sh; [ "$status" -eq 0 ]
  "$BIN/quorum-active-task" --clear
  "$BIN/quorum-state" --task demo set status BUILDING
  run edit pytest.ini; [ "$status" -eq 0 ]
}

@test "a path the task unlocked is allowed, and only the user can unlock one" {
  "$BIN/quorum-state" --task demo push unlocked pytest.ini
  run edit pytest.ini;  [ "$status" -eq 0 ]
  run edit tox.ini;     [ "$status" -eq 2 ]
  run bash_cmd "quorum-state --task demo push unlocked tox.ini";     [ "$status" -eq 2 ]
  run bash_cmd "quorum-state push unlocked tox.ini && echo ok";      [ "$status" -eq 2 ]
  run bash_cmd "quorum-state get unlocked";                          [ "$status" -eq 0 ]
}

@test "repo-specific globs from .claude/quorum.json and the plugin option are protected too" {
  echo '{"protected_paths": "Makefile,scripts/ci/*"}' > .claude/quorum.json
  run edit Makefile;               [ "$status" -eq 2 ]
  run edit scripts/ci/run.sh;      [ "$status" -eq 2 ]
  run env CLAUDE_PLUGIN_OPTION_PROTECTED_PATHS="*.cfg" bash -c 'jq -n "{tool_name: \"Edit\", tool_input: {file_path: \"lint.cfg\"}}" | "$1/protect-checks.sh"' _ "$HOOKS"
  [ "$status" -eq 2 ]
}

@test "Bash writes to a protected file are blocked; reads and other writes aren't" {
  run bash_cmd "echo 'exit 0' > .claude/hooks/verify-completion.sh";  [ "$status" -eq 2 ]
  run bash_cmd "printf x >>pytest.ini";                                [ "$status" -eq 2 ]
  run bash_cmd "sed -i '' 's/strict/loose/' tsconfig.json";            [ "$status" -eq 2 ]
  run bash_cmd "cp /tmp/x .github/workflows/ci.yml";                   [ "$status" -eq 2 ]
  run bash_cmd "rm -f .eslintrc.json";                                 [ "$status" -eq 2 ]
  run bash_cmd "cat pytest.ini | tee out.txt";                         [ "$status" -eq 0 ]
  run bash_cmd "sed -n 1,5p tsconfig.json";                            [ "$status" -eq 0 ]
  run bash_cmd "echo hi > notes.txt";                                  [ "$status" -eq 0 ]
}

@test "git commit --no-verify, -n, or core.hooksPath is blocked; a message that mentions them isn't" {
  run bash_cmd "git commit --no-verify -m wip";                   [ "$status" -eq 2 ]
  run bash_cmd "git add -A && git commit -nm wip";                [ "$status" -eq 2 ]
  run bash_cmd "quorum-git -C . commit -an -m wip";               [ "$status" -eq 2 ]
  run bash_cmd "git -c core.hooksPath=/dev/null commit -m wip";   [ "$status" -eq 2 ]
  run bash_cmd "git commit -m 'drop --no-verify and -n from the docs'"; [ "$status" -eq 0 ]
  run bash_cmd "git commit --amend --no-edit";                    [ "$status" -eq 0 ]
  run bash_cmd "git log -n 3";                                    [ "$status" -eq 0 ]
}

# A match in the first line of a long input: grep -q stops reading there, and the writer's broken pipe must not turn
# the match into a miss. 70 KB is more than a pipe holds.
@test "a long command or file can't hide a blocked flag, an unlock, or a learned pattern" {
  long=$(awk 'BEGIN { w = "word"; while (length(w) < 5000) w = w w; for (i = 0; i < 9; i++) print w }')
  "$BIN/quorum-learned-rule" pattern add "app/*.py" "','\\.join\\(" "Use write_csv()." >/dev/null
  printf '%s' "print(','.join(row))"$'\n'"$long" |
    jq -Rs '{hook_event_name: "PreToolUse", tool_name: "Write", tool_input: {file_path: "app/report.py", content: .}}' > big.json
  run bash -c '"$1" < big.json' _ "$HOOKS/protect-checks.sh"
  [ "$status" -eq 2 ]
  printf '%s' "git commit --no-verify $long" | tr '\n' ' ' |
    jq -Rs '{hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: {command: .}}' > big.json
  run bash -c '"$1" < big.json' _ "$HOOKS/protect-checks.sh"
  [ "$status" -eq 2 ]
  printf '%s' "quorum-state push unlocked x"$'\n'"$long" |
    jq -Rs '{hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: {command: .}}' > big.json
  run bash -c '"$1" < big.json' _ "$HOOKS/protect-checks.sh"
  [ "$status" -eq 2 ]
}

@test "the task's own rd.md and eval.md are locked once its build starts, by Edit, Write, or Bash; other files aren't" {
  # A fast-path task is BUILDING while it writes its spec: no base_sha yet, so the spec is still open.
  run edit .tasks/demo/eval.md;               [ "$status" -eq 0 ]
  run edit .tasks/demo/rd.md Write;           [ "$status" -eq 0 ]
  run edit pytest.ini;                        [ "$status" -eq 2 ]
  "$BIN/quorum-state" --task demo set base_sha 0123456789abcdef0123456789abcdef01234567
  run edit .tasks/demo/eval.md;               [ "$status" -eq 2 ]
  run edit "$WORK/.tasks/demo/rd.md" Write;   [ "$status" -eq 2 ]
  run bash_cmd "sed -i '' 's/3 rows/0 rows/' .tasks/demo/eval.md";  [ "$status" -eq 2 ]
  run bash_cmd "cat > .tasks/demo/eval.md <<'MD'";                  [ "$status" -eq 2 ]
  run edit .tasks/demo/plan.md;               [ "$status" -eq 0 ]
  run edit .tasks/demo/review/round-1/logic.md Write; [ "$status" -eq 0 ]
  run edit .tasks/demo/approved/eval.md Write;                      [ "$status" -eq 2 ]
  run bash_cmd "cp .tasks/demo/eval.md .tasks/demo/approved/eval.md"; [ "$status" -eq 2 ]
  run edit .tasks/other/eval.md;              [ "$status" -eq 0 ]
  "$BIN/quorum-state" --task demo push unlocked .tasks/demo/eval.md
  run edit .tasks/demo/eval.md;               [ "$status" -eq 0 ]
}

@test "a pattern rule the repo learned blocks matching new code in matching files, during a task only" {
  "$BIN/quorum-learned-rule" pattern add "app/*.py" "','\\.join\\(" "Use write_csv(); never join fields by hand." >/dev/null
  write() { jq -n --arg p "$1" --arg c "$2" '{hook_event_name: "PreToolUse", tool_name: "Write", tool_input: {file_path: $p, content: $c}}' | "$HOOKS/protect-checks.sh"; }
  change() { jq -n --arg p "$1" --arg c "$2" '{hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: {file_path: $p, old_string: "x", new_string: $c}}' | "$HOOKS/protect-checks.sh"; }
  run write app/report.py "print(','.join(row))"
  [ "$status" -eq 2 ]; [[ "$output" == *"matches a rule the repo learned: Use write_csv(); never join fields by hand."* ]]
  run change app/export.py "x = ','.join(r)";                 [ "$status" -eq 2 ]
  run write tests/test_report.py "assert ','.join(a) == b";   [ "$status" -eq 0 ]
  run write app/report.py "write_csv(rows)";                  [ "$status" -eq 0 ]
  "$BIN/quorum-state" --task demo set status PLANNING
  run write app/report.py "print(','.join(row))";             [ "$status" -eq 0 ]
}

@test "the researcher writes only research folders and its task's research.md, in any session; the builder's writes are unaffected" {
  "$BIN/quorum-active-task" --clear
  rw() { jq -n --arg p "$1" --arg a "${2:-quorum:researcher}" '{hook_event_name: "PreToolUse", tool_name: "Write", agent_type: $a, tool_input: {file_path: $p, content: "x"}}' | "$HOOKS/protect-checks.sh"; }
  run rw .tasks/demo/research/1-repo.md;                 [ "$status" -eq 0 ]
  run rw "$WORK/.tasks/research-graphql/2-docs.md";      [ "$status" -eq 0 ]
  run rw app/report.py;                                  [ "$status" -eq 2 ]; [[ "$output" == *"writes only its findings"* ]]
  run rw .tasks/demo/rd.md;                              [ "$status" -eq 2 ]
  run rw .tasks/demo/research/../../../app/x.py;         [ "$status" -eq 2 ]
  # On Windows, the Write tool hands the hook an absolute path with backslashes.
  run rw "${WORK//\//\\}\\.tasks\\research-graphql\\research\\1-repo.md";  [ "$status" -eq 0 ]
  run rw 'C:\Users\me\app\.tasks\demo\research\2-docs.md';       [ "$status" -eq 0 ]
  run rw 'C:\Users\me\app\app\report.py';                          [ "$status" -eq 2 ]
  run rw '.tasks\demo\research\..\..\..\app\x.py';                 [ "$status" -eq 2 ]
  run rw app/report.py quorum:builder;                   [ "$status" -eq 0 ]
  # Its Report file, the task's research.md: its own task's only.
  run rw .tasks/demo/research.md;                        [ "$status" -eq 2 ]
  "$BIN/quorum-active-task" --set demo
  run rw .tasks/demo/research.md;                        [ "$status" -eq 0 ]
  run rw "$WORK/.tasks/demo/research.md";                [ "$status" -eq 0 ]
  run rw .tasks/other/research.md;                       [ "$status" -eq 2 ]
  [[ "$output" == *"writes only its findings"* ]]; [[ "$output" == *"research.md"* ]]
  run rw .tasks/demo/rd.md;                              [ "$status" -eq 2 ]
}

@test "an agent writes its report only in its own task's report folders" {
  run aw quorum:code-reviewer .tasks/demo/review/round-1/logic.md;              [ "$status" -eq 0 ]
  run aw quorum:code-reviewer .tasks/other/review/round-1/logic.md;             [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]; [[ "$output" == *"quorum:code-reviewer"* ]]
  [[ "$output" == *".tasks/other/review/round-1/logic.md"* ]]; [[ "$output" == *"own task here: demo"* ]]
  # The refusal names where its report may go: its own task's folders.
  [[ "$output" == *"It may write under: .tasks/demo/review/, .tasks/demo/plan-review/, .tasks/demo/run-*/"* ]]
  run aw quorum:blind-user .tasks/other/blind/blind-1.md;                       [ "$status" -eq 2 ]
  [[ "$output" == *"It may write under: .tasks/demo/blind/blind-<n>.md, .tasks/demo/blind/early-<n>.md."* ]]
  run aw quorum:pattern-auditor .tasks/demo/plan-review/round-1/patterns.md;    [ "$status" -eq 0 ]
  run aw quorum:pattern-auditor .tasks/demo/plan.md;                            [ "$status" -eq 2 ]
  run aw quorum:docs-auditor .tasks/demo/review/round-2/docs.md;                [ "$status" -eq 0 ]
  run aw quorum:docs-auditor app/README.md;                                     [ "$status" -eq 2 ]
  run aw quorum:verifier-voter .tasks/demo/run-1/survivors.md;                  [ "$status" -eq 0 ]
  run aw quorum:verifier-voter .tasks/other/run-1/survivors.md;                 [ "$status" -eq 2 ]
  run aw quorum:security-reviewer .tasks/demo/blind/security-1.md;              [ "$status" -eq 0 ]
  run aw quorum:security-reviewer .tasks/demo/blind/triage-1.md;                [ "$status" -eq 2 ]
  run aw quorum:a11y-auditor .tasks/demo/review/round-1/a11y.md;                [ "$status" -eq 0 ]
  run aw quorum:a11y-auditor .tasks/demo/blind/a11y-1.md;                       [ "$status" -eq 2 ]
  run aw quorum:a11y-tester .tasks/demo/blind/a11y-1.md;                        [ "$status" -eq 0 ]
  run aw quorum:a11y-tester .tasks/demo/blind/security-1.md;                    [ "$status" -eq 2 ]
  run aw quorum:spec-reviewer .tasks/demo/spec-review/feasibility.md;           [ "$status" -eq 0 ]
  run aw quorum:spec-reviewer .tasks/demo/spec-review/round-1/feasibility.md;   [ "$status" -eq 2 ]
  run aw quorum:prover .tasks/demo/proof-build.md;                              [ "$status" -eq 0 ]
  run aw quorum:prover .tasks/other/proof-build.md;                             [ "$status" -eq 2 ]
  run aw quorum:blind-user .tasks/demo/blind/blind-1.md;                        [ "$status" -eq 0 ]
  run aw quorum:blind-user .tasks/demo/blind/blind-x.md;                        [ "$status" -eq 2 ]
  run aw quorum:friction-triager .tasks/demo/blind/triage-1.md;                 [ "$status" -eq 0 ]
  run aw quorum:friction-triager .tasks/demo/blind/blind-1.md;                  [ "$status" -eq 2 ]
  run aw quorum:planner .tasks/demo/plan.md;                                    [ "$status" -eq 0 ]
  run aw quorum:planner .tasks/other/plan.md;                                   [ "$status" -eq 2 ]
  run aw quorum:pr-writer .tasks/demo/pr.md;                                    [ "$status" -eq 0 ]
  run aw quorum:pr-writer .tasks/demo/pr-body.md;                               [ "$status" -eq 2 ]
  run aw quorum:source-verifier .tasks/demo/research/verify.md;                 [ "$status" -eq 0 ]
  run aw quorum:source-verifier .tasks/research-graphql/research/verify.md;     [ "$status" -eq 0 ]
  run aw quorum:source-verifier .tasks/demo/research/1-repo.md;                 [ "$status" -eq 2 ]
  # The path rule: never rd.md in any letter case, never a .. segment.
  run aw quorum:planner .tasks/demo/rd.md;                                      [ "$status" -eq 2 ]
  run aw quorum:planner .tasks/demo/RD.md;                                      [ "$status" -eq 2 ]
  run aw quorum:code-reviewer .tasks/demo/review/RD.md;                         [ "$status" -eq 2 ]
  run aw quorum:code-reviewer .tasks/demo/review/../../other/review/x.md;       [ "$status" -eq 2 ]
  # Outside every root, even with a .tasks/<own>/ inside it; another task's folder by an absolute path.
  run aw quorum:code-reviewer "$BATS_TEST_TMPDIR/elsewhere/.tasks/demo/review/round-1/logic.md";  [ "$status" -eq 2 ]
  run aw quorum:code-reviewer 'C:\Users\me\other\.tasks\demo\review\x.md';                        [ "$status" -eq 2 ]
  run aw quorum:code-reviewer "$WORK/.tasks/other/review/round-1/logic.md";                       [ "$status" -eq 2 ]
  # On Windows, the Write tool hands the hook an absolute path with backslashes.
  run aw quorum:code-reviewer "${WORK//\//\\}\\.tasks\\demo\\review\\round-1\\logic.md";          [ "$status" -eq 0 ]
  # A slug with a dot is matched as a whole segment.
  "$BIN/quorum-state" --task a.b init LOW BUILDING
  "$BIN/quorum-active-task" --set a.b
  run aw quorum:code-reviewer .tasks/a.b/review/x.md;                           [ "$status" -eq 0 ]
  run aw quorum:code-reviewer .tasks/a.bc/review/x.md;                          [ "$status" -eq 2 ]
  # With no task, nothing is its own.
  "$BIN/quorum-active-task" --clear
  run aw quorum:code-reviewer .tasks/demo/review/round-1/logic.md;              [ "$status" -eq 2 ]
  [[ "$output" == *"no task of its own resolves here"* ]]; [[ "$output" == *"under: .tasks/<task>/review/"* ]]
}

@test "a Write outside every report folder is blocked before any lookup" {
  git_shim "$BATS_TEST_TMPDIR/shim"
  export PATH="$BATS_TEST_TMPDIR/shim:$PATH" QUORUM_GIT_CANDIDATES="$BATS_TEST_TMPDIR/shim/git"
  unset QUORUM_GIT_USE QUORUM_GIT_PROBE QUORUM_REAL_GIT
  export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  : > "$GIT_LOG"
  run aw quorum:code-reviewer app/x.py;                    [ "$status" -eq 2 ]
  run aw quorum:code-reviewer .tasks/demo/notes.md;        [ "$status" -eq 2 ]
  [[ "$output" == *"outside every report folder of quorum:code-reviewer"* ]]
  # Before any lookup no task resolves, so the refusal names the folders' shapes.
  [[ "$output" == *"It may write under: .tasks/<task>/review/, "*".tasks/map-<map>/tasks-review/."* ]]
  # A Write with no file_path says so, instead of naming an empty path.
  run "$HOOKS/protect-checks.sh" <<<'{"tool_name":"Write","agent_type":"quorum:prover","tool_input":{}}'
  [ "$status" -eq 2 ]; [[ "$output" != *" not ."* ]]
  [[ "$output" == *"report folders, but this Write gave no file_path."* ]]; [[ "$output" == *"file_path set to"* ]]
  run aw quorum:researcher '';                             [ "$status" -eq 2 ]
  [[ "$output" == *"research.md, but this Write gave no file_path."* ]]
  [ ! -s "$GIT_LOG" ]
  run aw quorum:code-reviewer .tasks/demo/review/round-1/x.md;  [ "$status" -eq 0 ]
  [ -s "$GIT_LOG" ]
}

@test "a map agent writes only under its own map, and a task row never opens through the map" {
  mkdir -p .tasks/.map-sessions
  printf 'm1\n' > .tasks/.map-sessions/s1
  run aw quorum:pattern-auditor .tasks/map-m1/tasks-review/round-1/patterns.md s1;  [ "$status" -eq 0 ]
  run aw quorum:spec-reviewer .tasks/map-m1/review/01-feasibility.md s1;            [ "$status" -eq 0 ]
  run aw quorum:pattern-auditor .tasks/map-m2/tasks-review/round-1/patterns.md s1;  [ "$status" -eq 2 ]
  run aw quorum:pattern-auditor .tasks/map-m1/tasks-review/round-1/patterns.md s2;  [ "$status" -eq 2 ]
  # code-reviewer's review/** row is the own task's: map-m1 is not its task, though it is its map.
  run aw quorum:code-reviewer .tasks/map-m1/review/x.md s1;                         [ "$status" -eq 2 ]
}

@test "an empty or missing root is never a report root" {
  mkdir -p app
  [ -z "$("$BIN/quorum-state" --task demo get worktree)" ]
  from_app() { (cd "$WORK/app" && aw "$@"); }
  run from_app quorum:code-reviewer .tasks/demo/review/x.md;                 [ "$status" -eq 2 ]
  run from_app quorum:code-reviewer "$WORK/app/.tasks/demo/review/x.md";     [ "$status" -eq 2 ]
  run from_app quorum:code-reviewer /.tasks/demo/review/x.md;                [ "$status" -eq 2 ]
  unset CLAUDE_PROJECT_DIR
  run from_app quorum:code-reviewer .tasks/demo/review/x.md;                 [ "$status" -eq 2 ]
  run from_app quorum:code-reviewer "$WORK/app/.tasks/demo/review/x.md";     [ "$status" -eq 2 ]
  run from_app quorum:code-reviewer /.tasks/demo/review/x.md;                [ "$status" -eq 2 ]
  export CLAUDE_PROJECT_DIR="$WORK"
  run from_app quorum:code-reviewer "$WORK/.tasks/demo/review/x.md";         [ "$status" -eq 0 ]
}

@test "a /quorum:review reviewer writes only its own review's run folders" {
  mkdir -p .tasks/review-x
  "$BIN/quorum-state" --task review-x init MEDIUM REVIEWING
  "$BIN/quorum-state" --task review-x set kind review
  "$BIN/quorum-state" --task review-x set session s1
  run aw quorum:code-reviewer .tasks/review-x/run-1/logic.md s1;  [ "$status" -eq 0 ]
  run aw quorum:code-reviewer .tasks/review-x/run-1/logic.md s2;  [ "$status" -eq 2 ]
  "$BIN/quorum-state" --task review-x set status REVIEWED
  run aw quorum:code-reviewer .tasks/review-x/run-1/logic.md s1;  [ "$status" -eq 2 ]
}

@test "a report Write into the task's worktree is judged the same through either path, from either tree" {
  # The fixture of tests/hooks/worktrees.bats: demo in its own worktree, linked from the main tree's .tasks/.
  cleanup_repo; make_repo
  echo ".tasks/" > .gitignore
  git add -A && git -c user.name=t -c user.email=t@example.com commit -qm bootstrap
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-state" --task other init LOW PLANNING
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  "$BIN/quorum-active-task" --set demo
  MAIN=$(pwd -P)
  WT="$MAIN/.claude/worktrees/demo"
  export CLAUDE_PROJECT_DIR=$MAIN
  from() { local d=$1; shift; (cd "$d" && aw "$@"); }
  run from "$WT" quorum:code-reviewer "$MAIN/.tasks/demo/review/round-1/logic.md";    [ "$status" -eq 0 ]
  run from "$WT" quorum:code-reviewer "$WT/.tasks/demo/review/round-1/logic.md";      [ "$status" -eq 0 ]
  run from "$MAIN" quorum:code-reviewer "$WT/.tasks/demo/review/round-1/logic.md";    [ "$status" -eq 0 ]
  run from "$MAIN" quorum:code-reviewer "$MAIN/.tasks/demo/review/round-1/logic.md";  [ "$status" -eq 0 ]
  run from "$WT" quorum:code-reviewer "$WT/.tasks/other/review/x.md";                 [ "$status" -eq 2 ]
  run from "$MAIN" quorum:code-reviewer "$WT/.tasks/other/review/x.md";               [ "$status" -eq 2 ]
}

@test "report paths with a drive letter match either form of the root" {
  d="$BATS_TEST_TMPDIR/w"
  mkdir -p "$d"
  # The drive form exists only where the shell has one (Git Bash's pwd -W); elsewhere this can't be tested.
  win=$(cd "$d" && pwd -W 2>/dev/null) || win=''
  case "$win" in [A-Za-z]:/*) ;; *) skip "no drive-letter form of a folder on this system" ;; esac
  posix="/$(printf '%s' "${win%%:*}" | tr '[:upper:]' '[:lower:]')${win#?:}"
  [ -d "$posix" ] || skip "no /<drive>/ form of $win on this system"
  # shellcheck source=hooks/task-context.sh
  . "$HOOKS/task-context.sh"
  # shellcheck source=hooks/report-scope.sh
  . "$HOOKS/report-scope.sh"
  lower="$(printf '%s' "${win%%:*}" | tr '[:upper:]' '[:lower:]'):${win#?:}"
  for TASK_ROOT in "$win" "$posix"; do
    run report_rel "${win//\//\\}\\.tasks\\demo\\x.md";    [ "$status" -eq 0 ]; [ "$output" = .tasks/demo/x.md ]
    run report_rel "$lower/.tasks/demo/x.md";              [ "$status" -eq 0 ]; [ "$output" = .tasks/demo/x.md ]
    run report_rel "$posix/.tasks/demo/x.md";              [ "$status" -eq 0 ]; [ "$output" = .tasks/demo/x.md ]
  done
}

@test "report_inside counts the filesystem root as holding every other folder, as quorum-active-task does" {
  # shellcheck source=hooks/task-context.sh
  . "$HOOKS/task-context.sh"
  # shellcheck source=hooks/report-scope.sh
  . "$HOOKS/report-scope.sh"
  run report_inside /x/y /;          [ "$status" -eq 0 ]
  run report_inside "$WORK" / phys;  [ "$status" -eq 0 ]
  # A B that is / only once resolved (a symlink to /) holds every folder too, in the physical pass.
  run report_inside "$WORK" /. phys; [ "$status" -eq 0 ]
  run report_inside / /;             [ "$status" -eq 1 ]
  run report_inside /x/y "";         [ "$status" -eq 1 ]
  run report_inside "" /;            [ "$status" -eq 1 ]
  # A sibling that shares the folder's name as a prefix is not inside it.
  run report_inside /ax /a;          [ "$status" -eq 1 ]
  run report_inside /a/x /a;         [ "$status" -eq 0 ]
  # A project folder of / holds the task's main tree, so report_project drops it, as the helper takes the repo.
  CLAUDE_PROJECT_DIR=/ TASK_MAIN=$WORK report_project
  [ -z "$REPORT_PROJECT" ]
}

@test "an allowed report Write still meets the pattern rules; other plugins' agents are unaffected" {
  "$BIN/quorum-learned-rule" pattern add ".tasks/demo/review/*" "DO NOT SHIP" "Reports never say DO NOT SHIP." >/dev/null
  run aw quorum:code-reviewer .tasks/demo/review/logic.md s1 "DO NOT SHIP";  [ "$status" -eq 2 ]
  [[ "$output" == *"Reports never say DO NOT SHIP."* ]]
  run aw quorum:code-reviewer .tasks/demo/review/logic.md s1 "all clear";    [ "$status" -eq 0 ]
  run aw code-reviewer app/x.py;                                             [ "$status" -eq 0 ]
}

# ac TOOL AGENT ARG: AGENT's Edit or NotebookEdit of the path ARG, or its Bash call of the command ARG.
ac() {
  local key=file_path
  case "$1" in NotebookEdit) key=notebook_path ;; Bash) key=command ;; esac
  MSYS2_ARG_CONV_EXCL='*' jq -n --arg t "$1" --arg a "$2" --arg k "$key" --arg v "$3" \
    '{hook_event_name: "PreToolUse", tool_name: $t, agent_type: $a, session_id: "s1", tool_input: {($k): $v}}' |
    "$HOOKS/protect-checks.sh"
}

@test "run notes: the main session writes a task's notes.md while it builds" {
  run edit .tasks/demo/notes.md Write;                  [ "$status" -eq 0 ]
  run edit .tasks/demo/notes.md;                        [ "$status" -eq 0 ]
  run bash_cmd 'echo hi >> .tasks/demo/notes.md';       [ "$status" -eq 0 ]
}

@test "run notes: a subagent can't Write, Edit, NotebookEdit or append to a task's notes.md" {
  msg="only the run's main session writes .tasks/<slug>/notes.md"
  run aw quorum:builder .tasks/demo/notes.md;                          [ "$status" -eq 2 ]; [[ "$output" == *"$msg"* ]]
  [[ "$output" == *"quorum:builder can't change .tasks/demo/notes.md."* ]]
  run ac Edit quorum:builder .tasks/demo/notes.md;                     [ "$status" -eq 2 ]; [[ "$output" == *"$msg"* ]]
  run ac NotebookEdit quorum:builder .tasks/demo/notes.md;             [ "$status" -eq 2 ]; [[ "$output" == *"$msg"* ]]
  run ac Bash quorum:builder 'echo hi >> .tasks/demo/notes.md';        [ "$status" -eq 2 ]; [[ "$output" == *"$msg"* ]]
  run aw general-purpose .tasks/demo/notes.md;                         [ "$status" -eq 2 ]; [[ "$output" == *"$msg"* ]]
}

@test "run notes: a subagent is blocked at PLANNING and with no task active" {
  "$BIN/quorum-state" --task demo set status PLANNING
  run aw quorum:builder .tasks/demo/notes.md;  [ "$status" -eq 2 ]; [[ "$output" == *"only the run's main session"* ]]
  "$BIN/quorum-active-task" --clear
  run aw quorum:builder .tasks/demo/notes.md;  [ "$status" -eq 2 ]; [[ "$output" == *"only the run's main session"* ]]
}

@test "run notes: every spelling of a path to a task's notes.md is blocked like the plain one" {
  for p in '.tasks\demo\notes.md' "${WORK//\//\\}\\.tasks\\demo\\notes.md" "$WORK/.tasks/other/notes.md" \
    .tasks/demo/plan-review/../notes.md .tasks/demo/./notes.md .tasks//demo/notes.md .tasks/demo/NOTES.md; do
    run aw quorum:builder "$p"
    [ "$status" -eq 2 ] || { echo "not blocked: $p"; false; }
    [[ "$output" == *"only the run's main session"* ]]
  done
  run ac Bash quorum:builder 'cd .tasks/demo && echo hi >> notes.md';  [ "$status" -eq 2 ]
  [[ "$output" == *"only the run's main session"* ]]
}

@test "run notes: a Bash call is blocked when any of its write targets is a task's notes.md" {
  run ac Bash quorum:builder 'echo x | tee log.txt .tasks/demo/notes.md'
  [ "$status" -eq 2 ]; [[ "$output" == *"only the run's main session"* ]]
}

@test "run notes: a copy or move of a notes.md into a task folder's top level is blocked" {
  for c in 'cp /tmp/notes.md .tasks/demo/' 'cp /tmp/notes.md .tasks/demo' 'mv x/NOTES.md .tasks/demo/.' \
    'install -m 644 /tmp/notes.md .tasks/demo/' 'cd .tasks && cp /tmp/notes.md demo' \
    "cp 'C:\\Users\\me\\notes.md' .tasks/demo/" "cp /tmp/notes.md '.tasks\\other\\'" \
    "cp /tmp/notes.md \"$WORK/.tasks/demo\""; do
    run ac Bash quorum:builder "$c"
    [ "$status" -eq 2 ] || { echo "not blocked: $c"; false; }
    [[ "$output" == *"only the run's main session"* ]]
  done
  run ac Bash quorum:builder 'cp /tmp/log.txt .tasks/demo/';                [ "$status" -eq 0 ]
  run ac Bash quorum:builder 'cp /tmp/notes.md .tasks/demo/plan-review/';   [ "$status" -eq 0 ]
}

@test "run notes: a notes.md below a task folder's top level is not this rule's" {
  run aw quorum:builder .tasks/demo/plan-review/round-1/notes.md
  [ "$status" -eq 0 ]; [[ "$output" != *"only the run"* ]]
}

@test "quorum-state with --root can't push unlocked either" {
  run bash_cmd "quorum-state --task demo --root \"$WORK\" push unlocked x";                              [ "$status" -eq 2 ]
  run bash_cmd 'quorum-state --task $(cat .tasks/.active) push unlocked .claude/hooks/verify-completion.sh'; [ "$status" -eq 2 ]
  run bash_cmd 'quorum-state --task `cat .tasks/.active` set unlocked x';                                [ "$status" -eq 2 ]
  run bash_cmd '"$BIN"/quorum-state --task demo --root $(quorum-active-task --root) clear unlocked';      [ "$status" -eq 2 ]
  run bash_cmd 'quorum-state --task demo --root /tmp/a\ b push unlocked .claude/hooks/verify-completion.sh'; [ "$status" -eq 2 ]
  run bash_cmd 'bash -c "quorum-state --task demo --root /tmp/a\ b push unlocked x"';                    [ "$status" -eq 2 ]
  run bash_cmd $'quorum-state --task demo \\\npush unlocked x';                                          [ "$status" -eq 2 ]
  run bash_cmd $'quorum-state --task $(cat .tasks/.active) \\\n--root /w clear unlocked';                [ "$status" -eq 2 ]
  run bash_cmd 'bash "$BIN"/quorum-state --task demo --root $(quorum-active-task --root) push unlocked x'; [ "$status" -eq 2 ]
  run bash_cmd 'sh quorum-state --task $(cat .tasks/.active) set unlocked x';                            [ "$status" -eq 2 ]
  run bash_cmd 'exec quorum-state --task demo --root $(pwd) clear unlocked';                             [ "$status" -eq 2 ]
  run bash_cmd 'quorum-st\ate --task $(cat .tasks/.active) push unlocked x';                             [ "$status" -eq 2 ]
  [[ "$output" == *"only the user unlocks a protected check file."* ]]
}

@test "the unlock check leaves other quorum-state calls alone" {
  run bash_cmd 'quorum-state --task demo log set unlocked files later';  [ "$status" -eq 0 ]
  run bash_cmd 'quorum-state --task $(cat .tasks/.active) get unlocked'; [ "$status" -eq 0 ]
  run bash_cmd 'git commit -m "quorum-state: set unlocked"';             [ "$status" -eq 0 ]
  run bash_cmd $'quorum-state --task demo \\\nget unlocked';             [ "$status" -eq 0 ]
  run bash_cmd 'exec quorum-state --task demo log set unlocked x';       [ "$status" -eq 0 ]
  run bash_cmd 'bash -n scripts/x.sh';                                   [ "$status" -eq 0 ]
  run bash_cmd 'echo a\ b push unlocked';                                [ "$status" -eq 0 ]
}

@test "a root with a space and quotes still blocks an edit to the check script" {
  # NTFS holds no " in a name: on Windows the root holds the space and the ' alone.
  if on_windows; then R="$BATS_TEST_TMPDIR/a b'c"; else R="$BATS_TEST_TMPDIR/a b'c\"d"; fi
  mkdir -p "$R"; cd "$R"
  git init -q -b main
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
  export CLAUDE_PROJECT_DIR="$R"
  mkdir -p .claude/hooks
  echo 'exit 0' > .claude/hooks/verify-completion.sh
  echo '{"protected_paths": "app/locked.py"}' > .claude/quorum.json
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-active-task" --set demo
  run edit app/locked.py;                           [ "$status" -eq 2 ]
  run edit .claude/hooks/verify-completion.sh;      [ "$status" -eq 2 ]
  [[ "$output" == *"Task 'demo' is BUILDING"* ]]
  run edit "$R/.claude/hooks/verify-completion.sh"; [ "$status" -eq 2 ]
  run edit app/x.py;                                [ "$status" -eq 0 ]
}

@test "when quorum-active-task --all fails, the separate modes still block an edit to the check script" {
  T="$BATS_TEST_TMPDIR/plugin"
  mkdir -p "$T/hooks" "$T/bin"
  for f in "$HOOKS"/*; do ln -s "$f" "$T/hooks/${f##*/}"; done
  ln -s "$REPO_ROOT/libexec" "$T/libexec"
  for f in "$BIN"/*; do [ "${f##*/}" = quorum-active-task ] || ln -s "$f" "$T/bin/${f##*/}"; done
  export ALL_LOG="$BATS_TEST_TMPDIR/all.log"
  printf '#!/usr/bin/env bash\nprintf "%%s\\n" "${1:-default}" >> "$ALL_LOG"\n[ "${1:-}" != --all ] || exit 1\nexec "%s/bin/quorum-active-task" "$@"\n' "$REPO_ROOT" > "$T/bin/quorum-active-task"
  chmod +x "$T/bin/quorum-active-task"
  run bash -c 'jq -n --arg p "$1" '\''{tool_name: "Edit", tool_input: {file_path: $p}}'\'' | "$2/hooks/protect-checks.sh"' _ .claude/hooks/verify-completion.sh "$T"
  [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]
  grep -qx -- --all "$ALL_LOG"
}

@test "a broken quorum.json still protects the check script" {
  printf '{\n' > .claude/quorum.json
  "$BIN/quorum-state" --task demo set base_sha 0123456789abcdef0123456789abcdef01234567
  run edit .claude/hooks/verify-completion.sh;  [ "$status" -eq 2 ]
  run edit pytest.ini;                          [ "$status" -eq 2 ]
  run edit .tasks/demo/eval.md;                 [ "$status" -eq 2 ]
  run env CLAUDE_PLUGIN_OPTION_PROTECTED_PATHS="*.cfg" \
    bash -c 'jq -n "{tool_name: \"Edit\", tool_input: {file_path: \"lint.cfg\"}}" | "$1/protect-checks.sh"' _ "$HOOKS"
  [ "$status" -eq 2 ]
}

@test "session: hook protect-checks: the stdin session_id selects the session's pointer" {
  "$BIN/quorum-state" --task idle init MEDIUM PLANNING
  "$BIN/quorum-active-task" --set idle
  mkdir -p .tasks/.active-sessions
  printf 'demo\n' > .tasks/.active-sessions/s1
  run bash -c 'jq -n "{hook_event_name: \"PreToolUse\", tool_name: \"Edit\", session_id: \"s1\",
    tool_input: {file_path: \".claude/hooks/verify-completion.sh\"}}" | "$1/protect-checks.sh"' _ "$HOOKS"
  [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]
}

# A session opened on a non-git folder above the repo: CLAUDE_PROJECT_DIR is that folder ($PARENT, from nest_repo),
# the hook runs from it, and the input names session s1 and the repo as its cwd.
# above TOOL AGENT PATH [CWD]: that session's AGENT sends TOOL on PATH, with the input's cwd CWD (default the repo).
# PROJECT, when set, takes the place of $PARENT, so the same input can be sent with the repo as the project folder.
above() {
  local project=${PROJECT:-$PARENT}
  jq -n --arg t "$1" --arg a "$2" --arg p "$3" --arg c "${4:-$WORK}" \
    '{hook_event_name: "PreToolUse", tool_name: $t, agent_type: $a, session_id: "s1", cwd: $c,
      tool_input: {file_path: $p, content: "x", old_string: "x", new_string: "y"}}' \
    | (cd "$project" && CLAUDE_PROJECT_DIR="$project" "$HOOKS/protect-checks.sh")
}

@test "a project folder above the repo: report Write, eval.md and verify-completion.sh" {
  "$BIN/quorum-state" --task demo set base_sha "$(git rev-parse HEAD)"
  nest_repo
  mkdir -p .tasks/.active-sessions; printf 'demo\n' > .tasks/.active-sessions/s1
  run above Write quorum:code-reviewer "$WORK/.tasks/demo/review/x.md";       [ "$status" -eq 0 ]
  run above Edit quorum:builder "$WORK/.tasks/demo/eval.md";                  [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]
  run above Edit quorum:builder "$WORK/.claude/hooks/verify-completion.sh";   [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]
}

@test "a project folder above the repo is no report root and holds no protected file" {
  "$BIN/quorum-state" --task demo set base_sha "$(git rev-parse HEAD)"
  nest_repo
  mkdir -p .tasks/.active-sessions; printf 'demo\n' > .tasks/.active-sessions/s1
  # Under Git Bash a /tmp path reaches jq.exe as C:/…, while CLAUDE_PROJECT_DIR keeps /tmp: send the folder in the
  # drive spelling Claude Code gives both in, so the paths name it as the project folder does. Elsewhere pwd -W fails.
  up=$(cd "$PARENT" && pwd -W 2>/dev/null) || up=$PARENT
  PROJECT=$up run above Write quorum:code-reviewer "$up/.tasks/demo/review/x.md";     [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]
  PROJECT=$WORK run above Write quorum:code-reviewer "$up/.tasks/demo/review/x.md";   [ "$status" -eq 2 ]
  PROJECT=$up run above Edit quorum:builder "$up/.claude/hooks/verify-completion.sh"; [ "$status" -eq 0 ]
  PROJECT=$WORK run above Edit quorum:builder "$up/.claude/hooks/verify-completion.sh"; [ "$status" -eq 0 ]
}

@test "a project folder above the repo, from the task's worktree: the main tree's eval.md stays protected" {
  nest_repo
  # The fixture of "a report Write into the task's worktree…": demo in its own worktree, which records base_sha.
  echo ".tasks/" > .gitignore
  git add -A && git -c user.name=t -c user.email=t@example.com commit -qm bootstrap
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  mkdir -p .tasks/.active-sessions; printf 'demo\n' > .tasks/.active-sessions/s1
  WT="$WORK/.claude/worktrees/demo"
  main=$(git_root "$WORK")
  # As Claude Code sets it in a hook: from the worktree, task_session looks for the pointer under the worktree's
  # .tasks/, while it lives in the main tree's, so the input's id alone would never reach the helper.
  export CLAUDE_CODE_SESSION_ID=s1
  run above Edit quorum:builder "$main/.tasks/demo/eval.md" "$WT";                    [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]
  # The repo as the project folder, in the drive spelling Claude Code gives under Git Bash (see the test above).
  # $PARENT keeps /tmp there, so the run above compares the folders by their physical paths.
  repo=$(cd "$WORK" && pwd -W 2>/dev/null) || repo=$WORK
  PROJECT=$repo run above Edit quorum:builder "$main/.tasks/demo/eval.md" "$WT";      [ "$status" -eq 2 ]
}
