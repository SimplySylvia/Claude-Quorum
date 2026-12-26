import type { Snapshot } from '../../../types'
import type { OfferPart, OfferRow } from './clear-offer'
import { whereWords } from './ready'
import { cellWidth, cutEnd, wrap } from './tree'

// The card of a run that stopped: why, what is safe, what is still to do, and the one thing to do next. A run prints it
// as Markdown (`quorum-say stop`, libexec/stop-card.sh), and parseResumeCard reads that back. A run that ended with no
// chance to print one (Claude's error, or the Stop hook's escalation) gets its card from the task: stopFrom. Change the
// words only together with that script and tests/dashboard/fixtures/resume-card.ts. No `$` here, so tests can call it.
export type StopTone = 'error' | 'warning' | null
export type ResumeCard = {
  slug: string; where: string; title: string; tone: StopTone; why: string; safe: string; owed: string; undo: string; ways: string[]
  // The button's words, what it puts in the prompt, and the command that comes after it ('' when it is the last step).
  label: string; command: string; after: string
}

// The script's titles. Red is only for something broken, amber for a choice that is the person's; a stop they asked for
// or a pause has no colour. A title not listed isn't a stop card.
const TONES: [RegExp, StopTone][] = [
  [/^Stopped: the checks (failed (once|\d+ times)|took too long|were cut off)$/, 'error'],
  [/^The main branch fails after the merge$/, 'error'],
  [/^(Stopped for a rethink|Can't start yet|Not merged|Waiting for your answer)$/, 'warning'],
  [/^(Stopped where you asked|You stopped the run|Paused after 12 stages|Interrupted by an error)$/, null],
]

// What a card may put in the prompt for its own task: nothing else becomes a button.
const COMMANDS = (slug: string) => ({
  run: `/quorum:run ${slug}`, redesign: `/quorum:spec-and-eval --redesign ${slug}`, setUp: '/quorum:init-pipeline',
  failed: `Find out why the checks of ${slug} fail, and fix the cause`,
  timeout: `Raise Quorum's time limit for the checks (verify_timeout_s), then run the checks of ${slug} again`,
  killed: `Run the checks of ${slug} again`,
})

const TITLE = /^\*\*([^*]+)\*\*$/
const SUB = /^([a-z0-9][a-z0-9.-]*)(?: · (.+))?$/
const FIELD = /^- \*\*([^*]+):\*\*(?: (.*))?$/
const STEP = /^`([^`]+)`(?:, then `([^`]+)`)?$/
type FactKey = 'why' | 'safe' | 'owed' | 'undo'
const LABELS: Record<string, FactKey> = { Why: 'why', Safe: 'safe', 'Still to do': 'owed', 'Undo the merge': 'undo' }

// The last stop card in `text`, or null. Text may follow it: a run where no question tool is offered prints its numbered
// question after the card. A card inside a code fence is an example, not a stop.
export function parseResumeCard(text: string): ResumeCard | null {
  let card: ResumeCard | null = null
  let open: ResumeCard | null = null
  let last: FactKey | 'ways' | null = null
  let isFenced = false
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    if (/^\s*```/.test(line)) {
      isFenced = !isFenced
      open = null
      continue
    }
    if (isFenced || line === '') continue
    const title = TITLE.exec(line)?.[1] ?? ''
    const tone = TONES.find(([pattern]) => pattern.test(title))
    if (tone) {
      open = { slug: '', where: '', title, tone: tone[1], why: '', safe: '', owed: '', undo: '', ways: [], label: '', command: '', after: '' }
      last = null
      continue
    }
    if (open === null) continue
    if (open.slug === '') {
      const sub = SUB.exec(line)
      if (sub) Object.assign(open, { slug: sub[1] ?? '', where: sub[2] ?? '' })
      else open = null
      continue
    }
    const [, label = '', value = ''] = FIELD.exec(line) ?? []
    const step = STEP.exec(value)
    const key = LABELS[label]
    if (key !== undefined) {
      open[key] = value.trim()
      last = key
    } else if (label === 'Ways on') last = 'ways'
    else if (label !== '' && step) {
      const [, command = '', after = ''] = step
      const known = Object.values(COMMANDS(open.slug))
      if (known.includes(command) && (after === '' || known.includes(after))) card = { ...open, label, command, after }
      open = null
    } else if (last === 'ways' && /^\s+- \S/.test(line)) open.ways.push(line.trim().slice(2))
    else if (last !== null && last !== 'ways' && /^\s+\S/.test(line)) open[last] += ` ${line.trim()}`
    else open = null
  }
  return card
}

// Why a run ended with no card of its own: Claude's service gave an error, Claude refused the turn, or the Stop hook
// stopped the task as the turn ended.
export type SilentStop = 'error' | 'refusal' | 'escalated'
type Task = Parameters<typeof whereWords>[0] & Pick<Snapshot, 'slug' | 'branch' | 'escalatedCause' | 'stopBlocks' | 'stopTimeouts' | 'builtSteps'>

export function stopFrom(t: Task, stop: SilentStop): ResumeCard {
  const commands = COMMANDS(t.slug)
  const isSliced = t.planSteps >= 4 && !t.isFast
  const on = t.branch ? `, committed on \`${t.branch}\`` : ''
  const safe = isSliced && t.builtSteps > 0 ? `${t.builtSteps} of ${t.planSteps} steps${on}` : t.branch ? `Everything committed on \`${t.branch}\`` : 'Everything Quorum saved so far'
  const base = { slug: t.slug, where: stop === 'escalated' ? '' : whereWords(t, false), safe, owed: '', undo: '', ways: [], after: '' }
  if (stop !== 'escalated') {
    const why = stop === 'error' ? 'Claude’s service didn’t answer' : 'Claude refused the last turn'
    return { ...base, title: 'Interrupted by an error', tone: null, why, label: 'Continue', command: commands.run }
  }
  const times = (n: number) => (n === 1 ? 'once' : `${n} times`)
  if (t.escalatedCause === 'timeout') {
    return { ...base, title: 'Stopped: the checks took too long', tone: 'error', why: `They passed their limit ${times(t.stopTimeouts)} in a row. That isn’t a failed check`, label: 'Raise the limit', command: commands.timeout, after: commands.run }
  }
  if (t.escalatedCause === 'killed') {
    return { ...base, title: 'Stopped: the checks were cut off', tone: 'error', why: `Your computer ended them ${times(t.stopTimeouts)} in a row, often because memory ran out`, label: 'Try again', command: commands.killed, after: commands.run }
  }
  return { ...base, title: `Stopped: the checks failed ${times(t.stopBlocks)}`, tone: 'error', why: 'Each fix left at least one check failing', label: 'Find the cause', command: commands.failed, after: commands.run }
}

// ---- What both forms draw

export const RESUME_TEXT = { fills: 'fills your prompt', then: 'then' }
export const resumeLabel = (c: ResumeCard) => `${c.label}: puts ${c.command} in the prompt`
export const resumeSub = (c: ResumeCard) => [c.slug, c.where].filter(Boolean).join(' · ')

// A value's words, its `code` spans apart; bold marks are dropped.
export type Span = { text: string; isCode: boolean }
export const spans = (value: string): Span[] =>
  value.split(/`([^`]*)`/).map((s, i) => ({ text: i % 2 === 1 ? s : s.replaceAll('**', ''), isCode: i % 2 === 1 })).filter(s => s.text !== '')
const plain = (value: string) => spans(value).map(s => s.text).join('')

export type ResumeField = { key: FactKey; label: string; value: string; isWarning: boolean }

// The card's facts in order; one with nothing to say is dropped.
export function resumeFields(c: ResumeCard): ResumeField[] {
  const all: ResumeField[] = [
    { key: 'why', label: 'Why', value: c.why, isWarning: false },
    { key: 'safe', label: 'Safe', value: c.safe, isWarning: false },
    { key: 'owed', label: 'To do', value: c.owed, isWarning: true },
    { key: 'undo', label: 'Undo', value: c.undo, isWarning: false },
  ]
  return all.filter(f => f.value !== '')
}

// ---- The terminal's rows

const LEAD = 8
const part = (text: string, extra: Omit<OfferPart, 'text'> = {}): OfferPart => ({ text, ...extra })
const MARKS = { error: '✗', warning: '◆', none: '◈' } as const

// The rows, fitted to `columns - 1` as the /clear offer's are. The command is never cut: a row that can't hold it is wider.
export function resumeRows(c: ResumeCard, columns: number): { head: OfferRow[]; resume: OfferRow[]; foot: OfferRow[] } {
  const w = columns - 1
  const mark = part(MARKS[c.tone ?? 'none'], { color: c.tone ?? 'claude' })
  const head: OfferRow[] = [
    { key: 'title', parts: [mark, part(` ${cutEnd(c.title, w - 2)}`, { isBold: true })] },
    { key: 'sub', parts: [part(`  ${cutEnd(resumeSub(c), w - 2)}`, { isDim: true })] },
  ]
  for (const f of resumeFields(c)) {
    for (const [i, line] of wrap(plain(f.value), w - LEAD, w - LEAD).entries()) {
      head.push({ key: `${f.key}-${i}`, parts: [part(i === 0 ? `  ${f.label}`.padEnd(LEAD) : ' '.repeat(LEAD), { isDim: true }), part(line, f.isWarning ? { color: 'warning' } : {})] })
    }
  }
  for (const [i, way] of c.ways.entries()) head.push({ key: `way-${i}`, parts: [part('  ○ ', { isDim: true }), part(cutEnd(plain(way), w - 4))] })
  const words = `▶ ${c.label}`
  const isOneRow = cellWidth(`${words}  fills  ${c.command}`) <= w
  const resume: OfferRow[] = isOneRow
    ? [{ key: 'resume', parts: [part(words, { isBold: true, color: 'claude' }), part('  fills  ', { isDim: true }), part(c.command)] }]
    : [{ key: 'resume', parts: [part(words, { isBold: true, color: 'claude' }), part('  fills', { isDim: true })] }, { key: 'command', parts: [part(`  ${c.command}`)] }]
  const foot: OfferRow[] = c.after ? [{ key: 'after', parts: [part(`  ${RESUME_TEXT.then} ${c.after}`, { isDim: true })] }] : []
  return { head, resume, foot }
}

// ---- The app's badge: a pause, a flag or a warning in the tinted square the /clear offer's badge uses

const COLORS = { error: '#e5695e', warning: '#e0a030', none: '#9a9a9a' } as const
const DRAWN = {
  error: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  warning: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  none: '<path d="M8 5v14"/><path d="M16 5v14"/>',
} as const
export function resumeBadge(tone: StopTone): string {
  const color = COLORS[tone ?? 'none']
  return `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26"><rect width="26" height="26" rx="8" fill="${color}" fill-opacity="0.18"/>`
    + `<g transform="translate(5.5 5.5) scale(0.625)" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${DRAWN[tone ?? 'none']}</g></svg>`
}
