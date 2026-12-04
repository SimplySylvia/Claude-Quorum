# Export the report as CSV

- **Slug:** `report-csv`
- **Risk tier:** HIGH

## Requirements
1. **A CSV route.** The report has a CSV route.
2. **Quoting.** Fields with commas are quoted.
3. **Header row.** The first row names the columns.
4. **Encoding.** The file is UTF-8.

## Ticket criteria
- AC1 → 1, 2
- AC2 → 3
- AC3 → left out: not in this release

## Non-goals
- No Excel export.
