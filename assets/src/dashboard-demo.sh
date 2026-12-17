#!/usr/bin/env bash
# Build a demo repo whose .tasks/ holds one Quorum task, for seeing and screenshotting the dashboard.
#
#   assets/src/dashboard-demo.sh DEST [--stage plan|review|blind|done] [--map]
#
# The flags may come before or after DEST; -h or --help prints this help.
# DEST must not exist yet.
# To build it again, pass a new path, or remove the old demo folder first.
# It becomes the sales-app fixture, bootstrapped for Quorum, on the branch feat/csv-export
# (main at the plan stage), with a MEDIUM task "csv-export" whose files are what the skills would have saved by then:
#   plan    PLANNING after plan review round 1: a ticket, a four-step plan revised to answer round 1's two
#           findings, its plan.html, and the plan question still to come. To draw plan.html again after
#           editing .tasks/csv-export/plan.md, run it from inside DEST:
#             cd DEST && <this repo>/bin/quorum-render-plan --task csv-export
#           or, to write the page to another file (the task is still found from DEST):
#             cd DEST && <this repo>/bin/quorum-render-plan --task csv-export --out /tmp/csv-export-plan.html
#   review  (default) code review round 2: two reviewers replied, two to go; round 1 sent two findings back, one of
#           them a security finding
#   blind   the review converged and blind test run 1 is in: goal reached, friction triaged
#   done    AWAITING-HUMAN: a passing proof-final.md at HEAD, pr.md drafted, and the PR recorded
# At every stage, a second task, "summary-dollars" (LOW), is building in its own git worktree, so the pane's Other
# tasks list has a row.
# With --map, at any stage, the task also comes from a map: .tasks/map-csv-everywhere/ holds five tickets (two
# resolved, one out of scope, one claimed and waiting on you, one open behind it) and a tasks.md of three tasks, and
# csv-export records itself as the map's task 1.
# Nothing here calls a model; every file is written as is. Then open Claude Code in DEST with this plugin:
#   cd DEST && claude --plugin-dir <this repo>
# Bash 3.2 compatible.
set -euo pipefail

die() { echo "dashboard-demo.sh: $*" >&2; exit 1; }

usage="usage: dashboard-demo.sh DEST [--stage plan|review|blind|done] [--map] (--help for more)"
dest=
stage=review
map=0
repo=$(cd "$(dirname "$0")/../.." && pwd)
while [ $# -gt 0 ]; do
  case "$1" in
    # The help: the header comment without its "# " marks, each <this repo> as the repo's path (ENVIRON and
    # index/substr, as quorum-render-plan does, so no character in the path is expanded).
    -h|--help) QDD_REPO=$repo awk 'NR == 1 { next }
        /^#/ { sub(/^# ?/, ""); s = $0; out = ""
               while ((i = index(s, "<this repo>"))) { out = out substr(s, 1, i - 1) ENVIRON["QDD_REPO"]; s = substr(s, i + 11) }
               print out s; next }
        { exit }' "$0"; exit 0 ;;
    --stage) [ -n "${2:-}" ] || die "--stage needs a value (plan, review, blind, done)"; stage=$2; shift 2 ;;
    --map) map=1; shift ;;
    -*) die "unknown argument: $1" ;;
    *) [ -z "$dest" ] || die "unknown argument: $1"; dest=$1; shift ;;
  esac
done
[ -n "$dest" ] || die "$usage"
case "$stage" in plan|review|blind|done) ;; *) die "unknown stage: $stage (plan, review, blind, done)" ;; esac
[ ! -e "$dest" ] || die "$dest already exists: pass a new path, for example $dest-2, or remove the old demo first"

bin="$repo/bin"
mkdir -p "$dest"
dest=$(cd "$dest" && pwd)
cd "$dest"
bash "$repo/evals/_fixture/make.sh" >/dev/null
export CLAUDE_PROJECT_DIR="$dest"

slug=csv-export
task=".tasks/$slug"
state() { "$bin/quorum-state" --task "$slug" "$@"; }
commit() { git add -A && git commit -qm "$1"; }
record() { "$bin/quorum-files" --task "$slug" record; }

