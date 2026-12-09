# Plan: Export a report as CSV, streamed from the server (REP-142)

- **Slug:** `stream-report-export`
- **Risk tier:** HIGH
- **Approach:** A **streaming export endpoint** on the server, `GET /api/reports/:id/export.csv`, and an **Export**
  link in the toolbar that points the browser at it, chosen over two other options in `research.md`. The server
  streams rows from a database cursor as CSV lines, so a 1M-row report never sits in memory; the browser downloads
  through a plain `<a download>` link, so the tab never holds the file either; one contract in
  `shared/api/reports.ts` is used by both sides.

## At a glance
- **Decide:** Include the report's **comments**? The plan leaves them out: they need a second query per row (ticket AC7). (recommended: leave them out, as REP-150)

## Steps
1. **Read report rows through a server-side cursor** — `server/db/cursor.ts`, `server/reports/query.ts` · requirements: 4
   - Why: add `reportRows(db, reportId, cols)`, an async generator over a **server-side cursor** that reads 500 rows
     at a time and closes the cursor when the stream ends or fails. Big reports reach **1M rows**; a cursor keeps
     memory flat however long the report is.
   - Depends on: none
   - Reuses: `server/reports/query.ts:22` `buildReportQuery()`
   - Convention: cursors close in `finally`, as `server/db/pool.ts:48` does.
   - Trade-off: holds a database connection open for the length of the download.
   - Commit: Add reportRows: read report rows through a 500-row server-side cursor
   - Kind: data
   - Sketch:
     ```ts
     export async function* reportRows(db: Db, reportId: string, cols: ColumnId[]) {
       // a server-side cursor: rows arrive 500 at a time, never all at once
       const cursor = db.query(buildReportQuery(reportId, cols)).cursor(500)
       try {
         for await (const batch of cursor) yield* batch
       } finally {
         await cursor.close()
       }
     }
     ```
2. **Stream rows out as CSV lines** — `server/export/csv.ts` · requirements: 1, 2
   - Why: add `toCsvStream(cols, rows)`, which yields the header line, then one **quoted** line per row, with
     **formula-like cells** prefixed by a single quote. A generator lets the route **stream** each line as it's
     made, instead of building the whole file.
   - Depends on: none
   - Reuses: nothing streams CSV today.
   - Convention: RFC 4180 quoting.
   - Commit: Add toCsvStream: stream quoted CSV lines with formula cells neutralised
   - Kind: backend
   - Sketch:
     ```ts
     export async function* toCsvStream(cols: Column[], rows: AsyncIterable<Row>) {
       yield cols.map(c => quote(c.label)).join(',') + '\r\n'
       for await (const r of rows)
         yield cols.map(c => quote(neutralise(String(r[c.id] ?? '')))).join(',') + '\r\n'
     }
     ```
3. **Add the export endpoint, authorized first** — `server/export/route.ts`, `server/routes/reports.ts` · requirements: 3, 4, 6
   - Why: the route finds the report, **checks `canView` first**, validates `columns`, sets the CSV headers and file
     name, then pipes `toCsvStream` into the response, and the old `GET /api/reports/:id/rows` route, which returned
     every row as JSON, goes. The server already holds the data and the permission check, so the browser **never
     loads a big report**.
   - Depends on: steps 1, 2
   - Reuses: `server/auth/canView.ts` `canView()`
   - Convention: routes answer 4xx with `sendStatus` (`server/routes/README.md`).
   - Trade-off: a slow client keeps the cursor open; the route sets a **5-minute timeout**.
   - Commit: Add GET /api/reports/:id/export.csv, authorized before any rows are read
   - Kind: backend
   - Diff: `server/routes/reports.ts`
     ```diff
      router.get('/api/reports/:id', getReport)
     -router.get('/api/reports/:id/rows', async (req, res) => {
     -  // loads every row into memory: replaced by the streaming export
     -  const rows = await reports.allRows(req.params.id)
     -  res.json(rows)
     -})
     +router.use(exportRoutes)   // GET /api/reports/:id/export.csv
     ```
   - Sketch:
     ```ts
     router.get('/api/reports/:id/export.csv', async (req, res) => {
       const report = await reports.find(req.params.id)
       if (!report) return res.sendStatus(404)
       if (!canView(req.user, report)) return res.sendStatus(403)  // before any rows
       const cols = parseColumns(req.query.columns, report)         // 400 on unknown ids
       res.type('text/csv').attachment(fileName(report, req.user.timeZone))
       Readable.from(toCsvStream(cols, reportRows(db, report.id, cols))).pipe(res)
     })
     ```
