// A task's review, read into what the Review panel shows beyond the Snapshot: each round's reports, the proof's
// evidence, and the first-time user's steps.

import type { EngineInterface } from 'claude-code'
import type { ReviewFacts, ReviewReport, Snapshot } from '../../../types'
import { parseEvidence, parseHuman, parseSteps, reviewReport } from '../model/review-page'
import { memory } from '../state/memory'
import { readFiles, readOr } from './files'
import { REVIEW_FILES } from './reviews'

const READERS = REVIEW_FILES.filter(f => f !== 'votes.md' && f !== 'survivors.md')

// Round `n`'s report. One before the current round doesn't change any more, so it is read once and kept in memory.
async function roundReport($: EngineInterface, dir: string, n: number, isOver: boolean, roots: string[]): Promise<ReviewReport> {
  const at = `${dir}/review/round-${n}`
  const known = memory.reviewReports[at]
  if (isOver && known) return known
  const files = await readFiles($, at, [...REVIEW_FILES, 'out-of-scope.md'])
  const report = reviewReport({
    n, survivors: files['survivors.md'] ?? null, votes: files['votes.md'] ?? '', outOfScope: files['out-of-scope.md'] ?? '',
    replies: Object.fromEntries(READERS.flatMap(f => (files[f] === undefined ? [] : [[f.replace(/\.md$/, ''), files[f]]]))),
  }, roots)
  if (isOver && report.kept !== null) memory.reviewReports[at] = report
  return report
}

export async function readReviewFacts($: EngineInterface, root: string, t: Snapshot): Promise<ReviewFacts> {
  const dir = `${root}/.tasks/${t.slug}`
  if (t.round <= 1) memory.reviewReports = {}
  const rounds: ReviewReport[] = []
  for (const r of t.rounds) rounds.push(await roundReport($, dir, r.n, r.n < t.round, t.roots))
  const names = (await $.fs.list(`${dir}/blind`).catch(() => [])).map(e => e.name)
  const newest = async (re: RegExp) => {
    const n = Math.max(0, ...names.map(x => Number(re.exec(x)?.[1] ?? 0)))
    const name = names.find(x => Number(re.exec(x)?.[1] ?? 0) === n && n > 0)
    return name === undefined ? null : await readOr($, `${dir}/blind/${name}`)
  }
  const blind = (await newest(/^blind-(\d+)\.md$/)) ?? (await newest(/^early-(\d+)\.md$/))
  const a11y = await newest(/^a11y-(\d+)\.md$/)
  const readA11y = [...rounds].reverse().find(r => r.readers.includes('a11y'))
  const a11yRound = a11y === null && readA11y ? await readOr($, `${dir}/review/round-${readA11y.n}/a11y.md`) : null
  return {
    slug: t.slug,
    rounds,
    evidence: t.proof ? parseEvidence((await readOr($, `${dir}/${t.proof.file}`)) ?? '') : {},
    steps: parseSteps(blind ?? ''),
    human: parseHuman(a11y ?? a11yRound ?? ''),
    hasTried: blind !== null,
    hasA11y: a11y !== null || readA11y !== undefined,
    hasSecurity: names.some(x => /^security-\d+\.md$/.test(x)) || rounds.some(r => r.readers.includes('security')),
  }
}