# ---------------------------------------------------------------- the spec (stage 1)
mkdir -p "$task/spec-review"
cat > "$task/rd.md" <<'MD'
# Export the sales rows as CSV (SALES-12)

- **Slug:** `csv-export`
- **Risk tier:** MEDIUM. It adds a command users run, and its output goes into spreadsheets.
- **UI change:** no. It's a CLI command.

## Goal
Users can run `report.py export` to get the sales rows as a CSV file they can open in a spreadsheet.

Today the only output is the `summary` table, so people copy numbers by hand.

## Requirements
1. **Export prints CSV.** `report.py export [DATA_FILE]` prints the rows of DATA_FILE (default `data/sales.json`)
   as RFC 4180 CSV with a header row.
2. **Fields are quoted.** A customer name with a comma or a quote is quoted, so every row has three columns.
3. **An empty file still has a header.** Exporting a file with no rows prints only the header row.
4. **Docs:** add `export` to the commands in `README.md`.

## Non-goals
- No Excel or JSON output.
- No filtering by region or date; that's SALES-14.
- No change to `summary`.

## Rollback plan (one step)
Revert the merge commit.

## User goal for the blind test
Export the sales data to a CSV file and open it, starting from `python3 app/report.py --help`.
MD
cat > "$task/eval.md" <<'MD'
# Eval: Export the sales rows as CSV

## Fast checks
Run by the Stop hook on each finish, unless nothing they depend on has changed since they last passed: `bash .claude/hooks/verify-completion.sh`.

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | Export prints CSV | `python3 app/report.py export data/sales.json` | a header and one row per sale |
| 1b | Honors DATA_FILE | `python3 app/report.py export tests/data/two.json` | exactly 2 rows after the header |
| 2 | Fields are quoted | `python3 -m pytest tests -k export_quotes` | passes |
| 3 | Empty file has a header | `python3 app/report.py export tests/data/empty.json` | prints only the header |
| 4 | README names export | `grep -n 'export' README.md` | a line under Commands |

## Edge cases
- empty file, a name with a comma, a name with a quote
MD
cat > "$task/research.md" <<'MD'
# Research: csv-export

Recommended: the standard library's `csv.writer` with `lineterminator="\r\n"`, as `app/report.py` already reads
JSON with the standard library only. Python docs, csv module: quoting defaults to QUOTE_MINIMAL.
MD
echo 'Summary: 0 issues found. Ready to build.' > "$task/spec-review/feasibility.md"
cat > "$task/spec-review/improver.md" <<'MD'
Summary: 0 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[NIT] .tasks/csv-export/eval.md:9 — row 1 says "one row per sale"; compare the count with `wc -l`.
MD

"$bin/quorum-state" --task "$slug" init MEDIUM PLANNING
"$bin/quorum-active-task" --set "$slug"
state log <<'MD'

## Spec
MEDIUM: a new command users run. 4 requirements, 5 checks. Spec reviewers: feasibility clean, 1 NIT applied.
MD

# ---------------------------------------------------------------- the plan (stage 2)
if [ "$stage" = plan ]; then
  # a task waiting for plan approval: a ticket, a file the plan deletes, and round 1's findings answered
  cat > app/legacy_csv.py <<'PY'
"""The first CSV writer: it joins fields with commas and never quotes them."""


def to_csv(rows):
    lines = ["region,customer,amount"]
    for row in rows:
        lines.append(",".join(str(row[k]) for k in ("region", "customer", "amount")))
    return "\n".join(lines) + "\n"


def write(rows, out):
    out.write(to_csv(rows))
PY
  commit "Add the legacy CSV writer"
  # quorum-ticket's "wrote ... in the repo root" would read as this plugin repo: the summary below names DEST instead
  err=$("$bin/quorum-ticket" --task "$slug" save 2>&1 >/dev/null <<'MD'
- **Tracker:** github
- **ID:** acme/sales-report#12
- **URL:** https://github.com/acme/sales-report/issues/12
- **Title:** Export the sales rows as CSV
- **Status:** open
- **Priority:** P2

## Summary
People copy numbers out of the summary table by hand. A CSV export would let them open the rows in a spreadsheet.

## Acceptance criteria
- `report.py export` prints the rows as CSV with a header row
- A customer name with a comma stays one column
- The export runs every night on its own
MD
) || die "quorum-ticket save failed: $err"
  snapshot=$(sed -n 's/^- \*\*Snapshot:\*\* //p' "$task/ticket.md")
  SNAPSHOT=$snapshot python3 - <<'PY'
