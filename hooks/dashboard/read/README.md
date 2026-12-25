# read

Reads `.tasks/` and git's own files. Nothing here writes a file or changes what the dashboard remembers.

| File | What it reads |
|---|---|
| `files.ts` | Where `.tasks/` and the git folder are, the active task, HEAD, and a folder's files |
| `snapshot.ts` | A task's folder, as one `Snapshot` |
| `rounds.ts` | A task's review rounds, and the round running now |
| `reviews.ts` | The standalone reviews (`/quorum:review`) |
| `map.ts` | A map's folder, and which map to show |
| `sessions.ts` | This session's run marker, and the tasks other sessions and folders hold |
