import { expect, test } from 'claude-code/testing'
import type { On, RenderSurface, UiPlaceResult } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import { bandKeysShown, formOf, isEmptyText, isLiveWarned, placedKeysShown, retireOffer, showOffer as showCard, takeKey } from '../../hooks/dashboard/act/clear-offer'
import { CLEAR_APP_CARD, CLEAR_KEYS, CLEAR_PLACED_ROW } from '../../hooks/dashboard/state/constants'
import { offerKeys } from '../../hooks/dashboard/state/memory'
import { SAVED_FILES } from '../../hooks/dashboard/model/clear-offer'
import { settle, world } from './fixtures/world'

// The /clear offer card on the band or as a placed row, from the turn's answer (step 4). `world` is the engine beneath;
// `kit` adds what the card reads and calls: `k.config` the rows `$.config.list` answers (or 'throw'; while
// `k.configHeld` is true it waits for `k.releaseConfig()`), `k.placed` each id `$.ui.place` was given, answered as
// `k.placeAnswer` says. Registered before `world`, so these hooks sit above the world's.
// A module keeps its cards across the tests of this file, so each test gives its offer its own N and slug.
type PlaceAnswer = 'placed' | 'unplaced' | 'throw'
function kit(on: On, files: Record<string, string> = {}) {
  const k = {
    config: [] as unknown[] | 'throw', configHeld: false, placed: [] as string[], placeAnswer: 'placed' as PlaceAnswer,
    held: [] as (() => void)[],
    releaseConfig: () => { k.configHeld = false; for (const go of k.held.splice(0)) go() },
    seen: undefined as unknown as ReturnType<typeof world>,
  }
  on('config.list', () => {
    if (k.config === 'throw') throw new Error('config: test')
    const rows = k.config as never
    if (k.configHeld) return new Promise<{ value: never }>(resolve => { k.held.push(() => resolve({ value: rows })) })
    return { value: rows }
  })
  on('ui.place', (_, e) => {
    k.placed.push(e.id)
    if (k.placeAnswer === 'throw') throw new Error('place: test')
    if (k.placeAnswer === 'unplaced') return { value: { isPlaced: false as const, reason: 'no room' } satisfies UiPlaceResult }
    return { value: { isPlaced: true as const, requestId: 'r' } satisfies UiPlaceResult }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  k.seen = world(on, files)
  return k
}
type Kit = ReturnType<typeof kit>

const START = { cwd: '/repo', surface: 'terminal', isInteractive: true } as const
const startTurn = ($: Engine, agentId?: string) => $.turn.start({ text: '', turnId: 'x', ...(agentId ? { agentId } : {}) })
function endTurn($: Engine, o: { reason?: 'answer' | 'error' | 'refusal' | 'aborted'; agentId?: string; answer?: string } = {}) {
  const reason = o.reason ?? 'answer'
  const base = { ...(o.agentId ? { agentId: o.agentId } : {}), turnId: 'x', answer: o.answer ?? '', durationMs: 1, isAborted: reason === 'aborted' }
  return reason === 'refusal' ? $.turn.complete({ ...base, reason, refusal: { category: null, explanation: null } }) : $.turn.complete({ ...base, reason })
}
const clearSession = ($: Engine) => $.session.end({ reason: 'clear', sessionId: 'sess-a', resume: {} as never })
const later = async () => { for (let i = 0; i < 5; i++) await settle() }

const offer = (n: number, slug: string, resume = '/quorum:run') => [
  `This session's context holds ${n} requests. Everything is saved in .tasks/${slug}/.`,
  `To continue with a fresh context: /clear, then ${resume}`,
  `To keep going as is: ${resume}`,
].join('\n')
const answerWith = (n: number, slug: string) => `Reviewed the change.\n\n${offer(n, slug)}`

const bandAt = (columns: number, surface: RenderSurface = 'terminal') => ({
  plugin: 'quorum', component: 'AbovePrompt', requestId: 'band',
  props: { bodyColumns: columns, hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, scroll: { offset: 0, bodyRows: 6 }, view: {} },
  surface,
}) as const
const placedAt = (id: string, columns: number, surface: RenderSurface = 'terminal') => ({
  plugin: 'quorum', component: 'Placed', requestId: 'r', props: { id, plugin: 'quorum' }, surface, viewport: { columns, rows: 50 },
}) as const

// What a card drew: each row's text by its key, and the id its Boxes name.
type Drawn = { id: number | null; rows: Record<string, string>; text: string }
async function read(ui: { findAll: (q: { type: 'Box' }) => Promise<{ key: string | undefined; text: string }[]>; unmount: () => Promise<void> }): Promise<Drawn> {
  const rows: Record<string, string> = {}
  let id: number | null = null
  for (const b of await ui.findAll({ type: 'Box' })) {
    const m = /^clear-offer:(\d+):(.+)$/.exec(b.key ?? '')
    if (!m) continue
    id = Number(m[1])
    rows[m[2] ?? ''] = b.text
  }
  await ui.unmount()
  return { id, rows, text: Object.values(rows).join('\n') }
}
// The card in the form the constants select: the placed row of the newest id `$.ui.place` was given, else the band.
async function card($: Engine, k: Kit, o: { columns?: number; surface?: RenderSurface } = {}): Promise<Drawn> {
  const columns = o.columns ?? 120
  const placed = CLEAR_PLACED_ROW ? k.placed.at(-1) : undefined
  return read(await $.ui.mount(placed !== undefined ? placedAt(placed, columns, o.surface) : bandAt(columns, o.surface)))
}
const placedCard = async ($: Engine, id: number, columns = 120) => read(await $.ui.mount(placedAt(`clear-offer-${id}`, columns)))
const isLiveCard = (d: Drawn) => 'clear' in d.rows && 'cont' in d.rows

const gateRow = (value: unknown) => ({ key: 'quorum.clear_gate', label: 'Clear gate', kind: 'number', value, provider: { kind: 'plugin', name: 'quorum' } })
const STATE = (status: string) => `---\nslug: export-csv\nrisk: MEDIUM\nstatus: ${status}\nround: 2\nbase_sha: abc123\nstop_blocks: 0\nsignoff: null\npending_findings: []\nblind_runs: 0\n---\n## Round 1\n`
const TASK = { '.git/HEAD': 'ref: refs/heads/feat/export-csv\n', '.tasks/export-csv/state.md': STATE('PLANNING') }

test('clear offer card: draws only for a main-session answer ending with the offer', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  const none = async (answer: string, o: { reason?: 'answer' | 'error' | 'refusal' | 'aborted'; agentId?: string }, slug: string) => {
    await startTurn($)
    await endTurn($, { ...o, answer })
    await later()
    const d = await card($, k)
    expect({ slug, rows: d.rows }).toEqual({ slug, rows: {} })
  }
  const drawn = async (answer: string, n: number, slug: string) => {
    await startTurn($)
    expect((await card($, k)).rows).toEqual({})
    await endTurn($, { answer })
    await later()
    const d = await card($, k)
    expect(d.text).toContain(`${n} requests`)
    expect(d.text).toContain(slug)
    expect(isLiveCard(d)).toBe(true)
  }
  await drawn(answerWith(41, 'row-three-a'), 41, 'row-three-a')
  await drawn(answerWith(42, 'row-three-b').replaceAll('\n', '\r\n'), 42, 'row-three-b')
  const text = answerWith(43, 'row-three-c')
  for (const reason of ['aborted', 'error', 'refusal'] as const) await none(text, { reason }, `reason ${reason}`)
  await none(text, { agentId: 'sub-1' }, 'agent turn')
  const [one, two, three] = offer(44, 'row-three-d').split('\n')
  await none([one, three].join('\n'), {}, 'line 2 missing')
  await none([two, one, three].join('\n'), {}, 'reordered')
  await none(`${offer(45, 'row-three-e')}\nOne more line.`, {}, 'text after')
})

test('clear offer card: with no offer the band reads today\'s row', async ($, on) => {
  const k = kit(on, { ...TASK })
  await $.session.start(START)
  await startTurn($)
  await endTurn($, { answer: 'Done. Nothing to offer.' })
  await later()
  expect((await card($, k)).rows).toEqual({})
  const band = await $.ui.mount(bandAt(140))
  expect(await band.find({ type: 'Text', text: /^◆ Plan ready to start$/ })).toBeDefined()
  expect((await band.find({ type: 'Button', key: 'next' }))?.props.label).toBe('Start the plan')
  await band.unmount()
})

test('clear offer card: the gate from clear_gate, else no gate mark', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  const cases: [string, unknown[] | 'throw', number, string][] = [
    ['a row at 30', [gateRow(30)], 51, 'cfg-a'],
    ['no row', [], 52, 'cfg-b'],
    ['0', [gateRow(0)], 53, 'cfg-c'],
    ["'30'", [gateRow('30')], 54, 'cfg-d'],
    ['throw', 'throw', 55, 'cfg-e'],
  ]
  for (const [name, config, n, slug] of cases) {
    k.config = config
    await startTurn($)
    await endTurn($, { answer: answerWith(n, slug) })
    await later()
    const d = await card($, k)
    expect({ name, text: d.text }).toMatchObject({ name, text: expect.stringContaining(`${n} requests`) })
    expect({ name, isGated: /offers start at|┃/.test(d.text) }).toEqual({ name, isGated: name === 'a row at 30' })
    if (name === 'a row at 30') expect(d.text).toContain('offers start at 30')
  }
})

