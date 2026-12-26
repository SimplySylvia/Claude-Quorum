// A task's folder, read into what its own page shows beyond the Snapshot.

import type { EngineInterface } from 'claude-code'
import type { Snapshot, TaskPage } from '../../../types'
import { stepWork } from '../model/plan-pages'
import { taskPageOf } from '../model/task-page'
import { readOr } from './files'
import type { SnapshotExtras } from './snapshot'

// The newest first-time user's report: the last numbered one of `blind-N.md`, else of `early-N.md`, with its triage.
async function newestTry($: EngineInterface, dir: string): Promise<{ blind: string; triage: string; isEarly: boolean }> {
  const names = (await $.fs.list(`${dir}/blind`).catch(() => [])).map(e => e.name)
  const last = (re: RegExp) => Math.max(0, ...names.map(n => Number(re.exec(n)?.[1] ?? 0)))
  const [n, early] = [last(/^blind-(\d+)\.md$/), last(/^early-(\d+)\.md$/)]
  if (n === 0 && early === 0) return { blind: '', triage: '', isEarly: false }
  const [report, triage] = n > 0 ? [`blind-${n}.md`, `triage-${n}.md`] : [`early-${early}.md`, `early-triage-${early}.md`]
  return { blind: (await readOr($, `${dir}/blind/${report}`)) ?? '', triage: (await readOr($, `${dir}/blind/${triage}`)) ?? '', isEarly: n === 0 }
}

// `texts`: what the snapshot already read of the folder.
export async function readTaskPage($: EngineInterface, root: string, t: Snapshot, texts: SnapshotExtras['texts']): Promise<TaskPage> {
  const dir = `${root}/.tasks/${t.slug}`
  const text = async (name: string) => (await readOr($, `${dir}/${name}`)) ?? ''
  const voted = t.rounds.findLast(r => r.findings !== null)?.n ?? 0
  const drafts = await Promise.all(t.planReviewRounds.map(async r => ({ n: r.n, kept: await readOr($, `${dir}/plan-review/round-${r.n}/survivors.md`) })))
  return taskPageOf(t.slug, {
    request: await readOr($, `${dir}/request.md`),
    rd: texts.rd,
    plan: texts.plan,
    work: stepWork(texts.plan, t.steps),
    drafts,
    state: texts.state,
    record: await text('record.tsv'),
    notChecked: await text('not-checked.tsv'),
    look: await text('look.txt'),
    proofFinal: await text('proof-final.md'),
    votes: voted > 0 ? await text(`review/round-${voted}/votes.md`) : '',
    outOfScope: voted > 0 ? await text(`review/round-${voted}/out-of-scope.md`) : '',
    ...await newestTry($, dir),
    simplify: await readOr($, `${dir}/simplify.md`),
    failed: await text('failed-checks.txt'),
  })
}
