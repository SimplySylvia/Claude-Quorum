// The home page: every task and map under .tasks/, what was left for later, and how the folder is set up.

import type { EngineInterface } from 'claude-code'
import type { Home, HomeTask } from '../../../types'
import { mapProgress, parseCommands, parseRules, waitingOf } from '../model/home'
import { parseMapMd, parseTasksMd } from '../model/map'
import { plain } from '../model/plan-md.js'
import { isReviewId, orderOthers, parseFrontmatter, parseSpec, scalar, count } from '../model/task'
import { parseLater } from '../model/task-page'
import { readOr } from './files'

// How many finished tasks, newest first, are read for the follow-ups they left.
const LATER_FROM = 10

export async function readHome($: EngineInterface, root: string): Promise<Home> {
  const at = `${root}/.tasks`
  const dirs = (await $.fs.list(at).catch(() => [])).filter(e => (e.kind === 'dir' || e.isLink) && !e.name.startsWith('.') && !isReviewId(e.name)).map(e => e.name)
  const maps: string[] = []
  const all: { task: HomeTask; map: string; n: number }[] = []
  const reports: Home['reports'] = []
  for (const name of dirs) {
    const state = await readOr($, `${at}/${name}/state.md`)
    if (state === null) {
      if (name.startsWith('map-')) maps.push(name.slice('map-'.length))
      else if (name.startsWith('research-')) {
        const question = await readOr($, `${at}/${name}/question.md`)
        const done = (await $.fs.stat(`${at}/${name}/research.md`).catch(() => null))?.mtimeMs ?? null
        if (question === null && done === null) continue
        const asked = plain((question ?? '').split(/\r?\n/).filter(l => !/^#/.test(l)).join(' ')).replace(/\s+/g, ' ').trim()
        const changedAt = done ?? (await $.fs.stat(`${at}/${name}/question.md`).catch(() => null))?.mtimeMs ?? 0
        reports.push({ slug: name.slice('research-'.length), question: asked || name.slice('research-'.length), isDone: done !== null, changedAt })
      }
      continue
    }
    const fm = parseFrontmatter(state)
    const status = scalar(fm, 'status')
    if (status === '' || scalar(fm, 'kind') === 'review') continue
    const changedAt = (await $.fs.stat(`${at}/${name}/state.md`).catch(() => null))?.mtimeMs ?? 0
    const waiting = waitingOf(scalar(fm, 'waiting_on'), scalar(fm, 'waiting_since'))
    all.push({ task: { slug: name, status, risk: scalar(fm, 'risk'), worktree: scalar(fm, 'worktree'), changedAt, title: '', ...(waiting ? { waiting } : {}) }, map: scalar(fm, 'map'), n: count(fm, 'map_task') })
  }
  const open = orderOthers(all.map(a => a.task)) as HomeTask[]
  for (const t of open) t.title = parseSpec((await readOr($, `${at}/${t.slug}/rd.md`)) ?? '')?.title ?? ''

  const later: Home['later'] = []
  const merged = all.filter(a => a.task.status === 'MERGED').map(a => a.task).sort((a, b) => b.changedAt - a.changedAt)
  for (const t of merged.slice(0, LATER_FROM)) {
    for (const e of (await $.fs.list(`${at}/${t.slug}/blind`).catch(() => [])).filter(e => /^(early-)?triage-\d+\.md$/.test(e.name))) {
      for (const text of parseLater((await readOr($, `${at}/${t.slug}/blind/${e.name}`)) ?? '')) if (!later.some(l => l.text === text)) later.push({ text, from: t.slug })
    }
  }

  const plans: Home['maps'] = []
  for (const slug of maps) {
    const md = await readOr($, `${at}/map-${slug}/map.md`)
    if (md === null) continue
    const started = Object.fromEntries(all.filter(a => a.map === slug && a.n > 0).map(a => [a.n, a.task.status]))
    plans.push(mapProgress(slug, parseMapMd(md).title, parseTasksMd((await readOr($, `${at}/map-${slug}/tasks.md`)) ?? ''), started))
  }

  const review = await readOr($, `${root}/REVIEW.md`)
  const commands = [...parseCommands((await readOr($, `${root}/CLAUDE.md`)) ?? ''), ...parseCommands((await readOr($, `${root}/AGENTS.md`)) ?? '')]
  return {
    tasks: open, maps: plans, later, merged: merged.length, reports: reports.sort((a, b) => b.changedAt - a.changedAt),
    setup: { hasChecks: await $.fs.exists(`${root}/.claude/hooks/verify-completion.sh`), hasReview: review !== null, hasCommands: commands.length > 0, commands, rules: parseRules(review ?? '') },
  }
}
