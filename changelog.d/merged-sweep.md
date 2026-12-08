### Added

- **`quorum-state sweep`.** It marks `MERGED` every `READY` or `AWAITING-HUMAN` task of the main working tree whose
  work merged, a task in its own worktree included, through `set status MERGED`'s rules: a task that fails one is
  left as it is, silently, and review folders are skipped. It prints the marked slugs on one line, each as it is
  marked, and exits 0; 1 when a status can't be read (the other tasks are still checked) or
  `quorum-branch default --strict` fails another way; 3, marking nothing, when no default branch is known (the
  current-branch fallback). It takes no arguments, `--task` or `--root`. See
  [`quorum-state sweep`](guides/reference.md#merged-sweep).

### Changed

- **`/quorum:run` step 1 and `/quorum:spec-and-eval` step 1 run `quorum-state sweep`.** A task merged another way (a
  PR merged on GitHub, a merge by hand) is marked `MERGED` by the next Quorum command, which shows what it marked in
  one line and goes on whatever the sweep returns.
