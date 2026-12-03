// The Plan pane's pure model: join a task's plan.md, rd.md, ticket.md, files.tsv and plan review rounds into one
// PlanView, then give each box its counts and rows from it, so the header's covered count and the Criteria table's
// `!` marks come from the same coverage. No `$` here, so tests can call it directly.

import type { ChangedFile, CriteriaRow, HistoryRow, ParsedStep, PlanCoverage, PlanFile, PlanFinding, PlanView, Requirement, RiskRow } from '../../types'
import { findingsInSpan, keptFindings, parsePlan, parseTicketCriteria, parseTicketMd, planWaves, stripControls } from './plan-md.js'
import { plural } from './task'
import { repoPath, splitLoc } from './tree'

// The view of one task. `rounds` are the plan review's rounds as roundHistory reads them; `current` is state.md's
// `plan_rounds`, whose survivors alone give `findings`; `roots` are the roots a finding's path is made relative to.
export function planViewOf(input: { slug: string; plan: string; rd: string; ticket: string | null; files: ChangedFile[] | null; requirements: Requirement[]; rounds: { n: number; survivors: string | null }[]; current: number; roots: string[] }): PlanView {
  const current = input.rounds.find(r => r.n === input.current)?.survivors ?? null
  const findings: PlanFinding[] = (current === null ? [] : keptFindings(current)).map(f => {
    const at = splitLoc(f.loc)
    const finding: PlanFinding = { path: repoPath(at.path, input.roots), line: at.line, tag: f.tag, title: f.title }
    if (f.id !== undefined) finding.id = f.id
    return finding
  })
  const rounds: PlanView['rounds'] = []
  for (const r of input.rounds) {
    if (r.survivors !== null) rounds.push({ n: r.n, ids: keptFindings(r.survivors).flatMap(f => (f.id === undefined ? [] : [f.id])) })
  }
  return {
    slug: input.slug,
    plan: parsePlan(input.plan),
    requirements: input.requirements.map(r => ({ n: r.n, title: stripControls(r.title) })),
    ticket: parseTicketMd(input.ticket ?? ''),
    criteria: parseTicketCriteria(input.rd),
    files: input.files,
    findings,
    rounds,
  }
}

// A requirement token's number: `4b` is requirement 4.
const reqNumber = (r: string) => Number(/^\d+/.exec(r)?.[0] ?? NaN)

// The steps whose `requirements:` hold any of `reqs`, and the steps those wait on (their direct `Depends on`),
// each ascending and once.
function stepsFor(v: PlanView, reqs: string[]): { steps: number[]; waitsOn: number[] } {
  const nums = reqs.map(reqNumber)
  const named = v.plan.steps.filter(s => s.requirements.some(n => nums.includes(n)))
  const asc = (ns: number[]) => [...new Set(ns)].sort((a, b) => a - b)
  return { steps: asc(named.map(s => s.n)), waitsOn: asc(named.flatMap(s => s.dependsOn)) }
}

// Each rd.md requirement with the steps that name it.
export function coverageOf(v: PlanView): PlanCoverage[] {
  return v.requirements.map(r => ({ n: r.n, title: r.title, steps: stepsFor(v, [r.n]).steps }))
}

// The Header's line, `<risk> · <N> steps`, and its items: `<N> of <M> requirements covered` when rd.md has
// requirements, the open questions (Decide lines that aren't `none`), and `checks change` for a non-empty Checks
// changes.
export function planHeader(v: PlanView): { line: string; items: string[] } {
  const steps = plural(v.plan.steps.length, 'step')
  const items: string[] = []
  const coverage = coverageOf(v)
  if (coverage.length > 0) items.push(`${coverage.filter(c => c.steps.length > 0).length} of ${plural(coverage.length, 'requirement')} covered`)
  if (v.plan.decide.length > 0) items.push(plural(v.plan.decide.length, 'open question'))
  if (v.plan.checksChanges.length > 0) items.push('checks change')
  return { line: v.plan.risk === '' ? steps : `${v.plan.risk} · ${steps}`, items }
}

