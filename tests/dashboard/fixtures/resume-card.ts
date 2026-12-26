// The stop card as `quorum-say stop` prints it, for a halted and an escalated task: the test kit can't run the repo's
// scripts, so tests/skills/resume-card-lines.bats checks these copies against what the script prints. Backticks are
// written `~`.
export const RETHINK_CARD = String.raw`
**Stopped for a rethink**

csv-export · after 3 review rounds

- **Why:** Formulas slipped through in a new place each time
- **Safe:** Everything committed on ~feat/csv-export~
- **Still to do:** 1 problem to fix
- **Ways on:**
  - Make every cell safe in one place (low risk, 1 step)
  - Write files instead of printing (a new plan)
- **See the ways on:** ~/quorum:spec-and-eval --redesign csv-export~
`.replaceAll('~', '`')
export const CHECKS_CARD = String.raw`
**Stopped: the checks failed 3 times**

csv-export · Build, step 3 of 4

- **Why:** Each fix left at least one check failing
- **Safe:** 2 of 4 steps, committed on ~feat/csv-export~
- **Find the cause:** ~Find out why the checks of csv-export fail, and fix the cause~, then ~/quorum:run csv-export~
`.replaceAll('~', '`')
