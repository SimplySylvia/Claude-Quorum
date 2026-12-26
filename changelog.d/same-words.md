### Changed

- **Toasts and notifications say what happened in plain words.** They start with the task's name and use the badge's words:
  `csv-export: approve the plan`, `csv-export stopped: the checks failed 3 times in a row`, `csv-export: ready for your review`.
  Statuses such as `CONVERGED` and `AWAITING-HUMAN` no longer appear in them.

### Fixed

- **A question asked while the plan is being written no longer reads as plan approval.** Its notification says
  `waiting for you`; `approve the plan` waits until there is a reviewed plan.
