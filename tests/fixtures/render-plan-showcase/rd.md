# Export a report as CSV, streamed from the server (REP-142)

- **Slug:** `stream-report-export`
- **Risk tier:** HIGH. It adds an endpoint that reads report data behind a permission check.
- **UI change:** yes. An Export control in the report toolbar.
- **Ticket:** REP-142 · https://linear.app/example/issue/REP-142 · snapshot 2026-11-18 in ticket.md

## Goal
Analysts can download the report they're viewing as a CSV file a spreadsheet opens, however big the report is.

Today they copy report tables by hand, and the biggest reports time out the page.

## Requirements
1. **Export writes the visible columns.** Export writes every visible column of the report, all rows, as CSV.
2. **Formula cells are neutralised.** A cell starting with `=`, `+`, `-` or `@` is written so a spreadsheet won't
   run it as a formula.
3. **Only viewers can export.** Only a user who can view the report can export it; anyone else gets 403.
4. **Big reports stream.** A report of 1M rows exports without loading all rows into memory.
5. **The control has a name.** The toolbar shows an Export control with an accessible name at every width.
6. **The file is named.** The file is named after the report title and today's date in the user's time zone.
7. **CI runs the export tests.** CI runs the server and web export tests.
8. **Docs:** `docs/api.md` documents the export endpoint.

## Ticket criteria
- AC1 → 1, 5
- AC2 → 2
- AC3 → 4
- AC4 → 3
- AC5 → 6
- AC6 → 5
- AC7 → left out: comments need a second query per row; REP-150

## Non-goals
- No Excel or JSON output.
- No scheduled exports.

## Rollback plan (one step)
Revert the merge commit.

## User goal for the blind test
Open a report, export it, and open the downloaded file in a spreadsheet.
