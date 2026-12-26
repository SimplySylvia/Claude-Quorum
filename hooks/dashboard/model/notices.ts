// Every toast and notification's words. Each starts with the task's name, then says what happened or what the person
// is asked to do, in the words the badge uses. A stop reads `<slug> stopped: <why>`; anything else `<slug>: <words>`.

import type { EscalatedCause, RunStage } from '../../../types'
import { YOUR_MOVE } from './marks'
import { plural } from './plan-md.js'

// Why a task or its run stopped: a status, or how the run's last turn died. `blocks` and `timeouts` are the Stop hook's
// counts in a row, which an escalation names.
export type Stop = { reason: 'HALTED' | 'ESCALATED' | 'error' | 'refusal'; cause?: EscalatedCause; blocks?: number; timeouts?: number }

// A message for the task `slug`: `<slug>: <text>`, or the text alone with no task to name.
export function withSlug(slug: string, text: string): string {
  return slug ? `${slug}: ${text}` : text
}

// The notification of a run waiting on the person: the move at the status's gate, else that it waits. `isPlanReady`: the
// plan waits on approval (isApproveWait), so a question asked while it is still being written doesn't ask for that.
export function waitingText(slug: string, status: string, isPlanReady: boolean): string {
  if (isPlanReady) return withSlug(slug, YOUR_MOVE.plan)
  if (status === 'DRAFT-AWAITING-VISUAL-SIGNOFF') return withSlug(slug, YOUR_MOVE.mockup)
  return withSlug(slug, slug ? 'waiting for you' : 'the run is waiting for you')
}

// Why it stopped. An escalation names its count in a row, left out when none was recorded or no cause was (the limit it
// reached isn't known); a timeout or a kill names the option that fixes it.
function stopWords({ reason, cause = '', blocks = 0, timeouts = 0 }: Stop): string {
  if (reason === 'HALTED') return 'read the post-mortem'
  if (reason === 'error') return 'API error · /quorum:run continues it'
  if (reason === 'refusal') return 'Claude refused the last turn · /quorum:run continues it'
  const inRow = (n: number) => (n > 0 ? ` ${plural(n, 'time')} in a row` : '')
  if (cause === 'timeout') return `the checks timed out${inRow(timeouts)} · raise verify_timeout_s`
  if (cause === 'killed') return `the system ended the checks${inRow(timeouts)} · raise verify_timeout_s`
  return `the checks failed${cause === 'failed' ? inRow(blocks) : ''}`
}

// The notification of a run that stopped, and the toast for a task that stopped outside one.
export function stoppedText(slug: string, stop: Stop): string {
  return `${slug ? `${slug} stopped` : 'the run stopped'}: ${stopWords(stop)}`
}

// The toast, without the slug, for a second failure of the checks in a row, before the Stop hook's limit stops the task.
// The first is ordinary work, which the rail shows; null for it and for any other count.
export function failingToast(was: number, now: number): string | null {
  return was < 2 && now === 2 ? 'the checks failed twice in a row · if they keep failing, Quorum stops and asks you' : null
}

// A status in words, for where a run ended. One not listed is told as it is.
const STATUS_WORDS: Record<string, string> = {
  SPECCING: 'writing the spec',
  'DRAFT-AWAITING-VISUAL-SIGNOFF': YOUR_MOVE.mockup,
  PLANNING: 'planning',
  BUILDING: 'building',
  IN_REVIEW: 'in review',
  CONVERGED: 'review done',
  'BLIND-TEST': 'in the blind test',
  READY: 'ready to draft the PR',
  'AWAITING-HUMAN': 'ready for your review',
  MERGED: 'merged',
}

// The notification of a run's end, with where its task stopped (stoppedAt); `run ended` for a run with no task.
export function endedText(slug: string, where: string): string {
  return slug ? withSlug(slug, `run ended · ${STATUS_WORDS[where] ?? where}`) : 'run ended'
}

// The toast, without the slug, for a status a run goes on from: what finished and what the run does next, or what
// finished alone when `until` stops the run there; null for a status with no toast in a run.
export function runToast(status: string, risk: string, until: RunStage | ''): string | null {
  if (status === 'CONVERGED') {
    if (risk === 'LOW') return 'review done · final proof next'
    return until === 'review' ? 'review done' : 'review done · blind test next'
  }
  if (status === 'READY') return until === 'review' ? 'ready to draft the PR' : 'checks done · drafting the PR'
  if (status === 'AWAITING-HUMAN') return until === 'blind' ? 'ready for your review' : 'checks done · drafting the PR'
  return null
}

// The toast, without the slug, for a status reached outside a run; null for one with none. A stop has stoppedText.
export function statusToast(status: string): string | null {
  return ['CONVERGED', 'READY', 'AWAITING-HUMAN', 'MERGED'].includes(status) ? STATUS_WORDS[status] ?? null : null
}
