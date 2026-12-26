#!/usr/bin/env bats
load ../helpers

# libexec/pickup-card.sh: where a task is, in the panels' words, and the card that says where it was left off. The words
# are the approved boards' (picking a task up again); the stops are hooks/dashboard/model/run.ts's nextStop.
setup() {
  T="$BATS_TEST_TMPDIR/csv-export"; M="$BATS_TEST_TMPDIR/marker"
  mkdir -p "$T"
}
# state STATUS [LINE...]: state.md at STATUS, a MEDIUM task, with each LINE added to its front matter.
state() {
  { printf -- '---\nslug: csv-export\nstatus: %s\nrisk: %s\nbase_sha: abc123\n' "$1" "${RISK:-MEDIUM}"; shift
    [ "$#" -eq 0 ] || printf '%s\n' "$@"; printf -- '---\n'; } > "$T/state.md"
}
# plan N: plan.md with N steps.
plan() { { printf '# Plan\n\n## Steps\n\n'; for i in $(seq 1 "$1"); do printf '%s. Step — `a.py`\n   more\n' "$i"; done; printf '\n## Risks\n\n9. not a step\n'; } > "$T/plan.md"; }
# round N IMPORTANT: round N's block in the round log.
round() { printf '\n## Round %s (abc..def)\nSummary: %s IMPORTANT, 1 NIT, 0 PRE-EXISTING\n' "$1" "$2" >> "$T/state.md"; }
# card [REQUESTS] [BRANCH]: the card, with the marker $M when it exists.
card() {
  local m=''; [ ! -f "$M" ] || m=$M
  run env -u CLAUDE_PLUGIN_OPTION_MAX_ROUNDS ${MAX:+CLAUDE_PLUGIN_OPTION_MAX_ROUNDS="$MAX"} \
    bash -c '. "$1/libexec/pickup-card.sh"; pc_card "$2" csv-export "$3" "$4" "$5"' _ "$REPO_ROOT" "$T" "${1:-}" "$m" "${2:-}"
}
# row LABEL: that row's words in the last card.
row() { printf '%s\n' "$output" | sed -n "s/^- \*\*$1:\*\* //p"; }
# stage [OFFERED]: the stage pc_stage names.
stage() { bash -c '. "$1/libexec/pickup-card.sh"; pc_read "$2" && pc_stage "$3"; printf "%s\n" "$PC_STAGE"' _ "$REPO_ROOT" "$T" "${1:-0}"; }

@test "pickup-card: between review rounds the card is the approved one" {
  state IN_REVIEW 'round: 1' 'built_steps:' '  - "1"' '  - "2"' '  - "3"' '  - "4"'
  plan 4; round 1 2
  printf '2026-01-01 10:00\nslug csv-export\noffered\nadopted\n' > "$M"
  MAX=3 card 42 feat/csv-export
  [ "$status" -eq 0 ]
  [ "$output" = '**Picked up csv-export** · 42 requests cleared

Review, round 2 of 3 · on `feat/csv-export`

- **Done:** Spec, plan and 4 of 4 steps
- **Last:** Both problems from round 1 are fixed
- **Next:** Reviewers read only the new lines
- **Stops at:** Your review' ]
}

@test "pickup-card: a round cut off by a clear with no offer isn't called fixed or over" {
  state IN_REVIEW 'round: 2'; round 1 3; round 2 1
  card
  [[ "$output" == *$'\n\nReview, round 2\n\n'* ]]
  [ "$(row Last)" = 'Round 2 found 1 problem' ]
  [ -z "$(row 'Stops at')" ]
}

@test "pickup-card: a sliced build names its next step, in block and inline lists and with CRLF" {
  state BUILDING 'built_steps: [1, 2]'; plan 5
  [ "$(stage)" = 'Build, step 3' ]
  state BUILDING 'built_steps:' '  - "1"' '  - "2"' '  - "3"'
  sed 's/$/\r/' "$T/state.md" > "$T/s" && mv "$T/s" "$T/state.md"
  [ "$(stage)" = 'Build, step 4' ]
  card 1
  [ "$(row Done)" = 'Spec, plan and 3 of 5 steps' ]
  [ "$(row Next)" = 'Build step 4' ]
  [[ "$output" == '**Picked up csv-export** · 1 request cleared'* ]]
}

@test "pickup-card: a build in one go, or with every step built, names no step" {
  state BUILDING; plan 3
  [ "$(stage)" = Build ]
  state BUILDING 'built_steps: [1, 2, 3, 4]'; plan 4
  card
  [ "$(row Next)" = 'Tidy the code, then review it' ]
  state BUILDING 'fast: true'; plan 4
  card
  [ "$(row Done)" = Spec ]
  [ "$(row Next)" = 'Finish the build, then review it' ]
}

@test "pickup-card: every status has its stage in the rail's words, and no status name shows" {
  local st want
  while IFS='|' read -r st want; do
    state "$st"
    card
    [ "$(printf '%s\n' "$output" | sed -n 3p)" = "$want" ] || { echo "$st: $output" >&2; return 1; }
    [[ "$output" != *"$st"* ]]
  done <<'LIST'
SPECCING|Spec
DRAFT-AWAITING-VISUAL-SIGNOFF|Spec
PLANNING|Plan
CONVERGED|Try it
BLIND-TEST|Try it
AWAITING-HUMAN|Hand off
ESCALATED|Stopped
HALTED|Stopped
LIST
  RISK=LOW state CONVERGED
  [ "$(stage)" = 'Hand off' ]
}

@test "pickup-card: Stops at follows the run's own settings" {
  local st flags want
  while IFS='|' read -r st flags want; do
    state "$st"
    { echo '2026-01-01 10:00'; printf '%s\n' "$flags" | tr ',' '\n'; } > "$M"
    card
    [ "$(row 'Stops at')" = "$want" ] || { echo "$st $flags: $(row 'Stops at')" >&2; return 1; }
  done <<'LIST'
PLANNING||The plan, for you to approve
PLANNING|yes|Your review
PLANNING|until spec|The end of the spec, as you set before
BUILDING|until review,yes|The end of the review, as you set before
CONVERGED|until review|Your review
DRAFT-AWAITING-VISUAL-SIGNOFF|yes|The mockup, for you to sign off
ESCALATED|yes|
LIST
  RISK=HIGH state PLANNING; printf 'x\nyes\n' > "$M"
  card
  [ "$(row 'Stops at')" = 'The plan, for you to approve' ]
}

@test "pickup-card: no state.md, or one with no status, gives no card" {
  card 42
  [ "$status" -eq 1 ]; [ -z "$output" ]
  printf 'no front matter\nstatus: BUILDING\n' > "$T/state.md"
  card 42
  [ "$status" -eq 1 ]; [ -z "$output" ]
}
