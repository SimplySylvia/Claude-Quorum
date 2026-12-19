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

# leftovers: files other sessions left in the main tree's .tasks.
lf() { run --separate-stderr "$BIN/quorum-session" leftovers "$@"; }
# ptr ID LINE1, runm ID CONTENT (printf format), mapm ID LINE1: write one session file.
ptr() { mkdir -p .tasks/.active-sessions; printf '%s\n' "$2" > ".tasks/.active-sessions/$1"; }
runm() { mkdir -p .tasks/.run-sessions; printf "$2" > ".tasks/.run-sessions/$1"; }
mapm() { mkdir -p .tasks/.map-sessions; printf '%s\n' "$2" > ".tasks/.map-sessions/$1"; }
# snap: every file under .tasks, by name and content.
snap() { find .tasks | LC_ALL=C sort; find .tasks -type f -exec cat {} +; }
T=$'\t'

@test "leftovers: list: a pointer gives one pointer line with its slug and mtime" {
  ptr p1 some-task; touch -t 202612011000 .tasks/.active-sessions/p1
  lf
  [ "$status" -eq 0 ]
  [ "$output" = "pointer${T}p1${T}some-task${T}2026-12-01 10:00${T}hints: none" ]
}

@test "leftovers: list: a run marker gives one run line with line 1 as TIME and its slug line" {
  runm r1 '2026-12-01 10:00\nslug some-task\nyes\n'; touch -t 202001010000 .tasks/.run-sessions/r1
  lf
  [ "$status" -eq 0 ]
  [ "$output" = "run${T}r1${T}some-task${T}2026-12-01 10:00${T}hints: none" ]
}

@test "leftovers: list: a run marker holding escalated is a stopped run" {
  runm r1 '2026-12-01 10:00\nslug some-task\nescalated\r\n'
  lf
  [ "$status" -eq 0 ]
  [ "$output" = "stopped run${T}r1${T}some-task${T}2026-12-01 10:00${T}hints: none" ]
}

@test "leftovers: list: a map marker gives one map line with its map slug and mtime" {
  mapm m1 billing; touch -t 202612011000 .tasks/.map-sessions/m1
  lf
  [ "$status" -eq 0 ]
  [ "$output" = "map${T}m1${T}billing${T}2026-12-01 10:00${T}hints: none" ]
}

@test "leftovers: list: SLUG is - with no slug line or an empty line 1" {
  runm r1 '2026-12-01 10:00\n'
  mkdir -p .tasks/.active-sessions; printf '\n' > .tasks/.active-sessions/p1
  touch -t 202612011000 .tasks/.active-sessions/p1
  lf
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = "pointer${T}p1${T}-${T}2026-12-01 10:00${T}hints: none" ]
  [ "${lines[1]}" = "run${T}r1${T}-${T}2026-12-01 10:00${T}hints: none" ]
}

@test "leftovers: list: TIME is - unless line 1 is YYYY-MM-DD HH:MM" {
  runm t1 '2026-12-01\nslug x\n'
  runm t2 'garbage\nslug x\n'
  runm t3 '2026-12-01 10:00\r\nslug x\r\n'
  lf
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = "run${T}t1${T}x${T}-${T}hints: none" ]
  [ "${lines[1]}" = "run${T}t2${T}x${T}-${T}hints: none" ]
  [ "${lines[2]}" = "run${T}t3${T}x${T}2026-12-01 10:00${T}hints: none" ]
}

@test "leftovers: list: hints: session file for an id a sessions/*.json names, a malformed file ignored" {
  ptr left-1 x
  mkdir -p "$CLAUDE_CONFIG_DIR/sessions"
  printf '{"pid":1,"sessionId":"left-1","cwd":"/x"}\n' > "$CLAUDE_CONFIG_DIR/sessions/a.json"
  printf '{' > "$CLAUDE_CONFIG_DIR/sessions/bad.json"
  lf
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"${T}hints: session file" ]]
  # A jq that ends each line in CR, as Windows jq does. awk, not sed: BSD sed reads \r as a plain r.
  real=$(command -v jq); mkdir -p "$BATS_TEST_TMPDIR/shim"
  # shellcheck disable=SC2016  # $0 and $@ are the shim's, not this shell's
  { printf '#!/bin/sh\n"%s" "$@" | ' "$real"; printf '%s\n' 'awk '\''{ sub(/\r+$/, ""); printf "%s\r\n", $0 }'\'; } \
    > "$BATS_TEST_TMPDIR/shim/jq"
  chmod +x "$BATS_TEST_TMPDIR/shim/jq"
  run --separate-stderr env PATH="$BATS_TEST_TMPDIR/shim:$PATH" "$BIN/quorum-session" leftovers
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"${T}hints: session file" ]]
}

