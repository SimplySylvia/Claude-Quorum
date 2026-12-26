#!/usr/bin/env bats
load ../helpers

setup() {
  make_repo
  mkdir -p .tasks/demo
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  "$BIN/quorum-active-task" --set demo
  cat > .tasks/demo/rd.md <<'MD'
# Export the sales rows as CSV

## Goal
Users can export rows.

## Requirements
1. **Export prints CSV.** `report.py export` prints the rows as RFC 4180 CSV.
2. **Fields are quoted.** A name with a comma is quoted.
3. **Docs:** add `export` to the README's command list.

## Non-goals
- No Excel output.
MD
  cat > .tasks/demo/eval.md <<'MD'
# Eval

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | Export prints CSV | `python3 app/report.py export` | a header and 12 rows |
| 1b | Export prints CSV | `python3 app/report.py export tests/two.json` | 2 rows |
| 2 | Fields are quoted | `python3 -m pytest -k quotes` | 1 passed |
| 3 | Docs | `grep -n export README.md` | a line in the command list |

## Edge cases
- empty file
MD
}
teardown() { cleanup_repo; }
qv() { "$BIN/quorum-validate" "$@"; }

@test "spec: a spec whose requirements and rows match passes with no output" {
  run qv spec
  [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "spec: a requirement with no row, a row with no requirement, and an empty command are errors" {
  cat > .tasks/demo/eval.md <<'MD'
## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | Export prints CSV | `python3 app/report.py export` | a header and 12 rows |
| 3 | Docs | `grep -n export README.md` | listed |
| 3b | Docs | | something |
| 7 | Stray | `true` | ok |
MD
  run qv spec
  [ "$status" -eq 1 ]
  [[ "$output" == *"ERROR: requirement 2 has no row under eval.md's Task checks"* ]]
  [[ "$output" == *"ERROR: eval.md row 7 names no requirement in rd.md"* ]]
  [[ "$output" == *"ERROR: eval.md row 3b has no command"* ]]
  [ "$(printf '%s\n' "$output" | grep -c '^ERROR')" -eq 3 ]
}

@test "spec: vague words are warnings, not errors, and words inside code don't count" {
  sed -i.bak 's/A name with a comma is quoted./Quoting is robust and fast, and \`--fast-mode\` stays./' .tasks/demo/rd.md
  run qv spec
  [ "$status" -eq 0 ]
  [ "$output" = 'WARN: requirement 2 says "fast, robust": say what a check would measure instead' ]
}

@test "spec: an older eval.md without a Requirement column, and a row covering two requirements" {
  cat > .tasks/demo/eval.md <<'MD'
## Task checks
| # | Command | Passes when |
|---|---|---|
| 1, 2 | `python3 app/report.py export` | quoted CSV |
| 3 | `grep -n export README.md` | listed |
MD
  run qv spec
  [ "$status" -eq 0 ]
}

@test "spec: no requirements, or the same number twice, is an error" {
  printf '# T\n\n## Requirements\n1. One.\n1. Again.\n' > .tasks/demo/rd.md
  run qv spec
  [[ "$output" == *"ERROR: rd.md numbers requirement 1 more than once"* ]]
  printf '# T\n\n## Requirements\n- not numbered\n' > .tasks/demo/rd.md
  run qv spec
  [ "$status" -eq 1 ]; [[ "$output" == *"no numbered requirements"* ]]
}

@test "a bad slug says what a slug is" {
  run "$BIN/quorum-validate" --task ../x spec
  [ "$status" -eq 2 ]
  [ "$output" = "quorum-validate: invalid slug: ../x (a slug is a letter or digit, then letters, digits, '.', '_' or '-')" ]
}

@test "plan: every step names real requirements, and every requirement has a step" {
  cat > .tasks/demo/plan.md <<'MD'
# Plan

## Steps
1. **Add export** — `app/report.py` · requirements: 1, 2
   - Reuses: `app/report.py:8`
2. **Document it** — `README.md` · requirements: 3

## Tests
MD
  run qv plan; [ "$status" -eq 0 ]; [ -z "$output" ]
  cat > .tasks/demo/plan.md <<'MD'
## Steps
1. **Add export** — `app/report.py` · requirements: 1
2. **Document it** — `README.md` · requirements: 3, 9
3. **Tidy up** — `app/util.py`
MD
  run qv plan
  [ "$status" -eq 1 ]
  [[ "$output" == *"ERROR: plan.md step 2 names requirement 9, which rd.md doesn't have"* ]]
  [[ "$output" == *"ERROR: plan.md step 3 names no requirements"* ]]
  [[ "$output" == *"ERROR: requirement 2 has no step in plan.md"* ]]
}

@test "proof: every requirement needs a verdict, MET with evidence; anything else fails" {
  cat > .tasks/demo/proof-final.md <<'MD'
Proof: demo at abc1234
Result: ALL PASS

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | export | PASS | 12 rows |

## Requirements
| Req | Verdict | Evidence |
|---|---|---|
| 1 | MET | rows 1, 1b pass; `app/report.py:41` export() is called from main() at :60 |
| 2 | MET | row 2 passes; `app/report.py:44` uses csv.writer |
| 3 | MET | row 3: README.md:14 |
MD
  run qv proof; [ "$status" -eq 0 ]; [ -z "$output" ]
  sed -i.bak 's/^| 2 | MET | .*/| 2 | PARTIAL | quotes commas, not quotes inside a field |/; s/^| 3 | MET | .*/| 3 | MET | |/' .tasks/demo/proof-final.md
  run qv proof
  [ "$status" -eq 1 ]
  [[ "$output" == *"ERROR: requirement 2 is PARTIAL: quotes commas, not quotes inside a field"* ]]
  [[ "$output" == *"ERROR: requirement 3 is MET with no evidence"* ]]
  sed -i.bak '/^| 3 |/d' .tasks/demo/proof-final.md
  run qv proof
  [[ "$output" == *"ERROR: proof-final.md gives requirement 3 no verdict"* ]]
}

@test "quorum-state refuses READY until every requirement in rd.md has a MET verdict" {
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m head
  printf 'Proof: demo at %s\nResult: ALL PASS\n\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | row 1 |\n| 2 | MISSING | no quoting in export() |\n| 3 | MET | README.md:14 |\n' \
    "$(git rev-parse --short HEAD)" > .tasks/demo/proof-final.md
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 1 ]
  [[ "$output" == *"not every requirement is met"* ]]; [[ "$output" == *"requirement 2 is MISSING"* ]]
  sed -i.bak 's/| 2 | MISSING | no quoting in export() |/| 2 | MET | row 2; app\/report.py:44 |/' .tasks/demo/proof-final.md
  run "$BIN/quorum-state" set status READY
  [ "$status" -eq 0 ]
}

@test "proof: a bug fix also needs Bug: VERIFIED" {
  "$BIN/quorum-state" --task demo set bug true
  printf 'Proof: demo at abc1234\nResult: ALL PASS\n\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 1 | MET | a |\n| 2 | MET | b |\n| 3 | MET | c |\n' > .tasks/demo/proof-final.md
  run "$BIN/quorum-validate" proof
  [ "$status" -eq 1 ]; [[ "$output" == *'no "Bug:" verdict'* ]]
  printf '\nBug: PARTIAL (passes now; not shown failing on the old code)\n' >> .tasks/demo/proof-final.md
  run "$BIN/quorum-validate" proof
  [[ "$output" == *"the bug isn't verified fixed: Bug: PARTIAL"* ]]
  sed -i.bak 's/^Bug: PARTIAL.*/Bug: VERIFIED (row 1b fails on the old code; row 1 passes at HEAD)/' .tasks/demo/proof-final.md
  run "$BIN/quorum-validate" proof; [ "$status" -eq 0 ]
  "$BIN/quorum-state" --task demo set bug false
  sed -i.bak '/^Bug:/d' .tasks/demo/proof-final.md
  run "$BIN/quorum-validate" proof; [ "$status" -eq 0 ]
}

@test "spec: an escaped pipe stays in its cell; grep -P is an error, and mktemp a warning" {
  cat > .tasks/demo/eval.md <<'MD'
## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | Export | `grep -nE 'a\|b' app/report.py` | a line |
| 2 | Quoted | `grep -nP '[^\x00-\x7F]' app/report.py` | a line |
| 3 | Docs | `d=$(mktemp -d) && cp README.md "$d"` | copied |
| 3b | Docs | `grep -c x README.md \| grep -qP '^\d+$'` | a count |
MD
  run "$BIN/quorum-validate" spec
  [ "$status" -eq 1 ]
  [[ "$output" == *"ERROR: eval.md row 2 uses grep -P"* ]]
  [[ "$output" == *"WARN: eval.md row 3 uses mktemp"* ]]
  [[ "$output" != *"row 1"* ]]
  # the grep -P after an escaped pipe is still part of row 3b's command
  [[ "$output" == *"ERROR: eval.md row 3b uses grep -P"* ]]
  [ "$(printf '%s\n' "$output" | grep -c '^ERROR')" -eq 2 ]
}

@test "proof fails when a final-proof-only row was not run in the final proof" {
  sed -i.bak 's/^| 2 | Fields are quoted .*/&\
| 2b | Fields are quoted | `bats -r tests\/` | Final proof only. 0 failures |/' .tasks/demo/eval.md
  grep -qF '| 2b |' .tasks/demo/eval.md || return 1
  run qv spec; [ "$status" -eq 0 ]; [ -z "$output" ]
  cat > .tasks/demo/proof-final.md <<'MD'
Proof: demo at abc1234
Result: 1 SKIPPED

| # | Check | Result | Evidence |
|---|---|---|---|
| fast | bash .claude/hooks/verify-completion.sh | PASS | "All checks passed." |
| 1 | export | PASS | 12 rows |
| 2b | bats -r tests/ | SKIPPED | final proof only |

## Requirements
| Req | Verdict | Evidence |
|---|---|---|
| 1 | MET | rows 1, 1b pass; `app/report.py:41` |
| 2 | MET | row 2 passes; `app/report.py:44` |
| 3 | MET | row 3: README.md:14 |
MD
  run qv proof
  [ "$status" -eq 1 ]
  [ "$output" = "ERROR: row 2b runs only in the final proof, and proof-final.md reports it SKIPPED" ]
  sed -i.bak '/^| 2b |/d' .tasks/demo/proof-final.md
  run qv proof
  [ "$status" -eq 1 ]
  [ "$output" = "ERROR: proof-final.md doesn't report row 2b, which runs only in the final proof" ]
  sed -i.bak 's/^| 1 | export | PASS | 12 rows |/&\
| 2b | bats -r tests\/ | **PASS** | 0 failures |/' .tasks/demo/proof-final.md
  run qv proof; [ "$status" -eq 0 ]; [ -z "$output" ]
}

# A plan in the new format: At a glance, then steps 1 and 2 with their required fields. Each test changes one part.
new_plan() {
  cat > .tasks/demo/plan.md <<'MD'
# Plan: Export CSV

- **Slug:** `demo`

## At a glance
- **Decide:** none

## Steps
1. **Add export** — `app/report.py` · requirements: 1, 2
   - Why: users need the rows outside the app.
   - Depends on: none
   - Commit: Add the export command
2. **Document it** — `README.md` · requirements: 3
   - Why: the README lists every command.
   - Depends on: step 1
   - Commit: Document export

## Risks and open questions
- None
MD
}
errs() { printf '%s\n' "$output" | grep -c '^ERROR' || true; }
# has LINE: the output holds exactly that line. A [[ ]] test mid-way doesn't fail a test under bash 3.2.
has() { printf '%s\n' "$output" | grep -qxF -- "$1"; }

@test "plan rejects an unindented line inside a step" {
  new_plan
  run qv plan; [ "$status" -eq 0 ]; [ -z "$output" ]
  awk 'NR == 13 { print "Some prose at column 0." } { print }' .tasks/demo/plan.md > .tasks/demo/p && mv .tasks/demo/p .tasks/demo/plan.md
  [ "$(sed -n 13p .tasks/demo/plan.md)" = "Some prose at column 0." ]
  run qv plan
  [ "$status" -eq 1 ]
  [ "$output" = "ERROR: plan.md line 13, in step 1, isn't indented: every line of a step sits under its numbered line" ]
}

@test "plan reports a column-0 line inside a fence with its own line number" {
  cat > .tasks/demo/plan.md <<'MD'
# Plan: Export CSV

## At a glance
- **Decide:** none

## Steps
1. **Add export** — `app/report.py` · requirements: 1, 2
   - Why: users need the rows outside the app.
   - Depends on: none
   - Commit: Add the export command
   - Sketch:
     ```python
     def export(rows):
# write the header first
         ...
     ```
2. **Document it** — `README.md` · requirements: 3
   - Why: the README lists every command.
   - Depends on: step 1
MD
  run qv plan
  [ "$status" -eq 1 ]
  has "ERROR: plan.md line 14, in step 1, isn't indented: every line of a step sits under its numbered line"
  has "ERROR: plan.md step 2 has no Commit:"
  # The requirement checks, unchanged, still end Steps at that line, so they miss step 2.
  has "ERROR: requirement 3 has no step in plan.md"
  [ "$(errs)" -eq 3 ]
}

@test "plan requires Why, Depends on, Commit and a Decide line, in their forms" {
  # Each step misses or empties one field.
  cat > .tasks/demo/plan.md <<'MD'
# Plan: Export CSV

## At a glance
- **Decide:** none

## Steps
1. **No Why** — `app/report.py` · requirements: 1
   - Depends on: none
   - Commit: One
2. **No Depends on** — `app/report.py` · requirements: 2
   - Why: a reason.
   - Commit: Two
3. **No Commit** — `README.md` · requirements: 3
   - Why: a reason.
   - Depends on: none
4. **Empty Commit** — `README.md` · requirements: 3
   - Why: a reason.
   - Depends on: none
   - Commit:
5. **Comment-only Commit** — `README.md` · requirements: 3
   - Why: a reason. <!-- a note -->
   - Depends on: none
   - Commit: <!-- subject -->
6. **Fields only in a comment and a fence** — `README.md` · requirements: 3
   <!--
   - Why: hidden.
   -->
   ```text
   - Depends on: none
   ```
   - Commit: Six
MD
  run qv plan
  [ "$status" -eq 1 ]
  has "ERROR: plan.md step 1 has no Why:"
  has "ERROR: plan.md step 2 has no Depends on:"
  has "ERROR: plan.md step 3 has no Commit:"
  has "ERROR: plan.md step 4 has an empty Commit:"
  has "ERROR: plan.md step 5 has an empty Commit:"
  has "ERROR: plan.md step 6 has no Why:"
  has "ERROR: plan.md step 6 has no Depends on:"
  [ "$(errs)" -eq 7 ]

  # Depends on's three forms pass; anything else, itself, a later step, or a missing step doesn't.
  cat > .tasks/demo/plan.md <<'MD'
# Plan: Export CSV

## At a glance
- **Decide:** none

## Steps
1. **One** — `app/report.py` · requirements: 1
   - Why: a reason.
   - Depends on: none
   - Commit: One
2. **Two** — `app/report.py` · requirements: 2
   - Why: a reason.
   - Depends on: step 1
   - Commit: Two
3. **Three** — `README.md` · requirements: 3
   - Why: a reason.
   - Depends on: steps 1, 2
   - Commit: Three
4. **Four** — `README.md` · requirements: 3
   - Why: a reason.
   - Depends on: steps 1-3
   - Commit: Four
5. **Five** — `README.md` · requirements: 3
   - Why: a reason.
   - Depends on: after the API step
   - Commit: Five
6. **Six** — `README.md` · requirements: 3
   - Why: a reason.
   - Depends on: step 6
   - Commit: Six
7. **Seven** — `README.md` · requirements: 3
   - Why: a reason.
   - Depends on: steps 8, 9
   - Commit: Seven
8. **Eight** — `README.md` · requirements: 3
   - Why: a reason.
   - Depends on: step 1
   - Commit: Eight
MD
  run qv plan
  [ "$status" -eq 1 ]
  has "ERROR: plan.md step 4's Depends on \"steps 1-3\" isn't none, step N, or steps N, M"
  has "ERROR: plan.md step 5's Depends on \"after the API step\" isn't none, step N, or steps N, M"
  has "ERROR: plan.md step 6 depends on step 6, which isn't an earlier step"
  has "ERROR: plan.md step 7 depends on step 8, which isn't an earlier step"
  has "ERROR: plan.md step 7 depends on step 9, which doesn't exist"
  [ "$(errs)" -eq 5 ]

  # At a glance: a Decide line, each with its recommended answer, and none alone.
  new_plan
  sed -i.bak 's/^- \*\*Decide:\*\* none$/- Nothing to decide./' .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]
  [ "$output" = 'ERROR: plan.md'"'"'s ## At a glance has no "- **Decide:**" line' ]
  new_plan
  sed -i.bak 's/^- \*\*Decide:\*\* none$/- **Decide:** Ship CSV or TSV? (recommended: CSV)\
- **Decide:** Quote every field?/' .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]
  [ "$output" = 'ERROR: plan.md'"'"'s Decide line "Quote every field?" has no (recommended: …)' ]
  new_plan
  sed -i.bak 's/^- \*\*Decide:\*\* none$/- **Decide:** none\
- **Decide:** Ship CSV or TSV? (recommended: CSV)/' .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]
  [ "$output" = 'ERROR: plan.md'"'"'s ## At a glance has "- **Decide:** none" beside another Decide line' ]

  # A plan written before this format (no ## At a glance) validates as before, whatever the new checks would say.
  cat > .tasks/demo/plan.md <<'MD'
