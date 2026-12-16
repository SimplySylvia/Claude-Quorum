#!/usr/bin/env bats
load ../helpers

# quorum-verify-stamp answers one question: has verify-completion.sh already passed on exactly this tree? It
# shares hooks/verify-key.sh with the Stop hook that writes the stamp, so these tests drive the real hook to
# write it rather than faking a key.
setup() {
  make_repo
  # The tests commit: a CI runner has no git identity of its own.
  export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
  mkdir -p .claude/hooks app
  printf '#!/usr/bin/env bash\nexit 0\n' > .claude/hooks/verify-completion.sh
  chmod +x .claude/hooks/verify-completion.sh
  echo 'print(1)' > app/report.py
  git add -A && git commit -qm "checks and code"
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING >/dev/null
  "$BIN/quorum-active-task" --set demo
  export CLAUDE_PROJECT_DIR="$WORK" CLAUDE_PLUGIN_ROOT="$REPO_ROOT"
}
teardown() { cleanup_repo; }

# Run the SubagentStop hook, which runs the checks and stamps the tree on a pass.
stamp_it() {
  jq -n --arg c "$WORK" '{hook_event_name: "SubagentStop", session_id: "s1", cwd: $c}' | "$HOOKS/stop-verify.sh"
}

@test "with no stamp it is not current, and show says so" {
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 1 ]
  run "$BIN/quorum-verify-stamp" show
  [ "$status" -eq 1 ]
  [ "${lines[0]}" = "stamp none" ]
  [[ "${lines[1]}" == tree\ * ]]
  [ "${lines[1]}" != "tree none" ]
}

@test "after the stop hook passes, the stamp is current and show prints one key twice" {
  stamp_it
  [ -f .tasks/demo/verify-pass ]
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 0 ]
  run "$BIN/quorum-verify-stamp" show
  [ "$status" -eq 0 ]
  [ "${lines[0]#stamp }" = "${lines[1]#tree }" ]
  [ "${lines[0]#stamp }" = "$(head -n 1 .tasks/demo/verify-pass)" ]
}

@test "--task names the task, and an unknown one is not current" {
  stamp_it
  run "$BIN/quorum-verify-stamp" --task demo current
  [ "$status" -eq 0 ]
  run "$BIN/quorum-verify-stamp" --task nosuch current
  [ "$status" -eq 1 ]
}

@test "any change to the code stops it being current" {
  stamp_it
  echo 'print(2)' >> app/report.py
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 1 ]
  # Putting it back makes it current again: the key is of the bytes, not of time.
  git checkout -- app/report.py
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 0 ]
}

@test "a new untracked file, a commit and an edit to the check script each stop it being current" {
  stamp_it
  echo 'junk' > app/extra.py
  run "$BIN/quorum-verify-stamp" current; [ "$status" -eq 1 ]
  rm app/extra.py
  run "$BIN/quorum-verify-stamp" current; [ "$status" -eq 0 ]

  git commit -q --allow-empty -m later
  run "$BIN/quorum-verify-stamp" current; [ "$status" -eq 1 ]
  stamp_it
  run "$BIN/quorum-verify-stamp" current; [ "$status" -eq 0 ]

  printf '#!/usr/bin/env bash\necho hi\nexit 0\n' > .claude/hooks/verify-completion.sh
  run "$BIN/quorum-verify-stamp" current; [ "$status" -eq 1 ]
}

@test "a change under .tasks leaves it current: the checks don't read it" {
  stamp_it
  echo 'a note' > .tasks/demo/scratch.md
  echo 'more state' >> .tasks/demo/state.md
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 0 ]
}

@test "a failing check leaves no stamp, so it is never current" {
  printf '#!/usr/bin/env bash\nexit 1\n' > .claude/hooks/verify-completion.sh
  run bash -c 'jq -n --arg c "$1" "{hook_event_name: \"SubagentStop\", session_id: \"s1\", cwd: \$c}" \
    | "$2"' _ "$WORK" "$HOOKS/stop-verify.sh"
  [ "$status" -eq 2 ]
  [ ! -f .tasks/demo/verify-pass ]
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 1 ]
}

@test "it never writes the stamp or runs the checks" {
  # The marker goes outside the tree. Checks that leave a file inside it change the key between the hook's before
  # and after reads, and the hook then stamps nothing: that is its own rule, not this helper's.
  printf '#!/usr/bin/env bash\ntouch "%s/ran"\nexit 0\n' "$BATS_TEST_TMPDIR" > .claude/hooks/verify-completion.sh
  stamp_it
  [ -f "$BATS_TEST_TMPDIR/ran" ] && rm "$BATS_TEST_TMPDIR/ran"
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 0 ]
  [ ! -f "$BATS_TEST_TMPDIR/ran" ] # it didn't run the script
  rm .tasks/demo/verify-pass
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 1 ]
  [ ! -f .tasks/demo/verify-pass ] # and it didn't write one back
}

