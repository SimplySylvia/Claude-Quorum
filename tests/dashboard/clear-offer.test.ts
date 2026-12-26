import { expect, test } from 'claude-code/testing'

import { METER_WIDTH, OFFER_TEXT, meterSvg, offerHead, offerRows, parseClearOffer, savedText, savedWords, type OfferForm, type OfferRow } from '../../hooks/dashboard/model/clear-offer'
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

test('clear offer card: rows fit, and the bar marks the setting', () => {
  for (const form of FORMS)
    for (const columns of [120, 80, 50])
      for (const slug of ['csv-export', long])
        for (const count of [47, 1000])
          for (const state of ['live', 'warned'] as const) {
            const g = offerRows({ count, slug, resume: '/quorum:run', gate: 30, saved: ['state.md', 'rd.md', 'plan.md'] }, form, columns, { state, isPlaced: false })
            const at = `${form} ${columns} ${slug} ${count} ${state}`
            // A choice row counts its width plus 1: the terminal keeps a column at a Button's left.
            for (const r of [...g.head, ...g.clear, ...g.cont]) expect([...textOf(r)].length + 1, `${at}: "${textOf(r)}"`).toBeLessThanOrEqual(columns)
            const head = g.head.map(textOf).join('\n')
            expect(head, at).toContain(`${count} requests in this chat`)
            expect(head, at).toContain('offers start at 30')
            expect(head, at).toContain('✓ Saved: request, plan, progress')
            expect(g.clear.map(textOf).join('\n'), at).toContain('Start fresh')
            expect(g.cont.map(textOf).join('\n'), at).toContain('Keep going')
            expect([...g.clear, ...g.cont].filter(r => /^[ck] {2}/.test(textOf(r))).length, at).toBe(form === 'keys' ? 2 : 0)

            const bar = [...(g.head.map(textOf).find(t => /[█░┃]/.test(t)) ?? '')].filter(c => '█░┃'.includes(c))
            expect(bar.length, at).toBeGreaterThanOrEqual(8)
            expect(bar.indexOf('┃'), at).toBe(Math.floor((30 / Math.max(100, count)) * bar.length))
            // The bar draws N against max(100, N); the setting's ┃ takes the place of one cell.
            const filled = Math.round((count / Math.max(100, count)) * bar.length)
            expect(bar.filter(c => c === '█').length, at).toBe(bar.indexOf('┃') < filled ? filled - 1 : filled)
          }
})

const V = { count: 47, slug: 'csv-export', resume: '/quorum:run', gate: 30, saved: ['state.md', 'rd.md', 'plan.md'] }

test('clear offer card: each state reads as its board', () => {
  expect(offerHead('csv-export', 'live')).toEqual({ title: 'A good moment to start fresh', sub: 'csv-export · nothing is lost' })
  expect(offerHead('csv-export', 'warned')).toEqual({ title: "Your prompt isn't empty", sub: 'Send or remove what you typed, then press again' })
  expect(offerHead('csv-export', 'filled')).toEqual({ title: 'Press Enter to clear', sub: 'Then Quorum offers to continue, with one more press' })
  expect(offerHead('csv-export', 'old')).toEqual({ title: 'A fresh start was offered', sub: 'csv-export · you kept going' })
  const at = (state: 'live' | 'filled' | 'old') => {
    const g = offerRows(V, 'keys', 120, { state, isPlaced: false })
    return Object.fromEntries(Object.entries(g).map(([k, rows]) => [k, rows.map(textOf)]))
  }
  expect(at('old')).toEqual({ head: ['◈ A fresh start was offered', '  csv-export · you kept going'], clear: [], cont: [], undo: [], foot: [] })
  expect(at('filled')).toEqual({
    head: ['◈ Press Enter to clear', '  Then Quorum offers to continue, with one more press', '  1 Clear  /clear', '  2 Continue  /quorum:run'],
    clear: [], cont: [], undo: ['Undo  takes /clear out of your prompt'], foot: [],
  })
  expect(at('live')).toMatchObject({
    clear: ['c  Start fresh   Clears this chat, then picks the task up where it is. Uses fewer tokens.'],
    cont: ["k  Keep going    Stays in this chat. You'll be asked again at the next good moment."],
    foot: ['Either one fills your prompt. You press Enter.'],
  })
})

test('clear offer card: with no size limit the bar has no mark, and the row names the folder', () => {
  const g = offerRows({ ...V, gate: null }, 'keys', 80, { state: 'live', isPlaced: false }).head.map(textOf).join('\n')
  expect(g).not.toMatch(/┃|offers start/)
  expect(g).toContain('✓ Saved in .tasks/csv-export')
})

test('clear offer card: what is saved is said in words, for each moment of the offer', () => {
  const cases: [string[], string[]][] = [
    [['state.md', 'rd.md', 'research.md'], ['request', 'research', 'your choice']],
    [['state.md', 'rd.md', 'research.md', 'plan.md'], ['request', 'plan', 'progress']],
    [['state.md', 'rd.md', 'plan.md', 'proof-final.md'], ['request', 'plan', 'reviews', 'proof']],
    [['state.md', 'rd.md'], ['request', 'progress']],
    [[], []],
  ]
  for (const [found, want] of cases) expect(savedWords(found)).toEqual(want)
  expect(savedText({ ...V, saved: [] })).toBe('Saved in .tasks/csv-export')
})

test("clear offer card: each site's hint names only a route that works", () => {
  const foot = (isPlaced: boolean) => offerRows(V, 'buttons', 120, { state: 'live', isPlaced }).foot.map(textOf).join(' ')
  for (const [isPlaced, own, other] of [[true, OFFER_TEXT.routePlaced, OFFER_TEXT.routeBand], [false, OFFER_TEXT.routeBand, OFFER_TEXT.routePlaced]] as const) {
    if (own === null) expect(foot(isPlaced)).toBe('Either one fills your prompt. You press Enter.')
    else expect(foot(isPlaced)).toContain(own)
    if (other !== null && other !== own) expect(foot(isPlaced)).not.toContain(other)
  }
})

test("clear offer card: the app's meter fills the count and ticks the gate", () => {
  const rects = (svg: string) => [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)"/g)].map(m => [Number(m[1]), Number(m[3])])
  // Track, fill (25 of 100 requests), and the setting's tick at 5 of 100.
  expect(rects(meterSvg(25, 5))).toEqual([[0, METER_WIDTH], [0, METER_WIDTH / 4], [METER_WIDTH / 20, 2]])
  // Over 100 the scale grows with the count, so the fill is full; no gate, no tick.
  expect(rects(meterSvg(150, null))).toEqual([[0, METER_WIDTH], [0, METER_WIDTH]])
})