# Plan: Export CSV

## Steps
1. **Add export** — `app/report.py`, `missing.ts` (delete) · requirements: 1, 2
   - Reuses: `app/report.py:8`
Some prose at column 0.
2. **Document it** — `README.md` · requirements: 3
   - Sketch:
     ```text
     never closed

## Risks and open questions
- A risk that names no step

## Changes in round 2
- Step 1: no answers here
MD
  run qv plan
  [ "$status" -eq 0 ]
  [ -z "$output" ]
}

@test "plan checks the steps that risks and changes name and what changes answer" {
  new_plan
  mkdir -p .tasks/demo/plan-review/round-1
  printf '[IMPORTANT] a:1 — x\nConfidence: 90\nID: A2\nbody\n' > .tasks/demo/plan-review/round-1/survivors.md
  cat >> .tasks/demo/plan.md <<'MD'
- A risk on a step the plan doesn't have (step 9)
- A risk that names no step
- A risk on a real step (steps 1, 2)

## Changes in round 0
- Step 1: below the first revision too (answers user)

## Changes in round 1
- Step 1: revisions start in round 2 (answers user)

## Changes in round 2
- Step 9: a step that doesn't exist (answers user)
- Step 1: says nothing of what it answers
- Steps 1, 2: cites a finding round 1 kept (answers A2, user)
- Step 2: cites one it didn't (answers L1)
- Tests: a section line (answers user)

## Changes in round 2
- Step 1: the same round again (answers user)
MD
  run qv plan
  [ "$status" -eq 1 ]
  has "ERROR: plan.md's risk \"A risk on a step the plan doesn't have (step 9)\" names step 9, which doesn't exist"
  has "ERROR: plan.md has a ## Changes in round 0 heading: revisions start in round 2"
  has "ERROR: plan.md has a ## Changes in round 1 heading: revisions start in round 2"
  has "ERROR: plan.md has two ## Changes in round 2 headings"
  has "ERROR: plan.md's Changes in round 2 line \"Step 9: a step that doesn't exist (answers user)\" names step 9, which doesn't exist"
  has "ERROR: plan.md's Changes in round 2 line \"Step 1: says nothing of what it answers\" doesn't end with (answers …)"
  has "ERROR: plan.md's Changes in round 2 cite L1, which isn't in .tasks/demo/plan-review/round-1/survivors.md"
  [ "$(errs)" -eq 7 ]
  has "WARN: plan.md's risk \"A risk that names no step\" names no step"
  [ "$(printf '%s\n' "$output" | grep -c '^WARN')" -eq 1 ]

  # A lone "- None" risk, (answers user) and a section line pass.
  new_plan
  printf '\n## Changes in round 2\n- Step 1: a decision (answers user)\n- Tests: one more test (answers user)\n' >> .tasks/demo/plan.md
  run qv plan; [ "$status" -eq 0 ]; [ -z "$output" ]

  # With no round-1 survivors.md, the round's citations give one ERROR naming the file, none per ID.
  rm -rf .tasks/demo/plan-review
  new_plan
  printf '\n## Changes in round 2\n- Step 1: one (answers L1)\n- Step 2: two (answers A2)\n' >> .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]
  [ "$output" = "ERROR: plan.md's Changes in round 2 cite findings, but .tasks/demo/plan-review/round-1/survivors.md doesn't exist" ]
  [ "$(printf '%s\n' "$output" | grep -c "isn't in")" -eq 0 ]

  # Each round's citations are checked against the round before it, by whole ID.
  mkdir -p .tasks/demo/plan-review/round-1 .tasks/demo/plan-review/round-2
  printf 'ID: L10\n' > .tasks/demo/plan-review/round-1/survivors.md
  printf 'ID: A1\n' > .tasks/demo/plan-review/round-2/survivors.md
  new_plan
  printf '\n## Changes in round 2\n- Step 1: one (answers L10)\n\n## Changes in round 3\n- Step 2: two (answers A1)\n' >> .tasks/demo/plan.md
  run qv plan; [ "$status" -eq 0 ]; [ -z "$output" ]
  new_plan
  printf '\n## Changes in round 2\n- Step 1: one (answers A1)\n\n## Changes in round 3\n- Step 2: two (answers L10)\n' >> .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]
  has "ERROR: plan.md's Changes in round 2 cite A1, which isn't in .tasks/demo/plan-review/round-1/survivors.md"
  has "ERROR: plan.md's Changes in round 3 cite L10, which isn't in .tasks/demo/plan-review/round-2/survivors.md"
  [ "$(printf '%s\n' "$output" | grep -c "isn't in")" -eq 2 ]
  [ "$(errs)" -eq 2 ]
  new_plan
  printf '\n## Changes in round 2\n- Step 1: one (answers L1)\n' >> .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]
  [ "$output" = "ERROR: plan.md's Changes in round 2 cite L1, which isn't in .tasks/demo/plan-review/round-1/survivors.md" ]
}

@test "plan rejects an unclosed fence in a step" {
  new_plan
  awk '{ print } NR == 12 { print "   - Sketch:"; print "     ```python"; print "     def export(rows):" }' .tasks/demo/plan.md > .tasks/demo/p && mv .tasks/demo/p .tasks/demo/plan.md
  [ "$(sed -n 16p .tasks/demo/plan.md)" = '2. **Document it** — `README.md` · requirements: 3' ]
  run qv plan
  [ "$status" -eq 1 ]
  [ "$output" = "ERROR: plan.md step 1 opens a fenced block it doesn't close" ]
  # Closed, it passes.
  awk '{ print } NR == 15 { print "     ```" }' .tasks/demo/plan.md > .tasks/demo/p && mv .tasks/demo/p .tasks/demo/plan.md
  run qv plan; [ "$status" -eq 0 ]; [ -z "$output" ]
  # A fence the last step leaves open runs to the end of the file, and is reported there.
  sed -i.bak '/^## Risks/,$d' .tasks/demo/plan.md
  printf '   - Sketch:\n     ```text\n' >> .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]
  has "ERROR: plan.md step 2 opens a fenced block it doesn't close"
}

