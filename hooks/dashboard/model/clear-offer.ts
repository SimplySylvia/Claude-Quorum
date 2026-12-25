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

// ---- The card's rows

export type OfferForm = 'keys' | 'buttons' | 'app'
export type OfferView = ClearOffer & { gate: number | null; saved: readonly string[] }
export type OfferPart = { text: string; color?: string; isDim?: boolean; isBold?: boolean }
export type OfferRow = { key: string; parts: OfferPart[] }

// The task files the Saved row looks for, in the order it lists them.
export const SAVED_FILES = ['state.md', 'rd.md', 'eval.md', 'plan.md', 'research.md', 'request.md'] as const

// From .tasks/clear-offer-card/research/probes.md, probe (c), `Terminal keyboard route:`, `Band route:` and
// `Back to the prompt (terminal):`. A line that reads `none` or `not run` is null, and its clause is left out.
const routePlaced: string | null = null
const routeBand: string | null = 'ctrl+x tab, then Enter'
const back: string | null = null
// Probe (a)'s `After a press (Code tab):` read `chat input`? It read `not noted`, so the app hint says to click the input.
const isAppInputFocused = false

export const OFFER_TEXT = {
  title: 'A good place to clear',
  warn: 'Empty the prompt first, then press Clear now again',
  routePlaced,
  routeBand,
  back,
  keys: 'a key puts its command in the empty prompt; Enter runs it',
  noRoute: 'Each button puts its command in the prompt; nothing runs on its own.',
  app: 'Each button puts its command in the chat input; you press Enter. Nothing runs on its own.',
  appClick: 'Each button puts its command in the chat input; click the input, then press Enter. Nothing runs on its own.',
}

export const choiceLabels = (resume: string) => ({
  clear: 'Clear now: puts /clear in the prompt',
  cont: `Continue as is: puts ${resume} in the prompt`,
})

// The bar's filled cells and the gate's cell (null with no gate), over max(100, count) requests.
export function contextBar(count: number, gate: number | null, cells: number): { filled: number; mark: number | null } {
  const full = Math.max(100, count)
  const mark = gate === null ? null : Math.min(cells - 1, Math.floor((gate / full) * cells))
  return { filled: Math.round((count / full) * cells), mark }
}

const part = (text: string, extra: Omit<OfferPart, 'text'> = {}): OfferPart => ({ text, ...extra })
const row = (key: string, ...parts: OfferPart[]): OfferRow => ({ key, parts })
const text = (r: OfferRow) => r.parts.map(p => p.text).join('')

function barParts(count: number, gate: number | null, cells: number): OfferPart[] {
  const { filled, mark } = contextBar(count, gate, cells)
  const out: OfferPart[] = []
  for (let i = 0; i < cells; i++) {
    const next = i === mark ? part('┃', { color: 'warning' }) : i < filled ? part('█', { color: 'claude' }) : part('░', { isDim: true })
    const last = out[out.length - 1]
    if (last && last.color === next.color && last.isDim === next.isDim) last.text += next.text
    else out.push(next)
  }
  return out
}

function hintOf(form: OfferForm, isPlaced: boolean): string {
  if (form === 'keys') return OFFER_TEXT.keys
  if (form === 'app') return isAppInputFocused ? OFFER_TEXT.app : OFFER_TEXT.appClick
  const route = isPlaced ? OFFER_TEXT.routePlaced : OFFER_TEXT.routeBand
  if (!route) return OFFER_TEXT.noRoute
  const way = OFFER_TEXT.back ? `; ${OFFER_TEXT.back} gives the prompt the keys again` : ''
  return `${route} focuses the buttons; Enter on one fills the prompt${way}.`
}

const INDENT = '   '

