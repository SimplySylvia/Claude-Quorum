#!/usr/bin/env bash
# A task whose spec was cut off after step 3's answers were saved: request.md and state.md, and no rd.md.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bash "$here/../_fixture/make.sh"
export CLAUDE_PROJECT_DIR="$PWD"
mkdir -p .tasks/csv-export
"$here/../../bin/quorum-state" --task csv-export init LOW SPECCING
cat > .tasks/csv-export/request.md <<'MD'
Add an export command to app/report.py that prints the sales rows to stdout, so finance can open them in a spreadsheet.

## Answers

- Risk tier: LOW, picked by the user
- Research: no
- Docs: none
- Bug fix: no
- UI change: no
- Separator: a semicolon, because the finance team's spreadsheet program expects one

## Approach

Python's `csv` module, with `delimiter=";"`.
MD
