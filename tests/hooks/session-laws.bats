#!/usr/bin/env bats
load ../helpers
# The compact cases use the fixtures in compact-fixtures.bash (cf_task, cf_pointer, cf_run, cf_map, cf_input, cr_jq,
# cf_snap), shared with tests/hooks/pre-compact.bats.
load compact-fixtures

setup() { make_repo; }
teardown() { cleanup_repo; }

ctx() { echo '{"hook_event_name":"SessionStart","source":"startup"}' | CLAUDE_PROJECT_DIR="$1" "$HOOKS/session-laws.sh" | jq -r '.hookSpecificOutput.additionalContext'; }

@test "prints valid SessionStart JSON with the four laws" {
  run bash -c "echo '{}' | CLAUDE_PROJECT_DIR='$WORK' '$HOOKS/session-laws.sh' | jq -e '.hookSpecificOutput.hookEventName == \"SessionStart\"'"
  [ "$status" -eq 0 ]
  run ctx "$WORK"
  [[ "$output" == *"Proof before \"done\""* ]]
  [[ "$output" == *"Branch hygiene"* ]]
  [[ "$output" == *"REVIEW.md"* ]]
  [[ "$output" == *"files it imports with @"* ]] || return 1   # bash 3.2 ignores a failed [[ ]] mid-test
  [[ "$output" == *"4. Root cause before fixes"* ]]
}

@test "suggests init-pipeline in a git repo without REVIEW.md" {
  run ctx "$WORK"
  [[ "$output" == *"/quorum:init-pipeline"* ]]
}

@test "no suggestion once REVIEW.md exists" {
  touch "$WORK/REVIEW.md"
  run ctx "$WORK"
  [[ "$output" != *"/quorum:init-pipeline"* ]]
}

@test "no suggestion outside a git repo" {
  plain="$(mktemp -d)"
  run ctx "$plain"
  [[ "$output" != *"/quorum:init-pipeline"* ]]
  rm -rf "$plain"
}

@test "stays short: under 15 lines" {
  run ctx "$WORK"
  [ "${#lines[@]}" -lt 15 ]
}

@test "hooks.json registers the hook and the script exists" {
  run jq -r '.hooks.SessionStart[0].hooks[0].command' "$HOOKS/hooks.json"
  [[ "$output" == *"/hooks/session-laws.sh"* ]]
  [ -x "$HOOKS/session-laws.sh" ]
}

# own-marker tests: a closed app session keeps its markers, so a reopened one hears of its own.
# own_ctx SOURCE SID [CWD]: the hook's additionalContext for that input, with CLAUDE_PROJECT_DIR as the caller set it.
own_ctx() {
  jq -n --arg s "$1" --arg i "$2" --arg c "${3:-}" '{hook_event_name: "SessionStart"} + (if $s == "" then {} else {source: $s} end) + {session_id: $i, cwd: $c}' \
    | "$HOOKS/session-laws.sh" | jq -r '.hookSpecificOutput.additionalContext'
}
run_marker() { mkdir -p "$WORK/.tasks/.run-sessions"; printf '2026-12-01 10:00\nslug some-task\nyes\n' > "$WORK/.tasks/.run-sessions/${1:-s-1}"; }
map_marker() { mkdir -p "$WORK/.tasks/.map-sessions"; printf 'some-map\n' > "$WORK/.tasks/.map-sessions/${1:-s-1}"; }

@test "session-laws: own marker: resume with a run marker adds its line" {
  run_marker
  export CLAUDE_PROJECT_DIR="$WORK"
  run own_ctx resume s-1
  [[ "$output" == *"This session still holds a run marker from 2026-12-01 10:00 for some-task: resume that work, or if it is over, run quorum-run leave s-1."* ]]
}

@test "session-laws: own marker: startup with a run marker adds its line" {
  run_marker
  export CLAUDE_PROJECT_DIR="$WORK"
  run own_ctx startup s-1
  [[ "$output" == *"run marker from 2026-12-01 10:00 for some-task"*"quorum-run leave s-1"* ]]
}

