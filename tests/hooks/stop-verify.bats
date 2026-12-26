#!/usr/bin/env bats
load ../helpers

# A bootstrapped repo whose check passes unless the file .fail exists, with an active task.
setup() {
  make_repo
  mkdir -p .claude/hooks .tasks/demo
  "$BIN/quorum-render-verify" --check 'unit=if [ -e .fail ]; then echo "1 test failed: export escapes commas"; exit 1; fi; echo ok' > .claude/hooks/verify-completion.sh
  chmod +x .claude/hooks/verify-completion.sh
  "$BIN/quorum-active-task" --set demo
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  export CLAUDE_PROJECT_DIR="$WORK"
  export SV="$BATS_TEST_TMPDIR"   # read by the hand-written checks of the timeout tests
}
teardown() { cleanup_repo; }

stop() { echo '{"hook_event_name":"Stop","stop_hook_active":false}' | "$HOOKS/stop-verify.sh"; }
st() { "$BIN/quorum-state" --task demo get "$1"; }

@test "passing checks: exit 0, nothing changes" {
  run stop
  [ "$status" -eq 0 ]
  [ "$(st stop_blocks)" = "0" ]
}

@test "failing checks: exit 2 with the failure, the report instruction, and the count" {
  touch .fail
  run stop
  [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED: Project verification checks failed"* ]]
  [[ "$output" == *"Write your whole report (what you changed, your commits, and the passing check output) to that file again, then hand back one line"* ]]
  [[ "$output" == *"Otherwise restate your full report"* ]]
  [[ "$output" == *"1 test failed: export escapes commas"* ]]
  [[ "$output" == *"Failure 1 of 3"* ]]
  [ "$(st stop_blocks)" = "1" ]
}

# Claude Code lets a stop through on exit 2 when the hook's stdout is blank and its stderr holds one of these phrases,
# which it takes for a missing script.
@test "a failure whose output names a missing file still blocks: stdout is never blank" {
  local event phrase
  for event in Stop SubagentStop; do
    for phrase in "cat: a.json: No such file or directory" "sh: 0: can't open run.sh"; do
      "$BIN/quorum-state" --task demo set stop_blocks 0
      printf 'echo "%s"\nexit 1\n' "$phrase" > .claude/hooks/verify-completion.sh
      run bash -c 'printf "{\"hook_event_name\":\"%s\"}" "$1" | "$2/stop-verify.sh" 2>"$3"' _ "$event" "$HOOKS" "$BATS_TEST_TMPDIR/err"
      [ "$status" -eq 2 ]
      [[ "$output" == *[![:space:]]* ]]
      grep -qF "$phrase" "$BATS_TEST_TMPDIR/err"
    done
  done
}

# A watchdog ended before it has reset the traps it was forked with runs the hook's EXIT trap. Bash gives no way to time
# that, so here every sleep the watchdog starts runs the trap's command first.
@test "a watchdog that runs the hook's cleanup doesn't lose the output or end the run" {
  cat > "$SV/env.sh" <<'EOF'
trap() { if [ "${2:-}" = EXIT ]; then CLEANUP=$1; fi; builtin trap "$@"; }
sleep() { eval "${CLEANUP:-}"; exec sleep "$@"; }
EOF
  printf 'command sleep 1\necho "1 test failed"\nexit 1\n' > .claude/hooks/verify-completion.sh
  BASH_ENV="$SV/env.sh" run stop
  [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED: Project verification checks failed"* ]]
  [[ "$output" == *"1 test failed"* ]]
  BASH_ENV="$SV/env.sh" run "$BIN/quorum-checks" --task demo --full
  [ "$status" -eq 1 ]
  [[ "$output" == *"1 test failed"* ]]
}

@test "loop guard: the 3rd failure lets the stop through and sets ESCALATED" {
  touch .fail
  run stop; [ "$status" -eq 2 ]
  run stop; [ "$status" -eq 2 ]
  run stop
  [ "$status" -eq 0 ]
  echo "$output" | jq -e '.systemMessage | test("ESCALATED")'
  [ "$(st status)" = "ESCALATED" ]
  [ "$(st escalated_from)" = "BUILDING" ]
}

@test "after ESCALATED, further failures still let the stop through" {
  touch .fail
  stop || true; stop || true; stop
  run stop
  [ "$status" -eq 0 ]
  [ "$(st status)" = "ESCALATED" ]
  [ "$(st escalated_from)" = "BUILDING" ]
}

@test "the next pass resets the counter and restores the old status" {
  touch .fail
  stop || true; stop || true; stop
  rm .fail
  run stop
  [ "$status" -eq 0 ]
  [ "$(st status)" = "BUILDING" ]
  [ "$(st stop_blocks)" = "0" ]
  [ -z "$(st escalated_from)" ]
}

@test "a pass between failures resets the count" {
  touch .fail; stop || true; stop || true
  rm .fail; stop
  touch .fail
  run stop
  [[ "$output" == *"Failure 1 of 3"* ]]
}

@test "only BUILDING, IN_REVIEW, and ESCALATED tasks are checked" {
  touch .fail
  # READY and AWAITING-HUMAN need a passing proof at HEAD (quorum-state checks it).
  printf 'Proof: demo at %s\nResult: ALL PASS\n' "$(git rev-parse --short HEAD)" > .tasks/demo/proof-final.md
  for s in SPECCING DRAFT-AWAITING-VISUAL-SIGNOFF CONVERGED BLIND-TEST READY AWAITING-HUMAN HALTED; do
    "$BIN/quorum-state" --task demo set status "$s"
    run stop
    [ "$status" -eq 0 ]
  done
  "$BIN/quorum-state" --task demo set status IN_REVIEW
  run stop
  [ "$status" -eq 2 ]
}

@test "no active task: exit 0" {
  touch .fail
  "$BIN/quorum-active-task" --clear
  run stop
  [ "$status" -eq 0 ]
}

@test "repo not bootstrapped: exit 0" {
  touch .fail
  rm .claude/hooks/verify-completion.sh
  run stop
  [ "$status" -eq 0 ]
}

@test "stop_hook_enabled=false: exit 0" {
  touch .fail
  CLAUDE_PLUGIN_OPTION_STOP_HOOK_ENABLED=false run stop
  [ "$status" -eq 0 ]
  [ "$(st stop_blocks)" = "0" ]
}

@test "hooks.json wires Stop and the builder's SubagentStop to this script" {
  run jqb -r '.hooks.Stop[0].hooks[0].command, .hooks.SubagentStop[0].matcher, .hooks.SubagentStop[0].hooks[0].command' "$HOOKS/hooks.json"
  [[ "${lines[0]}" == *"/hooks/stop-verify.sh" ]]
  [ "${lines[1]}" = '^quorum:builder$' ]
  [[ "${lines[2]}" == *"/hooks/stop-verify.sh" ]]
}

@test "pending findings: the main session may stop, the builder still may not" {
  touch .fail
  "$BIN/quorum-state" --task demo set status IN_REVIEW
  "$BIN/quorum-state" --task demo push pending_findings "[IMPORTANT] blind test: export — Pattern Category: Data loss — last row dropped"
  run stop
  [ "$status" -eq 0 ]
  [ "$(st stop_blocks)" = "0" ]
  run bash -c "echo '{\"hook_event_name\":\"SubagentStop\",\"agent_type\":\"quorum:builder\"}' | '$HOOKS/stop-verify.sh'"
  [ "$status" -eq 2 ]
}

subagent_stop() { echo '{"hook_event_name":"SubagentStop","agent_type":"quorum:builder"}' | "$HOOKS/stop-verify.sh"; }

@test "review --fix: the builder is checked against the review the marker names, not the active task" {
  mkdir -p .tasks/review-pr-7
  "$BIN/quorum-state" --task review-pr-7 init MEDIUM FIXING
  "$BIN/quorum-state" --task demo set status PLANNING   # the active task isn't one the hook checks
  printf 'review-pr-7\n' > .tasks/.review-fix-active
  touch .fail
  run subagent_stop
  [ "$status" -eq 2 ]
  [[ "$output" == *"review-pr-7"* ]]
  [ "$("$BIN/quorum-state" --task review-pr-7 get stop_blocks)" = "1" ]
  [ "$(st stop_blocks)" = "0" ]
  rm .fail
  run subagent_stop
  [ "$status" -eq 0 ]
  [ "$("$BIN/quorum-state" --task review-pr-7 get stop_blocks)" = "0" ]
}

@test "review --fix: the main session's Stop ignores the marker, and a marker for a review that isn't FIXING is ignored" {
  mkdir -p .tasks/review-pr-7
  "$BIN/quorum-state" --task review-pr-7 init MEDIUM REVIEWED
  "$BIN/quorum-state" --task demo set status PLANNING
  printf 'review-pr-7\n' > .tasks/.review-fix-active
  touch .fail
  run stop;          [ "$status" -eq 0 ]
  run subagent_stop; [ "$status" -eq 0 ]
  # A marker naming a review that doesn't exist falls back to the active task.
  printf 'review-gone\n' > .tasks/.review-fix-active
  "$BIN/quorum-state" --task demo set status BUILDING
  run subagent_stop; [ "$status" -eq 2 ]
  [[ "$output" == *"'demo'"* ]]
}

subagent_stop_in() { echo "{\"hook_event_name\":\"SubagentStop\",\"agent_type\":\"quorum:builder\",\"session_id\":\"$1\"}" | "$HOOKS/stop-verify.sh"; }

@test "review --fix: a marker left by an interrupted fix never takes over a task's builder" {
  mkdir -p .tasks/review-pr-7
  "$BIN/quorum-state" --task review-pr-7 init MEDIUM INTERRUPTED
  "$BIN/quorum-state" --task demo set status BUILDING
  printf 'review-pr-7\nsess-a\n' > .tasks/.review-fix-active
  mkdir -p .tasks/.active-sessions; printf 'demo\n' > .tasks/.active-sessions/sess-a
  touch .fail
  # The review isn't FIXING: the task's builder is checked against the task.
  run subagent_stop_in sess-a; [ "$status" -eq 2 ]
  [[ "$output" == *"'demo'"* ]]
  [ "$(st stop_blocks)" = "1" ]
  [ "$("$BIN/quorum-state" --task review-pr-7 get stop_blocks)" = "0" ]
}

@test "review --fix: the marker counts only in the session that wrote it" {
  mkdir -p .tasks/review-pr-7
  "$BIN/quorum-state" --task review-pr-7 init MEDIUM FIXING
  "$BIN/quorum-state" --task demo set status BUILDING
  printf 'review-pr-7\nsess-a\n' > .tasks/.review-fix-active
  mkdir -p .tasks/.active-sessions
  printf 'demo\n' > .tasks/.active-sessions/sess-a; printf 'demo\n' > .tasks/.active-sessions/sess-b
  touch .fail
  run subagent_stop_in sess-b; [ "$status" -eq 2 ]
  [[ "$output" == *"'demo'"* ]]
  [ "$("$BIN/quorum-state" --task review-pr-7 get stop_blocks)" = "0" ]
  run subagent_stop_in sess-a; [ "$status" -eq 2 ]
  [[ "$output" == *"review-pr-7"* ]]
  [ "$("$BIN/quorum-state" --task review-pr-7 get stop_blocks)" = "1" ]
}

@test "with CLAUDE_PROJECT_DIR a linked worktree and the session outside the repo, the stop checks the task the root resolves, as before" {
  "$BIN/quorum-state" --task a init MEDIUM BUILDING
  "$BIN/quorum-render-verify" --check 'unit=echo "the check always fails"; exit 1' > .claude/hooks/verify-completion.sh
  git worktree add -q -b feat/a "$BATS_TEST_TMPDIR/wt"
  mkdir -p "$BATS_TEST_TMPDIR/outside"
  run env CLAUDE_PROJECT_DIR="$BATS_TEST_TMPDIR/wt" bash -c 'jq -n --arg c "$1" '\''{hook_event_name: "Stop", stop_hook_active: false, cwd: $c}'\'' | "$2/stop-verify.sh"' _ "$BATS_TEST_TMPDIR/outside" "$HOOKS"
  [ "$status" -eq 2 ]
  [[ "$output" == *"for task 'demo'"* ]]
}

# The stop key and the verify-pass stamp. The check counts its runs in $BATS_TEST_TMPDIR, outside the tree, so the
# counter itself never changes the key.
counting_check() {
  "$BIN/quorum-render-verify" --check "unit=echo run >> '$BATS_TEST_TMPDIR/runs'; ${1:-}if [ -e .fail ]; then echo failed; exit 1; fi; echo ok" > .claude/hooks/verify-completion.sh
}
runs() { if [ -f "$BATS_TEST_TMPDIR/runs" ]; then wc -l < "$BATS_TEST_TMPDIR/runs" | tr -d ' '; else echo 0; fi; }
commit() { git -c user.name=t -c user.email=t@example.com commit -q "$@"; }
# must_skip / must_rerun [STOP-FUNCTION]: one stop that exits 0 and either leaves the run counter alone, with no
# output, or moves it.
must_skip() {
  local n; n=$(runs)
  run "${1:-stop}"
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ "$(runs)" = "$n" ]
}
must_rerun() {
  local n; n=$(runs)
  run "${1:-stop}"
  [ "$status" -eq 0 ]
  [ "$(runs)" -gt "$n" ]
}

@test "the stop key covers HEAD, staged and unstaged diffs, untracked files and the verify script, and leaves out .tasks" {
  counting_check
  echo one > t.txt; git add t.txt; commit -m t
  must_rerun
  [ -s .tasks/demo/verify-pass ]
  first=$(cat .tasks/demo/verify-pass)
  must_skip
  [ "$(cat .tasks/demo/verify-pass)" = "$first" ]
  # A write under .tasks/ doesn't change the key.
  echo note > .tasks/demo/notes.md
  "$BIN/quorum-state" --task demo log set note
  must_skip
  # A change only in the index: staged new content, with the worktree back to HEAD's.
  echo two > t.txt; git add t.txt; echo one > t.txt
  must_rerun; must_skip
  # A staged edit, then an unstaged one on top of it.
  echo two > t.txt; git add t.txt
  must_rerun; must_skip
  echo three > t.txt
  must_rerun; must_skip
  # An unborn HEAD gives no key: the checks run every time and no stamp is kept.
  git checkout -q --orphan empty
  must_rerun
  [ ! -e .tasks/demo/verify-pass ]
  must_rerun
  git checkout -q -f main
  must_rerun; must_skip
  # So does a newline in an untracked path (NTFS holds no newline in a name, so not on Windows).
  if ! on_windows; then
    touch "$(printf 'a\nb')"
    must_rerun
    [ ! -e .tasks/demo/verify-pass ]
    must_rerun
  fi
}

@test "a second stop with nothing changed skips the checks silently, and a failure deletes the stamp" {
  counting_check
  must_rerun
  [ -s .tasks/demo/verify-pass ]
  [ "$(st stop_blocks)" = "0" ]
  inode=$(ls -i .tasks/demo/state.md | awk '{print $1}')
  must_skip
  must_skip
  [ "$(ls -i .tasks/demo/state.md | awk '{print $1}')" = "$inode" ]
  touch .fail
  run stop
  [ "$status" -eq 2 ]
  [ ! -e .tasks/demo/verify-pass ]
  # review --fix keeps the stamp in the review's folder.
  rm .fail
  mkdir -p .tasks/review-pr-7
  "$BIN/quorum-state" --task review-pr-7 init MEDIUM FIXING
  "$BIN/quorum-state" --task demo set status PLANNING
  printf 'review-pr-7\n' > .tasks/.review-fix-active
  must_rerun subagent_stop
  [ -s .tasks/review-pr-7/verify-pass ]
  [ ! -e .tasks/demo/verify-pass ]
  must_skip subagent_stop
}

@test "each change to the tree, the verify script or the timeout reruns the checks" {
  counting_check
  echo one > t.txt; git add t.txt; commit -m t
  echo two > t.txt
  must_rerun; must_skip
  commit --allow-empty -m x           # nothing is staged, so only HEAD moves
  must_rerun; must_skip
  echo three >> t.txt                 # an already-modified file, edited again
  must_rerun; must_skip
  echo u > u.txt                      # a new untracked file
  must_rerun; must_skip
  # A file's mode, tracked then untracked: only where git tracks the exec bit (Git for Windows doesn't, as NTFS has
  # none for chmod +x to set).
  if git_filemode; then
    chmod +x t.txt
    must_rerun; must_skip
    chmod +x u.txt
    must_rerun; must_skip
  fi
  git rm -q --cached t.txt
  must_rerun; must_skip
  echo '# edited' >> .claude/hooks/verify-completion.sh   # the verify script, untracked
  must_rerun; must_skip
  echo .claude/hooks/verify-completion.sh >> .git/info/exclude
  must_rerun; must_skip
  echo '# edited again' >> .claude/hooks/verify-completion.sh   # the verify script, ignored by git
  must_rerun; must_skip
  export CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=301
  must_rerun; must_skip
}

@test "limits: limit option: stop_block_limit readings" {
  touch .fail
  # VALUE:LIMIT, the limit each value reads as (rd.md requirement 6), seen in the reason's count.
  for row in 5:5 3.0:3 99:10 2.5:3 abc:3 :3 08:8 99999999999999999999:10; do
    "$BIN/quorum-state" --task demo set stop_blocks 0
    CLAUDE_PLUGIN_OPTION_STOP_BLOCK_LIMIT=${row%%:*} run stop
    [ "$status" -eq 2 ]
    [[ "$output" == *"Failure 1 of ${row#*:} in a row"* ]]
  done
  # 1, and 0 clamped up to 1, let the first failure through as ESCALATED.
  for v in 1 0; do
    "$BIN/quorum-state" --task demo set stop_blocks 0
    CLAUDE_PLUGIN_OPTION_STOP_BLOCK_LIMIT=$v run stop
    [ "$status" -eq 0 ]
    [ "$(st status)" = ESCALATED ]
    "$BIN/quorum-state" --task demo set status BUILDING
    "$BIN/quorum-state" --task demo clear escalated_from
  done
}

@test "limits: limit option: verify_timeout_s readings" {
  counting_check
  # The stamp's key holds the timeout as read, so a skip shows two values read the same.
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=5000 must_rerun
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1700 must_skip
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1699 must_rerun
  # VALUE:SAME, a value and the plain number it reads as.
  for row in 600.0:600 0:300 08:8; do
    CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=${row%%:*} must_rerun
    CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=${row#*:} must_skip
  done
}

# Timeouts, kills and the retry. These checks are hand-written verify-completion.sh scripts, so a script's own kill
# or exit status reaches the hook as it is (quorum-render-verify runs each check under bash -c and ends with exit 1).
# SV, outside the checks' tree, holds the runs counter, the scripts' own markers and their grandchildren's pids. A
# run meant to time out uses a small verify_timeout_s; one meant to fail or be killed uses 30.
# verify_script: write stdin as verify-completion.sh, after a line that counts the run in $SV/runs (setup exports SV).
verify_script() {
  { printf '#!/usr/bin/env bash\necho run >> "$SV/runs"\n'; cat; } > .claude/hooks/verify-completion.sh
}
# gone PIDFILE: the pid in PIDFILE stops running within 5 s. A pid still running is killed, so it outlives no test.
gone() {
  local p i
  [ -s "$1" ] || { echo "no pid in $1"; return 1; }
  p=$(cat "$1")
  for i in $(seq 1 50); do kill -0 "$p" 2>/dev/null || return 0; sleep 0.1; done
  kill -KILL "$p" 2>/dev/null
  echo "pid $p from $1 is still running"
  return 1
}
# A run that ends at once can beat its watchdog's TERM trap, which leaves the watchdog's sleep running for up to the
# run's limit. These tests run the hook with 3>&-, so that sleep doesn't hold bats' fd 3, which bats waits on.
zero() { "$BIN/quorum-state" --task demo set stop_blocks 0; "$BIN/quorum-state" --task demo set stop_timeouts 0; }
# copy_plugin: a copy of the plugin in $plugin, whose hooks.json a test can change. stop_copy EVENT stops with it.
copy_plugin() {
  plugin="$BATS_TEST_TMPDIR/plugin"
  mkdir -p "$plugin"
  cp -R "$REPO_ROOT/hooks" "$REPO_ROOT/bin" "$REPO_ROOT/libexec" "$REPO_ROOT/.claude-plugin" "$plugin/"
}
stop_copy() { echo "{\"hook_event_name\":\"$1\",\"agent_type\":\"quorum:builder\"}" | "$plugin/hooks/stop-verify.sh"; }

@test "limits: retry passes: the first run's tree ends, both counters reset, and the stamp keeps verify_timeout_s" {
  "$BIN/quorum-state" --task demo set stop_blocks 1
  "$BIN/quorum-state" --task demo set stop_timeouts 1
  # The first run starts a grandchild and sleeps past the limit. The retry passes only once that grandchild is gone.
  verify_script <<'EOF'
if [ ! -e "$SV/first" ]; then
  : > "$SV/first"
  bash -c 'sleep 30 & echo $! > "$SV/gc"'
  sleep 30
fi
for i in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$(cat "$SV/gc")" 2>/dev/null || exit 0; sleep 0.2; done
echo "the first run's grandchild is still running"; exit 1
EOF
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=3 run stop 3>&-
  [ -s "$SV/gc" ]
  gone "$SV/gc"
  [ "$status" -eq 0 ]
  [ "$(runs)" = 2 ]
  [ "$(st stop_blocks)" = 0 ]
  [ "$(st stop_timeouts)" = 0 ]
  # The stamp's key holds verify_timeout_s (3), not the retry's limit, so the next stop at 3 skips.
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=3 must_skip
}

@test "limits: retry times out: it counts in stop_timeouts, shows the retry's output, and ends the retry's tree" {
  verify_script <<'EOF'
if [ ! -e "$SV/first" ]; then : > "$SV/first"; echo "a line the first run printed"; sleep 30; fi
echo "a line only the retry printed"
bash -c "$GC"
sleep 30
EOF
  # The second row's grandchild ignores TERM, so only the KILL after the run's group TERM ends it.
  for GC in 'sleep 30 & echo $! > "$SV/gc"' '(trap "" TERM; exec sleep 30) & echo $! > "$SV/gc"'; do
    export GC
    rm -f "$SV/first" "$SV/gc"; zero
    start=$(date +%s)
    CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=2 run stop 3>&-
    [ -s "$SV/gc" ]
    gone "$SV/gc"
    [ "$status" -eq 2 ]
    [ "$(st stop_timeouts)" = 1 ]
    [ "$(st stop_blocks)" = 0 ]
    [[ "$output" == *"timed out after 2s (verify_timeout_s)"* ]]
    [[ "$output" == *"the retry timed out after 4s"* ]]
    [[ "$output" == *"a line only the retry printed"* ]]
    [[ "$output" != *"a line the first run printed"* ]]
    [[ "$output" == *"Timeout 1 of 3 in a row"* ]]
    [ $(( $(date +%s) - start )) -lt 20 ]
  done
}

@test "limits: a hook ended by a signal ends its run's tree" {
  verify_script <<'EOF'
bash -c 'sleep 30 & echo $! > "$SV/gc"'
sleep 30
EOF
  echo '{"hook_event_name":"Stop","stop_hook_active":false}' > "$SV/stop.json"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 "$HOOKS/stop-verify.sh" < "$SV/stop.json" > "$SV/hook.out" 2>&1 3>&- &
  hp=$!
  for i in $(seq 1 100); do [ -s "$SV/gc" ] && break; sleep 0.1; done
  [ -s "$SV/gc" ]
  kill -TERM "$hp"
  wait "$hp" || true
  gone "$SV/gc"
}

@test "limits: retry skipped: with no room under the hook's own limit, the checks run once" {
  copy_plugin
  jq '.hooks.Stop[0].hooks[0].timeout = 61' "$REPO_ROOT/hooks/hooks.json" > "$plugin/hooks/hooks.json"
  echo 'sleep 30' | verify_script
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop_copy Stop 3>&-
  [ "$status" -eq 2 ]
  [ "$(runs)" = 1 ]
  [ "$(st stop_timeouts)" = 1 ]
  [ "$(st stop_blocks)" = 0 ]
  [[ "$output" == *"The retry was skipped: the hook's own limit (61s) leaves no room for a longer run."* ]]
  [[ "$output" == *"Timeout 1 of 3 in a row"* ]]
}

@test "limits: retry skipped: the first run's time counts against the hook's own limit" {
  copy_plugin
  # H=65, t=3: without the first run's time r = min(6, 5) = 5 > 3 and a retry runs. With it, r <= 2 and it's skipped.
  jq '.hooks.Stop[0].hooks[0].timeout = 65' "$REPO_ROOT/hooks/hooks.json" > "$plugin/hooks/hooks.json"
  echo 'sleep 30' | verify_script
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=3 run stop_copy Stop 3>&-
  [ "$status" -eq 2 ]
  [ "$(runs)" = 1 ]
  [[ "$output" == *"The retry was skipped: the hook's own limit (65s) leaves no room for a longer run."* ]]
}

@test "limits: the hook's limit comes from its own event's entry, else 1800" {
  copy_plugin
  echo 'sleep 30' | verify_script
  # Only the Stop entry is at 61: the builder's SubagentStop entry still gives room for a retry.
  jq '.hooks.Stop[0].hooks[0].timeout = 61' "$REPO_ROOT/hooks/hooks.json" > "$plugin/hooks/hooks.json"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop_copy SubagentStop 3>&-
  [ "$status" -eq 2 ]
  [ "$(runs)" = 2 ]
  [[ "$output" == *"the retry timed out after 2s"* ]]
  # A timeout of 0 or a non-number reads as 1800.
  for v in 0 '"x"'; do
    jq --argjson v "$v" '.hooks.Stop[0].hooks[0].timeout = $v' "$REPO_ROOT/hooks/hooks.json" > "$plugin/hooks/hooks.json"
    rm "$SV/runs"; zero
    CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop_copy Stop 3>&-
    [ "$status" -eq 2 ]
    [ "$(runs)" = 2 ]
    [[ "$output" == *"the retry timed out after 2s"* ]]
  done
  # With no hooks.json the limit reads as 1800.
  rm "$plugin/hooks/hooks.json" "$SV/runs"; zero
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop_copy Stop 3>&-
  [ "$status" -eq 2 ]
  [ "$(runs)" = 2 ]
  [[ "$output" == *"the retry timed out after 2s"* ]]
}

@test "limits: a failed retry blocks as a failure with the retry's output" {
  verify_script <<'EOF'
if [ ! -e "$SV/first" ]; then : > "$SV/first"; sleep 30; fi
echo "the retry's own failure"; exit 1
EOF
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  [ "$status" -eq 2 ]
  [ "$(runs)" = 2 ]
  [ "$(st stop_blocks)" = 1 ]
  [ "$(st stop_timeouts)" = 0 ]
  [[ "$output" == *"Failure 1 of 3 in a row"* ]]
  [[ "$output" == *"the retry's own failure"* ]]
}

@test "limits: a retry the system kills counts as killed" {
  verify_script <<'EOF'
if [ ! -e "$SV/first" ]; then : > "$SV/first"; sleep 30; fi
kill -KILL $$
EOF
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  [ "$status" -eq 2 ]
  [ "$(runs)" = 2 ]
  [ "$(st stop_timeouts)" = 1 ]
  [ "$(st stop_blocks)" = 0 ]
  [[ "$output" == *"(status 137, signal KILL)"* ]]
}

@test "limits: killed run: no retry, counted in stop_timeouts" {
  echo 'kill -KILL $$' | verify_script
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 2 ]
  [ "$(runs)" = 1 ]
  [ "$(st stop_timeouts)" = 1 ]
  [ "$(st stop_blocks)" = 0 ]
  [[ "$output" == *"The system ended verify-completion.sh (status 137, signal KILL) before it finished. This is not a failed check."* ]]
  [[ "$output" == *"Timeout 1 of 3 in a row"* ]]
}

@test "limits: exit 137 and exit 143: a script's own kill status reads as killed" {
  # STATUS:SIGNAL, the signal name each status gives (rd.md requirement 4).
  for row in 137:KILL 143:TERM; do
    zero; rm -f "$SV/runs"
    echo "exit ${row%%:*}" | verify_script
    CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
    [ "$status" -eq 2 ]
    [ "$(runs)" = 1 ]
    [ "$(st stop_timeouts)" = 1 ]
    [ "$(st stop_blocks)" = 0 ]
    [[ "$output" == *"(status ${row%%:*}, signal ${row#*:})"* ]]
  done
}

@test "limits: failure after timeouts: neither counter resets the other" {
  verify_script <<'EOF'
if [ -e "$SV/slow" ]; then sleep 30; fi
echo "1 test failed"; exit 1
EOF
  # A timeout, then a failure.
  : > "$SV/slow"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  [ "$status" -eq 2 ]
  rm "$SV/slow"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 2 ]
  [[ "$output" == *"Failure 1 of 3 in a row"* ]]
  [ "$(st stop_blocks)" = 1 ]
  [ "$(st stop_timeouts)" = 1 ]
  # A failure, then a timeout.
  zero
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 2 ]
  : > "$SV/slow"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  [ "$status" -eq 2 ]
  [[ "$output" == *"Timeout 1 of 3 in a row"* ]]
  [ "$(st stop_blocks)" = 1 ]
  [ "$(st stop_timeouts)" = 1 ]
}

