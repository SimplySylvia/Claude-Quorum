import { expect, test } from 'claude-code/testing'

import { OFFER_TEXT, offerRows, parseClearOffer, type OfferForm, type OfferRow } from '../../hooks/dashboard/clear-offer'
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
