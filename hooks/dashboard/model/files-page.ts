// The Files panel's pages: the change in the order worth reading it, the same files by plan step, and one file's own
// page. Every reason comes from what Quorum recorded; none is a guess about what the code does. No `$` here.

import type { ChangedFile, ReadMark, ReadMarks, Snapshot, TreeFinding } from '../../../types'
import { capped, filled } from './blocks'
import type { Block, Row } from './blocks'
import { plural } from './plan-md.js'

export const fileKey = (slug: string, path: string) => `${slug}\t${path}`

// A short fingerprint of a file's text, to tell whether it changed since it was read.
export function hashOf(text: string): string {
  let [a, b] = [0x811c9dc5, 5381]
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = (Math.imul(b, 33) + c) | 0
  }
  return `${text.length}:${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`
}

export type Kind = 'code' | 'test' | 'doc'
export function kindOf(path: string): Kind {
  if (/(^|\/)(tests?|__tests__|specs?|e2e|__snapshots__)\//i.test(path) || /([._-](test|spec)s?\.[^/]+|(^|\/)test_[^/]+|\.bats|\.snap)$/i.test(path)) return 'test'
  return /\.(md|mdx|markdown|rst|adoc|txt)$/i.test(path) || /(^|\/)(docs?|guides?)\//i.test(path) ? 'doc' : 'code'
}

const isMade = (path: string) => /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Gemfile\.lock|composer\.lock|go\.sum)$|\.min\.(js|css)$|\.map$|(^|\/)(dist|build|vendor|generated|__generated__)\//.test(path)
const num = (n: ChangedFile['added']) => (typeof n === 'number' ? n : 0)
const counts = (f: ChangedFile) => (f.added === null ? 'not changed yet' : f.added === 'bin' ? 'not text' : `+${num(f.added)} −${num(f.removed)}`)
const wrote: Record<ChangedFile['letter'], string> = { A: 'New', M: 'Changed', D: 'Deleted', R: 'Renamed' }

// The numbers of the requirements the file's steps name.
export function requirementsOf(t: Snapshot, f: ChangedFile): number[] {
  return [...new Set(t.steps.filter(s => f.steps.includes(s.n)).flatMap(s => s.requirements))].sort((a, b) => a - b)
}

const findingsIn = (t: Snapshot, path: string): TreeFinding[] => (t.codeView?.findings ?? []).filter(x => x.path === path && x.state !== 'dropped')
const isOpen = (x: TreeFinding) => x.state === 'open' && x.tag === 'IMPORTANT'
const isAgain = (t: Snapshot, f: ChangedFile) => f.fix === true && t.rounds.some(r => r.findings !== null)

export type Group = 'closely' | 'skim' | 'test' | 'doc' | 'later'
export type Placed = { file: ChangedFile; group: Group; why: string }

// Where a file belongs in the reading order, and why, in a few words. An open problem or a change after the review
// always asks for a close read; otherwise what can be skimmed says why it can.
function place(t: Snapshot, f: ChangedFile): Placed {
  const found = findingsIn(t, f.path)
  const open = found.filter(isOpen).length
  const reqs = requirementsOf(t, f)
  const kind = kindOf(f.path)
  const say = (group: Group, ...why: string[]): Placed => ({ file: f, group, why: why.filter(Boolean).join(' · ') })
  const forReqs = reqs.length === 0 ? '' : plural(reqs.length, 'requirement')
  if (f.added === null) return say('later', 'In the plan, not changed yet')
  if (open > 0) return say('closely', `${plural(open, 'important problem')} open`, forReqs)
  const again = isAgain(t, f) ? 'Changed after the review' : ''
  if (kind === 'test' || kind === 'doc') return say(kind, again)
  if (isMade(f.path)) return say('skim', 'Made by a tool')
  if (again) return say('closely', again, forReqs)
  if (f.added === 'bin') return say('skim', 'Not text')
  if (f.letter === 'D') return say('skim', 'Deleted')
  const [added, removed] = [num(f.added), num(f.removed)]
  if (f.letter === 'R' && added + removed <= 10) return say('skim', added + removed === 0 ? 'Moved, nothing else' : 'Moved, hardly changed')
  if (t.planSteps > 0 && f.steps.length === 0) return say('closely', 'Not in the plan')
  if (/\.d\.ts$/.test(f.path)) return say('skim', 'Types only')
  if (removed > 0 && added <= removed / 4) return say('skim', 'Mostly removed')
  if (f.letter !== 'A' && added + removed <= 6) return say('skim', 'A few lines')
  const fixed = found.filter(x => x.state === 'fixed' && x.tag === 'IMPORTANT').length
  return say('closely', f.letter === 'A' ? 'New' : '', forReqs, fixed > 0 ? `${plural(fixed, 'problem')} fixed here` : '')
}

