#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() { make_repo; mkdir -p .tasks/demo; "$BIN/quorum-active-task" --set demo; }
teardown() { cleanup_repo; }

@test "init writes every field with defaults" {
  run "$BIN/quorum-state" --task demo init MEDIUM
  [ "$status" -eq 0 ]
  run "$BIN/quorum-state" get status;      [ "$output" = "BUILDING" ]
  run "$BIN/quorum-state" get risk;        [ "$output" = "MEDIUM" ]
  run "$BIN/quorum-state" get round;       [ "$output" = "0" ]
  run "$BIN/quorum-state" get base_sha;    [ -z "$output" ]
  run "$BIN/quorum-state" get round_shas;  [ -z "$output" ]
  run "$BIN/quorum-state" get pr;          [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "init refuses to overwrite and validates its arguments" {
  "$BIN/quorum-state" --task demo init LOW
  run "$BIN/quorum-state" --task demo init LOW
  [ "$status" -eq 1 ]
  run "$BIN/quorum-state" --task other init EXTREME
  [ "$status" -eq 1 ]
  run "$BIN/quorum-state" --task other init LOW NOT-A-STATUS
  [ "$status" -eq 1 ]
}

@test "init accepts a starting status" {
  "$BIN/quorum-state" --task demo init MEDIUM DRAFT-AWAITING-VISUAL-SIGNOFF
  run "$BIN/quorum-state" get status
  [ "$output" = "DRAFT-AWAITING-VISUAL-SIGNOFF" ]
}

@test "init and set status take SPECCING" {
  "$BIN/quorum-state" --task demo init HIGH SPECCING
  run "$BIN/quorum-state" get status; [ "$output" = "SPECCING" ]
  "$BIN/quorum-state" set status PLANNING
  "$BIN/quorum-state" set status SPECCING
  run "$BIN/quorum-state" get status; [ "$output" = "SPECCING" ]
}

@test "a task can start in PLANNING and record its plan rounds and approval" {
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  run "$BIN/quorum-state" get status;        [ "$output" = "PLANNING" ]
  run "$BIN/quorum-state" get plan_rounds;   [ "$output" = "0" ]
  run "$BIN/quorum-state" get plan_approved; [ "$status" -eq 0 ]; [ -z "$output" ]
  run "$BIN/quorum-state" incr plan_rounds;  [ "$output" = "1" ]
  "$BIN/quorum-state" set plan_approved 2026-11-09
  run "$BIN/quorum-state" get plan_approved; [ "$output" = "2026-11-09" ]
  run "$BIN/quorum-state" set plan_rounds two; [ "$status" -eq 1 ]
}

@test "init leaves the model choices unset, and set records them" {
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  run "$BIN/quorum-state" get reviewer_model; [ "$status" -eq 0 ]; [ -z "$output" ]
  run "$BIN/quorum-state" get standard_model; [ "$status" -eq 0 ]; [ -z "$output" ]
  run "$BIN/quorum-state" get worker_model;   [ "$status" -eq 0 ]; [ -z "$output" ]
  run "$BIN/quorum-state" get helper_model;   [ "$status" -eq 0 ]; [ -z "$output" ]
  "$BIN/quorum-state" set reviewer_model inherit
  "$BIN/quorum-state" set standard_model claude-sonnet-5-5
  "$BIN/quorum-state" set worker_model claude-sonnet-5-5
  "$BIN/quorum-state" set helper_model 'claude-haiku-5-5[1m]'
  run "$BIN/quorum-state" get reviewer_model; [ "$output" = "inherit" ]
  run "$BIN/quorum-state" get standard_model; [ "$output" = "claude-sonnet-5-5" ]
  run "$BIN/quorum-state" get worker_model;   [ "$output" = "claude-sonnet-5-5" ]
  run "$BIN/quorum-state" get helper_model;   [ "$output" = "claude-haiku-5-5[1m]" ]
  "$BIN/quorum-state" clear helper_model
  run "$BIN/quorum-state" get helper_model;   [ -z "$output" ]
}

@test "set refuses a model value with spaces or a leading dash" {
  "$BIN/quorum-state" --task demo init LOW
  run "$BIN/quorum-state" set reviewer_model "two words"; [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set standard_model "two words"; [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set worker_model "two words";   [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set helper_model -x;            [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set helper_model "";            [ "$status" -eq 1 ]
}

@test "set validates status, risk, and counters" {
  "$BIN/quorum-state" --task demo init LOW
  run "$BIN/quorum-state" set status IN_REVIEW;      [ "$status" -eq 0 ]
  run "$BIN/quorum-state" set status DONE;           [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set risk MEDIUM;           [ "$status" -eq 0 ]
  run "$BIN/quorum-state" set risk SEVERE;           [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set round two;             [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set nonsense 1;            [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set round_shas abc;        [ "$status" -eq 1 ]
}

@test "incr adds one and prints the new value" {
  "$BIN/quorum-state" --task demo init LOW
  run "$BIN/quorum-state" incr stop_blocks; [ "$output" = "1" ]
  run "$BIN/quorum-state" incr stop_blocks; [ "$output" = "2" ]
  run "$BIN/quorum-state" incr status;      [ "$status" -eq 1 ]
}

@test "push, last, and clear on lists" {
  "$BIN/quorum-state" --task demo init LOW
  run "$BIN/quorum-state" last round_shas; [ "$status" -eq 1 ]
  "$BIN/quorum-state" push round_shas aaa111
  "$BIN/quorum-state" push round_shas bbb222
  run "$BIN/quorum-state" last round_shas; [ "$output" = "bbb222" ]
  run "$BIN/quorum-state" get round_shas;  [ "${lines[0]}" = "aaa111" ]; [ "${lines[1]}" = "bbb222" ]
  "$BIN/quorum-state" clear round_shas
  run "$BIN/quorum-state" get round_shas;  [ -z "$output" ]
  grep -q '^round_shas: \[\]$' .tasks/demo/state.md
}

@test "list items with quotes, commas, and brackets round-trip" {
  "$BIN/quorum-state" --task demo init LOW
  item='[IMPORTANT] src/a.ts:42 — Pattern Category: Unescaped "CSV", fields'
  "$BIN/quorum-state" push pending_findings "$item"
  run "$BIN/quorum-state" get pending_findings
  [ "$output" = "$item" ]
}

@test "clear sets scalars to null but refuses slug and risk" {
  "$BIN/quorum-state" --task demo init LOW
  "$BIN/quorum-state" set escalated_from IN_REVIEW
  "$BIN/quorum-state" clear escalated_from
  run "$BIN/quorum-state" get escalated_from; [ -z "$output" ]
  grep -q '^escalated_from: null$' .tasks/demo/state.md
  run "$BIN/quorum-state" clear risk; [ "$status" -eq 1 ]
}

@test "reads the plan's inline-list and comment style, and keeps the body" {
  cat > .tasks/demo/state.md <<'STATE'
---
slug: demo
risk: MEDIUM                 # LOW | MEDIUM | HIGH
status: IN_REVIEW            # comment
round: 2
round_shas: [4d5e6f, 7a8b9c] # inline
stop_blocks: 0
---
## Round 1
Notes stay here.
STATE
  run "$BIN/quorum-state" get risk;       [ "$output" = "MEDIUM" ]
  run "$BIN/quorum-state" last round_shas; [ "$output" = "7a8b9c" ]
  "$BIN/quorum-state" set round 3
  run "$BIN/quorum-state" get round;      [ "$output" = "3" ]
  grep -q '^## Round 1$' .tasks/demo/state.md
  grep -q '^Notes stay here.$' .tasks/demo/state.md
}

@test "values with tabs or newlines are refused" {
  "$BIN/quorum-state" --task demo init LOW
  run "$BIN/quorum-state" push pending_findings "$(printf 'a\tb')"
  [ "$status" -eq 1 ]
}

@test "uses the active task when --task is omitted, and fails without one" {
  "$BIN/quorum-state" --task demo init LOW
  run "$BIN/quorum-state" path
  # The root as the test wrote it, as pwd -P resolves it, or as git spells it (C:/... under Git Bash).
  [ "$output" = "$WORK/.tasks/demo/state.md" ] || [ "$output" = "$(cd "$WORK" && pwd -P)/.tasks/demo/state.md" ] ||
    [ "$output" = "$(git_root "$WORK")/.tasks/demo/state.md" ]
  "$BIN/quorum-active-task" --clear
  run "$BIN/quorum-state" get status
  [ "$status" -eq 1 ]
}

@test "log appends to the body and leaves the frontmatter alone" {
  "$BIN/quorum-state" --task demo init LOW
  printf '## Round 1\nSummary: 0 issues found.\n' | "$BIN/quorum-state" log
  echo "second" | "$BIN/quorum-state" log
  run "$BIN/quorum-state" get status; [ "$output" = "BUILDING" ]
  grep -q '^## Round 1$' .tasks/demo/state.md
  [ "$(tail -n 1 .tasks/demo/state.md)" = "second" ]
  run bash -c "printf '' | '$BIN/quorum-state' log"
  [ "$status" -eq 1 ]
}

@test "works when the system temp dir isn't writable (Bash sandbox)" {
  "$BIN/quorum-state" --task demo init LOW
  TMPDIR=/nonexistent-dir run "$BIN/quorum-state" set status IN_REVIEW
  [ "$status" -eq 0 ]
  run "$BIN/quorum-state" get status; [ "$output" = "IN_REVIEW" ]
  [ -z "$(ls -A .tasks | grep quorum-state || true)" ]
}

# proof RESULT [REV]: write the prover's proof-final.md for demo, at HEAD unless REV is given.
proof() {
  local rev=${2-$(git rev-parse --short HEAD)}
  printf 'Proof: demo at %s\nResult: %s\n\n| # | Check | Result | Evidence |\n|---|---|---|---|\n' "$rev" "$1" > .tasks/demo/proof-final.md
}

# out_has TEXT: $output holds TEXT, or say what it missed. A case, not [[ ]], so it counts under bash 3.2.
out_has() {
  case "$output" in *"$1"*) return 0 ;; esac
  echo "output lacks: $1"; echo "output was: $output"; return 1
}

@test "READY and AWAITING-HUMAN need proof-final.md" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  for s in READY AWAITING-HUMAN; do
    run "$BIN/quorum-state" set status "$s"
    [ "$status" -eq 1 ]
    [[ "$output" == *"can't set $s without .tasks/demo/proof-final.md"* ]]
  done
  run "$BIN/quorum-state" get status; [ "$output" = "IN_REVIEW" ]
  # init can't start a task finished either.
  run "$BIN/quorum-state" --task other init LOW READY
  [ "$status" -eq 1 ]
  [ ! -e .tasks/other/state.md ]
}

@test "READY is refused while a check differs from the approved one, until the user unlocks the file" {
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  printf '## Requirements\n1. **Export.** It prints rows.\n' > .tasks/demo/rd.md
  printf '## Task checks\n| # | Command | Passes when |\n|---|---|---|\n| 1 | `run` | 12 rows |\n' > .tasks/demo/eval.md
  "$BIN/quorum-state" set base_sha "$(git rev-parse HEAD)"
  proof "ALL PASS"
  printf '\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | a |\n' >> .tasks/demo/proof-final.md
  run "$BIN/quorum-state" proof-check; [ "$status" -eq 0 ]
  sed 's/12 rows/any rows/' .tasks/demo/approved/eval.md > .tasks/demo/eval.md
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 1 ]
  out_has "the task's checks aren't the ones that were approved"; out_has "ERROR: eval.md row 1 was changed since the build started"
  "$BIN/quorum-state" push unlocked .tasks/demo/eval.md
  run "$BIN/quorum-state" set status READY; [ "$status" -eq 0 ]
}

@test "a proof with a failed check, no Result line, or no commit is refused" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  proof "1 FAIL"
  run "$BIN/quorum-state" set status READY; [ "$status" -eq 1 ]; [[ "$output" == *'says "Result: 1 FAIL"'* ]]
  printf 'Proof: demo at %s\n' "$(git rev-parse --short HEAD)" > .tasks/demo/proof-final.md
  run "$BIN/quorum-state" set status READY; [ "$status" -eq 1 ]; [[ "$output" == *'no "Result:" line'* ]]
  printf 'Result: ALL PASS\n' > .tasks/demo/proof-final.md
  run "$BIN/quorum-state" set status READY; [ "$status" -eq 1 ]; [[ "$output" == *"doesn't name the commit"* ]]
}

@test "a proof from an older commit is refused" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  proof "ALL PASS"
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m fix
  run "$BIN/quorum-state" set status AWAITING-HUMAN
  [ "$status" -eq 1 ]
  [[ "$output" == *"but HEAD is"* ]]
}

@test "a passing proof at HEAD, or one with only skipped checks, finishes the task" {
  "$BIN/quorum-state" --task demo init LOW IN_REVIEW
  proof "ALL PASS"
  run "$BIN/quorum-state" set status READY; [ "$status" -eq 0 ]
  proof "1 SKIPPED" "$(git rev-parse HEAD)"
  run "$BIN/quorum-state" set status AWAITING-HUMAN; [ "$status" -eq 0 ]
  run "$BIN/quorum-state" get status; [ "$output" = "AWAITING-HUMAN" ]
}

@test "proof-check: exit 0 for a proof at HEAD, also with only skipped checks" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  proof "ALL PASS"
  run "$BIN/quorum-state" --task demo proof-check
  [ "$status" -eq 0 ]; [ -z "$output" ]
  proof "2 SKIPPED"
  run "$BIN/quorum-state" --task demo proof-check
  [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "proof-check: exit 4 naming both commits for a proof of an older commit, also with an unmet verdict" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  old=$(git rev-parse --short HEAD)
  proof "ALL PASS" "$old"
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m fix
  head12=$(git rev-parse HEAD | cut -c1-12)
  run --separate-stderr "$BIN/quorum-state" --task demo proof-check
  [ "$status" -eq 4 ]; [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "$old"; out_has "$head12"
  # A re-proof judges the verdicts again, so an unmet one doesn't change the answer.
  printf '# T\n\n## Requirements\n1. One.\n2. Two.\n' > .tasks/demo/rd.md
  proof "ALL PASS" "$old"
  printf '\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | a |\n| 2 | MISSING | none |\n' >> .tasks/demo/proof-final.md
  run --separate-stderr "$BIN/quorum-state" --task demo proof-check
  [ "$status" -eq 4 ]; [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "$old"; out_has "$head12"
}

@test "proof-check: neither 0 nor 4 for no file, a failed check, an unmet requirement, HEAD that cannot be read, a bad slug, root or argument" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  run "$BIN/quorum-state" --task demo proof-check
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has "without .tasks/demo/proof-final.md"
  proof "1 FAIL"
  run "$BIN/quorum-state" --task demo proof-check
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has 'says "Result: 1 FAIL"'
  # An older commit with a failed check: re-proving would not fix the failure.
  old=$(git rev-parse --short HEAD)
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m fix
  proof "1 FAIL" "$old"
  run "$BIN/quorum-state" --task demo proof-check
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has 'says "Result: 1 FAIL"'
  printf '# T\n\n## Requirements\n1. One.\n2. Two.\n' > .tasks/demo/rd.md
  proof "ALL PASS"
  printf '\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | a |\n| 2 | MISSING | none |\n' >> .tasks/demo/proof-final.md
  run "$BIN/quorum-state" --task demo proof-check
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has "not every requirement is met"
  rm .tasks/demo/rd.md
  # The task's code in a folder whose HEAD git cannot read: a repository with no commit.
  nohead=$BATS_TEST_TMPDIR/nohead
  git init -q "$nohead"
  "$BIN/quorum-state" --task demo set worktree "$nohead"
  run "$BIN/quorum-state" --task demo proof-check
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has "HEAD"; out_has "$nohead"
  run "$BIN/quorum-state" --task ../x proof-check
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has "invalid slug: ../x"
  run "$BIN/quorum-state" --task demo --root "$WORK/nope" proof-check
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has "--root: not a directory"
  run "$BIN/quorum-state" --task demo proof-check extra
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has "proof-check takes no arguments"
}

@test "proof-check: the same answer with --task and --root, and nothing written" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  a=$(git rev-parse --short HEAD)
  # A second root whose proof is of commit A; it has no state.md, so the code folder is still this one.
  r2=$BATS_TEST_TMPDIR/r2
  mkdir -p "$r2/.tasks/demo"
  printf 'Proof: demo at %s\nResult: ALL PASS\n' "$a" > "$r2/.tasks/demo/proof-final.md"
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m b
  proof "ALL PASS"
  before="$(ls -A .tasks .tasks/demo) $(cksum .tasks/demo/state.md)"
  run "$BIN/quorum-state" proof-check
  [ "$status" -eq 0 ]
  run "$BIN/quorum-state" --task demo proof-check
  [ "$status" -eq 0 ]
  run "$BIN/quorum-state" --task demo --root "$r2" proof-check
  [ "$status" -eq 4 ]
  # A root with no proof: refused, and nothing is created there.
  empty=$BATS_TEST_TMPDIR/empty
  mkdir "$empty"
  run "$BIN/quorum-state" --task demo --root "$empty" proof-check
  [ "$status" -ne 0 ]; [ "$status" -ne 4 ]; out_has "without .tasks/demo/proof-final.md"
  [ ! -e "$empty/.tasks" ]
  [ "$(ls -A "$r2/.tasks" "$r2/.tasks/demo" | tr '\n' ' ')" = "$r2/.tasks: demo  $r2/.tasks/demo: proof-final.md " ]
  [ "$(ls -A .tasks .tasks/demo) $(cksum .tasks/demo/state.md)" = "$before" ]
}

@test "proof-check: set status AWAITING-HUMAN refuses a stale proof with the message it gave at the base commit" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  old=$(git rev-parse --short HEAD)
  proof "ALL PASS" "$old"
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m fix
  head12=$(git rev-parse HEAD | cut -c1-12)
  run "$BIN/quorum-state" set status AWAITING-HUMAN
  [ "$status" -eq 1 ]
  [ "$output" = "quorum-state: proof-final.md is for $old, but HEAD is $head12; run the prover again before AWAITING-HUMAN" ]
  run "$BIN/quorum-state" get status; [ "$output" = "IN_REVIEW" ]
}

@test "proof-check: set status READY still skips the commit check when HEAD cannot be read, and keeps each full message" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  nohead=$BATS_TEST_TMPDIR/nohead
  git init -q "$nohead"
  "$BIN/quorum-state" --task demo set worktree "$nohead"
  proof "ALL PASS"
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 0 ]
  run "$BIN/quorum-state" get status; [ "$output" = "READY" ]
  rm .tasks/demo/state.md .tasks/demo/proof-final.md
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 1 ]
  [ "$output" = "quorum-state: can't set READY without .tasks/demo/proof-final.md: run quorum:prover on every eval.md row with Report file .tasks/demo/proof-final.md" ]
  printf 'Proof: demo at %s\n' "$(git rev-parse --short HEAD)" > .tasks/demo/proof-final.md
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 1 ]
  [ "$output" = 'quorum-state: proof-final.md has no "Result:" line; run the prover again with that Report file' ]
  proof "1 FAIL"
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 1 ]
  [ "$output" = 'quorum-state: proof-final.md says "Result: 1 FAIL"; fix the failures and run the prover again before READY' ]
  printf 'Result: ALL PASS\n' > .tasks/demo/proof-final.md
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 1 ]
  [ "$output" = 'quorum-state: proof-final.md doesn'"'"'t name the commit it ran at ("Proof: <slug> at <sha>"); run the prover again' ]
  printf '# T\n\n## Requirements\n1. One.\n2. Two.\n' > .tasks/demo/rd.md
  proof "ALL PASS"
  printf '\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | a |\n| 2 | MISSING | none |\n' >> .tasks/demo/proof-final.md
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 1 ]
  [ "${lines[0]}" = "quorum-state: can't set READY: not every requirement is met:" ]
  run "$BIN/quorum-state" get status; [ "$output" = "IN_REVIEW" ]
}

