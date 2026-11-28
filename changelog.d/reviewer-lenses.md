### Changed

- **The code reviewer reads a diff through five detail lenses and a lean lens.** In `agents/code-reviewer.md`, the
  Logic & Edge-Case Hunter gains five lenses for every diff review it does (every tier, the fast path, a standalone
  `/quorum:review`). **Sibling call forms:** another form of a changed function, command, flag or format that the
  change did not update. **Fix-introduced defects:** a new defect a fix brings. **Two readers of one input:** two
  pieces of code that would disagree about the same input after the change. **Fail-open paths and silent
  failures:** a failure treated as success or as "nothing to do". **A check weakened inline:** a check made to pass
  by loosening it, in the code or in its tests. A finding about a sibling or a second reader cites the changed line
  and names the other code's `path:line` in its Mechanism. The Architecture, Security & Drift Hunter gains a
  **Lean** lens, on MEDIUM and HIGH reviews: over-built code on lines the diff changed, always a `[NIT]`, never
  `[IMPORTANT]`, so it never blocks and falls under the nit cap. The Logic & Edge-Case Hunter now says in each
  finding's Mechanism how it confirmed it, by a read-only command or by reading; the findings format is unchanged.
  `quorum-findings scope` keeps a finding on a lint-ignore line the range added or changed, and still drops one on
  a lint-ignore line the range did not touch.