// The card's rows, grouped. Choice rows fit `columns - 1`, since the terminal keeps one column at a Button's left.
// A command is never cut: a row that cannot hold it is wider, the indent and the command alone.
export function offerRows(
  v: OfferView,
  form: OfferForm,
  columns: number,
  o: { isLive: boolean; isWarned: boolean; isPlaced: boolean },
): { head: OfferRow[]; clear: OfferRow[]; cont: OfferRow[]; foot: OfferRow[] } {
  const w = columns - 1
  const head: OfferRow[] = []

  const title = `◈ ${OFFER_TEXT.title} · ${v.slug}`
  if (cellWidth(title) <= w) {
    head.push(row('title', part('◈', { color: 'claude' }), part(` ${OFFER_TEXT.title} · `, { isBold: true }), part(v.slug)))
  } else {
    head.push(row('title', part('◈', { color: 'claude' }), part(` ${OFFER_TEXT.title}`, { isBold: true })))
    head.push(row('slug', part(`  ${cutEnd(v.slug, w - 2)}`)))
  }

  const tail = `${v.count} requests${v.gate === null ? '' : ` · gate ${v.gate}`}`
  const lead = 'Context  '
  let cells = 20
  while (cells > 8 && cellWidth(lead) + cells + 2 + cellWidth(tail) > w) cells--
  if (cellWidth(lead) + cells + 2 + cellWidth(tail) <= w) {
    head.push(row('context', part(lead, { isDim: true }), ...barParts(v.count, v.gate, cells), part(`  ${tail}`)))
  } else {
    head.push(row('context', part(lead, { isDim: true }), ...barParts(v.count, v.gate, cells)))
    head.push(row('context-text', part(' '.repeat(9) + tail)))
  }

  const savedLead = 'Saved    '
  if (v.saved.length === 0) {
    for (const [i, line] of wrap(`.tasks/${v.slug}/`, w - 9, w - 9).entries()) {
      head.push(row(`saved-${i}`, part(i === 0 ? savedLead : ' '.repeat(9), { isDim: true }), part(line)))
    }
  } else {
    for (const [i, line] of wrap(v.saved.join(', '), w - 11, w - 9).entries()) {
      head.push(
        i === 0
          ? row('saved-0', part(savedLead, { isDim: true }), part('✓', { color: 'success' }), part(` ${line}`))
          : row(`saved-${i}`, part(' '.repeat(9) + line)),
      )
    }
  }

  if (!o.isLive) return { head, clear: [], cont: [], foot: [] }

  const isWide = columns >= 80
  const fits = (r: OfferRow) => cellWidth(text(r)) <= w
  const keyed = (k: string) => (form === 'keys' ? part(`${k}  `, { isBold: true }) : null)
  const first = (k: string, ...parts: OfferPart[]) => row('', ...[keyed(k), ...parts].filter((p): p is OfferPart => p !== null))
  const rec = part('recommended', { color: 'claude' })

  const clear: OfferRow[] = []
  const oneClear = first('c', part('Clear now', { isBold: true }), part(`  /clear, then ${v.resume}  `), rec)
  if (isWide && fits(oneClear)) clear.push({ ...oneClear, key: 'clear' })
  else {
    clear.push({ ...first('c', part('Clear now', { isBold: true }), part('  '), rec), key: 'clear' })
    if (isWide && cellWidth(`${INDENT}/clear, then ${v.resume}`) <= w) clear.push(row('clear-cmd', part(`${INDENT}/clear, then ${v.resume}`)))
    else {
      clear.push(row('clear-cmd', part(`${INDENT}/clear, then`)))
      clear.push(row('clear-resume', part(`${INDENT}${v.resume}`)))
    }
  }

  const cont: OfferRow[] = []
  const tailWords = 'here · the next boundary offers again'
  const oneCont = first('k', part('Continue as is', { isBold: true }), part(`  ${v.resume} ${tailWords}`))
  if (isWide && fits(oneCont)) cont.push({ ...oneCont, key: 'cont' })
  else {
    cont.push({ ...first('k', part('Continue as is', { isBold: true })), key: 'cont' })
    cont.push(row('cont-resume', part(`${INDENT}${v.resume}`)))
    for (const [i, line] of wrap(tailWords, w - 3, w - 3).entries()) cont.push(row(`cont-tail-${i}`, part(INDENT + line, { isDim: true })))
  }

  const foot = wrap(hintOf(form, o.isPlaced), columns, columns).map((line, i) => row(`hint-${i}`, part(line, { isDim: true })))
  if (o.isWarned) for (const [i, line] of wrap(OFFER_TEXT.warn, columns, columns).entries()) foot.push(row(`warn-${i}`, part(line, { color: 'warning' })))
  return { head, clear, cont, foot }
}

// ---- The app's card

// What the app's card shows, after prototypes/05-clear-offer.html's "As a card": a header, the context bar against
// the gate, the saved files, and the two choices side by side, each with its words and its button. The terminal's
// forms keep offerRows; the app draws this with its own Boxes and native Buttons (decision 06: the app card's look
// is this task's own).
export type AppChoice = { key: 'clear' | 'cont'; head: string; isRec: boolean; how: string; button: string; cmd: string }
export type AppOffer = {
  eyebrow: string
  title: string
  count: number
  gate: number | null
  bar: { cells: number; filled: number; mark: number | null }
  saved: readonly string[]
  folder: string
  choices: AppChoice[]
  hint: string
  warn: string | null
}

