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

# The reason the session ended. A clear (`clear`, or `other` from the desktop app) keeps every file for the next
# session to adopt; every other reason cleans up as before. s1 has a pointer, both markers and an old usage row.
reason_files() {
  pointers s1
  mkdir -p .tasks/.usage; printf '# quorum-usage 1\nold\n' > .tasks/.usage/s1.tsv
  mkdir -p .tasks/.cleared-sessions
  printf 'line x\n' > .tasks/.cleared-sessions/s1; printf 'line y\n' > .tasks/.cleared-sessions/s2
}
# reason_input ID REASON: the hook's stdin in $IN, with the usage fixture as the transcript; REASON - leaves it out.
reason_input() {
  IN="$BATS_TEST_TMPDIR/in.json"
  jq -n --arg s "$1" --arg c "$WORK" --arg t "$REPO_ROOT/$F/dedup.jsonl" --arg r "$2" \
    '{session_id: $s, cwd: $c, transcript_path: $t, hook_event_name: "SessionEnd"} + (if $r == "-" then {} else {reason: $r} end)' > "$IN"
}
# The files a clear must leave as they were: every path under .tasks, then the four files' text.
snap() {
  find .tasks | LC_ALL=C sort
  for f in .tasks/.active-sessions/s1 .tasks/.map-sessions/s1 .tasks/.run-sessions/s1 .tasks/.usage/s1.tsv; do
    printf '== %s\n' "$f"; cat "$f"
  done
}
# stub_plugin: a copy of the hook in $P, whose bin/ holds quorum-* stubs that log each call to $STUB_LOG and then run
# the real helper, and a counting git in $SHIM (calls in $GIT_LOG).
stub_plugin() {
  local name
  P="$BATS_TEST_TMPDIR/plugin"; mkdir -p "$P/hooks" "$P/libexec" "$P/bin"
  cp "$HOOKS/session-end.sh" "$HOOKS/usage-scan.sh" "$P/hooks/"
  cp "$REPO_ROOT/libexec/git-probe.sh" "$P/libexec/"
  STUB_LOG="$BATS_TEST_TMPDIR/stub.log"; : > "$STUB_LOG"
  for name in quorum-active-task quorum-map quorum-run quorum-git quorum-session quorum-state; do
    printf '#!/bin/sh\nprintf "%%s %%s\\n" "%s" "$*" >> "%s"\nexec "%s/%s" "$@"\n' "$name" "$STUB_LOG" "$BIN" "$name" > "$P/bin/$name"
    chmod +x "$P/bin/$name"
  done
  SHIM="$BATS_TEST_TMPDIR/shim"; git_shim "$SHIM"
  GIT_LOG="$BATS_TEST_TMPDIR/git.log"; : > "$GIT_LOG"
}
# kept REASON: the hook copy ends s1 with REASON and the stubs first on PATH; every file stays and nothing is called.
kept() {
  reason_files; stub_plugin; reason_input s1 "$1"
  before=$(snap)
  run env -u QUORUM_GIT_USE -u QUORUM_GIT_PROBE GIT_LOG="$GIT_LOG" PATH="$SHIM:$P/bin:$PATH" \
    QUORUM_GIT_CANDIDATES="$SHIM/git" bash -c '"$1" < "$2"' _ "$P/hooks/session-end.sh" "$IN"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(snap)" = "$before" ]
  [ ! -s "$STUB_LOG" ]
  [ ! -s "$GIT_LOG" ]
}
# s1_gone: s1's pointer and markers are gone and s2's markers stay. One check a line: a test fails on a false check
# only when it is the last of a `&&` list.
s1_gone() {
  [ ! -e .tasks/.active-sessions/s1 ]
  [ ! -e .tasks/.map-sessions/s1 ]
  [ ! -e .tasks/.run-sessions/s1 ]
  [ -f .tasks/.map-sessions/s2 ]
  [ -f .tasks/.run-sessions/s2 ]
}
# cleaned REASON: the hook ends s1 with REASON; the pointer and markers go, s2's stay, and the usage row is written.
cleaned() {
  reason_files; reason_input s1 "$1"
  run bash -c '"$1" < "$2"' _ "$HOOKS/session-end.sh" "$IN"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  s1_gone
  [ "$(sed -n 2p .tasks/.usage/s1.tsv | cut -f1)" = '(session)' ]
  [ "$(sed -n 2p .tasks/.usage/s1.tsv | cut -f5)" = 3 ]
}

