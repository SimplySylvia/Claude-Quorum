### Added

- `quorum-review-brief [RANGE]`: the part of a task's `rd.md` and `eval.md` a diff-mode reviewer needs — the
  requirements the range's plan steps claim and the checks for them, without the rollback plan, the blind-test goal
  or the fast checks. The review loop's reviewers read it in place of the two files, and are told to open the files
  themselves when it leaves out something they need. Measured over this repo's own tasks, a brief scoped to one
  plan step's requirements is 63% smaller than the two files; a whole-branch range keeps every requirement and
  saves 3%.
