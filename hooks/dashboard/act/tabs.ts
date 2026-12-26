// Opening and closing the set of tabs: Quorum, Plan, Review, Agents and Files.

import type { EngineInterface } from 'claude-code'
import type { Snapshot } from '../../../types'
import {
  AGENTS_PANE, dueTabs, FILES_PANE, isPlanShown, PLAN_PANE, QUORUM_PANE as PANE, reopenAfter, reopenTabs, REVIEW_PANE, TAB_ORDER, TAB_TITLE,
  unaskedTabs,
} from '../model/tabs'
import { getHandClosed, getPlanTab, getTask, updateHandClosed, updatePlanTab } from '../state/atoms'
import { memory } from '../state/memory'
import { redraw } from './redraw'

function open($: EngineInterface, focus?: true) {
  return $.ui.open({ id: PANE, title: 'Quorum', ...(focus ? { focus } : {}) })
}

// Open the Plan pane for task `slug`, with focus when `focus` is true, and record the slug. The open comes before any
// await, so a press's open is the person's, and the slug is written in the same run; the in-flight count drops once
// the `isUp` mark's write has settled too. A refused or unplaced open clears the mark, and a placed one sets it unless
// a close of the pane came after the call. It does nothing else. Never throws.
async function openPlan($: EngineInterface, slug: string, focus: boolean): Promise<void> {
  memory.planOpening++
  memory.planOpens++
  try {
    const shutsAt = memory.planShuts
    const opening = $.ui.open({ id: PLAN_PANE, title: TAB_TITLE[PLAN_PANE], ...(focus ? { focus } : {}) })
    const written = updatePlanTab($, p => ({ openedFor: slug, view: p?.view ?? null, isUp: p?.isUp ?? false, notes: p?.notes ?? [] }))
    const [opened] = await Promise.allSettled([opening, written])
    const isPlaced = opened.status === 'fulfilled' && opened.value.isPlaced
    await updatePlanTab($, p => (p === null ? p : !isPlaced ? { ...p, isUp: false } : memory.planShuts === shutsAt ? { ...p, isUp: true } : p))
  } catch {
    // The dashboard only watches: the Plan card's button stays the way in.
  } finally {
    memory.planOpening--
  }
}

// The plan question: open the Plan pane for a PLANNING task with steps, with focus, through openTabs, so it keeps its
// place in the set. An unasked open skips a Plan closed by hand; the next question opens it all the same. Never
// awaited by its caller, and never throws.
export async function openPlanAtQuestion($: EngineInterface): Promise<void> {
  try {
    const t = await getTask($)
    if (!t || t.status !== 'PLANNING' || t.steps.length === 0) return
    const listed = (await $.ui.panes()).map(p => p.id)
    await openTabs($, [PLAN_PANE], t.slug, true, listed)
  } catch {
    // As openPlan.
  }
}

// The ids of `panes` that are up: listed and placed. A listed pane held undrawn counts as missing.
export function upOf(panes: readonly { id: string; isPlaced: boolean }[]): string[] {
  return panes.filter(p => p.isPlaced).map(p => p.id)
}

// Close Plan as the dashboard's own close: counted in planShuts before and after it takes effect, with its `isUp` mark
// cleared, as syncPlanPane's close does. Never throws.
async function shutPlan($: EngineInterface): Promise<void> {
  memory.planShuts++
  try {
    await $.ui.close({ id: PLAN_PANE })
  } catch {
    // A refused close leaves the pane up; the next refresh looks again.
  } finally {
    memory.planShuts++
  }
  await updatePlanTab($, p => (p && p.isUp ? { ...p, isUp: false } : p)).catch(() => undefined)
}

// Open the set's tabs `ids` (in set order) for task `slug`, Plan through openPlan, with focus on the first only when
// `isFocusFirst`. `listed`: the ids the engine lists. An open of a tab not listed puts it last in the tab row, so the
// listed tabs after the first such one (reopenAfter) close and reopen behind it, in set order and with no focus.
// Those closes are the dashboard's own, so its `ui.close` hooks set no hand-close mark for them. The closes and all
// the opens are called before any await: the engine counts only a press's opens before its first await as the
// person's, and holds a later one undrawn below 110 columns, with no tab (live-check.md). Once all have settled, the
// Plan `isUp` mark, which its close cleared, is set from the pane list, and the reopened tabs whose close landed after
// their reopen (the test kit's engine does that) are opened again, once (`isRetry`): that time the reopened tabs wait
// for their closes. Once all have settled it redraws, since a pane the engine now lists changes what the Quorum pane
// draws and no atom holds the list. Resolves once all have settled; never throws.
export async function openTabs($: EngineInterface, ids: string[], slug: string, isFocusFirst: boolean, listed: string[], isRetry = false): Promise<void> {
  const calls: Promise<unknown>[] = []
  const openOne = (id: string, focus: boolean) => (id === PLAN_PANE ? openPlan($, slug, focus) : $.ui.open({ id, title: TAB_TITLE[id] ?? id, ...(focus ? { focus } : {}) }))
  try {
    const again = reopenAfter(ids, listed)
    const closes = again.map(id => (id === PLAN_PANE ? shutPlan($) : $.ui.close({ id })))
    const opens = TAB_ORDER.filter(id => ids.includes(id) || again.includes(id))
    const firstAgain = isRetry ? opens.findIndex(id => again.includes(id)) : -1
    const now = firstAgain < 0 ? opens : opens.slice(0, firstAgain)
    now.forEach((id, i) => calls.push(openOne(id, isFocusFirst && i === 0)))
    if (firstAgain >= 0) {
      await Promise.allSettled(closes)
      for (const id of opens.slice(firstAgain)) calls.push(openOne(id, false))
    } else if (again.length > 0) {
      await Promise.allSettled([...closes, ...calls])
      const panes = await $.ui.panes()
      const lost = again.filter(id => !panes.some(p => p.id === id))
      if (again.includes(PLAN_PANE) && !lost.includes(PLAN_PANE)) {
        const isPlaced = panes.some(p => p.id === PLAN_PANE && p.isPlaced)
        await updatePlanTab($, p => (p === null ? p : { ...p, isUp: isPlaced }))
      }
      if (lost.length > 0) calls.push(openTabs($, lost, slug, false, panes.map(p => p.id), true))
    }
  } catch {
    // The dashboard only watches: the command and the Dashboard button stay the way in.
  }
  await Promise.allSettled(calls)
  redraw($)
}

