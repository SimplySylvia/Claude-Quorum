### Changed

- A review round after the first starts fewer reviewers: the Logic & Edge-Case Hunter always, the Test Adequacy
  Hunter when the fix touches code or tests, and of the architecture, docs and accessibility reviewers only the
  ones that raised a finding the last round kept — the ones who can say whether the fix answers it. The round's
  range holds only that fix, so a reviewer that found nothing in it had nothing to re-check.

### Added

- `quorum-findings raised-by KEPT FILE...`: of the reviewer FILEs, the ones that raised a finding KEPT still holds.
  Findings are matched by `file:line`, so the voter rewording a header doesn't lose one.
