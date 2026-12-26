### Fixed

- **A failed check's output always reaches Claude.** On a busy machine, the Stop hook could delete the output of a
  failed run before reading it, so Claude was told the checks failed and not why. `quorum-checks` had the same fault.