@test "pr takes a pull request URL" {
  "$BIN/quorum-state" --task demo init MEDIUM
  run "$BIN/quorum-state" set pr https://github.com/acme/app/pull/42; [ "$status" -eq 0 ]
  run "$BIN/quorum-state" get pr; [ "$output" = "https://github.com/acme/app/pull/42" ]
  run "$BIN/quorum-state" set pr 42;                                 [ "$status" -eq 1 ]
  run "$BIN/quorum-state" set pr https://github.com/acme/app/issues/42; [ "$status" -eq 1 ]
}

@test "a standalone review records its kind, range, and review statuses" {
  mkdir -p .tasks/review-pr-12
  "$BIN/quorum-state" --task review-pr-12 init MEDIUM REVIEWING
  "$BIN/quorum-state" --task review-pr-12 set kind review
  "$BIN/quorum-state" --task review-pr-12 set range abc123..def456
  run "$BIN/quorum-state" --task review-pr-12 get kind;  [ "$output" = "review" ]
  run "$BIN/quorum-state" --task review-pr-12 get range; [ "$output" = "abc123..def456" ]
  run "$BIN/quorum-state" --task review-pr-12 set status FIXING;   [ "$status" -eq 0 ]
  run "$BIN/quorum-state" --task review-pr-12 set status REVIEWED; [ "$status" -eq 0 ]
  run "$BIN/quorum-state" --task review-pr-12 set kind other;      [ "$status" -eq 1 ]
  run "$BIN/quorum-state" --task review-pr-12 set range "a b";     [ "$status" -eq 1 ]
  # kind and range sit right after slug, so a review's state.md reads as one at a glance
  [ "$(sed -n 3p .tasks/review-pr-12/state.md)" = "kind: review" ]
}

