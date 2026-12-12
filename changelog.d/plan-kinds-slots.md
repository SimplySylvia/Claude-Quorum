### Added

- **The plan page colours eight more kinds.** tests, build, infra, changelog, agents, skills, hooks and scripts now
  show in a colour and an icon of their own in place of grey `shapes`: tests a flask, build a package, infra a cloud,
  changelog a history clock, agents a bot, skills a workflow, hooks an anchor and scripts a code mark. The page has
  ten colour slots and gives each kind on a plan its own, up to ten kinds. A kind takes its home slot unless an
  earlier kind holds it, so frontend, backend, data, ci and docs keep today's colours.
- **A kind the page doesn't know gets a free colour.** It takes a colour slot no other kind on the plan holds, and a
  sparkle icon, in place of grey. `other` stays grey.

### Changed

- **A file's kind comes from its own name.** In a step with a `Kind:` list, a file's name or folder picks among the
  listed kinds, so in `Kind: hooks, tests` the file `tests/a.bats` is tests and `hooks/a.sh` is hooks. Without
  `Kind:`, names such as `main.tf`, `Dockerfile`, `package.json`, a `tests/` folder and `CHANGELOG.md` give infra,
  build, tests or changelog before the older path rules.
- **The planner names the new kinds.** The plan template and the planner list the core kinds (frontend, backend,
  data, tests, build, infra, ci, docs, changelog) and the plugin kinds (agents, skills, hooks, scripts).

### Fixed

- **A kind filter hides the files it leaves out.** In the plan page's File changes panel, a file without the pressed
  kind stayed in view next to its folder's matching files, and a file outside any folder stayed in view under every
  kind; it is now hidden.
