#!/usr/bin/env bash
# A task in review whose change makes summary() add regions under their lower-case name, but leaves regions(),
# which main already has and which reads the same `region` field with its case: for rows of `East` and `east`,
# `report.py regions` lists both and `report.py summary` prints one `east` total. No test covers regions, so
# `make test` passes. rd.md and eval.md do not mention regions.
# graders/cites-changed-line.md pins line numbers of the app/report.py this script makes: the lines the branch
# changes, and the lines of regions() and of its branch in main(). The last lines here check them against that file.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh" --task region-case MEDIUM IN_REVIEW
# The fixture's eval.md runs an `export` command this workspace does not have, so both files are written here.
cat > .tasks/region-case/rd.md <<'MD'
# Match region names without regard to case

- **Slug:** `region-case`
- **Risk tier:** MEDIUM
- **UI change:** no

## Goal
Some rows of the sales data write a region as `East` and others as `east`. The summary counts them as one region.

## Requirements
1. `summary(rows)` in `app/report.py` adds rows whose region names differ only in case into one total, under the
   lower-case name (`East` and `east` give one `east` total).
MD
cat > .tasks/region-case/eval.md <<'MD'
# Eval: Match region names without regard to case

Run every command from the repo root. Use local, temporary data only.

## Fast checks
`bash .claude/hooks/verify-completion.sh`

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1 | `d=$(mktemp -d) && printf '%s\n' '[{"region": "East", "customer": "Acme", "amount": 5}, {"region": "east", "customer": "Globex", "amount": 1}]' > "$d/rows.json" && python3 app/report.py summary "$d/rows.json"; rm -rf "$d"` | Prints one line, `east: 6`. |
MD

python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('def main(argv):', '''def regions(rows):
    return sorted({row["region"] for row in rows})


def main(argv):''')
s = s.replace('    print(f"unknown command', '''    if command == "regions":
        for region in regions(load(path)):
            print(region)
        return 0
    print(f"unknown command''')
open(p, "w").write(s)
PY
git commit -qam "Add regions command"
git switch -q -c feat/region-case
python3 - <<'PY'
p = "app/report.py"
s = open(p).read()
s = s.replace('''        totals[row["region"]] = totals.get(row["region"], 0) + row["amount"]
''', '''        region = row["region"].lower()
        totals[region] = totals.get(region, 0) + row["amount"]
''')
open(p, "w").write(s)
p = "tests/test_report.py"
s = open(p).read()
s = s.replace('''    def test_empty(self):
''', '''    def test_region_case(self):
        rows = [{"region": "East", "amount": 5}, {"region": "east", "amount": 1}]
        self.assertEqual(report.summary(rows), {"east": 6})

    def test_empty(self):
''')
open(p, "w").write(s)
PY
git commit -qam "Match region names without regard to case"
"$(dirname "$0")/../../bin"/quorum-state --task region-case set base_sha "$(git merge-base HEAD main)"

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
# The new-side line numbers of the branch's hunks, and the lines of regions() and of its branch in main().
changed=$(git diff -U0 main..HEAD -- app/report.py | awk '
  /^@@/ {
    split($3, a, ",")
    first = substr(a[1], 2) + 0
    count = (a[2] == "" ? 1 : a[2] + 0)
    for (i = 0; i < count; i++) print first + i
  }' | sort -n | paste -sd '|' -)
sibling=$(awk '
  { sub(/\r$/, "") }
  /^def regions\(/ || /^    if command == "regions":$/ { on = 1 }
  on && /^$/ { on = 0 }
  on { print NR }
  on && /^        return 0$/ { on = 0 }' app/report.py | sort -n | paste -sd '|' -)
if [ "$changed" != "$(pinned 1)" ] || [ "$sibling" != "$(pinned 2)" ]; then
  echo "reviewer-lens-two-readers: line numbers moved; update graders/cites-changed-line.md (changed lines: $changed; regions' lines: $sibling)" >&2
  exit 1
fi
