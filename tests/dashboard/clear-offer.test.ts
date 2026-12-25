import { expect, test } from 'claude-code/testing'

import { APP_BAR_CELLS, METER_WIDTH, OFFER_TEXT, appOffer, meterLegend, meterSvg, offerRows, parseClearOffer, type OfferForm, type OfferRow } from '../../hooks/dashboard/model/clear-offer'
import { CLEAR_OFFER_LINES } from './fixtures/clear-offer'

const offer = (count: string, slug: string, resume2: string, resume3 = resume2) =>
  [
    `This session's context holds ${count} requests. Everything is saved in .tasks/${slug}/.`,
    `To continue with a fresh context: /clear, then ${resume2}`,
    `To keep going as is: ${resume3}`,
  ].join('\n')

const long = 'a'.repeat(30)

test('clear offer card: reads N, the slug and the resume command from the lines', () => {
  const parses: [string, { count: number; slug: string; resume: string }][] = [
    [offer('47', 'csv-export', '/quorum:run'), { count: 47, slug: 'csv-export', resume: '/quorum:run' }],
    [offer('12', 'csv-export', '/quorum:review-loop'), { count: 12, slug: 'csv-export', resume: '/quorum:review-loop' }],
    [
      offer('9', 'csv-export', '/quorum:spec-and-eval csv-export'),
      { count: 9, slug: 'csv-export', resume: '/quorum:spec-and-eval csv-export' },
    ],
    [offer('30', 'v1.2-fix', '/quorum:run'), { count: 30, slug: 'v1.2-fix', resume: '/quorum:run' }],
    [offer('5', long, '/quorum:run'), { count: 5, slug: long, resume: '/quorum:run' }],
  ]
  for (const [text, want] of parses) expect(parseClearOffer(text)).toEqual(want)

  const nulls = [
    offer('47', 'csv-export', '/quorum:spec-and-eval other'),
    offer('47', 'csv-export', '/quorum:run', '/quorum:review-loop'),
    offer('47', 'a/b', '/quorum:run'),
    offer('47', 'Fix-1', '/quorum:run'),
    offer('many', 'csv-export', '/quorum:run'),
  ]
  for (const text of nulls) expect(parseClearOffer(text)).toBeNull()
})

test('clear offer card: parses the lines clear-offer.md prints', () => {
  const lines = CLEAR_OFFER_LINES.replaceAll('<N>', '47').replaceAll('<slug>', 'csv-export').replaceAll('<resume>', '/quorum:run')
  expect(parseClearOffer(`Built the thing.\n${lines}`)).toEqual({ count: 47, slug: 'csv-export', resume: '/quorum:run' })
})

const textOf = (r: OfferRow) => r.parts.map(p => p.text).join('')
const FORMS: OfferForm[] = ['keys', 'buttons', 'app']

test('clear offer card: rows fit with whole commands', () => {
  const resumes = ['/quorum:run', `/quorum:spec-and-eval ${long}`]
  const live = { isLive: true, isWarned: false, isPlaced: false }
  for (const form of FORMS)
    for (const columns of [80, 50])
      for (const resume of resumes)
        for (const count of [47, 1000]) {
          const slug = resume === '/quorum:run' ? 'csv-export' : long
          const v = { count, slug, resume, gate: 30, saved: ['state.md', 'rd.md', 'research.md'] }
          const g = offerRows(v, form, columns, live)
          const all = [...g.head, ...g.clear, ...g.cont, ...g.foot].map(textOf)
          const at = `${form} ${columns} ${resume} ${count}`

          const joined = g.head.map(textOf).join('\n')
          expect(joined, at).toContain('A good place to clear')
          expect(joined, at).toContain(`${count} requests`)
          expect(joined, at).toContain('gate 30')
          expect(joined, at).toContain('✓ state.md, rd.md, research.md')
          expect(g.clear.map(textOf).join('\n'), at).toContain('Clear now')
          expect(g.cont.map(textOf).join('\n'), at).toContain('Continue as is')

          // A choice row counts its width plus 1: the terminal keeps a column at a Button's left.
          for (const r of [...g.head, ...g.clear, ...g.cont]) {
            const t = textOf(r)
            if ([...t].length + 1 <= columns) continue
            expect(columns, `${at}: "${t}"`).toBe(50)
            expect(t.trim(), at).toBe(resume)
          }
          for (const t of all) if (columns === 80) expect([...t].length, `${at}: "${t}"`).toBeLessThanOrEqual(80)

          const clearRows = g.clear.map(textOf)
          const contRows = g.cont.map(textOf)
          expect(clearRows.filter(t => t.includes('/clear')).length, at).toBe(1)
          expect(clearRows.some(t => t.includes(resume)), at).toBe(true)
          expect(contRows.some(t => t.includes(resume)), at).toBe(true)
          if (resume === '/quorum:run' && columns === 80) expect(clearRows[0], at).toContain(`/clear, then ${resume}`)
          if (resume === '/quorum:run' && columns === 50) {
            expect(clearRows.find(t => t.includes('/clear'))?.includes(resume), at).toBe(false)
            expect(clearRows).toContain('   /clear, then')
          }

          const ctx = g.head.map(textOf).find(t => t.startsWith('Context'))!
          const bar = [...ctx].filter(c => '█░┃'.includes(c))
          expect(bar.length, at).toBeGreaterThanOrEqual(8)
          expect(bar.indexOf('┃'), at).toBe(Math.floor((30 / Math.max(100, count)) * bar.length))
          // Requirement 6: the bar draws N against max(100, N); the gate's ┃ takes the place of one cell.
          const filled = Math.round((count / Math.max(100, count)) * bar.length)
          expect(bar.filter(c => c === '█').length, at).toBe(bar.indexOf('┃') < filled ? filled - 1 : filled)

          const keyed = [...g.clear, ...g.cont].filter(r => /^[ck]  /.test(textOf(r))).map(textOf)
          if (form === 'keys') {
            expect(g.clear[0] && textOf(g.clear[0]), at).toMatch(/^c {2}Clear now/)
            expect(g.cont[0] && textOf(g.cont[0]), at).toMatch(/^k {2}Continue as is/)
          } else expect(keyed, at).toEqual([])
        }
})

