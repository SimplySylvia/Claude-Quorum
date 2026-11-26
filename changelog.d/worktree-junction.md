### Changed

- **`quorum-branch start <slug> --worktree` exits 4 when no link can be made.** The main working tree's
  `.tasks/<slug>` is a symlink or, where `ln -s` copies the folder (Git Bash on Windows), a directory junction made
  with `mklink /J`, which needs no administrator right. Where a junction is made, `start` says so on stderr before
  `mklink`'s own line and says what is linked after it; stdout is still the branch and the worktree's path. When neither can be made, `start` moves the task's folder
  back, removes the worktree if this run added it, says the task can be built in the main working tree, and exits
  4; the build then builds there. Exit 3 is still for uncommitted bootstrap files only.
- **`quorum-branch start` and `remove` refuse before they touch anything.** Each refusal exits 1, says what is
  wrong and changes nothing. `start` refuses: an invalid slug; a real folder on both sides; a folder left
  in the worktree with no main entry. `remove` refuses: an invalid slug; a real folder on both sides; extra
  entries in the worktree's `.tasks`; a link whose target is gone or that leads elsewhere; a folder left in the
  worktree with no main entry. A folder that cannot be moved is exit 1 too: the worktree is kept, and `remove`
  makes the link again or prints both paths. The build and spec steps say what exit 4 and a refusal mean.
- **`quorum-branch remove <slug>` also removes a worktree that was never recorded.** With no `worktree` in the
  task's state, it still removes a worktree of this repo at `.claude/worktrees/<slug>`: one a failed `start` left,
  or one made by hand there. With none recorded and none there, it says the task has no worktree.

### Fixed

- **A task's folder is no longer copied and then deleted where `ln -s` copies.** Under Git Bash on Windows,
  `start --worktree` left a copy of the task's folder in the main working tree in place of a link, and `remove`
  then deleted the live folder in the worktree with everything written since. `start` now makes a real link or
  puts everything back, and `remove` moves the one folder back and deletes only the link, an empty `.tasks` and
  the worktree.
