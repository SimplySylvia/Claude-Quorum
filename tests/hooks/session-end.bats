#!/usr/bin/env bats
load ../helpers

# A repo with a map, two map sessions, and two run sessions; the hook ends only the session that ended.
setup() {
  make_repo
  "$BIN/quorum-map" --map billing init "Usage billing" >/dev/null
  "$BIN/quorum-map" enter s1 billing
  "$BIN/quorum-map" enter s2 billing
  "$BIN/quorum-run" enter s1
  "$BIN/quorum-run" enter s2
}
teardown() { cleanup_repo; }

end() { jq -n --arg s "$1" --arg c "${2:-$WORK}" '{session_id: $s, cwd: $c, hook_event_name: "SessionEnd", reason: "prompt_input_exit"}' | "$HOOKS/session-end.sh"; }

@test "the session that ended leaves its map session, and only its own" {
  run end s1; [ "$status" -eq 0 ]; [ -z "$output" ]
  [ ! -e .tasks/.map-sessions/s1 ] && [ ! -e .tasks/.run-sessions/s1 ]
  [ -f .tasks/.map-sessions/s2 ] && [ -f .tasks/.run-sessions/s2 ]
}

@test "it finds the marker from a subdirectory" {
  mkdir -p app
  run end s1 "$WORK/app"; [ "$status" -eq 0 ]
  [ ! -e .tasks/.map-sessions/s1 ]
}

@test "a session with no map session, a bad id, or no repo is left alone, and nothing is created" {
  rm -rf .tasks/.map-sessions .tasks/.run-sessions
  run end s3;               [ "$status" -eq 0 ]; [ ! -e .tasks/.map-sessions ] && [ ! -e .tasks/.run-sessions ]
  run end '../map-billing'; [ "$status" -eq 0 ]; [ -f .tasks/map-billing/map.md ]
  run end s1 "$BATS_TEST_TMPDIR"; [ "$status" -eq 0 ]
  run bash -c "printf 'not json' | '$HOOKS/session-end.sh'"; [ "$status" -eq 0 ]
}

@test "a session with only a run session leaves it" {
  "$BIN/quorum-map" leave s1
  run end s1; [ "$status" -eq 0 ]
  [ ! -e .tasks/.run-sessions/s1 ] && [ -f .tasks/.run-sessions/s2 ]
}

@test "a run that stopped escalated and kept its marker leaves it when the session ends" {
  "$BIN/quorum-run" escalated s1
  [ "$(sed -n 2p .tasks/.run-sessions/s1)" = "escalated" ]
  run end s1; [ "$status" -eq 0 ]
  [ ! -e .tasks/.run-sessions/s1 ] && [ -f .tasks/.run-sessions/s2 ]
}

@test "session-end probes git once for its children" {
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"; export GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  : > "$GIT_LOG"
  run env -u QUORUM_GIT_USE -u QUORUM_GIT_PROBE PATH="$SHIM:$PATH" QUORUM_GIT_CANDIDATES="$SHIM/git" bash -c 'jq -n --arg c "$1" '\''{session_id: "s1", cwd: $c, hook_event_name: "SessionEnd", reason: "prompt_input_exit"}'\'' | "$2/session-end.sh"' _ "$WORK" "$HOOKS"
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.map-sessions/s1 ] && [ ! -e .tasks/.run-sessions/s1 ]
  [ -f .tasks/.map-sessions/s2 ] && [ -f .tasks/.run-sessions/s2 ]
  [ "$(grep -c -- '--version' "$GIT_LOG")" -le 1 ]
}

# Per-session active-task pointers: one file per session id, line 1 the slug.
pointers() { mkdir -p .tasks/.active-sessions; for id in "$@"; do printf 'b\n' > ".tasks/.active-sessions/$id"; done; }

@test "session: hook session-end: removes the ended session's pointer and leaves another's" {
  pointers s1 s2
  run end s1; [ "$status" -eq 0 ]; [ -z "$output" ]
  [ ! -e .tasks/.active-sessions/s1 ] && [ -f .tasks/.active-sessions/s2 ]
}

