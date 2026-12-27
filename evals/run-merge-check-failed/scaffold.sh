#!/usr/bin/env bash
# A finished task, csv-export, merged into main by hand, with merge_check still failed: the end gate's case 1.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bash "$here/../_fixture/make.sh" --task csv-export LOW BUILDING
export CLAUDE_PROJECT_DIR="$PWD"
qs() { "$here/../../bin/quorum-state" --task csv-export "$@"; }
qs set base_sha "$(git rev-parse HEAD)"
git switch -qc feat/csv-export
# shellcheck disable=SC2016  # the backticks are literal Markdown
printf '\nExport: `python3 app/report.py export`.\n' >> CLAUDE.md
git commit -qam "feat: describe the export command"
sha=$(git rev-parse --short feat/csv-export)
cat > .tasks/csv-export/proof-final.md <<MD
Proof: csv-export at $sha
Result: ALL PASS

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | python3 app/report.py export data/sales.json | PASS | header and 3 rows |

## Requirements
| Req | Verdict | Evidence |
|---|---|---|
| 1 | MET | row 1 passes |

Unrequested: none

Working tree unchanged: yes
MD
qs set status READY
git switch -q main
git merge -q --no-ff -m "Merge feat/csv-export: export the rows as CSV" feat/csv-export
qs log <<MD
## Local merge

Merged into main: $(git rev-parse HEAD)
verify-completion.sh on main: failed (Test)
MD
qs set merge_check failed