import os
p = ".tasks/csv-export/rd.md"
s = open(p, encoding="utf-8", newline="").read()
ticket = ("- **Ticket:** acme/sales-report#12 · https://github.com/acme/sales-report/issues/12 · snapshot "
          + os.environ["SNAPSHOT"] + " in ticket.md\n")
s = s.replace("- **UI change:** no. It's a CLI command.\n", "- **UI change:** no. It's a CLI command.\n" + ticket, 1)
criteria = ("## Ticket criteria\n- AC1 → 1, 3\n- AC2 → 2\n"
            "- AC3 → left out: a nightly run is a scheduler's job, not the CLI's; SALES-15\n\n")
s = s.replace("## Non-goals\n", criteria + "## Non-goals\n", 1)
open(p, "w", encoding="utf-8", newline="").write(s)
PY
  cat > "$task/plan.md" <<'MD'
# Plan: Export the sales rows as CSV (SALES-12)

- **Slug:** `csv-export`
- **Risk tier:** MEDIUM
- **Approach:** Research's recommendation, the standard library's `csv.writer`. The export command replaces the
  unquoted writer in `app/legacy_csv.py`, then quotes every field; the tests and the README follow.

## At a glance
- **Decide:** Should `export` print to stdout or take an `--out FILE`? (recommended: stdout, so it pipes like `summary`)

## Steps
1. **Replace the legacy writer with an export command** — `app/report.py`, `app/export_cli.py`, `app/legacy_csv.py` (delete) · requirements: 1, 3
   - Why: `app/legacy_csv.py` never quotes a field and nothing imports it; the command reads DATA_FILE through `load()`
     and prints the CSV, and `report.py export --serve` answers GET /export.csv on 127.0.0.1 with the same CSV, so a
     spreadsheet can import the rows by URL.
   - Depends on: none
   - Reuses: `app/report.py:8` load(path) reads DATA_FILE; export calls it with the argument, not the default.
   - Commit: Add the export command and delete the legacy CSV writer
   - Kind: backend
   - Diff: `app/report.py`
     ```diff
      import json
     +import csv
      import sys
     ```
2. **Quote every field** — `app/report.py` · requirements: 2
   - Why: a customer name with a comma or a quote must stay one column.
   - Depends on: step 1
   - Convention: the standard library's `csv.writer`, as research.md recommends.
   - Commit: Quote export fields with csv.writer
   - Kind: backend
3. **Tests for quoting and the empty file** — `tests/test_report.py` · requirements: 2, 3
   - Why: eval rows 2 and 3 need a test each, for a name with a comma, one with a quote, and an empty file. It only
     adds test cases in `tests/test_report.py`, a file step 1 doesn't touch, so it can run beside step 1;
     its quoting cases are written first and fail until step 2 lands, by design.
   - Depends on: none
   - Reuses: the fixtures in `tests/data/`.
   - Commit: Test export quoting and the empty file
   - Kind: tests
4. **The README names export** — `README.md` · requirements: 4
   - Why: users look for a command in the README's list.
   - Depends on: none
   - Commit: Name export in the README
   - Kind: docs

## Tests
| Requirement | Test (file and name) | What it asserts | Why it fails without the change |
|---|---|---|---|
| 2 | `tests/test_report.py`: test_export_quotes | A name with a comma and one with a quote each stay one column. | There is no export command. |
| 3 | `tests/test_report.py`: test_export_empty | An empty file exports only the header row. | There is no export command. |

## Docs
- `README.md`: the export command.

## Flow
- shell (frontend, existing) -> export command (backend, new, step 1): report.py export
- spreadsheet (frontend, existing) -> export command: GET /export.csv while report.py export --serve runs
- export command -> sales data (data, existing): load(DATA_FILE)
- export command -> csv writer (backend, existing, step 2): quotes every field

