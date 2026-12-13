### Added

- **The badge names what Quorum is doing.** Words such as `building 2/4`, `approve the plan` and `ready to
  build`, with a short form under 110 columns. The raw status is on the Task card.
- **A secret mask.** Tool words, command arguments and agent text are masked before the dashboard stores or draws
  them.
- **The record of the typed command.** The dashboard also reads `prompt.submit`, so it follows a command where
  Claude Code skips `skill.prompt`.
- **Your move above a question.** `◆ your move · <ask>` above the dialog, and an amber Now card.

### Changed

- **Next fills only allowed commands.** It shows on ready, sign-off, halted and merged moments. A stopped run's
  Next no longer adds `--yes`.