const GROUPS: Group[] = ['closely', 'skim', 'test', 'doc', 'later']

// Every file of the change, in reading order: by group, then open problems, changes after the review, how many
// requirements it serves, and its size.
export function readingOrder(t: Snapshot): Placed[] {
  const rank = (p: Placed) => [
    GROUPS.indexOf(p.group), -findingsIn(t, p.file.path).filter(isOpen).length, isAgain(t, p.file) ? 0 : 1,
    -requirementsOf(t, p.file).length, -num(p.file.added) - num(p.file.removed),
  ]
  return (t.files?.files ?? []).map(f => place(t, f)).map(p => ({ p, r: rank(p) }))
    .sort((a, b) => {
      const i = a.r.findIndex((x, k) => x !== b.r[k])
      return i >= 0 ? (a.r[i] ?? 0) - (b.r[i] ?? 0) : a.p.file.path < b.p.file.path ? -1 : 1
    })
    .map(x => x.p)
}

// The change's size in one line, and each kind's share of the lines added, for the bar.
export function changeSize(t: Snapshot): { text: string; parts: { kind: Kind; share: number }[] } {
  const files = (t.files?.files ?? []).filter(f => !isMade(f.path))
  const added = files.reduce((n, f) => n + num(f.added), 0)
  const removed = files.reduce((n, f) => n + num(f.removed), 0)
  const parts = (['test', 'code', 'doc'] as const)
    .map(kind => ({ kind, share: added === 0 ? 0 : files.filter(f => kindOf(f.path) === kind).reduce((n, f) => n + num(f.added), 0) / added }))
    .filter(p => p.share > 0)
  const tests = parts.find(p => p.kind === 'test')?.share ?? 0
  return { text: added + removed === 0 ? '' : `+${added} −${removed}${added === 0 ? '' : tests === 0 ? ' · no tests in it' : ` · ${Math.max(1, Math.round(tests * 100))}% of it is tests`}`, parts }
}

const nameIn = (all: ChangedFile[], path: string) => {
  const name = path.slice(path.lastIndexOf('/') + 1)
  // A name two files share says its folder too.
  return all.filter(f => f.path.slice(f.path.lastIndexOf('/') + 1) === name).length > 1 ? path : name
}

// A file's row: its mark (read, changed since it was read, a problem open, or not read), its name and what it's about.
function fileRow(t: Snapshot, f: ChangedFile, marks: ReadMarks, sub: string, right = counts(f), indent = 0): Row {
  const read = marks[fileKey(t.slug, f.path)]
  const isStuck = findingsIn(t, f.path).some(isOpen)
  return {
    mark: read?.isChanged ? 'again' : read ? 'done' : isStuck ? (t.rereview.includes(f.path) ? 'again' : 'stopped') : 'todo',
    text: nameIn(t.files?.files ?? [], f.path), right, press: { kind: 'file', key: fileKey(t.slug, f.path) },
    ...(indent > 0 ? { indent } : {}),
    sub: [read?.isChanged ? 'Changed since you read it' : '', sub].filter(Boolean).join(' · '),
  }
}

const TITLE: Record<Group, string> = { closely: 'Read closely', skim: 'Skim', test: 'Tests', doc: 'Docs', later: 'Still to come' }
const MOST = 60

// Reading order: how much was read, then the groups.
export function orderBlocks(t: Snapshot, marks: ReadMarks): Block[] {
  const all = readingOrder(t)
  const real = all.filter(p => p.group !== 'later')
  const read = real.filter(p => marks[fileKey(t.slug, p.file.path)])
  const changed = read.filter(p => marks[fileKey(t.slug, p.file.path)]?.isChanged).length
  return filled([
    read.length === 0 ? null : {
      key: 'reading', title: 'Your reading', right: `${read.length - changed} of ${real.length}`,
      rows: changed > 0 ? [{ mark: 'again', text: 'Changed since you read it', right: String(changed) }] : [], note: changed > 0 ? '' : read.length === real.length ? 'You have read all of it.' : 'Nothing you read has changed since.',
    },
    ...GROUPS.map((g): Block | null => {
      const mine = all.filter(p => p.group === g)
      return mine.length === 0 ? null : { key: g, title: TITLE[g], right: plural(mine.length, 'file'), rows: capped(mine.map(p => fileRow(t, p.file, marks, p.why)), MOST, 'in Folders') }
    }),
  ])
}

