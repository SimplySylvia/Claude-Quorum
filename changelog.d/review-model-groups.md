### Fixed

- **`/quorum:review` starts the accessibility auditor and the security reviewer on their own model choice.** Its
  steps named a model only for the code reviewers and the docs auditor, so those two could run on your session's
  model instead: the accessibility auditor now runs on the second-opinion model and the security reviewer on the
  deciding model, as in a task's review.