test('clear offer card: Saved names what the task files hold', async ($, on) => {
  const files = { '.tasks/saved-a/state.md': 'x', '.tasks/saved-a/rd.md': 'x', '.tasks/saved-a/research.md': 'x', '.tasks/saved-b/state.md': 'x' }
  const k = kit(on, files)
  k.config = [gateRow(30)]
  await $.session.start(START)
  await startTurn($)
  await endTurn($, { answer: answerWith(61, 'saved-a') })
  await later()
  const some = await card($, k)
  expect(some.rows['saved']).toBe('  ✓ Saved: request, research, your choice')
  for (const name of SAVED_FILES) k.seen.readFails[`/repo/.tasks/saved-b/${name}`] = 'denied'
  await startTurn($)
  await endTurn($, { answer: answerWith(62, 'saved-b') })
  await later()
  const none = await card($, k)
  expect(none.text).toContain('62 requests')
  expect(none.rows['saved']).toBe('  ✓ Saved in .tasks/saved-b')
})

test('clear offer card: draws as a placed row, else in the band', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await startTurn($)
  await endTurn($, { answer: answerWith(71, 'place-a') })
  await later()
  if (CLEAR_PLACED_ROW) {
    expect(k.placed).toHaveLength(1)
    expect(k.placed[0]).toMatch(/^clear-offer-[A-Za-z0-9_-]+$/)
    await startTurn($)
    await endTurn($, { answer: answerWith(72, 'place-b') })
    await later()
    expect(k.placed).toHaveLength(2)
    expect(k.placed[1]).not.toBe(k.placed[0])
    for (const [i, n, slug] of [[0, 71, 'place-a'], [1, 72, 'place-b']] as const) {
      const d = read(await $.ui.mount(placedAt(k.placed[i] ?? '', 120)))
      expect((await d).text).toContain(`${n} requests`)
      expect((await d).text).toContain(slug)
    }
  } else {
    expect(k.placed).toEqual([])
    const live = await card($, k)
    expect(live.text).toContain('71 requests')
    expect(live.text).toContain('place-a')
    await startTurn($)
    expect((await card($, k)).rows).toEqual({})
  }
})

