// The Quorum panel's pages for a map, a review and a research report, as plain functions.

import { expect, test } from 'claude-code/testing'
import type { Block, MapTaskRun, MapTicket, MapView, Review, TreeFinding } from '../../types'
import { bestNext, mapBlocks, parseReport, parseUnclear, parseVerdicts, researchBlocks, reviewBlocks, reviewCardBlock } from '../../hooks/dashboard/model/reading-pages'

const ticket = (n: string, status: string, o: Partial<MapTicket> = {}): MapTicket => ({ n, title: `Q${n}`, type: 'grilling', blockedBy: [], status, answeredBy: 'user', question: '', gist: '', ...o })
const task = (n: number, blockedBy: number[] = []) => ({ n, request: `task ${n}`, tier: 'MEDIUM', blockedBy })
const run = (n: number, status: string) => ({ n, slug: `t${n}`, status, pr: null }) as unknown as MapTaskRun
const map = (o: Partial<MapView> = {}): MapView => ({ slug: 'm', title: 'M', destination: '', decisions: [], outOfScope: [], tickets: [], tasks: null, review: null, runs: [], isSession: false, ...o })
const NONE = { unclear: [], later: [] }
const at = (bs: Block[], key: string) => bs.find(b => b.key === key)
const move = (m: MapView) => mapBlocks(m, NONE)[0]
const command = (b: Block | null | undefined, i = 0) => { const p = b?.buttons?.[i]?.press; return p?.kind === 'fill' ? p.command : p?.kind }

test('a question waiting on the person is their move, and says what its answer opens', () => {
  const m = map({ tickets: [ticket('01', 'resolved'), ticket('02', 'claimed'), ticket('03', 'claimed', { type: 'research' }), ticket('05', 'open', { blockedBy: ['02'] })] })
  expect([move(m)?.title, move(m)?.isCard, move(m)?.rows[0]?.text, move(m)?.rows[0]?.sub]).toEqual(['Your move', true, '02 Q02', 'opens up 05'])
  expect(at(mapBlocks(m, NONE), 'questions')?.rows.map(r => [r.mark, r.right])).toEqual([['done', 'you decided'], ['yours', 'you'], ['working', 'research'], ['todo', 'waits on 02']])
  // A fact being looked up asks nothing of them.
  expect(move(map({ tickets: [ticket('03', 'claimed', { type: 'research' })] }))?.isCard).toBe(false)
})

test('questions that wait in a circle are said to, not shown as going on', () => {
  const m = map({ tickets: [ticket('01', 'open', { blockedBy: ['02'] }), ticket('02', 'open', { blockedBy: ['01'] })] })
  expect(move(m)?.title).toBe('Every open question waits on another')
})

test('the best next task is the one most others wait on, straight or through another, and starts by its own number', () => {
  const done = [ticket('01', 'resolved')]
  const tasks = [task(1), task(2), task(3, [2]), task(4, [3])]
  expect(bestNext(map({ tasks }))).toEqual({ n: 2, waiting: 2 })
  const m = map({ tickets: done, tasks })
  expect(move(m)?.rows[0]?.sub).toBe('2 other tasks wait on it')
  expect(command(move(m))).toBe('/quorum:spec-and-eval --from-map m 2')
  // Started, not merged: what waits on it still waits.
  const started = map({ tickets: done, tasks, runs: [run(1, 'MERGED'), run(2, 'BUILDING')] })
  expect(move(started)?.title).toBe('One task is going on')
  expect(at(mapBlocks(started, NONE), 'tasks')?.rows.map(r => r.right)).toEqual(['merged', 'Build', 'waits on 2', 'waits on 3'])
  expect(move(map({ tickets: done, tasks: [task(1)], runs: [run(1, 'MERGED')] }))?.title).toBe('Everything in this map is merged')
  // A circle, however it is counted, ends.
  expect(bestNext(map({ tasks: [task(1), task(2, [1, 3]), task(3, [2])] }))).toEqual({ n: 1, waiting: 2 })
})

test('what a map leaves unclear skips the template’s comment', () => {
  expect(parseUnclear('## Not yet specified\n<!--\n- an example\n-->\n- What of old links?\n\n## Out of scope\n- x\n')).toEqual(['What of old links?'])
})

const REPORT = `Question: how should we send mail?

Options:
1. Northmail — a hosted service. Fits the repo: yes. Cost: small.
2. Our own server — more work.
   It needs a queue.

Recommendation: Use Northmail. It retries for 12 hours.

Viability: worth doing — 3 sources agree

Candidate tasks:
1. Send mail from a queue — tier: MEDIUM

Assumptions to confirm:
- About 400 reports a month

Remaining gaps:
- none

Sources (checked 2026-12-20):
- https://example.com — retries, verified by quote
`