# escalations: the number of escalation lines quorum-state log appended to state.md's body.
escalations() { grep -c '^Stop hook: ESCALATED after ' .tasks/demo/state.md || true; }

@test "limits: pass resets: both counters, escalated_cause and the status" {
  verify_script <<'EOF'
if [ -e "$SV/fail" ]; then echo "1 test failed"; exit 1; fi
if [ -e "$SV/slow" ]; then sleep 30; fi
echo ok
EOF
  : > "$SV/fail"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 2 ]
  rm "$SV/fail"; : > "$SV/slow"
  "$BIN/quorum-state" --task demo set stop_timeouts 2
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st escalated_cause)" = timeout ]
  [ "$(st stop_blocks)" = 1 ]
  [ "$(st stop_timeouts)" = 3 ]
  rm "$SV/slow"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(st stop_blocks)" = 0 ]
  [ "$(st stop_timeouts)" = 0 ]
  [ -z "$(st escalated_cause)" ]
  [ "$(st status)" = BUILDING ]
}

@test "limits: escalates on timeouts: cause timeout, one log line, and the message names verify_timeout_s" {
  echo 'sleep 30' | verify_script
  "$BIN/quorum-state" --task demo set stop_timeouts 2
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st escalated_from)" = BUILDING ]
  [ "$(st escalated_cause)" = timeout ]
  [ "$(escalations)" = 1 ]
  grep -qF 'Stop hook: ESCALATED after repeated timeouts, 3 in a row (stop_block_limit 3, verify_timeout_s 1s).' .tasks/demo/state.md
  m=$(printf '%s' "$output" | jq -r .systemMessage)
  [[ "$m" == "Quorum: verify-completion.sh timed out 3 times in a row (stop_block_limit 3), so the Stop hook"* ]]
  [[ "$m" == *"A timeout is not a failed check."* ]]
  [[ "$m" == *"(now 1, 1700 at most)"* ]]
  [[ "$m" == *"start a new session"* ]]
  [[ "$m" == *"restores status BUILDING."* ]]
  # The limit lowered below stop_blocks: the stop counted a timeout, so the cause is timeout, not failed.
  "$BIN/quorum-state" --task demo set status BUILDING
  "$BIN/quorum-state" --task demo clear escalated_from
  "$BIN/quorum-state" --task demo clear escalated_cause
  "$BIN/quorum-state" --task demo set stop_blocks 3
  "$BIN/quorum-state" --task demo set stop_timeouts 0
  CLAUDE_PLUGIN_OPTION_STOP_BLOCK_LIMIT=2 CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st escalated_cause)" = timeout ]
  [ "$(escalations)" = 2 ]
  grep -qF 'Stop hook: ESCALATED after repeated timeouts, 1 in a row (stop_block_limit 2, verify_timeout_s 1s).' .tasks/demo/state.md
}

