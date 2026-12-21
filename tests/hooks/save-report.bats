#!/usr/bin/env bats
load ../helpers

# The SubagentStop hook that saves an agent's report to the file its prompt names. Each test feeds the hook one
# input and one agent transcript, both in the shape Claude Code 2.1.331 gave them (the input has no
# last_assistant_message; the agent ends by calling SubagentHandback, and its transcript's second `user` entry is a
# harness reminder).
setup() {
  make_repo
  mkdir -p .tasks
  T="$BATS_TEST_TMPDIR/agent-a1.jsonl"
}
teardown() { cleanup_repo; }

# entry JSON-FILTER [jq arguments]: add one line to the transcript.
entry() { local filter=$1; shift; jq -cn "$@" "$filter" >> "$T"; }

# handback REPORT: the agent's closing call, and the tool result that ends its turn.
handback() {
  entry '{type: "assistant", agentId: "a1", message: {role: "assistant", content: [{type: "tool_use", id: "toolu_1", name: "SubagentHandback", input: {message: $r}}]}}' --arg r "$1"
  entry '{type: "user", agentId: "a1", toolEndsTurn: true, message: {role: "user", content: [{type: "tool_result", tool_use_id: "toolu_1", content: "Report delivered."}]}}'
}

# transcript PROMPT [REPORT]: start the transcript again with an agent given PROMPT, which hands back REPORT if given.
# When the variable START is set, the first entry's timestamp (the agent's start) is START.
transcript() {
  : > "$T"
  if [ -n "${START+x}" ]; then
    entry '{type: "user", agentId: "a1", isSidechain: true, timestamp: $s, message: {role: "user", content: $p}}' \
      --arg p "$1" --arg s "$START"
  else
    entry '{type: "user", agentId: "a1", isSidechain: true, message: {role: "user", content: $p}}' --arg p "$1"
  fi
  entry '{type: "user", agentId: "a1", isMeta: true, message: {role: "user", content: "<system-reminder>\nYour final report is delivered through SubagentHandback.\n</system-reminder>"}}'
  entry '{type: "api-request-blob", agentId: "a1", message: {role: "user", content: [{type: "text", text: $p}]}}' --arg p "$1"
  entry '{type: "assistant", agentId: "a1", message: {role: "assistant", content: [{type: "text", text: "Working on it."}]}}'
  if [ "$#" -ge 2 ]; then handback "$2"; fi
}

# stop_input [JSON fields]: the SubagentStop input for that transcript, with the fields given put over it.
stop_input() {
  local extra=${1:-'{}'}
  jq -n --arg c "$WORK" --arg t "$T" --argjson x "$extra" '{session_id: "s1", cwd: $c, permission_mode: "auto", agent_id: "a1", agent_type: "general-purpose", hook_event_name: "SubagentStop", stop_hook_active: false, agent_transcript_path: $t, background_tasks: []} + $x'
}
stop() { stop_input "$@" | "$HOOKS/save-report.sh"; }

# try LINE [REPORT]: an agent whose prompt ends in LINE stops, having handed back REPORT.
try() { transcript "$(printf 'Review the diff.\n%s' "$1")" "${2-the report}"; stop; }

# The files under .tasks/, one per line: empty when nothing was written, a temporary file included.
written() { (cd "$WORK" && find .tasks -type f | sort); }

# The check a test of "writes nothing" ends with: the same fixture does write when the line is a good one.
control() {
  run try 'Report file: .tasks/control/out.md'
  [ "$(cat "$WORK/.tasks/control/out.md")" = "the report" ]
}

@test "a report is written byte for byte" {
  report=$(printf 'Summary: 0 issues found. Ready to land.\nQuote " dollar $HOME backtick ` letter \303\251 end')
  printf '%s' "$report" > "$BATS_TEST_TMPDIR/want"
  run try 'Report file: .tasks/x/out.md' "$report"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/out.md
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]

  # Inner newlines stay line feeds, and the newlines a report ends with are kept: a shell variable would drop them.
  printf 'one\n\ntwo\n\n' > "$BATS_TEST_TMPDIR/want"
  run try 'Report file: .tasks/x/lines.md' $'one\n\ntwo\n\n'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/lines.md
}

