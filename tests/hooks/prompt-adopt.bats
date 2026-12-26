#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

# hooks/prompt-adopt.sh at the first prompt after a clear: the new transcript's derived-from record names the old id,
# and the old id's pointer, run marker and map marker move to the new id. Session ids: old-1 was cleared, new-1 is
# the session now. Each old transcript sits under CLAUDE_CONFIG_DIR/projects/<the root's folder>/, as Claude Code
# keeps it.
setup() {
  make_repo
  export CLAUDE_CONFIG_DIR="$WORK/.claude-config"
  LOGS="$CLAUDE_CONFIG_DIR/projects/$(git_root | sed 's/[^A-Za-z0-9]/-/g')"
  mkdir -p "$LOGS"
  SCR="$BATS_TEST_TMPDIR/scratch"
  IN="$BATS_TEST_TMPDIR/in.json"
  NEWLOG="$BATS_TEST_TMPDIR/new.jsonl"
  USAGE_FILE=''
  "$BIN/quorum-state" --task demo init LOW BUILDING
}
# The writer of the old session's usage row runs detached; wait for it before the folder goes.
teardown() {
  [ -z "${USAGE_FILE:-}" ] || wait_usage "$USAGE_FILE" 5 || true
  cleanup_repo
}

# wait_usage FILE SECS: poll in 0.1 s sleeps until FILE holds a line that starts `(session)`; 1 after SECS. It waits
# for the row, not the file: `>` creates the file before the row is written.
wait_usage() {
  local i=0 n=$(($2 * 10))
  while [ "$i" -lt "$n" ]; do
    if grep -q '^(session)' "$1" 2>/dev/null; then return 0; fi
    sleep 0.1; i=$((i + 1))
  done
  return 1
}