// The build waves as rows, `wave <n>: step <a> ‖ step <b>`.
export function waveRows(v: PlanView): string[] {
  return planWaves(v.plan.steps).map((wave, i) => `wave ${i + 1}: ${wave.map(n => `step ${n}`).join(' ‖ ')}`)
}

// Every path the plan's steps name, once, in plan order; deleted when any step marks it `(delete)`.
export function plannedFiles(v: PlanView): PlanFile[] {
  const out: PlanFile[] = []
  for (const f of v.plan.steps.flatMap(s => s.files)) {
    const had = out.find(o => o.path === f.path)
    if (had) had.deleted = had.deleted || f.deleted
    else out.push({ path: f.path, deleted: f.deleted })
  }
  return out
}

// A path's mark from files.tsv: its letter, `D −<removed>` for a delete with a line count, `?` for a path it doesn't
// list, and '' without files.tsv.
export function fileMark(path: string, files: ChangedFile[] | null): string {
  if (files === null) return ''
  const row = files.find(f => f.path === path)
  if (!row) return '?'
  return row.letter === 'D' && typeof row.removed === 'number' ? `D −${row.removed}` : row.letter
}

// The current round's findings on a step's span of `.tasks/<slug>/plan.md`.
export function stepFindings(v: PlanView, step: Pick<ParsedStep, 'from' | 'to'>): PlanFinding[] {
  return findingsInSpan(v.findings, `.tasks/${v.slug}/plan.md`, step.from, step.to)
}

// The Criteria table. With a ticket and rd.md's criteria: one `✓`/`−` row per criterion, then one `!` row per
// requirement no step names. Otherwise (no ticket, no section, or its `- none:` line): one row per requirement,
// marked `!` when no step names it. [] with neither criteria nor requirements.
export function criteriaRows(v: PlanView): CriteriaRow[] {
  const coverage = coverageOf(v)
  const reqRow = (c: PlanCoverage): CriteriaRow => ({ mark: c.steps.length > 0 ? '' : '!', id: '', reqs: [c.n], ...stepsFor(v, [c.n]), leftOut: '', text: c.title })
  if (v.ticket === null || v.criteria === null || v.criteria.length === 0) return coverage.map(reqRow)
  const ticket = v.ticket
  const rows = v.criteria.map((c): CriteriaRow => {
    const text = ticket.criteria.find(t => t.id === c.id)?.text ?? ''
    if ('leftOut' in c) return { mark: '−', id: c.id, reqs: [], steps: [], waitsOn: [], leftOut: c.leftOut, text }
    return { mark: '✓', id: c.id, reqs: c.reqs, ...stepsFor(v, c.reqs), leftOut: '', text }
  })
  return [...rows, ...coverage.filter(c => c.steps.length === 0).map(reqRow)]
}

// The first three risks, each without its trailing `(step N)` or `(steps N, M)`, and the steps that names.
export function riskRows(v: PlanView): RiskRow[] {
  return v.plan.risks.slice(0, 3).map(r => ({ text: r.text.replace(/\s*\(steps? \d+(?:, \d+)*\)(\.?)$/, '$1'), steps: r.steps }))
}

// History: each `## Changes in round <n>` with its bullets, then each review round's finding IDs, or `none`.
export function historyRows(v: PlanView): HistoryRow[] {
  const out: HistoryRow[] = []
  for (const c of v.plan.changes) {
    out.push({ kind: 'changes', text: `Changes in round ${c.round}` })
    for (const l of c.lines) out.push({ kind: 'bullet', text: l.text })
  }
  for (const r of v.rounds) out.push({ kind: 'findings', text: `Round ${r.n} findings: ${r.ids.length > 0 ? r.ids.join(', ') : 'none'}` })
  return out
}
