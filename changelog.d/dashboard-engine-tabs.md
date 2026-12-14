### Added

- **An Agents tab.** One live row per Quorum agent this session started: its role and lens, the stage and round it
  works for (`plan r2`, `code r1`), model, time, tokens and
  calls, the current call with the two before it (a Bash command without its leading `cd <folder> &&`), and once it ended, the first line of its saved report. A running
  agent with no step for 90 s reads `quiet 95s since Bash` in amber.
- **An agent's log.** Press a row to unfold its last 20 calls and its latest answer. Every call's argument and every
  answer are masked before the dashboard keeps them, and the log is never written to a file.
- **A Files tab.** The task's file tree has a tab of its own.
- **Each tab names its keys.** A dim line in each tab says Shift+Tab reaches the tab row, Enter shows a tab, and
  ctrl+x x closes the tab you're in (on Quorum, the whole dashboard).

### Changed

- **The dashboard opens as four tabs.** `Quorum │ Plan │ Agents │ Files`, in that order, at a session's start and at
  each `/quorum:*` command. Plan is there only while the task is PLANNING or BUILDING. A tab you close by hand stays
  closed until `/quorum-dashboard`, the **Dashboard** button, its line in the Quorum tab or a new session reopens it. Closing the Quorum tab
  closes the others, but Plan stays while the plan question is open.
- **The file tree moved to the Files tab.** The Quorum tab shows an Agents line and a Files line under the Now card
  instead. A closed tab's line says `closed, press to reopen`; press its tab name to reopen it.

### Fixed

- **A running reviewer counts before it replies.** A reviewer that runs only on some tasks, such as the tests
  reviewer, is in the Now card's list and its `reviewers 0/5` count while it runs, not only once its reply exists.
- **An agent that goes on after its turn ended reads as running.** After `save-report.sh` blocks an agent's stop,
  the Agents line, the Agents tab and the voter's row show it running, not done or waiting.
- **`/quorum-dashboard` reopens missing tabs.** It opens the tabs that are missing, or closes every tab when all are
  up. The **Dashboard** button opens the missing tabs too, and never closes one.
