#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() { cd "$BATS_TEST_TMPDIR"; }
check() { "$BIN/quorum-report-check" "$@"; }

KINDS="review review-live proof merged-base blind triage verify pr research facts plan build"
SEP=$(printf ' \302\267 ')

# passes KIND FILE: the check exits 0 and prints nothing.
passes() {
  run --separate-stderr check "$1" "$2"
  [ "$status" -eq 0 ] || { echo "$1 $2: rc=$status: $stderr"; return 1; }
  [ -z "$output$stderr" ] || { echo "$1 $2 printed: $output$stderr"; return 1; }
}

# fails KIND FILE WANT: the check exits 1 with one stderr line that names FILE and holds WANT.
fails() {
  run --separate-stderr check "$1" "$2"
  [ "$status" -eq 1 ] || { echo "$1 $2: rc=$status: $stderr"; return 1; }
  [ "$(printf '%s\n' "$stderr" | wc -l | tr -d ' ')" -eq 1 ] || { echo "$1 $2: not one line: $stderr"; return 1; }
  [[ "$stderr" == "quorum-report-check: $2: "*"$3"* ]] || { echo "$1 $2: wanted '$3' in: $stderr"; return 1; }
  [ -z "$output" ] || { echo "$1 $2 printed on stdout: $output"; return 1; }
}

# names_every_kind TEXT: TEXT names each kind as a whole word, bounded by the start or end of TEXT, white space or a
# comma, so review-live doesn't stand in for review, proof for pr, or builder for build.
names_every_kind() {
  local k
  for k in $KINDS; do
    [[ "$1" =~ (^|[[:space:],])"$k"($|[[:space:],]) ]] || { echo "kind $k missing from: $1"; return 1; }
  done
}

review_pass() {
  cat <<'MD'
Summary: 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[IMPORTANT] app/report.py:42 — Pattern Category: Unescaped CSV fields
Confidence: 90
Mechanism: a customer name with a comma splits into two columns.

[NIT] app/report.py:7 — a clearer name for the loop variable
Confidence: 40
MD
}

@test "no arguments: the reason, the usage line and every kind with its agents, on stderr, exit 2" {
  run --separate-stderr check
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [[ "$(printf '%s\n' "$stderr" | head -n 1)" == "quorum-report-check: "*"no arguments"* ]]
  [[ "$stderr" == *"usage: quorum-report-check KIND FILE"* ]]
  names_every_kind "$stderr"
  [[ "$stderr" == *"verifier-voter"* ]]
  [[ "$stderr" == *"friction-triager"* ]]
}

@test "an unknown kind, three arguments or an unknown option: a reason first, then a usage line naming every kind, exit 2" {
  printf 'Summary: 0 issues found. Ready to land.\n' > ok.md
  run --separate-stderr check nosuch ok.md
  [ "$status" -eq 2 ]
  [[ "$(printf '%s\n' "$stderr" | head -n 1)" == "quorum-report-check: unknown kind: nosuch" ]]
  usage=$(printf '%s\n' "$stderr" | sed -n 2p)
  [[ "$usage" == "usage: quorum-report-check KIND FILE"* ]]
  names_every_kind "$usage"

  run --separate-stderr check review ok.md extra
  [ "$status" -eq 2 ]
  [[ "$(printf '%s\n' "$stderr" | head -n 1)" == "quorum-report-check: expected KIND FILE, got 3 arguments" ]]
  names_every_kind "$(printf '%s\n' "$stderr" | sed -n 2p)"

  run --separate-stderr check review
  [ "$status" -eq 2 ]
  [[ "$stderr" == *"expected KIND FILE, got 1 argument"* ]]

  run --separate-stderr check --kind review ok.md
  [ "$status" -eq 2 ]
  [[ "$(printf '%s\n' "$stderr" | head -n 1)" == "quorum-report-check: unknown option: --kind" ]]
  names_every_kind "$(printf '%s\n' "$stderr" | sed -n 2p)"
}

@test "--help and -h print the usage and every kind on stdout, exit 0, even beside other arguments" {
  for h in --help -h; do
    run --separate-stderr check "$h"
    [ "$status" -eq 0 ]
    [ -z "$stderr" ]
    [[ "$output" == *"usage: quorum-report-check KIND FILE"* ]]
    names_every_kind "$output"
  done
  run --separate-stderr check review --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"usage: quorum-report-check KIND FILE"* ]]
}

