// Pure helpers for the dashboard: read state.md's frontmatter the way bin/quorum-state does, place a status on
// the stage rail, count findings the way bin/quorum-findings does, and read the specs, proofs, and reports the skills
// save in .tasks/<slug>/. No `$` here, so tests can call them directly.

import type { Blind, Check, EscalatedCause, Findings, Frontmatter, OtherTask, PlanStep, Proof, PullRequest, QuorumAgent, RailMarks, Requirement, Reviewer, Section, Snapshot, Spec, Spend, Stage, Verdict } from '../../../types'
import { clip, countPlanSteps, parseRequirements, plain, plural, repoPath, section, slashes, tableRows } from './plan-md.js'
import { cellWidth, cutEnd } from './tree'

export { countPlanSteps, keptFindings, parseFileList, parsePlanSteps, plural, section } from './plan-md.js'

export const STAGES = ['Spec', 'Plan', 'Build', 'Review', 'Blind test', 'PR'] as const

// Where each status sits on the rail. MERGED sits on the PR stage with every stage done (see stages). HALTED and
// ESCALATED keep the stage the task was in (see stageOf).
// DRAFT-AWAITING-VISUAL-SIGNOFF stays on Spec here, so the Now card keeps the spec card during the sign-off; railOf
// draws it on Plan.
const STAGE_OF: Record<string, number> = {
  SPECCING: 0,
  'DRAFT-AWAITING-VISUAL-SIGNOFF': 0,
  PLANNING: 1,
  BUILDING: 2,
  IN_REVIEW: 3,
  CONVERGED: 4,
  'BLIND-TEST': 4,
  READY: 5,
  'AWAITING-HUMAN': 5,
  MERGED: 5,
}

// The same table as skills/pipeline-laws "Where a task is, and what comes next", with its backticks dropped.
// SPECCING's has no /quorum: command, so no Next button is drawn while the spec is being written.
const NEXT: Record<string, string> = {
  SPECCING: 'The spec is being written; spec-and-eval <slug> resumes it if it stopped',
  'DRAFT-AWAITING-VISUAL-SIGNOFF': 'Review mockup.html, then /quorum:plan',
  PLANNING: '/quorum:plan',
  BUILDING: '/quorum:build, or /quorum:review-loop once code exists',
  IN_REVIEW: '/quorum:review-loop',
  CONVERGED: '/quorum:blind-test',
  'BLIND-TEST': 'Wait for /quorum:blind-test to finish',
  READY: '/quorum:pr-draft',
  'AWAITING-HUMAN': 'Review the files in the summary, then /quorum:pr-draft',
  MERGED: 'Done. Optionally /quorum:retro or /quorum:codify-lesson',
  HALTED: 'Pick a redesign from the post-mortem, then /quorum:spec-and-eval --redesign',
  ESCALATED: 'Find why the checks fail, then fix it; the next pass restores the status',
}

// The ESCALATED next step for a cause the Stop hook recorded; a failure, or no cause, keeps NEXT's.
const ESCALATED_NEXT: Partial<Record<EscalatedCause, string>> = {
  timeout: 'Raise verify_timeout_s (1700 at most); the next pass restores the status',
  killed: 'The system ended the checks: free memory or raise verify_timeout_s; the next pass restores the status',
}

export const isStuck = (status: string) => status === 'HALTED' || status === 'ESCALATED'

// A stage's mark and its colour, on the stage rail and the map's task dots.
export const GLYPH: Record<Stage['state'], [string, string]> = {
  done: ['✓', 'success'],
  active: ['●', 'claude'],
  next: ['◎', 'claude'],
  waiting: ['◆', 'warning'],
  stuck: ['✗', 'error'],
  todo: ['○', 'inactive'],
  skipped: ['–', 'inactive'],
}

// The status badge's color: green (success) when the task is MERGED, amber when it waits on the person, red when
// it's stuck, else the accent.
export const whoseMove = (status: string) =>
  status === 'MERGED' ? 'success'
    : isStuck(status) ? 'error'
      : status === 'READY' || status === 'AWAITING-HUMAN' || status === 'DRAFT-AWAITING-VISUAL-SIGNOFF' ? 'warning'
        : 'claude'

// The repo's other tasks as Other tasks lists them, by whose move each is (whoseMove): the stopped ones, then the ones
// waiting on the person, then the ones being worked on, each newest first. MERGED ones are left out: they are over.
export function orderOthers(tasks: OtherTask[]): OtherTask[] {
  const rank = (t: OtherTask) => ['error', 'warning', 'claude'].indexOf(whoseMove(t.status))
  return tasks.filter(t => t.status !== 'MERGED').sort((a, b) => rank(a) - rank(b) || b.changedAt - a.changedAt)
}

// Other tasks' folded row, what needs the person first so a narrow panel keeps it, such as
// `1 stopped · 2 waiting for you · 2 more unfinished · 1 in worktrees`, or `2 unfinished tasks` when none does.
export function othersSummary(tasks: OtherTask[]): string {
  const count = (move: string) => tasks.filter(t => whoseMove(t.status) === move).length
  const [stopped, waiting, inWorktrees] = [count('error'), count('warning'), tasks.filter(t => t.worktree).length]
  const rest = tasks.length - stopped - waiting
  return [
    stopped > 0 ? `${stopped} stopped` : '',
    waiting > 0 ? `${waiting} waiting for you` : '',
    rest === 0 ? '' : rest === tasks.length ? plural(rest, 'unfinished task') : `${rest} more unfinished`,
    inWorktrees > 0 ? `${inWorktrees} in worktrees` : '',
  ].filter(Boolean).join(' · ')
}

