#!/usr/bin/env bats
load ../helpers

setup() {
  make_repo
  export CLAUDE_PROJECT_DIR="$WORK"
  git switch -q -c feat/demo
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
}
teardown() { cleanup_repo; }

# ran COMMAND STDOUT: the PostToolUse input for a Bash call that printed STDOUT.
ran() {
  jq -n --arg c "$1" --arg o "$2" '{hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: {command: $c}, tool_response: {stdout: $o, stderr: ""}}' \
    | "$HOOKS/record-pr.sh"
}

@test "gh pr create's URL is recorded as the task's pr" {
  run ran 'gh pr create --title "Export" --body-file .tasks/demo/pr-body.md' $'Creating pull request for feat/demo into main\n\nhttps://github.com/acme/app/pull/42\n'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  run "$BIN/quorum-state" --task demo get pr
  [ "$output" = "https://github.com/acme/app/pull/42" ]
}

@test "other commands, and output with no PR URL, record nothing" {
  run ran 'gh pr view 42' 'https://github.com/acme/app/pull/42'; [ "$status" -eq 0 ]
  run ran 'echo gh-pr-create' 'https://github.com/acme/app/pull/42'; [ "$status" -eq 0 ]
  run ran 'gh pr create --fill' 'pull request create failed: GraphQL: No commits between main and feat/demo'; [ "$status" -eq 0 ]
  run "$BIN/quorum-state" --task demo get pr
  [ -z "$output" ]
}

@test "with no active task, or input that isn't JSON, it exits 0 quietly" {
  git switch -q main
  run ran 'gh pr create --fill' 'https://github.com/acme/app/pull/42'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  run bash -c "echo 'not json' | '$HOOKS/record-pr.sh'"
  [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "hooks.json runs it after Bash calls" {
  run jq -r '.hooks.PostToolUse[] | select(.matcher == "Bash") | .hooks[].command' "$HOOKS/hooks.json"
  [[ "$output" == *"/hooks/record-pr.sh" ]]
}

@test "record-pr probes git once for its children" {
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  : > "$GIT_LOG"
  in=$(jq -n --arg c 'gh pr create --fill' --arg o 'https://github.com/acme/app/pull/7' '{hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: {command: $c}, tool_response: {stdout: $o, stderr: ""}}')
  run env -u QUORUM_GIT_USE -u QUORUM_GIT_PROBE PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" bash -c 'printf "%s" "$1" | "$2/record-pr.sh"' _ "$in" "$HOOKS"
  [ "$status" -eq 0 ]
  [ "$("$BIN/quorum-state" --task demo get pr)" = "https://github.com/acme/app/pull/7" ]
  [ "$(grep -c -- '--version' "$GIT_LOG")" -le 1 ]
}

@test "session: hook record-pr: the stdin session_id selects the session's pointer" {
  git switch -q main
  "$BIN/quorum-state" --task a init MEDIUM IN_REVIEW
  "$BIN/quorum-state" --task b init MEDIUM IN_REVIEW
  "$BIN/quorum-active-task" --set a
  mkdir -p .tasks/.active-sessions
  printf 'b\n' > .tasks/.active-sessions/s1
  run bash -c 'jq -n "{hook_event_name: \"PostToolUse\", tool_name: \"Bash\", session_id: \"s1\",
    tool_input: {command: \"gh pr create --fill\"}, tool_response: {stdout: \"https://github.com/acme/app/pull/42\"}}" \
    | "$1/record-pr.sh"' _ "$HOOKS"
  [ "$status" -eq 0 ]
  [ "$("$BIN/quorum-state" --task b get pr)" = "https://github.com/acme/app/pull/42" ]
  [ -z "$("$BIN/quorum-state" --task a get pr)" ]
}