@test "no file given, a missing file, an empty file and a whitespace-only file fail every kind" {
  : > empty.md
  printf '\n   \n\t\n' > blank.md
  for k in $KINDS; do
    run --separate-stderr check "$k" ""
    [ "$status" -eq 1 ]
    [ "$stderr" = "quorum-report-check: no file given" ]
    fails "$k" missing.md "no such file"
    fails "$k" empty.md "empty"
    fails "$k" blank.md "empty"
  done
}

@test "a bare hand-back fails every kind, whatever form its path takes, before the kind's own checks" {
  mkdir -p "dir with space" .tasks/x/review
  printf 'Summary: 0 issues found. Ready to land.%s.tasks/x/review/logic.md\n' "$SEP" > .tasks/x/review/logic.md
  printf 'Summary: 0 issues found. Ready to land.%s.tasks\\x\\review\\back.md\n' "$SEP" > back.md
  printf 'Result: REACHED%sdir with space/hand back.md\n' "$SEP" > "dir with space/hand back.md"
  printf 'Plan: 2 steps%s`.tasks/x/tick.md`\n' "$SEP" > tick.md
  printf 'Built: 1 commits, last abc1234; Not verified: nothing%s".tasks/x/quote.md"\n' "$SEP" > quote.md
  printf "Proof: x at abc1234%s'.tasks/x/single.md'\n" "$SEP" > single.md
  printf 'Checked: 2 claims%s.tasks/x/dot.md.\n' "$SEP" > dot.md
  printf '\nTriage: x, 0 friction items%s .tasks/x/padded.md  \n\n' "$SEP" > padded.md
  printf 'Result: REACHED%s.tasks/x/marked.md\n' "$SEP" > marked.md
  printf 'saved\n' > marked.md.from-reply
  for k in $KINDS; do
    for f in .tasks/x/review/logic.md back.md "dir with space/hand back.md" tick.md quote.md single.md dot.md \
      padded.md marked.md; do
      fails "$k" "$f" "a bare hand-back (status line${SEP}path), not a report"
    done
  done
}

@test "a one-line report whose path part names another file is not a bare hand-back" {
  printf 'Summary: 0 issues found. Ready to land.\n' > ok.md
  passes review ok.md
  printf 'Summary: 0 issues found. Ready to land.%s.tasks/x/other.md\n' "$SEP" > notmine.md
  passes review notmine.md
}

@test "eval 4b: a Summary: claiming a finding the file doesn't hold fails with both counts" {
  printf 'Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n' > s.md
  fails review s.md "the Summary: line says 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING but the file holds 0 IMPORTANT, 0 NIT, 0 PRE-EXISTING"
  printf 'Result: REACHED%s.tasks/x/blind/b.md\n' "$SEP" > b.md
  fails blind b.md "a bare hand-back"
}

@test "review: a report with findings passes; each broken condition fails naming it" {
  review_pass > pass.md
  passes review pass.md
  sed '1s/1 IMPORTANT/2 IMPORTANT/' pass.md > count.md
  fails review count.md "the Summary: line says 2 IMPORTANT, 1 NIT, 0 PRE-EXISTING but the file holds 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING"
  sed 's/ — Pattern Category: Unescaped CSV fields//' pass.md > malformed.md
  fails review malformed.md "a finding is malformed: missing Pattern Category"
  sed '1d' pass.md > nofirst.md
  fails review nofirst.md "the first line is not \"Summary:"
}

@test "review: a git note on line 2 passes; the note on line 1 fails" {
  { printf 'Summary: 0 issues found. Ready to land.\n'
    printf 'git failed (xcrun: error: invalid active developer path); I read the changed files directly.\n'; } > second.md
  passes review second.md
  { printf 'git failed (xcrun: error: invalid active developer path); I read the changed files directly.\n'
    printf 'Summary: 0 issues found. Ready to land.\n'; } > first.md
  fails review first.md "the first line is not \"Summary:"
}