// Forget the hand closes of the tabs `opened`, or every one when Quorum wasn't up (`isQuorumUp` false). Never throws.
export async function forgetClosed($: EngineInterface, opened: string[], isQuorumUp: boolean): Promise<void> {
  await updateHandClosed($, marks => (isQuorumUp ? marks.filter(id => !opened.includes(id)) : [])).catch(() => undefined)
}

// The unasked open (a session start, a command skill's jobs): the due tabs the person didn't close by hand, none while
// Quorum is among those, with no focus. Never throws.
export async function openUnasked($: EngineInterface): Promise<void> {
  try {
    const t = await getTask($)
    const ids = unaskedTabs(dueTabs(t?.status ?? '', t?.round ?? 0), await getHandClosed($))
    if (ids.length === 0) return
    const listed = (await $.ui.panes()).map(p => p.id)
    await openTabs($, ids, t?.slug ?? '', false, listed)
  } catch {
    // The dashboard only watches: the command opens it.
  }
}

// Close Agents and Files, Review when it is up, and Plan unless a plan question is open (an approval call while the task on show is
// PLANNING). The dashboard's own closes: they set no hand-close mark. Never throws.
export async function closeRest($: EngineInterface): Promise<void> {
  try {
    const t = await getTask($)
    const isAsked = (memory.runTurn.approvals ?? 0) > 0 && t?.status === 'PLANNING'
    const hasReview = (await $.ui.panes().catch(() => [])).some(p => p.id === REVIEW_PANE)
    const closes: Promise<unknown>[] = [...(hasReview ? [REVIEW_PANE] : []), AGENTS_PANE, FILES_PANE].map(id => $.ui.close({ id }))
    if (!isAsked) closes.push(shutPlan($))
    await Promise.allSettled(closes)
  } catch {
    // A refused close leaves its pane up.
  }
}

// A press of the rail's Hide panel: close Quorum, then the rest of the set, and mark Quorum closed by hand, so nothing
// opens the panels unasked until the person does. The close is called before any await. Never throws.
export async function hidePanels($: EngineInterface): Promise<void> {
  const closing = $.ui.close({ id: PANE }).catch(() => undefined)
  await updateHandClosed($, marks => (marks.includes(PANE) ? marks : [...marks, PANE])).catch(() => undefined)
  await closing
  await closeRest($)
  redraw($)
}

// A press of the rail's Read the plan, for task `slug`, with the tabs listed as its draw read them: the Plan tab comes
// forward with focus, and its hand close is forgotten. Never throws.
export async function pressPlan($: EngineInterface, slug: string, listed: string[]): Promise<void> {
  await openTabs($, [PLAN_PANE], slug, true, listed)
  await forgetClosed($, [PLAN_PANE], true)
}

// A press of the rail's Open Quorum, which shows only while Quorum isn't up, with the due tabs and the ones listed as
// its draw read them: it opens every due tab with focus on the first, before any await, then forgets every hand close.
export async function pressDashboard($: EngineInterface, due: string[], listed: string[], slug: string): Promise<void> {
  await openTabs($, due, slug, true, listed)
  await forgetClosed($, due, false)
}

// Close the Plan pane once the plan is done with: when it is up and no task is on show (`t`), the task on show isn't
// the one it was opened for (none recorded counts as it), or the task has no plan to show (isPlanShown). Not while an
// open is in flight, nor when one started during the awaits: what's judged is read after the last await, and
// nothing is awaited between that check and the close, so no press lands between them. The recorded slug is
// cleared only if it is still the one judged, so a press's later write stays; that close also clears the `isUp` mark.
// Last, it sets the mark from the latest `ui.panes()` answer (placed sets, absent or unplaced clears), unless an
// open or a close of the pane happened during its awaits. Never awaited, and never throws.
export async function syncPlanPane($: EngineInterface, t: Snapshot | null): Promise<void> {
  try {
    if (memory.planOpening > 0) return
    const gen = memory.planOpens
    let shut = memory.planShuts
    let listed = (await $.ui.panes()).find(p => p.id === PLAN_PANE)
    if (listed) {
      const judged = (await getPlanTab($))?.openedFor ?? ''
      if (memory.planOpening > 0 || memory.planOpens !== gen) return
      const isDone = !t || (judged !== '' && judged !== t.slug) || !isPlanShown(t.status)
      if (isDone) {
        memory.planShuts++
        await $.ui.close({ id: PLAN_PANE })
        memory.planShuts++
        await updatePlanTab($, p => (p && p.openedFor === judged ? { ...p, openedFor: '', isUp: false } : p))
        shut = memory.planShuts
        listed = (await $.ui.panes()).find(p => p.id === PLAN_PANE)
      }
    }
    await updatePlanTab($, p => (p && memory.planOpening === 0 && memory.planOpens === gen && memory.planShuts === shut ? { ...p, isUp: listed?.isPlaced === true } : p))
  } catch {
    // A refused close leaves the pane up; the next refresh looks again.
  }
}
