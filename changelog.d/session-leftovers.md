### Added

- **`quorum-session leftovers [--remove <id>]`.** It lists the pointers, run markers and map markers that other
  sessions left behind, with a hint whether a session file or a transcript still names each id, and adopts the
  calling session's own pre-clear files first. `--remove <id>` removes one id's files. It exits 1 when it found
  none, and 3 when a file is still there after the attempt, named on stderr; the others are still removed.
- **`quorum-run asked`.** It records that the leftovers question was asked, so a no holds for the rest of the run,
  also over a clear.
- **A SessionStart note for a reopened session's own markers.** On `resume` and `startup`, `hooks/session-laws.sh`
  names the session's run or map marker and the command that ends it.

### Changed

- **`/quorum:run` and `/quorum:map` ask about leftovers.** They list another session's files and remove them only
  on a yes; `--yes` only shows them.
- **`quorum-active-task --set`'s warning names the removal command**, `quorum-session leftovers --remove <id>`.
