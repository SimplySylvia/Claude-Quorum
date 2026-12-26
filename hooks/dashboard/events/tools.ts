// Claude's tool calls and new agents: what they change on the dashboard.

import type { QuorumAgent } from '../../../types'
import { lensOf, reportPathOf } from '../model/agents'
import { bookkeeping } from '../model/calls'
import { mask } from '../model/mask'
import { toolWords } from '../model/skill'
import { roleOf } from '../model/task'
import { slashes } from '../model/tree'
import { keepTicking } from '../act/agents'
import { noteEdit } from '../act/edits'
import { redraw } from '../act/redraw'
import { refresh } from '../act/refresh'
import { liveRecord } from '../act/skill-record'
import { updateAgents, updateSkill } from '../state/atoms'
import type { On } from '../state/constants'
import { callRuns, memory } from '../state/memory'

export function registerTools(on: On, maxRounds: number) {
  // A main-session tool call while this session's skill record stands: its masked words (toolWords) are the record's
  // `tool`. A failed write leaves the last words. Quorum's own bookkeeping joins a run that draws as one line, any other
  // call ends the run, and a bookkeeping call that failed or was refused leaves it, so it shows in full.
  on('tool.call', async ($, e, next) => {
    if (e.agentId === undefined) {
      try {
        const r = await liveRecord($)
        if (r) {
          const words = toolWords(e as unknown as Record<string, unknown>)
          await updateSkill($, x => (x !== null && x.n === r.n ? { ...x, tool: words } : x))
        }
      } catch {
        // The dashboard only watches.
      }
    }
    if (e.agentId !== undefined) return next(e)
    const deed = e.tool === 'Bash' ? bookkeeping((e as { command?: unknown }).command) : null
    if (deed === null) {
      callRuns.cut()
      return next(e)
    }
    callRuns.add(e.tool_use_id, deed)
    redraw($)
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError) {
      callRuns.drop(e.tool_use_id)
      redraw($)
    }
    return ran
  })

  // Every status change goes through bin/quorum-state or quorum-active-task, quorum-files records the change, and
  // quorum-map enters, claims, resolves and leaves a map, quorum-run enters and leaves a run, and quorum-render-plan
  // writes or removes plan.html, which the Plan tab links, so re-read after those. The dashboard only watches: if one
  // of its hooks fails, the call goes on as if it weren't there.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    // `gh pr create` or a push can open or change the PR: look it up again now.
    const isPrCommand = /\bgh\s+pr\b|\bgit\s+push\b/.test(e.command)
    // `quorum-run enter` (the run skill's call) enters a run even over a marker that never went.
    const isEnter = /\bquorum-run\s+enter\b/.test(e.command)
    if (isPrCommand || /quorum-(state|active-task|branch|files|map|run|render-plan)|\.tasks\//.test(e.command)) await refresh($, maxRounds, isPrCommand, isEnter ? { isEnter: true } : {})
    return ran
  }).catch(($, e, next) => next(e))

  // Reviewers' replies, proofs, and blind-test reports are saved with Write (or fixed with Edit), with either slash.
  // Any other file a Write, Edit or NotebookEdit changes in Build or review is the file being edited.
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const ran = await next(e)
    if (slashes(e.file_path).includes('/.tasks/')) await refresh($, maxRounds)
    await noteEdit($, e.file_path, e.agentId, ran)
    return ran
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const ran = await next(e)
    if (slashes(e.file_path).includes('/.tasks/')) await refresh($, maxRounds)
    await noteEdit($, e.file_path, e.agentId, ran)
    return ran
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: 'NotebookEdit' }, async ($, e, next) => {
    const ran = await next(e)
    await noteEdit($, e.notebook_path, e.agentId, ran)
    return ran
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    if (spawned.deny === undefined && spawned.agentId && e.subagentType.startsWith('quorum:')) {
      // The run's work has started: its quiet start is over.
      memory.isQuiet = false
      const startedAt = await $.clock.now()
      const agent: QuorumAgent = {
        id: spawned.agentId,
        type: e.subagentType.slice('quorum:'.length),
        role: roleOf(e.subagentType.slice('quorum:'.length), e.prompt),
        description: mask(e.description),
        model: spawned.model,
        startedAt,
        endedAt: null,
        end: null,
        tokensIn: 0,
        tokensCached: 0,
        tokensOut: 0,
        lens: lensOf(e.prompt),
        reportPath: reportPathOf(e.prompt),
        outcome: null,
        calls: [],
        callCount: 0,
        callSince: null,
        stepAt: startedAt,
        answer: '',
        reads: [],
        readsAll: false,
      }
      keepTicking($, await updateAgents($, all => [...all, agent].slice(-30)))
    }
    return spawned
  }).catch(($, e, next) => next(e))
}
