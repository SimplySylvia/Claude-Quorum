### Added

- **The PR draft checks the base before the description is written.** `/quorum:pr-draft` fetches the default branch
  from `origin` when there is one, else uses the local default branch, and computes the task's merge-base with it
  (through `quorum-overlap ... base`). It re-proves a proof of another commit than HEAD, and stops on a conflict
  with the default branch, naming the files. When the default branch changed files the task also changed, the
  prover runs the merged-base check: it merges the base into the task's branch, with no commit, in a temporary
  worktree under `.tasks/.worktrees/`, runs there the setup its `CLAUDE.md` (and the files it imports, such as
  `AGENTS.md`) names, if any, and the check script (no `eval.md` row), and removes the worktree. A symlinked
  `CLAUDE.md`'s setup is read from its resolved target. Before it runs, it checks that the files `CLAUDE.md` needs
  are committed, as `quorum-branch start --worktree` checks them; one that isn't, or a symlink target that leaves
  the repo or would not resolve in the merge (a `..` part is resolved as `quorum-branch` resolves it), gives
  `NOT CHECKED`. Its result, `PASS`, `FAIL` or `NOT CHECKED (<reason>)`, goes to `.tasks/<slug>/proof-merge.md`,
  and a `FAIL` stops the draft. Quorum never merges the default branch into the task's branch or rebases it: you
  do. The PR description says what was and wasn't checked. See
  [the base check at the PR draft](guides/reference.md#base-check).
- **`quorum-state proof-check`.** Says whether `proof-final.md` would let the task be set `READY` or
  `AWAITING-HUMAN`, by the checks `set status` uses: exit 0 it would; 4 it is stale (no failed check, but of another
  commit than HEAD; one stderr line names both); any other non-zero for anything else. It writes nothing.