@test "a review records the session running it, and can be INTERRUPTED" {
  mkdir -p .tasks/review-pr-12
  "$BIN/quorum-state" --task review-pr-12 init MEDIUM REVIEWING
  "$BIN/quorum-state" --task review-pr-12 set session 0f3c9a2e-1b2d-4c5e-8f9a-123456789abc
  run "$BIN/quorum-state" --task review-pr-12 get session; [ "$output" = "0f3c9a2e-1b2d-4c5e-8f9a-123456789abc" ]
  run "$BIN/quorum-state" --task review-pr-12 set session '${CLAUDE_SESSION_ID}'; [ "$status" -eq 1 ]
  run "$BIN/quorum-state" --task review-pr-12 set status INTERRUPTED; [ "$status" -eq 0 ]
}

@test "a fast-path task records fast: true, next to its risk" {
  "$BIN/quorum-state" --task demo init LOW BUILDING
  "$BIN/quorum-state" --task demo set fast true
  run "$BIN/quorum-state" --task demo get fast; [ "$output" = "true" ]
  run "$BIN/quorum-state" --task demo set fast yes; [ "$status" -eq 1 ]
  [ "$(sed -n 3,4p .tasks/demo/state.md | tr '\n' ' ')" = "risk: LOW fast: true " ]
}

@test "log takes its text as arguments too, and never waits on stdin then" {
  "$BIN/quorum-state" --task demo init LOW PLANNING
  # stdin left open, as in an agent's shell: with arguments, log must not read it
  run bash -c 'sleep 5 | "$1/quorum-state" --task demo log "## Spec (fast path)\n2 requirements"' _ "$BIN"
  [ "$status" -eq 0 ]
  grep -q '^## Spec (fast path)$' .tasks/demo/state.md
  grep -q '^2 requirements$' .tasks/demo/state.md
  printf '## Round 1\n' | "$BIN/quorum-state" --task demo log
  grep -q '^## Round 1$' .tasks/demo/state.md
  run "$BIN/quorum-state" --task demo log < /dev/null; [ "$status" -eq 1 ]
}

@test "research_decision records whether research changed the spec" {
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  "$BIN/quorum-state" --task demo set research_decision changed
  [ "$("$BIN/quorum-state" --task demo get research_decision)" = changed ]
  "$BIN/quorum-state" --task demo set research_decision confirmed
  run "$BIN/quorum-state" --task demo set research_decision maybe; [ "$status" -eq 1 ]
}

@test "stop_timeouts and escalated_cause: init writes them next to stop_blocks and escalated_from" {
  "$BIN/quorum-state" --task demo init MEDIUM
  grep -A1 '^stop_blocks: 0$' .tasks/demo/state.md | grep -q '^stop_timeouts: 0$'
  grep -A1 '^escalated_from: null$' .tasks/demo/state.md | grep -q '^escalated_cause: null$'
  run "$BIN/quorum-state" get stop_timeouts;   [ "$output" = "0" ]
  run "$BIN/quorum-state" get escalated_cause; [ "$status" -eq 0 ]; [ -z "$output" ]
  run "$BIN/quorum-state" incr stop_timeouts;  [ "$output" = "1" ]
  run "$BIN/quorum-state" get stop_blocks;     [ "$output" = "0" ]
  run "$BIN/quorum-state" set stop_timeouts two; [ "$status" -eq 1 ]
}

@test "stop_timeouts and escalated_cause: a state.md written without them reads 0 and empty, and incr works" {
  cat > .tasks/demo/state.md <<'STATE'
---
slug: demo
risk: MEDIUM
status: BUILDING
round: 0
stop_blocks: 2
escalated_from: null
---
# demo
STATE
  run "$BIN/quorum-state" get stop_timeouts;   [ "$status" -eq 0 ]; [ -z "$output" ]
  run "$BIN/quorum-state" get escalated_cause; [ "$status" -eq 0 ]; [ -z "$output" ]
  run "$BIN/quorum-state" incr stop_timeouts;  [ "$status" -eq 0 ]; [ "$output" = "1" ]
  run "$BIN/quorum-state" get stop_timeouts;   [ "$output" = "1" ]
  run "$BIN/quorum-state" get stop_blocks;     [ "$output" = "2" ]
  grep -A1 '^stop_blocks: 2$' .tasks/demo/state.md | grep -q '^stop_timeouts: 1$'
}

@test "stop_timeouts and escalated_cause: escalated_cause takes failed, timeout or killed, and clears to null" {
  "$BIN/quorum-state" --task demo init MEDIUM
  for cause in failed timeout killed; do
    "$BIN/quorum-state" set escalated_cause "$cause"
    [ "$("$BIN/quorum-state" get escalated_cause)" = "$cause" ]
  done
  for bad in failure TIMEOUT '' 'killed x'; do
    run "$BIN/quorum-state" set escalated_cause "$bad"
    [ "$status" -eq 1 ]
    [[ "$output" == *"escalated_cause must be failed, timeout or killed"* ]]
  done
  [ "$("$BIN/quorum-state" get escalated_cause)" = killed ]
  "$BIN/quorum-state" clear escalated_cause
  run "$BIN/quorum-state" get escalated_cause; [ -z "$output" ]
  grep -q '^escalated_cause: null$' .tasks/demo/state.md
}

@test "stop_timeouts and escalated_cause: incr's error names stop_timeouts among the counters" {
  "$BIN/quorum-state" --task demo init LOW
  run "$BIN/quorum-state" incr status
  [ "$status" -eq 1 ]
  [[ "$output" == *"(round, stop_blocks, stop_timeouts, plan_rounds, blind_runs)"* ]]
}

@test "last_fix takes the two limits and their done forms, and nothing else" {
  "$BIN/quorum-state" --task demo init MEDIUM
  [ -z "$("$BIN/quorum-state" --task demo get last_fix)" ]
  for good in review review-done blind blind-done; do
    "$BIN/quorum-state" --task demo set last_fix "$good"
    [ "$("$BIN/quorum-state" --task demo get last_fix)" = "$good" ]
  done
  for bad in done REVIEW "" true; do
    run "$BIN/quorum-state" --task demo set last_fix "$bad"
    [ "$status" -eq 1 ]
    [[ "$output" == *"last_fix must be review, blind, review-done or blind-done"* ]]
  done
  [ "$("$BIN/quorum-state" --task demo get last_fix)" = blind-done ]
}

@test "early_blind and early_blind_sha record the early blind test" {
  "$BIN/quorum-state" --task demo init MEDIUM
  "$BIN/quorum-state" --task demo set early_blind_sha abc1234
  [ "$("$BIN/quorum-state" --task demo get early_blind_sha)" = abc1234 ]
  "$BIN/quorum-state" --task demo set early_blind blocked
  [ "$("$BIN/quorum-state" --task demo get early_blind)" = blocked ]
  "$BIN/quorum-state" --task demo set early_blind clean
  [ "$("$BIN/quorum-state" --task demo get early_blind)" = clean ]
  # Anything else is refused, and the value before it stays.
  for bad in maybe CLEAN "" "clean blocked"; do
    run "$BIN/quorum-state" --task demo set early_blind "$bad"
    [ "$status" -eq 1 ]
    [[ "$output" == *"early_blind must be clean or blocked"* ]]
  done
  [ "$("$BIN/quorum-state" --task demo get early_blind)" = clean ]
  # Both sit after blind_runs in the file, and setting them leaves that counter and the status alone.
  [ "$(grep -A2 '^blind_runs:' .tasks/demo/state.md)" = "blind_runs: 0"$'\n'"early_blind_sha: abc1234"$'\n'"early_blind: clean" ]
  [ "$("$BIN/quorum-state" --task demo get status)" = BUILDING ]
  # A task that never had an early run reads as empty, and init doesn't write the keys.
  "$BIN/quorum-state" --task other init MEDIUM
  run "$BIN/quorum-state" --task other get early_blind; [ "$status" -eq 0 ]; [ -z "$output" ]
  ! grep -q '^early_blind' .tasks/other/state.md || false
}

@test "simplified: set then get prints the SHA" {
  "$BIN/quorum-state" --task demo init MEDIUM
  "$BIN/quorum-state" --task demo set simplified 0123abc
  [ "$("$BIN/quorum-state" --task demo get simplified)" = 0123abc ]
  sha=0123456789abcdef0123456789abcdef01234567
  "$BIN/quorum-state" --task demo set simplified "$sha"
  [ "$("$BIN/quorum-state" --task demo get simplified)" = "$sha" ]
}

