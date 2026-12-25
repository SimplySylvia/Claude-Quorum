// The "session cleared" divider's pure model: the path of a session's cleared record (written by libexec/adopt.sh's
// quorum_adopt_record), its parser, and the parts its line is drawn in. No `$` here, so tests can call it directly.

import type { ClearedRecord } from '../../../types'
import { isSessionId } from './map'
import { stripControls } from './run'
import type { TreePart } from './tree'

export type ClearedPart = TreePart & { mono?: boolean }

export const CLEARED_DIR = '.tasks/.cleared-sessions'

// Where `session`'s record is under the repo `root`, or null for an id that isn't a plain session id.
export function clearedPath(root: string, session: string): string | null {
  return isSessionId(session) ? `${root}/${CLEARED_DIR}/${session}` : null
}

// The record's `key value` lines: a key is the text before the first space, its value the rest, and the first line of
// a key wins. No record without a `line` that has text and no control character.
export function parseCleared(text: string): ClearedRecord | null {
  const kv = new Map<string, string>()
  for (const raw of text.split('\n')) {
    const row = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    const sp = row.indexOf(' ')
    const key = sp < 0 ? row : row.slice(0, sp)
    if (key && !kv.has(key)) kv.set(key, sp < 0 ? '' : row.slice(sp + 1))
  }
  const line = kv.get('line')
  if (line === undefined || line.trim() === '' || stripControls(line) !== line) return null
  const digits = (v: string | undefined) => (v !== undefined && /^[0-9]+$/.test(v) ? v : null)
  const at = digits(kv.get('at'))
  return {
    line,
    slug: kv.get('slug') || null,
    stage: kv.get('stage') || null,
    requests: digits(kv.get('requests')),
    moved: kv.get('moved') ?? '',
    by: kv.get('by') ?? '',
    at: at === null ? null : Number(at),
  }
}

type Span = { from: number; to: number; style: Omit<ClearedPart, 'text'> }

// The record's line cut into parts whose texts join to exactly the line. The count and the slug are bold, the command
// after ` · next ` is mono in the task color, and a late note is in the warning color; the rest is plain.
export function clearedParts(r: ClearedRecord): ClearedPart[] {
  const line = r.line
  const spans: Span[] = []
  if (r.requests !== null) {
    const word = `${r.requests} requests`
    const i = line.indexOf(word)
    if (i >= 0) spans.push({ from: i, to: i + word.length, style: { bold: true } })
  }
  if (r.slug !== null) {
    const lead = ` · ${r.slug} carried over`
    const i = line.indexOf(lead)
    if (i >= 0) spans.push({ from: i + 3, to: i + 3 + r.slug.length, style: { bold: true } })
  }
  const nextAt = line.indexOf(' · next ')
  const cmdFrom = nextAt < 0 ? -1 : nextAt + ' · next '.length
  const lates = [' · picked up at your second prompt', ' · found by '].map(w => line.indexOf(w, Math.max(cmdFrom, 0))).filter(i => i >= 0)
  const lateFrom = lates.length > 0 ? Math.min(...lates) : -1
  if (cmdFrom >= 0) {
    const to = lateFrom >= 0 ? lateFrom : line.length
    if (to > cmdFrom) spans.push({ from: cmdFrom, to, style: { mono: true, color: 'claude' } })
  }
  if (lateFrom >= 0) spans.push({ from: lateFrom, to: line.length, style: { color: 'warning' } })

  const parts: ClearedPart[] = []
  let at = 0
  for (const s of spans.sort((a, b) => a.from - b.from)) {
    if (s.from < at) continue
    if (s.from > at) parts.push({ text: line.slice(at, s.from) })
    parts.push({ text: line.slice(s.from, s.to), ...s.style })
    at = s.to
  }
  if (at < line.length) parts.push({ text: line.slice(at) })
  return parts
}

// The columns the line may use: the row's width less two 3-cell rules, the glyph and three gaps.
export const clearedRoom = (columns: number | undefined) => Math.max(10, (columns ?? 120) - 10)
