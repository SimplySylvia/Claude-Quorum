#!/usr/bin/env bats
load ../helpers

# What happened in a task, in order: .tasks/<slug>/record.tsv (libexec/task-record.sh).
setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  export CLAUDE_PROJECT_DIR="$WORK"
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  "$BIN/quorum-active-task" --set demo
  R=.tasks/demo/record.tsv
}
teardown() { cleanup_repo; }
# rows KIND: that kind's rows, without their times.
rows() { awk -F '\t' -v k="$1" '$2 == k' "$R" | cut -f 3-; }
is() { [ "$1" = "$2" ] || { printf 'got:\n%s\nwant:\n%s\n' "$1" "$2"; return 1; }; }

@test "each status change is a row with its time, and setting the same status again isn't one" {
  before=$(date +%s)
  "$BIN/quorum-state" --task demo set status BUILDING
  "$BIN/quorum-state" --task demo set status BUILDING
  "$BIN/quorum-state" --task demo set round 1
  is "$(rows status)" $'-\tPLANNING\nPLANNING\tBUILDING'
  is "$(head -n 1 $R)" '# quorum-record 1'
  t=$(tail -n 1 $R | cut -f 1)
  [ "$t" -ge "$before" ] && [ "$t" -le "$(date +%s)" ]
}

# The state is what the pipeline runs on: a record that can't be written must not stop it.
@test "a record that can't be written leaves the status change done and says nothing" {
  rm $R; mkdir $R
  run "$BIN/quorum-state" --task demo set status BUILDING
  [ "$status" -eq 0 ] && [ -z "$output" ]
  [ "$("$BIN/quorum-state" --task demo get status)" = BUILDING ]
}

@test "a field's tabs and newlines can't add a column or a row" {
  # shellcheck source=libexec/task-record.sh
  . "$REPO_ROOT/libexec/task-record.sh"
  task_record .tasks/demo decision $'a\tb' $'c\nd'
  is "$(rows decision)" $'a b\tc d'
  task_record .tasks/none decision a
  [ ! -e .tasks/none ]
}

# The default is a variable: bash 3.2 keeps the backslash of "${2:-{\}}".
NOTHING='{}'
asked() { jq -n --argjson r "$1" --argjson x "${2:-$NOTHING}" '{hook_event_name: "PostToolUse", tool_name: "AskUserQuestion",
  tool_input: {questions: [{header: "Approve plan", question: "Approve?"}, {header: "Output", question: "Print or\nwrite?"}]}, tool_response: $r} + $x' | "$HOOKS/record-decision.sh"; }

@test "each question the person answered is kept, with its answer" {
  run asked '{"answers": {"Approve?": "Approve", "Print or\nwrite?": "Print it"}}'
  [ "$status" -eq 0 ] && [ -z "$output" ]
  is "$(rows decision)" $'Approve plan\tApprove?\tApprove\nOutput\tPrint or write?\tPrint it'
}

# An idle timeout and a request for more questions are never an answer (skills/plan/steps.md, "No answer").
@test "what isn't the person's answer is not kept" {
  asked '{"answers": {"Approve?": "Approve"}, "afkTimeoutMs": 60000}'
  asked '{"answers": {"Approve?": "Approve"}, "followUp": "more"}'
  asked '{"answers": {}}'
  asked '"declined"'
  asked '{"answers": {"Approve?": "Approve"}}' '{"agent_id": "a1"}'
  echo 'not json' | "$HOOKS/record-decision.sh"
  is "$(rows decision)" ''
}

@test "a failed check keeps the end of its output until the checks pass" {
  "$BIN/quorum-state" --task demo set status BUILDING
  mkdir -p .claude/hooks
  printf 'seq 60; echo "test_totals failed"; exit 1\n' > .claude/hooks/verify-completion.sh
  run "$HOOKS/stop-verify.sh" <<<'{"hook_event_name": "Stop"}'
  [ "$status" -eq 2 ]
  is "$(wc -l < .tasks/demo/failed-checks.txt | tr -d ' ')" 50
  is "$(tail -n 1 .tasks/demo/failed-checks.txt)" 'test_totals failed'
  echo 'exit 0' > .claude/hooks/verify-completion.sh
  "$HOOKS/stop-verify.sh" <<<'{"hook_event_name": "Stop"}'
  "$HOOKS/stop-verify.sh" <<<'{"hook_event_name": "Stop"}'
  [ ! -e .tasks/demo/failed-checks.txt ]
  is "$(rows checks)" $'failed\t1\npassed\t0'
}

@test "an agent's end is kept: its own report, its reply saved in place of one, or nothing" {
  T="$WORK/t.jsonl"
  stop() { # NAME LAST-MESSAGE
    printf '%s\n' "{\"type\":\"user\",\"timestamp\":\"2026-01-01T00:00:00Z\",\"message\":{\"content\":\"Go.\nReport file: .tasks/demo/$1.md\"}}" | sed 's/$/ /' | awk '{ printf "%s", (NR > 1 ? "\\n" : "") $0 } END { print "" }' > "$T"
    jq -n --arg t "$T" --arg c "$WORK" --arg m "$2" --arg id "$1" '{hook_event_name: "SubagentStop", agent_type: "quorum:prover", agent_id: $id, agent_transcript_path: $t, cwd: $c, stop_hook_active: true, last_assistant_message: $m, effort: {level: "high"}}' | "$HOOKS/save-report.sh"
  }
  echo report > .tasks/demo/a.md; stop a ''
  stop b 'my reply'
  stop c ''
  is "$(rows agent | cut -f 1,2,4-)" $'quorum:prover\ta\treported\thigh\t.tasks/demo/a.md\nquorum:prover\tb\treply\thigh\t.tasks/demo/b.md\nquorum:prover\tc\tnothing\thigh\t.tasks/demo/c.md'
}

@test "a built step is kept with its commit, its files and whether the checks passed" {
  printf '# P\n\n## Steps\n1. **One** — `a`\n' > .tasks/demo/plan.md
  echo a > a; git add a; git commit -qm a
  printf 'Built: 1 commits, last %s; Not verified: nothing\n' "$(git rev-parse --short HEAD)" > .tasks/demo/build-report.md
  "$BIN/quorum-say" step 1 > /dev/null
  is "$(rows step)" "1	$(git rev-parse --short HEAD)	1	unconfirmed	-"
}

@test "the places to look go with the task" {
  "$BIN/quorum-say" review --look 'a.py:4: how it is made safe' > /dev/null
  is "$(cat .tasks/demo/look.txt)" 'a.py:4: how it is made safe'
}
