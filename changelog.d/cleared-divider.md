### Added

- **A divider in the desktop app after a clear that keeps the task.** It reads
  `Cleared <N> requests · <slug> carried over at <stage> · next <command>`. The adoption now writes
  `.tasks/.cleared-sessions/<id>`, which the divider reads. The terminal keeps the hook's line.
