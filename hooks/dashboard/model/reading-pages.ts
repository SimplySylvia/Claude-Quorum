// The Quorum panel's pages for work that isn't a task: a map, a review of a change, and a research report. Each opens
// from a row, starts with whose move it is, and says only what its files hold. No `$` here.

import type { MapTicket, MapView, Review, ReviewReport } from '../../../types'
import { capped, filled } from './blocks'
import type { Block, Press, Row, RowMark } from './blocks'
import { isClosed, isFrontier, nowTicket, openBlockers } from './map'
import { markOf } from './marks'
import { plain, plural, section } from './plan-md.js'
import { stageWord } from './rail'
import { readerName } from './review-page'
import { STAGES, stageOf } from './task'

const fill = (command: string): Press => ({ kind: 'fill', command })
const MOST = 40

// ---- A map

const isUsers = (t: MapTicket) => t.type === 'grilling' || t.type === 'prototype'
// Who a question goes to, in words: a prototype ticket is answered from a drawing.
const WHO: Record<string, string> = { grilling: 'you', prototype: 'a drawing', research: 'research', task: 'a small job' }

// The map's `## Not yet specified` lines: what nobody can ask precisely yet.
export const parseUnclear = (md: string): string[] => section(md.replace(/<!--[\s\S]*?-->/g, ''), 'Not yet specified').flatMap(l => (/^[-*] \S/.test(l) ? [plain(l.slice(2)).trim()] : []))

export type MapExtras = { unclear: string[]; later: { text: string; from: string }[] }

const mergedIn = (m: MapView) => new Set(m.runs.filter(r => r.status === 'MERGED').map(r => r.n))
const waitsOn = (m: MapView, n: number) => (m.tasks?.find(t => t.n === n)?.blockedBy ?? []).filter(b => !mergedIn(m).has(b))

// The task to start: of the ones that can, the one the most others wait on, straight or through another.
export function bestNext(m: MapView): { n: number; waiting: number } | null {
  const all = m.tasks ?? []
  const behind = (n: number): number => {
    const seen = new Set<number>()
    const add = (x: number): void => { for (const t of all) if (t.blockedBy.includes(x) && !seen.has(t.n)) { seen.add(t.n); add(t.n) } }
    add(n)
    return seen.size
  }
  return all.filter(t => !m.runs.some(r => r.n === t.n) && waitsOn(m, t.n).length === 0)
    .map(t => ({ n: t.n, waiting: behind(t.n) })).sort((a, b) => b.waiting - a.waiting || a.n - b.n)[0] ?? null
}

// Whose move a map is, as its first block.
function mapMove(m: MapView): Block {
  const open: Block['buttons'] = [{ label: 'Open the map', press: fill(`/quorum:map ${m.slug}`), isMain: true }]
  const opens = (t: MapTicket) => m.tickets.filter(x => !isClosed(x) && x.blockedBy.includes(t.n)).map(x => x.n)
  if (m.tickets.length === 0) return { key: 'move', title: 'Working out what has to be decided', rows: [], note: 'A map only decides. It never changes your code.', buttons: open }
  if (m.tickets.some(t => !isClosed(t))) {
    const claimed = nowTicket(m.tickets)
    const t = claimed ?? m.tickets.find(x => isFrontier(x, m.tickets)) ?? null
    if (!t) return { key: 'move', title: 'Every open question waits on another', isCard: true, rows: [], note: 'They wait in a circle, or on a question that is gone.', buttons: open }
    const next = opens(t)
    const sub = [claimed ? '' : `next question, for ${WHO[t.type] ?? 'the map'}`, next.length > 0 ? `opens up ${next.join(' and ')}` : ''].filter(Boolean).join(' · ')
    return { key: 'move', title: isUsers(t) ? 'Your move' : claimed ? 'Being looked into' : 'Next question', isCard: isUsers(t), rows: [{ text: `${t.n} ${t.title}`, sub }], buttons: open }
  }
  if (m.tasks === null || m.tasks.length === 0) return { key: 'move', title: 'Every question is answered', rows: [{ text: 'Next, the answers become tasks' }], buttons: open }
  const best = bestNext(m)
  const live = m.runs.filter(r => r.status !== 'MERGED')
  if (best) {
    const task = m.tasks.find(t => t.n === best.n)
    return {
      key: 'move', title: 'Best next task', isCard: live.length === 0,
      rows: [{ text: `${best.n} ${task?.request ?? ''}`, sub: best.waiting === 0 ? 'nothing waits on it' : best.waiting === 1 ? 'one other task waits on it' : `${best.waiting} other tasks wait on it` }],
      // `--map` starts the first ready task in the list, so another one is started by its own command.
      buttons: [{ label: 'Start it', press: fill(`/quorum:spec-and-eval --from-map ${m.slug} ${best.n}`), isMain: true }],
    }
  }
  return live.length > 0
    ? { key: 'move', title: live.length === 1 ? 'One task is going on' : `${live.length} tasks are going on`, rows: [], note: 'The others wait for it to be merged.' }
    : { key: 'move', title: 'Everything in this map is merged', rows: [{ mark: 'done', text: plural(m.tasks.length, 'task') }] }
}

