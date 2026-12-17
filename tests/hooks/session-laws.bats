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