@test "limits: escalates on kills: cause killed, one log line, and the message names verify_timeout_s" {
  echo 'kill -KILL $$' | verify_script
  "$BIN/quorum-state" --task demo set stop_timeouts 2
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(runs)" = 1 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st escalated_cause)" = killed ]
  [ "$(escalations)" = 1 ]
  grep -qF 'Stop hook: ESCALATED after killed runs, 3 in a row (stop_block_limit 3, verify_timeout_s 30s).' .tasks/demo/state.md
  m=$(printf '%s' "$output" | jq -r .systemMessage)
  [[ "$m" == "Quorum: the system ended verify-completion.sh 3 times in a row (stop_block_limit 3), so the Stop hook"* ]]
  [[ "$m" == *"A run can be killed for low memory."* ]]
  [[ "$m" != *"A timeout is not a failed check."* ]]
  [[ "$m" == *"(now 30, 1700 at most)"* ]]
  [[ "$m" == *"restores status BUILDING."* ]]
  # Escalated by kills: one more killed stop names the kills and stop_timeouts, with the low-memory advice.
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st escalated_cause)" = killed ]
  [ "$(st stop_timeouts)" = 4 ]
  [ "$(st stop_blocks)" = 0 ]
  [ "$(escalations)" = 1 ]
  m=$(printf '%s' "$output" | jq -r .systemMessage)
  [[ "$m" == *"already ESCALATED"*"So far the system ended verify-completion.sh 4 times in a row."* ]]
  [[ "$m" == *"A run can be killed for low memory."* ]]
  [[ "$m" == *"verify_timeout_s"* ]]
  [[ "$m" != *"fix the environment or the failing checks"* ]]
}

