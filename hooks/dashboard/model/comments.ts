// The person's comments on changed files: .tasks/<slug>/comments.tsv, the prompt that sends them, and how the Files
// panel lists them. No `$` here.

import type { FileComment, RecordRow } from '../../../types'
import { capped, filled } from './blocks'
import type { Block, Row } from './blocks'
import { fileKey } from './files-page'
import { plural } from './plan-md.js'
import { stripControls } from './run'
import { cutEnd } from './tree'

const HEAD = '# quorum-comments 1'
const field = (s: string) => stripControls(s.replace(/[\t\r\n]+/g, ' ')).trim()

// The file's rows, `<number><TAB><sent, in ms, or 0><TAB><path><TAB><line, or 0><TAB><the line's text><TAB><comment>`. A row it
// can't read is left out.
export function parseComments(text: string): FileComment[] {
  return text.split(/\r?\n/).flatMap(l => {
    const [n, sent, path, line, quote, ...said] = l.split('\t')
    if (!/^[1-9]\d{0,4}$/.test(n ?? '') || !/^\d{1,15}$/.test(sent ?? '') || !/^\d{1,8}$/.test(line ?? '') || !path || said.join('').trim() === '') return []
    return [{ n: Number(n), sent: Number(sent), path, line: Number(line), quote: quote ?? '', text: said.join(' ') }]
  })
}

export const commentsText = (all: FileComment[]) => all.length === 0 ? '' : `${[HEAD, ...all.map(c => [c.n, c.sent, field(c.path), c.line, field(c.quote), field(c.text)].join('\t'))].join('\n')}\n`

// What the person typed: a line number and a colon first, `44: why twice?`, puts the comment on that line. A number
// without the colon is part of the sentence.
export function parseEntry(typed: string): { line: number; text: string } {
  const m = /^(?:line )?(\d{1,8}):\s*(.+)$/i.exec(field(typed))
  return m ? { line: Number(m[1]), text: m[2] ?? '' } : { line: 0, text: field(typed) }
}
export const entryOf = (c: FileComment) => (c.line > 0 ? `${c.line}: ${c.text}` : c.text)

const placeOf = (c: FileComment) => (c.line > 0 ? `${c.path}:${c.line}` : c.path)
const opening = (slug: string) => `My comments on ${slug}:`
const closing = (slug: string) => `Change what each one asks for, or say why not. Then record each answer with \`quorum-say --task ${slug} answered <number> done|left '<why, in a few words>'\` and show what it prints.`
const promptLine = (c: FileComment) => `${c.n}. ${placeOf(c)}${c.quote ? ` (${cutEnd(c.quote, 80)})` : ''}: ${c.text}`

// The prompt that sends every comment not sent yet, before what the person has typed. Comments put there before are
// replaced, so a second press never says them twice. '' when there are none.
export function sendText(slug: string, all: FileComment[], draft: string): string {
  const mine = all.filter(c => c.sent === 0)
  if (mine.length === 0) return ''
  const [from, end] = [draft.indexOf(opening(slug)), draft.indexOf(closing(slug))]
  const own = (from >= 0 && end > from ? draft.slice(0, from) + draft.slice(end + closing(slug).length) : draft).trim()
  return [opening(slug), ...mine.map(promptLine), '', closing(slug), ...(own ? ['', own] : [])].join('\n')
}

// The comments a sent prompt held, by number. One the person took out of the prompt stays unsent.
export function sentIn(slug: string, all: FileComment[], prompt: string): number[] {
  if (!prompt.includes(opening(slug))) return []
  const lines = prompt.split(/\r?\n/)
  return all.filter(c => c.sent === 0 && lines.some(l => l.startsWith(`${c.n}. ${placeOf(c)}`))).map(c => c.n)
}

// The newest answer to each comment, from record.tsv's `answer` rows.
export type Answer = { isDone: boolean; why: string }
export function answersOf(record: RecordRow[]): Record<number, Answer> {
  return Object.fromEntries(record.flatMap(r => (r.kind === 'answer' && /^\d+$/.test(r.fields[0] ?? '') ? [[Number(r.fields[0]), { isDone: r.fields[1] === 'done', why: r.fields[2] ?? '' }]] : [])))
}

const name = (c: FileComment) => `${c.path.slice(c.path.lastIndexOf('/') + 1)}${c.line > 0 ? `:${c.line}` : ''}`
const sentRow = (c: FileComment, a: Answer | undefined, right: string): Row => ({
  mark: a ? (a.isDone ? 'done' : 'yours') : 'todo', text: c.text, right: a ? (a.isDone ? 'done' : 'not done') : 'no answer yet', sub: [right, a?.why ?? ''].filter(Boolean).join(' · '),
})

// The list's two blocks: what waits to be sent, with the button that puts it in the prompt, and what was sent earlier.
export function commentBlocks(slug: string, all: FileComment[], answers: Record<number, Answer>): Block[] {
  const [mine, sent] = [all.filter(c => c.sent === 0), all.filter(c => c.sent > 0)]
  return filled([
    mine.length === 0 ? null : {
      key: 'comments', title: 'Your comments', right: 'not sent yet', isCard: true,
      rows: capped(mine.map((c): Row => ({ tag: String(c.n), text: c.text, right: name(c), press: { kind: 'file', key: fileKey(slug, c.path) } })), 20),
      buttons: [{ label: `Put ${mine.length} in the prompt`, press: { kind: 'comments' }, isMain: true }], note: 'You press Enter.',
    },
    // The newest first: they are the ones still being answered.
    sent.length === 0 ? null : { key: 'sent', title: 'Sent earlier', right: plural(sent.length, 'comment'), rows: capped([...sent].reverse().map(c => sentRow(c, answers[c.n], name(c))), 20) },
  ])
}

// A file's own sent comments, for its page.
export const sentRows = (all: FileComment[], path: string, answers: Record<number, Answer>): Row[] =>
  all.filter(c => c.path === path && c.sent > 0).map(c => sentRow(c, answers[c.n], c.line > 0 ? `line ${c.line}` : ''))
