### Added

- **`quorum-state index`.** It reads every task of the main working tree in one pass: one line per task with its
  kind, map, map task and status. See [Reference](guides/reference.md#state-index).

### Fixed

- **Finding a map's next task takes a fraction of a second, not many seconds.** `quorum-map tasks` and `next-task`
  started two `quorum-state` processes for every task folder in the repo, twice for each of the map's tasks. On an
  18-task map in a repo with 42 task folders, `next-task` took about 17 seconds, and longer as the repo kept more
  tasks. It now reads one `quorum-state index` per call and took 0.3 seconds there, with the same output. The
  dashboard's Tasks tab, which gives `quorum-map tasks` 15 seconds, no longer runs out of time on a map that size.
  A task stored as `MERGED` no longer asks `quorum-branch is-merged`, and a failed read of the tasks now stops
  `quorum-map` with one line, where it could have offered a started task as ready.
