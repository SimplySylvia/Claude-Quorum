// The Plan pane's model, re-exported from plan-md.js under its old names, so the pane and plan.html count with one
// model; fileHref, the Plan tab's file:// link to plan.html; and the approval frame's rows and cut, the summary of the
// plan drawn above the plan skill's approval question.

import type { PlanNote, PlanView } from '../../../types'
import { wrapWhole } from './map'
import { checksRows, fileCounts, findingCounts, plain, plural, reviewGap, riskRows, slashes, stepList } from './plan-md.js'
import { stripControls } from './run'
import { cellWidth, cutEnd } from './tree'

export { coverageOf, criteriaCounts, criteriaRows, fileMark, historyRows, planHeader, plannedFiles, planStepFindings as stepFindings, planViewOf, riskRows, stepList, waveRows } from './plan-md.js'

// An absolute path as a file:// URL: backslashes read as `/`, a `/` put before a leading drive letter, then
// percent-encoded with encodeURI, and `#` and `?`, which encodeURI keeps, escaped too, so neither ends the path.
export function fileHref(path: string): string {
  const p = slashes(path).replace(/^(?=[A-Za-z]:)/, '/')
  return `file://${encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F')}`
}

// ---- The approval frame

// One row of the frame: its kind, its mark (`!`, `?`, `✎` or ''), its label, and its text. The first Approach row
// also holds the whole Approach in `whole`, for the terminal cut.
export type FrameRow = { kind: 'title' | 'approach' | 'checks' | 'decide' | 'scope' | 'risk' | 'notes'; mark: string; label: string; text: string; whole?: string }

// The engine counts the rows above a dialog at this width, and drops them all past the surface's limit.
const FRAME_COLUMNS = 40
const FRAME_LIMIT: Record<string, number> = { terminal: 12 }
const FRAME_LIMIT_ELSEWHERE = 48
// The width a row's label is padded to; its mark, a space and the padded label come before its text.
export const FRAME_LABEL_WIDTH = 9
const PREFIX = 2 + FRAME_LABEL_WIDTH
// The room an Approach row's text has after its mark and label.
const APPROACH_WIDTH = FRAME_COLUMNS - PREFIX
// Checks rows kept whole at the last cut; the rest fold into one row.
const CHECKS_KEPT = 3

// A string read from a task's files, as the frame draws it: Markdown down to plain text, no control characters.
const clean = (text: string) => stripControls(plain(text))

// The frame's rows: the title, the Approach (at most two rows), one Checks row per Checks changes file, one Decide row
// per open Decide line, Scope, Risk and Notes. No blank rows and no Changed rows.
export function frameRows(v: PlanView, t: { slug: string; risk: string; planRounds: number }, notes: PlanNote[]): FrameRow[] {
  const row = (kind: FrameRow['kind'], mark: string, label: string, text: string): FrameRow => ({ kind, mark, label, text })
  const ticket = v.ticket?.id ?? null
  const title = ['Quorum', `plan for ${t.slug}`, ...(ticket === null ? [] : [ticket]), t.risk, `round ${t.planRounds}`].map(clean).join(' · ')
  const rows: FrameRow[] = [row('title', '', '', title)]

  // The Approach, when the plan has one: its first wrapped line, then the rest on a row with no label, cut.
  const approach = clean(v.plan.approach)
  if (approach !== '') {
    const first = wrapWhole(approach, APPROACH_WIDTH, APPROACH_WIDTH)[0] ?? ''
    rows.push({ ...row('approach', '', 'Approach', first), whole: approach })
    // wrapWhole's first line is always the start of the text: its words, or the first piece of a word too wide.
    const rest = approach.slice(first.length).trimStart()
    if (rest !== '') rows.push(row('approach', '', '', cutEnd(rest, APPROACH_WIDTH)))
  }

  // One row per Checks changes bullet, as checksRows reads it, so the plan page counts the same rows.
  for (const r of checksRows(v)) {
    rows.push(row('checks', '!', 'Checks', `unlocks ${stripControls(r.path)} for the build${r.step === null ? '' : ` (step ${r.step})`}`))
  }
  for (const d of v.plan.decide) rows.push(row('decide', '?', 'Decide', clean(d.recommended === '' ? d.question : `${d.question} (recommended: ${d.recommended})`)))

  // One count with the plan page's file panel: the planned paths, and those files.tsv marks A.
  const counts = fileCounts(v)
  const { important, nits } = findingCounts(v)
  const gap = reviewGap(v, t.planRounds)
  const review = gap === '' ? `review: ${important} important, ${plural(nits, 'nit')}` : t.planRounds < 1 ? `review: ${gap}` : `review: round ${t.planRounds} ${gap}`
  const fileCount = `${plural(counts.files, 'file')}${v.files === null || counts.files === 0 ? '' : `, ${counts.added} new`}`
  rows.push(row('scope', '', 'Scope', `${plural(v.plan.steps.length, 'step')} · ${fileCount} · ${review}`))

  const risk = riskRows(v)[0]
  rows.push(row('risk', '', 'Risk', risk ? clean(`${risk.text}${risk.steps.length > 0 ? ` (${stepList(risk.steps)})` : ''}`) : 'none'))

  const which = notes.map(n => (n.step === null ? 'whole plan' : `step ${n.step}`)).join(', ')
  rows.push(row('notes', '✎', 'Notes', notes.length > 0 ? `${notes.length} pending: ${which} · details in the Plan tab` : 'none · add notes in the Plan tab'))
  return rows
}