## Contract
- **Endpoint:** GET /export.csv
- **Request (frontend):** a spreadsheet's import from URL, while `report.py export --serve` runs
- **Response (backend):** the rows as CSV with a header row

## Requirement coverage
| Requirement | Steps | Tests or eval.md rows |
|---|---|---|
| 1 | 1 | rows 1, 1b |
| 2 | 2, 3 | test_export_quotes, row 2 |
| 3 | 1, 3 | test_export_empty, row 3 |
| 4 | 4 | row 4 |

## Risks and open questions
- A large data file is read into memory at once (step 1).
- A script outside the repo that imports `app/legacy_csv.py` would break (steps 1, 2).

## Changes in round 2
- Step 1: export calls load() with DATA_FILE instead of opening the file itself (answers L1)
- Step 3: the tests cover a name with a quote, not only one with a comma (answers T2)
MD
  d="$task/plan-review/round-1"; mkdir -p "$d"
  for f in architecture patterns docs; do echo 'Summary: 0 issues found. Ready to land.' > "$d/$f.md"; done
  cat > "$d/logic.md" <<'MD'
Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/csv-export/plan.md:15 — Pattern Category: Ignored argument
Confidence: 70
ID: L1
Mechanism: step 1 opens data/sales.json itself, so `export tests/data/two.json` would print the default file; app/report.py:8 load(path) already reads DATA_FILE.
MD
  cat > "$d/tests.md" <<'MD'
Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/csv-export/plan.md:31 — Pattern Category: Untested quote character
Confidence: 65
ID: T2
Mechanism: step 3 tests a name with a comma only; requirement 2 also names a quote, which csv.writer doubles.
MD
  cat > "$d/candidates.md" <<'MD'
Summary: 2 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/csv-export/plan.md:15 — Pattern Category: Ignored argument
Confidence: 70
ID: L1
Mechanism: step 1 opens data/sales.json itself, so `export tests/data/two.json` would print the default file; app/report.py:8 load(path) already reads DATA_FILE.

[IMPORTANT] .tasks/csv-export/plan.md:31 — Pattern Category: Untested quote character
Confidence: 65
ID: T2
Mechanism: step 3 tests a name with a comma only; requirement 2 also names a quote, which csv.writer doubles.
MD
  cp "$d/candidates.md" "$d/votes.md"
  cp "$d/candidates.md" "$d/survivors.md"
  record
  state set plan_rounds 1
  state log <<'MD'

## Plan round 1
Summary: 2 IMPORTANT, 0 NIT, 0 PRE-EXISTING. Ignored argument and Untested quote character: the planner revised steps 1 and 3.
MD
  "$bin/quorum-render-plan" --task "$slug" >/dev/null || die "quorum-render-plan failed"
else
  cat > "$task/plan.md" <<'MD'
# Plan: csv-export

## Steps
1. **The export command** — `app/report.py` · requirements: 1, 2, 3
   - Reuses: `app/report.py:12` load(path) reads DATA_FILE; export must call it with the argument, not the default.
   - Convention: the standard library's `csv.writer`, as research.md recommends.
2. **Tests for quoting and the empty file** — `tests/test_report.py` · requirements: 2, 3
   - Reuses: the fixtures in `tests/data/`.
3. **The README names export** — `README.md` · requirements: 4
   - Reuses: the Commands list.

## Tests
- `test_export_quotes`: fails today because there is no export command.
MD
  for n in 1 2; do
    d="$task/plan-review/round-$n"; mkdir -p "$d"
    for f in logic architecture docs; do echo 'Summary: 0 issues found. Ready to land.' > "$d/$f.md"; done
  done
  cat > "$task/plan-review/round-1/patterns.md" <<'MD'
Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/csv-export/plan.md:5 — Pattern Category: Duplicate loader
Mechanism: the plan reads data/sales.json with its own open() call; app/report.py:12 load() already does this.
MD
  cp "$task/plan-review/round-1/patterns.md" "$task/plan-review/round-1/candidates.md"
  cp "$task/plan-review/round-1/patterns.md" "$task/plan-review/round-1/votes.md"
  cp "$task/plan-review/round-1/patterns.md" "$task/plan-review/round-1/survivors.md"
  echo 'Summary: 0 issues found. Ready to land.' > "$task/plan-review/round-2/patterns.md"
  for f in candidates votes survivors; do echo 'Summary: 0 issues found. Ready to land.' > "$task/plan-review/round-2/$f.md"; done
  record
  state set plan_rounds 2
  state set plan_approved 2026-11-08
  state set status BUILDING
  state log <<'MD'

