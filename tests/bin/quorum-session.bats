#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

# A fake Claude Code config dir with one project's session log.
setup() {
  make_repo
  export CLAUDE_CONFIG_DIR="$WORK/.claude-config" CLAUDE_PROJECT_DIR="$WORK"
  LOGS="$CLAUDE_CONFIG_DIR/projects/$(printf '%s' "$WORK" | sed 's/[^A-Za-z0-9]/-/g')"
  mkdir -p "$LOGS"
  use() { jq -cn --arg id "$1" --arg n "$2" --argjson in "$3" '{type: "assistant", message: {content: [{type: "tool_use", id: $id, name: $n, input: $in}]}}'; }
  res() { jq -cn --arg id "$1" --argjson e "$2" --arg c "$3" '{type: "user", message: {content: [{type: "tool_result", tool_use_id: $id, is_error: $e, content: $c}]}}'; }
  {
    jq -cn '{type: "user", message: {content: "Please add the export command. My secret plan is here."}}'
    for i in 1 2 3; do use "r$i" Read '{"file_path":"app/report.py"}'; res "r$i" false "def main(): secret body"; done
    for i in 4 5 6 7 8 9; do use "g$i" Grep '{"pattern":"money"}'; res "g$i" false "app/report.py:3"; done
    use e1 Edit '{"file_path":"app/report.py"}'; res e1 false ok
    use b1 Bash '{"command":"make tset"}'; res b1 true $'Exit code 2\nmake: *** No rule to make target'
    use b2 Bash '{"command":"make tset"}'; res b2 true $'Exit code 2\nmake: *** No rule to make target'
    use b3 Bash '{"command":"cat .env"}'; res b3 true "BLOCKED BY QUORUM: .env holds credentials"
    use a1 Agent '{"subagent_type":"quorum:researcher","prompt":"x"}'; res a1 false done
  } > "$LOGS/s1.jsonl"
}
teardown() { cleanup_repo; }
qs() { "$BIN/quorum-session" "$@"; }
# reqs N [PREFIX]: N assistant lines with distinct keys; line I has requestId PREFIXI and uuid PREFIXuI (PREFIX r).
reqs() { local i; for i in $(seq 1 "$1"); do printf '{"type":"assistant","requestId":"%s%s","uuid":"%su%s"}\n' "${2:-r}" "$i" "${2:-r}" "$i"; done; }
# bnd: a compact_boundary line.
bnd() { printf '%s\n' '{"type":"system","subtype":"compact_boundary"}'; }
# gate ENV N ARGS...: run `requests --check ARGS` on a file of N requests, with CLAUDE_PLUGIN_OPTION_CLEAR_GATE set to
# ENV, or unset when ENV is "-".
gate() {
  local e=$1 n=$2; shift 2
  reqs "$n" > "$WORK/g.jsonl"
  if [ "$e" = - ]; then run env -u CLAUDE_PLUGIN_OPTION_CLEAR_GATE "$BIN/quorum-session" requests --check "$@" "$WORK/g.jsonl"
  else run env CLAUDE_PLUGIN_OPTION_CLEAR_GATE="$e" "$BIN/quorum-session" requests --check "$@" "$WORK/g.jsonl"; fi
}

@test "path finds a session by id, or this project's newest" {
  [ "$(qs path s1)" = "$LOGS/s1.jsonl" ]
  [ "$(qs path)" = "$LOGS/s1.jsonl" ]
  run qs path nope; [ "$status" -eq 1 ]
  run qs path '../x'; [ "$status" -eq 2 ]
  [ "$(qs list | cut -f1)" = s1 ]
  [ -z "$(qs list --since 2999-01-01)" ]
}

@test "summary counts tools, failures, blocks, rereads, and hunts, and never prints content" {
  run qs summary s1
  [ "$status" -eq 0 ]
  [[ "$output" == *$'tools\tGrep\t6'* ]]
  [[ "$output" == *$'tools\tRead\t3'* ]]
  [[ "$output" == *$'agents\tquorum:researcher\t1'* ]]
  [[ "$output" == *$'failed\tBash\t3'* ]]
  [ "$(printf '%s\n' "$output" | grep -c '^error')" -eq 1 ]
  [[ "$output" == *$'error\tBash\tExit code 2: make: *** No rule to make target'* ]]
  [[ "$output" == *$'blocked\tBLOCKED BY QUORUM\t1'* ]]
  [[ "$output" == *$'reread\tapp/report.py\t3'* ]]
  [[ "$output" == *$'hunt\t9\t1'* ]]
  [[ "$output" != *secret* ]]
}

