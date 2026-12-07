# Export jobs

- **Slug:** `export-jobs`
- **Risk tier:** HIGH

## Requirements
1. **An export button.** The page has a button that starts an export.
2. **An export api.** The api takes the request and starts a job.
3. **A job queue.** A long export runs as a queued job.
4. **Docs.** The guide says how to export.
5. **A size limit.** An export holds at most 10 rows.

## Ticket criteria
- AC1 → 1, 2
- AC2 → 2, 3
- AC3 → left out: not in this release

## Non-goals
- No scheduled exports.
