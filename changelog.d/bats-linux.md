### Added

- **For contributors: the test suite in a Linux container.** `assets/src/bats-linux.sh` takes `run-bats.sh`'s
  arguments and runs it in a Linux container built from `assets/src/bats-linux.Dockerfile`, from the working tree as
  it is. On Windows the whole suite drops from about 2.5 hours under Git Bash to about a minute. Without Docker it
  says so and runs natively. `CONTRIBUTING.md` says how to use it.
