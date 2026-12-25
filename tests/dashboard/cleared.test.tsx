import { expect, mock, test } from 'claude-code/testing'
import type { On, UiPlaceResult } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import { clearedParts, clearedPath, clearedRoom, parseCleared } from '../../hooks/dashboard/model/cleared'
import { cellWidth, fit } from '../../hooks/dashboard/model/tree'
import { settle, world } from './fixtures/world'

const rec = (...rows: string[]) => rows.join('\n') + '\n'

test('parseCleared reads each key as the record gives it', () => {
  const rows: Array<[string, (r: ReturnType<typeof parseCleared>) => unknown, unknown]> = [
    ['by quorum-run enter', r => r?.by, 'quorum-run enter'],
    ['by first-prompt\r', r => r?.by, 'first-prompt'],
    ['line second\nline', r => r?.line, 'first'],
    ['requests 2', r => r?.requests, '2'],
    ['requests 2x', r => r?.requests, null],
    ['at 7', r => r?.at, 7],
    ['at 1x', r => r?.at, null],
    ['at ', r => r?.at, null],
  ]
  for (const [row, pick, want] of rows) {
    const text = row.startsWith('line second') ? rec('line first', 'line second') : rec('line L', row)
    expect({ row, got: pick(parseCleared(text)) }).toEqual({ row, got: want })
  }
})

test('parseCleared gives no record for no line, an empty line, or a control character', () => {
  for (const text of [rec('slug demo'), rec('line '), rec('line a\u0007b'), rec('line a\u009bb')]) {
    expect({ text, got: parseCleared(text) }).toEqual({ text, got: null })
  }
})

test('clearedPath names only this session\'s record and refuses a bad id', () => {
  expect(['../x', 'a/b', ''].map(s => clearedPath('/repo', s))).toEqual([null, null, null])
  expect(clearedPath('/repo', 'sess-1')).toBe('/repo/.tasks/.cleared-sessions/sess-1')
})

test('clearedParts joins to the line and styles count, slug, command and late note', () => {
  const base = 'Cleared 2 requests · demo carried over at BUILDING · next /quorum:run'
  const mk = (line: string, extra: Record<string, string> = {}) => parseCleared(rec(`line ${line}`, ...Object.entries(extra).map(([k, v]) => `${k} ${v}`)))!
  const rows: Array<{ line: string; extra: Record<string, string>; styled: string[] }> = [
    { line: base, extra: { slug: 'demo', requests: '2' }, styled: ['2 requests', 'demo', '/quorum:run'] },
    { line: `${base} · picked up at your second prompt`, extra: { slug: 'demo', requests: '2' }, styled: ['2 requests', 'demo', '/quorum:run', ' · picked up at your second prompt'] },
    { line: `${base} · found by quorum-run enter`, extra: { slug: 'demo', requests: '2' }, styled: ['2 requests', 'demo', '/quorum:run', ' · found by quorum-run enter'] },
    { line: 'Cleared the context · map m carried over · next /quorum:map m', extra: {}, styled: ['/quorum:map m'] },
    { line: 'Cleared the context · demo carried over at BUILDING · next /quorum:run', extra: { requests: '2' }, styled: ['/quorum:run'] },
  ]
  for (const row of rows) {
    const parts = clearedParts(mk(row.line, row.extra))
    expect(parts.map(p => p.text).join('')).toBe(row.line)
    expect(parts.filter(p => p.bold || p.mono || p.color).map(p => p.text)).toEqual(row.styled)
  }
  const late = clearedParts(mk(`${base} · found by x`, { slug: 'demo', requests: '2' }))
  expect(late.map(p => ({ t: p.text, b: p.bold, m: p.mono, c: p.color })).filter(p => p.b || p.m || p.c)).toEqual([
    { t: '2 requests', b: true, m: undefined, c: undefined },
    { t: 'demo', b: true, m: undefined, c: undefined },
    { t: '/quorum:run', b: undefined, m: true, c: 'claude' },
    { t: ' · found by x', b: undefined, m: undefined, c: 'warning' },
  ])
})

