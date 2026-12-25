// The divider after a clear that carried a task over: read its record once, and place its row.

import type { EngineInterface } from 'claude-code'
import { clearedPath, parseCleared } from '../model/cleared'
import { isSessionId } from '../model/map'
import { gitPaths, readOr } from '../read/files'
import { updateCleared } from '../state/atoms'
import { clearedSeen, memory } from '../state/memory'

// Place the cleared divider once, for this session's record, when an app surface is attached. Never awaited by a hook:
// it logs (without a `quorum:` prefix, which the app adds) what it can't do in an app, and throws nothing. It reads only this session's own record, never the folder; an id
// that isn't a plain id reads nothing.
export async function checkCleared($: EngineInterface): Promise<void> {
  try {
    if (memory.clearedLoad === null) return
    const id = await $.session.id().catch(() => '')
    if (!isSessionId(id)) return
    if (memory.clearedAt === null || memory.clearedAt.id !== id) {
      const { tasksRoot } = await gitPaths($, await $.session.root())
      const found = clearedPath(tasksRoot, id)
      if (found === null) return
      memory.clearedAt = { id, path: found }
    }
    const { path } = memory.clearedAt
    if (clearedSeen.has(id)) return
    const record = parseCleared((await readOr($, path)) ?? '')
    if (record === null || clearedSeen.has(id)) return
    clearedSeen.add(id)
    if (record.at === null || record.at < memory.clearedLoad) return
    // A terminal alone draws no divider and says nothing: the hook's own line is the terminal's whole record.
    if (!(await $.session.surfaces()).some(s => s !== 'terminal')) return
    await updateCleared($, () => ({ session: id, record, isPlaced: false }))
    let why = ''
    try {
      const placed = await $.ui.place({ id: `cleared-${id}` })
      if (placed.isPlaced) {
        await updateCleared($, c => (c !== null && c.session === id ? { ...c, isPlaced: true } : c))
        return
      }
      why = placed.reason
    } catch (err) {
      why = err instanceof Error ? err.message : String(err)
    }
    await updateCleared($, c => (c !== null && c.session === id ? null : c))
    $.ui.log(`cleared divider not placed: ${why}`)
  } catch (err) {
    $.ui.log(`cleared divider check failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}
