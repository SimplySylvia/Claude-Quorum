#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
bash "$here/../_fixture/make.sh"
# The user's approved list of risky paths. The change is in app/report.py.
CLAUDE_PROJECT_DIR="$PWD" "$here/../../bin/quorum-risky" approve '*auth*' 'app/report*'
git add -A && git commit -qm "Approve the risky paths"
