// The Plan panel's pages as plain functions: which pages a plan has, and what each says of it.

import { expect, test } from 'claude-code/testing'
import type { Snapshot, TaskPage } from '../../types'
import { parsePlan, parsePlanSteps, parseRequirements } from '../../hooks/dashboard/model/plan-md.js'
import { shownPage } from '../../hooks/dashboard/model/page-names'
import { longestPath, pageKey, planPages, stepParts, stepWork } from '../../hooks/dashboard/model/plan-pages'
import { planViewOf } from '../../hooks/dashboard/model/plan-view'
import { PLAN_TAB, RD_TICKET, SURVIVORS_1, SURVIVORS_2, TICKET_MD } from './fixtures/plan-tab'

const viewOf = (plan = PLAN_TAB) => planViewOf({ slug: 'csv', plan, rd: RD_TICKET, ticket: TICKET_MD, files: null, requirements: parseRequirements(RD_TICKET), rounds: [], current: 2, roots: [] })
const task = (o: Partial<Snapshot> = {}) => ({ slug: 'csv', status: 'PLANNING', planRounds: 2, planApproved: '', builtList: [], hasBuildProof: false, checks: [], proof: null, isProofStale: false, files: null, ...o }) as unknown as Snapshot
const page = (o: Partial<TaskPage> = {}) => ({ slug: 'csv', record: [], notChecked: [], work: [], drafts: [{ n: 1, kept: SURVIVORS_1 }, { n: 2, kept: SURVIVORS_2 }], ...o }) as unknown as TaskPage
const TESTS = "\n## Tests\n| Requirement | Test | Asserts | Why |\n|---|---|---|---|\n| 2 | `tests/test_report.py`: quotes commas | a comma stays in its field | the writer is dropped |\n"
const rows = (v: ReturnType<typeof viewOf>, t: Snapshot, p: TaskPage | null, id: string) =>
  (planPages(v, t, p).find(x => x.id === id)?.blocks ?? []).flatMap(b => b.rows.map(r => [b.key, r.mark ?? r.tag ?? '', r.text, r.sub ?? '', r.right ?? ''].join('|')))

test('a page with nothing in it has no name in the row', () => {
  const ids = planPages(viewOf(), task(), page()).map(x => x.id)
  // PLAN_TAB has no Flow, no Contract and no Tests table.
  expect(ids.join(' ')).toBe('summary order steps requirements files risks docs promises review')
})

test('once the plan is approved the panel opens on how the build is going', () => {
  const pages = planPages(viewOf(), task({ status: 'BUILDING', builtList: [1] }), page())
  expect(pages[0]?.id).toBe('progress')
  expect(shownPage(pages, { key: 'csv:plan', page: 'risks' }, pageKey(viewOf(), task({ status: 'BUILDING' })))?.id).toBe('progress')
  expect(shownPage(pages, { key: 'csv:build', page: 'risks' }, 'csv:build')?.id).toBe('risks')
})

test('every risk is on the page, with its steps', () => {
  expect(rows(viewOf(), task(), page(), 'risks').length).toBe(4)
  expect(rows(viewOf(), task(), page(), 'risks')[1]).toBe('risks|yours|The docs may drift from the tests||steps 2, 3')
})

test('a step says what it waits for and what waits for it', () => {
  const order = rows(viewOf(), task(), page(), 'order')
  expect(order.find(r => r.includes('|3|'))).toContain('starts first · then 4 · R3')
  expect(order.find(r => r.includes('|4|'))).toContain('after 3 · R4')
  expect(longestPath(viewOf()).join(' ')).toBe('3 4')
})

test('a draft nobody ruled on is never shown as read', () => {
  const trust = rows(viewOf(), task(), page({ drafts: [{ n: 1, kept: SURVIVORS_1 }, { n: 2, kept: null }] }), 'summary')
  expect(trust.find(r => r.includes('Draft 2'))).toContain('yours|Draft 2 hasn’t been fully read')
  expect(trust.find(r => r.includes('Draft 1'))).toContain('Draft 1 was read')
  expect(trust.find(r => r.includes('requirement has no step'))).toContain('4 of 5')
})

test('a review point is ticked only when a later draft names it', () => {
  const review = rows(viewOf(), task(), page(), 'review')
  const one = review.filter(r => r.startsWith('draft-1|'))
  expect(one.find(r => r.endsWith('|L1'))).toContain('|done|')
  expect(one.find(r => r.endsWith('|T2'))).toContain('|yours|')
  expect(review.find(r => r.startsWith('changes-2|'))).toContain('|L1')
})

test('a test row says what would fail it', () => {
  const v = viewOf(PLAN_TAB.replace('\n## Docs', `${TESTS}\n## Docs`))
  expect(rows(v, task(), page(), 'tests')[0]).toBe('tests-0|todo|quotes commas|a comma stays in its field Fails if: the writer is dropped|R2 · step 2')
  expect(stepParts(v, 2).map(b => b.key).join(' ')).toBe('risk proof')
  expect(stepParts(v, 4).map(b => b.key).join(' ')).toBe('risk')
})

test('what gets done leaves out the fields, comments and code of a step', () => {
  const plan = '## Steps\n1. **A** — `a.ts` · requirements: 1\n   - Why: because.\n     and more of why\n   - Add the **button**.\n     It goes last.\n     - Label it `Save`.\n   - Sketch:\n     ```ts\n     - not this\n     ```\n   <!-- nor\n   - this -->\n   - Wire it up.\n2. **B** — `b.ts`\n   - Why: x\n'
  expect(stepWork(plan, parsePlanSteps(plan))).toEqual([{ step: 1, lines: [{ text: 'Add the button. It goes last.', depth: 0 }, { text: 'Label it Save.', depth: 1 }, { text: 'Wire it up.', depth: 0 }] }])
})

test('the build’s own changes of plan and unplanned files get a page', () => {
  const v = viewOf(`${PLAN_TAB}\n## Deviations\n- Step 2: kept the old helper, since two callers use it.\n`)
  const files = { files: [{ letter: 'A', path: 'app/new.py', added: 4, removed: 0, steps: [] }] } as unknown as Snapshot['files']
  const t = task({ status: 'BUILDING', builtList: [1], files })
  const d = rows(v, t, page(), 'different')
  expect(d[0]).toContain('kept the old helper')
  expect(d[1]).toBe('extra|A|app/new.py||')
  expect(rows(v, t, page(), 'progress')[1]).toContain('|working|2  Use the writer|1 change of plan|')
  // While it builds, a file no step has reached isn't "not changed" yet.
  expect(d.some(r => r.startsWith('skipped|'))).toBe(false)
  expect(rows(v, task({ status: 'IN_REVIEW', files }), page(), 'different').some(r => r.startsWith('skipped|') && r.includes('README.md'))).toBe(true)
})

test('a built step shows its commit and time, and an unconfirmed check', () => {
  const at = { kind: 'step', at: 0 }
  const p = page({ record: [{ ...at, fields: ['1', 'abcdef1234', '2', 'pass', '360'] }, { ...at, fields: ['2', '1234567890', '1', 'unknown', '60'] }] })
  const r = rows(viewOf(), task({ status: 'BUILDING', builtList: [1, 2] }), p, 'progress')
  expect(r[0]).toBe('built|done|1  Add the CSV route|6m|abcdef1')
  expect(r[1]).toBe('built|done|2  Use the writer|1m · its checks are not confirmed|1234567')
  expect(r[2]).toContain('|working|')
})
