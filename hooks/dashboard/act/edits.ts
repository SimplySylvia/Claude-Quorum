// The file being edited now, which the tree highlights for a moment.

import type { EngineInterface, Timer } from 'claude-code'
import { editPath } from '../model/task'
import { getTask } from '../state/atoms'
import { memory } from '../state/memory'

export const FLASH_MS = 2500
// The statuses an edit is recorded and shown in: Build and the code review's fix rounds.
export const EDIT_STATUSES = ['BUILDING', 'IN_REVIEW']
export function clearEdit() {
  memory.flash?.cancel()
  memory.flash = null
  memory.edit = null
}

// Record a successful Edit, Write or NotebookEdit of a file of the task, in Build or review, as its current edit:
// it flashes for FLASH_MS, with one timer that redraws when the flash ends. Reads no files, and never throws.
export async function noteEdit($: EngineInterface, rawPath: string, agentId: string | undefined, ran: { deny?: string; isError?: true }) {
  try {
    if (ran.deny !== undefined || ran.isError) return
    const t = await getTask($)
    if (!t || !EDIT_STATUSES.includes(t.status)) return
    const cwd = await $.session.cwd().catch(() => $.session.root())
    const path = editPath(rawPath, cwd, t.roots)
    if (path === null) return
    memory.edit = { slug: t.slug, path, agentId: agentId ?? null, at: await $.clock.now() }
    memory.flash?.cancel()
    // A superseded timer was cancelled; the guard keeps one that still fires from clearing a newer one.
    const mine: Timer = $.clock.after(FLASH_MS, () => {
      if (memory.flash === mine) memory.flash = null
      $.ui.invalidate('ui.render')
    })
    memory.flash = mine
    $.ui.invalidate('ui.render')
  } catch {
    // The dashboard only watches: a failed note leaves the last edit as it was.
  }
}
