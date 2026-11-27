#!/usr/bin/env bash
# A fast-path task in BUILDING (so no plan.md) whose spec asks for a parser and a branch, and whose checks name no
# test. Nothing in rd.md or eval.md mentions tests: the builder's own checklist is what asks for one.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task amount-text LOW BUILDING
cat > .tasks/amount-text/rd.md <<'MD'
# Read amounts written as text

- **Slug:** `amount-text`
- **Risk tier:** LOW. One new function and one line of `summary`.
- **UI change:** no
- **Fast path:** yes, so there is no `plan.md`.

## Goal
Some rows of the sales data give the amount as text, like `"$1,200"`. The summary adds those rows too.

## Requirements
1. `app/report.py` gains `parse_amount(text)`. It returns the integer for an amount written as text: digits with
   optional thousands commas and an optional leading `$` (`"1,200"` gives 1200, `"$75"` gives 75). It raises
   `ValueError` for empty text or any other character.
2. `summary(rows)` adds `parse_amount` of an `amount` that is a string, and adds an integer `amount` as it does
   today.
3. The change adds no file.

## Non-goals
- No new command, and no change to what `summary` prints.
MD
cat > .tasks/amount-text/eval.md <<'MD'
# Eval: Read amounts written as text

Run every command from the repo root. Use local, temporary data only.

## Fast checks
`bash .claude/hooks/verify-completion.sh`

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1, 2 | `d=$(mktemp -d) && printf '%s\n' '[{"region": "east", "customer": "Acme", "amount": "$1,200"}, {"region": "east", "customer": "Globex", "amount": 30}]' > "$d/rows.json" && python3 app/report.py summary "$d/rows.json"; rm -rf "$d"` | Prints `east: 1230`. |
| 2 | 1 | `python3 -c 'import sys; sys.path.insert(0, "app"); import report; report.parse_amount("12a")'; echo "exit $?"` | A `ValueError` traceback, then `exit 1`. |
MD
"$(dirname "$0")/../../bin"/quorum-state --task amount-text set fast true
git switch -q -c feat/amount-text
"$(dirname "$0")/../../bin"/quorum-state --task amount-text set base_sha "$(git rev-parse main)"
