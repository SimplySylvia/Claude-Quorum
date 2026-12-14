### Added

- **A stopped run ends with a resume card.** A run that stops on a task before the task is done ends with a short
  card: the task's status, why it stopped, the command that resumes it, its branch and worktree, what is owed, and
  the last proof. A merge, a drafted PR, a stop before the task exists, a `/quorum:run <slug>` that can't continue
  the task, and a Stop-hook escalation at the run's turn end print no card.
- **`/quorum:run <slug>` continues a task.** Name the task's slug to pick it up from a new session, in the main
  working tree or the task's worktree.
