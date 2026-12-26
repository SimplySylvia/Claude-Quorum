### Changed

- **A stopped run says why, what is safe and what to do next.** The card names the reason in its title, such as
  `Stopped: the checks failed 3 times`, and its one button fits it: **Find the cause**, **Raise the limit**, **See the ways
  on**, **Check again** or **Continue**. Only something broken is red. A script writes the card from the task's files.
- **A stop for a rethink lists the ways on** with each one's risk and cost.
- **A note that would change what you agreed to says so in plain words** before it asks what to do with it.

### Added

- **A run that ends without a card still gets one.** When Claude's service fails, or the checks stop the task as a turn ends,
  the dashboard draws the card from the task's files.
- **A note in the app when the checks fail twice in a row,** before Quorum stops and asks you.