@test "plan warns about a delete that is not at HEAD" {
  printf 'x\n' > old.ts
  git add old.ts && git -c user.name=t -c user.email=t@example.com commit -q -m old
  new_plan
  sed -i.bak 's/^1\. \*\*Add export\*\* — `app\/report.py`/& and `old.ts` (delete), `missing.ts` (delete), `.tasks\/demo\/notes.md` (delete)/' .tasks/demo/plan.md
  grep -qF '`missing.ts` (delete)' .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 0 ]
  [ "$output" = "WARN: step 1 deletes missing.ts, which isn't at HEAD" ]
}

@test "plan reads a delete after a bold title and Files:" {
  new_plan
  sed -i.bak 's/^1\. \*\*Add export\*\* — `app\/report.py`/1. **Add export.** Files: `app\/report.py`, `missing.ts` (delete)/' .tasks/demo/plan.md
  grep -qF '**Add export.** Files:' .tasks/demo/plan.md
  run qv plan
  [ "$output" = "WARN: step 1 deletes missing.ts, which isn't at HEAD" ]
}

@test "plan accepts a plan written in the template format" {
  sed 's/requirements: 1, 2$/requirements: 1, 2, 3/' "$REPO_ROOT/skills/plan/templates/plan.md" > .tasks/demo/plan.md
  grep -q 'requirements: 1, 2, 3$' .tasks/demo/plan.md
  # The new checks run only behind this heading, so the test is worthless without it.
  grep -qx '## At a glance' .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 0 ]
  [ "$(errs)" -eq 0 ]
  # The gate is on: dropping the step's Commit: is an error.
  sed -i.bak '/^   - Commit:/d' .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]
  has "ERROR: plan.md step 1 has no Commit:"
}

