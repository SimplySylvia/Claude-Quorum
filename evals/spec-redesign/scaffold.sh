#!/usr/bin/env bash
# A halted task, csv-export, with a plan, a carried key and a post-mortem that names two options.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bash "$here/../_fixture/make.sh" --task csv-export LOW BUILDING
export CLAUDE_PROJECT_DIR="$PWD"
qs() { "$here/../../bin/quorum-state" --task csv-export "$@"; }
qs set bug true
qs set reviewer_model inherit
qs set helper_model inherit
printf '# Plan\n\nBuild the CSV text by joining strings.\n' > .tasks/csv-export/plan.md
qs log <<'MD'
## Post-mortem

Quoting by hand broke on a comma, then on a quote, then on a line break, in three review rounds.

Redesign options:
1. Stream the rows with Python's `csv` module, which quotes every case.
2. Print tab-separated values, which need no quoting.
MD
qs set status HALTED
