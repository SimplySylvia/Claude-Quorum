### Added

- **For contributors: the test suite in a Linux container.** `assets/src/bats-linux.sh` takes `run-bats.sh`'s
  arguments and runs it in a Linux container built from `assets/src/bats-linux.Dockerfile`, from the working tree as
  it is. On Windows, `run-bats.sh` hands its test runs to it by itself, and the whole suite drops from about 2.5 hours
  under Git Bash to about a minute. Without Docker it says so and runs natively; `BATS_LINUX=native` keeps a run
  native. `CONTRIBUTING.md` says how to use it.