@test "parent directories are made" {
  [ ! -e .tasks/a ]
  run try 'Report file: .tasks/a/b/out.md'
  [ "$status" -eq 0 ]
  [ "$(cat .tasks/a/b/out.md)" = "the report" ]
}

@test "an empty or missing report writes nothing" {
  transcript $'Review.\nReport file: .tasks/x/out.md' ''
  run stop;                                       [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$(written)" ]
  # An empty hand-back is the report: the input's last message does not stand in for it.
  run stop '{"last_assistant_message": "other"}'; [ "$status" -eq 0 ]; [ -z "$(written)" ]
  transcript $'Review.\nReport file: .tasks/x/out.md'
  run stop;                                       [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$(written)" ]
  run stop '{"last_assistant_message": null}';    [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$(written)" ]
  run stop '{"last_assistant_message": 7}';       [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$(written)" ]
  run stop '{"last_assistant_message": ""}';      [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$(written)" ]
  # A hand-back whose message is no text is no hand-back.
  entry '{type: "assistant", message: {role: "assistant", content: [{type: "tool_use", name: "SubagentHandback", input: {message: 7}}]}}'
  run stop;                                       [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$(written)" ]
  # A report that was there stays when a later stop has none.
  run try 'Report file: .tasks/x/out.md' 'kept'
  run try 'Report file: .tasks/x/out.md' ''
  [ "$status" -eq 0 ]
  [ "$(cat .tasks/x/out.md)" = "kept" ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
}

@test "a later stop overwrites the file" {
  run try 'Report file: .tasks/x/out.md' 'first, and the longer of the two'
  [ "$(cat .tasks/x/out.md)" = "first, and the longer of the two" ]
  run try 'Report file: .tasks/x/out.md' 'second'
  [ "$status" -eq 0 ]
  [ "$(cat .tasks/x/out.md)" = "second" ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
}

@test "a prompt with no Report file line writes nothing" {
  run try 'Save your report in .tasks/x/out.md'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  run try 'Report file:'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  run try 'Report file: '
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -z "$(written)" ]
  control
}

@test "of two Report file lines the last counts" {
  transcript $'Report file: .tasks/x/first.md\nReview the diff.\nReport file: .tasks/x/second.md' 'the report'
  run stop
  [ "$status" -eq 0 ]
  [ "$(written)" = ".tasks/x/second.md"$'\n'".tasks/x/second.md.from-reply" ]
  # The last one counts when it is refused, too: the hook does not fall back to an earlier line.
  rm -rf .tasks/x
  transcript $'Report file: .tasks/x/first.md\nReport file: ../second.md' 'the report'
  run stop
  [ "$status" -eq 0 ]
  [ -z "$(written)" ]
}

@test "a line not at column 0 is not a Report file line" {
  run try '  Report file: .tasks/x/indented.md'
  [ "$status" -eq 0 ]
  run try 'Put this last: Report file: .tasks/x/midline.md'
  [ "$status" -eq 0 ]
  run try '> Report file: .tasks/x/quoted.md'
  [ "$status" -eq 0 ]
  [ -z "$(written)" ]
  control
}

@test "a path outside .tasks/ writes nothing" {
  mkdir -p .tasks/dir
  for path in ../outside.md "$BATS_TEST_TMPDIR/abs.md" "$WORK/.tasks/x/abs.md" src/x.md .tasks/../up.md \
    .tasks/x/../../up2.md .tasks .tasks/ .tasks/x/ .tasks//x/out.md .tasks/x/c:out.md .tasks/dir tasks/x/out.md; do
    run try "Report file: $path"
    [ "$status" -eq 0 ]; [ -z "$output" ]
  done
  [ -z "$(written)" ]
  [ ! -e ../outside.md ]; [ ! -e "$BATS_TEST_TMPDIR/abs.md" ]; [ ! -e src ]; [ ! -e up.md ]; [ ! -e up2.md ]
  [ ! -e tasks ]; [ ! -e .tasks/x ]
  [ -z "$(ls -A .tasks/dir)" ]
  control
}

@test "a report path with backslashes is written" {
  run try 'Report file: .tasks\x\out.md'
  [ "$status" -eq 0 ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
  # and one that climbs out with them is refused like any other
  run try 'Report file: .tasks\..\up.md'
  [ "$status" -eq 0 ]
  [ ! -e up.md ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
}

@test "a trailing CR, spaces and tabs are not part of the path" {
  transcript "$(printf 'Review the diff.\r\nReport file: .tasks/x/crlf.md\r\n')" 'the report'
  run stop
  [ "$status" -eq 0 ]
  run try "$(printf 'Report file: .tasks/x/blanks.md \t \r')"
  [ "$status" -eq 0 ]
  [ "$(written)" = "$(printf '.tasks/x/%s\n' blanks.md blanks.md.from-reply crlf.md crlf.md.from-reply)" ]
}

@test "rd.md, eval.md and state.md are never written" {
  mkdir -p .tasks/x
  printf 'status: BUILDING\n' > .tasks/x/state.md
  for name in rd.md eval.md state.md RD.md Eval.MD STATE.md rd.md. state.md..; do
    run try "Report file: .tasks/x/$name" 'unlocked: yes'
    [ "$status" -eq 0 ]; [ -z "$output" ]
  done
  run try 'Report file: .tasks/rd.md'
  [ "$status" -eq 0 ]
  [ "$(written)" = ".tasks/x/state.md" ]
  [ "$(cat .tasks/x/state.md)" = "status: BUILDING" ]
  # Only the file's own name counts: a report beside them, or in a folder named like one, is saved.
  run try 'Report file: .tasks/x/rd.md/word.md'
  run try 'Report file: .tasks/x/nord.md'
  [ "$(cat .tasks/x/rd.md/word.md)" = "the report" ]
  [ "$(cat .tasks/x/nord.md)" = "the report" ]
}

@test "a path with a dot segment writes nothing" {
  for path in .tasks/.active .tasks/x/.blind-mode-active .tasks/x/.h/out.md .tasks/x./out.md .tasks/x/./out.md \
    .tasks/x/.. .tasks/x/out.; do
    run try "Report file: $path"
    [ "$status" -eq 0 ]; [ -z "$output" ]
  done
  [ -z "$(written)" ]
  [ ! -e .tasks/x ]; [ ! -e .tasks/x. ]
  control
}

@test "without jq it exits 0 and writes nothing" {
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the report'
  stop_input > "$BATS_TEST_TMPDIR/input.json"
  # A PATH that holds what the hook and its helpers run, and no jq.
  nojq="$BATS_TEST_TMPDIR/nojq"; mkdir -p "$nojq"
  for tool in bash cat dirname git tr mkdir mktemp mv rm grep head sed; do
    printf '#!/bin/sh\nexec "%s" "$@"\n' "$(command -v "$tool")" > "$nojq/$tool"
    chmod +x "$nojq/$tool"
  done
  bash_path=$(command -v bash)
  run env PATH="$nojq" "$bash_path" -c 'command -v jq'
  [ "$status" -ne 0 ]
  run env PATH="$nojq" "$bash_path" "$HOOKS/save-report.sh" < "$BATS_TEST_TMPDIR/input.json"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -z "$(written)" ]
  # With jq back, the same input writes.
  run "$HOOKS/save-report.sh" < "$BATS_TEST_TMPDIR/input.json"
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
}

@test "a report is written byte for byte with a jq without --binary" {
  # The real jq, asked for two lines: a \r between them means it writes CRLF without --binary (Windows).
  case "$(jq -rn '"x","y"')" in
    *$'\r'*) skip "jq without --binary writes CRLF line ends here (Windows), so this case can't keep LF" ;;
  esac
  # A jq that, like macOS's /usr/bin/jq, rejects --binary and -b, and otherwise runs the real one.
  shim="$BATS_TEST_TMPDIR/nobinary"; mkdir -p "$shim"
  printf '#!/bin/sh\nfor a; do case "$a" in --binary|-b) echo "jq: Unknown option $a" >&2; exit 2 ;; esac; done\nexec "%s" "$@"\n' \
    "$(command -v jq)" > "$shim/jq"
  chmod +x "$shim/jq"
  run env PATH="$shim:$PATH" jq --binary -n empty
  [ "$status" -ne 0 ]
  report=$'Summary: ok\r\nletter \303\251\n\n'
  printf '%s' "$report" > "$BATS_TEST_TMPDIR/want"
  transcript $'Review.\nReport file: .tasks/x/out.md' "$report"
  run bash -c 'PATH="$1:$PATH" "$2/save-report.sh"' _ "$shim" "$HOOKS" < <(stop_input)
  [ "$status" -eq 0 ]; [ -z "$output" ]
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/out.md
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
}

@test "unreadable input exits 0 and prints nothing" {
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the report'
  run bash -c "echo 'not json' | '$HOOKS/save-report.sh'";  [ "$status" -eq 0 ]; [ -z "$output" ]
  run bash -c "'$HOOKS/save-report.sh' < /dev/null";        [ "$status" -eq 0 ]; [ -z "$output" ]
  run bash -c "echo '[1, 2]' | '$HOOKS/save-report.sh'";    [ "$status" -eq 0 ]; [ -z "$output" ]
  # JSON with no transcript, and with no directory to work from
  run stop '{"agent_transcript_path": null}';               [ "$status" -eq 0 ]; [ -z "$output" ]
  run bash -c "jq -n '{hook_event_name: \"SubagentStop\", agent_type: \"general-purpose\"}' | '$HOOKS/save-report.sh'"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop '{"cwd": null}';                                 [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop "$(jq -n --arg c "$WORK/gone" '{cwd: $c}')";     [ "$status" -eq 0 ]; [ -z "$output" ]
  # a transcript that isn't JSON, and one whose first user entry has no text
  printf 'not json\n' > "$T"
  run stop;                                                 [ "$status" -eq 0 ]; [ -z "$output" ]
  : > "$T"
  entry '{type: "user", message: {role: "user"}}'
  handback 'the report'
  run stop;                                                 [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -z "$(written)" ]
  control
}

@test "an empty agent_type or a transcript path with no file does nothing" {
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the report'
  run stop '{"agent_type": ""}';                            [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop '{"agent_type": null}';                          [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop "$(jq -n --arg t "$BATS_TEST_TMPDIR/agent-gone.jsonl" '{agent_transcript_path: $t, last_assistant_message: "other"}')"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop "$(jq -n --arg t "$BATS_TEST_TMPDIR" '{agent_transcript_path: $t}')"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -z "$(written)" ]
  run stop '{"agent_type": "quorum:code-reviewer", "stop_hook_active": true}'
  [ "$(cat .tasks/x/out.md)" = "the report" ]
}

@test "the report is the last hand-back's message, and the input's last message only without one" {
  transcript $'Review.\nReport file: .tasks/x/out.md' 'an earlier hand-back'
  handback 'the hand-back'
  entry '{type: "assistant", message: {role: "assistant", content: [{type: "text", text: "Done."}, {type: "tool_use", id: "toolu_2", name: "Bash", input: {message: "not a hand-back"}}]}}'
  run stop '{"last_assistant_message": "Done."}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "the hand-back" ]
  # No hand-back call: an agent that ended with plain text, as a headless one may.
  printf 'plain\n\n' > "$BATS_TEST_TMPDIR/want"
  transcript $'Review.\nReport file: .tasks/x/plain.md'
  run stop '{"last_assistant_message": "plain\n\n"}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/plain.md
}

@test "the prompt is the transcript's first user entry" {
  # A later user entry (a harness reminder, a tool result) that holds the line names no file.
  transcript 'Review the diff.' 'the report'
  entry '{type: "user", isMeta: true, message: {role: "user", content: "Report file: .tasks/x/later.md"}}'
  run stop
  [ "$status" -eq 0 ]
  [ -z "$(written)" ]
  transcript $'Review the diff.\nReport file: .tasks/x/first.md' 'the report'
  entry '{type: "user", isMeta: true, message: {role: "user", content: "Report file: .tasks/x/later.md"}}'
  run stop
  [ "$(written)" = ".tasks/x/first.md"$'\n'".tasks/x/first.md.from-reply" ]
  # A prompt given as text blocks is read the same way.
  rm -rf .tasks/x
  : > "$T"
  entry '{type: "user", message: {role: "user", content: [{type: "text", text: "Review the diff.\n"}, {type: "image"}, {type: "text", text: "Report file: .tasks/x/blocks.md"}]}}'
  handback 'the report'
  run stop
  [ "$(written)" = ".tasks/x/blocks.md"$'\n'".tasks/x/blocks.md.from-reply" ]
}

@test "the file goes under the repo's .tasks, from a subdirectory and from backslash paths" {
  mkdir -p sub/dir
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the report'
  run stop "$(jq -n --arg c "$WORK/sub/dir" '{cwd: $c}')"
  [ "$status" -eq 0 ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
  [ ! -e sub/dir/.tasks ]
  # The input's cwd says where the session works; the hook itself may start anywhere.
  rm -rf .tasks/x
  run bash -c 'cd "$1" && "$2/save-report.sh"' _ "$BATS_TEST_TMPDIR" "$HOOKS" < <(stop_input)
  [ "$status" -eq 0 ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
  [ ! -e "$BATS_TEST_TMPDIR/.tasks" ]
  # Windows gives cwd and the transcript's path with backslashes.
  rm -rf .tasks/x
  run stop "$(jq -n --arg c "${WORK//\//\\}" --arg t "${T//\//\\}" '{cwd: $c, agent_transcript_path: $t}')"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
}

@test "hooks.json runs it at every SubagentStop, beside the builder's checks" {
  # jq on Windows ends each line with \r, so the reads strip it.
  jq_lf() { run bash -c 'set -o pipefail; jq -r "$1" "$2" | tr -d "\r"' _ "$1" "$HOOKS/hooks.json"; }
  jq_lf '.hooks.SubagentStop[] | select(any(.hooks[]; .command | endswith("/hooks/save-report.sh")))
    | [.matcher, (.hooks | length), .hooks[0].type, .hooks[0].timeout] | @json'
  [ "$status" -eq 0 ]; [ "$output" = '[null,1,"command",10]' ]
  jq_lf '.hooks.SubagentStop[0].matcher, .hooks.SubagentStop[0].hooks[0].command, (.hooks.SubagentStop | length)'
  [ "$status" -eq 0 ]
  [ "${lines[0]}" = '^quorum:builder$' ]
  [[ "${lines[1]}" == *"/hooks/stop-verify.sh" ]] || return 1
  [ "${lines[2]}" = 3 ]   # the builder's checks, this hook, then save-usage.sh
  [ -x "$HOOKS/save-report.sh" ]
}

# The rest are the three branches: keep a fresh file, ask a Quorum agent once, save the reply with a marker.
# qstop [JSON fields]: the stop of quorum:code-reviewer, with the fields given put over it.
qstop() {
  local extra=${1:-'{}'}
  stop "$(jq -n --argjson x "$extra" '{agent_type: "quorum:code-reviewer"} + $x')"
}
# old FILE STAMP: give FILE (made if missing) the UTC time 2020-01-01T<STAMP>Z.
old() { [ -e "$1" ] || : > "$1"; touch -d "2020-01-01T$2Z" "$1"; }

@test "a file the agent wrote after its start is kept, and a stale marker removed" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the reply'
  mkdir -p .tasks/x; printf 'mine' > .tasks/x/out.md
  old .tasks/x/out.md 10:00:01; old .tasks/x/out.md.from-reply 10:00:00
  run qstop
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "mine" ]
  [ "$(written)" = ".tasks/x/out.md" ]
}

@test "after the ask, a file the agent wrote is kept and the stale marker removed" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the reply'
  mkdir -p .tasks/x; printf 'mine' > .tasks/x/out.md
  old .tasks/x/out.md 10:00:01; old .tasks/x/out.md.from-reply 10:00:00
  run qstop '{"stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "mine" ]
  [ ! -e .tasks/x/out.md.from-reply ]
  [ "$(written)" = ".tasks/x/out.md" ]
}

@test "a file not newer than the start, or with no readable start, is not fresh" {
  # Not newer than the start: the fraction is dropped, and the same second is not after it.
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the reply'
  mkdir -p .tasks/x; printf 'mine' > .tasks/x/out.md; old .tasks/x/out.md 10:00:00
  run qstop '{"stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "the reply" ]
  # No timestamp, or one that isn't a UTC time: a file written just now is not fresh either.
  for START in - '' yesterday 2020-01-01 '2020-01-01 10:00:00Z' 2020-01-01T10:00:00 2020-01-01T10:00:00+01:00 \
    2020-01-01T10:00:00.Z; do
    if [ "$START" = - ]; then unset START; fi
    transcript $'Review.\nReport file: .tasks/x/out.md' 'the reply'
    printf 'mine' > .tasks/x/out.md; rm -f .tasks/x/out.md.from-reply
    run qstop '{"stop_hook_active": true}'
    [ "$status" -eq 0 ]; [ -z "$output" ]
    [ "$(cat .tasks/x/out.md)" = "the reply" ]
  done
  # A timestamp that is not a string.
  : > "$T"
  entry '{type: "user", timestamp: 1577872801, message: {role: "user", content: "Review.\nReport file: .tasks/x/out.md"}}'
  handback 'the reply'
  printf 'mine' > .tasks/x/out.md; rm -f .tasks/x/out.md.from-reply
  run qstop '{"stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "the reply" ]
}

@test "a quorum agent with no fresh file is asked once" {
  START=2020-01-01T10:00:00.700Z
  # A plain-text stop, as a foreground agent ends: the block can still resume it.
  transcript $'Review.\nReport file: .tasks/x/out.md'
  run qstop '{"last_assistant_message": "the reply"}'
  [ "$status" -eq 0 ]
  [ "$(printf '%s' "$output" | jq -r '.decision')" = block ]
  reason=$(printf '%s' "$output" | jq -r '.reason')
  [[ "$reason" == *".tasks/x/out.md"* ]] || return 1
  [[ "$reason" == *"Write tool"* ]] || return 1
  # It asks for the one-line hand-back, not the report again.
  [[ "$reason" == *"reply with one line: your report's status line, then \` · \` and that path"* ]] || return 1
  [[ "$reason" != *"same report"* ]] || return 1
  [ -z "$(written)" ]
  control
}

@test "after the ask the reply is saved byte for byte, then an empty marker" {
  START=2020-01-01T10:00:00.700Z
  report=$'Summary: ok\r\nletter \303\251 end'
  printf '%s' "$report" > "$BATS_TEST_TMPDIR/want"
  transcript $'Review.\nReport file: .tasks/x/out.md' "$report"
  run qstop '{"stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/out.md
  [ -f .tasks/x/out.md.from-reply ]; [ ! -s .tasks/x/out.md.from-reply ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
  # The marker is made after the file, so the file is not newer than it.
  [ -z "$(find .tasks/x/out.md -newer .tasks/x/out.md.from-reply)" ]
}

@test "a later stop saves over a file that has the marker" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' 'r1'
  run qstop '{"stop_hook_active": true}'
  [ "$(cat .tasks/x/out.md)" = "r1" ]; [ -f .tasks/x/out.md.from-reply ]
  transcript $'Review.\nReport file: .tasks/x/out.md' 'r2'
  run qstop '{"stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "r2" ]
}

@test "the builder is never asked; each stop saves when the file isn't fresh and touches .last-stop" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Build.\nReport file: .tasks/x/out.md' 'r1'
  run stop '{"agent_type": "quorum:builder", "stop_hook_active": false}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "r1" ]
  [ "$(written)" = "$(printf '.tasks/x/%s\n' out.md out.md.from-reply out.md.last-stop)" ]
  [ ! -s .tasks/x/out.md.last-stop ]
}

@test "a builder's Write counts for that run only" {
  START=2020-01-01T10:00:00.700Z
  mkdir -p .tasks/x; printf 'mine' > .tasks/x/out.md; old .tasks/x/out.md 10:00:05
  transcript $'Build.\nReport file: .tasks/x/out.md' 'r1'
  run stop '{"agent_type": "quorum:builder"}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "mine" ]
  [ -f .tasks/x/out.md.last-stop ]
  # A later run's stop, with no Write of its own: the file is older than the stamp, which holds another run's
  # mark, so that stop's reply is saved.
  START=2020-01-01T10:00:02.700Z
  transcript $'Build.\nReport file: .tasks/x/out.md' 'r2'
  run stop '{"agent_type": "quorum:builder"}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "r2" ]
  # A Write after that stop's stamp (and marker): the next stop keeps it and removes the marker.
  printf 'mine2' > .tasks/x/out.md
  old .tasks/x/out.md.last-stop 10:00:06; old .tasks/x/out.md.from-reply 10:00:06; old .tasks/x/out.md 10:00:07
  transcript $'Build.\nReport file: .tasks/x/out.md' 'r3'
  run stop '{"agent_type": "quorum:builder"}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "mine2" ]
  [ ! -e .tasks/x/out.md.from-reply ]
}

# One hand-back fires two SubagentStop events: one as the Write lands, one as the hand-back returns. The agent
# writes nothing between them, so the second must not save its one-line hand-back over the report it just kept.
@test "the two stops of one hand-back keep the builder's report" {
  START=2020-01-01T10:00:00.700Z
  report=$'Built: 1 commits, last abc1234; Not verified: nothing\n\n1. **Changes:** it did the work.\n'
  printf '%s' "$report" > "$BATS_TEST_TMPDIR/want"
  status_line='Built: 1 commits, last abc1234; Not verified: nothing'
  transcript $'Build.\nReport file: .tasks/x/out.md' "$status_line · .tasks/x/out.md"
  # The builder's Write, in the same second as its hand-back: never newer than the stamp this stop writes.
  mkdir -p .tasks/x; printf '%s' "$report" > .tasks/x/out.md; old .tasks/x/out.md 10:00:01
  run stop '{"agent_type": "quorum:builder"}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/out.md
  [ -f .tasks/x/out.md.last-stop ]
  # The second stop of the same run keeps the file again, marker and all.
  run stop '{"agent_type": "quorum:builder", "stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/out.md
  [ ! -e .tasks/x/out.md.from-reply ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.last-stop" ]
  # A third stop, no Write between them: still the report, and it passes the check the build stage runs.
  run stop '{"agent_type": "quorum:builder"}'
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/out.md
  run "$BIN/quorum-report-check" build .tasks/x/out.md
  [ "$status" -eq 0 ]
}

# The stamp of a stop that saved a reply holds no run's mark, so the file stays replaceable.
@test "a builder stop that saved a reply leaves the file replaceable" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Build.\nReport file: .tasks/x/out.md' 'r1'
  run stop '{"agent_type": "quorum:builder"}'
  [ "$status" -eq 0 ]; [ "$(cat .tasks/x/out.md)" = "r1" ]
  [ ! -s .tasks/x/out.md.last-stop ]
  transcript $'Build.\nReport file: .tasks/x/out.md' 'r2'
  run stop '{"agent_type": "quorum:builder", "stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "r2" ]
}

@test "another plugin's code-reviewer is not asked" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the reply'
  run stop '{"agent_type": "code-reviewer", "stop_hook_active": false}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "the reply" ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
}

@test "an empty reply writes no file and no marker" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' ''
  run qstop '{"stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -z "$(written)" ]
  control
}

@test "every refusal neither blocks nor writes, for a quorum agent too" {
  START=2020-01-01T10:00:00.700Z
  for path in ../x.md .tasks/x/RD.md; do
    transcript "$(printf 'Review.\nReport file: %s' "$path")" 'the reply'
    run qstop;                                                       [ "$status" -eq 0 ]; [ -z "$output" ]
  done
  transcript $'Review.\nReport file: .tasks/x/out.md' 'the reply'
  run qstop '{"cwd": null}';                                         [ "$status" -eq 0 ]; [ -z "$output" ]
  run qstop "$(jq -n --arg c "$WORK/gone" '{cwd: $c}')";             [ "$status" -eq 0 ]; [ -z "$output" ]
  run bash -c "echo 'not json' | '$HOOKS/save-report.sh'";           [ "$status" -eq 0 ]; [ -z "$output" ]
  mkdir -p .tasks/dir
  transcript $'Review.\nReport file: .tasks/dir' 'the reply'
  run qstop;                                                         [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -z "$(written)" ]; [ ! -e ../x.md ]
  control
}

@test "two agents' stops write two files; neither touches the other's marker" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/a1.md' 'one'
  run qstop '{"stop_hook_active": true}'
  old .tasks/x/a1.md.from-reply 10:00:00; old "$BATS_TEST_TMPDIR/ref" 10:00:00
  T="$BATS_TEST_TMPDIR/agent-a2.jsonl"
  transcript $'Review.\nReport file: .tasks/x/a2.md' 'two'
  run qstop '{"agent_id": "a2", "stop_hook_active": true}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/a1.md)" = "one" ]; [ "$(cat .tasks/x/a2.md)" = "two" ]
  [ "$(written)" = "$(printf '.tasks/x/%s\n' a1.md a1.md.from-reply a2.md a2.md.from-reply)" ]
  [ -z "$(find .tasks/x/a1.md.from-reply -newer "$BATS_TEST_TMPDIR/ref")" ]
}

@test "a project folder above the repo saves the report in the repo" {
  # A session opened on a non-git folder above the repo: CLAUDE_PROJECT_DIR is that folder and the hook runs from it,
  # while the input (stop_input) names session s1 and the repo as its cwd.
  nest_repo
  mkdir -p .tasks/demo .tasks/.active-sessions; printf 'demo\n' > .tasks/.active-sessions/s1
  cd "$PARENT"; export CLAUDE_PROJECT_DIR="$PARENT"
  run try 'Report file: .tasks/demo/review/x.md'
  [ "$status" -eq 0 ]
  [ "$(cat "$WORK/.tasks/demo/review/x.md")" = "the report" ]
  [ ! -e "$PARENT/.tasks" ]
}

# A background agent in the desktop app ends its run with SubagentHandback; a block after that call can't resume it.
@test "a hand-back with no file is saved at once, not asked" {
  START=2020-01-01T10:00:00.700Z
  report=$'Summary: 0 issues found. Ready to land.\n'
  printf '%s' "$report" > "$BATS_TEST_TMPDIR/want"
  transcript $'Review.\nReport file: .tasks/x/out.md' "$report"
  run qstop
  [ "$status" -eq 0 ]; [ -z "$output" ]
  cmp "$BATS_TEST_TMPDIR/want" .tasks/x/out.md
  [ -f .tasks/x/out.md.from-reply ]; [ ! -s .tasks/x/out.md.from-reply ]
  [ "$(written)" = ".tasks/x/out.md"$'\n'".tasks/x/out.md.from-reply" ]
  # The saved file passes the report check.
  run "$BIN/quorum-report-check" review .tasks/x/out.md
  [ "$status" -eq 0 ]
}

@test "a hand-back after a later tool call is no hand-back: the agent is asked" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' 'an early hand-back'
  entry '{type: "assistant", message: {role: "assistant", content: [{type: "tool_use", id: "toolu_2", name: "Bash", input: {command: "true"}}]}}'
  run qstop
  [ "$status" -eq 0 ]
  [ "$(printf '%s' "$output" | jq -r '.decision')" = block ]
  [ -z "$(written)" ]
}

@test "a hand-back with a fresh file keeps the file and removes the marker" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' 'Summary: 0 issues found. Ready to land. · .tasks/x/out.md'
  mkdir -p .tasks/x; printf 'mine' > .tasks/x/out.md
  old .tasks/x/out.md 10:00:01; old .tasks/x/out.md.from-reply 10:00:00
  run qstop
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "mine" ]
  [ "$(written)" = ".tasks/x/out.md" ]
}

@test "a builder that hands back is not asked, and its stop is stamped" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Build.\nReport file: .tasks/x/out.md' 'r1'
  run stop '{"agent_type": "quorum:builder"}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "r1" ]
  [ "$(written)" = "$(printf '.tasks/x/%s\n' out.md out.md.from-reply out.md.last-stop)" ]
  # With a Write after the stamp, the next hand-back keeps the file and stamps again.
  printf 'mine' > .tasks/x/out.md
  old .tasks/x/out.md.last-stop 10:00:06; old .tasks/x/out.md.from-reply 10:00:06; old .tasks/x/out.md 10:00:07
  transcript $'Build.\nReport file: .tasks/x/out.md' 'r2'
  run stop '{"agent_type": "quorum:builder"}'
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(cat .tasks/x/out.md)" = "mine" ]
  [ ! -e .tasks/x/out.md.from-reply ]
  [ -n "$(find .tasks/x/out.md.last-stop -newer .tasks/x/out.md)" ]
}

@test "a hand-back with an empty message writes nothing and does not block" {
  START=2020-01-01T10:00:00.700Z
  transcript $'Review.\nReport file: .tasks/x/out.md' ''
  run qstop
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ -z "$(written)" ]
  control
}
