### Changed

- **`quorum-branch start <slug> --worktree` no longer needs a bootstrap file the repo does not have.** It refuses
  (exit 3) only for one of `REVIEW.md`, `CLAUDE.md`, `.claude/hooks/verify-completion.sh` that is in the main
  working tree and not committed on the branch the worktree starts from, untracked or ignored alike; the message
  names those files and the branch. A file that exists nowhere, or is committed, does not block, so a repo with no
  `CLAUDE.md` can build a task in its own worktree. A worktree that already exists is reused without the check. The
  `worktrees` option's description now gives this rule.
