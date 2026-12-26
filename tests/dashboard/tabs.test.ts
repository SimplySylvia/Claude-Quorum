import { expect, test } from 'claude-code/testing'

import { AGENTS_PANE, dueTabs, FILES_PANE, PLAN_PANE, QUORUM_PANE, reopenAfter, reopenTabs, REVIEW_PANE, TAB_TITLE, tabKeysHint, unaskedTabs } from '../../hooks/dashboard/model/tabs'

const Q = QUORUM_PANE, P = PLAN_PANE, R = REVIEW_PANE, A = AGENTS_PANE, F = FILES_PANE

test('the four tabs have their pane ids and one-word titles', () => {
  expect([Q, P, A, F]).toEqual(['quorum-dashboard', 'quorum-plan', 'quorum-agents', 'quorum-files'])
  expect([Q, P, A, F].map(id => TAB_TITLE[id])).toEqual(['Quorum', 'Plan', 'Agents', 'Files'])
})

test('Plan is due from the first draft, and Review from the first round, to the end of the task', () => {
  const rows = [
    { status: 'PLANNING', due: [Q, P, A, F] },
    { status: 'BUILDING', due: [Q, P, A, F] },
    { status: 'SPECCING', due: [Q, A, F] },
    { status: 'IN_REVIEW', due: [Q, P, R, A, F] },
    { status: 'AWAITING-HUMAN', due: [Q, P, R, A, F] },
    { status: 'HALTED', due: [Q, P, A, F] },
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

// guides/dashboard-reference.md, The tabs: Shift+Tab in a tab's body reaches the tab row, Enter shows a tab, and
// ctrl+x x closes the tab the keyboard is in: on Quorum, the dashboard; on another tab, only that one. The key names
// are Claude Code's own bindings; Quorum's line differs from the others', since its close does.
test('each tab names the keys to reach a tab and to close one', () => {
  for (const id of [Q, P, A, F]) {
    for (const key of ['Shift+Tab', 'Enter', 'ctrl+x x']) expect({ id, key, named: tabKeysHint(id).includes(key) }).toEqual({ id, key, named: true })
  }
  expect(tabKeysHint(Q) === tabKeysHint(A)).toBe(false)
  expect([tabKeysHint(P), tabKeysHint(F)]).toEqual([tabKeysHint(A), tabKeysHint(A)])
})
