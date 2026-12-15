### Fixed

- **A background agent that hands back without writing its report no longer stops the round.** In the desktop app a
  background agent ends its run with SubagentHandback, so the report hook's request to write the file came too late
  to be answered, and its reply was never saved. The hook now saves that hand-back to the report file at once, with
  its `.from-reply` marker, and still asks an agent that stops with plain text. Each agent's instructions now say the
  Write tool is theirs for the report, and to Write the file before handing back through SubagentHandback.
