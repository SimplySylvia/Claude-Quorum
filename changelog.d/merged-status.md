### Added

- **A `MERGED` task status.** `quorum-state --task <slug> set status MERGED` marks a task whose work is merged
  into the default branch, and refuses with one line naming the first rule that fails: (a) the status is `READY`
  or `AWAITING-HUMAN`; (b) `merge_check` is not `failed`; (c) a default branch is known
  (`quorum-branch default --strict`); (d) `quorum-branch is-merged` says the task merged and, when the task has a
  branch, the branch tip is what merged into the default branch: it is in the default branch, or it is the head
  commit of the task's PR, which GitHub reports merged into the default branch. So commits added after the merge,
  or a PR merged into another branch, hold the task back; (e) the proof is of the branch tip
  (`proof-check --tip`). Setting it on a task already `MERGED` changes nothing, `init` refuses it, and no PR is
  needed. See [the MERGED status](guides/reference.md#merged-status).
- **A `merge_check` state key.** `merge_check: failed` records that the checks failed on the default branch after
  the task merged, and keeps the task from being set `MERGED`. It takes no other value; `clear merge_check` resets
  it.
- **`quorum-state proof-check --tip`.** It runs the proof checks against the tip of the task's branch instead of
  HEAD, so it works from any branch: exit 0 the proof would let the task be set `MERGED`, 4 it is stale, 1 for
  anything else, a task with no branch included.
- **`quorum-branch default --strict`.** With no `origin/HEAD`, `main` or `master` it prints nothing on stdout, one
  line on stderr, and exits 3, instead of falling back to the current branch.
- **The dashboard reads `MERGED`.** A `MERGED` task is finished with every stage done: a green status badge and Now
  card border, a `merged; done` toast, `proof-final.md` as its expected proof and that proof never marked stale.
  The run stops at it, and the map reads it `merged`.

### Changed

- **`quorum-branch is-merged` counts a task stored `MERGED` as merged without `gh` or git.** So
  `quorum-branch merged` offers its leftover worktree for removal, the map reads it `merged`, and the overlap report
  leaves it out. Any other task is decided as before.
