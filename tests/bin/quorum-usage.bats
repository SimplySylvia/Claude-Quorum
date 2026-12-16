#!/usr/bin/env bats
load ../helpers

setup() {
  make_repo
  mkdir -p .tasks/one .tasks/two
  printf 'one\n' > .tasks/.active
}
teardown() { cleanup_repo; }

# write SLUG ROW... — a usage.tsv for SLUG, each ROW given with spaces where the tabs go.
write() {
  local slug=$1 f; shift
  f=.tasks/$slug/usage.tsv
  printf '# quorum-usage 1\n' > "$f"
  local r; for r in "$@"; do printf '%s\n' "$r" | tr ' ' '\t' >> "$f"; done
}

two_runs() {
  write one \
    'quorum:code-reviewer 2026-03-01T10:00:00.000Z 2026-03-01T10:02:30.000Z claude-opus-5-5 9 18 36512 203434 5146' \
    'quorum:docs-auditor 2026-03-01T10:00:10.000Z 2026-03-01T10:01:40.000Z claude-haiku-5-5 6 12 18200 92110 1840'
}

@test "one task: a line per agent and model, a total, and a span" {
  two_runs
  run "$BIN/quorum-usage" --task one
  [ "$status" -eq 0 ]
  [[ "$output" == *"quorum:code-reviewer"*"opus-5-5"* ]]
  [[ "$output" == *"quorum:docs-auditor"*"haiku-5-5"* ]]
  [[ "$output" == *"203,434"* ]]          # thousands separators
  [[ "$output" == *TOTAL* ]]
  [[ "$output" == *"span "* ]]
}

@test "runs of one agent on one model are one line; a second model is its own" {
  write one \
    'quorum:code-reviewer 2026-03-01T10:00:00.000Z 2026-03-01T10:00:10.000Z claude-opus-5-5 2 1 10 100 5' \
    'quorum:code-reviewer 2026-03-01T10:00:00.000Z 2026-03-01T10:00:10.000Z claude-opus-5-5 3 1 10 100 5' \
    'quorum:code-reviewer 2026-03-01T10:00:00.000Z 2026-03-01T10:00:10.000Z claude-haiku-5-5 4 1 10 100 5'
  run "$BIN/quorum-usage" --task one
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | grep -c 'quorum:code-reviewer')" -eq 2 ]
  [[ "$(printf '%s\n' "$output" | grep 'opus-5-5')" == *" 2 "*" 5 "* ]]   # 2 runs, 5 requests
}

# WALL adds each run's own time, so two agents that overlap count twice; SPAN is the clock.
@test "wall time sums overlapping runs and the span does not" {
  two_runs
  run "$BIN/quorum-usage" --task one
  [[ "$(printf '%s\n' "$output" | grep TOTAL)" == *4m00s* ]]   # 2m30s + 1m30s
  [[ "$output" == *"span 2m30s"* ]]
}

@test "the dates are read without date(1), over a leap day and an hour boundary" {
  write one \
    'quorum:prover 2024-02-28T23:59:00.000Z 2024-02-29T00:01:00.000Z claude-opus-5-5 1 1 1 1 1' \
    'quorum:builder 2024-03-01T10:00:00.000Z 2024-03-01T12:30:00.000Z claude-opus-5-5 1 1 1 1 1'
  run "$BIN/quorum-usage" --task one
  [ "$status" -eq 0 ]
  [[ "$(printf '%s\n' "$output" | grep prover)" == *2m00s* ]]
  [[ "$(printf '%s\n' "$output" | grep builder)" == *2h30m* ]]
}

@test "--all rolls up every task" {
  two_runs
  write two 'quorum:verifier-voter 2026-03-02T10:00:00.000Z 2026-03-02T10:00:30.000Z claude-opus-5-5 8 16 30110 410900 3012'
  run "$BIN/quorum-usage" --all
  [ "$status" -eq 0 ]
  [[ "$output" == *quorum:code-reviewer* ]] && [[ "$output" == *quorum:verifier-voter* ]]
}

