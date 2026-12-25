import type { OfferPart, OfferRow } from './clear-offer'
import { ICONS } from './clear-offer'
import { cellWidth, cutEnd, wrap } from './tree'

// The resume card a stopped /quorum:run prints as Markdown (skills/run/SKILL.md, "What the card holds"), read back so
// the dashboard can draw it. Change its words only together with that block and tests/dashboard/fixtures/resume-card.ts.
export type ResumeCard = { slug: string; status: string; why: string; resume: string; branch: string; owed: string; proof: string }

const TITLE = /^\*\*Resume card · ([a-z0-9][a-z0-9.-]*)\*\*$/
const FIELD = /^- \*\*([^*]+):\*\* (.*)$/
const LABELS: Record<string, Exclude<keyof ResumeCard, 'slug'>> = {
  Status: 'status', 'Why it stopped': 'why', Resume: 'resume', Branch: 'branch', Owed: 'owed', Proof: 'proof',
}

// The last resume card in `text`, or null. Text may follow it: a run where no question tool is offered prints its
// numbered question after the card. A card inside a code fence is an example, not a stop. Null too without a status,
// or when the resume command isn't one the card prints for its own slug, since a button puts that in the prompt.
export function parseResumeCard(text: string): ResumeCard | null {
  let card: ResumeCard | null = null
  let open: ResumeCard | null = null
  let last: Exclude<keyof ResumeCard, 'slug'> | null = null
  let isFenced = false
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd()
    if (/^\s*```/.test(line)) {
      isFenced = !isFenced
      open = null
      continue
    }
    if (isFenced) continue
    const slug = TITLE.exec(line)?.[1]
    if (slug !== undefined) {
      card = open = { slug, status: '', why: '', resume: '', branch: '', owed: '', proof: '' }
      last = null
      continue
    }
    if (open === null || line === '') continue
    const field = FIELD.exec(line)
    const key = field ? LABELS[field[1] ?? ''] : undefined
    if (field && key !== undefined) {
      open[key] = (field[2] ?? '').trim()
      last = key
    } else if (last !== null && /^\s+\S/.test(line)) open[last] += ` ${line.trim()}`
    else open = null
  }
  if (card === null || card.status === '') return null
  const resume = /^`([^`]+)`/.exec(card.resume)?.[1]
  if (resume !== `/quorum:run ${card.slug}` && resume !== `/quorum:spec-and-eval --redesign ${card.slug}`) return null
  return { ...card, resume }
}

// ---- What both forms draw

export const RESUME_TEXT = {
  title: 'Pick up where it stopped',
  hint: 'The button puts its command in the prompt; nothing runs on its own.',
  appHint: 'The button puts its command in the chat input; click the input, then press Enter. Nothing runs on its own.',
}
export const resumeLabel = (resume: string) => `Resume: puts ${resume} in the prompt`

// A value's words, its `code` spans apart; bold marks are dropped.
export type Span = { text: string; isCode: boolean }
export const spans = (value: string): Span[] =>
  value.split(/`([^`]*)`/).map((s, i) => ({ text: i % 2 === 1 ? s : s.replaceAll('**', ''), isCode: i % 2 === 1 })).filter(s => s.text !== '')
const plain = (value: string) => spans(value).map(s => s.text).join('')

export type FieldTone = 'success' | 'warning' | 'error' | null
export type ResumeField = { key: 'status' | 'why' | 'branch' | 'owed' | 'proof'; label: string; value: string; tone: FieldTone }

// The card's fields in the order it prints them, without the resume command; one it left out is dropped.
export function resumeFields(c: ResumeCard): ResumeField[] {
  const isStuck = /^(HALTED|ESCALATED)\b/.test(c.status)
  const proof = plain(c.proof)
  const all: ResumeField[] = [
    { key: 'status', label: 'Status', value: c.status, tone: isStuck ? 'error' : null },
    { key: 'why', label: 'Stopped', value: c.why, tone: null },
    { key: 'branch', label: 'Branch', value: c.branch, tone: null },
    { key: 'owed', label: 'Owed', value: c.owed, tone: plain(c.owed) === 'nothing' ? null : 'warning' },
    { key: 'proof', label: 'Proof', value: c.proof, tone: /\bALL PASS\b/.test(proof) ? 'success' : /\bFAIL/.test(proof) ? 'error' : null },
  ]
  return all.filter(f => f.value !== '')
}

// ---- The terminal's rows

const LEAD = 9
const part = (text: string, extra: Omit<OfferPart, 'text'> = {}): OfferPart => ({ text, ...extra })

// The rows, fitted to `columns - 1` as the /clear offer's are. The resume command is never cut: a row that can't hold
// it is wider. A long path is cut at its end; the answer's own text above has it whole.
export function resumeRows(c: ResumeCard, columns: number): { head: OfferRow[]; resume: OfferRow[]; foot: OfferRow[] } {
  const w = columns - 1
  const head: OfferRow[] = []
  const title = ` ${RESUME_TEXT.title}`
  if (cellWidth(`◈${title} · ${c.slug}`) <= w) {
    head.push({ key: 'title', parts: [part('◈', { color: 'claude' }), part(`${title} · `, { isBold: true }), part(c.slug)] })
  } else {
    head.push({ key: 'title', parts: [part('◈', { color: 'claude' }), part(title, { isBold: true })] })
    head.push({ key: 'slug', parts: [part(`  ${cutEnd(c.slug, w - 2)}`)] })
  }
  for (const f of resumeFields(c)) {
    for (const [i, line] of wrap(plain(f.value), w - LEAD, w - LEAD).entries()) {
      head.push({
        key: `${f.key}-${i}`,
        parts: [part(i === 0 ? f.label.padEnd(LEAD) : ' '.repeat(LEAD), { isDim: true }), part(line, f.tone ? { color: f.tone } : {})],
      })
    }
  }
  const foot = wrap(RESUME_TEXT.hint, w, w).map((line, i) => ({ key: `hint-${i}`, parts: [part(line, { isDim: true })] }))
  return { head, resume: [{ key: 'resume', parts: [part('▶ Resume '.padEnd(LEAD), { isBold: true, color: 'claude' }), part(c.resume)] }], foot }
}

// ---- The app's badge: the history icon in the tinted square the /clear offer's badge uses

const ACCENT = '#d97757'
export const RESUME_BADGE_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26"><rect width="26" height="26" rx="8" fill="${ACCENT}" fill-opacity="0.18"/>` +
  `<g transform="translate(5.5 5.5) scale(0.625)" fill="none" stroke="${ACCENT}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONS.history}</g></svg>`
