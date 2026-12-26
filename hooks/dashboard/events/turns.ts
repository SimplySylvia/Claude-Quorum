// A turn's start, steps and end, and Claude's questions to the person.

import { endCall, isRecorded, keepTicking, noteChunk, readOutcomes, recordStep } from '../act/agents'
import { announceWaiting, noteTurnEnd } from '../act/announce'
import { retireOffer, showNext, showOffer, showResume } from '../act/clear-offer'
import { refreshDiffs } from '../act/diffs'
import { checkCleared } from '../act/divider'
import { clearEdit } from '../act/edits'
import { redraw } from '../act/redraw'
import { refresh } from '../act/refresh'
import { setReread } from '../act/reread'
import { liveRecord, settleRecord, writeRecord } from '../act/skill-record'
import { openPlanAtQuestion } from '../act/tabs'
import { endOfTurn } from '../model/agents'
import { APPROVAL_SOURCE } from '../draw/approval-frame'
import { updateAgents, updateSkill } from '../state/atoms'
import type { On } from '../state/constants'
import { callRuns, chunkAt, doneIds, memory } from '../state/memory'

export function registerTurns(on: On, maxRounds: number) {
  // Each request a recorded Quorum agent makes: its current call ends as the step starts (one agents write), each
  // streamed chunk passes through untouched with its time noted in memory, and the step's usage, calls, text and a
  // reviewer's reads are recorded at its end (one more). Reads and writes no file. A streaming hook can't fall back
  // with .catch, so each helper catches its own failures; the stream's own failures pass through untouched.
  on('turn.step', async function* ($, e, next) {
    // The recorded agent this step is for, else null (the main session's, or an agent the atom doesn't hold).
    const ours = e.agentId !== undefined && (await isRecorded($, e.agentId)) ? e.agentId : null
    if (ours !== null) await endCall($, ours)
    const stream = next(e)
    for await (const chunk of stream) {
      if (ours !== null) noteChunk($, ours)
      // Something said between two of Quorum's own calls: they don't fold into one line across it.
      if (e.agentId === undefined && chunk.kind === 'text' && chunk.text.trim() !== '') callRuns.cut()
      yield chunk
    }
    const step = await stream.result
    if (ours !== null) await recordStep($, ours, step)
    return step
  })

  on('turn.complete', async ($, e, next) => {
    const turn = memory.turnNo
    const done = await next(e)
    // The agent that made the edit finished its turn: the main session's (no agentId) for its own edits.
    if (memory.edit && memory.edit.agentId === (e.agentId ?? null)) {
      clearEdit()
      $.ui.invalidate('ui.render')
    }
    if (e.agentId !== undefined) {
      const id = e.agentId
      const now = await $.clock.now()
      const all = await updateAgents($, list => list.map(a => (a.id === id && a.endedAt === null ? { ...a, endedAt: now, end: endOfTurn(e.reason), callSince: null } : a)))
      chunkAt.delete(id)
      doneIds.add(id)
      keepTicking($, all)
      // A report saved before the agent's end shows now, with no other refresh.
      if (all.some(a => a.id === id && a.reportPath !== '')) void readOutcomes($)
      // A Quorum agent ended after the main session's turn ended with an answer: read again as after that turn's
      // end, and the run starts to wait there if this was the last one running and no turn has started.
      if (all.some(a => a.id === id) && memory.runTurn.ended === 'answer') await setReread($, memory.turnNo, maxRounds)
    } else {
      // Before the refresh, which awaits: a turn that starts while the task is read resets what this wrote.
      noteTurnEnd($, e.reason, turn)
      // The /clear offer card, beside the refresh and never awaited: it draws only for this turn's offer.
      if (e.reason === 'answer') void showOffer($, done.text)
      // A stopped run's stop card, from the same text.
      if (e.reason === 'answer') showResume($, done.text)
      // What to do next after a map's, a research's, a review's or a setup's last word, from the same text.
      if (e.reason === 'answer') showNext($, done.text)
      // The skill record this turn owns, as it stood at its end: only that one is settled.
      const owned = await liveRecord($).then(r => r?.n ?? null, () => null)
      await refresh($, maxRounds, false, e.reason === 'error' || e.reason === 'refusal' ? { died: e.reason } : {})
      await setReread($, turn, maxRounds)
      try {
        await settleRecord($, turn, owned)
      } catch {
        // The record stays as it was; the next turn's end settles it.
      }
    }
    // Not awaited: the refresh's git runs end after the hook returns.
    void refreshDiffs($).catch(() => undefined)
    return done
  })

  // The main session's turn begins: the run goes on, so a wait, a dead turn or a quiet start is over. A pending re-read stays: it
  // still sees a late ESCALATED, and can't start a wait in a turn that hasn't ended.
  // A command typed over the last turn (held) is recorded now, a paused record is live again, and the record's tool
  // words start over.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      memory.turnNo++
      callRuns.cut()
      memory.runTurn = { asking: 0, ended: null, isIdle: false, isRunning: true }
      memory.isQuiet = false
      retireOffer()
      redraw($)
      void checkCleared($)
      try {
        if (memory.held) {
          const h = memory.held
          memory.held = null
          if (memory.pending === h.job) memory.pending = null
          await writeRecord($, h.name, h.args)
        }
        const session = await $.session.id().catch(() => '')
        await updateSkill($, r => (r !== null && r.session === session && (r.tool !== '' || r.state === 'paused')
          ? { ...r, tool: '', state: r.state === 'paused' ? 'live' : r.state }
          : r))
      } catch {
        // The turn goes on; the record keeps its last words.
      }
    }
    return next(e)
  })

  // A question the main session asks: the run waits on the person from the call until it returns.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    const turn = memory.turnNo
    // The plan skill's approval call, which keeps the Plan tab up through a Quorum tab close (closeRest).
    const isApproval = e.metadata?.source === APPROVAL_SOURCE
    memory.runTurn = { ...memory.runTurn, asking: memory.runTurn.asking + 1, ...(isApproval ? { approvals: (memory.runTurn.approvals ?? 0) + 1 } : {}) }
    redraw($)
    // Not awaited: the dialog opens without waiting for the announcement, or for the Plan pane.
    void announceWaiting($)
    void openPlanAtQuestion($)
    try {
      return await next(e)
    } finally {
      // A turn that started since has dropped this question from the count already.
      if (turn === memory.turnNo) {
        memory.runTurn = { ...memory.runTurn, asking: Math.max(0, memory.runTurn.asking - 1), ...(isApproval ? { approvals: Math.max(0, (memory.runTurn.approvals ?? 0) - 1) } : {}) }
        redraw($)
      }
    }
  }).catch(($, e, next) => next(e))
}
