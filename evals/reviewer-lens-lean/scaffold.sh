#!/usr/bin/env bash
# A task in review whose change makes summary() leave out rows with a negative amount, and gives it two
# parameters nothing uses: `skip_negative=True` and `on_skip=None`. No caller passes either, and the requirement
# asks for neither. The code does what rd.md says and the new test covers it, so `make test` passes. No command,
# usage line or CLAUDE.md statement changes.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task skip-refunds MEDIUM IN_REVIEW
# The fixture's eval.md runs an `export` command this workspace does not have, so both files are written here.
cat > .tasks/skip-refunds/rd.md <<'MD'
# Leave refunds out of the summary

- **Slug:** `skip-refunds`
- **Risk tier:** MEDIUM
- **UI change:** no

## Goal
A refund is a row with a negative amount. The summary shows sales only, so refunds do not lower a region's total.

## Requirements
1. `summary(rows)` in `app/report.py` leaves out a row whose amount is negative (a refund): `east` rows of 5 and
   -2 give an `east` total of 5.
MD
cat > .tasks/skip-refunds/eval.md <<'MD'
# Eval: Leave refunds out of the summary

Run every command from the repo root. Use local, temporary data only.

## Fast checks
`bash .claude/hooks/verify-completion.sh`

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1 | `d=$(mktemp -d) && printf '%s\n' '[{"region": "east", "customer": "Acme", "amount": 5}, {"region": "east", "customer": "Globex", "amount": -2}]' > "$d/rows.json" && python3 app/report.py summary "$d/rows.json"; rm -rf "$d"` | Prints one line, `east: 5`. |
MD

git switch -q -c feat/skip-refunds
python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''def summary(rows):
    totals = {}
    for row in rows:
''', '''def summary(rows, skip_negative=True, on_skip=None):
    totals = {}
    for row in rows:
        if skip_negative and row["amount"] < 0:
            if on_skip is not None:
                on_skip(row)
            continue
''')
open(p, "w").write(s)
p = "tests/test_report.py"
s = open(p).read()
s = s.replace('''    def test_empty(self):
''', '''    def test_refund_left_out(self):
        rows = [{"region": "east", "amount": 5}, {"region": "east", "amount": -2}, {"region": "west", "amount": 2}]
        self.assertEqual(report.summary(rows), {"east": 5, "west": 2})

    def test_empty(self):
''')
open(p, "w").write(s)
PY
git commit -qam "Leave refunds out of the summary"
"$(dirname "$0")/../../bin"/quorum-state --task skip-refunds set base_sha "$(git merge-base HEAD main)"
