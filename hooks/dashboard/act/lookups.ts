// The two lookups that leave the machine or ask git, in the background: the task's PR, and a map's task states.

import type { EngineInterface } from 'claude-code'
import type { MapTask, PullRequest, Snapshot } from '../../../types'
import { nextStates, parseTaskStates } from '../model/map'
import { isPrStage, parsePr, prFromUrl } from '../model/task'
import { getMap, getMapStates, getPr, updateMapStates, updatePr, updateSections } from '../state/atoms'
import { memory } from '../state/memory'

// How long a PR lookup stands before the next refresh asks GitHub again.
const PR_TTL_MS = 2 * 60 * 1000
// How long a `quorum-map tasks` attempt stands before the next refresh runs it again.
const MAP_TTL_MS = 120_000

// Ask GitHub for the task branch's PR, at most every PR_TTL_MS unless `force`d, and only once the task waits on one.
// It runs after the hook that started it; a missing or signed-out gh is remembered as UNKNOWN until the TTL passes.
export async function lookupPr($: EngineInterface, t: Snapshot, force: boolean) {
  if (!isPrStage(t.status) || (!t.branch && !t.prUrl)) return
  const known = await getPr($)
  const now = await $.clock.now()
  // A recorded lookup for this task, and for the PR state.md names if it names one, stands until the TTL.
  const isFresh = known?.slug === t.slug && (!t.prUrl || known.url === t.prUrl) && now - known.checkedAt < PR_TTL_MS
  if (!force && isFresh) return
  // The PR state.md records, else the newest one for the task's branch.
  const argv = t.prUrl
    ? ['gh', 'pr', 'view', t.prUrl, '--json', 'number,state,isDraft,url']
    : ['gh', 'pr', 'list', '--head', t.branch, '--state', 'all', '--limit', '1', '--json', 'number,state,isDraft,url']
  const ran = await $.process.run(argv, { cwd: await $.session.root(), timeoutMs: 15_000 }).catch(() => null)
  const found: PullRequest = ran && ran.exitCode === 0
    ? parsePr(t.slug, ran.stdout, now)
    : { ...(prFromUrl(t.slug, t.prUrl) ?? { slug: t.slug, number: 0, state: 'UNKNOWN', isDraft: false, url: '' }), checkedAt: now }
  await updatePr($, () => found)
}

// Run `bin/quorum-map --map <slug> tasks` for the map's task states, at most every MAP_TTL_MS unless `force`d, one run
// at a time: while one is in flight, a forced call or one for another map waits for it to end, then runs, forced, if
// that map is still on show. It runs after the hook that started it. A failed, non-zero or timed-out run keeps the
// last states and stamps the attempt. A task newly ready reopens the task lists (their `:maptasks` choices go).
export async function lookupMapStates($: EngineInterface, slug: string, root: string, tasks: MapTask[], force: boolean) {
  const run = memory.mapRun
  if (run.inFlight !== '') {
    if (force || slug !== run.inFlight) run.queued = slug
    return
  }
  // Claimed before any await, so a second call can't pass the check above before this one sets it.
  run.inFlight = slug
  try {
    const startedAt = await $.clock.now()
    const known = await getMapStates($)
    if (!force && known?.slug === slug && startedAt - known.triedAt < MAP_TTL_MS) return
    const ran = await $.process.run([`${$.plugin.root}/bin/quorum-map`, '--map', slug, 'tasks'], { cwd: root, env: { CLAUDE_PROJECT_DIR: root }, timeoutMs: 15_000 }).catch(() => null)
    const parsed = ran && ran.exitCode === 0 ? parseTaskStates(ran.stdout, tasks.map(t => t.n)) : null
    let isReadyChange = false
    await updateMapStates($, prev => {
      const next = nextStates(prev, slug, parsed, startedAt, tasks)
      isReadyChange = next.isReadyChange
      return next.value
    })
    if (isReadyChange) await updateSections($, all => Object.fromEntries(Object.entries(all).filter(([k]) => !k.endsWith(':maptasks'))))
  } finally {
    run.inFlight = ''
    const queued = run.queued
    run.queued = ''
    const shown = queued ? await getMap($).catch(() => null) : null
    if (shown && shown.slug === queued && run === memory.mapRun) void lookupMapStates($, queued, root, shown.tasks ?? [], true).catch(() => undefined)
  }
}