test('clear offer card: the app draws a card only when probe (a) passed', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await startTurn($)
  await endTurn($, { answer: answerWith(81, 'app-a') })
  await later()
  const app = await card($, k, { surface: 'desktop' })
  expect(Object.keys(app.rows).length > 0).toBe(CLEAR_APP_CARD)
  if (CLEAR_APP_CARD) expect(app.text).toContain('81 requests')
  const terminal = await card($, k, { surface: 'terminal' })
  expect(terminal.text).toContain('81 requests')
  // The terminal's keys and their hint are never drawn on the app: no key hook runs there.
  const rows = Object.values(app.rows)
  expect(rows.filter(t => /^[ck]  /.test(t))).toEqual([])
  expect(app.text).not.toMatch(/[█░┃]/)
})

test('clear offer card: the card form follows the surface', () => {
  expect(formOf('terminal')).toBe(CLEAR_KEYS ? 'keys' : 'buttons')
  expect(formOf('desktop')).toBe(CLEAR_APP_CARD ? 'app' : null)
  expect(formOf('web')).toBe(CLEAR_APP_CARD ? 'app' : null)
})

test('clear offer card: what sets the keys and the empty-prompt flag', () => {
  // The band: terminal only, not while collapsed, and not when the live card is placed (that row's own hook decides).
  expect(bandKeysShown('terminal', false, true, false)).toBe(true)
  expect(bandKeysShown('terminal', false, true, true)).toBe(false)
  expect(bandKeysShown('terminal', false, false, false)).toBe(false)
  expect(bandKeysShown('terminal', true, true, false)).toBe(null)
  expect(bandKeysShown('desktop', false, true, false)).toBe(null)
  // A placed row: the live card's, on the terminal, while in the viewport.
  expect(placedKeysShown('terminal', true, { top: 1 })).toBe(true)
  expect(placedKeysShown('terminal', true, null)).toBe(false)
  // An absent onScreen is the surface not saying, so the keys show.
  expect(placedKeysShown('terminal', true, undefined)).toBe(true)
  expect(placedKeysShown('terminal', false, { top: 1 })).toBe(null)
  expect(placedKeysShown('desktop', true, { top: 1 })).toBe(null)
  // Whitespace is not a draft.
  expect(isEmptyText('')).toBe(true)
  expect(isEmptyText(' \n')).toBe(true)
  expect(isEmptyText('fix')).toBe(false)
})

test("clear offer card: the turn's text is returned unchanged", async ($, on) => {
  kit(on)
  await $.session.start(START)
  for (const answer of [answerWith(91, 'text-a'), 'No offer in this one.']) {
    await startTurn($)
    expect((await endTurn($, { answer })).text).toBe(answer)
  }
})

