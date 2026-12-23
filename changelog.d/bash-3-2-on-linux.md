### Fixed

- **Quorum's scripts work under a plain bash 3.2.** With GNU's bash 3.2, which some Linux systems have and macOS does
  not, a git command that failed, even one a script expected to fail, could stop the script. The list of changed
  files, the plan forecast, the overlap report and the merge check stopped early.
