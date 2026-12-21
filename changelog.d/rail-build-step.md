### Fixed

- **The stepper and the badge no longer disagree about the build step.** On a plan built a step at a time, the
  band's badge named the step the builder was on (`build 6/7`) while the stepper beside it counted the steps
  already built (`Build 5/7`). Both now name the step, the first one `built_steps` doesn't hold, from one rule.
