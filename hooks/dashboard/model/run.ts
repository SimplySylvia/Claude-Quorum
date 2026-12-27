// A /quorum:run's pure model: read the session's marker as bin/quorum-run enter writes it (the start time, then
// `until STAGE`, `step` and `yes` for the run's own flags), say where the run stops next from the task's status and risk
// and those flags, and name the gate open now from the status alone; then the run's state (going, waiting on the
// person, or stopped), and the Run card's rows.
// The words of its notifications and toasts are in notices.ts.
// No `$` here, so tests can call it directly.

import type { EscalatedCause, RunMarker, RunStage } from '../../../types'

export { stripControls } from './plan-md.js'

// The stages `--until` takes, in the run's order: a stage's index is its place in the run.
export const RUN_STAGES: RunStage[] = ['spec', 'plan', 'build', 'review', 'blind', 'pr']

// The run stage each status sits at. Not task.ts's STAGE_OF: a run's mockup sign-off belongs to the plan's stops.
const RUN_STAGE_OF: Record<string, RunStage> = {
  SPECCING: 'spec',
  'DRAFT-AWAITING-VISUAL-SIGNOFF': 'plan',
  PLANNING: 'plan',
  BUILDING: 'build',
  IN_REVIEW: 'review',
  CONVERGED: 'blind',
  'BLIND-TEST': 'blind',
  READY: 'pr',
  'AWAITING-HUMAN': 'pr',
}

// The stops `--until build`, `review` and `blind` name.
const END_OF: Partial<Record<RunStage, string>> = { build: 'end of build', review: 'end of review', blind: 'end of blind test' }

// The marker's text: `since` is the HH:MM of a line 1 that reads `YYYY-MM-DD HH:MM`, `until` the stage of the first
// `until <stage>` line that names one, `isYes` whether a line reads `yes`, `isStep` set
// when one reads `step`: the run asks every question. Every other line is ignored, so nothing
// of the file is kept but a time, a stage of RUN_STAGES and a flag. `escalated`, which `quorum-run escalated` adds
// for hooks/run-guard.sh, is such a line: the run reads the same with it.
export function parseRunMarker(text: string): RunMarker {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''))
  const since = /^\d{4}-\d{2}-\d{2} (\d{2}:\d{2})$/.exec(lines[0] ?? '')?.[1] ?? ''
  let until: RunStage | '' = ''
  let isYes = false
  let isStep = false
  for (const l of lines) {
    const stage = RUN_STAGES.find((s) => l === `until ${s}`)
    if (stage && !until) until = stage
    if (l === 'yes') isYes = true
    if (l === 'step') isStep = true
  }
  return { since, until, isYes, ...(isStep ? { isStep } : {}) }
}

// Where the run stops next, in its long words and the words for a narrow band; null for a status no run goes on
// from (HALTED, ESCALATED, any other). At SPECCING the spec is still being written: the run stops at its end under
// `--until spec`, else where it stops once the spec ends, at BUILDING on the fast path (it has no plan), else at
// PLANNING. `isYes`: a LOW or MEDIUM plan is taken without asking, as --yes and a run that keeps going do.
export function nextStop(status: string, risk: string, until: RunStage | '', isYes: boolean, isFast = false): { long: string; short: string } | null {
  const at = RUN_STAGE_OF[status]
  if (!at) return null
  const same = (word: string) => ({ long: word, short: word })
  if (status === 'SPECCING') return until === 'spec' ? same('end of spec') : nextStop(isFast ? 'BUILDING' : 'PLANNING', risk, until, isYes)
  if (status === 'DRAFT-AWAITING-VISUAL-SIGNOFF') return same(until === 'spec' ? 'end of spec' : 'mockup sign-off')
  if (status === 'PLANNING') {
    if (until === 'spec') return same('end of spec')
    if (!isYes || risk === 'HIGH') return same('plan approval')
    if (until === 'plan') return same('end of plan')
  }
  // A LOW task has no blind test, and a stage behind the status's is one the run has left.
  const end = until === 'blind' && risk === 'LOW' ? undefined : END_OF[until || 'pr']
  if (end && RUN_STAGES.indexOf(until || 'pr') >= RUN_STAGES.indexOf(at)) return same(end)
  return risk === 'LOW' ? same('PR drafted') : { long: 'PR drafted, then your review', short: 'your review' }
}

// The gate a run waiting on the user has open, from the status alone; '' for a status with no gate to name.
export function gateNow(status: string): string {
  if (status === 'DRAFT-AWAITING-VISUAL-SIGNOFF') return 'mockup sign-off'
  return status === 'PLANNING' ? 'plan approval' : ''
}