test('a long line is cut to the width given, on one line', () => {
  const line = 'Cleared 12 requests · a-rather-long-slug carried over at BUILDING · next /quorum:run'
  const text = fit(clearedParts(parseCleared(rec(`line ${line}`, 'slug a-rather-long-slug', 'requests 12'))!), 30).map(p => p.text).join('')
  expect(cellWidth(text)).toBeLessThanOrEqual(30)
  expect(text).not.toContain('\n')
  expect(text.endsWith('…')).toBe(true)
  expect(line.startsWith(text.slice(0, -1))).toBe(true)
})

test('clearedRoom leaves room for the rules and the glyph', () => {
  expect([undefined, 5, 100].map(clearedRoom)).toEqual([110, 10, 90])
})

// The mod tests (step 6). `world` is the engine beneath; this adds what placing needs: `st.surfaces` is what
// `$.session.surfaces()` answers, `st.placed` each id `$.ui.place` was given, answered as `st.place` says (`held`: when
// the test calls a resolver in `st.releases`), `st.logs` each `$.ui.log` text, and a beneath `prompt.submit` that waits
// for `st.gate` (when set), then runs `st.inside`.
type Place = 'placed' | 'unplaced' | 'throw' | 'held'
function arena(on: On, files: Record<string, string>, o: { clock?: false } = {}) {
  const seen = world(on, files, '/repo', {}, [], o)
  const st = {
    seen, surfaces: ['terminal', 'desktop'] as string[], placed: [] as string[], place: 'placed' as Place, releases: [] as (() => void)[], logs: [] as string[],
    gate: null as Promise<void> | null, inside: null as (() => void) | null,
  }
  on('session.surfaces', () => ({ value: st.surfaces as never }))
  on('ui.log', (_, e) => { st.logs.push(e.text); return { value: undefined } })
  on('ui.place', (_, e) => {
    st.placed.push(e.id)
    if (st.place === 'throw') throw new Error('place: test')
    if (st.place === 'unplaced') return { value: { isPlaced: false as const, reason: 'no room' } satisfies UiPlaceResult }
    if (st.place === 'held') return new Promise<{ value: UiPlaceResult }>(resolve => { st.releases.push(() => resolve({ value: { isPlaced: true, requestId: 'r' } })) })
    return { value: { isPlaced: true as const, requestId: 'r' } satisfies UiPlaceResult }
  })
  on('prompt.submit', async (_, e) => {
    if (st.gate) await st.gate
    st.inside?.()
    return { text: e.text }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  return st
}
type Arena = ReturnType<typeof arena>
const LINE = 'Cleared 2 requests · demo carried over at BUILDING · next /quorum:run · picked up at your second prompt'
const recordOf = (at: number | null, line = LINE) => rec(`line ${line}`, 'slug demo', 'stage BUILDING', 'requests 2', 'moved active', 'by second-prompt', ...(at === null ? [] : [`at ${at}`]))
const dir = '.tasks/.cleared-sessions'
const start = ($: Engine, st: Arena, id: string) => { st.seen.session = id; return $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true }) }
// The place answer, its atom writes and the log come a few turns of the event loop after the call.
const later = async () => { for (let i = 0; i < 5; i++) await settle() }
const turn = ($: Engine) => $.turn.start({ text: '', turnId: 'x' })
const end = ($: Engine) => $.turn.complete({ turnId: 'x', answer: '', durationMs: 1, isAborted: false, reason: 'answer' })
const submit = ($: Engine) => $.prompt.submit({ text: 'hello', origin: { kind: 'composer' }, wait: false })
const placedProps = (id: string, plugin = 'quorum') => ({ plugin: 'quorum', component: 'Placed', props: { id, plugin } }) as const
const rowTexts = async (ui: { findAll: (q: { type: 'Text' }) => Promise<{ text?: string }[]> }) => (await ui.findAll({ type: 'Text' })).map(t => t.text)

test('with a record and a desktop surface, one place call after prompt.submit\'s next(e)', async ($, on) => {
  const files: Record<string, string> = {}
  const st = arena(on, files)
  await start($, st, 'sess-c1')
  let open = () => {}
  st.gate = new Promise<void>(resolve => { open = resolve })
  st.inside = () => { files[`${dir}/sess-c1`] = recordOf(5) }
  const sent = submit($)
  await settle()
  expect(st.placed).toEqual([])
  open()
  await sent
  await settle()
  expect(st.placed).toEqual(['cleared-sess-c1'])
})

