// A session starting and ending, the panes closing, and the /quorum-dashboard command.

import { AGENTS_PANE, dueTabs, FILES_PANE, PLAN_PANE, QUORUM_PANE as PANE, reopenTabs, REVIEW_PANE, TAB_TITLE } from '../model/tabs'
import { liveReview } from '../model/task'
import { settleAgents } from '../act/agents'
import { readyNow, retireOffer } from '../act/clear-offer'
import { clearEdit } from '../act/edits'
import { redraw } from '../act/redraw'
import { refresh } from '../act/refresh'
import { closeRest, forgetClosed, openTabs, openUnasked, upOf } from '../act/tabs'
import { getMap, getMapStates, getReviews, updateHandClosed, updateMapStates, updatePanelPage, updatePlanTab } from '../state/atoms'
import { OWN } from '../state/constants'
import type { On } from '../state/constants'
import { memory, newDiffRun } from '../state/memory'

const COMMAND = 'quorum-dashboard'

export function registerSession(on: On, maxRounds: number) {
  on('session.start', async ($, e, next) => {
    memory.clearedLoad = Math.floor((await $.clock.now()) / 1000)
    memory.clearedAt = null
    await $.command.register({ name: COMMAND, description: "Open the Quorum dashboard's missing tabs, or close every tab when all are up" })
    await settleAgents($)
    await updateHandClosed($, () => []).catch(() => undefined)
    await updatePanelPage($, () => 'task' as const).catch(() => undefined)
    memory.selected = null
    memory.noteDrafts = {}
    memory.noteErrors = {}
    memory.pending = null
    memory.held = null
    retireOffer()
    memory.turnNo++
    memory.runTurn = { asking: 0, ended: null, isIdle: false }
    memory.reread?.cancel()
    memory.reread = null
    memory.rereadTurn = memory.turnNo
    clearEdit()
    // A run from before settles only its own record. The first result after a reload only records the ready set;
    // the attempt's time stays, so the 2-minute wait still holds.
    memory.mapRun = { inFlight: '', queued: '' }
    // A diff run from before settles only its own memory; the open diffs stay, each reading `press to load the diff`.
    memory.diffRun = newDiffRun()
    if ((await getMapStates($)) !== null) await updateMapStates($, s => (s === null ? s : { ...s, ready: null, isHandoff: false }))
    // The band above the prompt says it all, so Quorum keeps no status line; clear one an earlier version set.
    $.ui.status(undefined)
    if ((await refresh($, maxRounds, false, { isStart: true })) || liveReview(await getReviews($)) || (await getMap($))?.isSession) void openUnasked($)
    return next(e)
  })

  // A close of the Quorum, Review, Agents or Files pane by hand (the person's or another plugin's; not the dashboard's own,
  // which `next.origin` names, and not an unload, which is no one's): mark it closed by hand, pass the close on, and
  // redraw. Quorum's close then closes the rest of the set (closeRest). A failed write is caught, so the close is
  // never refused.
  for (const id of [PANE, REVIEW_PANE, AGENTS_PANE, FILES_PANE]) on('ui.close', { id }, async ($, e, next) => {
    const isHand = e.origin.kind !== 'unload' && next.origin.plugin !== OWN
    if (isHand) await updateHandClosed($, marks => (marks.includes(id) ? marks : [...marks, id])).catch(() => undefined)
    const result = await next(e)
    redraw($)
    if (isHand && id === PANE) void closeRest($)
    return result
  })

  // A close of the Plan pane, whatever its origin (the person's, another plugin's, or the dashboard's own, which
  // syncPlanPane and shutPlan count as well): count it, clear the `isUp` mark, mark it closed by hand (not the
  // dashboard's own close, which `next.origin` names, nor an unload), pass the close on, count it again once the close
  // has taken effect, and redraw. A failed write is caught, so the close is never refused or held past it.
  on('ui.close', { id: PLAN_PANE }, async ($, e, next) => {
    memory.planShuts++
    try {
      await updatePlanTab($, p => (p && p.isUp ? { ...p, isUp: false } : p))
      if (e.origin.kind !== 'unload' && next.origin.plugin !== OWN) await updateHandClosed($, marks => (marks.includes(PLAN_PANE) ? marks : [...marks, PLAN_PANE]))
    } catch {
      // The next refresh reads the pane list again.
    }
    try {
      return await next(e)
    } finally {
      memory.planShuts++
      redraw($)
    }
  })

  // `/quorum-dashboard`: with every due tab up, close the set; else open the missing tabs (reopenTabs), the first with
  // focus, and forget their hand closes (every one when Quorum wasn't up).
  on('command.run', { command: COMMAND }, async $ => {
    const t = await refresh($, maxRounds)
    const r = liveReview(await getReviews($))
    const panes = await $.ui.panes()
    const up = upOf(panes)
    const due = dueTabs(t?.status ?? '', t?.round ?? 0)
    if (due.every(id => up.includes(id))) {
      await $.ui.close({ id: PANE })
      await closeRest($)
      return { text: 'Quorum dashboard closed.' }
    }
    const ids = reopenTabs(due, up)
    await openTabs($, ids, t?.slug ?? '', true, panes.map(p => p.id))
    await forgetClosed($, ids, up.includes(PANE))
    const names = ids.map(id => TAB_TITLE[id] ?? id).join(', ')
    return { text: t ? `Quorum dashboard opened for ${t.slug}: ${names}.` : r ? `Quorum dashboard opened for ${r.id}: ${names}.` : `Quorum dashboard opened: ${names}. No active task yet.` }
  }).catch(() => ({ text: 'Quorum dashboard: could not open; run claude --debug for the reason.' }))
}

export function registerSessionEnd(on: On) {
  // A session ends (a /clear included, which fires no session.start): no card outlives it. After a clear, which the
  // desktop app reports as `other`, the card that offers to go on takes their place until the person sends something.
  on('session.end', async ($, e, next) => {
    const isClear = e.reason === 'clear' || e.reason === 'other'
    const epoch = memory.offerEpoch
    const ready = isClear ? await readyNow($) : null
    // A turn or a session that started meanwhile has retired the cards already.
    if (epoch === memory.offerEpoch) {
      retireOffer()
      memory.ready = ready
    }
    redraw($)
    return next(e)
  }).catch(($, e, next) => next(e))
}
