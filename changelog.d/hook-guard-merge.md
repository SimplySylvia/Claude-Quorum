### Changed

- One hook now runs the three guards that watch the same tools. `protect-checks.sh`, `map-guard.sh` and
  `run-guard.sh` used to be three `hooks.json` entries on the same matcher, so every Edit, Write, NotebookEdit
  and Bash call started three shells, read the same input three times, and looked the active task up three
  times. `hooks/pretool-guards.sh` reads the input once and resolves the task once for all three. Two things
  this changes: the first guard to refuse a call now ends the hook, where a call breaking two rules used to
  print both refusals; and `map-guard.sh` resolves the task after the session check, as the other two always
  have. Each guard still runs on its own when called directly.
