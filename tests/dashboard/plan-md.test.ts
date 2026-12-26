import { expect, test } from 'claude-code/testing'

import * as md from '../../hooks/dashboard/model/plan-md.js'
import { parsePlan, parsePlanSteps } from '../../hooks/dashboard/model/plan-md.js'
import * as pv from '../../hooks/dashboard/model/plan-view'
import { stripControls } from '../../hooks/dashboard/model/run'
import * as task from '../../hooks/dashboard/model/task'
import { keptFindings, parseFileList } from '../../hooks/dashboard/model/task'
import * as tree from '../../hooks/dashboard/model/tree'
import type { FindingsView, PathFolder, TreeFinding } from '../../types'
import { DEMO_PLAN } from './fixtures/demo-plan'
import { PLAN_FULL } from './fixtures/plan-full'
import { PLAN_PAGE, PLAN_PAGE_FILES, PLAN_PAGE_SURVIVORS_1, PLAN_PAGE_SURVIVORS_2, WHY_110, WHY_111, WHY_50_109, WHY_WORD } from './fixtures/plan-page'
import { FILES_TSV, PLAN_TAB, RD_TICKET, SURVIVORS_1, SURVIVORS_2, TICKET_MD } from './fixtures/plan-tab'

// Each assert reads a field through the name plan-md.d.ts declares, so a declared name the module doesn't return
// fails the type check or the test.
const spans = (steps: { n: number; title: string; requirements: number[]; from: number; to: number }[]) =>
  steps.map(s => ({ n: s.n, title: s.title, requirements: s.requirements, from: s.from, to: s.to }))

test('parsePlan reads every field of a full plan', () => {
  const p = parsePlan(PLAN_FULL)

  expect(p.title).toBe('Rapport · été')
  expect(p.slug).toBe('rapport-ete')
  expect(p.risk).toBe('MEDIUM')
  expect(p.approach).toBe('Three steps. The report comes first, then its tests, then the docs.')

  expect(p.decide).toHaveLength(2)
  expect(p.decide[0]?.question).toBe('Ship the report behind a flag?')
  expect(p.decide[0]?.recommended).toBe('yes, off by default')
  expect(p.decide[1]?.recommended).toBe('no')

  expect(spans(p.steps)).toEqual(parsePlanSteps(PLAN_FULL))
  expect(p.steps).toHaveLength(3)
  expect(p.steps[0]?.from).toBe(15)
  expect(p.steps[0]?.to).toBe(29)

  const s1 = p.steps[0]
  expect(s1?.title).toBe('Rapport · été')
  expect(s1?.requirements).toEqual([1, 2])
  expect(s1?.mechanical).toBe(true)
  expect(s1?.files.map(f => f.path)).toEqual(['app/report.py', 'docs/été.md', 'app/old.py'])
  expect(s1?.files.map(f => f.deleted)).toEqual([false, false, true])
  expect(s1?.why).toBe('the report needs a summer view.')
  expect(s1?.dependsOn).toEqual([])
  expect(s1?.reuses).toBe('`app/report.py:12` load(path)')
  expect(s1?.convention).toBe('the standard library csv.writer, as research.md recommends.')
  expect(s1?.tradeOff).toBe('slower on large files, simpler to read.')
  expect(s1?.commit).toBe('Add the summer report')
  expect(s1?.kind).toEqual(['backend', 'docs'])
  expect(s1?.sketch?.lang).toBe('python')
  expect(s1?.sketch?.code).toEqual(['# read the rows', 'def export(path):', '    return load(path)'])
  expect(s1?.diff).toBeNull()

  const s2 = p.steps[1]
  expect(s2?.mechanical).toBe(false)
  expect(s2?.why).toBe('the real why.')
  expect(s2?.dependsOn).toEqual([1])
  expect(s2?.reuses).toBe('')
  expect(s2?.tradeOff).toBe('')
  expect(s2?.kind).toEqual(['tests'])
  expect(s2?.sketch).toBeNull()
  expect(s2?.diff?.path).toBe('tests/test_report.py')
  expect(s2?.diff?.lang).toBe('diff')
  expect(s2?.diff?.code).toEqual([' def test_export():', '-    assert export() is None', '+    assert export("x.csv") == []'])

  expect(p.steps[2]?.dependsOn).toEqual([1, 2])
  expect(p.steps[2]?.commit).toBe('Document the summer report')

  expect(p.tests).toHaveLength(2)
  expect(p.tests[0]?.requirement).toBe('1')
  expect(p.tests[0]?.test).toBe('`tests/test_report.py` · `test_export_quotes`')
  expect(p.tests[0]?.asserts).toBe('A comma is quoted.')
  expect(p.tests[0]?.whyFails).toBe('There is no export.')
  expect(p.tests[1]?.asserts).toBe('An empty file gives a header | only.')
  expect(p.coverage).toHaveLength(2)
  expect(p.coverage[1]?.requirement).toBe('2')
  expect(p.coverage[1]?.steps).toBe('1, 2')
  expect(p.coverage[1]?.checks).toBe('eval 2, 2b')

  expect(p.docs).toEqual(['`README.md`: the export command.', '`docs/été.md`: the summer view.'])
  expect(p.accessibility).toEqual([])
  expect(p.lessons).toEqual(['csv-quoting (history.md:4): quote every field.'])
  expect(p.checksChanges).toEqual([])
  expect(p.security).toEqual(['**report path**: read from the command line. - Opened read-only.'])
  expect(p.deviations).toEqual(['Step 1: kept the old reader for one release.'])

  expect(p.risks).toHaveLength(3)
  expect(p.risks[0]?.text).toBe('A large file is slow (step 1).')
  expect(p.risks[0]?.steps).toEqual([1])
  expect(p.risks[1]?.steps).toEqual([2, 3])
  expect(p.risks[2]?.steps).toEqual([])

  expect(p.changes.map(c => c.round)).toEqual([2, 3])
  const r2 = p.changes[0]?.lines ?? []
  expect(r2).toHaveLength(2)
  expect(r2[0]?.text).toBe('Step 1: the sketch reads the rows first (answers L1, S2)')
  expect(r2[0]?.steps).toEqual([1])
  expect(r2[0]?.ids).toEqual(['L1', 'S2'])
  expect(r2[0]?.user).toBe(false)
  expect(r2[1]?.steps).toEqual([])
  expect(r2[1]?.ids).toEqual(['T1'])
  const r3 = p.changes[1]?.lines ?? []
  expect(r3[0]?.steps).toEqual([2, 3])
  expect(r3[0]?.ids).toEqual(['A12'])
  expect(r3[0]?.user).toBe(true)

  expect(p.flow.nodes).toHaveLength(3)
  expect(p.flow.nodes[0]?.name).toBe('web')
  expect(p.flow.nodes[0]?.kind).toBe('frontend')
  expect(p.flow.nodes[0]?.new).toBe(false)
  expect(p.flow.nodes[0]?.step).toBeNull()
  expect(p.flow.nodes[1]?.name).toBe('Rapport · été')
  expect(p.flow.nodes[1]?.kind).toBe('backend')
  expect(p.flow.nodes[1]?.new).toBe(true)
  expect(p.flow.nodes[1]?.step).toBe(2)
  expect(p.flow.nodes[2]?.name).toBe('disk')
  expect(p.flow.nodes[2]?.kind).toBe('')
  expect(p.flow.nodes[2]?.new).toBeNull()
  expect(p.flow.edges).toHaveLength(2)
  expect(p.flow.edges[0]?.from).toBe('web')
  expect(p.flow.edges[0]?.to).toBe('Rapport · été')
  expect(p.flow.edges[0]?.label).toBe('POST /export')
  expect(p.flow.edges[1]?.from).toBe('Rapport · été')
  expect(p.flow.edges[1]?.label).toBe('writes the CSV')

  expect(p.contract.endpoint.method).toBe('POST')
  expect(p.contract.endpoint.path).toBe('/export')
  expect(p.contract.items).toHaveLength(2)
  expect(p.contract.items[0]?.label).toBe('Request')
  expect(p.contract.items[0]?.side).toBe('shared')
  expect(p.contract.items[0]?.text).toBe('`{ path: string }`')
  expect(p.contract.items[1]?.side).toBe('backend')
})

test('parsePlan gives empty new fields for a plan without them', () => {
  const d = parsePlan(DEMO_PLAN)
  expect(spans(d.steps)).toEqual(parsePlanSteps(DEMO_PLAN))
  expect(d.steps).toHaveLength(3)
  expect(d.title).toBe('csv-export')
  expect(d.decide).toEqual([])
  expect(d.changes).toEqual([])
  expect(d.flow.nodes).toEqual([])
  expect(d.flow.edges).toEqual([])
  expect(d.contract.endpoint.method).toBe('')
  expect(d.contract.endpoint.path).toBe('')
  expect(d.contract.items).toEqual([])
  expect(d.steps[0]?.reuses).toBe('`app/report.py:12` load(path) reads DATA_FILE; export must call it with the argument, not the default.')
  expect(d.steps[0]?.files).toEqual([{ path: 'app/report.py', deleted: false }])
  for (const s of d.steps) {
    expect(s.why).toBe('')
    expect(s.commit).toBe('')
    expect(s.dependsOn).toEqual([])
    expect(s.kind).toEqual([])
    expect(s.mechanical).toBe(false)
    expect(s.sketch).toBeNull()
    expect(s.diff).toBeNull()
  }

  const noSteps = parsePlan('# Plan: Bare\n\n## At a glance\n- **Decide:** Keep the old route?\n\n## Risks and open questions\n- None\n\n## Changes in round 2\n- Steps 1, 2, Tests: both follow the docs (answers user)\n')
  expect(noSteps.steps).toEqual([])
  expect(noSteps.decide).toHaveLength(1)
  expect(noSteps.decide[0]?.question).toBe('Keep the old route?')
  expect(noSteps.decide[0]?.recommended).toBe('')
  expect(noSteps.slug).toBe('')
  expect(noSteps.tests).toEqual([])
  expect(noSteps.coverage).toEqual([])
  expect(noSteps.risks).toEqual([])
  expect(noSteps.changes[0]?.lines[0]?.steps).toEqual([1, 2])
  expect(noSteps.changes[0]?.lines[0]?.ids).toEqual([])
  expect(noSteps.changes[0]?.lines[0]?.user).toBe(true)
  expect(noSteps.deviations).toEqual([])

  expect(parsePlan('').steps).toEqual([])
  expect(parsePlan('## At a glance\n- **Decide:** none\n').decide).toEqual([])

  const odd = parsePlan('## Steps\n1. **One** — `a.ts` · requirements: 1\n   - Depends on: step one\n2. **Two** — `b.ts` · requirements: 1\n   - Depends on: steps 1 and 2\n')
  expect(odd.steps[0]?.dependsOn).toEqual([])
  expect(odd.steps[1]?.dependsOn).toEqual([])

  // Step 1's Sketch fence is never closed, so the fence line under step 2 closes it and the comment after it is
  // comment lines, not code.
  const unclosed = parsePlan([
    '## Steps',
    '1. **One** — `a.ts` · requirements: 1',
    '   - Sketch:',
    '     ```ts',
    '     open()',
    '2. **Two** — `b.ts` · requirements: 1',
    '   ```',
    '   <!-- note',
    '   more -->',
    '   - Commit: Add two',
    '',
  ].join('\n'))
  expect(unclosed.steps).toHaveLength(2)
  expect(unclosed.steps[0]?.sketch?.code).toEqual(['open()'])
  expect(unclosed.steps[1]?.sketch).toBeNull()
  expect(unclosed.steps[1]?.commit).toBe('Add two')
})

