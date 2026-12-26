# act

Does things. Most of these never throw: the dashboard only watches, so a failure leaves the last state on show.

| File | What it does |
|---|---|
| `refresh.ts` | Reads `.tasks/` again, keeps what changed, and announces what is worth interrupting for |
| `reread.ts` | The one more read after a turn or an agent ends in a run |
| `run-task.ts` | The task a run is on, and the queue that keeps two refreshes from deciding at once |
| `announce.ts` | Tells the person a run waits: a notification, else a toast |
| `pages.ts` | Which page the Quorum and Files panels show, and reading the home page |
| `tabs.ts` | Opens and closes the tabs as a set |
| `agents.ts` | Records Quorum's agents: start, steps, end, and their reports |
| `edits.ts` | Marks the file being edited |
| `skill-record.ts` | Records the command skill last started, and works out the badge |
| `lookups.ts` | Asks GitHub for the task's PR, and `bin/quorum-map` for a map's task states |
| `diffs.ts` | Runs git for a file's diff in the Files tab, in the terminal and the app, one at a time |
| `clear-offer.ts` | Shows and retires the `/clear` offer, the card that offers to go on after a clear and the stop card, and what their buttons and keys do |
| `divider.ts` | Places the divider after a clear that carried a task over |
| `comments.ts` | Saves your comments on files to `comments.tsv`, and puts them in the prompt |
| `notes.ts` | Saves a note to `plan-notes.md`. Notes and comments are all the dashboard writes |
| `prompt.ts` | Puts a command in the prompt, for the person to send |
| `read-marks.ts` | Marks a file as read, and finds the ones that changed since |
| `redraw.ts` | Asks the engine to draw again |