@test "requests: count: repeated requestIds count once" {
  printf '{"type":"assistant","requestId":"%s","uuid":"u%s"}\n' a 1 a 2 b 3 b 4 b 5 > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 2 ]
}

@test "requests: count: no requestId, or a numeric one, counts by uuid" {
  printf '%s\n' '{"type":"assistant","requestId":"a","uuid":"u1"}' '{"type":"assistant","uuid":"u2"}' \
    '{"type":"assistant","requestId":7,"uuid":"u3"}' '{"type":"assistant","requestId":7,"uuid":"u4"}' \
    '{"type":"assistant","message":{}}' > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 4 ]
}

@test "requests: count: one boundary: only lines after it count" {
  { reqs 2 a; bnd; reqs 3 b; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 3 ]
}

@test "requests: count: two boundaries: only lines after the last count" {
  { reqs 2 a; bnd; reqs 3 b; bnd; reqs 1 c; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 1 ]
}

@test "requests: count: a requestId on both sides of a boundary counts once" {
  { printf '{"type":"assistant","requestId":"%s"}\n' a b; bnd; printf '{"type":"assistant","requestId":"a"}\n'; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 1 ]
}

@test "requests: count: an empty file prints 0" {
  : > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 0 ]
}

@test "requests: count: a boundary as the last line prints 0" {
  { reqs 3; bnd; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 0 ]
}

@test "requests: skip: a CR after each jq line changes nothing" {
  real=$(command -v jq); mkdir -p "$BATS_TEST_TMPDIR/shim"
  # awk, not sed: BSD sed reads \r as a plain r.
  # shellcheck disable=SC2016  # $0 and $@ are the shim's, not this shell's
  { printf '#!/bin/sh\n"%s" "$@" | ' "$real"; printf '%s\n' 'awk '\''{ sub(/\r+$/, ""); printf "%s\r\n", $0 }'\'; } \
    > "$BATS_TEST_TMPDIR/shim/jq"
  chmod +x "$BATS_TEST_TMPDIR/shim/jq"
  { reqs 2 a; bnd; reqs 1 b; } > "$WORK/t.jsonl"
  run env PATH="$BATS_TEST_TMPDIR/shim:$PATH" "$BIN/quorum-session" requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 1 ]
}

@test "requests: skip: corrupt first and middle lines" {
  { echo '{bad'; reqs 1 a; echo '{bad'; reqs 1 b; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 2 ]
}

@test "requests: skip: non-object JSON and a non-string type" {
  { printf '%s\n' 42 null '"x"' '{"type":["assistant"],"requestId":"t"}'; reqs 1 a; printf '%s\n' '[1]'; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 1 ]
}

@test "requests: skip: a line with unicode text counts" {
  { echo '{bad'; reqs 1 a; echo '{bad'; printf '%s\n' 42 null
    printf '%s\n' '{"type":"assistant","requestId":"b","message":{"content":[{"type":"text","text":"héllo 日本"}]}}'; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 2 ]
}

@test "requests: skip: a whole last line with no newline counts" {
  { reqs 2; printf '%s' '{"type":"assistant","requestId":"z","uuid":"zu"}'; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 3 ]
}

@test "requests: skip: a cut-short last line is skipped" {
  { reqs 2; printf '%s' '{"type":"assistant","requestId":"z'; } > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 2 ]
}

@test "requests: file: a FILE path is read, one holding a space too" {
  reqs 1 > "$WORK/t.jsonl"
  run qs requests "$WORK/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 1 ]
  mkdir -p "$WORK/my logs"; reqs 2 > "$WORK/my logs/t.jsonl"
  run qs requests "$WORK/my logs/t.jsonl"
  [ "$status" -eq 0 ]; [ "$output" = 2 ]
}

