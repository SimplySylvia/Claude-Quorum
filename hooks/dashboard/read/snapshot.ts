// A task's folder, read into the one Snapshot everything draws from.

import type { EngineInterface } from 'claude-code'
import type { PlanNote, PlanView, Snapshot } from '../../../types'
import { isMapSlug } from '../model/map'
import { followPlan, parsePlanNotes, reviewedPlan } from '../model/plan-md.js'
import { planViewOf } from '../model/plan-view'
import {
  causeOf, checksNoteFromLog, count, countPlanSteps, evalRows, expectedProof, isStaleProof, joinChecks, list,
  nextStep, parseFileList, parseFrontmatter, parsePlanSteps, parseProof, parseSpec, railMarks, scalar, stageFor,
} from '../model/task'
import { activeSlug, railFiles, readFiles, readOr } from './files'
import { rereviewOf } from './map'
import { nowFor, roundHistory, roundOf, treeOf } from './rounds'
import type { Histories } from './rounds'

// What a snapshot also hands back: the Plan pane's view and notes, and the texts it read, so the task's page reads
// none of them again.
export type SnapshotExtras = { view: PlanView | null; notes: PlanNote[]; texts: { state: string; rd: string; plan: string } }

// `out.view` is set to the Plan pane's view while the task is PLANNING or BUILDING, from the texts read here (only
// ticket.md is read for it alone), and left as it was otherwise; `out.notes` to plan-notes.md's notes while it is
// PLANNING, else [].
export async function snapshot(
  $: EngineInterface, maxRounds: number, previous: Snapshot | null, session: string,
  out: SnapshotExtras,
): Promise<Snapshot | null> {
  const sessionRoot = await $.session.root()
  const { slug, branch, head, tasksRoot: root } = await activeSlug($, sessionRoot, session)
  if (!slug) return null
  const text = await readOr($, `${root}/.tasks/${slug}/state.md`)
  if (text === null) return null
  const fm = parseFrontmatter(text)
  const status = scalar(fm, 'status')
  const risk = scalar(fm, 'risk')
  const round = count(fm, 'round')
  const planRounds = count(fm, 'plan_rounds')

  const histories: Histories = {
    code: await roundHistory($, `${root}/.tasks/${slug}/review`, round),
    plan: await roundHistory($, `${root}/.tasks/${slug}/plan-review`, planRounds),
    roots: [sessionRoot, root, scalar(fm, 'worktree')],
  }

  const stage = stageFor(fm, previous?.slug === slug ? previous.stage : undefined)
  const blindRuns = count(fm, 'blind_runs')

  const dir = `${root}/.tasks/${slug}`
  const rd = (await readOr($, `${dir}/rd.md`)) ?? ''
  // Null for an empty or blank rd.md.
  const spec = parseSpec(rd)
  const evalMd = (await readOr($, `${dir}/eval.md`)) ?? ''
  const plan = (await readOr($, `${dir}/plan.md`)) ?? ''
  out.texts = { state: text, rd, plan }
  // plan.md as the last voted plan round read it, for its findings' lines (null when they need no move).
  const voted = status === 'PLANNING' || status === 'BUILDING' ? histories.plan.findLast(h => h.survivors !== null)?.n ?? 0 : 0
  const reviewed = voted === 0 ? null
    : reviewedPlan(plan, await readOr($, `${dir}/plan-review/round-${voted}/plan.md`), await readOr($, `${dir}/plan-prev.md`), voted)
  // proof-final.md is written after the review loop or blind test, so it is the newer one when both exist.
  const proofs = await readFiles($, dir, ['proof-final.md', 'proof-build.md'])
  const proofFile = proofs['proof-final.md'] !== undefined ? 'proof-final.md' : proofs['proof-build.md'] !== undefined ? 'proof-build.md' : ''
  const proof = proofFile ? parseProof(proofs[proofFile] ?? '', proofFile) : null
  // The recorded change, and the code review's findings tree.
  const files = parseFileList((await readOr($, `${dir}/files.tsv`)) ?? '')
  const rail = await railFiles($, dir)
  const codeView = treeOf(histories.code, histories.roots)
  const rereview = await rereviewOf($, dir, files, codeView)
  if (status === 'PLANNING' || status === 'BUILDING') {
    out.view = planViewOf({ slug, plan, rd, ticket: await readOr($, `${dir}/ticket.md`), files: files?.files ?? null, requirements: spec?.requirements ?? [], rounds: histories.plan, current: planRounds, roots: histories.roots, reviewed: voted === planRounds ? reviewed : null, html: (await $.fs.exists(`${dir}/plan.html`)) ? `${dir}/plan.html` : null })
  }
  out.notes = status === 'PLANNING' ? parsePlanNotes((await readOr($, `${dir}/plan-notes.md`)) ?? '') : []

  return {
    slug,
    branch,
    prDrafted: rail.isPrDrafted,
    prUrl: scalar(fm, 'pr'),
    risk,
    isFast: scalar(fm, 'fast') === 'true',
    isBug: scalar(fm, 'bug') === 'true',
    planSteps: countPlanSteps(plan),
    steps: parsePlanSteps(plan),
    roots: histories.roots,
    builtSteps: list(fm, 'built_steps').length,
    builtList: list(fm, 'built_steps').map(Number).filter(n => Number.isInteger(n) && n > 0),
    hasBuildProof: proofs['proof-build.md'] !== undefined,
    reviewerModel: scalar(fm, 'reviewer_model'),
    standardModel: scalar(fm, 'standard_model'),
    workerModel: scalar(fm, 'worker_model'),
    helperModel: scalar(fm, 'helper_model'),
    status,
    stage,
    round,
    maxRounds,
    planRounds,
    planApproved: scalar(fm, 'plan_approved'),
    signoff: scalar(fm, 'signoff'),
    blindRuns,
    stopBlocks: count(fm, 'stop_blocks'),
    stopTimeouts: count(fm, 'stop_timeouts'),
    escalatedCause: causeOf(fm),
    pending: list(fm, 'pending_findings').length,
    rounds: histories.code.map(roundOf),
    planReviewRounds: histories.plan.filter(h => h.exists).map(roundOf),
    next: nextStep(status, risk, causeOf(fm)),
    now: await nowFor($, dir, { stage, risk, round, maxRounds, planRounds, blindRuns, codeView, rereview }, rd, histories, tree => followPlan(tree, `.tasks/${slug}/plan.md`, reviewed, plan)),
    spec,
    checks: joinChecks(evalRows(evalMd), proof),
    proof,
    head,
    // HEAD moves past a merged task's proof by design, so a MERGED task's proof is never stale.
    isProofStale: proof !== null && status !== 'MERGED' && isStaleProof(proof.rev, head),
    expectedProof: expectedProof(status, stage),
    checksNote: proof ? '' : checksNoteFromLog(text),
    files,
    codeView,
    rereview,
    mapSlug: isMapSlug(scalar(fm, 'map')) ? scalar(fm, 'map') : '',
    mapTask: count(fm, 'map_task'),
    marks: railMarks(fm, { plan, proofBuild: proofs['proof-build.md'], proofFinal: proofs['proof-final.md'], ...rail }, head),
  }
}
