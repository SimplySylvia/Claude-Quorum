import { expect, test } from 'claude-code/testing'

import { readyMap, readyTask, whereWords } from '../../hooks/dashboard/model/ready'

const steps = [1, 2, 3, 4].map(n => ({ n }))
const FOUND = { important: 2, nit: 0, preExisting: 0 }
const T = { status: 'BUILDING', risk: 'MEDIUM', isFast: false, round: 0, rounds: [] as { n: number; findings: typeof FOUND | null; candidates: null }[], planSteps: 4, builtList: [1, 2], steps }

// The same cases as tests/bin/pickup-card.bats: the card before the first message and the one after it say one stage.
test('ready card: where a task is, in the rail\'s words', () => {
  const review = { ...T, status: 'IN_REVIEW', round: 1, rounds: [{ n: 1, findings: FOUND, candidates: null }] }
  const cases: [string, typeof T, boolean, string][] = [
    ['a sliced build', T, false, 'Build, step 3'],
    ['every step built', { ...T, builtList: [1, 2, 3, 4] }, false, 'Build'],
    ['three steps', { ...T, planSteps: 3 }, false, 'Build'],
    ['the fast path', { ...T, isFast: true }, false, 'Build'],
    ['between rounds', review, true, 'Review, round 2'],
    ['a round under way', { ...review, rounds: [{ n: 1, findings: null, candidates: null }] }, true, 'Review, round 1'],
    ['a round that voted, no offer', review, false, 'Review, round 1'],
    ['before round 1', { ...T, status: 'IN_REVIEW' }, false, 'Review, round 1'],
    ['the blind test', { ...T, status: 'CONVERGED' }, false, 'Try it'],
    ['no blind test', { ...T, status: 'CONVERGED', risk: 'LOW' }, false, 'Hand off'],
    ['the pull request', { ...T, status: 'AWAITING-HUMAN' }, false, 'Hand off'],
    ['stopped', { ...T, status: 'ESCALATED' }, false, ''],
    ['over', { ...T, status: 'MERGED' }, false, ''],
  ]
  for (const [name, t, isOffered, want] of cases) expect({ name, got: whereWords(t, isOffered) }).toEqual({ name, got: want })
})

test('ready card: the words, and no card without a stage or a command', () => {
  expect(readyTask('csv-export', 'Review, round 2', '/quorum:run')).toEqual({ title: 'csv-export is ready to continue', sub: 'Review, round 2 · nothing is running yet', command: '/quorum:run' })
  expect([readyTask('a', '', '/quorum:run'), readyTask('a', 'Build', null), readyTask('a', 'Build', 'gh pr view')]).toEqual([null, null, null])
  expect(readyMap('big')).toEqual({ title: 'The big map is ready to continue', sub: 'Nothing is running yet', command: '/quorum:map big' })
})
