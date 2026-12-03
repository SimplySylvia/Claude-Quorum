### Added

- **`/quorum:simplify` runs a simplify pass on the current branch, with no task.** It works on the commits of the
  current branch that the default branch does not have, removes what `/quorum:simplify-diff` removes, keeps what is
  on its keep-list, and leaves its edits uncommitted: `git diff` shows them, and `git restore .` drops them. It
  never commits: to keep the edits, commit them yourself. A new helper, `bin/quorum-simplify`, does the guarding,
  with five subcommands. `start` checks the preconditions and writes a record: it refuses outside a git repo, in a
  linked worktree, when a record exists, while the main working tree is busy, with no check script
  (`/quorum:init-pipeline` writes it), with uncommitted changes to tracked files, on a detached `HEAD`, on the
  default branch, and on a branch with no commits of its own. `mark` runs once, after the first check run and
  before the pass edits anything, and adds to the record the lists of the untracked files and of the ignored ones;
  it refuses when the first check run changed a tracked file, and the pass stops before it starts.
  `guard` runs after the pass and, on a hit, says each hit path and why, puts the tracked files and the fixed files
  (the check script, `.claude/settings.json`, `.claude/quorum.json`) back, and removes each file created since
  `mark` (a nested repo whole, unless it holds files that were there at `mark`: then it is named, kept, and `guard`
  exits 2), naming it; a hit is a changed protected path (the check script, a check config, `.claude/settings.json`,
  `.claude/quorum.json`, a test path, or a file a `protected_paths` glob names), a changed file the branch's commits
  did not change, a staged change, or a file created since `mark`, ignored or not. With no `mark` yet, `guard`
  changes nothing and exits 2, and a `mark` list that can't be read also makes `guard` and `undo` exit 2, removing
  and naming no file. `undo` puts the tracked files and the fixed files back, removes no untracked file,
  and names each one created since `mark` that git doesn't ignore for you to check, and `finish` removes the record.
  The helper reports a change to `.claude/settings.local.json`, which Claude Code itself writes during a session,
  and leaves that file as it is. The `protected_paths` option now also names files the pass never edits. The
  protected globs now live in one file, `libexec/protected-globs.sh`, which `hooks/protect-checks.sh` reads too:
  what the hook blocks is unchanged while that file can be read, and if it cannot be read the hook says so and lets
  the tool call through, as it does for any failure to tell.
