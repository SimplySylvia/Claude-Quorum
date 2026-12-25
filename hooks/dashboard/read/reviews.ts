// The standalone reviews (/quorum:review) on disk.

import type { EngineInterface } from 'claude-code'
import type { Review, RoundKept } from '../../../types'
import {
  countFindings, isReviewId, latestRun, parseFrontmatter, reviewer, roundReviewers, scalar, shortRange,
} from '../model/task'
import { roundKept, runEnds, trackFindings } from '../model/tree'
import { readFiles, readOr } from './files'

export const REVIEW_FILES = ['logic.md', 'architecture.md', 'patterns.md', 'docs.md', 'tests.md', 'a11y.md', 'security.md', 'votes.md', 'survivors.md']

// How many reviews the dashboard keeps: the live one and the history under it.
const REVIEWS_SHOWN = 6

// The newest standalone reviews (skills/review keeps each in .tasks/review-<id>/), by when state.md last changed.
// `session` is this session's id: a running review that records it is the live one. `sessionRoot` is one of the
// roots a finding's path is read against.
export async function reviewsSnapshot($: EngineInterface, root: string, session: string, sessionRoot: string): Promise<Review[]> {
  const tasks = `${root}/.tasks`
  const dirs = (await $.fs.list(tasks).catch(() => [])).filter(e => e.kind === 'dir' && isReviewId(e.name))
  const dated = await Promise.all(dirs.map(async e => ({
    id: e.name,
    mtimeMs: (await $.fs.stat(`${tasks}/${e.name}/state.md`).catch(() => null))?.mtimeMs ?? -1,
  })))
  const out: Review[] = []
  for (const { id, mtimeMs } of dated.filter(d => d.mtimeMs >= 0).sort((a, b) => b.mtimeMs - a.mtimeMs)) {
    if (out.length >= REVIEWS_SHOWN) break
    const text = (await readOr($, `${tasks}/${id}/state.md`)) ?? ''
    const fm = parseFrontmatter(text)
    if (scalar(fm, 'kind') !== 'review') continue
    const risk = scalar(fm, 'risk')
    const run = latestRun((await $.fs.list(`${tasks}/${id}`).catch(() => [])).filter(e => e.kind === 'dir').map(e => e.name))
    const files = run > 0 ? await readFiles($, `${tasks}/${id}/run-${run}`, REVIEW_FILES) : {}
    const survivors = files['survivors.md']
    // Each run's kept findings, with the end of the range it reviewed; the latest run's come from `files`. A
    // standalone review has no disputes.md.
    const ends = runEnds(text, run, scalar(fm, 'range'))
    const runs: RoundKept[] = []
    for (let n = 1; n < run; n++) {
      const kept = await readOr($, `${tasks}/${id}/run-${n}/survivors.md`)
      if (kept !== null) runs.push(roundKept(n, kept, '', ends[n] ?? null))
    }
    if (survivors !== undefined) runs.push(roundKept(run, survivors, '', ends[run] ?? null))
    out.push({
      id,
      status: scalar(fm, 'status'),
      risk,
      isOurs: session !== '' && scalar(fm, 'session') === session,
      changedAt: mtimeMs,
      range: shortRange(scalar(fm, 'range')),
      run,
      reviewers: roundReviewers('standalone', risk, files),
      voter: reviewer('voter', files['votes.md']),
      survivors: survivors === undefined ? null : countFindings(survivors),
      tree: trackFindings(runs, [sessionRoot, root, scalar(fm, 'worktree')], 'run'),
    })
  }
  return out
}
