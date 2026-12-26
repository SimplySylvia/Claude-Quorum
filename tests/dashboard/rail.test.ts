import { expect, test } from 'claude-code/testing'

import { badgeFor, isApproveWait, nextOf } from '../../hooks/dashboard/model/badge'
import { MARK } from '../../hooks/dashboard/model/marks'
import { fitRail, mapRail, reviewRail, taskRail } from '../../hooks/dashboard/model/rail'
import type { Rail, RailFacts } from '../../hooks/dashboard/model/rail'
import { runView } from '../../hooks/dashboard/model/run'
import { railOf } from '../../hooks/dashboard/model/task'
import { cellWidth } from '../../hooks/dashboard/model/tree'
import type { RailMarks } from '../../types'

const NO_MARKS: RailMarks = {
  hasPlan: false, planSteps: 0, planRounds: 0, round: 0, built: [], buildProof: 'none', hasSimplify: false, hasBlindMarker: false, isEarlyBlind: false,
  hasBaseSha: false, hasPendingReview: false, isPrDone: false, isFinalFailing: false,
}
const RUN = { since: '09:41', until: '', isYes: false } as const
const TURN = { asking: 0, ended: null, isIdle: false }
type At = {
  marks?: Partial<RailMarks>; agent?: string | null; record?: 'live' | 'paused' | null; risk?: string; stage?: number
  run?: true | Partial<Parameters<typeof runView>[3]>; facts?: Partial<RailFacts>
}
// The rail of a task as the band builds it: the badge and the stages from the status, the marks and the running agent.
function railAt(status: string, o: At = {}): Rail {
  const marks = { ...NO_MARKS, ...o.marks }
  const [risk, agentType, record] = [o.risk ?? 'MEDIUM', o.agent ?? null, o.record ?? null]
  const rail = railOf({ status, risk, stage: o.stage ?? 2, isFast: false, maxRounds: 3, prDetail: '', isAgentRunning: agentType !== null, marks })
  const badge = badgeFor({ slug: 'csv-export', status, risk, isFast: false, blindRuns: 0, marks, rail, agentType, record, maxRounds: 3 })
  const view = o.run ? runView(RUN, status, risk, { ...TURN, ...(o.run === true ? {} : o.run) }) : null
  return taskRail({
    badge, stages: rail.stages, status, isPlanWaiting: isApproveWait(status, marks), isAsking: false, isOffer: false, isClearing: false, view,
    command: nextOf(badge, { view, until: '' }, agentType !== null || record === 'live'), isPanelUp: true, problems: [], isProofStale: false, progress: '',
    checks: null, files: 0, steps: { total: marks.planSteps, built: marks.built.length }, stop: { cause: '', blocks: 0, timeouts: 0 }, pr: 0, ...o.facts,
  })
}
const dots = (r: Rail) => r.dots.map(d => d.text).join('')
const words = (r: Rail) => `${MARK[r.mark].glyph} ${r.stage} ${r.what} ${dots(r)} ${r.fact} [${r.button.label}]`
// The row in the narrow form the board draws, with the same two gaps the band leaves.
const row = (r: Rail, columns: number) => {
  const fit = fitRail(columns, r)
  return [`${MARK[r.mark].glyph} ${r.stage} ${fit.what}`, fit.hasDots ? dots(r) : '', fit.fact, `[ ${fit.label} ]`].filter(Boolean).join('  ')
}

const PLANNED = { hasPlan: true, planSteps: 4, planRounds: 1 }
const BUILT = { ...PLANNED, hasBaseSha: true, built: [1, 2, 3, 4], buildProof: 'pass' as const, hasSimplify: true, isEarlyBlind: true }
const CHECKS = { passed: 24, total: 24 }

