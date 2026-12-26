### Added

- **Two sessions on one map never start the same task.** `/quorum:run --map` and `/quorum:spec-and-eval --from-map` take the
  task before the spec is written, and the next session gets the next one. A task goes back when its session ends without
  starting it, or after a day.
