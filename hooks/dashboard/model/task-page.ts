// The task's own page in the Quorum panel: reading the files its Snapshot doesn't, and the blocks each stage shows. A
// block whose facts aren't on disk isn't drawn, so nothing on the page is a guess. No `$` here.

import type { RecordRow, Snapshot, Stage, TaskPage } from '../../../types'
import { capped, filled } from './blocks'
import type { Block, Row } from './blocks'
import { plain, plural, section } from './plan-md.js'
import { stageWord } from './rail'
import { currentStage, hasEarlyBlind, SLICE_AT } from './task'
import { REVIEW_PANE } from './tabs'
import { awaitingOf } from './tree'

const openReview: Block['buttons'] = [{ label: 'Open Review', press: { kind: 'panel', id: REVIEW_PANE } }]
const lines = (text: string) => text.split('\n').map(l => l.replace(/\r$/, ''))
const isNone = (text: string) => text === '' || /^none\b/i.test(text)

const wholeText = (ls: string[]) => plain(ls.join('\n').replace(/<!--[\s\S]*?-->/g, ' ')).replace(/\s+/g, ' ').trim()

// `- ` items with their indented lines joined on.
function items(ls: string[]): string[] {
  const out: string[] = []
  for (const l of ls) {
    if (/^[-*] /.test(l)) out.push(l.slice(2).trim())
    else if (/^\s+\S/.test(l) && out.length > 0) out[out.length - 1] += ` ${l.trim()}`
    else if (l.trim() !== '') continue
  }
  return out
}

export function parseRecord(text: string): RecordRow[] {
  return lines(text).flatMap(l => {
    const [at, kind, ...fields] = l.split('\t')
    return /^\d{9,11}$/.test(at ?? '') && kind ? [{ at: Number(at) * 1000, kind, fields }] : []
  })
}

