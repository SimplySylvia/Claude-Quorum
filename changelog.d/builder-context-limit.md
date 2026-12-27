### Changed

- **A long build no longer carries its whole history.** Near 200,000 tokens, Claude Code summarizes the builder's context
  and the builder goes on from the summary, which keeps its instructions, its commits and the test runs its report
  quotes. It needs Claude Code 2.1.296 or later; an older one ignores the setting.
