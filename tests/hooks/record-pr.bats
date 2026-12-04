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

# pr_as_s1 CWD: record-pr for session s1's `gh pr create` that ran in CWD, which may be relative to $WORK.
pr_as_s1() {
  jq -n --arg c "$1" '{hook_event_name: "PostToolUse", tool_name: "Bash", session_id: "s1", cwd: $c,
    tool_input: {command: "gh pr create --fill"}, tool_response: {stdout: "https://github.com/acme/app/pull/42"}}' \
    | "$HOOKS/record-pr.sh"
}
# two_tasks DIR: tasks a and b in DIR's .tasks/, with .tasks/.active naming a and session s1's pointer naming b.
two_tasks() {
  (cd "$1" && "$BIN/quorum-state" --task a init MEDIUM IN_REVIEW && "$BIN/quorum-state" --task b init MEDIUM IN_REVIEW \
    && "$BIN/quorum-active-task" --set a && mkdir -p .tasks/.active-sessions \
    && printf 'b\n' > .tasks/.active-sessions/s1)
}

@test "session: hook record-pr: run in a subfolder, it finds the pointer in the project's .tasks" {
  git switch -q main
  mkdir app
  two_tasks "$WORK"
  run pr_as_s1 "$WORK/app"
  [ "$status" -eq 0 ]
  [ "$("$BIN/quorum-state" --task b get pr)" = "https://github.com/acme/app/pull/42" ]
  [ -z "$("$BIN/quorum-state" --task a get pr)" ]
}

@test "session: hook record-pr: no CLAUDE_PROJECT_DIR, run in a subfolder: the pointer at the repo's top" {
  git switch -q main
  mkdir app
  two_tasks "$WORK"
  unset CLAUDE_PROJECT_DIR
  run pr_as_s1 "$WORK/app"
  [ "$status" -eq 0 ]
  [ "$("$BIN/quorum-state" --task b get pr)" = "https://github.com/acme/app/pull/42" ]
  [ -z "$("$BIN/quorum-state" --task a get pr)" ]
}

@test "session: hook record-pr: CLAUDE_PROJECT_DIR a subfolder of the repo: the pointer in its .tasks" {
  git switch -q main
  mkdir app
  export CLAUDE_PROJECT_DIR="$WORK/app"
  two_tasks "$WORK/app"
  run pr_as_s1 "$WORK/app"
  [ "$status" -eq 0 ]
  [ "$(cd app && "$BIN/quorum-state" --task b get pr)" = "https://github.com/acme/app/pull/42" ]
  [ -z "$(cd app && "$BIN/quorum-state" --task a get pr)" ]
}

@test "session: hook record-pr: CLAUDE_PROJECT_DIR a linked worktree: the pointer in the main tree's .tasks" {
  git switch -q main
  two_tasks "$WORK"
  git worktree add -q -b side "$BATS_TEST_TMPDIR/wt"
  export CLAUDE_PROJECT_DIR="$BATS_TEST_TMPDIR/wt"
  run pr_as_s1 "$WORK"
  [ "$status" -eq 0 ]
  [ "$(CLAUDE_PROJECT_DIR="$WORK" "$BIN/quorum-state" --task b get pr)" = "https://github.com/acme/app/pull/42" ]
  [ -z "$(CLAUDE_PROJECT_DIR="$WORK" "$BIN/quorum-state" --task a get pr)" ]
}

@test "session: hook record-pr: probing git before task_session, a session's run probes git once" {
  git switch -q main
  two_tasks "$WORK"
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  : > "$GIT_LOG"
  in=$(jq -n '{hook_event_name: "PostToolUse", tool_name: "Bash", session_id: "s1",
    tool_input: {command: "gh pr create --fill"}, tool_response: {stdout: "https://github.com/acme/app/pull/42"}}')
  run env -u QUORUM_GIT_USE -u QUORUM_GIT_PROBE PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" \
    bash -c 'printf "%s" "$1" | "$2/record-pr.sh"' _ "$in" "$HOOKS"
  [ "$status" -eq 0 ]
  [ "$("$BIN/quorum-state" --task b get pr)" = "https://github.com/acme/app/pull/42" ]
  [ "$(grep -c -- '--version' "$GIT_LOG")" -le 1 ]
}
