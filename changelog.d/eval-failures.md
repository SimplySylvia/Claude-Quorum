### Fixed

- **`/quorum:build`, `/quorum:plan` and `/quorum:pr-draft` with a slug** now make it this session's task first
  (`quorum-active-task --set <slug>`). Before, a session with an id found no task in its helpers and stopped.
- **Builds in a sandbox that keeps `.git/worktrees` read-only.** The build checks for `EnterWorktree` before making
  a worktree and makes none without it, and `quorum-branch start --worktree` exits 4 (build in this working tree)
  when git can't make the worktree, deleting the branch git made for it. The prover's fail-before-fix checks fall
  back to a temporary clone there.
- **`quorum-simplify start` in Claude Code's Linux sandbox**, which binds `/dev/null` over a missing
  `.claude/settings.json`: a character device now counts as no file, not as a file it can't copy.
- **`quorum-report-check` corrects a `Summary:` line that undercounts** the findings in the file, with a note on
  stderr, instead of failing the report. One that counts more of any tag still fails.
- **Report files are cleared with each path written out**, since Claude Code asks before an `rm` with a wildcard or
  a variable in its path, and a run with no one to answer stops there.

### Changed

- **The builder's report** quotes `quorum-checks`' check lines in its proof, writes `Not verified` on its own line,
  and breaks the logic on purpose when the only failure it saw before the code existed was a missing name.
- **Retro** sends its list and its question in one message where AskUserQuestion isn't offered.
- **A dropped `--fast`** (the tier came out MEDIUM or HIGH) is a line in the reply; the run goes on.
- **Eval cases** brought up to date: the model groups the scaffolds remember (`spec-remembers-models`,
  `map-handoff-review`, `build-in-slices`, `spec-asks-once`), no AskUserQuestion graders (eval runs don't offer it),
  `run-worktree-fallback` expects no worktree, and `spec-asks-once`'s proposal is judged by three focused graders.
