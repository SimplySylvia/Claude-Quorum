### Changed

- **`quorum-branch start <slug> --worktree` refuses only for a bootstrap file the worktree would lose.** It refuses
  (exit 3) only for a bootstrap file that is in the main working tree and not committed on the branch the worktree
  starts from, untracked or ignored alike: `REVIEW.md`, `CLAUDE.md`, `.claude/hooks/verify-completion.sh`, the
  `AGENTS.md` that `CLAUDE.md` imports, or a symlinked `CLAUDE.md`'s target. The message names those files and the
  branch. A file that exists nowhere, or is committed, does not block, so a repo with no `CLAUDE.md` can build a
  task in its own worktree. A symlink target is resolved from the repo root: `.` parts are dropped, and each `..`
  removes the part before it. A target that is absolute, climbs out of the repo, resolves to nothing, or cancels a
  folder not committed on that branch always blocks; one that stays inside through committed folders, such as
  `docs/../AGENTS.md`, is checked like any other. A worktree that already exists is reused without the check. The
  check reads `CLAUDE.md` on that branch by its blob id, so Git Bash on Windows no longer rewrites
  `feat/<slug>:CLAUDE.md` as a path list. The `worktrees` option's description now gives this rule.