# old_files ID [pointer] [run] [map]: ID's files: a pointer to demo, a run marker with `yes` and `slug demo`, and a
# map marker in map billing.
old_files() {
  local id=$1 f; shift
  for f in "$@"; do
    case $f in
      pointer) mkdir -p .tasks/.active-sessions; printf 'demo\n' > ".tasks/.active-sessions/$id" ;;
      run) "$BIN/quorum-run" enter "$id" --yes; "$BIN/quorum-run" slug "$id" demo ;;
      map)
        [ -f .tasks/map-billing/map.md ] || "$BIN/quorum-map" --map billing init "Usage billing" >/dev/null
        "$BIN/quorum-map" enter "$id" billing ;;
    esac
  done
}
# hook_in NEW TRANSCRIPT [SCRATCH]: the hook's stdin in $IN, with each path's slashes turned to backslashes, as Windows
# gives them. SCRATCH defaults to $SCR; - leaves scratchpad_dir out. The cwd is $CWD, else $WORK.
hook_in() {
  local t=$2 s=${3:-$SCR}
  [ "$s" != - ] || s=''
  jq -n --arg s "$1" --arg c "${CWD:-$WORK}" --arg t "${t//\//\\}" --arg p "${s//\//\\}" \
    '{session_id: $s, cwd: $c, transcript_path: $t, hook_event_name: "UserPromptSubmit", prompt: "hi"}
     + (if $p == "" then {} else {scratchpad_dir: $p} end)' > "$IN"
}
# hook: run the hook on $IN, stdout and stderr apart.
hook() { run --separate-stderr bash -c '"$1" < "$2"' _ "$HOOKS/prompt-adopt.sh" "$IN"; }
# line: the hook's systemMessage, then ` > ` and the command its additionalContext names. The context must open with
# the message and `Next: <command>`, a line each.
line() {
  local sys ctx next
  sys=$(printf '%s' "$output" | jqb -r '.systemMessage')
  ctx=$(printf '%s' "$output" | jqb -r '.hookSpecificOutput.additionalContext')
  [ "$(printf '%s' "$output" | jqb -r '.hookSpecificOutput.hookEventName')" = UserPromptSubmit ] || return 1
  next=$(printf '%s\n' "$ctx" | sed -n '2s/^Next: //p')
  [ "$(printf '%s\n' "$ctx" | sed -n 1p)" = "$sys" ] && [ -n "$next" ] || return 1
  printf '%s > %s\n' "$sys" "$next"
}
# snap: every path under .tasks, then each session file's text.
snap() {
  local f
  find .tasks | LC_ALL=C sort
  for f in .tasks/.active-sessions/* .tasks/.run-sessions/* .tasks/.map-sessions/*; do
    [ -f "$f" ] || continue
    printf '== %s\n' "$f"; cat "$f"
  done
}
# moved_all: old-1's three files are new-1's now.
moved_all() {
  [ ! -e .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.run-sessions/old-1 ]
  [ ! -e .tasks/.map-sessions/old-1 ]
  [ -f .tasks/.active-sessions/new-1 ]
  [ -f .tasks/.run-sessions/new-1 ]
  [ -f .tasks/.map-sessions/new-1 ]
}

LINE='Chat cleared · demo carried over at Build'

# ---- adopt: the old id's files move to the new id, all or nothing ----

@test "prompt-adopt: adopt moves the pointer, run marker and map marker, and leaves another id's files" {
  old_files old-1 pointer run map
  old_files other-2 pointer run
  printf 'x\n' > .tasks/.active-sessions/other-2
  others=$(cat .tasks/.active-sessions/other-2 .tasks/.run-sessions/other-2)
  run_before=$(cat .tasks/.run-sessions/old-1)
  clear_log "$NEWLOG" old-1; old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  moved_all
  [ "$(cat .tasks/.active-sessions/new-1)" = demo ]
  [ "$(cat .tasks/.map-sessions/new-1)" = billing ]
  [ "$(cat .tasks/.run-sessions/new-1)" = "$run_before"$'\n'adopted ]
  [ "$(cat .tasks/.active-sessions/other-2 .tasks/.run-sessions/other-2)" = "$others" ]
  [ -f "$SCR/quorum-adopt-done" ]
}

@test "prompt-adopt: adopt from a linked worktree's cwd moves the files in the main tree" {
  old_files old-1 pointer run
  git worktree add -q "$BATS_TEST_TMPDIR/wt" -b wt-branch
  clear_log "$NEWLOG" old-1
  CWD="$BATS_TEST_TMPDIR/wt" hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.active-sessions/old-1 ]
  [ -f .tasks/.active-sessions/new-1 ]
  [ -f .tasks/.run-sessions/new-1 ]
  [ ! -e "$BATS_TEST_TMPDIR/wt/.tasks" ]
  [ "$(line)" = "$LINE > /quorum:run" ]
}

@test "prompt-adopt: adopt a new id that already has a pointer or a run marker moves nothing and writes the done flag" {
  local own
  old_files old-1 pointer run map
  clear_log "$NEWLOG" old-1
  for own in active run; do
    mkdir -p ".tasks/.$own-sessions"; printf 'mine\n' > ".tasks/.$own-sessions/new-1"
    before=$(snap)
    rm -f "$SCR/quorum-adopt-done"
    hook_in new-1 "$NEWLOG"; hook
    [ "$status" -eq 0 ]
    [ -z "$output" ]
    [ "$(snap)" = "$before" ]
    [ -f "$SCR/quorum-adopt-done" ]
    rm ".tasks/.$own-sessions/new-1"
  done
}

@test "prompt-adopt: adopt skips the old id's files that don't exist" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -f .tasks/.active-sessions/new-1 ]
  [ ! -e .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.run-sessions ]
  [ ! -e .tasks/.map-sessions ]
}

@test "prompt-adopt: adopt a failed run-marker move puts back the pointer, and the next prompt adopts" {
  old_files old-1 pointer run map
  run_before=$(cat .tasks/.run-sessions/old-1)
  clear_log "$NEWLOG" old-1; old_log old-1
  hook_in new-1 "$NEWLOG"
  deny_write .tasks/.run-sessions .tasks/.run-sessions/old-1 || skip "this account writes to a read-only folder"
  hook
  allow_write .tasks/.run-sessions .tasks/.run-sessions/old-1
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
  [ "$(cat .tasks/.run-sessions/old-1)" = "$run_before" ]
  [ -f .tasks/.map-sessions/old-1 ]
  [ ! -e "$SCR/quorum-adopt-done" ]
  run wait_usage "$WORK/.tasks/.usage/old-1.tsv" 2
  [ "$status" -eq 1 ]
  [ ! -e .tasks/.usage/old-1.tsv ]
  USAGE_FILE=.tasks/.usage/old-1.tsv
  hook
  [ "$status" -eq 0 ]
  moved_all
  [ "$(line)" = "$LINE > /quorum:run" ]
}

@test "prompt-adopt: adopt a failed map-marker move puts back the pointer and run marker" {
  old_files old-1 pointer run map
  run_before=$(cat .tasks/.run-sessions/old-1)
  clear_log "$NEWLOG" old-1; old_log old-1
  hook_in new-1 "$NEWLOG"
  deny_write .tasks/.map-sessions .tasks/.map-sessions/old-1 || skip "this account writes to a read-only folder"
  hook
  allow_write .tasks/.map-sessions .tasks/.map-sessions/old-1
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
  [ "$(cat .tasks/.run-sessions/old-1)" = "$run_before" ]
  [ ! -e .tasks/.run-sessions/new-1 ]
  [ -f .tasks/.map-sessions/old-1 ]
  [ ! -e "$SCR/quorum-adopt-done" ]
  run wait_usage "$WORK/.tasks/.usage/old-1.tsv" 2
  [ "$status" -eq 1 ]
  [ ! -e .tasks/.usage/old-1.tsv ]
}

@test "prompt-adopt: adopt a second clear's marker that already has adopted keeps one adopted line" {
  old_files old-1 run
  printf 'adopted\n' >> .tasks/.run-sessions/old-1
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ "$(grep -c '^adopted$' .tasks/.run-sessions/new-1)" -eq 1 ]
}

# cr_jq: a jq first on PATH that ends each line it prints with CR LF, as jq does on Windows. awk, not sed: BSD sed
# reads \r as a plain r.
cr_jq() {
  local real; real=$(command -v jq); mkdir -p "$BATS_TEST_TMPDIR/crshim"
  # shellcheck disable=SC2016  # $0 and $@ are the shim's, not this shell's
  { printf '#!/bin/sh\n"%s" "$@" | ' "$real"; printf '%s\n' 'awk '\''{ sub(/\r+$/, ""); printf "%s\r\n", $0 }'\'; } \
    > "$BATS_TEST_TMPDIR/crshim/jq"
  chmod +x "$BATS_TEST_TMPDIR/crshim/jq"
}

@test "prompt-adopt: adopt with a CR after each jq line moves the files" {
  old_files old-1 pointer run
  clear_log "$NEWLOG" old-1; cr_jq
  hook_in new-1 "$NEWLOG"
  run --separate-stderr env PATH="$BATS_TEST_TMPDIR/crshim:$PATH" bash -c '"$1" < "$2"' _ "$HOOKS/prompt-adopt.sh" "$IN"
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.active-sessions/old-1 ]
  [ -f .tasks/.active-sessions/new-1 ]
  [ -f .tasks/.run-sessions/new-1 ]
}

# ---- skip: no adoption, and the done flag only where the spec says ----

@test "prompt-adopt: skip a via: subprocess record adopts nothing and writes the done flag" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1 3 subprocess
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
  [ -f "$SCR/quorum-adopt-done" ]
}

@test "prompt-adopt: skip a record on line 11 adopts nothing" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1 11
  [ "$(grep -n derived-from "$NEWLOG" | cut -d: -f1)" = 11 ]
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
  [ -f "$SCR/quorum-adopt-done" ]
}

@test "prompt-adopt: skip an existing done flag exits with no output and no file change" {
  old_files old-1 pointer run
  clear_log "$NEWLOG" old-1
  mkdir -p "$SCR"; : > "$SCR/quorum-adopt-done"
  before=$(snap)
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  [ "$(snap)" = "$before" ]
  [ ! -e "$SCR/quorum-adopt-tried" ]
}

@test "prompt-adopt: skip a missing or empty transcript writes the tried flag and no done flag" {
  old_files old-1 pointer
  old_log old-1
  for t in "$BATS_TEST_TMPDIR/gone.jsonl" "$NEWLOG"; do
    rm -rf "$SCR"; : > "$NEWLOG"
    hook_in new-1 "$t"; hook
    [ "$status" -eq 0 ]
    [ -z "$output" ]
    [ -z "$stderr" ]
    [ -f "$SCR/quorum-adopt-tried" ]
    [ ! -e "$SCR/quorum-adopt-done" ]
    [ -f .tasks/.active-sessions/old-1 ]
  done
  run wait_usage "$WORK/.tasks/.usage/old-1.tsv" 2
  [ "$status" -eq 1 ]
  [ ! -e .tasks/.usage/old-1.tsv ]
}

@test "prompt-adopt: skip non-JSON lines, an old id like ../x and an old id equal to the new one adopt nothing" {
  old_files old-1 pointer
  printf '%s\n' 'not json' '{"type":"derived-from","sessions":[{"id":"old-1","via":"clear"}' > "$NEWLOG"
  clear_log "$BATS_TEST_TMPDIR/dots.jsonl" '../x'
  clear_log "$BATS_TEST_TMPDIR/same.jsonl" new-1
  before=$(snap)
  for t in "$NEWLOG" "$BATS_TEST_TMPDIR/dots.jsonl" "$BATS_TEST_TMPDIR/same.jsonl"; do
    rm -rf "$SCR"
    hook_in new-1 "$t"; hook
    [ "$status" -eq 0 ]
    [ -z "$output" ]
    [ -z "$stderr" ]
    [ "$(snap)" = "$before" ]
    [ -f "$SCR/quorum-adopt-done" ]
  done
}

@test "prompt-adopt: skip a session_id like ../evil or a/b moves nothing and writes no flag" {
  # A pointer alone: with two files, both would land on .tasks/evil and the second move's failure would undo the first.
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1
  before=$(snap)
  for id in '../evil' 'a/b'; do
    rm -rf "$SCR"
    hook_in "$id" "$NEWLOG"; hook
    [ "$status" -eq 0 ]
    [ -z "$output" ]
    [ -z "$stderr" ]
    [ "$(snap)" = "$before" ]
    [ ! -e .tasks/evil ]
    [ ! -e "$SCR/quorum-adopt-done" ]
  done
}

@test "prompt-adopt: skip an unreadable transcript moves nothing and writes no done flag" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1
  before=$(snap)
  hook_in new-1 "$NEWLOG"
  deny_read "$NEWLOG" || skip "this account reads a file it may not read"
  hook
  allow_read "$NEWLOG"
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  [ "$(snap)" = "$before" ]
  [ ! -e "$SCR/quorum-adopt-done" ]
}

@test "prompt-adopt: adopt a line over the pipe buffer after the record still reads the old id" {
  old_files old-1 pointer run
  clear_log "$BATS_TEST_TMPDIR/l.jsonl" old-1
  # Line 4, inside the 10 lines read, is 1 MiB: jq stops at the record while the reader is still writing.
  { sed -n 1,3p "$BATS_TEST_TMPDIR/l.jsonl"
    awk 'BEGIN { s = "x"; while (length(s) < 1048576) s = s s; printf "{\"type\":\"big\",\"pad\":\"%s\"}\n", s }'
    sed -n '4,$p' "$BATS_TEST_TMPDIR/l.jsonl"; } > "$NEWLOG"
  [ "$(wc -c < "$NEWLOG")" -gt 1048576 ]
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.active-sessions/old-1 ]
  [ -f .tasks/.active-sessions/new-1 ]
  [ -f .tasks/.run-sessions/new-1 ]
  [ "$(line)" = "$LINE > /quorum:run" ]
}

@test "prompt-adopt: skip a non-JSON line before the record is passed over and the record adopts" {
  old_files old-1 pointer
  clear_log "$BATS_TEST_TMPDIR/l.jsonl" old-1
  { printf '%s\n' 'not json' '{"cut":'; sed -n 3,4p "$BATS_TEST_TMPDIR/l.jsonl"; } > "$NEWLOG"
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ -f .tasks/.active-sessions/new-1 ]
}

@test "prompt-adopt: skip no jq on PATH exits 0 silently" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"
  tool_links "$BATS_TEST_TMPDIR/nojq" bash cat
  run --separate-stderr env PATH="$BATS_TEST_TMPDIR/nojq" bash -c '"$1" < "$2"' _ "$HOOKS/prompt-adopt.sh" "$IN"
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e "$SCR" ]
}

@test "prompt-adopt: skip with no scratchpad_dir adopts once and a second call moves nothing and prints nothing" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG" -
  hook
  [ "$status" -eq 0 ]
  [ -n "$output" ]
  [ -f .tasks/.active-sessions/new-1 ]
  before=$(snap)
  hook
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  [ "$(snap)" = "$before" ]
}

# ---- line: what the hook says after an adoption ----

@test "prompt-adopt: line after a run marker's adoption names the stage and /quorum:run" {
  old_files old-1 pointer run
  clear_log "$NEWLOG" old-1; old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ "${#lines[@]}" -eq 1 ]
  [ "$(line)" = "$LINE > /quorum:run" ]
}

@test "prompt-adopt: line a pointer-only adoption names the stage and the command for its status" {
  local st next at i=0
  while IFS='|' read -r st next at; do
    i=$((i + 1))
    "$BIN/quorum-state" --task "t$i" init LOW "$st"
    mkdir -p .tasks/.active-sessions; printf 't%s\n' "$i" > ".tasks/.active-sessions/old-$i"
    clear_log "$BATS_TEST_TMPDIR/n$i.jsonl" "old-$i"
    hook_in "new-$i" "$BATS_TEST_TMPDIR/n$i.jsonl" "$BATS_TEST_TMPDIR/s$i"; hook
    [ "$status" -eq 0 ]
    [ "$(line)" = "Chat cleared · t$i carried over at $at > ${next//<slug>/t$i}" ]
  done <<'EOF'
SPECCING|/quorum:spec-and-eval <slug>|Spec
PLANNING|/quorum:plan|Plan
DRAFT-AWAITING-VISUAL-SIGNOFF|/quorum:plan|Spec
IN_REVIEW|/quorum:review-loop|Review, round 1
CONVERGED|/quorum:blind-test|Hand off
BUILDING|/quorum:run|Build
EOF
  [ "$i" -eq 6 ]
}

# card: the hook's additionalContext from its third line on.
card() { printf '%s' "$output" | jqb -r '.hookSpecificOutput.additionalContext' | sed -n '3,$p'; }

@test "prompt-adopt: card Claude is given the card, with the count, and only the line reaches the person" {
  old_files old-1 pointer run
  clear_log "$NEWLOG" old-1; old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  hook_in new-1 "$NEWLOG"; hook
  [ "$(card)" = '
Start your next reply with this card, word for word, then go on:

**Picked up demo** · 2 requests cleared

Build

- **Done:** Spec and plan
- **Next:** Start the build
- **Stops at:** The drafted pull request' ]
}

@test "prompt-adopt: card a map has none" {
  old_files old-1 map
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -z "$(card)" ]
}

@test "prompt-adopt: line with no old transcript to count leaves the count out of the card" {
  old_files old-1 pointer run
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ "$(line)" = "$LINE > /quorum:run" ]
  [[ "$(card)" == *$'**Picked up demo**\n'* ]]
}

@test "prompt-adopt: line a run marker with no slug reads the run carried over" {
  "$BIN/quorum-run" enter old-1
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ "$(line)" = 'Chat cleared · the run carried over > /quorum:run' ]
}

@test "prompt-adopt: line a map-only adoption names the map" {
  old_files old-1 map
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ "$(line)" = 'Chat cleared · the billing map carried over > /quorum:map billing' ]
}

@test "prompt-adopt: line a pointer with no valid slug reads the task carried over" {
  mkdir -p .tasks/.active-sessions; printf 'Bad/Slug\n' > .tasks/.active-sessions/old-1
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -f .tasks/.active-sessions/new-1 ]
  [ "$(line)" = 'Chat cleared · the task carried over > /quorum:run' ]
}

@test "prompt-adopt: line a map marker with no valid map reads the map carried over" {
  mkdir -p .tasks/.map-sessions; printf 'Bad/Map\n' > .tasks/.map-sessions/old-1
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -f .tasks/.map-sessions/new-1 ]
  [ "$(line)" = 'Chat cleared · the map carried over > /quorum:map' ]
}

@test "prompt-adopt: line a pointer and a map marker read the task, not the map" {
  "$BIN/quorum-state" --task demo set status IN_REVIEW
  old_files old-1 pointer map
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ "$(line)" = 'Chat cleared · demo carried over at Review, round 1 > /quorum:review-loop' ]
}

@test "prompt-adopt: line a task with no state.md names no stage" {
  rm .tasks/demo/state.md
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ "$(line)" = 'Chat cleared · demo carried over > /quorum:run' ]
}

@test "prompt-adopt: line after a missing transcript at the first prompt reads picked up at your second message" {
  old_files old-1 pointer run
  old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  clear_log "$NEWLOG" old-1
  hook
  [ "$status" -eq 0 ]
  [ "$(line)" = 'Chat cleared · demo picked up at your second message > /quorum:run' ]
}

@test "prompt-adopt: line nothing moved prints nothing" {
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -z "$output" ]
  [ -z "$stderr" ]
  [ -f "$SCR/quorum-adopt-done" ]
}

# ---- usage: the cleared session's own row, written by a detached child after the line ----

@test "prompt-adopt: usage a via-clear record writes the old session's row, also when nothing moved" {
  local f
  clear_log "$NEWLOG" old-1; old_log old-1
  for f in pointer none; do
    rm -rf .tasks/.usage "$SCR"; USAGE_FILE=.tasks/.usage/old-1.tsv
    [ "$f" = none ] || old_files old-1 "$f"
    hook_in "new-$f" "$NEWLOG"; hook
    [ "$status" -eq 0 ]
    wait_usage "$USAGE_FILE" 15
    [ "$(sed -n 1p "$USAGE_FILE")" = '# quorum-usage 1' ]
    [ "$(sed -n 2p "$USAGE_FILE" | cut -f1)" = '(session)' ]
    [ "$(sed -n 2p "$USAGE_FILE" | cut -f5)" = 2 ]
    [ "$(wc -l < "$USAGE_FILE")" -eq 2 ]
  done
}

@test "prompt-adopt: usage an old transcript in a sibling project folder is found and counted" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1; old_log old-1 "$CLAUDE_CONFIG_DIR/projects/C--elsewhere"
  USAGE_FILE=.tasks/.usage/old-1.tsv
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ "$(line)" = "$LINE > /quorum:run" ]
  wait_usage "$USAGE_FILE" 5
  [ "$(sed -n 2p "$USAGE_FILE" | cut -f5)" = 2 ]
}

@test "prompt-adopt: usage a missing old transcript writes no file" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ -n "$output" ]
  run wait_usage "$WORK/.tasks/.usage/old-1.tsv" 2
  [ "$status" -eq 1 ]
  [ ! -e .tasks/.usage ]
}

# ---- cleared-record: the adoption writes .tasks/.cleared-sessions/<new id> for the desktop app (reference.md) ----

# rec_key KEY FILE: the value of KEY's line in the cleared record FILE.
rec_key() { sed -n "s/^$1 //p" "$2"; }
# rec_keys FILE: the keys of the record, in order, joined by commas.
rec_keys() { sed 's/ .*//' "$1" | paste -sd, -; }
# writer_run BODY: a sourced adopt.sh with QA_MAIN, QA_NEW and QA_MOVED set by hand, then BODY.
writer_run() {
  run bash -c '. "$1/../libexec/adopt.sh"; QA_MAIN=$2 QA_NEW=new-1 QA_MOVED=active; '"$1"'' _ "$BIN" "$WORK"
}

@test "prompt-adopt: cleared-record a first-prompt adoption writes the record with every key" {
  old_files old-1 pointer run map
  clear_log "$NEWLOG" old-1; old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  hook_in new-1 "$NEWLOG"
  t0=$(date +%s); hook; t1=$(date +%s)
  [ "$status" -eq 0 ]
  f=.tasks/.cleared-sessions/new-1
  [ -f "$f" ]
  [ "$(rec_keys "$f")" = line,slug,stage,requests,moved,by,at ]
  [ "$(rec_key line "$f")" = "$LINE" ]
  [ "$(rec_key slug "$f")" = demo ]
  [ "$(rec_key stage "$f")" = BUILDING ]
  [ "$(rec_key requests "$f")" = 2 ]
  [ "$(rec_key moved "$f")" = 'active run map' ]
  [ "$(rec_key by "$f")" = first-prompt ]
  at=$(rec_key at "$f")
  [ "$at" -ge "$t0" ] && [ "$at" -le "$t1" ]
  [ ! -e .tasks/.cleared-sessions/.new-1.tmp ]
}

@test "prompt-adopt: cleared-record a second-prompt adoption writes by second-prompt and the late note" {
  old_files old-1 pointer run
  old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  hook_in new-1 "$NEWLOG"; hook
  [ ! -e .tasks/.cleared-sessions ]
  clear_log "$NEWLOG" old-1
  hook
  f=.tasks/.cleared-sessions/new-1
  [ "$(rec_key line "$f")" = 'Chat cleared · demo picked up at your second message' ]
  [ "$(rec_key by "$f")" = second-prompt ]
}

@test "prompt-adopt: cleared-record a map-only adoption with no old transcript leaves out slug, stage and requests" {
  old_files old-1 map
  clear_log "$NEWLOG" old-1
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  f=.tasks/.cleared-sessions/new-1
  [ "$(rec_keys "$f")" = line,moved,by,at ]
  [ "$(rec_key moved "$f")" = map ]
}

@test "prompt-adopt: cleared-record a value with a newline or CR is written on one line" {
  writer_run 'quorum_adopt_record $'"'"'a\nb\rc'"'"' $'"'"'x\ny'"'"''
  [ "$status" -eq 0 ]
  f=.tasks/.cleared-sessions/new-1
  [ "$(rec_key line "$f")" = 'a b c' ]
  [ "$(rec_key by "$f")" = 'x y' ]
  [ "$(rec_keys "$f")" = line,moved,by,at ]
  [ "$(wc -l < "$f")" -eq 4 ]
  [ -z "$(tr -d '\n' < "$f" | tr -d '[:print:]')" ]
}

@test "prompt-adopt: cleared-record a failed mv leaves no .tmp and no record" {
  mkdir -p "$BATS_TEST_TMPDIR/mvshim"
  printf '#!/bin/sh\nexit 1\n' > "$BATS_TEST_TMPDIR/mvshim/mv"
  chmod +x "$BATS_TEST_TMPDIR/mvshim/mv"
  run env PATH="$BATS_TEST_TMPDIR/mvshim:$PATH" bash -c \
    '. "$1/../libexec/adopt.sh"; QA_MAIN=$2 QA_NEW=new-1 QA_MOVED=active; quorum_adopt_record x first-prompt; echo "rc=$?"; ls -A "$2/.tasks/.cleared-sessions"' _ "$BIN" "$WORK"
  [[ "$output" == rc=1 ]]
  [ ! -e .tasks/.cleared-sessions/.new-1.tmp ]
  [ ! -e .tasks/.cleared-sessions/new-1 ]
}

@test "prompt-adopt: cleared-record quorum_adopt's return 1 or 2 leaves the writer nothing to write" {
  local row
  for row in 1 2; do
    rm -rf .tasks/.active-sessions .tasks/.run-sessions .tasks/.cleared-sessions
    old_files old-0 pointer
    if [ "$row" = 2 ]; then old_files old-1 pointer run; deny_write .tasks/.run-sessions .tasks/.run-sessions/old-1 || skip "this account writes to a read-only folder"; fi
    run bash -c '. "$1/../libexec/adopt.sh"
      quorum_adopt "$1" old-0 new-0; echo "a=$?"
      quorum_adopt "$1" old-1 new-1; echo "b=$?"
      quorum_adopt_record x first-prompt; echo "c=$?"' _ "$BIN"
    [ "$row" != 2 ] || allow_write .tasks/.run-sessions .tasks/.run-sessions/old-1
    [ "$(printf '%s\n' "$output" | sed -n 1p)" = a=0 ]
    [ "$(printf '%s\n' "$output" | sed -n 2p)" = "b=$row" ]
    [ "$(printf '%s\n' "$output" | sed -n 3p)" = c=1 ]
    [ ! -e .tasks/.cleared-sessions ]
  done
}

@test "prompt-adopt: cleared-record nothing moved or a new id that already has a file writes no record and keeps the old one" {
  local row
  clear_log "$NEWLOG" old-1; old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  for row in nothing taken; do
    # Each pass starts its own detached writer: the row of the pass before would end the wait for this one.
    rm -rf .tasks/.active-sessions .tasks/.cleared-sessions "$SCR" "$USAGE_FILE"
    mkdir -p .tasks/.cleared-sessions; printf 'line kept\n' > .tasks/.cleared-sessions/old-1
    if [ "$row" = taken ]; then old_files old-1 pointer; old_files new-1 pointer; fi
    hook_in new-1 "$NEWLOG"; hook
    [ "$status" -eq 0 ]
    [ ! -e .tasks/.cleared-sessions/new-1 ]
    [ "$(cat .tasks/.cleared-sessions/old-1)" = 'line kept' ]
    wait_usage "$USAGE_FILE" 15
  done
}

@test "prompt-adopt: cleared-record a failed move writes no record and keeps the old one" {
  old_files old-1 pointer run map
  mkdir -p .tasks/.cleared-sessions; printf 'line kept\n' > .tasks/.cleared-sessions/old-1
  clear_log "$NEWLOG" old-1; old_log old-1
  hook_in new-1 "$NEWLOG"
  deny_write .tasks/.run-sessions .tasks/.run-sessions/old-1 || skip "this account writes to a read-only folder"
  hook
  allow_write .tasks/.run-sessions .tasks/.run-sessions/old-1
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.cleared-sessions/new-1 ]
  [ "$(cat .tasks/.cleared-sessions/old-1)" = 'line kept' ]
}

