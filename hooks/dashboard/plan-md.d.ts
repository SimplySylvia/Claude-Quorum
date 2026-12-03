// The types of plan-md.js, the dependency-free readers of a task's files every plan view shares: plan.md, and the
// files.tsv, survivors, ticket.md and rd.md readers beside it (the module itself is plain JavaScript).

import type { FileList, KeptFinding, ParsedPlan, ParsedStep, PlanStep, TicketCriterion, TicketMd } from '../../types'

// The readers' value types are declared in types/index.d.ts, since the plugin's type contract must be self-contained
// and the Plan pane's atom holds a ParsedPlan; they are re-exported here under the names plan.md readers import.
export type {
  ChangeLine, ChangesRound, ContractItem, CoverageRow, Decide, FlowEdge, FlowNode, ParsedPlan, ParsedStep, PlanFile, Risk,
  TestRow, TicketCriterion, TicketMd,
} from '../../types'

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