test('clear offer card: only the live offer acts', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  // After a turn start, and after a clear: the offer's row says it was offered, its choices and the band's card go.
  const gone = async (name: string, retire: () => Promise<unknown>, n: number, slug: string) => {
    await startTurn($)
    await endTurn($, { answer: answerWith(n, slug) })
    await later()
    const live = await card($, k)
    expect({ name, live: isLiveCard(live), text: live.text }).toMatchObject({ name, live: true, text: expect.stringContaining(`${n} requests`) })
    await retire()
    await later()
    // The placed row of the old offer (whatever form the constants select): its slug, no choices.
    const old = await placedCard($, live.id ?? 0)
    expect({ name, live: isLiveCard(old) }).toEqual({ name, live: false })
    expect(old.text).toBe(`◈ A fresh start was offered\n  ${slug} · you kept going`)
    if (!CLEAR_PLACED_ROW) expect((await card($, k)).rows).toEqual({})
  }
  await gone('turn start', () => startTurn($), 101, 'live-a')
  await gone('clear', () => clearSession($), 102, 'live-b')

  // A config read still pending when the next turn starts: it draws no live card once it answers.
  k.configHeld = true
  await startTurn($)
  await endTurn($, { answer: answerWith(103, 'live-c') })
  await later()
  await startTurn($)
  k.releaseConfig()
  await later()
  expect(isLiveCard(await card($, k))).toBe(false)

  // 25 offers: the newest 20 stay.
  const ids: number[] = []
  for (let i = 0; i < 25; i++) {
    await startTurn($)
    await endTurn($, { answer: answerWith(200 + i, 'live-many') })
    await later()
    ids.push((await card($, k)).id ?? -1)
  }
  expect(new Set(ids).size).toBe(25)
  expect((await placedCard($, ids[0] ?? 0)).rows).toEqual({})
  expect((await placedCard($, ids[4] ?? 0)).rows).toEqual({})
  expect((await placedCard($, ids[5] ?? 0)).text).toContain('live-many')
  await staleChoices($, k)
})

test('clear offer card: nothing after a clear', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await startTurn($)
  await endTurn($, { answer: answerWith(111, 'cleared-a') })
  await later()
  expect(isLiveCard(await card($, k))).toBe(true)
  await clearSession($)
  await later()
  k.seen.draft = ''
  expect(isLiveCard(await card($, k))).toBe(false)
  expect(k.seen.filled).toEqual([])
  // The next turn, with no offer in its answer, fills nothing either: the resume command waits for a press.
  await startTurn($)
  await endTurn($, { answer: 'Done. Nothing to offer.' })
  await later()
  expect(k.seen.filled).toEqual([])
})

test('clear offer card: failures draw less, never throw', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  const answer = answerWith(121, 'fail-a')
  // config.list throws: the card has no gate.
  k.config = 'throw'
  await startTurn($)
  expect((await endTurn($, { answer })).text).toBe(answer)
  await later()
  const noGate = await card($, k)
  expect(noGate.text).toContain('121 requests')
  expect(noGate.text).not.toMatch(/offers start at|┃/)
  // Every read fails: Saved is the folder.
  k.config = []
  for (const name of SAVED_FILES) k.seen.readFails[`/repo/.tasks/fail-b/${name}`] = 'denied'
  await startTurn($)
  expect((await endTurn($, { answer: answerWith(122, 'fail-b') })).text).toBe(answerWith(122, 'fail-b'))
  await later()
  expect((await card($, k)).rows['saved']).toBe('  ✓ Saved in .tasks/fail-b')
  // A place that throws or is refused: the band draws the card.
  if (CLEAR_PLACED_ROW) {
    for (const [answerOf, n, slug] of [['throw', 123, 'fail-c'], ['unplaced', 124, 'fail-d']] as const) {
      k.placeAnswer = answerOf
      await startTurn($)
      expect((await endTurn($, { answer: answerWith(n, slug) })).text).toBe(answerWith(n, slug))
      await later()
      const d = read(await $.ui.mount(bandAt(120)))
      expect((await d).text).toContain(`${n} requests`)
    }
  }
  await promptFailures($, k)
})

// ---- The two choices (step 5): each puts its command in the prompt, never sends it

const SPEC = '/quorum:spec-and-eval csv-export'
const WARN = 'Send or remove what you typed, then press again'
// The offer's answer ending, with its own resume command.
const answerResume = (n: number, slug: string, resume: string) => `Reviewed the change.\n\n${offer(n, slug, resume)}`
// A live card on show: the handle to press on, the id its keys name, and the card's drawn text.
async function mountCard($: Engine, k: Kit, columns = 120) {
  const placed = CLEAR_PLACED_ROW ? k.placed.at(-1) : undefined
  return $.ui.mount(placed !== undefined ? placedAt(placed, columns) : bandAt(columns))
}
async function showOffer($: Engine, n: number, slug: string, resume = '/quorum:run') {
  await startTurn($)
  await endTurn($, { answer: answerResume(n, slug, resume) })
  await later()
}
const choiceKeys = async (ui: { findAll: (q: { type: 'Button' }) => Promise<{ key: string | undefined }[]> }) =>
  (await ui.findAll({ type: 'Button' })).map(b => b.key).filter((key): key is string => key?.startsWith('clear-offer:') === true)
