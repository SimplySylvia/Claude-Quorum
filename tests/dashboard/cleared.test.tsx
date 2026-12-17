import { expect, test } from 'claude-code/testing'

import { clearedParts, clearedPath, clearedRoom, parseCleared } from '../../hooks/dashboard/cleared'
import { cellWidth, fit } from '../../hooks/dashboard/tree'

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
  const rows = [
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
