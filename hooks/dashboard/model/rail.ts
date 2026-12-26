// The rail above the prompt as a pure model. It always reads in one order: a mark that says whose move it is, the
// stage, what is happening, six dots, one fact and one button. The words are the badge's `what` (badge.ts), so the rail
// and the Now card follow the same rules; this file adds what the badge can't know: an open question, the clear offer,
// a run, a proof that went out of date. Then `fitRail` decides what gives way on a narrow row.
// No `$` here, so tests can call it directly.

import type { EscalatedCause, Stage } from '../../../types'
import type { Badge } from './badge'
import { MARK, YOUR_MOVE } from './marks'
import type { Mark } from './marks'
import { plural } from './plan-md.js'
import { BUTTON_FRAME } from './run'
import type { RunView } from './run'
import { GLYPH } from './task'
import { cellWidth, cutEnd } from './tree'
import type { TreePart } from './tree'

// What a press does: put a command in the prompt, bring the plan forward, or open or close the panels.
export type RailPress = { kind: 'fill'; command: string } | { kind: 'plan' } | { kind: 'open' } | { kind: 'hide' }
export type RailButton = { label: string; short: string; press: RailPress }
export type RailDot = { text: string; color: string }

// The rail as it reads at full width. `isProblem`: the fact is something wrong, drawn in red.
export type Rail = { mark: Mark; stage: string; what: string; dots: RailDot[]; fact: string; isProblem: boolean; button: RailButton }

// The stages in the rail's words. The files and the panels keep theirs until the panels are redrawn.
const STAGE_WORD: Record<string, string> = { 'Blind test': 'Try it', PR: 'Hand off' }
export const stageWord = (name: string) => STAGE_WORD[name] ?? name

// A run's next stop (nextStop) in the words the person is asked with when it gets there.
const STOP_WORD: Record<string, string> = {
  'plan approval': 'approve the plan',
  'mockup sign-off': 'sign off the mockup',
  'end of blind test': 'end of Try it',
  'PR drafted': 'the PR is drafted',
  'PR drafted, then your review': 'your review',
}
export const stopWord = (stop: string) => STOP_WORD[stop] ?? stop

// Each command the button can fill, as the thing it does.
const FILLS: [RegExp, string, string][] = [
  [/^\/quorum:plan$/, 'Start the plan', 'Plan'],
  [/^\/quorum:build$/, 'Start the build', 'Build'],
  [/^\/quorum:simplify-diff$/, 'Simplify it', 'Simplify'],
  [/^\/quorum:review-loop$/, 'Start review', 'Start'],
  [/^\/quorum:blind-test$/, 'Try it', 'Try it'],
  [/^\/quorum:pr-draft$/, 'Draft the PR', 'Draft'],
  [/^\/quorum:retro$/, 'Look back', 'Look back'],
  [/^\/quorum:run\b/, 'Continue', 'Continue'],
  [/^\/quorum:spec-and-eval --redesign /, 'Redesign it', 'Redesign'],
]

// The one button: the command that moves the task on when there is one, the plan while it waits on approval, else the
// panels, opened or hidden.
export function railButton(command: string | null, isPlanWaiting: boolean, isPanelUp: boolean): RailButton {
  if (command !== null) {
    const [, label, short] = FILLS.find(([re]) => re.test(command)) ?? [null, 'Continue', 'Continue']
    return { label, short, press: { kind: 'fill', command } }
  }
  if (isPlanWaiting) return { label: 'Read the plan', short: 'Read', press: { kind: 'plan' } }
  return isPanelUp ? { label: 'Hide panel', short: 'Hide', press: { kind: 'hide' } } : { label: 'Open Quorum', short: 'Open', press: { kind: 'open' } }
}

