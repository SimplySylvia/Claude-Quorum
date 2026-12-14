### Added

- **An Agents tab.** One live row per Quorum agent this session started: its role and lens, model, time, tokens and
  calls, the current call with the two before it, and once it ended, the first line of its saved report. A running
  agent with no step for 90 s reads `quiet 95s since Bash` in amber.
- **An agent's log.** Press a row to unfold its last 20 calls and its latest answer. Every call's argument and every
  answer are masked before the dashboard keeps them, and the log is never written to a file.
- **A Files tab.** The task's file tree has a tab of its own.

### Changed

- **The dashboard opens as four tabs.** `Quorum │ Plan │ Agents │ Files`, in that order, at a session's start and at
  each `/quorum:*` command. Plan is there only while the task is PLANNING or BUILDING. A tab you close by hand stays
  closed until `/quorum-dashboard`, the **Dashboard** button or a new session reopens it. Closing the Quorum tab
  closes the others, but Plan stays while the plan question is open.
- **The file tree moved to the Files tab.** The Quorum tab shows an Agents line and a Files line under the Now card
  instead.
- **`/quorum-dashboard` reopens missing tabs.** It opens the tabs that are missing, or closes every tab when all are
  up. The **Dashboard** button opens the missing tabs too, and never closes one.
