// The /clear offer and the resume card: showing one, retiring it, and what its buttons and keys do. A press only fills
// the prompt.

import type { EngineInterface, Hook } from 'claude-code'
import { gateOf, parseClearOffer, SAVED_FILES } from '../model/clear-offer'
import type { OfferForm } from '../model/clear-offer'
import { parseResumeCard } from '../model/resume-card'
import { gitPaths, readOr } from '../read/files'
import { CLEAR_APP_CARD, CLEAR_KEYS, CLEAR_PLACED_ROW } from '../state/constants'
import { memory, offerKeys, offers } from '../state/memory'
import { fillPrompt } from './prompt'
import { redraw } from './redraw'

const OFFERS_KEPT = 20

type KeyArgs = Parameters<Hook<'ui.key'>>
// The key hooks' one body (they must be function literals, one per key): take the key and press the choice after
// answering, or let the key go on. Never awaits, so the answer is in time; the press's own failures end here.
export function takeKey(which: 'c' | 'k', $: KeyArgs[0], e: KeyArgs[1], next: KeyArgs[2]) {
  const id = memory.liveOffer
  if (id === null || !offerKeys.keysShown || !offerKeys.isPromptEmpty || e.ctrl || e.meta || e.shift) return next(e)
  void Promise.resolve().then(() => (which === 'c' ? pressClear($, id) : pressContinue($, id, true))).catch(() => undefined)
  return {}
}

// Whether the prompt's text is empty: what the prompt hooks set offerKeys.isPromptEmpty from.
export const isEmptyText = (text: string) => !text.trim()

// Whether the keys show after the band's draw: only on the terminal, and only while the band draws the card's rows
// uncollapsed. null leaves them to the placed row's own hook (the live card is placed) or to a surface with no keys.
export function bandKeysShown(surface: string, isPlaced: boolean, hasCard: boolean, isCollapsed: boolean): boolean | null {
  return surface === 'terminal' && !isPlaced ? hasCard && !isCollapsed : null
}

// Whether the keys show after a placed row's draw: the live card's row in the viewport (an absent `onScreen` is the
// surface not saying); null for any other card or surface.
export function placedKeysShown(surface: string, isLive: boolean, onScreen: unknown): boolean | null {
  return surface === 'terminal' && isLive ? onScreen !== null : null
}

// Whether the live card shows the warning line.
export const isLiveWarned = () => memory.liveOffer !== null && memory.warnedOffer === memory.liveOffer

export function retireOffer() {
  memory.liveOffer = null
  memory.liveResume = null
  memory.warnedOffer = null
  offerKeys.isPromptEmpty = false
  offerKeys.keysShown = false
  memory.offerEpoch++
}

// The card's form on a surface: the terminal's with keys or with buttons, the app's when probe (a) passed, else none.
export function formOf(surface: string): OfferForm | null {
  if (surface === 'terminal') return CLEAR_KEYS ? 'keys' : 'buttons'
  return CLEAR_APP_CARD ? 'app' : null
}

// The /clear offer card for `text`, the main turn's answer that ended with the offer: reads the gate setting and the
// task's files, keeps the card, and makes it the live one unless a turn or a session start or end came meanwhile.
// Never awaited by the turn's end and never throws: a read that fails draws the card with less on it.
export async function showOffer($: EngineInterface, text: string): Promise<void> {
  try {
    const epoch = memory.offerEpoch
    const offer = parseClearOffer(text)
    if (offer === null) return
    const gate = gateOf(await $.config.list().catch(() => null))
    const root = await $.session.root().catch(() => null)
    // The slug's pattern allows no `/`, so no read leaves .tasks/.
    const dir = root === null ? null : `${(await gitPaths($, root)).tasksRoot}/.tasks/${offer.slug}`
    const found = await Promise.all(SAVED_FILES.map(async name => (dir !== null && (await readOr($, `${dir}/${name}`)) !== null ? name : null)))
    const id = Math.max(await $.clock.now().catch(() => 0), memory.lastOfferId + 1)
    memory.lastOfferId = id
    const placed = CLEAR_PLACED_ROW ? await $.ui.place({ id: `clear-offer-${id}` }).catch(() => null) : null
    const draft = await $.prompt.read().catch(() => null)
    offers.set(id, { ...offer, gate, saved: found.filter((n): n is (typeof SAVED_FILES)[number] => n !== null), id, isPlaced: placed?.isPlaced === true })
    for (const old of [...offers.keys()].slice(0, Math.max(0, offers.size - OFFERS_KEPT))) offers.delete(old)
    if (epoch !== memory.offerEpoch) return
    memory.liveOffer = id
    offerKeys.isPromptEmpty = draft !== null && draft.text.trim() === ''
    redraw($)
  } catch {
    // No card: the answer's own text still shows the offer.
  }
}

// Clear now: /clear alone, only over an empty draft, never sent; for the live card only. A draft it cannot read, or any
// other text, keeps the draft and shows the warning; a fill that fails or is refused shows nothing.
export async function pressClear($: EngineInterface, id: number): Promise<void> {
  if (id !== memory.liveOffer) return
  memory.warnedOffer = null
  redraw($)
  const draft = await $.prompt.read().catch(() => null)
  // A turn may have started while the read waited.
  if (id !== memory.liveOffer) return
  if (draft !== null && draft.text === '/clear') return
  if (draft !== null && draft.text.trim() === '') {
    await $.prompt.fill({ text: '/clear', cursor: 6 }).catch(() => undefined)
    return
  }
  memory.warnedOffer = id
  redraw($)
}

// Continue as is: the resume command through fillPrompt, the draft kept as its arguments; for the live card only.
// A key (`isKey`) went on the draft read when it was pressed, so it reads again: text that came since is kept and warned of.
export async function pressContinue($: EngineInterface, id: number, isKey = false): Promise<void> {
  if (id !== memory.liveOffer) return
  const card = offers.get(id)
  memory.warnedOffer = null
  redraw($)
  // The card's own `/clear` fill is not a draft of the person's: it gives way to the resume command, not its arguments.
  const draft = await $.prompt.read().catch(() => null)
  if (id !== memory.liveOffer) return
  if (draft !== null && draft.text === '/clear') {
    if (card) await $.prompt.fill({ text: `${card.resume} `, cursor: card.resume.length + 1 }).catch(() => undefined)
    return
  }
  if (isKey && draft !== null && draft.text.trim() !== '') {
    memory.warnedOffer = id
    redraw($)
    return
  }
  if (card) await fillPrompt($, card.resume)
}

// The resume card for `text`, the main turn's answer: with none in it, the band draws no card. Reads nothing else, so the
// card says only what the run printed.
export function showResume($: EngineInterface, text: string): void {
  memory.liveResume = parseResumeCard(text)
  if (memory.liveResume !== null) redraw($)
}
