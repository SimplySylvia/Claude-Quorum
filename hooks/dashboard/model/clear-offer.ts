import type { ConfigRow } from 'claude-code'

import { cellWidth, cutEnd, wrap } from './tree'

export type ClearOffer = { count: number; slug: string; resume: string }

const LINE_1 = /^This session's context holds (\d+) requests\. Everything is saved in \.tasks\/([a-z0-9][a-z0-9.-]*)\/\.$/
const LINE_2 = /^To continue with a fresh context: \/clear, then (.+)$/
const LINE_3 = /^To keep going as is: (.+)$/

// The three lines skills/pipeline-laws/clear-offer.md prints, last in `text`, only whitespace (\r too) after them.
// Change their words only together with that file and tests/dashboard/fixtures/clear-offer.ts.
export function parseClearOffer(text: string): ClearOffer | null {
  const lines = text.trimEnd().split('\n').slice(-3).map(line => line.trimEnd())
  if (lines.length < 3) return null
  const one = LINE_1.exec(lines[0] ?? '')
  const two = LINE_2.exec(lines[1] ?? '')
  const three = LINE_3.exec(lines[2] ?? '')
  const slug = one?.[2]
  const resume = two?.[1]
  if (!one || !two || !three || slug === undefined || resume === undefined) return null
  if (resume !== three[1]) return null
  if (resume !== '/quorum:run' && resume !== '/quorum:review-loop' && resume !== `/quorum:spec-and-eval ${slug}`) return null
  return { count: Number(one[1]), slug, resume }
}

// The gate the card marks: the `quorum.clear_gate` row's value when it is a whole number above 0, else null.
export function gateOf(rows: readonly ConfigRow[] | null): number | null {
  const value = rows?.find(r => r.key === 'quorum.clear_gate')?.value
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null
}

// ---- The card

export type OfferForm = 'keys' | 'buttons' | 'app'
// What the card says: `live`, the offer with its two choices; `warned`, the same after a press over a prompt with text in
// it; `filled`, once `/clear` is in the prompt; `old`, an offer the person has moved past.
export type OfferState = 'live' | 'warned' | 'filled' | 'old'
export type OfferView = ClearOffer & { gate: number | null; saved: readonly string[] }
export type OfferPart = { text: string; color?: string; isDim?: boolean; isBold?: boolean }
export type OfferRow = { key: string; parts: OfferPart[] }

// The task files the Saved row looks for, and what each holds in plain words.
export const SAVED_FILES = ['state.md', 'rd.md', 'request.md', 'research.md', 'plan.md', 'proof-final.md'] as const

// What is saved, in words, from the files found: the request, then what the offer's moment is about. After research
// that is the research and the choice made from it; between review rounds the plan and the progress; before the pull
// request the plan, the reviews and the proof. Empty with no file found.
export function savedWords(found: readonly string[]): string[] {
  const has = (name: (typeof SAVED_FILES)[number]) => found.includes(name)
  if (found.length === 0) return []
  const isPlanned = has('plan.md')
  return [
    ...(has('rd.md') || has('request.md') ? ['request'] : []),
    ...(isPlanned ? ['plan'] : has('research.md') ? ['research', 'your choice'] : []),
    ...(has('proof-final.md') ? ['reviews', 'proof'] : isPlanned || !has('research.md') ? ['progress'] : []),
  ]
}

// From .tasks/clear-offer-card/research/probes.md, probe (c), `Terminal keyboard route:`, `Band route:` and
// `Back to the prompt (terminal):`. A line that reads `none` or `not run` is null, and its clause is left out.
const routePlaced: string | null = null
const routeBand: string | null = 'ctrl+x tab, then Enter'
const back: string | null = null

export const OFFER_TEXT = {
  title: 'A good moment to start fresh',
  safe: 'nothing is lost',
  warnTitle: "Your prompt isn't empty",
  warn: 'Send or remove what you typed, then press again',
  filledTitle: 'Press Enter to clear',
  filled: 'Then Quorum offers to continue, with one more press',
  oldTitle: 'A fresh start was offered',
  old: 'you kept going',
  undo: 'Undo',
  routePlaced,
  routeBand,
  back,
  hint: 'Either one fills your prompt. You press Enter.',
}

// The two choices, in the approved boards' words. `button` is the app's; the terminal's rows open with `head`.
export const CHOICES = {
  clear: { head: 'Start fresh', how: 'Clears this chat, then picks the task up where it is. Uses fewer tokens.', button: 'Clear and continue' },
  cont: { head: 'Keep going', how: "Stays in this chat. You'll be asked again at the next good moment.", button: 'Keep going' },
}

