#!/usr/bin/env bats
load ../helpers

FIX="$BATS_TEST_DIRNAME/../fixtures/usage"

setup() {
  make_repo
  mkdir -p .tasks/demo
  printf 'demo\n' > .tasks/.active
}
teardown() { cleanup_repo; }

# One SubagentStop, with whatever fields the case needs. An absent value is left out of the JSON.
stop() {
  jq -n --arg a "${1-}" --arg t "${2-}" --arg c "${3:-$WORK}" \
    '{cwd: $c} + (if $a == "" then {} else {agent_type: $a} end)
     + (if $t == "" then {} else {agent_transcript_path: $t} end)' \
    | "$HOOKS/save-usage.sh"
}

rows() { grep -v '^#' .tasks/demo/usage.tsv; }

@test "a run is recorded as one row, with the header, and says nothing" {
  run stop quorum:code-reviewer "$FIX/dedup.jsonl"
  [ "$status" -eq 0 ]; [ -z "$output" ]
  [ "$(sed -n 1p .tasks/demo/usage.tsv)" = '# quorum-usage 1' ]
  [ "$(rows | wc -l | tr -d ' ')" -eq 1 ]
  [ "$(rows)" = "$(printf 'quorum:code-reviewer\t2026-01-02T03:04:05.000Z\t2026-01-02T03:09:05.500Z\tclaude-opus-5-5\t3\t6\t600\t3000\t60')" ]
}

# The point of the whole hook: six assistant lines carry three responses, and each usage object is repeated on
# every line of its response. Counting per line would give 6 requests and 5000 cache reads instead of 3 and 3000.
@test "lines that repeat one response's usage are counted once" {
  stop quorum:code-reviewer "$FIX/dedup.jsonl"
  [ "$(rows | cut -f5)" = 3 ]
  [ "$(rows | cut -f8)" = 3000 ]
  [ "$(rows | cut -f9)" = 60 ]
}

@test "a second run appends, and the header is written only once" {
  stop quorum:code-reviewer "$FIX/dedup.jsonl"
  stop quorum:docs-auditor "$FIX/two-models.jsonl"
  [ "$(grep -c '^# quorum-usage 1$' .tasks/demo/usage.tsv)" -eq 1 ]
  [ "$(rows | wc -l | tr -d ' ')" -eq 2 ]
  [ "$(rows | sed -n 2p | cut -f1)" = quorum:docs-auditor ]
}

@test "two models in one run are both named" {
  stop quorum:builder "$FIX/two-models.jsonl"
  [ "$(rows | cut -f4)" = 'claude-opus-5-5+claude-haiku-5-5' ]
}

@test "a response with no request id still counts once" {
  stop quorum:prover "$FIX/no-request-id.jsonl"
  [ "$(rows | cut -f5)" = 1 ]
  [ "$(rows | cut -f9)" = 5 ]
}

@test "a truncated line and a field of the wrong type don't end the scan" {
  run stop quorum:code-reviewer "$FIX/corrupt.jsonl"
  [ "$status" -eq 0 ]
  [ "$(rows | cut -f2)" = 2026-01-02T03:04:10.000Z ]
  [ "$(rows | cut -f3)" = 2026-01-02T03:04:30.000Z ]
  [ "$(rows | cut -f7)" = 30 ]   # the good lines' cache writes; the odd line adds nothing
}

@test "a transcript with no turn to count writes no file" {
  run stop quorum:code-reviewer "$FIX/no-turns.jsonl"; [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop quorum:code-reviewer "$FIX/empty.jsonl";    [ "$status" -eq 0 ]; [ -z "$output" ]
  [ ! -e .tasks/demo/usage.tsv ]
}

@test "anything it can't use exits 0, says nothing, and writes nothing" {
  run stop '' "$FIX/dedup.jsonl";                        [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop quorum:code-reviewer "$FIX/not-there.jsonl";  [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop quorum:code-reviewer '';                      [ "$status" -eq 0 ]; [ -z "$output" ]
  run stop quorum:code-reviewer "$FIX/dedup.jsonl" "$WORK/no-such-dir"; [ "$status" -eq 0 ]; [ -z "$output" ]
  run bash -c "printf 'not json' | '$HOOKS/save-usage.sh'"; [ "$status" -eq 0 ]; [ -z "$output" ]
  run bash -c "printf '' | '$HOOKS/save-usage.sh'";         [ "$status" -eq 0 ]; [ -z "$output" ]
  [ ! -e .tasks/demo/usage.tsv ]
}

@test "an agent_type holding a tab or newline is refused, so a row stays one line" {
  run stop "$(printf 'quorum:x\tquorum:y')" "$FIX/dedup.jsonl"; [ "$status" -eq 0 ]
  run stop "$(printf 'quorum:x\nquorum:y')" "$FIX/dedup.jsonl"; [ "$status" -eq 0 ]
  [ ! -e .tasks/demo/usage.tsv ]
}

@test "with no active task nothing is written" {
  rm -f .tasks/.active
  run stop quorum:code-reviewer "$FIX/dedup.jsonl"; [ "$status" -eq 0 ]; [ -z "$output" ]
  [ ! -e .tasks/demo/usage.tsv ]
}

@test "an active task whose folder is gone is not written to" {
  rm -rf .tasks/demo
  run stop quorum:code-reviewer "$FIX/dedup.jsonl"; [ "$status" -eq 0 ]; [ -z "$output" ]
  [ ! -e .tasks/demo ]
}

@test "it finds the task from a subdirectory" {
  mkdir -p app/deep
  run stop quorum:code-reviewer "$FIX/dedup.jsonl" "$WORK/app/deep"; [ "$status" -eq 0 ]
  [ "$(rows | wc -l | tr -d ' ')" -eq 1 ]
}

@test "no part of the transcript's text reaches the row" {
  stop quorum:code-reviewer "$FIX/dedup.jsonl"
  run grep -c 'Report file\|"x"' .tasks/demo/usage.tsv
  [ "$status" -ne 0 ]
}

@test "hooks.json runs it at every SubagentStop, after the report is saved" {
  # jq on Windows ends each line with \r, so the read strips it.
  run bash -c 'set -o pipefail; jq -r "$1" "$2" | tr -d "\r"' _ \
    '[ .hooks.SubagentStop[] | .hooks[0].command | sub(".*/hooks/"; "") ] | @json' "$HOOKS/hooks.json"
  [ "$status" -eq 0 ]
  [ "$output" = '["stop-verify.sh","save-report.sh","save-usage.sh"]' ]
  run bash -c 'set -o pipefail; jq -r "$1" "$2" | tr -d "\r"' _ \
    '.hooks.SubagentStop[2] | [.matcher, (.hooks | length), .hooks[0].type, .hooks[0].timeout] | @json' \
    "$HOOKS/hooks.json"
  [ "$output" = '[null,1,"command",10]' ]
  # One is run, one is sourced: by the modes git records, since Git Bash reads any file with a #! line as executable.
  # Skipped on Windows, by the user's choice (2026-12-16): the usage-scan.sh mode read fails there in a parallel bats
  # run (-j 16) although git records 100644 and the test passes alone. The cause isn't found yet; Linux CI checks it.
  if on_windows; then skip "the git mode read fails in parallel runs on Windows (cause not found)"; fi
  [ "$(git -C "$REPO_ROOT" ls-files -s hooks/save-usage.sh | cut -c1-6)" = 100755 ]
  [ "$(git -C "$REPO_ROOT" ls-files -s hooks/usage-scan.sh | cut -c1-6)" = 100644 ]
}
