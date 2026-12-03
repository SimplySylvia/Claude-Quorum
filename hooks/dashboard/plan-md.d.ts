// The types of plan-md.js, the dependency-free readers of a task's files every plan view shares: plan.md, and the
// files.tsv, survivors, ticket.md and rd.md readers beside it (the module itself is plain JavaScript).

import type { FileList, KeptFinding, PlanStep } from '../../types'

// A path on a step's line, and whether ` (delete)` follows it.
export type PlanFile = { path: string; deleted: boolean }

// An At a glance `- **Decide:**` line: its question, and its `(recommended: …)` answer, '' without one.
export type Decide = { question: string; recommended: string }

// A `## Tests` table row and a `## Requirement coverage` table row, as trimmed cells.
export type TestRow = { requirement: string; test: string; asserts: string; whyFails: string }
export type CoverageRow = { requirement: string; steps: string; checks: string }

// A risk bullet, whole, and the steps its trailing `(step N)` or `(steps N, M)` names.
export type Risk = { text: string; steps: number[] }

// A Changes bullet, whole: the steps of its leading `Step N:` or `Steps N, M:` (empty for a section line such as
// `- Tests:`), and the finding IDs and `user` of its trailing `(answers …)`.
export type ChangeLine = { text: string; steps: number[]; ids: string[]; user: boolean }
export type ChangesRound = { round: number; lines: ChangeLine[] }

// A Flow node, from its first appearance (`name (kind, new|existing[, step N])`; kind '' and step null without
// them), and an edge between two node names.
export type FlowNode = { name: string; kind: string; new: boolean; step: number | null }
export type FlowEdge = { from: string; to: string; label: string }

// A Contract item, `- **<label> (<side>):** <text>`; side '' without one.
export type ContractItem = { label: string; side: string; text: string }

// A step: parsePlanSteps' number, title, requirements and span, and the fields read from those lines. A missing
// field is '' or [], and a missing Sketch or Diff null. A fence's code has its opening line's indentation removed.
export type ParsedStep = PlanStep & {
  files: PlanFile[]
  mechanical: boolean
  why: string
  dependsOn: number[]
  reuses: string
  convention: string
  tradeOff: string
  commit: string
  kind: string[]
  sketch: { lang: string; code: string[] } | null
  diff: { path: string; lang: string; code: string[] } | null
}

export type ParsedPlan = {
  title: string
  slug: string
  risk: string
  approach: string
  decide: Decide[]
  steps: ParsedStep[]
  tests: TestRow[]
  coverage: CoverageRow[]
  docs: string[]
  accessibility: string[]
  lessons: string[]
  checksChanges: string[]
  security: string[]
  deviations: string[]
  risks: Risk[]
  changes: ChangesRound[]
  flow: { nodes: FlowNode[]; edges: FlowEdge[] }
  contract: { endpoint: { method: string; path: string }; items: ContractItem[] }
}

// .tasks/<slug>/ticket.md (bin/quorum-ticket save): the header fields, null for `none` or empty, the URL only as an
// https link of at most 2,048 characters; the `> `-quoted Summary lines joined with \n; and the AC<n> criteria.
export type TicketMd = {
  tracker: string | null
  id: string | null
  url: string | null
  title: string | null
  status: string | null
  priority: string | null
  snapshot: string | null
  summary: string
  criteria: { id: string; text: string }[]
}

// A `## Ticket criteria` line of rd.md (bin/quorum-validate's grammar): mapped to requirements, or left out with why.
export type TicketCriterion = { id: string; reqs: string[] } | { id: string; leftOut: string }

export function countPlanSteps(plan: string): number
export function parsePlanSteps(plan: string): PlanStep[]
export function section(text: string, heading: string): string[]
export function tableRows(lines: string[]): string[][]
export function plain(text: string): string
export function parsePlan(text: string): ParsedPlan
export function stripControls(text: string): string
export function parseFileList(text: string): FileList | null
export function keptFindings(text: string): KeptFinding[]
export function findingsInSpan<T extends { path: string; line: number | null }>(findings: T[], planPath: string, from: number, to: number): T[]
export function parseTicketMd(text: string): TicketMd | null
export function parseTicketCriteria(rd: string): TicketCriterion[] | null
// The build waves: lists of step numbers, each step one wave past the steps it depends on and past any wave holding
// a step that shares one of its paths.
export function planWaves(steps: Pick<ParsedStep, 'n' | 'dependsOn' | 'files'>[]): number[][]
