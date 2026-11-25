### Added

- **A release script.** `assets/src/release.sh <version>` gathers the changelog fragments, `changelog.d/*.md`,
  by section (`### Added`, `### Changed`, `### Fixed`; fragments in the order of their file names) under a new
  `## <version> (<date>)` heading at the top of `CHANGELOG.md`, changes only the version line of
  `.claude-plugin/plugin.json`, and deletes the fragments. It checks everything before it writes, and refuses,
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