function questionRow(t: MapTicket, all: MapTicket[]): Row {
  const text = `${t.n} ${t.title}`
  if (t.status === 'resolved') return { mark: 'done', text, right: t.answeredBy === 'user' ? 'you decided' : 'looked up', sub: t.gist }
  if (t.status === 'out-of-scope') return { mark: 'todo', text, right: 'not part of this', sub: t.gist, isDim: true }
  if (t.status === 'claimed') return { mark: isUsers(t) ? 'yours' : 'working', text, right: WHO[t.type] ?? '', sub: t.question }
  const waits = openBlockers(t, all)
  return { mark: 'todo', text, right: waits.length > 0 ? `waits on ${waits.join(', ')}` : WHO[t.type] ?? 'ready', sub: t.question }
}

export function mapBlocks(m: MapView, x: MapExtras): Block[] {
  const answered = m.tickets.filter(t => t.status === 'resolved').length
  const inScope = m.tickets.filter(t => t.status !== 'out-of-scope').length
  const merged = mergedIn(m)
  const loose = m.decisions.filter(d => d.ticket === '')
  const questions: Block | null = m.tickets.length === 0 ? null : { key: 'questions', title: 'Questions', right: `${answered} of ${inScope} answered`, rows: capped(m.tickets.map(t => questionRow(t, m.tickets)), MOST) }
  const tasks: Block | null = !m.tasks || m.tasks.length === 0 ? null : {
    key: 'tasks', title: 'Tasks', right: `${merged.size} of ${m.tasks.length} merged`,
    rows: capped(m.tasks.map((t): Row => {
      const run = m.runs.find(r => r.n === t.n)
      const waits = waitsOn(m, t.n)
      const [mark, right]: [RowMark, string] = run
        ? [markOf(run.status), run.status === 'MERGED' ? 'merged' : stageWord(STAGES[stageOf(run.status, undefined)] ?? '')]
        : ['todo', waits.length > 0 ? `waits on ${waits.join(', ')}` : 'ready']
      return { mark, text: `${t.n} ${t.request}`, right, sub: [t.tier ? `${t.tier.toLowerCase()} risk` : '', run?.pr ? `pull request ${run.pr}` : ''].filter(Boolean).join(' · ') }
    }), MOST),
  }
  return filled([
    mapMove(m),
    m.destination === '' ? null : { key: 'goal', title: 'Where it’s going', rows: [{ text: m.destination }] },
    // The tasks lead once there are some: the questions are answered by then.
    ...(tasks ? [tasks, questions] : [questions]),
    x.later.length === 0 ? null : { key: 'learned', title: 'Learned while building', rows: capped(x.later.map((l): Row => ({ mark: 'todo', text: l.text, sub: `from ${l.from}` })), 10) },
    x.unclear.length === 0 ? null : { key: 'unclear', title: 'Not clear yet', rows: capped(x.unclear.map((text): Row => ({ mark: 'todo', text })), 12) },
    loose.length === 0 ? null : { key: 'decided', title: 'Also decided', rows: capped(loose.map((d): Row => ({ mark: 'done', text: d.text })), 12) },
    m.outOfScope.filter(o => o.ticket === '').length === 0 ? null : { key: 'out', title: 'Not part of this', rows: capped(m.outOfScope.filter(o => o.ticket === '').map((o): Row => ({ mark: 'todo', text: o.text })), 12) },
  ])
}

