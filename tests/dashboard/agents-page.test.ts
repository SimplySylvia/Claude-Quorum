// The Agents panel's pages as plain functions: what everyone waits for, and who gets a tick.

import { expect, test } from 'claude-code/testing'
import type { QuorumAgent, ReviewFacts, Snapshot, TaskPage } from '../../types'
import { agentPages } from '../../hooks/dashboard/model/agents-page'

const agent = (role: string, o: Partial<QuorumAgent> = {}): QuorumAgent => ({
  id: role, type: role, role, description: '', model: 'opus', startedAt: 0, endedAt: 60_000, end: 'answered', tokensIn: 100, tokensCached: 0, tokensOut: 0, lens: '', reportPath: '', outcome: 'x',
  calls: [], callCount: 0, callSince: null, stepAt: 0, answer: '', reads: [], readsAll: false, ...o,
})
const live = (role: string, o: Partial<QuorumAgent> = {}) => agent(role, { endedAt: null, end: null, outcome: null, ...o })
const F = (important: number, nit = 0) => ({ important, nit, preExisting: 0 })
const inRound = (readers: Record<string, ReturnType<typeof F> | null>, survivors: ReturnType<typeof F> | null = null, o: object = {}) => ({
  slug: 'csv', status: 'IN_REVIEW', risk: 'MEDIUM', maxRounds: 3, planSteps: 2, builtSteps: 2, steps: [], planReviewRounds: [], proof: null,
  rounds: [{ n: 1, findings: survivors, candidates: survivors ? 8 : null }],
  now: { kind: 'review', round: 1, of: 3, reviewers: Object.entries(readers).map(([role, findings]) => ({ role, findings })), voter: { role: 'voter', findings: null }, survivors, tree: null, rereviewBy: {} }, ...o,
}) as unknown as Snapshot
const rows = (t: Snapshot | null, crew: QuorumAgent[], id = 'now', quiet: Record<string, number> = {}, p: TaskPage | null = null, f: ReviewFacts | null = null) =>
  (agentPages(t, p, f, crew, 120_000, quiet).find(x => x.id === id)?.blocks ?? []).flatMap(b => b.rows.map(r => [b.key, r.mark ?? '', r.text, r.right ?? '', r.sub ?? ''].join('|')))

test('the first line says what the round waits for, at each point of it', () => {
  const says = (t: Snapshot, crew: QuorumAgent[] = []) => rows(t, crew).find(r => r.startsWith('round|'))
  expect(says(inRound({ logic: F(1), docs: null }))).toContain('1 of 2 reviewers is back. The checker starts when all of them are.')
  expect(says(inRound({ logic: F(1), docs: F(0) }))).toContain('All 2 are back. The checker is next.')
  expect(says(inRound({ logic: F(1), docs: F(0) }), [live('voter')])).toContain('is reading the code behind each point')
  expect(says(inRound({ logic: F(1), docs: F(0) }, F(1, 2)), [live('builder')])).toContain('8 points raised, 3 kept, 1 important. The builder is fixing them.')
})

test('only a reviewer that replied gets a tick', () => {
  const got = rows(inRound({ logic: F(1, 2), docs: null, tests: null, patterns: null }), [
    live('docs', { calls: [{ tool: 'Read', words: 'Read README.md' }] as never, callSince: 1 }), agent('tests', { end: 'failed', outcome: null }),
  ]).filter(r => r.startsWith('readers|'))
  expect(got).toEqual([
    'readers|done|Logic|1 important, 2 small|Does the code do what it says?',
    'readers|working|Docs|2m|Read README.md',
    'readers|stopped|Tests|not back|It was cut off by an error.',
    'readers|todo|Patterns|not back yet|Is it done the way we do it?',
  ])
})

test('an agent that was cut off comes first, until the same one is started again', () => {
  const cut = agent('builder', { end: 'failed' })
  const t = inRound({}, null, { status: 'BUILDING', now: { kind: 'build' } })
  const page = agentPages(t, null, null, [cut], 0, {})[0]
  expect([page?.blocks[0]?.key, page?.blocks[0]?.title]).toEqual(['cut-off', 'The builder didn’t finish'])
  expect(page?.blocks[0]?.buttons?.[0]?.press).toEqual({ kind: 'fill', command: '/quorum:run csv' })
  expect(rows(t, [cut, live('builder', { id: 'b2' })]).some(r => r.startsWith('cut-off'))).toBe(false)
  // Another role's start doesn't answer for it.
  expect(rows(t, [cut, live('prover')]).some(r => r.startsWith('cut-off'))).toBe(true)
})

test('a quiet agent shows its last action, and one that ended is never quiet', () => {
  const a = live('prover', { calls: [{ tool: 'Bash', words: 'Bash npm test' }] as never })
  expect(rows(null, [a], 'now', { prover: 95_000 })[0]).toBe('quiet|yours|The prover|2m|Last seen: Bash npm test')
  expect(rows(null, [agent('prover')], 'now', { prover: 95_000 })).toEqual([])
})

test('the whole task is built from what was saved, with no agent in this chat', () => {
  const t = inRound({ logic: F(1) }, F(1, 2), { planReviewRounds: [{ n: 1, findings: F(0), candidates: 4 }], proof: { verdicts: [{ n: '1', verdict: 'MET', evidence: '' }, { n: '2', verdict: 'MISSING', evidence: '' }] } })
  const p = { slug: 'csv', record: [{ at: 1, kind: 'step', fields: ['1', 'a', '2', 'pass', '90'] }, { at: 2, kind: 'step', fields: ['1', 'b', '2', 'pass', '30'] }], tried: null } as unknown as TaskPage
  const f = { slug: 'csv', rounds: [{ n: 1, readers: ['logic', 'docs'], kept: [], aside: [], outOfScope: [] }] } as unknown as ReviewFacts
  expect(rows(t, [], 'all', {}, p, f).filter(r => r.startsWith('calls|'))).toEqual([
    'calls|done|Plan, draft 1||4 raised, nothing kept',
    // Step 1 was built twice: it counts once, with its last time.
    'calls|working|Build|1 builder at a time|1 of 2 steps, 30s',
    'calls|done|Review, round 1|2 reviewers|8 raised, kept 1 important, 2 small',
    'calls|stopped|Final proof|1 prover|1 of 2 requirements met',
  ])
})

test('shares add up by kind of work, and tell plan review from code review', () => {
  const crew = [agent('logic', { id: '1', tokensIn: 300 }), agent('logic', { id: '2', tokensIn: 100, reportPath: '/r/.tasks/csv/plan-review/round-1/logic.md' }), agent('builder', { tokensIn: 600, endedAt: null })]
  expect(rows(null, crew, 'time').filter(r => r.startsWith('tokens|')).map(r => r.replace(/ *▇+/, '').split('|').slice(2, 4))).toEqual([['Building', '60%'], ['Code review', '30%'], ['Plan review', '10%']])
  expect(rows(null, crew, 'time')[0]).toBe('time||Building|2m|1 agent')
})

test('a page with nothing to say is not offered', () => {
  expect(agentPages(null, null, null, [], 0, {}).map(x => x.id)).toEqual(['now'])
  expect(agentPages(null, null, null, [agent('prover')], 0, {}).map(x => x.id)).toEqual(['now', 'log', 'time'])
})