// The choice keys the card now live draws, read and unmounted.
async function keysNow($: Engine, k: Kit) {
  const ui = await mountCard($, k)
  const keys = await choiceKeys(ui)
  await ui.unmount()
  return keys
}
// Press a choice of the card now live, then read the card again.
async function press($: Engine, k: Kit, which: 'clear' | 'continue' | 'undo') {
  const ui = await mountCard($, k)
  const key = (await choiceKeys(ui)).find(x => x.endsWith(`:${which}`))
  expect(key).toBeDefined()
  await ui.press({ key: key ?? '' })
  await later()
  await ui.unmount()
  return card($, k)
}

test('clear offer card: buttons name their command', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await showOffer($, 131, 'csv-export', SPEC)
  const ui = await mountCard($, k)
  const keys = await choiceKeys(ui)
  const labels = (await ui.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('clear-offer:')).map(b => (b as { props?: { label?: string } }).props?.label)
  await ui.unmount()
  const drawn = await card($, k)
  expect(keys).toEqual([`clear-offer:${drawn.id}:clear`, `clear-offer:${drawn.id}:continue`])
  expect(labels).toEqual(['Clear and continue: puts /clear in the prompt', `Keep going: puts ${SPEC} in the prompt`])
  expect(drawn.rows['clear'] ?? '').toContain('Start fresh')
})

test('clear offer card: Clear and continue fills /clear only over an empty prompt', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await showOffer($, 141, 'clear-fill')
  for (const draft of ['', '  ']) {
    k.seen.filled.length = 0
    k.seen.draft = draft
    const d = await press($, k, 'clear')
    expect({ draft, filled: k.seen.filled }).toEqual({ draft, filled: ['/clear'] })
    expect(d.text).toContain('Press Enter to clear')
    // Undo over a prompt the person has changed since keeps their text and gives the choices back.
    k.seen.draft = 'my words'
    expect(isLiveCard(await press($, k, 'undo'))).toBe(true)
    expect(k.seen.filled).toEqual(['/clear'])
  }
  // `/clear` already typed is not filled again, and Undo takes it out.
  k.seen.filled.length = 0
  k.seen.draft = '/clear'
  expect((await press($, k, 'clear')).text).toContain('Press Enter to clear')
  expect(k.seen.filled).toEqual([])
  expect(isLiveCard(await press($, k, 'undo'))).toBe(true)
  expect(k.seen.filled).toEqual([''])
  k.seen.filled.length = 0
  for (const draft of ['fix the CSV', 'ÉCHEC 🚫']) {
    k.seen.draft = draft
    const d = await press($, k, 'clear')
    expect({ draft, filled: k.seen.filled }).toEqual({ draft, filled: [] })
    expect(k.seen.draft).toBe(draft)
    expect(d.text).toContain(WARN)
  }
  // Keep going takes the warning away.
  expect((await press($, k, 'continue')).text).not.toContain(WARN)
  // So does a turn start: a later offer's card has none.
  await press($, k, 'clear')
  await startTurn($)
  await endTurn($, { answer: answerWith(142, 'clear-fill-b') })
  await later()
  expect((await card($, k)).text).not.toContain(WARN)
})

test('clear offer card: Keep going fills the resume command and keeps the draft', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await showOffer($, 151, 'cont-fill')
  for (const [draft, filled] of [['', '/quorum:run '], ['--models', '/quorum:run --models'], ['ÉCHEC 🚫', '/quorum:run ÉCHEC 🚫']] as const) {
    k.seen.filled.length = 0
    k.seen.draft = draft
    await press($, k, 'continue')
    expect({ draft, filled: k.seen.filled }).toEqual({ draft, filled: [filled] })
  }
  k.seen.filled.length = 0
  k.seen.draft = '/quorum:run '
  await press($, k, 'continue')
  expect(k.seen.filled).toEqual(['/quorum:run'])
  // The card's own `/clear` fill is not the person's draft: Keep going replaces it, never takes it as arguments.
  k.seen.filled.length = 0
  k.seen.draft = '/clear'
  await press($, k, 'continue')
  expect(k.seen.filled).toEqual(['/quorum:run '])
})