@test "session-laws: own marker: a map marker adds a line naming quorum-map leave" {
  map_marker
  export CLAUDE_PROJECT_DIR="$WORK"
  run own_ctx resume s-1
  [[ "$output" =~ "This session still holds a map marker from "[0-9]{4}-[0-9]{2}-[0-9]{2}" "[0-9]{2}:[0-9]{2}" for some-map: resume that work, or if it is over, run quorum-map leave s-1." ]]
}

@test "session-laws: own marker: with both markers the run line comes first" {
  map_marker
  run_marker
  export CLAUDE_PROJECT_DIR="$WORK"
  run own_ctx resume s-1
  run_at=${output%%run marker*}; map_at=${output%%map marker*}
  [[ "$output" == *"run marker"* && "$output" == *"map marker"* ]]
  [ "${#run_at}" -lt "${#map_at}" ]
}

@test "session-laws: own marker: compact and clear add no line" {
  run_marker
  map_marker
  export CLAUDE_PROJECT_DIR="$WORK"
  for src in compact clear ''; do
    run own_ctx "$src" s-1
    [[ "$output" != *"still holds"* ]] || return 1
    [[ "$output" == *"Quorum laws"* ]] || return 1
  done
}

@test "session-laws: own marker: no marker, or an invalid session_id, adds no line" {
  export CLAUDE_PROJECT_DIR="$WORK"
  run own_ctx resume s-1
  [[ "$output" != *"still holds"* ]]
  mkdir -p "$WORK/.tasks/.run-sessions"
  printf '2026-12-01 10:00\nslug some-task\n' > "$WORK/.tasks/x"   # one level above the run-sessions folder
  run own_ctx resume ../x
  [[ "$output" != *"still holds"* ]]
}

@test "session-laws: own marker: an unreadable time and slug read as -" {
  mkdir -p "$WORK/.tasks/.run-sessions"
  echo garbage > "$WORK/.tasks/.run-sessions/s-1"
  export CLAUDE_PROJECT_DIR="$WORK"
  run own_ctx resume s-1
  [[ "$output" == *"run marker from - for -: "* ]]
}

@test "session-laws: own marker: the folder is CLAUDE_PROJECT_DIR, else the input's cwd" {
  run_marker
  unset CLAUDE_PROJECT_DIR
  run bash -c 'cd / && jq -n --arg c "$1" "{source: \"resume\", session_id: \"s-1\", cwd: \$c}" | "$2/session-laws.sh" | jq -r .hookSpecificOutput.additionalContext' _ "$WORK" "$HOOKS"
  [[ "$output" == *"quorum-run leave s-1"* ]]
  mkdir "$BATS_TEST_TMPDIR/other"
  git -C "$BATS_TEST_TMPDIR/other" init -q
  export CLAUDE_PROJECT_DIR="$WORK"
  run own_ctx resume s-1 "$BATS_TEST_TMPDIR/other"
  [[ "$output" == *"quorum-run leave s-1"* ]]
}

@test "session-laws: own marker: the main tree is found from a subfolder and from a linked worktree" {
  run_marker
  mkdir "$WORK/sub"
  export CLAUDE_PROJECT_DIR="$WORK/sub"
  run own_ctx resume s-1
  [[ "$output" == *"quorum-run leave s-1"* ]]
  git worktree add -q -b side "$BATS_TEST_TMPDIR/wt"
  export CLAUDE_PROJECT_DIR="$BATS_TEST_TMPDIR/wt"
  run own_ctx resume s-1
  [[ "$output" == *"quorum-run leave s-1"* ]]
}

@test "session-laws: own marker: empty or invalid stdin still prints the laws and exits 0" {
  export CLAUDE_PROJECT_DIR="$WORK"
  for in in '' 'nope' '[]'; do
    run bash -c 'printf "%s" "$1" | "$2/session-laws.sh"' _ "$in" "$HOOKS"
    [ "$status" -eq 0 ]
    [[ "$(printf '%s' "$output" | jq -r .hookSpecificOutput.additionalContext)" == *"4. Root cause before fixes"* ]]
  done
}

@test "session-laws: own marker: the markers are still there afterwards" {
  run_marker
  map_marker
  export CLAUDE_PROJECT_DIR="$WORK"
  run own_ctx resume s-1
  [ -f "$WORK/.tasks/.run-sessions/s-1" ]
  [ -f "$WORK/.tasks/.map-sessions/s-1" ]
}