@test "requests: file: a file wins over an id of the same name" {
  reqs 2 > "$WORK/s2"; reqs 1 > "$LOGS/s2.jsonl"
  cd "$WORK"
  run qs requests s2
  [ "$status" -eq 0 ]; [ "$output" = 2 ]
}

@test "requests: file: an id in this project's folder comes first" {
  mkdir -p "$CLAUDE_CONFIG_DIR/projects/-other"
  reqs 3 > "$LOGS/s3.jsonl"; reqs 1 > "$CLAUDE_CONFIG_DIR/projects/-other/s3.jsonl"
  run qs requests s3
  [ "$status" -eq 0 ]; [ "$output" = 3 ]
}

@test "requests: file: an id in another project's folder is found" {
  mkdir -p "$CLAUDE_CONFIG_DIR/projects/-other"
  reqs 1 > "$CLAUDE_CONFIG_DIR/projects/-other/s4.jsonl"
  run qs requests s4
  [ "$status" -eq 0 ]; [ "$output" = 1 ]
}

@test "requests: file: no argument reads CLAUDE_CODE_SESSION_ID's log" {
  reqs 3 > "$LOGS/s3.jsonl"
  touch -t 200001010000 "$LOGS/s3.jsonl"  # older than s1.jsonl, so reading the newest log prints 0
  run env CLAUDE_CODE_SESSION_ID=s3 "$BIN/quorum-session" requests
  [ "$status" -eq 0 ]; [ "$output" = 3 ]
}

@test "requests: file: with no id the newest log is never read" {
  [ -f "$LOGS/s1.jsonl" ]
  run --separate-stderr env -u CLAUDE_CODE_SESSION_ID "$BIN/quorum-session" requests
  [ "$status" -eq 1 ]; [ -z "$output" ]
}

@test "requests: fail: a missing transcript exits 1, with --check too" {
  run --separate-stderr qs requests nope
  [ "$status" -eq 1 ]; [ -z "$output" ]
  run --separate-stderr qs requests --check nope
  [ "$status" -eq 1 ]; [ -z "$output" ]
}

@test "requests: fail: CLAUDE_CODE_SESSION_ID unset exits 1" {
  rm "$LOGS/s1.jsonl"
  run --separate-stderr env -u CLAUDE_CODE_SESSION_ID "$BIN/quorum-session" requests
  [ "$status" -eq 1 ]; [ -z "$output" ]
}

@test "requests: fail: CLAUDE_CODE_SESSION_ID empty exits 1" {
  run --separate-stderr env CLAUDE_CODE_SESSION_ID= "$BIN/quorum-session" requests
  [ "$status" -eq 1 ]; [ -z "$output" ]
}

@test "requests: fail: an invalid id exits 2 with one stderr line" {
  for id in bad.id ../x; do
    run --separate-stderr qs requests "$id"
    [ "$status" -eq 2 ]; [ -z "$output" ]; [ "${#stderr_lines[@]}" -eq 1 ]
  done
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=../x "$BIN/quorum-session" requests
  [ "$status" -eq 2 ]; [ -z "$output" ]; [ "${#stderr_lines[@]}" -eq 1 ]
}

@test "requests: fail: option errors exit 2" {
  F="$WORK/t.jsonl"; reqs 3 > "$F"
  # A file named -x in the cwd: an unknown option alone is still an option, not a FILE.
  cd "$WORK"; reqs 1 > ./-x
  for args in "-x" "-x $F" "--bogus $F" "$F $F" "--check --check $F" "--check --gate 3 --gate 4 $F" "--check $F --gate" \
              "--check --gate=5 $F"; do
    # shellcheck disable=SC2086  # each case is a list of words; $WORK holds no space
    run --separate-stderr qs requests $args
    [ "$status" -eq 2 ]; [ -z "$output" ]; [ "${#stderr_lines[@]}" -eq 1 ]
  done
}