4. **Add the Export link and the shared contract** — `shared/api/reports.ts`, `web/src/report/ExportButton.tsx`, `web/src/report/Toolbar.tsx`, `web/src/report/exportCsvClient.ts` (delete), `web/src/report/exportCsvClient.test.ts` (delete) · requirements: 5
   - Why: add `exportUrl(id, columns)` to `shared/api/reports.ts` and an `ExportButton` that renders a **download
     link** to it with the visible column ids, mounted in the `Toolbar`; the old client-side export, which loaded
     every row into the tab, goes with its test. A plain `<a download>` lets the **browser stream the file to
     disk**; a `fetch` would buffer it in the tab first.
   - Depends on: step 3
   - Reuses: `web/src/ui/buttonClass.ts`
   - Convention: toolbar actions are icon plus label (`REVIEW.md` §3).
   - Trade-off: no progress bar in the page: the browser shows its own download progress.
   - Commit: Add the Export link to the report toolbar, pointing at the export endpoint
   - Kind: frontend, backend
   - Diff: `web/src/report/Toolbar.tsx`
     ```diff
     -  const onExport = async () => {
     -    const res = await fetch(`/api/reports/${report.id}/rows`)
     -    downloadBlob(toCsvClient(await res.json()), 'report.csv')
     -  }
        return (
          <Bar>
     -      <IconButton icon={<Download />} onClick={onExport} />
     +      <ExportButton report={report} visibleColumns={visibleColumns} />
          </Bar>
     ```
   - Sketch:
     ```tsx
     // shared/api/reports.ts
     export const exportUrl = (id: string, cols: ColumnId[]) =>
       `/api/reports/${id}/export.csv?columns=${cols.join(',')}`

     // web/src/report/ExportButton.tsx
     <a href={exportUrl(report.id, visibleColumns)} download
        className={buttonClass} aria-label={collapsed ? 'Export' : undefined}>
       <Download /> {!collapsed && 'Export'}
     </a>
     ```
5. **Run both test jobs when shared code changes** — `.github/workflows/ci.yml` · requirements: 7
   - Why: make `server-tests` and `web-tests` both run on changes under `shared/`, and add `server/export/` to the
     server job. A change under `shared/` affects **both sides**, so both test jobs must run on it.
   - Depends on: steps 2, 3, 4
   - Reuses: the existing `server-tests` and `web-tests` jobs.
   - Trade-off: every `shared/` change now runs both jobs, a few minutes more CI.
   - Commit: Run server and web tests when shared/ changes
   - Kind: ci
   - Sketch:
     ```yaml
     server-tests:
       paths: ["server/**", "shared/**"]
     web-tests:
       paths: ["web/**", "shared/**"]   # shared/ now runs both
     ```
6. **Document the export endpoint** — `docs/api.md`, `CHANGELOG.md` · requirements: 8 · mechanical
   - Why: an **Export** section in `docs/api.md` (request, auth, responses), and an `Unreleased` line in
     `CHANGELOG.md`.
   - Depends on: steps 3, 4
   - Commit: Document the CSV export endpoint in docs/api.md and CHANGELOG.md
   - Kind: docs