// ---- Research

export type ResearchFile = { name: string; text: string }
export type Research = { slug: string; question: string; report: string | null; files: ResearchFile[]; hasEvidence: boolean }

const HEADINGS = ['Question', 'Repo precedent', 'Options', 'Recommendation', 'Viability', 'Candidate tasks', 'For the spec', 'Assumptions to confirm', 'Remaining gaps', 'Sources']
const LENS: Record<string, string> = { repo: 'What the code does today', docs: 'What the docs say', alternatives: 'Other ways to do it', counter: 'Why the favourite could be wrong' }

// research.md's parts by heading, each a list of its items. `Recommendation: <text>` and `## Recommendation` both read.
export function parseReport(text: string): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  let at: string[] | null = null
  for (const l of text.split(/\r?\n/)) {
    const m = /^(?:#+ |\*\*)?([A-Z][A-Za-z ]+?)(?: \(checked[^)]*\))?(?::\*\*|\*\*:?|:|$)\s*(.*)$/.exec(l)
    const name = HEADINGS.find(h => h === m?.[1])
    if (name) {
      at = out[name] = []
      if (m?.[2]) at.push(m[2])
    } else if (at && /^(?:[-*]|\d+\.) \S/.test(l)) at.push(l.replace(/^(?:[-*]|\d+\.) /, ''))
    else if (at && l.trim() !== '') at.length === 0 ? at.push(l.trim()) : (at[at.length - 1] += ` ${l.trim()}`)
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.map(x => plain(x).trim()).filter(x => x !== '' && !/^none\.?$/i.test(x))]))
}

const claimsIn = (text: string) => [...text.matchAll(/^\d+\.[ \t]+\[(VERIFIED|CITED|ASSUMED)\]/gm)].map(m => m[1] ?? '')

// The rechecked claims, from verify.md's table: how many held up, and how many didn't.
export function parseVerdicts(verify: string): { held: number; out: number; unsure: number } {
  const all = [...verify.matchAll(/^\|[^|]+\|\s*\**(SUPPORTED|UNSUPPORTED|WRONG VERSION|UNREACHABLE)\**\s*\|/gm)].map(m => m[1])
  return { held: all.filter(v => v === 'SUPPORTED').length, out: all.filter(v => v === 'UNSUPPORTED').length, unsure: all.filter(v => v === 'WRONG VERSION' || v === 'UNREACHABLE').length }
}

// The first sentence, and the rest of it.
const lead = (s: string): [string, string] => {
  const m = /^(.+?[.!?])\s+(.+)$/.exec(s)
  return m ? [m[1] ?? s, m[2] ?? ''] : [s, '']
}

