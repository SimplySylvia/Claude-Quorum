### Changed

- **A run answers the easy questions itself.** `/quorum:run` takes the answer it would have recommended when a wrong one is
  easy to undo: a low or medium risk tier, the spec's open choices, the research approach, a low or medium plan, the models.
  It still stops for a high risk tier or plan, a choice only you can make, a ticket's requirements, mockups, changes to the
  approved checks, your review, and anything that merges, pushes, posts, spends or deletes.
- **Every answer it takes is written down.** It lists them after the plan, your review shows them again, and the PR
  description has them.

### Added

- **`--step`** makes a run ask every question. `"step": true` in `.claude/quorum.json` does it for a whole repo.
