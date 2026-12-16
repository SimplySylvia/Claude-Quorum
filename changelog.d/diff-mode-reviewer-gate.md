### Changed

- **A code review round runs fewer reviewers.** The pattern auditor no longer runs on a diff: it kept its place in
  plan mode and map mode, where its findings survive the vote, but across 357 measured diff-mode runs of the
  pattern and docs auditors only 6 findings survived. The docs auditor now runs on a diff only when the range
  changes a docs path (a root `.md` file, or anything under the root's `changelog.d/`, `guides/` or `docs/`),
  instead of on every MEDIUM or HIGH range. A MEDIUM or HIGH code review round is now 3 to 5 reviewers, was 4 to 6;
  plan review is unchanged.