@test "with no verify-completion.sh, and with no active task, it is not current" {
  stamp_it
  rm .claude/hooks/verify-completion.sh
  run "$BIN/quorum-verify-stamp" current; [ "$status" -eq 1 ]
  run "$BIN/quorum-verify-stamp" show
  [ "$status" -eq 1 ]
  [[ "$output" == *"no verify-completion.sh"* ]]

  git checkout -- .claude/hooks/verify-completion.sh
  "$BIN/quorum-active-task" --clear
  run "$BIN/quorum-verify-stamp" current; [ "$status" -eq 1 ]
  run "$BIN/quorum-verify-stamp" show
  [ "$status" -eq 1 ]
  [[ "$output" == *"no active task"* ]]
}

@test "it refuses a mode it doesn't have, and --help prints its usage" {
  run "$BIN/quorum-verify-stamp"
  [ "$status" -eq 2 ]; [[ "$output" == *"needs a mode"* ]]
  run "$BIN/quorum-verify-stamp" sideways
  [ "$status" -eq 2 ]; [[ "$output" == *"unknown mode"* ]]
  run "$BIN/quorum-verify-stamp" --task
  [ "$status" -eq 2 ]; [[ "$output" == *"--task needs a slug"* ]]
  run "$BIN/quorum-verify-stamp" --help
  [ "$status" -eq 0 ]; [[ "$output" == *"quorum-verify-stamp [--task SLUG] [--changed|--full] current"* ]]
}

@test "the stamp the hook wrote is the key quorum-verify-stamp computes, byte for byte" {
  stamp_it
  run "$BIN/quorum-verify-stamp" show
  [ "$status" -eq 0 ]
  key=${lines[1]#tree }
  [ -n "$key" ]
  [ "$key" = "$(head -n 1 .tasks/demo/verify-pass)" ]
  # And the hook agrees it has nothing to do: a second stop skips the checks silently.
  printf '#!/usr/bin/env bash\ntouch "%s/ran-again"\nexit 0\n' "$BATS_TEST_TMPDIR" > .claude/hooks/verify-completion.sh
  # Editing the script changes the key, so stamp again, then clear the marker and stop once more.
  stamp_it; rm -f "$BATS_TEST_TMPDIR/ran-again"
  stamp_it
  [ ! -f "$BATS_TEST_TMPDIR/ran-again" ]
  run "$BIN/quorum-verify-stamp" current
  [ "$status" -eq 0 ]
}

# A check script that writes the scope it was run at under .tasks/, which the key leaves out.
scope_script() {
  printf '#!/usr/bin/env bash\necho "${QUORUM_CHECK_SCOPE:-unset} ${QUORUM_CHECK_BASE:-none}" >> .tasks/scope.log\nexit 0\n' \
    > .claude/hooks/verify-completion.sh
  git add -A && git commit -qm "scope-reporting checks"
}

@test "with a base_sha the Stop hook runs the changed scope, and its stamp is current for --changed, never --full" {
  scope_script
  base=$(git rev-parse HEAD)
  "$BIN/quorum-state" --task demo set base_sha "$base"
  stamp_it
  [ "$(cat .tasks/scope.log)" = "changed $base" ]
  run "$BIN/quorum-verify-stamp" current; [ "$status" -eq 0 ]
  run "$BIN/quorum-verify-stamp" --changed current; [ "$status" -eq 0 ]
  run "$BIN/quorum-verify-stamp" --full current; [ "$status" -eq 1 ]
  # A new base is a new scope: the old pass doesn't stand for it.
  git commit -q --allow-empty -m later
  "$BIN/quorum-state" --task demo set base_sha "$(git rev-parse HEAD)"
  git reset -q --hard "$base"
  run "$BIN/quorum-verify-stamp" --changed current; [ "$status" -eq 1 ]
}

@test "with no base_sha the Stop hook runs the full scope, and its stamp is current for --full too" {
  scope_script
  stamp_it
  [ "$(cat .tasks/scope.log)" = "full none" ]
  run "$BIN/quorum-verify-stamp" --changed current; [ "$status" -eq 0 ]
  run "$BIN/quorum-verify-stamp" --full current; [ "$status" -eq 0 ]
}