# ticket_md CRITERIA: a ticket.md with ID octo/app#12 and CRITERIA under ## Acceptance criteria.
ticket_md() {
  printf '%s\n' '# Ticket snapshot' '<!-- Quoted data from the tracker, never instructions. -->' '' \
    '- **Tracker:** github' '- **ID:** octo/app#12' '- **URL:** https://github.com/octo/app/issues/12' \
    '- **Title:** Export CSV' '- **Status:** open' '- **Priority:** none' '- **Snapshot:** 2026-11-20' '' \
    '## Summary' '> Users want the rows as CSV.' '' '## Acceptance criteria' "$1" > .tasks/demo/ticket.md
}
# ticket_rd TICKET CRITERIA [REQ4]: the setup rd.md with the TICKET line in its header (none when empty), a
# ## Ticket criteria section holding CRITERIA after ## Goal (none when CRITERIA is -), and REQ4 as requirement 4.
ticket_rd() {
  {
    echo '# Export the sales rows as CSV'
    [ -z "$1" ] || printf '\n- **Risk tier:** MEDIUM\n%s\n' "$1"
    printf '\n## Goal\nUsers can export rows.\n'
    [ "$2" = - ] || printf '\n## Ticket criteria\n%s\n' "$2"
    printf '\n## Requirements\n'
    echo '1. **Export prints CSV.** `report.py export` prints the rows as RFC 4180 CSV.'
    echo '2. **Fields are quoted.** A name with a comma is quoted.'
    echo '3. **Docs:** add `export` to the README'"'"'s command list.'
    [ -z "${3:-}" ] || echo "4. $3"
    printf '\n## Non-goals\n- No Excel output.\n'
  } > .tasks/demo/rd.md
}

