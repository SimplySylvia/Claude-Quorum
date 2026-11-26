### Changed

- **On Windows, `quorum-branch start <slug> --worktree` prints and records the worktree's path as `C:/…`, where it
  read `/c/…`.** `quorum-state` accepts that form for `worktree`: a value that starts with `/`, or with a drive
  letter, a colon and a slash. The path column of `quorum-branch merged` and of `quorum-active-task --list` prints
  the recorded value, so it changes with it. A worktree started before this change keeps `/c/…` in its state until
  `quorum-branch start <slug> --worktree` is run again for it, which records the new form; `quorum-branch remove
  <slug>` takes either.
- **`start --worktree` also refuses a plain folder at `.claude/worktrees/<slug>` that is not a worktree of its
  own.** Like the other refusals it exits 1, says what is wrong and changes nothing. One more exit 1 is not a
  refusal: when git cannot say where the worktree's folder is, `start` says so and that this run moved nothing and
  recorded nothing, and it removes the worktree if this run added it (the branch it made stays). On any non-zero
  exit of `start --worktree` other than 3 and 4, the build step shows what it printed and stops.

### Fixed

- **On Windows, a stage inside a task's worktree no longer reads as outside it.** `quorum-branch start --worktree`
  printed and recorded the worktree's path in one spelling (`/c/…`) and `quorum-active-task` printed it in another
  (`C:/…`), and the stage steps compare the two as text. `start --worktree` now prints and records the path as
  `quorum-active-task` spells it.
