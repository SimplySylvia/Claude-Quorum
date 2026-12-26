// The refresh: read .tasks/ again, write what changed to the atoms, and announce what is worth interrupting for.

import type { EngineInterface } from 'claude-code'
import type { RunMarker, Snapshot } from '../../../types'
import { isSessionId } from '../model/map'
import { endedText, failingToast, runToast, statusToast, stoppedText, withSlug } from '../model/notices'
import { currentStage, isStuck, parseFrontmatter, scalar } from '../model/task'
import { isReviewShown } from '../model/tabs'
import { prOf, railFor } from '../model/words'
import { gitPaths, readOr } from '../read/files'
import { mapToShow } from '../read/map'
import { readReviewFacts } from '../read/review-page'
import { reviewsSnapshot } from '../read/reviews'
import { otherSessionSlugs, othersSnapshot, readRun } from '../read/sessions'
import { snapshot } from '../read/snapshot'
import type { SnapshotExtras } from '../read/snapshot'
import { readTaskPage } from '../read/task-page'
import {
  getPanelPage, getPr, getTask, updateFilesShow, updateMap, updateOtherTasks, updatePlanTab, updateReviewFacts, updateReviews, updateRun,
  updateSessionTasks, updateTask, updateTaskPage,
} from '../state/atoms'
import { memory } from '../state/memory'
import { readOutcomes } from './agents'
import { announce } from './announce'
import { loadComments } from './comments'
import { showSilentStop } from './clear-offer'
import { checkCleared } from './divider'
import { clearEdit, EDIT_STATUSES } from './edits'
import { lookupMapStates, lookupPr } from './lookups'
import { loadHome, loadReading } from './pages'
import { checkRead } from './read-marks'
import { inOrder, runTaskOf, shownAs } from './run-task'
import { syncPlanPane } from './tabs'