@test "leftovers: list: hints: an unreadable sessions file is skipped" {
  ptr left-1 x
  mkdir -p "$CLAUDE_CONFIG_DIR/sessions"
  printf '{"pid":1,"sessionId":"left-1"}\n' > "$CLAUDE_CONFIG_DIR/sessions/a.json"
  printf '{"pid":2,"sessionId":"other"}\n' > "$CLAUDE_CONFIG_DIR/sessions/b.json"
  deny_read "$CLAUDE_CONFIG_DIR/sessions/b.json" || skip "a file can't be made unreadable here"
  lf
  allow_read "$CLAUDE_CONFIG_DIR/sessions/b.json"
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"${T}hints: session file" ]]
}

@test "leftovers: list: hints: transcript for an id with a log" {
  ptr s1 x
  lf
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"${T}hints: transcript" ]]
}

@test "leftovers: list: hints: none with neither, and with no sessions folder" {
  ptr left-1 x
  lf
  [ "$status" -eq 0 ]; [[ "${lines[0]}" == *"${T}hints: none" ]]
  mkdir -p "$CLAUDE_CONFIG_DIR/sessions"
  printf '{"sessionId":"someone-else"}\n' > "$CLAUDE_CONFIG_DIR/sessions/a.json"
  lf
  [ "$status" -eq 0 ]; [[ "${lines[0]}" == *"${T}hints: none" ]]
  # A longer id holding the leftover id is not that id.
  printf '{"sessionId":"left-10"}\n' > "$CLAUDE_CONFIG_DIR/sessions/b.json"
  printf '{"sessionId":"x-left-1"}\n' > "$CLAUDE_CONFIG_DIR/sessions/c.json"
  lf
  [ "$status" -eq 0 ]; [[ "${lines[0]}" == *"${T}hints: none" ]]
}

@test "leftovers: list: lines are in id byte order whatever the locale" {
  for i in Z9 a-2 a_2; do ptr "$i" x; done
  loc=
  for l in $(locale -a 2>/dev/null | grep -E '^[a-z][a-z]_[A-Z][A-Z]\.(utf8|UTF-8)$'); do
    locale_order=$(printf 'Z9\na-2\na_2\n' | LC_ALL=$l sort | tr '\n' ' ')
    [ "$locale_order" = "Z9 a-2 a_2 " ] || { loc=$l; break; }
  done
  [ -n "$loc" ] || skip "no installed UTF-8 locale sorts these ids other than in C order"
  run --separate-stderr env LC_ALL="$loc" "$BIN/quorum-session" leftovers
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f2 | tr '\n' ' ')" = "Z9 a-2 a_2 " ]
}

@test "leftovers: list: each id's lines are pointer, run, map, and ids are not grouped by kind" {
  mapm a1 m
  ptr b1 x
  ptr c1 x; runm c1 '2026-12-01 10:00\nslug x\n'; mapm c1 m
  lf
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f1,2 | tr '\t\n' ' _')" = "map a1_pointer b1_pointer c1_run c1_map c1_" ]
}

@test "leftovers: list: .x.tmp files and dotfiles are skipped" {
  ptr p1 x
  ptr .hidden x; ptr .p1.tmp x; ptr a.b x; ptr 'bad name' x
  mkdir .tasks/.active-sessions/subdir
  lf
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f2)" = p1 ]
}

@test "leftovers: list: the calling session's files are not listed" {
  ptr me-1 x; ptr o1 x; runm me-1 '2026-12-01 10:00\n'
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=me-1 "$BIN/quorum-session" leftovers
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f2)" = o1 ]
  [ -z "$stderr" ]
}

@test "leftovers: list: no leftovers prints nothing and exits 0" {
  lf; [ "$status" -eq 0 ]; [ -z "$output" ]
  mkdir -p .tasks/.active-sessions .tasks/.run-sessions .tasks/.map-sessions
  lf; [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "leftovers: list: the folders hold the same files before and after" {
  ptr p1 x; runm p1 '2026-12-01 10:00\nslug x\n'; mapm m1 y
  before=$(snap)
  lf
  [ "$status" -eq 0 ]
  [ "$(snap)" = "$before" ]
}

@test "leftovers: adopt: a via-clear transcript moves the old id's files before listing" {
  ptr old-1 some-task; runm old-1 '2026-12-01 10:00\nslug some-task\n'
  clear_fixture
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=new-1 "$BIN/quorum-session" leftovers
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ ! -e .tasks/.active-sessions/old-1 ]; [ ! -e .tasks/.run-sessions/old-1 ]
  [ -f .tasks/.active-sessions/new-1 ]; [ -f .tasks/.run-sessions/new-1 ]
  [ "$(printf '%s\n' "$stderr" | wc -l | tr -d ' ')" -eq 1 ]
  [[ "$stderr" == *" · found by quorum-session leftovers" ]]
}

@test "leftovers: adopt: a via other than clear moves nothing and the old id is listed" {
  ptr old-1 some-task; runm old-1 '2026-12-01 10:00\nslug some-task\n'
  clear_fixture
  clear_log "$LOGS/new-1.jsonl" old-1 3 subprocess
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=new-1 "$BIN/quorum-session" leftovers
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f1,2 | tr '\t\n' ' _')" = "pointer old-1_run old-1_" ]
  [ -f .tasks/.active-sessions/old-1 ]; [ ! -e .tasks/.active-sessions/new-1 ]
  [ -z "$stderr" ]
}