@test "review: clean spec-review, decision-mode and docs-auditor reports pass" {
  printf 'Summary: 0 issues found. Ready to build.\n' > spec.md
  passes review spec.md
  printf 'Summary: 0 issues found. The decision holds.\n' > decision.md
  passes review decision.md
  cat > docs.md <<'MD'
Summary: 0 issues found. Ready to land.

## Needs a human
- The wiki page "Release process" links to the old command; it lives outside the repo.
MD
  passes review docs.md
}

@test "review-live: a live a11y report passes review-live but fails review's format check" {
  cat > live.md <<'MD'
Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] https://app.test/reports button.export — Pattern Category: Unlabelled control
Confidence: 85
Mechanism: 4.1.2 Name, Role, Value: the export button has no accessible name, so a screen reader says "button".

## Needs a human
- 1.3.1: whether the chip reads as one item (axe: incomplete).
MD
  passes review-live live.md
  fails review live.md "a finding is malformed: missing file:line"
  sed '1d' live.md > nofirst.md
  fails review-live nofirst.md "the first line is not \"Summary:"
  sed '1s/1 IMPORTANT/2 IMPORTANT/' live.md > count.md
  fails review-live count.md "the Summary: line says 2 IMPORTANT, 0 NIT, 0 PRE-EXISTING but the file holds 1 IMPORTANT"
}

@test "a .from-reply marker beside a passing report changes nothing; a path with spaces reads the same" {
  review_pass > saved.md
  printf 'saved from the reply\n' > saved.md.from-reply
  passes review saved.md
  mkdir -p "dir with space"
  review_pass > "dir with space/logic report.md"
  passes review "dir with space/logic report.md"
}

@test "CRLF line endings and a missing final newline read the same as a plain file" {
  review_pass | awk '{ printf "%s\r\n", $0 }' > crlf.md
  passes review crlf.md
  review_pass | awk 'NR > 1 { printf "\n" } { printf "%s", $0 }' > nofinal.md
  [ "$(tail -c 1 nofinal.md | od -An -c | tr -d ' ')" != '\n' ]
  passes review nofinal.md
  printf 'Plan: 1 step\r\n\r\n# Plan: Demo\r\n\r\n## Steps\r\n1. **Only** - a.md\r\n\r\n## Tests\r\n' > plancrlf.md
  passes plan plancrlf.md
  printf 'Plan: 1 step\n\n## Steps\n1. **Only** - a.md' > plannofinal.md
  passes plan plannofinal.md
}

@test "proof: a proof passes; each of its four lines missing fails naming it" {
  cat > pass.md <<'MD'
Proof: one-line-handbacks at 1a2b3c4
Result: ALL PASS

| # | Check | Result | Evidence |
|---|---|---|---|
| fast | bash .claude/hooks/verify-completion.sh | PASS | "All checks passed." |

Working tree unchanged: yes
MD
  passes proof pass.md
  sed '1d' pass.md > a.md;                fails proof a.md 'the first line is not "Proof: <slug> at <sha>"'
  grep -v '^Result:' pass.md > b.md;      fails proof b.md 'no "Result:" line'
  grep -v '^|' pass.md > c.md;            fails proof c.md 'no "|" table row'
  grep -v '^Working tree' pass.md > d.md; fails proof d.md 'no "Working tree unchanged:" line'
}

@test "merged-base: PASS, FAIL and NOT CHECKED pass; a bad first line or a second check line fails" {
  printf 'Merged-base check: PASS\n\nWorking tree unchanged: yes\n' > pass.md
  passes merged-base pass.md
  printf 'Merged-base check: FAIL\nOutput (last 30 lines):\nFAILED: lint\n\nWorking tree unchanged: yes\n' > fail.md
  passes merged-base fail.md
  printf 'Merged-base check: NOT CHECKED (setup failed: worktree add refused)\n\nWorking tree unchanged: yes\n' > nc.md
  passes merged-base nc.md
  printf 'Merged-base check: MAYBE\n\nWorking tree unchanged: yes\n' > bad.md
  fails merged-base bad.md 'the first line is not "Merged-base check: PASS, FAIL or NOT CHECKED (<reason>)"'
  printf 'Merged-base check: PASS\nMerged-base check: FAIL\n' > two.md
  fails merged-base two.md 'more than one "Merged-base check:" line'
  printf 'Working tree unchanged: yes\nMerged-base check: PASS\n' > late.md
  fails merged-base late.md 'the first line is not "Merged-base check:'
}

