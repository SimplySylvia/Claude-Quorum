#!/usr/bin/env bats
load ../helpers

# What Quorum says with no task running (libexec/other-says.sh). The words are the approved board's "Maps, research,
# reviews, setup and guards", and hooks/dashboard/model/next-card.ts reads the last lines back as buttons.
setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
}
teardown() { cleanup_repo; }
say() { "$BIN/quorum-say" "$@"; }
is() { [ "$1" = "$2" ] || { printf 'got:\n%s\nwant:\n%s\n' "$1" "$2"; return 1; }; }
qm() { "$BIN/quorum-map" --map billing "$@"; }

@test "a settled question says the decision, how far the map is, and only what is now free to start" {
  qm init "Billing" >/dev/null
  for t in "Who pays" "How often" "Which currency" "Refunds"; do qm new grilling "$t" "q?" >/dev/null; done
  qm block 2 1; qm block 3 1 4
  run say decided billing 1; [ "$status" -eq 1 ]
  qm claim 1; qm resolve 1 user "the team's owner pays" "Monthly."
  is "$(say decided billing 01)" "**Decided: the team's owner pays**

Billing · 1 of 4 questions answered

- **Question:** Who pays
- **Opens up:** 02 How often
- **Next question:** \`/quorum:map billing\`"
  # 08 and 09 are not octal, and a name can't leave .tasks/.
  run say decided billing 08; [ "$status" -eq 1 ]
  run say decided ../x 1; [ "$status" -eq 2 ]
}

# The first task to start is the one that holds up the most others, the same one the map's page picks.
@test "a finished map starts with the task most others wait on" {
  qm init "Billing" >/dev/null
  run say mapped billing; [ "$status" -eq 1 ]
  cat > .tasks/map-billing/tasks.md <<'MD'
# Tasks: Billing

1. Rename the plan field · tier: LOW · blocked by: none · decisions: 01
2. Count API calls · tier: MEDIUM · blocked by: none · decisions: 01
3. Bill each month · tier: HIGH · blocked by: 2 · decisions: 01
4. Email the bill · tier: MEDIUM · blocked by: 3 · decisions: 01
MD
  is "$(say mapped billing)" '**4 tasks, ready to start**

Billing · 2 can run side by side

- **Start the first:** `/quorum:spec-and-eval --from-map billing 2`'
}

@test "a merged map task names what it lets start, and nothing that still waits" {
  qm init "Billing" >/dev/null
  printf '# Tasks: Billing\n\n1. Count calls · tier: LOW · blocked by: none\n2. Bill · tier: LOW · blocked by: 1\n3. Email · tier: LOW · blocked by: 1, 2\n4. Logo · tier: LOW · blocked by: none\n' > .tasks/map-billing/tasks.md
  "$BIN/quorum-state" --task demo init LOW BUILDING
  "$BIN/quorum-state" --task demo set map billing; "$BIN/quorum-state" --task demo set map_task 1
  sed -i.bak "s/^status: .*/status: MERGED/" .tasks/demo/state.md
  out=$(say --task demo merged main "$(git rev-parse HEAD)")
  [[ "$out" == *'- **Can start now:** task 2, Bill
- **Start the next task:** `/quorum:spec-and-eval --from-map billing 2`' ]] || { echo "$out"; return 1; }
  [[ "$out" != *Email* && "$out" != *Logo* ]]
}

@test "finished research leads with the answer, then what to confirm and what isn't known" {
  R=.tasks/research-mail; mkdir -p $R/research; echo x > $R/research/1-repo.md; echo x > $R/research/2-docs.md
  is "$(say found $R 3)" '◆ **2 of 3 questions answered** · checking the claims next'
  is "$(say found $R/ 2)" '✓ **2 of 2 questions answered** · checking the claims next'
  run say researched $R; [ "$status" -eq 1 ]
  printf '| Claim | Verdict | Why |\r\n|---|---|---|\r\n| a#1 | SUPPORTED | "UNSUPPORTED" |\r\n| a#2 | UNSUPPORTED | y |\r\n' > $R/research/verify.md
  cat > $R/research.md <<'MD'
Question: how should we send mail?

Recommendation: Use Northmail. It retries
for 12 hours.

Viability: worth doing — 3 sources agree

Candidate tasks:
1. Send mail from a queue — tier: MEDIUM

Assumptions to confirm:
- About 400 reports
  a month

Remaining gaps:
- none

Sources (checked 2026-12-20):
- https://example.com — retries
MD
  is "$(say researched $R)" '**Use Northmail**

Research on: how should we send mail? · of 2 claims read again, 1 held up

- **Confirm:** About 400 reports a month
- **Start its first task:** `/quorum:spec-and-eval --from-research mail 1`'
  # A file outside .tasks/ is never read, whatever the path says.
  run say researched .tasks/../src; [ "$status" -eq 2 ]
  run say researched /etc; [ "$status" -eq 2 ]
}

# Only a pull request can be commented on, and one with nothing important offers no fix.
@test "a review names each problem's place, and offers comments only on a pull request" {
  for id in review-pr-51 review-feat-x; do
    mkdir -p .tasks/$id/run-1
    printf '[IMPORTANT] pay.py:88 — Pattern Category: Charges twice\nConfidence: 90\nMechanism: x\n\n[NIT] pay.py:3 — a name\nConfidence: 50\n' > .tasks/$id/run-1/survivors.md
    printf 'DROP [NIT] a.py:1 — no\n' > .tasks/$id/run-1/votes.md
    touch .tasks/$id/run-1/{logic,tests,candidates}.md
  done
  is "$(say reviewed review-pr-51 1)" '**Pull request 51 has 1 problem**

2 reviewers · 1 dropped · read, not run

- Charges twice · `pay.py:88`
- **Fix them:** `/quorum:review 51 --fix`
- **Post as comments:** `/quorum:review 51 --comment`'
  [[ "$(say reviewed review-feat-x 1)" == *'- **Fix them:** `/quorum:review --fix`' ]]
  printf '[NIT] pay.py:3 — a name\nConfidence: 50\n' > .tasks/review-feat-x/run-1/survivors.md
  is "$(say reviewed review-feat-x 1)" '✓ **feat-x has no important problems** · 1 small note · 1 dropped · read, not run'
  run say reviewed review-feat-x 2; [ "$status" -eq 1 ]
}

@test "setup says ready only when nothing is missing" {
  mkdir -p .claude/hooks; rm -f REVIEW.md
  printf '## Verification Commands\n- **Build:** none\n- **Typecheck:** `tsc`\n- **Test:** `npm test`\n\n## Other\n- **Lint:** `x`\n' > CLAUDE.md
  echo 'echo "$QUORUM_CHECK_SCOPE"' > .claude/hooks/verify-completion.sh
  is "$(say setup)" "**Quorum is not fully set up here**

It found your types, tests

- **While building:** only what a change touches is checked
- **Missing:** review rules, so reviewers don't know what matters here
- **Finish the setup:** \`/quorum:init-pipeline\`"
  echo '# Review' > REVIEW.md
  [[ "$(say setup)" == '**Quorum is ready for this folder**'*'- **Start a task:** `/quorum:spec-and-eval`' ]]
}

@test "waiting lists every task that waits, the oldest first, with its question and how to take it up" {
  run say waiting; [ "$status" -eq 1 ]
  "$BIN/quorum-state" --task csv init HIGH PLANNING
  "$BIN/quorum-state" --task csv wait plan 'Approve the plan?'
  is "$(say waiting | sed 's/since [0-9-]*/since D/')" '**1 task waits for you**

- **csv:** Approve the plan? · since D · `/quorum:run csv`'
  "$BIN/quorum-state" --task zip init LOW SPECCING
  "$BIN/quorum-state" --task zip wait spec 'Which format?'
  [[ "$(say waiting)" == '**2 tasks wait for you**'* ]]
}