export type RailFacts = {
  badge: Badge
  stages: Stage[]
  status: string
  isPlanWaiting: boolean     // the plan waits on approval (isApproveWait)
  isAsking: boolean          // a question of the main session is open
  isOffer: boolean           // the clear offer is on show
  isClearing: boolean        // its /clear is in the prompt, waiting for Enter
  view: RunView | null       // a /quorum:run, null outside one
  command: string | null     // the command that moves the task on (nextOf), null while anything runs
  isPanelUp: boolean
  problems: string[]         // problemsOf
  isProofStale: boolean
  progress: string           // the round's reviewers (railProgress), '' for none
  checks: { passed: number; total: number } | null   // null with no proof at HEAD
  files: number
  steps: { total: number; built: number }
  stop: { cause: EscalatedCause; blocks: number; timeouts: number }
  pr: number                 // the merged PR's number, 0 for none known
}

// Where a proof that went out of date is worth saying: once the build is over, with nothing running. Before that the
// code is meant to move past it.
const PROOF_MATTERS = ['CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN']

const checksText = (c: RailFacts['checks']) => (c && c.total > 0 ? `${c.passed} of ${c.total} checks pass` : '')
const join = (...parts: string[]) => parts.filter(Boolean).join(', ')

// Why an escalated task stopped, with the Stop hook's count when it recorded one.
function escalatedWhat({ cause, blocks, timeouts }: RailFacts['stop']): string {
  const inRow = (n: number) => (n > 0 ? ` ${plural(n, 'time')}` : '')
  if (cause === 'timeout') return `checks timed out${inRow(timeouts)}`
  if (cause === 'killed') return 'checks were cut off'
  return `checks failed${cause === 'failed' ? inRow(blocks) : ''}`
}

const DIED: Record<string, string> = { error: 'API error', refusal: 'Claude refused the last turn', aborted: 'You interrupted it' }

// The mark, the words and the fact: the first rule that fits.
function reading(f: RailFacts): { mark: Mark; what: string; fact: string; isProblem: boolean } {
  const { badge, view } = f
  const say = (mark: Mark, what: string, fact: string, isProblem = false) => ({ mark, what, fact, isProblem })
  const problem = f.problems.join(' · ')
  // Two gates name what is asked; any other question only says that it waits.
  const gate = f.isPlanWaiting ? 'approve it' : f.status === 'DRAFT-AWAITING-VISUAL-SIGNOFF' ? YOUR_MOVE.mockup : ''
  if (badge.tone === 'merged') return say('done', f.pr > 0 ? `PR #${f.pr} merged` : 'merged', checksText(f.checks))
  if (f.status === 'ESCALATED') return say('stopped', escalatedWhat(f.stop), f.steps.total > 0 ? `${f.steps.built} of ${plural(f.steps.total, 'step')} built` : '')
  if (f.status === 'HALTED') return say('stopped', 'stopped', 'Read the post-mortem')
  // An interrupt was the person's own, so nothing is broken.
  if (view?.state === 'stopped' && view.reason) return say(view.reason === 'aborted' ? 'yours' : 'stopped', 'stopped', DIED[view.reason] ?? '')
  if (badge.tone === 'stuck') return say('stopped', badge.what, problem, true)
  if (f.isAsking) return say('yours', gate !== '' ? gate : 'answer below', problem, true)
  if (f.isOffer) return say('yours', f.isClearing ? 'press Enter' : 'start fresh?', 'Everything is saved')
  if (view?.state === 'waiting') return say('yours', gate !== '' ? gate : 'your answer', problem, true)
  // A going run starts the next stage itself, so what reads as ready or paused between two turns isn't the person's.
  const going = view && badge.tone !== 'running' ? 'carrying on' : badge.what
  if (problem) return say(badge.tone === 'running' || view ? 'working' : 'yours', going, problem, true)
  if (view) return say('working', going, view.stop ? `Next stop: ${stopWord(view.stop.long)}` : f.progress)
  if (badge.tone === 'running') return say('working', badge.what, f.progress || checksText(f.checks))
  if (f.isProofStale && PROOF_MATTERS.includes(f.status)) return say('yours', 'checks out of date', 'The code changed after the last check')
  if (f.isPlanWaiting) return say('yours', badge.what, join(plural(f.steps.total, 'step'), f.files > 0 ? plural(f.files, 'file') : ''))
  return say('yours', badge.what, f.progress || join(checksText(f.checks), f.files > 0 ? plural(f.files, 'file') : ''))
}

