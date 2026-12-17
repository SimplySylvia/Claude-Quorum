# Learning from mistakes

[← Back to the README](../README.md)

Each new plan reads what earlier tasks learned (`quorum-lessons history`): post-mortems, blind-test blockers,
findings that kept coming back, and the learned rules. It says how it avoids each.

Quorum suggests a new lesson when a Pattern Category comes back, the voter drops the same false alarm twice, or the
blind test finds what every reviewer missed. It writes one only after you say yes.

- **`/quorum:codify-lesson`** turns one lesson into the cheapest thing that stops it, in this order:
  1. a check the repo already has but `verify-completion.sh` never ran;
  2. a regression test;
  3. a lint rule;
  4. a pattern rule a hook blocks during tasks;
  5. a one-line rule in `REVIEW.md`;
  6. a pointer in `CLAUDE.md`, when an agent couldn't find something.

  `--audit` offers to retire rules no review has cited in months, and steering lines that do nothing.
- **A learned rule at work.** Each review round lists the learned rules the voter cited: kept or dropped, the finding,
  and the round (`quorum-learned-rule cited <slug>` prints them). The run's end gate shows them all again and asks
  whether a rule was wrong here. "Wrong here" removes the rule, only after a local merge whose check passed (otherwise
  it gives you the command), or points you to `/quorum:codify-lesson` to rewrite it. It never restores a finding or
  reopens the review.

  `cited` reads the voter's `votes.md` layout: a kept finding is a `[IMPORTANT] file:line — ...` header with the
  quote `learned rule: "<first words of the rule>"` under it, and a dropped one is a `DROP ` line under a
  `## Dropped` heading. It prints `round`, `KEEP` or `DROP`, the rule, and the finding, tab-separated and with no
  header row, and nothing at all when no rule was cited. A quote that sits under `## Dropped` without a `DROP ` line
  above it, or before any finding header, is not read, so check the layout if you expect a row and get none:

  ```
  [IMPORTANT] app/report.py:42 — Pattern Category: Unescaped CSV fields
  Mechanism: kept under learned rule: "All CSV output goes through write_csv()".

  ## Dropped
  DROP [IMPORTANT] app/report.py:51 — (d) learned rule: "Don't flag load() for missing error handling".
  ```

  `quorum-learned-rule --help` lists the same columns.
- **`/quorum:retro`** looks back over a task, a map, a session, or everything since a date (`--since <date>`). It's
  adapted from Matt Pocock's
  [retro](https://github.com/mattpocock/skills/blob/main/skills/engineering/retro/SKILL.md).
  - **Reads** Quorum's records: rounds, false alarms, blind-test blockers, halts, plan deviations, reopened
    decisions, and research that changed nothing.
  - **Counts** from the session logs, with `quorum-session`: tool calls, failed commands, hook blocks, files read
    again and again, and long searches. Never the content.
  - **Ranks** what it finds, most severe first: checks and review rules, broken commands, missing access, and
    Quorum settings worth changing. It applies the ones you pick in `codify-lesson`'s order.
  - **Saves** the retro to `.tasks/retro-<date>/`, so it doesn't propose a declined idea again.
