// A task's review rounds: the ones on disk, the one running now, and what the Now card says of it.

import type { EngineInterface } from 'claude-code'
import type { FindingsView, Now, Round, Snapshot, TreeFinding } from '../../../types'
import { countFindings, countRequirements, parseBlind, reviewer, roundReviewers, STAGES } from '../model/task'
import { awaitingFrom, roundKept, trackFindings } from '../model/tree'
import { readFiles } from './files'
import { REVIEW_FILES } from './reviews'

// One round of a plan or code review, as its files stand: what the voter kept, the candidates it voted on, and the
// findings it dropped on dispute (null while a file isn't written), and whether the round's folder exists yet.
type RoundFiles = { n: number; survivors: string | null; candidates: string | null; disputes: string | null; exists: boolean }

// Rounds 1..last under a review's folder. A counter ahead of the folders on disk reads as rounds with no files.
export async function roundHistory($: EngineInterface, dir: string, last: number): Promise<RoundFiles[]> {
  const out: RoundFiles[] = []
  for (let n = 1; n <= last; n++) {
    const at = `${dir}/round-${n}`
    const files = await readFiles($, at, ['survivors.md', 'candidates.md', 'disputes.md'])
    out.push({
      n,
      survivors: files['survivors.md'] ?? null,
      candidates: files['candidates.md'] ?? null,
      disputes: files['disputes.md'] ?? null,
      exists: (await $.fs.list(at).catch(() => [])).length > 0,
    })
  }
  return out
}

export const roundOf = (h: RoundFiles): Round => ({
  n: h.n,
  findings: h.survivors === null ? null : countFindings(h.survivors),
  candidates: h.candidates === null ? null : (({ important, nit, preExisting }) => important + nit + preExisting)(countFindings(h.candidates)),
})

// The findings tree for a task's review: the rounds with a survivors.md, the last of them on show.
export const treeOf = (history: RoundFiles[], roots: string[]): FindingsView | null =>
  trackFindings(history.flatMap(h => (h.survivors === null ? [] : [roundKept(h.n, h.survivors, h.disputes ?? '', null)])), roots, 'round')

// One plan or code review round: its reviewers' replies, the voter's, what survived, the findings tree over the
// review's rounds so far, and how many of each reply's IMPORTANT findings are now awaiting re-review (`rereview`,
// the paths the fix changed; `roots`, what a reply's paths are read against).
async function roundNow($: EngineInterface, dir: string, kind: 'plan' | 'review', round: number, of: number, risk: string, tree: FindingsView | null, rereview: string[], roots: string[]): Promise<Now> {
  const files = await readFiles($, `${dir}/round-${round}`, REVIEW_FILES)
  const survivors = files['survivors.md']
  const reviewers = roundReviewers(kind, risk, files)
  const rereviewBy: Record<string, number> = {}
  for (const r of reviewers) {
    const reply = files[`${r.role}.md`]
    const k = reply === undefined || rereview.length === 0 ? 0 : awaitingFrom(reply, tree, rereview, roots)
    if (k > 0) rereviewBy[r.role] = k
  }
  return {
    kind,
    round,
    of,
    reviewers,
    voter: reviewer('voter', files['votes.md']),
    survivors: survivors === undefined ? null : countFindings(survivors),
    tree,
    rereviewBy,
  }
}

// Each review's rounds, and the roots a finding's path is read against (the session's, the main working tree's,
// and the task's worktree's).
export type Histories = { code: RoundFiles[]; plan: RoundFiles[]; roots: string[] }

// What the current stage is doing, read from the files its skill saves. `follow` moves a plan round's findings to where
// they are in plan.md now.
export async function nowFor($: EngineInterface, dir: string, t: Pick<Snapshot, 'stage' | 'risk' | 'round' | 'maxRounds' | 'planRounds' | 'blindRuns' | 'codeView' | 'rereview'>, rd: string, h: Histories, follow: (findings: TreeFinding[]) => TreeFinding[]): Promise<Now> {
  const codeRound = () => roundNow($, `${dir}/review`, 'review', t.round, t.maxRounds, t.risk, t.codeView, t.rereview, h.roots)
  // Blind run `run`'s reports, as its files stand.
  const readBlind = async (run: number) => {
    const files = await readFiles($, `${dir}/blind`, [`blind-${run}.md`, `a11y-${run}.md`, `security-${run}.md`, `triage-${run}.md`])
    return parseBlind(run, { blind: files[`blind-${run}.md`], a11y: files[`a11y-${run}.md`], security: files[`security-${run}.md`], triage: files[`triage-${run}.md`] })
  }
  switch (STAGES[t.stage]) {
    case 'Spec': {
      const files = await readFiles($, `${dir}/spec-review`, ['feasibility.md', 'improver.md'])
      return {
        kind: 'spec',
        requirements: countRequirements(rd),
        reviewers: [reviewer('feasibility', files['feasibility.md']), reviewer('improver', files['improver.md'])],
      }
    }
    case 'Plan': {
      const tree = treeOf(h.plan, h.roots)
      // Only the round on show's: an earlier round's fixed finding read another text.
      const open = tree?.findings.filter(f => f.state === 'open') ?? []
      const moved = new Map(follow(open).map((f, i) => [open[i], f]))
      return roundNow($, `${dir}/plan-review`, 'plan', t.planRounds, 2, t.risk, tree && { ...tree, findings: tree.findings.map(f => moved.get(f) ?? f) }, [], h.roots)
    }
    case 'Build': return { kind: 'build' }
    case 'Review': return codeRound()
    case 'Blind test': {
      if (t.risk === 'LOW' || t.blindRuns === 0) return t.round > 0 ? codeRound() : { kind: 'done', blind: null }
      return { kind: 'blind', blind: await readBlind(t.blindRuns) }
    }
    // The PR handoff: the last blind run, when the task had one.
    default: return { kind: 'done', blind: t.risk !== 'LOW' && t.blindRuns >= 1 ? await readBlind(t.blindRuns) : null }
  }
}