@test "leftovers: adopt: with no calling session every id is listed and nothing moves" {
  ptr old-1 some-task; runm old-1 '2026-12-01 10:00\nslug some-task\n'
  clear_fixture
  unset CLAUDE_CODE_SESSION_ID
  lf
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f1,2 | tr '\t\n' ' _')" = "pointer old-1_run old-1_" ]
  [ -f .tasks/.active-sessions/old-1 ]; [ -f .tasks/.run-sessions/old-1 ]
  [ -z "$stderr" ]
}

@test "leftovers: remove: removes the id's pointer, run marker and map marker, one line each" {
  ptr p1 x; runm p1 '2026-12-01 10:00\n'; mapm p1 m
  lf --remove p1
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = "removed .tasks/.active-sessions/p1" ]
  [ "${lines[1]}" = "removed .tasks/.run-sessions/p1" ]
  [ "${lines[2]}" = "removed .tasks/.map-sessions/p1" ]
  [ "${#lines[@]}" -eq 3 ]
  [ ! -e .tasks/.active-sessions/p1 ]; [ ! -e .tasks/.run-sessions/p1 ]; [ ! -e .tasks/.map-sessions/p1 ]
}

@test "leftovers: remove: a file that can't be removed exits 3, is named on stderr, and gets no removed line" {
  ptr p1 x; runm p1 '2026-12-01 10:00\n'
  deny_write .tasks/.active-sessions .tasks/.active-sessions/p1 || skip "a folder can't be made unwritable here"
  lf --remove p1
  allow_write .tasks/.active-sessions .tasks/.active-sessions/p1
  [ "$status" -eq 3 ]
  [ -f .tasks/.active-sessions/p1 ]
  [ "$output" = "removed .tasks/.run-sessions/p1" ]
  [[ "$stderr" == *"could not remove .tasks/.active-sessions/p1"* ]]
}

@test "leftovers: remove: an id whose only file can't be removed exits 3, not 1" {
  ptr p1 x
  deny_write .tasks/.active-sessions .tasks/.active-sessions/p1 || skip "a folder can't be made unwritable here"
  lf --remove p1
  allow_write .tasks/.active-sessions .tasks/.active-sessions/p1
  [ "$status" -eq 3 ]
  [ -z "$output" ]
  [ -f .tasks/.active-sessions/p1 ]
  [[ "$stderr" == *"could not remove .tasks/.active-sessions/p1"* ]]
}

@test "leftovers: remove: another id's files and .tasks/.active are untouched" {
  ptr p1 x; ptr p10 x; runm p10 '2026-12-01 10:00\n'; mapm q1 m
  printf 'some-task\n' > .tasks/.active
  lf --remove p1
  [ "$status" -eq 0 ]
  [ "$output" = "removed .tasks/.active-sessions/p1" ]
  [ -f .tasks/.active-sessions/p10 ]; [ -f .tasks/.run-sessions/p10 ]; [ -f .tasks/.map-sessions/q1 ]
  [ "$(cat .tasks/.active)" = some-task ]
}

@test "leftovers: remove: an id with no files exits 1 and removes nothing" {
  ptr p1 x
  lf --remove nope
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ -f .tasks/.active-sessions/p1 ]
}

@test "leftovers: remove: no id or an invalid id exits 2 and removes nothing" {
  ptr a x; ptr x x; ptr .x x
  before=$(snap)
  for arg in '' '../x' '.x' $'a\nb'; do
    if [ -z "$arg" ]; then lf --remove; else lf --remove "$arg"; fi
    [ "$status" -eq 2 ]
    [ "$(snap)" = "$before" ]
  done
}

@test "leftovers: remove: the calling session's own id exits 2 and removes nothing" {
  ptr me-1 x
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=me-1 "$BIN/quorum-session" leftovers --remove me-1
  [ "$status" -eq 2 ]
  [ -f .tasks/.active-sessions/me-1 ]
}

@test "leftovers: remove: an unknown argument exits 2" {
  ptr p1 x
  lf --bogus; [ "$status" -eq 2 ]
  lf --remove p1 extra; [ "$status" -eq 2 ]
  [ -f .tasks/.active-sessions/p1 ]
  lf p1; [ "$status" -eq 2 ]
}

@test "leftovers: remove: after a via-clear adoption, --remove of the old id exits 1 and the files are under the calling id" {
  ptr old-1 some-task; runm old-1 '2026-12-01 10:00\nslug some-task\n'
  clear_fixture
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=new-1 "$BIN/quorum-session" leftovers --remove old-1
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ -f .tasks/.active-sessions/new-1 ]; [ -f .tasks/.run-sessions/new-1 ]
  [ ! -e .tasks/.active-sessions/old-1 ]
}
