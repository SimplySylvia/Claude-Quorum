import { expect, test } from 'claude-code/testing'

import { parseClearOffer } from '../../hooks/dashboard/clear-offer'
import { CLEAR_OFFER_LINES } from './fixtures/clear-offer'

const offer = (count: string, slug: string, resume2: string, resume3 = resume2) =>
  [
    `This session's context holds ${count} requests. Everything is saved in .tasks/${slug}/.`,
    `To continue with a fresh context: /clear, then ${resume2}`,
    `To keep going as is: ${resume3}`,
  ].join('\n')

const long = 'a'.repeat(30)

test('clear offer card: reads N, the slug and the resume command from the lines', () => {
  const parses: [string, { count: number; slug: string; resume: string }][] = [
    [offer('47', 'csv-export', '/quorum:run'), { count: 47, slug: 'csv-export', resume: '/quorum:run' }],
    [offer('12', 'csv-export', '/quorum:review-loop'), { count: 12, slug: 'csv-export', resume: '/quorum:review-loop' }],
    [
      offer('9', 'csv-export', '/quorum:spec-and-eval csv-export'),
      { count: 9, slug: 'csv-export', resume: '/quorum:spec-and-eval csv-export' },
    ],
    [offer('30', 'v1.2-fix', '/quorum:run'), { count: 30, slug: 'v1.2-fix', resume: '/quorum:run' }],
    [offer('5', long, '/quorum:run'), { count: 5, slug: long, resume: '/quorum:run' }],
  ]
  for (const [text, want] of parses) expect(parseClearOffer(text)).toEqual(want)

  const nulls = [
    offer('47', 'csv-export', '/quorum:spec-and-eval other'),
    offer('47', 'csv-export', '/quorum:run', '/quorum:review-loop'),
    offer('47', 'a/b', '/quorum:run'),
    offer('47', 'Fix-1', '/quorum:run'),
    offer('many', 'csv-export', '/quorum:run'),
  ]
  for (const text of nulls) expect(parseClearOffer(text)).toBeNull()
})

test('clear offer card: parses the lines clear-offer.md prints', () => {
  const lines = CLEAR_OFFER_LINES.replaceAll('<N>', '47').replaceAll('<slug>', 'csv-export').replaceAll('<resume>', '/quorum:run')
  expect(parseClearOffer(`Built the thing.\n${lines}`)).toEqual({ count: 47, slug: 'csv-export', resume: '/quorum:run' })
})
