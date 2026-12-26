// The Agents panel's pages: who is working and what everyone waits for, every time agents were called in for the task,
// and where the time and the tokens went. What an agent did comes from what it saved, never from its word. No `$` here.

import type { Findings, Now, QuorumAgent, Reviewer, ReviewFacts, Snapshot, TaskPage } from '../../../types'
import { agentState } from './agents'
import { capped, filled } from './blocks'
import type { Block, Row } from './blocks'
import type { Page } from './page-names'
import { plural } from './plan-md.js'
import { readerName } from './review-page'
import { buildingStep, stepProgress, tokenCount } from './task'
import { span } from './task-page'

// The agents by role, in the words the panel uses.
const NAME: Record<string, string> = {
  builder: 'The builder', prover: 'The prover', planner: 'The planner', voter: 'The checker', blind: 'The first-time user', triage: 'The sorter',
  feasibility: 'The spec critic', improver: 'The spec improver', researcher: 'A researcher', 'source-verifier': 'The source checker', 'pr-writer': 'The PR writer',
}
export const agentName = (role: string) => NAME[role] ?? readerName(role)

// The one question each asks, or what it does.
const ASKS: Record<string, string> = {
  logic: 'Does the code do what it says?', architecture: 'Does it fit how this is built?', patterns: 'Is it done the way we do it?', docs: 'Do the guides still match?',
  tests: 'Would a test catch a break?', a11y: 'Can everyone use it?', security: 'Could someone misuse it?', feasibility: 'Can this be built as written?', improver: 'What does the spec leave out?',
  voter: 'Opens the code behind each point, then keeps it or sets it aside with a reason.', builder: 'Writes the code, one step at a time.', prover: 'Runs every check from nothing.',
  blind: 'Tries it with only the guides. It can’t read the code.', triage: 'Sorts what the first-time user met.', planner: 'Writes the plan.',
}

const seen = (f: Findings) => [f.important > 0 ? `${f.important} important` : '', f.nit > 0 ? `${f.nit} small` : '', f.preExisting > 0 ? `${f.preExisting} there before` : ''].filter(Boolean).join(', ') || 'nothing'
const isRunning = (a: QuorumAgent) => a.endedAt === null
const last = (crew: QuorumAgent[], role: string) => crew.findLast(a => a.role === role)
const doing = (a: QuorumAgent) => (a.callSince !== null ? a.calls.at(-1)?.words ?? '' : '')

// An agent at work: what it is doing now, and for how long.
const working = (a: QuorumAgent, now: number): Row => ({ mark: 'working', text: agentName(a.role), right: span(now - a.startedAt), sub: doing(a) || (ASKS[a.role] ?? '') })

function readerRow(r: Reviewer, crew: QuorumAgent[], now: number): Row {
  if (r.findings) return { mark: 'done', text: agentName(r.role), right: seen(r.findings), sub: ASKS[r.role] ?? '' }
  const a = last(crew, r.role)
  if (a && isRunning(a)) return working(a, now)
  if (a && agentState(a).word !== 'done') return { mark: 'stopped', text: agentName(r.role), right: 'not back', sub: howEnded(a) }
  return { mark: 'todo', text: agentName(r.role), right: 'not back yet', sub: ASKS[r.role] ?? '' }
}

const howEnded = (a: QuorumAgent) => (a.end === 'failed' ? 'It was cut off by an error.' : a.end === 'stopped' ? 'It was stopped.' : 'It ended, and Quorum didn’t see how.')

