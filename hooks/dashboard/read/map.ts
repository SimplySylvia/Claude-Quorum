// A map's folder, read into a MapView, and which map to show.

import type { EngineInterface } from 'claude-code'
import type { FileList, FindingsView, MapReview, MapTaskRun, MapTicket, MapView, Snapshot } from '../../../types'
import { isMapSlug, isSessionId, joinGists, parseMapMd, parseTasksMd, parseTicket } from '../model/map'
import {
  count, countFindings, countPlanSteps, isReviewId, latestRun, parseFileList, parseFrontmatter, prFromUrl, railMarks,
  reviewer, roundReviewers, scalar, stageFor,
} from '../model/task'
import { railFiles, readFiles, readOr } from './files'
import { roundHistory, roundOf, treeOf } from './rounds'

// The files a breakdown review round may hold: its reviewers' replies, the voter's, and what survived.
const BREAKDOWN_FILES = ['architecture.md', 'patterns.md', 'security.md', 'votes.md', 'survivors.md']

// A map, from `${root}/.tasks/map-<slug>/` as bin/quorum-map reads it: map.md, its tickets, tasks.md, the latest
// tasks-review/round-N/, and every task whose state.md names it with a map_task. Null for an invalid slug, a missing
// map.md, or a ticket file with no Status: line. `sessionRoot` is one of the roots a run's finding paths are read
// against, as a task's are.
export async function readMap($: EngineInterface, root: string, slug: string, sessionRoot: string, isSession: boolean): Promise<MapView | null> {
  if (!isMapSlug(slug)) return null
  const dir = `${root}/.tasks/map-${slug}`
  const mapMd = await readOr($, `${dir}/map.md`)
  if (mapMd === null) return null
  const { title, destination, decisions, outOfScope } = parseMapMd(mapMd)
  const names = (await $.fs.list(`${dir}/tickets`).catch(() => [])).map(e => e.name).filter(n => /^\d\d-.*\.md$/.test(n)).sort()
  const parsed: MapTicket[] = []
  for (const name of names) {
    const ticket = parseTicket(name, (await readOr($, `${dir}/tickets/${name}`)) ?? '')
    if (ticket === null) return null
    parsed.push(ticket)
  }
  const tasksMd = await readOr($, `${dir}/tasks.md`)
  const tasks = tasksMd === null ? null : parseTasksMd(tasksMd)

  // The breakdown's review: its reviewers as skills/map runs them (security when a task is HIGH).
  const round = latestRun((await $.fs.list(`${dir}/tasks-review`).catch(() => [])).filter(e => e.kind === 'dir').map(e => e.name), 'round')
  const files = round > 0 ? await readFiles($, `${dir}/tasks-review/round-${round}`, BREAKDOWN_FILES) : {}
  const risk = (tasks ?? []).some(t => t.tier === 'HIGH') ? 'HIGH' : 'MEDIUM'
  const review: MapReview = {
    round,
    exists: round > 0,
    reviewers: round > 0 ? roundReviewers('breakdown', risk, files) : [],
    voter: reviewer('voter', files['votes.md']),
    survivors: files['survivors.md'] === undefined ? null : countFindings(files['survivors.md']),
  }

  // The tasks started from the map: a folder, or a link to one in a task's worktree, as othersSnapshot reads them.
  const tasksDir = `${root}/.tasks`
  const runs: MapTaskRun[] = []
  for (const e of (await $.fs.list(tasksDir).catch(() => [])).filter(e => (e.kind === 'dir' || e.isLink) && !isReviewId(e.name))) {
    const text = await readOr($, `${tasksDir}/${e.name}/state.md`)
    if (text === null) continue
    const fm = parseFrontmatter(text)
    const n = count(fm, 'map_task')
    if (scalar(fm, 'map') !== slug || n <= 0) continue
    const at = `${tasksDir}/${e.name}`
    const history = await roundHistory($, `${at}/review`, count(fm, 'round'))
    const runFiles = parseFileList((await readOr($, `${at}/files.tsv`)) ?? '')
    // The run's own roots, as snapshot() builds a task's, so a path under its worktree reads repo-relative.
    const codeView = treeOf(history, [sessionRoot, root, scalar(fm, 'worktree')])
    const plan = (await readOr($, `${at}/plan.md`)) ?? ''
    runs.push({
      n,
      slug: e.name,
      status: scalar(fm, 'status'),
      risk: scalar(fm, 'risk'),
      stage: stageFor(fm),
      isFast: scalar(fm, 'fast') === 'true',
      pr: prFromUrl(e.name, scalar(fm, 'pr'))?.number ?? null,
      files: runFiles,
      rounds: history.map(roundOf),
      codeView,
      rereview: await rereviewOf($, at, runFiles, codeView),
      hasPlan: countPlanSteps(plan) > 0,
      // No HEAD: a row's own final proof can't be checked against one, so it never fails here (proof-final.md unread).
      marks: railMarks(fm, { plan, proofBuild: (await readOr($, `${at}/proof-build.md`)) ?? undefined, ...await railFiles($, at) }, ''),
    })
  }
  return { slug, title, destination, decisions, outOfScope, tickets: joinGists(parsed, decisions, outOfScope), tasks, review, runs, isSession }
}

// The files awaiting re-review in the task folder `dir`: a kept IMPORTANT on a file the list marks changed since the
// round sha is awaiting re-review only when the list was recorded after the round on show voted (`recorded` is in
// seconds, the mtime in milliseconds).
export async function rereviewOf($: EngineInterface, dir: string, files: FileList | null, codeView: FindingsView | null): Promise<string[]> {
  const votedAt = codeView ? (await $.fs.stat(`${dir}/review/round-${codeView.round}/survivors.md`).catch(() => null))?.mtimeMs ?? null : null
  return files && files.since !== '' && votedAt !== null && files.recorded * 1000 > votedAt
    ? files.files.filter(f => f.fix === true).map(f => f.path) : []
}

// The map to show: the one this session's map-session marker names, if it reads, else the task's, if it has one
// (both `map` and `map_task`) and it reads; null otherwise.
export async function mapToShow($: EngineInterface, root: string, session: string, sessionRoot: string, t: Snapshot | null): Promise<MapView | null> {
  if (isSessionId(session)) {
    const marker = ((await readOr($, `${root}/.tasks/.map-sessions/${session}`)) ?? '').split('\n')[0]?.trim() ?? ''
    const ours = isMapSlug(marker) ? await readMap($, root, marker, sessionRoot, true) : null
    if (ours) return ours
  }
  return t && t.mapSlug !== '' && t.mapTask > 0 ? readMap($, root, t.mapSlug, sessionRoot, false) : null
}