test('a report leads with the answer, then what the person must confirm', () => {
  const p = parseReport(REPORT)
  expect(p.Options).toEqual(['Northmail — a hosted service. Fits the repo: yes. Cost: small.', 'Our own server — more work. It needs a queue.'])
  expect(p['Remaining gaps']).toEqual([])
  expect(p.Sources?.length).toBe(1)
  const bs = researchBlocks({ slug: 'mail', question: 'q', report: REPORT, files: [{ name: '1-repo.md', text: '1. [VERIFIED] a\n   Source: x\n2. [ASSUMED] b\n' }], hasEvidence: false })
  expect(bs.map(b => b.key)).toEqual(['answer', 'confirm', 'tasks', 'options', 'looked', 'sources'])
  expect([bs[0]?.rows[0]?.text, bs[0]?.rows[0]?.sub]).toEqual(['Use Northmail.', 'It retries for 12 hours.'])
  const start = at(bs, 'tasks')?.rows[0]?.button?.press
  expect(start?.kind === 'fill' && start.command).toBe('/quorum:spec-and-eval --from-research mail 1')
  expect(at(bs, 'looked')?.rows.map(r => [r.text, r.right])).toEqual([['What the code does today', '2 claims']])
})

test('headings read as Markdown headings too', () => {
  expect(parseReport('## Recommendation\n\nKeep it.\n\n## Remaining gaps\n\n- the cost\n')).toEqual({ Recommendation: ['Keep it.'], 'Remaining gaps': ['the cost'] })
})

test('research with no report never reads as answered', () => {
  const r = { slug: 'mail', question: 'how?', report: null, files: [], hasEvidence: false }
  expect(researchBlocks(r).map(b => b.title)).toEqual(['Nothing is back yet'])
  const two = researchBlocks({ ...r, files: [{ name: '1-repo.md', text: '' }, { name: 'verify.md', text: '| Claim | Verdict |\n|---|---|\n| a#1 | SUPPORTED | "x" |\n| a#2 | UNSUPPORTED | y |\n| a#3 | WRONG VERSION | z |\n' }] })
  expect(two.map(b => b.key)).toEqual(['move', 'looked', 'checked'])
  expect(parseVerdicts('| a#1 | SUPPORTED | "UNSUPPORTED" |')).toEqual({ held: 1, out: 0, unsure: 0 })
})

const found = (title: string, o: Partial<TreeFinding> = {}): TreeFinding => ({ path: 'src/pay.py', line: 88, tag: 'IMPORTANT', title, confidence: 90, security: null, state: 'open', round: 1, fixedBy: null, ...o })
const review = (id: string, findings: TreeFinding[], o: Partial<Review> = {}) => ({
  id, status: 'REVIEWED', risk: 'HIGH', isOurs: true, changedAt: 0, range: '', run: 1, reviewers: [{ role: 'logic', findings: { important: 1, nit: 0, preExisting: 0 } }, { role: 'tests', findings: null }],
  voter: { role: 'voter', findings: null }, survivors: null, tree: { unit: 'run', round: 1, kept: findings.length, dropped: 0, findings }, ...o,
}) as unknown as Review

test('only a pull request can be commented on, and fixing never names a branch it can’t', () => {
  const pr = reviewCardBlock(review('review-pr-51', [found('A retry can charge twice'), found('small', { tag: 'NIT' })]), null)
  expect(pr?.title).toBe('Pull request 51 has 1 problem')
  expect([command(pr, 0), command(pr, 1)]).toEqual(['/quorum:review 51 --fix', '/quorum:review 51 --comment'])
  const branch = reviewCardBlock(review('review-feat-x', [found('a')]), null)
  expect(branch?.buttons?.map(b => b.label)).toEqual(['Fix them'])
  expect(reviewCardBlock(review('review-x', [found('a', { state: 'fixed' })]), null)).toBeNull()
})

test('a review says it was read and not run, and one that stopped is never called clean', () => {
  for (const status of ['REVIEWED', 'REVIEWING', 'FIXING', 'INTERRUPTED', 'ESCALATED']) expect(reviewBlocks(review('review-x', [], { status }), null, '').at(-1)?.key).toBe('unchecked')
  expect(reviewBlocks(review('review-x', [], { status: 'INTERRUPTED' }), null, '')[0]?.key).toBe('stopped')
  const [reading] = reviewBlocks(review('review-x', [], { status: 'REVIEWING' }), null, '')
  expect([reading?.right, ...(reading?.rows.map(r => r.right) ?? [])]).toEqual(['1 of 2 back', '1 raised', 'reading'])
})
