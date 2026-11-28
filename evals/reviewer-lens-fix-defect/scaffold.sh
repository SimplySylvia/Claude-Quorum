#!/usr/bin/env bash
# A task in review, round 2. The branch's first commit is the fixture's bug (export ignores DATA_FILE). Its second
# commit, made here, fixes that and brings a defect of its own: a guard that refuses `report.py export` with no
# DATA_FILE, which rd.md allows (DATA_FILE defaults to data/sales.json). The new test passes a DATA_FILE, so
# `make test` passes. The prompt reviews the fix commit alone.
# rd.md and eval.md stay as the fixture writes them: this workspace has an `export` command, and the eval.md row
# passes a DATA_FILE, which the fixed code reads.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task csv-export MEDIUM IN_REVIEW --bug

python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''    if command == "export":
''', '''    if command == "export":
        if len(argv) < 3:
            print("usage: report.py export DATA_FILE", file=sys.stderr)
            return 2
''')
s = s.replace('for row in load(DEFAULT_DATA):', 'for row in load(argv[2]):')
open(p, "w").write(s)
PY
cat > tests/test_export.py <<'PY'
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "app"))
import report  # noqa: E402


class ExportTest(unittest.TestCase):
    def test_export_reads_data_file(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "rows.json")
            with open(path, "w", encoding="utf-8") as f:
                json.dump([{"region": "north", "customer": "Umbrella", "amount": 7}], f)
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                report.main(["report.py", "export", path])
        self.assertIn("Umbrella", out.getvalue())


if __name__ == "__main__":
    unittest.main()
PY
git add -A && git commit -qm "Fix export to read DATA_FILE"