@test "blind: a blind report passes, with either result; each broken condition fails naming it" {
  cat > pass.md <<'MD'
Goal: export the March report as CSV
Result: REACHED

Blockers:
- none
Friction:
- FRICTION: the export button is below the fold
Steps:
1. Opened /reports.
MD
  passes blind pass.md
  sed '2s/.*/Result: NOT REACHED/' pass.md > not.md; passes blind not.md
  sed '1d' pass.md > a.md;                      fails blind a.md 'the first line is not "Goal:'
  sed '2s/.*/Result: MAYBE/' pass.md > b.md;    fails blind b.md 'no "Result: REACHED" or "Result: NOT REACHED" line'
  grep -v '^Blockers:' pass.md > c.md;          fails blind c.md 'no "Blockers:" line'
  grep -v '^Friction:' pass.md > d.md;          fails blind d.md 'no "Friction:" line'
  grep -v '^Steps:' pass.md > e.md;             fails blind e.md 'no "Steps:" line'
}

@test "triage: a triage passes; each broken condition fails naming it" {
  cat > pass.md <<'MD'
Triage: demo, 1 friction items

CAUSED:
- none
RELATED:
- 1. the export button is below the fold
DATA-GAP:
- none
UNRELATED:
- none
Follow-up drafts:
- none
MD
  passes triage pass.md
  sed '1d' pass.md > first.md; fails triage first.md 'the first line is not "Triage:'
  for line in CAUSED: RELATED: DATA-GAP: UNRELATED: 'Follow-up drafts:'; do
    grep -v "^$line" pass.md > gone.md
    fails triage gone.md "no \"$line\" line"
  done
}

@test "verify: a verification passes; a bad first line or no table header fails" {
  cat > pass.md <<'MD'
Checked: 2 claims

|Claim| Verdict | What the page says |
|---|---|---|
| 1 | SUPPORTED | "only quote those fields which contain special characters" |
MD
  passes verify pass.md
  sed '1s/.*/Checked: two claims/' pass.md > a.md; fails verify a.md 'the first line is not "Checked: <n> claims"'
  grep -v 'Verdict' pass.md > b.md;               fails verify b.md 'no "| Claim | Verdict |" table header'
}

@test "pr: a PR draft passes; each broken condition fails naming it" {
  cat > pass.md <<'MD'
Title: Keep filter choices when the page re-renders

Drop before merging:
none

---
The filter panel now keeps the user's choices across a re-render.
MD
  passes pr pass.md
  sed '1d' pass.md > a.md;                       fails pr a.md 'the first line is not "Title:'
  grep -v '^Drop before merging:' pass.md > b.md; fails pr b.md 'no "Drop before merging:" line'
  grep -v '^---$' pass.md > c.md;                 fails pr c.md 'no "---" line'
  sed '/^---$/q' pass.md > d.md;                  fails pr d.md 'no text after the "---" line'
  # The description credits no tool and links nothing private, in the forms Claude Code writes them.
  for l in '🤖 Generated with [Claude Code](https://claude.com/claude-code)' \
      '_Generated by [Claude Code](https://claude.ai/code)_' 'Co-Authored-By: Claude <noreply@anthropic.com>'; do
    { cat pass.md; printf '\n%s\n' "$l"; } > e.md;  fails pr e.md 'an attribution line in the description'
  done
  { cat pass.md; echo 'From https://claude.ai/code/session_01ABC.'; } > f.md
  fails pr f.md 'a private Claude link in the description: https://claude.ai/code/session_01ABC'
  # Text about such a line isn't one, and neither is a commit listed for dropping.
  { sed 's/^Drop before merging:.*/&\n- abc1234 Co-Authored-By: test/' pass.md; echo 'Drops `Co-Authored-By:` lines; see https://claude.ai/docs.'; } > g.md
  passes pr g.md
}

@test "research: a report-mode reply passes; each broken condition fails naming it" {
  cat > pass.md <<'MD'
Research: recommends B (reuse quorum-findings)

Question: how should the helper count findings?

Options:
A. Parse the tags again.
B. Call quorum-findings count.

Recommendation: B — it already parses the format.

Sources (checked 2026-12-09):
- bin/quorum-findings:73
MD
  passes research pass.md
  sed '1s/.*/Research: B/' pass.md > first.md; fails research first.md 'the first line is not "Research: recommends'
  for line in Question: Options: Recommendation: Sources; do
    grep -v "^$line" pass.md > gone.md
    fails research gone.md "no \"$line\" line"
  done
}

