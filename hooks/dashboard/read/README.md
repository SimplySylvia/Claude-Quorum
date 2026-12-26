# read

Reads `.tasks/` and git's own files. Nothing here writes a file or changes what the dashboard remembers.

| File | What it reads |
|---|---|
| `files.ts` | Where `.tasks/` and the git folder are, the active task, HEAD, and a folder's files |
| `snapshot.ts` | A task's folder, as one `Snapshot` |
| `rounds.ts` | A task's review rounds, and the round running now |
| `reviews.ts` | The standalone reviews (`/quorum:review`) |
| `map.ts` | A map's folder, and which map to show |
| `task-page.ts` | What the task's own page shows beyond its `Snapshot` |
| `review-page.ts` | What the Review panel shows beyond its `Snapshot`: each round's reports, the proof's evidence, a first-time user's steps |
| `reading-pages.ts` | The files behind the page of a map, a review or a research report, when it's opened |
| `home.ts` | Every task and map, what was left for later, and how the folder is set up |
| `sessions.ts` | This session's run marker, and the tasks other sessions and folders hold |
