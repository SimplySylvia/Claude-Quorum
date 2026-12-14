### Fixed

- **`/quorum:run` no longer sends a finished small build back to `build`.** Its status table sent a `BUILDING` task
  back to `build` whenever `quorum-plan next` printed a step, but `built_steps` is recorded only for a sliced plan (4
  or more steps), so a plan of 1-3 steps that one builder had built in full went back to `build` until the 12-stage
  cap. The row now needs `quorum-plan sliced` to succeed too, and a build counts as finished when `quorum-plan sliced`
  fails or `quorum-plan next` prints nothing, as the blind test's preconditions already said.