export const APP_BAR_CELLS = 24

export function appOffer(v: OfferView, o: { isLive: boolean; isWarned: boolean }): AppOffer {
  const { filled, mark } = contextBar(v.count, v.gate, APP_BAR_CELLS)
  const choices: AppChoice[] = o.isLive
    ? [
        { key: 'clear', head: 'Fresh context', isRec: true, how: `/clear, then ${v.resume}. The run picks up where it stopped.`, button: 'Clear now', cmd: '/clear' },
        { key: 'cont', head: 'Keep going', isRec: false, how: `${v.resume} in this session. The next boundary offers again.`, button: 'Continue as is', cmd: v.resume },
      ]
    : []
  return {
    eyebrow: v.slug,
    title: OFFER_TEXT.title,
    count: v.count,
    gate: v.gate,
    bar: { cells: APP_BAR_CELLS, filled, mark },
    saved: v.saved,
    folder: `.tasks/${v.slug}/`,
    choices,
    hint: o.isLive ? hintOf('app', false) : '',
    warn: o.isWarned ? OFFER_TEXT.warn : null,
  }
}

// The app card's two drawings, as SVG so they keep the mockup's look on any app theme: the badge (an eraser in a
// tinted rounded square) and the context meter (a thin rounded track, the requests filled in amber over a scale of
// max(100, count), and a grey tick, taller than the track, at the gate).
const ACCENT = '#d97757'
const ERASER = '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>'
export const BADGE_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26"><rect width="26" height="26" rx="8" fill="${ACCENT}" fill-opacity="0.18"/>` +
  `<g transform="translate(5.5 5.5) scale(0.625)" fill="none" stroke="${ACCENT}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ERASER}</g></svg>`

export const METER_WIDTH = 200
export function meterSvg(count: number, gate: number | null): string {
  const full = Math.max(100, count)
  const w = METER_WIDTH
  const fill = Math.max(count > 0 ? 3 : 0, Math.round((Math.min(count, full) / full) * w))
  const tick = gate === null ? '' : `<rect x="${Math.min(w - 2, Math.round((gate / full) * w))}" y="0" width="2" height="12" rx="1" fill="#9a9a9a"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="12" viewBox="0 0 ${w} 12"><rect x="0" y="3" width="${w}" height="6" rx="3" fill="#8a8a8a" fill-opacity="0.35"/>` +
    `<rect x="0" y="3" width="${fill}" height="6" rx="3" fill="#e0a030"/>${tick}</svg>`
}

// Lucide icons (lucide-static 1.88.0, ISC), the same vendored set the plan page uses
// (skills/plan/templates/vendor/lucide/): each icon's inner elements, drawn in a 24-unit box.
export const ICONS = {
  message_square: '<path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  scale: '<path d="M12 3v18"/><path d="m19 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1"/><path d="m5 8 3 8a5 5 0 0 1-6 0zV7"/><path d="M7 21h10"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  sparkle: '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
} as const

export type IconName = keyof typeof ICONS
const AMBER = '#e0a030'
const GREY = '#9a9a9a'

// One icon as its own SVG, stroked in `color`, `size` CSS pixels square.
export const iconSvg = (name: IconName, color: string, size = 14) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`

// The meter's legend, as the plan page's: each mark of the bar with its icon in the mark's colour and what it means.
export type LegendItem = { key: string; icon: IconName; color: string; text: string }
export function meterLegend(count: number, gate: number | null): LegendItem[] {
  const items: LegendItem[] = [{ key: 'count', icon: 'message_square', color: AMBER, text: `${count} requests in this context` }]
  if (gate !== null) items.push({ key: 'gate', icon: 'target', color: GREY, text: `gate ${gate}: offers start here` })
  items.push({ key: 'scale', icon: 'scale', color: GREY, text: `bar runs to ${Math.max(100, count)}` })
  return items
}

// The other icons the card draws: the Saved label's, and each choice's, in the colour its words take.
export const CARD_ICON = {
  saved: iconSvg('folder', GREY),
  clear: iconSvg('sparkle', ACCENT),
  cont: iconSvg('history', GREY),
} as const
