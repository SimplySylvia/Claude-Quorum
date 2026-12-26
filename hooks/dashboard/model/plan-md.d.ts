// The types of plan-md.js: the readers of a task's files and the Plan model both plan views share (the module itself
// is plain JavaScript).

import type {
  ChangedFile, ChecksRow, CriteriaRow, FileCounts, FileList, FlowGraph, HistoryRound, HistoryRow, KeptFinding, MatrixRows, MatrixTotal, PageHeader,
  PageTest, PanelKinds, ParsedPlan, ParsedStep, PlanCoverage, PathFolder, PlanFile, PlanFinding, PlanNote, PlanStep, PlanView, Requirement, RiskRow,
  StepMeet, TicketCriterion, TicketMd, VerifiedBy, WaveSummary,
} from '../../../types'

// The readers' value types are declared in types/index.d.ts, since the plugin's type contract must be self-contained
// and the Plan pane's atom holds a ParsedPlan; they are re-exported here under the names plan.md readers import.
export type {
  ChangeLine, ChangesRound, ChecksRow, ContractItem, CoverageRow, Decide, FileCounts, FlowEdge, FlowGraph, FlowGraphNode, FlowNode, HistoryRound,
  MatrixBand, MatrixCell, MatrixRow, MatrixRows, MatrixTotal, PageHeader, PageTest, PanelKinds, ParsedPlan, ParsedStep, PlanFile, PlanNote, Risk,
  StepMeet, TestRow, TicketCriterion, TicketMd, VerifiedBy, WaveSummary,
} from '../../../types'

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
// .tasks/<slug>/plan-notes.md: its notes in file order, and the file's text with one note set, added or removed.
export function parsePlanNotes(text: string): PlanNote[]
export function setPlanNote(text: string, at: { slug: string; key: string; title: string }, note: string): string
// The build waves: lists of step numbers, each step one wave past the steps it depends on and past any wave holding
// a step that shares one of its paths.
export function planWaves(steps: Pick<ParsedStep, 'n' | 'dependsOn' | 'files'>[]): number[][]

// Helpers the Plan model shares with the dashboard.
export function plural(n: number, word: string): string
export function stepList(ns: number[]): string
export function andList(ns: number[]): string
export function clip(text: string, max: number): string
export function requirementTitle(text: string): string
export function parseRequirements(rd: string): Requirement[]
export function slashes(text: string): string
export function repoPath(path: string, roots: string[]): string
export function splitLoc(loc: string): { path: string; line: number | null }

// Folder rules the Files tab and the plan page share.
export function byCodePoint(a: string, b: string): number
export function sortedByName<T extends { name: string }>(m: Map<string, T>): T[]
export function filesUnder<F>(folder: PathFolder<F>): F[]
export function placePath<F>(root: PathFolder<F>, path: string, leaf: (path: string, name: string) => F): F | null
export function mergeChain<F>(folder: PathFolder<F>): { node: PathFolder<F>; name: string }

// The Plan model.
export function planViewOf(input: { slug: string; plan: string; rd: string; ticket: string | null; files: ChangedFile[] | null; requirements: Requirement[]; rounds: { n: number; survivors: string | null }[]; current: number; roots: string[]; reviewed?: string | null; html?: string | null }): PlanView
export function reviewedPlan(plan: string, copy: string | null | undefined, prev: string | null | undefined, n: number): string | null
export function followPlan<T extends { path: string; line: number | null }>(findings: T[], planPath: string, reviewed: string | null, plan: string): T[]
export function coverageOf(v: PlanView): PlanCoverage[]
export function planHeader(v: PlanView): { line: string; items: string[] }
export function waveRows(v: PlanView): string[]
export function plannedFiles(v: PlanView): PlanFile[]
// Kinds of work: in a step with a `Kind:` list, a file takes the listed kinds its name or folder rules match, else the
// listed kinds no other file of the step matched, else the whole list; without a list, the first stack-specific name
// rule, then today's path rules, else [] (`other`). Backslashes read as `/`. The step and path unions keep first-seen
// order. kindSlots pairs each kind of the plan but `other` with its colour slot, 1 to 10, in plan order.
export function fileKinds(path: string, step?: Pick<ParsedStep, 'kind' | 'files'> | null): string[]
export function stepKinds(step: Pick<ParsedStep, 'kind' | 'files'>): string[]
export function pathKinds(path: string, steps: Pick<ParsedStep, 'kind' | 'files'>[]): string[]
export function kindSlots(plan: Pick<ParsedPlan, 'steps' | 'flow'>): [string, number][]
export function fileMark(path: string, files: ChangedFile[] | null): string
export function planStepFindings(v: PlanView, step: Pick<ParsedStep, 'from' | 'to'>): PlanFinding[]
export function criteriaRows(v: PlanView): CriteriaRow[]
export function criteriaCounts(v: PlanView): { mapped: number; leftOut: number; total: number }
export function riskRows(v: PlanView): RiskRow[]
export function historyRows(v: PlanView): HistoryRow[]

// The plan page's visuals: the file panel's counts and kinds, the waves chart, the criteria matrix and the flow graph.
export function fileCounts(v: PlanView): FileCounts
export function panelKinds(v: PlanView): PanelKinds
export function waveSummary(v: PlanView): WaveSummary
export function matrixRows(v: PlanView): MatrixRows
export function flowGraph(flow: ParsedPlan['flow']): FlowGraph

// The plan page's derived values: cuts and summaries, the header, tests per step, Meets, risks, the planned commit,
// line counts, Verified by, the matrix totals, the history rounds and the revision awaiting review.
export function cutAt(text: string, max: number): string
export function stepSummary(step: Pick<ParsedStep, 'why'>): string
export function findingCounts(v: PlanView): { important: number; nits: number }
export function reviewGap(v: Pick<PlanView, 'rounds'>, current: number): '' | 'none yet' | 'not voted yet'
export function checksRows(v: PlanView): ChecksRow[]
export function pageHeader(v: PlanView, current: number): PageHeader
export function testRows(v: PlanView): PageTest[]
export function stepTests(v: PlanView, step: Pick<ParsedStep, 'n'>): { file: string; tests: PageTest[] }[]
export function stepMeets(v: PlanView, step: Pick<ParsedStep, 'requirements'>): StepMeet[]
export function stepRisks(v: PlanView, step: Pick<ParsedStep, 'n'>): string[]
export function plannedCommit(step: Pick<ParsedStep, 'files' | 'commit'>): string
export function lineCounts(v: PlanView, path: string): { added: number | null; removed: number | null }
export function verifiedBy(v: PlanView): VerifiedBy[]
export function matrixTotals(v: PlanView): MatrixTotal[]
export function pendingRevision(v: PlanView, current: number): { round: number; answers: string[] } | null
export function planHistory(v: PlanView, rounds: { n: number; survivors: string | null }[], current: number): HistoryRound[]
