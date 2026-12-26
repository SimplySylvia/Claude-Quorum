### Changed

- **A build reports in plain words.** Each finished step leaves one line, such as
  `✓ **Step 1 of 4: Add the export command** · 3 files · checks pass · 4m`. It becomes a short card only when the step went
  off the plan. A finished build leaves one line, or a card that names what fails, what changed from the plan and what
  wasn't checked.
- **The card about files shared with another task leads with the other task,** then says which files would conflict.
- **A note you type during a run is answered with who will read it and when,** in place of a stage and an agent's name.
- **An agent that didn't finish and was started again is said in one line.**

### Added

- **Quorum's own bookkeeping folds into one line in the conversation,** `› Quorum saved the task · 3 calls`. Press it to see
  the calls.
- **A call one of Quorum's guards refuses shows as a card** that says what was held back, in place of the error text.