// What a screen reader hears: each button with the command it puts in the prompt.
export const choiceLabels = (resume: string) => ({
  clear: `${CHOICES.clear.button}: puts /clear in the prompt`,
  cont: `${CHOICES.cont.button}: puts ${resume} in the prompt`,
  undo: `${OFFER_TEXT.undo}: takes /clear out of the prompt`,
})

// The card's two lines at the top, in each state.
export function offerHead(slug: string, state: OfferState): { title: string; sub: string } {
  if (state === 'warned') return { title: OFFER_TEXT.warnTitle, sub: OFFER_TEXT.warn }
  if (state === 'filled') return { title: OFFER_TEXT.filledTitle, sub: OFFER_TEXT.filled }
  if (state === 'old') return { title: OFFER_TEXT.oldTitle, sub: `${slug} · ${OFFER_TEXT.old}` }
  return { title: OFFER_TEXT.title, sub: `${slug} · ${OFFER_TEXT.safe}` }
}

// What the bar means, under or beside it: the count, and the setting the offers start at when there is one.
export const countWords = (count: number) => `${count} ${count === 1 ? 'request' : 'requests'} in this chat`
export const gateWords = (gate: number | null) => (gate === null ? '' : `offers start at ${gate}`)
// The Saved row's words: what is saved, or the folder it is in with no size limit set or no file found.
export const savedText = (v: OfferView) => {
  const words = savedWords(v.saved)
  return v.gate === null || words.length === 0 ? `Saved in .tasks/${v.slug}` : `Saved: ${words.join(', ')}`
}

// The bar's filled cells and the setting's cell (null with none), over max(100, count) requests.
export function contextBar(count: number, gate: number | null, cells: number): { filled: number; mark: number | null } {
  const full = Math.max(100, count)
  const mark = gate === null ? null : Math.min(cells - 1, Math.floor((gate / full) * cells))
  return { filled: Math.round((count / full) * cells), mark }
}

const part = (text: string, extra: Omit<OfferPart, 'text'> = {}): OfferPart => ({ text, ...extra })
const row = (key: string, ...parts: OfferPart[]): OfferRow => ({ key, parts })

function barParts(count: number, gate: number | null, cells: number): OfferPart[] {
  const { filled, mark } = contextBar(count, gate, cells)
  const out: OfferPart[] = []
  for (let i = 0; i < cells; i++) {
    const next = i === mark ? part('┃', { color: 'warning' }) : i < filled ? part('█') : part('░', { isDim: true })
    const last = out[out.length - 1]
    if (last && last.color === next.color && last.isDim === next.isDim) last.text += next.text
    else out.push(next)
  }
  return out
}

// The terminal's last line: how its choices are reached, and that nothing runs before Enter.
function hintOf(form: OfferForm, isPlaced: boolean): string {
  const route = form === 'buttons' ? (isPlaced ? OFFER_TEXT.routePlaced : OFFER_TEXT.routeBand) : null
  if (!route) return OFFER_TEXT.hint
  const way = OFFER_TEXT.back ? `; ${OFFER_TEXT.back} gives the prompt the keys again` : ''
  return `${route} on one fills your prompt${way}. You press Enter again.`
}

const INDENT = '   '

