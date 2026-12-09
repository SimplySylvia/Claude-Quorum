Summary: 2 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/stream-report-export/plan.md:56 — Pattern Category: Permission checked after the resource opens
Confidence: 85
Security: authorization order
ID: S1
Mechanism: step 3's route opens the cursor before `canView` runs, so a 403'd user holds a DB connection, and an error path could leak rows.

[IMPORTANT] .tasks/stream-report-export/plan.md:88 — Pattern Category: Streaming defeated in the browser
Confidence: 80
ID: A2
Mechanism: step 4's `fetch` plus a `Blob` buffers the whole file in the tab, which defeats the streaming the server does.
