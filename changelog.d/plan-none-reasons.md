### Fixed

- **A "None. <why>" placeholder no longer counts as an entry.** A bullet under a plan's Checks changes, Docs,
  Accessibility, Lessons, Security or Risks that is `None` or `None apply` with its reason after a full stop, an em or
  en dash, or a spaced hyphen is treated as empty, as `None: <why>` and `None (<why>)` already were. The plan page
  header no longer says "1 checks change" for it, and the plan page and dashboard no longer list it.