// What went wrong: an agent that didn't finish and wasn't started again, and one that has gone quiet.
function troubleBlocks(t: Snapshot | null, crew: QuorumAgent[], quiet: Record<string, number>): (Block | null)[] {
  const bad = crew.filter((a, i) => a.endedAt !== null && (a.end === 'failed' || a.end === 'stopped') && !crew.slice(i + 1).some(b => b.role === a.role && b.lens === a.lens))
  const still = crew.filter(a => isRunning(a) && quiet[a.id] !== undefined)
  return [
    bad.length === 0 ? null : {
      key: 'cut-off', title: bad.length === 1 && bad[0] ? `${agentName(bad[0].role)} didn’t finish` : `${bad.length} agents didn’t finish`, isCard: true,
      rows: capped(bad.map((a): Row => ({ mark: 'stopped', text: agentName(a.role), sub: `${howEnded(a)} ${a.role === 'builder' ? 'What it wrote is on disk, but may not be saved to git.' : a.outcome === null ? 'It left no report.' : 'It left a report.'}` })), 5),
      buttons: t ? [{ label: 'Carry on', isMain: true, press: { kind: 'fill', command: `/quorum:run ${t.slug}` } }] : [],
    },
    still.length === 0 ? null : { key: 'quiet', title: 'Quiet for a while', rows: still.map((a): Row => ({ mark: 'yours', text: agentName(a.role), right: span(quiet[a.id] ?? 0), sub: a.calls.length > 0 ? `Last seen: ${a.calls.at(-1)?.words ?? ''}` : 'It hasn’t done anything yet.' })), note: 'A long test run looks like this too.' },
  ]
}

type Rounded = Extract<Now, { kind: 'plan' | 'review' }>

// The round on show, in one sentence: what everyone is waiting for.
function roundSays(t: Snapshot, n: Rounded, crew: QuorumAgent[]): string {
  const [back, all] = [n.reviewers.filter(r => r.findings !== null).length, n.reviewers.length]
  const has = (role: string) => crew.some(a => a.role === role && isRunning(a))
  if (n.survivors) {
    const raised = (n.kind === 'plan' ? t.planReviewRounds : t.rounds).find(r => r.n === n.round)?.candidates ?? null
    const kept = n.survivors.important + n.survivors.nit + n.survivors.preExisting
    const what = `${raised === null ? '' : `${plural(raised, 'point')} raised, `}${kept} kept, ${n.survivors.important} important.`
    return `${what}${has('builder') ? ' The builder is fixing them.' : has('planner') ? ' The planner is changing the plan.' : ''}`
  }
  if (back < all) return `${back} of ${plural(all, 'reviewer')} ${back === 1 ? 'is' : 'are'} back. The checker starts when all of them are.`
  return has('voter') ? `All ${all} are back. The checker is reading the code behind each point.` : `All ${all} are back. The checker is next.`
}

function nowBlocks(t: Snapshot | null, crew: QuorumAgent[], now: number): (Block | null)[] {
  const live = crew.filter(isRunning)
  const n = t?.now
  const others = (roles: string[]): Block | null => {
    const rest = live.filter(a => !roles.includes(a.role))
    return rest.length === 0 ? null : { key: 'working', title: 'Working now', right: String(rest.length), rows: capped(rest.map(a => working(a, now)), 12) }
  }
  if (t && n && (n.kind === 'plan' || n.kind === 'review') && n.round > 0 && n.reviewers.length > 0) {
    const checker = last(crew, 'voter')
    return [
      { key: 'round', title: `${n.kind === 'plan' ? 'Plan' : 'Review'}, round ${n.round}`, right: `of ${n.of || t.maxRounds}`, rows: [{ text: roundSays(t, n, crew) }] },
      { key: 'readers', title: 'The reviewers', rows: n.reviewers.map(r => readerRow(r, crew, now)), note: 'They work at the same time and can’t see each other’s notes.' },
      { key: 'checker', title: 'The checker', rows: [n.survivors ? { mark: 'done', text: `Kept ${seen(n.survivors)}`, sub: ASKS.voter } : checker && isRunning(checker) ? working(checker, now) : { mark: 'todo', text: 'Waiting for the reviewers', sub: ASKS.voter }], buttons: n.kind === 'review' && n.survivors ? [{ label: 'Open Review', press: { kind: 'panel', id: 'quorum-review' } }] : [] },
      others([...n.reviewers.map(r => r.role), 'voter']),
    ]
  }
  if (t && n?.kind === 'spec' && n.reviewers.length > 0) return [{ key: 'readers', title: 'Reading the spec', rows: n.reviewers.map(r => readerRow(r, crew, now)) }, others(n.reviewers.map(r => r.role))]
  const building = t?.status === 'BUILDING' && live.some(a => a.role === 'builder') ? buildingStep(t.steps, stepProgress(t)) : null
  const step = t?.steps.find(s => s.n === building)
  return [
    step ? { key: 'step', title: `Building step ${step.n} of ${t?.steps.length ?? 0}`, rows: [{ text: step.title }] } : null,
    others([]),
    live.length > 0 ? null : { key: 'nobody', title: crew.length === 0 ? 'No Quorum agent has run yet' : 'Nobody is working right now', rows: [], note: crew.length === 0 ? 'Agents show here when a stage starts one.' : 'What the last ones did is under Each agent.' },
  ]
}

