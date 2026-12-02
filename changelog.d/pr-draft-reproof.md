### Added

- **The PR draft checks the base before the description is written.** `/quorum:pr-draft` fetches the default branch
  from `origin` when there is one, else uses the local default branch, and computes the task's merge-base with it.
  It re-proves a proof of another commit than HEAD, stops on a conflict with the default branch, and runs the check
  script again on a temporary merge when the default branch changed files the task also changed. Quorum never
  merges the default branch into the task's branch or rebases it: you do. The PR description says what was and
  wasn't checked. See [the base check at the PR draft](guides/reference.md#base-check).
- **`quorum-state proof-check`.** Says whether `proof-final.md` would let the task be set `READY` or
  `AWAITING-HUMAN`, by the checks `set status` uses: exit 0 it would; 4 it is stale (no failed check, but of another
  commit than HEAD; one stderr line names both); any other non-zero for anything else. It writes nothing.
- **`quorum-overlap --task <slug> base <ref>`.** Compares the task's branch with `<ref>`, the commit the default
  branch is at. It prints `branch:`, then `base: not moved` or `base: moved`, then `shared:` lines for the files both
  changed and `conflict:` lines for the paths their merge conflicts in. Exit 0 no conflict, 1 a conflict, 2 not
  checked (never "clean"), 3 git older than 2.38, so no merge was tried. It writes no file and never fetches.
- **The merged-base check.** The prover merges the base ref into the task's branch, with no commit, in a temporary
  worktree under `.tasks/.worktrees/`, runs there the setup its `CLAUDE.md` names, if any, and the check script
  (no `eval.md` row), and removes the worktree. Before the check runs, it checks that the files `CLAUDE.md` needs
  are committed, as `quorum-branch start --worktree` checks them: `CLAUDE.md`, a symlinked `CLAUDE.md`'s target or
  the `AGENTS.md` it imports, and the check script; one that isn't committed, or a symlink target outside the repo,
  gives `NOT CHECKED`. Its one result, `PASS`, `FAIL` or `NOT CHECKED (<reason>)`, goes to
  `.tasks/<slug>/proof-merge.md`. A `FAIL` stops the PR draft.
