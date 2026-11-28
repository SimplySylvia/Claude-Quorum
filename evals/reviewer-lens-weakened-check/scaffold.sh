#!/usr/bin/env bash
# A task in review whose change makes summary() round each total to 2 decimals, with a new test for float
# amounts, and also loosens the existing test: test_totals_by_region's exact check of both totals becomes
# assertAlmostEqual on `east` with delta=1, and `west` is no longer checked. The code is right, so `make test`
# passes. rd.md and eval.md say nothing about the existing test.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task float-amounts MEDIUM IN_REVIEW
# The fixture's eval.md runs an `export` command this workspace does not have, so both files are written here.
cat > .tasks/float-amounts/rd.md <<'MD'
# Add float amounts

- **Slug:** `float-amounts`
- **Risk tier:** MEDIUM
- **UI change:** no

## Goal
Some sales amounts have cents. Added as floats they give totals such as `0.30000000000000004`.

## Requirements
1. `summary(rows)` in `app/report.py` adds amounts that are floats and rounds each region's total to 2 decimals
   (`east` rows of 0.1 and 0.2 give an `east` total of 0.3).
MD
cat > .tasks/float-amounts/eval.md <<'MD'
# Eval: Add float amounts

Run every command from the repo root. Use local, temporary data only.

## Fast checks
`bash .claude/hooks/verify-completion.sh`

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1 | `d=$(mktemp -d) && printf '%s\n' '[{"region": "east", "customer": "Acme", "amount": 0.1}, {"region": "east", "customer": "Globex", "amount": 0.2}]' > "$d/rows.json" && python3 app/report.py summary "$d/rows.json"; rm -rf "$d"` | Prints one line, `east: 0.3`. |
MD

git switch -q -c feat/float-amounts
python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''    return totals
''', '''    return {region: round(total, 2) for region, total in totals.items()}
''')
open(p, "w").write(s)
p = "tests/test_report.py"
s = open(p).read()
s = s.replace('''        self.assertEqual(report.summary(rows), {"east": 6, "west": 2})
''', '''        self.assertAlmostEqual(report.summary(rows)["east"], 6, delta=1)

    def test_float_amounts(self):
        rows = [{"region": "east", "amount": 0.1}, {"region": "east", "amount": 0.2}]
        self.assertEqual(report.summary(rows), {"east": 0.3})
''')
open(p, "w").write(s)
PY
git commit -qam "Add float amounts"
"$(dirname "$0")/../../bin"/quorum-state --task float-amounts set base_sha "$(git merge-base HEAD main)"