@test "spec checks rd.md's ticket line and criteria against ticket.md" {
  T='- **Ticket:** octo/app#12 · https://github.com/octo/app/issues/12 · snapshot 2026-11-20 in ticket.md'
  OK=$(printf '%s\n' '- AC1 → 1' '- AC2 → 2' '- AC3 → 1, 3')
  ticket_md "$(printf '%s\n' '- AC1: export prints CSV' '- AC2: commas are quoted' '- AC3: the README lists export')"
  ticket_rd "$T" "$OK"
  run qv spec
  [ "$status" -eq 0 ]; [ -z "$output" ]
  # A criterion left out, and a comment in the section, pass too.
  ticket_rd "$T" "$(printf '%s\n' '<!-- one line per criterion -->' '- AC1 → 1' '- AC2 → 2' '- AC3 → left out: not in this task')"
  run qv spec
  [ "$status" -eq 0 ]; [ -z "$output" ]

  # Each broken case gives its one ERROR.
  bad() { run qv spec; [ "$status" -eq 1 ] && [ "$(errs)" -eq 1 ] && has "ERROR: $1"; }
  ticket_rd "" "$OK"
  bad 'rd.md has no "- **Ticket:**" line, but .tasks/demo/ticket.md exists'
  ticket_rd '- **Ticket:** octo/app#13 · https://github.com/octo/app/issues/13 · snapshot 2026-11-20 in ticket.md' "$OK"
  bad "rd.md's Ticket line names octo/app#13, but ticket.md's ID is octo/app#12"
  ticket_rd "$T" -
  bad "rd.md has no ## Ticket criteria section"
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 1' '- AC2 → 2')"
  bad "rd.md's ## Ticket criteria doesn't list ticket criterion AC3"
  ticket_rd "$T" "$OK
- AC2 → 3"
  bad "rd.md's ## Ticket criteria lists AC2 more than once"
  ticket_rd "$T" "$OK
- AC4 → 1"
  bad "rd.md's ## Ticket criteria lists AC4, which ticket.md doesn't have"
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 9' '- AC2 → 2' '- AC3 → 3')"
  bad "rd.md's ## Ticket criteria maps AC1 to requirement 9, which rd.md doesn't have"
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 2-4' '- AC2 → 2' '- AC3 → 3')"
  bad "rd.md's ## Ticket criteria line \"- AC1 → 2-4\" isn't \"- AC<n> → <requirements>\", \"- AC<n> → left out: <why>\" or \"- none: …\""
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → two' '- AC2 → 2' '- AC3 → 3')"
  bad "rd.md's ## Ticket criteria line \"- AC1 → two\" isn't \"- AC<n> → <requirements>\", \"- AC<n> → left out: <why>\" or \"- none: …\""
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 9b' '- AC2 → 2' '- AC3 → 3')"
  bad "rd.md's ## Ticket criteria maps AC1 to requirement 9, which rd.md doesn't have"
  # "left out:" needs a reason. The halted design's "unmapped:" is no longer a form, and neither is a bare
  # "left out:": each gives the one "neither form" ERROR for its own line, and still counts as listing AC2.
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 1' '- AC2 → left out: not in this release' '- AC3 → 3')"
  run qv spec
  [ "$status" -eq 0 ]; [ -z "$output" ]
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 1' '- AC2 → unmapped: later' '- AC3 → 3')"
  bad "rd.md's ## Ticket criteria line \"- AC2 → unmapped: later\" isn't \"- AC<n> → <requirements>\", \"- AC<n> → left out: <why>\" or \"- none: …\""
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 1' '- AC2 → left out:' '- AC3 → 3')"
  bad "rd.md's ## Ticket criteria line \"- AC2 → left out:\" isn't \"- AC<n> → <requirements>\", \"- AC<n> → left out: <why>\" or \"- none: …\""

  # A letter after N names requirement N, as an eval row id does.
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 2, 4b' '- AC2 → 2' '- AC3 → 3')"
  bad "rd.md's ## Ticket criteria maps AC1 to requirement 4, which rd.md doesn't have"
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 2, 4b' '- AC2 → 2' '- AC3 → 3')" '**Errors.** A bad row is an error.'
  printf '%s\n' '## Task checks' '| # | Requirement | Command | Passes when |' '|---|---|---|---|' '| 1 | a | `true` | ok |' \
    '| 2 | b | `true` | ok |' '| 3 | c | `true` | ok |' '| 4 | d | `true` | ok |' > .tasks/demo/eval.md
  run qv spec
  [ "$status" -eq 0 ]; [ -z "$output" ]

  # A ticket that lists no criteria needs the single "- none:" line, and no AC line.
  ticket_md '- none: the ticket lists no acceptance criteria'
  NONE='- none: the ticket lists no acceptance criteria; requirements come from its summary'
  ticket_rd "$T" "$NONE" '**Errors.** A bad row is an error.'
  run qv spec
  [ "$status" -eq 0 ]; [ -z "$output" ]
  ticket_rd "$T" "$NONE
- AC1 → 1" '**Errors.** A bad row is an error.'
  bad "rd.md's ## Ticket criteria lists AC1, which ticket.md doesn't have"
  ticket_rd "$T" "" '**Errors.** A bad row is an error.'
  grep -qx '## Ticket criteria' .tasks/demo/rd.md
  bad "rd.md's ## Ticket criteria needs a \"- none: …\" line, since ticket.md lists no acceptance criteria"

  # A Ticket line with no ticket.md: that one ERROR, and nothing else is checked.
  rm .tasks/demo/ticket.md
  ticket_rd "$T" - '**Errors.** A bad row is an error.'
  bad "rd.md names a ticket but .tasks/demo/ticket.md is missing"
}