@test "requests: fail: an unreadable file exits 1" {
  reqs 3 > "$WORK/t.jsonl"; chmod a-r "$WORK/t.jsonl"
  if [ -r "$WORK/t.jsonl" ]; then skip "the file stays readable here (NTFS or root)"; fi
  run --separate-stderr qs requests "$WORK/t.jsonl"
  [ "$status" -eq 1 ]; [ -z "$output" ]
}

@test "requests: fail: it writes no file" {
  reqs 3 > "$LOGS/s5.jsonl"
  before=$(find "$CLAUDE_CONFIG_DIR" "$WORK" | sort)
  run qs requests s5; [ "$status" -eq 0 ]
  run env -u CLAUDE_PLUGIN_OPTION_CLEAR_GATE "$BIN/quorum-session" requests --check s5; [ "$status" -eq 3 ]
  run qs requests nope; [ "$status" -eq 1 ]
  [ "$(find "$CLAUDE_CONFIG_DIR" "$WORK" | sort)" = "$before" ]
}

@test "requests: gate: --check exits 0 at and over the gate, 3 under it" {
  gate - 3 --gate 3; [ "$status" -eq 0 ]; [ "$output" = 3 ]
  gate - 3 --gate 2; [ "$status" -eq 0 ]; [ "$output" = 3 ]
  gate - 3 --gate 4; [ "$status" -eq 3 ]; [ "$output" = 3 ]
}

@test "requests: gate: --gate 0 turns the offer off" {
  gate - 3 --gate 0; [ "$status" -eq 3 ]; [ "$output" = 3 ]
}

@test "requests: gate: --gate reads as opt_int does" {
  gate - 45 --gate 45.0; [ "$status" -eq 0 ]
  gate - 45 --gate 045; [ "$status" -eq 0 ]
  gate - 44 --gate 45.0; [ "$status" -eq 3 ]
  gate - 44 --gate 045; [ "$status" -eq 3 ]
}

@test "requests: gate: a bad --gate value exits 2" {
  F="$WORK/t.jsonl"; reqs 3 > "$F"
  for v in 1001 x -1 4.5 ''; do
    run --separate-stderr env -u CLAUDE_PLUGIN_OPTION_CLEAR_GATE "$BIN/quorum-session" requests --check --gate "$v" "$F"
    [ "$status" -eq 2 ]; [ -z "$output" ]
  done
}

@test "requests: gate: 1000 is the highest gate, from --gate and from the environment" {
  gate - 3 --gate 1000; [ "$status" -eq 3 ]
  gate 1000 30; [ "$status" -eq 3 ]
}

@test "requests: gate: the environment value reads as opt_int does" {
  for e in 45 45.0; do
    gate "$e" 45; [ "$status" -eq 0 ]
    gate "$e" 44; [ "$status" -eq 3 ]
  done
}

@test "requests: gate: a bad environment value reads as 30" {
  for e in x 2000; do
    gate "$e" 30; [ "$status" -eq 0 ]
    gate "$e" 29; [ "$status" -eq 3 ]
  done
}

@test "requests: gate: with the variable unset the gate is 30" {
  gate - 30; [ "$status" -eq 0 ]; [ "$output" = 30 ]
  gate - 29; [ "$status" -eq 3 ]; [ "$output" = 29 ]
}

@test "requests: gate: --gate beats the environment" {
  gate 45 3 --gate 3; [ "$status" -eq 0 ]
}

@test "requests: gate: --gate without --check exits 2" {
  reqs 3 > "$WORK/t.jsonl"
  run --separate-stderr env -u CLAUDE_PLUGIN_OPTION_CLEAR_GATE "$BIN/quorum-session" requests --gate 3 "$WORK/t.jsonl"
  [ "$status" -eq 2 ]; [ -z "$output" ]
}

@test "requests: gate: options and the argument go in any order" {
  F="$WORK/t.jsonl"; reqs 3 > "$F"
  for args in "--check --gate 3 $F" "$F --gate 3 --check" "--gate 3 $F --check"; do
    # shellcheck disable=SC2086  # each case is a list of words; $WORK holds no space
    run env -u CLAUDE_PLUGIN_OPTION_CLEAR_GATE "$BIN/quorum-session" requests $args
    [ "$status" -eq 0 ]; [ "$output" = 3 ]
  done
}