@test "facts: a facts-mode reply passes; each broken condition fails naming it" {
  cat > pass.md <<'MD'
Facts: 2 facts, 1 unknowns

Question: where do the reports go?

What the code does today:
- Each agent Writes its Report file.
- The hook saves the reply when it doesn't.

Unknown:
- Whether the hook runs under load.
MD
  passes facts pass.md
  sed '1d' pass.md > first.md; fails facts first.md 'the first line is not "Facts:'
  for line in Question: 'What the code does today:'; do
    grep -v "^$line" pass.md > gone.md
    fails facts gone.md "no \"$line\" line"
  done
}

@test "plan: a plan whose first line counts its steps passes; a bad first line or a wrong count fails" {
  cat > pass.md <<'MD'
Plan: 2 steps

# Plan: Demo

## Steps
1. **First** — a.md
   - Reuses: nothing.
2. **Second** — b.md

## Tests
1. not a step
MD
  passes plan pass.md
  sed '1d' pass.md > a.md;                       fails plan a.md 'the first line is not "Plan: <n> steps"'
  sed '1s/.*/Plan: 3 steps/' pass.md > b.md;     fails plan b.md 'the first line says 3 steps but "## Steps" holds 2'
}

@test "build: a builder report passes; a bad first line or no Not verified part fails" {
  cat > pass.md <<'MD'
Built: 2 commits, last 1a2b3c4; Not verified: nothing

1. **Changes:** bin/quorum-report-check, new.
MD
  passes build pass.md
  printf 'Built: 0 commits; Not verified: the live run on the Mac\n\n1. **Changes:** none.\n' > none.md
  passes build none.md
  sed '1d' pass.md > a.md;                                  fails build a.md 'the first line is not "Built:'
  sed '1s/; Not verified: nothing//' pass.md > b.md;        fails build b.md 'the Built: line has no "; Not verified:" part'
}

@test "--help says what each kind's file needs and that kinds are lower case" {
  run --separate-stderr check --help
  [ "$status" -eq 0 ]
  for want in 'Summary: <i> IMPORTANT, <n> NIT, <p> PRE-EXISTING' 'Summary: 0 issues found.' \
    '[IMPORTANT] <file>:<line> — Pattern Category: <name>' '[NIT]' '[PRE-EXISTING]' 'Proof: <slug> at <sha>' \
    'Working tree unchanged:' 'NOT CHECKED (<reason>)' 'Result: NOT REACHED' 'Follow-up drafts:' \
    '| Claim | Verdict |' 'Drop before merging:' 'Research: recommends <option>' 'What the code does today:' \
    'Plan: <n> steps' '## Steps' '; Not verified:' 'lower case'; do
    [[ "$output" == *"$want"* ]] || { echo "--help lacks: $want"; return 1; }
  done
}

@test "a first-line failure quotes the line it found, or says it is blank" {
  printf 'Here is my review.\n\nSummary: 0 issues found.\n' > r.md
  fails review r.md 'it reads "Here is my review."'
  printf 'Goal reached\nResult: REACHED\n' > b.md
  fails blind b.md 'the first line is not "Goal: <the goal>": it reads "Goal reached"'
  printf '\nPlan: 1 step\n' > p.md
  fails plan p.md 'the first line is not "Plan: <n> steps": it is blank'
  printf 'Built: 1 commits, last abc1234\n' > n.md
  fails build n.md 'the Built: line has no "; Not verified:" part: it reads "Built: 1 commits, last abc1234"'
  long=$(printf 'x%.0s' $(seq 1 300))
  printf '%s\n' "$long" > l.md
  run --separate-stderr check proof l.md
  [ "$status" -eq 1 ]
  [[ "$stderr" == *'it reads "xxxx'*'..."' ]]
  [ "${#stderr}" -lt 300 ]
}

