### Fixed

- **A builder's report is no longer replaced by its one-line hand-back.** One hand-back fires two `SubagentStop`
  events, one as the builder's `Write` lands and one as the hand-back returns. The first kept the report and
  stamped `<path>.last-stop`; the second found the file no newer than that stamp, to the second, and saved the
  hand-back line over it, so `quorum-report-check` failed with `a bare hand-back (status line · path), not a
  report`. A stamp written at a stop that kept the file now carries that run's mark, and the same run's later
  stops keep the file instead of saving over it.
