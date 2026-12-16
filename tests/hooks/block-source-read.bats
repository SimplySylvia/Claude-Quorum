#!/usr/bin/env bats
load ../helpers

setup() { make_repo; mkdir -p app .tasks/demo; echo 'print(1)' > app/report.py; echo '# Readme' > README.md; export CLAUDE_PROJECT_DIR="$WORK"; }
teardown() { cleanup_repo; }

# call TOOL INPUT_JSON [AGENT]
call() {
  local agent=${3-quorum:blind-user}
  jq -n --arg t "$1" --argjson i "$2" --arg a "$agent" '{hook_event_name: "PreToolUse", tool_name: $t, tool_input: $i, agent_type: (if $a == "" then null else $a end)}' \
    | "$HOOKS/block-source-read.sh"
}
bash_cmd() { call Bash "$(jq -n --arg c "$1" '{command: $c}')" "${2-quorum:blind-user}"; }

@test "other agents and the main session are never blocked" {
  run call Read '{"file_path":"app/report.py"}' quorum:builder;  [ "$status" -eq 0 ]
  run call Read '{"file_path":"app/report.py"}' "";              [ "$status" -eq 0 ]
  run bash_cmd "cat app/report.py" "";                            [ "$status" -eq 0 ]
}

@test "Read of a source file is blocked with the blueprint's message" {
  run call Read '{"file_path":"app/report.py"}'
  [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY BLIND-TEST HOOK: You are operating as a First-Time User."* ]]
}

@test "absolute paths and ./ prefixes are normalized" {
  run call Read "{\"file_path\":\"$WORK/app/report.py\"}"; [ "$status" -eq 2 ]
  run call Read '{"file_path":"./app/report.py"}';        [ "$status" -eq 2 ]
}

@test "Windows paths with backslashes are normalized" {
  win() { jq -n --arg p "${1//\//\\}" '{file_path: $p}'; }
  run call Read "$(win "$WORK/app/data.json")";  [ "$status" -eq 2 ]
  run call Read "$(win app/data.json)";          [ "$status" -eq 2 ]
  run call Read "$(win "$WORK/README.md")";      [ "$status" -eq 0 ]
  touch .tasks/.blind-mode-active
  run call Grep "$(jq -n --arg p "${WORK//\//\\}\\.tasks\\demo" '{pattern: "x", path: $p}')" "";  [ "$status" -eq 0 ]
}
@test "blocked by extension outside the blocked folders" {
  echo x > tool.py
  run call Read '{"file_path":"tool.py"}'
  [ "$status" -eq 2 ]
}

@test "docs and data are readable" {
  run call Read '{"file_path":"README.md"}';           [ "$status" -eq 0 ]
  run call Read '{"file_path":"data/sales.json"}';     [ "$status" -eq 0 ]
}

@test "Edit and Write of source are blocked" {
  run call Edit '{"file_path":"app/report.py","old_string":"a","new_string":"b"}'; [ "$status" -eq 2 ]
  run call Write '{"file_path":"src/x.ts","content":""}';                          [ "$status" -eq 2 ]
}

@test "Grep and Glob are blocked for the blind user" {
  run call Grep '{"pattern":"def"}';                        [ "$status" -eq 2 ]
  run call Glob '{"pattern":"**/*.py"}';                    [ "$status" -eq 2 ]
}

@test "Bash: reading commands on source are blocked" {
  for c in "cat app/report.py" "sed -n 1,5p app/report.py" "head -20 app/report.py" "grep -n def app/report.py" \
           "rg main ." "grep -r def ." "find . -name '*.py'" "ls app" "less app/report.py" "awk 1 app/report.py" \
           "wc -l < app/report.py" "cd /tmp && cat $WORK/app/report.py"; do
    run bash_cmd "$c"
    [ "$status" -eq 2 ] || { echo "not blocked: $c"; false; }
  done
}

@test "Bash: inline interpreter code that opens source is blocked" {
  run bash_cmd "python3 -c \"print(open('app/report.py').read())\""
  [ "$status" -eq 2 ]
}

@test "Bash: running the app and reading its output is allowed" {
  for c in "python3 app/report.py export" "python3 app/report.py export | head -3" "python3 app/report.py summary data/sales.json" \
           "curl -s http://localhost:8000/health" "ls" "cat README.md" "make test" "python3 app/report.py export > /tmp/out.csv && cat /tmp/out.csv"; do
    run bash_cmd "$c"
    [ "$status" -eq 0 ] || { echo "wrongly blocked: $c"; false; }
  done
}

@test "the lockfile turns blind mode on for any caller" {
  run bash_cmd "cat app/report.py" ""
  [ "$status" -eq 0 ]
  touch .tasks/.blind-mode-active
  run bash_cmd "cat app/report.py" ""
  [ "$status" -eq 2 ]
}

@test "block lists come from plugin options and .claude/quorum.json" {
  mkdir -p web && echo x > web/page.html
  run call Read '{"file_path":"web/page.html"}'; [ "$status" -eq 0 ]
  CLAUDE_PLUGIN_OPTION_BLIND_BLOCK_DIRS=web run call Read '{"file_path":"web/page.html"}'; [ "$status" -eq 2 ]
  mkdir -p .claude && echo '{"blind_block_dirs":"web","blind_block_exts":"html"}' > .claude/quorum.json
  run call Read '{"file_path":"web/page.html"}'; [ "$status" -eq 2 ]
  run call Read '{"file_path":"app/report.py"}'; [ "$status" -eq 0 ]
}

@test "known gap stays documented: an interpreter given a script file is allowed" {
  # Running code is how a user runs the app, so `python3 script.py` is allowed even if the script reads source.
  printf "print(open('app/report.py').read())\n" > "$BATS_TEST_TMPDIR/quorum-peek.py"
  run bash_cmd "python3 $BATS_TEST_TMPDIR/quorum-peek.py"
  [ "$status" -eq 0 ]
}

@test "hooks.json wires every file-reading tool to this hook, through pretool-guards.sh" {
  run jq -r '.hooks.PreToolUse[] | select(.hooks[].command | endswith("/hooks/pretool-guards.sh")) | .matcher' \
    "$HOOKS/hooks.json"
  [ "$status" -eq 0 ]
  for t in Read Grep Glob Bash Edit Write NotebookEdit; do [[ "|$output|" == *"|$t|"* ]]; done
  # and the dispatcher runs this hook for each of them
  touch .tasks/.blind-mode-active
  for t in Read Edit Write NotebookEdit; do
    run bash -c 'jq -n --arg t "$2" "{tool_name: \$t, tool_input: {file_path: \"app/report.py\"}}" | "$1"' _ \
      "$HOOKS/pretool-guards.sh" "$t"
    [ "$status" -eq 2 ]; [[ "$output" == *"BLOCKED BY BLIND-TEST HOOK"* ]]
  done
  for t in Grep Glob; do
    run bash -c 'jq -n --arg t "$2" "{tool_name: \$t, tool_input: {pattern: \"x\"}}" | "$1"' _ "$HOOKS/pretool-guards.sh" "$t"
    [ "$status" -eq 2 ]; [[ "$output" == *"BLOCKED BY BLIND-TEST HOOK"* ]]
  done
  run bash -c 'jq -n "{tool_name: \"Bash\", tool_input: {command: \"cat app/report.py\"}}" | "$1"' _ \
    "$HOOKS/pretool-guards.sh"
  [ "$status" -eq 2 ]; [[ "$output" == *"BLOCKED BY BLIND-TEST HOOK"* ]]
}

@test "the blind-user agent can't read task files or the repo's review notes; README stays readable" {
  echo "# rules" > REVIEW.md; echo "# notes" > CLAUDE.md
  run call Read '{"file_path":".tasks/demo/rd.md"}';                       [ "$status" -eq 2 ]
  run bash_cmd "cat .tasks/demo/review/round-1/survivors.md";               [ "$status" -eq 2 ]
  run call Grep '{"pattern":"x","path":".tasks/demo"}';                    [ "$status" -eq 2 ]
  run bash_cmd "cat REVIEW.md";                                             [ "$status" -eq 2 ]
  run call Read '{"file_path":"CLAUDE.md"}';                               [ "$status" -eq 2 ]
  run call Read '{"file_path":"README.md"}';                               [ "$status" -eq 0 ]
}

@test "the blind-user agent can't read AGENTS.md or .claude/CLAUDE.md, in any case" {
  # Path strings only: no App/ or .Tasks/ folder, which on macOS would be app/ and .tasks/.
  for p in AGENTS.md agents.md .claude/CLAUDE.md ./AGENTS.md claude.md review.md .Tasks/demo/rd.md app/notes.txt; do
    run call Read "$(jq -n --arg p "$p" '{file_path: $p}')"
    [ "$status" -eq 2 ] || { echo "not blocked: Read $p"; false; }
  done
  run call Read "$(jq -n --arg p '.\AGENTS.md' '{file_path: $p}')";         [ "$status" -eq 2 ]
  run bash_cmd "cat AGENTS.md";                                             [ "$status" -eq 2 ]
  run call Read '{"file_path":"App/notes.txt"}';                           [ "$status" -eq 0 ]
  run call Read '{"file_path":"README.md"}';                               [ "$status" -eq 0 ]
  touch .tasks/.blind-mode-active
  run call Read '{"file_path":"AGENTS.md"}' "";                            [ "$status" -eq 0 ]
  run call Read '{"file_path":"App/notes.txt"}' "";                        [ "$status" -eq 0 ]
  run call Read '{"file_path":"app/notes.txt"}' "";                        [ "$status" -eq 2 ]
}

@test "lockfile-only blind mode still lets the orchestrator use .tasks" {
  touch .tasks/.blind-mode-active
  run call Read '{"file_path":".tasks/demo/rd.md"}' "";                    [ "$status" -eq 0 ]
  run call Grep '{"pattern":"x","path":".tasks/demo"}' "";                 [ "$status" -eq 0 ]
}

@test "session: hook block-source-read: the stdin session_id selects the session's pointer" {
  mkdir -p .tasks/a .tasks/b .tasks/.active-sessions
  touch .tasks/b/.blind-mode-active
  printf 'a\n' > .tasks/.active
  printf 'b\n' > .tasks/.active-sessions/s1
  run bash -c 'jq -n "{hook_event_name: \"PreToolUse\", tool_name: \"Read\", session_id: \"s1\",
    tool_input: {file_path: \"app/report.py\"}}" | "$1/block-source-read.sh"' _ "$HOOKS"
  [ "$status" -eq 2 ]
}

@test "the blind user may Write only its own blind report" {
  "$BIN/quorum-active-task" --set demo
  wr() { call Write "$(jq -n --arg p "$1" '{file_path: $p, content: "r"}')" "${2-quorum:blind-user}"; }
  for p in .tasks/demo/blind/blind-1.md .tasks/demo/blind/early-2.md "$WORK/.tasks/demo/blind/blind-1.md" \
           "$WORK/.tasks/demo/blind/early-2.md" '.tasks\demo\blind\blind-1.md'; do
    run wr "$p"; [ "$status" -eq 0 ] || { echo "wrongly blocked: Write $p"; false; }
  done
  for p in .tasks/other/blind/blind-1.md .tasks/demo/blind/triage-1.md .tasks/demo/blind/blind-x.md .tasks/demo/rd.md \
           .tasks/demo/blind/../blind/blind-1.md "$WORK/.tasks/other/blind/blind-1.md"; do
    run wr "$p"; [ "$status" -eq 2 ] || { echo "not blocked: Write $p"; false; }
  done
  run call Read '{"file_path":".tasks/demo/blind/blind-1.md"}';            [ "$status" -eq 2 ]
  run call Edit '{"file_path":".tasks/demo/blind/blind-1.md","old_string":"a","new_string":"b"}'; [ "$status" -eq 2 ]
  "$BIN/quorum-active-task" --clear
  run wr .tasks/demo/blind/blind-1.md;                                      [ "$status" -eq 2 ]
}

# A session opened on a non-git folder above the repo: the hook runs from that folder ($PARENT, from nest_repo), with
# CLAUDE_PROJECT_DIR set to PROJECT, and the input names session s1, agent quorum:builder and the input's cwd CWD.
# above_read PROJECT CWD PATH: that session's Read of PATH. LIMIT, when set, runs the hook under `timeout LIMIT`.
above_read() {
  jq -n --arg c "$2" --arg p "$3" \
    '{hook_event_name: "PreToolUse", tool_name: "Read", agent_type: "quorum:builder", session_id: "s1", cwd: $c,
      tool_input: {file_path: $p}}' \
    | (cd "$PARENT" && CLAUDE_PROJECT_DIR="$1" ${LIMIT:+timeout "$LIMIT"} "$HOOKS/block-source-read.sh")
}
# The task demo, blind, and this session's pointer to it, in the repo below the project folder.
blind_above() {
  nest_repo
  mkdir -p src .tasks/demo .tasks/.active-sessions
  touch .tasks/demo/.blind-mode-active
  printf 'demo\n' > .tasks/.active-sessions/s1
}

@test "a project folder above the repo: the task's blind marker blocks a source Read" {
  blind_above
  # Claude Code gives the project folder and the input's paths in one spelling: under Git Bash a /tmp path reaches
  # jq.exe as C:/…, so the folder goes in its drive spelling there. Elsewhere pwd -W fails.
  up=$(cd "$PARENT" && pwd -W 2>/dev/null) || up=$PARENT
  run above_read "$up" "$WORK" "$WORK/src/a.ts";        [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY BLIND-TEST HOOK"* ]]
  run above_read "$up" "$WORK/src" "$WORK/src/a.ts";    [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY BLIND-TEST HOOK"* ]]
}

@test "a backslash cwd under a project folder above the repo still finds the marker (Git Bash only)" {
  on_windows || skip "a backslash path is a Windows spelling"
  blind_above
  # As Claude Code gives them on Windows: the project folder and the cwd with backslashes. Without the walk's own
  # stop a path it can't climb would spin, which timeout turns into 124.
  LIMIT=10 run above_read "$(cygpath -w "$PARENT")" "$(cygpath -w "$WORK/src")" "$WORK/src/a.ts"
  [ "$status" -eq 2 ]
}

@test "with no marker, the hook starts no git" {
  mkdir -p src
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"; : > "$GIT_LOG"
  # The cwd lies inside the project folder, so the walk takes a step: under Git Bash a /tmp path reaches jq.exe as
  # C:/…, so the folder goes in its drive spelling there, as Claude Code gives it. Elsewhere pwd -W fails.
  repo=$(cd "$WORK" && pwd -W 2>/dev/null) || repo=$WORK
  run bash -c 'jq -n --arg c "$1/src" "{hook_event_name: \"PreToolUse\", tool_name: \"Read\", agent_type: \"quorum:builder\",
    cwd: \$c, tool_input: {file_path: \"src/a.ts\"}}" |
    env PATH="$2:$PATH" QUORUM_GIT_CANDIDATES="$2/git" CLAUDE_PROJECT_DIR="$1" "$3/block-source-read.sh"' \
    _ "$repo" "$SHIM" "$HOOKS"
  [ "$status" -eq 0 ]
  [ ! -s "$GIT_LOG" ]
}

@test "a marker in a sibling folder that shares the repo's name as a prefix starts no git" {
  # <repo>x is not inside <repo>: the walk from its cwd must not reach its marker.
  SIB="${WORK}x"; mkdir -p "$SIB/src" "$SIB/.tasks/demo"; touch "$SIB/.tasks/demo/.blind-mode-active"
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"; : > "$GIT_LOG"
  repo=$(cd "$WORK" && pwd -W 2>/dev/null) || repo=$WORK
  sib=$(cd "$SIB" && pwd -W 2>/dev/null) || sib=$SIB
  run bash -c 'jq -n --arg c "$2/src" "{hook_event_name: \"PreToolUse\", tool_name: \"Read\", agent_type: \"quorum:builder\",
    cwd: \$c, tool_input: {file_path: \"src/a.ts\"}}" |
    env PATH="$3:$PATH" QUORUM_GIT_CANDIDATES="$3/git" CLAUDE_PROJECT_DIR="$1" "$4/block-source-read.sh"' \
    _ "$repo" "$sib" "$SHIM" "$HOOKS"
  rm -rf "$SIB"
  [ "$status" -eq 0 ]
  [ ! -s "$GIT_LOG" ]
}