export function researchBlocks(r: Research): Block[] {
  const looks = r.files.filter(f => /^\d+-[a-z]+\.md$/.test(f.name))
  const verify = r.files.find(f => f.name === 'verify.md')
  const v = verify ? parseVerdicts(verify.text) : null
  const part = r.report === null ? {} : parseReport(r.report)
  const list = (name: string) => part[name] ?? []
  const [answer, because] = lead(list('Recommendation').join(' '))
  const looked: Block = {
    key: 'looked', title: r.report === null ? 'Back so far' : 'Where it looked', right: plural(looks.length, 'reader'),
    rows: [
      ...looks.map((f): Row => ({ mark: 'done', text: LENS[/^\d+-([a-z]+)/.exec(f.name)?.[1] ?? ''] ?? f.name, right: plural(claimsIn(f.text).length, 'claim') })),
      ...(r.hasEvidence ? [{ mark: 'done', text: 'Your running app', right: 'evidence.md' } as Row] : []),
    ],
  }
  const checked: Block | null = v && v.held + v.out + v.unsure > 0 ? {
    key: 'checked', title: 'Claims read a second time', rows: [
      { mark: 'done', text: 'The page says it', right: String(v.held) },
      { mark: 'todo', text: 'It doesn’t, so it’s out', right: String(v.out) },
      ...(v.unsure > 0 ? [{ mark: 'yours', text: 'Another version, or the page didn’t open', right: String(v.unsure) } as Row] : []),
    ],
    note: 'Only claims with numbers, or that a choice rests on, are read again.',
  } : null
  if (r.report === null) {
    return filled([
      { key: 'move', title: looks.length === 0 ? 'Nothing is back yet' : verify ? 'The answer is being written' : 'Being looked into', rows: [], note: 'If no chat is working on it, it was stopped. Ask again to start over.', buttons: [{ label: 'Ask again', press: fill(`/quorum:research ${r.question}`) }] },
      looks.length === 0 ? null : looked, checked,
    ])
  }
  const confirm = list('Assumptions to confirm')
  const viability = list('Viability').join(' ')
  return filled([
    { key: 'answer', title: 'The answer', rows: [{ mark: 'done', text: answer || 'The report recommends nothing.', sub: because }, ...(viability === '' ? [] : [{ text: viability } as Row])] },
    confirm.length === 0 ? null : { key: 'confirm', title: 'You still need to confirm', isCard: true, rows: capped(confirm.map((text): Row => ({ mark: 'yours', text })), 12), note: 'It took these as true. If one is wrong, the answer can change.' },
    // A task starts from the research by its number in the list.
    { key: 'tasks', title: 'Tasks it suggests', rows: capped(list('Candidate tasks').map((text, i): Row => { const [t, ...rest] = text.split(' — '); return { tag: String(i + 1), text: t ?? text, sub: rest.join(' · '), button: { label: 'Start', press: fill(`/quorum:spec-and-eval --from-research ${r.slug} ${i + 1}`) } } }), 8) },
    { key: 'options', title: 'What it compared', rows: capped(list('Options').map((text, i): Row => { const [t, ...rest] = text.split(' — '); return { tag: String(i + 1), text: t ?? text, sub: rest.join(' · ') } }), 8) },
    { key: 'gaps', title: 'What it doesn’t know', rows: capped(list('Remaining gaps').map((text): Row => ({ mark: 'todo', text })), 12) },
    looked, checked,
    { key: 'sources', title: 'Sources', right: String(list('Sources').length), rows: capped(list('Sources').map((text): Row => { const [at, ...rest] = text.split(' — '); return { text: at ?? text, sub: rest.join(' · ') } }), 15, 'in research.md') },
  ])
}

// ---- A review of a change, with no task

// The review's name in words: `review-pr-51` is a pull request, the rest a branch or a commit.
export function reviewTitle(id: string): string {
  const pr = /^review-pr-(\d+)$/.exec(id)?.[1]
  return pr ? `Pull request ${pr}` : id.replace(/^review-/, '')
}
const prOf = (id: string) => /^review-pr-(\d+)$/.exec(id)?.[1] ?? null

// The reviewers' problems that are open, for the card on the home page and on the review's own.
export const problemsOf = (r: Review) => (r.tree?.findings ?? []).filter(f => f.state === 'open' && f.tag === 'IMPORTANT')
const placeOf = (path: string, line: number | null) => `${path.slice(path.lastIndexOf('/') + 1)}${line === null ? '' : `:${line}`}`

