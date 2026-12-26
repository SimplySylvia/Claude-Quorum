### Changed

- **A short outage of Claude's service no longer stops a task.** An agent that was cut off is started again up to three times,
  after 30 seconds, 2 minutes and 5 minutes, and that doesn't count as a failed report. The builder is told what the earlier
  run left uncommitted. A usage limit still stops the step, with the time it resets.
