import { expect, test } from 'claude-code/testing'

import { badgeFor, isApproveWait } from '../../hooks/dashboard/model/badge'
import { MARK, markOf } from '../../hooks/dashboard/model/marks'
import { endedText, failingToast, runToast, statusToast, stoppedText, waitingText } from '../../hooks/dashboard/model/notices'
import { GLYPH, railOf, whoseMove } from '../../hooks/dashboard/model/task'
import type { RailMarks } from '../../types'

const STATUSES = ['SPECCING', 'DRAFT-AWAITING-VISUAL-SIGNOFF', 'PLANNING', 'BUILDING', 'IN_REVIEW', 'CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN', 'MERGED', 'HALTED', 'ESCALATED']

test('the four marks are the same on the rail, the badge and the status colours', () => {
  expect(MARK).toEqual({
    working: { glyph: '●', color: 'claude' }, yours: { glyph: '◆', color: 'warning' },
    stopped: { glyph: '✗', color: 'error' }, done: { glyph: '✓', color: 'success' },
  })
  expect([GLYPH.active, GLYPH.waiting, GLYPH.stuck, GLYPH.done]).toEqual([['●', 'claude'], ['◆', 'warning'], ['✗', 'error'], ['✓', 'success']])
  expect(STATUSES.map(markOf)).toEqual(['working', 'yours', 'working', 'working', 'working', 'working', 'working', 'yours', 'yours', 'done', 'stopped', 'stopped'])
  for (const s of STATUSES) expect(whoseMove(s)).toBe(MARK[markOf(s)].color)
})

test('the message at a gate asks for the move the rail asks for', () => {
  const marks: RailMarks = {
    hasPlan: true, planSteps: 3, planRounds: 1, round: 0, built: [], buildProof: 'none', hasSimplify: false, hasBlindMarker: false, isEarlyBlind: false,
    hasBaseSha: false, hasPendingReview: false, isPrDone: false, isFinalFailing: false,
  }
  for (const [status, asks, onRail] of [['PLANNING', 'approve the plan', 'approve it'], ['DRAFT-AWAITING-VISUAL-SIGNOFF', 'sign off the mockup', 'sign off the mockup']] as const) {
    const rail = railOf({ status, risk: 'MEDIUM', stage: status === 'PLANNING' ? 1 : 0, isFast: false, maxRounds: 3, prDetail: '', isAgentRunning: false, marks })
    const badge = badgeFor({ slug: 'x', status, risk: 'MEDIUM', isFast: false, blindRuns: 0, marks, rail, agentType: null, record: null })
    expect(waitingText('x', status, isApproveWait(status, marks))).toBe(`x: ${asks}`)
    expect(badge.what).toBe(onRail)
  }
  // A question asked while the plan is still being written isn't the approval.
  expect(waitingText('x', 'PLANNING', isApproveWait('PLANNING', { ...marks, planSteps: 0 }))).toBe('x: waiting for you')
  expect(waitingText('x', 'IN_REVIEW', false)).toBe('x: waiting for you')
  expect(waitingText('', '', false)).toBe('the run is waiting for you')
})

test('a stop says why, with its count, and what to change', () => {
  expect(stoppedText('x', { reason: 'HALTED' })).toBe('x stopped: read the post-mortem')
  expect(stoppedText('x', { reason: 'ESCALATED', cause: 'failed', blocks: 3, timeouts: 1 })).toBe('x stopped: the checks failed 3 times in a row')
  expect(stoppedText('x', { reason: 'ESCALATED', cause: 'timeout', blocks: 0, timeouts: 3 })).toBe('x stopped: the checks timed out 3 times in a row · raise verify_timeout_s')
  expect(stoppedText('x', { reason: 'ESCALATED', cause: 'killed', timeouts: 2 })).toBe('x stopped: the system ended the checks 2 times in a row · raise verify_timeout_s')
  // No cause recorded: no count, since the limit it reached isn't known.
  expect(stoppedText('x', { reason: 'ESCALATED', cause: '', blocks: 3 })).toBe('x stopped: the checks failed')
  expect(stoppedText('', { reason: 'error' })).toBe('the run stopped: API error · /quorum:run continues it')
})

test('no message names a status in capitals', () => {
  const said = STATUSES.flatMap(s => [endedText('x', s), statusToast(s), waitingText('x', s, true), waitingText('x', s, false), ...(['', 'review', 'blind'] as const).flatMap(u => [runToast(s, 'LOW', u), runToast(s, 'HIGH', u)])])
    .concat(stoppedText('x', { reason: 'HALTED' }), stoppedText('x', { reason: 'ESCALATED' }))
  // A halt or an escalation has its own message, and a run's end isn't told for one (act/refresh.ts).
  for (const text of said.filter(t => t !== null && !/HALTED$|ESCALATED$/.test(t))) expect(text).not.toMatch(/[A-Z]{3}/)
})

test('the checks failing is told once, the second time in a row', () => {
  expect([failingToast(0, 1), failingToast(1, 2), failingToast(2, 2), failingToast(2, 3)].map(t => t !== null)).toEqual([false, true, false, false])
})

// A task's last fix past the limit is checked in a round of its own, which read `4/3`.
test('a round past the limit is counted in it', () => {
  const marks = { round: 4 } as RailMarks
  const { label } = railOf({ status: 'IN_REVIEW', risk: 'MEDIUM', stage: 3, isFast: false, maxRounds: 3, prDetail: '', isAgentRunning: false, marks })
  expect(label).toBe('Review 4/4')
})
