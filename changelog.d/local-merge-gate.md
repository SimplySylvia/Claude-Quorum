### Added

- **`quorum-branch merge SLUG [--message-file F] [--switch-anyway]`.** It merges a finished task's branch into the
  local default branch with `git merge --no-ff`, so a merge commit is made even where a fast-forward was possible,
  in the main working tree, whether it is called there or from a task's worktree. Argument errors (a missing or
  invalid slug, no `state.md`, no branch, an unknown word, `--message-file` with no value, or an `F` that isn't a
  readable, non-empty file) exit 1 before any check; a relative `F` is read from the folder the helper was called
  from, and git takes the message from it as written (else `Merge <branch>`). The checks then run in this order,
  each refusing with one stderr line and its own exit code, changing nothing: the status is `READY` or
  `AWAITING-HUMAN` (2); no `pr` (6); `merge_check` isn't `failed` (7); a default branch is known and has a local
  branch (3); the branch has a commit the default branch lacks (13, nothing to merge); `proof-check --tip` holds (4
  for a proof of another commit, or a branch that moved during the checks; 8 otherwise); `quorum-overlap base`
  predicts no conflict (9, naming the paths; 10 when it can't predict); no tracked changes in the main working tree
  (11); and, only when the tree must be switched to the default branch, it isn't busy (5, which `--switch-anyway`
  overrides). It merges the commit it checked and prints `<default branch><TAB><merge commit>`. A merge that fails
  anyway, or one already in progress, is exit 12: its own unfinished merge is aborted and the tree switched back, so
  the default branch, the index and the files are as they were. It never pushes, fetches, rebases, resets, commits
  anything but the merge commit, or writes `state.md`.

### Changed

- **A map session's guard also blocks `quorum-branch merge`.** Like `quorum-branch start`, it is blocked by name or
  by path, quoted or not (a Windows path with backslashes or spaces included), after `VAR=`, `env`, `sudo`,
  `command`, `time` or `nohup`. A command that only mentions it, such as `echo quorum-branch merge` or a quoted
  search pattern, isn't blocked.
- **`merge_check: failed` now means the check on the default branch failed or never reported.** `/quorum:run` sets
  it as soon as its local merge is made and clears it only when `verify-completion.sh` passes on the default branch,
  so a run cut off during the check leaves the task out of the sweep's reach. `quorum-state`'s header and its
  refusal of `set status MERGED` while the key is set say so, and `guides/reference.md` gets a section on the local
  merge (`#local-merge`).