## Plan round 1
Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING. Duplicate loader: the planner now reuses load().

## Plan round 2
Summary: 0 issues found. Approved 2026-11-08.
MD
fi

if [ "$stage" != plan ]; then
  # -------------------------------------------------------------- the build (stage 3)
  git switch -q -c "feat/$slug"
  state set base_sha "$(git rev-parse HEAD)"
  python3 - <<'PY'
p = "app/report.py"
s = open(p, encoding="utf-8", newline="").read()
s = s.replace("import json\n", "import csv\nimport json\n", 1)
open(p, "w", encoding="utf-8", newline="").write(s)
PY
  # shellcheck disable=SC2016  # the backticks are literal Markdown
  printf '\n- `python3 app/report.py export [DATA_FILE]`: the rows as CSV\n' >> README.md
  printf '"""Helpers for report.py."""\n\nCSV_LINE_END = "\\r\\n"\n' > app/util.py
  commit "Add the export command"
  record
  cat > "$task/proof-build.md" <<MD
Proof: $slug at $(git rev-parse --short HEAD)
Result: 1 FAIL

| # | Check | Result | Evidence |
|---|---|---|---|
| fast | bash .claude/hooks/verify-completion.sh | PASS | "All checks passed." |
| 1 | python3 app/report.py export data/sales.json | PASS | header and 12 rows |
| 1b | python3 app/report.py export tests/data/two.json | FAIL | 12 rows; expected 2 |
| 2 | python3 -m pytest tests -k export_quotes | PASS | 1 passed |
| 3 | python3 app/report.py export tests/data/empty.json | PASS | header only |
| 4 | grep -n 'export' README.md | PASS | README.md:14 |

## Failures
### 1b Honors DATA_FILE
Command: python3 app/report.py export tests/data/two.json
Output (last 30 lines):
region,customer,amount
(12 rows)

Working tree unchanged: yes
MD
  state set status IN_REVIEW

  # -------------------------------------------------------------- code review round 1 (stage 4)
  r1="$task/review/round-1"; mkdir -p "$r1"
  cat > "$r1/logic.md" <<'MD'
Summary: 2 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[IMPORTANT] app/report.py:41 — Pattern Category: Ignored argument
Mechanism: export calls load() with no path, so `export tests/data/two.json` prints data/sales.json instead.

[IMPORTANT] app/report.py:44 — Pattern Category: CSV formula injection
Security: injection
Mechanism: a customer named `=HYPERLINK(...)` is written as is, so a spreadsheet runs it as a formula.

[NIT] app/report.py:44 — the writer's lineterminator could be a named constant.
MD
  cat > "$r1/architecture.md" <<'MD'
Summary: 0 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[NIT] app/report.py:38 — export and summary could share the argument parsing.
MD
  # a diff-mode round runs no pattern auditor; the docs auditor runs because the range changes README.md, and the
  # Test Adequacy Hunter because it changes code
  echo 'Summary: 0 issues found. Ready to land.' > "$r1/docs.md"
  echo 'Summary: 0 issues found. Ready to land.' > "$r1/tests.md"
  cat "$r1/logic.md" "$r1/architecture.md" > "$r1/candidates.md"
  cat > "$r1/votes.md" <<'MD'
Summary: 2 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[IMPORTANT] app/report.py:41 — Pattern Category: Ignored argument
Mechanism: export calls load() with no path, so `export tests/data/two.json` prints data/sales.json instead.

[IMPORTANT] app/report.py:44 — Pattern Category: CSV formula injection
Security: injection
Mechanism: a customer named `=HYPERLINK(...)` is written as is, so a spreadsheet runs it as a formula.

