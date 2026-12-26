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

// The record's line cut into parts whose texts join to exactly the line: what happened (`Chat cleared`) is bold, and a
// command at the line's end (`found when you ran /quorum:build`) is mono in the task color; the rest is plain.
export function clearedParts(r: ClearedRecord): ClearedPart[] {
  const [, what = '', rest = '', command = ''] = /^([^·]*?)( ·.*?)?(\/quorum:\S+)?$/.exec(r.line) ?? ['', '', r.line, '']
  const parts: ClearedPart[] = [{ text: what, bold: true }, { text: rest }, { text: command, mono: true, color: 'claude' }]
  return parts.filter(p => p.text !== '')
}

// The columns the line may use: the row's width less two 3-cell rules, the glyph and three gaps.
export const clearedRoom = (columns: number | undefined) => Math.max(10, (columns ?? 120) - 10)
