### Changed

- **The builder works from a build checklist, and says what it did not verify.** `agents/builder.md` gains a
  `## Build checklist` of four rules that apply to every build and fix round. **Reach:** before it changes a
  function, a command, a flag, a format or a rule's wording, it finds the callers and the sibling forms, and changes
  each or leaves it on purpose. **Reuse:** before new code the plan does not name, it uses what the repo has, then
  the standard library, then an installed dependency, and never adds a dependency to avoid writing code.
  **Risky logic:** each new branch, loop, parser, piece of money arithmetic or security check leaves a test that
  fails when the logic is wrong, even when no check names one, and the builder shows the test can fail (seen
  failing before the
  code, or with the logic broken once and put back). **Moved code keeps its guards:** every check that ran before
  moved, extracted, inlined or rewritten code still runs after. Its final reply gains a **Not verified** item before
  Open questions: the `eval.md` rows, platforms, risky logic and callers it did not check, or `Not verified: nothing`
  when there is nothing to name. `/quorum:build` shows the item: in its report, on the one line a `/quorum:run`
  keeps for the stage, and on a sliced build's per-step line. On those two one-line forms it reads
  `; not verified: <the item>` and is left out when the item is `nothing`. A reply with no item is said as
  `the builder gave no Not verified line`, and the build goes on.
