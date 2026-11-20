import { expect, test } from 'claude-code/testing'

import { parsePlan, parsePlanSteps } from '../../hooks/dashboard/plan-md.js'
import { DEMO_PLAN } from './fixtures/demo-plan'
import { PLAN_FULL } from './fixtures/plan-full'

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
  expect(p.accessibility).toEqual(['Not applicable (no UI change).'])
  expect(p.lessons).toEqual(['csv-quoting (history.md:4): quote every field.'])
  expect(p.checksChanges).toEqual(['None'])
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
