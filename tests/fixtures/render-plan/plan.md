# Plan: Export the report as CSV

- **Slug:** `report-csv`
- **Risk tier:** HIGH
- **Approach:** Four steps: the route first, then the writer, the column names and the docs. approach-positive-control.
  The writer follows the [docs](https://example.com/docs). The wrapped line ends approach-continuation-control.

## At a glance
- **Decide:** Ship the route behind a flag? (recommended: yes, off by default)

## Steps
1. **Add the CSV route** — `app/report.py`, `app/routes.py` · requirements: 1
   - Why: the report needs a route that answers with a file.
   - Depends on: none
   - Reuses: `app/report.py:12` load(path)
   - Convention: the standard library csv module, as research.md recommends.
   - Trade-off: slower on large reports, simpler to read.
   - Commit: Add the CSV route
   - Kind: backend
   - Sketch:
     ```python
     def export(rows):
         return rows
     ```
2. **Use the writer** — `app/report.py`, `tests/test_report.py`, `app/legacy.py` (delete), `assets/logo.png` (delete), `docs/unlisted.md` · requirements: 2
   - Why: the csv writer quotes commas. <pre><code>x = 1</code></pre>
   - Depends on: step 1
   - Commit: Quote fields with the csv writer
   - Kind: backend, tests
   - Diff: `app/report.py`
     ```diff
      def export(rows):
     -    return join(rows)
     +    return writer(rows)
     ```
3. **Name the columns** — `app/columns.py` · requirements: 3
   - Why: the first row names the columns.
   - Depends on: none
   - Commit: Name the columns
   - Kind: backend
4. **Document the route step-four-control** — `docs/export.md` · requirements: 3
   - Why: people find the route from the guide.
   - Depends on: step 3
   - Commit: Document the CSV route
   - Kind: docs

## Docs
- `docs/export.md`: the CSV route and its columns.

## Accessibility
- The download link is a native link with its file name as its text.

## Lessons
- A writer that joined fields by hand broke on commas (history.md).

## Checks changes
- `.github/workflows/ci.yml`: runs the new test file.

## Security
- **report rows**: written as CSV, never run.

## Flow
- browser (client, existing) -> report route (backend, new, step 1): GET /report.csv
- report route -> csv writer (library, existing): writes the rows

## Contract
- **Endpoint:** GET /report.csv
- **Response (backend):** the rows as CSV, with a header row

## Risks and open questions
- A large report is slow to build <table><tr><th>a</th></tr><tr><td>b</td></tr></table> (step 1).
- The docs may drift from the tests (steps 2, 4).
- A renamed column breaks old imports (step 3).
- A fourth risk the top three leave out (step 4).

## Changes in round 2
- Step 2: the writer quotes every field (answers L1)
- Tests: the empty report is covered, history-positive-control (answers T2)
