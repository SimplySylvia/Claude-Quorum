// The Quorum panel's home page and its "This folder" page: what needs the person, what went quiet, the bigger plans,
// what was left for later, what is finished, how to start something, and how the folder is set up. No `$` here.

import type { Home, HomeMap, HomeTask, MapTask, Review } from '../../../types'
import { capped, filled } from './blocks'
import type { Block, Press, Row } from './blocks'
import { markOf } from './marks'
import { plain, plural, section } from './plan-md.js'
import { reviewCardBlock } from './reading-pages'
import { STAGES, stageOf } from './task'
import { stageWord } from './rail'
import { span } from './task-page'

// How long a working task goes unchanged before it reads as gone quiet.
export const QUIET_TASK_MS = 24 * 60 * 60_000

// CLAUDE.md's or AGENTS.md's `## Verification Commands`: each name with its command, without the ones it has none for.
export function parseCommands(text: string): { name: string; command: string }[] {
  return section(text, 'Verification Commands').flatMap(l => {
    const m = /^- \*\*([^*]+?):?\*\*:?\s*(.*)$/.exec(l)
    const command = plain(m?.[2] ?? '').trim()
    return m && command !== '' && !/^(none|n\/a)\b/i.test(command) ? [{ name: (m[1] ?? '').replace(/:$/, ''), command }] : []
  })
}

