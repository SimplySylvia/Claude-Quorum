### Changed

- **Quorum agents now Write their own Report file.** The 13 report-writing agents get the Write tool, and
  `protect-checks` lets each Write only its own report, in its own task's (or map's) report folders, in every
  session; the researcher may also write its task's `research.md`. Each agent's rules and each stage's prompt say to
  Write the full report to the path its `Report file:` line names, then reply with the same report.
- **The blind user may write only its own blind report,** `.tasks/<task>/blind/blind-<n>.md` or `early-<n>.md`. It
  still can't read `.tasks/` or the source.
- **The report hook asks once, then saves the reply with a `.from-reply` marker.** `hooks/save-report.sh` keeps a
  file the agent wrote after it started. If there is none, it blocks a Quorum agent's stop once to ask for it, then
  saves the reply there with an empty `<path>.from-reply` marker beside it. The builder is never asked, and its last
  report wins: its own Write or its last stop's reply, whichever came last.
- A live run of an agent writing its own Report file is owed on the Mac before the map is pushed.
