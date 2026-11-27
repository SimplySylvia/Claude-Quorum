### Added

- **`--switch-anyway`, for `quorum-branch start`, `/quorum:build` and `/quorum:run`.** It switches the main working
  tree's branch although the tree is busy (see Changed). It overrides only that refusal: uncommitted changes still
  stop `start`. Only the user gives it: the build passes it on when it was typed, or when the user chose "switch
  anyway" at the build's question, and `--yes` does not choose it.
- **`quorum-state busy [--except SLUG]`** says what holds the main working tree, whatever folder it is run from and
  with no active task. It prints `task<TAB><slug><TAB><STATUS>` for each started task there that is `BUILDING`,
  `IN_REVIEW`, `BLIND-TEST` or `ESCALATED` (in slug order, less the `--except` task), then `review-fix<TAB><id>`
  while a `/quorum:review --fix` is running. Exit 0 means busy, 1 free, and 2 that it could not answer, so a failure
  is never read as "free".

### Changed

- **`quorum-branch start <slug>` refuses a switch while the main working tree is busy, with exit 5.** When it would
  switch the main working tree's branch and another task there is building, in review, in a blind test or
  escalated, or a `/quorum:review --fix` is running, it changes nothing and says on one line what holds the tree and
  the two ways on: a worktree (`--worktree`) or `--switch-anyway`. The check comes before the uncommitted-changes
  check. There is no refusal with `--worktree`, when the tree is already on the task's branch, or from inside a
  linked worktree. The build then asks which way to go: a worktree, switch anyway, or stop.