@test "session-laws: own marker: a resume with a run marker starts one git rev-parse" {
  run_marker
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  : > "$GIT_LOG"
  in=$(jq -n '{source: "resume", session_id: "s-1"}')
  run env -u QUORUM_GIT_USE -u QUORUM_GIT_PROBE CLAUDE_PROJECT_DIR="$WORK" PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" bash -c 'printf "%s" "$1" | "$2/session-laws.sh" | jq -r .hookSpecificOutput.additionalContext' _ "$in" "$HOOKS"
  [[ "$output" == *"quorum-run leave s-1"* ]]
  [ "$(grep -c rev-parse "$GIT_LOG")" -eq 1 ]
  [ "$(grep -vc -- --version "$GIT_LOG")" -eq 1 ]
}

# ---- the line after a compaction (libexec/compact-note.sh) ----

# laws: the hook's output for a startup with no session, on the current PATH: the laws alone.
laws() {
  echo '{"source":"startup"}' | env -u CLAUDE_CODE_SESSION_ID CLAUDE_PROJECT_DIR="$WORK" "$HOOKS/session-laws.sh" |
    jq -r '.hookSpecificOutput.additionalContext' | tr -d '\r'   # jq on Windows ends its lines with CR LF
}
# sl ID SOURCE: the hook's context for session ID and SOURCE in $WORK, in $got, and its exit status in $rc.
sl() {
  cf_input "$BATS_TEST_TMPDIR/in.json" "$1" "$WORK" "$2"
  got=$(env -u CLAUDE_CODE_SESSION_ID CLAUDE_PROJECT_DIR="$WORK" "$HOOKS/session-laws.sh" < "$BATS_TEST_TMPDIR/in.json" |
    jq -r '.hookSpecificOutput.additionalContext' | tr -d '\r'; exit "${PIPESTATUS[0]}") && rc=0 || rc=$?
}
# expect_line LINE: the context is the laws, a newline and LINE; with no LINE, the laws alone. No file under .tasks
# changed since `before=$(cf_snap)`.
expect_line() {
  local ref; ref=$(laws)
  [ "$rc" -eq 0 ] || return 1
  if [ -n "${1:-}" ]; then [ "$got" = "$ref"$'\n'"$1" ] || return 1
  else [ "$got" = "$ref" ] || return 1; fi
  [ "$(cf_snap)" = "$before" ] || return 1
}

@test "session-laws: compact a pointer and a map marker give the task's line" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo; cf_map s1 big
  before=$(cf_snap)
  sl s1 compact
  expect_line 'Context compacted · demo at IN_REVIEW · next /quorum:review-loop'
}

# shown: what the hook shows the person for session s1 and SOURCE ($1): its systemMessage, or `none`.
shown() {
  cf_input "$BATS_TEST_TMPDIR/in.json" s1 "$WORK" "$1"
  env -u CLAUDE_CODE_SESSION_ID CLAUDE_PROJECT_DIR="$WORK" "$HOOKS/session-laws.sh" < "$BATS_TEST_TMPDIR/in.json" |
    jq -r '.systemMessage // "none"' | tr -d '\r'
}

@test "session-laws: compact shows the person the task and its stage in plain words" {
  cf_map s1 big
  [ "$(shown compact)" = 'Chat shortened · the big map goes on' ]
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  [ "$(shown compact)" = 'Chat shortened · demo goes on at Review, round 1' ]
  cf_task demo ESCALATED
  [ "$(shown compact)" = 'Chat shortened · demo goes on' ]
  [ "$(shown resume)" = none ]
}

@test "session-laws: compact PLANNING gives /quorum:plan" {
  cf_task demo PLANNING; cf_pointer s1 demo
  before=$(cf_snap)
  sl s1 compact
  expect_line 'Context compacted · demo at PLANNING · next /quorum:plan'
}

@test "session-laws: compact BUILDING gives /quorum:run" {
  cf_task demo BUILDING; cf_pointer s1 demo
  before=$(cf_snap)
  sl s1 compact
  expect_line 'Context compacted · demo at BUILDING · next /quorum:run'
}