@test "limits: escalates on failures: cause failed, one log line, and today's advice" {
  touch .fail
  "$BIN/quorum-state" --task demo set stop_blocks 2
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st escalated_cause)" = failed ]
  [ "$(escalations)" = 1 ]
  grep -qF 'Stop hook: ESCALATED after failed checks, 3 in a row (stop_block_limit 3, verify_timeout_s 30s).' .tasks/demo/state.md
  m=$(printf '%s' "$output" | jq -r .systemMessage)
  [[ "$m" == "Quorum: verification checks have failed 3 times in a row (stop_block_limit 3), so the Stop hook"* ]]
  [[ "$m" == *"fix the environment or the failing checks"* ]]
  [[ "$m" != *"verify_timeout_s"* ]]
}

@test "limits: escalated stays open: no retry, no log line, the cause kept, and a raised limit still lets it through" {
  verify_script <<'EOF'
if [ -e "$SV/slow" ]; then bash -c 'sleep 30 & echo $! > "$SV/gc"'; sleep 30; fi
echo "1 test failed"; exit 1
EOF
  "$BIN/quorum-state" --task demo set stop_blocks 2
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st escalated_cause)" = failed ]
  [ "$(escalations)" = 1 ]
  # A timeout on the escalated task: one run, counted in stop_timeouts, and the stored cause names the message.
  rm "$SV/runs"; : > "$SV/slow"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=2 run stop 3>&-
  [ -s "$SV/gc" ]
  gone "$SV/gc"
  [ "$status" -eq 0 ]
  [ "$(runs)" = 1 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st escalated_cause)" = failed ]
  [ "$(st stop_timeouts)" = 1 ]
  [ "$(st stop_blocks)" = 3 ]
  [ "$(escalations)" = 1 ]
  # The message gives the task's being ESCALATED as the reason, not the count and the limit.
  m=$(printf '%s' "$output" | jq -r .systemMessage)
  [[ "$m" == "Quorum: task 'demo' is already ESCALATED, so the Stop hook is letting this stop through."* ]]
  [[ "$m" != *"stop_block_limit"* ]]
  [[ "$m" != *"has marked"* ]]
  [[ "$m" == *"So far verification checks have failed 3 times in a row."* ]]
  [[ "$m" == *"fix the environment or the failing checks"* ]]
  # A failure after the limit was raised to 5 still lets the stop through.
  rm "$SV/slow"
  CLAUDE_PLUGIN_OPTION_STOP_BLOCK_LIMIT=5 CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=30 run stop 3>&-
  [ "$status" -eq 0 ]
  [ "$(st status)" = ESCALATED ]
  [ "$(st stop_blocks)" = 4 ]
  [ "$(escalations)" = 1 ]
  # Escalated by timeouts: one more timed-out stop names the timeouts and their counter, with the timeout advice.
  "$BIN/quorum-state" --task demo set status BUILDING
  "$BIN/quorum-state" --task demo clear escalated_from
  "$BIN/quorum-state" --task demo clear escalated_cause
  zero; "$BIN/quorum-state" --task demo set stop_timeouts 2
  : > "$SV/slow"; rm -f "$SV/gc"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  gone "$SV/gc"
  [ "$status" -eq 0 ]
  [ "$(st escalated_cause)" = timeout ]
  [ "$(st stop_timeouts)" = 3 ]
  rm -f "$SV/gc"
  CLAUDE_PLUGIN_OPTION_VERIFY_TIMEOUT_S=1 run stop 3>&-
  gone "$SV/gc"
  [ "$status" -eq 0 ]
  [ "$(st stop_timeouts)" = 4 ]
  [ "$(st stop_blocks)" = 0 ]
  m=$(printf '%s' "$output" | jq -r .systemMessage)
  [[ "$m" == *"already ESCALATED"*"So far verify-completion.sh timed out 4 times in a row."* ]]
  [[ "$m" == *"verify_timeout_s"* ]]
  [[ "$m" != *"fix the environment or the failing checks"* ]]
}