// Row 9, the choices: a card that is not live has none, and a press that outlives its card fills nothing.
async function staleChoices($: Engine, k: Kit) {
  await showOffer($, 161, 'stale-a')
  const first = (await card($, k)).id ?? 0
  await startTurn($)
  const old = await placedCard($, first)
  expect(await old.rows['clear']).toBeUndefined()
  const ui = await $.ui.mount(placedAt(`clear-offer-${first}`, 120))
  expect(await choiceKeys(ui)).toEqual([])
  await ui.unmount()
  if (!CLEAR_PLACED_ROW) expect(await keysNow($, k)).toEqual([])
  await showOffer($, 162, 'stale-b')
  const second = (await card($, k)).id ?? 0
  expect(second).not.toBe(first)
  expect(await keysNow($, k)).toEqual([`clear-offer:${second}:clear`, `clear-offer:${second}:continue`])
  k.seen.draft = ''
  await press($, k, 'clear')
  expect(k.seen.filled).toEqual(['/clear'])

  // A press whose draft read is still pending when the next turn starts fills nothing. A new offer, since the pressed one
  // now shows only Undo.
  await showOffer($, 163, 'stale-c')
  k.seen.filled.length = 0
  k.seen.promptHeld = true
  const ui2 = await mountCard($, k)
  const key = (await choiceKeys(ui2)).find(x => x.endsWith(':clear')) ?? ''
  expect(key).not.toBe('')
  const pressed = ui2.press({ key })
  await later()
  await startTurn($)
  k.seen.releasePrompt()
  await pressed
  await later()
  expect(k.seen.filled).toEqual([])
  await ui2.unmount()
}

// Row 15, the choices: a prompt that fails or refuses does not break a press.
async function promptFailures($: Engine, k: Kit) {
  await showOffer($, 171, 'prompt-fails')
  k.seen.draftFails = true
  const warned = await press($, k, 'clear')
  expect(k.seen.filled).toEqual([])
  expect(warned.text).toContain(WARN)
  await press($, k, 'continue')
  expect(k.seen.filled).toEqual(['/quorum:run '])
  k.seen.draftFails = false
  k.seen.draft = ''
  for (const answer of ['dialog', 'throw'] as const) {
    k.seen.filled.length = 0
    k.seen.fillAnswer = answer
    for (const which of ['clear', 'continue'] as const) {
      const d = await press($, k, which)
      expect({ answer, which, filled: k.seen.filled, isWarned: d.text.includes(WARN) }).toEqual({ answer, which, filled: [], isWarned: false })
    }
  }}

// ---- The keys (step 6): c and k over an empty terminal prompt, while the card shows its keys
//
// The test engine has no `$.ui.key`, and it runs the module's hooks in a copy of its own, so these tests call the key
// hooks' body (`takeKey`) and the functions it runs on this file's copy of the module. Its `$` is `plug`: the calls those
// functions make, as the world answers them. The card is made live by `showOffer` here, and `offerKeys` is set as a
// terminal draw, a prompt.edit and a prompt.change set it. Those hooks themselves are not reached.
let plugTicks = 0
function plug(k: Kit) {
  const none = () => Promise.reject(new Error('none'))
  return {
    config: { list: none }, session: { root: none }, clock: { now: async () => ++plugTicks }, ui: { invalidate: () => undefined },
    prompt: {
      read: async () => { const r = await k.seen.readPrompt(); if ('deny' in r) throw new Error(r.deny); return r.value },
      fill: async (e: { text: string }) => k.seen.fillPrompt(e),
    },
  } as never
}
type KeyEvent = { component: 'Prompt'; requestId: string; key: string; ctrl?: true; meta?: true; shift?: true }
// Make the offer live on this file's copy of the module: the draft read at the draw is `draft`, `isShown` is what the
// last draw showed.
async function liveKeys(k: Kit, o: { draft?: string; isShown?: boolean; slug?: string } = {}) {
  retireOffer()
  k.seen.draft = o.draft ?? ''
  await showCard(plug(k), answerWith(7, o.slug ?? 'keys'))
  offerKeys.keysShown = o.isShown ?? true
  k.seen.keysOn.length = 0
  k.seen.filled.length = 0
}
// What the key hook does with `which`: it answers at once, and the key goes on only when it did not take it.
function keyOf(k: Kit, which: 'c' | 'k', o: { ctrl?: true; meta?: true; shift?: true } = {}) {
  const e: KeyEvent = { component: 'Prompt', requestId: 'site:prompt', key: which, ...o }
  return takeKey(which, plug(k), e, keyNext(k))
}
// The `next` a key hook is given, its bottom: a key that reaches it goes on, and lands in `seen.keysOn`.
function keyNext(k: Kit): Parameters<typeof takeKey>[3] {
  const go = async (e: Parameters<typeof takeKey>[2]) => { k.seen.keysOn.push(e.key); return {} }
  const is = (_pattern: unknown, _e: unknown): _e is never => false
  return Object.assign(go, {
    to: (e: Parameters<typeof takeKey>[2], _tier: unknown) => go(e), signal: new AbortController().signal, is, event: 'ui.key' as const,
    origin: { plugin: 'engine', tier: 'core' as const }, trace: [] as const, budget: { ms: 10_000 as const, remainingMs: 10_000 },
  })
}
// What a key did: the keys that went on, and the texts put in the prompt; both start over.
async function landed(k: Kit) {
  await later()
  const out = { on: [...k.seen.keysOn], filled: [...k.seen.filled] }
  k.seen.keysOn.length = 0
  k.seen.filled.length = 0
  return out
}
const WENT_ON = (...on: string[]) => ({ on, filled: [] as string[] })
const NOTHING = { on: [] as string[], filled: [] as string[] }