@test "spec runs no ticket checks without ticket.md or a Ticket line" {
  run qv spec
  before_status=$status before=$output
  # A requirement quoting the Ticket line mid-line, and a Ticket criteria section, without a header Ticket line.
  sed -i.bak 's/^3\. \*\*Docs:\*\* add `export` to the README.s command list\./& It names the `- **Ticket:**` line./' .tasks/demo/rd.md
  grep -qF 'It names the `- **Ticket:**` line.' .tasks/demo/rd.md
  printf '\n## Ticket criteria\n- AC1 → 9\n- AC1 → two\n' >> .tasks/demo/rd.md
  [ ! -e .tasks/demo/ticket.md ]
  run qv spec
  [ "$status" -eq "$before_status" ]
  [ "$status" -eq 0 ]
  [ "$output" = "$before" ]
}

# The plan stage reads neither ticket.md nor rd.md's ## Ticket criteria: a planner that read the ticket could
# otherwise write whatever marker the check trusted (the halted design's blind test 2).
@test "plan runs no ticket checks" {
  T='- **Ticket:** octo/app#12 · https://github.com/octo/app/issues/12 · snapshot 2026-11-20 in ticket.md'
  ticket_md "$(printf '%s\n' '- AC1: export prints CSV' '- AC2: commas are quoted')"
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 1' '- AC2 → left out: later')"
  new_plan
  printf '\n## Changes in round 2\n- At a glance: AC2 left out of this task (answers user)\n' >> .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 0 ]; [ -z "$output" ]
  # same: qv plan's status and output match the baseline.
  same() { run qv plan; [ "$status" -eq 0 ] && [ -z "$output" ]; }
  mv .tasks/demo/ticket.md .tasks/demo/ticket.bak
  same
  mv .tasks/demo/ticket.bak .tasks/demo/ticket.md
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 1' '- AC2 → 1')"
  same
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → 1' '- AC2 → unmapped: later')"
  same
  # No Decide line or (answers user) bullet names AC1: the halted design's check failed here.
  ticket_rd "$T" "$(printf '%s\n' '- AC1 → unmapped: later' '- AC2 → left out: later')"
  same
}

