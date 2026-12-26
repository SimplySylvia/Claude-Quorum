// The Review panel's pages as plain functions: what counts as proven, and what happened to each finding.

import { expect, test } from 'claude-code/testing'
import type { ReviewFacts, Snapshot, TaskPage } from '../../types'
import { parseEvidence, parseHuman, parseSteps, reviewPages, reviewReport, verdictLine } from '../../hooks/dashboard/model/review-page'
import { isReviewShown } from '../../hooks/dashboard/model/tabs'
import { roundKept, trackFindings } from '../../hooks/dashboard/model/tree'

const R1 = '[IMPORTANT] app/report.py:41 — Pattern Category: Ignored argument\nConfidence: 60\nMechanism: export calls load() with no\npath, so it prints `the wrong file`.\n\n[NIT] app/report.py:44 — a constant would read better.\n'
const LOGIC = '[IMPORTANT] app/report.py:41 — Pattern Category: Ignored argument\nConfidence: 60\nMechanism: x\n'
const VOTES = `${R1}\n## Dropped\nDROP [NIT] app/report.py:7 — (c) style preference.\n`
const round = (n: number, survivors: string, o: { votes?: string; out?: string; replies?: Record<string, string> } = {}) =>
  reviewReport({ n, survivors, votes: o.votes ?? '', outOfScope: o.out ?? '', replies: o.replies ?? {} }, ['/repo'])
const CLEAN = 'Summary: 0 issues found. Ready to land.\n'
const view = (...texts: string[]) => trackFindings(texts.map((x, i) => roundKept(i + 1, x, '', null)), ['/repo'], 'round')
const task = (o: Partial<Snapshot> = {}) => ({
  slug: 'csv', status: 'READY', risk: 'MEDIUM', round: 2, steps: [{ n: 1, title: 'Export', requirements: [1], from: 0, to: 1 }], files: null, planReviewRounds: [], rereview: [], isProofStale: false,
  rounds: [{ n: 1, findings: { important: 1, nit: 1, preExisting: 0 }, candidates: 3 }, { n: 2, findings: { important: 0, nit: 0, preExisting: 0 }, candidates: 0 }],
  codeView: view(R1, CLEAN),
  spec: { title: '', goal: '', isUi: false, nonGoals: [], requirements: [{ n: '1', title: 'Export prints CSV' }, { n: '2', title: 'Fields are quoted' }] },
  checks: [{ id: '1', label: 'Export prints CSV', result: 'PASS' }], proof: { file: 'proof-final.md', rev: 'abc', result: 'ALL PASS', rows: [], verdicts: [{ n: '1', verdict: 'MET', evidence: 'row 1' }, { n: '2', verdict: 'MET', evidence: 'read it' }] },
  ...o,
}) as unknown as Snapshot
const facts = (o: Partial<ReviewFacts> = {}): ReviewFacts => ({ slug: 'csv', rounds: [round(1, R1, { votes: VOTES, replies: { logic: LOGIC, tests: CLEAN } }), round(2, CLEAN)], evidence: { 1: '12 rows' }, steps: [], human: [], hasTried: false, hasA11y: false, hasSecurity: false, ...o })
const tried = { slug: 'csv', notChecked: [], carried: [], extra: [], tried: { isEarly: false, goal: 'Export it', result: 'REACHED', stuck: [], small: ['no example'], steps: 1, caused: 0, near: 1, before: 0 } } as unknown as TaskPage
const rows = (t: Snapshot, f: ReviewFacts, id: string, p: TaskPage | null = null, folds: Record<string, boolean> = {}) =>
  (reviewPages(t, p, f, folds).find(x => x.id === id)?.blocks ?? []).flatMap(b => b.rows.map(r => [b.key, r.mark ?? '', r.text, r.sub ?? '', r.right ?? ''].join('|')))

test('the panel is due from the first round, and at a stop only when a round had run', () => {
  expect(['PLANNING', 'BUILDING', 'IN_REVIEW', 'AWAITING-HUMAN'].map(s => isReviewShown(s, 0))).toEqual([false, false, true, true])
  expect([isReviewShown('HALTED', 0), isReviewShown('HALTED', 2)]).toEqual([false, true])
})

