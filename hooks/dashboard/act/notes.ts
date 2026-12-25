// Saving a note from the Plan pane: the dashboard's only write.

import type { EngineInterface } from 'claude-code'
import { parsePlanNotes, setPlanNote } from '../model/plan-md.js'
import { stripControls } from '../model/run'
import { gitPaths } from '../read/files'
import { getPlanTab, getTask, updatePlanTab } from '../state/atoms'
import { memory } from '../state/memory'
import { redraw } from './redraw'

// Save the Plan pane's note `key` (`step:<n>` or `whole`) of task `slug` as `value`: the dashboard's only write. It
// reads .tasks/<slug>/plan-notes.md afresh (a read that fails counts as an empty file only when fs.exists then says
// the file is missing), sets the note with setPlanNote, writes the result when it changed, and keeps the notes it
// wrote in the planTab atom. Only while the task on show is `slug` at PLANNING. A failure keeps `value` as that box's
// draft and its message as that box's error, leaving every other box's; a save clears only its own. Never awaited by
// the Input, and never throws.
export async function saveNote($: EngineInterface, slug: string, key: string, value: string): Promise<void> {
  const k = `${slug}:${key}`
  try {
    const t = await getTask($)
    const p = await getPlanTab($)
    if (t?.slug !== slug || t.status !== 'PLANNING') throw new Error('the plan no longer waits for approval')
    const n = /^step:(\d+)$/.exec(key)?.[1]
    const title = n === undefined || p?.view?.slug !== slug ? '' : (p.view.plan.steps.find(s => s.n === Number(n))?.title ?? '')
    const { tasksRoot } = await gitPaths($, await $.session.root())
    const path = `${tasksRoot}/.tasks/${slug}/plan-notes.md`
    const text = await $.fs.read(path).catch(async (err: unknown) => {
      if (await $.fs.exists(path)) throw err
      return ''
    })
    const next = setPlanNote(text, { slug, key, title }, value)
    if (next !== text) {
      await $.fs.write(path, next)
      memory.noteSaves++
    }
    const notes = parsePlanNotes(next)
    await updatePlanTab($, q => (q && q.view?.slug === slug ? { ...q, notes } : q))
    delete memory.noteDrafts[k]
    delete memory.noteErrors[k]
  } catch (err) {
    memory.noteDrafts[k] = value
    memory.noteErrors[k] = stripControls(err instanceof Error ? err.message : String(err))
  }
  redraw($)
}
