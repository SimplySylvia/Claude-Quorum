import { expect, test } from 'claude-code/testing'

import { parseFileList } from '../../hooks/dashboard/model/plan-md.js'
import { parseSpec } from '../../hooks/dashboard/model/task'
import * as pv from '../../hooks/dashboard/model/plan-view'
import { FILES_TSV, PLAN_TAB, RD_NONE, RD_TICKET, SURVIVORS_1, SURVIVORS_2, TICKET_MD } from './fixtures/plan-tab'

// The Plan pane's model of the plan-tab fixtures, at plan review round 2, with any input replaced.
const view = (over: Partial<Parameters<typeof pv.planViewOf>[0]> = {}) => {
  const rd = over.rd ?? RD_TICKET
  return pv.planViewOf({
    slug: 'report-csv',
    plan: PLAN_TAB,
    rd,
    ticket: TICKET_MD,
    files: parseFileList(FILES_TSV)?.files ?? null,
    requirements: parseSpec(rd)?.requirements ?? [],
    rounds: [{ n: 1, survivors: SURVIVORS_1 }, { n: 2, survivors: SURVIVORS_2 }, { n: 3, survivors: null }],
    current: 2,
    roots: ['/work/app'],
    ...over,
  })
}

test('planViewOf joins the plan, rd.md, ticket.md, files.tsv and the review rounds', () => {
  const v = view()
  expect(v.slug).toBe('report-csv')
  expect(v.plan.title).toBe('Export the report as CSV')
  expect(v.plan.steps.map(s => s.n)).toEqual([1, 2, 3, 4])
  expect(v.requirements.map(r => r.n)).toEqual(['1', '2', '3', '4', '5'])
  expect(v.ticket?.id).toBe('octo/app#12')
  expect(v.criteria).toEqual([{ id: 'AC1', reqs: ['2', '4b'] }, { id: 'AC2', leftOut: 'not in this release' }, { id: 'AC3', reqs: ['3'] }])
  expect(v.files?.map(f => f.path)).toEqual(['app/report.py', 'tests/test_report.py', 'app/legacy.py', 'README.md', 'docs/export.md'])

  // Only the current round's survivors are the view's findings, with their path repo-relative and their ID kept.
  expect(v.findings.map(f => f.title)).toEqual(['round two finding'])
  expect(v.findings.map(f => f.title)).not.toContain('round one finding')
  expect(v.findings[0]).toMatchObject({ path: '.tasks/report-csv/plan.md', tag: 'IMPORTANT', id: 'A3' })
  // Every round with a survivors file gives its IDs; round 3 has none written yet.
  expect(v.rounds).toEqual([{ n: 1, ids: ['L1', 'T2'] }, { n: 2, ids: ['A3'] }])

  // At round 1, the root-prefixed L1 reads as the plan's repo-relative path, on step 2's span.
  const r1 = view({ current: 1 })
  expect(r1.findings.map(f => f.path)).toEqual(['.tasks/report-csv/plan.md', '.tasks/report-csv/plan.md'])
  const step2 = r1.plan.steps[1]
  expect(step2 && pv.stepFindings(r1, step2).map(f => f.id)).toEqual(['L1'])

  // Missing files leave out only what reads from them.
  const bare = view({ ticket: null, files: null, rounds: [] })
  expect(bare.ticket).toBeNull()
  expect(bare.files).toBeNull()
  expect(bare.findings).toEqual([])
  expect(bare.rounds).toEqual([])
  expect(view({ rd: '' }).criteria).toBeNull()

  // A requirement's title is stripped of control bytes.
  const hostile = view({ requirements: [{ n: '1', title: 'A \u001b[31mred\u0007 title\u009b' }] })
  expect(hostile.requirements[0]?.title).toBe('A [31mred title')
})

