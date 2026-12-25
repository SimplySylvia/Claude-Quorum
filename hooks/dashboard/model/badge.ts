// The band's task badge as a pure model: its words, long and short, and its colour from the status, the stage rail,
// the running Quorum agent and the skill record; the command its Next fills; and the allowlist every Next command
// passes, per source. The band and the Now card both draw from it, so they show the same words and the same Next.
// No `$` here, so tests can call it directly.

import type { RailMarks, RunStage, Stage } from '../../../types'
import { MARK, YOUR_MOVE } from './marks'
import { RUN_STAGES } from './run'
import type { RunView } from './run'
import { SLICE_AT, currentStage, hasEarlyBlind, isBuilt, stepInFlight } from './task'

// Where a Next command comes from: a `Next:` line in a file (research.md), the halted task's redesign, the
// dashboard's own command for the stage, or a stopped run's marker.
export type NextSource = 'file' | 'halted' | 'dashboard' | 'run'

// What the badge is decided by: the task's status, risk and fast flag, `blind_runs`, the rail's markers and the rail
// itself (railOf), the type of the running Quorum agent (without `quorum:`, null for none), and the skill record's
// state (null for none or an ended one).
export type BadgeFacts = {
  slug: string
  status: string
  risk: string
  isFast: boolean
  blindRuns: number
  marks: RailMarks
  rail: { stages: Stage[]; label: string; isFailing: boolean }
  agentType: string | null
  record: 'live' | 'paused' | null
}

// The badge: its words from 110 columns (`long`) and under (`short`), whose move it is (`tone`) and its colour, and
// the command its Next fills, with the source nextCommand checks it against (null for no Next).
export type Badge = {
  long: string
  short: string
  tone: 'running' | 'move' | 'ready' | 'stuck' | 'merged'
  color: 'claude' | 'warning' | 'error' | 'success'
  command: { source: NextSource; text: string } | null
}

const COLOR: Record<Badge['tone'], Badge['color']> = {
  running: MARK.working.color, move: MARK.yours.color, ready: MARK.yours.color, stuck: MARK.stopped.color, merged: MARK.done.color,
}

const make = (tone: Badge['tone'], long: string, short: string, command: Badge['command'] = null): Badge =>
  ({ long, short, tone, color: COLOR[tone], command })

const dashboard = (text: string): Badge['command'] => ({ source: 'dashboard', text })

// ` · round N` and ` rN`, left out while N is 0.
const rounded = (long: string, short: string, n: number): [string, string] => n > 0 ? [`${long} · round ${n}`, `${short} r${n}`] : [long, short]
// `blind test N` and `blind N`, the same.
const counted = (long: string, short: string, n: number): [string, string] => n > 0 ? [`${long} ${n}`, `${short} ${n}`] : [long, short]

// A plan waiting on approval: PLANNING with steps in plan.md and a plan round done.
export function isApproveWait(status: string, m: RailMarks): boolean {
  return status === 'PLANNING' && m.planSteps > 0 && m.planRounds >= 1
}

// The stage's verb while Quorum works on it with no agent, or an agent whose role isn't named below.
function stageVerb(f: BadgeFacts, stage: string): [string, string] | null {
  if (stage === 'Spec') return ['speccing', 'spec']
  if (stage === 'Plan') return ['planning', 'plan']
  if (stage === 'Build') return isBuilt(f.marks, f.isFast) ? ['simplifying', 'simplify'] : ['building', 'build']
  if (stage === 'Review' && f.status === 'BUILDING' && hasEarlyBlind(f.risk, f.isFast)) return ['early blind test', 'early blind']
  if (stage === 'Review') return rounded('reviewing', 'review', f.marks.round)
  if (stage === 'Blind test') return counted('blind test', 'blind', f.blindRuns)
  if (stage === 'PR') return ['drafting PR', 'PR']
  return null
}

// A running agent's word within the stage, by its role; null for a role not named here.
function roleWord(f: BadgeFacts, type: string): [string, string] | null {
  const { status, marks: m } = f
  const atPlanning = status === 'PLANNING'
  const planReview = rounded('plan review', 'plan', m.planRounds)
  switch (type) {
    case 'researcher':
    case 'source-verifier':
      return ['researching', 'research']
    case 'spec-reviewer':
      return ['spec review', 'spec rev']
    case 'planner':
      return ['planning', 'plan']
    case 'friction-triager':
      return ['triaging', 'triage']
    case 'pr-writer':
      return ['drafting PR', 'PR']
    case 'a11y-auditor':
    case 'security-reviewer':
      if (status === 'BLIND-TEST') return counted('blind test', 'blind', f.blindRuns)
      if (status === 'BUILDING') return ['early blind test', 'early blind']
      return atPlanning ? planReview : rounded('reviewing', 'review', m.round)
    case 'code-reviewer':
    case 'pattern-auditor':
    case 'docs-auditor':
      return atPlanning ? planReview : rounded('reviewing', 'review', m.round)
    case 'verifier-voter':
      return atPlanning ? planReview : rounded('voting', 'vote', m.round)
    case 'builder': {
      if (status === 'IN_REVIEW') return rounded('fixing', 'fix', m.round)
      // On a sliced plan, the step it builds, by the one rule the rail's label uses too.
      const step = m.planSteps >= SLICE_AT && !f.isFast ? stepInFlight(m.planSteps, m.built) : null
      return step === null ? ['building', 'build'] : [`building ${step}/${m.planSteps}`, `build ${step}/${m.planSteps}`]
    }
    case 'prover':
      return ['CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN'].includes(status) ? ['final proof', 'proof'] : ['proving', 'proof']
    case 'blind-user':
      return status === 'BUILDING' ? ['early blind test', 'early blind'] : counted('blind test', 'blind', f.blindRuns)
    default:
      return null
  }
}

