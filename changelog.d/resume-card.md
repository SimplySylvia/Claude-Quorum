### Added

- **A stopped run ends with a resume card.** Every stop before the task is done, except a merge or a drafted PR,
  ends with a short card: the task's status, why it stopped, the command that resumes it, its branch and worktree,
  what is owed, and the last proof.
- **`/quorum:run <slug>` continues a task.** Name the task's slug to pick it up from a new session, in the main
  working tree or the task's worktree.