// Re-read the task, the reviews, and the other tasks, and redraw. Announce a run's halt, escalation and end, and
// toast the other status changes worth interrupting for. The task's and the marker's writes and that decision run
// one refresh at a time (inOrder): each refresh decides from what the one before left in both atoms, so one change
// is one refresh's to tell. `o.isStart`: the read at a session start; `o.isEnter`: the read after `quorum-run enter`;
// `o.died`: the read after a main-session turn that ended on an API error or a refusal, announced here in a run.
export async function refresh($: EngineInterface, maxRounds: number, forcePr = false, o: { isStart?: true; isEnter?: true; died?: 'error' | 'refusal' } = {}): Promise<Snapshot | null> {
  const before = await getTask($)
  const planned: SnapshotExtras = { view: null, notes: [], texts: { state: '', rd: '', plan: '' } }
  const session = await $.session.id().catch(() => '')
  const savesAt = memory.noteSaves
  const after = await snapshot($, maxRounds, before, session, planned)
  if (memory.edit && (!after || after.slug !== memory.edit.slug || !EDIT_STATUSES.includes(after.status))) clearEdit()
  const sessionRoot = await $.session.root()
  const { tasksRoot } = await gitPaths($, sessionRoot)
  const marker = await readRun($, tasksRoot, session)
  // Whether the build has started, for where a run's end says it stopped: state.md's base_sha, which the task atom
  // doesn't hold. Read only for a BUILDING task.
  const hasBase = after?.status !== 'BUILDING' || scalar(parseFrontmatter((await readOr($, `${tasksRoot}/.tasks/${after.slug}/state.md`)) ?? ''), 'base_sha') !== ''
  const { isStatusChange } = await inOrder(async () => {
    // Each write answers the value it replaced, through a holder: the engine's scan takes an atom only where it is
    // named, so no helper can do the swap for both.
    const held: { was: Snapshot | null; ran0: RunMarker | null } = { was: after, ran0: marker }
    await updateTask($, p => { held.was = p; return after })
    await updateRun($, p => { held.ran0 = p; return marker })
    const { was, ran0 } = held
    // From here to the section's end nothing is awaited.
    // A start read, and the first read under another session id, count no read before them for entering a run
    // and for its end, and forget the quiet start and the run's task. For a halt the read before still counts
    // under the same id.
    const isNewId = session !== memory.runSession
    const isFresh = o.isStart === true || isNewId
    memory.runSession = session
    if (isFresh) {
      memory.isQuiet = false
      memory.lastShown = null
    }
    const ran = isFresh ? null : ran0
    const wasInRun = !isNewId && ran0 !== null
    const isStatusChange = was !== null && after !== null && was.slug === after.slug && was.status !== after.status
    // The quiet start ends when the task on show changes; a task going off show with none in its place isn't one.
    if (memory.isQuiet && after && (!was || was.slug !== after.slug || was.status !== after.status)) memory.isQuiet = false
    // Entering the run, after the line above: a change found at the entering read doesn't end the quiet it starts.
    if (marker && !isFresh && (ran === null || o.isEnter)) {
      memory.isQuiet = true
      memory.lastShown = null
    }
    // The task atom outlives a reload, so a fresh read doesn't take the run's task from it.
    if ((marker || ran) && !memory.isQuiet) memory.lastShown = after ? shownAs(after, hasBase) : was && !isFresh ? shownAs(was, memory.wasBased) : memory.lastShown
    memory.wasBased = hasBase
    const mine = runTaskOf(after, hasBase)
    if (after && isStatusChange) {
      if (after.status === 'HALTED' || after.status === 'ESCALATED') {
        const text = stoppedText(after.slug, { reason: after.status, cause: after.escalatedCause, blocks: after.stopBlocks, timeouts: after.stopTimeouts })
        // In a run at this read or the one before: announced, with no status toast.
        if (marker || wasInRun) {
          announce($, text)
          if (after.status === 'ESCALATED') showSilentStop($, after, 'escalated')
        } else $.ui.toast(text)
      } else {
        // Claude Code draws toasts under the plugin's name ("quorum"), so the text doesn't repeat it.
        const words = marker ? runToast(after.status, after.risk, marker.until) : statusToast(after.status)
        if (words !== null) $.ui.toast(withSlug(after.slug, words))
      }
    }
    if (after && was && was.slug === after.slug && !isStatusChange && !isStuck(after.status)) {
      const words = failingToast(was.stopBlocks, after.stopBlocks)
      if (words !== null) $.ui.toast(withSlug(after.slug, words))
    }
    // A turn that died in a run, the quiet start included. A marker found gone at this read gives the run's end
    // alone, and a halt or an escalation its own message alone.
    if (o.died && marker && !(mine && isStuck(mine.status))) {
      announce($, stoppedText(mine?.slug ?? '', { reason: o.died }))
      showSilentStop($, after, o.died)
    }
    // The run's end, with where it stopped. A halt or an escalation was announced already: the status says so, and
    // nothing is remembered.
    if (ran && !marker) {
      if (!(mine && isStuck(mine.status))) announce($, endedText(mine?.slug ?? '', mine?.where ?? ''))
      memory.isQuiet = false
      memory.lastShown = null
    }
    return { isStatusChange }
  })
  // A Files tab filter press holds only while its task stays in the stage it was pressed in: once this read finds that
  // task in another stage, the press is forgotten, so a later return to that stage starts on its default again.
  if (after) {
    const stage = currentStage(railFor(after, prOf(after, await getPr($)), false).stages)?.name ?? ''
    await updateFilesShow($, s => (s && s.slug === after.slug && s.stage !== stage ? null : s))
  }
  // The Quorum panel's own pages: the task's, and the home page while it can show.
  const page = after ? await readTaskPage($, tasksRoot, after, planned.texts) : null
  await updateTaskPage($, () => page)
  const facts = after && isReviewShown(after.status, after.round) ? await readReviewFacts($, tasksRoot, after) : null
  await updateReviewFacts($, () => facts)
  if (!after || (await getPanelPage($)) !== 'task') await loadHome($)
  const found = await reviewsSnapshot($, tasksRoot, session, sessionRoot)
  await updateReviews($, () => found)
  await loadReading($)
  const shown = await mapToShow($, tasksRoot, session, sessionRoot, after)
  await updateMap($, () => shown)
  // While a map session takes the pane, the task on show is listed first under Other tasks.
  const elsewhere = await othersSnapshot($, tasksRoot, after?.slug ?? '', shown?.isSession && after ? after.slug : '')
  await updateOtherTasks($, () => elsewhere)
  const named = !after && isSessionId(session) ? await otherSessionSlugs($, tasksRoot, session) : []
  await updateSessionTasks($, () => named)
  // A save that wrote plan-notes.md after this refresh read it left the newer notes in the atom.
  await updatePlanTab($, p => ({ openedFor: p?.openedFor ?? '', view: planned.view, isUp: p?.isUp ?? false, notes: memory.noteSaves !== savesAt && p && p.view?.slug === planned.view?.slug ? p.notes : planned.notes }))
  void syncPlanPane($, after)
  // In the background, so a slow GitHub never holds up the turn; a failed lookup just leaves the last answer.
  if (after) void lookupPr($, after, forcePr).catch(() => undefined)
  // The same for quorum-map, run again at once when the task on show changes status.
  if (shown) void lookupMapStates($, shown.slug, tasksRoot, shown.tasks ?? [], isStatusChange).catch(() => undefined)
  await checkRead($)
  await loadComments($, after?.slug ?? '')
  // An ended agent's report, saved after its end, shows from this read on.
  await readOutcomes($)
  void checkCleared($)
  return after
}