// The files under the step that says why each changed, and last the ones no step names.
export function stepBlocks(t: Snapshot, marks: ReadMarks): Block[] {
  const files = t.files?.files ?? []
  const off = files.filter(f => f.steps.length === 0 && f.added !== null)
  if (t.steps.length === 0) return []
  return filled([
    ...t.steps.map((s): Block | null => {
      const mine = files.filter(f => f.steps.includes(s.n))
      return {
        key: `step-${s.n}`, title: `Step ${s.n} ${s.title}`, right: mine.length === 0 ? '' : plural(mine.length, 'file'),
        rows: capped(mine.map(f => {
          const others = f.steps.filter(n => n !== s.n)
          return fileRow(t, f, marks, others.length === 0 ? '' : `also in ${others.length === 1 ? 'step' : 'steps'} ${others.join(', ')}`)
        }), MOST, 'in Folders'),
        note: mine.length === 0 ? 'Its text names no file.' : '',
      }
    }),
    { key: 'off', title: 'Not in the plan', right: String(off.length), rows: capped(off.map(f => fileRow(t, f, marks, f.fix === true ? 'changed after the review' : '')), MOST, 'in Folders'), note: off.length === 0 ? 'Nothing. A step names every changed file.' : 'No step names these. A fix after the review can be the reason.' },
  ])
}

const place1 = (x: TreeFinding) => (x.line === null ? '' : `line ${x.line}`)

// One file's own page: its place in the reading order, the file after it, and what is known about it.
export type FilePage = { path: string; at: number; total: number; next: string; facts: string; mark: ReadMark | null; blocks: Block[] }

export function filePage(t: Snapshot, path: string, marks: ReadMarks): FilePage | null {
  const order = readingOrder(t)
  const i = order.findIndex(p => p.file.path === path)
  const me = order[i]
  if (!me) return null
  const f = me.file
  const steps = t.steps.filter(s => f.steps.includes(s.n))
  const found = findingsIn(t, path)
  const reqs = requirementsOf(t, f)
  const tests = kindOf(path) === 'test' ? [] : order.filter(p => kindOf(p.file.path) === 'test' && p.file.steps.some(n => f.steps.includes(n)))
  const stem = (p: string) => (p.slice(p.lastIndexOf('/') + 1).replace(/^test_/, '').split(/[._-](?:test|spec)|\./)[0] ?? '').toLowerCase()
  tests.sort((a, b) => Number(stem(b.file.path) === stem(path)) - Number(stem(a.file.path) === stem(path)))
  return {
    path, at: i + 1, total: order.length, next: order[i + 1]?.file.path ?? '',
    facts: [f.added === null ? 'Not changed yet' : wrote[f.letter], f.added === null ? '' : counts(f), f.oldPath ? `was ${f.oldPath}` : ''].filter(Boolean).join(' · '),
    mark: marks[fileKey(t.slug, path)] ?? null,
    blocks: filled([
      found.length === 0 ? null : {
        key: 'found', title: 'Found by review', right: String(found.length), isCard: found.some(isOpen),
        rows: found.map((x): Row => ({
          mark: x.state === 'fixed' ? 'done' : isOpen(x) ? (t.rereview.includes(path) ? 'again' : 'stopped') : 'todo', text: x.title,
          right: x.state === 'fixed' ? 'fixed' : isOpen(x) ? (t.rereview.includes(path) ? 'being read again' : 'open') : x.tag === 'NIT' ? 'small' : 'there before',
          sub: [place1(x), x.security ? `security, ${x.security}` : ''].filter(Boolean).join(' · '),
        })),
      },
      {
        key: 'why', title: 'Why this file changed', right: reqs.length === 0 ? '' : plural(reqs.length, 'requirement'),
        rows: [
          ...steps.map((s): Row => ({ tag: String(s.n), text: s.title, right: 'step' })),
          ...reqs.map((n): Row => ({ tag: `R${n}`, text: t.spec?.requirements.find(r => r.n === String(n))?.title ?? 'A requirement', right: `step ${steps.filter(s => s.requirements.includes(n)).map(s => s.n).join(', ')}` })),
        ],
        note: steps.length > 0 ? '' : t.steps.length === 0 ? 'This task has no plan, so nothing says why.' : f.fix === true ? 'No step names it. It changed after the review, so a fix can be the reason.' : 'No step of the plan names it.',
      },
      f.added === null || kindOf(path) !== 'code' || t.steps.length === 0 ? null : {
        key: 'tests', title: 'Tests changed with it', right: tests.length === 0 ? '' : String(tests.length),
        rows: capped(tests.map(p => fileRow(t, p.file, marks, '')), 6), note: tests.length === 0 ? 'None in the same step.' : 'They are in the same step. That doesn’t prove they cover this file.',
      },
    ]),
  }
}