## Tests
| Requirement | Test (file and name) | What it asserts | Why it fails without the change |
|---|---|---|---|
| 4 | `server/db/cursor.test.ts`: reads in batches | A 1M-row report never holds more than 500 rows in memory. | `reportRows` doesn't exist. |
| 1 | `server/export/csv.test.ts`: quotes delimiters | A field with a comma, quote or newline comes back quoted. | `toCsvStream` doesn't exist. |
| 2 | `server/export/csv.test.ts`: neutralises formula cells | `=SUM(A1)` is written as `'=SUM(A1)`. | Cells are written raw. |
| 3 | `server/export/route.test.ts`: returns 403 without access | A user who can't view the report gets 403 and no rows are read. | The route doesn't exist. |
| 6 | `server/export/route.test.ts`: names the file | `Content-Disposition` names `q3-revenue-2026-11-19.csv`. | The route doesn't exist. |
| 5 | `web/src/report/ExportButton.test.tsx`: links to the export | The link's `href` is `exportUrl(id, visible columns)` and it has `download`. | There is no link. |
| 5 | `web/src/report/ExportButton.test.tsx`: has a name when collapsed | The collapsed link's accessible name is "Export". | The icon-only link has no name. |

## Docs
- `docs/api.md` (new **Export** section): request, auth, responses 200/400/403/404, the file name format.
- `CHANGELOG.md` (Unreleased): "Export a report as CSV".

## Accessibility
- Export link: native `a` with `download` · name **"Export"** at every width · keyboard: Tab, Enter · focus ring from `buttonClass`.

## Security
- **A signed-in user**: may request any report id · `canView` checked **before** rows are read (step 3).
- **The `columns` parameter**: may name any column · **validated against the report's columns**, 400 otherwise (step 3).
- **A report cell**: may start with `=`, `+`, `-` or `@` · escaped in `toCsvStream` (step 2).

## Lessons
- `REVIEW.md` §6: check permissions **before** opening resources → step 3.
- `REVIEW.md` §6: icon-only controls need a name → step 4's collapsed test.

## Checks changes
- `.github/workflows/ci.yml`: both test jobs run on `shared/` changes, and the server job runs `server/export/`.

## Flow
- Toolbar (frontend, existing) -> ExportButton (frontend, new, step 4): click
- ExportButton -> GET /export.csv (backend, new, step 3): HTTP GET
- GET /export.csv -> reportRows() (data, new, step 1): canView, then open
- report_rows table (data, existing) -> reportRows(): SELECT
- reportRows() -> toCsvStream() (backend, new, step 2): row stream
- toCsvStream() -> Browser download (frontend, existing): text/csv stream

## Contract
- **Endpoint:** GET /api/reports/:id/export.csv?columns=<ids>
- **Auth (backend):** session cookie. 403 unless `canView(user, report)`, checked before any rows are read; 404 if the report doesn't exist.
- **Request (backend):** `columns`, comma-separated column ids, each checked against the report's columns; an unknown id gives 400.
- **Response (backend):** 200 `text/csv; charset=utf-8`, streamed; `Content-Disposition: attachment; filename="<title>-<date>.csv"`.
- **Frontend (frontend):** `ExportButton` renders `<a href={exportUrl(id, columns)} download>`; no `fetch`, so the browser streams the file to disk.
- **Shared (shared):** `exportUrl()` and the `ColumnId` type live in `shared/api/reports.ts`, imported by both sides.

## Requirement coverage
| Requirement | Steps | Tests or eval.md rows |
|---|---|---|
| 1 | 2 | quotes delimiters |
| 2 | 2 | neutralises formula cells |
| 3 | 3 | returns 403 without access |
| 4 | 1, 3 | reads in batches |
| 5 | 4 | links to the export, has a name when collapsed |
| 6 | 3 | names the file |
| 7 | 5 | eval.md: CI run on the PR |
| 8 | 6 | eval.md: docs check |

## Risks and open questions
- A slow download **holds a DB connection** open until it ends or times out (step 1).
- A permission check after the cursor opens would **leak rows** to a 403'd user (step 3).
- Formula escaping changes how values starting with `-` look in the file (step 2).

## Changes in round 2
- Step 3: the permission check moves before the cursor opens: `canView` now runs **before** `reportRows` opens a cursor (answers S1)
- Step 4: Export is a plain download link, not fetch: `ExportButton` is an `<a download>`, so the browser streams to disk (answers A2)
