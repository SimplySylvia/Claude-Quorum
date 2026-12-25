// A plan.md for the plan page's model (hooks/dashboard/model/plan-md.js's pageHeader, testRows, plannedCommit and the rest),
// read with plan-tab.ts's TICKET_MD and RD_TICKET (AC1 → 2, 4b; AC2 left out; AC3 → 3). Step 1 names `app/a;b.py`
// and a commit with backticks, `$(id)`, `'`, `"` and `\`; step 2 names `it's.md` and a commit with `!`. Steps 1 and 2
// both list `tests/test_shared.py`; requirement 1 is built by steps 1 and 3, and its test file is only step 1's. Each
// step's Why sits at a boundary of the 110 cut: exactly 110 code points, 111 with a space at index 108, spaces only at
// 50 and 109, and a 120-code-point first word.
export const WHY_110 = `${'a'.repeat(50)} ${'b'.repeat(59)}`
export const WHY_111 = `${'a'.repeat(50)} ${'b'.repeat(57)} cc`
export const WHY_50_109 = `${'a'.repeat(50)} ${'b'.repeat(58)} ${'c'.repeat(5)}`
export const WHY_WORD = 'w'.repeat(120)

export const PLAN_PAGE = [
  '# Plan: Export the report as CSV',
  '',
  '- **Slug:** `report-csv`',
  '- **Risk tier:** HIGH',
  '- **Approach:** Four steps.',
  '',
  '## At a glance',
  '- **Decide:** Print to stdout or write a file? (recommended: stdout)',
  '',
  '## Steps',
  '1. **Add the CSV route** — `app/a;b.py`, `tests/test_one.py`, `tests/test_shared.py` · requirements: 1',
  `   - Why: ${WHY_110}`,
  '   - Depends on: none',
  '   - Commit: Quote `x` $(id) it\'s "done" \\ ok',
  '   - Kind: backend',
  '2. **Use the writer** — `it\'s.md`, `tests/test_shared.py`, `.github/workflows/ci.yml` · requirements: 2, 3',
  `   - Why: ${WHY_111}`,
  '   - Depends on: none',
  '   - Commit: Fix it! it\'s $(id)',
  '3. **Encode the file** — `app/report.py` · requirements: 1, 4b',
  `   - Why: ${WHY_50_109}`,
  '   - Depends on: step 1',
  '   - Commit: Encode as UTF-8',
  '4. **Document the route** — `docs/export.md` (delete) · requirements: 5',
  `   - Why: ${WHY_WORD}`,
  '   - Depends on: none',
  '   - Commit: Document the route',
  '',
  '## Tests',
  '| Requirement | Test (file and name) | What it asserts | Why it fails without the change |',
  '|---|---|---|---|',
  '| 1 | `tests/test_one.py`: the route answers | The route gives a CSV. | There is no route. |',
  '| 2 | `tests/test_shared.py`: commas are quoted | A comma is quoted. | Fields are joined. |',
  '| 4b | `tests/test_shared.py`: the file is UTF-8 | The bytes decode. | The file is Latin-1. |',
  '| 5 | `tests/test_docs.py`: the guide names the route | The guide has the route. | The guide is silent. |',
  '',
  '## Requirement coverage',
  '| Requirement | Steps | Tests or eval.md rows |',
  '|---|---|---|',
  '| 1 | 1, 3 | row 1 |',
  '| 3 | 2 | the header check |',
  '',
  '## Checks changes',
  '- `.github/workflows/ci.yml` and `tests/other.bats`: run the new tests.',
  '- `verify-completion.sh`: one more check.',
  '- The **lint** config gains a rule.',
  '',
  '## Risks and open questions',
  '- A large report is slow (step 1).',
  '- Paths with quotes break the shell (steps 1, 2)',
  '- The guide drifts.',
  '- A fourth risk the page leaves out (step 3).',
  '',
  '## Changes in round 2',
  '- Step 1: the writer quotes every field (answers L1, P5, Z9)',
  '- Tests: the empty report is covered',
  '',
].join('\n')

// files.tsv for PLAN_PAGE: numeric counts on `app/a;b.py` and the planned delete, `-` on `it's.md`, `bin` on
// `app/report.py`, and no row for `tests/test_shared.py`.
export const PLAN_PAGE_FILES = [
  `# quorum-files 1 head=${'a'.repeat(40)} base=- since=- recorded=1764720000`,
  'A\t10\t0\tapp/a;b.py\t-\t1\t-',
  'A\t-\t-\ttests/test_one.py\t-\t1\t-',
  'M\t-\t-\tit\'s.md\t-\t2\t-',
  'M\t-\t-\t.github/workflows/ci.yml\t-\t2\t-',
  'M\tbin\tbin\tapp/report.py\t-\t3\t-',
  'D\t0\t12\tdocs/export.md\t-\t4\t-',
  '',
].join('\n')

// Plan review round 1's survivors for PLAN_PAGE: an IMPORTANT and a NIT with IDs, and an IMPORTANT without one.
export const PLAN_PAGE_SURVIVORS_1 = `Summary: 2 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/report-csv/plan.md:12 — Pattern Category: unquoted path
Confidence: 90
ID: L1

[NIT] .tasks/report-csv/plan.md:17 — Pattern Category: wordy why
Confidence: 60
ID: P5

[IMPORTANT] .tasks/report-csv/plan.md:30 — Pattern Category: no test for the docs
Confidence: 80
`

// Round 2's survivors: one NIT.
export const PLAN_PAGE_SURVIVORS_2 = `Summary: 0 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[NIT] .tasks/report-csv/plan.md:22 — Pattern Category: round two nit
Confidence: 55
ID: P1
`