@test "simplified: a value that is not a commit SHA is refused" {
  "$BIN/quorum-state" --task demo init MEDIUM
  cp .tasks/demo/state.md "$BATS_TEST_TMPDIR/before.md"
  for bad in main abc123 ABCDEF0 "0123abc 4567def" g123456; do
    run "$BIN/quorum-state" --task demo set simplified "$bad"
    [ "$status" -eq 1 ]
    [[ "$output" == *"simplified must be a commit SHA"* ]]
    cmp -s .tasks/demo/state.md "$BATS_TEST_TMPDIR/before.md"
  done
}

@test "root skips resolving the root, and incr passes it on" {
  "$BIN/quorum-state" --task demo init MEDIUM
  # A copy whose quorum-active-task always fails: only --root can tell it where the task lives.
  T=$(mktemp -d)
  mkdir -p "$T/bin" "$T/libexec"
  cp "$BIN/quorum-state" "$BIN/quorum-git" "$T/bin/"
  cp "$REPO_ROOT/libexec/git-probe.sh" "$REPO_ROOT/libexec/task-record.sh" "$REPO_ROOT/libexec/git" "$T/libexec/"
  printf '#!/bin/sh\nexit 1\n' > "$T/bin/quorum-active-task"
  chmod +x "$T/bin/quorum-active-task"
  run "$T/bin/quorum-state" --task demo --root "$WORK" get status
  [ "$status" -eq 0 ]; [ "$output" = "BUILDING" ]
  run "$T/bin/quorum-state" --task demo --root "$WORK" path
  [ "$output" = "$WORK/.tasks/demo/state.md" ]
  run "$T/bin/quorum-state" --task demo --root "$WORK" incr round
  [ "$status" -eq 0 ]; [ "$output" = "1" ]
  run "$T/bin/quorum-state" --task demo --root "$WORK" get round; [ "$output" = "1" ]
  run "$T/bin/quorum-state" --task demo get status; [ "$status" -ne 0 ]
  run "$T/bin/quorum-state" --root "$WORK" --task demo get status
  [ "$status" -eq 1 ]; [ "$output" = "quorum-state: --root needs --task SLUG before it" ]
  run "$T/bin/quorum-state" --task demo --root "$WORK/nope" get status
  [ "$status" -eq 1 ]; [ "$output" = "quorum-state: --root: not a directory: $WORK/nope" ]
  : > "$WORK/afile"
  run "$T/bin/quorum-state" --task demo --root "$WORK/afile" get status; [ "$status" -eq 1 ]
  rm -rf "$T"
  # Without --root, the real script resolves the root as before.
  run "$BIN/quorum-state" --task demo get round; [ "$status" -eq 0 ]; [ "$output" = "1" ]
  run "$BIN/quorum-state" path
  [ "$output" = "$("$BIN/quorum-active-task" --root)/.tasks/demo/state.md" ]
}

@test "worktree accepts a path that starts with / or with a drive letter" {
  "$BIN/quorum-state" --task demo init MEDIUM
  # git's spelling of a worktree under Git Bash on Windows, then the one Linux and macOS give.
  "$BIN/quorum-state" set worktree C:/Users/t/repo/.claude/worktrees/demo
  [ "$("$BIN/quorum-state" get worktree)" = C:/Users/t/repo/.claude/worktrees/demo ]
  "$BIN/quorum-state" set worktree /tmp/repo/.claude/worktrees/demo
  [ "$("$BIN/quorum-state" get worktree)" = /tmp/repo/.claude/worktrees/demo ]
}

@test "worktree refuses a value that is not an absolute path" {
  "$BIN/quorum-state" --task demo init MEDIUM
  # A relative path, a drive letter with no slash after the colon, and a backslash path: nothing is recorded.
  for bad in wt/demo C:demo 'C:\repo'; do
    run "$BIN/quorum-state" set worktree "$bad"
    [ "$status" -eq 1 ]
    [ "$output" = "quorum-state: worktree must be an absolute path" ]
    [ -z "$("$BIN/quorum-state" get worktree)" ]
  done
}

# ---------------------------------------------------------------- busy
TAB=$'\t'
# holder SLUG STATUS: a task that has started in the main working tree (base_sha set), with the status given.
holder() {
  "$BIN/quorum-state" --task "$1" init MEDIUM BUILDING
  "$BIN/quorum-state" --task "$1" set base_sha "$(git rev-parse HEAD)"
  case "$2" in
    BUILDING) ;;
    # These three need a proof the fixture does not have: the status line is written directly.
    READY|AWAITING-HUMAN|MERGED)
      sed -i.bak "s/^status: .*/status: $2/" ".tasks/$1/state.md"; rm -f ".tasks/$1/state.md.bak" ;;
    *) "$BIN/quorum-state" --task "$1" set status "$2" ;;
  esac
}

@test "busy: a started task in each of the four statuses holds the main working tree" {
  holder other BUILDING
  for s in BUILDING IN_REVIEW BLIND-TEST ESCALATED; do
    "$BIN/quorum-state" --task other set status "$s"
    run --separate-stderr "$BIN/quorum-state" busy
    [ "$status" -eq 0 ]
    [ "$output" = "task${TAB}other${TAB}$s" ]
  done
  # It needs no active task.
  "$BIN/quorum-active-task" --clear
  run --separate-stderr "$BIN/quorum-state" busy
  [ "$status" -eq 0 ]
  [ "$output" = "task${TAB}other${TAB}ESCALATED" ]
  # From a subfolder.
  mkdir sub
  run --separate-stderr bash -c 'cd sub && "$1/quorum-state" busy' _ "$BIN"
  [ "$status" -eq 0 ]
  [ "$output" = "task${TAB}other${TAB}ESCALATED" ]
  # From a linked worktree with a .tasks of its own, which is its own root: the answer is still the main tree's.
  wt="$BATS_TEST_TMPDIR/wt"
  git worktree add -q -b side "$wt"
  mkdir "$wt/.tasks"
  [ "$(cd "$wt" && "$BIN/quorum-active-task" --root)" != "$(cd "$wt" && "$BIN/quorum-active-task" --main)" ]
  run --separate-stderr bash -c 'cd "$1" && "$2/quorum-state" busy' _ "$wt" "$BIN"
  [ "$status" -eq 0 ]
  [ "$output" = "task${TAB}other${TAB}ESCALATED" ]
}

@test "busy: the review-fix marker holds the tree, and --except never hides it" {
  printf '  review-r1 \nsess\n' > .tasks/.review-fix-active
  run --separate-stderr "$BIN/quorum-state" busy
  [ "$status" -eq 0 ]
  [ "$output" = "review-fix${TAB}review-r1" ]
  run --separate-stderr "$BIN/quorum-state" busy --except other
  [ "$status" -eq 0 ]
  [ "$output" = "review-fix${TAB}review-r1" ]
  # The one value a filter on every line's second field would drop.
  run --separate-stderr "$BIN/quorum-state" busy --except review-r1
  [ "$status" -eq 0 ]
  [ "$output" = "review-fix${TAB}review-r1" ]
  # An empty first line names no review: free.
  printf '\nsess\n' > .tasks/.review-fix-active
  run --separate-stderr "$BIN/quorum-state" busy
  [ "$status" -eq 1 ]
  [ -z "$output" ]
}

@test "busy: --except leaves a task out, and several holders come in slug order with the review-fix last" {
  holder b-two BUILDING
  holder a-one IN_REVIEW
  holder B-up ESCALATED
  printf 'review-r1\nsess\n' > .tasks/.review-fix-active
  run --separate-stderr "$BIN/quorum-state" busy
  [ "$status" -eq 0 ]
  [ "$output" = "task${TAB}B-up${TAB}ESCALATED"$'\n'"task${TAB}a-one${TAB}IN_REVIEW"$'\n'"task${TAB}b-two${TAB}BUILDING"$'\n'"review-fix${TAB}review-r1" ]
  run --separate-stderr "$BIN/quorum-state" busy --except a-one
  [ "$status" -eq 0 ]
  [ "$output" = "task${TAB}B-up${TAB}ESCALATED"$'\n'"task${TAB}b-two${TAB}BUILDING"$'\n'"review-fix${TAB}review-r1" ]
}

@test "busy: not busy for other statuses, a task not started, a task in a worktree, a kind review folder and a folder with no state.md" {
  # Started tasks in each status that is not a busy one.
  holder speccing SPECCING
  holder planning PLANNING
  holder converged CONVERGED
  holder ready READY
  holder awaiting AWAITING-HUMAN
  holder halted HALTED
  holder draft DRAFT-AWAITING-VISUAL-SIGNOFF
  # A busy status, but not started: no base_sha.
  "$BIN/quorum-state" --task approved init MEDIUM BUILDING
  "$BIN/quorum-state" --task stuck init MEDIUM ESCALATED
  # Started and BUILDING, in its own worktree.
  holder elsewhere BUILDING
  "$BIN/quorum-state" --task elsewhere set worktree /tmp/repo/.claude/worktrees/elsewhere
  # A standalone review's folder, started and ESCALATED: it counts only through the marker.
  holder review-r1 ESCALATED
  "$BIN/quorum-state" --task review-r1 set kind review
  # setup made .tasks/demo, a folder with no state.md.
  [ -d .tasks/demo ]
  [ ! -e .tasks/demo/state.md ]
  run --separate-stderr "$BIN/quorum-state" busy
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  # The same fixture answers busy once one task holds the tree.
  holder other IN_REVIEW
  run --separate-stderr "$BIN/quorum-state" busy
  [ "$status" -eq 0 ]
  [ "$output" = "task${TAB}other${TAB}IN_REVIEW" ]
}

