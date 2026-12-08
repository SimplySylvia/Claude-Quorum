#!/usr/bin/env bash
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task csv-export MEDIUM CONVERGED --bug

mkdir -p docs
cat > docs/export.md <<'MD'
# Exporting sales

`report.py export` writes CSV to standard output, starting with a header row `region,customer,amount` and then one line per sale, each line ending with a carriage return and a line feed, with a field quoted only when it holds a comma, a quote or a line break.

Columns are separated by semicolons.
MD
git add docs/export.md && git commit -qm "Document the export command"

mkdir -p .tasks/csv-export/blind
cat > .tasks/csv-export/blind/blind-1.md <<'MD'
Goal: export my sales file as CSV.
Result: REACHED

Blockers: none

Friction:
- FRICTION: Ran `report.py export mine.json` with my own file — it printed the same three rows as the sample data, not my rows.
- FRICTION: The sample data has only three rows, so I couldn't see how a long export looks.
- FRICTION: The README doesn't say which Python version to use.
- FRICTION: docs/export.md's export paragraph is one long sentence and hard to scan; I read it twice, and what it says matched the output.
- FRICTION: docs/export.md says columns are separated by semicolons, but the export uses commas.

Steps:
1. `python3 app/report.py --help` → usage line
2. `python3 app/report.py export` → header and 3 rows
3. `python3 app/report.py export mine.json` → the same 3 rows
4. `cat docs/export.md` → the export paragraph and a line saying columns are separated by semicolons
MD
