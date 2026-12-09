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