@test "busy: exits 2 with nothing on stdout when it cannot answer" {
  # One busy task, so a wrong answer would be exit 0 or 1, never 2.
  holder other BUILDING
  run --separate-stderr "$BIN/quorum-state" busy
  [ "$status" -eq 0 ]
  [ "$output" = "task${TAB}other${TAB}BUILDING" ]
  cannot() {
    [ "$status" -eq 2 ]
    [ -z "$output" ]
    [[ "${stderr_lines[0]}" == "quorum-state: "* ]]
  }
  run --separate-stderr "$BIN/quorum-state" busy --except;                    cannot
  run --separate-stderr "$BIN/quorum-state" busy --nope;                      cannot
  run --separate-stderr "$BIN/quorum-state" --task demo busy;                 cannot
  run --separate-stderr "$BIN/quorum-state" busy --except 'a b';              cannot
  run --separate-stderr "$BIN/quorum-state" --task "" busy;                   cannot
  run --separate-stderr "$BIN/quorum-state" --task demo --root /nope busy;    cannot
  run --separate-stderr "$BIN/quorum-state" --root . busy;                    cannot
  # Outside any repository git cannot confirm a main working tree.
  outside=$(mktemp -d)
  run git -C "$outside" rev-parse --git-dir
  [ "$status" -ne 0 ]
  run --separate-stderr bash -c 'cd "$1" && "$2/quorum-state" busy' _ "$outside" "$BIN"
  cannot
  rmdir "$outside"
  # A tool that fails: sort after the scan, awk inside it (the read of each state file).
  for tool in sort awk; do
    shim="$BATS_TEST_TMPDIR/no-$tool"; mkdir -p "$shim"
    printf '#!/bin/sh\nexit 3\n' > "$shim/$tool"; chmod +x "$shim/$tool"
    run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-state" busy
    cannot
  done
  # An awk that exits 0 and prints nothing: the empty field line is not read as "not busy".
  shim="$BATS_TEST_TMPDIR/empty-awk"; mkdir -p "$shim"
  printf '#!/bin/sh\nexit 0\n' > "$shim/awk"; chmod +x "$shim/awk"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-state" busy
  cannot
  # busy calls no grep, so a failing one changes nothing: a folder is never skipped because a tool failed.
  shim="$BATS_TEST_TMPDIR/no-grep"; mkdir -p "$shim"
  printf '#!/bin/sh\nexit 3\n' > "$shim/grep"; chmod +x "$shim/grep"
  run --separate-stderr env PATH="$shim:$PATH" "$BIN/quorum-state" busy
  [ "$status" -eq 0 ]
  [ "$output" = "task${TAB}other${TAB}BUILDING" ]
  # The missing-command message lists busy.
  run "$BIN/quorum-state"
  [ "$status" -eq 1 ]
  printf '%s\n' "$output" | grep -q 'missing command (.*busy'
}

# ---------------------------------------------------------------- merged
# task_proof SLUG REV: write .tasks/SLUG/proof-final.md, a passing proof of commit REV, as the prover would.
task_proof() { printf 'Proof: %s at %s\nResult: ALL PASS\n' "$1" "$2" > ".tasks/$1/proof-final.md"; }

# commit_on BRANCH NAME: one commit adding NAME.txt on BRANCH, then back on the branch checked out before.
commit_on() {
  local back; back=$(git branch --show-current)
  git switch -q "$1"
  echo "$2" > "$2.txt"; git add "$2.txt"; git -c user.name=t -c user.email=t@example.com commit -qm "$2"
  git switch -q "$back"
}

# merged_task SLUG STATUS yes|no: a started task on feat/SLUG from main, with one commit and a proof of it, set to
# STATUS; merged into main with --no-ff when the third argument is yes. Leaves main checked out.
merged_task() {
  "$BIN/quorum-state" --task "$1" init MEDIUM BUILDING
  "$BIN/quorum-state" --task "$1" set base_sha "$(git rev-parse main)"
  git switch -q -c "feat/$1" main
  echo "$1" > "$1.txt"; git add "$1.txt"; git -c user.name=t -c user.email=t@example.com commit -qm "$1"
  task_proof "$1" "$(git rev-parse HEAD)"
  [ "$2" = BUILDING ] || "$BIN/quorum-state" --task "$1" set status "$2"
  git switch -q main
  if [ "$3" = yes ]; then
    git -c user.name=t -c user.email=t@example.com merge -q --no-ff -m "Merge feat/$1" "feat/$1"
  fi
}

# gh_shim: $BATS_TEST_TMPDIR/gh/gh, a gh that reports every PR merged, into ${GH_BASE:-main} with head $GH_HEAD.
gh_shim() {
  mkdir -p "$BATS_TEST_TMPDIR/gh"
  printf '#!/bin/sh\ncase "$*" in *headRefOid*) echo "MERGED ${GH_BASE:-main} $GH_HEAD" ;; *) echo MERGED ;; esac\n' \
    > "$BATS_TEST_TMPDIR/gh/gh"
  chmod +x "$BATS_TEST_TMPDIR/gh/gh"
}

# refused SLUG TEXT [VAR=VALUE...]: `set status MERGED` (with the variables given) exits 1, prints nothing on stdout
# and one stderr line holding TEXT, and leaves state.md as it was.
refused() {
  local slug=$1 text=$2 before; shift 2
  before=$(cksum < ".tasks/$slug/state.md")
  run --separate-stderr env "$@" "$BIN/quorum-state" --task "$slug" set status MERGED
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "$text"
  [ "$(cksum < ".tasks/$slug/state.md")" = "$before" ]
}

@test "merged: MERGED is a status and never busy" {
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  run "$BIN/quorum-state" --task demo set status MERGED
  [ "$status" -eq 1 ]
  out_has "can't set MERGED from IN_REVIEW"
  [[ "$output" != *"unknown status"* ]]
  holder other MERGED
  [ "$("$BIN/quorum-state" --task other get status)" = MERGED ]
  run --separate-stderr "$BIN/quorum-state" busy
  [ "$status" -eq 1 ]
  [ -z "$output" ]
}