test('nothing is called proven before the final proof, or after the code changed', () => {
  expect(verdictLine(task())).toBe('All 2 requirements are met.')
  expect(verdictLine(task({ proof: null }))).toContain('Not proven yet')
  expect(verdictLine(task({ isProofStale: true }))).toContain('changed after its last proof')
  const partial = task({ proof: { file: 'proof-final.md', rev: 'a', result: '', rows: [], verdicts: [{ n: '1', verdict: 'MET', evidence: 'x' }, { n: '2', verdict: 'PARTIAL', evidence: 'only `commas`' }] } })
  expect(verdictLine(partial)).toBe('1 of 2 requirements are met.')
  expect(rows(partial, facts(), 'proof')[0]).toBe('not-proven|stopped|R2 Fields are quoted|only commas|not met')
})

test('a requirement judged met without a check is still listed as not proven', () => {
  expect(rows(task(), facts(), 'proof')[0]).toBe('not-proven|yours|R2 Fields are quoted||no check')
})

test('Not proven shows even when it is empty, and says what that is worth', () => {
  const t = task({ checks: [{ id: '1', label: 'a', result: 'PASS' }, { id: '2', label: 'b', result: 'PASS' }] })
  const b = reviewPages(t, tried, facts({ hasSecurity: true, hasTried: true }), {})[0]?.blocks[0]
  expect(b?.key).toBe('not-proven')
  expect(b?.rows.length).toBe(0)
  expect(b?.note).toContain('isn’t a promise')
})

test('reviews that never ran are named', () => {
  const all = rows(task({ spec: { title: '', goal: '', isUi: true, nonGoals: [], requirements: [] } }), facts(), 'proof')
  for (const x of ['A security review||not run', 'An accessibility review||not run', 'A first-time user trying it||not yet']) expect(all.some(r => r.endsWith(x))).toBe(true)
})

test('a finding opens to its own words, who found it, and why it counts as fixed', () => {
  const key = 'csv:review:found:app/report.py:41:pattern category: ignored argument'
  const kept = reviewPages(task(), null, facts(), {}).find(p => p.id === 'findings')?.blocks[0]?.rows ?? []
  expect(kept.length).toBe(1)
  const open = rows(task(), facts(), 'findings', null, { [kept[0]?.fold?.key ?? key]: true })
  expect(open[1]).toBe('kept||export calls load() with no path, so it prints the wrong file.||')
  expect(open[2]).toContain('Logic found it|60 out of 100 sure')
  expect(open.some(r => r.includes('Round 2 didn’t find it again'))).toBe(true)
  expect(open.find(r => r.startsWith('aside|'))).toBe('aside|todo|style preference.|app/report.py:7 · round 1|')
})

test('a finding whose file changed since is being read again, not fixed', () => {
  const t = task({ codeView: view(R1), rereview: ['app/report.py'] })
  expect(rows(t, facts(), 'findings')[0]).toContain('kept|again|')
  expect(rows(t, facts(), 'proof').find(r => r.includes('|Reviewed|'))).toContain('fixes being read')
})

test('a requirement opens from what was built to what is still open', () => {
  const r = rows(task(), facts(), 'requirements', null, { 'csv:review:req:1': true, 'csv:review:req:2': true })
  expect(r).toEqual([
    'all|done|R1 Export prints CSV||1 check', 'all|done|Built|step 1, Export|', 'all|done|Check 1: Export prints CSV|12 rows|passes', 'all|done|Judged met|row 1|',
    'all|done|R2 Fields are quoted||read, no check', 'all|todo|Built|no step of the plan names it|', 'all|done|Judged met|read it|', 'all|yours|Still open|No check covers it.|',
  ])
})

test('the first-time user’s page has each step and whose doing the snags were', () => {
  const f = facts({ hasTried: true, steps: parseSteps('Goal: x\n\nSteps:\n1. run `a --help` → it lists export\n2. stop\n') })
  const r = rows(task(), f, 'tried', tried)
  expect(r).toContain('steps||run a --help|it lists export|')
  expect(r).toContain('steps||stop||')
  expect(r).toContain('whose|done|Caused by this change||0')
})

test('another task’s facts, or none, show no page', () => {
  expect(reviewPages(task({ slug: 'other' }), null, facts(), {}).length).toBe(0)
  expect(reviewPages(task({ rounds: [], proof: null }), null, facts({ rounds: [] }), {}).length).toBe(0)
})

test('the readers of a report keep an escaped pipe and skip "none"', () => {
  expect(parseEvidence('| # | Check | Result | Evidence |\n|---|---|---|---|\n| 1b | a \\| b | PASS | `x` \\| y |\n\n## Requirements\n| 1 | MET | PASS | no |\n')).toEqual({ '1b': 'x | y' })
  expect(parseHuman('## Needs a human\n- 1.3.1: read it aloud\n- none\n').join()).toBe('1.3.1: read it aloud')
})
