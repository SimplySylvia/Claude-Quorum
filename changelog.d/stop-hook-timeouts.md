### Added

- **A limit on the Stop hook's blocks.** The plugin option `stop_block_limit` sets how many times the Stop hook
  blocks before the task escalates (default 3, 1 to 10).

### Changed

- **The Stop hook retries a timeout once.** A timed-out check run gets one more run with up to twice the time, as
  far as the hook's own limit in `hooks.json` leaves room. Timeouts count in `stop_timeouts`, apart from failures
  in `stop_blocks`, and a run killed by a signal counts as a timeout. A pass resets both.
- **An escalation names its cause.** `state.md` records `escalated_cause` (`failed`, `timeout` or `killed`), the
  hook's log line names it, and the resume card and the dashboard's toast, Run card, announcement and next step
  say it. The dashboard's Checks section shows the Stop hook's timeouts beside its blocks.

### Fixed

- **A timed-out check run's whole process tree ends.** Each run starts in its own process group, which gets TERM,
  then KILL, also on Git Bash, which has no `pkill`. A TERM, HUP or INT to the hook ends the run's group too.
- **`verify_timeout_s` reads as a whole number in range.** A value above 1700 reads as 1700, `0` as 300, and
  `600.0` as 600. `08` reads as 8, with no shell error.
