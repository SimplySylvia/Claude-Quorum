### Changed

- **The Test Adequacy Hunter starts when code changes, not only when tests do.** On a MEDIUM or HIGH review it starts
  when the range changes a test path, or any other path that is not a docs path. A docs path is a root `.md` file, or
  anything under the root's `changelog.d/`, `guides/` or `docs/`. On a LOW review it starts when the range changes a
  test path, and on the fast path it never starts. The rule is the same cell in the reviewer tables of
  `skills/review-loop/steps.md` and `skills/review/SKILL.md`. In `agents/code-reviewer.md`, the Test Adequacy Hunter and
  the Logic & Edge-Case Hunter (on every tier) report new risky logic with no test (a branch, a loop, a parser, money
  arithmetic, a security check) as an `[IMPORTANT]` finding at the line of the new logic, with the Pattern Category
  `Risky logic without a test`. A MEDIUM or HIGH round that changes code and no test now runs one more reviewer.
