### Changed

- **A question no longer stops a whole map.** When a task from a map waits for you, or ends, `/quorum:run` goes on with the
  map's next ready task and comes back to your question when nothing else is ready. `--step` and `--until` keep it on one.
- **`/quorum:run` with no request starts with what waits for you**, the oldest first, from any session. It closes nothing by
  itself.