[NIT] app/report.py:44 — the writer's lineterminator could be a named constant.

## Dropped
DROP [NIT] app/report.py:38 — (c) style preference; the plan keeps the commands separate.
MD
  "$bin/quorum-findings" cap 2 "$r1/votes.md" > "$r1/survivors.md"
  state set round 1
  state push round_shas "$(git rev-parse --short HEAD)"
  state log <<'MD'

## Round 1
Summary: 2 IMPORTANT, 1 NIT, 0 PRE-EXISTING. Ignored argument and CSV formula injection (security). Sent to the builder.
MD
  printf '\n# export honors DATA_FILE\n# export escapes cells that start with = + - @\n' >> app/report.py
  commit "Honor DATA_FILE and escape formula cells in export"
  # the dashboard shows a fix as awaiting re-review when the list is newer than the round's survivors.md
  touch -t 202001010000 "$r1/survivors.md"
  record

  # -------------------------------------------------------------- code review round 2
  r2="$task/review/round-2"; mkdir -p "$r2"
  echo 'Summary: 0 issues found. Ready to land.' > "$r2/logic.md"
  cat > "$r2/architecture.md" <<'MD'
Summary: 0 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[NIT] app/report.py:52 — the DATA_FILE default is repeated in two places.
MD
  state set round 2
  record

  if [ "$stage" != review ]; then
    echo 'Summary: 0 issues found. Ready to land.' > "$r2/tests.md"
    cat "$r2/architecture.md" > "$r2/candidates.md"
    cat "$r2/architecture.md" > "$r2/votes.md"
    "$bin/quorum-findings" cap 2 "$r2/votes.md" > "$r2/survivors.md"
    state set status CONVERGED
    state log <<'MD'

## Round 2
Summary: 0 IMPORTANT, 1 NIT, 0 PRE-EXISTING. Converged.
MD

    # ------------------------------------------------------------ blind test run 1 (stage 5)
    mkdir -p "$task/blind"
    state set status BLIND-TEST
    state incr blind_runs >/dev/null
    record
    cat > "$task/blind/blind-1.md" <<'MD'
Goal: Export the sales data to a CSV file and open it
Result: REACHED

Blockers: none

Friction:
- FRICTION: ran `report.py --help` — export is listed, but without an example of writing to a file
- FRICTION: ran `report.py export > out.csv` — no message says the export finished

Steps:
1. python3 app/report.py --help → export listed
2. python3 app/report.py export > out.csv → 13 lines, opens in a spreadsheet with 3 columns
MD
    cat > "$task/blind/triage-1.md" <<'MD'
Triage: csv-export, 2 friction items

CAUSED:

RELATED:
- "no example of writing to a file" — the help text predates this change; follow-up drafted

UNRELATED:
- "no message says the export finished" — printing to stdout is the CLI's convention

Follow-up drafts:
### Add usage examples to report.py --help
The help lists commands without examples, so a first-time user guesses how to save a file.
MD
    state log <<'MD'

## Blind run 1
Reached the goal. 0 blockers, 2 friction (0 caused by this change). Security pass: skipped (MEDIUM).
MD
  fi
fi

if [ "$stage" = "done" ]; then
  # -------------------------------------------------------------- the summary and the PR (stages 7 and 8)
  record
  cat > "$task/proof-final.md" <<MD
Proof: $slug at $(git rev-parse --short HEAD)
Result: ALL PASS

| # | Check | Result | Evidence |
|---|---|---|---|
| fast | bash .claude/hooks/verify-completion.sh | PASS | "All checks passed." |
| 1 | python3 app/report.py export data/sales.json | PASS | header and 12 rows |
| 1b | python3 app/report.py export tests/data/two.json | PASS | header and 2 rows |
| 2 | python3 -m pytest tests -k export_quotes | PASS | 1 passed |
| 3 | python3 app/report.py export tests/data/empty.json | PASS | header only |
| 4 | grep -n 'export' README.md | PASS | README.md:14 |

