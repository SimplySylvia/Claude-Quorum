import { expect, test } from 'claude-code/testing'

import { AGENTS_PANE, dueTabs, FILES_PANE, PLAN_PANE, QUORUM_PANE, reopenAfter, reopenTabs, TAB_TITLE, unaskedTabs } from '../../hooks/dashboard/tabs'

const Q = QUORUM_PANE, P = PLAN_PANE, A = AGENTS_PANE, F = FILES_PANE

test('the four tabs have their pane ids and one-word titles', () => {
  expect([Q, P, A, F]).toEqual(['quorum-dashboard', 'quorum-plan', 'quorum-agents', 'quorum-files'])
  expect([Q, P, A, F].map(id => TAB_TITLE[id])).toEqual(['Quorum', 'Plan', 'Agents', 'Files'])
})

test('Plan is due only while the task plans or builds', () => {
  const rows = [
    { status: 'PLANNING', due: [Q, P, A, F] },
    { status: 'BUILDING', due: [Q, P, A, F] },
    { status: 'SPECCING', due: [Q, A, F] },
    { status: 'IN_REVIEW', due: [Q, A, F] },
    { status: '', due: [Q, A, F] },
  ]
  for (const row of rows) expect({ status: row.status, due: dueTabs(row.status) }).toEqual(row)
})

test('an unasked open skips hand-closed tabs, and all of them once Quorum was closed', () => {
  const rows = [
    { why: 'none closed', due: [Q, P, A, F], closed: [], out: [Q, P, A, F] },
    { why: 'Files closed', due: [Q, A, F], closed: [F], out: [Q, A] },
    { why: 'Quorum closed', due: [Q, A, F], closed: [Q], out: [] },
  ]
  for (const row of rows) expect({ why: row.why, out: unaskedTabs(row.due, row.closed) }).toEqual({ why: row.why, out: row.out })
})

test('a reopen opens the missing tabs with Quorum up, and the whole set without it', () => {
  const rows = [
    { why: 'Quorum up, Files missing', due: [Q, A, F], up: [Q, A], out: [F] },
    { why: 'all up', due: [Q, A, F], up: [Q, A, F], out: [] },
    { why: 'Quorum not up', due: [Q, P, A, F], up: [A, F], out: [Q, P, A, F] },
  ]
  for (const row of rows) expect({ why: row.why, out: reopenTabs(row.due, row.up) }).toEqual({ why: row.why, out: row.out })
})

test('the listed tabs after the first missing one reopen behind it, in set order', () => {
  const rows = [
    { why: 'Plan missing before Agents and Files', ids: [P], listed: [Q, A, F], out: [A, F] },
    { why: 'Agents missing before Files', ids: [A], listed: [Q, F], out: [F] },
    { why: 'Quorum missing first', ids: [Q, A], listed: [F, P], out: [P, F] },
    { why: 'every id listed', ids: [Q, P, A, F], listed: [F, A, P, Q], out: [] },
    { why: 'Files missing last', ids: [F], listed: [Q, P, A], out: [] },
  ]
  for (const row of rows) expect({ why: row.why, out: reopenAfter(row.ids, row.listed) }).toEqual({ why: row.why, out: row.out })
})