@test "session-laws: compact a run marker and a pointer at IN_REVIEW give /quorum:run" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo; cf_run s1 yes
  before=$(cf_snap)
  sl s1 compact
  expect_line 'Context compacted · demo at IN_REVIEW · next /quorum:run'
}

@test "session-laws: compact a run marker with no task says the run continues" {
  cf_run s1 yes
  before=$(cf_snap)
  sl s1 compact
  expect_line 'Context compacted · the run continues · next /quorum:run'
}

@test "session-laws: compact a map marker alone names the map" {
  cf_map s1 big
  before=$(cf_snap)
  sl s1 compact
  expect_line 'Context compacted · map big · next /quorum:map big'
}

@test "session-laws: compact an unreadable status reads at ?" {
  mkdir -p .tasks/demo; printf 'no front matter\n' > .tasks/demo/state.md; cf_pointer s1 demo
  before=$(cf_snap)
  sl s1 compact
  expect_line 'Context compacted · demo at ? · next /quorum:run'
}

@test "session-laws: compact a map marker Bad/Map alone gives the laws alone" {
  mkdir -p .tasks/.map-sessions .tasks/map-Bad; printf 'Bad/Map\n' > .tasks/.map-sessions/s1
  before=$(cf_snap)
  sl s1 compact
  expect_line
}

@test "session-laws: compact with no pointer, run or map gives the laws alone" {
  cf_task demo IN_REVIEW; cf_pointer other demo
  before=$(cf_snap)
  sl s1 compact
  expect_line
}

@test "session-laws: compact only a compact source gets the line (startup, resume, clear)" {
  local src
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  before=$(cf_snap)
  for src in startup resume clear; do
    sl s1 "$src"
    expect_line || { echo "source $src got the line or changed files: $got" >&2; return 1; }
  done
}

@test "session-laws: compact a bad session id gives the laws alone" {
  cf_task demo IN_REVIEW; cf_pointer other demo
  printf '%s\n' demo > .tasks/x
  before=$(cf_snap)
  sl '../x' compact
  expect_line
}

@test "session-laws: compact input that is not JSON gives the laws alone and exits 0" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  before=$(cf_snap)
  got=$(printf 'not json' | env CLAUDE_CODE_SESSION_ID=s1 CLAUDE_PROJECT_DIR="$WORK" "$HOOKS/session-laws.sh" |
    jq -r '.hookSpecificOutput.additionalContext' | tr -d '\r'; exit "${PIPESTATUS[0]}") && rc=0 || rc=$?
  expect_line
}

@test "session-laws: compact a git that exits 1 gives the laws alone and exits 0" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  before=$(cf_snap)
  mkdir -p "$BATS_TEST_TMPDIR/stub"
  printf '#!/bin/sh\nexit 1\n' > "$BATS_TEST_TMPDIR/stub/git"; chmod +x "$BATS_TEST_TMPDIR/stub/git"
  PATH="$BATS_TEST_TMPDIR/stub:$PATH"
  sl s1 compact
  expect_line
}

@test "session-laws: compact a CR LF jq gives the same IN_REVIEW line" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  before=$(cf_snap)
  cr_jq
  PATH="$BATS_TEST_TMPDIR/crshim:$PATH"
  sl s1 compact
  expect_line 'Context compacted · demo at IN_REVIEW · next /quorum:review-loop'
}

# Fails if a subagent's own compaction is told the session's next command, or shows the person "Chat shortened".
@test "session-laws: compact in a subagent gives the laws alone" {
  cf_task demo BUILDING; cf_pointer s1 demo
  out=$(jq -n --arg cwd "$WORK" '{session_id: "s1", cwd: $cwd, source: "compact", agent_id: "a1", agent_type: "quorum:builder"}' \
    | CLAUDE_PROJECT_DIR="$WORK" "$HOOKS/session-laws.sh")
  [ "$(printf '%s' "$out" | jq 'has("systemMessage")')" = false ]
  printf '%s' "$out" | grep -qF 'Quorum laws' || return 1
  ! printf '%s' "$out" | grep -qF 'Context compacted' || return 1
}
