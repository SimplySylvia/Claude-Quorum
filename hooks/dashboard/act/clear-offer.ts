// The /clear offer and the stop card: showing one, retiring it, and what its buttons and keys do. A press only fills
// the prompt.

import type { EngineInterface, Hook } from 'claude-code'
import type { Snapshot } from '../../../types'
import { gateOf, parseClearOffer, SAVED_FILES } from '../model/clear-offer'
import type { OfferForm, OfferState } from '../model/clear-offer'
import { nextOf } from '../model/badge'
import { parseNextCard } from '../model/next-card'
import { readyMap, readyTask, whereWords } from '../model/ready'
import { prOf } from '../model/words'
import { parseResumeCard, stopFrom } from '../model/resume-card'
import type { SilentStop } from '../model/resume-card'
import { gitPaths, readOr } from '../read/files'
import { getMap, getPr, getRun, getTask } from '../state/atoms'
import { CLEAR_APP_CARD, CLEAR_KEYS, CLEAR_PLACED_ROW } from '../state/constants'
import { memory, offerKeys, offers } from '../state/memory'
import { fillPrompt } from './prompt'
import { redraw } from './redraw'
import { badgeNow } from './skill-record'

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

// What the card of offer `id` says now.
export function offerState(id: number): OfferState {
  if (id !== memory.liveOffer) return 'old'
  return memory.filledOffer === id ? 'filled' : memory.warnedOffer === id ? 'warned' : 'live'
}

// The prompt's text changed: the card says `Press Enter to clear` only while `/clear` is what Enter would send.
export function notePrompt($: EngineInterface, text: string) {
  offerKeys.isPromptEmpty = isEmptyText(text)
  if (memory.filledOffer === null || text.trim() === '/clear') return
  memory.filledOffer = null
  redraw($)
}

export function retireOffer() {
  memory.liveOffer = null
  memory.liveResume = null
  memory.ready = null
  memory.warnedOffer = null
  memory.filledOffer = null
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

// Clear and continue: /clear alone, only over an empty draft, never sent; for the live card only. Once it is in the
// prompt the card says to press Enter. A draft it cannot read, or any other text, keeps the draft and shows the warning;
// a fill that fails or is refused shows nothing.
export async function pressClear($: EngineInterface, id: number): Promise<void> {
  if (id !== memory.liveOffer) return
  memory.warnedOffer = null
  redraw($)
  const draft = await $.prompt.read().catch(() => null)
  // A turn may have started while the read waited.
  if (id !== memory.liveOffer) return
  if (draft !== null && (draft.text === '/clear' || draft.text.trim() === '')) {
    const isFilled = draft.text === '/clear' || (await $.prompt.fill({ text: '/clear', cursor: 6 }).catch(() => null))?.isFilled === true
    if (isFilled && id === memory.liveOffer) memory.filledOffer = id
    redraw($)
    return
  }
  memory.warnedOffer = id
  redraw($)
}

// Undo: take the card's own `/clear` out of the prompt and show the choices again. Any other text stays.
export async function pressUndo($: EngineInterface, id: number): Promise<void> {
  if (id !== memory.liveOffer) return
  const draft = await $.prompt.read().catch(() => null)
  if (id !== memory.liveOffer) return
  if (draft !== null && draft.text.trim() === '/clear') await $.prompt.fill({ text: '', cursor: 0 }).catch(() => undefined)
  memory.filledOffer = null
  redraw($)
}

// What the chat a clear just ended was on, for the "ready to continue" card: its map, else its task, with the command
// the offer named, else /quorum:run in a run, else the task's own next one. Read as the session ends, since a clear
// resets every atom; null when there is nothing to go on with, or a read fails.
export async function readyNow($: EngineInterface) {
  try {
    const map = await getMap($)
    if (map?.isSession) return readyMap(map.slug)
    const t = await getTask($)
    if (t === null) return null
    const offer = memory.liveOffer === null ? undefined : offers.get(memory.liveOffer)
    const isOffered = offer?.slug === t.slug
    const own = async () => nextOf((await badgeNow($, t, prOf(t, await getPr($)))).badge, { view: null, until: '' }, false)
    const command = isOffered && offer ? offer.resume : (await getRun($)) !== null ? '/quorum:run' : await own()
    return readyTask(t.slug, whereWords(t, isOffered), command)
  } catch {
    return null
  }
}

// Keep going: the resume command through fillPrompt, the draft kept as its arguments; for the live card only.
// A key (`isKey`) went on the draft read when it was pressed, so it reads again: text that came since is kept and warned of.
export async function pressContinue($: EngineInterface, id: number, isKey = false): Promise<void> {
  if (id !== memory.liveOffer) return
  const card = offers.get(id)
  memory.warnedOffer = null
  memory.filledOffer = null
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

// The stop card for `text`, the main turn's answer: with none in it, a card the task's own stop
// put up stays (showSilentStop). Reads nothing else, so the card says only what the run printed.
export function showResume($: EngineInterface, text: string): void {
  const card = parseResumeCard(text)
  if (card === null) return
  memory.liveResume = card
  redraw($)
}

// The card for what a map, a research, a review or a setup said last, from the main turn's answer `text`.
export function showNext($: EngineInterface, text: string): void {
  const card = parseNextCard(text)
  if (card === null) return
  memory.ready = card
  redraw($)
}

// The card for a run that ended with no chance to print one. A card the turn's own answer printed stays.
export function showSilentStop($: EngineInterface, t: Snapshot | null, stop: SilentStop): void {
  if (t === null || memory.liveResume !== null) return
  memory.liveResume = stopFrom(t, stop)
  redraw($)
}
