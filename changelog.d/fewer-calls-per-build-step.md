### Changed

- **A large build costs less to run.** Building a plan step by step takes the main session two helper calls a step, where
  it took about nine: `quorum-step next` says what to build, and `quorum-step built` records it and checks the report. In
  every stage, helper calls that follow each other are now joined into one.