@test "a wrongly worded Summary: line says which part didn't match" {
  printf 'Summary: 1 IMPORTANT issue found.\n' > a.md
  fails review a.md 'where "<i> IMPORTANT, " should be, it has "1 IMPORTANT issue found."'
  printf 'Summary: 1 IMPORTANT, 0 NITs, 0 PRE-EXISTING\n' > b.md
  fails review b.md 'where "<n> NIT, " should be, it has "0 NITs, 0 PRE-EXISTING"'
  printf 'Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING. Ready.\n' > c.md
  fails review-live c.md 'after the PRE-EXISTING count it has ". Ready." (only a final "." may follow)'
  printf 'Summary: 0 issues found\n' > d.md
  fails review d.md 'no "." after "Summary: 0 issues found"'
  printf 'summary: 0 issues found.\n' > e.md
  fails review e.md 'it does not start with "Summary: "'
}

@test "a Summary: line that undercounts is corrected in the file, with a note, and the check passes" {
  review_pass > pass.md
  sed '1s/1 NIT/0 NIT/' pass.md > under.md
  run --separate-stderr check review under.md
  [ "$status" -eq 0 ]
  [ "$stderr" = "quorum-report-check: under.md: corrected the Summary: line from 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING to 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING" ]
  cmp pass.md under.md
  sed '1s/.*/Summary: 0 issues found. Ready to land./' pass.md > clean.md
  run --separate-stderr check review clean.md
  [ "$status" -eq 0 ]
  [[ "$stderr" == *"from 0 issues found to 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING" ]]
  [ "$(sed -n 1p clean.md)" = "Summary: 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING" ]
  [ "$(sed 1d clean.md)" = "$(sed 1d pass.md)" ]
  passes review clean.md
  sed '1s/1 IMPORTANT, 1 NIT/0 IMPORTANT, 2 NIT/' pass.md > mixed.md
  fails review mixed.md "the Summary: line says 0 IMPORTANT, 2 NIT, 0 PRE-EXISTING but the file holds 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING"
}

@test "a count mismatch says only [IMPORTANT], [NIT] and [PRE-EXISTING] lines count" {
  printf 'Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n\n- IMPORTANT: app.py:3 — the loop is off by one\n' > s.md
  fails review s.md 'but the file holds 0 IMPORTANT, 0 NIT, 0 PRE-EXISTING (only lines starting "[IMPORTANT]", "[NIT]" or "[PRE-EXISTING]" count)'
}

@test "an unknown kind suggests a near match and says kinds are lower case" {
  printf 'Summary: 0 issues found. Ready to land.\n' > ok.md
  run --separate-stderr check reveiw ok.md
  [ "$status" -eq 2 ]
  [ "$(printf '%s\n' "$stderr" | head -n 1)" = "quorum-report-check: unknown kind: reveiw (did you mean review?)" ]
  run --separate-stderr check REVIEW ok.md
  [ "$status" -eq 2 ]
  [ "$(printf '%s\n' "$stderr" | head -n 1)" = "quorum-report-check: unknown kind: REVIEW (did you mean review? kinds are lower case)" ]
  run --separate-stderr check plna ok.md
  [[ "$(printf '%s\n' "$stderr" | head -n 1)" == *"(did you mean plan?)" ]]
  run --separate-stderr check x ok.md
  [ "$(printf '%s\n' "$stderr" | head -n 1)" = "quorum-report-check: unknown kind: x" ]
  usage=$(printf '%s\n' "$stderr" | sed -n 2p)
  [[ "$usage" == *"lower case"* ]]
}

@test "the scratch copy goes beside the report, not in the system temp dir, and is removed" {
  mkdir -p r
  review_pass > r/ok.md
  TMPDIR="$BATS_TEST_TMPDIR/no-such-dir" run --separate-stderr check review r/ok.md
  [ "$status" -eq 0 ] || { echo "rc=$status: $stderr"; return 1; }
  [ "$(ls -A r)" = "ok.md" ]
  # A failing check removes it too.
  printf 'Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n' > r/bad.md
  TMPDIR="$BATS_TEST_TMPDIR/no-such-dir" run --separate-stderr check review r/bad.md
  [ "$status" -eq 1 ] || { echo "rc=$status: $stderr"; return 1; }
  [ "$(ls -A r | tr '\n' ' ')" = "bad.md ok.md " ]
}

