#!/usr/bin/env bats
load ../helpers

# One hook for every guard: block-source-read, the three that watch Edit, Write, NotebookEdit and Bash, and
# secret-guard. Each is tested on its own in its own file; this covers the dispatch: that each one still fires through
# it, that the first to block answers, and that the three cost one lookup of the active task, not three.
setup() {
  make_repo
  mkdir -p app .claude/hooks && echo 'print(1)' > app/report.py
  echo 'exit 0' > .claude/hooks/verify-completion.sh
  export CLAUDE_PROJECT_DIR="$WORK"
}
teardown() { cleanup_repo; }

edit() { jq -n --arg s "${3:-s1}" --arg t "${2:-Edit}" --arg p "$1" \
  '{session_id: $s, tool_name: $t, tool_input: {file_path: $p}}' | "$HOOKS/pretool-guards.sh"; }
bash_cmd() { jq -n --arg s "${2:-s1}" --arg c "$1" \
  '{session_id: $s, tool_name: "Bash", tool_input: {command: $c}}' | "$HOOKS/pretool-guards.sh"; }
building() {
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-active-task" --set demo
}

@test "hooks.json runs this one hook, and no other, for every tool a guard watches" {
  run jq -r '[.hooks.PreToolUse[] | .hooks[].command | sub(".*/hooks/"; "")] | @json' "$HOOKS/hooks.json"
  [ "$status" -eq 0 ]
  [ "$(printf '%s' "$output" | tr -d '\r')" = '["pretool-guards.sh"]' ]
  run jq -r '.hooks.PreToolUse[0].matcher' "$HOOKS/hooks.json"
  [ "$(printf '%s' "$output" | tr -d '\r')" = "Read|Grep|Glob|Bash|Edit|Write|NotebookEdit|WebSearch|WebFetch" ]
  [ -x "$HOOKS/pretool-guards.sh" ]
}

