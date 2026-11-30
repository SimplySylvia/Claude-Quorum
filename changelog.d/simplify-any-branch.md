### Added

- **`/quorum:simplify` runs a simplify pass on the current branch, with no task.** It works on the commits of the
  current branch that the default branch does not have, removes what `/quorum:simplify-diff` removes, keeps what is
  on its keep-list, and leaves its edits uncommitted: `git diff` shows them, and `git restore .` drops them. It
  never commits: to keep the edits, commit them yourself. A new helper, `bin/quorum-simplify`, does the guarding,
  with four subcommands. `start` checks the preconditions and writes a record: it refuses outside a git repo, in a
  linked worktree, when a record exists, while the main working tree is busy, with no check script
  (`/quorum:init-pipeline` writes it), with uncommitted changes to tracked files, on a detached `HEAD`, on the
  default branch, and on a branch with no commits of its own. `guard` runs after the pass and, on a hit, says each
  hit path and why and puts every file back; a hit is a changed protected path (the check script, a check config,
  `.claude/settings.json`, `.claude/quorum.json`, a test path, or a file a `protected_paths` glob names), a changed
  file the branch's commits did not change, or a staged change. `undo` puts the tree back as `start` found it, and
  `finish` removes the record. The helper reports a change to `.claude/settings.local.json`, which Claude Code
  itself writes during a session, and leaves that file as it is. The `protected_paths` option now also names files
  the pass never edits. The protected globs now live in one file, `libexec/protected-globs.sh`, which
  `hooks/protect-checks.sh` reads too: what the hook blocks is unchanged while that file can be read, and if it
  cannot be read the hook says so and lets the tool call through, as it does for any failure to tell.
