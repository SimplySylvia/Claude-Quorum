// The shape every new panel page is made of: blocks, each a heading over rows. A page's words are worked out here and in
// the page's own model file, and draw/blocks.tsx draws them, so the panels read alike. No `$` here.

import { MARK } from './marks'
import type { Mark } from './marks'
import { wrapWhole } from './map'
import { stripControls } from './run'
import { cellWidth, cutEnd } from './tree'

// What a press of a row or its button does: put a command in the prompt, show another page of the panel, bring another
// panel forward, open a file's own page in the Files panel, or put the
// comments not sent yet in the prompt.
export type Press = { kind: 'fill'; command: string } | { kind: 'page'; page: 'task' | 'home' | 'folder' } | { kind: 'panel'; id: string } | { kind: 'file'; key: string } | { kind: 'comments' }

// A row: its mark (`todo` for one that hasn't happened, `again` for one being looked at again) or tag, its text, a dim
// line under it, a short fact at the right edge, and its button. `fold`: the row opens and closes, kept in the panels'
// folds under `key`. `press`: pressing the row itself does this. `indent`: the columns it starts in from the left.
export type RowMark = Mark | 'todo' | 'again'
export type Row = { mark?: RowMark; tag?: string; text: string; sub?: string; right?: string; button?: { label: string; press: Press }; isDim?: boolean; fold?: { key: string; isOpen: boolean }; press?: Press; indent?: number }

// `note`: a dim sentence after the rows. `isCard`: a border in the colour of `mark`, for the block that needs the person.
export type Block = { key: string; title: string; right?: string; rows: Row[]; note?: string; isCard?: boolean; buttons?: { label: string; press: Press; isMain?: boolean }[] }

export const ROW_MARK: Record<RowMark, { glyph: string; color: string }> = {
  ...MARK,
  todo: { glyph: '○', color: 'inactive' },
  again: { glyph: '↻', color: 'warning' },
}

// A row's lines at `width` columns: `text` wrapped whole beside its mark or tag, its first line cut short of the fact at
// the right edge, and `sub` under it. A fact too wide to sit beside the text goes under it, before `sub`.
export function rowLines(row: Row, width: number): { lead: string; lines: string[]; right: string; subs: string[] } {
  const lead = `${' '.repeat(row.indent ?? 0)}${row.fold ? (row.fold.isOpen ? '▾ ' : '▸ ') : ''}${row.mark ? `${ROW_MARK[row.mark].glyph} ` : row.tag ? `${row.tag.padEnd(4)} ` : ''}`
  const room = Math.max(8, width - cellWidth(lead))
  const right = row.right ?? ''
  const isBeside = right !== '' && cellWidth(right) <= Math.max(0, Math.floor(room / 2))
  const lines = wrapWhole(row.text, isBeside ? room - cellWidth(right) - 1 : room, room)
  const subs = [...(right !== '' && !isBeside ? [right] : []), ...(row.sub ? [row.sub] : [])].flatMap(s => wrapWhole(s, room, room))
  return { lead, lines: lines.length > 0 ? lines : [''], right: isBeside ? right : '', subs: subs.map(s => cutEnd(s, room)) }
}

// `items` as rows, the ones past `max` as one row that says how many are left, and where they are.
export function capped(rows: Row[], max: number, where = ''): Row[] {
  return rows.length <= max ? rows : [...rows.slice(0, max - 1), { mark: 'todo', text: `${rows.length - max + 1} more${where ? `, ${where}` : ''}`, isDim: true }]
}

// The blocks that have something to say, their words without control bytes: a task's files can hold anything.
export const filled = (blocks: (Block | null)[]): Block[] => blocks
  .filter((b): b is Block => b !== null && (b.rows.length > 0 || Boolean(b.note) || (b.buttons?.length ?? 0) > 0))
  .map(b => ({ ...b, title: stripControls(b.title), rows: b.rows.map(cleanRow) }))
const cleanRow = (r: Row): Row => ({
  ...r, text: stripControls(r.text), ...(r.sub === undefined ? {} : { sub: stripControls(r.sub) }), ...(r.right === undefined ? {} : { right: stripControls(r.right) }),
})
