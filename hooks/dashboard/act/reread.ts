// The one more read after a turn or an agent ends in a run, which decides whether the run now waits on the person.

import type { EngineInterface, Timer } from 'claude-code'
import { isApproveWait } from '../model/badge'
import { waitingText } from '../model/notices'
import { isStuck } from '../model/task'
import { getAgents, getRun, getTask } from '../state/atoms'
import { memory } from '../state/memory'
import { settleAgents } from './agents'
import { announce } from './announce'
import { redraw } from './redraw'
import { refresh } from './refresh'
import { runTaskOf } from './run-task'

// How long after a main-session turn ends, in a run, the task is read once more: only then does a turn that ended
// with an answer read as waiting on the person, which is announced there (no second timer), and a status the Stop
// hook wrote late is still seen. A Quorum agent still running holds the wait back, and the end of one sets the
// same re-read, this long after it: the turn its report starts comes first. From the trial
// in .tasks/map-release-0-13/trials/11-result.md (main working tree), on Claude Code 2.1.330, headless, Windows 11:
// (a) the Stop hook's write lands before `turn.complete`: the last hook's write came 47 to 63 ms before it, and
//     `turn.complete` fired only after the last Stop hook had finished. So the delay (a) needs is the least, 500 ms.
// (b) neither `turn.complete` nor `turn.start` fires for a stop the Stop hook blocks: the work the block sends
//     back stays inside the same turn, so there is no gap between a blocked stop's `turn.complete` and the
//     `turn.start` after it to measure (0 of 3 runs), and three times it adds nothing.
// The delay is the larger of the two, rounded up to 500 ms. Should a blocked stop ever end a turn with `answer`,
// the `turn.start` that follows within the delay keeps the run from reading as waiting (requirement 10).
const RUN_REREAD_MS = 500

// After the main session's turn `turn` ended, or after a Quorum agent ended once `turn` had ended with an answer:
// in a run set the one re-read of the task, RUN_REREAD_MS on, without waiting for it (a re-read still pending is
// replaced). Only at that re-read does an answered turn start to read as waiting, and only if no turn started
// since, the run is still there, and no Quorum agent is running: until its agents have ended the run is going. An
// unended agent the engine's own list no longer holds counts as ended there (settleAgents): its end never reached
// the dashboard. A re-read that finds a newer one pending once it has read (an agent ended meanwhile) starts no
// wait and leaves it to that one. The
// wait starts once for a turn, and is announced there, once, after the quiet start and unless the run's
// task is HALTED or ESCALATED (that was announced, or is at this read): nothing is awaited between the turn check
// and the write and the announcement. A turn's end that gets here after a later turn's end set its re-read, or after
// a session start dropped it, sets none: nothing is awaited between that check and the write. Never throws.
export async function setReread($: EngineInterface, turn: number, maxRounds: number) {
  try {
    if ((await getRun($)) === null) return
    if (turn < memory.rereadTurn) return
    memory.rereadTurn = turn
    memory.reread?.cancel()
    // A superseded timer was cancelled; the guard keeps one that still fires from doing a newer one's work.
    const mine: Timer = $.clock.after(RUN_REREAD_MS, () => {
      if (memory.reread !== mine) return
      memory.reread = null
      void (async () => {
        try {
          await refresh($, maxRounds)
          // Whether this re-read may start the wait. Not with a newer re-read pending (a Quorum agent ended while
          // this one read): that one starts it, RUN_REREAD_MS after the agent's end.
          const isDue = () => memory.reread === null && turn === memory.turnNo && memory.runTurn.ended === 'answer' && !memory.runTurn.isIdle
          // Only a re-read that would start the wait asks the engine which agents it still runs (with no answer,
          // the list as it is). That awaits, so the run and the task are read after it, and the turn is checked again:
          // the wait needs both answers, since one not due at first never asked about the agents, and a newer
          // re-read's timer may fire while this one reads on.
          const wasDue = isDue()
          const isWorking = wasDue && (await getRun($)) !== null && (await settleAgents($).catch(() => getAgents($))).some(a => a.endedAt === null)
          const isInRun = (await getRun($)) !== null
          const t = await getTask($)
          if (wasDue && isDue() && isInRun && !isWorking) {
            memory.runTurn = { ...memory.runTurn, isIdle: true }
            const mine = runTaskOf(t)
            if (!memory.isQuiet && !(mine && isStuck(mine.status))) announce($, waitingText(mine?.slug ?? '', t?.status ?? '', t !== null && isApproveWait(t.status, t.marks)))
          }
          redraw($)
        } catch {
          // A failed re-read leaves the run as it read; the next refresh reads the task again.
        }
      })()
    })
    memory.reread = mine
  } catch {
    // The dashboard only watches: with no re-read the turn reads as it ended.
  }
}
