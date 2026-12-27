### Changed

- **Waiting for an agent's report takes one call.** `quorum-report-check --wait` waits for the file and checks it, and
  `--clear` makes room for the next one, so the main session no longer checks for the file again and again.
