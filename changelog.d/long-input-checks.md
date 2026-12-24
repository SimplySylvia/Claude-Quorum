### Fixed

- **A very long command or file can't slip past Quorum's guards.** In a command or file of about 64 KB or more, the
  guards for `git commit --no-verify`, for an unlock of a protected file, for a pattern the repo learned, and for secrets
  in a `git commit -a` could miss a match.