test('clear offer card: c and k fill only over an empty terminal prompt', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await liveKeys(k)
  keyOf(k, 'c')
  expect(await landed(k)).toEqual({ on: [], filled: ['/clear'] })
  keyOf(k, 'k')
  expect(await landed(k)).toEqual({ on: [], filled: ['/quorum:run '] })

  // Text in the box (a prompt.edit that left `x`), a modifier, a draw that showed no keys: the key goes on.
  offerKeys.isPromptEmpty = false
  keyOf(k, 'c')
  expect(await landed(k)).toEqual(WENT_ON('c'))
  // A prompt.change to '' makes c act again.
  offerKeys.isPromptEmpty = true
  for (const o of [{ ctrl: true }, { meta: true }, { shift: true }] as const) {
    keyOf(k, 'c', o)
    expect({ o, ...(await landed(k)) }).toEqual({ o, ...WENT_ON('c') })
  }
  offerKeys.keysShown = false
  keyOf(k, 'c')
  expect(await landed(k)).toEqual(WENT_ON('c'))
  offerKeys.keysShown = true
  keyOf(k, 'c')
  expect(await landed(k)).toEqual({ on: [], filled: ['/clear'] })

  // The draw's read failed: the draft is not known to be empty.
  k.seen.draftFails = true
  await liveKeys(k)
  k.seen.draftFails = false
  keyOf(k, 'c')
  expect(await landed(k)).toEqual(WENT_ON('c'))
  // A draft with text at the draw.
  await liveKeys(k, { draft: 'fix' })
  keyOf(k, 'k')
  expect(await landed(k)).toEqual(WENT_ON('k'))

  // k with the draft changed under its read: the draft is kept.
  await liveKeys(k)
  k.seen.promptHeld = true
  keyOf(k, 'k')
  await later()
  k.seen.draft = 'fix'
  k.seen.releasePrompt()
  expect(await landed(k)).toEqual(NOTHING)
  // ...and the warning shows, so the dropped key says why.
  expect(isLiveWarned()).toBe(true)
  // The same with c.
  k.seen.draft = ''
  await liveKeys(k)
  k.seen.promptHeld = true
  keyOf(k, 'c')
  await later()
  k.seen.draft = 'fix'
  k.seen.releasePrompt()
  expect(await landed(k)).toEqual(NOTHING)

  // k when the draw's read worked and the later one fails: it fills, as a press does.
  k.seen.draft = ''
  await liveKeys(k)
  k.seen.draftFails = true
  keyOf(k, 'k')
  expect(await landed(k)).toEqual({ on: [], filled: ['/quorum:run '] })
  k.seen.draftFails = false
})

test('clear offer card: a key outlived by its card fills nothing', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  // After a turn start, a session start or end, or a /clear (each retires the card), then the keys go on.
  await liveKeys(k)
  retireOffer()
  keyOf(k, 'c')
  keyOf(k, 'k')
  expect(await landed(k)).toEqual(WENT_ON('c', 'k'))
  // A k whose read is pending when the card retires fills nothing.
  await liveKeys(k)
  k.seen.promptHeld = true
  keyOf(k, 'k')
  await later()
  retireOffer()
  k.seen.releasePrompt()
  expect(await landed(k)).toEqual(NOTHING)
})

test('clear offer card: the key hook answers without awaiting', async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await liveKeys(k)
  k.seen.promptHeld = true
  const race = await Promise.race([Promise.resolve(keyOf(k, 'c')).then(() => 'answered'), settle().then(() => 'held')])
  expect(race).toBe('answered')
  expect(k.seen.keysOn).toEqual([])
  k.seen.releasePrompt()
  expect(await landed(k)).toEqual({ on: [], filled: ['/clear'] })
})

test("clear offer card: the app's card has native buttons, the fresh start primary, and no terminal rows", async ($, on) => {
  const k = kit(on)
  await $.session.start(START)
  await startTurn($)
  await endTurn($, { answer: answerWith(24, 'app-b') })
  await later()
  if (!CLEAR_APP_CARD) return
  const ui = await $.ui.mount(bandAt(120, 'desktop'))
  const buttons = (await ui.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('clear-offer:')) as { key?: string; props?: { variant?: string; plain?: boolean } }[]
  const boxes = await ui.findAll({ type: 'Box' })
  await ui.unmount()
  expect(buttons.map(b => [b.key?.replace(/^clear-offer:\d+:/, ''), b.props?.variant, b.props?.plain])).toEqual([
    ['clear', 'primary', undefined],
    ['continue', 'secondary', undefined],
  ])
  // A bordered card, not the terminal's plain rows: no block-character bar.
  expect(boxes.some(b => (b.key ?? '').startsWith('clear-offer-card:'))).toBe(true)
  const text = boxes.map(b => b.text).join('\n')
  expect(text).toContain('A good moment to start fresh')
  expect(text).toContain('Keep going')
  expect(text).not.toMatch(/[█░┃]/)
})

