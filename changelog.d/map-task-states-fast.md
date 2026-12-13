### Fixed

- **A map's merged count no longer reads 0 in a repo with many tasks.** `quorum-map tasks` started `quorum-state`
  once or twice per task folder for each of the map's tasks, which took minutes on Windows with a few dozen
  folders. The dashboard gives it 15 seconds, so it showed `Tasks 0/N merged` and `task states unknown` while the
  rows showed tasks done. It now reads every `state.md` in one pass and runs the merge check only for started
  tasks not already `MERGED`.
