// The Agents tab's pure model: the report path a prompt's `Report file:` line names, when save-report.sh's path rule
// keeps it; the stage and round that path names; the research lens a prompt gives; a tool call's masked words; the
// files a reviewer's call tried to read; and the time and model words a row shows, with repeated heads told apart. No `$` here, so tests can call it directly.

import type { AgentCall, AgentEnd, QuorumAgent } from '../../../types'
import { mask } from './mask'
import { toolWords } from './skill'
import { cutEnd } from './tree'

// A running agent with no step and no streamed chunk this long reads quiet.
export const QUIET_MS = 90_000
// The calls an unfolded log keeps.
export const LOG_CALLS = 20
// The reads a reviewer agent keeps.
export const READS_MAX = 200
// The agent types whose reads are recorded.
export const REVIEWER_TYPES: readonly string[] = ['code-reviewer', 'pattern-auditor', 'docs-auditor', 'a11y-auditor', 'a11y-tester', 'security-reviewer']

// The most cells a call's tool name and a lens take.
const TOOL_CELLS = 40
const LENS_CELLS = 24

// report_path_ok in hooks/report-scope.sh: a path under `.tasks/` whose rest has no drive, no empty segment and no
// segment that starts or ends with `.`, and that doesn't name rd.md, eval.md or state.md in any case.
export function reportPathOk(path: string): boolean {
  if (!path.startsWith('.tasks/')) return false
  if (/:|\/\/|\/\.|\.\//.test(`/${path.slice('.tasks/'.length)}/`)) return false
  return !['rd.md', 'eval.md', 'state.md'].includes(path.slice(path.lastIndexOf('/') + 1).toLowerCase())
}

// What follows `Report file: ` on the prompt's last line that starts with it, as hooks/save-report.sh reads it:
// `\` read as `/` and end blanks cut. '' when there is no such line or the path fails reportPathOk.
export function reportPathOf(prompt: string): string {
  const line = prompt.split('\n').filter(l => l.startsWith('Report file: ')).at(-1)
  if (line === undefined) return ''
  const path = line.slice('Report file: '.length).replace(/\\/g, '/').replace(/[ \t\r]+$/, '')
  return reportPathOk(path) ? path : ''
}

// Where an agent's work belongs, read from its report path (the stages' `Report file:` lines): each pattern, matched
// against the path after `.tasks/<dir>/`, and the words it gives from its number.
const WHERE: readonly [RegExp, (n: string) => string][] = [
  [/^spec-review\//, () => 'spec'],
  [/^plan-review\/round-(\d+)\//, n => `plan r${n}`],
  [/^review\/round-(\d+)\//, n => `code r${n}`],
  [/^tasks-review\/round-(\d+)\//, n => `tasks r${n}`],
  [/^run-(\d+)\//, n => `run ${n}`],
  [/^blind\/early-(?:triage-)?(\d+)\.md$/, n => `early blind ${n}`],
  [/^blind\/(?:blind|triage|a11y|security)-(\d+)\.md$/, n => `blind ${n}`],
  [/^(?:research\/(\d+)(?:-facts)?|review\/(\d+)-feasibility)\.md$/, n => `ticket ${n}`],
]

// The stage and round a report path names, such as `plan r2`, `code r1`, `spec`, `blind 1` or `ticket 03`; '' for a
// path that names none (plan.md, review/builder.md) and for ''.
export function whereOf(reportPath: string): string {
  const rest = reportPath.split('/').slice(2).join('/')
  for (const [pattern, words] of WHERE) {
    const m = pattern.exec(rest)
    if (m) return words(m.slice(1).find(g => g !== undefined) ?? '')
  }
  return ''
}

// Row heads, each one that repeats followed by ` · #<n>`, its place among the repeats: so no two rows read the same.
export function headsOf(heads: string[]): string[] {
  const seen: Record<string, number> = {}
  return heads.map(head => {
    if (heads.indexOf(head) === heads.lastIndexOf(head)) return head
    seen[head] = (seen[head] ?? 0) + 1
    return `${head} · #${seen[head]}`
  })
}

// The lens a prompt's `Lens:` gives: its first backticked word, else its text up to a `.` or the line's end. Masked,
// then cut to LENS_CELLS cells; '' when the prompt has no `Lens:`.
export function lensOf(prompt: string): string {
  const m = /Lens:[ \t]*(?:`([^`\n]*)`|([^.\n]*))/.exec(prompt)
  return m ? cutEnd(mask((m[1] ?? m[2]!).trim()), LENS_CELLS) : ''
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

// A leading `cd <folder>` segment that `&&` or `;` ends, the folder one word, quoted or not.
const LEADING_CD = /^\s*cd[ \t]+(?:"[^"]*"|'[^']*'|[^\s;&|"']+)[ \t]*(?:&&|;)\s*/

// A Bash command without its leading `cd <folder> &&` segments, so its words start with what it does, not the folder
// it runs in. A cd with nothing after it is the command itself, and stays.
function withoutCd(command: string): string {
  let rest = command
  for (let m = LEADING_CD.exec(rest); m !== null && m[0].length < rest.length; m = LEADING_CD.exec(rest)) rest = rest.slice(m[0].length)
  return rest
}

// A tool call as a row shows it: the tool's masked name, and toolWords' masked words, a Bash command's without its
// leading cd. The input is spread first, so its own `tool` key can't replace the tool's name.
export function callOf(use: { name: string; input: unknown }): AgentCall {
  const input = isObject(use.input) ? use.input : {}
  const shown = use.name === 'Bash' && typeof input.command === 'string' ? { ...input, command: withoutCd(input.command) } : input
  return { tool: cutEnd(mask(use.name), TOOL_CELLS), words: toolWords({ ...shown, tool: use.name }) }
}

// A shell command read into segments of words. Quotes group a word and are dropped; `\` stays a character, so a
// Windows path stays whole. An unquoted `$(` runs to its matching `)` as part of one word. Outside quotes and
// substitutions, `&&`, `||`, `;`, `|` and line breaks end a segment.
function segmentsOf(command: string): string[][] {
  const segments: string[][] = []
  let words: string[] = []
  let word: string | null = null
  const endWord = () => {
    if (word !== null) words.push(word)
    word = null
  }
  const endSegment = () => {
    endWord()
    if (words.length) segments.push(words)
    words = []
  }
  for (let i = 0; i < command.length; i++) {
    const c = command[i]!
    if (c === "'" || c === '"') {
      const close = command.indexOf(c, i + 1)
      const to = close < 0 ? command.length : close
      word = (word ?? '') + command.slice(i + 1, to)
      i = to
    } else if (c === '$' && command[i + 1] === '(') {
      let depth = 0
      let j = i + 1
      for (; j < command.length; j++) {
        if (command[j] === '(') depth++
        else if (command[j] === ')' && --depth === 0) break
      }
      word = (word ?? '') + command.slice(i, j + 1)
      i = j
    } else if (c === ' ' || c === '\t') endWord()
    else if (c === '\n' || c === '\r' || c === ';') endSegment()
    else if (c === '|') {
      if (command[i + 1] === '|') i++
      endSegment()
    } else if (c === '&' && command[i + 1] === '&') {
      i++
      endSegment()
    } else word = (word ?? '') + c
  }
  endSegment()
  return segments
}

// A redirection word: `>`, `>>` or `<`, with an optional descriptor before it and an optional `&N` target after it.
const REDIRECT = /^\d*(>>?|<)(&\d+)?/

// A segment's words with its leading `NAME=value` words and every redirection and its target dropped. A redirection's
// target is its `&N`, else the rest of its word, else the next word.
function commandWords(segment: string[]): string[] {
  let i = 0
  while (i < segment.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(segment[i]!)) i++
  const out: string[] = []
  for (; i < segment.length; i++) {
    const m = REDIRECT.exec(segment[i]!)
    if (!m) out.push(segment[i]!)
    else if (!m[2] && m[0].length === segment[i]!.length) i++
  }
  return out
}

// A `git diff` word that names a revision range rather than a path, from its shape alone.
const isRange = (w: string, isFirst: boolean) =>
  w === 'HEAD' || w === '@' || /[~^]|\.\./.test(w) || /^[0-9a-f]{7,40}$/i.test(w) || (isFirst && !w.slice(w.lastIndexOf('/') + 1).includes('.'))

// The paths a `git … diff …` command's words name, and whether it named a range.
function gitDiffReads(words: string[]): { paths: string[]; hasRange: boolean } {
  let i = 1
  while (i < words.length) {
    const w = words[i]!
    if (w === '--no-pager' || w === '-p' || w === '--paginate' || w.startsWith('--git-dir=') || w.startsWith('--work-tree=')) i++
    else if (w === '-C' || w === '-c') i += 2
    else break
  }
  if (words[i] !== 'diff') return { paths: [], hasRange: false }
  const rest = words.slice(i + 1)
  const dashes = rest.indexOf('--')
  const before = (dashes < 0 ? rest : rest.slice(0, dashes)).filter(w => !w.startsWith('-'))
  const after = dashes < 0 ? [] : rest.slice(dashes + 1)
  const paths: string[] = []
  let hasRange = false
  before.forEach((w, k) => {
    if (w.includes('$(') || dashes >= 0 || isRange(w, k === 0)) hasRange = true
    else paths.push(w)
  })
  for (const w of after) {
    if (w.includes('$(')) hasRange = true
    else paths.push(w)
  }
  return { paths, hasRange }
}

// The files a Bash command reads with `cat` or `git diff`, and whether a `git diff` named a range with no path.
function bashReads(command: string): { paths: string[]; isAll: boolean } {
  const paths: string[] = []
  let isAll = false
  for (const segment of segmentsOf(command)) {
    const words = commandWords(segment)
    if (!words.length) continue
    const name = words[0]!.slice(Math.max(words[0]!.lastIndexOf('/'), words[0]!.lastIndexOf('\\')) + 1).replace(/\.exe$/i, '')
    if (name === 'cat') paths.push(...words.slice(1).filter(w => !w.startsWith('-')))
    else if (name === 'git') {
      const diff = gitDiffReads(words)
      paths.push(...diff.paths)
      if (diff.hasRange && !diff.paths.length) isAll = true
    }
  }
  return { paths, isAll }
}

// The files a call tried to read: a Read's `file_path`, a Grep's or Glob's `path`, and the files a Bash `cat` or
// `git diff` names, each masked. `isAll`: a `git diff` with a range and no path, which reads every changed file.
export function readsOf(use: { name: string; input: unknown }): { paths: string[]; isAll: boolean } {
  const input = isObject(use.input) ? use.input : {}
  const text = (key: string) => (typeof input[key] === 'string' ? (input[key] as string) : '')
  let reads: { paths: string[]; isAll: boolean } = { paths: [], isAll: false }
  if (use.name === 'Read') reads = { paths: [text('file_path')], isAll: false }
  else if (use.name === 'Grep' || use.name === 'Glob') reads = { paths: [text('path')], isAll: false }
  else if (use.name === 'Bash') reads = bashReads(text('command'))
  return { paths: reads.paths.filter(Boolean).map(mask), isAll: reads.isAll }
}

// How an agent ended, from the reason its turn did.
export function endOfTurn(reason: 'answer' | 'aborted' | 'refusal' | 'error'): AgentEnd {
  return reason === 'answer' ? 'answered' : reason === 'aborted' ? 'stopped' : 'failed'
}

// How an agent the dashboard saw no end of ended, from the status the engine lists it with; undefined for one it no
// longer lists.
export function endOfStatus(status: string | undefined): AgentEnd {
  return status === 'completed' ? 'answered' : status === 'failed' ? 'failed' : status === 'killed' ? 'stopped' : 'unseen'
}

// An agent's mark, its color (undefined, drawn dim) and its word: the tick only for one that answered.
export function agentState(a: Pick<QuorumAgent, 'end' | 'endedAt'>): { glyph: string; color: string | undefined; word: string } {
  if (a.endedAt === null) return { glyph: '●', color: 'claude', word: 'running' }
  switch (a.end) {
    case 'answered': return { glyph: '✓', color: 'success', word: 'done' }
    case 'failed': return { glyph: '✗', color: 'error', word: 'failed' }
    case 'stopped': return { glyph: '!', color: 'warning', word: 'stopped' }
    default: return { glyph: '•', color: undefined, word: 'end not seen' }
  }
}

// The agents by how they stand, as `1 running · 3 done · 1 failed`: running and done always, the rest when there are any.
export function agentCounts(crew: Pick<QuorumAgent, 'end' | 'endedAt'>[]): string {
  const words = crew.map(a => agentState(a).word)
  return ['running', 'done', 'failed', 'stopped', 'end not seen']
    .map(word => ({ word, n: words.filter(w => w === word).length }))
    .filter(({ word, n }) => n > 0 || word === 'running' || word === 'done')
    .map(({ word, n }) => `${n} ${word}`).join(' · ')
}

// A span in whole seconds, never below zero: the Quorum tab's time format.
export function secs(ms: number): string {
  return `${Math.max(0, Math.round(ms / 1000))}s`
}

// `opus`, `sonnet` or `haiku` when a model id names one, else the id.
export function modelWord(model: string): string {
  return /opus|sonnet|haiku/i.exec(model)?.[0].toLowerCase() ?? model
}