// A row as drawn: the title's text, or the mark (a space for none), a space, the label padded to 9, and the text.
export function frameText(r: FrameRow): string {
  return r.kind === 'title' ? r.text : `${r.mark || ' '} ${r.label.padEnd(FRAME_LABEL_WIDTH)}${r.text}`
}

// The 40-column lines a row's text takes, as a terminal wraps it: its words greedily, the spaces between two words on
// a line counted as written (a label's padding with them), the spaces a break falls on dropped, and a word wider than
// a line split by display width; never fewer than its cells need.
export function frameLines(text: string): number {
  const parts = text.split(/( +)/)
  let lines = 1
  let cur = 0
  for (let i = 0; i < parts.length; i += 2) {
    const word = parts[i] ?? ''
    if (word === '') continue
    const gap = (parts[i - 1] ?? '').length
    const w = cellWidth(word)
    if (cur + gap + w <= FRAME_COLUMNS) {
      cur += gap + w
    } else if (w <= FRAME_COLUMNS) {
      lines++
      cur = w
    } else {
      // Too wide for any line: its pieces fill the room left after the gap, then whole lines.
      cur += gap
      for (const c of word) {
        if (cur + cellWidth(c) > FRAME_COLUMNS) {
          lines++
          cur = 0
        }
        cur += cellWidth(c)
      }
    }
  }
  return Math.max(lines, Math.ceil(cellWidth(text) / FRAME_COLUMNS))
}

const linesOf = (rows: FrameRow[]) => rows.reduce((n, r) => n + frameLines(frameText(r)), 0)

// The rows the surface draws, or null when even the cut rows are over its limit. Elsewhere than the terminal every
// row is drawn. On the terminal, while the rows take more than the surface's limit less `reserved` (12 lines on the
// terminal, 11 under the your-move line), one stage at a time: the Approach becomes one row; Scope and Risk share the
// Scope row; the Notes row goes; then every row is cut to one 40-column line and the Checks rows past the third become
// one `and <k> more files` row. The title, Checks and Decide rows always stay.
export function fitFrame(rows: FrameRow[], surface: string, reserved = 0): FrameRow[] | null {
  const limit = (FRAME_LIMIT[surface] ?? FRAME_LIMIT_ELSEWHERE) - reserved
  if (surface !== 'terminal') return linesOf(rows) <= limit ? rows : null
  const stages: ((rs: FrameRow[]) => FrameRow[])[] = [
    rs => rs.flatMap(r => (r.kind !== 'approach' ? [r] : r.label === '' ? [] : [{ ...r, text: cutEnd(r.whole ?? r.text, APPROACH_WIDTH) }])),
    rs => {
      const risk = rs.find(r => r.kind === 'risk')
      return rs.flatMap(r => (r.kind === 'risk' ? [] : r.kind === 'scope' && risk ? [{ ...r, text: `${r.text} · risk: ${risk.text}` }] : [r]))
    },
    rs => rs.filter(r => r.kind !== 'notes'),
    rs => {
      const checks = rs.filter(r => r.kind === 'checks')
      const more = checks.length - CHECKS_KEPT
      // Cut to one line: what cutEnd(frameText(r), 40) gives, kept as the row's text.
      const cut = (r: FrameRow) => ({ ...r, text: cutEnd(r.text, FRAME_COLUMNS - (r.kind === 'title' ? 0 : PREFIX)) })
      return rs.flatMap(r => {
        if (r.kind !== 'checks' || more <= 0) return [cut(r)]
        const i = checks.indexOf(r)
        if (i < CHECKS_KEPT) return [cut(r)]
        return i === CHECKS_KEPT ? [{ ...r, text: `and ${plural(more, 'more file')}` }] : []
      })
    },
  ]
  let out = rows
  for (const stage of stages) {
    if (linesOf(out) <= limit) return out
    out = stage(out)
  }
  return linesOf(out) <= limit ? out : null
}