@test "the stop key covers the plugin version" {
  counting_check
  echo one > t.txt; git add t.txt; commit -m t
  must_rerun; must_skip
  # A copy of the plugin at the same version skips, so only the version can make the next stop rerun.
  plugin="$BATS_TEST_TMPDIR/plugin"
  mkdir -p "$plugin"
  cp -R "$REPO_ROOT/hooks" "$REPO_ROOT/bin" "$REPO_ROOT/libexec" "$REPO_ROOT/.claude-plugin" "$plugin/"
  copy_stop() { echo '{"hook_event_name":"Stop","stop_hook_active":false}' | "$plugin/hooks/stop-verify.sh"; }
  must_skip copy_stop
  jq '.version = "999.0.0"' "$REPO_ROOT/.claude-plugin/plugin.json" > "$plugin/.claude-plugin/plugin.json"
  must_rerun copy_stop; must_skip copy_stop
  must_rerun
}

@test "the stop key covers the tree's path: a copy of the repo with the same stamp reruns the checks" {
  counting_check
  echo one > t.txt; git add t.txt; commit -m t
  must_rerun; must_skip
  cp -R "$WORK" "$BATS_TEST_TMPDIR/copy"
  cd "$BATS_TEST_TMPDIR/copy"
  export CLAUDE_PROJECT_DIR="$BATS_TEST_TMPDIR/copy"
  [ "$(cat .tasks/demo/verify-pass)" = "$(cat "$WORK/.tasks/demo/verify-pass")" ]
  must_rerun; must_skip
}

