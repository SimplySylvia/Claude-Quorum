### Added

- **Checks run only on what a task changed, until the final proof.** Every run of a task's checks now tells
  `verify-completion.sh` its scope: `QUORUM_CHECK_SCOPE=changed` and `QUORUM_CHECK_BASE=<the task's base commit>`
  for the builder while it works, the Stop hook, the build proof and each review round's fixes, and the full scope
  for the final proof. A script with a changed-scope test command runs only the tests those changes reach; a script
  that doesn't read the variables runs everything, as before.
  - `quorum-checks --changed | --full` runs the task's checks at a scope. The builder runs it in place of the bare
    script, and a pass stamps the tree, so the builder's stop right after its own passing run no longer runs the same
    checks a second time.
  - `quorum-render-verify --changed NAME=CMD` gives a check a changed-scope command, and `quorum-detect-stack` finds
    one (`test_changed`) for nx (`nx affected --base`), and for a test script that is one `vitest` (`--changed`) or
    `jest` (`--changedSince`) call. `/quorum:init-pipeline` offers it. Run it again on a set-up repo to add it.
  - The `final_checks` option: `full` (the default) keeps one whole run at the final proof; `ci` runs only what
    changed there too, and the PR description leaves the whole suite to CI as an unchecked item. Choose `ci` only
    when CI runs the whole suite on every pull request and blocks the merge. A local merge always runs the whole
    script on the default branch afterwards.
  - The stamp's key holds the scope and its base, so a changed-scope pass never stands for a full run;
    `quorum-verify-stamp --full` asks about the full scope.
- **`evals/run.sh --changed`** runs only the eval cases a branch's changes can reach (`evals/changed.sh` picks them
  from the agents and skills each case starts), and `--list` names them. Run it while you work on an agent or a
  skill, and the whole suite before a release. This repo's own check script runs the bats tests a change reaches
  (`run-bats.sh --changed`) at the changed scope.