// The terminal card's rows, grouped. Choice rows fit `columns - 1`, since the terminal keeps one column at a Button's
// left. `filled` has the two commands in order and the undo; `old` its two head lines alone.
export function offerRows(
  v: OfferView,
  form: OfferForm,
  columns: number,
  o: { state: OfferState; isPlaced: boolean },
): { head: OfferRow[]; clear: OfferRow[]; cont: OfferRow[]; undo: OfferRow[]; foot: OfferRow[] } {
  const w = columns - 1
  const none = { clear: [], cont: [], undo: [], foot: [] }
  const color = o.state === 'warned' ? 'warning' : o.state === 'old' ? undefined : 'claude'
  const { title, sub } = offerHead(v.slug, o.state)
  const head: OfferRow[] = [row('title', part('◈', { color, isDim: o.state === 'old' }), part(` ${cutEnd(title, w - 2)}`, { isBold: true }))]
  const under = (key: string, words: string, extra: Omit<OfferPart, 'text'>) => {
    for (const [i, line] of wrap(words, w - 2, w - 2).entries()) head.push(row(i === 0 ? key : `${key}-${i}`, part(`  ${line}`, extra)))
  }
  under('sub', sub, { isDim: true })
  if (o.state === 'old') return { head, ...none }

  if (o.state === 'filled') {
    head.push(row('step-clear', part('  1 ', { color: 'claude' }), part('Clear  ', { isBold: true }), part('/clear')))
    head.push(row('step-cont', part('  2 ', { isDim: true }), part('Continue  '), part(v.resume)))
    return { head, ...none, undo: [row('undo', part(OFFER_TEXT.undo, { isBold: true }), part('  takes /clear out of your prompt', { isDim: true }))] }
  }

  const tail = [countWords(v.count), gateWords(v.gate)].filter(Boolean).join(' · ')
  let cells = 20
  while (cells > 8 && 2 + cells + 2 + cellWidth(tail) > w) cells--
  if (2 + cells + 2 + cellWidth(tail) <= w) head.push(row('context', part('  '), ...barParts(v.count, v.gate, cells), part(`  ${tail}`)))
  else {
    head.push(row('context', part('  '), ...barParts(v.count, v.gate, cells)))
    under('context-text', tail, {})
  }
  for (const [i, line] of wrap(savedText(v), w - 4, w - 4).entries()) {
    head.push(i === 0 ? row('saved', part('  '), part('✓', { color: 'success' }), part(` ${line}`)) : row(`saved-${i}`, part(`    ${line}`)))
  }

  // One row when the words fit beside the choice's name, else the name with its words under it.
  const lead = Math.max(cellWidth(CHOICES.clear.head), cellWidth(CHOICES.cont.head)) + 3
  const choice = (key: 'clear' | 'cont', k: 'c' | 'k'): OfferRow[] => {
    const c = CHOICES[key]
    const keyed = form === 'keys' ? [part(`${k}  `, { isBold: true, color: 'claude' })] : []
    const width = (form === 'keys' ? 3 : 0) + lead + cellWidth(c.how)
    if (width <= w) return [row(key, ...keyed, part(c.head.padEnd(lead), { isBold: true }), part(c.how, { isDim: true }))]
    return [row(key, ...keyed, part(c.head, { isBold: true })), ...wrap(c.how, w - 3, w - 3).map((line, i) => row(`${key}-how-${i}`, part(INDENT + line, { isDim: true })))]
  }
  const foot = wrap(hintOf(form, o.isPlaced), columns, columns).map((line, i) => row(`hint-${i}`, part(line, { isDim: true })))
  return { head, clear: choice('clear', 'c'), cont: choice('cont', 'k'), undo: [], foot }
}

// The app card's drawings, as SVG so they keep the boards' look on any app theme: the badge (an eraser in a tinted
// rounded square, amber over a prompt that isn't empty, grey for an old offer) and the meter (a thin rounded track, the
// requests filled in over a scale of max(100, count), and an amber tick, taller than the track, at the setting).
const ACCENT = '#d97757'
const AMBER = '#e0a030'
const GREY = '#9a9a9a'
const ERASER = '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>'
const badge = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26"><rect width="26" height="26" rx="8" fill="${color}" fill-opacity="0.18"/>` +
  `<g transform="translate(5.5 5.5) scale(0.625)" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ERASER}</g></svg>`
export const OFFER_BADGE: Record<OfferState, string> = { live: badge(ACCENT), filled: badge(ACCENT), warned: badge(AMBER), old: badge(GREY) }

export const METER_WIDTH = 320
export function meterSvg(count: number, gate: number | null): string {
  const full = Math.max(100, count)
  const w = METER_WIDTH
  const fill = Math.max(count > 0 ? 3 : 0, Math.round((Math.min(count, full) / full) * w))
  const tick = gate === null ? '' : `<rect x="${Math.min(w - 2, Math.round((gate / full) * w))}" y="0" width="2" height="12" rx="1" fill="${AMBER}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="12" viewBox="0 0 ${w} 12"><rect x="0" y="3" width="${w}" height="6" rx="3" fill="#8a8a8a" fill-opacity="0.3"/>` +
    `<rect x="0" y="3" width="${fill}" height="6" rx="3" fill="${GREY}"/>${tick}</svg>`
}

// Lucide icons (lucide-static 1.88.0, ISC), the same vendored set the plan page uses
// (skills/plan/templates/vendor/lucide/): each icon's inner elements, drawn in a 24-unit box.
export const ICONS = {
  sparkle: '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
} as const