// The states of the approved "The rail, in every state" board, one each.
test('the rail reads the same way in every state of the board', () => {
  const BOARD: [string, Rail, string][] = [
    ['working', railAt('BUILDING', { agent: 'builder', run: true, marks: { ...PLANNED, hasBaseSha: true, built: [1] } }), '● Build step 2 of 4 ✓✓●○○○ Next stop: your review [Hide panel]'],
    ['your move', railAt('PLANNING', { marks: PLANNED, facts: { files: 5 } }), '◆ Plan approve it ✓◆○○○○ 4 steps, 5 files [Read the plan]'],
    ['ready for the next stage', railAt('BUILDING', { risk: 'LOW', marks: BUILT, facts: { checks: CHECKS } }), '◆ Review ready to start ✓✓✓◆–○ 24 of 24 checks pass [Start review]'],
    ['a fresh start offered', railAt('IN_REVIEW', { marks: { ...BUILT, round: 2 }, facts: { isOffer: true } }), '◆ Review start fresh? ✓✓✓◆○○ Everything is saved [Hide panel]'],
    ['its /clear waiting for Enter', railAt('IN_REVIEW', { marks: { ...BUILT, round: 2 }, facts: { isOffer: true, isClearing: true } }), '◆ Review press Enter ✓✓✓◆○○ Everything is saved [Hide panel]'],
    ['stopped', railAt('ESCALATED', { marks: { ...PLANNED, built: [1] }, facts: { stop: { cause: 'failed', blocks: 3, timeouts: 0 } } }), '✗ Build checks failed 3 times ✓✓✗○○○ 1 of 4 steps built [Hide panel]'],
    ['old proof', railAt('CONVERGED', { marks: { ...BUILT, round: 2 }, facts: { isProofStale: true, command: null } }), '◆ Try it checks out of date ✓✓✓✓◆○ The code changed after the last check [Hide panel]'],
    ['done', railAt('MERGED', { facts: { pr: 42, checks: CHECKS } }), '✓ Hand off PR #42 merged ✓✓✓✓✓✓ 24 of 24 checks pass [Look back]'],
  ]
  for (const [name, r, want] of BOARD) expect([name, words(r)]).toEqual([name, want])
})

test('what is happening names the round, the step and the agent at work', () => {
  const at = (status: string, agent: string, marks: Partial<RailMarks> = BUILT) => railAt(status, { agent, marks }).what
  expect(at('SPECCING', 'spec-reviewer', {})).toBe('checking the spec')
  expect(at('PLANNING', 'planner', {})).toBe('writing the plan')
  expect(at('PLANNING', 'code-reviewer', PLANNED)).toBe('round 1 of 2')
  expect(at('IN_REVIEW', 'code-reviewer', { ...BUILT, round: 2 })).toBe('round 2 of 3')
  expect(at('IN_REVIEW', 'verifier-voter', { ...BUILT, round: 2 })).toBe('round 2 of 3, voting')
  expect(at('IN_REVIEW', 'builder', { ...BUILT, round: 2 })).toBe('round 2 of 3, fixing')
  expect(at('CONVERGED', 'prover', { ...BUILT, round: 2 })).toBe('proving it')
  expect(at('READY', 'pr-writer')).toBe('writing the PR')
})

test('a run says where it stops next, and only a real stop or a question takes the mark from it', () => {
  const build = { ...PLANNED, hasBaseSha: true }
  // Between two turns of a run a stage reads as paused or ready, but the run starts it itself.
  expect(words(railAt('BUILDING', { run: true, marks: build }))).toBe('● Build carrying on ✓✓●○○○ Next stop: your review [Hide panel]')
  expect(railAt('SPECCING', { run: true, agent: 'spec-reviewer' }).fact).toBe('Next stop: approve the plan')
  expect(words(railAt('BUILDING', { run: { isIdle: true }, marks: build }))).toBe('◆ Build your answer ✓✓◆○○○  [Hide panel]')
  expect(words(railAt('BUILDING', { run: { asking: 1 }, marks: build, facts: { isAsking: true } }))).toBe('◆ Build answer below ✓✓◆○○○  [Hide panel]')
  expect(words(railAt('PLANNING', { run: { asking: 1 }, marks: PLANNED, facts: { isAsking: true } }))).toBe('◆ Plan approve it ✓◆○○○○  [Read the plan]')
  // Esc is the person's own stop, so it is their move and nothing is red.
  expect(words(railAt('BUILDING', { run: { ended: 'aborted' }, marks: build }))).toBe('◆ Build stopped ✓✓◆○○○ You interrupted it [Hide panel]')
  expect(words(railAt('BUILDING', { run: { ended: 'error' }, marks: build }))).toBe('✗ Build stopped ✓✓✗○○○ API error [Hide panel]')
  // A stopped run at a finished stage goes on with /quorum:run.
  const ready = railAt('READY', { run: { ended: 'error' }, marks: BUILT })
  expect([ready.button.label, ready.button.press]).toEqual(['Continue', { kind: 'fill', command: '/quorum:run' }])
})

