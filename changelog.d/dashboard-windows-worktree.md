### Fixed

- **On Windows, the dashboard of a session inside a task's worktree shows that task.** Git for Windows names a
  worktree's git dir as `C:/…`, which the dashboard took for a relative path, so it found neither the task's branch
  nor the main working tree's `.tasks/`, and showed "No active Quorum task".