@test "session: hook session-end: also removes the variable's pointer when it differs" {
  pointers s1 s2 s3
  CLAUDE_CODE_SESSION_ID=s3 run end s1; [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(ls .tasks/.active-sessions)" = "s2" ]
}

@test "session: hook session-end: an invalid stdin id removes nothing" {
  pointers s1 s2
  CLAUDE_CODE_SESSION_ID=s1 run end '../x'; [ "$status" -eq 0 ]
  [ -f .tasks/.active-sessions/s1 ] && [ -f .tasks/.active-sessions/s2 ]
}

# The session's own usage: counts only, written to .tasks/.usage/<session id>.tsv.
F=tests/fixtures/usage
ended() {
  jq -n --arg s "$1" --arg c "$WORK" --arg t "$2" \
    '{session_id: $s, cwd: $c, transcript_path: $t, hook_event_name: "SessionEnd", reason: "prompt_input_exit"}' \
    | "$HOOKS/session-end.sh"
}

@test "session: hook session-end: the session's own usage is recorded as one row" {
  run ended s1 "$REPO_ROOT/$F/dedup.jsonl"; [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(sed -n 1p .tasks/.usage/s1.tsv)" = '# quorum-usage 1' ]
  [ "$(sed -n 2p .tasks/.usage/s1.tsv | cut -f1)" = '(session)' ]
  [ "$(sed -n 2p .tasks/.usage/s1.tsv | cut -f5)" = 3   ]   # requests, counted once each
  [ "$(sed -n 2p .tasks/.usage/s1.tsv | cut -f8)" = 3000 ]  # cache read
  [ "$(wc -l < .tasks/.usage/s1.tsv)" -eq 2 ]
}

@test "session: hook session-end: a second end rewrites the row, it never doubles" {
  run ended s1 "$REPO_ROOT/$F/dedup.jsonl"
  run ended s1 "$REPO_ROOT/$F/dedup.jsonl"; [ "$status" -eq 0 ]
  [ "$(wc -l < .tasks/.usage/s1.tsv)" -eq 2 ]
  [ "$(sed -n 2p .tasks/.usage/s1.tsv | cut -f5)" = 3 ]
}

@test "session: hook session-end: each session is its own file" {
  run ended s1 "$REPO_ROOT/$F/dedup.jsonl"
  run ended s2 "$REPO_ROOT/$F/two-models.jsonl"; [ "$status" -eq 0 ]
  [ -f .tasks/.usage/s1.tsv ] && [ -f .tasks/.usage/s2.tsv ]
  [[ "$(sed -n 2p .tasks/.usage/s2.tsv)" == *+* ]]   # both models named
}

@test "session: hook session-end: no transcript, none to read, or nothing to count writes no file" {
  run end s1;                                    [ "$status" -eq 0 ]; [ ! -e .tasks/.usage ]
  run ended s1 "$WORK/gone.jsonl";               [ "$status" -eq 0 ]; [ ! -e .tasks/.usage ]
  run ended s1 "$REPO_ROOT/$F/no-turns.jsonl";   [ "$status" -eq 0 ]; [ ! -e .tasks/.usage/s1.tsv ]
  run ended s1 "$REPO_ROOT/$F/empty.jsonl";      [ "$status" -eq 0 ]; [ ! -e .tasks/.usage/s1.tsv ]
}

@test "session: hook session-end: usage comes last, so the markers are cleared either way" {
  run ended s1 "$REPO_ROOT/$F/corrupt.jsonl"; [ "$status" -eq 0 ]
  [ ! -e .tasks/.map-sessions/s1 ] && [ ! -e .tasks/.run-sessions/s1 ]
  [ -f .tasks/.usage/s1.tsv ]
}

@test "session: hook session-end: no part of the transcript's text reaches the row" {
  run ended s1 "$REPO_ROOT/$F/dedup.jsonl"
  run grep -c -i -E 'password|secret-token|hello|assistant' .tasks/.usage/s1.tsv
  [ "$output" = 0 ]
}

@test "session: hook session-end: a task's own usage is left alone" {
  mkdir -p .tasks/b; printf '# quorum-usage 1\nkeep\n' > .tasks/b/usage.tsv
  run ended s1 "$REPO_ROOT/$F/dedup.jsonl"; [ "$status" -eq 0 ]
  [ "$(sed -n 2p .tasks/b/usage.tsv)" = keep ]
}

@test "session: hook session-end: an id that isn't a plain name writes no usage file" {
  run ended '../escaped' "$REPO_ROOT/$F/dedup.jsonl"
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.usage ] && [ ! -e .tasks/../escaped.tsv ]
}
