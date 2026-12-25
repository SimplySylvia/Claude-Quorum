// This session's /quorum:run marker, and the tasks other sessions and other folders hold.

import type { EngineInterface } from 'claude-code'
import type { OtherTask, RunMarker } from '../../../types'
import { isSessionId } from '../model/map'
import { parseRunMarker } from '../model/run'
import { isFinished, isReviewId, parseFrontmatter, scalar } from '../model/task'
import { readOr } from './files'

// This session's run marker, from the main working tree's .tasks/; null for no run. An empty marker is still a run.
export async function readRun($: EngineInterface, tasksRoot: string, session: string): Promise<RunMarker | null> {
  if (!isSessionId(session)) return null
  const text = await readOr($, `${tasksRoot}/.tasks/.run-sessions/${session}`)
  return text === null ? null : parseRunMarker(text)
}

// The tasks other sessions' pointers name, each once and in byte order: a pointer whose file name is a valid id
// other than `session`, and whose line 1 is a slug with a state.md.
export async function otherSessionSlugs($: EngineInterface, tasksRoot: string, session: string): Promise<string[]> {
  const dir = `${tasksRoot}/.tasks/.active-sessions`
  const ids = (await $.fs.list(dir).catch(() => [])).map(e => e.name).filter(id => isSessionId(id) && id !== session)
  const slugs = new Set<string>()
  for (const id of ids) {
    const slug = ((await readOr($, `${dir}/${id}`)) ?? '').split('\n')[0]?.trim() ?? ''
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug)) continue
    if (await $.fs.exists(`${tasksRoot}/.tasks/${slug}/state.md`)) slugs.add(slug)
  }
  return [...slugs].sort()
}

// How many other tasks the pane lists.
const OTHERS_SHOWN = 6

// The repo's other unfinished tasks (not standalone reviews), newest first: what else is in flight, in this working
// tree or in a worktree of its own. `shownFirst`, the task on show while a map session takes the pane, comes first
// whatever its status, and counts toward OTHERS_SHOWN.
export async function othersSnapshot($: EngineInterface, root: string, current: string, shownFirst = ''): Promise<OtherTask[]> {
  const tasks = `${root}/.tasks`
  const taskAt = async (name: string) => {
    const changedAt = (await $.fs.stat(`${tasks}/${name}/state.md`).catch(() => null))?.mtimeMs ?? -1
    if (changedAt < 0) return null
    const fm = parseFrontmatter((await readOr($, `${tasks}/${name}/state.md`)) ?? '')
    return { fm, task: { slug: name, status: scalar(fm, 'status'), risk: scalar(fm, 'risk'), worktree: scalar(fm, 'worktree'), changedAt } }
  }
  // A task with its own worktree is a link to its folder there.
  const dirs = (await $.fs.list(tasks).catch(() => [])).filter(e => (e.kind === 'dir' || e.isLink) && e.name !== current && e.name !== shownFirst && !isReviewId(e.name))
  const out: OtherTask[] = []
  for (const e of dirs) {
    const found = await taskAt(e.name)
    if (!found) continue
    const { fm, task } = found
    if (scalar(fm, 'kind') === 'review' || !task.status || isFinished(task.status)) continue
    out.push(task)
  }
  const first = shownFirst ? (await taskAt(shownFirst))?.task : undefined
  return [...(first ? [first] : []), ...out.sort((a, b) => b.changedAt - a.changedAt)].slice(0, OTHERS_SHOWN)
}
