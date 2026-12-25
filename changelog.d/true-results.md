### Fixed

- **The dashboard no longer marks a failed or stopped agent as done.** Its row shows `✗ failed` or `! stopped`, and a
  reviewer that ended with no reply says so in place of `waiting`.
- **A check whose result has a note is no longer drawn as not run.** `PASS (reused)` counts as a pass, and
  `FAIL (environment)` reads `couldn't run here (environment)` and still counts as failed.
- **A plan whose review round isn't voted on yet no longer reads `0 important`.** The approval summary and `plan.html` say
  the round is not voted yet, and `plan.html` doesn't call such a plan ready to approve.