test('terminal alone or no record places nothing and logs nothing', async ($, on) => {
  const files: Record<string, string> = { [`${dir}/sess-c2`]: recordOf(5) }
  const st = arena(on, files)
  st.surfaces = ['terminal']
  await start($, st, 'sess-c2')
  await settle()
  expect([st.placed, st.logs]).toEqual([[], []])

  st.surfaces = ['terminal', 'desktop']
  st.seen.session = 'sess-c2b'
  const before = st.logs.length
  await turn($)
  await settle()
  expect([st.placed, st.logs.length - before]).toEqual([[], 0])
})

test('refreshes, a turn\'s end and a re-read place once', async ($, on) => {
  const st = arena(on, { [`${dir}/sess-c3`]: recordOf(5) })
  await start($, st, 'sess-c3')
  await settle()
  for (const go of [() => $.command.run({ command: 'quorum-dashboard', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } }), () => $.command.run({ command: 'quorum-dashboard', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } }), () => end($), () => turn($)]) {
    await go()
    await settle()
  }
  expect(st.placed).toEqual(['cleared-sess-c3'])
})

test('two checks started together place once', async ($, on) => {
  const files: Record<string, string> = {}
  const st = arena(on, files)
  await start($, st, 'sess-c4')
  await settle()
  files[`${dir}/sess-c4`] = recordOf(5)
  st.place = 'held'
  const a = turn($)
  const b = $.command.run({ command: 'quorum-dashboard', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  await settle()
  for (const go of st.releases.splice(0)) go()
  await Promise.all([a, b])
  await settle()
  for (const go of st.releases.splice(0)) go()
  await settle()
  expect(st.placed).toEqual(['cleared-sess-c4'])
})

test('two checks both waiting on the record read place once', async ($, on) => {
  const files: Record<string, string> = {}
  const st = arena(on, files)
  await start($, st, 'sess-c4b')
  await settle()
  files[`${dir}/sess-c4b`] = recordOf(5)
  let open = () => {}
  st.seen.readGate = new Promise<void>(resolve => { open = resolve })
  const a = turn($)
  const b = turn($)
  for (let i = 0; i < 10 && st.seen.readsWaiting < 2; i++) await settle()
  expect(st.seen.readsWaiting).toBe(2)
  open()
  await Promise.all([a, b])
  await later()
  expect(st.placed).toEqual(['cleared-sess-c4b'])
})

test('a record that appears after the first check places at the next check', async ($, on) => {
  const files: Record<string, string> = {}
  const st = arena(on, files)
  await start($, st, 'sess-c5')
  await turn($)
  await settle()
  expect(st.placed).toEqual([])
  files[`${dir}/sess-c5`] = recordOf(5)
  await end($)
  await settle()
  expect(st.placed).toEqual(['cleared-sess-c5'])
})

test('a new session id with its own record places a second row', async ($, on) => {
  const st = arena(on, { [`${dir}/sess-c2x`]: recordOf(5), [`${dir}/sess-c3x`]: recordOf(5) })
  await start($, st, 'sess-c2x')
  await settle()
  st.seen.session = 'sess-c3x'
  await turn($)
  await settle()
  expect(st.placed).toEqual(['cleared-sess-c2x', 'cleared-sess-c3x'])
})

test('a record seen first with only the terminal places nothing after an app attaches', async ($, on) => {
  const st = arena(on, { [`${dir}/sess-c7`]: recordOf(5) })
  st.surfaces = ['terminal']
  await start($, st, 'sess-c7')
  await settle()
  st.surfaces = ['terminal', 'desktop']
  await turn($)
  await end($)
  await settle()
  expect(st.placed).toEqual([])
})

test('a record from before the load second, or with no at, places nothing; one from that second places; each session start sets the load second', async ($, on) => {
  const files: Record<string, string> = {}
  const st = arena(on, files, { clock: false })
  const clock = mock.clock(on, { now: 500 })
  const row = async (id: string, at: number | null) => {
    files[`${dir}/${id}`] = recordOf(at)
    await start($, st, id)
    await settle()
  }
  // Load second 0: no `at` places nothing, `at 0` places.
  await row('sess-c8a', null)
  expect(st.placed).toEqual([])
  await row('sess-c8b', 0)
  expect(st.placed).toEqual(['cleared-sess-c8b'])
  // Load second 1 (1.5 s floored): `at 0` places nothing, `at 1` places.
  await clock.set(1500)
  await row('sess-c8c', 0)
  expect(st.placed).toEqual(['cleared-sess-c8b'])
  await row('sess-c8d', 1)
  expect(st.placed).toEqual(['cleared-sess-c8b', 'cleared-sess-c8d'])
})

test('only this session\'s record is read', async ($, on) => {
  const files: Record<string, string> = { [`${dir}/other-1`]: recordOf(5), [`${dir}/.sess-c9.tmp`]: recordOf(5), [`${dir}/sess-c9`]: recordOf(5) }
  const st = arena(on, files)
  await start($, st, 'sess-c9')
  await settle()
  const under = st.seen.fileReads.filter(p => p.includes('.cleared-sessions'))
  expect(under.every(p => p === `/repo/${dir}/sess-c9`)).toBe(true)
  expect(st.seen.reads.includes('/repo/.tasks/.cleared-sessions')).toBe(false)
  expect(st.placed).toEqual(['cleared-sess-c9'])

  // Another id's record alone places nothing.
  st.seen.session = 'sess-c9b'
  await turn($)
  await settle()
  expect(st.placed).toEqual(['cleared-sess-c9'])
})

test('the row draws a rule, the glyph, the styled line and a rule, with theme colors only', async ($, on) => {
  const st = arena(on, { [`${dir}/sess-c10`]: recordOf(5) })
  await start($, st, 'sess-c10')
  await settle()
  const ui = await $.ui.mount({ ...placedProps('cleared-sess-c10'), surface: 'desktop', viewport: { columns: 140, rows: 30 } } as never)
  const texts = (await rowTexts(ui as never)).filter(t => t !== undefined)
  expect(texts[0]).toMatch(/^─+$/)
  expect(texts[1]).toBe('⌫')
  expect(texts[2]).toBe(LINE)
  expect(texts[texts.length - 1]).toMatch(/^─+$/)
  const drawn = await ui.drawn()
  const types = new Set<string>()
  const walk = (n: unknown): void => {
    if (typeof n !== 'object' || n === null) return
    const { type, children } = n as { type?: string; children?: unknown[] }
    if (typeof type === 'string') types.add(type)
    for (const c of children ?? []) walk(c)
  }
  walk(drawn)
  expect([...types].sort()).toEqual(['Box', 'Text'])
  expect(JSON.stringify(drawn)).not.toMatch(/#[0-9a-fA-F]{3}|rgb/)
  const nodes = await ui.findAll({ type: 'Text' })
  const props = (text: string) => (nodes.find(n => n.text === text) as { props?: Record<string, unknown> } | undefined)?.props
  expect(props('2 requests')).toMatchObject({ bold: true })
  expect(props('demo')).toMatchObject({ bold: true })
  expect(props('/quorum:run')).toMatchObject({ mono: true, color: 'claude' })
  expect(props(' · picked up at your second prompt')).toMatchObject({ color: 'warning' })
  await ui.unmount()
})

test('a row stored before a reload draws from the stored value alone', async ($, on) => {
  const st = arena(on, {})
  st.seen.session = 'sess-c20'
  type Read = { value: { value: unknown; version: number } }
  const record = parseCleared(recordOf(5))
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.get', { plugin: 'quorum', key: 'cleared' }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<Read>) => {
    const r = await next(e)
    return { value: { value: { shape: 'cleared-1', value: { session: 'sess-c20', record, isPlaced: true } }, version: r.value.version } }
  })
  const ui = await $.ui.mount({ ...placedProps('cleared-sess-c20'), surface: 'desktop', viewport: { columns: 140, rows: 30 } } as never)
  const texts = (await rowTexts(ui as never)).filter(t => t !== undefined)
  expect(texts.slice(1, 3)).toEqual(['⌫', LINE])
  expect(texts).not.toContain('engine')
  await ui.unmount()
})

test('the row fits the width it is given', async ($, on) => {
  const long = `Cleared 2 requests · ${'x'.repeat(60)}`
  const st = arena(on, { [`${dir}/sess-c11`]: recordOf(5, long) })
  await start($, st, 'sess-c11')
  await settle()
  const bare = await $.ui.mount({ ...placedProps('cleared-sess-c11'), surface: 'desktop' } as never)
  const rules = (await rowTexts(bare as never)).filter(t => t !== undefined && /^─+$/.test(t))
  expect(rules.length).toBe(2)
  await bare.unmount()
  const narrow = await $.ui.mount({ ...placedProps('cleared-sess-c11'), surface: 'desktop', viewport: { columns: 40, rows: 30 } } as never)
  const texts = (await rowTexts(narrow as never)).filter(t => t !== undefined)
  const line = texts[2] ?? ''
  expect(cellWidth(line)).toBeLessThanOrEqual(clearedRoom(40))
  expect(line.endsWith('…')).toBe(true)
  await narrow.unmount()
})

test('on the terminal, our row draws nothing', async ($, on) => {
  const st = arena(on, { [`${dir}/sess-c12`]: recordOf(5) })
  await start($, st, 'sess-c12')
  await settle()
  const ui = await $.ui.mount({ ...placedProps('cleared-sess-c12'), surface: 'terminal' } as never)
  expect(await ui.findAll({ type: 'Text' })).toEqual([])
  await ui.unmount()
})

test('another plugin\'s row and another id pass to next(e)', async ($, on) => {
  const st = arena(on, { [`${dir}/sess-c13`]: recordOf(5) })
  await start($, st, 'sess-c13')
  await settle()
  for (const [id, plugin] of [['cleared-sess-c13', 'other'], ['cleared-other', 'quorum']] as const) {
    const ui = await $.ui.mount({ ...placedProps(id, plugin), surface: 'desktop' } as never)
    expect(await rowTexts(ui as never)).toEqual(['engine'])
    await ui.unmount()
  }
})

test('an unplaced or throwing place draws nothing more and logs the reason', async ($, on) => {
  const st = arena(on, { [`${dir}/sess-c14`]: recordOf(5), [`${dir}/sess-c15`]: recordOf(5) })
  st.place = 'unplaced'
  await start($, st, 'sess-c14')
  await later()
  expect(st.logs.join('\n')).toContain('cleared divider not placed: no room')
  expect(st.logs.some(l => l.startsWith('quorum:'))).toBe(false)
  let ui = await $.ui.mount({ ...placedProps('cleared-sess-c14'), surface: 'desktop' } as never)
  expect(await rowTexts(ui as never)).toEqual(['engine'])
  await ui.unmount()
  st.place = 'throw'
  st.seen.session = 'sess-c15'
  await turn($)
  await later()
  // The engine words a throw its own way, so the second log is counted, not read.
  expect(st.logs.filter(l => l.startsWith('cleared divider not placed: ')).length).toBe(2)
  ui = await $.ui.mount({ ...placedProps('cleared-sess-c15'), surface: 'desktop' } as never)
  expect(await rowTexts(ui as never)).toEqual(['engine'])
  await ui.unmount()
})

test('cleared check reads .git once per session id', async ($, on) => {
  const st = arena(on, {})
  await start($, st, 'sess-r1')
  await settle()
  expect(st.seen.reads).toContain(`/repo/${dir}/sess-r1`)
  await turn($)
  await settle()
  const before = st.seen.reads.length
  await turn($)
  await settle()
  const added = st.seen.reads.slice(before)
  expect(added.filter(p => p.endsWith('/.git') || p.endsWith('/commondir'))).toEqual([])
  // The second check ran: it read the record path again, so the empty list above is not vacuous.
  expect(added).toContain(`/repo/${dir}/sess-r1`)
})

test('a session start works the cleared path out again', async ($, on) => {
  const files: Record<string, string> = {}
  const st = arena(on, files)
  await start($, st, 'sess-r2')
  await settle()
  expect(st.seen.reads).toContain('/repo/.git')
  expect(st.seen.reads).toContain(`/repo/${dir}/sess-r2`)
  expect(st.placed).toEqual([])
  files['/repo/.git'] = 'gitdir: /main/.git/worktrees/w'
  files['/main/.git/worktrees/w/commondir'] = '../..'
  files[`/main/${dir}/sess-r2`] = recordOf(1)
  await start($, st, 'sess-r2')
  await settle()
  expect(st.placed).toEqual(['cleared-sess-r2'])
})

test('cleared check of a non-plain id reads no file', async ($, on) => {
  const st = arena(on, {})
  await start($, st, 'sess-r3')
  await settle()
  st.seen.session = '../x'
  const before = st.seen.reads.length
  await turn($)
  await settle()
  expect(st.seen.reads.slice(before)).toEqual([])
})
