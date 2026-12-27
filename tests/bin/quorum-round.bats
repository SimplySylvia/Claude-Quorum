#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  printf 'a\nb\nc\n' > app.txt; printf 'x\n' > other.txt; git add .; git commit -qm base; BASE=$(git rev-parse HEAD)
  git checkout -qb feat/demo
  printf 'a\nB\nc\n' > app.txt; git commit -qam change
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  "$BIN/quorum-state" --task demo set base_sha "$BASE"
  T=.tasks/demo
}
teardown() { cleanup_repo; }

qr() { run --separate-stderr "$BIN/quorum-round" "$@" --task demo; }
# has LINE: the output holds the whole LINE, with \t read as a tab.
has() { printf '%s\n' "$output" | grep -qxF -- "$(printf '%b' "$1")" || { echo "no line: $1"; echo "$output"; return 1; }; }
lacks() { ! printf '%s\n' "$output" | grep -qF -- "$1"; }
# report FILE [PLACE CATEGORY]: a reviewer's or the voter's report with one IMPORTANT finding, or with none.
report() {
  mkdir -p "$(dirname "$1")"
  if [ $# -eq 1 ]; then echo 'Summary: 0 issues found. Ready to land.' > "$1"; return; fi
  printf 'Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n\n[IMPORTANT] %s — Pattern Category: %s\nConfidence: 90\n%sMechanism: it breaks.\n' \
    "$2" "$3" "${4:-}" > "$1"
}

# Fails if a round opens past the cap, which would let a task review for ever, or if the check round is stopped by it.
@test "quorum-round: open stops at the cap and changes nothing, but opens the check round" {
  "$BIN/quorum-state" --task demo set round 3
  qr open review --max 3
  [ "$status" -eq 3 ]
  [ "$("$BIN/quorum-state" --task demo get round)" = 3 ]
  "$BIN/quorum-state" --task demo set last_fix review
  qr open review --max 3
  [ "$status" -eq 0 ]
  has 'round\t4'
}

# Fails if a code round's findings reach the vote unscoped, or a kept finding isn't counted, logged and shown.
@test "quorum-round: a code round opens, scopes, settles and logs, and the next one names who raised what was kept" {
  qr open review --max 3
  [ "$status" -eq 0 ]
  has 'round\t1'; has "range\t$BASE..HEAD"; has 'changed\tapp.txt'; lacks other.txt
  report $T/review/round-1/logic.md other.txt:1 'Not in range'
  report $T/review/round-1/docs.md app.txt:2 'Wrong letter' $'Security: injection\n'
  qr gather review 1 logic.md docs.md
  [ "$status" -eq 0 ]
  has 'important\t1'; has 'vote\tyes'
  cp $T/review/round-1/docs.md $T/review/round-1/votes.md
  qr settle review 1 --cap 2
  [ "$status" -eq 0 ]
  has 'important\t1'; has 'category\tWrong letter'
  printf '%s\n' "$output" | grep -qF 'Review round 1 found 1 problem'
  grep -qF "## Round 1 ($BASE..HEAD)" $T/state.md
  grep -qF 'Dropped by the voter: 0 · out of scope: 1' $T/state.md
  "$BIN/quorum-state" --task demo push round_shas "$(git rev-parse HEAD)"
  qr open review --max 3
  has 'round\t2'; has 'back\tdocs.md'; has 'security\tyes'; has 'range-empty\tyes'
  lacks 'back	logic.md'
}

# Fails if a missing or broken report counts as a clean one.
@test "quorum-round: a report that isn't whole fails the round and writes no candidates" {
  qr open review --max 3
  report $T/review/round-1/logic.md
  echo 'I looked at it.' > $T/review/round-1/tests.md
  qr gather review 1 logic.md tests.md
  [ "$status" -eq 1 ]
  printf '%s\n' "$output" | grep -q "^failed	tests.md	"
  [ ! -e $T/review/round-1/candidates.md ]
}

# Fails if votes in a wrong format are settled: the builder would get a finding with no place to look.
@test "quorum-round: kept findings in a wrong format aren't logged" {
  mkdir -p $T/plan-review/round-1
  printf 'Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n\n[IMPORTANT] plan.md:1 — Pattern Category: X\nConfidence: high\n' \
    | tee $T/plan-review/round-1/votes.md > $T/plan-review/round-1/candidates.md
  qr settle plan 1 --cap 2
  [ "$status" -eq 1 ]
  has_failed=$(printf '%s\n' "$output" | grep -c '^failed	votes.md	')
  [ "$has_failed" -eq 1 ]
  ! grep -qF '## Plan round 1' $T/state.md
}

# Fails if a plan round that found nothing waits for a vote, or a change the user asked for isn't told apart.
@test "quorum-round: a plan round with no finding settles without a vote, and the user's changes are named" {
  printf 'Plan: 1 steps\n\n## Changes in round 1\n- **Step 1:** x (answers A1)\n\n## Changes in round 2\n- **Step 1:** y (answers A1, user)\n' > $T/plan.md
  qr open plan
  [ "$status" -eq 0 ]
  has 'round\t1'; lacks user-changes
  cmp $T/plan.md $T/plan-review/round-1/plan.md
  report $T/plan-review/round-1/logic.md
  qr gather plan 1 logic.md
  has 'vote\tno'
  qr settle plan 1 --cap 2
  [ "$status" -eq 0 ]
  has 'important\t0'
  grep -qF '## Plan round 1' $T/state.md
  qr open plan
  has 'round\t2'; has 'user-changes\tyes'
}
