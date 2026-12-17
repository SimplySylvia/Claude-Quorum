### Added

- **`hooks/pre-compact.sh`, a PreCompact hook that tells the compactor what to keep.** On a typed or automatic
  compaction it asks the summary to keep, word for word, the task, its status and next step, where its state lives,
  the run's settings, the map's claimed tickets, and any question awaiting an answer. It never blocks, and it says
  nothing outside a Quorum session.

### Changed

- **The session start after a compaction repeats the task.** `hooks/session-laws.sh` adds a
  `Context compacted · <task> at <status> · next <command>` line after a compaction.
