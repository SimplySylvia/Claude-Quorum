### Added

- **A map task can build on a finished one that you haven't merged yet.** When nothing else is ready, `/quorum:run --map`
  starts the next task on top of a finished task that only waits for your review, at most three deep. The lower one merges
  first, and its PR comes first.
- **`--no-worktree`** builds a map's task in the main folder.

### Changed

- **Each task from a map gets its own worktree by default**, so a task that waits for you keeps its files while the run goes
  on with another.
