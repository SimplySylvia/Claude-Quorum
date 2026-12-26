// The dashboard's tab set: the four pane ids in their order, their titles, which tabs are due for a task's status,
// which an unasked open or a reopen opens, and which listed tabs must close and reopen behind a missing one so the
// tab row keeps the set's order. No `$` here, so tests can call it directly.

export const QUORUM_PANE = 'quorum-dashboard'
export const PLAN_PANE = 'quorum-plan'
export const AGENTS_PANE = 'quorum-agents'
export const FILES_PANE = 'quorum-files'

// The set's order, which is the tab row's order.
export const TAB_ORDER: readonly string[] = [QUORUM_PANE, PLAN_PANE, AGENTS_PANE, FILES_PANE]

export const TAB_TITLE: Record<string, string> = {
  [QUORUM_PANE]: 'Quorum',
  [PLAN_PANE]: 'Plan',
  [AGENTS_PANE]: 'Agents',
  [FILES_PANE]: 'Files',
}

// The statuses with a plan to show: from the first draft to the end of the task.
const PLAN_STATUSES = ['PLANNING', 'BUILDING', 'IN_REVIEW', 'CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN', 'HALTED', 'ESCALATED']
export const isPlanShown = (status: string) => PLAN_STATUSES.includes(status)

// The tabs the set opens for a task's status, in set order: Plan from the first draft until the task is merged.
export function dueTabs(status: string): string[] {
  return TAB_ORDER.filter(id => id !== PLAN_PANE || isPlanShown(status))
}

// The due tabs an unasked open opens: none once Quorum was closed by hand, else the ones not closed by hand.
export function unaskedTabs(due: string[], closed: string[]): string[] {
  return closed.includes(QUORUM_PANE) ? [] : due.filter(id => !closed.includes(id))
}

// The due tabs a reopen opens: with Quorum up, the ones not up; with Quorum not up, all of them.
export function reopenTabs(due: string[], up: string[]): string[] {
  return up.includes(QUORUM_PANE) ? due.filter(id => !up.includes(id)) : [...due]
}

// The listed tabs that sit after the first of `ids` not listed, in set order: an open of that tab puts it last, so
// these close and reopen behind it. [] when every one of `ids` is listed.
export function reopenAfter(ids: string[], listed: string[]): string[] {
  const first = TAB_ORDER.findIndex(id => ids.includes(id) && !listed.includes(id))
  return first < 0 ? [] : TAB_ORDER.slice(first + 1).filter(id => listed.includes(id))
}

// The keys line each tab draws, since Claude Code's tab row names none: Shift+Tab from a tab's body reaches the tab
// row, where Enter shows a tab, and ctrl+x x closes the tab the keyboard is in. On Quorum that close is a hand close of
// Quorum, which closes the dashboard (closeRest); on another tab it closes only that one.
export function tabKeysHint(id: string): string {
  return `In this tab: Shift+Tab to the tab row, then Enter to show one · ctrl+x x to close ${id === QUORUM_PANE ? 'the dashboard' : 'this tab'}`
}