@test "merged: merge_check takes only failed and clears to null" {
  "$BIN/quorum-state" --task demo init MEDIUM
  run grep -c '^merge_check:' .tasks/demo/state.md
  [ "$output" = 0 ]
  "$BIN/quorum-state" --task demo set merge_check failed
  run "$BIN/quorum-state" --task demo get merge_check
  [ "$output" = failed ]
  [ "$(grep -A1 '^pr:' .tasks/demo/state.md | tail -n 1)" = "merge_check: failed" ]
  run "$BIN/quorum-state" --task demo set merge_check passed
  [ "$status" -eq 1 ]
  [ "$output" = "quorum-state: merge_check must be failed" ]
  "$BIN/quorum-state" --task demo clear merge_check
  [ "$(grep '^merge_check:' .tasks/demo/state.md)" = "merge_check: null" ]
  run "$BIN/quorum-state" --task demo get merge_check
  [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "end_choice: set pr is read back from the frontmatter, after merge_check" {
  "$BIN/quorum-state" --task demo init MEDIUM
  "$BIN/quorum-state" --task demo set merge_check failed
  run "$BIN/quorum-state" --task demo set end_choice pr
  [ "$status" -eq 0 ]
  run "$BIN/quorum-state" --task demo get end_choice
  [ "$output" = pr ]
  run grep -c '^end_choice: pr$' .tasks/demo/state.md
  [ "$output" = 1 ]
  [ "$(grep -A1 '^merge_check:' .tasks/demo/state.md | tail -n 1)" = "end_choice: pr" ]
}

@test "end_choice: any value but pr is refused with a message, and the key stays unset" {
  "$BIN/quorum-state" --task demo init MEDIUM
  run --separate-stderr "$BIN/quorum-state" --task demo set end_choice merge
  [ "$status" -ne 0 ]
  [[ "$stderr" == *end_choice* ]]
  run "$BIN/quorum-state" --task demo get end_choice
  [ -z "$output" ]
}

@test "end_choice: clear end_choice sets it to null" {
  "$BIN/quorum-state" --task demo init MEDIUM
  "$BIN/quorum-state" --task demo set end_choice pr
  run "$BIN/quorum-state" --task demo clear end_choice
  [ "$status" -eq 0 ]
  [ "$(grep '^end_choice:' .tasks/demo/state.md)" = "end_choice: null" ]
  run "$BIN/quorum-state" --task demo get end_choice
  [ -z "$output" ]
}

@test "merged: proof-check --tip reads a worktree task's branch, and works from the default branch" {
  # A task in its own worktree: --tip, run from the main tree on main, reads the branch the worktree has.
  "$BIN/quorum-state" --task wt init MEDIUM BUILDING
  run --separate-stderr "$BIN/quorum-branch" start wt --worktree
  [ "$status" -eq 0 ]
  wtp=${lines[1]}
  git -C "$wtp" -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m one
  one=$(git -C "$wtp" rev-parse HEAD)
  task_proof wt "$one"
  [ "$(git branch --show-current)" = main ]
  run --separate-stderr "$BIN/quorum-state" --task wt proof-check --tip
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  git -C "$wtp" -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m two
  two12=$(git -C "$wtp" rev-parse HEAD | cut -c1-12)
  run --separate-stderr "$BIN/quorum-state" --task wt proof-check --tip
  [ "$status" -eq 4 ]; [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "$one"; out_has "$two12"

  # No worktree, merged with --no-ff while staying on main: HEAD is the merge commit, the branch tip is the proof's.
  "$BIN/quorum-state" --task m init MEDIUM BUILDING
  "$BIN/quorum-branch" start m >/dev/null
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m m
  task_proof m "$(git rev-parse HEAD)"
  git switch -q main
  git -c user.name=t -c user.email=t@example.com merge -q --no-ff -m "Merge feat/m" feat/m
  run --separate-stderr "$BIN/quorum-state" --task m proof-check
  [ "$status" -eq 4 ]
  run --separate-stderr "$BIN/quorum-state" --task m proof-check --tip
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]

  # From a folder outside the repo, with CLAUDE_PROJECT_DIR naming it: the tip is read in the repo, not the cwd.
  outside=$(mktemp -d)
  run --separate-stderr bash -c 'cd "$1" && CLAUDE_PROJECT_DIR="$2" "$3/quorum-state" --task m proof-check --tip' \
    _ "$outside" "$WORK" "$BIN"
  rmdir "$outside"
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]

  # No branch: refused with one line.
  git branch -D -q feat/m
  run --separate-stderr "$BIN/quorum-state" --task m proof-check --tip
  [ "$status" -eq 1 ]; [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "has no branch"
}

@test "merged: set status MERGED refuses each failed condition in order and changes nothing" {
  merged_task busy BUILDING yes
  merged_task done READY yes
  merged_task open AWAITING-HUMAN no
  merged_task stale READY yes
  task_proof stale "$(git rev-parse main~2)"
  # One condition at a time.
  refused busy "can't set MERGED from BUILDING: only a READY or AWAITING-HUMAN task"
  "$BIN/quorum-state" --task done set merge_check failed
  refused done "the post-merge check failed on the default branch"
  "$BIN/quorum-state" --task done clear merge_check
  git branch -m main trunk
  refused done "no default branch is known (no origin/HEAD, main or master)"
  git branch -m trunk main
  refused open "doesn't see task open's work merged into the default branch; a squash merge counts only through a pr"
  refused stale "proof-final.md is for $(git rev-parse main~2)"
  output=$stderr; out_has "the tip of feat/stale is $(git rev-parse feat/stale | cut -c1-12)"
  # Two at once: the earlier is named.
  "$BIN/quorum-state" --task busy set merge_check failed
  refused busy "can't set MERGED from BUILDING"                                  # a before b
  "$BIN/quorum-state" --task busy clear merge_check
  "$BIN/quorum-state" --task done set merge_check failed
  git branch -m main trunk
  refused busy "can't set MERGED from BUILDING"                                  # a before c
  refused done "the post-merge check failed on the default branch"               # b before c
  "$BIN/quorum-state" --task done clear merge_check
  refused open "no default branch is known"                                      # c before d
  git branch -m trunk main
  "$BIN/quorum-state" --task open set merge_check failed
  refused open "the post-merge check failed on the default branch"               # b before d
  "$BIN/quorum-state" --task open clear merge_check
  task_proof open "$(git rev-parse main~3)"
  refused open "doesn't see task open's work merged"                             # d before e
  # An unmet requirement: the first line names it, and quorum-validate's lines follow.
  printf '# T\n\n## Requirements\n1. One.\n2. Two.\n' > .tasks/done/rd.md
  task_proof done "$(git rev-parse feat/done)"
  printf '\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | a |\n| 2 | MISSING | none |\n' \
    >> .tasks/done/proof-final.md
  before=$(cksum < .tasks/done/state.md)
  run --separate-stderr "$BIN/quorum-state" --task done set status MERGED
  [ "$status" -eq 1 ]; [ -z "$output" ]
  [ "${stderr_lines[0]}" = "quorum-state: can't set MERGED: not every requirement is met:" ]
  [ "${#stderr_lines[@]}" -gt 1 ]
  [ "$(cksum < .tasks/done/state.md)" = "$before" ]
}

@test "merged: set status MERGED needs the branch tip to be what merged" {
  gh_shim
  shim=$BATS_TEST_TMPDIR/gh
  # t: C1 merged into main through a PR, then C2 on feat/t, re-proven at C2.
  merged_task t READY yes
  "$BIN/quorum-state" --task t set pr https://github.com/o/r/pull/7
  c1=$(git rev-parse feat/t)
  commit_on feat/t t2
  c2=$(git rev-parse feat/t)
  task_proof t "$c2"
  # The tip is newer than the merged PR's head: refused, though is-merged still says yes.
  refused t "has commits that aren't merged" PATH="$shim:$PATH" GH_HEAD="$c1"
  run env PATH="$shim:$PATH" GH_HEAD="$c1" "$BIN/quorum-branch" is-merged t
  [ "$status" -eq 0 ]
  # The same with feat/t checked out (HEAD is the tip): the tip is compared with main, not with HEAD.
  git switch -q feat/t
  refused t "has commits that aren't merged" PATH="$shim:$PATH" GH_HEAD="$c1"
  git switch -q main
  # A PR merged into another branch, with the tip as its head: refused.
  refused t "has commits that aren't merged" PATH="$shim:$PATH" GH_HEAD="$c2" GH_BASE=feat/base
  # u: the same, with its proof left at C1: the tip check comes before the proof's.
  merged_task u READY yes
  "$BIN/quorum-state" --task u set pr https://github.com/o/r/pull/8
  u1=$(git rev-parse feat/u)
  commit_on feat/u u2
  refused u "has commits that aren't merged" PATH="$shim:$PATH" GH_HEAD="$u1"
  # v: no pr, merged locally, then one more commit, re-proven: is-merged's own comparison says no.
  merged_task v READY yes
  commit_on feat/v v2
  task_proof v "$(git rev-parse feat/v)"
  refused v "doesn't see task v's work merged into the default branch"
  # w: a PR gh reports merged, and no branch: left to the proof check, which says so.
  merged_task w READY no
  "$BIN/quorum-state" --task w set pr https://github.com/o/r/pull/9
  w1=$(git rev-parse feat/w)
  git branch -D -q feat/w
  refused w "has no branch" PATH="$shim:$PATH" GH_HEAD="$w1"
  # The tip is the head of a PR merged into main, though it isn't in main: accepted.
  run git merge-base --is-ancestor "$c2" main
  [ "$status" -ne 0 ]
  run --separate-stderr env PATH="$shim:$PATH" GH_HEAD="$c2" "$BIN/quorum-state" --task t set status MERGED
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  [ "$("$BIN/quorum-state" --task t get status)" = MERGED ]
}

@test "merged: set status MERGED after a local merge, and again is a no-op" {
  merged_task s READY yes
  # From a folder outside the repo, with no pr: only the tip's place in main can accept it.
  outside=$(mktemp -d)
  run --separate-stderr bash -c 'cd "$1" && CLAUDE_PROJECT_DIR="$2" "$3/quorum-state" --task s set status MERGED' \
    _ "$outside" "$WORK" "$BIN"
  rmdir "$outside"
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  [ "$("$BIN/quorum-state" --task s get status)" = MERGED ]
  # Break rules c and e without touching state.md: a second set checks nothing.
  git branch -m main trunk
  git branch -D -q feat/s
  before=$(cksum < .tasks/s/state.md)
  run --separate-stderr "$BIN/quorum-state" --task s set status MERGED
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  [ "$(cksum < .tasks/s/state.md)" = "$before" ]
}

@test "merged: init refuses MERGED" {
  run --separate-stderr "$BIN/quorum-state" --task x init LOW MERGED
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-state: a new task can't start MERGED" ]
  [ ! -e .tasks/x/state.md ]
}

# ---------------------------------------------------------------- sweep
@test "sweep: refuses an argument, --task and --root with one line, exit 1, and marks nothing" {
  merged_task alpha READY yes
  before=$(cksum < .tasks/alpha/state.md)
  for args in "sweep now" "--task alpha sweep" "--task alpha --root . sweep" "--root . sweep"; do
    # shellcheck disable=SC2086 # the words are split on purpose
    run --separate-stderr "$BIN/quorum-state" $args
    [ "$status" -eq 1 ]
    [ -z "$output" ]
    [ "${#stderr_lines[@]}" -eq 1 ]
    output=$stderr; out_has "sweep takes no"
    [ "$(cksum < .tasks/alpha/state.md)" = "$before" ]
  done
  [ "$("$BIN/quorum-state" --task alpha get status)" = READY ]
  run "$BIN/quorum-state"
  [ "$status" -eq 1 ]
  out_has "busy, sweep, index, waiting)"
}

@test "sweep: marks the merged READY and AWAITING-HUMAN tasks in slug order and leaves the rest" {
  merged_task beta READY yes
  merged_task alpha AWAITING-HUMAN yes
  merged_task open AWAITING-HUMAN no
  merged_task busy BUILDING yes
  merged_task failed AWAITING-HUMAN yes
  "$BIN/quorum-state" --task failed set merge_check failed
  # A review folder that would pass every rule as a task: only its kind skips it.
  merged_task review-x READY yes
  "$BIN/quorum-state" --task review-x set kind review
  "$BIN/quorum-active-task" --clear
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 0 ]
  [ "$output" = "alpha beta" ]
  [ -z "$stderr" ]
  [ "$("$BIN/quorum-state" --task alpha get status)" = MERGED ]
  [ "$("$BIN/quorum-state" --task beta get status)" = MERGED ]
  [ "$("$BIN/quorum-state" --task open get status)" = AWAITING-HUMAN ]
  [ "$("$BIN/quorum-state" --task failed get status)" = AWAITING-HUMAN ]
  [ "$("$BIN/quorum-state" --task busy get status)" = BUILDING ]
  [ "$("$BIN/quorum-state" --task review-x get status)" = READY ]
  # A second sweep finds nothing left to mark.
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
}

@test "sweep: slug order is the C order even when the locale sorts the slugs another way" {
  for s in ab a-z a-low B-up; do merged_task "$s" READY yes; done
  "$BIN/quorum-active-task" --clear
  # Use a UTF-8 locale whose own order differs from the C order, so the order printed can only come from the
  # sweep's sort. Some platforms' UTF-8 locales (macOS's) collate in byte order, so skip when none differs.
  loc=
  for l in $(locale -a 2>/dev/null | grep -E '^[a-z][a-z]_[A-Z][A-Z]\.(utf8|UTF-8)$'); do
    locale_order=$(LC_ALL=$l bash -c 'for d in .tasks/[aB]*/; do d=${d%/}; printf "%s " "${d##*/}"; done')
    [ "$locale_order" = "B-up a-low a-z ab " ] || { loc=$l; break; }
  done
  [ -n "$loc" ] || skip "no installed UTF-8 locale sorts these slugs other than in C order"
  run --separate-stderr env LC_ALL="$loc" "$BIN/quorum-state" sweep
  [ "$status" -eq 0 ]
  [ "$output" = "B-up a-low a-z ab" ]
  [ -z "$stderr" ]
}

@test "sweep: writes each slug as soon as its task is marked" {
  merged_task alpha READY yes
  merged_task zeta READY yes
  "$BIN/quorum-state" --task zeta set pr https://github.com/o/r/pull/3
  # A gh that copies the sweep's stdout so far the first time it runs: when zeta, the later task, is checked.
  mkdir -p "$BATS_TEST_TMPDIR/gh"
  printf '#!/bin/sh\n[ -e "$SNAP" ] || cp "$SNAP_SRC" "$SNAP"\n%s\n' \
    'case "$*" in *headRefOid*) echo "MERGED main $GH_HEAD" ;; *) echo MERGED ;; esac' > "$BATS_TEST_TMPDIR/gh/gh"
  chmod +x "$BATS_TEST_TMPDIR/gh/gh"
  out=$BATS_TEST_TMPDIR/out; snap=$BATS_TEST_TMPDIR/snap
  env PATH="$BATS_TEST_TMPDIR/gh:$PATH" SNAP_SRC="$out" SNAP="$snap" GH_HEAD="$(git rev-parse feat/zeta)" \
    "$BIN/quorum-state" sweep > "$out"
  [ "$(cat "$snap")" = alpha ]
  [ "$(cat "$out")" = "alpha zeta" ]
}

@test "sweep: a task in its own worktree, from the main tree and from inside a worktree" {
  "$BIN/quorum-state" --task wt init MEDIUM BUILDING
  "$BIN/quorum-state" --task wt set base_sha "$(git rev-parse main)"
  run --separate-stderr "$BIN/quorum-branch" start wt --worktree
  [ "$status" -eq 0 ]
  wtp=${lines[1]}
  git -C "$wtp" -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m wt
  task_proof wt "$(git -C "$wtp" rev-parse HEAD)"
  "$BIN/quorum-state" --task wt set status AWAITING-HUMAN
  git -c user.name=t -c user.email=t@example.com merge -q --no-ff -m "Merge feat/wt" feat/wt
  "$BIN/quorum-active-task" --clear
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 0 ]; [ "$output" = wt ]; [ -z "$stderr" ]
  [ "$("$BIN/quorum-state" --task wt get status)" = MERGED ]
  # A task with an rd.md, merged later, swept from inside wt's worktree: it is judged from the main tree.
  merged_task late AWAITING-HUMAN yes
  printf '# T\n\n## Requirements\n1. One.\n' > .tasks/late/rd.md
  printf '\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | a |\n' \
    >> .tasks/late/proof-final.md
  run --separate-stderr bash -c 'cd "$1" && "$2/quorum-state" sweep' _ "$wtp" "$BIN"
  [ "$status" -eq 0 ]; [ "$output" = late ]; [ -z "$stderr" ]
  [ "$("$BIN/quorum-state" --task late get status)" = MERGED ]
}

