// The Markdown block of skills/run/SKILL.md's "What the card holds", copied as it is: the test kit can't read the
// repo's files, so tests/skills/resume-card-lines.bats checks this copy against that block. Backticks are written `~`.
export const RESUME_CARD_BLOCK = String.raw`
**Resume card · <slug>**

- **Status:** <status> · round <round> · <risk>
- **Why it stopped:** <one line: the choice, ~--until <stage>~, the halt, the cap, the precondition and its fix, the user, or the escalation>
- **Resume:** ~/quorum:run <slug>~ (~/quorum:spec-and-eval --redesign <slug>~ for a ~HALTED~ task)
- **Branch:** ~<branch>~ (or ~not created yet~), then ~<worktree>~ when it is set
- **Owed:** <each ~pending_findings~ entry, ~row <#>~, ~req <n>~, ~human review~, or ~nothing~>
- **Proof:** ~<proof file>~ · <its ~Result:~ line> (or ~no proof yet~)
`.replaceAll('~', '`')
