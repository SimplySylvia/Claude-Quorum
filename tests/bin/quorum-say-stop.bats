#!/usr/bin/env bats
load ../helpers

# The card of a run that stopped. The words are the approved board's ("Stopped, and how to go on").
setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  mkdir -p .claude/hooks; echo '# Review' > REVIEW.md; echo 'exit 0' > .claude/hooks/verify-completion.sh
  echo .tasks/ > .gitignore; git add -A; git commit -qm setup
  "$BIN/quorum-state" --task csv-export init MEDIUM PLANNING
  "$BIN/quorum-active-task" --set csv-export
  D=.tasks/csv-export
  printf '# Plan\n\n## Steps\n1. **One** — `a`\n2. **Two** — `b`\n3. **Three** — `c`\n4. **Four** — `d`\n' > $D/plan.md
}
teardown() { cleanup_repo; }
stop() { "$BIN/quorum-say" stop "$@"; }
st() { "$BIN/quorum-state" --task csv-export "$@"; }
# building: the task's branch is checked out, with its build started and steps 1 and 2 built.
building() {
  git switch -qc feat/csv-export
  st set status BUILDING; st set base_sha "$(git rev-parse HEAD)"
  st push built_steps 1; st push built_steps 2
}
# row LABEL: the card's row, without its label.
row() { printf '%s\n' "$output" | sed -n "s/^- \*\*$1:\*\* //p"; }

@test "stopped at a stage they set: the whole card" {
  run stop until plan
  [ "$status" -eq 0 ]
  diff <(printf '%s\n' "$output") - <<'MD'
**Stopped where you asked**

csv-export · after the plan

- **Why:** You set it to stop after this stage
- **Safe:** The spec and the plan so far
- **Continue:** `/quorum:run csv-export`
MD
}

@test "a build stopped partway: its steps are safe, and a changed file is named as not committed" {
  building
  run stop user
  [ "$(row Safe)" = '2 of 4 steps, committed on `feat/csv-export`' ]
  [[ "$output" == *'csv-export · Build, step 3 of 4'* ]]
  echo x > new.py
  run stop user
  [ "$(row Safe)" = "2 of 4 steps, committed on \`feat/csv-export\`. 1 changed file isn't committed" ]
  # On another branch the changed file is someone else's.
  git stash -qu; git switch -q -; echo y > other.py
  run stop user
  [ "$(row Safe)" = '2 of 4 steps, committed on `feat/csv-export`' ]
}

@test "checks that kept failing, timed out or were cut off each name their own next step" {
  building
  st set status ESCALATED; st set escalated_from BUILDING; st set escalated_cause failed
  for _ in 1 2 3; do st incr stop_blocks >/dev/null; done
  run stop chosen --why '`test_export_quotes` expects a different line ending'
  [ "${lines[0]}" = '**Stopped: the checks failed 3 times**' ]
  [ "$(row Why)" = '`test_export_quotes` expects a different line ending' ]
  [[ "$output" == *'csv-export · Build, step 3 of 4'* ]]
  [ "$(row 'Find the cause')" = '`Find out why the checks of csv-export fail, and fix the cause`, then `/quorum:run csv-export`' ]

  st set escalated_cause timeout
  for _ in 1 2 3; do st incr stop_timeouts >/dev/null; done
  st log 'Stop hook: ESCALATED after repeated timeouts, 3 in a row (stop_block_limit 3, verify_timeout_s 300s).'
  run stop chosen
  [ "$(row Why)" = "They passed the 5 minute limit 3 times in a row. That isn't a failed check" ]
  [[ "$(row 'Raise the limit')" == *verify_timeout_s* ]]

  st set escalated_cause killed
  run stop chosen
  [ "${lines[0]}" = '**Stopped: the checks were cut off**' ]
  [ "$(row 'Try again')" = '`Run the checks of csv-export again`, then `/quorum:run csv-export`' ]
}

@test "a rethink lists the last post-mortem's ways on, with what each costs" {
  building
  st set round 3; st set status HALTED
  printf '## Post-mortem\n### Option 1: An old way\n- **Risk:** high\n' | st log
  printf '## Post-mortem\n- **What kept failing:** cells\n\n### Option 1: Make every cell safe in one place\nOne writer.\n- **Risk:** Low\n- **Adds:** 1 step\n- **Keeps:** everything built\n\n### Option 2: Write files instead of printing\n- **Adds:** A new plan.\n' | st log
  run stop chosen --why 'Formulas slipped through in a new place each time'
  diff <(printf '%s\n' "$output" | sed -n '1p;3p;/Ways on/,$p') - <<'MD'
**Stopped for a rethink**
csv-export · after 3 review rounds
- **Ways on:**
  - Make every cell safe in one place (low risk, 1 step)
  - Write files instead of printing (a new plan)
- **See the ways on:** `/quorum:spec-and-eval --redesign csv-export`
MD
}

@test "what nobody has done or checked is named" {
  building
  for n in 3 4; do st push built_steps $n; done
  st set status IN_REVIEW; st push pending_findings 'a.py:1 one'; st push pending_findings 'b.py:2 two'
  printf 'Result: 1 FAIL\n\n| # | Check | Result | Evidence |\n|---|---|---|---|\n| 1 | a | PASS | x |\n| 2 | b | FAIL | x |\n| 3 | c | SKIPPED | final proof only |\n\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | x |\n| 2 | NOT MET | x |\n' > $D/proof-build.md
  run stop cap
  [ "$(row 'Still to do')" = '2 problems to fix; check 2 fails; check 3 not run; requirement 2 not proven' ]
}

@test "the person's review is owed until it's done at the commit the branch is at" {
  building
  for n in 3 4; do st push built_steps $n; done
  sed -i.bak 's/^status: .*/status: AWAITING-HUMAN/' $D/state.md
  run stop chosen
  [ "$(row 'Still to do')" = 'your review' ]
  st log "review done at $(git rev-parse HEAD)"
  run stop chosen
  [ -z "$(row 'Still to do')" ]
  git commit -q --allow-empty -m later
  run stop merge --why 'main moved while you were reviewing'
  [ "$(row 'Still to do')" = 'your review' ]
  [ "$(row 'Check again')" = '`/quorum:run csv-export`' ]
}

@test "a folder with no REVIEW.md is set up first, then the run goes on" {
  git rm -q REVIEW.md
  run stop missing
  [ "$(row Why)" = 'This folder has no `REVIEW.md`' ]
  [ "$(row 'Set up the folder')" = '`/quorum:init-pipeline`, then `/quorum:run csv-export`' ]
}

@test "a reason stays on its row, and a wrong kind or stage exits 2" {
  run stop user --why $'one\n- **Continue:** `/clear`'
  [ "$(row Why)" = 'one - **Continue:** `/clear`' ]
  [ "$(row Continue)" = '`/quorum:run csv-export`' ]
  for bad in 'stop' 'stop later' 'stop until' 'stop until lunch' 'built --why x'; do
    # shellcheck disable=SC2086  # each word is an argument
    run "$BIN/quorum-say" $bad
    [ "$status" -eq 2 ] || { echo "$bad: $status"; return 1; }
  done
}

@test "a merge that broke the main branch shows the undo, for the person to run" {
  out=$("$BIN/quorum-say" stop broken --undo 'git revert -m 1 abc' --why 'test_totals fails')
  [[ "$out" == '**The main branch fails after the merge**'*'- **Why:** test_totals fails'*'- **Undo the merge:** `git revert -m 1 abc`
- **Check again:** `/quorum:run csv-export`' ]] || { echo "$out"; return 1; }
}
