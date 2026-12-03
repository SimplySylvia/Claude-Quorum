### Added

- **A release script.** `assets/src/release.sh <version>` gathers the changelog fragments, every `changelog.d/*.md`
  but `changelog.d/README.md`, by section (`### Added`, `### Changed`, `### Fixed`; fragments in the order of their
  file names) under a new `## <version> (<date>)` heading at the top of `CHANGELOG.md`, changes only the version line
  of `.claude-plugin/plugin.json`, and deletes the fragments. It keeps the folder and its `README.md`, a short note
  on what a fragment is, so `changelog.d/` is always there. It checks everything before it writes, and refuses,
  leaving every file as it was, when there is no fragment, when the version is not `X.Y.Z` or not higher than the
  current one, when `CHANGELOG.md` already has that version, when `CHANGELOG.md` or `plugin.json` is missing or
  `plugin.json` has no single version line or a version that is not `X.Y.Z`, and when it can't place a fragment
  (no heading at all, text above the first heading, another heading, a heading twice, a heading with no note),
  naming the file and the line. It runs no git command: the commit and the tag are left to you. Commit the
  fragments before a release, since git can bring back only a file that was committed; the output, `--help` and
  `CONTRIBUTING.md` give the command that undoes a release not yet committed
  (`git checkout HEAD -- CHANGELOG.md .claude-plugin/plugin.json changelog.d`).

### Changed

- **Changelog notes in a file per change; the version is set at release.** A change to a skill, an agent, a hook, or a
  script in `bin/` or `libexec/` now adds its notes in `changelog.d/<slug>.md`, and a task no longer edits
  `CHANGELOG.md` or `version` in `.claude-plugin/plugin.json`, so two unmerged tasks no longer conflict on the top
  of the changelog and the version line. Both are written once, when a release is made. `REVIEW.md` states the two
  rules, and `CONTRIBUTING.md`, "Releasing", has the fragment format and the release steps.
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

- **On Windows, a stage inside a task's worktree no longer reads as outside it.** `quorum-branch start --worktree`
  printed and recorded the worktree's path in one spelling (`/c/…`) and `quorum-active-task` printed it in another
  (`C:/…`), and the stage steps compare the two as text. `start --worktree` now prints and records the path as
  `quorum-active-task` spells it.
- **A task's folder is no longer copied and then deleted where `ln -s` copies.** Under Git Bash on Windows,
  `start --worktree` left a copy of the task's folder in the main working tree in place of a link, and `remove`
  then deleted the live folder in the worktree with everything written since. `start` now makes a real link or
  puts everything back, and `remove` moves the one folder back and deletes only the link, an empty `.tasks` and
  the worktree.
