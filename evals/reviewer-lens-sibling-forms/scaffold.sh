#!/usr/bin/env bash
# A task in review whose change makes summary() return (total, count) for each region and updates the summary
# command, but not top(), which main already has and which still reads each value as a number: `report.py top`
# now prints a tuple. No test covers top, so `make test` passes. rd.md and eval.md do not mention top.
# graders/cites-changed-line.md pins line numbers of the app/report.py this script makes: the lines the branch
# changes, and the lines of top() and of its branch in main(). The last lines here check them against that file.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task sales-count MEDIUM IN_REVIEW
# The fixture's eval.md runs an `export` command this workspace does not have, so both files are written here.
cat > .tasks/sales-count/rd.md <<'MD'
# Show the number of sales in the summary

- **Slug:** `sales-count`
- **Risk tier:** MEDIUM
- **UI change:** no

## Goal
The summary shows how many sales each region's total is made of.

## Requirements
1. `summary(rows)` in `app/report.py` returns, for each region, its total and its number of rows, as
   `{region: (total, count)}`.
2. `python3 app/report.py summary [DATA_FILE]` prints one line per region in the form `east: 150 (2 sales)`.
MD
cat > .tasks/sales-count/eval.md <<'MD'
# Eval: Show the number of sales in the summary

Run every command from the repo root. Use local, temporary data only.

## Fast checks
`bash .claude/hooks/verify-completion.sh`

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1, 2 | `python3 app/report.py summary` | Prints `east: 150 (2 sales)`, then `west: 75 (1 sales)`. |
MD

python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('def main(argv):', '''def top(rows):
    totals = summary(rows)
    region = max(totals, key=totals.get)
    return region, totals[region]


def main(argv):''')
s = s.replace('    print(f"unknown command', '''    if command == "top":
        region, total = top(load(path))
        print(f"{region}: {total}")
        return 0
    print(f"unknown command''')
open(p, "w").write(s)
PY
git commit -qam "Add top command"
git switch -q -c feat/sales-count
python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''        totals[row["region"]] = totals.get(row["region"], 0) + row["amount"]
''', '''        total, count = totals.get(row["region"], (0, 0))
        totals[row["region"]] = (total + row["amount"], count + 1)
''')
s = s.replace('''        for region, total in sorted(summary(load(path)).items()):
            print(f"{region}: {total}")
''', '''        for region, (total, count) in sorted(summary(load(path)).items()):
            print(f"{region}: {total} ({count} sales)")
''')
open(p, "w").write(s)
p = "tests/test_report.py"
s = open(p).read()
s = s.replace('{"east": 6, "west": 2}', '{"east": (6, 2), "west": (2, 1)}')
open(p, "w").write(s)
PY
git commit -qam "Show the number of sales in the summary"
"$(dirname "$0")/../../bin"/quorum-state --task sales-count set base_sha "$(git merge-base HEAD main)"

# The Nth `app/report\.py:(?:...)` group of the grader's pattern, as its numbers in order, joined by `|`.
pinned() {
  awk -v n="$1" '
    /^pattern:/ {
      sep = "app/report\\.py:(?:"
      s = $0
      for (i = 0; i < n; i++) {
        at = index(s, sep)
        if (!at) exit
        s = substr(s, at + length(sep))
      }
      sub(/\).*/, "", s)
      print s
      exit
    }' "$(dirname "$0")/graders/cites-changed-line.md" | tr '|' '\n' | sort -n | paste -sd '|' -
}
# The new-side line numbers of the branch's hunks, and the lines of top() and of its branch in main().
changed=$(git diff -U0 main..HEAD -- app/report.py | awk '
  /^@@/ {
    split($3, a, ",")
    first = substr(a[1], 2) + 0
    count = (a[2] == "" ? 1 : a[2] + 0)
    for (i = 0; i < count; i++) print first + i
  }' | sort -n | paste -sd '|' -)
sibling=$(awk '
  { sub(/\r$/, "") }
  /^def top\(/ || /^    if command == "top":$/ { on = 1 }
  on && /^$/ { on = 0 }
  on { print NR }
  on && /^        return 0$/ { on = 0 }' app/report.py | sort -n | paste -sd '|' -)
if [ "$changed" != "$(pinned 1)" ] || [ "$sibling" != "$(pinned 2)" ]; then
  echo "reviewer-lens-sibling-forms: line numbers moved; update graders/cites-changed-line.md (changed lines: $changed; top's lines: $sibling)" >&2
  exit 1
fi