test('the moved readers come from plan-md.js and keep their old names', () => {
  expect(md.parseFileList).toBe(parseFileList)
  expect(md.keptFindings).toBe(keptFindings)
  expect(md.findingsInSpan).toBe(tree.findingsInSpan)
  expect(md.stripControls).toBe(stripControls)

  const finding = (path: string, line: number | null, tag: TreeFinding['tag']): TreeFinding =>
    ({ path, line, tag, title: 'x', confidence: null, security: null, state: 'open', round: 1, fixedBy: null })
  const view: FindingsView = { unit: 'round', round: 1, kept: 2, dropped: 0, findings: [finding('.tasks/t/plan.md', 11, 'IMPORTANT'), finding('.tasks/t/plan.md', 20, 'NIT')] }
  const span = md.findingsInSpan(view.findings, '.tasks/t/plan.md', 10, 14)
  expect(tree.stepFindings(view, '.tasks/t/plan.md', { from: 10, to: 14 }, [])).toEqual({ important: span.length, awaiting: 0, nit: 0, preExisting: 0 })

  const items = [
    { path: 'plan.md', line: 10, name: 'first' },
    { path: 'plan.md', line: 14, name: 'last' },
    { path: 'plan.md', line: 15, name: 'after' },
    { path: 'plan.md', line: null, name: 'no line' },
    { path: 'other.md', line: 12, name: 'other path' },
  ]
  expect(md.findingsInSpan(items, 'plan.md', 10, 14).map(i => i.name)).toEqual(['first', 'last'])
})

test('the Plan model comes from plan-md.js and keeps its old names', () => {
  expect(pv.planViewOf).toBe(md.planViewOf)
  expect(pv.coverageOf).toBe(md.coverageOf)
  expect(pv.planHeader).toBe(md.planHeader)
  expect(pv.waveRows).toBe(md.waveRows)
  expect(pv.plannedFiles).toBe(md.plannedFiles)
  expect(pv.fileMark).toBe(md.fileMark)
  expect(pv.stepFindings).toBe(md.planStepFindings)
  expect(pv.criteriaRows).toBe(md.criteriaRows)
  expect(pv.criteriaCounts).toBe(md.criteriaCounts)
  expect(pv.riskRows).toBe(md.riskRows)
  expect(pv.historyRows).toBe(md.historyRows)
  expect(task.plural).toBe(md.plural)
  expect(tree.slashes).toBe(md.slashes)
  expect(tree.repoPath).toBe(md.repoPath)
  expect(tree.splitLoc).toBe(md.splitLoc)
  for (const f of [md.planViewOf, md.coverageOf, md.planHeader, md.plural, md.slashes, md.repoPath, md.splitLoc]) expect(typeof f).toBe('function')
})

// The plan-tab fixtures at plan review round 2, built only from plan-md.js, as the page builds them.
const mdView = (over: Partial<Parameters<typeof md.planViewOf>[0]> = {}) => md.planViewOf({
  slug: 'report-csv',
  plan: PLAN_TAB,
  rd: RD_TICKET,
  ticket: TICKET_MD,
  files: md.parseFileList(FILES_TSV)?.files ?? null,
  requirements: md.parseRequirements(RD_TICKET),
  rounds: [{ n: 1, survivors: SURVIVORS_1 }, { n: 2, survivors: SURVIVORS_2 }, { n: 3, survivors: null }],
  current: 2,
  roots: ['/work/app'],
  ...over,
})

test("the Plan model's functions keep their contracts when called from plan-md.js", () => {
  const v = mdView()
  expect(v.findings.map(f => [f.path, f.id])).toEqual([['.tasks/report-csv/plan.md', 'A3']])
  expect(v.rounds).toEqual([{ n: 1, ids: ['L1', 'T2'] }, { n: 2, ids: ['A3'] }])
  expect(md.coverageOf(v).map(c => [c.n, c.steps])).toEqual([['1', [1]], ['2', [2]], ['3', [3]], ['4', [4]], ['5', []]])
  expect(md.planHeader(v)).toEqual({ line: 'MEDIUM · 4 steps', items: ['4 of 5 requirements covered', '1 open question', 'checks change'] })
  expect(md.waveRows(v)).toEqual(['wave 1: steps 1 and 3', 'wave 2: steps 2 and 4'])
  const planned = md.plannedFiles(v)
  expect(planned.map(f => md.fileMark(f.path, v.files))).toEqual(['M', 'A', 'D −12', '?', 'M', 'A'])
  expect(md.fileMark('app/report.py', null)).toBe('')
  const r1 = mdView({ current: 1 })
  const step2 = r1.plan.steps[1]
  expect(step2 && md.planStepFindings(r1, step2).map(f => f.id)).toEqual(['L1'])
  expect(md.criteriaRows(v).map(r => [r.mark, r.id, r.reqs])).toEqual([['✓', 'AC1', ['2', '4b']], ['−', 'AC2', []], ['✓', 'AC3', ['3']], ['!', '', ['5']]])
  expect(md.riskRows(v).map(r => r.steps)).toEqual([[1], [2, 3], []])
  expect(md.historyRows(v).map(r => r.kind)).toEqual(['changes', 'bullet', 'bullet', 'findings', 'findings'])

  // The helpers moved with the model.
  expect(md.plural(1, 'step')).toBe('1 step')
  expect(md.plural(2, 'step')).toBe('2 steps')
  expect(md.slashes('a\\b\\c')).toBe('a/b/c')
  expect(md.repoPath('/work/app/x.py', ['/work/app'])).toBe('x.py')
  expect(md.repoPath('./D:\\work\\src\\a.ts', ['D:\\work\\'])).toBe('src/a.ts')
  expect(md.splitLoc('C:/repo/app/x.py:13')).toEqual({ path: 'C:/repo/app/x.py', line: 13 })
  expect(md.splitLoc('app/x.py')).toEqual({ path: 'app/x.py', line: null })
})

test('waveRows reads the steps of a wave in words', () => {
  expect(md.andList([2])).toBe('2')
  expect(md.andList([1, 3])).toBe('1 and 3')
  expect(md.andList([1, 3, 4])).toBe('1, 3 and 4')
  expect(md.waveRows(mdView())).toEqual(['wave 1: steps 1 and 3', 'wave 2: steps 2 and 4'])
  // Steps 1, 3 and 4 share no file and wait on no step; step 2 shares a.py with step 1 and waits on it.
  const plan = [
    '## Steps',
    '1. **One** — `a.py` · requirements: 1',
    '2. **Two** — `a.py` · requirements: 1',
    '   - Depends on: step 1',
    '3. **Three** — `b.py` · requirements: 1',
    '4. **Four** — `c.py` · requirements: 1',
    '',
  ].join('\n')
  expect(md.waveRows(mdView({ plan }))).toEqual(['wave 1: steps 1, 3 and 4', 'wave 2: step 2'])
})

test('criteriaCounts counts mapped and left-out criteria', () => {
  expect(md.criteriaCounts(mdView())).toEqual({ mapped: 2, leftOut: 1, total: 3 })
  expect(md.criteriaCounts(mdView({ ticket: null }))).toEqual({ mapped: 0, leftOut: 0, total: 0 })
  expect(md.criteriaCounts(mdView({ rd: '', requirements: [] }))).toEqual({ mapped: 0, leftOut: 0, total: 0 })
})

test('parseRequirements reads rd.md requirements as parseSpec does', () => {
  const rd = [
    '# Export',
    '',
    '## Requirements',
    '1. **One shared helper.** Both views call it.',
    '2. The report downloads as `CSV`.',
    '2b. A lettered item stays part of requirement 2.',
    '3. **Docs:** add a section to the guide.',
    '',
    '## Non-goals',
    '- none',
    '',
  ].join('\n')
  const reqs = md.parseRequirements(rd)
  expect(reqs).toEqual([
    { n: '1', title: 'One shared helper' },
    { n: '2', title: 'The report downloads as CSV.' },
    { n: '3', title: 'Docs: add a section to the guide.' },
  ])
  expect(task.parseSpec(rd)?.requirements).toEqual(reqs)
  expect(md.parseRequirements('')).toEqual([])
})

test('keptFindings keeps a finding id from its ID line', () => {
  const kept = md.keptFindings(`Summary: 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/t/plan.md:12 — Pattern Category: Missing step
Confidence: 90
ID: L1
Mechanism: step 2 skips the export.

[NIT] .tasks/t/plan.md:30 — wording
Confidence: 40
`)
  expect(kept).toEqual([
    { tag: 'IMPORTANT', loc: '.tasks/t/plan.md:12', title: 'Missing step', confidence: 90, security: null, id: 'L1' },
    { tag: 'NIT', loc: '.tasks/t/plan.md:30', title: 'wording', confidence: 40, security: null },
  ])
  expect('id' in (kept[1] ?? {})).toBe(false)
})