@test "session-end: reason clear keeps every file and calls no git and no helper" { kept clear; }
@test "session-end: reason other keeps every file and calls no git and no helper" { kept other; }
@test "session-end: reason prompt_input_exit removes the session's files and writes its usage row" { cleaned prompt_input_exit; }
@test "session-end: cleared-record reason prompt_input_exit removes the session's record and leaves another's" {
  cleaned prompt_input_exit
  [ ! -e .tasks/.cleared-sessions/s1 ]
  [ -f .tasks/.cleared-sessions/s2 ]
}
@test "session-end: cleared-record reason clear keeps the record and calls no git" {
  kept clear
  [ -f .tasks/.cleared-sessions/s1 ] && [ -f .tasks/.cleared-sessions/s2 ]
}
@test "session-end: cleared-record reason other keeps the record and calls no git" {
  kept other
  [ -f .tasks/.cleared-sessions/s1 ] && [ -f .tasks/.cleared-sessions/s2 ]
}
@test "session-end: reason logout removes the session's files and writes its usage row" { cleaned logout; }
@test "session-end: reason resume removes the session's files and writes its usage row" { cleaned resume; }
@test "session-end: reason missing removes the session's files and writes its usage row" { cleaned -; }

# cr_jq: a jq first on PATH that ends each line it prints with CR LF, as jq does on Windows. awk, not sed: BSD sed
# reads \r as a plain r.
cr_jq() {
  local real; real=$(command -v jq); mkdir -p "$BATS_TEST_TMPDIR/crshim"
  # shellcheck disable=SC2016  # $0 and $@ are the shim's, not this shell's
  { printf '#!/bin/sh\n"%s" "$@" | ' "$real"; printf '%s\n' 'awk '\''{ sub(/\r+$/, ""); printf "%s\r\n", $0 }'\'; } \
    > "$BATS_TEST_TMPDIR/crshim/jq"
  chmod +x "$BATS_TEST_TMPDIR/crshim/jq"
}

@test "session-end: reason logout with a CR after each jq line removes the session's files" {
  reason_files; reason_input s1 logout; cr_jq
  run env PATH="$BATS_TEST_TMPDIR/crshim:$PATH" bash -c '"$1" < "$2"' _ "$HOOKS/session-end.sh" "$IN"
  [ "$status" -eq 0 ]
  s1_gone
}

@test "session-end: reason clear with a CR after each jq line keeps every file" {
  reason_files; reason_input s1 clear; cr_jq
  before=$(snap)
  run env PATH="$BATS_TEST_TMPDIR/crshim:$PATH" bash -c '"$1" < "$2"' _ "$HOOKS/session-end.sh" "$IN"
  [ "$status" -eq 0 ]
  [ "$(snap)" = "$before" ]
}

@test "the map tasks the session took and never started go back, and only its own" {
  printf '1. One · tier: LOW · blocked by: none · decisions: none\n2. Two · tier: LOW · blocked by: none · decisions: none\n' > .tasks/map-billing/tasks.md
  "$BIN/quorum-map" --map billing claim-task 1 s1
  "$BIN/quorum-map" --map billing claim-task 2 s2
  run end s1; [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$("$BIN/quorum-map" --map billing tasks | cut -f1-2 | tr '\t\n' ' |')" = "1 ready|2 claimed|" ]
}
