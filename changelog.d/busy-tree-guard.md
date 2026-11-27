### Added

- **`--switch-anyway`, for `quorum-branch start`, `/quorum:build` and `/quorum:run`.** It switches the main working
  tree's branch although the tree is busy (see Changed). It overrides only that refusal: uncommitted changes still
  stop `start`. Once it has switched a busy tree, `start` prints one line on stderr that names what holds the tree
  and says it is on the wrong branch until the tree is switched back; stdout is still the branch alone, and a free
  tree gets no such line. Only the user gives it: the build passes it on when it was typed, or when the user chose "switch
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
  the two ways on: a worktree (`--worktree`), or `--switch-anyway`, which it says leaves what holds the tree on the
  wrong branch until it is switched back. The check comes before the uncommitted-changes
  check. There is no refusal with `--worktree`, when the tree is already on the task's branch, or from inside a
  linked worktree. The build then asks which way to go: a worktree, switch anyway, or stop. A build that removes
  the task's worktree, because the host has no `EnterWorktree`, now also clears the task's `base_sha` when its
  branch has no commit of its own, on a first run and on a retried one, so a task nothing was built for is not
  left counted as holding the main working tree. A task whose branch has commits keeps its `base_sha` and counts
  as in the main working tree from then on, and the build says so if it stops at the question.
