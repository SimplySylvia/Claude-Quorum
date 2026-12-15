### Added

- **A task records what each agent spent.** When a Quorum agent stops, a new `SubagentStop` hook reads the
  agent's own transcript and appends one row to `.tasks/<slug>/usage.tsv`: the agent, when it started and
  ended, the models it used, how many API responses it took, and its input, cache write, cache read and output
  tokens. Nothing of the transcript's text is kept. A response that spans several transcript lines is counted
  once, so the totals are not the roughly 1.7x overstatement a line-by-line sum gives. The orchestrating
  session's own usage is recorded the same way when it ends, under `.tasks/.usage/<session id>.tsv`, and is
  reported apart from the tasks.
- **`quorum-usage` reads those records.** `quorum-usage` prints a table for the active task, `--task <slug>` for
  another, `--all` for every task and session, and `--raw` for the rows themselves. Tokens are counted, never
  priced. The four token columns are separate meters and are never added together, and the wall column sums
  each run's own time, so agents that ran at once exceed the clock, which the span line under the table gives.
