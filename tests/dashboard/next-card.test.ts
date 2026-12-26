// The card above the prompt for what Quorum says with no task running. The texts are what libexec/other-says.sh prints
// (tests/bin/quorum-say-other.bats).

import { expect, test } from 'claude-code/testing'
import { parseNextCard } from '../../hooks/dashboard/model/next-card'

const MAP = '**Decided: the team pays**\n\nBilling · 1 of 4 questions answered\n\n- **Question:** Who pays\n- **Next question:** `/quorum:map billing`'
const REVIEW = '**Pull request 51 has 1 problem**\n\n2 reviewers · 1 dropped\n\n- Charges twice · `pay.py:88`\n- **Fix them:** `/quorum:review 51 --fix`\n- **Post as comments:** `/quorum:review 51 --comment`'

test('the last card of an answer becomes its title, its second line and its steps', () => {
  expect(parseNextCard(`Some words first.\n\n${MAP}\n`)).toEqual({ title: 'Decided: the team pays', sub: 'Billing · 1 of 4 questions answered', command: '/quorum:map billing', label: 'Next question' })
  const review = parseNextCard(REVIEW)
  expect([review?.title, review?.command, review?.also?.command, review?.also?.note]).toEqual(['Pull request 51 has 1 problem', '/quorum:review 51 --fix', '/quorum:review 51 --comment', 'Comments ask you first.'])
})

test('only the steps the script writes become buttons, and only at the end of the answer', () => {
  expect(parseNextCard(`${MAP}\n\nShall I go on?`)).toBeNull()
  // An answer that quotes other text can't put another command behind known words.
  for (const bad of ['rm -rf /', '/quorum:run x', '/quorum:map a b', '/quorum:map $(x)']) expect(parseNextCard(MAP.replace('/quorum:map billing', bad))).toBeNull()
  expect(parseNextCard('Nothing here')).toBeNull()
})