@test "a tree changed while the checks ran stores no stamp" {
  echo one > t.txt; git add t.txt; commit -m t
  counting_check
  must_rerun; must_skip
  counting_check 'echo more >> t.txt; '
  must_rerun
  [ ! -e .tasks/demo/verify-pass ]
  must_rerun
  [ ! -e .tasks/demo/verify-pass ]
}

# bounded_stop: run one stop in the background, kill it after 10 s, and fail if it had to. Sets rc and ran.
bounded_stop() {
  local n pid i
  n=$(runs)
  stop > "$BATS_TEST_TMPDIR/stop.out" 2>&1 &
  pid=$!
  for i in $(seq 1 100); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
  if kill -0 "$pid" 2>/dev/null; then
    pkill -TERM -P "$pid" 2>/dev/null; kill -TERM "$pid" 2>/dev/null
    echo "the stop hook was still running after 10 s"
    return 1
  fi
  rc=0; wait "$pid" || rc=$?
  ran=no; [ "$(runs)" = "$n" ] || ran=yes
}

@test "an untracked link to a directory, an unreadable file and a FIFO never crash the stop hook" {
  counting_check
  mkdir d; echo x > d/f; git add d; commit -m d
  check_entry() {
    bounded_stop; [ "$rc" -eq 0 ]
    bounded_stop; [ "$rc" -eq 0 ]; second=$ran
    bounded_stop; [ "$rc" -eq 0 ]; [ "$ran" = "$second" ]
    bounded_stop; [ "$rc" -eq 0 ]; [ "$ran" = "$second" ]
  }
  # The link needs ln -s to make one: where it copies (Git Bash without the right to make symlinks), not this part.
  if ln_links; then
    ln -s d dl
    check_entry
    rm dl
  fi
  echo secret > unreadable
  if deny_read unreadable; then
    check_entry
    allow_read unreadable
  fi
  rm unreadable
  mkfifo ff
  check_entry
}

