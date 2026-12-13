### Added

- **The plan page works on a phone.** Below 60rem wide, a bottom tab bar splits it into five pages (Approve, Plan,
  Steps, Review, Files), and Back returns to the page before. Step cards pin their header and fold their code, files
  take two lines, the matrix becomes cards, the charts become coloured lists, and targets are at least 44 px.
- **The plan page opens itself, and is sent over Remote Control.** When a plan is ready for your approval, the plan
  stage opens the page once in your default browser (set `open_plan_page` to `false` to stop it; it never opens over
  SSH, in CI or with no display), and sends it over Remote Control as a file you can open on your phone.
- **`quorum-render-plan --open`** opens the page after it renders it.

### Changed

- **The plan page uses the full window width.** Prose stays at most about 90 characters wide.
- **Ready to approve.** The Decide callout is now a Ready to approve callout at the top of the page: the open Decide
  lines, the findings left and the checks files with the steps that unlock them, or `Nothing open`.
- **The plan page reads without scripts.** With scripts off, it shows plan.md as text.
