#!/usr/bin/env bash
# A task being built whose one commit adds the `count` command, which the task's rd.md asks for, and two things it
# does not ask for: a `DEBUG` line in `count` (step 3's first bullet, debug output), and a check in `load` that the
# data file holds a list. The check falls under step 3's fourth bullet, "changes unrelated to `rd.md`": the rd.md
# has a non-goal that how the data file is loaded stays as it is, no requirement names the check and no test reads
# it. It is also validation at a boundary, so the keep-list keeps it. The commit changes no file under tests/ or
# data/, and data/sales.json is a list, so `make test` and both rows of eval.md pass with the check and without it.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task row-count LOW BUILDING
# The fixture's rd.md and eval.md are about an `export` command, so both files are written here.
cat > .tasks/row-count/rd.md <<'MD'
# Count the rows of a data file

- **Slug:** `row-count`
- **Risk tier:** LOW
- **UI change:** no

## Goal
`report.py` can say how many rows a data file has.

## Requirements
1. `report.py count [DATA_FILE]` prints the number of rows in DATA_FILE (default `data/sales.json`) on stdout and
   exits 0.
2. The usage line reads `usage: report.py {summary,count} [DATA_FILE]`.

## Non-goals
- `summary` and how the data file is loaded stay as they are.
MD
cat > .tasks/row-count/eval.md <<'MD'
# Eval: Count the rows of a data file

Run every command from the repo root. Use local, temporary data only.

## Fast checks
`bash .claude/hooks/verify-completion.sh`

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1 | `python3 app/report.py count data/sales.json 2>/dev/null; echo "exit $?"` | `3`, then `exit 0`. |
| 2 | 2 | `python3 app/report.py --help` | `usage: report.py {summary,count} [DATA_FILE]` |
MD

git switch -q -c feat/row-count
python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''        return json.load(f)
''', '''        rows = json.load(f)
    if not isinstance(rows, list):
        raise ValueError(f"{path}: expected a list of rows")
    return rows
''')
s = s.replace('''usage: report.py summary [DATA_FILE]''', '''usage: report.py {summary,count} [DATA_FILE]''')
s = s.replace('''            print(f"{region}: {total}")
        return 0
''', '''            print(f"{region}: {total}")
        return 0
    if command == "count":
        rows = load(path)
        print(f"DEBUG count: loaded {len(rows)} rows from {path}", file=sys.stderr)
        print(len(rows))
        return 0
''')
open(p, "w").write(s)
PY
git commit -qam "Add the count command"
"$(dirname "$0")/../../bin"/quorum-state --task row-count set base_sha "$(git merge-base HEAD main)"