// REVIEW.md's learned rules, one a line.
export const parseRules = (review: string): string[] => {
  const at = review.split('\n').findIndex(l => /^## .*Learned Rules/.test(l))
  return at < 0 ? [] : review.split('\n').slice(at + 1).flatMap(l => (/^[-*] \S/.test(l) ? [plain(l.slice(2)).trim()] : []))
}

// A map's progress from its tasks and the status of the task each was started as.
export function mapProgress(slug: string, title: string, tasks: MapTask[], started: Record<number, string>): HomeMap {
  const isMerged = (n: number) => started[n] === 'MERGED'
  const next = tasks.find(t => started[t.n] === undefined && t.blockedBy.every(isMerged))
  return { slug, title: title || slug, merged: tasks.filter(t => isMerged(t.n)).length, total: tasks.length, next: next?.request ?? '' }
}

// The question a task waits on, from `waiting_on` (`<kind>: <question>`) and `waiting_since`; null when it waits on none.
export function waitingOf(on: string, since: string): { question: string; since: string } | null {
  const question = plain(on.replace(/^[a-z-]+: /, '')).trim()
  return question === '' ? null : { question, since }
}

const fill = (command: string): Press => ({ kind: 'fill', command })

// What a task is waiting on, in one line, and the button that takes it on.
function needs(t: HomeTask): { sub: string; label: string; command: string } {
  switch (t.status) {
    case 'HALTED': return { sub: 'It ran out of rounds. Change what was agreed, or look at what is left.', label: 'Redesign', command: `/quorum:spec-and-eval --redesign ${t.slug}` }
    case 'ESCALATED': return { sub: 'The checks kept failing, so it stopped.', label: 'Continue', command: `/quorum:run ${t.slug}` }
    case 'DRAFT-AWAITING-VISUAL-SIGNOFF': return { sub: 'The mockup is ready to look at.', label: 'Look', command: `/quorum:run ${t.slug}` }
    case 'READY': return { sub: 'Everything passes. Hand it off when you like.', label: 'Look', command: `/quorum:run ${t.slug}` }
    default: return { sub: 'Look before it ships.', label: 'Look', command: `/quorum:run ${t.slug}` }
  }
}

const stageWordOf = (status: string) => stageWord(STAGES[stageOf(status, undefined)] ?? '')
const taskRow = (t: HomeTask, now: number, o: { sub: string; label: string; command: string }): Row => ({
  mark: markOf(t.status), text: t.title || t.slug, right: span2(now - t.changedAt), sub: o.sub, button: { label: o.label, press: fill(o.command) },
})

// A task's age: days past two of them.
function span2(ms: number): string {
  const h = Math.floor(Math.max(0, ms) / 3_600_000)
  return h >= 48 ? `${Math.floor(h / 24)} days` : span(Math.max(0, ms))
}

const COUNT = ['Nothing', 'One thing', 'Two things', 'Three things', 'Four things', 'Five things']
export function homeTitle(h: Home): string {
  const n = h.tasks.filter(t => t.waiting || markOf(t.status) !== 'working').length
  return `${COUNT[n] ?? `${n} things`} ${n <= 1 ? 'needs' : 'need'} you`
}

// What setup lacks, as one card; null when nothing is missing.
export function setupBlock(h: Home): Block | null {
  const s = h.setup
  const rows: Row[] = [
    ...(s.hasChecks ? [] : [{ mark: 'yours', text: 'No checks to run', sub: 'so nothing stops a task that breaks something' } as Row]),
    ...(s.hasReview ? [] : [{ mark: 'yours', text: 'No REVIEW.md', sub: 'so reviewers don’t know what matters here' } as Row]),
    ...(s.hasCommands ? [] : [{ mark: 'yours', text: 'No commands listed for testing and starting the app', sub: 'so Claude has to guess them' } as Row]),
  ]
  return rows.length === 0 ? null : { key: 'setup', title: rows.length === 3 ? 'This folder isn’t set up yet' : 'Setup is missing something', rows, isCard: true, buttons: [{ label: 'Set it up', press: fill('/quorum:init-pipeline'), isMain: true }] }
}

// `reviews`: the repo's reviews, newest first. The newest one this chat ran asks what to do with what it found.
export function homeBlocks(h: Home, now: number, reviews: Review[] = []): Block[] {
  const mine = reviews[0]?.isOurs ? reviews[0] : null
  // A task with a question is listed once, under its question, the oldest first as `quorum-state waiting` prints them.
  const since = (t: HomeTask) => t.waiting?.since ?? ''
  const asked = h.tasks.filter(t => t.waiting).sort((a, b) => (since(a) < since(b) ? -1 : since(a) > since(b) ? 1 : 0))
  const rest = h.tasks.filter(t => !t.waiting)
  const yours = rest.filter(t => markOf(t.status) !== 'working')
  const working = rest.filter(t => markOf(t.status) === 'working')
  const quiet = working.filter(t => now - t.changedAt >= QUIET_TASK_MS)
  const going = working.filter(t => now - t.changedAt < QUIET_TASK_MS)
  return filled([
    setupBlock(h),
    mine ? reviewCardBlock(mine, { kind: 'page', page: `review:${mine.id}` }) : null,
    asked.length === 0 ? null : {
      key: 'waiting', title: 'Waiting for your answer', isCard: true,
      rows: capped(asked.map((t): Row => ({
        mark: 'yours', text: t.waiting?.question ?? '', right: since(t).slice(0, 10), sub: t.title || t.slug, button: { label: 'Answer', press: fill(`/quorum:run ${t.slug}`) },
      })), 8),
    },
    yours.length === 0 ? null : { key: 'needs', title: 'Needs you', isCard: true, rows: capped(yours.map(t => taskRow(t, now, needs(t))), 8) },
    going.length === 0 ? null : { key: 'going', title: 'Going on', rows: capped(going.map(t => taskRow(t, now, { sub: [stageWordOf(t.status), t.worktree ? 'in its own folder' : ''].filter(Boolean).join(' · '), label: 'Open', command: `/quorum:run ${t.slug}` })), 6) },
    quiet.length === 0 ? null : { key: 'quiet', title: 'Gone quiet', rows: capped(quiet.map(t => ({ ...taskRow(t, now, { sub: `it stopped at ${stageWordOf(t.status)}`, label: 'Pick it up', command: `/quorum:run ${t.slug}` }), mark: 'todo' as const })), 6) },
    h.maps.length === 0 ? null : {
      key: 'maps', title: 'Bigger plans', right: plural(h.maps.length, 'map'),
      rows: h.maps.map((m): Row => ({
        mark: m.total > 0 && m.merged === m.total ? 'done' : 'todo', text: m.title, right: m.total > 0 ? `${m.merged} of ${m.total} merged` : 'being worked out', press: { kind: 'page', page: `map:${m.slug}` },
        ...(m.next ? { sub: `Next: ${m.next}`, button: { label: 'Start', press: fill(`/quorum:run --map ${m.slug}`) } } : m.total === 0 ? { button: { label: 'Open', press: fill(`/quorum:map ${m.slug}`) } } : {}),
      })),
    },
    h.later.length === 0 ? null : { key: 'later', title: 'Left for later', rows: capped(h.later.map((l): Row => ({ mark: 'todo', text: l.text, sub: `from ${l.from}`, button: { label: 'Start', press: fill(`/quorum:run ${l.text}`) } })), 5) },
    h.reports.length === 0 ? null : {
      key: 'research', title: 'Research', right: plural(h.reports.length, 'question'),
      rows: capped(h.reports.map((r): Row => ({ mark: r.isDone ? 'done' : 'todo', text: r.question, right: r.isDone ? 'answered' : 'no answer yet', press: { kind: 'page', page: `research:${r.slug}` } })), 6),
    },
    h.merged === 0 ? null : { key: 'finished', title: 'Finished', rows: [{ mark: 'done', text: `${plural(h.merged, 'task')} merged` }] },
    {
      key: 'start', title: 'Start something', rows: [], note: 'Each fills your prompt. You press Enter.',
      buttons: [
        { label: 'New task', press: fill('/quorum:run'), isMain: true }, { label: 'Fix a bug', press: fill('/quorum:run --bug') },
        { label: 'Research a question', press: fill('/quorum:research') }, { label: 'Map something big', press: fill('/quorum:map') }, { label: 'Review a change', press: fill('/quorum:review') },
      ],
    },
  ])
}

export type Settings = { maxRounds: number; clearGate: number; securityOnMedium: boolean; reviewerModel: string; helperModel: string }

export function settingsOf(o: Record<string, unknown>): Settings {
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const str = (v: unknown) => (typeof v === 'string' && v !== '' ? v : 'ask')
  return { maxRounds: num(o.max_rounds, 3), clearGate: num(o.clear_gate, 30), securityOnMedium: o.security_on_medium === true, reviewerModel: str(o.reviewer_model), helperModel: str(o.helper_model) }
}

const modelWords = (m: string) => (m === 'ask' ? 'asked once a task' : m === 'inherit' ? 'same model as the chat' : m)

// The folder's page: its commands, the rules reviewers learned here, and the settings a run follows.
export function folderBlocks(h: Home, s: Settings): Block[] {
  return filled([
    setupBlock(h),
    h.setup.commands.length === 0 ? null : { key: 'commands', title: 'How this folder is checked', rows: h.setup.commands.map((c): Row => ({ mark: 'done', text: c.name, sub: c.command })), note: 'From CLAUDE.md or AGENTS.md.' },
    { key: 'rules', title: 'What reviewers look for here', right: `${h.setup.rules.length} learned`, rows: capped(h.setup.rules.map((text): Row => ({ tag: 'rule', text })), 12, 'in REVIEW.md'), note: h.setup.rules.length > 0 ? 'From REVIEW.md. Rules added from lessons.' : 'None yet. A lesson from a finished task can become one.' },
    {
      key: 'settings', title: 'How it runs', rows: [
        { mark: 'todo', text: 'Reviewers', right: modelWords(s.reviewerModel) },
        { mark: 'todo', text: 'Small helpers', right: modelWords(s.helperModel) },
        { mark: 'todo', text: 'Security review', right: s.securityOnMedium ? 'medium and high risk' : 'high risk only' },
        { mark: 'todo', text: 'Review rounds', right: `${s.maxRounds} at most` },
        { mark: 'todo', text: 'Offer to clear the chat', right: s.clearGate === 0 ? 'never' : `after ${s.clearGate} requests` },
      ],
      note: 'Change these in the plugin’s settings.',
    },
  ])
}