@test "a leading UTF-8 byte-order mark reads the same as a plain file" {
  { printf '\357\273\277'; review_pass; } > bom.md
  passes review bom.md
  { printf '\357\273\277'; review_pass | awk '{ printf "%s\r\n", $0 }'; } > bomcrlf.md
  passes review bomcrlf.md
  printf '\357\273\277Built: 1 commits, last abc1234; Not verified: nothing\n' > bombuild.md
  passes build bombuild.md
  printf '\357\273\277Result: REACHED%s.tasks/x/bomback.md\n' "$SEP" > bomback.md
  fails blind bomback.md "a bare hand-back"
}

@test "--help names exit 2, for no arguments, a usage error or an unknown kind" {
  run --separate-stderr check --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"2 for no arguments, a usage error or an unknown kind"* ]] || { echo "$output"; return 1; }
}

@test "the Summary-part message uses --help's <i>, <n> and <p>" {
  printf 'Summary: 1 IMPORTANTS, 0 NIT, 0 PRE-EXISTING\n' > a.md
  fails review a.md 'where "<i> IMPORTANT, " should be'
  printf 'Summary: 1 IMPORTANT, 0 NITs, 0 PRE-EXISTING\n' > b.md
  fails review b.md 'where "<n> NIT, " should be'
  printf 'Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXIST\n' > c.md
  fails review c.md 'where "<p> PRE-EXISTING" should be'
}

@test "an empty kind says no kind was given, exit 2" {
  printf 'Summary: 0 issues found. Ready to land.\n' > ok.md
  run --separate-stderr check "" ok.md
  [ "$status" -eq 2 ]
  [ "$(printf '%s\n' "$stderr" | head -n 1)" = "quorum-report-check: no kind given" ]
  names_every_kind "$(printf '%s\n' "$stderr" | sed -n 2p)"
}

@test "no arguments also prints what each kind's file needs" {
  run --separate-stderr check
  [ "$status" -eq 2 ]
  for want in "What each kind's FILE needs" 'Summary: <i> IMPORTANT, <n> NIT, <p> PRE-EXISTING' \
    'Plan: <n> steps' '; Not verified:'; do
    [[ "$stderr" == *"$want"* ]] || { echo "no-argument output lacks: $want"; return 1; }
  done
}

@test "--help says a plain hyphen may stand in for the em dash, and such a finding passes" {
  run --separate-stderr check --help
  [[ "$output" == *'a plain "-" in place of the "—" passes too'* ]] || { echo "$output"; return 1; }
  review_pass | sed 's/42 — Pattern/42 - Pattern/' > hyphen.md
  grep -q '42 - Pattern' hyphen.md
  passes review hyphen.md
}

# Fails if a step could go on with the report of the builder's stop before last, which the stop hook sent back to work.
@test "--wait --since wants a stop stamp as new as the start, and prints the report's first line" {
  sleep() { :; }; export -f sleep
  mkdir -p .tasks/demo; f=.tasks/demo/build-report.md
  echo 'Built: 1 commits, last abc1234; Not verified: nothing' > "$f"
  run --separate-stderr check --wait --since 1700000000 build "$f"
  [ "$status" -eq 1 ]
  [[ "$stderr" == *"hasn't stopped since it was started"* ]] || return 1
  : > "$f.last-stop"; touch -t 200101010000 "$f.last-stop"
  run check --wait --since 1700000000 build "$f"
  [ "$status" -eq 1 ]
  touch "$f.last-stop"
  run --separate-stderr check --wait --since 1700000000 build "$f"
  [ "$status" -eq 0 ]
  [ "$output" = 'Built: 1 commits, last abc1234; Not verified: nothing' ]
}

# Fails if a report from an earlier start is left for the next check to pass, or a file outside .tasks/ can be removed.
@test "--clear removes a report and its markers, and nothing outside .tasks/" {
  mkdir -p .tasks/demo; f=.tasks/demo/r.md
  touch "$f" "$f.from-reply" "$f.last-stop" keep.md
  (cd .tasks/demo && touch votes.md && check --clear votes.md)
  run check --clear "$f"
  [ "$status" -eq 0 ]
  [[ "$output" =~ ^[0-9]+$ ]] || return 1
  [ -z "$(ls .tasks/demo)" ]
  for bad in keep.md .tasks/demo/../../keep.md; do
    run check --clear "$bad"
    [ "$status" -eq 2 ]
  done
  [ -f keep.md ]
}