// Every time agents were called in, from what they saved, so it survives a clear and a new command.
function wholeBlocks(t: Snapshot, p: TaskPage | null, f: ReviewFacts | null): (Block | null)[] {
  const steps = new Map((p?.record ?? []).filter(r => r.kind === 'step').map(r => [r.fields[0] ?? '', r]))
  const secsOf = [...steps.values()].reduce((n, r) => n + (/^\d+$/.test(r.fields[4] ?? '') ? Number(r.fields[4]) : 0), 0)
  const round = (name: string, r: Snapshot['rounds'][number], readers: number): Row => ({
    mark: r.findings === null ? 'working' : 'done', text: name, right: readers > 0 ? plural(readers, 'reviewer') : '',
    sub: r.findings === null ? 'being read' : [r.candidates === null ? '' : `${r.candidates} raised`, r.findings.important + r.findings.nit + r.findings.preExisting === 0 ? 'nothing kept' : `kept ${seen(r.findings)}`].filter(Boolean).join(', '),
  })
  const tried = p?.tried
  const triedRow: Row[] = !tried ? [] : [{ mark: tried.result === 'REACHED' ? 'done' : 'stopped', text: tried.isEarly ? 'Early try' : 'Try it', right: '1 first-time user', sub: [tried.result === 'REACHED' ? 'reached the goal' : 'didn’t get there', plural(tried.stuck.length + tried.small.length, 'snag')].join(', ') }]
  const met = (t.proof?.verdicts ?? []).filter(v => v.verdict === 'MET').length
  const rows: Row[] = [
    ...t.planReviewRounds.map(r => round(`Plan, draft ${r.n}`, r, 0)),
    ...(steps.size > 0 ? [{ mark: t.planSteps > steps.size ? 'working' : 'done', text: 'Build', right: '1 builder at a time', sub: [`${steps.size}${t.planSteps > 0 ? ` of ${t.planSteps}` : ''} steps`, secsOf > 0 ? span(secsOf * 1000) : ''].filter(Boolean).join(', ') } as Row] : []),
    ...(tried?.isEarly ? triedRow : []),
    ...t.rounds.map(r => round(`Review, round ${r.n}`, r, f?.rounds.find(x => x.n === r.n)?.readers.length ?? 0)),
    ...(tried?.isEarly ? [] : triedRow),
    ...(t.proof && t.proof.verdicts.length > 0 ? [{ mark: met === t.proof.verdicts.length ? 'done' : 'stopped', text: 'Final proof', right: '1 prover', sub: `${met} of ${t.proof.verdicts.length} requirements met` } as Row] : []),
  ]
  return [
    rows.length === 0 ? null : { key: 'calls', title: 'Every time agents were called in', rows },
    {
      key: 'apart', title: 'Kept apart on purpose', rows: [
        { mark: 'done', text: 'Reviewers can’t see each other’s notes', sub: 'So one mistake doesn’t spread.' },
        { mark: 'done', text: 'The checker didn’t write any of the points' },
        { mark: 'done', text: 'The first-time user can’t see the code' },
        { mark: 'done', text: 'The prover starts from nothing', sub: 'It doesn’t trust earlier results.' },
      ],
      note: 'Agents agreeing isn’t proof. They can share a blind spot, so the Review panel shows what was tested and tried.',
    },
  ]
}

