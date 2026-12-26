// The drawings the app shows and a terminal can't: the plan's order of work, and how its parts talk. Each is one SVG
// document with its own dark background, so it reads the same in a light and a dark app. The rows under a drawing say
// the same thing in words, which is all a terminal shows. No `$` here.

import type { PlanView } from '../../../types'
import { flowGraph, stripControls, waveSummary } from './plan-md.js'

export type Drawing = { source: string; alt: string; width: number; height: number }
type Item = { id: string; tag: string; title: string; isMarked: boolean }
type Edge = { from: string; to: string; label: string; isBack: boolean }

const WIDE = 480, PAD = 14, SIDE = 36, GAP = 12, TALL = 58, BETWEEN = 34
// The most a drawing holds: past it the words are easier to read than the picture.
const MOST = 30
const LOOK = { ground: '#101218', box: '#1b1e27', line: '#5b6172', text: '#eceef4', dim: '#a4aab8', mark: '#2dd4bf' }

const safe = (text: string) => stripControls(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// `text` in at most `lines` lines of about `room` characters, the last one cut with `…`.
export function fold(text: string, room: number, lines: number): string[] {
  const out: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = out.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= room) out[out.length - 1] = `${last} ${word}`
    else out.push(word)
  }
  const kept = out.slice(0, lines)
  if (out.length > lines) kept[lines - 1] = `${kept[lines - 1] ?? ''}…`
  return kept.map(l => (l.length > room ? `${[...l].slice(0, Math.max(1, room - 1)).join('')}…` : l))
}

// Layers of boxes from top to bottom, at most 3 side by side, with an arrow for each edge: straight down to the next row,
// round the left side to a later one so it never looks as if it stops on the way, and dashed round the right side for
// one that goes back up. An edge between marked boxes that follow each other is marked.
function draw(layers: Item[][], edges: Edge[], alt: string, marked: string[]): Drawing | null {
  const count = layers.reduce((n, l) => n + l.length, 0)
  if (count < 2 || count > MOST) return null
  const at = new Map<string, { x: number; y: number; w: number; row: number }>()
  const boxes: string[] = []
  let [y, rows] = [PAD, 0]
  for (const layer of layers) {
    for (let i = 0; i < layer.length; i += 3) {
      const row = layer.slice(i, i + 3)
      const w = Math.min(260, (WIDE - SIDE * 2 - GAP * (row.length - 1)) / row.length)
      const left = (WIDE - w * row.length - GAP * (row.length - 1)) / 2
      row.forEach((item, k) => {
        const x = left + k * (w + GAP)
        at.set(item.id, { x, y, w, row: rows })
        const room = Math.floor((w - 20) / 6.7)
        boxes.push(
          `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${TALL}" rx="9" fill="${LOOK.box}" stroke="${item.isMarked ? LOOK.mark : LOOK.line}" stroke-width="${item.isMarked ? 1.6 : 1}"/>`,
          `<text x="${(x + 10).toFixed(1)}" y="${y + 17}" font-size="10.5" fill="${item.isMarked ? LOOK.mark : LOOK.dim}">${safe(fold(item.tag, Math.floor((w - 20) / 5.8), 1)[0] ?? '')}</text>`,
          ...fold(item.title, room, 2).map((l, j) => `<text x="${(x + 10).toFixed(1)}" y="${y + 33 + j * 15}" font-size="12.5" fill="${LOOK.text}">${safe(l)}</text>`),
        )
      })
      rows++
      y += TALL + (i + 3 < layer.length ? GAP : BETWEEN)
    }
  }
  const height = y - BETWEEN + PAD
  const lines = edges.flatMap(e => {
    const [a, b] = [at.get(e.from), at.get(e.to)]
    if (!a || !b || e.from === e.to) return []
    const isMain = marked.some((m, i) => m === e.from && marked[i + 1] === e.to)
    const look = `fill="none" stroke="${isMain ? LOOK.mark : LOOK.line}" stroke-width="${isMain ? 2 : 1.3}" marker-end="url(#${isMain ? 'm' : 'n'})"`
    const isBack = e.isBack || b.row <= a.row
    if (isBack || b.row - a.row > 1) {
      // The further it goes, the wider it swings, so two of them don't share a line.
      const swing = 14 + Math.min(4, Math.abs(b.row - a.row)) * 9
      const [y1, y2] = [a.y + TALL / 2, b.y + TALL / 2]
      const [x1, x2] = isBack ? [a.x + a.w, b.x + b.w + 3] : [a.x, b.x - 3]
      const out = isBack ? Math.min(WIDE, Math.max(x1, x2) + swing) : Math.max(0, Math.min(x1, x2) - swing)
      return [`<path d="M${x1.toFixed(1)} ${y1}C${out.toFixed(1)} ${y1} ${out.toFixed(1)} ${y2} ${x2.toFixed(1)} ${y2}"${isBack ? ' stroke-dasharray="4 3"' : ''} ${look}/>`]
    }
    const [x1, y1, x2, y2] = [a.x + a.w / 2, a.y + TALL, b.x + b.w / 2, b.y - 3]
    const mid = (y1 + y2) / 2
    return [`<path d="M${x1.toFixed(1)} ${y1}C${x1.toFixed(1)} ${mid} ${x2.toFixed(1)} ${mid} ${x2.toFixed(1)} ${y2}" ${look}/>`]
  })
  const head = (id: string, color: string) => `<marker id="${id}" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="${color}"/></marker>`
  return {
    alt, width: WIDE, height,
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${height}" viewBox="0 0 ${WIDE} ${height}" font-family="system-ui, sans-serif"><defs>${head('n', LOOK.line)}${head('m', LOOK.mark)}</defs><rect width="${WIDE}" height="${height}" rx="12" fill="${LOOK.ground}"/>${lines.join('')}${boxes.join('')}</svg>`,
  }
}

// The plan's steps by wave, with what each waits for. `long`: the longest path, drawn in the accent colour.
export function orderDrawing(v: PlanView, long: number[]): Drawing | null {
  const w = waveSummary(v)
  const layers = w.waves.map(wave => wave.flatMap((n): Item[] => {
    const s = v.plan.steps.find(x => x.n === n)
    return s ? [{ id: String(n), tag: `Step ${n}`, title: s.title, isMarked: long.length > 1 && long.includes(n) }] : []
  }))
  const alt = `The order of work. ${w.line}.${long.length > 1 ? ` The longest path is ${long.join(', ')}.` : ''}`
  return draw(layers, w.edges.map(e => ({ from: String(e.from), to: String(e.to), label: '', isBack: false })), alt, long.map(String))
}

// The plan's parts, those that call first at the top. A part this task adds is marked.
export function partsDrawing(v: PlanView): Drawing | null {
  const g = flowGraph(v.plan.flow)
  const layers: Item[][] = []
  for (const n of g.nodes) (layers[n.column] ??= []).push({ id: n.name, tag: [n.kind, n.new === true ? 'new' : ''].filter(Boolean).join(', '), title: n.name.replace(/`/g, ''), isMarked: n.new === true })
  return draw(layers.filter(Boolean), g.edges.map(e => ({ from: e.from, to: e.to, label: e.label, isBack: e.back })), `How the parts talk: ${g.edges.map(e => `${e.from} to ${e.to}`).join(', ')}.`.replace(/`/g, ''), [])
}