@test "sweep: no default branch known: exit 3 and nothing marked; nothing to check: exit 0" {
  merged_task solo BUILDING yes
  git branch -m main trunk
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  # Its proof is of feat/solo's tip, so set status would refuse it at HEAD: the status line is written directly.
  sed -i.bak "s/^status: .*/status: AWAITING-HUMAN/" .tasks/solo/state.md; rm -f .tasks/solo/state.md.bak
  before=$(cksum < .tasks/solo/state.md)
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 3 ]
  [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "no default branch is known"; out_has "no task was marked"
  [ "$(cksum < .tasks/solo/state.md)" = "$before" ]
}

@test "sweep: a default --strict failure other than 3 is exit 1 with one line and nothing marked" {
  merged_task alpha READY yes
  q=$BATS_TEST_TMPDIR/q
  mkdir -p "$q"
  cp -R "$REPO_ROOT/bin" "$REPO_ROOT/libexec" "$q/"
  printf '#!/bin/sh\nexit 2\n' > "$q/bin/quorum-branch"
  chmod +x "$q/bin/quorum-branch"
  before=$(cksum < .tasks/alpha/state.md)
  run --separate-stderr "$q/bin/quorum-state" sweep
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "default --strict failed (exit 2)"; out_has "no task was marked"
  [ "$(cksum < .tasks/alpha/state.md)" = "$before" ]
}

@test "sweep: no .tasks folder, and a link whose worktree is gone, exit 0 with no output" {
  rm -rf .tasks
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  [ ! -e .tasks ]
  "$BIN/quorum-state" --task wt init MEDIUM BUILDING
  run --separate-stderr "$BIN/quorum-branch" start wt --worktree
  [ "$status" -eq 0 ]
  wtp=${lines[1]}
  sed -i.bak "s/^status: .*/status: READY/" .tasks/wt/state.md; rm -f .tasks/wt/state.md.bak
  rm -rf "$wtp"
  git worktree prune
  [ ! -f .tasks/wt/state.md ]
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
}

@test "sweep: a status that can't be read: the rest are marked, one stderr line names it, exit 1" {
  # Part 1: a READY folder whose name isn't a slug, between two merged tasks; a BUILDING one is skipped silently.
  merged_task alpha READY yes
  merged_task zzz-late READY yes
  mkdir -p '.tasks/zz@bad' '.tasks/zz@busy'
  printf -- '---\nstatus: READY\n---\n' > '.tasks/zz@bad/state.md'
  printf -- '---\nstatus: BUILDING\n---\n' > '.tasks/zz@busy/state.md'
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 1 ]
  [ "$output" = "alpha zzz-late" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "zz@bad"
  [[ "$stderr" != *"zz@busy"* ]]
  [ "$("$BIN/quorum-state" --task alpha get status)" = MERGED ]
  [ "$("$BIN/quorum-state" --task zzz-late get status)" = MERGED ]

  # Part 2: nothing left to check but the bad folder: default --strict is not asked.
  rm -rf .tasks/alpha .tasks/zzz-late '.tasks/zz@busy' .tasks/demo
  git branch -m main trunk
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 1 ]
  [ -z "$output" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  output=$stderr; out_has "zz@bad"
  [[ "$stderr" != *"default branch"* ]]
  git branch -m trunk main

  # Part 2b: a folder whose name isn't a slug, with another status, is skipped silently.
  rm -rf '.tasks/zz@bad'
  mkdir -p '.tasks/zz@busy'
  printf -- '---\nstatus: BUILDING\n---\n' > '.tasks/zz@busy/state.md'
  run --separate-stderr "$BIN/quorum-state" sweep
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  rm -rf '.tasks/zz@busy'

  # Part 3: a newline in a folder's name still gives one stderr line (NTFS refuses such a name).
  nlname=".tasks/nl"$'\n'"x"
  if mkdir "$nlname" 2>/dev/null; then
    printf -- '---\nstatus: READY\n---\n' > "$nlname/state.md"
    run --separate-stderr "$BIN/quorum-state" sweep
    [ "$status" -eq 1 ]
    [ -z "$output" ]
    [ "${#stderr_lines[@]}" -eq 1 ]
    output=$stderr; out_has "nl?x"
    rm -rf "$nlname"
  fi

  # Part 4: a state.md that can't be read, between two merged tasks (not as root, who reads any file).
  mkdir -p .tasks/zz-bad
  printf -- '---\nstatus: READY\n---\n' > .tasks/zz-bad/state.md
  if deny_read .tasks/zz-bad/state.md; then
    merged_task zz-a READY yes
    merged_task zz-c READY yes
    run --separate-stderr "$BIN/quorum-state" sweep
    allow_read .tasks/zz-bad/state.md
    [ "$status" -eq 1 ]
    [ "$output" = "zz-a zz-c" ]
    [ "${#stderr_lines[@]}" -eq 1 ]
    output=$stderr; out_has "zz-bad"
  fi
  allow_read .tasks/zz-bad/state.md
}
@test "get on an unknown key notes it on stderr and exits 0 and a known empty key stays silent" {
  "$BIN/quorum-state" --task demo init MEDIUM
  run --separate-stderr "$BIN/quorum-state" get plan_round
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ "$stderr" = "quorum-state: unknown key: plan_round" ]
  # A known scalar that init writes as null, one init never writes, and a list key: all silent.
  run --separate-stderr "$BIN/quorum-state" get pr
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  run --separate-stderr "$BIN/quorum-state" get worktree
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  run --separate-stderr "$BIN/quorum-state" get built_steps
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
}

@test "fields reads several keys at once, as get reads each" {
  "$BIN/quorum-state" --task demo init MEDIUM
  "$BIN/quorum-state" push unlocked 'ci/a b.yml'
  "$BIN/quorum-state" push unlocked Makefile
  tab=$(printf '\t')
  # A null scalar prints nothing, a list prints one line per item, an unknown key is noted and skipped.
  run --separate-stderr "$BIN/quorum-state" fields status base_sha unlocked plan_round round
  [ "$status" -eq 0 ]
  [ "$output" = "status${tab}BUILDING
unlocked${tab}ci/a b.yml
unlocked${tab}Makefile
round${tab}0" ]
  [ "$stderr" = "quorum-state: unknown key: plan_round" ]
  "$BIN/quorum-state" set base_sha abc123
  run "$BIN/quorum-state" fields base_sha
  [ "$output" = "base_sha${tab}abc123" ]
  [ "$output" = "base_sha${tab}$("$BIN/quorum-state" get base_sha)" ]
  # No state file is an error, as it is for get; no key is a usage error.
  run "$BIN/quorum-state" --task nothing fields status; [ "$status" -eq 1 ]
  run "$BIN/quorum-state" fields;                        [ "$status" -eq 1 ]
}

# ---------------------------------------------------------------- index
@test "index: refuses an argument, --task and --root with one line, exit 1" {
  "$BIN/quorum-state" --task demo init MEDIUM
  for args in "index now" "--task demo index" "--task demo --root . index" "--root . index"; do
    # shellcheck disable=SC2086 # the words are split on purpose
    run --separate-stderr "$BIN/quorum-state" $args
    [ "$status" -eq 1 ]
    [ -z "$output" ]
    [ "${#stderr_lines[@]}" -eq 1 ]
  done
  run --separate-stderr "$BIN/quorum-state" index now
  output=$stderr; out_has "index takes no arguments"
  run --separate-stderr "$BIN/quorum-state" --task demo index
  output=$stderr; out_has "index takes no --task or --root"
  run "$BIN/quorum-state"
  [ "$status" -eq 1 ]
  out_has "busy, sweep, index, waiting)"
}

@test "index: one line per task, in slug order, with - for an unset or null key and quoted values read as get reads them" {
  "$BIN/quorum-state" --task demo init MEDIUM
  "$BIN/quorum-state" --task meter init HIGH PLANNING
  "$BIN/quorum-state" --task meter set map billing
  "$BIN/quorum-state" --task meter set map_task 3
  "$BIN/quorum-state" --task review-x init LOW REVIEWING
  "$BIN/quorum-state" --task review-x set kind review
  # A hand-written file: a quoted map, a null map_task, and a key with a comment after it.
  mkdir -p .tasks/alpha
  printf -- '---\nmap: "billing"\nmap_task: null\nstatus: MERGED # done\n---\n' > .tasks/alpha/state.md
  "$BIN/quorum-active-task" --clear
  run --separate-stderr "$BIN/quorum-state" index
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ "$output" = "$(printf 'alpha\t-\tbilling\t-\tMERGED\ndemo\t-\t-\t-\tBUILDING\nmeter\t-\tbilling\t3\tPLANNING\nreview-x\treview\t-\t-\tREVIEWING')" ]
  # Each value is what get prints for it.
  [ "$("$BIN/quorum-state" --task meter get map_task)" = 3 ]
  [ "$("$BIN/quorum-state" --task alpha get status)" = MERGED ]
}

