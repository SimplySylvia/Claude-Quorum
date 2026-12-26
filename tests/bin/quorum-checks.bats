#!/usr/bin/env bats
load ../helpers

# quorum-checks runs verify-completion.sh at a scope and writes the Stop hook's stamp after a pass. The check script
# here logs the scope it was run at under .tasks/ (which the stamp's key leaves out), and fails while .fail exists.
setup() {
  make_repo
  # The tests commit: a CI runner has no git identity of its own.
  export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
  mkdir -p .claude/hooks
  cat > .claude/hooks/verify-completion.sh <<'SH'
#!/usr/bin/env bash
cd "$(dirname "$0")/../.." || exit 1
echo "${QUORUM_CHECK_SCOPE:-unset} ${QUORUM_CHECK_BASE:-none}" >> .tasks/scope.log
if [ -e .fail ]; then echo "1 test failed"; exit 1; fi
echo "All checks passed."
SH
  chmod +x .claude/hooks/verify-completion.sh
  echo 'print(1)' > report.py
  git add -A && git commit -qm "checks and code"
  BASE=$(git rev-parse HEAD)
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING >/dev/null
  "$BIN/quorum-state" --task demo set base_sha "$BASE"
  "$BIN/quorum-active-task" --set demo
  echo 'print(2)' >> report.py
  export CLAUDE_PROJECT_DIR="$WORK" CLAUDE_PLUGIN_ROOT="$REPO_ROOT"
}
teardown() { cleanup_repo; }

stamp_it() {
  jq -n --arg c "$WORK" '{hook_event_name: "SubagentStop", session_id: "s1", cwd: $c}' | "$HOOKS/stop-verify.sh"
}
runs() { wc -l < .tasks/scope.log | tr -d ' '; }

@test "--changed runs the script with the changed scope and the task's base, and prints its output" {
  run "$BIN/quorum-checks" --changed
  [ "$status" -eq 0 ]
  [[ "$output" == *"scope changed (changes since $BASE)"* ]]
  [[ "$output" == *"All checks passed."* ]]
  [ "$(cat .tasks/scope.log)" = "changed $BASE" ]
}

@test "--full runs the script with the full scope and no base" {
  run "$BIN/quorum-checks" --full
  [ "$status" -eq 0 ]
  [ "$(cat .tasks/scope.log)" = "full none" ]
}

@test "a pass at the changed scope stamps the tree, so the builder's stop doesn't run the same checks again" {
  "$BIN/quorum-checks" --changed >/dev/null
  run "$BIN/quorum-verify-stamp" --changed current; [ "$status" -eq 0 ]
  run stamp_it
  [ "$status" -eq 0 ]
  [ "$(runs)" = 1 ]
}

@test "a pass at the full scope never stands for the stop's changed run, nor a changed pass for a full one" {
  "$BIN/quorum-checks" --full >/dev/null
  run "$BIN/quorum-verify-stamp" --full current; [ "$status" -eq 0 ]
  run "$BIN/quorum-verify-stamp" --changed current; [ "$status" -eq 1 ]
  stamp_it
  [ "$(runs)" = 2 ]
  run "$BIN/quorum-verify-stamp" --full current; [ "$status" -eq 1 ]
}

# The script /quorum:init-pipeline renders with no changed-scope command names the variables only in its comments.
plain_script() {
  "$BIN/quorum-render-verify" --check 'unit=echo ran >> .tasks/scope.log; [ ! -e .fail ]' > .claude/hooks/verify-completion.sh
}

@test "--reuse runs nothing after a pass on this tree at the scope asked for, and says so" {
  "$BIN/quorum-checks" --full >/dev/null
  run "$BIN/quorum-checks" --reuse --full
  [ "$status" -eq 0 ]
  [[ "$output" == *"scope full: already passed on exactly this tree, not run again"* ]]
  [ "$(runs)" = 1 ]
  "$BIN/quorum-checks" --full >/dev/null
  [ "$(runs)" = 2 ]
}

@test "--reuse runs the checks after a change, a failure, or a pass of only what changed" {
  "$BIN/quorum-checks" --changed >/dev/null
  "$BIN/quorum-checks" --reuse --full >/dev/null
  [ "$(runs)" = 2 ]
  echo 'print(3)' >> report.py
  "$BIN/quorum-checks" --reuse --full >/dev/null
  [ "$(runs)" = 3 ]
  touch .fail
  run "$BIN/quorum-checks" --reuse --full; [ "$status" -eq 1 ]
  run "$BIN/quorum-checks" --reuse --full; [ "$status" -eq 1 ]
  [ "$(runs)" = 5 ]
}

@test "the stop's pass of a script with no changed-scope command is a full pass, which --reuse --full counts" {
  plain_script
  stamp_it
  [ "$(runs)" = 1 ]
  run "$BIN/quorum-checks" --reuse --full
  [ "$status" -eq 0 ]; [[ "$output" == *"not run again"* ]]
  [ "$(runs)" = 1 ]
  run "$BIN/quorum-checks" --changed
  [[ "$output" == *"scope full"* ]]; [[ "$output" != *"no base_sha"* ]]
}

@test "a failure exits with the script's code, prints its output, and deletes the stamp" {
  "$BIN/quorum-checks" --changed >/dev/null
  [ -f .tasks/demo/verify-pass ]
  touch .fail
  run "$BIN/quorum-checks" --changed
  [ "$status" -eq 1 ]
  [[ "$output" == *"1 test failed"* ]]
  [ ! -e .tasks/demo/verify-pass ]
}

@test "a task with no base_sha runs --changed at the full scope and says so" {
  "$BIN/quorum-state" --task demo set base_sha null
  run "$BIN/quorum-checks" --changed
  [ "$status" -eq 0 ]
  [[ "$output" == *"has no base_sha, so the full scope"* ]]
  [ "$(cat .tasks/scope.log)" = "full none" ]
}

@test "a run past verify_timeout_s is stopped with exit 124" {
  printf '#!/usr/bin/env bash\nsleep 30\n' > .claude/hooks/verify-completion.sh
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run "$BIN/quorum-checks" --full
  [ "$status" -eq 124 ]
  [[ "$output" == *"timed out after 1s"* ]]
}

@test "it needs a scope, refuses what it doesn't know, and --help prints its usage" {
  run "$BIN/quorum-checks"
  [ "$status" -eq 2 ]; [[ "$output" == *"needs a scope"* ]]
  run "$BIN/quorum-checks" --sideways
  [ "$status" -eq 2 ]; [[ "$output" == *"unknown argument"* ]]
  run "$BIN/quorum-checks" --help
  [ "$status" -eq 0 ]; [[ "$output" == *"quorum-checks [--task SLUG] --changed"* ]]
}