export function reviewCardBlock(r: Review, page: Press | null): Block | null {
  const found = problemsOf(r)
  if (r.status !== 'REVIEWED' || found.length === 0) return null
  const pr = prOf(r.id)
  return {
    key: 'raised', title: `${reviewTitle(r.id)} has ${plural(found.length, 'problem')}`, isCard: true,
    rows: capped(found.map((f): Row => ({ mark: 'yours', text: f.title, right: placeOf(f.path, f.line) })), 6),
    buttons: [
      ...(page ? [{ label: 'Read them', press: page, isMain: true }] : []),
      { label: 'Fix them', press: fill(`/quorum:review ${pr ? `${pr} ` : ''}--fix`) },
      ...(pr ? [{ label: 'Post as comments', press: fill(`/quorum:review ${pr} --comment`) }] : []),
    ],
    note: pr ? 'Each starts a new review. Comments are shown to you before they’re posted.' : 'It reads the change again, then fixes what it finds.',
  }
}

export function reviewBlocks(r: Review, report: ReviewReport | null, intent: string): Block[] {
  const back = r.reviewers.filter(x => x.findings !== null)
  const open = problemsOf(r)
  const small = (r.tree?.findings ?? []).filter(f => f.state === 'open' && f.tag !== 'IMPORTANT')
  const wordsOf = (title: string, path: string) => report?.kept?.find(k => k.title === title && k.path === path)
  return filled([
    r.status === 'REVIEWED' ? reviewCardBlock(r, null) ?? { key: 'clean', title: 'Nothing important found', rows: [{ mark: 'done', text: `${plural(back.length, 'reviewer')} read it` }] }
      : r.status === 'REVIEWING' ? { key: 'reading', title: r.isOurs ? 'Being read' : 'Being read in another chat, or stopped', right: `${back.length} of ${r.reviewers.length} back`, rows: r.reviewers.map((x): Row => ({ mark: x.findings === null ? 'todo' : 'done', text: readerName(x.role), right: x.findings === null ? 'reading' : `${x.findings.important + x.findings.nit + x.findings.preExisting} raised` })), note: 'Nothing is posted.' }
        : r.status === 'FIXING' ? { key: 'fixing', title: 'Being fixed', right: plural(open.length, 'problem'), rows: [], note: 'It’s read again after.' }
          : { key: 'stopped', title: 'It stopped before the end', rows: [{ mark: 'stopped', text: r.status === 'ESCALATED' ? 'The checks kept failing' : 'A reviewer didn’t finish, or the chat closed' }], buttons: [{ label: 'Review it again', press: fill(`/quorum:review${prOf(r.id) ? ` ${prOf(r.id)}` : ''}`), isMain: true }] },
    open.length === 0 ? null : {
      key: 'why', title: 'What each one means', rows: open.map((f): Row => {
        const k = wordsOf(f.title, f.path)
        return { mark: 'yours', text: f.title, right: f.security ? 'security' : '', sub: [k?.how ?? '', `${f.path}${f.line === null ? '' : `:${f.line}`}`, k && k.by.length > 0 ? `${k.by.map(readerName).join(' and ')} found it, the checker kept it` : ''].filter(Boolean).join(' · ') }
      }),
    },
    intent === '' ? null : { key: 'intent', title: 'What it says it does', rows: [{ text: intent }] },
    small.length + (report?.aside.length ?? 0) + (report?.outOfScope.length ?? 0) === 0 ? null : {
      key: 'left', title: 'Left out', rows: [
        ...capped(small.map((f): Row => ({ mark: 'todo', text: f.title, right: f.tag === 'NIT' ? 'small' : 'there before', sub: `${f.path}${f.line === null ? '' : `:${f.line}`}` })), 8),
        ...capped((report?.aside ?? []).map((a): Row => ({ mark: 'todo', text: a.why, right: 'false alarm', sub: a.at })), 8),
        ...(report && report.outOfScope.length > 0 ? [{ mark: 'todo', text: 'About lines this change didn’t touch', right: String(report.outOfScope.length) } as Row] : []),
      ],
    },
    { key: 'unchecked', title: 'Not checked', rows: [{ mark: 'todo', text: 'It was read, not run' }] },
  ])
}