@test "a nested repo, a dirty submodule or a quoted file name turns the skip off" {
  counting_check
  must_rerun; must_skip
  git init -q nested
  must_rerun; must_rerun
  rm -rf nested
  must_rerun; must_skip
  git init -q "$BATS_TEST_TMPDIR/src"
  echo s > "$BATS_TEST_TMPDIR/src/s.txt"
  git -C "$BATS_TEST_TMPDIR/src" add s.txt
  git -C "$BATS_TEST_TMPDIR/src" -c user.name=t -c user.email=t@example.com commit -q -m s
  git -c protocol.file.allow=always submodule add -q "$BATS_TEST_TMPDIR/src" mod
  commit -m mod
  must_rerun; must_skip
  echo edited >> mod/s.txt
  must_rerun; must_rerun
  git -C mod checkout -q -- s.txt
  must_rerun; must_skip
  # A leading " (NTFS holds no " in a name, so not on Windows).
  if ! on_windows; then
    touch a '"a"'
    must_rerun; must_rerun
  fi
}

@test "the key reads untracked links and modes in the checks' tree when the session's cwd is a subdirectory" {
  counting_check
  # The link parts need ln -s to make a link, and the mode part git to track the exec bit: on Git Bash without the
  # right to make symlinks, and in Git for Windows, which doesn't track it, only the rest runs.
  links=no; if ln_links; then links=yes; fi
  mkdir sub; echo x > x
  if [ "$links" = yes ]; then ln -s a l; fi
  stop_in_sub() { jq -n --arg c "$WORK/sub" '{hook_event_name: "Stop", stop_hook_active: false, cwd: $c}' | "$HOOKS/stop-verify.sh"; }
  must_rerun stop_in_sub; must_skip stop_in_sub
  if git_filemode; then
    chmod +x x
    must_rerun stop_in_sub; must_skip stop_in_sub
  fi
  if [ "$links" = yes ]; then
    ln -sfn b l
    must_rerun stop_in_sub; must_skip stop_in_sub
  fi
}