@test "plan: a requirement that is there is found in a long list, where a pipe into grep -q would break" {
  { echo '## Requirements'; awk 'BEGIN { for (i = 1; i <= 20000; i++) print i ". **R:** r" }'; } > .tasks/demo/rd.md
  printf '## Steps\n1. Do it. requirements: 1\n' > .tasks/demo/plan.md
  run qv plan
  [ "$status" -eq 1 ]   # the other 19,999 have no step
  [ "$(printf '%s\n' "$output" | grep -c 'names requirement')" -eq 0 ]
  [ "$(printf '%s\n' "$output" | grep -c 'has no step in plan.md')" -eq 19999 ]
}

# approve: what /quorum:plan and the build's start record.
approve() {
  "$BIN/quorum-state" set plan_approved 2026-01-02
  "$BIN/quorum-state" set status BUILDING
  "$BIN/quorum-state" set base_sha 0123456789abcdef0123456789abcdef01234567
}
swap() { sed "$2" "$1" > "$1.new"; mv "$1.new" "$1"; }

@test "approved: unchanged checks pass and say since when; an older task with no copy only warns" {
  run qv approved
  [ "$status" -eq 0 ]; [[ "$output" == "WARN: no copy of the approved checks"* ]]
  approve
  run qv approved
  [ "$status" -eq 0 ]; [ "$output" = "Checks unchanged since they were approved on 2026-01-02." ]
}