test('a stop says why, and a problem is the fact in red', () => {
  const stop = (cause: '' | 'failed' | 'timeout' | 'killed') => railAt('ESCALATED', { facts: { stop: { cause, blocks: 3, timeouts: 2 } } }).what
  expect([stop(''), stop('failed'), stop('timeout'), stop('killed')]).toEqual(['checks failed', 'checks failed 3 times', 'checks timed out 2 times', 'checks were cut off'])
  const halted = railAt('HALTED', { stage: 3, marks: { round: 3 } })
  expect(words(halted)).toBe('✗ Review stopped ✓✓✓✗○○ Read the post-mortem [Redesign it]')
  expect(halted.button.press).toEqual({ kind: 'fill', command: '/quorum:spec-and-eval --redesign csv-export' })
  const failing = railAt('BUILDING', { marks: { ...PLANNED, hasBaseSha: true, buildProof: 'fail' }, facts: { problems: ['✗ 1 check failing', '1 pending'] } })
  expect([words(failing), failing.isProblem]).toEqual(['✗ Build checks failing ✓✓✗○○○ ✗ 1 check failing · 1 pending [Hide panel]', true])
  // A proof the code moved past while it is still being built isn't worth a word.
  expect(railAt('BUILDING', { marks: { ...PLANNED, hasBaseSha: true }, facts: { isProofStale: true } }).what).toBe('paused')
})

test('the one button opens the panels, hides them, or fills the command that comes next', () => {
  const paused = { marks: { ...PLANNED, hasBaseSha: true } }
  expect(railAt('BUILDING', paused).button.press).toEqual({ kind: 'hide' })
  expect(railAt('BUILDING', { ...paused, facts: { isPanelUp: false } }).button).toEqual({ label: 'Open Quorum', short: 'Open', press: { kind: 'open' } })
  // The mockup's sign-off fills the same command as a plan that hasn't started, and says it goes on.
  expect(railAt('DRAFT-AWAITING-VISUAL-SIGNOFF').button).toEqual({ label: 'Continue', short: 'Continue', press: { kind: 'fill', command: '/quorum:plan' } })
  const label = (status: string, marks: Partial<RailMarks>) => railAt(status, { marks }).button.label
  expect([label('PLANNING', {}), label('BUILDING', PLANNED), label('CONVERGED', { ...BUILT, round: 1 }), label('READY', BUILT)]).toEqual(['Start the plan', 'Start the build', 'Try it', 'Draft the PR'])
})

test('a map and a standalone review use the same order', () => {
  const phase = (mark: string, name: string) => [{ text: mark, color: 'claude' }, { text: ` ${name}` }]
  expect(words(mapRail('csv-everywhere', true, [phase('✓', 'Idea'), phase('◆', 'Tickets 2/4')], 1, false))).toBe('◆ Map Tickets 2/4 ✓◆ csv-everywhere [Open Quorum]')
  expect(words(reviewRail('review-pr-12', 'HIGH', 'reviewers 1/3', true))).toBe('● Review reviewers 1/3  review-pr-12 · HIGH [Hide panel]')
})

test('a narrow rail gives up the fact, then the long button, then the dots, and never its width', () => {
  const r = railAt('BUILDING', { agent: 'builder', run: true, marks: { ...PLANNED, hasBaseSha: true, built: [1] } })
  expect(row(r, 80)).toBe('● Build step 2 of 4  ✓✓●○○○  Next stop: your review  [ Hide panel ]')
  expect(row(r, 61)).toBe('● Build step 2 of 4  ✓✓●○○○  Next stop: your…  [ Hide panel ]')
  expect(row(r, 48)).toBe('● Build step 2 of 4  ✓✓●○○○  [ Hide panel ]')
  expect(row(r, 40)).toBe('● Build step 2 of 4  ✓✓●○○○  [ Hide ]')
  expect(row(r, 32)).toBe('● Build step 2 of 4  [ Hide ]')
  for (let columns = 20; columns <= 140; columns++) expect(cellWidth(row(r, columns))).toBeLessThanOrEqual(columns)
})
