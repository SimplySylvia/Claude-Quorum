### Added

- `quorum-plan steps-in-range <range>`: the plan's title and only the steps whose files a diff range touches. The
  review loop's diff-mode reviewers read that instead of the whole `plan.md`, which is the largest thing a reviewer
  reads, and fall back to the whole plan when the range changes a file no printed step names.
