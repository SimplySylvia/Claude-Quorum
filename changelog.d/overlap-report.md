### Added

- **The overlap report: the files a task shares with the other unmerged tasks.** A new helper, `bin/quorum-overlap`,
  has four modes. `plan` compares the files the plan's steps name (from `files.tsv`) with each other unmerged
  task's changed files; `branch` compares the task's branch's changed files with theirs and tries each merge, so
  each shared file is `conflict`, `clean`, or `unchecked` on a git older than 2.38; `conflict REF REF` says whether
  merging two commits conflicts; and `--task <slug> base <ref>` compares the task's branch with `<ref>`, the commit
  the default branch is at, printing `branch:`, `base: not moved` or `base: moved`, then `shared:` lines for the
  files both changed and `conflict:` lines for the paths their merge conflicts in (exit 0 no conflict, 1 a
  conflict, 2 not checked, never "clean", 3 git older than 2.38; it writes no file and never fetches). It leaves
  out `.tasks/` always, and `CHANGELOG.md`, `.claude-plugin/plugin.json` and `changelog.d/` only in a repo whose
  default branch has `changelog.d/`; when it can't read the default branch,
  it says so on stderr (`conflict` exits 2, `plan` and `branch` skip). `plan` and `branch` write the full list to
  `.tasks/<slug>/overlap.tsv` and print one line per other unmerged task with a shared file. `/quorum:plan` shows
  the report before the approval, `/quorum:build` when the build ends, and `/quorum:pr-draft` before the
  description is written. It warns and never blocks: the stage goes on, and nothing is asked. See
  [the overlap report](guides/reference.md#overlap-report).
  `quorum-overlap --help` (or `-h`) prints its usage, what each mode prints and the exit codes, from any folder. A
  usage error is one stderr line that names what is missing or wrong, such as `--task needs a SLUG` or `unknown
  argument: <word>`, with exit 2. `conflict` and `base` end a conflict (exit 1) with a stderr line that counts the
  conflicting paths, and `base` says on stderr when the base has moved. `plan` and `branch` say on stderr when
  nothing was shared or compared and `overlap.tsv` has the header alone, and `plan` with no `files.tsv` names
  `quorum-files record --task <slug>`, the command that writes it. With no active task, `plan` and `branch` say to
  name one with `--task SLUG`.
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