test('clear offer card: once /clear is in the prompt the card says so, until the prompt changes', async ($, on) => {
  const k = kit(on)
  k.config = [gateRow(30)]
  await $.session.start(START)
  await showOffer($, 181, 'fill-state')
  for (const surface of ['terminal', 'desktop'] as const) {
    k.seen.draft = ''
    await press($, k, 'clear')
    const ui = await $.ui.mount(bandAt(120, surface))
    expect({ surface, keys: (await choiceKeys(ui)).map(x => x.replace(/^clear-offer:\d+:/, '')) }).toEqual({ surface, keys: ['undo'] })
    const text = (await ui.findAll({ type: 'Box' })).map(b => b.text).join('\n')
    for (const words of ['Press Enter to clear', 'Then Quorum offers to continue', '/clear', '/quorum:run']) expect(text).toContain(words)
    await ui.unmount()
    k.seen.draft = '/clear'
    expect(isLiveCard(await press($, k, 'undo'))).toBe(true)
  }
  // A refused fill leaves the choices up: nothing waits for Enter.
  k.seen.draft = ''
  k.seen.fillAnswer = 'dialog'
  expect(isLiveCard(await press($, k, 'clear'))).toBe(true)
})

// ---- The card right after a clear, before the person types

const readyOf = async ($: Engine, surface: RenderSurface = 'terminal') => {
  const ui = await $.ui.mount(bandAt(120, surface))
  const button = (await ui.findAll({ type: 'Button' })).find(b => b.key === 'ready-card:continue')
  const text = (await ui.findAll({ type: 'Text' })).map(t => t.text).join('\n')
  return { ui, button, text }
}

test('ready card: after a clear the band offers to go on, and the next turn takes it away', async ($, on) => {
  const k = kit(on, { ...TASK, '.tasks/export-csv/state.md': STATE('IN_REVIEW') })
  await $.session.start(START)
  await startTurn($)
  await endTurn($, { answer: answerWith(191, 'export-csv') })
  await later()
  await clearSession($)
  for (const surface of ['terminal', 'desktop'] as const) {
    const { ui, button, text } = await readyOf($, surface)
    expect(text).toContain('export-csv is ready to continue')
    expect(text).toContain('Review, round 2 · nothing is running yet')
    k.seen.draft = ''
    k.seen.filled.length = 0
    expect(button).toBeDefined()
    await ui.press({ key: 'ready-card:continue' })
    await later()
    expect(k.seen.filled).toEqual(['/quorum:run '])
    await ui.unmount()
  }
  await startTurn($)
  const after = await readyOf($)
  expect(after.button).toBeUndefined()
  await after.ui.unmount()
})

test('ready card: none with no task, for a stopped task, or when the session ends another way', async ($, on) => {
  const files: Record<string, string> = {}
  kit(on, files)
  const none = async (name: string, reason: 'clear' | 'resume') => {
    await $.session.start(START)
    await later()
    await $.session.end({ reason, sessionId: 'sess-a', resume: {} as never })
    const { ui, button } = await readyOf($)
    expect({ name, has: button !== undefined }).toEqual({ name, has: false })
    await ui.unmount()
  }
  await none('no task', 'clear')
  Object.assign(files, TASK, { '.tasks/export-csv/state.md': STATE('HALTED') })
  await none('halted', 'clear')
  files['.tasks/export-csv/state.md'] = STATE('PLANNING')
  await none('resume', 'resume')
})

// Fails if a finished review stops putting its next steps above the prompt, or if they stay once the next turn starts.
test('ready card: a review with no task offers its two steps, until the next turn', async ($, on) => {
  const k = kit(on, {})
  await $.session.start(START)
  await startTurn($)
  await endTurn($, { answer: '**Pull request 51 has 1 problem**\n\n2 reviewers · 1 dropped\n\n- Charges twice · `pay.py:88`\n- **Fix them:** `/quorum:review 51 --fix`\n- **Post as comments:** `/quorum:review 51 --comment`' })
  await later()
  for (const surface of ['terminal', 'desktop'] as const) {
    const { ui, text } = await readyOf($, surface)
    for (const words of ['Pull request 51 has 1 problem', '2 reviewers · 1 dropped', 'Comments ask you first.']) expect(text).toContain(words)
    for (const [key, command] of [['continue', '/quorum:review 51 --fix '], ['also', '/quorum:review 51 --comment ']]) {
      k.seen.draft = ''
      k.seen.filled.length = 0
      await ui.press({ key: `ready-card:${key}` })
      await later()
      expect(k.seen.filled).toEqual([command])
    }
    await ui.unmount()
  }
  await startTurn($)
  const after = await readyOf($)
  expect(after.button).toBeUndefined()
  await after.ui.unmount()
})