# idle_beside_demo: .active names idle (PLANNING); demo (BUILDING) is named only by sess-a's pointer.
idle_beside_demo() {
  "$BIN/quorum-state" --task idle init MEDIUM PLANNING >/dev/null
  "$BIN/quorum-active-task" --set idle
  mkdir -p .tasks/.active-sessions
  printf 'demo\n' > .tasks/.active-sessions/sess-a
  touch .fail
}
stop_as() {
  echo "{\"hook_event_name\":\"Stop\",\"stop_hook_active\":false,\"session_id\":\"$1\"}" | "$HOOKS/stop-verify.sh"
}

@test "session: hook stop-verify: the stdin session_id selects the session's pointer" {
  idle_beside_demo
  run stop_as sess-a
  [ "$status" -eq 2 ]
  [[ "$output" == *"'demo'"* ]]
}

@test "session: hook stop-verify: no session_id resolves .tasks/.active" {
  "$BIN/quorum-state" --task idle init MEDIUM PLANNING >/dev/null
  mkdir -p .tasks/.active-sessions
  printf 'idle\n' > .tasks/.active-sessions/sess-a
  touch .fail
  run stop
  [ "$status" -eq 2 ]
  [[ "$output" == *"'demo'"* ]]
}

@test "session: hook stop-verify: a stdin session_id with no pointer resolves .tasks/.active" {
  idle_beside_demo
  "$BIN/quorum-active-task" --set demo
  printf 'idle\n' > .tasks/.active-sessions/sess-b
  run stop_as sess-z
  [ "$status" -eq 2 ]
  [[ "$output" == *"'demo'"* ]]
  [ ! -e .tasks/.active-sessions/sess-z ]
}

@test "session: hook stop-verify: a valid CLAUDE_CODE_SESSION_ID beats the stdin session_id" {
  idle_beside_demo
  printf 'idle\n' > .tasks/.active-sessions/sess-b
  export CLAUDE_CODE_SESSION_ID=sess-a
  run stop_as sess-b
  [ "$status" -eq 2 ]
  [[ "$output" == *"'demo'"* ]]
}

@test "session: hook stop-verify: an invalid CLAUDE_CODE_SESSION_ID gives way to the stdin session_id" {
  idle_beside_demo
  export CLAUDE_CODE_SESSION_ID=../x
  run stop_as sess-a
  [ "$status" -eq 2 ]
  [[ "$output" == *"'demo'"* ]]
}

# A session opened on a non-git folder above the repo: CLAUDE_PROJECT_DIR is that folder ($PARENT, from nest_repo),
# the hook runs from it, and the input names session s1 and the repo as its cwd.
stop_above() {
  jq -n --arg c "$WORK" '{hook_event_name: "Stop", stop_hook_active: false, session_id: "s1", cwd: $c}' \
    | (cd "$PARENT" && CLAUDE_PROJECT_DIR="$PARENT" "$HOOKS/stop-verify.sh")
}

@test "a project folder above the repo still runs the checks at Stop" {
  nest_repo
  mkdir -p .tasks/.active-sessions; printf 'demo\n' > .tasks/.active-sessions/s1
  touch .fail
  run stop_above
  [ "$status" -eq 2 ]
  [[ "$output" == *"task 'demo'"* ]]
}

@test "a nested repo without this session's pointer: Stop runs none of its scripts" {
  nest_repo
  git checkout -q -b feat/x
  "$BIN/quorum-state" --task x init HIGH BUILDING >/dev/null
  printf 'touch "%s/ran"\nexit 1\n' "$BATS_TEST_TMPDIR" > .claude/hooks/verify-completion.sh
  # The id also in the environment, as Claude Code sets it in a hook: then only the pointer gate stops the repo
  # from becoming the root (with the id in the input only, task_session finds no pointer and passes no id).
  export CLAUDE_CODE_SESSION_ID=s1
  run stop_above
  [ "$status" -eq 0 ]
  [ ! -e "$BATS_TEST_TMPDIR/ran" ]
}