// What the main session's turn tells of a run, kept in memory by register.tsx: how many of its questions are open,
// how its last turn ended (null while one runs), and whether the wait after an `answer` end has begun (it begins at
// a re-read that finds no Quorum agent running: a turn that ended with its agents at work is a run going on).
// `isRunning`: a main turn runs, from its `turn.start` to its `turn.complete` (unset after a session start), in or
// out of a run; the Now card hides Next while it does. `approvals`: how many of the open questions are the plan
// skill's approval call (unset reads as 0); a Quorum tab close leaves the Plan tab up while one is open at PLANNING.
export type RunTurn = { asking: number; ended: 'answer' | 'error' | 'refusal' | 'aborted' | null; isIdle: boolean; isRunning?: boolean; approvals?: number }

// A run as the band and the pane show it: its state, why it stopped (null unless stopped), where it stops next
// (nextStop) and the gate open now (gateNow); on an escalation, the cause the Stop hook recorded.
export type RunView = {
  state: 'going' | 'waiting' | 'stopped'
  reason: 'ESCALATED' | 'HALTED' | 'error' | 'refusal' | 'aborted' | null
  stop: { long: string; short: string } | null
  gate: string
  cause?: EscalatedCause
}

// The run's state. Stopped wins over waiting, and a status reason over a turn reason. `isFast` is the task's fast
// flag, for nextStop; `cause` its escalated_cause, kept only on ESCALATED.
export function runView(marker: RunMarker, status: string, risk: string, turn: RunTurn, isFast = false, cause: EscalatedCause = ''): RunView {
  const rest = { stop: nextStop(status, risk, marker.until, marker.isYes || !marker.isStep, isFast), gate: gateNow(status) }
  if (status === 'ESCALATED') return { state: 'stopped', reason: status, cause, ...rest }
  if (status === 'HALTED') return { state: 'stopped', reason: status, ...rest }
  if (turn.ended === 'error' || turn.ended === 'refusal' || turn.ended === 'aborted') return { state: 'stopped', reason: turn.ended, ...rest }
  return { state: turn.asking > 0 || turn.isIdle ? 'waiting' : 'going', reason: null, ...rest }
}

// Why a run stopped, in the Run card's words. HALTED and ESCALATED have rows of their own: /quorum:run doesn't
// continue a halted task, and stops again on an escalated one until its checks pass.
const WHY = { error: 'API error', refusal: 'refused', aborted: 'interrupted' }

// Why a run stopped and what continues it: the Run card's last row. An
// escalation's row names its cause: a timeout or a kill is fixed by raising verify_timeout_s, a failure (or no cause
// recorded) by finding why the checks fail.
export function stopRow(reason: NonNullable<RunView['reason']>, cause: EscalatedCause = ''): string {
  if (reason === 'HALTED') return 'HALTED · see the post-mortem'
  if (reason === 'ESCALATED') {
    if (cause === 'timeout') return 'ESCALATED · checks timed out: raise verify_timeout_s, then /quorum:run'
    if (cause === 'killed') return 'ESCALATED · the system ended the checks: raise verify_timeout_s, then /quorum:run'
    return 'ESCALATED · find why the checks fail, then /quorum:run'
  }
  return `${WHY[reason]} · /quorum:run continues it`
}

// Where a run stopped, for its end's announcement: `PR drafted` once the task's pr.md holds text that isn't blank; for a
// BUILDING task whose build hasn't started (its state.md has no base_sha) `plan approved`, or `spec written` on the
// fast path, which has no plan; else the status.
export function stoppedAt(status: string, isPrDrafted: boolean, hasBase: boolean, isFast: boolean): string {
  if (isPrDrafted) return 'PR drafted'
  if (status !== 'BUILDING' || hasBase) return status
  return isFast ? 'spec written' : 'plan approved'
}

// The run's own flags as the marker recorded them, `--until <stage>`, `--step`, then `--yes`, for the Run card.
const runFlags = (marker: RunMarker) => [marker.until ? `--until ${marker.until}` : '', marker.isStep ? '--step' : '', marker.isYes ? '--yes' : ''].filter(Boolean)

// The Run card's rows: `Run · autopilot` or `Run · stopped` with the start time when the marker has one (`since`
// it, or `started` at it for a stopped run, where `since` would read as when the run stopped), how the
// run was started (only the flags given), and what the state says: where the run stops next, what it waits on, or
// why it stopped and what continues it. A going run with no next stop has two rows.
export function runCardRows(marker: RunMarker, view: RunView): string[] {
  const isStopped = view.state === 'stopped'
  const head = `Run · ${isStopped ? 'stopped' : 'autopilot'}${marker.since ? ` · ${isStopped ? 'started' : 'since'} ${marker.since}` : ''}`
  const flags = runFlags(marker)
  const started = flags.length > 0 ? `started with ${flags.join(' ')}` : 'stops only where you must decide'
  const last = view.reason ? stopRow(view.reason, view.cause)
    : view.state === 'waiting' ? (view.gate ? `waiting for you: ${view.gate}` : 'waiting for you')
      : view.stop ? `next stop: ${view.stop.long}` : ''
  return [head, started, ...(last ? [last] : [])]
}

// The columns the terminal draws around a Button's label: `[ Dashboard ]`, a bracket and a space on each side, as
// seen in a Claude Code 2.1.330 session.
export const BUTTON_FRAME = 4
