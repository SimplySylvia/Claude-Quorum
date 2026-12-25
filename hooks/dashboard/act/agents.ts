// Recording Quorum's agents: their start, steps, end, and what their reports say.

import type { EngineInterface, TurnStepResult } from 'claude-code'
import type { QuorumAgent } from '../../../types'
import { callOf, endOfStatus, LOG_CALLS, READS_MAX, readsOf, REVIEWER_TYPES } from '../model/agents'
import { mask } from '../model/mask'
import { cutEnd } from '../model/tree'
import { gitPaths, readOr } from '../read/files'
import { getAgents, getTask, updateAgents, updateClock } from '../state/atoms'
import { chunkAt, doneIds, memory } from '../state/memory'

// The most cells an agent's stored answer and its report's first line take.
const ANSWER_CELLS = 400
const OUTCOME_CELLS = 200

// Tick while any Quorum agent runs, and stop once none does.
export function keepTicking($: EngineInterface, all: QuorumAgent[]) {
  const isRunning = all.some(a => a.endedAt === null)
  if (isRunning && memory.ticker === null) {
    memory.ticker = $.clock.every(1000, () => { void $.clock.now().then(now => updateClock($, () => now)) })
  } else if (!isRunning && memory.ticker !== null) {
    memory.ticker.cancel()
    memory.ticker = null
  }
}

// Mark agents the engine no longer runs as finished, and answer the list as settled: after a reload or resume, so
// none ticks forever, and at the re-read that would start a run's wait, so one whose end the dashboard never saw
// doesn't keep the run reading as going. An agent the engine lists is still at work unless its `status` is one of
// the three AgentStatus gives as ended (`completed`, `failed`, `killed`): `pending`, `running`, `waiting` (held
// mid-turn, as on an Agent call of its own) and `idle` all count as live, and so would a status a later engine adds.
// `status`, not `taskStatus`: its type names the ended ones outright, and `taskStatus` has `paused`, which it
// doesn't place on either side. Counting too many as live only puts the wait off until the agent's own end.
export async function settleAgents($: EngineInterface): Promise<QuorumAgent[]> {
  const listed = await $.agent.list()
  const live = new Set(listed.filter(a => a.status !== 'completed' && a.status !== 'failed' && a.status !== 'killed').map(a => a.id))
  const statuses = new Map(listed.map(a => [a.id, a.status]))
  const now = await $.clock.now()
  const all = await updateAgents($, list => list.map(a => (a.endedAt === null && !live.has(a.id) ? { ...a, endedAt: now, end: endOfStatus(statuses.get(a.id)), callSince: null } : a)))
  keepTicking($, all)
  return all
}

// Whether the agents atom holds `id`, read with no write: a step of any other agent records nothing. False when the
// read fails.
export async function isRecorded($: EngineInterface, id: string): Promise<boolean> {
  try {
    return (await getAgents($)).some(a => a.id === id)
  } catch {
    return false
  }
}

// A recorded agent's step starts: its current call has ended. An agent marked ended runs again, as after a stop
// save-report.sh blocked (its turn ended, and it goes on): it reads as running, its outcome is read again at its next
// end, and the clock ticks. One agents write; a failure leaves the atom as it was.
export async function endCall($: EngineInterface, id: string) {
  try {
    const now = await $.clock.now()
    const all = await updateAgents($, list => list.map(a => (a.id === id ? { ...a, callSince: null, stepAt: now, ...(a.endedAt === null ? {} : { endedAt: null, end: null, outcome: null }) } : a)))
    doneIds.delete(id)
    keepTicking($, all)
  } catch {
    // The dashboard only watches: the call stays current until the step's end writes.
  }
}

// A recorded agent's step streamed a chunk: note its time in memory, with no write and nothing awaited. A clock read
// that resolves after the agent's end notes nothing.
export function noteChunk($: EngineInterface, id: string) {
  void $.clock.now().then(now => {
    if (!doneIds.has(id)) chunkAt.set(id, now)
  }).catch(() => undefined)
}

// A recorded agent's step ended: add its usage to the tokens, its calls to the log (the last LOG_CALLS), its text that
// isn't empty as the answer, and for a reviewer the files its calls tried to read. One agents write, built from the
// atom's value inside `update`; a failure leaves the atom as it was.
export async function recordStep($: EngineInterface, id: string, step: TurnStepResult) {
  try {
    const now = await $.clock.now()
    const used = step.usage
    const uses = step.toolUses
    const calls = uses.map(callOf)
    const answer = step.answer ? cutEnd(mask(step.answer), ANSWER_CELLS) : ''
    await updateAgents($, all => all.map(a => {
      if (a.id !== id) return a
      let reads = a.reads
      let readsAll = a.readsAll
      if (REVIEWER_TYPES.includes(a.type)) {
        for (const use of uses) {
          const r = readsOf(use)
          reads = [...reads, ...r.paths.filter((p, i) => !reads.includes(p) && r.paths.indexOf(p) === i)].slice(0, READS_MAX)
          readsAll = readsAll || r.isAll
        }
      }
      const cached = used ? used.cache_read_input_tokens : 0
      return {
        ...a,
        tokensIn: a.tokensIn + (used ? used.input_tokens + cached + used.cache_creation_input_tokens : 0),
        tokensCached: a.tokensCached + cached,
        tokensOut: a.tokensOut + (used ? used.output_tokens : 0),
        calls: [...a.calls, ...calls].slice(-LOG_CALLS),
        callCount: a.callCount + calls.length,
        callSince: calls.length ? now : null,
        stepAt: now,
        answer: answer || a.answer,
        reads,
        readsAll,
      }
    }))
  } catch {
    // The dashboard only watches: the step's calls and usage go unrecorded.
  }
}

// Where an ended agent's report may be: the task's roots in the order a task's files are read, or with no task on
// show the session root and the root whose .tasks/ it uses; no '' and no repeats.
async function outcomeRoots($: EngineInterface): Promise<string[]> {
  const t = await getTask($)
  let roots = t?.roots
  if (!roots) {
    const sessionRoot = await $.session.root()
    roots = [sessionRoot, (await gitPaths($, sessionRoot)).tasksRoot]
  }
  return [...new Set(roots.filter(r => r !== ''))]
}

// Each ended agent with a report path and no outcome yet: the first line of the first `<root>/<reportPath>` found,
// masked and cut. One agents write lands every outcome found; an agent whose file is missing is read again next time.
// Never in turn.step. Failures are caught.
export async function readOutcomes($: EngineInterface) {
  try {
    const due = (await getAgents($)).filter(a => a.endedAt !== null && a.reportPath !== '' && a.outcome === null)
    if (!due.length) return
    const roots = await outcomeRoots($)
    const found = new Map<string, string>()
    for (const a of due) {
      for (const root of roots) {
        const text = await readOr($, `${root}/${a.reportPath}`)
        if (text === null) continue
        found.set(a.id, cutEnd(mask(text.split('\n')[0] ?? ''), OUTCOME_CELLS))
        break
      }
    }
    if (found.size) await updateAgents($, all => all.map(a => (a.outcome === null && found.has(a.id) ? { ...a, outcome: found.get(a.id)! } : a)))
  } catch {
    // The dashboard only watches: the rows read `no report` until a later read finds the file.
  }
}
