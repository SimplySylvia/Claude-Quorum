// A Quorum command typed by the person, or its skill started by Claude.

import { COMMAND_SKILLS, normalizeSkill, requestArgs, typedCommand } from '../model/skill'
import { noteSent } from '../act/comments'
import { checkCleared } from '../act/divider'
import { runJobs, writeRecord } from '../act/skill-record'
import type { On } from '../state/constants'
import { updateLastPrompt } from '../state/atoms'
import { memory } from '../state/memory'

export function registerCommands(on: On, maxRounds: number) {
  // A typed command skill (typedCommand), once it entered: run the jobs (runJobs) unless its skill.prompt did, and
  // write the skill record, or hold it until the next main turn starts when it was typed over a running turn. A
  // dropped one records nothing. It returns what next(e) returned; nothing before next(e) throws.
  on('prompt.submit', async ($, e, next) => {
    const cmd = typedCommand(e)
    // Another submission starts the next main turn, so a held command no longer does.
    if (!e.turnId) memory.held = null
    const mine = cmd ? { name: cmd.name, isDone: false } : null
    if (mine) memory.pending = mine
    // When the person last wrote, for the Quorum panel's "Since you left".
    const now = await $.clock.now()
    await updateLastPrompt($, () => now).catch(() => undefined)
    const result = await next(e)
    void checkCleared($)
    // Comments written in the Files panel, once the prompt that holds them entered.
    if (result.drop === undefined) void noteSent($, e.text).catch(() => undefined)
    try {
      if (!cmd || !mine) return result
      if (result.drop !== undefined) {
        if (memory.pending === mine) memory.pending = null
        return result
      }
      if (!mine.isDone) {
        mine.isDone = true
        await runJobs($, maxRounds)
      }
      if (e.turnId) memory.held = { ...cmd, job: mine }
      else {
        if (memory.pending === mine) memory.pending = null
        await writeRecord($, cmd.name, cmd.args)
      }
    } catch {
      // The prompt entered; the record waits for the next command.
    }
    return result
  })

  // A command skill (COMMAND_SKILLS) starting: write the skill record unless prompt.submit did, and run the jobs
  // (runJobs) once per submission.
  on('skill.prompt', async ($, e, next) => {
    const name = normalizeSkill(e.skill, e.pluginName)
    if (!COMMAND_SKILLS.includes(name)) return next(e)
    try {
      if (memory.pending?.name === name) {
        const job = memory.pending
        memory.pending = null
        if (!job.isDone) {
          job.isDone = true
          await runJobs($, maxRounds)
        }
      } else await runJobs($, maxRounds)
      if (memory.held?.name === name) {
        const h = memory.held
        memory.held = null
        await writeRecord($, h.name, h.args)
      } else {
        const asked = requestArgs(e.text)
        await writeRecord($, name, asked === '' ? undefined : asked)
      }
    } catch {
      // The skill runs; the next command writes the record.
    }
    return next(e)
  })
}