const unquote = (v: string) => {
  if (v.startsWith('"')) {
    let out = ''
    for (let i = 1; i < v.length; i++) {
      const c = v[i]
      if (c === '\\') { i++; out += v[i] ?? ''; continue }
      if (c === '"') break
      out += c
    }
    return out
  }
  return v.replace(/\s+#.*$/, '').trim()
}

export function parseFrontmatter(text: string): Frontmatter {
  const out: Frontmatter = {}
  const lines = text.split('\n')
  if (lines[0] !== '---') return out
  let cur = ''
  for (const line of lines.slice(1)) {
    if (line === '---') break
    if (/^\s*(#.*)?$/.test(line)) continue
    const item = /^\s+- (.*)$/.exec(line)
    if (item) {
      const list = out[cur]
      if (Array.isArray(list)) list.push(unquote(item[1] ?? ''))
      continue
    }
    const kv = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line)
    if (!kv) continue
    cur = kv[1] ?? ''
    const val = kv[2] ?? ''
    if (val === '' || val.startsWith('#')) out[cur] = []
    else if (val.startsWith('[')) {
      out[cur] = val.replace(/^\[/, '').replace(/\]\s*(#.*)?$/, '')
        .split(',').map(p => unquote(p.trim())).filter(p => p !== '')
    } else out[cur] = unquote(val)
  }
  return out
}

export const scalar = (fm: Frontmatter, key: string) => {
  const v = fm[key]
  return typeof v === 'string' && v !== 'null' && v !== '~' ? v : ''
}

export const count = (fm: Frontmatter, key: string) => Number(scalar(fm, key)) || 0

// state.md's escalated_cause: one of the three causes the Stop hook records, else '' (none, null, or anything else).
export const causeOf = (fm: Frontmatter): EscalatedCause => {
  const v = scalar(fm, 'escalated_cause')
  return v === 'failed' || v === 'timeout' || v === 'killed' ? v : ''
}

// The toast for a task the Stop hook escalated outside a run: the cause and its count in a row. No cause (a task
// escalated before the hook recorded one) names no count, since the limit it reached isn't known.
export function escalatedToast(cause: EscalatedCause, blocks: number, timeouts: number): string {
  if (cause === 'failed') return `ESCALATED: the Stop-hook checks failed ${plural(blocks, 'time')} in a row`
  if (cause === 'timeout') return `ESCALATED: the Stop-hook checks timed out ${plural(timeouts, 'time')} in a row`
  if (cause === 'killed') return `ESCALATED: the system ended the Stop-hook checks ${plural(timeouts, 'time')} in a row`
  return 'ESCALATED: the Stop-hook checks failed'
}

// The Stop hook's counts in a row, as the task view words them: the blocks, the timeouts, or both; '' for neither.
export function stopHookNote(blocks: number, timeouts: number): string {
  const parts = [blocks > 0 ? `blocked ${plural(blocks, 'time')}` : '', timeouts > 0 ? `timed out ${plural(timeouts, 'time')}` : ''].filter(Boolean)
  return parts.length > 0 ? `Stop hook ${parts.join(', ')}` : ''
}

export const list = (fm: Frontmatter, key: string) => {
  const v = fm[key]
  return Array.isArray(v) ? v : []
}

export function stageOf(status: string, previous: number | undefined): number {
  return STAGE_OF[status] ?? previous ?? STAGE_OF.IN_REVIEW ?? 3
}

// A state.md's stage. ESCALATED records the status it interrupted. HALTED comes from plan approval (no review round
// and no approval: the Plan stage), the review loop (a round), or blind test after 2 runs (`blind_runs`).
// `previous`: the stage the same task was last at, kept for a status the rail doesn't place.
export function stageFor(fm: Frontmatter, previous?: number): number {
  const status = scalar(fm, 'status')
  return status === 'ESCALATED' && scalar(fm, 'escalated_from')
    ? stageOf(scalar(fm, 'escalated_from'), undefined)
    : status === 'HALTED' && count(fm, 'blind_runs') > 0
      ? STAGES.indexOf('Blind test')
      : status === 'HALTED' && count(fm, 'round') === 0 && scalar(fm, 'plan_approved') === ''
        ? STAGES.indexOf('Plan')
        : stageOf(status, previous)
}

// A fast-path task (`fast: true`) has no plan round, so its Plan stage is skipped too. A MERGED task has every other
// stage done.
export function stages(status: string, risk: string, current: number, isFast = false): Stage[] {
  return STAGES.map((name, i) => {
    if (name === 'Blind test' && risk === 'LOW') return { name, state: 'skipped' }
    if (name === 'Plan' && isFast) return { name, state: 'skipped' }
    if (status === 'MERGED') return { name, state: 'done' }
    if (i < current) return { name, state: 'done' }
    if (i > current) return { name, state: 'todo' }
    if (isStuck(status)) return { name, state: 'stuck' }
    // A finished stage that waits on the person: CONVERGED (LOW skips blind test), READY, AWAITING-HUMAN.
    if (status === 'READY' || status === 'AWAITING-HUMAN') return { name, state: 'waiting' }
    return { name, state: 'active' }
  })
}

// The task folder's texts and file checks the rail reads: plan.md's text ('' when missing), each proof's text
// (undefined when missing), whether simplify.md, .blind-mode-active and a review/pending-*.md exist, and whether pr.md
// holds text that isn't blank.
export type RailFiles = { plan: string; proofBuild?: string; proofFinal?: string; hasSimplify: boolean; hasBlindMarker: boolean; hasPendingReview: boolean; isPrDrafted: boolean }

// The markers railOf places a task by. The build proof is `fail` with any FAIL row, `pass` with a PASS row and no
// FAIL row, `open` with neither (SKIPPED rows alone), and `none` with no proof-build.md. The final proof fails only
// when its `Proof: … at <sha>` is HEAD's (so `head` '' never fails it), with a FAIL row or a verdict other than MET.
export function railMarks(fm: Frontmatter, f: RailFiles, head: string): RailMarks {
  const results = f.proofBuild ? parseProof(f.proofBuild, 'proof-build.md').rows.map(r => r.result) : null
  const final = f.proofFinal ? parseProof(f.proofFinal, 'proof-final.md') : null
  return {
    hasPlan: f.plan.trim() !== '',
    planSteps: countPlanSteps(f.plan),
    planRounds: count(fm, 'plan_rounds'),
    round: count(fm, 'round'),
    built: list(fm, 'built_steps').map(Number).filter(n => Number.isInteger(n) && n > 0),
    buildProof: results === null ? 'none' : results.includes('FAIL') ? 'fail' : results.includes('PASS') ? 'pass' : 'open',
    hasSimplify: f.hasSimplify,
    hasBlindMarker: f.hasBlindMarker,
    isEarlyBlind: scalar(fm, 'early_blind') !== '',
    hasBaseSha: scalar(fm, 'base_sha') !== '',
    hasPendingReview: f.hasPendingReview,
    isPrDone: f.isPrDrafted,
    isFinalFailing: final !== null && head !== '' && final.rev !== '' && !isStaleProof(final.rev, head)
      && (final.rows.some(r => r.result === 'FAIL') || final.verdicts.some(v => v.verdict !== 'MET')),
  }
}

// Whether the build is finished: proof-build.md passes, and on a sliced plan built_steps holds every step, whatever
// the proof says.
export function isBuilt(m: RailMarks, isFast: boolean): boolean {
  const isSliced = m.planSteps >= SLICE_AT && !isFast
  return m.buildProof === 'pass' && (!isSliced || stepInFlight(m.planSteps, m.built) === null)
}

// The step a sliced build is on: the first of 1…planSteps that built_steps doesn't hold, or null once it holds them
// all. The rail's label and the band's badge both name the step from this one rule, so they can't disagree about
// which step the builder is on; buildingStep is the same rule over the plan's own step numbers.
export function stepInFlight(planSteps: number, built: number[]): number | null {
  for (let n = 1; n <= planSteps; n++) if (!built.includes(n)) return n
  return null
}

// Whether the task has an early blind test before its review loop. A LOW or fast task has none (skills/run: it goes
// from simplify-diff to review-loop).
export function hasEarlyBlind(risk: string, isFast: boolean): boolean {
  return (risk === 'MEDIUM' || risk === 'HIGH') && !isFast
}

// What railOf places a task by: its status and risk, `stage` from stageFor (used for HALTED, ESCALATED and any status
// the table below doesn't name), the PR stage's line (prDetail), whether a Quorum agent is running, and its markers.
export type RailFacts = { status: string; risk: string; stage: number; isFast: boolean; maxRounds: number; prDetail: string; isAgentRunning: boolean; marks: RailMarks }

// The Next line while a proof fails, in place of the status's own.
export const FAILING_NEXT = 'Fix the failing checks, then rerun the stage'

// The stage rail from the status and the task folder's markers: a stage counts finished only by the write its skill
// makes last, and the current stage takes one of ● (working), ◎ (next: the stage Next starts), ◆ (your move) or ✗
// (stuck, or checks failing), with its label. `isFailing`: the ✗ is a failing proof. MERGED and no status draw as
// stages does, with no label.
export function railOf(f: RailFacts): { stages: Stage[]; label: string; isFailing: boolean } {
  const { status, risk, isFast, isAgentRunning: isRunning, marks: m } = f
  if (status === 'MERGED' || status === '') return { stages: stages(status, risk, f.stage, isFast), label: '', isFailing: false }
  const at = (name: typeof STAGES[number]) => STAGES.indexOf(name)
  const isSliced = m.planSteps >= SLICE_AT && !isFast
  const isBuildDone = isBuilt(m, isFast)
  const isPlanning = status === 'PLANNING' || status === 'DRAFT-AWAITING-VISUAL-SIGNOFF'
  const current = status === 'SPECCING' ? at('Spec')
    : isPlanning ? at('Plan')
      : status === 'BUILDING' ? (isBuildDone && m.hasSimplify ? at('Review') : at('Build'))
        : status === 'IN_REVIEW' ? at('Review')
          : status === 'CONVERGED' ? (risk === 'LOW' ? at('Review') : at('Blind test'))
            : status === 'BLIND-TEST' ? at('Blind test')
              : status === 'READY' || status === 'AWAITING-HUMAN' ? at('PR')
                : f.stage
  const name = STAGES[current] ?? ''
  const review = m.round > 0 ? `Review ${m.round}/${f.maxRounds}` : 'Review'
  // Today's label for a stage the table places by stageFor: Review's round, the PR's line, else the stage's name.
  const named = name === 'Review' ? review : name === 'PR' ? f.prDetail || 'PR' : name
  const isBuilding = status === 'BUILDING' && name === 'Build'
  const isReviewing = status === 'BUILDING' && name === 'Review'
  const isEarly = hasEarlyBlind(risk, isFast) && (m.hasBlindMarker || m.isEarlyBlind || isRunning)
  // Requirement 11's table, in its order: the first row that fits wins, the ✗ rows first.
  const place = (): [Stage['state'], string, boolean] => {
    if (isStuck(status)) return ['stuck', named, false]
    if (name === 'Build' && m.buildProof === 'fail') return ['stuck', 'Build · checks failing', true]
    if ((status === 'CONVERGED' || status === 'BLIND-TEST') && m.isFinalFailing) return ['stuck', `${name} · checks failing`, true]
    if (status === 'SPECCING') return ['active', 'Spec', false]
    if (isPlanning) return [!m.hasPlan && m.planRounds === 0 && !isRunning ? 'next' : 'active', 'Plan', false]
    if (isBuilding && !m.hasBaseSha && !isRunning) return ['next', 'Build', false]
    // The step it is on, not the number already built: the band's badge names the same step beside this label.
    if (isBuilding && !isBuildDone) {
      // With every step built but no passing proof yet, it stays on the last one rather than losing the count.
      const step = isSliced ? stepInFlight(m.planSteps, m.built) ?? m.planSteps : null
      return ['active', step === null ? 'Build' : `Build ${step}/${m.planSteps}`, false]
    }
    if (isBuilding) return [isRunning ? 'active' : 'next', 'Build · simplify next', false]
    if (isReviewing && isEarly) return ['active', 'Review · early blind', false]
    if (isReviewing) return isRunning ? ['active', 'Review', false] : ['next', 'Review next', false]
    if (status === 'IN_REVIEW') {
      return m.round === 0 && m.isEarlyBlind && !m.hasPendingReview && !isRunning ? ['next', 'Review next', false] : ['active', review, false]
    }
    if (status === 'CONVERGED' && risk === 'LOW') return ['active', review, false]
    if (status === 'CONVERGED' && !isRunning) return ['next', 'Blind test', false]
    if (status === 'CONVERGED' || status === 'BLIND-TEST') return ['active', 'Blind test', false]
    if (status === 'READY' || status === 'AWAITING-HUMAN') return [m.isPrDone ? 'waiting' : 'next', f.prDetail || 'PR', false]
    return ['active', named, false]
  }
  const [mark, label, isFailing] = place()
  // A LOW task's Blind test and a fast task's Plan are skipped wherever they sit, except as the current stage.
  const rail = STAGES.map((stage, i): Stage => {
    if (i === current) return { name: stage, state: mark }
    if ((stage === 'Blind test' && risk === 'LOW') || (stage === 'Plan' && isFast)) return { name: stage, state: 'skipped' }
    return { name: stage, state: i < current ? 'done' : 'todo' }
  })
  return { stages: rail, label: name ? label : '', isFailing: name ? isFailing : false }
}

// The rail's current stage: the first whose mark isn't done, todo or skipped. Undefined when every stage is one of
// those: MERGED, or a task whose PR GitHub reports merged before the sweep sets MERGED (railFor).
export const currentStage = (stages: Stage[]): Stage | undefined => stages.find(s => s.state !== 'done' && s.state !== 'todo' && s.state !== 'skipped')

export function nextStep(status: string, risk: string, cause: EscalatedCause = ''): string {
  if (status === 'CONVERGED' && risk === 'LOW') return 'LOW tasks already have their summary'
  const escalated = status === 'ESCALATED' ? ESCALATED_NEXT[cause] : undefined
  if (escalated) return escalated
  return NEXT[status] ?? '/quorum:spec-and-eval'
}

export function countFindings(text: string): Findings {
  const tally = (tag: string) => text.split('\n').filter(l => l.startsWith(`[${tag}]`)).length
  return { important: tally('IMPORTANT'), nit: tally('NIT'), preExisting: tally('PRE-EXISTING') }
}

// The branch rule of bin/quorum-active-task: feat/<slug> or fix/<slug>.
export function slugFromHead(head: string): string {
  const m = /^ref: refs\/heads\/(?:feat|fix)\/([A-Za-z0-9][A-Za-z0-9._-]*)\s*$/.exec(head.trim())
  return m?.[1] ?? ''
}

// A plan of this many steps or more is built a step at a time (bin/quorum-plan sliced).
export const SLICE_AT = 4

// The numbered items under rd.md's "## Requirements".
export function countRequirements(rd: string): number {
  return section(rd, 'Requirements').filter(l => /^\d+\.\s+\S/.test(l)).length
}

// The rows of eval.md's "## Task checks" table, as `#` and requirement.
export function evalRows(evalMd: string): { id: string; label: string }[] {
  return tableRows(section(evalMd, 'Task checks'))
    .map(cells => ({ id: cells[0] ?? '', label: cells[1] ?? '' }))
    .filter(r => r.id !== '')
}

// The prover's report: "Proof: <slug> at <rev>", "Result: ...", its | # | Check | Result | Evidence | table, and in
// a final proof its | Req | Verdict | Evidence | table under "## Requirements". A result may have words after it, as
// `FAIL (environment)` or `PASS (reused)`: they are the row's `note`.
export function parseProof(text: string, file: string): Proof {
  const verdictLines = new Set(section(text, 'Requirements'))
  const rows = tableRows(text.split('\n').filter(l => !verdictLines.has(l))).flatMap(cells => {
    const m = /^(PASS|FAIL|SKIPPED)\b[\s:;,—-]*(.*)$/i.exec((cells[2] ?? '').replace(/\*/g, ''))
    if (!m || !cells[0]) return []
    const note = plain(m[2]!.replace(/^\(([^()]*)\)$/, '$1'))
    return [{ id: cells[0], check: cells[1] ?? '', result: m[1]!.toUpperCase(), ...(note ? { note } : {}) }]
  })
  const verdicts = tableRows(section(text, 'Requirements'))
    .map(cells => ({ n: (cells[0] ?? '').replace(/^R/, ''), verdict: (cells[1] ?? '').replace(/\*/g, '').toUpperCase(), evidence: plain(cells[2] ?? '') }))
    .filter((v): v is Verdict => /^\d+$/.test(v.n) && /^(MET|PARTIAL|MISSING|CONTRADICTS)$/.test(v.verdict))
  return {
    file,
    rev: /^Proof:.* at (\S+)/m.exec(text)?.[1] ?? '',
    result: /^Result:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? '',
    rows,
    verdicts,
  }
}

// eval.md's rows with the latest proof's result for each; the fast checks first, and any proof row eval.md lacks
// (a fail-before-fix row like "7b") after its own.
export function joinChecks(rows: { id: string; label: string }[], proof: Proof | null): Check[] {
  const results = new Map((proof?.rows ?? []).map(r => [r.id, r]))
  const check = (id: string, label: string): Check => {
    const r = results.get(id)
    return { id, label, result: (r?.result ?? null) as Check['result'], ...(r?.note ? { note: r.note } : {}) }
  }
  const out: Check[] = [check('fast', 'verify-completion.sh')]
  for (const row of rows) out.push(check(row.id, row.label))
  for (const r of proof?.rows ?? []) {
    if (!out.some(c => c.id === r.id)) out.push(check(r.id, r.check))
  }
  return out
}

// A check's note as its row reads it: the prover's `environment` says the check couldn't run on this machine.
export const checkNote = (note: string) => (/^environment\b/i.test(note) ? `couldn't run here (${note})` : note)

export function parseBlind(run: number, files: { blind?: string; a11y?: string; security?: string; triage?: string }): Blind {
  const lines = (text = '') => text.split('\n')
  // The `- ` items under the section headed exactly `header` (trailing spaces allowed), a `- none` item not counted.
  const items = (header: string) => {
    let isOn = false
    let n = 0
    for (const l of lines(files.triage)) {
      if (/^[A-Z][A-Z-]*:\s*$/.test(l)) isOn = l.trimEnd() === header
      else if (isOn && l.startsWith('- ') && !/^-\s+none\b/i.test(l)) n++
    }
    return n
  }
  return {
    run,
    result: /^Result:\s*(REACHED|NOT REACHED)/m.exec(files.blind ?? '')?.[1] ?? '',
    blockers: lines(files.blind).filter(l => /^-\s*BLOCKER:/.test(l)).length,
    friction: lines(files.blind).filter(l => /^-\s*FRICTION:/.test(l)).length,
    a11y: files.a11y === undefined ? null : countFindings(files.a11y).important,
    security: files.security === undefined ? null : countFindings(files.security).important,
    caused: files.triage === undefined ? null : items('CAUSED:'),
    low: files.triage === undefined ? null : items('CAUSED-LOW:'),
  }
}

// A blind run as the handoff's Blind test row reads it. `text`: `run R`, then its parts joined by ` · `, the ones that
// make the run not clean first (security, a11y, caused, blockers, not reached, no report, triage: no report), so a
// cut row still shows them; then the rest in the order result, blockers, triage; then the CAUSED-LOW count, never a
// problem. `head`: the text without the CAUSED-LOW count, for a row too narrow to show it. `words`: the label's, in
// that usual order, the low count right after the triage's. `isClean`: reached, no blocker, nothing caused, and no
// accessibility or security IMPORTANT; CAUSED-LOW items never make a run unclean.
export function blindSummary(b: Blind): { text: string; head: string; words: string; isClean: boolean } {
  const a11y = b.a11y ?? 0
  const security = b.security ?? 0
  const result = b.result === 'REACHED' ? 'reached' : b.result === 'NOT REACHED' ? 'not reached' : 'no report'
  const blockers = plural(b.blockers, 'blocker')
  const triage = b.caused === null ? 'triage: no report' : `${b.caused} caused`
  const low = b.low !== null && b.low > 0 ? `${b.low} low` : ''
  const problems = [
    security > 0 ? `security ${security}` : '',
    a11y > 0 ? `a11y ${a11y}` : '',
    b.caused !== null && b.caused > 0 ? triage : '',
    b.blockers > 0 ? blockers : '',
    result !== 'reached' ? result : '',
    b.caused === null ? triage : '',
  ].filter(p => p !== '')
  const rest = [result, blockers, triage].filter(p => !problems.includes(p))
  const words = [
    `run ${b.run}`,
    b.result === 'REACHED' ? 'reached the goal' : b.result === 'NOT REACHED' ? 'did not reach the goal' : 'no report',
    blockers,
    triage,
    ...(low ? [low] : []),
    ...(a11y > 0 ? [`${a11y} accessibility IMPORTANT`] : []),
    ...(security > 0 ? [`${security} security IMPORTANT`] : []),
  ]
  const head = [`run ${b.run}`, ...problems, ...rest].join(' · ')
  return {
    text: low ? `${head} · ${low}` : head,
    head,
    words: words.join(', '),
    isClean: b.result === 'REACHED' && b.blockers === 0 && b.caused === 0 && a11y === 0 && security === 0,
  }
}

// Which reviewer an agent is, from its type and the persona its prompt names.
export function roleOf(type: string, prompt: string): string {
  const persona = /Persona:\s*([^.\n]+)/.exec(prompt)?.[1] ?? ''
  if (type === 'code-reviewer') {
    if (/Architecture/i.test(persona)) return 'architecture'
    if (/Test Adequacy/i.test(persona)) return 'tests'
    return 'logic'
  }
  if (type === 'spec-reviewer') return /Improver/i.test(persona) ? 'improver' : 'feasibility'
  const roles: Record<string, string> = {
    'pattern-auditor': 'patterns', 'docs-auditor': 'docs', 'a11y-auditor': 'a11y', 'security-reviewer': 'security',
    'verifier-voter': 'voter', 'blind-user': 'blind', 'friction-triager': 'triage',
  }
  return roles[type] ?? type
}

export const ROLE_LABEL: Record<string, string> = {
  logic: 'Logic & edge cases', architecture: 'Architecture & drift', patterns: 'Patterns', docs: 'Docs',
  tests: 'Test adequacy', a11y: 'Accessibility', security: 'Security', voter: 'Verifier vote',
  feasibility: 'Feasibility critic', improver: 'Spec improver', blind: 'Blind user', triage: 'Friction triage',
  researcher: 'Researcher',
}

// The reviewers a round runs, per skills/plan, skills/review-loop, skills/review (`standalone`) and skills/map's
// review of a task breakdown (`breakdown`): the ones the tier always gets, plus any conditional one (patterns,
// docs, tests, a11y, security) that left a reply. The breakdown always gets architecture and patterns, and adds
// only security, for a HIGH task or once it replied. Diff mode (`review`, `standalone`) no longer always runs the
// pattern auditor, and runs the docs auditor only when the range changes a docs path, so both are conditional
// there and show only once they replied. `files` maps a reviewer's file to its text.
export function roundReviewers(kind: 'plan' | 'review' | 'standalone' | 'breakdown', risk: string, files: Record<string, string>): Reviewer[] {
  if (kind === 'breakdown') {
    return ['architecture', 'patterns', ...(risk === 'HIGH' || files['security.md'] !== undefined ? ['security'] : [])]
      .map(role => reviewer(role, files[`${role}.md`]))
  }
  const isWide = risk === 'MEDIUM' || risk === 'HIGH'
  const isDiff = kind === 'review' || kind === 'standalone'
  const wide = isDiff ? ['architecture'] : ['architecture', 'patterns', 'docs']
  const always = ['logic', ...(isWide ? wide : []), ...(kind !== 'review' && risk === 'HIGH' ? ['security'] : [])]
  const roles = [...always, ...['patterns', 'docs', 'tests', 'a11y', 'security'].filter(r => !always.includes(r) && files[`${r}.md`] !== undefined)]
  return roles.map(role => reviewer(role, files[`${role}.md`]))
}

// The round's reviewers (roundReviewers) with each conditional one a running agent is (`running`, the roles of the
// recorded agents still running) though it has left no reply yet, so the roster and its count hold every reviewer at
// work. A joined one comes last, in roundReviewers' order, with no findings.
export function withRunning(kind: 'plan' | 'review' | 'standalone' | 'breakdown', reviewers: Reviewer[], running: string[]): Reviewer[] {
  const conditional = kind === 'breakdown' ? ['security'] : ['docs', 'tests', 'a11y', 'security']
  const joined = conditional.filter(role => running.includes(role) && !reviewers.some(r => r.role === role))
  return [...reviewers, ...joined.map(role => reviewer(role, undefined))]
}

export function reviewer(role: string, text: string | undefined): Reviewer {
  return text === undefined ? { role, findings: null } : { role, findings: countFindings(text) }
}

// The statuses where the Stop hook runs (hooks/stop-verify.sh), so a stop_blocks count still means something.
export const isHookActive = (status: string) => ['BUILDING', 'IN_REVIEW', 'BLIND-TEST', 'ESCALATED'].includes(status)

// Which proof the skills should have saved by this status: proof-build.md after /quorum:build, proof-final.md once
// the task is READY, AWAITING-HUMAN or MERGED. Empty while none is due yet.
export function expectedProof(status: string, stage: number): string {
  if (status === 'READY' || status === 'AWAITING-HUMAN' || status === 'MERGED') return 'proof-final.md'
  return stage > STAGES.indexOf('Build') ? 'proof-build.md' : ''
}

// The round log's latest line about the checks (state.md's body), for when no proof file was saved.
export function checksNoteFromLog(stateMd: string): string {
  const body = stateMd.split('\n')
  const end = body[0] === '---' ? body.indexOf('---', 1) : -1
  const lines = body.slice(end + 1).map(l => l.trim()).filter(l => /\b(eval|checks?)\b/i.test(l) && /\b(pass(es|ed)?|fail(s|ed)?)\b/i.test(l))
  const last = lines.at(-1) ?? ''
  return last.length > 200 ? `${last.slice(0, 199)}…` : last
}

// What rd.md says the task is: its title, goal, requirements, and non-goals.
export function parseSpec(rd: string): Spec | null {
  if (!rd.trim()) return null
  // The goal's first paragraph, the template's comment left out.
  const goal = section(rd, 'Goal').map(l => l.trim()).filter(l => !l.startsWith('<!--'))
  const start = goal.findIndex(l => l !== '')
  const end = goal.indexOf('', start)
  const paragraph = start < 0 ? [] : goal.slice(start, end < 0 ? undefined : end)
  const requirements = parseRequirements(rd)
  return {
    title: plain(/^#\s+(.+)$/m.exec(rd)?.[1] ?? ''),
    goal: clip(plain(paragraph.join(' ')), 280),
    isUi: /\*\*UI change:\*\*\s*yes/i.test(rd),
    requirements,
    nonGoals: section(rd, 'Non-goals').filter(l => /^-\s+\S/.test(l)).map(l => clip(plain(l.replace(/^-\s+/, '')), 90)),
  }
}

// A requirement's checks: the eval.md rows whose # names it ("4", "4, 5", "4b"), and how they stand. A final
// proof's verdict decides instead when there is one: MET passes, anything else fails, with its evidence.
export function requirementState(n: string, checks: Check[], verdicts: Verdict[] = []): { checks: number; state: 'pass' | 'fail' | 'open' | 'none'; verdict?: Verdict } {
  const mine = checks.filter(c => c.id.split(/[,\s]+/).some(id => new RegExp(`^${n}[a-z]?$`).test(id)))
  const verdict = verdicts.find(v => v.n === n)
  if (verdict) return { checks: mine.length, state: verdict.verdict === 'MET' ? 'pass' : 'fail', verdict }
  if (mine.length === 0) return { checks: 0, state: 'none' }
  if (mine.some(c => c.result === 'FAIL')) return { checks: mine.length, state: 'fail' }
  return { checks: mine.length, state: mine.every(c => c.result === 'PASS') ? 'pass' : 'open' }
}

export function branchFromHead(head: string): string {
  return /^ref: refs\/heads\/(\S+)\s*$/.exec(head.trim())?.[1] ?? ''
}

// The PR stage only matters once the task is finished and waiting on a PR.
export const isPrStage = (status: string) => status === 'READY' || status === 'AWAITING-HUMAN'

// `gh pr list --json number,state,isDraft,url` output (the newest PR for the branch, or NONE), or `gh pr view`'s
// single object.
export function parsePr(slug: string, stdout: string, checkedAt: number): PullRequest {
  const none: PullRequest = { slug, number: 0, state: 'NONE', isDraft: false, url: '', checkedAt }
  try {
    const parsed: unknown = JSON.parse(stdout)
    const pr = (Array.isArray(parsed) ? parsed[0] : parsed) as Partial<PullRequest> | undefined | null
    if (!pr || typeof pr.number !== 'number') return none
    const state = pr.state === 'OPEN' || pr.state === 'MERGED' || pr.state === 'CLOSED' ? pr.state : 'UNKNOWN'
    return { slug, number: pr.number, state, isDraft: pr.isDraft === true, url: typeof pr.url === 'string' ? pr.url : '', checkedAt }
  } catch {
    return { ...none, state: 'UNKNOWN' }
  }
}

// The PR state.md records (`pr`, a pull request URL) before or without asking GitHub: its number, state unknown.
export function prFromUrl(slug: string, url: string): PullRequest | null {
  const number = Number(/\/pull\/(\d+)$/.exec(url)?.[1] ?? 0)
  return number > 0 ? { slug, number, state: 'UNKNOWN', isDraft: false, url, checkedAt: 0 } : null
}

// The PR stage's line, or '' when there is nothing to say.
export function prDetail(pr: PullRequest | null, isDrafted: boolean): string {
  if (pr && pr.number > 0) {
    if (pr.state === 'MERGED') return `PR #${pr.number} merged`
    if (pr.state === 'CLOSED') return `PR #${pr.number} closed without merging`
    if (pr.state === 'UNKNOWN') return `PR #${pr.number}`
    return `${pr.isDraft ? 'draft ' : ''}PR #${pr.number} open`
  }
  if (!isDrafted) return ''
  return pr?.state === 'NONE' ? 'pr.md drafted, PR not opened yet' : 'pr.md drafted'
}

// The next step once the PR is known; otherwise the status's own (nextStep).
export function prNext(pr: PullRequest | null, isDrafted: boolean, fallback: string): string {
  if (pr && pr.number > 0) {
    if (pr.state === 'MERGED') return 'Done. Optionally /quorum:codify-lesson'
    if (pr.state === 'CLOSED') return `PR #${pr.number} was closed; reopen it or start again`
    return `Get PR #${pr.number} reviewed and merged`
  }
  if (isDrafted && pr?.state !== 'UNKNOWN') return 'Push the branch and open the PR with pr.md (gh pr create)'
  return fallback
}

// The round log says every check passed, though no proof file was saved.
export const isReportedPass = (note: string) => /\ball\b[^.]*\bchecks?\s+pass/i.test(note) && !/\bfail/i.test(note)

// A ref's commit from a packed-refs file ("<sha> refs/heads/<branch>" lines), or ''.
export function packedRef(packed: string, ref: string): string {
  for (const line of packed.split('\n')) {
    const [sha, name] = line.trim().split(/\s+/)
    if (name === ref && /^[0-9a-f]{40}$/.test(sha ?? '')) return sha ?? ''
  }
  return ''
}

// A proof is stale when it ran at a commit other than HEAD (its short sha isn't HEAD's prefix).
export const isStaleProof = (rev: string, head: string) => rev !== '' && head !== '' && !head.startsWith(rev.toLowerCase())

// What a list of agents used: their token totals, and how many ran on each model, most used first.
export function spendOf(agents: QuorumAgent[]): Spend {
  const models = new Map<string, number>()
  let tokensIn = 0, tokensCached = 0, tokensOut = 0
  for (const a of agents) {
    tokensIn += a.tokensIn
    tokensCached += a.tokensCached
    tokensOut += a.tokensOut
    if (a.model) models.set(a.model, (models.get(a.model) ?? 0) + 1)
  }
  return { agents: agents.length, tokensIn, tokensCached, tokensOut, models: [...models].sort((x, y) => y[1] - x[1]) }
}

// Which of the task's model choices an agent runs on (skills/pipeline-laws/models.md); '' for the session's model.
// `spec-reviewer` is '' because its group follows its persona, which an agent's type doesn't say: the Feasibility
// Critic decides, the Spec Improver gives a second opinion. `builder` is '' too: its fixes from round 2 on, and a
// mechanical step's build, run on another model than `worker_model` by design, which this check can't tell apart.
export function modelGroup(type: string): 'deciding' | 'second opinion' | 'helpers' | '' {
  if (['code-reviewer', 'security-reviewer', 'verifier-voter'].includes(type)) return 'deciding'
  if (['pattern-auditor', 'docs-auditor', 'a11y-auditor', 'source-verifier'].includes(type)) return 'second opinion'
  if (['friction-triager', 'pr-writer'].includes(type)) return 'helpers'
  return ''
}

// How a choice reads: the model, "session model" for inherit, "not chosen" before the spec asks.
export const choiceLabel = (choice: string) => (choice === 'inherit' ? 'session model' : choice || 'not chosen')

// Agents that ran on another model than the task chose for their group, one line per group and model: a choice that
// didn't take. A choice is often an alias (`haiku`) of the model the engine reports (`claude-haiku-5-5`), so either
// containing the other is a match. `inherit` and no choice can't be checked against a model name.
export function modelMismatches(agents: QuorumAgent[], reviewerModel: string, standardModel: string, helperModel: string): string[] {
  const chosen = { deciding: reviewerModel, 'second opinion': standardModel, helpers: helperModel }
  const off = new Map<string, number>()
  for (const a of agents) {
    const group = modelGroup(a.type)
    const want = group ? chosen[group].toLowerCase() : ''
    const got = a.model.toLowerCase()
    if (!want || want === 'inherit' || !got || got.includes(want) || want.includes(got)) continue
    const key = `${group}\t${a.model}`
    off.set(key, (off.get(key) ?? 0) + 1)
  }
  return [...off].map(([key, n]) => {
    const [group = '', model = ''] = key.split('\t')
    return `${group} chose ${chosen[group as 'deciding' | 'second opinion' | 'helpers']}, but ${n} ran on ${model}`
  })
}

// An absolute path with its `.` and `..` segments resolved, as git's relative commondir needs.
export function normalizePath(path: string): string {
  const out: string[] = []
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return `/${out.join('/')}`
}

// `p` as an absolute path, joined to `base` when it's relative. Either slash reads as `/`, and `.` and `..` are
// resolved in the POSIX and the `X:/` form (a `..` past the top stops there).
export function absPath(p: string, base: string): string {
  const s = slashes(p)
  const joined = s.startsWith('/') || /^[A-Za-z]:\//.test(s) ? s : `${slashes(base)}/${s}`
  return /^[A-Za-z]:\//.test(joined) ? `${joined.slice(0, 2)}${normalizePath(joined.slice(2))}` : normalizePath(joined)
}

// The repo-relative path an Edit, Write or NotebookEdit changed, or null when it is outside the task. Either slash
// reads as `/`; a relative path is joined to the session's cwd; `.` and `..` are resolved in the POSIX and the
// `X:/` form (a `..` past the top stops there), which repoPath leaves alone. Null when the path is a root itself,
// under none of them, or under .tasks/.
export function editPath(raw: string, cwd: string, roots: string[]): string | null {
  const isAbs = (p: string) => p.startsWith('/') || /^[A-Za-z]:\//.test(p)
  const rel = repoPath(absPath(raw, cwd), roots)
  return rel === '' || isAbs(rel) || rel.startsWith('.tasks/') ? null : rel
}

// Statuses a task has once its work is done or merged, or stopped for a redesign.
export const isFinished = (status: string) =>
  status === 'READY' || status === 'AWAITING-HUMAN' || status === 'MERGED' || status === 'HALTED'

// The empty card's line naming the tasks other sessions' pointers hold: '' for none.
export function sessionsNote(slugs: string[]): string {
  if (slugs.length === 0) return ''
  if (slugs.length === 1) return `Another session is working on ${slugs[0]}.`
  return `Other sessions are working on ${slugs.join(', ')}.`
}

// The voter row's next step, as the pipeline takes it: a code review fixes and re-reviews until `of` rounds, then
// halts; a plan is revised once, then waits on the person, unless the task halted at plan approval; a standalone
// review fixes only once it is FIXING; a map's task breakdown is ready for the person when clean, and else is the
// person's call.
export function voterNext(kind: 'plan' | 'review' | 'standalone' | 'breakdown', important: number, round: number, of: number, status: string): string {
  if (kind === 'standalone') return status === 'FIXING' ? 'fix' : 'done'
  if (kind === 'breakdown') return important === 0 ? 'ready for you' : 'your call'
  if (kind === 'plan' && status === 'HALTED') return 'halted, see the post-mortem'
  if (kind === 'plan') return important === 0 ? 'ready for you' : round >= 2 ? 'your call' : 'revise the plan'
  return important === 0 ? 'converges' : round >= of ? 'halts' : 'fix round'
}

// A token count in a few characters: 950, 12k, 1.4M.
export function tokenCount(n: number): string {
  if (n < 1000) return String(n)
  if (n < 999_500) return `${Math.round(n / 1000)}k`
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
}

// A title ending in a ticket id in parentheses, "Export the rows (SALES-12)", split into the title and the id.
export function splitTicket(title: string): { title: string; ticket: string } {
  const m = /^(.*\S)\s*\(([A-Z][A-Z0-9]*-\d+)\)\s*$/.exec(title)
  return m ? { title: m[1] ?? title, ticket: m[2] ?? '' } : { title, ticket: '' }
}

// A standalone review's folder name (skills/review: `review-<branch>`, `review-pr-<n>`, `review-<sha>`).
export const isReviewId = (name: string) => /^review-[A-Za-z0-9._-]+$/.test(name)

// The statuses where a standalone review is running: its reviewers and voter, or its builder fixing.
export const isReviewRunning = (status: string) => status === 'REVIEWING' || status === 'FIXING'

// The current run of a review: the highest `run-<N>` folder (`<prefix>-<N>`, as `round` for a map's
// tasks-review/), 0 before the first is made.
export function latestRun(names: string[], prefix = 'run'): number {
  return Math.max(0, ...names.map(n => Number(new RegExp(`^${prefix}-(\\d+)$`).exec(n)?.[1] ?? 0)))
}

// The review this session is running, if any: the live card. Another session's running review may be live in
// another terminal or long dead, so it stays in the history with a note.
export const liveReview = <T extends { status: string; isOurs: boolean }>(reviews: T[]): T | null =>
  reviews.find(r => isReviewRunning(r.status) && r.isOurs) ?? null

// How long ago, in a few characters: just now, 5m, 2h, 3d.
export function ago(now: number, then: number): string {
  const minutes = Math.floor(Math.max(0, now - then) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)}h ago`
  return `${Math.floor(minutes / (24 * 60))}d ago`
}

// A range of full SHAs, as the review records it, in short SHAs: `1a2b3c4..5d6e7f8`.
export const shortRange = (range: string) => range.replace(/\b([0-9a-f]{7})[0-9a-f]{33}\b/g, '$1')

// Which sections open by themselves: those holding a problem, so a fold never hides one.
export function openByDefault(t: Snapshot): Record<Section, boolean> {
  const requirements = (t.spec?.requirements ?? []).map(r => requirementState(r.n, t.checks, t.proof?.verdicts).state)
  return {
    tasks: false,
    requirements: requirements.some(state => state === 'fail' || state === 'none'),
    checks: (t.proof !== null && t.checks.some(c => c.result === 'FAIL'))
      || t.isProofStale
      || (t.proof === null && t.expectedProof !== '')
      || ((t.stopBlocks > 0 || t.stopTimeouts > 0) && isHookActive(t.status))
      || t.pending > 0,
    // A task halted at plan approval has no review round to show.
    rounds: t.status === 'HALTED' && t.round > 0,
    reviews: false,
    spend: false,
  }
}

// The Requirements row's note for its first unmet requirement and how many more: `R<n> <title> unmet, and K more`.
// It sits `beside` the summary when it fits there; otherwise on its own `line` under the row, where only the title is
// cut, and left out when fewer than 2 columns are left for it.
export function unmetNote(first: Requirement, more: number, beside: number, line: number): { beside: string; under: string } {
  const tail = ` unmet${more > 0 ? `, and ${more} more` : ''}`
  const note = `R${first.n} ${first.title}${tail}`
  if (cellWidth(note) <= beside) return { beside: note, under: '' }
  const room = line - cellWidth(`R${first.n} `) - cellWidth(tail)
  return { beside: '', under: room < 2 ? `R${first.n}${tail}` : `R${first.n} ${cutEnd(first.title, room)}${tail}` }
}

// The requirements a current proof leaves unmet, in rd.md order, once the review has converged: what the stepper,
// the details line, the Now title and the band name. A stale proof's failures may already be fixed, so none count.
export function unmetNow(t: Pick<Snapshot, 'spec' | 'checks' | 'proof' | 'isProofStale' | 'status'>): string[] {
  if (!t.proof || t.isProofStale || !['CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN'].includes(t.status)) return []
  const verdicts = t.proof.verdicts
  return (t.spec?.requirements ?? []).filter(r => requirementState(r.n, t.checks, verdicts).state === 'fail').map(r => r.n)
}

// Those requirements in a few words, for the band and the Now title (`short`), and for the details line.
export function unmetWords(ns: string[]): { short: string; details: string } {
  return ns.length === 1
    ? { short: `R${ns[0]} unmet`, details: `converged with requirement ${ns[0]} unmet` }
    : { short: `${ns.length} unmet`, details: `converged with ${plural(ns.length, 'requirement')} unmet` }
}

// The Checks row's summary, `P/N pass @ <rev> · stale`, and its note, within `room` columns. The note gives way
// first (cut at its end, and left out once fewer than 6 columns are left for it), then the rev (cut at its end, and
// left out once fewer than 5 columns are left for ` @ ` and it); `count` and ` · stale` always show.
export function checksRow(count: string, rev: string, isStale: boolean, note: string, room: number): { summary: string; note: string } {
  const rev7 = rev.slice(0, 7)
  const at = rev7 ? ` @ ${rev7}` : ''
  const stale = isStale ? ' · stale' : ''
  const summary = `${count}${at}${stale}`
  if (cellWidth(summary) + 2 + cellWidth(note) <= room) return { summary, note }
  if (cellWidth(summary) <= room) {
    const left = room - cellWidth(summary) - 2
    return { summary, note: left < 6 ? '' : cutEnd(note, left) }
  }
  const left = room - cellWidth(count) - cellWidth(stale)
  const cut = left >= cellWidth(at) ? at : left >= 5 ? ` @ ${cutEnd(rev7, left - 3)}` : ''
  return { summary: `${count}${cut}${stale}`, note: '' }
}

// What's wrong, briefly, for the band: an unmet requirement, failing checks, a stale proof, pending findings.
export function problemsOf(t: Pick<Snapshot, 'spec' | 'status' | 'proof' | 'checks' | 'isProofStale' | 'pending'>): string[] {
  const failing = t.proof ? t.checks.filter(c => c.result === 'FAIL').length : 0
  const unmet = unmetNow(t)
  return [
    unmet.length > 0 ? unmetWords(unmet).short : '',
    failing ? `✗ ${failing} check${failing === 1 ? '' : 's'} failing` : '',
    t.isProofStale ? 'proof older than HEAD' : '',
    t.pending > 0 ? `${t.pending} pending` : '',
  ].filter(Boolean)
}

// Which plan steps count as built: the ones built_steps lists, or, in a build that isn't sliced (it pushes no
// built_steps), every step once proof-build.md exists.
export function stepProgress(t: Pick<Snapshot, 'planSteps' | 'isFast' | 'builtList' | 'hasBuildProof'>): { built: number[]; allBuilt: boolean } {
  return { built: t.builtList, allBuilt: !(t.planSteps >= SLICE_AT && !t.isFast) && t.hasBuildProof }
}

// The step a running builder is on, as `quorum-plan next` gives it: the first step in plan order that isn't built,
// or null once every step is.
export function buildingStep(steps: PlanStep[], p: { built: number[]; allBuilt: boolean }): number | null {
  return p.allBuilt ? null : steps.find(s => !p.built.includes(s.n))?.n ?? null
}
