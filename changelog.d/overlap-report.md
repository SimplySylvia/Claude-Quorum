### Added

- **The overlap report: the files a task shares with the other unmerged tasks.** A new helper, `bin/quorum-overlap`,
  has three modes. `plan` compares the files the plan's steps name (from `files.tsv`) with each other unmerged
  task's changed files; `branch` compares the task's branch's changed files with theirs and tries each merge, so
  each shared file is `conflict`, `clean`, or `unchecked` on a git older than 2.38; `conflict REF REF` says whether
  merging two commits conflicts. It leaves out `.tasks/` always, and `CHANGELOG.md`, `.claude-plugin/plugin.json`
  and `changelog.d/` only in a repo whose default branch has `changelog.d/`; when it can't read the default branch,
  it says so on stderr (`conflict` exits 2, `plan` and `branch` skip). `plan` and `branch` write the full list to
  `.tasks/<slug>/overlap.tsv` and print one line per other unmerged task with a shared file. `/quorum:plan` shows
  the report before the approval, `/quorum:build` when the build ends, and `/quorum:pr-draft` before the
  description is written. It warns and never blocks: the stage goes on, and nothing is asked. See
  [the overlap report](guides/reference.md#overlap-report).
- **`quorum-branch branch-of <slug>` and `quorum-branch branches`.** They print a task's branch, and every task's
  branch, found by one rule: the branch checked out in the task's worktree, else `feat/<slug>`, else `fix/<slug>`.
  `quorum-branch is-merged` and `quorum-branch start --worktree` use the same rule.

### Fixed

- **A merged `fix/` task with no `bug` key reads as merged.** For a task with no worktree, `quorum-branch
  is-merged` took the branch to be `feat/<slug>` unless the task's state said `bug: true`, so a merged
  `fix/<slug>` branch read as not merged.
- **`quorum-branch is-merged` gives the same answer from a task's worktree.** It now reads the task's state from the
  main working tree, where before, run from inside another task's worktree, it read that worktree's `.tasks/` and
  said the task had not merged.