test('clear offer card: rows by site, gate and state', () => {
  const v = { count: 47, slug: 'csv-export', resume: '/quorum:run', gate: 30, saved: [] as string[] }
  const live = { isLive: true, isWarned: false, isPlaced: false }
  const foot = (isPlaced: boolean) => offerRows(v, 'buttons', 80, { ...live, isPlaced }).foot.map(textOf).join(' ')

  // Each site's own route; a route the probe did not find to work is never printed.
  for (const [isPlaced, own, other] of [[true, OFFER_TEXT.routePlaced, OFFER_TEXT.routeBand], [false, OFFER_TEXT.routeBand, OFFER_TEXT.routePlaced]] as const) {
    const f = foot(isPlaced)
    if (own === null) expect(f).toContain('Each button puts its command in the prompt')
    else expect(f).toContain(own)
    if (other !== null && other !== own) expect(f).not.toContain(other)
  }

  const bare = offerRows({ ...v, gate: null }, 'keys', 80, live)
  const ctx = bare.head.map(textOf).find(t => t.startsWith('Context'))!
  expect(ctx).not.toContain('┃')
  expect(ctx).not.toContain('gate')
  expect(bare.head.map(textOf).join('\n')).toContain('Saved    .tasks/csv-export/')

  const idle = offerRows(v, 'keys', 80, { ...live, isLive: false, isWarned: true })
  expect([idle.clear, idle.cont, idle.foot]).toEqual([[], [], []])
  expect(idle.head.length).toBeGreaterThan(0)

  const warned = offerRows(v, 'app', 80, { ...live, isWarned: true })
  expect(warned.foot.map(textOf).join(' ')).toContain(OFFER_TEXT.warn)
})

test("clear offer card: the app's card, after the mockup's card", () => {
  const v = { count: 24, slug: 'max-command', resume: '/quorum:run', gate: 2, saved: ['state.md', 'research.md'] }
  const a = appOffer(v, { isLive: true, isWarned: false })
  expect([a.eyebrow, a.title, a.count, a.gate, a.saved]).toEqual(['max-command', OFFER_TEXT.title, 24, 2, ['state.md', 'research.md']])
  // The bar is the same scale as the terminal's, with the gate's cell marked.
  expect(a.bar.cells).toBe(APP_BAR_CELLS)
  expect(a.bar.mark).toBe(0)
  expect(a.bar.filled).toBe(Math.round((24 / 100) * APP_BAR_CELLS))
  // Two choices side by side, the fresh context first and recommended, each naming its command.
  expect(a.choices.map(c => [c.key, c.head, c.isRec, c.button, c.cmd])).toEqual([
    ['clear', 'Fresh context', true, 'Clear now', '/clear'],
    ['cont', 'Keep going', false, 'Continue as is', '/quorum:run'],
  ])
  expect(a.choices[0]?.how).toContain('/clear, then /quorum:run')
  expect(a.hint).toBe(OFFER_TEXT.appClick)
  expect(a.warn).toBe(null)
  // An old card keeps what the offer was and draws no choices; a warned one says so.
  expect(appOffer(v, { isLive: false, isWarned: false }).choices).toEqual([])
  expect(appOffer(v, { isLive: true, isWarned: true }).warn).toBe(OFFER_TEXT.warn)
  expect(appOffer({ ...v, gate: null }, { isLive: true, isWarned: false }).bar.mark).toBe(null)
})

test("clear offer card: the app's meter fills the count and ticks the gate", () => {
  const rects = (svg: string) => [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)"/g)].map(m => [Number(m[1]), Number(m[3])])
  // Track, fill (24 of 100 requests), and the gate's tick at 2 of 100.
  expect(rects(meterSvg(24, 2))).toEqual([[0, METER_WIDTH], [0, 48], [4, 2]])
  // Over 100 the scale grows with the count, so the fill is full; no gate, no tick.
  expect(rects(meterSvg(150, null))).toEqual([[0, METER_WIDTH], [0, METER_WIDTH]])
})

test("clear offer card: the meter's legend names each mark", () => {
  expect(meterLegend(20, 2).map(l => [l.key, l.icon, l.text])).toEqual([
    ['count', 'message_square', '20 requests in this context'],
    ['gate', 'target', 'gate 2: offers start here'],
    ['scale', 'scale', 'bar runs to 100'],
  ])
  // The count's icon takes the fill's amber, the gate's the tick's grey; no gate, no gate item; the scale grows.
  expect(meterLegend(20, 2).map(l => l.color)).toEqual(['#e0a030', '#9a9a9a', '#9a9a9a'])
  expect(meterLegend(140, null).map(l => [l.key, l.text])).toEqual([['count', '140 requests in this context'], ['scale', 'bar runs to 140']])
})
