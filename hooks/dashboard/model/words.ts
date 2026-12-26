// The short lines the band and the panes share: progress, rounds, findings, the PR, what is next.

import type { Findings, Now, PullRequest, QuorumAgent, Review, Round, Snapshot, Stage } from '../../../types'
import { headsOf, secs, whereOf } from './agents'
import {
  currentStage, isPrStage, prDetail, prFromUrl, prNext, railOf, ROLE_LABEL, unmetNow, unmetWords, withRunning,
} from './task'
import { stageWord } from './rail'
import { markText, markWords } from './tree'

// The task's PR as GitHub last reported it, else as state.md records it.
export const prOf = (t: Snapshot, known: PullRequest | null) => (known?.slug === t.slug ? known : prFromUrl(t.slug, t.prUrl))

// What the stepper can't say: a requirement a current proof leaves unmet, the fast path, the mockup sign-off, the plan's
// rounds and approval, the blind-test runs, and a drafted PR before one is open. One line under the stepper.
export function stageDetails(t: Snapshot, known: PullRequest | null): string {
  const plan = [t.planRounds ? `${t.planRounds} plan review round${t.planRounds === 1 ? '' : 's'}` : '',
    t.planApproved ? `approved ${t.planApproved}` : ''].filter(Boolean).join(', ')
  const unmet = unmetNow(t)
  return [
    unmet.length > 0 ? unmetWords(unmet).details : '',
    t.isBug ? 'bug fix: proven when its reproduction passes and fails without the fix' : '',
    t.isFast ? 'fast path: no plan round, one reviewer' : '',
    t.signoff ? `mockup signed off ${t.signoff}` : '',
    plan,
    t.risk !== 'LOW' && t.blindRuns ? `blind test: ${t.blindRuns} run${t.blindRuns === 1 ? '' : 's'}` : '',
    isPrStage(t.status) && !(known && known.number > 0) ? prDetail(known, t.prDrafted) : '',
  ].filter(Boolean).join(' · ')
}

// A known PR's state in a word or two, for after its linked number: '' when GitHub couldn't be asked.
export const prState = (p: PullRequest) =>
  p.state === 'MERGED' ? 'merged' : p.state === 'CLOSED' ? 'closed without merging' : p.state === 'OPEN' ? (p.isDraft ? 'draft, open' : 'open') : ''

// Counts in the findings tree's marks (`✗1 n1 p1`), or `clean`.
export const findingsText = (f: Findings) => markText(f) || 'clean'

// A review round in the Review rounds summary: `r1 ✗1`, `r2 clean`, `r3 reviewing`; in words for a label.
export const roundText = (r: Round) => `r${r.n} ${r.findings === null ? 'reviewing' : r.findings.important > 0 ? `✗${r.findings.important}` : 'clean'}`
export const roundWords = (r: Round) => `round ${r.n}: ${r.findings === null ? (r.candidates === null ? 'reviewing' : 'voting')
  : markWords({ important: r.findings.important, nit: 0, preExisting: 0 })}`

// Each recorded agent's row head, by id: its role's label, the lens its prompt gives, and the stage and round its
// report path names (whereOf), with a repeated head told apart by its place among the repeats (headsOf).
export function agentHeads(crew: QuorumAgent[]): Map<string, string> {
  const heads = headsOf(crew.map(a => [ROLE_LABEL[a.role] ?? a.type, a.lens, whereOf(a.reportPath)].filter(Boolean).join(' · ')))
  return new Map(crew.map((a, i) => [a.id, heads[i] ?? a.type]))
}

// The roles of the recorded agents still running.
export const runningRoles = (crew: QuorumAgent[]) => crew.filter(a => a.endedAt === null).map(a => a.role)
// A plan or code round's Now, from round 1 on, with the conditional reviewers that run joined to its roster
// (withRunning); any other Now as it is.
export const nowWith = (now: Now, running: string[]): Now =>
  ((now.kind === 'plan' || now.kind === 'review') && now.round > 0 ? { ...now, reviewers: withRunning(now.kind, now.reviewers, running) } : now)
// A standalone review with the conditional reviewers that run joined to its roster, once its run has started.
export const reviewWith = (r: Review, running: string[]): Review => (r.run > 0 ? { ...r, reviewers: withRunning('standalone', r.reviewers, running) } : r)

// How many of the round's reviewers have replied, for the band and the pane.
export function reviewerProgress(now: Now): string {
  if (now.kind !== 'plan' && now.kind !== 'review' && now.kind !== 'spec') return ''
  const done = now.reviewers.filter(r => r.findings !== null).length
  return `reviewers ${done}/${now.reviewers.length}`
}

// The same count for the rail, '' until the round has begun: a reviewer has replied or is at work. Before that the spec or
// the plan is still being written, and `reviewers 0/4` would read as a round under way.
export function railProgress(now: Now, running: string[]): string {
  if (now.kind !== 'plan' && now.kind !== 'review' && now.kind !== 'spec') return ''
  return now.reviewers.some(r => r.findings !== null || running.includes(r.role)) ? reviewerProgress(now) : ''
}

// Where a standalone review is: its reviewers, then the voter, then (FIXING) the builder.
export function reviewProgress(r: Review): string {
  if (r.status === 'FIXING') return 'builder fixing'
  const done = r.reviewers.filter(x => x.findings !== null).length
  if (r.run > 0 && done === r.reviewers.length && r.voter.findings === null) return 'voter voting'
  return `reviewers ${done}/${r.reviewers.length}`
}

export function nowTitle(now: Now, maxRounds: number, isMerged = false): string {
  switch (now.kind) {
    case 'spec': return 'Spec review'
    case 'plan': return now.round === 0 ? 'Planning: the planner is writing plan.md' : `Plan review, round ${now.round} of ${now.of}`
    case 'review': return `Code review, round ${now.round} of ${Math.max(now.round, now.of || maxRounds)}`
    case 'build': return 'Build'
    case 'blind': return `Blind test, run ${now.blind.run}`
    case 'done': return isMerged ? 'Merged' : 'Look before it ships'
  }
}

// The stage rail with the current stage's label (railOf), and the PR stage done once GitHub says the PR merged, which
// leaves a current PR stage with no label. `isAgentRunning`: an entry in the agents atom has no end.
export function railFor(t: Snapshot, known: PullRequest | null, isAgentRunning: boolean): { stages: Stage[]; label: string; isFailing: boolean } {
  const r = railOf({ status: t.status, risk: t.risk, stage: t.stage, isFast: t.isFast, maxRounds: t.maxRounds, prDetail: prDetail(known, t.prDrafted), isAgentRunning, marks: t.marks })
  if (known?.state !== 'MERGED') return r
  const isCurrent = currentStage(r.stages)?.name === 'PR'
  return {
    stages: r.stages.map(s => (s.name === 'PR' ? { ...s, state: 'done' } : s)),
    label: isCurrent ? '' : r.label,
    isFailing: isCurrent ? false : r.isFailing,
  }
}

// A current stage's label with the stage's plain word (model/rail.ts stageWord) in place of its name.
export const stageLabel = (label: string, name: string) => (label === 'pr.md drafted' ? `${stageWord(name)} · drafted` : label.startsWith(name) ? stageWord(name) + label.slice(name.length) : label)

export const nextFor = (t: Snapshot, known: PullRequest | null) => (isPrStage(t.status) ? prNext(known, t.prDrafted, t.next) : t.next)

export const seconds = (a: QuorumAgent, now: number) => secs((a.endedAt ?? now) - a.startedAt)