@test "block-source-read and secret-guard still block through the dispatcher" {
  pipe() { run bash -c 'printf "%s" "$2" | "$1"' _ "$HOOKS/pretool-guards.sh" "$1"; }
  pipe '{"tool_name":"Read","tool_input":{"file_path":".env"}}';               [ "$status" -eq 2 ]
  [[ "$output" == *"secret guard"* ]]
  pipe '{"tool_name":"Grep","tool_input":{"pattern":"x","path":"id_rsa"}}';    [ "$status" -eq 2 ]
  pipe '{"tool_name":"Bash","tool_input":{"command":"head -1 a.txt .env"}}';  [ "$status" -eq 2 ]
  pipe '{"tool_name":"Bash","tool_input":{"command":"wc -l < .npmrc"}}';      [ "$status" -eq 2 ]
  pipe '{"tool_name":"WebFetch","tool_input":{"url":"https://x.test/?k=AKIAABCDEFGHIJKLMNOP"}}'  # quorum: allow-secret (fake key)
  [ "$status" -eq 2 ]
  pipe '{"tool_name":"Read","tool_input":{"file_path":"app/report.py"}}';     [ "$status" -eq 0 ]
  pipe '{"tool_name":"WebSearch","tool_input":{"query":"bash pattern substitution"}}'; [ "$status" -eq 0 ]
  # The blind user, and only in blind mode
  mkdir -p .tasks && touch .tasks/.blind-mode-active
  pipe '{"tool_name":"Read","tool_input":{"file_path":"app/report.py"}}';     [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY BLIND-TEST HOOK"* ]]
}

@test "a guard reads the same call through the dispatcher as on its own" {
  # One jq reads the input for every guard (hook-input.sh): a command with quotes, newlines and $, a notebook path,
  # and a cwd that isn't the hook's own folder all reach each guard as they did when each guard ran its own jq.
  building
  mkdir -p sub
  call=$(jq -n --arg cwd "$WORK/sub" --arg root "$WORK" '{session_id: "s1", cwd: $cwd, tool_name: "Bash",
    tool_input: {command: "echo \"$HOME\" \u0027a b\u0027\nprintf x > \($root)/.claude/hooks/verify-completion.sh\n"}}')
  run bash -c 'printf "%s" "$2" | "$1"' _ "$HOOKS/pretool-guards.sh" "$call"
  [ "$status" -eq 2 ]; [[ "$output" == *"writes .claude/hooks/verify-completion.sh"* ]]
  run bash -c 'printf "%s" "$2" | "$1"' _ "$HOOKS/protect-checks.sh" "$call"
  [ "$status" -eq 2 ]; [[ "$output" == *"writes .claude/hooks/verify-completion.sh"* ]]
  nb='{"session_id":"s1","tool_name":"NotebookEdit","tool_input":{"notebook_path":".claude/hooks/verify-completion.sh"}}'
  run bash -c 'printf "%s" "$2" | "$1"' _ "$HOOKS/pretool-guards.sh" "$nb"
  [ "$status" -eq 2 ]; [[ "$output" == *"NotebookEdit .claude/hooks/verify-completion.sh"* ]]
}

@test "a tool none of the three watches, and input it can't read, pass without a lookup" {
  building
  git_shim "$BATS_TEST_TMPDIR/shim"
  export PATH="$BATS_TEST_TMPDIR/shim:$PATH" QUORUM_GIT_CANDIDATES="$BATS_TEST_TMPDIR/shim/git"
  unset QUORUM_GIT_USE QUORUM_GIT_PROBE QUORUM_REAL_GIT
  export GIT_LOG="$BATS_TEST_TMPDIR/git.log"; : > "$GIT_LOG"
  pipe() { run bash -c 'printf "%s" "$2" | "$1"' _ "$HOOKS/pretool-guards.sh" "$1"; }
  pipe '{"tool_name":"Read","tool_input":{"file_path":"app/report.py"}}'; [ "$status" -eq 0 ]
  pipe 'not json';                                                        [ "$status" -eq 0 ]
  pipe '';                                                                [ "$status" -eq 0 ]
  [ ! -s "$GIT_LOG" ]
}

@test "protect-checks still blocks a protected check file through the dispatcher" {
  building
  run edit .claude/hooks/verify-completion.sh; [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]; [[ "$output" == *"protected check file"* ]]
  run edit app/report.py;                      [ "$status" -eq 0 ]
}

@test "map-guard still blocks a build in a map session through the dispatcher" {
  "$BIN/quorum-map" --map billing init "Usage billing" >/dev/null
  "$BIN/quorum-map" enter s1 billing
  run edit app/report.py;                         [ "$status" -eq 2 ]
  [[ "$output" == *"plans and never builds"* ]]
  run edit .tasks/map-billing/map.md;             [ "$status" -eq 0 ]
  run bash_cmd 'git add -A && git commit -m wip'; [ "$status" -eq 2 ]
  run edit app/report.py Edit s2;                 [ "$status" -eq 0 ]
}

@test "run-guard still blocks the code before the build through the dispatcher" {
  "$BIN/quorum-run" enter s1
  run edit app/report.py;         [ "$status" -eq 2 ]
  [[ "$output" == *"the task's build hasn't started"* ]]
  run edit .tasks/notes.md Write; [ "$status" -eq 0 ]
  # An agent's call is never run-guard's to block.
  run bash -c 'jq -n "{session_id: \"s1\", agent_type: \"quorum:builder\", tool_name: \"Edit\",
    tool_input: {file_path: \"app/report.py\"}}" | "$1"' _ "$HOOKS/pretool-guards.sh"
  [ "$status" -eq 0 ]
}

@test "the first guard to block answers, and the ones after it don't add a second refusal" {
  # A map session editing a protected check file breaks two rules; protect-checks runs first, so it answers.
  building
  "$BIN/quorum-map" --map billing init "Usage billing" >/dev/null
  "$BIN/quorum-map" enter s1 billing
  run edit .claude/hooks/verify-completion.sh
  [ "$status" -eq 2 ]
  [[ "$output" == *"protected check file"* ]]
  [[ "$output" != *"plans and never builds"* ]]
  [ "$(printf '%s\n' "$output" | grep -c 'BLOCKED BY QUORUM')" -eq 1 ]
  # Run alone, map-guard still has its own answer for the same call.
  run bash -c 'jq -n "{session_id: \"s1\", tool_name: \"Edit\",
    tool_input: {file_path: \".claude/hooks/verify-completion.sh\"}}" | "$1"' _ "$HOOKS/map-guard.sh"
  [ "$status" -eq 2 ]; [[ "$output" == *"plans and never builds"* ]]
}

@test "the three guards look the task up once between them, not once each" {
  building
  git_shim "$BATS_TEST_TMPDIR/shim"
  export PATH="$BATS_TEST_TMPDIR/shim:$PATH" QUORUM_GIT_CANDIDATES="$BATS_TEST_TMPDIR/shim/git"
  unset QUORUM_GIT_USE QUORUM_GIT_PROBE QUORUM_REAL_GIT
  call='{"session_id":"s1","tool_name":"Edit","tool_input":{"file_path":"app/report.py"}}'

  export GIT_LOG="$BATS_TEST_TMPDIR/one.log"; : > "$GIT_LOG"
  run bash -c 'printf "%s" "$2" | "$1"' _ "$HOOKS/pretool-guards.sh" "$call"; [ "$status" -eq 0 ]
  one=$(wc -l < "$GIT_LOG" | tr -d ' ')

  export GIT_LOG="$BATS_TEST_TMPDIR/three.log"; : > "$GIT_LOG"
  for g in protect-checks.sh map-guard.sh run-guard.sh; do
    run bash -c 'printf "%s" "$2" | "$1"' _ "$HOOKS/$g" "$call"; [ "$status" -eq 0 ]
  done
  three=$(wc -l < "$GIT_LOG" | tr -d ' ')

  [ "$one" -gt 0 ]          # it did resolve the task
  [ "$three" -gt "$one" ]   # and the three apart paid for it again
  [ "$((one * 2))" -le "$three" ]
}
