### Fixed

- **A failing check that mentions a missing file no longer lets Claude finish.** Claude Code ignores a Stop hook's
  block when the hook prints nothing and its error text holds `No such file` or `can't open`, and the hook passes a
  failed check's output on as that text. It now always prints a line.