@test "session rows are reported apart from the tasks, and never inside one" {
  two_runs
  mkdir -p .tasks/.usage
  printf '# quorum-usage 1\n' > .tasks/.usage/sess1.tsv
  printf '(session)\t2026-03-01T09:00:00.000Z\t2026-03-01T11:00:00.000Z\tclaude-opus-5\t412\t900\t2100400\t44120900\t210300\n' \
    >> .tasks/.usage/sess1.tsv
  run "$BIN/quorum-usage" --all
  [ "$status" -eq 0 ]
  [[ "$output" == *"Sessions (not attributed to any task)"* ]]
  [[ "$output" == *"44,120,900"* ]]
  run "$BIN/quorum-usage" --task one
  [[ "$output" != *"(session)"* ]]
}

@test "--raw prints a header and the rows, with the slug in front" {
  two_runs
  run "$BIN/quorum-usage" --raw --task one
  [ "$status" -eq 0 ]
  [[ "$(printf '%s\n' "$output" | sed -n 1p)" == '# quorum-usage 1'*TASK*AGENT* ]]
  [ "$(printf '%s\n' "$output" | sed -n 2p | cut -f1)" = one ]
  [ "$(printf '%s\n' "$output" | sed -n 2p | cut -f2)" = quorum:code-reviewer ]
}

@test "with no --task it reads the active task" {
  two_runs
  run "$BIN/quorum-usage"
  [ "$status" -eq 0 ]; [[ "$output" == *quorum:code-reviewer* ]]
}

@test "no rows yet is a note, not an error" {
  run "$BIN/quorum-usage" --task one;  [ "$status" -eq 0 ]; [[ "$output" == *"No usage recorded for one yet."* ]]
  run "$BIN/quorum-usage" --all;       [ "$status" -eq 0 ]; [[ "$output" == *"No usage recorded yet."* ]]
  printf '# quorum-usage 1\n' > .tasks/one/usage.tsv
  run "$BIN/quorum-usage" --task one;  [ "$status" -eq 0 ]; [[ "$output" == *"no rows"* ]]
}

@test "a short or commented line is skipped, and CRLF line ends are read" {
  printf '# quorum-usage 1\r\n' > .tasks/one/usage.tsv
  printf 'quorum:code-reviewer\t2026-03-01T10:00:00.000Z\t2026-03-01T10:00:30.000Z\tclaude-opus-5-5\t2\t4\t8\t16\t32\r\n' \
    >> .tasks/one/usage.tsv
  printf 'truncated\trow\n' >> .tasks/one/usage.tsv
  run "$BIN/quorum-usage" --task one
  [ "$status" -eq 0 ]
  [[ "$output" == *quorum:code-reviewer* ]]
  [[ "$output" != *truncated* ]]
  [[ "$(printf '%s\n' "$output" | grep TOTAL)" == *" 1 "* ]]
}

@test "no price is ever printed" {
  two_runs
  run "$BIN/quorum-usage" --task one
  [[ "$output" != *'$'* ]]
  run "$BIN/quorum-usage" --help
  [[ "$output" != *'$'* ]]
}

@test "--help prints the usage block" {
  run "$BIN/quorum-usage" --help
  [ "$status" -eq 0 ]; [[ "$output" == *"quorum-usage --all"* ]]
}

@test "bad arguments fail with a message and no table" {
  run "$BIN/quorum-usage" --bogus;            [ "$status" -ne 0 ]; [[ "$output" == *"unknown argument"* ]]
  run "$BIN/quorum-usage" --all --task one;   [ "$status" -ne 0 ]; [[ "$output" == *"not used together"* ]]
  run "$BIN/quorum-usage" --task;             [ "$status" -ne 0 ]; [[ "$output" == *"needs a slug"* ]]
  run "$BIN/quorum-usage" --task ../etc;      [ "$status" -ne 0 ]; [[ "$output" == *"not a task slug"* ]]
  run "$BIN/quorum-usage" --task nope;        [ "$status" -ne 0 ]; [[ "$output" == *"no such task"* ]]
}