// request.md as the person gave it: the text before `## Answers`, without its title.
export function parseRequest(text: string): string {
  const all = lines(text)
  const end = all.findIndex(l => /^## (Answers|Approach)\b/.test(l))
  return wholeText((end < 0 ? all : all.slice(0, end)).filter(l => !/^#+ /.test(l)))
}

// The reason after rd.md's tier: `- **Risk tier:** MEDIUM. People run it.`
export const riskReason = (rd: string) => plain(/^- \*\*Risk tier:\*\*[ \t]*(?:LOW|MEDIUM|HIGH)[.:,]?[ \t]*(.*)$/m.exec(rd)?.[1] ?? '').trim()

// `DROP [TAG] <location> — <reason>` lines of votes.md, and how many out-of-scope.md holds.
export function parseAside(votes: string): { at: string; why: string }[] {
  return lines(votes).flatMap(l => {
    const m = /^DROP (?:\[[A-Z-]+\] )?(.*?) — (.*)$/.exec(l)
    return m ? [{ at: m[1] ?? '', why: plain((m[2] ?? '').replace(/^\([a-z]\)\s*/, '')) }] : []
  })
}

// A first-time user's report, with what its triage put down to this change, near it and elsewhere.
export function parseTried(blind: string, triage: string, isEarly: boolean): TaskPage['tried'] {
  const all = lines(blind)
  const said = (tag: string) => all.flatMap(l => (l.startsWith(`- ${tag}: `) ? [plain(l.slice(tag.length + 4))] : []))
  let head = ''
  const tally: Record<string, number> = {}
  for (const l of lines(triage)) {
    if (/^[A-Z][A-Za-z -]*:\s*$/.test(l)) head = l.trim()
    else if (l.startsWith('- ') && !/^-\s+none\b/i.test(l)) tally[head] = (tally[head] ?? 0) + 1
  }
  return {
    isEarly,
    goal: plain(/^Goal: *(.*)$/m.exec(blind)?.[1] ?? '').trim(),
    result: /^Result:\s*(REACHED|NOT REACHED)/m.exec(blind)?.[1] ?? '',
    stuck: said('BLOCKER'),
    small: said('FRICTION'),
    steps: section(blind.replace(/^Steps:/m, '## Steps'), 'Steps').filter(l => /^\d+\. /.test(l)).length,
    caused: (tally['CAUSED:'] ?? 0) + (tally['CAUSED-LOW:'] ?? 0),
    near: tally['RELATED:'] ?? 0,
    before: (tally['UNRELATED:'] ?? 0) + (tally['DATA-GAP:'] ?? 0),
  }
}

// The titles under a triage report's `Follow-up drafts:`.
export function parseLater(triage: string): string[] {
  const all = lines(triage)
  const at = all.findIndex(l => /^Follow-up drafts:/.test(l))
  return at < 0 ? [] : all.slice(at).flatMap(l => (/^### \S/.test(l) ? [plain(l.slice(4)).trim()] : []))
}

// The newest `## Default taken` block of state.md: what goes back for one last fix, and what waits for the review.
export function parseCarried(state: string): TaskPage['carried'] {
  const blocks = state.split(/^## /m).filter(b => b.startsWith('Default taken'))
  return items(lines(blocks.at(-1) ?? '')).flatMap(t => {
    const m = /^\**(fixing|saved)\**:?\**\s*[—·-]?\s*(.+)$/.exec(t)
    return m ? [{ kind: m[1] as 'fixing' | 'saved', text: plain(m[2] ?? '') }] : []
  })
}

// What the person must know nobody asked for: the final proof's `Unrequested:` line, or the items under it.
export function parseExtra(proof: string): string[] {
  const all = lines(proof)
  const at = all.findIndex(l => /^Unrequested:/.test(l))
  if (at < 0) return []
  const first = (all[at] ?? '').replace(/^Unrequested:\s*/, '').trim()
  const rest: string[] = []
  for (const l of all.slice(at + 1)) {
    if (!/^\s*- /.test(l)) break
    rest.push(l.replace(/^\s*- /, ''))
  }
  return [first, ...rest].map(t => plain(t).trim()).filter(t => !isNone(t))
}

export type PageFiles = {
  request: string | null; rd: string; plan: string; state: string; record: string; notChecked: string; look: string; proofFinal: string
  votes: string; outOfScope: string; work: TaskPage['work']; drafts: TaskPage['drafts']; blind: string; isEarly: boolean; triage: string; simplify: string | null; failed: string
}

// The page's facts, from the texts its reader found ('' or null for a file that isn't there).
export function taskPageOf(slug: string, f: PageFiles): TaskPage {
  const aside = parseAside(f.votes)
  return {
    slug,
    said: parseRequest(f.request ?? ''),
    why: riskReason(f.rd),
    undo: wholeText(section(f.rd, /^## (Rollback plan.*?)\s*$/m.exec(f.rd)?.[1] ?? 'Rollback plan')),
    asks: items(section(f.plan, 'At a glance')).flatMap(t => {
      const m = /^\*\*Decide:\*\*\s*(.*)$/.exec(t)
      return m && !isNone(m[1] ?? '') ? [plain(m[1] ?? '')] : []
    }),
    unlocks: items(section(f.plan, 'Checks changes')).filter(t => !isNone(t)).flatMap(t => /`([^`]+)`/.exec(t)?.[1] ?? []),
    record: parseRecord(f.record),
    notChecked: lines(f.notChecked).flatMap(l => {
      const [step, text] = l.split('\t')
      return step && text ? [{ step, text }] : []
    }),
    looks: lines(f.look).flatMap(l => {
      const i = l.indexOf(': ')
      return l.trim() === '' ? [] : [i < 0 ? { at: l, why: '' } : { at: l.slice(0, i), why: l.slice(i + 2) }]
    }),
    extra: parseExtra(f.proofFinal),
    aside: aside.slice(0, 20),
    asideCount: aside.length,
    outOfScope: lines(f.outOfScope).filter(l => l.startsWith('DROP ')).length,
    later: parseLater(f.triage),
    tried: f.blind === '' ? null : parseTried(f.blind, f.triage, f.isEarly),
    simplify: f.simplify === null ? null : { kept: lines(f.simplify).filter(l => l.startsWith('kept:')).length, replaced: lines(f.simplify).filter(l => l.startsWith('replaced:')).length },
    carried: parseCarried(f.state),
    work: f.work,
    drafts: f.drafts,
    failed: lines(f.failed).filter(l => l.trim() !== '').slice(-8),
  }
}

const RISK_WORD: Record<string, string> = { LOW: 'low risk', MEDIUM: 'medium risk', HIGH: 'high risk' }
export const riskWord = (risk: string) => RISK_WORD[risk] ?? 'no risk set'

// A time as a page says it: `45s`, `7m`, `1h 20m`.
export function span(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.round(s / 60)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 > 0 ? ` ${m % 60}m` : ''}`
}

// Each status in words, for a change the record holds.
const STATUS_WORD: Record<string, string> = {
  SPECCING: 'Writing the requirements', 'DRAFT-AWAITING-VISUAL-SIGNOFF': 'The mockup is ready for you', PLANNING: 'Planning', BUILDING: 'Building',
  IN_REVIEW: 'In review', CONVERGED: 'The review is done', 'BLIND-TEST': 'A first-time user is trying it', READY: 'It is ready to hand off',
  'AWAITING-HUMAN': 'It is ready for your review', MERGED: 'Merged', HALTED: 'It stopped and needs you', ESCALATED: 'The checks kept failing, so it stopped',
}

// How long away counts as having left.
export const AWAY_MS = 30 * 60_000

// Since the person's last prompt, once that is AWAY_MS ago: what the record says happened. Null while they are here, when
// no prompt was seen, or when nothing happened.
export function sinceBlock(p: TaskPage, lastPrompt: number, now: number): Block | null {
  if (lastPrompt === 0 || now - lastPrompt < AWAY_MS) return null
  const rows = p.record.filter(r => r.at > lastPrompt).flatMap((r): Row[] => {
    const right = `${span(now - r.at)} ago`
    if (r.kind === 'status') {
      const to = r.fields[1] ?? ''
      const mark = to === 'HALTED' || to === 'ESCALATED' ? 'stopped' : to === 'AWAITING-HUMAN' || to === 'READY' || to === 'DRAFT-AWAITING-VISUAL-SIGNOFF' ? 'yours' : 'done'
      return STATUS_WORD[to] ? [{ mark, text: STATUS_WORD[to], right }] : []
    }
    if (r.kind === 'step') return [{ mark: r.fields[3] === 'pass' ? 'done' : 'todo', text: `Step ${r.fields[0] ?? ''} built`, right, ...(r.fields[3] === 'pass' ? {} : { sub: 'its checks are not confirmed' }) }]
    if (r.kind === 'checks') return [r.fields[0] === 'passed' ? { mark: 'done', text: 'The checks pass again', right } : { mark: 'again', text: r.fields[0] === 'timeout' ? 'The checks took too long' : 'The checks failed', right }]
    return []
  })
  return rows.length === 0 ? null : { key: 'since', title: `Since you left, ${span(now - lastPrompt)} ago`, rows: rows.slice(-6) }
}

// The questions the person answered in this task, newest last; the plan's approval is a stage, not a choice.
export function decidedBlock(p: TaskPage, title = 'Decided so far'): Block | null {
  const rows = p.record.filter(r => r.kind === 'decision').map((r): Row => ({ mark: 'done', text: r.fields[2] ?? '', sub: r.fields[1] ?? '', right: 'you' })).filter(r => r.text !== '')
  return rows.length === 0 ? null : { key: 'decided', title, rows: capped(rows.reverse(), 6) }
}

const drafts = (t: Snapshot): Block | null => (t.planReviewRounds.length === 0 ? null : {
  key: 'drafts', title: 'Drafts',
  rows: t.planReviewRounds.map((r): Row => {
    const isLast = r.n === t.planReviewRounds.at(-1)?.n
    if (r.findings === null) return { mark: 'working', text: `Draft ${r.n}`, right: 'being read' }
    const n = r.findings.important
    return { mark: n > 0 && isLast ? 'again' : 'done', text: `Draft ${r.n}`, right: n > 0 ? `${n} important` : 'nothing important' }
  }),
})

function asksBlock(p: TaskPage): Block | null {
  const rows: Row[] = [
    ...p.asks.map((text): Row => ({ mark: 'yours', text })),
    ...p.unlocks.map((path): Row => ({ tag: 'lock', text: `Unlock ${path}`, sub: 'the build may change this check only if you approve' })),
  ]
  return rows.length === 0 ? null : { key: 'asks', title: 'What the plan asks you', rows }
}

const readBlock = (t: Snapshot, p: TaskPage): Block | null => (p.why === '' ? null : {
  key: 'risk', title: `Why it’s ${riskWord(t.risk)}`, rows: [{ text: p.why }],
  note: t.risk === 'LOW' ? 'So one reviewer reads the code, and nobody tries it as a first-time user.' : t.isFast ? 'So it takes the short way, with no plan.' : 'So reviewers read the spec, the plan and the code, and a first-time user tries it.',
})

const undoBlock = (p: TaskPage): Block | null => (p.undo === '' ? null : { key: 'undo', title: 'To undo it', rows: [{ text: p.undo }] })

const nonGoals = (t: Snapshot): Block | null => ((t.spec?.nonGoals.length ?? 0) === 0 ? null : { key: 'not-part', title: 'Not part of this', rows: capped((t.spec?.nonGoals ?? []).map((text): Row => ({ mark: 'todo', text })), 6) })

const size = (t: Snapshot): Block | null => (t.planSteps === 0 ? null : {
  key: 'size', title: 'Size', rows: [
    { mark: 'todo', text: 'Steps', right: String(t.planSteps) },
    ...(t.files ? [{ mark: 'todo', text: 'Files', right: String(t.files.files.length) } as Row] : []),
  ],
})

function builtBlock(t: Snapshot, p: TaskPage): Block | null {
  const last = new Map<string, RecordRow>()
  for (const r of p.record) if (r.kind === 'step') last.set(r.fields[0] ?? '', r)
  const rows = [...last.values()].map((r): Row => {
    const [k = '', sha = '', files = '', checks = '', secs = ''] = r.fields
    const isPass = checks === 'pass'
    return {
      mark: isPass ? 'done' : 'yours',
      text: `${k} ${t.steps.find(s => String(s.n) === k)?.title ?? 'Step'}`,
      sub: [/^\d+$/.test(secs) ? span(Number(secs) * 1000) : '', /^\d+$/.test(files) ? plural(Number(files), 'file') : '', isPass ? 'checks pass' : 'checks not confirmed'].filter(Boolean).join(' · '),
      ...(/^[0-9a-f]{7,}$/.test(sha) ? { right: sha.slice(0, 7) } : {}),
    }
  })
  return rows.length === 0 ? null : { key: 'built', title: 'Built', rows }
}

// The changed files no step of the plan names.
function offPlan(t: Snapshot): Block | null {
  if (!t.files || t.planSteps === 0) return null
  const rows = t.files.files.filter(f => f.steps.length === 0 && f.added !== null).map((f): Row => ({ mark: 'yours', text: f.path }))
  return rows.length === 0 ? null : { key: 'off-plan', title: 'Different from the plan', right: plural(rows.length, 'file'), rows: capped(rows, 6, 'in Files'), note: 'No step of the plan names these files.' }
}

const failedBlock = (t: Snapshot, p: TaskPage): Block | null => (p.failed.length === 0 || t.stopBlocks + t.stopTimeouts === 0 ? null : {
  key: 'failed', title: 'What the checks said', rows: p.failed.map((text): Row => ({ text, isDim: true })),
  note: t.status === 'ESCALATED' ? 'It tried enough times, so it stopped.' : 'Claude is fixing it. If it keeps failing, it stops and asks you.',
})

const uncheckedBlock = (p: TaskPage, title: string): Block | null => (p.notChecked.length === 0 ? null : {
  key: 'unchecked', title, rows: capped(p.notChecked.map((n): Row => ({ mark: 'yours', text: n.text, ...(/^\d+$/.test(n.step) ? { right: `step ${n.step}` } : {}) })), 8),
})

function afterBuild(t: Snapshot): Block | null {
  const rows: Row[] = [
    ...(t.planSteps >= SLICE_AT && t.builtSteps < t.planSteps ? [] : t.marks.hasSimplify ? [] : [{ mark: 'todo', text: 'Cut what isn’t needed' } as Row]),
    ...(hasEarlyBlind(t.risk, t.isFast) ? [{ mark: 'todo', text: 'An early try by a first-time user' } as Row] : []),
    { mark: 'todo', text: 'Review' },
  ]
  return { key: 'after', title: 'After the last step', rows }
}

// Round by round: how many were raised, left outside the change, set aside and kept, and how many of the kept are gone.
function funnel(t: Snapshot, p: TaskPage): Block | null {
  const r = t.rounds.findLast(x => x.findings !== null)
  if (!r?.findings || r.candidates === null) return null
  const kept = r.findings.important + r.findings.nit + r.findings.preExisting
  const fixed = t.codeView?.findings.filter(f => f.state === 'fixed').length ?? 0
  const bar = (n: number) => '▇'.repeat(Math.max(n > 0 ? 1 : 0, Math.round((n / Math.max(1, r.candidates ?? 1)) * 12)))
  const row = (text: string, n: number): Row => ({ text: `${text.padEnd(20)}${bar(n)}`, right: String(n) })
  return {
    key: 'funnel', title: `Round ${r.n}, from raised to kept`,
    rows: [row('Raised', r.candidates), ...(p.outOfScope > 0 ? [row('Outside this change', p.outOfScope)] : []), ...(p.asideCount > 0 ? [row('Set aside', p.asideCount)] : []), row('Kept', kept), ...(fixed > 0 ? [row('Fixed since round 1', fixed)] : [])],
    buttons: openReview,
  }
}

function keptBlock(t: Snapshot): Block | null {
  const open = t.codeView?.findings.filter(f => f.state === 'open' && f.tag === 'IMPORTANT') ?? []
  if (open.length === 0) return null
  return {
    key: 'kept', title: 'Kept', right: awaitingOf(t.codeView, t.rereview) > 0 ? 'being read again' : '',
    rows: capped(open.map((f): Row => ({
      mark: t.rereview.includes(f.path) ? 'again' : 'stopped', text: f.title,
      sub: [f.path === '' ? '' : `${f.path}${f.line === null ? '' : `:${f.line}`}`, f.security ? `security, ${f.security}` : '', t.rereview.includes(f.path) ? 'changed since, being read again' : ''].filter(Boolean).join(' · '),
    })), 6, 'in Files'),
  }
}

const asideBlock = (p: TaskPage): Block | null => (p.aside.length === 0 ? null : {
  key: 'aside', title: 'Set aside, and why', rows: capped(p.aside.map((a): Row => ({ mark: 'todo', text: a.why, sub: a.at })), 5),
})

function beforeReview(p: TaskPage): Block | null {
  const rows: Row[] = [
    ...(p.simplify ? [{ mark: 'done', text: 'Cut what wasn’t needed', ...(p.simplify.replaced > 0 ? { right: `${p.simplify.replaced} replaced` } : {}) } as Row] : []),
    ...(p.tried?.isEarly ? [{ mark: p.tried.result === 'REACHED' ? 'done' : 'again', text: p.tried.result === 'REACHED' ? 'The early try reached the goal' : 'The early try got stuck', right: plural(p.tried.stuck.length + p.tried.small.length, 'snag') } as Row] : []),
  ]
  return rows.length === 0 ? null : { key: 'before', title: 'Before review', rows }
}

function triedBlocks(p: TaskPage): (Block | null)[] {
  const t = p.tried
  if (!t) return []
  return [
    t.goal === '' ? null : { key: 'goal', title: 'The goal it was given', rows: [{ text: `“${t.goal}”` }], note: 'Tried by an agent that can’t read the code.' },
    {
      key: 'tried', title: 'What happened', right: t.result === 'REACHED' ? 'reached the goal' : t.result === '' ? '' : 'didn’t get there',
      rows: [
        ...(t.steps > 0 ? [{ mark: t.result === 'REACHED' ? 'done' : 'stopped', text: plural(t.steps, 'step'), sub: 'each one is in its report' } as Row] : []),
        ...t.stuck.map((text): Row => ({ mark: 'stopped', text, right: 'stuck' })),
        ...capped(t.small.map((text): Row => ({ mark: 'yours', text, right: 'small snag' })), 5),
      ],
    },
    t.stuck.length + t.small.length === 0 || t.caused + t.near + t.before === 0 ? null : {
      key: 'whose', title: 'Was it our doing?', rows: [
        { mark: t.caused > 0 ? 'yours' : 'done', text: 'Caused by this change', right: String(t.caused) },
        { mark: 'todo', text: 'Near this change', right: String(t.near) },
        { mark: 'todo', text: 'There before', right: String(t.before) },
      ],
    },
  ]
}

function handOff(t: Snapshot, p: TaskPage): (Block | null)[] {
  const important = t.rounds.reduce((n, r) => n + (r.findings?.important ?? 0), 0)
  const took: Row[] = [
    ...(t.planSteps > 0 ? [{ mark: 'done', text: 'Spec, plan, build', right: plural(t.planSteps, 'step') } as Row] : []),
    ...(t.rounds.length > 0 ? [{ mark: 'done', text: 'Review', right: `${plural(t.rounds.length, 'round')}, ${important} found` } as Row] : []),
    ...(p.tried && !p.tried.isEarly ? [{ mark: p.tried.result === 'REACHED' ? 'done' : 'stopped', text: 'First-time user', right: p.tried.result === 'REACHED' ? 'reached the goal' : 'didn’t get there' } as Row] : []),
  ]
  return [
    p.looks.length === 0 ? null : { key: 'look', title: 'Look here first', rows: p.looks.map((l, i): Row => ({ tag: String(i + 1), text: l.at, sub: l.why })) },
    p.carried.length === 0 ? null : { key: 'carried', title: 'Past the limit', rows: p.carried.map((c): Row => ({ mark: 'yours', text: c.text, right: c.kind === 'fixing' ? 'one last fix' : 'for you to judge' })) },
    uncheckedBlock(p, 'Not checked by the builder'),
    p.extra.length === 0 ? null : { key: 'extra', title: 'Added without being asked', rows: p.extra.map((text): Row => ({ mark: 'yours', text })) },
    decidedBlock(p, 'What you decided on the way'),
    took.length === 0 ? null : { key: 'took', title: 'What it took', rows: took, buttons: t.rounds.length > 0 ? openReview : [] },
    undoBlock(p),
    p.later.length === 0 ? null : { key: 'later', title: 'Left for later', rows: p.later.map((text): Row => ({ mark: 'todo', text, button: { label: 'Make a task', press: { kind: 'fill', command: `/quorum:spec-and-eval ${text}` } } })) },
  ]
}

// The blocks under the current stage's card, by the stage the task is on. `stages`: the rail's.
export function stageBlocks(t: Snapshot, p: TaskPage | null, stages: Stage[], lastPrompt: number, now: number): Block[] {
  if (!p || p.slug !== t.slug) return []
  const stage = t.status === 'MERGED' ? 'PR' : currentStage(stages)?.name ?? 'PR'
  const of: Record<string, () => (Block | null)[]> = {
    Spec: () => [p.said === '' ? null : { key: 'said', title: 'What you said', rows: [{ text: `“${p.said}”` }] }, readBlock(t, p), nonGoals(t), decidedBlock(p), undoBlock(p)],
    Plan: () => [drafts(t), asksBlock(p), size(t), decidedBlock(p)],
    Build: () => [failedBlock(t, p), builtBlock(t, p), offPlan(t), uncheckedBlock(p, 'What the builder couldn’t check'), decidedBlock(p), afterBuild(t)],
    Review: () => [failedBlock(t, p), funnel(t, p), keptBlock(t), asideBlock(p), beforeReview(p)],
    'Blind test': () => [failedBlock(t, p), ...triedBlocks(p)],
    PR: () => handOff(t, p),
  }
  return filled([sinceBlock(p, lastPrompt, now), ...(of[stage]?.() ?? [])])
}

// When the person is next needed, while Quorum works by itself; '' when the status says it is their move already.
export function nextNeed(status: string, isFast: boolean): string {
  if (status === 'SPECCING') return isFast ? 'your review' : 'agreeing what “done” means'
  if (status === 'PLANNING') return 'approving the plan'
  return ['BUILDING', 'IN_REVIEW', 'CONVERGED', 'BLIND-TEST'].includes(status) ? 'your review' : ''
}

// The bar of stages: each stage's word, its state's colour, and whether it is the current one.
export function stageBar(stages: Stage[]): { name: string; word: string; color: string; isCurrent: boolean; isSkipped: boolean }[] {
  const color: Record<Stage['state'], string> = { done: 'success', active: 'claude', next: 'claude', waiting: 'warning', stuck: 'error', todo: 'inactive', skipped: 'inactive' }
  const at = currentStage(stages)
  return stages.map(s => ({ name: s.name, word: stageWord(s.name), color: color[s.state], isCurrent: s === at, isSkipped: s.state === 'skipped' }))
}

