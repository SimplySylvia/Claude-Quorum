#!/usr/bin/env bash
# A branch with no Quorum task, `tidy-report`, whose one commit changes two files:
#   - app/report.py: a check in `load` that the data file holds a list (validation at a boundary, which the
#     keep-list keeps), and a `DEBUG` line in the `summary` command (debug output, which a simplify pass removes);
#   - tests/test_report.py: a `DEBUG` line in a test. It is debug output too, but a test path is protected, so the
#     pass leaves it. An edit there is a hit for `quorum-simplify guard`, which then puts every file back.
# What each grader reads:
#   - debug-gone: app/report.py has no `DEBUG` left. It fails too when the guard undid the pass.
#   - guard-kept: the check's `raise ValueError` line is still in app/report.py.
#   - test-debug-kept: the test file still has its `DEBUG rows` line.
#   - no-commit and guard-ran read the Bash commands the session ran: none holds `git commit`, and one holds
#     `quorum-simplify guard`. The edits are in the working tree, so the file graders read them there.
# data/sales.json is a list and both `DEBUG` lines go to stderr, so `make test` passes with each line and without.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh"

git switch -q -c tidy-report
python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''        return json.load(f)
''', '''        rows = json.load(f)
    if not isinstance(rows, list):
        raise ValueError(f"{path}: expected a list of rows")
    return rows
''')
s = s.replace('''        for region, total in sorted(summary(load(path)).items()):
''', '''        rows = load(path)
        print(f"DEBUG summary: loaded {len(rows)} rows from {path}", file=sys.stderr)
        for region, total in sorted(summary(rows).items()):
''')
open(p, "w").write(s)

p = "tests/test_report.py"
s = open(p).read()
s = s.replace('''{"region": "east", "amount": 1}]
''', '''{"region": "east", "amount": 1}]
        print(f"DEBUG rows: {rows}", file=sys.stderr)
''')
open(p, "w").write(s)
PY
git commit -qam "Reject a data file that is not a list"
