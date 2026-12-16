### Added

- **A count of the requests in a session's context.** `quorum-session requests [--check] [--gate N] [SESSION_ID |
  FILE]` prints how many API requests the session's context holds since its last compaction. `--check` exits 0 at or
  over the gate and 3 under it.
- **A `clear_gate` setting.** The number of requests a session's context must hold before a stage offers a `/clear`,
  default 30. 0 turns the offers off.