@test "prompt-adopt: cleared-record no via-clear record writes none" {
  old_files old-1 pointer
  clear_log "$NEWLOG" old-1 3 subprocess
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.cleared-sessions ]
  [ -f .tasks/.active-sessions/old-1 ]
}

@test "prompt-adopt: cleared-record an unwritable folder still moves the files, prints the line, writes the done flag and leaves no .tmp" {
  old_files old-1 pointer run map
  clear_log "$NEWLOG" old-1; old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  mkdir -p .tasks/.cleared-sessions
  hook_in new-1 "$NEWLOG"
  deny_write .tasks/.cleared-sessions || skip "this account writes to a read-only folder"
  hook
  allow_write .tasks/.cleared-sessions
  [ "$status" -eq 0 ]
  moved_all
  [ "$(line)" = "$LINE > /quorum:run" ]
  [ -f "$SCR/quorum-adopt-done" ]
  [ ! -e .tasks/.cleared-sessions/.new-1.tmp ]
  [ ! -e .tasks/.cleared-sessions/new-1 ]
}

@test "prompt-adopt: cleared-record a later adoption removes the old id's record" {
  old_files old-1 pointer
  mkdir -p .tasks/.cleared-sessions; printf 'line older\n' > .tasks/.cleared-sessions/old-1
  clear_log "$NEWLOG" old-1; old_log old-1; USAGE_FILE=.tasks/.usage/old-1.tsv
  hook_in new-1 "$NEWLOG"; hook
  [ "$status" -eq 0 ]
  [ ! -e .tasks/.cleared-sessions/old-1 ]
  [ -f .tasks/.cleared-sessions/new-1 ]
}

# ---- wiring ----

@test "prompt-adopt: hooks.json runs it at UserPromptSubmit with no matcher and a 10 s timeout" {
  run jqb -c '.hooks.UserPromptSubmit' "$HOOKS/hooks.json"
  [ "$output" = '[{"hooks":[{"type":"command","command":"\"${CLAUDE_PLUGIN_ROOT}\"/hooks/prompt-adopt.sh","timeout":10}]}]' ]
  [ -x "$HOOKS/prompt-adopt.sh" ]
}