## Requirements
| Req | Verdict | Evidence |
|---|---|---|
| 1 | MET | rows 1, 1b pass; \`app/report.py:41\` export_csv() is called from main() at \`app/report.py:58\` |
| 2 | MET | row 2 passes; \`app/report.py:44\` writes through csv.writer, which quotes commas and quotes |
| 3 | MET | row 3 passes; \`app/report.py:43\` writes the header before the loop |
| 4 | MET | row 4: \`README.md:14\` lists \`export\` with its DATA_FILE argument |

Unrequested: none.

Working tree unchanged: yes
MD
  state set status AWAITING-HUMAN
  "$bin/quorum-active-task" --clear
  cat > "$task/pr.md" <<'MD'
Add a CSV export command (SALES-12)
---
## Summary
`report.py export [DATA_FILE]` prints the sales rows as RFC 4180 CSV.
MD
  sed -n '3,$p' "$task/pr.md" > "$task/pr-body.md"
  state set pr https://github.com/acme/sales-report/pull/42
  state log <<'MD'

## Stage 7
proof-final.md: ALL PASS. Waiting for your review.
MD
fi

# ---------------------------------------------------------------- another task, in its own worktree
other=summary-dollars
mkdir -p ".tasks/$other"
"$bin/quorum-state" --task "$other" init LOW BUILDING
# shellcheck disable=SC2016  # the backticks are literal Markdown
printf '# Show summary totals as dollars\n\n## Requirements\n1. `report.py summary` prints each total as dollars.\n' > ".tasks/$other/rd.md"
"$bin/quorum-state" --task "$other" set plan_approved 2026-11-09
"$bin/quorum-branch" start "$other" --worktree >/dev/null

# ---------------------------------------------------------------- the map csv-export came from (--map)
if [ "$map" = 1 ]; then
  m() { "$bin/quorum-map" --map csv-everywhere "$@" >/dev/null; }
  m init "Export the sales rows everywhere"
  python3 - <<'PY'
p = ".tasks/map-csv-everywhere/map.md"
s = open(p, encoding="utf-8", newline="").read()
s = s.replace("## Destination\n\n", "## Destination\n\nEvery place that shows the sales rows can export them, with each task ready to spec.\n\n", 1)
open(p, "w", encoding="utf-8", newline="").write(s)
PY
  m new grilling "Which formats count as everywhere" "Is CSV enough, or do users also need a spreadsheet file or a PDF?"
  m new research "How spreadsheets treat formula cells" "Which leading characters make a spreadsheet run a cell as a formula?"
  m new grilling "A PDF export" "Should the export also print a PDF of the rows?"
  m new grilling "Where the web page's export button goes" "Should the button sit above the table or in its menu?"
  m new research "How large a download the browser handles" "How many rows can one download hold before the browser struggles?"
  m block 04 01
  m block 05 04
  m claim 01
  m resolve 01 user "CSV everywhere first; a spreadsheet file can wait" "CSV, from the CLI and the web page. A spreadsheet file can wait for a later map."
  m claim 02
  m resolve 02 agent "A leading = + - or @ runs as a formula, so quote it" "Spreadsheets run a cell as a formula when it starts with =, +, - or @. Prefix such a cell with a quote."
  m rule-out 03 "Nobody asked for a PDF; printing the CSV covers it"
  m claim 04
  cat > .tasks/map-csv-everywhere/tasks.md <<'MD'
1. Export the sales rows as CSV · tier: MEDIUM · blocked by: none · decisions: 01, 02
2. Add an export button to the web page's sales table · tier: MEDIUM · blocked by: 1 · decisions: 01
3. Quote formula cells in the summary output · tier: LOW · blocked by: none · decisions: 02
MD
  state set map csv-everywhere
  state set map_task 1
fi

echo "Demo repo ready at $dest (stage: $stage, status: $(state get status))."
[ "$stage" != plan ] || echo "Its ticket is at $dest/$task/ticket.md."
[ "$stage" != plan ] || echo "Its plan page is at $dest/$task/plan.html."
echo "Open it with the dashboard:  cd $dest && claude --plugin-dir $repo"
echo "Quorum commands from this checkout: $bin"
# shellcheck disable=SC2016  # $PATH is printed as is, for the user's shell
printf 'To use them in a shell: export PATH="%s:$PATH"\n' "$bin"