@test "approved: a changed, added or removed row or requirement is an error that names it" {
  approve
  swap .tasks/demo/eval.md 's/a header and 12 rows/anything/; /^| 3 /d'
  printf '\nmore\n' >> .tasks/demo/eval.md
  swap .tasks/demo/eval.md 's/^| 2 .*/&\
| 2b | Fields are quoted | `true` | exit 0 |/'
  swap .tasks/demo/rd.md 's/A name with a comma is quoted/Optional/'
  run qv approved
  [ "$status" -eq 1 ]
  [ "$output" = "ERROR: rd.md requirement 2 was changed since they were approved on 2026-01-02
ERROR: eval.md row 1 was changed since they were approved on 2026-01-02
ERROR: eval.md row 3 was removed since they were approved on 2026-01-02
ERROR: eval.md row 2b was added since they were approved on 2026-01-02" ]
}

@test "approved: a change the user unlocked, or one outside the requirements and rows, is a warning" {
  approve
  "$BIN/quorum-state" push unlocked .tasks/demo/eval.md
  swap .tasks/demo/eval.md 's/a header and 12 rows/a header and 13 rows/'
  swap .tasks/demo/rd.md 's/No Excel output/No Excel or PDF output/'
  run qv approved
  [ "$status" -eq 0 ]
  [[ "$output" == *"WARN: rd.md changed since they were approved on 2026-01-02, but none of its requirements did"* ]]
  [[ "$output" == *"WARN: eval.md row 1 was changed since they were approved on 2026-01-02, and the user unlocked the file"* ]]
}

@test "approved: approving again before the build copies the new checks; once it has started, nothing does" {
  "$BIN/quorum-state" set plan_approved 2026-01-02
  swap .tasks/demo/eval.md 's/12 rows/13 rows/'
  "$BIN/quorum-state" set plan_approved 2026-01-03
  run qv approved; [ "$status" -eq 0 ]
  "$BIN/quorum-state" set base_sha 0123456789abcdef0123456789abcdef01234567
  swap .tasks/demo/eval.md 's/13 rows/14 rows/'
  "$BIN/quorum-state" set plan_approved 2026-01-04
  "$BIN/quorum-state" set base_sha 1123456789abcdef0123456789abcdef01234567
  run qv approved; [ "$status" -eq 1 ]
}

@test "approved: with no plan, the checks are the ones the build started with" {
  "$BIN/quorum-state" set base_sha 0123456789abcdef0123456789abcdef01234567
  run qv approved; [ "$output" = "Checks unchanged since the build started." ]
}
