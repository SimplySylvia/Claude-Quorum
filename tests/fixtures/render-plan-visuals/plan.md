# Plan: Export jobs

- **Slug:** `export-jobs`
- **Risk tier:** HIGH
- **Approach:** Four steps: the export button, the export api, the job queue and the docs. The button and the docs can be built at the same time.

## Steps
1. **Add the export button** — `web/ExportButton.tsx`, `shared/export.ts` · requirements: 1
   - Why: <pre><code>def shown(): return 1</code></pre> the button starts an export.
   - Depends on: none
   - Commit: Add the export button
   - Sketch:
     ```python
     def export(rows):
         return rows[:10]
     ```
   - Diff: `web/ExportButton.tsx`
     ```diff
      export function ExportButton() {
     -  return null
     +  return <button>Export</button>
      }
     ```
2. **Serve the export api** — `server/export.js` · requirements: 1, 2
   - Why: the api takes the button's request and starts a job.
   - Depends on: step 1
   - Commit: Serve the export api
   - Kind: backend
   - Sketch:
     ```js
     function exportJobs(rows) {
       return rows.slice(0, 10)
     }
     ```
3. **Queue the export jobs** — `server/queries/jobs.js`, `app/old.py` (delete), `assets/logo.png` (delete) · requirements: 3
   - Why: a long export runs as a job, and the old exporter goes.
   - Depends on: step 2
   - Commit: Queue the export jobs
   - Sketch:
     ```cobol
     DISPLAY "EXPORT DONE".
     ```
4. **Document the export** — `docs/export.md`, `.github/workflows/ci.yml` · requirements: 4
   - Why: people find the export from the guide, and CI checks the guide.
   - Depends on: none
   - Commit: Document the export

## Tests
| Requirement | Test (file and name) | What it asserts | Why it fails without the change |
|---|---|---|---|
| 1 | `web/ExportButton.test.tsx`: the button starts an export | A click posts to the export api. | There is no button. |
| 3b | `server/queries/jobs.test.js`: a job is queued | The export is queued as one job. | There is no queue. |

## Flow
- web form (frontend, existing, step 1) -> export api (backend, new, step 2): POST /export
- export api -> job queue (data, new, step 3): enqueue
- export api -> audit log (data, existing): log request
- job queue -> audit log: job done
- export api -> mailer (client, new): send link
- mailer -> inbox: delivers
- job queue -> export api: status

## Contract
- **Endpoint:** POST /export
- **Request (frontend):** the filters the form holds
- **Job (backend):** the job id and its status
- **Export row (shared):** one row of the export, with its columns
- **Rate limit:** one export a minute per person
