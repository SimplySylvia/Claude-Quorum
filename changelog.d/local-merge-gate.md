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

- **`/quorum:run` ends at an end gate: merge into the local default branch, draft a PR, or stop.** A finished task
  with no `pr` gets one question, always asked, `--yes` included, which never picks the merge; for MEDIUM and HIGH
  it says your review in the summary comes first. On the merge, the run writes the merge message, calls
  `quorum-branch merge` (adding `--switch-anyway` only when you typed it), re-proves once when the proof is of
  another commit, and logs a `## Local merge` block. It then sets `merge_check: failed`, runs
  `verify-completion.sh` on the default branch, and on a pass clears it and sets `MERGED`; on a failure it keeps the
  merge commit and shows the undo for you to run (`git reset --keep HEAD~1` while the default branch's tip is still
  that merge commit, else `git revert -m 1`), and the next `/quorum:run` offers the task again: it counts a merge
  commit that is gone from the default branch as undone, shows any commit that reverts it and asks you whether its
  work is still there (a revert can be reverted), and runs the check again only on a main tree that is on the
  default branch with no tracked changes (`git status --porcelain --untracked-files=no`). At the check the run makes
  after the merge and at the rerun, untracked files aren't checked: an untracked file can make a broken merge pass.
  A task with a `pr` keeps its PR draft, with no merge offered. The run still never pushes, and the stage map's
  `READY` and `AWAITING-HUMAN` rows name both ways.
- **A map session's guard also blocks `quorum-branch merge`.** Like `quorum-branch start`, it is blocked by name or
  by path, quoted or not (a Windows path with backslashes or spaces included), after `VAR=`, `env`, `sudo`,
  `command`, `time` or `nohup`, and a backslash-escaped quote before it (`echo it\'s; quorum-branch merge x`)
  doesn't hide it. A command that only mentions it, such as `echo quorum-branch merge` or a quoted search pattern,
  isn't blocked.
- **`merge_check: failed` now means the check on the default branch failed or never reported.** `/quorum:run` sets
  it as soon as its local merge is made and clears it only when `verify-completion.sh` passes on the default branch,
  so a run cut off during the check leaves the task out of the sweep's reach. `quorum-state`'s header and its
  refusal of `set status MERGED` while the key is set say so, and `guides/reference.md` gets a section on the local
  merge (`#local-merge`).
