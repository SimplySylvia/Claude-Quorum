### Changed

- **Quorum carries on once at a limit instead of stopping.** When the last review round still has important findings, a LOW
  or MEDIUM task gets one more fix, checked once. When the second blind test finds only friction, Quorum fixes the wording,
  saves the rest for later and goes on to the final proof. The summary names what it carried on past. HIGH tasks,
  blockers, and security and accessibility findings still halt. `stop_at_limit` keeps the old stop.