// The ready word and command of a current stage whose mark is `next`.
function readyWord(f: BadgeFacts, stage: string): [string, string] | null {
  if (stage === 'Plan') return ['ready to plan', '/quorum:plan']
  if (stage === 'Build') return isBuilt(f.marks, f.isFast) ? ['ready to simplify', '/quorum:simplify-diff'] : ['ready to build', '/quorum:build']
  // The early blind test comes before the review loop on a MEDIUM or HIGH task (skills/run/SKILL.md).
  if (stage === 'Review' && f.status === 'BUILDING' && hasEarlyBlind(f.risk, f.isFast)) return ['ready for blind test', '/quorum:blind-test']
  if (stage === 'Review') return ['ready for review', '/quorum:review-loop']
  if (stage === 'Blind test') return ['ready for blind test', '/quorum:blind-test']
  if (stage === 'PR') return ['ready to draft PR', '/quorum:pr-draft']
  return null
}

// The badge: the first rule that fits, in order. The stage is the rail's current one (currentStage).
export function badgeFor(f: BadgeFacts): Badge {
  const { status, marks: m } = f
  // No status: in the accent colour as before, whatever stage the rail places it at.
  if (status === '') return make('running', 'no status', 'no status')
  // MERGED, and a task with no current stage: every stage done, as GitHub reports its PR merged before the sweep sets
  // MERGED (railFor).
  const current = currentStage(f.rail.stages)
  if (status === 'MERGED' || !current) return make('merged', 'merged', 'merged', dashboard('/quorum:retro'))
  const stage = current.name
  if (f.agentType !== null || f.record === 'live') {
    const word = (f.agentType !== null ? roleWord(f, f.agentType) : null) ?? stageVerb(f, stage)
    if (word) return make('running', ...word)
  }
  if (status === 'HALTED') {
    const n = stage === 'Plan' ? m.planRounds : stage === 'Review' ? m.round : 0
    return make('stuck', `halted · ${stage}${n > 0 ? ` round ${n}` : ''}`, 'halted', { source: 'halted', text: `/quorum:spec-and-eval --redesign ${f.slug}` })
  }
  if (status === 'ESCALATED') return make('stuck', `escalated · ${stage}`, 'escalated')
  if (f.rail.isFailing) return make('stuck', f.rail.label, 'failing')
  if (status === 'DRAFT-AWAITING-VISUAL-SIGNOFF') return make('move', YOUR_MOVE.mockup, 'sign off', dashboard('/quorum:plan'))
  // Before the paused record: a plan waiting on approval isn't `Plan · paused`.
  if (isApproveWait(status, m)) return make('move', YOUR_MOVE.plan, 'approve')
  if (f.record === 'paused') return make('move', `${stage} · paused`, 'paused')
  if (current.state === 'next') {
    const ready = readyWord(f, stage)
    if (ready) return make('ready', ready[0], 'ready', dashboard(ready[1]))
  }
  if (current.state === 'waiting') return make('move', 'review the PR', 'your review')
  return make('move', `${stage} · paused`, 'paused')
}

// A slug as the halted and file commands take it.
const SLUG = '[a-z0-9][a-z0-9.-]*'

// Each source's whole-line patterns. No `m` flag, so `$` is the end of the text and a second line never matches.
const ALLOWED: Record<NextSource, RegExp[]> = {
  file: [new RegExp(`^/quorum:map ${SLUG}$`), new RegExp(`^/quorum:spec-and-eval --from-research ${SLUG} \\d+$`)],
  halted: [new RegExp(`^/quorum:spec-and-eval --redesign ${SLUG}$`)],
  dashboard: [/^\/quorum:(?:plan|build|simplify-diff|review-loop|blind-test|pr-draft|retro)$/],
  run: [new RegExp(`^/quorum:run(?: --until (?:${RUN_STAGES.join('|')}))?$`)],
}

// The command a Next may fill from `source`: the trimmed text when it is a whole match of one of the source's
// patterns, else null. No pattern takes `--yes`, a `;` or a second line.
export function nextCommand(source: NextSource, text: string): string | null {
  const line = text.trim()
  return ALLOWED[source].some(re => re.test(line)) ? line : null
}

// The Next to draw, or null. Hidden while anything runs (`isHidden`) and while a run goes or waits. A stopped run
// on ESCALATED has none, on HALTED the badge's own, and stopped by the turn (error, refusal, aborted) on a ready
// badge `/quorum:run` with the marker's `--until`, never `--yes`; any other badge keeps its own command, or none.
export function nextOf(b: Badge, run: { view: RunView | null; until: RunStage | '' }, isHidden: boolean): string | null {
  if (isHidden) return null
  const view = run.view
  if (view && view.state !== 'stopped') return null
  if (view?.reason === 'ESCALATED') return null
  if (view && view.reason !== 'HALTED' && b.tone === 'ready') return nextCommand('run', `/quorum:run${run.until ? ` --until ${run.until}` : ''}`)
  return b.command ? nextCommand(b.command.source, b.command.text) : null
}