test('the Plan model counts coverage, waves, file marks, criteria and history from one view', () => {
  const v = view()

  // Coverage: step 4's `4b` names requirement 4; no step names requirement 5.
  expect(pv.coverageOf(v).map(c => [c.n, c.steps])).toEqual([['1', [1]], ['2', [2]], ['3', [3]], ['4', [4]], ['5', []]])
  expect(pv.planHeader(v)).toEqual({ line: 'MEDIUM · 4 steps', items: ['4 of 5 requirements covered', '1 open question', 'checks change'] })
  const twoQuestions = PLAN_TAB.replace('## Steps', '- **Decide:** Keep the old route? (recommended: no)\n\n## Steps')
  expect(pv.planHeader(view({ plan: twoQuestions })).items).toContain('2 open questions')
  const quiet = PLAN_TAB.replace(/- \*\*Decide:\*\*.*\n/, '').replace('- `.github/workflows/ci.yml`: runs the new test file.', '- None')
  expect(pv.planHeader(view({ plan: quiet })).items).toEqual(['4 of 5 requirements covered'])
  expect(pv.planHeader(view({ requirements: [] })).items).toEqual(['1 open question', 'checks change'])

  // Waves: step 2 shares app/report.py with step 1, and step 4 waits on step 3.
  expect(pv.waveRows(v)).toEqual(['wave 1: steps 1 and 3', 'wave 2: steps 2 and 4'])

  // File marks: files.tsv's letter, a delete's line count, `?` for a path files.tsv doesn't list, '' without it.
  const planned = pv.plannedFiles(v)
  expect(planned.map(f => f.path)).toEqual(['app/report.py', 'tests/test_report.py', 'app/legacy.py', 'docs/unlisted.md', 'README.md', 'docs/export.md'])
  expect(planned.map(f => pv.fileMark(f.path, v.files))).toEqual(['M', 'A', 'D −12', '?', 'M', 'A'])
  expect(pv.fileMark('app/report.py', null)).toBe('')

  // Criteria with the ticket: AC1 → 2, 4b is steps 2 and 4, and step 4 waits on step 3; then requirement 5's `!`.
  const rows = pv.criteriaRows(v)
  expect(rows.map(r => [r.mark, r.id, r.reqs])).toEqual([['✓', 'AC1', ['2', '4b']], ['−', 'AC2', []], ['✓', 'AC3', ['3']], ['!', '', ['5']]])
  expect(rows[0]).toMatchObject({ steps: [2, 4], waitsOn: [3], text: 'The report downloads as a CSV file.' })
  expect(rows[1]).toMatchObject({ leftOut: 'not in this release', text: 'Commas in a field are quoted.' })
  expect(rows[3]).toMatchObject({ steps: [], text: 'Docs' })

  // Without a ticket, and with RD_NONE's `- none:` line: one row per requirement, requirement 5 alone marked `!`.
  for (const other of [view({ ticket: null }), view({ rd: RD_NONE })]) {
    const per = pv.criteriaRows(other)
    expect(per.map(r => r.reqs)).toEqual([['1'], ['2'], ['3'], ['4'], ['5']])
    expect(per.filter(r => r.mark === '!').map(r => r.reqs)).toEqual([['5']])
    expect(per.filter(r => r.reqs.includes('5'))).toHaveLength(1)
    expect(per[3]).toMatchObject({ mark: '', steps: [4], waitsOn: [3], text: 'Encoding' })
  }
  expect(pv.criteriaRows(view({ rd: '', requirements: [] }))).toEqual([])

  // Top risks: the first three, the trailing steps cut from the text and kept in `steps`; `step 12` mid-text stays.
  expect(pv.riskRows(v)).toEqual([
    { text: 'A large report is slow.', steps: [1] },
    { text: 'The docs may drift from the tests', steps: [2, 3] },
    { text: 'If step 12 ever lands, the route moves.', steps: [] },
  ])

  // History: round 2's Changes with its bullets, then each review round's finding IDs.
  expect(pv.historyRows(v)).toEqual([
    { kind: 'changes', text: 'Changes in round 2' },
    { kind: 'bullet', text: 'Step 2: the writer quotes every field (answers L1)' },
    { kind: 'bullet', text: 'Tests: the empty report is covered' },
    { kind: 'findings', text: 'Round 1 findings: L1, T2' },
    { kind: 'findings', text: 'Round 2 findings: A3' },
  ])
  const noIds = view({ rounds: [{ n: 1, survivors: 'Summary: 0 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n' }] })
  expect(pv.historyRows(noIds).at(-1)).toEqual({ kind: 'findings', text: 'Round 1 findings: none' })
})