const GROUP: Record<string, string> = {
  builder: 'Building', prover: 'Proving', planner: 'Planning', blind: 'Trying it', triage: 'Trying it', feasibility: 'Spec review', improver: 'Spec review', researcher: 'Research', 'source-verifier': 'Research', 'pr-writer': 'Writing the PR',
}
const groupOf = (a: QuorumAgent) => GROUP[a.role] ?? (readerName(a.role) !== a.role || a.role === 'voter' ? (/plan-review/.test(a.reportPath) ? 'Plan review' : 'Code review') : 'Everything else')

// Shares of the agents this chat has seen since the last command: Quorum saves neither for the whole task.
function timeBlocks(crew: QuorumAgent[], now: number, p: TaskPage | null): (Block | null)[] {
  const by = new Map<string, { n: number; ms: number; tokens: number }>()
  for (const a of crew) {
    const g = by.get(groupOf(a)) ?? { n: 0, ms: 0, tokens: 0 }
    by.set(groupOf(a), { n: g.n + 1, ms: g.ms + Math.max(0, (a.endedAt ?? now) - a.startedAt), tokens: g.tokens + a.tokensIn + a.tokensOut })
  }
  const all = [...by].map(([name, g]) => ({ name, ...g }))
  const total = all.reduce((n, g) => n + g.tokens, 0)
  const steps = (p?.record ?? []).filter(r => r.kind === 'step' && /^\d+$/.test(r.fields[4] ?? ''))
  const longest = Math.max(1, ...steps.map(r => Number(r.fields[4])))
  return [
    all.length === 0 ? null : { key: 'time', title: 'Where the time went', right: 'added up', rows: [...all].sort((a, b) => b.ms - a.ms).map((g): Row => ({ text: g.name, right: span(g.ms), sub: plural(g.n, 'agent') })), note: 'Reviewers work side by side, so you wait less than this.' },
    total === 0 ? null : {
      key: 'tokens', title: 'Where the tokens went', right: tokenCount(total),
      rows: [...all].sort((a, b) => b.tokens - a.tokens).map((g): Row => ({ text: `${g.name.padEnd(16)}${'▇'.repeat(Math.max(g.tokens > 0 ? 1 : 0, Math.round((g.tokens / total) * 14)))}`, right: `${Math.round((g.tokens / total) * 100)}%` })),
      note: 'Agents seen in this chat since the last command. The main chat isn’t counted.',
    },
    steps.length === 0 ? null : { key: 'steps', title: 'How long each step took', rows: steps.map((r): Row => ({ text: `Step ${(r.fields[0] ?? '').padEnd(4)}${'▇'.repeat(Math.max(1, Math.round((Number(r.fields[4]) / longest) * 14)))}`, right: span(Number(r.fields[4]) * 1000) })) },
  ]
}

// The pages, first to last. `log` is the list of agents, which the panel draws itself, so it has no blocks. `quiet`: how
// long each quiet agent has been so, by id.
export function agentPages(t: Snapshot | null, page: TaskPage | null, facts: ReviewFacts | null, crew: QuorumAgent[], now: number, quiet: Record<string, number>): Page[] {
  const p = t && page?.slug === t.slug ? page : null
  const f = t && facts?.slug === t.slug ? facts : null
  return [
    { id: 'now', title: 'Right now', count: '', blocks: filled([...troubleBlocks(t, crew, quiet), ...nowBlocks(t, crew, now)]) },
    ...(crew.length > 0 ? [{ id: 'log', title: 'Each agent', count: String(crew.length), blocks: [] }] : []),
    ...(t ? [{ id: 'all', title: 'The whole task', count: '', blocks: filled(wholeBlocks(t, p, f)) }] : []),
    { id: 'time', title: 'Time and tokens', count: '', blocks: filled(timeBlocks(crew, now, p)) },
  ].filter(x => x.id === 'log' || x.blocks.length > 0)
}
