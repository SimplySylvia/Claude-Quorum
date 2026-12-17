### Added

- **`hooks/prompt-adopt.sh`, which picks the task back up after a clear.** At the first prompt after a `/clear` (the
  second in the desktop app), it moves the cleared session's task pointer, run marker and map marker to the new
  session and says what carried over, for example
  `Cleared 42 requests · my-task carried over at IN_REVIEW · next /quorum:review-loop`. It also writes the cleared
  session's usage row.
- **`quorum-active-task --adopt [--by <command>]`.** The same pickup at the first Quorum command, for when the hook
  hasn't made it. The stages and `/quorum:run` call it, `quorum-run enter` and `quorum-map enter` make it too, and
  its line ends `· found by <command>`.
- **The run marker saves the run's settings.** `quorum-run enter` saves the run's flags, and the new
  `quorum-run slug`, `quorum-run stage` and `quorum-run saved` save and print the task and the stage count. After a
  clear, `/quorum:run` with no flags goes on with the same task, flags and count.
- **A `simplified` key in `state.md`.** `/quorum:simplify-diff` records the commit it ran on, and `/quorum:run`
  skips the pass while the branch tip is unchanged.

### Changed

- **A clear keeps the task.** On a clear, `hooks/session-end.sh` no longer removes the session's task pointer, run
  marker and map marker, and writes no usage row, so the task, the run guard and the map guard go on in the new
  session. Other session ends clean up as before, and a resume still needs `quorum-active-task --set`.
