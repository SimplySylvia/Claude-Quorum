// Telling the person that a run waits on them: a notification, else a toast.

import type { EngineInterface } from 'claude-code'
import { isApproveWait } from '../model/badge'
import { waitingText } from '../model/notices'
import { stripControls } from '../model/run'
import type { RunTurn } from '../model/run'
import { getRun, getTask } from '../state/atoms'
import { memory } from '../state/memory'
import { redraw } from './redraw'
import { runTaskOf } from './run-task'

// How long an announcement's toast stays. The quiet toasts keep Claude Code's default.
const ANNOUNCE_TOAST_MS = 15_000

// Announce `text`, without its control characters: a native notification through the person's own channel, and
// the same text as a toast that stays ANNOUNCE_TOAST_MS when it wasn't sent, when the call failed, or when the
// channel only rings a bell and shows no text. Waits for neither, and never throws.
export function announce($: EngineInterface, text: string): void {
  const clean = stripControls(text)
  const toast = () => {
    try {
      $.ui.toast(clean, { timeoutMs: ANNOUNCE_TOAST_MS })
    } catch {
      // The dashboard only watches: the band and the Run card say the same for as long as it lasts.
    }
  }
  try {
    void $.ui.notify(clean).then(r => { if (!r.isSent || r.channel === 'terminal_bell') toast() }, () => toast())
  } catch {
    toast()
  }
}

// A question dialog of the main session, in a run and after its quiet start: announce that the run waits on the
// person, with the move at the gate of the task on show (a run's task that is off show has none). Nothing is announced before
// the first read under this session id: after a `/clear`, which fires no `session.start`, the `run` atom may still
// hold another session's marker. Never awaited by its caller, and never throws.
export async function announceWaiting($: EngineInterface): Promise<void> {
  try {
    if (memory.isQuiet) return
    if ((await $.session.id().catch(() => '')) !== memory.runSession) return
    if ((await getRun($)) === null) return
    const t = await getTask($)
    // A refresh may have entered the run while those were read.
    if (memory.isQuiet) return
    const mine = runTaskOf(t)
    announce($, waitingText(mine?.slug ?? '', t?.status ?? '', t !== null && isApproveWait(t.status, t.marks)))
  } catch {
    // The dashboard only watches: the band says the run waits for as long as the dialog is open.
  }
}

// The main session's turn `turn` ended: note how, that no main turn runs, and that no question is open (Esc closed a
// dialog with no result), unless a later turn has started. Awaits nothing, so no turn can start between the check and
// the write. Never throws.
export function noteTurnEnd($: EngineInterface, reason: RunTurn['ended'], turn: number) {
  if (turn !== memory.turnNo) return
  memory.runTurn = { ...memory.runTurn, asking: 0, approvals: 0, ended: reason, isIdle: false, isRunning: false }
  redraw($)
}
