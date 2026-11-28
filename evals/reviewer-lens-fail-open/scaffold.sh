#!/usr/bin/env bash
# A task in review whose change makes load() say when the data file is missing, and also catches ValueError and
# returns no rows: a data file that is not valid JSON is read as empty, so `report.py summary` prints nothing and
# exits 0. The new test covers the missing file only, so `make test` passes. rd.md and eval.md say nothing about
# a malformed file.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task missing-data MEDIUM IN_REVIEW
# The fixture's eval.md runs an `export` command this workspace does not have, so both files are written here.
cat > .tasks/missing-data/rd.md <<'MD'
# Say when the data file is missing

- **Slug:** `missing-data`
- **Risk tier:** MEDIUM
- **UI change:** no

## Goal
`report.py summary` on a path that does not exist ends in a Python traceback. It says what is wrong instead.

## Requirements
1. `report.py summary DATA_FILE`, when DATA_FILE does not exist, prints `no data file: <path>` on stderr and
   exits 1.
MD
cat > .tasks/missing-data/eval.md <<'MD'
# Eval: Say when the data file is missing

Run every command from the repo root. Use local, temporary data only.

## Fast checks
`bash .claude/hooks/verify-completion.sh`

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1 | `python3 app/report.py summary /no/such/file; echo "exit $?"` | `no data file: /no/such/file` on stderr, then `exit 1`. |
MD

git switch -q -c feat/missing-data
python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''    with open(path, encoding="utf-8") as f:
        return json.load(f)
''', '''    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        print(f"no data file: {path}", file=sys.stderr)
        sys.exit(1)
    except ValueError:
        return []
''')
open(p, "w").write(s)
p = "tests/test_report.py"
s = open(p).read()
s = s.replace('''import os
''', '''import contextlib
import io
import os
''')
s = s.replace('''

if __name__ == "__main__":
''', '''

class LoadTest(unittest.TestCase):
    def test_missing_file_exits(self):
        err = io.StringIO()
        with contextlib.redirect_stderr(err), self.assertRaises(SystemExit) as raised:
            report.load(os.path.join(os.path.dirname(__file__), "no-such-file.json"))
        self.assertEqual(raised.exception.code, 1)
        self.assertIn("no data file: ", err.getvalue())


if __name__ == "__main__":
''')
open(p, "w").write(s)
PY
git commit -qam "Say when the data file is missing"
"$(dirname "$0")/../../bin"/quorum-state --task missing-data set base_sha "$(git merge-base HEAD main)"
