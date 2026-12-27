// The band's task badge as a pure model: its words, the rail's, and its colour from the status, the stage rail,
// the running Quorum agent and the skill record; the command its Next fills; and the allowlist every Next command
// passes, per source. The rail and the Now card both draw from it, so they show the same state and the same Next.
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
  maxRounds?: number
}

// The badge: the rail's words after the stage's name (`what`, as in `Build step 2 of 4`), whose move it is (`tone`) and
// its colour, and the command its Next fills, with the source nextCommand checks it against (null for no Next).
export type Badge = {
  what: string
  tone: 'running' | 'move' | 'ready' | 'stuck' | 'merged'
  color: 'claude' | 'warning' | 'error' | 'success'
  command: { source: NextSource; text: string } | null
}

const COLOR: Record<Badge['tone'], Badge['color']> = {
  running: MARK.working.color, move: MARK.yours.color, ready: MARK.yours.color, stuck: MARK.stopped.color, merged: MARK.done.color,
}

const make = (tone: Badge['tone'], what: string, command: Badge['command'] = null): Badge =>
  ({ what, tone, color: COLOR[tone], command })

const dashboard = (text: string): Badge['command'] => ({ source: 'dashboard', text })

// `round N of M`, with `then` after it; `first` while N is 0.
const rounded = (n: number, of: number, first: string, then = '') => (n > 0 ? `round ${n} of ${Math.max(n, of)}${then}` : first)
const blindRun = (n: number) => (n > 0 ? `run ${n}` : 'someone new is trying it')
// A plan has two review rounds at most (skills/plan/steps.md).
const PLAN_ROUNDS = 2

// A plan waiting on approval: PLANNING with steps in plan.md and a plan round done.
export function isApproveWait(status: string, m: RailMarks): boolean {
  return status === 'PLANNING' && m.planSteps > 0 && m.planRounds >= 1
}

// The stage's verb while Quorum works on it with no agent, or an agent whose role isn't named below.
function stageVerb(f: BadgeFacts, stage: string): string | null {
  if (stage === 'Spec') return 'writing the spec'
  if (stage === 'Plan') return 'writing the plan'
  if (stage === 'Build') return isBuilt(f.marks, f.isFast) ? 'simplifying it' : 'writing the code'
  if (stage === 'Review' && f.status === 'BUILDING' && hasEarlyBlind(f.risk, f.isFast)) return 'an early try'
  if (stage === 'Review') return rounded(f.marks.round, f.maxRounds ?? 0, 'getting started')
  if (stage === 'Blind test') return blindRun(f.blindRuns)
  if (stage === 'PR') return 'writing the PR'
  return null
}

// A running agent's word within the stage, by its role; null for a role not named here.
function roleWord(f: BadgeFacts, type: string): string | null {
  const { status, marks: m } = f
  const atPlanning = status === 'PLANNING'
  const planReview = rounded(m.planRounds, PLAN_ROUNDS, 'checking the plan')
  switch (type) {
    case 'researcher':
    case 'source-verifier':
      return 'researching'
    case 'spec-reviewer':
      return 'checking the spec'
    case 'planner':
      return 'writing the plan'
    case 'friction-triager':
      return 'sorting what it found'
    case 'pr-writer':
      return 'writing the PR'
    case 'a11y-auditor':
    case 'a11y-tester':
    case 'security-reviewer':
      if (status === 'BLIND-TEST') return blindRun(f.blindRuns)
      if (status === 'BUILDING') return 'an early try'
      return atPlanning ? planReview : rounded(m.round, f.maxRounds ?? 0, 'getting started')
    case 'code-reviewer':
    case 'pattern-auditor':
    case 'docs-auditor':
      return atPlanning ? planReview : rounded(m.round, f.maxRounds ?? 0, 'getting started')
    case 'verifier-voter':
      return atPlanning ? planReview : rounded(m.round, f.maxRounds ?? 0, 'voting', ', voting')
    case 'builder': {
      if (status === 'IN_REVIEW') return rounded(m.round, f.maxRounds ?? 0, 'fixing what it found', ', fixing')
      // On a sliced plan, the step it builds, by the one rule the rail's label uses too.
      const step = m.planSteps >= SLICE_AT && !f.isFast ? stepInFlight(m.planSteps, m.built) : null
      return step === null ? 'writing the code' : `step ${step} of ${m.planSteps}`
    }
    case 'prover':
      return 'proving it'
    case 'blind-user':
      return status === 'BUILDING' ? 'an early try' : blindRun(f.blindRuns)
    default:
      return null
  }
}

// The words and the command of a current stage whose mark is `next`.
function readyWord(f: BadgeFacts, stage: string): [string, string] | null {
  const START = 'ready to start'
  if (stage === 'Plan') return [START, '/quorum:plan']
  if (stage === 'Build') return isBuilt(f.marks, f.isFast) ? ['ready to simplify', '/quorum:simplify-diff'] : [START, '/quorum:build']
  // The early blind test comes before the review loop on a MEDIUM or HIGH task (skills/run/SKILL.md).
  if (stage === 'Review' && f.status === 'BUILDING' && hasEarlyBlind(f.risk, f.isFast)) return [START, '/quorum:blind-test']
  if (stage === 'Review') return [START, '/quorum:review-loop']
  if (stage === 'Blind test') return [START, '/quorum:blind-test']
  if (stage === 'PR') return ['ready to draft', '/quorum:pr-draft']
  return null
}

// The badge: the first rule that fits, in order. The stage is the rail's current one (currentStage).
export function badgeFor(f: BadgeFacts): Badge {
  const { status, marks: m } = f
  // No status: in the accent colour as before, whatever stage the rail places it at.
  if (status === '') return make('running', 'no status yet')
  // MERGED, and a task with no current stage: every stage done, as GitHub reports its PR merged before the sweep sets
  // MERGED (railFor).
  const current = currentStage(f.rail.stages)
  if (status === 'MERGED' || !current) return make('merged', 'merged', dashboard('/quorum:retro'))
  const stage = current.name
  if (f.agentType !== null || f.record === 'live') {
    const word = (f.agentType !== null ? roleWord(f, f.agentType) : null) ?? stageVerb(f, stage)
    if (word) return make('running', word)
  }
  if (status === 'HALTED') return make('stuck', 'stopped', { source: 'halted', text: `/quorum:spec-and-eval --redesign ${f.slug}` })
  if (status === 'ESCALATED') return make('stuck', 'stopped')
  if (f.rail.isFailing) return make('stuck', 'checks failing')
  if (status === 'DRAFT-AWAITING-VISUAL-SIGNOFF') return make('move', YOUR_MOVE.mockup, dashboard('/quorum:plan'))
  // Before the paused record: a plan waiting on approval isn't paused.
  if (isApproveWait(status, m)) return make('move', 'approve it')
  if (f.record === 'paused') return make('move', 'paused')
  if (current.state === 'next') {
    const ready = readyWord(f, stage)
    if (ready) return make('ready', ready[0], dashboard(ready[1]))
  }
  if (current.state === 'waiting') return make('move', 'review the PR')
  return make('move', 'paused')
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