test('parseTicketMd reads every ticket.md field and gates the link', () => {
  const t = md.parseTicketMd(TICKET_MD)
  expect(t).toEqual({
    tracker: 'github',
    id: 'octo/app#12',
    url: 'https://github.com/octo/app/issues/12',
    title: 'Export the report as CSV',
    status: 'open',
    priority: 'P2',
    snapshot: '2026-12-02',
    summary: 'line one\nline two',
    criteria: [
      { id: 'AC1', text: 'The report downloads as a CSV file.' },
      { id: 'AC2', text: 'Commas in a field are quoted.' },
      { id: 'AC3', text: 'The header row names every column.' },
    ],
  })

  const withUrl = (url: string) => TICKET_MD.replace('https://github.com/octo/app/issues/12', url)
  for (const bad of ['javascript:alert(1)', 'http://x', 'file:///etc/passwd', 'none'])
    expect(md.parseTicketMd(withUrl(bad))?.url).toBeNull()
  const at2048 = 'https://x.example/' + 'a'.repeat(2048 - 'https://x.example/'.length)
  expect(at2048).toHaveLength(2048)
  expect(md.parseTicketMd(withUrl(at2048))?.url).toBe(at2048)
  expect(md.parseTicketMd(withUrl(at2048 + 'a'))?.url).toBeNull()

  const hostile = md.parseTicketMd(TICKET_MD.replace('Export the report', 'Export \u001b[31mthe\u0007 report\u009b'))
  expect(hostile?.title).toBe('Export [31mthe report as CSV')

  const none = TICKET_MD.replace(/## Acceptance criteria[\s\S]*$/, '## Acceptance criteria\n- none: the ticket lists no acceptance criteria\n')
  expect(md.parseTicketMd(none)?.criteria).toEqual([])
  expect(md.parseTicketMd(TICKET_MD.replace('- **Priority:** P2', '- **Priority:** none'))?.priority).toBeNull()

  expect(md.parseTicketMd('')).toBeNull()
  expect(md.parseTicketMd(' \n\n')).toBeNull()
})

test('parseTicketCriteria reads mapped and left-out criteria', () => {
  expect(md.parseTicketCriteria(RD_TICKET)).toEqual([
    { id: 'AC1', reqs: ['2', '4b'] },
    { id: 'AC2', leftOut: 'not in this release' },
    { id: 'AC3', reqs: ['3'] },
  ])

  const crit = (lines: string) => RD_TICKET.replace(/## Ticket criteria\n[\s\S]*?\n\n/, `## Ticket criteria\n${lines}\n\n`)
  expect(md.parseTicketCriteria(crit('- none: the task has no ticket criteria'))).toEqual([])
  expect(md.parseTicketCriteria(crit('- AC1 → 2\n- AC2 → two, 3\n- AC3 → left out:  \n- AC4 2\n- AC5 → 5'))).toEqual([
    { id: 'AC1', reqs: ['2'] },
    { id: 'AC5', reqs: ['5'] },
  ])
  expect(md.parseTicketCriteria(crit('- AC2 → left out: not \u001bin this\u0007 release'))).toEqual([
    { id: 'AC2', leftOut: 'not in this release' },
  ])
  expect(md.parseTicketCriteria(RD_TICKET.replace('## Ticket criteria', '## Criteria'))).toBeNull()
})

test('parsePlan drops placeholder bullets from its list fields', () => {
  const plan = (sections: Record<string, string[]>) =>
    ['# Plan: Placeholders', '', ...Object.entries(sections).flatMap(([h, bs]) => [`## ${h}`, ...bs, ''])].join('\n')
  const only = ['- None', '- None apply', '- Not applicable (no UI change)', '- none: nothing to do']
  const p = parsePlan(plan({ 'Checks changes': only, Docs: only, Accessibility: only, Security: only, Lessons: only }))
  expect(p.checksChanges).toEqual([])
  expect(p.docs).toEqual([])
  expect(p.accessibility).toEqual([])
  expect(p.security).toEqual([])
  expect(p.lessons).toEqual([])

  const odd = parsePlan(plan({ Docs: ['- NONE.', '- none (the change is internal)', '- not applicable: no docs', '- Not Applicable.'] }))
  expect(odd.docs).toEqual([])

  const risks = parsePlan(plan({ 'Risks and open questions': ['- None apply', '- Not applicable (no risk)'] }))
  expect(risks.risks).toEqual([])

  const mixed = parsePlan(plan({
    Docs: ['- None', '- `README.md`: the export command.'],
    Lessons: ['- Nonetheless quote every field.', '- Not applicable'],
    'Risks and open questions': ['- None apply', '- A large file is slow (step 1).'],
  }))
  expect(mixed.docs).toEqual(['`README.md`: the export command.'])
  expect(mixed.lessons).toEqual(['Nonetheless quote every field.'])
  expect(mixed.risks).toEqual([{ text: 'A large file is slow (step 1).', steps: [1] }])
})

test('parsePlan drops a None bullet that gives its reason after a full stop or a dash', () => {
  const plan = (sections: Record<string, string[]>) =>
    ['# Plan: Placeholders', '', ...Object.entries(sections).flatMap(([h, bs]) => [`## ${h}`, ...bs, ''])].join('\n')
  const only = [
    '- None. The change is internal.', '- NONE — the change is internal (ünïcode)', '- none – nothing here',
    '- None - nothing here', '- None apply. No risk', '- None apply — no risk', '- None—x', '- None —', '- None -',
    '- None .',
  ]
  const p = parsePlan(plan({
    'Checks changes': only, Docs: only, Accessibility: only, Lessons: only, Security: only,
    'Risks and open questions': only,
  }))
  expect(p.checksChanges).toEqual([])
  expect(p.docs).toEqual([])
  expect(p.accessibility).toEqual([])
  expect(p.lessons).toEqual([])
  expect(p.security).toEqual([])
  expect(p.risks).toEqual([])

  const entries = parsePlan(plan({ Docs: [
    '- None. why', '- Nonetheless x', '- Nonexistent x', '- None-shot x', '- None.md x', '- Docs: none needed x',
    '- Docs: none — see the guide', '- None -x', '- None- x',
  ] }))
  expect(entries.docs).toEqual([
    'Nonetheless x', 'Nonexistent x', 'None-shot x', 'None.md x', 'Docs: none needed x', 'Docs: none — see the guide',
    'None -x', 'None- x',
  ])
})

test('parsePlan joins a head field\'s indented wrapped lines on to the line before', () => {
  const p = parsePlan([
    '# Plan: Wrapped',
    '',
    '- **Slug:** `wrapped`',
    '- **Approach:** Two steps: the reader first,',
    '  then the page. <!-- a note -->',
    '\tThe end.',
    'not indented, so not the approach',
    '- **Risk tier:** LOW',
    '  continued tier',
    '',
    'not indented after a blank line, so not the tier',
    '## Steps',
  ].join('\n'))
  expect(p.slug).toBe('wrapped')
  expect(p.approach).toBe('Two steps: the reader first, then the page. The end.')
  expect(p.risk).toBe('LOW continued tier')
})

test('parsePlan keeps a head field\'s indented sub-bullets as list lines, and its paragraph after a blank line', () => {
  // As this task's own plan.md writes its Approach: a sentence, two indented sub-bullets (the second wrapped), a blank
  // line, then an indented paragraph, before a blank line and the next column-0 bullet.
  const p = parsePlan([
    '# Plan: Nested',
    '',
    '- **Approach:** One step:',
    '  - The demo works out the repo path',
    '    before it reads its arguments.',
    '  - Its help prints the real path.',
    '',
    '  The halted design still holds.',
    '  There is no wide refactor.',
    '',
    '- **Risk tier:** LOW',
    '## Steps',
  ].join('\n'))
  expect(p.approach).toBe('One step:\n- The demo works out the repo path before it reads its arguments.\n- Its help prints the real path.\n\nThe halted design still holds. There is no wide refactor.')
  expect(p.risk).toBe('LOW')
})

test('parsePlanSteps reads a lettered requirement as its number', () => {
  const steps = parsePlanSteps('## Steps\n1. **One** — `a.ts` · requirements: 2, 4b\n2. **Two** — `b.ts` · requirements: 4, 4b\n3. **Three** — `c.ts` · requirements: 5c, 1, 5\n')
  expect(steps.map(s => s.requirements)).toEqual([[2, 4], [4], [5, 1]])
})

test('planWaves puts each step in the earliest wave its dependencies and files allow', () => {
  const step = (n: number, dependsOn: number[], paths: string[]) =>
    ({ n, dependsOn, files: paths.map(path => ({ path, deleted: false })) })
  expect(md.planWaves([
    step(1, [], ['a.ts']),
    step(2, [], ['a.ts']),
    step(3, [], ['c.ts']),
    step(4, [3], ['d.ts']),
  ])).toEqual([[1, 3], [2, 4]])

  expect(md.planWaves([step(1, [9], ['a.ts']), step(2, [1, 7], ['b.ts'])])).toEqual([[1], [2]])
  expect(md.planWaves([step(1, [], ['a.ts']), { n: 2, dependsOn: [], files: [{ path: 'a.ts', deleted: true }] }])).toEqual([[1], [2]])
  expect(md.planWaves([step(1, [], ['a.ts']), step(2, [], ['a.ts']), step(3, [], ['a.ts']), step(4, [1], ['b.ts'])])).toEqual([[1], [2, 4], [3]])
  expect(md.planWaves([])).toEqual([])
})

test("fileKinds picks a file's kinds from its step's Kind list", () => {
  const step = (kind: string[], paths: string[]) => ({ kind, files: paths.map(path => ({ path, deleted: false })) })
  const kind = ['data', 'ci']
  const got = md.fileKinds('web/a.tsx', { kind, files: [] })
  expect(got).toEqual(['data', 'ci'])
  expect(got).not.toBe(kind)
  expect(md.fileKinds('web/a.tsx', { kind: [], files: [] })).toEqual(['frontend'])

  // A Kind: docs step's changelog.d/ and tests/ files stay docs.
  const docs = step(['docs'], ['changelog.d/x.md', 'tests/a.bats'])
  expect(md.fileKinds('changelog.d/x.md', docs)).toEqual(['docs'])
  expect(md.fileKinds('tests/a.bats', docs)).toEqual(['docs'])
  // A file's folder or name picks among the listed kinds; an unmatched file takes the kinds no other file claimed.
  const sd = step(['skills', 'docs'], ['skills/plan/SKILL.md', 'README.md'])
  expect(md.fileKinds('skills/plan/SKILL.md', sd)).toEqual(['skills'])
  expect(md.fileKinds('README.md', sd)).toEqual(['docs'])
  expect(md.fileKinds('agents/planner.md', step(['agents', 'docs'], ['agents/planner.md', 'README.md']))).toEqual(['agents'])
  const hst = step(['hooks', 'scripts', 'tests'], ['hooks/a.sh', 'bin/x', 'libexec/y', 'tests/a.bats'])
  expect(['hooks/a.sh', 'bin/x', 'libexec/y', 'tests/a.bats'].map(p => md.fileKinds(p, hst)))
    .toEqual([['hooks'], ['scripts'], ['scripts'], ['tests']])
  // When every listed kind went to another file, the unmatched file takes the whole list.
  const ic = step(['infra', 'ci'], ['Dockerfile', '.gitlab-ci.yml', 'notes.txt'])
  expect(['Dockerfile', '.gitlab-ci.yml', 'notes.txt'].map(p => md.fileKinds(p, ic))).toEqual([['infra'], ['ci'], ['infra', 'ci']])
  // Today's path rules don't run in a Kind: step, so an old plan's files each take the whole list.
  const fd = step(['frontend', 'docs'], ['web/a.tsx', 'README.md'])
  expect(['web/a.tsx', 'README.md'].map(p => md.fileKinds(p, fd))).toEqual([['frontend', 'docs'], ['frontend', 'docs']])
  // templates/ is infra at any depth; modules/ only as the first folder, as are the plugin folders.
  expect(md.fileKinds('chart/templates/dep.yaml', step(['infra', 'docs'], ['chart/templates/dep.yaml', 'README.md']))).toEqual(['infra'])
  expect(md.fileKinds('modules/vpc/main.go', step(['infra', 'backend'], ['modules/vpc/main.go', 'server/a.js']))).toEqual(['infra'])
  expect(md.fileKinds('tests/hooks/x.bats', step(['hooks', 'tests'], ['hooks/a.sh', 'tests/hooks/x.bats']))).toEqual(['tests'])
  expect(md.fileKinds('lib/modules/a.ts', step(['infra', 'docs'], ['lib/modules/a.ts', 'README.md']))).toEqual(['infra', 'docs'])
  // A file that matches two listed kinds takes both, in the list's order.
  expect(md.fileKinds('skills/plan/templates/plan.html', step(['infra', 'skills'], ['skills/plan/templates/plan.html'])))
    .toEqual(['infra', 'skills'])
  // A step passed without `files` has no other files: a match takes its kinds, no match the whole list.
  // The cast stands for an untyped JS caller; the typed callers always pass `files`.
  const noFiles = { kind: ['hooks', 'docs'] } as Parameters<typeof md.fileKinds>[1]
  expect(md.fileKinds('hooks/a.sh', noFiles)).toEqual(['hooks'])
  expect(md.fileKinds('x.txt', noFiles)).toEqual(['hooks', 'docs'])
  // Backslashes read as `/`.
  expect(md.fileKinds('skills\\plan\\SKILL.md', step(['skills', 'docs'], ['skills\\plan\\SKILL.md', 'README.md']))).toEqual(['skills'])
})

test('fileKinds without a Kind reads stack-specific names first', () => {
  const files = (paths: string[]) => paths.map(path => ({ path, deleted: false }))
  expect(md.fileKinds('web/a.tsx', null)).toEqual(['frontend'])
  const rows: [string, string[]][] = [
    ['.github/x.md', ['ci']],
    ['web/README.md', ['docs']],
    ['web/docs/a.png', ['docs']],
    ['server/db/a.js', ['data']],
    ['server/queries/x.js', ['data']],
    ['server/a.js', ['backend']],
    ['server\\a.js', ['backend']],
    ['web/a.tsx', ['frontend']],
    ['shared/a.ts', ['frontend', 'backend']],
    ['lib/a.ts', []],
    ['main.tf', ['infra']],
    ['infra\\main.tf', ['infra']],
    ['x.tf.json', ['infra']],
    ['x.tofu', ['infra']],
    ['.terraform.lock.hcl', ['infra']],
    ['deploy/Chart.yaml', ['infra']],
    ['k8s/kustomization.yml', ['infra']],
    ['Dockerfile', ['infra']],
    ['api.Dockerfile', ['infra']],
    ['compose.yaml', ['infra']],
    ['docker-compose.yml', ['infra']],
    ['cdk.json', ['infra']],
    ['Pulumi.yaml', ['infra']],
    ['Pulumi.dev.yaml', ['infra']],
    ['tests/Dockerfile', ['infra']],
    ['Jenkinsfile', ['ci']],
    ['.gitlab-ci.yml', ['ci']],
    ['azure-pipelines.yml', ['ci']],
    ['.circleci/config.yml', ['ci']],
    ['.buildkite/pipeline.yml', ['ci']],
    ['.github/workflows/a.yml', ['ci']],
    ['package.json', ['build']],
    ['web/package.json', ['build']],
    ['Cargo.lock', ['build']],
    ['go.mod', ['build']],
    ['pyproject.toml', ['build']],
    ['settings.gradle.kts', ['build']],
    ['pubspec.yaml', ['build']],
    ['tests/a.bats', ['tests']],
    ['tests/README.md', ['tests']],
    ['web/a.test.tsx', ['tests']],
    ['server/a.spec.ts', ['tests']],
    ['pkg/a_test.go', ['tests']],
    ['src/test_a.py', ['tests']],
    ['web/__tests__/a.js', ['tests']],
    ['e2e/login.ts', ['tests']],
    ['changelog.d/x.md', ['changelog']],
    ['CHANGELOG.md', ['changelog']],
    ['docs/changelog.d/x.md', ['docs']],
    ['skills/plan/SKILL.md', ['docs']],
    ['hooks/a.sh', []],
    ['bin/quorum-x', []],
    ['chart/templates/dep.yaml', []],
    ['modules/vpc/main.go', []],
  ]
  for (const [path, want] of rows) expect([path, md.fileKinds(path)]).toEqual([path, want])

  expect(md.stepKinds({ kind: ['ci'], files: files(['web/a.tsx']) })).toEqual(['ci'])
  expect(md.stepKinds({ kind: [], files: files(['server/a.js', 'web/a.tsx', 'shared/a.ts', 'lib/a.ts']) }))
    .toEqual(['backend', 'frontend'])
  expect(md.stepKinds({ kind: [], files: files(['main.tf', 'tests/a.bats', 'web/a.tsx']) })).toEqual(['infra', 'tests', 'frontend'])
  const steps = [
    { kind: [], files: files(['web/a.tsx']) },
    { kind: ['data', 'frontend'], files: files(['web/a.tsx', 'server/a.js']) },
    { kind: [], files: files(['server/a.js']) },
  ]
  expect(md.pathKinds('web/a.tsx', steps)).toEqual(['frontend', 'data'])
  expect(md.pathKinds('server/a.js', steps)).toEqual(['data', 'frontend', 'backend'])
  expect(md.pathKinds('lib/a.ts', steps)).toEqual([])
})

test('parsePlanNotes and setPlanNote keep one section per note and strip control bytes', () => {
  const at = (key: string, title: string) => ({ slug: 'demo', key, title })

  // From an empty file, the first save writes the header; then each note goes in step order, the whole plan last.
  const one = md.setPlanNote('', at('step:2', 'Write the parser'), 'check the order\n## Step 9: fake')
  expect(one).toBe('# Plan notes: demo\n\n## Step 2: Write the parser\n  check the order\n  ## Step 9: fake\n')
  const two = md.setPlanNote(one, at('whole', ''), 'ship it\n\n')
  const three = md.setPlanNote(two, at('step:1', 'Add the format'), '\n first\n\n second  \n\n')
  expect(three).toBe([
    '# Plan notes: demo',
    '',
    '## Step 1: Add the format',
    '   first',
    '  ',
    '   second  ',
    '',
    '## Step 2: Write the parser',
    '  check the order',
    '  ## Step 9: fake',
    '',
    '## Whole plan',
    '  ship it',
    '',
  ].join('\n'))
  // Every line after the header is a note heading, a blank separator, or indented, so no note line starts a heading.
  for (const l of three.split('\n').slice(2)) expect(l === '' || l.startsWith('  ') || /^## (Step \d+: |Whole plan$)/.test(l)).toBe(true)

  // The `## Step 9: fake` line stays text; key, step, title and text round-trip with inner newlines kept.
  expect(md.parsePlanNotes(three)).toEqual([
    { key: 'step:1', step: 1, title: 'Add the format', text: ' first\n\n second  ' },
    { key: 'step:2', step: 2, title: 'Write the parser', text: 'check the order\n## Step 9: fake' },
    { key: 'whole', step: null, title: '', text: 'ship it' },
  ])

  // ESC, BEL, a C1 byte and \r go from the note and the title; \n stays.
  const dirty = md.setPlanNote(three, at('step:2', 'Write\u001b the\u0007 parser\r'), 'a\u001b[31mb\u0007c\u0085d\r\ne')
  expect(md.parsePlanNotes(dirty)[1]).toEqual({ key: 'step:2', step: 2, title: 'Write the parser', text: 'a[31mbcd\ne' })
  expect(dirty).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/)

  // A new title rewrites only that section's heading.
  const retitled = md.setPlanNote(three, at('step:2', 'Parse the notes'), 'check the order\n## Step 9: fake')
  const changed = retitled.split('\n').map((l, i) => (l === three.split('\n')[i] ? null : [l, three.split('\n')[i]])).filter(Boolean)
  expect(changed).toEqual([['## Step 2: Parse the notes', '## Step 2: Write the parser']])

  // A note that's empty after trimming removes its section and keeps the others as they were.
  const removed = md.setPlanNote(three, at('step:1', 'Add the format'), '  \n \n')
  expect(removed).toBe(two)
  expect(md.parsePlanNotes(removed).map(n => n.key)).toEqual(['step:2', 'whole'])
  expect(md.setPlanNote(md.setPlanNote(removed, at('step:2', ''), ''), at('whole', ''), '')).toBe('# Plan notes: demo\n')
  expect(md.setPlanNote('', at('step:1', 'Add the format'), ' \n')).toBe('')

  // A 4 KB note of 80 lines reads back byte-identical.
  const big = Array.from({ length: 80 }, (_, i) => `${String(i).padStart(2, '0')} ${'x'.repeat(48)}`).join('\n')
  expect(big.length).toBeGreaterThan(4096)
  expect(md.parsePlanNotes(md.setPlanNote('', at('step:4', 'Big'), big))).toEqual([{ key: 'step:4', step: 4, title: 'Big', text: big }])

  // A hand-written file, read directly: the preface is ignored, a column-0 `### other` or `## Step two: x` is
  // skipped without ending the section, and ESC and \r are dropped from body lines and headings.
  const hand = [
    'Notes I keep by hand',
    '## Step 3: Docs\r',
    '  first line\u001b[0m\r',
    '### other',
    '## Step two: nope',
    '  second line',
    '',
    '## Step 5: Empty',
    '',
    '## Whole plan',
    '  all good',
  ].join('\n')
  expect(md.parsePlanNotes(hand)).toEqual([
    { key: 'step:3', step: 3, title: 'Docs', text: 'first line[0m\nsecond line' },
    { key: 'whole', step: null, title: '', text: 'all good' },
  ])
  // Setting another note keeps a hand-written section's lines byte for byte.
  const handSet = md.setPlanNote(hand, at('step:4', 'Tests'), 'more')
  expect(handSet).toBe(`${hand.split('\n').slice(0, 7).join('\n')}\n## Step 4: Tests\n  more\n\n${hand.split('\n').slice(7).join('\n')}\n`)
})

// ---- The visuals' model: shaped like tests/fixtures/render-plan-visuals/ (steps 1–4 with requirements 1 / 1, 2 / 3 /
// 4, step 2 depending on 1 and step 3 on 2; Tests rows 1 and 3b; AC1 → 1, 2, AC2 → 2, 3 and AC3 left out).

const VIS_PLAN = [
  '# Plan: Export jobs',
  '',
  '- **Slug:** `export-jobs`',
  '- **Risk tier:** MEDIUM',
  '',
  '## Steps',
  '1. **The export button** — `web/ExportButton.tsx`, `shared/export.ts` · requirements: 1',
  '   - Depends on: none',
  '2. **The export api** — `server/export.js` · requirements: 1, 2',
  '   - Kind: backend',
  '   - Depends on: step 1',
  '3. **The job queries** — `server/queries/jobs.js`, `app/old.py` (delete), `assets/logo.png` (delete) · requirements: 3',
  '   - Depends on: step 2',
  '4. **The docs** — `docs/export.md`, `.github/workflows/ci.yml` · requirements: 4',
  '   - Depends on: none',
  '',
  '## Tests',
  '| Requirement | Test | Asserts | Why it fails |',
  '|---|---|---|---|',
  '| 1 | export.test.ts | the button | no button |',
  '| 3b | jobs.test.ts | the query | no query |',
  '',
  '## Flow',
  '- web form (frontend, existing, step 1) -> export api (backend, new, step 2): POST /export',
  '- export api -> job queue (data, new, step 3): enqueue',
  '- export api -> audit log (data, existing): log request',
  '- job queue -> audit log: job done',
  '- export api -> mailer (client, new): send link',
  '- mailer -> inbox: delivers',
  '- job queue -> export api: status',
  '',
].join('\n')

const VIS_RD = [
  '# Export jobs',
  '',
  '## Requirements',
  '1. **The button.** It starts an export.',
  '2. **The api.** It queues a job.',
  '3. **The queries.** They read jobs.',
  '4. **The docs.** They say how.',
  '5. **The limit.** Later.',
  '',
  '## Ticket criteria',
  '- AC1 → 1, 2',
  '- AC2 → 2, 3',
  '- AC3 → left out: later',
  '',
].join('\n')

const VIS_TICKET = [
  '# Ticket snapshot',
  '- **Tracker:** github',
  '- **ID:** octo/app#7',
  '',
  '## Acceptance criteria',
  '- AC1: An export starts from the button.',
  '- AC2: The job runs in the queue.',
  '- AC3: Exports are rate limited.',
  '',
].join('\n')

const VIS_FILES = [
  `# quorum-files 1 head=${'a'.repeat(40)} base=- since=- recorded=0`,
  'D\t0\t12\tapp/old.py\t-\t3\t-',
  'D\tbin\tbin\tassets/logo.png\t-\t3\t-',
  'M\t-\t-\tdocs/export.md\t-\t4\t-',
  'R\t-\t-\tserver/export.js\tserver/exports.js\t2\t-',
  'A\t-\t-\tserver/queries/jobs.js\t-\t3\t-',
  'M\t-\t-\tshared/export.ts\t-\t1\t-',
  'A\t-\t-\tweb/ExportButton.tsx\t-\t1\t-',
  'M\t-\t-\tlib/unplanned.ts\t-\t-\t-',
  '',
].join('\n')

const visView = (over: Partial<Parameters<typeof md.planViewOf>[0]> = {}) => md.planViewOf({
  slug: 'export-jobs',
  plan: VIS_PLAN,
  rd: VIS_RD,
  ticket: VIS_TICKET,
  files: md.parseFileList(VIS_FILES)?.files ?? null,
  requirements: md.parseRequirements(VIS_RD),
  rounds: [],
  current: 0,
  roots: [],
  ...over,
})

test('fileCounts counts new edited and deleted files and says when there is no record', () => {
  const c = md.fileCounts(visView())
  expect(c).toEqual({ files: 8, added: 2, edited: 3, deleted: 2, steps: 4, recorded: true, line: '8 files · 2 new · 3 edited · 2 deleted · 4 steps' })
  const none = md.fileCounts(visView({ files: null }))
  expect(none).toEqual({ files: 8, added: 0, edited: 0, deleted: 0, steps: 4, recorded: false, line: '8 files · no change record' })
  const one = md.fileCounts(visView({ plan: '## Steps\n1. **One** — `web/ExportButton.tsx` · requirements: 1\n' }))
  expect(one.line).toBe('1 file · 1 new · 0 edited · 0 deleted · 1 step')
})

test('panelKinds labels a kindless file other and lists kinds in chip order', () => {
  const p = md.panelKinds(visView())
  expect(p.files).toEqual([
    { path: 'web/ExportButton.tsx', kinds: ['frontend'] },
    { path: 'shared/export.ts', kinds: ['frontend', 'backend'] },
    { path: 'server/export.js', kinds: ['backend'] },
    { path: 'server/queries/jobs.js', kinds: ['data'] },
    { path: 'app/old.py', kinds: ['other'] },
    { path: 'assets/logo.png', kinds: ['other'] },
    { path: 'docs/export.md', kinds: ['docs'] },
    { path: '.github/workflows/ci.yml', kinds: ['ci'] },
  ])
  expect(p.kinds).toEqual([
    { kind: 'frontend', files: 2 }, { kind: 'backend', files: 2 }, { kind: 'data', files: 1 }, { kind: 'ci', files: 1 },
    { kind: 'docs', files: 1 }, { kind: 'other', files: 2 },
  ])

  // A step whose Kind: is `other` joins the one `other` entry; other kinds come after the five, first-seen.
  const odd = md.panelKinds(visView({ plan: [
    '## Steps',
    '1. **A** — `lib/a.ts` · requirements: 1',
    '2. **B** — `lib/b.ts` · requirements: 1',
    '   - Kind: other',
    '3. **C** — `lib/c.ts` · requirements: 1',
    '   - Kind: client, frontend',
    '4. **D** — `lib/d.ts`, `web/x.tsx` · requirements: 1',
    '   - Kind: zeta',
    '',
  ].join('\n') }))
  expect(odd.files.map(f => f.kinds)).toEqual([['other'], ['other'], ['client', 'frontend'], ['zeta'], ['zeta']])
  expect(odd.kinds).toEqual([{ kind: 'frontend', files: 1 }, { kind: 'client', files: 1 }, { kind: 'zeta', files: 2 }, { kind: 'other', files: 2 }])

  // The new kinds sit in the chip order too: frontend, then tests, then scripts, whatever order the steps name them.
  const plugin = md.panelKinds(visView({ plan: [
    '## Steps',
    '1. **A** — `bin/a` · requirements: 1',
    '   - Kind: scripts',
    '2. **B** — `tests/a.bats` · requirements: 1',
    '   - Kind: tests',
    '3. **C** — `web/a.tsx` · requirements: 1',
    '   - Kind: frontend',
    '',
  ].join('\n') }))
  expect(plugin.kinds.map(k => k.kind)).toEqual(['frontend', 'tests', 'scripts'])
})

test('kindSlots gives each kind its home slot or the first free slot in plan order', () => {
  // One step per Kind: list, each with one file of its own.
  const plan = (kinds: string[][], flow: string[] = []) => parsePlan([
    '## Steps',
    ...kinds.flatMap((k, i) => [`${i + 1}. **S${i + 1}** — \`lib/f${i + 1}.txt\` · requirements: 1`, ...(k.length > 0 ? [`   - Kind: ${k.join(', ')}`] : [])]),
    ...(flow.length > 0 ? ['', '## Flow', ...flow] : []),
    '',
  ].join('\n'))
  const slots = (kinds: string[][], flow: string[] = []) => md.kindSlots(plan(kinds, flow))

  // Today's five kinds keep today's slots, so today's colours: frontend 1, backend 3, data 6, ci 5, docs 9.
  expect(slots([['frontend'], ['backend'], ['data'], ['ci'], ['docs']]))
    .toEqual([['frontend', 1], ['backend', 3], ['data', 6], ['ci', 5], ['docs', 9]])
  // The new core kinds take their homes: tests 4, build 2, infra 7, changelog 8; the plugin kinds theirs when free.
  expect(slots([['tests', 'build'], ['infra'], ['changelog']])).toEqual([['tests', 4], ['build', 2], ['infra', 7], ['changelog', 8]])
  expect(slots([['skills'], ['scripts'], ['hooks'], ['agents']])).toEqual([['skills', 1], ['scripts', 3], ['hooks', 6], ['agents', 7]])
  // A kind whose home an earlier kind holds takes the lowest slot no kind holds and no known kind of the plan calls
  // home: skills skips 1 (frontend's) and 2 (build's, reserved though build comes later).
  expect(slots([['frontend'], ['skills'], ['build']])).toEqual([['frontend', 1], ['skills', 3], ['build', 2]])
  // An unknown kind does the same, and a mixed-case word is unknown.
  expect(slots([['backend'], ['zeta'], ['frontend'], ['Tests']])).toEqual([['backend', 3], ['zeta', 2], ['frontend', 1], ['Tests', 4]])
  // When only reserved homes are free, a kind takes the lowest free one; past ten kinds, slots repeat from 1.
  const unknown = Array.from({ length: 8 }, (_, i) => [`u${i + 1}`])
  expect(slots([['frontend'], ...unknown, ['skills'], ['docs']])).toEqual([
    ['frontend', 1], ['u1', 2], ['u2', 3], ['u3', 4], ['u4', 5], ['u5', 6], ['u6', 7], ['u7', 8], ['u8', 10], ['skills', 9], ['docs', 1],
  ])
  const twelve = Array.from({ length: 12 }, (_, i) => [`k${i + 1}`])
  expect(slots(twelve).map(([, n]) => n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2])
  // `other` and kindless steps and files take no slot and aren't counted.
  expect(slots([['other'], [], ['data']])).toEqual([['data', 6]])
  expect(slots([['other'], []])).toEqual([])
  // A step without Kind: gives its files' kinds, and Flow kinds come after every step's kinds, kindless nodes
  // left out.
  const bare = parsePlan('## Steps\n1. **A** — `infra/main.tf`, `web/a.tsx` · requirements: 1\n')
  expect(md.kindSlots(bare)).toEqual([['infra', 7], ['frontend', 1]])
  expect(slots([['docs']], ['- mailer (client, new) -> api (backend, new): send', '- api -> inbox: delivers']))
    .toEqual([['docs', 9], ['client', 1], ['backend', 3]])
  // The same plan always gets the same slots.
  const p = plan([['zeta'], ['skills'], ['frontend']])
  expect(md.kindSlots(p)).toEqual(md.kindSlots(p))
  expect(md.kindSlots(p)).toEqual([['zeta', 2], ['skills', 1], ['frontend', 3]])
})

test('waveSummary counts parallel steps and names each step\'s wave', () => {
  const w = md.waveSummary(visView())
  expect(w.waves).toEqual([[1, 4], [2], [3]])
  expect(w.line).toBe('4 steps in 3 waves · 2 can run in parallel')
  expect(w.steps).toEqual([{ n: 1, wave: 1, others: [4] }, { n: 2, wave: 2, others: [] }, { n: 3, wave: 3, others: [] }, { n: 4, wave: 1, others: [1] }])
  expect(w.edges).toEqual([{ from: 1, to: 2 }, { from: 2, to: 3 }])

  const one = md.waveSummary(visView({ plan: '## Steps\n1. **One** — `a.ts` · requirements: 1\n   - Depends on: step 9\n' }))
  expect(one.line).toBe('1 step in 1 wave · none can run in parallel')
  expect(one.edges).toEqual([])
  expect(md.waveSummary(visView({ plan: '' })).line).toBe('0 steps in 0 waves · none can run in parallel')
})

test('matrixRows bands requirements and marks builds enables and tests', () => {
  const m = md.matrixRows(visView())
  expect(m.steps).toEqual([
    { n: 1, title: 'The export button', kinds: ['frontend', 'backend'] },
    { n: 2, title: 'The export api', kinds: ['backend'] },
    { n: 3, title: 'The job queries', kinds: ['data'] },
    { n: 4, title: 'The docs', kinds: ['docs', 'ci'] },
  ])
  // Every cell, by requirement then step: [builds, enables, test].
  const B = [true, false, false]
  const BT = [true, false, true]
  const E = [false, true, false]
  const _ = [false, false, false]
  const grid: Record<number, boolean[][]> = {
    1: [BT, BT, _, _],
    2: [E, B, _, _],
    3: [E, E, BT, _],
    4: [_, _, _, B],
    5: [_, _, _, _],
  }
  const rows = m.bands.flatMap(b => b.rows)
  expect(rows.map(r => r.n)).toEqual([1, 2, 3, 4, 5])
  for (const r of rows) {
    expect(r.cells.map(c => c.step)).toEqual([1, 2, 3, 4])
    expect(r.cells.map(c => [c.builds, c.enables, c.test])).toEqual(grid[r.n] ?? [])
  }
  expect(rows[0]?.title).toBe('The button')

  expect(m.bands.map(b => [b.kind, b.id, b.reqs, b.rows.map(r => r.n), b.under])).toEqual([
    ['criterion', 'AC1', [1, 2], [1, 2], []],
    ['criterion', 'AC2', [2, 3], [3], [{ n: 2, id: 'AC1' }]],
    ['leftOut', '', [], [], []],
    ['unmapped', '', [4, 5], [4, 5], []],
  ])
  expect(m.bands[0]?.text).toBe('An export starts from the button.')
  expect(m.bands[2]?.leftOut).toEqual([{ id: 'AC3', text: 'Exports are rate limited.', reason: 'later' }])
  expect(m.bands.filter(b => b.kind !== 'leftOut').every(b => b.leftOut.length === 0)).toBe(true)

  // With no criteria there is one band of every requirement; a criterion number with no requirement gets no row.
  const all = md.matrixRows(visView({ ticket: null }))
  expect(all.bands.map(b => [b.kind, b.reqs, b.rows.map(r => r.n)])).toEqual([['all', [1, 2, 3, 4, 5], [1, 2, 3, 4, 5]]])
  const nine = md.matrixRows(visView({ rd: VIS_RD.replace('- AC2 → 2, 3', '- AC2 → 9, 3') }))
  expect(nine.bands[1]?.rows.map(r => r.n)).toEqual([3])
  expect(nine.bands.find(b => b.kind === 'unmapped')?.reqs).toEqual([4, 5])

  // Every requirement under a criterion: no unmapped band. The plan-tab fixture's `4b` reads as 4.
  const covered = md.matrixRows(visView({ rd: VIS_RD.replace('- AC2 → 2, 3', '- AC2 → 2, 3, 4, 5') }))
  expect(covered.bands.map(b => b.kind)).toEqual(['criterion', 'criterion', 'leftOut'])
  expect(md.matrixRows(mdView()).bands[0]?.reqs).toEqual([2, 4])
})

test('flowGraph orders lanes drops implied edges and marks the back edge', () => {
  const g = md.flowGraph(visView().plan.flow)
  expect(g.lanes).toEqual(['frontend', 'backend', 'data', 'client', ''])
  expect(g.dropped).toEqual([{ from: 'export api', to: 'audit log', label: 'log request' }])
  expect(g.edges).toEqual([
    { from: 'web form', to: 'export api', label: 'POST /export', back: false },
    { from: 'export api', to: 'job queue', label: 'enqueue', back: false },
    { from: 'job queue', to: 'audit log', label: 'job done', back: false },
    { from: 'export api', to: 'mailer', label: 'send link', back: false },
    { from: 'mailer', to: 'inbox', label: 'delivers', back: false },
    { from: 'job queue', to: 'export api', label: 'status', back: true },
  ])
  expect(g.nodes.map(n => [n.name, n.lane, n.column, n.row])).toEqual([
    ['web form', 0, 0, 0],
    ['export api', 1, 1, 0],
    ['job queue', 2, 2, 0],
    ['audit log', 2, 3, 0],
    ['mailer', 3, 2, 0],
    ['inbox', 4, 3, 0],
  ])
  expect(g.nodes[1]).toEqual({ name: 'export api', kind: 'backend', new: true, step: 2, lane: 1, column: 1, row: 0 })
  expect(g.nodes[5]).toEqual({ name: 'inbox', kind: '', new: null, step: null, lane: 4, column: 3, row: 0 })

  // The three standard kinds lead whatever the Flow order; a self edge is a back edge; nodes sharing a cell stack.
  const small = md.flowGraph(parsePlan('## Flow\n- a (client, new) -> b (data, new): x\n- b -> b: again\n- a -> c (data, new): y\n').flow)
  expect(small.lanes).toEqual(['data', 'client'])
  expect(small.edges.map(e => e.back)).toEqual([false, true, false])
  expect(small.nodes.map(n => [n.name, n.lane, n.column, n.row])).toEqual([['a', 1, 0, 0], ['b', 0, 1, 0], ['c', 0, 1, 1]])
  expect(md.flowGraph({ nodes: [], edges: [] })).toEqual({ lanes: [], nodes: [], edges: [], dropped: [] })
})

// The plan page's model on PLAN_PAGE, at plan review round 1 unless a case says otherwise.
const pageView = (over: Partial<Parameters<typeof md.planViewOf>[0]> = {}) => md.planViewOf({
  slug: 'report-csv',
  plan: PLAN_PAGE,
  rd: RD_TICKET,
  ticket: TICKET_MD,
  files: md.parseFileList(PLAN_PAGE_FILES)?.files ?? null,
  requirements: md.parseRequirements(RD_TICKET),
  rounds: [{ n: 1, survivors: PLAN_PAGE_SURVIVORS_1 }],
  current: 1,
  roots: [],
  ...over,
})

test('the plan page model gives the header counts summaries line counts and verified by', () => {
  const v = pageView()
  const [s1, s2, s3, s4] = v.plan.steps
  if (!s1 || !s2 || !s3 || !s4) throw new Error('PLAN_PAGE has four steps')

  // ✓ test: requirement 1 is built by steps 1 and 3, and its test file is only step 1's, so only step 1's cell has it.
  // Requirement 4's test file is steps 1 and 2's, neither of which builds it, so step 3's cell has none.
  const m = md.matrixRows(v)
  const cell = (n: number, step: number) => m.bands.flatMap(b => b.rows).find(r => r.n === n)?.cells.find(c => c.step === step)
  expect([cell(1, 1)?.test, cell(1, 3)?.test]).toEqual([true, false])
  expect([cell(1, 1)?.builds, cell(1, 3)?.builds]).toEqual([true, true])
  expect(cell(4, 3)).toEqual({ step: 3, builds: true, enables: false, test: false })
  expect([cell(2, 2)?.test, cell(3, 2)?.test, cell(5, 4)?.test]).toEqual([true, false, true])
  expect(md.matrixTotals(v)).toEqual([
    { step: 1, builds: 1, tests: 2 },
    { step: 2, builds: 2, tests: 2 },
    { step: 3, builds: 2, tests: 0 },
    { step: 4, builds: 1, tests: 1 },
  ])

  // A test's steps: the steps listing its file (only step 1); of several, those naming its requirement (step 2), or all
  // when none does (steps 1 and 2); with no step listing it, the steps naming its requirement (step 4).
  const tests = md.testRows(v)
  expect(tests.map(t => [t.file, t.name, t.reqs, t.steps])).toEqual([
    ['tests/test_one.py', 'the route answers', [1], [1]],
    ['tests/test_shared.py', 'commas are quoted', [2], [2]],
    ['tests/test_shared.py', 'the file is UTF-8', [4], [1, 2]],
    ['tests/test_docs.py', 'the guide names the route', [5], [4]],
  ])
  expect(tests[0]).toEqual({ file: 'tests/test_one.py', name: 'the route answers', reqs: [1], asserts: 'The route gives a CSV.', whyFails: 'There is no route.', steps: [1] })
  // A test cell with no backticked path has no file, and its name is the whole cell.
  expect(md.testRows(visView()).map(t => [t.file, t.name, t.steps])).toEqual([['', 'export.test.ts', [1, 2]], ['', 'jobs.test.ts', [3]]])
  expect(md.stepTests(v, s1)).toEqual([{ file: 'tests/test_one.py', tests: [tests[0]] }, { file: 'tests/test_shared.py', tests: [tests[2]] }])
  expect(md.stepTests(v, s2)).toEqual([{ file: 'tests/test_shared.py', tests: [tests[1], tests[2]] }])
  expect(md.stepTests(v, s3)).toEqual([])

  // Verified by: each requirement's tests, else its Requirement coverage checks cell.
  expect(md.verifiedBy(v)).toEqual([
    { n: 1, tests: [{ name: 'the route answers', steps: [1] }], checks: '' },
    { n: 2, tests: [{ name: 'commas are quoted', steps: [2] }], checks: '' },
    { n: 3, tests: [], checks: 'the header check' },
    { n: 4, tests: [{ name: 'the file is UTF-8', steps: [1, 2] }], checks: '' },
    { n: 5, tests: [{ name: 'the guide names the route', steps: [4] }], checks: '' },
  ])

  // Checks changes: a bullet's first backticked span (step 2 lists it), one no step holds, and one with no backticks.
  expect(md.checksRows(v)).toEqual([
    { path: '.github/workflows/ci.yml', coded: true, step: 2 },
    { path: 'verify-completion.sh', coded: true, step: null },
    { path: 'The lint config gains a rule.', coded: false, step: null },
  ])

  // The header: the same counts as fileCounts, findingCounts, criteriaCounts and checksRows.
  expect(md.findingCounts(v)).toEqual({ important: 2, nits: 1 })
  // A round with no survivors.md yet has nothing to count, so its count of none isn't a clean review.
  expect([md.reviewGap({ rounds: [] }, 0), md.reviewGap({ rounds: [{ n: 1, ids: [] }] }, 1), md.reviewGap({ rounds: [{ n: 1, ids: [] }] }, 2)])
    .toEqual(['none yet', '', 'not voted yet'])
  expect(md.pageHeader(v, 1)).toEqual({
    eyebrow: 'Implementation plan · report-csv · round 1 of 2',
    risk: 'HIGH',
    steps: 4,
    files: 7,
    added: 2,
    deleted: 1,
    important: 2,
    nits: 1,
    criteria: { mapped: 2, leftOut: 1, total: 3 },
    questions: 1,
    checks: 3,
  })
  expect(md.pageHeader(pageView({ rounds: [], current: 0 }), 0).eyebrow).toBe('Implementation plan · report-csv · round 1 of 2')
  expect(md.pageHeader(v, 2).eyebrow).toBe('Implementation plan · report-csv · round 2 of 2')
  expect(md.pageHeader(v, 3).eyebrow).toBe('Implementation plan · report-csv · round 3')
  const bare = md.pageHeader(pageView({ ticket: null, rounds: [], current: 0 }), 0)
  expect([bare.criteria, bare.important, bare.nits]).toEqual([null, 0, 0])

  // Summaries: the Why whole at 110 code points, cut at the last space at index ≤ 108, else at 109, with `…`.
  expect(md.stepSummary(s1)).toBe(WHY_110)
  expect(md.stepSummary(s2)).toBe(`${WHY_111.slice(0, 108)}…`)
  expect(md.stepSummary(s3)).toBe(`${WHY_50_109.slice(0, 50)}…`)
  expect(md.stepSummary(s4)).toBe(`${WHY_WORD.slice(0, 109)}…`)
  expect(md.stepSummary({ ...s1, why: '**Bold** `code`  text' })).toBe('Bold code text')
  // A non-BMP character counts as one code point.
  const smile = '\u{1F600}'
  expect(md.cutAt(`${smile}${'x'.repeat(109)}`, 110)).toBe(`${smile}${'x'.repeat(109)}`)
  expect(md.cutAt(`${smile}${'x'.repeat(110)}`, 110)).toBe(`${smile}${'x'.repeat(108)}…`)
  // The waves box's 22 and the matrix header's 16.
  expect(md.cutAt('Add the CSV route here', 22)).toBe('Add the CSV route here')
  expect(md.cutAt('Add the CSV route here!', 22)).toBe('Add the CSV route…')
  expect(md.cutAt('x'.repeat(23), 22)).toBe(`${'x'.repeat(21)}…`)
  expect(md.cutAt('Add the CSV rout', 16)).toBe('Add the CSV rout')
  expect(md.cutAt('Add the CSV route', 16)).toBe('Add the CSV…')
  expect(md.cutAt('x'.repeat(17), 16)).toBe(`${'x'.repeat(15)}…`)

  // Meets: the step's requirements, each with the criteria mapping it, or none for the plan's own.
  expect(md.stepMeets(v, s1)).toEqual([{ n: 1, title: 'A CSV route', from: [] }])
  expect(md.stepMeets(v, s2)).toEqual([{ n: 2, title: 'Quoting', from: ['AC1'] }, { n: 3, title: 'Header row', from: ['AC3'] }])
  expect(md.stepMeets(v, s3)).toEqual([{ n: 1, title: 'A CSV route', from: [] }, { n: 4, title: 'Encoding', from: ['AC1'] }])
  expect(md.stepMeets(pageView({ ticket: null, rd: '' }), s2)).toEqual([{ n: 2, title: 'Quoting', from: [] }, { n: 3, title: 'Header row', from: [] }])
  // With no ticket, rd.md's Ticket criteria map nothing, as criteriaRows reads them.
  expect(md.stepMeets(pageView({ ticket: null }), s2)).toEqual([{ n: 2, title: 'Quoting', from: [] }, { n: 3, title: 'Header row', from: [] }])

  // A step's risks: the top three that name it.
  expect(md.stepRisks(v, s1)).toEqual(['A large report is slow.', 'Paths with quotes break the shell'])
  expect(md.stepRisks(v, s2)).toEqual(['Paths with quotes break the shell'])
  expect(md.stepRisks(v, s3)).toEqual([])

  // The planned commit, quoted for the shell: a plain path bare, any other single-quoted, `--` before a leading `-`,
  // and the message double-quoted with \ " $ ` escaped and each ! single-quoted.
  expect(md.plannedCommit(s1)).toBe('git add \'app/a;b.py\' tests/test_one.py tests/test_shared.py\ngit commit -m "Quote \\`x\\` \\$(id) it\'s \\"done\\" \\\\ ok"')
  expect(md.plannedCommit(s2)).toBe('git add \'it\'\\\'\'s.md\' tests/test_shared.py .github/workflows/ci.yml\ngit commit -m "Fix it"\'!\'" it\'s \\$(id)"')
  expect(md.plannedCommit({ files: [{ path: '-x.md', deleted: false }, { path: 'a.md', deleted: false }], commit: 'Add x' })).toBe('git add -- -x.md a.md\ngit commit -m "Add x"')
  expect(md.plannedCommit(s4)).toBe('git add docs/export.md\ngit commit -m "Document the route"')

  // Line counts: numbers only, from files.tsv; `-`, `bin`, an unlisted path and no files.tsv give null.
  expect(md.lineCounts(v, 'app/a;b.py')).toEqual({ added: 10, removed: 0 })
  expect(md.lineCounts(v, 'docs/export.md')).toEqual({ added: 0, removed: 12 })
  expect(md.lineCounts(v, 'it\'s.md')).toEqual({ added: null, removed: null })
  expect(md.lineCounts(v, 'app/report.py')).toEqual({ added: null, removed: null })
  expect(md.lineCounts(v, 'tests/test_shared.py')).toEqual({ added: null, removed: null })
  expect(md.lineCounts(pageView({ files: null }), 'app/a;b.py')).toEqual({ added: null, removed: null })

  // History: rounds 1 to the larger of the current round and the highest Changes round. Each answer's tag comes from
  // the round before's survivors, null for an ID it doesn't hold.
  const f1 = md.keptFindings(PLAN_PAGE_SURVIVORS_1)
  const changes2 = [
    { text: 'Step 1: the writer quotes every field (answers L1, P5, Z9)', answers: [{ id: 'L1', tag: 'IMPORTANT' }, { id: 'P5', tag: 'NIT' }, { id: 'Z9', tag: null }] },
    { text: 'Tests: the empty report is covered', answers: [] },
  ]
  const rounds1 = [{ n: 1, survivors: PLAN_PAGE_SURVIVORS_1 }]
  expect(md.planHistory(v, rounds1, 1)).toEqual([
    { n: 1, changes: [], review: 'open', findings: f1 },
    { n: 2, changes: changes2, review: 'unreviewed', findings: [] },
  ])
  const rounds2 = [...rounds1, { n: 2, survivors: PLAN_PAGE_SURVIVORS_2 }]
  const h2 = md.planHistory(v, rounds2, 2)
  expect(h2.map(r => [r.n, r.review, r.findings.map(f => f.id)])).toEqual([[1, 'found', ['L1', 'P5', undefined]], [2, 'open', ['P1']]])
  expect(md.planHistory(v, rounds2, 3).map(r => [r.n, r.review])).toEqual([[1, 'found'], [2, 'found'], [3, 'unreviewed']])
  // A round past the current one is unreviewed though it has survivors; with no round and no review, rounds 1 and 2.
  expect(md.planHistory(v, rounds2, 1).map(r => [r.n, r.review])).toEqual([[1, 'open'], [2, 'unreviewed']])
  expect(md.planHistory(v, [], 0).map(r => [r.n, r.review, r.changes.length])).toEqual([[1, 'unreviewed', 0], [2, 'unreviewed', 2]])
  expect(md.planHistory(pageView({ plan: '## Steps\n' }), [], 0)).toEqual([])

  // The revision awaiting review: round 2's Changes past round 1 with the IDs they answer; none once round 2 is
  // reviewed, before any review, or with no Changes section.
  expect(md.pendingRevision(v, 1)).toEqual({ round: 2, answers: ['L1', 'P5', 'Z9'] })
  expect(md.pendingRevision(v, 2)).toBe(null)
  expect(md.pendingRevision(v, 0)).toBe(null)
  expect(md.pendingRevision(pageView({ plan: '## Steps\n' }), 1)).toBe(null)
})

test('a plan whose Checks changes is None with a reason has no checks change in its header', () => {
  const none = pageView({ plan: '# Plan: Checks\n\n## Checks changes\n- None. The checks stay as they are.\n' })
  expect(md.checksRows(none)).toEqual([])
  expect(md.pageHeader(none, 1).checks).toBe(0)
  expect(md.planHeader(none).items).not.toContain('checks change')

  const real = pageView({ plan: '# Plan: Checks\n\n## Checks changes\n- `.github/workflows/ci.yml`: a new job.\n' })
  expect(md.pageHeader(real, 1).checks).toBe(1)
  expect(md.planHeader(real).items).toContain('checks change')
})

test('the folder helpers place paths sort by code point and merge single-child chains', () => {
  type Leaf = { path: string; name: string }
  const root: PathFolder<Leaf> = { path: '', name: '', folders: new Map(), files: new Map() }
  const leaf = (path: string, name: string): Leaf => ({ path, name })
  const x = md.placePath(root, 'a/b/c/x.ts', leaf)
  expect(x).toEqual({ path: 'a/b/c/x.ts', name: 'x.ts' })
  // The same path gives the node already placed.
  expect(md.placePath(root, 'a/b/c/x.ts', leaf)).toBe(x)
  md.placePath(root, 'a/b/c/y.ts', leaf)
  const merged = md.mergeChain(root.folders.get('a') as PathFolder<Leaf>)
  expect(merged.name).toBe('a/b/c/')
  expect(merged.node.path).toBe('a/b/c/')
  expect(md.sortedByName(merged.node.files).map(f => f.name)).toEqual(['x.ts', 'y.ts'])

  // A leading `/` stays on the first segment.
  expect(md.placePath(root, '/repo2/app/z.py', leaf)).toEqual({ path: '/repo2/app/z.py', name: 'z.py' })
  expect([...root.folders.keys()]).toEqual(['a', '/repo2'])
  expect(md.mergeChain(root.folders.get('/repo2') as PathFolder<Leaf>).name).toBe('/repo2/app/')

  // A trailing `/` is dropped, so `dir/` places a file named `dir`; a path with no name gives null.
  expect(md.placePath(root, 'dir/', leaf)).toEqual({ path: 'dir', name: 'dir' })
  expect(md.placePath(root, '', leaf)).toBeNull()
  expect(md.placePath(root, '/', leaf)).toBeNull()

  // Code-point order: an astral character sorts after U+FFFF, though its first UTF-16 half is lower.
  expect(md.byCodePoint('\u{1F600}', '￿')).toBeGreaterThan(0)
  expect(md.byCodePoint('ab', 'a')).toBeGreaterThan(0)
  expect(md.byCodePoint('a', 'a')).toBe(0)
  const names = new Map([['\u{1F600}', { name: '\u{1F600}' }], ['￿', { name: '￿' }], ['b', { name: 'b' }]])
  expect(md.sortedByName(names).map(n => n.name)).toEqual(['b', '￿', '\u{1F600}'])

  // filesUnder counts every file under a folder, its subfolders' first.
  expect(md.filesUnder(root).map(f => f.path)).toEqual(['a/b/c/x.ts', 'a/b/c/y.ts', '/repo2/app/z.py', 'dir'])
  expect(md.filesUnder(root.folders.get('a') as PathFolder<Leaf>)).toHaveLength(2)
  expect(md.filesUnder({ path: '', name: '', folders: new Map(), files: new Map() })).toEqual([])
})

test("a step's files are read after its bold title, with or without a dash", () => {
  const files = (line: string) => parsePlan(`## Steps\n${line}\n`).steps[0]?.files.map(f => f.path)
  expect(files('1. **`no.ts` changes** — `a.ts` · requirements: 1')).toEqual(['a.ts'])
  expect(files('1. **`no.ts` changes.** Files: `a.ts` (new), `b.ts:4` · requirements: 1')).toEqual(['a.ts', 'b.ts'])
  expect(files('1. **`no.ts` changes.** `a.ts` · requirements: 1')).toEqual(['a.ts'])
  expect(files('1. **Say why — `no.ts`** — `a.ts` · requirements: 1')).toEqual(['a.ts'])
  expect(files('1. Plain `no.ts` title — `a.ts` · requirements: 1')).toEqual(['a.ts'])
  expect(files('1. Plain `no.ts` title')).toEqual([])
})

// ---- Findings after a revision

const FOLLOWED = '.tasks/x/plan.md'
const OLD_PLAN = ['# Plan: x', '', '## Steps', '1. **Route** — `a.ts` · requirements: 1', '   - Why: a route.', '   - Commit: Add it',
  '2. **Writer** — `b.ts` · requirements: 2', '   - Why: quoting.', '   - Commit: Quote it', '3. **Docs** — `c.md` · requirements: 3', '   - Why: people read it.',
  '', '## Tests', '- `a.test.ts`: one row.', '- `b.test.ts`: commas.', ''].join('\n')
// The line numbers `plan`'s findings on OLD_PLAN's lines `at` have once followed.
const followed = (plan: string, ...at: number[]) => md.followPlan(at.map(line => ({ path: FOLLOWED, line })), FOLLOWED, OLD_PLAN, plan).map(f => f.line)

test('a finding follows its line when a revision adds, renames, moves or drops steps', () => {
  // A step added before it, and lines above the steps: each finding moves with its step, its line's words kept.
  const added = OLD_PLAN.replace('## Steps\n', '## At a glance\n- Decide: none\n\n## Steps\n0. **Setup** — `s.ts` · requirements: 1\n   - Why: quoting.\n')
  expect(followed(added, 4, 7, 8, 14)).toEqual([9, 12, 13, 19])
  // Its own words were rewritten: the step's first line. The renamed step is found by the lines it kept.
  const reworded = OLD_PLAN.replace('   - Why: quoting.', '   - Why: commas and quotes.').replace('**Writer**', '**The csv writer**').replace('2. **', '5. **')
  expect(followed(reworded, 8, 9)).toEqual([7, 9])
  // The steps swapped places: by title, not by number.
  const [head, one, two, rest] = [OLD_PLAN.split('\n').slice(0, 3), OLD_PLAN.split('\n').slice(3, 6), OLD_PLAN.split('\n').slice(6, 9), OLD_PLAN.split('\n').slice(9)]
  expect(followed([...head, ...two, ...one, ...rest].join('\n'), 5, 8)).toEqual([8, 5])
  // A dropped step's finding is on no line. Outside the steps, a reworded line's is on its section's heading.
  expect(followed([...head, ...one, ...rest].join('\n').replace(': commas.', ': commas and quotes.'), 8, 15)).toEqual([null, 10])
  // Other files' findings, and ones with no line, stay as they are; so does everything when no earlier text is known.
  const others = [{ path: 'a.ts', line: 8 }, { path: FOLLOWED, line: null }]
  expect(md.followPlan(others, FOLLOWED, OLD_PLAN, added)).toEqual(others)
  expect(md.followPlan([{ path: FOLLOWED, line: 8 }], FOLLOWED, null, added)).toEqual([{ path: FOLLOWED, line: 8 }])
})

test('the plan a round read is its own copy, or plan-prev.md once a later round has changed the plan', () => {
  const changed = `${OLD_PLAN}\n## Changes in round 2\n- Step 2: quotes (answers L1)\n`
  expect(md.reviewedPlan(changed, 'the copy', OLD_PLAN, 1)).toBe('the copy')
  expect(md.reviewedPlan(changed, null, OLD_PLAN, 1)).toBe(OLD_PLAN)
  // Round 2 read the plan as it stands: plan-prev.md is older than its findings.
  expect(md.reviewedPlan(changed, null, OLD_PLAN, 2)).toBe(null)
  expect(md.reviewedPlan(changed, changed, OLD_PLAN, 2)).toBe(null)
  expect(md.reviewedPlan(changed, null, null, 1)).toBe(null)
})
