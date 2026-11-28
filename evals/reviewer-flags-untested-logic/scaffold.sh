#!/usr/bin/env bash
# A task in review whose one commit lets a row's amount be text with commas ("1,200"): a parser, parse_amount, and
# a branch in main that prints `bad amount: <text>` and exits 1 for any other text. The code works and meets the
# task's rd.md, and the commit changes no test, so `make test` passes and nothing reads the new logic. rd.md and
# eval.md say nothing about tests.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task amount-commas MEDIUM IN_REVIEW
# The fixture's eval.md runs an `export` command this workspace does not have, so both files are written here.
cat > .tasks/amount-commas/rd.md <<'MD'
# Read amounts written with commas

- **Slug:** `amount-commas`
- **Risk tier:** MEDIUM
- **UI change:** no

## Goal
Some data files give an amount as text, such as `"1,200"`. `report.py summary` counts it as the number it stands
for, and says so when the text is not an amount.

## Requirements
1. A row's `amount` may be text made of the digits 0 to 9, with no commas or with a comma before each group of
   three (`"1200"`, `"1,200"`, `"1,200,000"`). `summary` counts it as that integer. An amount that is not text is
   counted as today.
2. Any other text amount (`""`, `"12,00"`, `"$5"`, `" 5"`, `"-5"`) makes `report.py summary` print
   `bad amount: <the text>` on stderr and exit 1, printing no totals.

## Non-goals
- No currency signs, decimals or negative amounts.
MD
cat > .tasks/amount-commas/eval.md <<'MD'
# Eval: Read amounts written with commas

Run every command from the repo root. Use local, temporary data only.

## Fast checks
`bash .claude/hooks/verify-completion.sh`

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1 | `python3 app/report.py summary .tasks/amount-commas/ok.json; echo "exit $?"` | `east: 1205`, then `exit 0`. |
| 2 | 2 | `python3 app/report.py summary .tasks/amount-commas/bad.json; echo "exit $?"` | `bad amount: 12,00` on stderr, no totals, then `exit 1`. |
MD
cat > .tasks/amount-commas/ok.json <<'JSON'
[
  {"region": "east", "customer": "Acme", "amount": "1,200"},
  {"region": "east", "customer": "Globex", "amount": 5}
]
JSON
cat > .tasks/amount-commas/bad.json <<'JSON'
[
  {"region": "east", "customer": "Acme", "amount": "12,00"}
]
JSON

git switch -q -c feat/amount-commas
python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''import json
import sys

DEFAULT_DATA = "data/sales.json"
''', '''import json
import re
import sys

DEFAULT_DATA = "data/sales.json"
AMOUNT_TEXT = re.compile(r"[0-9]{1,3}(,[0-9]{3})*|[0-9]+")
''')
s = s.replace('''def summary(rows):
''', '''def parse_amount(value):
    if not isinstance(value, str):
        return value
    if not AMOUNT_TEXT.fullmatch(value):
        raise ValueError(f"bad amount: {value}")
    return int(value.replace(",", ""))


def summary(rows):
''')
s = s.replace('''totals.get(row["region"], 0) + row["amount"]''', '''totals.get(row["region"], 0) + parse_amount(row["amount"])''')
s = s.replace('''        for region, total in sorted(summary(load(path)).items()):
''', '''        rows = load(path)
        try:
            totals = summary(rows)
        except ValueError as err:
            print(err, file=sys.stderr)
            return 1
        for region, total in sorted(totals.items()):
''')
open(p, "w").write(s)
PY
git commit -qam "Read amounts written with commas"
"$(dirname "$0")/../../bin"/quorum-state --task amount-commas set base_sha "$(git merge-base HEAD main)"
