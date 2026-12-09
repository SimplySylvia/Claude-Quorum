# Export the sales rows as CSV (SALES-12)

- **Slug:** `csv-export`
- **Risk tier:** MEDIUM. It adds a command users run, and its output goes into spreadsheets.
- **UI change:** no. It's a CLI command.
- **Ticket:** acme/sales-report#12 · https://github.com/acme/sales-report/issues/12 · snapshot 2026-11-07 in ticket.md

## Goal
Users can run `report.py export` to get the sales rows as a CSV file they can open in a spreadsheet.

Today the only output is the `summary` table, so people copy numbers by hand.

## Requirements
1. **Export prints CSV.** `report.py export [DATA_FILE]` prints the rows of DATA_FILE (default `data/sales.json`)
   as RFC 4180 CSV with a header row.
2. **Fields are quoted.** A customer name with a comma or a quote is quoted, so every row has three columns.
3. **An empty file still has a header.** Exporting a file with no rows prints only the header row.
4. **Docs:** add `export` to the commands in `README.md`.

## Ticket criteria
- AC1 → 1, 3
- AC2 → 2
- AC3 → left out: a nightly run is a scheduler's job, not the CLI's; SALES-15

## Non-goals
- No Excel or JSON output.
- No filtering by region or date; that's SALES-14.
- No change to `summary`.

## Rollback plan (one step)
Revert the merge commit.

## User goal for the blind test
Export the sales data to a CSV file and open it, starting from `python3 app/report.py --help`.