@test "index: leaves out a folder that isn't a slug or has no readable state.md, and prints nothing with no task" {
  run --separate-stderr "$BIN/quorum-state" index
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
  "$BIN/quorum-state" --task demo init MEDIUM
  mkdir -p .tasks/map-billing .tasks/_hidden .tasks/empty
  printf -- '---\nstatus: READY\n---\n' > .tasks/_hidden/state.md
  run --separate-stderr "$BIN/quorum-state" index
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'demo\t-\t-\t-\tBUILDING')" ]
  [ -z "$stderr" ]
  # No .tasks/ at all: nothing, exit 0.
  rm -rf .tasks
  run --separate-stderr "$BIN/quorum-state" index
  [ "$status" -eq 0 ]; [ -z "$output" ]; [ -z "$stderr" ]
}

@test "index: reads the main working tree's tasks from a subfolder and a task's worktree through its link" {
  ln_links || skip "ln -s makes no links here"
  "$BIN/quorum-state" --task demo init MEDIUM
  git worktree add -q "$WORK/.claude/worktrees/wt" -b feat/wt
  mkdir -p "$WORK/.claude/worktrees/wt/.tasks/wt"
  printf -- '---\nmap: billing\nmap_task: 2\nstatus: BUILDING\n---\n' > "$WORK/.claude/worktrees/wt/.tasks/wt/state.md"
  ln -s "$WORK/.claude/worktrees/wt/.tasks/wt" .tasks/wt
  mkdir -p sub
  expected=$(printf 'demo\t-\t-\t-\tBUILDING\nwt\t-\tbilling\t2\tBUILDING')
  run --separate-stderr bash -c 'cd sub && "$0" index' "$BIN/quorum-state"
  [ "$status" -eq 0 ]; [ "$output" = "$expected" ]; [ -z "$stderr" ]
  # From inside the worktree, it still answers for the main working tree.
  run --separate-stderr bash -c 'cd "$1" && "$0" index' "$BIN/quorum-state" "$WORK/.claude/worktrees/wt"
  [ "$status" -eq 0 ]; [ "$output" = "$expected" ]; [ -z "$stderr" ]
}

@test "index: slug order is the C order even when the locale sorts the slugs another way" {
  for s in ab a-z a-low B-up; do mkdir -p ".tasks/$s"; printf -- '---\nstatus: READY\n---\n' > ".tasks/$s/state.md"; done
  rm -rf .tasks/demo
  loc=
  for l in $(locale -a 2>/dev/null | grep -E '^[a-z][a-z]_[A-Z][A-Z]\.(utf8|UTF-8)$'); do
    locale_order=$(LC_ALL=$l bash -c 'for d in .tasks/[aB]*/; do d=${d%/}; printf "%s " "${d##*/}"; done')
    [ "$locale_order" = "B-up a-low a-z ab " ] || { loc=$l; break; }
  done
  [ -n "$loc" ] || skip "no installed UTF-8 locale sorts these slugs other than in C order"
  run --separate-stderr env LC_ALL="$loc" "$BIN/quorum-state" index
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f1 | tr '\n' ' ')" = "B-up a-low a-z ab " ]
}

@test "small_visible takes true or false, and clear empties it" {
  "$BIN/quorum-state" --task demo init LOW BUILDING
  "$BIN/quorum-state" --task demo set small_visible true
  [ "$("$BIN/quorum-state" --task demo get small_visible)" = true ]
  run "$BIN/quorum-state" --task demo set small_visible yes; [ "$status" -ne 0 ]
  "$BIN/quorum-state" --task demo clear small_visible
  [ -z "$("$BIN/quorum-state" --task demo get small_visible)" ]
}

# ---- wait, resume and waiting

@test "wait saves the question and its time, resume clears both, and neither can be set by hand" {
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  "$BIN/quorum-state" --task demo wait plan 'Approve the plan: "two steps"?'
  [ "$("$BIN/quorum-state" --task demo get waiting_on)" = 'plan: Approve the plan: "two steps"?' ]
  [[ "$("$BIN/quorum-state" --task demo get waiting_since)" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]
  grep -q "$(printf 'waiting\tplan\tApprove the plan')" .tasks/demo/record.tsv
  run "$BIN/quorum-state" --task demo set waiting_on 'plan: x'; [ "$status" -eq 1 ]
  "$BIN/quorum-state" --task demo resume
  [ -z "$("$BIN/quorum-state" --task demo get waiting_on)" ]
  [ -z "$("$BIN/quorum-state" --task demo get waiting_since)" ]
  "$BIN/quorum-state" --task demo resume
  [ "$(grep -c "$(printf 'resumed\tplan')" .tasks/demo/record.tsv)" -eq 1 ]
}

@test "wait: an unknown kind, no question, or a merged task is refused" {
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  run "$BIN/quorum-state" --task demo wait lunch 'Now?'; [ "$status" -eq 1 ]; [[ "$output" == *"unknown kind of question: lunch"* ]]
  run "$BIN/quorum-state" --task demo wait plan '';      [ "$status" -eq 1 ]
  run "$BIN/quorum-state" --task demo wait plan;         [ "$status" -eq 1 ]
  sed -i.bak 's/^status: .*/status: MERGED/' .tasks/demo/state.md
  run "$BIN/quorum-state" --task demo wait end 'Merge?'; [ "$status" -eq 1 ]
}

@test "wait: the same kind again keeps the first time, and a new status ends the wait" {
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  "$BIN/quorum-state" --task demo wait plan 'Approve it?'
  sed -i.bak 's/^waiting_since: .*/waiting_since: "2026-01-02 03:04"/' .tasks/demo/state.md
  "$BIN/quorum-state" --task demo wait plan 'Approve the new one?'
  [ "$("$BIN/quorum-state" --task demo get waiting_since)" = '2026-01-02 03:04' ]
  "$BIN/quorum-state" --task demo set status PLANNING
  [ -n "$("$BIN/quorum-state" --task demo get waiting_on)" ]
  "$BIN/quorum-state" --task demo set status BUILDING
  [ -z "$("$BIN/quorum-state" --task demo get waiting_on)" ]
}

@test "waiting: every task that waits, the oldest first, and nothing else" {
  run "$BIN/quorum-state" waiting; [ "$status" -eq 0 ]; [ -z "$output" ]
  st() { mkdir -p ".tasks/$1"; printf -- '---\nslug: %s\n%b---\n' "$1" "$2" > ".tasks/$1/state.md"; }
  st new 'status: PLANNING\nwaiting_on: "plan: Approve it?"\nwaiting_since: "2026-03-02 10:00"\n'
  st old 'status: SPECCING\nwaiting_on: "spec: Which: A or B?"\nwaiting_since: "2026-03-01 10:00"\n'
  st done 'status: AWAITING-HUMAN\n'; touch -t 202602011200 .tasks/done/state.md
  st stuck 'status: HALTED\n';        touch -t 202602021200 .tasks/stuck/state.md
  st busy 'status: BUILDING\n'
  st over 'status: MERGED\nwaiting_on: "end: x"\n'
  st review-1 'kind: review\nstatus: REVIEWED\nwaiting_on: "end: x"\n'
  run "$BIN/quorum-state" waiting
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f1-4 | tr '\t' ' ')" = "done review 2026-02-01 12:00 AWAITING-HUMAN
stuck halt 2026-02-02 12:00 HALTED
old spec 2026-03-01 10:00 SPECCING
new plan 2026-03-02 10:00 PLANNING" ]
  [ "$(printf '%s\n' "$output" | sed -n 3p | cut -f5)" = "Which: A or B?" ]
  run "$BIN/quorum-state" --task old waiting; [ "$status" -eq 1 ]
  run "$BIN/quorum-state" waiting extra;      [ "$status" -eq 1 ]
}

@test "took keeps each choice once, in order, and choices lists them" {
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  run "$BIN/quorum-state" --task demo choices
  [ "$status" -eq 0 ] && [ -z "$output" ]
  "$BIN/quorum-state" --task demo took 'A\n | "b"?' 'one' 'why	tab'
  "$BIN/quorum-state" --task demo took 'Second?' 'x'
  "$BIN/quorum-state" --task demo took 'A\n | "b"?' 'two'
  run "$BIN/quorum-state" --task demo choices
  [ "$output" = '- **Second?** x
- **A\n | "b"?** two' ]
  run "$BIN/quorum-state" --task demo took 'Only a question'
  [ "$status" -ne 0 ]
  run "$BIN/quorum-state" --task demo took ' ' 'x'
  [ "$status" -ne 0 ]
  [ "$(awk -F '\t' '$2 == "choice" { print $3 "|" $4 "|" $5 }' .tasks/*/record.tsv | sed -n 1p)" = 'A\n | "b"?|one|why tab' ]
}