// The rail for a task. The current stage's dot is the rail's own mark, so the two never disagree.
export function taskRail(f: RailFacts): Rail {
  const read = reading(f)
  const isCurrent = (s: Stage) => s.state === 'active' || s.state === 'next' || s.state === 'waiting' || s.state === 'stuck'
  const current = f.stages.find(isCurrent)
  return {
    ...read,
    stage: stageWord(current?.name ?? (read.mark === 'done' ? 'PR' : '')),
    dots: f.stages.map(s => (isCurrent(s) ? { text: MARK[read.mark].glyph, color: MARK[read.mark].color } : { text: GLYPH[s.state][0], color: GLYPH[s.state][1] })),
    // At the mockup's sign-off `/quorum:plan` goes on with a plan already under way.
    button: f.command === '/quorum:plan' && f.status === 'DRAFT-AWAITING-VISUAL-SIGNOFF' ? { label: 'Continue', short: 'Continue', press: { kind: 'fill', command: f.command } }
      : railButton(f.command, f.isPlanWaiting && read.mark === 'yours', f.isPanelUp),
  }
}

// The rail for a map session: whose move the map waits on, its phase with the count, and a dot per phase.
export function mapRail(slug: string, isWaiting: boolean, phases: TreePart[][], current: number, isPanelUp: boolean): Rail {
  return {
    mark: isWaiting ? 'yours' : 'working', stage: 'Map', what: (phases[current]?.[1]?.text ?? '').trim(),
    dots: phases.map(p => ({ text: p[0]?.text ?? '', color: p[0]?.color ?? 'inactive' })), fact: slug, isProblem: false, button: railButton(null, false, isPanelUp),
  }
}

// The rail for a `/quorum:review` with no task on show: how far it got, and what it reviews. It has no stages.
export function reviewRail(id: string, risk: string, progress: string, isPanelUp: boolean): Rail {
  return { mark: 'working', stage: 'Review', what: progress, dots: [], fact: `${id} · ${risk}`, isProblem: false, button: railButton(null, false, isPanelUp) }
}

// What fits in `columns`: the row is `<mark> <stage> <what>`, the dots, the fact and the button, 2 columns between
// them, the button's label with its frame. Too wide, the fact is cut, then goes (under 12 columns it says nothing);
// then the button takes its short word, the dots go, and last what is happening is cut. The mark, the stage and the
// button always stay.
export function fitRail(columns: number, r: Rail): { what: string; hasDots: boolean; fact: string; label: string } {
  const fit = { what: r.what, hasDots: r.dots.length > 0, fact: r.fact, label: r.button.label }
  const width = () => [
    cellWidth([MARK[r.mark].glyph, r.stage, fit.what].filter(Boolean).join(' ')),
    fit.hasDots ? r.dots.reduce((n, d) => n + cellWidth(d.text), 0) : 0,
    cellWidth(fit.fact),
    cellWidth(fit.label) + BUTTON_FRAME,
  ].filter(n => n > 0).reduce((n, w) => n + w + 2, -2)
  const over = () => width() - columns
  if (over() > 0 && fit.fact) {
    const left = cellWidth(fit.fact) - over()
    fit.fact = left >= 12 ? cutEnd(fit.fact, left) : ''
  }
  if (over() > 0) fit.label = r.button.short
  if (over() > 0) fit.hasDots = false
  if (over() > 0) fit.what = cutEnd(fit.what, Math.max(1, cellWidth(fit.what) - over()))
  return fit
}
