import { describe, expect, mock, test } from 'claude-code/testing'
import type { AgentStatus, On, TurnStepChunk, TurnStepResult, UiNotifyResult } from 'claude-code'
import type { ElementQuery, Engine, FoundElement, Plugin } from 'claude-code/testing'

import {
  countFindings, countRequirements, evalRows, isReportedPass, isStaleProof, packedRef, joinChecks, nextStep, parseBlind, parseFrontmatter, parsePr,
  parseProof, parseSpec, prDetail, prFromUrl, prNext,
  requirementState, roleOf,
  roundReviewers, withRunning, slugFromHead, spendOf, stageFor, stageOf, stages, tokenCount,
  keptFindings, countPlanSteps, normalizePath, modelMismatches, choiceLabel, openByDefault, problemsOf, splitTicket, ago, isReviewId, latestRun, liveReview, shortRange,
  plural, voterNext, parseFileList, parsePlanSteps, editPath, unmetNote, checksRow, sessionsNote, blindSummary, stopHookNote,
  expectedProof, isFinished, isPrStage, whoseMove, GLYPH, railMarks, railOf, STAGES,
} from '../../hooks/dashboard/task'
import type { RailFacts } from '../../hooks/dashboard/task'
import {
  awaitingFrom, awaitingOf, cellWidth, changeHeader, confidenceRow, cutChain, cutEnd, cutMiddle, disputeDrops, footprint, glue, iconsOn, isBigTree, markText, markWords, repoPath, roundKept, isEditShown, runEnds, showOf, splitLoc, stepFindings, stepRows, trackFindings, treeHeader, treeRows, wrap,
} from '../../hooks/dashboard/tree'
import type { TreeChange, TreeRow } from '../../hooks/dashboard/tree'
import {
  MAX_TICKET_DEPTH, isClosed, isFrontier, isHandoffOf, isMapSlug, isSessionId, joinGists, mapPhase, mapStepper, mapWaits, mergedCount, nextStates, nowTicket, openBlockers,
  parseMapMd, parseTaskStates, parseTasksMd, parseTicket, readyTasks, statesOf, taskDots, taskState, ticketOrder, ticketRow, ticketStatus, ticketSummary, wrapWhole,
} from '../../hooks/dashboard/map'
import { fitRun, gateNow, nextStop, parseRunMarker, runCardRows, runForms, runView, stopRow, stoppedAt, stoppedText, stripControls } from '../../hooks/dashboard/run'
import type { RunView } from '../../hooks/dashboard/run'
import * as pv from '../../hooks/dashboard/plan-view'
import * as badge from '../../hooks/dashboard/badge'
import type { ChangedFile, FileList, FindingsView, MapStates, MapTaskRun, MapTicket, MapView, PlanTab, QuorumAgent, RailMarks, ShowFilter, SkillRecord, TreeFinding } from '../../types'
import { DEMO_DONE } from './fixtures/demo-done'
import { DEMO_MAP, DEMO_MAP_TASKS, DEMO_MAP_TICKETS } from './fixtures/demo-map'
import { DEMO_PLAN, DEMO_PLAN_SHOW } from './fixtures/demo-plan'
import { NO_MAP_BASELINE } from './fixtures/no-map-baseline'
import { tabKeysHint } from '../../hooks/dashboard/tabs'
import { STAGE_TREES } from './fixtures/stage-trees'
import { FILES_TSV, PLAN_NOTES, PLAN_TAB, RD_NONE, RD_TICKET, SURVIVORS_1, SURVIVORS_2, TICKET_MD } from './fixtures/plan-tab'

// A character the terminal draws two cells wide: a Private Use Area icon, or an East Asian wide or fullwidth one (Han,
// Hangul Jamo and syllables, CJK punctuation, kana, Bopomofo and the CJK compatibility blocks, fullwidth forms).
// Written with script properties and its own ranges, apart from tree.ts's isWide, so the tests check it.
const TWO_CELLS = /[\uE000-\uF8FF\u{F0000}-\u{FFFFD}\p{Script=Han}\u1100-\u115F\u3000-\u303E\u3040-\u30FF\u3100-\u33FF\uAC00-\uD7A3\uFF01-\uFF60\uFFE0-\uFFE6]/u

const state = (status: string, extra = '') => `---
slug: export-csv
risk: MEDIUM
status: ${status}
round: 2
base_sha: abc123
round_shas:
  - abc123
  - def456
stop_blocks: 0
signoff: null
plan_rounds: 2
plan_approved: 2026-11-08
pending_findings: ["app/report.py:42"]
blind_runs: 0
${extra}---
## Round 1
`

const SURVIVORS = `[IMPORTANT] app/report.py:42 — Pattern Category: Unescaped CSV fields
Mechanism: a comma splits a row.

[NIT] app/report.py:7 — naming
`
const CANDIDATES = `${SURVIVORS}[NIT] app/report.py:9 — spacing
[IMPORTANT] app/cli.py:3 — Pattern Category: Wrong env var
`

const RD = `# Export customers as CSV (CARE-42)

- **Slug:** \`export-csv\`
- **Risk tier:** MEDIUM. Users run it.
- **UI change:** no.

## Goal
<!-- One or two sentences. -->
Users can run \`export\` to get every customer as a **CSV** file.

Today there is no export.

## Requirements
1. \`export\` writes a CSV of every customer.
2. **Commas are quoted.** Fields with commas are wrapped in quotes.
3. **Docs:** add \`export\` to README.md.

## Non-goals
- No Excel output.
`

const EVAL = `# Eval: Export CSV

## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | writes every customer | \`python -m app export\` | 3 rows |
| 2 | quotes commas | \`pytest -k comma\` | passes |
| 3 | README names export | \`rg -n export README.md\` | a match |

## Edge cases
- empty file
`

const PROOF = `Proof: export-csv at 1a2b3c4
Result: 1 FAIL

| # | Check | Result | Evidence |
|---|---|---|---|
| fast | bash .claude/hooks/verify-completion.sh | PASS | "All checks passed." |
| 1 | python -m app export | PASS | 3 rows |
| 2 | pytest -k comma | FAIL | 1 failed |
| 2b | fails without the fix (worktree) | PASS | 1 failed on old code |
| 3 | rg -n export README.md | PASS | README.md:40 |
`

const BLIND = `Goal: export customers
Result: NOT REACHED

Blockers:
- BLOCKER: ran export on data/empty.json — traceback — a header row

Friction:
- FRICTION: ran export --help — no example
- FRICTION: ran export — no progress shown
`

const TRIAGE = `Triage: export-csv, 2 friction items

CAUSED:
- "no progress shown" — app/cli.py:12: the new command prints nothing

RELATED:
- "no example" — help text predates this change
`
// One CAUSED item and two CAUSED-LOW items, under headers with trailing spaces (two after CAUSED:, one after CAUSED-LOW:).
const TRIAGE_LOW = `Triage: export-csv, 4 friction items

CAUSED:${'  '}
- "no progress shown" — app/cli.py:12: the new command prints nothing

CAUSED-LOW:${' '}
- "the help is dense" — app/cli.py:20: long, but every fact in it is right
- "the title wraps" — app/cli.py:21: shown in full in the README

RELATED:
- "no example" — help text predates this change
`
// Nothing caused, as a bare none line, and two CAUSED-LOW items.
const LOW_ONLY = `Triage: export-csv, 2 friction items

CAUSED:
none

CAUSED-LOW:
- "the help is dense" — app/cli.py:20: long, but every fact in it is right
- "the title wraps" — app/cli.py:21: shown in full in the README
`
// Both sections hold only a none item, written as a list item.
const NONE_BOTH = `Triage: export-csv, 0 friction items

CAUSED:
- none. nothing traced

CAUSED-LOW:
- None.
`

const BAND = {
  plugin: 'quorum',
  component: 'AbovePrompt',
  requestId: 'band',
  props: { bodyColumns: 140, hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, scroll: { offset: 0, bodyRows: 6 }, view: {} },
} as const

const PANE = {
  plugin: 'quorum',
  component: 'Pane',
  requestId: 'quorum-dashboard',
  props: { title: 'Quorum', isFocused: false, bodyColumns: 50, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

// Lets the dashboard's background PR lookup finish.
const settle = async () => {
  for (let i = 0; i < 200; i++) await Promise.resolve()
}

// Stands for the engine beneath the plugin: a project at /repo holding the files in `files`, each last changed at
// `mtimes[path]` (1 when not given). Folders are the ones those paths imply.
// `links`: absolute folders that list as symbolic links, as a task's folder in the main tree does once it has a worktree.
// `o.cwd`: the session's cwd, read on each call (`root` when not given); `o.clock: false` leaves `clock.now` and
// `clock.every` to the test, so `mock.clock(on)` can drive time (the engine takes one unmatched hook per event).
// `seen.session`: the session's id, which a test changes for a `/clear` or a resume. `seen.notified`: the text of
// every `$.ui.notify`, answered as `seen.notify` says: `sent` through a channel that shows the text, `bell` through
// the one that only rings, `unsent`, `reject` (the hook's `{ deny }`), `throw` (the hook throws), or `held`, which
// answers only when the test calls the resolver pushed to `seen.held`. `seen.toastMs`: each toast's `timeoutMs`,
// beside `seen.toasts`; `seen.toastFails` makes the toast's hook throw or deny after recording it, and `seen.copyFails`
// does the same for `ui.copy`, after `seen.copied` records the text. `seen.live`: the
// ids of the agents the engine's own list (`$.agent.list()`) holds, each `running` and a `quorum:code-reviewer` unless `seen.listedAs` gives that id another status or type; `seen.listed`: how often it was asked; `seen.listFails` makes it refuse to answer.
// Panes: `seen.opened` counts every open, `seen.panes` records each one's id, title and focus, and `seen.closes` each
// close's id and origin (a refused one too). `seen.up` holds the open ids `ui.panes` lists, an open adding its id at
// once; a test may write it, as for a pane left up across a reload. An open answers as `seen.paneAnswer` says:
// `placed`, `unplaced` (`isPlaced: false`), or `held`, pending until the test calls `seen.release()`. The ids in
// `seen.refused` have their open and close answer `{ deny }`. `seen.unplaced` holds the ids `ui.panes` lists with
// `isPlaced: false`: an unplaced open adds its id, any other open or close that isn't refused removes it, and a test
// may write it. While `seen.panesHeld` is true each `ui.panes` answer waits for `seen.releasePanes()`; it is built at
// that release, or when the call is made if `seen.panesAtCall` is true too. While `seen.statHeld` names a path, each
// `fs.stat` of it waits for `seen.releaseStat()` before it answers. While `seen.closesHeld` is true a close
// that isn't refused is recorded at once but takes effect, and answers, only at `seen.releaseCloses()`. `seen.focusCalls` counts `ui.focus` calls; `seen.fileReads` lists the paths
// `fs.read` was asked for (`seen.reads` also has the exists, stat and list calls). `seen.fsLog` records `read <path>`,
// `exists <path>` and `write <path>` in call order, for every path, so a test filters it to the path it checks.
// `seen.readFails` maps a path to the message `fs.read` refuses it with, even when the file exists; `fs.write` refuses
// with `seen.writeFails` when it isn't ''.
function world(on: On, files: Record<string, string>, root = '/repo', mtimes: Record<string, number> = {}, links: string[] = [], o: { cwd?: string; clock?: false } = {}) {
  const seen = {
    status: [] as (string | undefined)[], toasts: [] as string[], toastMs: [] as (number | undefined)[], notified: [] as string[], session: 'sess-a',
    notify: 'sent' as 'sent' | 'bell' | 'unsent' | 'reject' | 'throw' | 'held', held: [] as ((answer: UiNotifyResult) => void)[], toastFails: '' as '' | 'throw' | 'deny', copyFails: '' as '' | 'throw' | 'deny', opened: 0, ticks: 0, live: [] as string[], listedAs: {} as Record<string, { type?: string; status?: AgentStatus }>, listed: 0, listFails: false, copied: [] as string[], filled: [] as string[], draft: '', reads: [] as string[], writes: [] as string[],
    panes: [] as { id: string; title: string | undefined; focus: true | undefined }[], closes: [] as { id: string; origin: string }[], up: [] as string[], refused: [] as string[],
    paneAnswer: 'placed' as 'placed' | 'unplaced' | 'held', panesHeld: false, panesAtCall: false, closesHeld: false, unplaced: [] as string[], focusCalls: 0, fileReads: [] as string[],
    fsLog: [] as string[], readFails: {} as Record<string, string>, writeFails: '', statHeld: '',
    release: () => { for (const go of heldOpens.splice(0)) go() },
    releasePanes: () => { for (const go of heldPanes.splice(0)) go() },
    releaseStat: () => { for (const go of heldStats.splice(0)) go() },
    releaseCloses: () => { for (const go of heldCloses.splice(0)) go() },
  }
  const heldOpens: (() => void)[] = []
  const heldPanes: (() => void)[] = []
  const heldStats: (() => void)[] = []
  const heldCloses: (() => void)[] = []
  // Paths are relative to `root`, or absolute (a worktree's session reads the main working tree's .tasks/).
  const abs = (path: string) => (path.startsWith('/') ? path : `${root}/${path}`)
  // The path the engine asked for, in the POSIX form `files` is keyed by: on Windows it resolves `/repo/x` to
  // `C:\repo\x` before a hook sees it, and elsewhere it takes a `C:/repo/x` a hook names (Git for Windows' form) as
  // relative, `<cwd>/C:/repo/x`, so everything up to the drive goes.
  const posix = (path: string) => path.replace(/^(?:.*[\\/])?[A-Za-z]:(?=[\\/])/, '').replace(/\\/g, '/')
  const file = (path: string) => Object.entries(files).find(([k]) => abs(k) === path)?.[1]
  const mtime = (path: string) => Object.entries(mtimes).find(([k]) => abs(k) === path)?.[1] ?? 1
  // The entries directly under `dir`, from the paths beneath it.
  const entries = (dir: string) => {
    const prefix = `${dir}/`
    const names = new Map<string, 'file' | 'dir'>()
    for (const path of Object.keys(files).map(abs)) {
      if (!path.startsWith(prefix)) continue
      const [name, ...rest] = path.slice(prefix.length).split('/')
      if (name) names.set(name, rest.length > 0 ? 'dir' : 'file')
    }
    return [...names].map(([name, kind]) => (links.includes(`${prefix}${name}`)
      ? { name, kind: 'other' as const, size: 0, mtimeMs: 0, isLink: true }
      : { name, kind, size: 0, mtimeMs: kind === 'file' ? mtime(`${prefix}${name}`) : 0, isLink: false }))
  }
  // `seen.reads`: every path the dashboard read, listed, statted, or checked for.
  on('fs.list', (_, e) => {
    const path = posix(e.path)
    seen.reads.push(path)
    const found = entries(path)
    if (found.length === 0) throw new Error(`ENOENT: ${e.path}`)
    return { value: found }
  })
  on('fs.stat', (_, e) => {
    const path = posix(e.path)
    seen.reads.push(path)
    const answer = () => {
      if (file(path) === undefined) throw new Error(`ENOENT: ${e.path}`)
      return { value: { kind: 'file' as const, size: 0, mtimeMs: mtime(path), isLink: false } }
    }
    if (seen.statHeld !== '' && path === seen.statHeld) {
      return new Promise<ReturnType<typeof answer>>(resolve => { heldStats.push(() => resolve(Promise.resolve().then(answer))) })
    }
    return answer()
  })
  on('session.root', () => ({ value: root }))
  on('session.cwd', () => ({ value: o.cwd ?? root }))
  on('session.id', () => ({ value: seen.session }))
  on('agent.list', () => { seen.listed++; if (seen.listFails) return { deny: 'test' }; return { value: seen.live.map(id => ({ id, description: '', type: seen.listedAs[id]?.type ?? 'quorum:code-reviewer', status: seen.listedAs[id]?.status ?? 'running', kind: 'local_agent', taskStatus: 'running' as const, label: '', startTime: 0, cwd: o.cwd ?? root, tokenCount: 0, tokenSamples: [0], hasRow: true })) } })
  // Each period of $.clock.every is one dispatch; refusing the first ends that interval, so this counts intervals.
  if (o.clock !== false) on('clock.every', () => { seen.ticks++; return { deny: 'test' } })
  // A $.clock.after timer fires at once on the fixed clock.
  if (o.clock !== false) on('clock.after', () => ({ value: undefined }))
  on('fs.read', (_, e) => {
    const path = posix(e.path)
    seen.reads.push(path)
    seen.fileReads.push(path)
    seen.fsLog.push(`read ${path}`)
    const failure = seen.readFails[path]
    if (failure !== undefined) return { deny: failure }
    const text = file(path)
    if (text === undefined) throw new Error(`ENOENT: ${e.path}`)
    return { value: text }
  })
  on('fs.exists', (_, e) => { const path = posix(e.path); seen.reads.push(path); seen.fsLog.push(`exists ${path}`); return { value: file(path) !== undefined } })
  // `seen.writes`: every path the dashboard wrote; the write lands in `files`, in place of any key naming that path,
  // so a later read gets the new text.
  on('fs.write', (_, e) => {
    const path = posix(e.path)
    seen.writes.push(path)
    seen.fsLog.push(`write ${path}`)
    if (seen.writeFails !== '') return { deny: seen.writeFails }
    for (const k of Object.keys(files)) if (abs(k) === path) delete files[k]
    files[path] = e.text
    return { value: undefined }
  })
  if (o.clock !== false) on('clock.now', () => ({ value: 1_000 }))
  on('ui.status', (_, e) => { seen.status.push(e.text); return { value: undefined } })
  on('ui.toast', (_, e) => {
    seen.toasts.push(e.text)
    seen.toastMs.push(e.timeoutMs)
    if (seen.toastFails === 'throw') throw new Error('toast: test')
    if (seen.toastFails === 'deny') return { deny: 'test' }
    return { value: undefined }
  })
  on('ui.notify', (_, e) => {
    seen.notified.push(e.text)
    if (seen.notify === 'throw') throw new Error('notify: test')
    if (seen.notify === 'reject') return { deny: 'test' }
    if (seen.notify === 'held') return new Promise<{ value: UiNotifyResult }>(resolve => { seen.held.push(value => resolve({ value })) })
    if (seen.notify === 'unsent') return { value: { isSent: false, reason: 'disabled' } }
    return { value: { isSent: true, channel: seen.notify === 'bell' ? 'terminal_bell' : 'kitty' } }
  })
  on('ui.open', (_, e) => {
    seen.opened++
    seen.panes.push({ id: e.id, title: e.title, focus: e.focus })
    if (seen.refused.includes(e.id)) return { deny: 'test' }
    if (!seen.up.includes(e.id)) seen.up.push(e.id)
    seen.unplaced = seen.unplaced.filter(id => id !== e.id)
    if (seen.paneAnswer === 'unplaced') seen.unplaced.push(e.id)
    if (seen.paneAnswer === 'held') return new Promise<{ value: { isPlaced: true } }>(resolve => { heldOpens.push(() => resolve({ value: { isPlaced: true } })) })
    return { value: seen.paneAnswer === 'unplaced' ? { isPlaced: false as const, reason: 'below 144 columns' } : { isPlaced: true as const } }
  })
  on('ui.close', (_, e) => {
    seen.closes.push({ id: e.id, origin: e.origin.kind })
    if (seen.refused.includes(e.id)) return { deny: 'test' }
    const apply = () => {
      seen.up = seen.up.filter(id => id !== e.id)
      seen.unplaced = seen.unplaced.filter(id => id !== e.id)
      return { value: undefined }
    }
    if (seen.closesHeld) return new Promise<ReturnType<typeof apply>>(resolve => { heldCloses.push(() => resolve(apply())) })
    return apply()
  })
  on('ui.panes', () => {
    const listed = () => ({ value: seen.up.map(id => ({ id, title: id, isShown: true, isFocused: false, isPlaced: !seen.unplaced.includes(id) })) })
    if (seen.panesHeld && seen.panesAtCall) {
      const answer = listed()
      return new Promise<ReturnType<typeof listed>>(resolve => { heldPanes.push(() => resolve(answer)) })
    }
    if (seen.panesHeld) return new Promise<ReturnType<typeof listed>>(resolve => { heldPanes.push(() => resolve(listed())) })
    return listed()
  })
  on('ui.focus', () => { seen.focusCalls++; return {} })
  on('command.register', () => ({ value: { command: 'quorum-dashboard' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('ui.copy', (_, e) => {
    seen.copied.push(e.text)
    if (seen.copyFails === 'throw') throw new Error('copy: test')
    if (seen.copyFails === 'deny') return { deny: 'test' }
    return { value: { isCopied: true as const } }
  })
  on('prompt.read', () => ({ value: { text: seen.draft, cursor: seen.draft.length } }))
  on('prompt.fill', (_, e) => { seen.filled.push(e.text); return { isFilled: true, origin: e.origin } })
  return seen
}

// How often the Quorum pane was opened: each open of the set opens it once.
const quorumOpens = (seen: { panes: { id: string }[] }) => seen.panes.filter(p => p.id === 'quorum-dashboard').length
// The set's pane ids in its order, the tab row's.
const SET_IDS = ['quorum-dashboard', 'quorum-plan', 'quorum-agents', 'quorum-files']

const repo = (status: string) => ({
  '.git/HEAD': 'ref: refs/heads/feat/export-csv\n',
  '.tasks/export-csv/state.md': state(status),
  '.tasks/export-csv/rd.md': RD,
  '.tasks/export-csv/eval.md': EVAL,
  '.tasks/export-csv/review/round-1/candidates.md': CANDIDATES,
  '.tasks/export-csv/review/round-1/survivors.md': SURVIVORS,
  '.tasks/export-csv/review/round-2/candidates.md': SURVIVORS,
})

// The engine hands a hook the path as its platform spells it: `/repo/x` on Linux and macOS, `C:\repo\x` on Windows.
test('the test world reads Windows and POSIX paths alike', () => {
  type Hook = (ctx: unknown, e: { path: string; text: string }) => { value: unknown }
  const hooks: Record<string, Hook> = {}
  const on = ((name: string, hook: Hook) => { hooks[name] = hook }) as unknown as On
  const files: Record<string, string> = { '.tasks/.active': 'export-csv\n', '/repo/.claude/worktrees/a/.git': 'gitdir: /repo/.git/worktrees/a\n' }
  const seen = world(on, files, '/repo', { '.tasks/.active': 7 })
  const call = (name: string, path: string, text = '') => hooks[name]!(undefined, { path, text }).value
  for (const path of ['/repo/.tasks/.active', 'C:\\repo\\.tasks\\.active', 'c:\\repo\\.tasks\\.active', 'C:/repo/.tasks/.active']) {
    expect(call('fs.read', path)).toBe('export-csv\n')
    expect(call('fs.exists', path)).toBe(true)
    expect(call('fs.stat', path)).toMatchObject({ kind: 'file', mtimeMs: 7 })
    expect(call('fs.list', path.slice(0, -'/.active'.length))).toMatchObject([{ name: '.active', kind: 'file', mtimeMs: 7 }])
  }
  expect(call('fs.read', 'C:\\repo\\.claude\\worktrees\\a\\.git')).toBe('gitdir: /repo/.git/worktrees/a\n')
  expect(call('fs.exists', 'C:\\repo\\.tasks\\missing')).toBe(false)
  expect(() => call('fs.read', 'C:\\repo\\.tasks\\missing')).toThrow('ENOENT')
  // What it records is the POSIX form, whichever form it was asked in.
  expect(new Set(seen.reads)).toEqual(new Set(['/repo/.tasks/.active', '/repo/.tasks', '/repo/.claude/worktrees/a/.git', '/repo/.tasks/missing']))
  call('fs.write', 'C:\\repo\\.tasks\\export-csv\\files.tsv', 'M\tapp/report.py\n')
  expect(seen.writes).toEqual(['/repo/.tasks/export-csv/files.tsv'])
  expect(call('fs.read', '/repo/.tasks/export-csv/files.tsv')).toBe('M\tapp/report.py\n')
})

describe('task helpers', () => {
  test('reads block and inline lists, quotes and nulls like quorum-state', () => {
    const fm = parseFrontmatter(state('IN_REVIEW', 'escalated_from: "BUILDING" # was\n'))
    expect(fm.round_shas).toEqual(['abc123', 'def456'])
    expect(fm.pending_findings).toEqual(['app/report.py:42'])
    expect(fm.escalated_from).toBe('BUILDING')
    expect(fm.signoff).toBe('null')
    expect(parseFrontmatter('no frontmatter')).toEqual({})
  })

  test('places statuses on the rail', () => {
    expect(stageOf('IN_REVIEW', undefined)).toBe(3)
    expect(stageOf('HALTED', 3)).toBe(3)
    expect(stageOf('ESCALATED', 2)).toBe(2)
    const rail = stages('CONVERGED', 'LOW', 4)
    expect(rail.map(s => s.state)).toEqual(['done', 'done', 'done', 'done', 'skipped', 'todo'])
    expect(stages('HALTED', 'HIGH', 3)[3]?.state).toBe('stuck')
    expect(stages('READY', 'HIGH', 5)[5]?.state).toBe('waiting')
    // The fast path skips the plan round, and LOW skips the blind test.
    expect(stages('IN_REVIEW', 'LOW', 3, true).map(s => s.state)).toEqual(['done', 'skipped', 'done', 'active', 'skipped', 'todo'])
    expect(stages('IN_REVIEW', 'LOW', 3)[1]?.state).toBe('done')
  })

  test('merged: isFinished is true', () => {
    expect(isFinished('MERGED')).toBe(true)
    expect(isFinished('IN_REVIEW')).toBe(false)
  })

  test('merged: stageOf is the PR stage and stages are all done', () => {
    expect(stageOf('MERGED', undefined)).toBe(5)
    expect(stageOf('MERGED', 2)).toBe(5)
    expect(stages('MERGED', 'HIGH', 5).map(s => s.state)).toEqual(['done', 'done', 'done', 'done', 'done', 'done'])
    // LOW still skips the blind test, and the fast path the plan.
    expect(stages('MERGED', 'LOW', 5).map(s => s.state)).toEqual(['done', 'done', 'done', 'done', 'skipped', 'done'])
    const fast = stages('MERGED', 'MEDIUM', 5, true).map(s => s.state)
    expect(fast).toEqual(['done', 'skipped', 'done', 'done', 'done', 'done'])
    expect(nextStep('MERGED', 'HIGH')).toBe('Done. Optionally /quorum:retro or /quorum:codify-lesson')
  })

  test('merged: whoseMove is success', () => {
    expect(whoseMove('MERGED')).toBe('success')
    expect(whoseMove('READY')).toBe('warning')
  })

  test('next steps, findings and branch slugs', () => {
    expect(nextStep('IN_REVIEW', 'MEDIUM')).toBe('/quorum:review-loop')
    expect(nextStep('CONVERGED', 'LOW')).toBe('LOW tasks already have their summary')
    expect(countFindings(CANDIDATES)).toEqual({ important: 2, nit: 2, preExisting: 0 })
    expect(slugFromHead('ref: refs/heads/fix/a.b-c\n')).toBe('a.b-c')
    expect(slugFromHead('ref: refs/heads/main')).toBe('')
  })

  test('an escaped pipe in a table cell is a | in that cell, not a new column', () => {
    expect(evalRows('## Task checks\n| # | Requirement | Command |\n|---|---|---|\n| 1 | a \\| b | `x \\| y` |\n')).toEqual([{ id: '1', label: 'a | b' }])
  })

  test('reads requirements, eval rows, and the prover table, and joins them', () => {
    expect(countRequirements(RD)).toBe(3)
    expect(evalRows(EVAL).map(r => r.id)).toEqual(['1', '2', '3'])
    const proof = parseProof(PROOF, 'proof-build.md')
    expect(proof.rev).toBe('1a2b3c4')
    expect(proof.result).toBe('1 FAIL')
    const checks = joinChecks(evalRows(EVAL), proof)
    expect(checks.map(c => `${c.id}:${c.result}`)).toEqual(['fast:PASS', '1:PASS', '2:FAIL', '3:PASS', '2b:PASS'])
    expect(joinChecks(evalRows(EVAL), null).every(c => c.result === null)).toBe(true)
  })

  test('reads what the task is from rd.md, and each requirement\'s checks', () => {
    const spec = parseSpec(RD)
    expect(spec?.title).toBe('Export customers as CSV (CARE-42)')
    expect(spec?.goal).toBe('Users can run export to get every customer as a CSV file.')
    expect(spec?.isUi).toBe(false)
    expect(spec?.requirements).toEqual([
      { n: '1', title: 'export writes a CSV of every customer.' },
      { n: '2', title: 'Commas are quoted' },
      { n: '3', title: 'Docs: add export to README.md.' },
    ])
    expect(spec?.nonGoals).toEqual(['No Excel output.'])
    expect(parseSpec('')).toBeNull()
    expect(parseSpec('1. **Fast checks pass:** run them.\n')?.requirements).toEqual([])
    expect(parseSpec('## Requirements\n1. **Fast checks pass:** run them.\n')?.requirements[0]?.title).toBe('Fast checks pass')

    const checks = joinChecks([{ id: '4, 5', label: '' }, { id: '6', label: '' }, { id: '6b', label: '' }], {
      file: 'proof-final.md', rev: '', result: '', rows: [{ id: '4, 5', check: '', result: 'PASS' }, { id: '6', check: '', result: 'PASS' }, { id: '6b', check: '', result: 'FAIL' }], verdicts: [],
    })
    expect(requirementState('5', checks)).toEqual({ checks: 1, state: 'pass' })
    expect(requirementState('6', checks)).toEqual({ checks: 2, state: 'fail' })
    expect(requirementState('16', checks)).toEqual({ checks: 0, state: 'none' })
    expect(requirementState('4', joinChecks([{ id: '4', label: '' }], null))).toEqual({ checks: 1, state: 'open' })
    // A final proof's verdict wins over the checks: a passing check doesn't make a PARTIAL requirement met.
    const verdicts = parseProof('Proof: x at 1a2b3c4\n\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n| 5 | **PARTIAL** | no quoting |\n| R6 | MET | `a.py:3` |\n| 7 | maybe | ? |\n', 'proof-final.md').verdicts
    expect(verdicts).toEqual([{ n: '5', verdict: 'PARTIAL', evidence: 'no quoting' }, { n: '6', verdict: 'MET', evidence: 'a.py:3' }])
    expect(requirementState('5', checks, verdicts).state).toBe('fail')
    expect(requirementState('6', checks, verdicts).state).toBe('pass')
    expect(requirementState('16', checks, verdicts).state).toBe('none')
  })

  test('reads the branch\'s PR from gh, and says what it means', () => {
    const open = parsePr('x', '[{"number":33807,"state":"OPEN","isDraft":false,"url":"https://github.com/o/r/pull/33807"}]', 5)
    expect(open).toEqual({ slug: 'x', number: 33807, state: 'OPEN', isDraft: false, url: 'https://github.com/o/r/pull/33807', checkedAt: 5 })
    expect(parsePr('x', '[]', 5).state).toBe('NONE')
    expect(parsePr('x', 'not json', 5).state).toBe('UNKNOWN')
    expect(parsePr('x', '{"number":7,"state":"MERGED","isDraft":false,"url":"u"}', 5).state).toBe('MERGED')
    expect(prFromUrl('x', 'https://github.com/o/r/pull/42')).toEqual({ slug: 'x', number: 42, state: 'UNKNOWN', isDraft: false, url: 'https://github.com/o/r/pull/42', checkedAt: 0 })
    expect(prFromUrl('x', '')).toBeNull()
    expect(prDetail(prFromUrl('x', 'https://github.com/o/r/pull/42'), true)).toBe('PR #42')
    expect(prDetail(open, true)).toBe('PR #33807 open')
    expect(prDetail({ ...open, state: 'MERGED' }, true)).toBe('PR #33807 merged')
    expect(prDetail(parsePr('x', '[]', 5), true)).toBe('pr.md drafted, PR not opened yet')
    expect(prDetail(parsePr('x', 'not json', 5), true)).toBe('pr.md drafted')
    expect(prNext(open, true, 'fallback')).toBe('Get PR #33807 reviewed and merged')
    expect(prNext(null, false, 'fallback')).toBe('fallback')
    expect(isReportedPass('All eval checks pass on 673fa13 (fast checks 117/117).')).toBe(true)
    expect(isReportedPass('All checks pass except 7b, which fails.')).toBe(false)
    expect(isReportedPass('Ran the checks.')).toBe(false)
  })

  test('reads HEAD from packed-refs and tells a stale proof', () => {
    const sha = 'a'.repeat(40)
    expect(packedRef(`# pack-refs with: peeled\n${sha} refs/heads/feat/x\n`, 'refs/heads/feat/x')).toBe(sha)
    expect(packedRef(`${sha} refs/heads/main\n`, 'refs/heads/feat/x')).toBe('')
    expect(isStaleProof('1a2b3c4', '1a2b3c4' + 'f'.repeat(33))).toBe(false)
    expect(isStaleProof('1a2b3c4', '9'.repeat(40))).toBe(true)
    expect(isStaleProof('1a2b3c4', '')).toBe(false)
  })

  test('reads a blind run and names reviewers by persona', () => {
    expect(parseBlind(1, { blind: BLIND, triage: TRIAGE })).toEqual({
      run: 1, result: 'NOT REACHED', blockers: 1, friction: 2, a11y: null, security: null, caused: 1, low: 0,
    })
    expect(roleOf('code-reviewer', 'Persona: Architecture, Security & Drift Hunter. Task: x')).toBe('architecture')
    expect(roleOf('code-reviewer', 'Mode: plan. Persona: Test Adequacy Hunter, plan mode. Task: x')).toBe('tests')
    expect(roleOf('spec-reviewer', 'Persona: Spec Improver. Task: x')).toBe('improver')
    expect(roleOf('verifier-voter', 'Task: x')).toBe('voter')
    expect(roleOf('builder', 'Task: x')).toBe('builder')
  })

  test('parseBlind counts CAUSED and CAUSED-LOW apart', () => {
    const counts = (triage?: string) => {
      const b = parseBlind(2, { triage })
      return { caused: b.caused, low: b.low }
    }
    expect(counts(TRIAGE_LOW)).toEqual({ caused: 1, low: 2 })
    expect(counts(LOW_ONLY)).toEqual({ caused: 0, low: 2 })
    expect(counts(NONE_BOTH)).toEqual({ caused: 0, low: 0 })
    // A triage from before CAUSED-LOW: no section, so 0; no triage report, so null.
    expect(counts(TRIAGE)).toEqual({ caused: 1, low: 0 })
    expect(counts(undefined)).toEqual({ caused: null, low: null })
    // CAUSED-LOW never blocks: a reached run with only low items is clean.
    const reached = { run: 2, result: 'REACHED', blockers: 0, friction: 2, a11y: null, security: null, caused: 0, low: 2 }
    expect(blindSummary(reached).isClean).toBe(true)
  })

  test('a round expects the reviewers its tier gets, plus any conditional one that replied', () => {
    expect(roundReviewers('review', 'LOW', {}).map(r => r.role)).toEqual(['logic'])
    expect(roundReviewers('review', 'MEDIUM', { 'a11y.md': 'Summary: 0 issues found. Ready to land.' }).map(r => r.role))
      .toEqual(['logic', 'architecture', 'a11y'])
    // Diff mode drops the pattern auditor and gets the docs auditor only on a docs-path change, so both are conditional.
    expect(roundReviewers('review', 'MEDIUM', { 'docs.md': 'Summary: 0 issues found. Ready to land.' }).map(r => r.role))
      .toEqual(['logic', 'architecture', 'docs'])
    expect(roundReviewers('plan', 'HIGH', {}).map(r => r.role)).toEqual(['logic', 'architecture', 'patterns', 'docs', 'security'])
    expect(roundReviewers('review', 'LOW', { 'logic.md': SURVIVORS })[0]?.findings).toEqual({ important: 1, nit: 1, preExisting: 0 })
    // A standalone review's HIGH tier always gets the security reviewer, as a plan's does; a task's review loop doesn't.
    expect(roundReviewers('standalone', 'HIGH', {}).map(r => r.role)).toEqual(['logic', 'architecture', 'security'])
    expect(roundReviewers('review', 'HIGH', {}).map(r => r.role)).toEqual(['logic', 'architecture'])
  })

  test('reads a standalone review\'s folder, run, and range', () => {
    expect(isReviewId('review-pr-12')).toBe(true)
    expect(isReviewId('review-feat-csv-export')).toBe(true)
    expect(isReviewId('export-csv')).toBe(false)
    expect(isReviewId('review-')).toBe(false)
    expect(latestRun([])).toBe(0)
    expect(latestRun(['run-1', 'run-10', 'run-2', 'intent.md', 'run-x'])).toBe(10)
    expect(shortRange(`${'1a2b3c4'.padEnd(40, '0')}..${'5d6e7f8'.padEnd(40, 'a')}`)).toBe('1a2b3c4..5d6e7f8')
    expect(shortRange('main..HEAD')).toBe('main..HEAD')
  })

  test('the live review is this session\'s running one; times read as how long ago', () => {
    const r = (id: string, status: string, isOurs: boolean) => ({ id, status, isOurs })
    expect(liveReview([r('a', 'REVIEWED', true), r('b', 'REVIEWING', false), r('c', 'FIXING', true)])?.id).toBe('c')
    expect(liveReview([r('a', 'INTERRUPTED', true), r('b', 'REVIEWING', false)])).toBeNull()
    expect(ago(60_000, 30_000)).toBe('just now')
    expect(ago(5 * 60_000, 0)).toBe('5m ago')
    expect(ago(3 * 3_600_000, 0)).toBe('3h ago')
    expect(ago(3 * 86_400_000, 0)).toBe('3d ago')
  })

  test('reads files.tsv strictly: a bad header or a short row is no list', () => {
    const head = `# quorum-files 1 head=${'a'.repeat(40)} base=${'b'.repeat(40)} since=def456 recorded=1763300000`
    const good = `${head}\nM\t86\t3\tsrc/a.ts\t-\t1,3\t1\nA\t-\t-\tsrc/b.ts\t-\t3\t0\nR\tbin\tbin\tdocs/café notes.md\told.md\t-\t-\n`
    expect(parseFileList(good)).toEqual({
      head: 'a'.repeat(40), base: 'b'.repeat(40), since: 'def456', recorded: 1763300000, files: [
        { letter: 'M', added: 86, removed: 3, path: 'src/a.ts', oldPath: '', steps: [1, 3], fix: true },
        { letter: 'A', added: null, removed: null, path: 'src/b.ts', oldPath: '', steps: [3], fix: false },
        { letter: 'R', added: 'bin', removed: 'bin', path: 'docs/café notes.md', oldPath: 'old.md', steps: [], fix: null },
      ],
    })
    // Before the build, and with no rows: `-` reads as ''.
    expect(parseFileList(`# quorum-files 1 head=${'a'.repeat(40)} base=- since=- recorded=1\n`)).toEqual({ head: 'a'.repeat(40), base: '', since: '', recorded: 1, files: [] })
    // A bad header, or any bad row, is no list.
    for (const bad of [
      '',
      good.replace('# quorum-files 1 ', '# quorum-files 2 '),
      good.replace(` recorded=1763300000`, ''),
      good.replace(`head=${'a'.repeat(40)}`, 'head=abc1234'),
      good.replace('since=def456', 'since=xyz'),
      `${head}\nM\t86\tsrc/a.ts\n`,
      `${head}\nM\t86\t3\tsrc/a.ts\t-\t1\t1\textra\n`,
      `${head}\nX\t86\t3\tsrc/a.ts\t-\t1\t1\n`,
      `${head}\nM\t8x\t3\tsrc/a.ts\t-\t1\t1\n`,
      `${head}\nM\t86\t3\t\t-\t1\t1\n`,
      `${head}\nM\t86\t3\tsrc/a.ts\t-\t1,,3\t1\n`,
      `${head}\nM\t86\t3\tsrc/a.ts\t-\t1\t2\n`,
    ]) expect(parseFileList(bad)).toBeNull()
  })
})

// The stage rail from the status and the task folder's markers (railOf). `marks` starts with every marker absent.
const noMarks: RailMarks = {
  hasPlan: false, planSteps: 0, planRounds: 0, round: 0, built: [], buildProof: 'none', hasSimplify: false, hasBlindMarker: false,
  isEarlyBlind: false, hasBaseSha: false, hasPendingReview: false, isPrDone: false, isFinalFailing: false,
}
const railAt = (status: string, risk = 'HIGH', marks: Partial<RailMarks> = {}, facts: Partial<RailFacts> = {}) => {
  const stage = stageFor(parseFrontmatter(`---\nstatus: ${status}\nround: ${marks.round ?? 0}\n---\n`))
  return railOf({ status, risk, stage, isFast: false, maxRounds: 3, prDetail: '', isAgentRunning: false, marks: { ...noMarks, ...marks }, ...facts })
}
const railText = (r: ReturnType<typeof railOf>) => r.stages.map(s => GLYPH[s.state][0]).join('')
const CURRENT_MARKS = ['active', 'next', 'waiting', 'stuck']
const railCurrent = (r: ReturnType<typeof railOf>) => r.stages.find(s => CURRENT_MARKS.includes(s.state))
const proofText = (rev: string, results: string[], verdicts: string[] = []) => [
  `Proof: t at ${rev}`, 'Result: done', '', '| # | Check | Result | Evidence |', '|---|---|---|---|',
  ...results.map((r, i) => `| ${i + 1} | check ${i + 1} | ${r} | out |`),
  ...(verdicts.length ? ['', '## Requirements', '| Req | Verdict | Evidence |', '|---|---|---|', ...verdicts.map((v, i) => `| R${i + 1} | ${v} | e |`)] : []),
].join('\n')
const railFilesOf = (f: Partial<Parameters<typeof railMarks>[1]> = {}) => ({ plan: '', hasSimplify: false, hasBlindMarker: false, hasPendingReview: false, isPrDrafted: false, ...f })

test('SPECCING sits on Spec and a mockup sign-off on Plan', () => {
  const speccing = railAt('SPECCING')
  expect(railText(speccing)).toBe('●○○○○○')
  expect(speccing.label).toBe('Spec')
  // The sign-off comes after the spec has finished: Spec ✓, Plan current, though STAGE_OF keeps it at 0.
  const signoff = railAt('DRAFT-AWAITING-VISUAL-SIGNOFF')
  expect(railText(signoff)).toBe('✓◎○○○○')
  expect(signoff.label).toBe('Plan')
  expect(railText(railAt('DRAFT-AWAITING-VISUAL-SIGNOFF', 'HIGH', { hasPlan: true }))).toBe('✓●○○○○')
  // An older PLANNING task draws the spec finished, with or without plan.md.
  expect(railText(railAt('PLANNING'))).toBe('✓◎○○○○')
  expect(railText(railAt('PLANNING', 'HIGH', { hasPlan: true }))).toBe('✓●○○○○')
  expect(whoseMove('SPECCING')).toBe('claude')
  expect(nextStep('SPECCING', 'HIGH')).toBe('The spec is being written; spec-and-eval <slug> resumes it if it stopped')
  expect(nextStep('SPECCING', 'HIGH')).not.toContain('/quorum:')
})

test('a stage counts finished only by its marker', () => {
  const building = (m: Partial<RailMarks>) => railAt('BUILDING', 'HIGH', { hasBaseSha: true, ...m })
  const none = building({})
  expect(railText(none)).toBe('✓✓●○○○')
  expect(none.label).toBe('Build')
  const failing = building({ buildProof: 'fail' })
  expect(railText(failing)).toBe('✓✓✗○○○')
  expect(failing.label).toBe('Build · checks failing')
  expect(failing.isFailing).toBe(true)
  // A sliced plan isn't built until built_steps holds every step, whatever the proof says.
  const short = building({ buildProof: 'pass', planSteps: 5, built: [1, 2, 3] })
  expect(railText(short)).toBe('✓✓●○○○')
  expect(short.label).toBe('Build 3/5')
  const built = building({ buildProof: 'pass', planSteps: 5, built: [1, 2, 3, 4, 5] })
  expect(railText(built)).toBe('✓✓◎○○○')
  expect(built.label).toBe('Build · simplify next')
  expect(railText(building({ buildProof: 'pass', planSteps: 5, built: [1, 2, 3, 4, 5], hasSimplify: true }))).toBe('✓✓✓◎○○')
  // A proof of SKIPPED rows alone doesn't finish Build.
  expect(railText(building({ buildProof: 'open', hasSimplify: true }))).toBe('✓✓●○○○')
  // A status past BUILDING is never railText back on Build for a missing proof.
  const review = railAt('IN_REVIEW', 'HIGH', { round: 1 })
  expect(review.stages[2]?.state).toBe('done')
  expect(railCurrent(review)?.name).toBe('Review')

  expect(railMarks({}, railFilesOf({ proofBuild: proofText('abc1234', ['PASS', 'SKIPPED']) }), '').buildProof).toBe('pass')
  expect(railMarks({}, railFilesOf({ proofBuild: proofText('abc1234', ['SKIPPED', 'SKIPPED']) }), '').buildProof).toBe('open')
  expect(railMarks({}, railFilesOf({ proofBuild: proofText('abc1234', ['PASS', 'FAIL', 'SKIPPED']) }), '').buildProof).toBe('fail')
  expect(railMarks({}, railFilesOf({ proofBuild: proofText('abc1234', []) }), '').buildProof).toBe('open')
  expect(railMarks({}, railFilesOf(), '').buildProof).toBe('none')
  const fm = parseFrontmatter('---\nstatus: BUILDING\nbase_sha: null\nbuilt_steps: [1, 2]\nplan_rounds: 2\nround: 1\nearly_blind: blocked\n---\n')
  const m = railMarks(fm, railFilesOf({ plan: '## Steps\n1. **a**\n2. **b**\n' }), '')
  expect(m).toMatchObject({ hasPlan: true, planSteps: 2, planRounds: 2, round: 1, built: [1, 2], hasBaseSha: false, isEarlyBlind: true })
  expect(railMarks(parseFrontmatter('---\nbase_sha: abc\n---\n'), railFilesOf({ plan: '  \n' }), '')).toMatchObject({ hasPlan: false, hasBaseSha: true, isEarlyBlind: false })
  // An empty pr.md (isPrDrafted false) doesn't finish PR, so READY waits on its Next.
  const empty = railMarks({}, railFilesOf({ isPrDrafted: false }), '')
  expect(empty.isPrDone).toBe(false)
  expect(railText(railAt('READY', 'HIGH', empty))).toBe('✓✓✓✓✓◎')
  expect(railText(railAt('READY', 'HIGH', railMarks({}, railFilesOf({ isPrDrafted: true }), '')))).toBe('✓✓✓✓✓◆')
  // proof-final.md fails only at HEAD: a FAIL row or a verdict other than MET.
  const head = 'abc1234def5678abc1234def5678abc1234def56'
  expect(railMarks({}, railFilesOf({ proofFinal: proofText('abc1234', ['PASS', 'FAIL']) }), head).isFinalFailing).toBe(true)
  expect(railMarks({}, railFilesOf({ proofFinal: proofText('abc1234', ['PASS'], ['MET', 'MISSING']) }), head).isFinalFailing).toBe(true)
  expect(railMarks({}, railFilesOf({ proofFinal: proofText('abc1234', ['PASS'], ['MET']) }), head).isFinalFailing).toBe(false)
  expect(railMarks({}, railFilesOf({ proofFinal: proofText('0001234', ['FAIL']) }), head).isFinalFailing).toBe(false)
  expect(railMarks({}, railFilesOf({ proofFinal: proofText('abc1234', ['FAIL']) }), '').isFinalFailing).toBe(false)
  const blind = railAt('CONVERGED', 'HIGH', { isFinalFailing: true }, { isAgentRunning: true })
  expect(railText(blind)).toBe('✓✓✓✓✗○')
  expect([blind.label, blind.isFailing]).toEqual(['Blind test · checks failing', true])
  const low = railAt('CONVERGED', 'LOW', { isFinalFailing: true, round: 1 })
  expect(railText(low)).toBe('✓✓✓✗–○')
  expect(low.label).toBe('Review · checks failing')
  // HALTED keeps stageFor's stage and today's label, and isn't a failing proof.
  const halted = railAt('HALTED', 'HIGH', { round: 2, buildProof: 'fail' })
  expect(railText(halted)).toBe('✓✓✓✗○○')
  expect([halted.label, halted.isFailing]).toEqual(['Review 2/3', false])
})

test('a started task has exactly one current mark', () => {
  const STATUSES = ['SPECCING', 'DRAFT-AWAITING-VISUAL-SIGNOFF', 'PLANNING', 'BUILDING', 'IN_REVIEW', 'CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN', 'HALTED', 'ESCALATED']
  const allOn: RailMarks = {
    hasPlan: true, planSteps: 5, planRounds: 1, round: 2, built: [1, 2, 3, 4, 5], buildProof: 'pass', hasSimplify: true, hasBlindMarker: true,
    isEarlyBlind: true, hasBaseSha: true, hasPendingReview: true, isPrDone: true, isFinalFailing: true,
  }
  // Each marker present and absent, against both all-absent and all-present, and each build proof.
  const flip = (base: RailMarks, key: keyof RailMarks): RailMarks => {
    const v = base[key]
    return { ...base, [key]: typeof v === 'boolean' ? !v : Array.isArray(v) ? (v.length ? [] : [1, 2, 3, 4, 5]) : typeof v === 'number' ? (v ? 0 : 5) : v }
  }
  const variants: RailMarks[] = []
  for (const base of [noMarks, allOn]) {
    variants.push(base)
    for (const key of Object.keys(base) as (keyof RailMarks)[]) variants.push(flip(base, key))
    for (const buildProof of ['none', 'pass', 'fail', 'open'] as const) variants.push({ ...base, buildProof })
  }
  for (const status of STATUSES) {
    for (const risk of ['LOW', 'MEDIUM', 'HIGH']) {
      for (const isFast of [false, true]) {
        for (const marks of variants) {
          for (const isAgentRunning of [false, true]) {
            const r = railAt(status, risk, marks, { isFast, isAgentRunning })
            const n = r.stages.filter(s => CURRENT_MARKS.includes(s.state)).length
            if (n !== 1) throw new Error(`${status} ${risk} fast=${isFast} agent=${isAgentRunning} ${JSON.stringify(marks)}: ${railText(r)}`)
          }
        }
      }
    }
  }
  expect(railAt('MERGED').stages.filter(s => CURRENT_MARKS.includes(s.state))).toEqual([])
  expect(railAt('MERGED').label).toBe('')
  expect(GLYPH.next).toEqual(['◎', 'claude'])
  // A skipped stage stays – before the current one, and the current stage takes its mark even where it'd be skipped.
  expect(railText(railAt('BUILDING', 'LOW', { hasBaseSha: true }, { isFast: true }))).toBe('✓–●○–○')
  expect(railText(railAt('READY', 'LOW'))).toBe('✓✓✓✓–◎')
  expect(railText(railAt('PLANNING', 'LOW', {}, { isFast: true }))).toBe('✓◎○○–○')
})

test('the early blind test is the start of Review', () => {
  const simplified = { hasBaseSha: true, buildProof: 'pass' as const, hasSimplify: true }
  const medium = (m: Partial<RailMarks> = {}, facts: Partial<RailFacts> = {}) => railAt('BUILDING', 'MEDIUM', { ...simplified, ...m }, facts)
  expect(railText(medium())).toBe('✓✓✓◎○○')
  expect(medium().label).toBe('Review next')
  for (const r of [medium({ hasBlindMarker: true }), medium({ isEarlyBlind: true }), medium({}, { isAgentRunning: true })]) {
    expect(railText(r)).toBe('✓✓✓●○○')
    expect(r.label).toBe('Review · early blind')
  }
  // LOW has no early blind test.
  const low = railAt('BUILDING', 'LOW', { ...simplified, hasBlindMarker: true })
  expect(railText(low)).toBe('✓✓✓◎–○')
  expect(low.label).toBe('Review next')
  const lowRunning = railAt('BUILDING', 'LOW', simplified, { isAgentRunning: true })
  expect(railText(lowRunning)).toBe('✓✓✓●–○')
  expect(lowRunning.label).toBe('Review')
  // After the early blind test, round 1 starts with no findings pending.
  const blocked = railAt('IN_REVIEW', 'MEDIUM', { ...simplified, isEarlyBlind: true })
  expect(railText(blocked)).toBe('✓✓✓◎○○')
  expect(blocked.label).toBe('Review next')
  const pending = railAt('IN_REVIEW', 'MEDIUM', { ...simplified, isEarlyBlind: true, hasPendingReview: true })
  expect(railText(pending)).toBe('✓✓✓●○○')
  const round1 = railAt('IN_REVIEW', 'MEDIUM', { ...simplified, isEarlyBlind: true, round: 1 })
  expect(railText(round1)).toBe('✓✓✓●○○')
  expect(round1.label).toBe('Review 1/3')
})

// The badge from the status, the markers, the running agent and the skill record (badge.badgeFor). `marks` starts
// with every marker absent; the rail is railAt's, with an agent running when `agentType` is set.
type BadgeAt = { risk?: string; isFast?: boolean; blindRuns?: number; marks?: Partial<RailMarks>; facts?: Partial<RailFacts>; agentType?: string | null; record?: 'live' | 'paused' | null }
const badgeAt = (status: string, o: BadgeAt = {}) => {
  const risk = o.risk ?? 'HIGH'
  const isFast = o.isFast ?? false
  const marks = { ...noMarks, ...o.marks }
  const agentType = o.agentType ?? null
  const rail = railAt(status, risk, marks, { isFast, isAgentRunning: agentType !== null, ...o.facts })
  return badge.badgeFor({ slug: 'demo', status, risk, isFast, blindRuns: o.blindRuns ?? 0, marks, rail, agentType, record: o.record ?? null })
}
const marksOf = (fm: string, files: Partial<Parameters<typeof railMarks>[1]> = {}) => railMarks(parseFrontmatter(`---\n${fm}\n---\n`), railFilesOf(files), '')
const allPass = proofText('abc1234', ['PASS', 'PASS'])

test('the stage comes from the status and the markers, not the skill name', () => {
  // Under a live record of quorum:run, the same for every stage: only the status and the markers pick the stage.
  const live = (status: string, o: BadgeAt = {}) => badgeAt(status, { record: 'live', ...o })
  const built = marksOf('status: BUILDING\nbase_sha: abc', { proofBuild: allPass })
  const simplified = marksOf('status: BUILDING\nbase_sha: abc', { proofBuild: allPass, hasSimplify: true })
  const rows: [string, ReturnType<typeof badge.badgeFor>, string, string][] = [
    ['BUILDING, all-PASS proof, no simplify.md', live('BUILDING', { risk: 'MEDIUM', marks: built }), 'simplifying', 'simplify'],
    ['BUILDING, simplify.md, MEDIUM', live('BUILDING', { risk: 'MEDIUM', marks: simplified }), 'early blind test', 'early blind'],
    ['IN_REVIEW round 2', live('IN_REVIEW', { marks: marksOf('status: IN_REVIEW\nround: 2') }), 'reviewing · round 2', 'review r2'],
    ['BLIND-TEST, blind_runs 1', live('BLIND-TEST', { blindRuns: 1 }), 'blind test 1', 'blind 1'],
    ['a prover after CONVERGED', live('CONVERGED', { agentType: 'prover' }), 'final proof', 'proof'],
    // A LOW task has no early blind test, so its Review at BUILDING is the review loop.
    ['BUILDING, simplify.md, LOW', live('BUILDING', { risk: 'LOW', marks: simplified }), 'reviewing', 'review'],
  ]
  for (const [name, b, long, short] of rows) {
    expect([name, b.long, b.short]).toEqual([name, long, short])
    expect([name, b.tone, b.color, b.command]).toEqual([name, 'running', 'claude', null])
  }
})

test('the badge reads your move, ready and stuck words', () => {
  const plan = { hasPlan: true, planSteps: 3 }
  const built = { hasBaseSha: true, buildProof: 'pass' as const }
  const dash = (text: string) => ({ source: 'dashboard', text })
  // One row per fixture: name, badge, long, short, colour, command.
  const rows: [string, ReturnType<typeof badge.badgeFor>, string, string, string, { source: string; text: string } | null][] = [
    ['planning', badgeAt('PLANNING', { record: 'live', marks: plan }), 'planning', 'plan', 'claude', null],
    ['a sliced build', badgeAt('BUILDING', { agentType: 'builder', marks: { hasBaseSha: true, planSteps: 4, built: [1] } }), 'building 2/4', 'build 2/4', 'claude', null],
    // PLANNING with plan steps and a plan round waits on approval, though Plan's mark is active: not `Plan · paused`.
    ['approve the plan', badgeAt('PLANNING', { marks: { ...plan, planRounds: 1 } }), 'approve the plan', 'approve', 'warning', null],
    ['sign off', badgeAt('DRAFT-AWAITING-VISUAL-SIGNOFF'), 'sign off the mockup', 'sign off', 'warning', dash('/quorum:plan')],
    ['a paused record', badgeAt('BUILDING', { record: 'paused', marks: { hasBaseSha: true } }), 'Build · paused', 'paused', 'warning', null],
    // A new session on a task in mid-stage: no record, no agent, the current mark active.
    ['IN_REVIEW, nothing running', badgeAt('IN_REVIEW', { marks: { round: 1 } }), 'Review · paused', 'paused', 'warning', null],
    ['review the PR', badgeAt('READY', { marks: { isPrDone: true } }), 'review the PR', 'your review', 'warning', null],
    ['ready to plan', badgeAt('PLANNING'), 'ready to plan', 'ready', 'warning', dash('/quorum:plan')],
    ['ready to build', badgeAt('BUILDING'), 'ready to build', 'ready', 'warning', dash('/quorum:build')],
    ['ready to simplify', badgeAt('BUILDING', { marks: built }), 'ready to simplify', 'ready', 'warning', dash('/quorum:simplify-diff')],
    ['ready for review', badgeAt('IN_REVIEW', { risk: 'MEDIUM', marks: { isEarlyBlind: true } }), 'ready for review', 'ready', 'warning', dash('/quorum:review-loop')],
    ['ready for blind test', badgeAt('CONVERGED', { marks: { round: 1 } }), 'ready for blind test', 'ready', 'warning', dash('/quorum:blind-test')],
    ['ready to draft PR', badgeAt('READY'), 'ready to draft PR', 'ready', 'warning', dash('/quorum:pr-draft')],
    ['halted in Review', badgeAt('HALTED', { marks: { round: 3 } }), 'halted · Review round 3', 'halted', 'error', { source: 'halted', text: '/quorum:spec-and-eval --redesign demo' }],
    ['halted in Spec', badgeAt('HALTED', { facts: { stage: 0 } }), 'halted · Spec', 'halted', 'error', { source: 'halted', text: '/quorum:spec-and-eval --redesign demo' }],
    ['escalated', badgeAt('ESCALATED', { marks: { round: 1 } }), 'escalated · Review', 'escalated', 'error', null],
    ['checks failing', badgeAt('BUILDING', { marks: { hasBaseSha: true, buildProof: 'fail' } }), 'Build · checks failing', 'failing', 'error', null],
    ['merged', badgeAt('MERGED'), 'merged', 'merged', 'success', dash('/quorum:retro')],
    // A state.md with no status: no status, in the accent colour as before, though the rail places a stage.
    ['no status', badgeAt(''), 'no status', 'no status', 'claude', null],
  ]
  for (const [name, b, long, short, color, command] of rows) {
    expect([name, b.long, b.short, b.color, b.command]).toEqual([name, long, short, color, command])
  }
  // Every long form differs; a short form never repeats across the groups.
  expect(new Set(rows.map(r => r[1].long)).size).toBe(rows.length)
  const groupOf = new Map<string, string>()
  for (const [name, b] of rows) {
    const seen = groupOf.get(b.short)
    if (seen !== undefined && seen !== b.tone) throw new Error(`${name}: short form ${b.short} is in ${seen} and ${b.tone}`)
    groupOf.set(b.short, b.tone)
  }
  expect([...new Set(rows.map(r => r[1].tone))].sort()).toEqual(['merged', 'move', 'ready', 'running', 'stuck'])
  // Review at BUILDING, every step built and simplified, no blind marker: the early blind test comes first on MEDIUM
  // or HIGH, the review loop on LOW.
  const reviewNext = { hasBaseSha: true, buildProof: 'pass' as const, planSteps: 4, built: [1, 2, 3, 4], hasSimplify: true }
  const high = badgeAt('BUILDING', { risk: 'HIGH', marks: reviewNext })
  expect([high.long, high.command]).toEqual(['ready for blind test', dash('/quorum:blind-test')])
  const low = badgeAt('BUILDING', { risk: 'LOW', marks: reviewNext })
  expect([low.long, low.command]).toEqual(['ready for review', dash('/quorum:review-loop')])
})

test('nextCommand accepts only each source\'s allowlist', () => {
  const accepts: [badge.NextSource, string][] = [
    ['file', '/quorum:map demo'],
    ['file', '/quorum:spec-and-eval --from-research demo 2'],
    ['file', '/quorum:map demo-2.x'],
    ['halted', '/quorum:spec-and-eval --redesign demo'],
    ['dashboard', '/quorum:plan'], ['dashboard', '/quorum:build'], ['dashboard', '/quorum:simplify-diff'], ['dashboard', '/quorum:review-loop'],
    ['dashboard', '/quorum:blind-test'], ['dashboard', '/quorum:pr-draft'], ['dashboard', '/quorum:retro'],
    ['run', '/quorum:run'], ['run', '/quorum:run --until build'],
    ...['spec', 'plan', 'review', 'blind', 'pr'].map((s): [badge.NextSource, string] => ['run', `/quorum:run --until ${s}`]),
  ]
  for (const [source, text] of accepts) expect([source, badge.nextCommand(source, text)]).toEqual([source, text])
  // Spaces round the line are trimmed.
  expect(badge.nextCommand('file', '  /quorum:map demo \n')).toBe('/quorum:map demo')
  const refuses: [badge.NextSource, string][] = [
    ['file', '/quorum:map demo --yes'], ['file', '/quorum:run --yes'], ['file', '/quorum:build demo'], ['file', '/quorum:map demo; rm -rf x'],
    ['file', '/quorum:map demo\n/quorum:build'], ['file', '/quorum:map de mo'], ['file', '/quorum:map \'demo\''], ['file', '/quorum:map'],
    ['file', '/quorum:spec-and-eval --from-research demo'], ['file', '/quorum:spec-and-eval --from-research demo x'], ['file', 'Next: /quorum:map demo'],
    ['file', '/quorum:map Demo'], ['file', '/quorum:plan'],
    ['halted', '/quorum:spec-and-eval --redesign'], ['halted', '/quorum:spec-and-eval --redesign demo --yes'], ['halted', '/quorum:spec-and-eval --redesign "demo"'],
    ['halted', '/quorum:spec-and-eval --redesign de mo'], ['halted', '/quorum:spec-and-eval --redesign demo\n/quorum:build'], ['halted', '/quorum:map demo'],
    ['dashboard', '/quorum:plan demo'], ['dashboard', '/quorum:build --yes'], ['dashboard', '/quorum:planx'], ['dashboard', '/quorum:run'],
    ['dashboard', '/quorum:map demo'], ['dashboard', '/quorum:review'], ['dashboard', '/quorum:plan; rm -rf x'], ['dashboard', '/quorum:plan\n/quorum:build'],
    ['run', '/quorum:run --yes'], ['run', '/quorum:run --until build --yes'], ['run', '/quorum:run --until ship'], ['run', '/quorum:map demo'],
    ['run', '/quorum:run\n/quorum:build'], ['run', '/quorum:run; rm -rf x'], ['run', '/quorum:run --until'],
  ]
  for (const [source, text] of refuses) expect([source, text, badge.nextCommand(source, text)]).toEqual([source, text, null])

  // nextOf: hidden while anything runs or a run goes or waits; a stopped run's Next by its reason.
  const ready = badgeAt('BUILDING', { marks: { hasBaseSha: true, buildProof: 'pass' } })
  const paused = badgeAt('BUILDING', { record: 'paused', marks: { hasBaseSha: true } })
  const halted = badgeAt('HALTED', { marks: { round: 3 } })
  const stopped = (reason: RunView['reason']): RunView => ({ state: 'stopped', reason, stop: null, gate: '' })
  expect(badge.nextOf(ready, { view: null, until: '' }, false)).toBe('/quorum:simplify-diff')
  expect(badge.nextOf(ready, { view: null, until: '' }, true)).toBeNull()
  expect(badge.nextOf(paused, { view: null, until: '' }, false)).toBeNull()
  for (const state of ['going', 'waiting'] as const) {
    expect(badge.nextOf(ready, { view: { state, reason: null, stop: null, gate: '' }, until: 'build' }, false)).toBeNull()
  }
  expect(badge.nextOf(ready, { view: stopped('error'), until: 'build' }, false)).toBe('/quorum:run --until build')
  expect(badge.nextOf(ready, { view: stopped('aborted'), until: '' }, false)).toBe('/quorum:run')
  expect(badge.nextOf(paused, { view: stopped('refusal'), until: 'build' }, false)).toBeNull()
  expect(badge.nextOf(halted, { view: stopped('HALTED'), until: 'build' }, false)).toBe('/quorum:spec-and-eval --redesign demo')
  expect(badge.nextOf(badgeAt('ESCALATED', { marks: { round: 1 } }), { view: stopped('ESCALATED'), until: 'build' }, false)).toBeNull()
  // A slug the halted pattern refuses gives no Next.
  const odd = badge.badgeFor({ slug: 'De mo', status: 'HALTED', risk: 'HIGH', isFast: false, blindRuns: 0, marks: noMarks, rail: railAt('HALTED'), agentType: null, record: null })
  expect(badge.nextOf(odd, { view: null, until: '' }, false)).toBeNull()
})

const reviewState = (status: string, risk = 'MEDIUM', session = 'sess-a') => `---
slug: review-pr-12
kind: review
range: ${'1a2b3c4'.padEnd(40, '0')}..${'5d6e7f8'.padEnd(40, 'a')}
session: ${session}
risk: ${risk}
status: ${status}
round: 0
---
## Run 1
`

test('this session\'s review with no task shows in the band and the pane: reviewers, voter, builder, then history', async ($, on) => {
  const files: Record<string, string> = {
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.tasks/review-pr-12/state.md': reviewState('REVIEWING'),
    '.tasks/review-pr-12/intent.md': 'From PR #12\n',
  }
  const seen = world(on, files)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await settle()
  expect(quorumOpens(seen)).toBe(1)

  // Before its first run folder: the card says so, and nothing has replied.
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^review-pr-12$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^REVIEWING · MEDIUM · 1a2b3c4\.\.5d6e7f8$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /Picking the reviewers/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /No active Quorum task/ })).toBeUndefined()
  await pane.unmount()

  files['.tasks/review-pr-12/run-1/logic.md'] = SURVIVORS
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/review-pr-12/run-1/logic.md', content: SURVIVORS })
  let band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^ REVIEWING $/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^review-pr-12 · MEDIUM$/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^reviewers 1\/2$/ })).toBeDefined()
  expect(await band.find({ type: 'Button', key: 'next' })).toBeUndefined()
  await band.unmount()
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /run 1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /reviewers 1\/2 replied/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✗ Logic & edge cases\s+✗1 n1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^○ Verifier vote\s+waiting$/ })).toBeDefined()
  await pane.unmount()

  for (const role of ['architecture', 'docs']) files[`.tasks/review-pr-12/run-1/${role}.md`] = 'Summary: 0 issues found.\n'
  await $.tool.call({ tool: 'Bash', command: 'cat > .tasks/review-pr-12/run-1/candidates.md' })
  band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^voter voting$/ })).toBeDefined()
  await band.unmount()

  // The voter kept the finding, and the builder is fixing it.
  files['.tasks/review-pr-12/run-1/votes.md'] = SURVIVORS
  files['.tasks/review-pr-12/run-1/survivors.md'] = SURVIVORS
  files['.tasks/review-pr-12/state.md'] = reviewState('FIXING')
  await $.tool.call({ tool: 'Bash', command: 'quorum-state --task review-pr-12 set status FIXING' })
  band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^ FIXING $/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^builder fixing$/ })).toBeDefined()
  await band.unmount()
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^✗ Verifier vote\s+kept ✗1 n1 → fix$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^○ Builder\s+fixes ✗1$/ })).toBeDefined()
  // The kept findings, as a tree under the builder: a row per file, and a row per finding that opens to a copy
  // button for its location.
  expect(await rowOf(pane, 'review-pr-12:tree:app/report.py')).toMatch(/^ {4}report\.py +✗1 {2}n1$/)
  expect(await rowOf(pane, 'review-pr-12:tree:app/report.py:42#0')).toMatch(/✗ :42 Unescaped CSV fields$/)
  await pane.press({ key: 'review-pr-12:tree:app/report.py:42#0' })
  await pane.press({ key: 'review-pr-12:tree:app/report.py:42#0:copy' })
  expect(seen.copied).toEqual(['app/report.py:42'])
  await pane.unmount()

  // Once REVIEWED it's over: the band is the engine's again, and the pane keeps the review in its history, open by
  // itself since there's no task. Its row opens to the range and the kept findings.
  files['.tasks/review-pr-12/state.md'] = reviewState('REVIEWED')
  await $.tool.call({ tool: 'Bash', command: 'quorum-state --task review-pr-12 set status REVIEWED' })
  band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await band.unmount()
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /No active Quorum task/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^1 review · newest just now$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^review-pr-12 {2}$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✗1 n1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ · MEDIUM · 1 run · just now$/ })).toBeDefined()
  expect(await pane.find({ type: 'Button', key: 'review-pr-12:tree:app/report.py' })).toBeUndefined()
  await pane.press({ key: 'past-toggle-review-pr-12' })
  expect(await pane.find({ type: 'Text', text: /^1a2b3c4\.\.5d6e7f8$/ })).toBeDefined()
  expect(await rowOf(pane, 'review-pr-12:tree:app/report.py')).toMatch(/^ {4}report\.py +✗1 {2}n1$/)
  // The finding is still open from the card: its fold choice is kept per review id.
  await pane.press({ key: 'review-pr-12:tree:app/report.py:42#0:copy' })
  expect(seen.copied).toEqual(['app/report.py:42', 'app/report.py:42'])
  await pane.unmount()
})

test('beside an active task, this session\'s review is live and the rest are history, unfinished ones flagged', async ($, on) => {
  const files: Record<string, string> = {
    ...repo('IN_REVIEW'),
    '.tasks/review-pr-12/state.md': reviewState('REVIEWING', 'HIGH'),
    '.tasks/review-pr-9/state.md': reviewState('REVIEWED'),
    '.tasks/review-pr-9/run-1/survivors.md': 'Summary: 0 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n',
    // Running, but in another session: live there, or that session died.
    '.tasks/review-main/state.md': reviewState('REVIEWING', 'MEDIUM', 'sess-b'),
    '.tasks/review-old/state.md': reviewState('INTERRUPTED'),
    '.tasks/review-old/run-1/logic.md': SURVIVORS,
    // A task whose slug happens to start with review-: no `kind: review`, so not a review.
    '.tasks/review-copy/state.md': state('IN_REVIEW'),
  }
  world(on, files, '/repo', {
    '.tasks/review-pr-12/state.md': 30, '.tasks/review-pr-9/state.md': 40, '.tasks/review-main/state.md': 10,
    '.tasks/review-old/state.md': 5, '.tasks/review-copy/state.md': 50,
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^ Review · paused $/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^export-csv · MEDIUM$/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^review-pr-12: reviewers 0\/3$/ })).toBeDefined()
  expect(await band.find({ type: 'Button', key: 'next' })).toBeUndefined()
  await band.unmount()

  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /Code review, round 2 of 3/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^review-pr-12$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^REVIEWING · HIGH · / })).toBeDefined()
  // Beside a task the history starts folded, newest first, and says how many never finished.
  expect(await pane.find({ type: 'Text', text: /^3 reviews · newest just now$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /2 unfinished/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^review-main {2}$/ })).toBeUndefined()
  await pane.press({ key: 'toggle-reviews' })
  expect(await pane.find({ type: 'Text', text: /^review-pr-9 {2}$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^clean$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^running elsewhere or interrupted$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^interrupted$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^review-copy/ })).toBeUndefined()
  await pane.press({ key: 'past-toggle-review-old' })
  expect(await pane.find({ type: 'Text', text: /Run 1 never finished/ })).toBeDefined()
  await pane.press({ key: 'past-toggle-review-main' })
  expect(await pane.find({ type: 'Text', text: /Another session runs it, or stopped mid-run/ })).toBeDefined()
  await pane.unmount()

  // A narrow band keeps to the task.
  const narrow = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 100 }, surface: 'terminal' })
  expect(await narrow.find({ type: 'Text', text: /review-pr-12/ })).toBeUndefined()
  await narrow.unmount()
})

test('another session\'s running review never takes the band, or opens the pane by itself', async ($, on) => {
  const seen = world(on, { '.git/HEAD': 'ref: refs/heads/main\n', '.tasks/review-pr-12/state.md': reviewState('REVIEWING', 'MEDIUM', 'sess-b') })
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await settle()
  expect(seen.opened).toBe(0)
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await band.unmount()
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /No active Quorum task/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^running elsewhere or interrupted$/ })).toBeDefined()
  await pane.unmount()
})

test('the band and pane show the active task, and Quorum keeps no status line', async ($, on) => {
  const seen = world(on, repo('IN_REVIEW'))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await settle()
  expect(seen.status).toEqual([undefined])
  expect(quorumOpens(seen)).toBe(1)

  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^ Review · paused $/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^export-csv · MEDIUM$/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^ Review 2\/3$/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^1 pending$/ })).toBeDefined()
  expect(await band.find({ type: 'Button', key: 'next' })).toBeUndefined()
  await band.unmount()

  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /2 plan review rounds, approved 2026-11-08/ })).toBeDefined()
  // Checks holds a problem (a pending finding), so it opens by itself; the rounds stay folded to their summary.
  expect(await pane.find({ type: 'Text', text: /1 finding pending/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^code r1 ✗1 · r2 reviewing$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /voter kept 2 of 4/ })).toBeUndefined()
  await pane.press({ key: 'toggle-rounds' })
  expect(await pane.find({ type: 'Text', text: /voter kept 2 of 4/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /2 candidates, voting/ })).toBeDefined()
  await pane.unmount()
})

test('a fast-path task says so under the stage rail, with no plan rounds', async ($, on) => {
  const fast = state('BUILDING').replace('risk: MEDIUM', 'risk: LOW\nfast: true\nbug: true')
    .replace('plan_rounds: 2', 'plan_rounds: 0').replace('plan_approved: 2026-11-08', 'plan_approved: null')
  world(on, { ...repo('BUILDING'), '.tasks/export-csv/state.md': fast })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^bug fix: proven when its reproduction passes and fails without the fix · fast path: no plan round, one reviewer$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /plan review round/ })).toBeUndefined()
  await pane.unmount()
})

test('a large plan built a step at a time shows its progress on the Build stage', async ($, on) => {
  const plan = '# Plan\n\n## Steps\n1. **One** — a\n2. **Two** — b\n   - detail\n3. **Three** — c\n4. **Four** — d\n5. **Five** — e\n\n## Tests\n1. not a step\n'
  const building = state('BUILDING').replace('pending_findings: ["app/report.py:42"]', 'pending_findings: []\nbuilt_steps: ["1", "2"]')
  world(on, { ...repo('BUILDING'), '.tasks/export-csv/state.md': building, '.tasks/export-csv/plan.md': plan })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /Build 2\/5/ })).toBeDefined()
  await pane.unmount()
})

test('a HALTED or ESCALATED task stays on the stage it stopped at, across a restart', async ($, on) => {
  const files: Record<string, string> = repo('ESCALATED')
  files['.tasks/export-csv/state.md'] = state('ESCALATED', 'escalated_from: BUILDING\n')
  world(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /Find why the checks fail, then fix it/ })).toBeDefined()
  await pane.unmount()

  files['.tasks/export-csv/state.md'] = state('HALTED').replace('blind_runs: 0', 'blind_runs: 2')
  await $.tool.call({ tool: 'Bash', command: 'quorum-state set status HALTED' })
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^ halted · Blind test $/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^ Blind test$/ })).toBeDefined()
  await band.unmount()
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /blind test: 2 runs/ })).toBeDefined()
  await pane.unmount()
})

// A task the plan skill halted at plan approval (Change the spec): HALTED with no review round and no approval.
const planHalt = (extra = '') => state('HALTED', extra).replace(/^round: 2$/m, 'round: 0').replace('plan_approved: 2026-11-08', 'plan_approved: null')
const PLAN_HALT = planHalt()

test('a task halted at plan approval sits on the Plan stage, on the band, the Now card and the map row', async ($, on) => {
  expect(PLAN_HALT).toMatch(/^round: 0$/m)
  expect(PLAN_HALT).toContain('plan_approved: null')
  expect(stageFor(parseFrontmatter(PLAN_HALT))).toBe(1)
  expect(stageFor(parseFrontmatter(state('HALTED')))).toBe(3)
  expect(voterNext('plan', 1, 2, 2, 'HALTED')).toBe('halted, see the post-mortem')
  expect(voterNext('plan', 1, 2, 2, 'PLANNING')).toBe('your call')
  const base = { spec: null, checks: [], proof: null, isProofStale: false, expectedProof: '', stopBlocks: 0, pending: 0 }
  const t = (extra: object) => ({ ...base, ...extra }) as unknown as Parameters<typeof openByDefault>[0]
  expect(openByDefault(t({ status: 'HALTED', round: 0 })).rounds).toBe(false)
  expect(openByDefault(t({ status: 'HALTED', round: 2 })).rounds).toBe(true)

  // A session started on the halted task, with no stage remembered: the band says HALTED on Plan, and the Now card's
  // voter row says the plan halted rather than waiting on the person.
  const files: Record<string, string> = { ...planRepo('PLANNING'), '.tasks/export-csv/state.md': PLAN_HALT }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^ halted · Plan round 2 $/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^ Plan$/ })).toBeDefined()
  await band.unmount()
  const pane = await $.ui.mount(ON_TERMINAL)
  const voter = (await pane.find({ type: 'Text', text: /^✗ Verifier vote/ }))?.text ?? ''
  expect(voter).toContain('→ halted, see the post-mortem')
  expect(voter).not.toContain('your call')
  await pane.unmount()

  // A map session listing the halted task as its task 1: the drawn row's stage is Plan, where a review-loop halt's is
  // Review.
  const mapTaskStage = async (taskState: string) => {
    await reload($, files, inSession({}, { '.tasks/csv-export/state.md': taskState }))
    const d = await $.ui.mount(ON_TERMINAL)
    const key = `${MAP_SCOPE}:maptask:1`
    const row = (await d.find({ type: 'Button', key })) ?? (await d.find({ type: 'Box', key }))
    await d.unmount()
    return /(\S+)\s*$/.exec(row?.text ?? '')?.[1]
  }
  expect(await mapTaskStage(planHalt('map: csv-everywhere\nmap_task: 1\n'))).toBe('Plan')
  expect(await mapTaskStage(state('HALTED', 'map: csv-everywhere\nmap_task: 1\n'))).toBe('Review')
})

test('a status change toasts once, and only for statuses worth it', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  const seen = world(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(seen.toasts).toEqual([])

  files['.tasks/export-csv/state.md'] = state('CONVERGED')
  await $.tool.call({ tool: 'Bash', command: 'quorum-state set status CONVERGED' })
  expect(seen.toasts).toEqual(['export-csv: review converged'])

  // An unrelated command doesn't re-read.
  files['.tasks/export-csv/state.md'] = state('HALTED')
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(seen.toasts.length).toBe(1)
})

test('in a task\'s worktree, the pane shows that task, from the main tree\'s .tasks/, and lists the others', async ($, on) => {
  const other = (status: string, extra = '') => `---\nslug: x\nrisk: LOW\nstatus: ${status}\n${extra}---\n`
  world(on, {
    // The session moved into the worktree: its .git names its git dir, whose commondir leads to the main one.
    '.git': 'gitdir: /repo/.git/worktrees/export-csv\n',
    '/repo/.git/worktrees/export-csv/HEAD': 'ref: refs/heads/feat/export-csv\n',
    '/repo/.git/worktrees/export-csv/commondir': '../..\n',
    '/repo/.tasks/.active': 'import-xls\n',
    '/repo/.tasks/export-csv/state.md': state('IN_REVIEW', 'worktree: /repo/.claude/worktrees/export-csv\n'),
    '/repo/.tasks/export-csv/rd.md': RD,
    '/repo/.tasks/import-xls/state.md': other('PLANNING'),
    '/repo/.tasks/ui-copy/state.md': other('BUILDING', 'worktree: /repo/.claude/worktrees/ui-copy\n'),
    '/repo/.tasks/old-fix/state.md': other('READY'),
    '/repo/.tasks/review-pr-3/state.md': other('REVIEWING', 'kind: review\n'),
  }, '/repo/.claude/worktrees/export-csv', { '/repo/.tasks/ui-copy/state.md': 900, '/repo/.tasks/import-xls/state.md': 800 },
  ['/repo/.tasks/export-csv', '/repo/.tasks/ui-copy'])
  await $.session.start({ cwd: '/repo/.claude/worktrees/export-csv', surface: 'terminal', isInteractive: true })

  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^export-csv · $/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^2 unfinished tasks · 1 in worktrees$/ })).toBeDefined()
  await pane.press({ key: 'toggle-tasks' })
  expect(await pane.find({ type: 'Text', text: /^ui-copy\s+BUILDING · LOW · own worktree · just now$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^import-xls\s+PLANNING · LOW · just now$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /old-fix|review-pr-3/ })).toBeUndefined()
  await pane.unmount()
})

// Git for Windows writes a worktree's .git as `gitdir: C:/…`, a drive path, which is absolute too. Only Windows reads
// a drive path as absolute (elsewhere the engine joins it to the working directory, and git never writes one there),
// so the test runs on Windows alone.
test('in a task\'s worktree on Windows, the pane shows that task from a C:/ gitdir', async ($, on) => {
  world(on, {
    '.git': 'gitdir: C:/repo/.git/worktrees/export-csv\n',
    '/repo/.git/worktrees/export-csv/HEAD': 'ref: refs/heads/feat/export-csv\n',
    '/repo/.git/worktrees/export-csv/commondir': '../..\n',
    '/repo/.tasks/export-csv/state.md': state('IN_REVIEW', 'worktree: C:/repo/.claude/worktrees/export-csv\n'),
    '/repo/.tasks/export-csv/rd.md': RD,
  }, '/repo/.claude/worktrees/export-csv', {}, ['/repo/.tasks/export-csv'])
  await $.session.start({ cwd: '/repo/.claude/worktrees/export-csv', surface: 'terminal', isInteractive: true })
  if ((globalThis as { process?: { platform?: string } }).process?.platform !== 'win32') return
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^export-csv · $/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^No active Quorum task$/ })).toBeUndefined()
  await pane.unmount()
})

test('a worktree on a branch with no task shows no task, even with .tasks/.active set', async ($, on) => {
  world(on, {
    '.git': 'gitdir: /repo/.git/worktrees/side\n',
    '/repo/.git/worktrees/side/HEAD': 'ref: refs/heads/feat/unrelated\n',
    '/repo/.git/worktrees/side/commondir': '../..\n',
    '/repo/.tasks/.active': 'export-csv\n',
    '/repo/.tasks/export-csv/state.md': state('IN_REVIEW'),
  }, '/repo/.claude/worktrees/side')
  await $.session.start({ cwd: '/repo/.claude/worktrees/side', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^No active Quorum task$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^1 unfinished task$/ })).toBeDefined()
  await pane.unmount()
})

// A task named `slug` in `status`, for the session-pointer tests.
const slugState = (slug: string, status = 'PLANNING') => `---\nslug: ${slug}\nrisk: LOW\nstatus: ${status}\n---\n`
// The empty card's rows naming other sessions' tasks, in order.
const sessionRows = async (d: Drawn) => {
  const rows: string[] = []
  for (let i = 0; ; i++) {
    const text = await boxText(d, `empty:sessions-${i}`)
    if (text === undefined) return rows
    rows.push(text)
  }
}

test('session: a session id selects its own pointer over .tasks/.active', async ($, on) => {
  world(on, {
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.tasks/.active': 'import-xls\n',
    '.tasks/.active-sessions/sess-a': 'export-csv\n',
    '.tasks/export-csv/state.md': state('IN_REVIEW'),
    '.tasks/export-csv/rd.md': RD,
    '.tasks/import-xls/state.md': slugState('import-xls'),
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^export-csv · $/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^import-xls · $/ })).toBeUndefined()
  await pane.unmount()
})

test('session: no id falls back to .tasks/.active', async ($, on) => {
  const seen = world(on, {
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.tasks/.active': 'export-csv\n',
    '.tasks/.active-sessions/sess-a': 'import-xls\n',
    '.tasks/export-csv/state.md': state('IN_REVIEW'),
    '.tasks/export-csv/rd.md': RD,
    '.tasks/import-xls/state.md': slugState('import-xls'),
  })
  seen.session = ''
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^export-csv · $/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /No active Quorum task/ })).toBeUndefined()
  await pane.unmount()
})

test('session: another session\'s task is named on the empty card', async ($, on) => {
  world(on, {
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.tasks/.active': 'export-csv\n',
    '.tasks/.active-sessions/sess-b': 'export-csv\n',
    '.tasks/export-csv/state.md': state('IN_REVIEW'),
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^No active Quorum task$/ })).toBeDefined()
  expect(await sessionRows(pane)).toEqual(['Another session is working on export-csv.'])
  // The task stays under Other tasks.
  expect(await pane.find({ type: 'Text', text: /^1 unfinished task$/ })).toBeDefined()
  await pane.unmount()
})

test('session: two other sessions are named once each, in byte order', async ($, on) => {
  world(on, {
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.tasks/.active-sessions/sess-b': 'b-task\n',
    '.tasks/.active-sessions/sess-c': 'a-task\n',
    '.tasks/.active-sessions/sess-d': 'b-task\n',
    '.tasks/a-task/state.md': slugState('a-task'),
    '.tasks/b-task/state.md': slugState('b-task'),
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^No active Quorum task$/ })).toBeDefined()
  expect((await sessionRows(pane)).join(' ')).toBe('Other sessions are working on a-task, b-task.')
  await pane.unmount()
})

test('session: three long slugs wrap within the card at the pane width', async ($, on) => {
  const slugs = ['customer-export-csv-with-totals', 'invoice-import-xls-from-legacy', 'quarterly-report-pdf-rendering']
  world(on, {
    '.git/HEAD': 'ref: refs/heads/main\n',
    ...Object.fromEntries(slugs.flatMap((s, i) => [
      [`.tasks/.active-sessions/sess-${'bcd'[i]}`, `${s}\n`],
      [`.tasks/${s}/state.md`, slugState(s)],
    ])),
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const rows = await sessionRows(pane)
  expect(rows.length).toBeGreaterThan(1)
  for (const row of rows) expect(cellWidth(row)).toBeLessThanOrEqual(PANE.props.bodyColumns - 4)
  expect(rows.join(' ')).toBe(`Other sessions are working on ${slugs.join(', ')}.`)
  await pane.unmount()
})

test('session: a pointer naming a missing task is left out', async ($, on) => {
  const files: Record<string, string> = {
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.tasks/.active-sessions/sess-b': 'gone\n',
    '.tasks/.active-sessions/sess-c': 'export-csv\n',
    '.tasks/export-csv/state.md': state('IN_REVIEW'),
  }
  world(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await sessionRows(pane)).toEqual(['Another session is working on export-csv.'])
  await pane.unmount()
  // With only the missing task, the card is as it was.
  delete files['.tasks/.active-sessions/sess-c']
  await $.tool.call({ tool: 'Bash', command: 'ls .tasks/.active-sessions' })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^No active Quorum task$/ })).toBeDefined()
  expect(await pane.find({ type: 'Box', key: 'empty:sessions-0' })).toBeUndefined()
  await pane.unmount()
})

test('session: sessionsNote words none, one and more', () => {
  expect(sessionsNote([])).toBe('')
  expect(sessionsNote(['export-csv'])).toBe('Another session is working on export-csv.')
  expect(sessionsNote(['a-task', 'b-task'])).toBe('Other sessions are working on a-task, b-task.')
})

test('task files are read from the project root, not the working directory', async ($, on) => {
  const seen = world(on, repo('IN_REVIEW'), '/work/repo')
  await $.session.start({ cwd: '/work/repo/app', surface: 'terminal', isInteractive: true })
  expect(seen.status).toEqual([undefined])
})

test('with no task the band is the engine\'s and the status line is clear', async ($, on) => {
  const seen = world(on, { '.git/HEAD': 'ref: refs/heads/main\n' })
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await settle()
  expect(seen.status.at(-1)).toBeUndefined()
  expect(seen.opened).toBe(0)

  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await band.unmount()
})

test('kept findings read with their tag, location, Pattern Category, and confidence', () => {
  const kept = keptFindings(`Summary: 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[IMPORTANT] app/report.py:42 — Pattern Category: Unescaped CSV fields
Confidence: 95
Mechanism: a comma splits a row.

[NIT] app/report.py:7 — naming

## Dropped
DROP [IMPORTANT] app/report.py:5 — (b) handled by the caller
`)
  expect(kept).toEqual([
    { tag: 'IMPORTANT', loc: 'app/report.py:42', title: 'Unescaped CSV fields', confidence: 95, security: null },
    { tag: 'NIT', loc: 'app/report.py:7', title: 'naming', confidence: null, security: null },
  ])
})

test('a ticket id in the title moves out of it', () => {
  expect(splitTicket('Export customers as CSV (CARE-42)')).toEqual({ title: 'Export customers as CSV', ticket: 'CARE-42' })
  expect(splitTicket('Export customers as CSV')).toEqual({ title: 'Export customers as CSV', ticket: '' })
  expect(splitTicket('Fix (some) parsing')).toEqual({ title: 'Fix (some) parsing', ticket: '' })
})

test('sections open by themselves only while they hold a problem', () => {
  const base = { spec: null, checks: [], proof: null, isProofStale: false, expectedProof: '', stopBlocks: 0, stopTimeouts: 0, status: 'IN_REVIEW', pending: 0 }
  const t = (extra: object) => ({ ...base, ...extra }) as unknown as Parameters<typeof openByDefault>[0]
  expect(openByDefault(t({}))).toEqual({ tasks: false, requirements: false, checks: false, rounds: false, reviews: false, spend: false })
  expect(openByDefault(t({ isProofStale: true })).checks).toBe(true)
  expect(openByDefault(t({ expectedProof: 'proof-final.md' })).checks).toBe(true)
  expect(openByDefault(t({ pending: 1 })).checks).toBe(true)
  expect(openByDefault(t({ stopBlocks: 2, status: 'BUILDING' })).checks).toBe(true)
  expect(openByDefault(t({ stopBlocks: 2, status: 'AWAITING-HUMAN' })).checks).toBe(false)
  expect(openByDefault(t({ stopTimeouts: 2, status: 'BUILDING' })).checks).toBe(true)
  expect(openByDefault(t({ status: 'HALTED', round: 2 })).rounds).toBe(true)
})

test('the band names what is wrong, briefly', () => {
  const checks = [{ id: '1', label: 'a', result: 'FAIL' }, { id: '2', label: 'b', result: 'FAIL' }, { id: '3', label: 'c', result: 'PASS' }]
  const proof = { file: 'proof-build.md', rev: 'abc', result: '', rows: [] }
  expect(problemsOf({ proof, checks, isProofStale: true, pending: 1 } as never)).toEqual(['✗ 2 checks failing', 'proof older than HEAD', '1 pending'])
  expect(problemsOf({ proof: null, checks, isProofStale: false, pending: 0 } as never)).toEqual([])
})

// IN_REVIEW before its first round, with the early blind test done: ready for review, so Next fills the review loop.
const readyForReview = () => ({ ...repo('IN_REVIEW'), '.tasks/export-csv/state.md': state('IN_REVIEW', 'early_blind: 2026-11-09\n').replace(/^round: 2$/m, 'round: 0') })

test('the band\'s Next fills the prompt, and a narrow band keeps the badge, the dots, and the buttons', async ($, on) => {
  const seen = world(on, readyForReview())
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await band.press({ key: 'next' })
  await settle()
  expect(seen.filled).toEqual(['/quorum:review-loop '])
  await band.unmount()

  band = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 80 }, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^ ready $/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /^export-csv · MEDIUM$/ })).toBeUndefined()
  expect(await band.find({ type: 'Text', text: /^ Review next$/ })).toBeDefined()
  expect((await band.find({ type: 'Button', key: 'next' }))?.text).toBe('▶ Next')
  expect(await band.find({ type: 'Button', key: 'open' })).toBeDefined()
  await band.unmount()
})

test('the Next button puts the command in the prompt, after nothing or before a draft, and never sends it', async ($, on) => {
  const seen = world(on, readyForReview())
  let sent = 0
  on('session.send', () => { sent++; return { value: { isSent: false } } as never })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await pane.find({ type: 'Button', key: 'next' }))?.text).toBe('▶ Next: /quorum:review-loop')

  await pane.press({ key: 'next' })
  await settle()
  seen.draft = 'focus on the CSV quoting'
  await pane.press({ key: 'next' })
  await settle()
  seen.draft = '/quorum:review-loop --models'
  await pane.press({ key: 'next' })
  await settle()
  expect(seen.filled).toEqual(['/quorum:review-loop ', '/quorum:review-loop focus on the CSV quoting', '/quorum:review-loop --models'])
  expect(sent).toBe(0)
  await pane.unmount()
})

test('a section the person closes stays closed, even while it holds a problem', async ($, on) => {
  world(on, repo('IN_REVIEW'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // A pending finding opens Checks by itself.
  expect(await pane.find({ type: 'Text', text: /1 finding pending for the builder/ })).toBeDefined()
  await pane.press({ key: 'toggle-checks' })
  expect(await pane.find({ type: 'Text', text: /1 finding pending for the builder/ })).toBeUndefined()
  // Folded, its row still names the worst of what's wrong: the missing proof before the pending finding.
  expect(await pane.find({ type: 'Text', text: /proof-build\.md missing$/ })).toBeDefined()
  await pane.press({ key: 'toggle-checks' })
  expect(await pane.find({ type: 'Text', text: /1 finding pending for the builder/ })).toBeDefined()
  await pane.unmount()
})

test('a plan\'s steps are the numbered lines under its Steps heading', () => {
  expect(countPlanSteps('## Steps\n1. a\n2. b\n   - c\n\n## Tests\n1. no\n')).toBe(2)
  expect(countPlanSteps('')).toBe(0)
})

test('plan steps are read from plan.md with their number, title, requirements, and line span', () => {
  const plan = [
    '# Plan', //                                                    1
    '', //                                                          2
    '## Steps', //                                                  3
    '1. **The parser** — `task.ts` · requirements: 1, 2', //       4
    '   - Reuses: `plain`.', //                                     5
    '   - Convention: no `$`.', //                                  6
    '   ', //                                                       7: spaces only
    '\t', //                                                        8: a tab only
    '', //                                                          9
    '2. **Ünïcode — the list** — `a.ts` · requirements: 3 ,4, · mechanical', // 10
    '\t- a tab-indented line', //                                   11
    '', //                                                          12
    '', //                                                          13
    '4. Gap step without bold', //                                  14
    '   - last indented', //                                        15
    '', //                                                          16
    '## Tests', //                                                  17
    '1. not a step', //                                             18
  ].join('\n')
  expect(parsePlanSteps(plan)).toEqual([
    { n: 1, title: 'The parser', requirements: [1, 2], from: 4, to: 6 },
    { n: 2, title: 'Ünïcode — the list', requirements: [3, 4], from: 10, to: 11 },
    { n: 4, title: 'Gap step without bold', requirements: [], from: 14, to: 15 },
  ])
  // A step's own number again continues it; a number that comes back after another step is ignored, and ends that step.
  expect(parsePlanSteps('## Steps\n1. A\n   a\n1. again\n   b\n2. B\n')).toEqual([
    { n: 1, title: 'A', requirements: [], from: 2, to: 5 },
    { n: 2, title: 'B', requirements: [], from: 6, to: 6 },
  ])
  expect(parsePlanSteps('## Steps\n1. A\n2. B\n   b\n1. C\n   c\n')).toEqual([
    { n: 1, title: 'A', requirements: [], from: 2, to: 2 },
    { n: 2, title: 'B', requirements: [], from: 3, to: 4 },
  ])
  // An unindented line ends a step.
  expect(parsePlanSteps('## Steps\n1. A\n   a\nprose\n   not a\n')).toEqual([{ n: 1, title: 'A', requirements: [], from: 2, to: 3 }])
  // No plan.md, no Steps section, or no numbered steps: no list.
  expect(parsePlanSteps('')).toEqual([])
  expect(parsePlanSteps('# Plan\n1. a\n   b\n## Tests\n')).toEqual([])
  expect(parsePlanSteps('## Steps\n- a\n   b\n## Tests\n1. c\n')).toEqual([])
})

test('the step spans match the lines quorum-plan show prints', () => {
  const steps = parsePlanSteps(DEMO_PLAN)
  const lines = DEMO_PLAN.split('\n')
  expect(steps.map(s => s.n)).toEqual([1, 2, 3])
  const shown = steps.flatMap(s => lines.slice(s.from - 1, s.to).filter(l => !/^[ \t]*$/.test(l))).join('\n') + '\n'
  expect(shown).toBe(DEMO_PLAN_SHOW)
})

test('git\'s relative paths resolve', () => {
  expect(normalizePath('/repo/.git/worktrees/a/../..')).toBe('/repo/.git')
  expect(normalizePath('/repo/./.claude//worktrees/a')).toBe('/repo/.claude/worktrees/a')
})

test('token counts read in a few characters', () => {
  expect(tokenCount(950)).toBe('950')
  expect(tokenCount(12_345)).toBe('12k')
  expect(tokenCount(999_600)).toBe('1M')
  expect(tokenCount(1_400_000)).toBe('1.4M')
})

// A QuorumAgent's live fields before its first step: no lens, report path, outcome, calls, answer or reads.
const NO_LIVE = { lens: '', reportPath: '', outcome: null, calls: [], callCount: 0, callSince: null, stepAt: 0, answer: '', reads: [], readsAll: false }

test('spend totals the agents\' tokens and counts them by model, most used first', () => {
  const agent = (id: string, model: string, tokensIn: number, tokensCached: number, tokensOut: number) =>
    ({ id, type: 'code-reviewer', role: 'logic', description: id, model, startedAt: 0, endedAt: 1, tokensIn, tokensCached, tokensOut, ...NO_LIVE })
  const spend = spendOf([agent('a', 'opus', 100, 50, 10), agent('b', 'haiku', 20, 0, 5), agent('c', 'haiku', 30, 10, 5)])
  expect(spend.agents).toBe(3)
  expect(spend.tokensIn).toBe(150)
  expect(spend.tokensCached).toBe(60)
  expect(spend.tokensOut).toBe(20)
  expect(spend.models).toEqual([['haiku', 2], ['opus', 1]])
  expect(spendOf([]).agents).toBe(0)
})

test('a model choice matches the model the engine reports by alias, and inherit is never a mismatch', () => {
  const agent = (type: string, model: string) =>
    ({ id: type, type, role: type, description: type, model, startedAt: 0, endedAt: 1, tokensIn: 0, tokensCached: 0, tokensOut: 0, ...NO_LIVE })
  const crew = [agent('code-reviewer', 'claude-haiku-5-5'), agent('pr-writer', 'claude-sonnet-5-5'), agent('pr-writer', 'claude-sonnet-5-5'), agent('prover', 'claude-opus-5-5'), agent('docs-auditor', 'claude-sonnet-5-5'), agent('spec-reviewer', 'claude-opus-5-5')]
  expect(modelMismatches(crew, 'haiku', 'sonnet', 'haiku')).toEqual(['helpers chose haiku, but 2 ran on claude-sonnet-5-5'])
  expect(modelMismatches(crew, 'haiku', 'haiku', 'haiku')).toEqual(['helpers chose haiku, but 2 ran on claude-sonnet-5-5', 'second opinion chose haiku, but 1 ran on claude-sonnet-5-5'])
  expect(modelMismatches(crew, 'claude-haiku-5-5', 'inherit', 'inherit')).toEqual([])
  expect(modelMismatches(crew, '', '', '')).toEqual([])
  expect(choiceLabel('inherit')).toBe('session model')
})

test('the pane shows what the command\'s agents used, from each request, and the model each ran on', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: e.subagentType === 'quorum:verifier-voter' ? 'claude-haiku-5-5' : 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.step', async function* (_, e) {
    return {
      turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn' as const,
      usage: { input_tokens: 1000, output_tokens: 2000, cache_read_input_tokens: 400_000, cache_creation_input_tokens: 99_000, model: e.model },
    }
  })
  const spawn = (id: string, subagentType: string, prompt: string) =>
    $.agent.spawn({ tool_use_id: id, prompt, description: id, subagentType, parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^Spend\s*$/ })).toBeUndefined()
  await pane.unmount()

  await spawn('a1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')
  await spawn('v1', 'quorum:verifier-voter', 'Task: export-csv.')
  // A stream runs as it's read: read each to its end, as the engine does.
  const step = async (agentId: string | undefined, index: number) => {
    const stream = $.turn.step({ turnId: 't', index, model: 'm', messageCount: 1, agentId })
    for await (const _ of stream) { /* no chunks */ }
    return stream.result
  }
  await step('a1', 0)
  await step('a1', 1)
  await step('v1', 0)
  await step(undefined, 0) // the main loop's own request isn't an agent's

  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^Spend\s*$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^2 agents · 1\.5M in · 6k out$/ })).toBeDefined()
  await pane.press({ key: 'toggle-spend' })
  expect(await pane.find({ type: 'Text', text: /^Since the last command; 1\.2M of the input was cached$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^claude-opus-5-5 ×1 · claude-haiku-5-5 ×1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Chosen: deciding not chosen · second opinion not chosen · worker not chosen · helpers not chosen$/ })).toBeDefined()
  await pane.unmount()
})

test('an agent on another model than the task chose is flagged, and opens Spend by itself', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  files['.tasks/export-csv/state.md'] = state('IN_REVIEW', 'reviewer_model: haiku\nstandard_model: haiku\nworker_model: claude-sonnet-5-5\nhelper_model: inherit\n')
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: e.subagentType === 'quorum:verifier-voter' ? 'claude-haiku-5-5' : 'claude-opus-5-5', agentId: e.tool_use_id }))
  const spawn = (id: string, subagentType: string, prompt: string) =>
    $.agent.spawn({ tool_use_id: id, prompt, description: id, subagentType, parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await spawn('a1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')
  await spawn('v1', 'quorum:verifier-voter', 'Task: export-csv.')
  await spawn('b1', 'quorum:builder', 'Task export-csv. Fix the findings.')

  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^\s*model mismatch$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Chosen: deciding haiku · second opinion haiku · worker claude-sonnet-5-5 · helpers session model$/ })).toBeDefined()
  // The voter ran on haiku as chosen. The builder ran on the session's model, not the worker choice, and isn't
  // flagged: from the second review round on it runs there by design.
  expect(await pane.find({ type: 'Text', text: /^⚠ deciding chose haiku, but 1 ran on claude-opus-5-5$/ })).toBeDefined()
  await pane.unmount()
})

// Every write of a quorum atom, recorded on its way to the engine: its key and the value stored. With `key`, only that
// atom's. Registered before world(), as the folds' writes are.
function stateWrites(on: On, key?: string) {
  const sets: { key: string; value: unknown }[] = []
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', key === undefined ? { plugin: 'quorum' } : { plugin: 'quorum', key }, async (_: unknown, e: { key: string; value: { value?: unknown } }, next: (e: unknown) => Promise<unknown>) => {
    sets.push({ key: e.key, value: e.value.value })
    return next(e)
  })
  return sets
}
// The agents atom as the dashboard last wrote it, from a stateWrites record.
const lastAgents = (sets: { key: string; value: unknown }[]) => (sets.filter(s => s.key === 'agents').at(-1)?.value ?? []) as QuorumAgent[]

// A step the fake engine answers: the chunks it streams, its text, its tool calls and its usage.
// `holdChunks` and `holdEnd`, when given, hold the step before its first chunk and before its end until they resolve.
type FakeStep = { chunks?: TurnStepChunk[]; answer?: string; toolUses?: { name: string; input: Record<string, unknown> }[]; usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }; holdChunks?: Promise<void>; holdEnd?: Promise<void> }
// The engine beneath the dashboard's turn.step hook: each step answers the next FakeStep queued (an empty one when
// none is), and `answered` holds each step object it returned. `step()` streams one request to its end and gives the
// chunks it yielded and the step it returned, read from the stream's end (the kit's `result` stays unset);
// `onStart`, when given, runs as the engine starts the step.
function stepEngine(on: On, $: Engine) {
  const queue: FakeStep[] = []
  const answered: TurnStepResult[] = []
  let atStart: (() => void) | null = null
  on('turn.step', async function* (_, e) {
    atStart?.()
    const s = queue.shift() ?? {}
    if (s.holdChunks) await s.holdChunks
    for (const chunk of s.chunks ?? []) yield chunk
    if (s.holdEnd) await s.holdEnd
    const result: TurnStepResult = {
      turnId: e.turnId, index: e.index, answer: s.answer ?? '', stopReason: s.toolUses?.length ? 'tool_use' as const : 'end_turn' as const,
      toolUses: (s.toolUses ?? []).map((u, i) => ({ id: `u${i}`, name: u.name, input: u.input })),
      usage: s.usage ? { ...s.usage, model: e.model } : null,
    }
    answered.push(result)
    return result
  })
  const step = async (agentId: string | undefined, s: FakeStep = {}, onStart: (() => void) | null = null) => {
    queue.push(s)
    atStart = onStart
    const stream = $.turn.step({ turnId: 't', index: 0, model: 'm', messageCount: 1, ...(agentId === undefined ? {} : { agentId }) })
    const chunks: TurnStepChunk[] = []
    let r = await stream.next()
    for (; !r.done; r = await stream.next()) chunks.push(r.value)
    return { chunks, result: r.value }
  }
  return { step, answered }
}
const spawnPrompted = ($: Engine, id: string, subagentType: string, prompt: string) =>
  $.agent.spawn({ tool_use_id: id, prompt, description: id, subagentType, parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
const readUse = (file_path: string) => ({ name: 'Read', input: { file_path } })
const bashUse = (command: string) => ({ name: 'Bash', input: { command } })

test('turn.step records a recorded agent\'s calls with at most two writes', async ($, on) => {
  const writes = stateWrites(on)
  // While set, every agents write throws.
  let isFailing = false
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', { plugin: 'quorum', key: 'agents' }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<unknown>) => {
    if (isFailing) throw new Error('state: test')
    return next(e)
  })
  const seen = world(on, repo('IN_REVIEW'))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')

  // A recorded agent's step: every chunk passes through in order, the same step comes back, with no file touched.
  const chunks: TurnStepChunk[] = [{ kind: 'text', index: 0, text: 'Two ' }, { kind: 'text', index: 0, text: 'files' }, { kind: 'text', index: 0, text: ' read.' }]
  let from = writes.length
  const fsFrom = seen.fsLog.length
  const got = await engine.step('a1', {
    chunks, answer: 'Two files read.', toolUses: [readUse('hooks/x.ts'), { name: 'Grep', input: { pattern: 'def', path: 'hooks' } }],
    usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 300, cache_creation_input_tokens: 400 },
  })
  expect(got.chunks).toEqual(chunks)
  // The kit hands each side its own copy, so the same step reads as an equal one.
  expect(got.result).toEqual(engine.answered.at(-1)!)
  const during = writes.slice(from)
  expect(during.filter(w => w.key === 'agents').length).toBeLessThanOrEqual(2)
  expect(during.filter(w => w.key !== 'agents')).toEqual([])
  expect(seen.fsLog.slice(fsFrom)).toEqual([])
  let a1 = lastAgents(writes).find(a => a.id === 'a1')!
  expect(a1.calls.map(c => c.tool)).toEqual(['Read', 'Grep'])
  expect(a1.calls[0]!.words).toContain('hooks/x.ts')
  expect(a1.callCount).toBe(2)
  expect(a1.answer).toBe('Two files read.')
  expect([a1.tokensIn, a1.tokensCached, a1.tokensOut]).toEqual([1700, 300, 200])

  // A step of an agent the atom doesn't hold, and the main session's own, write nothing.
  from = writes.length
  await engine.step('zz', { toolUses: [readUse('hooks/y.ts')], answer: 'other' })
  await engine.step(undefined, { toolUses: [readUse('hooks/y.ts')], answer: 'main' })
  expect(writes.slice(from)).toEqual([])

  // A step with text, then one with a call and no text: the answer stays, the calls grow by one.
  await engine.step('a1', { answer: 'checking' })
  await engine.step('a1', { toolUses: [readUse('hooks/z.ts')] })
  a1 = lastAgents(writes).find(a => a.id === 'a1')!
  expect(a1.answer).toBe('checking')
  expect(a1.calls.length).toBe(3)

  // A throwing atom write: the step still comes back, and nothing is thrown.
  isFailing = true
  const failed = await engine.step('a1', { toolUses: [readUse('hooks/w.ts')], answer: 'late' })
  isFailing = false
  expect(failed.result).toEqual(engine.answered.at(-1)!)
})

test('a step for an agent dropped meanwhile writes nothing', async ($, on) => {
  const writes = stateWrites(on, 'agents')
  world(on, repo('IN_REVIEW'))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  for (let i = 0; i <= 30; i++) await spawnPrompted($, `a${i}`, 'quorum:code-reviewer', 'Persona: Logic.')

  const from = writes.length
  await engine.step('a0', { toolUses: [readUse('hooks/x.ts')], answer: 'late', usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } })
  expect(writes.length - from).toBe(0)
  const all = lastAgents(writes)
  expect(all.length).toBe(30)
  expect(all.some(a => a.id === 'a0')).toBe(false)
})

test('a recorded agent\'s current call runs from its step\'s end until its next step, its end or its settle', async ($, on) => {
  const writes = stateWrites(on, 'agents')
  const seen = world(on, repo('IN_REVIEW'))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic.')
  await spawnPrompted($, 'a2', 'quorum:code-reviewer', 'Persona: Logic.')
  const since = (id: string) => lastAgents(writes).find(a => a.id === id)!.callSince

  // The world's clock reads 1000: a step that asks for a call starts it then.
  await engine.step('a1', { toolUses: [readUse('hooks/x.ts')] })
  expect(since('a1')).toBe(1000)
  // The next step ends it as the engine starts that step, and a step with no call starts none.
  let atStart: number | null | undefined
  await engine.step('a1', { answer: 'done reading' }, () => { atStart = since('a1') })
  expect(atStart).toBeNull()
  expect(since('a1')).toBeNull()
  // The agent's turn.complete ends it.
  await engine.step('a1', { toolUses: [readUse('hooks/y.ts')] })
  await endTurn($, 'answer', 'a1')
  expect(since('a1')).toBeNull()
  // settleAgents ends it for an agent the engine no longer lists.
  await engine.step('a2', { toolUses: [readUse('hooks/y.ts')] })
  expect(since('a2')).toBe(1000)
  seen.live = []
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(since('a2')).toBeNull()
})

test('reviewer reads are recorded for coverage', async ($, on) => {
  const writes = stateWrites(on, 'agents')
  world(on, repo('IN_REVIEW'))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await spawnPrompted($, 'c1', 'quorum:code-reviewer', 'Persona: Logic.')
  await spawnPrompted($, 'b1', 'quorum:builder', 'Task export-csv.')
  await spawnPrompted($, 'c2', 'quorum:pattern-auditor', 'Task export-csv.')
  const agent = (id: string) => lastAgents(writes).find(a => a.id === id)!

  await engine.step('c1', { toolUses: [readUse('hooks/a.ts'), { name: 'Grep', input: { pattern: 'x', path: 'hooks' } }, bashUse('cat bin/x'), bashUse('git diff main -- tests/b.ts'), readUse('hooks/a.ts')] })
  expect(agent('c1').reads).toEqual(['hooks/a.ts', 'hooks', 'bin/x', 'tests/b.ts'])
  expect(agent('c1').readsAll).toBe(false)
  await engine.step('c1', { toolUses: [bashUse('git diff abc123..HEAD')] })
  expect(agent('c1').readsAll).toBe(true)

  await engine.step('b1', { toolUses: [readUse('hooks/a.ts')] })
  expect(agent('b1').reads).toEqual([])

  await engine.step('c2', { toolUses: Array.from({ length: 250 }, (_, i) => readUse(`src/f${i}.ts`)) })
  expect(agent('c2').reads.length).toBe(200)
})

test('an ended agent\'s outcome is its report\'s first line', async ($, on) => {
  const writes = stateWrites(on, 'agents')
  // The task's worktree is /wt: its roots are the session root (/repo) and then /wt.
  const files: Record<string, string> = repo('IN_REVIEW')
  files['.tasks/export-csv/state.md'] = state('IN_REVIEW', 'worktree: /wt\n')
  const seen = world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const outcome = (id: string) => lastAgents(writes).find(a => a.id === id)!.outcome
  // The agent's row on the Agents tab, as one text.
  const drawn = async (id: string) => (await agentRow($, id)).map(r => r.text).join('\n')
  // A Bash call that names quorum-state makes the dashboard refresh.
  const refreshed = () => $.tool.call({ tool: 'Bash', command: 'quorum-state get status' })
  const LINE = 'Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING'

  // No run marker and the main turn still running: no refresh follows the agent's end, yet the report it wrote shows.
  await startTurn($)
  await spawnPrompted($, 'r1', 'quorum:code-reviewer', 'Persona: Logic.\nReport file: .tasks/x/review/logic.md\n')
  files['.tasks/x/review/logic.md'] = `${LINE}\n\n[IMPORTANT] app/report.py:42 — x\n`
  await endTurn($, 'answer', 'r1')
  await settle()
  expect(outcome('r1')).toBe(LINE)
  expect(await drawn('r1')).toContain(LINE)

  // A report missing at the agent's end reads as none, and the next refresh after it is written shows it.
  await spawnPrompted($, 'r2', 'quorum:code-reviewer', 'Persona: Logic.\nReport file: .tasks/x/review/arch.md')
  await endTurn($, 'answer', 'r2')
  await settle()
  expect(outcome('r2')).toBeNull()
  expect(await drawn('r2')).toContain('no report')
  files['.tasks/x/review/arch.md'] = 'Summary: 0 issues found. Ready to land.\n'
  await refreshed()
  expect(outcome('r2')).toBe('Summary: 0 issues found. Ready to land.')
  expect(await drawn('r2')).toContain('Summary: 0 issues found. Ready to land.')
  expect(await drawn('r2')).not.toContain('no report')

  // The session root's copy comes before the worktree's.
  await spawnPrompted($, 'r3', 'quorum:code-reviewer', 'Persona: Logic.\nReport file: .tasks/x/review/two.md')
  files['.tasks/x/review/two.md'] = 'Summary: A\n'
  files['/wt/.tasks/x/review/two.md'] = 'Summary: B\n'
  await endTurn($, 'answer', 'r3')
  await settle()
  expect(outcome('r3')).toBe('Summary: A')

  // A path save-report.sh's rule refuses is never kept, so never read.
  const bad = ['../etc/passwd', '.tasks/x/rd.md', 'C:/x/.tasks/a.md']
  files['.tasks/x/rd.md'] = 'Summary: never\n'
  for (const [i, path] of bad.entries()) {
    await spawnPrompted($, `bad${i}`, 'quorum:code-reviewer', `Persona: Logic.\nReport file: ${path}`)
    await endTurn($, 'answer', `bad${i}`)
  }
  await refreshed()
  await settle()
  for (const i of bad.keys()) expect(outcome(`bad${i}`)).toBeNull()
  for (const i of bad.keys()) expect(await drawn(`bad${i}`)).toContain('no report')
  expect(seen.fileReads.filter(p => p.endsWith('/etc/passwd') || p.endsWith('.tasks/x/rd.md') || p.endsWith('/x/.tasks/a.md'))).toEqual([])

  // With no task on show, the session root's report is read.
  delete files['.tasks/export-csv/state.md']
  await refreshed()
  await spawnPrompted($, 'r4', 'quorum:code-reviewer', 'Persona: Logic.\nReport file: .tasks/y/c.md')
  files['.tasks/y/c.md'] = 'Summary: C\n'
  await endTurn($, 'answer', 'r4')
  await settle()
  expect(outcome('r4')).toBe('Summary: C')
})

// The Agents pane as the terminal mounts it, at `columns` body columns.
const agentsAt = (columns = 50) => ({ ...PANE, requestId: 'quorum-agents', props: { ...PANE.props, title: 'Agents', bodyColumns: columns }, surface: 'terminal' }) as const
// What the Agents pane draws, in order.
async function agentsDrawn($: Engine, columns = 50): Promise<DrawnRow[]> {
  const pane = await $.ui.mount(agentsAt(columns))
  const rows = await drawnRows(pane)
  await pane.unmount()
  return rows
}
// One agent's row on the Agents pane: what is drawn after its `agent-row:<id>` Box and before the next row's.
async function agentRow($: Engine, id: string, columns = 50): Promise<DrawnRow[]> {
  const rows = await agentsDrawn($, columns)
  const from = rows.findIndex(r => r.type === 'Box' && r.key === `agent-row:${id}`)
  if (from < 0) return []
  const to = rows.findIndex((r, i) => i > from && r.type === 'Box' && (r.key ?? '').startsWith('agent-row:'))
  return rows.slice(from + 1, to < 0 ? undefined : to)
}
// A promise the test resolves when it chooses.
function gate() {
  let open = () => {}
  const promise = new Promise<void>(resolve => { open = resolve })
  return { promise, open: () => open() }
}
// A half of a surrogate pair standing alone: a character cut in half.
const HALF = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
const usage = (input_tokens: number, output_tokens: number) => ({ input_tokens, output_tokens, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 })

test('an Agents row shows role, model, time, tokens, call, trail and count', async ($, on) => {
  world(on, repo('IN_REVIEW'), '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // With no agent, the tab says none has run.
  expect((await agentsDrawn($)).map(r => r.text)).toContain('No Quorum agent has run yet')

  // A Logic reviewer spawned at 0 s makes 3 calls in a step ending at 10 s and 2 in one ending at 30 s; drawn at 42 s.
  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')
  await clock.set(10_000)
  await engine.step('a1', { toolUses: [{ name: 'Grep', input: { pattern: 'def write_rows' } }, { name: 'Glob', input: { pattern: '**/*.ts' } }, readUse('hooks/w.ts')], usage: usage(50_000, 10_000) })
  await clock.set(30_000)
  await engine.step('a1', { toolUses: [readUse('hooks/v.ts'), readUse('hooks/x.ts')], usage: usage(25_000, 5_000) })
  await clock.set(42_000)
  const row = await agentRow($, 'a1')
  const texts = row.filter(r => r.type === 'Text')
  // The head names the role with its persona's lens, as the Quorum tab does.
  expect(row.find(r => r.type === 'Button')?.text).toMatch(/^● ▸ Logic & edge cases$/)
  // Model, elapsed time, tokens in and out, and the call count.
  expect(texts.some(r => /^\s*opus · 42s · 90k tok · 5 calls$/.test(r.text))).toBe(true)
  // The current call, the 2 calls before it dim, and nothing older.
  expect(texts.some(r => /^\s*▸ Read hooks\/x\.ts$/.test(r.text))).toBe(true)
  const trail = texts.filter(r => r.dimColor === true && /^\s*(Read|Glob|Grep) /.test(r.text)).map(r => r.text.trim())
  expect(trail).toEqual(['Read hooks/w.ts', 'Read hooks/v.ts'])
  expect(texts.some(r => /Glob|Grep/.test(r.text))).toBe(false)
  // The current call runs from the end of the step that asked for it.
  expect(texts.some(r => /^\s*running 12s$/.test(r.text))).toBe(true)

  // A research agent's lens follows its role.
  await spawnPrompted($, 'r1', 'quorum:researcher', 'Lens: `docs`. Sub-question: about x. Budget: 8 tool calls.')
  expect((await agentRow($, 'r1')).find(r => r.type === 'Button')?.text).toMatch(/^● ▸ Researcher · docs$/)
})

test('Agents rows fit the pane at 38 and 120 columns', async ($, on) => {
  world(on, repo('IN_REVIEW'))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const wide = 'docs/表計算のエクスポート/😀報告書😀の一覧表計算のエクスポート😀.md'

  // A running agent: a 10,000-character Bash argument and wide paths in its calls, its trail and its answer.
  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')
  await engine.step('a1', { toolUses: [bashUse(`echo ${'x'.repeat(10_000)}`), readUse(wide), bashUse(`cat ${'表'.repeat(300)}`), readUse(wide)], answer: `${'表計算😀'.repeat(200)} ${'y'.repeat(5_000)}` })
  // An ended one with a lens as wide as it may be, and no report.
  await spawnPrompted($, 'a2', 'quorum:researcher', `Lens: ${'表計算'.repeat(20)}. Sub-question: x.`)
  await engine.step('a2', { toolUses: [readUse(wide)] })
  await endTurn($, 'answer', 'a2')

  // Both logs unfolded, so their lines are measured too; a fold stays as pressed across mounts.
  const pane = await $.ui.mount(agentsAt())
  await pane.press({ key: 'agent:a1' })
  await pane.press({ key: 'agent:a2' })
  await pane.unmount()
  for (const columns of [38, 120]) {
    const rows = await agentsDrawn($, columns)
    expect(rows.some(r => /^\s*answer:/.test(r.text))).toBe(true)
    for (const r of rows.filter(r => r.type === 'Text' || r.type === 'Button')) {
      expect({ columns, text: r.text, isWithin: cols(r.text) <= columns, isWhole: !HALF.test(r.text) }).toEqual({ columns, text: r.text, isWithin: true, isWhole: true })
    }
  }
})

test('an Agents row\'s facts wrap only between facts', async ($, on) => {
  world(on, repo('IN_REVIEW'), '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  on('agent.spawn', (_, e) => ({ model: 'claude-sonnet-5', agentId: e.tool_use_id }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // `sonnet · 1234s · 123k tok · 456 calls` is 37 cells, one more than the 36 a 38-column pane leaves after the indent.
  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic.')
  await engine.step('a1', { toolUses: Array.from({ length: 456 }, (_, i) => readUse(`f${i}.ts`)), usage: usage(100_000, 23_000) })
  await clock.set(1_234_000)
  const texts = (await agentRow($, 'a1', 38)).filter(r => r.type === 'Text').map(r => r.text)
  const at = texts.findIndex(t => /^\s*sonnet /.test(t))
  // Each fact stays whole on one line, and the ` ·` after a fact ends its line rather than starting the next.
  expect(texts.slice(at, at + 2).map(t => t.trim())).toEqual(['sonnet · 1234s · 123k tok ·', '456 calls'])
})

// The blind test read `▸ Bash cd "C:/Users/Sylvia/AppD…` and `Summary: 1 IMPORTANT, 1 NIT, 0 PR…` at 40 columns, and
// the head of a fold row with no `▸` or `▾`.
test('an Agents row draws its fold state and keeps its calls and outcome readable', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const COMMAND = 'cd "C:/Users/dev/scratch/blind-sales2" && git diff main..HEAD'
  // What the row shows of it: the command, without the leading `cd` and its folder.
  const SHOWN = 'git diff main..HEAD'
  const LINE = 'Summary: 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING'
  // A row's Text lines at 40 columns, each checked to fit, and their characters but spaces joined in order, since a
  // wrap may split a long word between lines.
  const words = async (id: string) => {
    const texts = (await agentRow($, id, 40)).filter(r => r.type === 'Text')
    for (const r of texts) expect({ text: r.text, isWithin: cols(r.text) <= 40 }).toEqual({ text: r.text, isWithin: true })
    return { texts, joined: texts.map(r => r.text).join('').replace(/\s/g, '') }
  }
  const bare = (text: string) => text.replace(/\s/g, '')

  // A running agent: a Write, a Read, then the Bash call it runs now.
  await spawnPrompted($, 'r1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')
  await engine.step('r1', { toolUses: [{ name: 'Write', input: { file_path: 'C:/Users/dev/scratch/out/report-summary.md' } }, readUse('a.ts'), bashUse(COMMAND)] })
  // The head draws its fold state, as every other fold row does.
  const head = async () => (await agentRow($, 'r1', 40)).find(r => r.type === 'Button')?.text
  expect(await head()).toMatch(/^● ▸ Logic & edge cases$/)
  // The current call shows whole: the command, its leading `cd` left out.
  expect((await words('r1')).joined).toContain(bare(`▸ Bash ${SHOWN}`))
  expect((await words('r1')).joined.includes('blind-sales2')).toBe(false)
  // A trail call too wide keeps its start and its end, so the file name shows.
  const trail = (await words('r1')).texts.filter(r => r.dimColor === true && /^\s+Write /.test(r.text)).map(r => r.text.trim())
  expect(trail[0]).toMatch(/^Write C:\/.*….*report-summary\.md$/)
  // Unfolded, the head says so and each logged call shows whole.
  const pane = await $.ui.mount(agentsAt(40))
  await pane.press({ key: 'agent:r1' })
  await pane.unmount()
  expect(await head()).toMatch(/^● ▾ Logic & edge cases$/)
  const log = (await words('r1')).joined
  expect(log).toContain(bare('1 Write C:/Users/dev/scratch/out/report-summary.md'))
  expect(log).toContain(bare(`3 Bash ${SHOWN}`))

  // An ended agent's outcome shows whole.
  await spawnPrompted($, 'e1', 'quorum:code-reviewer', 'Persona: Logic.\nReport file: .tasks/x/review/logic.md\n')
  files['.tasks/x/review/logic.md'] = `${LINE}\n`
  await endTurn($, 'answer', 'e1')
  await settle()
  expect((await words('e1')).joined).toContain(bare(LINE))
})

test('a call runs from its step\'s end and an agent goes quiet after 90 s', async ($, on) => {
  const seen = world(on, repo('IN_REVIEW'), '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const lines = async (id: string) => (await agentRow($, id)).filter(r => r.type === 'Text')
  const has = async (id: string, re: RegExp) => (await lines(id)).some(r => re.test(r.text))
  const quiet = async (id: string) => (await lines(id)).filter(r => /quiet/.test(r.text)).map(r => ({ text: r.text.trim(), color: r.color }))

  // A call asked at a step ending at 10 s reads `running 12s` at 22 s.
  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic.')
  await clock.set(10_000)
  await engine.step('a1', { toolUses: [readUse('hooks/x.ts')] })
  await clock.set(22_000)
  expect(await has('a1', /^\s*running 12s$/)).toBe(true)
  // It stops counting when the agent's next step starts.
  const held = gate()
  const next = engine.step('a1', { answer: 'reading', holdEnd: held.promise })
  await clock.settle()
  expect(await has('a1', /running/)).toBe(false)
  expect(await has('a1', /▸ \S/)).toBe(false)
  await clock.set(30_000)
  expect(await has('a1', /running/)).toBe(false)
  held.open()
  await next

  // A running agent whose last step ended at T with a call: quiet at T + 91 s, not at T + 89 s, in the warning colour.
  const T = 100_000
  await clock.set(T)
  await spawnPrompted($, 'q1', 'quorum:code-reviewer', 'Persona: Logic.')
  await engine.step('q1', { toolUses: [readUse('hooks/q.ts')] })
  await clock.set(T + 89_000)
  expect(await quiet('q1')).toEqual([])
  expect(await has('q1', /^\s*running 89s$/)).toBe(true)
  await clock.set(T + 91_000)
  expect(await quiet('q1')).toEqual([{ text: 'quiet 91s since Read', color: 'warning' }])
  // Quiet takes the running line's place.
  expect(await has('q1', /running/)).toBe(false)

  // A step that starts at T2 and streams a chunk at T2 + 80 s: quiet only from T2 + 170 s.
  const T2 = 300_000
  await clock.set(T2)
  const chunked = gate()
  const ending = gate()
  const step = engine.step('q1', { chunks: [{ kind: 'text', index: 0, text: 'still here' }], holdChunks: chunked.promise, holdEnd: ending.promise })
  await clock.settle()
  await clock.set(T2 + 80_000)
  chunked.open()
  await clock.settle()
  await clock.set(T2 + 169_000)
  expect(await quiet('q1')).toEqual([])
  await clock.set(T2 + 171_000)
  expect(await quiet('q1')).toEqual([{ text: 'quiet 91s since Read', color: 'warning' }])
  ending.open()
  await step

  // After the agent's turn.complete: no current call and no quiet, however long after.
  await engine.step('q1', { toolUses: [readUse('hooks/r.ts')] })
  await endTurn($, 'answer', 'q1')
  await clock.set(T2 + 600_000)
  expect(await has('q1', /▸ \S|quiet|running/)).toBe(false)

  // After settleAgents ends an agent the engine no longer lists: the same.
  await spawnPrompted($, 'q2', 'quorum:code-reviewer', 'Persona: Logic.')
  await engine.step('q2', { toolUses: [readUse('hooks/s.ts')] })
  await clock.set(T2 + 700_000)
  expect(await has('q2', /▸ \S/)).toBe(true)
  expect(await quiet('q2')).toEqual([{ text: 'quiet 100s since Read', color: 'warning' }])
  seen.live = []
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(await has('q2', /▸ \S|quiet|running/)).toBe(false)
})

test('a press unfolds an agent\'s last 20 calls and its answer', async ($, on) => {
  // Every $.store write, by key: the log is never stored there.
  const storeKeys: string[] = []
  const register = on as unknown as (event: string, hook: unknown) => void
  register('store.set', async (_: unknown, e: { key: string }, next: (e: unknown) => Promise<unknown>) => {
    storeKeys.push(e.key)
    return next(e)
  })
  const seen = world(on, repo('IN_REVIEW'))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('skill.prompt', (_, e) => ({ text: e.text }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // 25 calls over 5 steps; the last step's text is the latest answer.
  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')
  await engine.step('a1', { answer: 'Starting.' })
  for (let s = 0; s < 5; s++) {
    await engine.step('a1', { toolUses: Array.from({ length: 5 }, (_, i) => readUse(`src/f${s * 5 + i + 1}.ts`)), answer: s === 4 ? 'All 25 files read.' : '' })
  }
  const pane = await $.ui.mount(agentsAt())
  const label = async (id: string) => String((await pane.find({ type: 'Button', key: `agent:${id}` }))?.props.label ?? '')
  const texts = async () => (await pane.findAll({ type: 'Text' })).map(t => t.text)
  const log = async () => (await texts()).filter(t => /^\s*\d+ Read src\//.test(t)).map(t => t.trim())
  expect(await label('a1')).toMatch(/^Logic & edge cases, .*\bfolded$/)
  expect(await label('a1')).not.toMatch(/unfolded/)
  expect(await log()).toEqual([])

  // A press unfolds the last 20 calls in order, numbered, then the latest answer.
  await pane.press({ key: 'agent:a1' })
  expect(await label('a1')).toMatch(/^Logic & edge cases, .*\bunfolded$/)
  expect(await log()).toEqual(Array.from({ length: 20 }, (_, i) => `${i + 6} Read src/f${i + 6}.ts`))
  expect((await texts()).some(t => /^\s*answer: All 25 files read\.$/.test(t))).toBe(true)
  // A second press folds it.
  await pane.press({ key: 'agent:a1' })
  expect(await label('a1')).not.toMatch(/unfolded/)
  expect(await log()).toEqual([])
  expect((await texts()).some(t => /answer:/.test(t))).toBe(false)
  await pane.press({ key: 'agent:a1' })
  await pane.unmount()
  // Nothing of the run went to $.store or to a file.
  expect(storeKeys).toEqual([])
  expect(seen.writes).toEqual([])

  // A 31st agent drops the first, and its log with it.
  for (let i = 2; i <= 31; i++) await spawnPrompted($, `a${i}`, 'quorum:code-reviewer', 'Persona: Logic.')
  let rows = await agentsDrawn($)
  expect(rows.some(r => r.key === 'agent:a1')).toBe(false)
  expect(rows.some(r => /src\/f/.test(r.text))).toBe(false)

  // A /quorum:* command drops the ended agents and their logs; a running one stays.
  await engine.step('a2', { toolUses: [readUse('src/ended.ts')], answer: 'Ended.' })
  await endTurn($, 'answer', 'a2')
  const again = await $.ui.mount(agentsAt())
  await again.press({ key: 'agent:a2' })
  expect((await again.findAll({ type: 'Text' })).some(t => /^\s*1 Read src\/ended\.ts$/.test(t.text))).toBe(true)
  await again.unmount()
  await $.skill.prompt({ skill: 'quorum:build', text: 'the skill', pluginName: 'quorum' })
  rows = await agentsDrawn($)
  expect(rows.some(r => r.key === 'agent:a2')).toBe(false)
  expect(rows.some(r => /src\/ended\.ts|Ended\./.test(r.text))).toBe(false)
  expect(rows.some(r => r.key === 'agent:a3')).toBe(true)
  expect(storeKeys).toEqual([])
  expect(seen.writes).toEqual([])
})

test('the Agents tab never stores a secret', async ($, on) => {
  // Every value the dashboard stores in $.state, as written.
  const stored: string[] = []
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', { plugin: 'quorum' }, async (_: unknown, e: { value: unknown }, next: (e: unknown) => Promise<unknown>) => {
    stored.push(JSON.stringify(e.value))
    return next(e)
  })
  world(on, repo('IN_REVIEW'))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  const engine = stepEngine(on, $)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // The tokens are built here, so the repo's secret scan finds none in this file.
  const sk = 'sk-ant-' + 'api03-' + 'b'.repeat(40)
  const gh = 'ghp_' + 'c'.repeat(36)
  const tok = 'q7'.repeat(12)
  const secrets = ['sk-ant-', sk, 'ghp_', gh, tok]

  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic.')
  await engine.step('a1', {
    toolUses: [
      bashUse(`curl -H "Authorization: Bearer ${sk}" https://api.example.test/v1`),
      bashUse(`GITHUB_TOKEN=${gh} gh pr list`),
      { name: 'WebFetch', input: { url: `https://api.example.test/x?token=${tok}` } },
      readUse('/tmp/a b/c.ts'),
    ],
    answer: `The header held ${sk} in plain text.`,
  })
  const pane = await $.ui.mount(agentsAt(120))
  await pane.press({ key: 'agent:a1' })
  const drawn = (await pane.findAll({ type: 'Text' })).map(t => t.text).join('\n')
  await pane.unmount()

  expect(secrets.filter(s => stored.join('\n').includes(s))).toEqual([])
  expect(secrets.filter(s => drawn.includes(s))).toEqual([])
  // The masked calls and answer are drawn with the mask's mark; a path is kept as it is.
  expect(drawn).toContain('Authorization: ••••')
  expect(drawn).toContain('GITHUB_TOKEN=••••')
  expect(drawn).toContain('?token=••••')
  expect(drawn).toContain('The header held •••• in plain text.')
  expect(drawn).toContain('Read /tmp/a b/c.ts')
})

test('the round\'s reviewers show waiting, running, then their findings', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  const seen = world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const spawn = (id: string, subagentType: string, prompt: string) =>
    $.agent.spawn({ tool_use_id: id, prompt, description: id, subagentType, parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /Code review, round 2 of 3/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /reviewers 0\/2 replied/ })).toBeDefined()
  await pane.unmount()

  expect(seen.ticks).toBe(0)
  await spawn('a1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')
  expect(seen.ticks).toBe(1)
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /running 0s/ })).toBeDefined()
  await pane.unmount()

  // The skill saves the reply with Write, which re-reads the round.
  files['.tasks/export-csv/review/round-2/logic.md'] = SURVIVORS
  await $.turn.complete({ agentId: 'a1', turnId: 'x', answer: 'done', reason: 'answer', durationMs: 1, isAborted: false })
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/review/round-2/logic.md', content: SURVIVORS })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /reviewers 1\/2 replied/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✗ Logic & edge cases\s+✗1 n1$/ })).toBeDefined()
  await pane.unmount()

  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^reviewers 1\/2$/ })).toBeDefined()
  await band.unmount()

  // The first interval was cancelled when the agent finished, so the next agent starts a new one.
  await spawn('v1', 'quorum:verifier-voter', 'Task: export-csv.')
  expect(seen.ticks).toBe(2)

  files['.tasks/export-csv/review/round-2/votes.md'] = SURVIVORS
  files['.tasks/export-csv/review/round-2/survivors.md'] = SURVIVORS
  await $.tool.call({ tool: 'Bash', command: 'quorum-findings cap 2 votes.md > .tasks/export-csv/review/round-2/survivors.md' })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^✗ Verifier vote\s+kept ✗1 n1 → fix round$/ })).toBeDefined()
  await pane.unmount()
  // Each kept finding, as a row under its file with its mark, line, and Pattern Category, in the Files pane; opened,
  // a copy button for its location.
  pane = await $.ui.mount(filesOf({ ...PANE, surface: 'terminal' }))
  expect((await pane.find({ type: 'Button', key: 'export-csv:tree:app/report.py' }))?.text).toMatch(/^ {4}report\.py +✗1 {2}n1$/)
  expect((await pane.find({ type: 'Button', key: 'export-csv:tree:app/report.py:42#0' }))?.text).toMatch(/✗ :42 Unescaped CSV fields$/)
  await pane.press({ key: 'export-csv:tree:app/report.py:42#0' })
  await pane.press({ key: 'export-csv:tree:app/report.py:42#0:copy' })
  expect(seen.copied).toEqual(['app/report.py:42'])
  await pane.unmount()
})

test('a conditional reviewer that runs is in the roster and the count before it replies', async ($, on) => {
  // MEDIUM, code review round 2: logic and architecture always run in diff mode; tests runs too here, with no
  // reply yet. The blind test saw `reviewers 1/4` while five ran.
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await spawnPrompted($, 'l1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter.\nReport file: .tasks/export-csv/review/round-2/logic.md')
  await spawnPrompted($, 't1', 'quorum:code-reviewer', 'Persona: Test Adequacy Hunter.\nReport file: .tasks/export-csv/review/round-2/tests.md')
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^reviewers 0\/3 replied$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^● Test adequacy\s+running 0s$/ })).toBeDefined()
  await pane.unmount()
  let band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^reviewers 0\/3$/ })).toBeDefined()
  await band.unmount()

  // Its reply keeps it in the roster after it ends; an ended agent with no reply adds no row.
  files['.tasks/export-csv/review/round-2/tests.md'] = SURVIVORS
  await endTurn($, 'answer', 't1')
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/review/round-2/tests.md', content: SURVIVORS })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^reviewers 1\/3 replied$/ })).toBeDefined()
  await pane.unmount()
  await spawnPrompted($, 'a1', 'quorum:a11y-auditor', 'Report file: .tasks/export-csv/review/round-2/a11y.md')
  await endTurn($, 'answer', 'a1')
  band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^reviewers 1\/3$/ })).toBeDefined()
  await band.unmount()

  // Before round 1, as while the early blind test's a11y auditor runs, a running agent joins no roster.
  files['.tasks/export-csv/state.md'] = state('IN_REVIEW').replace('round: 2', 'round: 0')
  await $.tool.call({ tool: 'Bash', command: 'quorum-state get status' })
  await spawnPrompted($, 'a2', 'quorum:a11y-auditor', 'Report file: .tasks/export-csv/blind/a11y-1.md')
  band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^reviewers 0\/2$/ })).toBeDefined()
  await band.unmount()
})

test("a conditional reviewer that runs joins a standalone review's roster once its run has started", async ($, on) => {
  const id = 'review-abc1234'
  // A LOW standalone review with no task, so Logic is its only reviewer: picking its reviewers (run 0), then run 1
  // with Logic's reply in.
  const atRun = (run: number): Record<string, string> => ({
    '.git/HEAD': 'ref: refs/heads/main\n',
    [`.tasks/${id}/state.md`]: `---\nslug: ${id}\nkind: review\nrange: 1a2b3c4..b2b2b2b\nsession: sess-a\nrisk: LOW\nstatus: REVIEWING\nround: 0\n---\n${run > 0 ? '## Run 1 (1a2b3c4..b2b2b2b, LOW)\n' : ''}`,
    ...(run > 0 ? { [`.tasks/${id}/run-1/logic.md`]: NOTHING_KEPT } : {}),
  })
  const files = atRun(0)
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const bandCount = async () => {
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const text = (await band.find({ type: 'Text', text: /^reviewers \d+\/\d+$|^voter voting$/ }))?.text
    await band.unmount()
    return text
  }
  const cardCount = () => look($, p => p.find({ type: 'Text', text: /^reviewers \d+\/\d+ replied$/ }).then(r => r?.text))
  const tests = (n: number) => spawnPrompted($, `t${n}`, 'quorum:code-reviewer', `Persona: Test Adequacy Hunter.\nReport file: .tasks/${id}/run-1/tests.md`)

  // Picking the reviewers: a running reviewer joins no roster yet.
  expect(await bandCount()).toBe('reviewers 0/1')
  await tests(1)
  expect(await bandCount()).toBe('reviewers 0/1')
  await endTurn($, 'answer', 't1')

  // Run 1: the card and the band count a running reviewer before it replies.
  for (const k of Object.keys(files)) delete files[k]
  Object.assign(files, atRun(1))
  await $.tool.call({ tool: 'Write', file_path: `/repo/.tasks/${id}/state.md`, content: '' })
  // Logic, its only reviewer, has replied: the band moves on to the voter.
  expect(await cardCount()).toBe('reviewers 1/1 replied')
  expect(await bandCount()).toBe('voter voting')
  await tests(2)
  expect(await cardCount()).toBe('reviewers 1/2 replied')
  expect(await bandCount()).toBe('reviewers 1/2')
})

test("a running conditional reviewer joins its round's roster once", () => {
  const rv = (...roles: string[]) => roles.map(role => ({ role, findings: null }))
  const replied = { role: 'logic', findings: { important: 1, nit: 0, preExisting: 0 } }
  const rows: { kind: 'plan' | 'review' | 'standalone' | 'breakdown'; reviewers: ReturnType<typeof rv>; running: string[]; out: string[] }[] = [
    // A conditional reviewer (docs, tests, a11y, security) joins last, in that order, once.
    { kind: 'review', reviewers: rv('logic', 'architecture', 'patterns', 'docs'), running: ['a11y', 'tests', 'tests'], out: ['logic', 'architecture', 'patterns', 'docs', 'tests', 'a11y'] },
    { kind: 'plan', reviewers: rv('logic'), running: ['docs', 'security'], out: ['logic', 'docs', 'security'] },
    { kind: 'standalone', reviewers: rv('logic'), running: ['tests'], out: ['logic', 'tests'] },
    // Not a reviewer, or one already in the roster: no change.
    { kind: 'review', reviewers: rv('logic', 'docs'), running: ['voter', 'builder', 'docs', 'logic'], out: ['logic', 'docs'] },
    // A task breakdown's only conditional reviewer is security.
    { kind: 'breakdown', reviewers: rv('architecture', 'patterns'), running: ['tests', 'security'], out: ['architecture', 'patterns', 'security'] },
  ]
  for (const row of rows) expect({ ...row, out: withRunning(row.kind, row.reviewers, row.running).map(r => r.role) }).toEqual(row)
  // A reply stays as it was; a joined reviewer has none.
  expect(withRunning('review', [replied], ['tests'])).toEqual([replied, { role: 'tests', findings: null }])
})

test('an agent that runs again after its turn ended reads as running', async ($, on) => {
  // save-report.sh blocks a Quorum agent's first stop with no fresh report: its turn ends, and it goes on working.
  // The blind test saw `Agents tab  0 running · 26 done` and `○ Verifier vote  waiting` while the voter ran.
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files, '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  // Each tick of the running clock writes the time.
  const ticks = stateWrites(on, 'now')
  const engine = stepEngine(on, $)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const line = async (key: string) => look($, p => boxText(p, key))
  const voterRow = () => look($, p => p.find({ type: 'Text', text: /^. Verifier vote/ }).then(r => r?.text))
  await spawnPrompted($, 'v1', 'quorum:verifier-voter', 'Task: export-csv.\nReport file: .tasks/export-csv/review/round-2/votes.md')
  await endTurn($, 'answer', 'v1')
  expect(await line('summary:agents')).toMatch(/0 running · 1 done$/)

  await engine.step('v1', { toolUses: [readUse('/repo/app/report.py')] })
  expect(await line('summary:agents')).toMatch(/1 running · 0 done$/)
  expect(await voterRow()).toMatch(/^● Verifier vote\s+running/)
  const heads = (await agentsDrawn($)).filter(r => r.type === 'Button' && (r.key ?? '').startsWith('agent:')).map(r => r.text.slice(0, 2))
  expect(heads).toEqual(['● '])

  // Its next end ends it again.
  await endTurn($, 'answer', 'v1')
  expect(await line('summary:agents')).toMatch(/0 running · 1 done$/)

  // An agent whose report is read at its end, then steps again: the clock ticks again, a chunk it streams keeps it
  // from going quiet, and its next end reads the report it rewrote.
  const drawn = async (id: string) => (await agentRow($, id)).map(r => r.text).join('\n')
  await spawnPrompted($, 'r1', 'quorum:code-reviewer', 'Persona: Logic.\nReport file: .tasks/x/review/logic.md')
  await engine.step('r1', { toolUses: [readUse('/repo/app/report.py')] })
  files['.tasks/x/review/logic.md'] = 'Summary: first\n'
  await endTurn($, 'answer', 'r1')
  await clock.settle()
  expect(await drawn('r1')).toContain('Summary: first')
  let from = ticks.length
  await clock.advance(3000)
  expect(ticks.length).toBe(from)

  const T = clock.now()
  const chunked = gate()
  const ending = gate()
  const step = engine.step('r1', { chunks: [{ kind: 'text', index: 0, text: 'still here' }], holdChunks: chunked.promise, holdEnd: ending.promise })
  await clock.settle()
  from = ticks.length
  await clock.set(T + 80_000)
  expect(ticks.length).toBeGreaterThan(from)
  chunked.open()
  await clock.settle()
  await clock.set(T + 91_000)
  expect(await drawn('r1')).not.toMatch(/quiet/)
  ending.open()
  await step

  files['.tasks/x/review/logic.md'] = 'Summary: second\n'
  await endTurn($, 'answer', 'r1')
  await clock.settle()
  expect(await drawn('r1')).toContain('Summary: second')
})

test("repeated agents' rows name their stage and round", async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await spawnPrompted($, 'p1', 'quorum:planner', 'Report file: .tasks/export-csv/plan.md')
  await spawnPrompted($, 'l1', 'quorum:code-reviewer', 'Persona: Logic.\nReport file: .tasks/export-csv/plan-review/round-1/logic.md')
  await spawnPrompted($, 'p2', 'quorum:planner', 'Report file: .tasks/export-csv/plan.md')
  await spawnPrompted($, 'l2', 'quorum:code-reviewer', 'Persona: Logic.\nReport file: .tasks/export-csv/review/round-1/logic.md')
  const heads = (await agentsDrawn($, 80)).filter(r => r.type === 'Button' && (r.key ?? '').startsWith('agent:')).map(r => r.text.slice(4))
  expect(heads).toEqual(['planner · #1', 'Logic & edge cases · plan r1', 'planner · #2', 'Logic & edge cases · code r1'])
})

test('the pane opens with what the task is: title, goal, requirements, and what is out of scope', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // The ticket id moves out of the title, to the header's right.
  expect(await pane.find({ type: 'Text', text: /^Export customers as CSV$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^CARE-42$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Users can run export to get every customer as a CSV file\.$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^3 in rd\.md$/ })).toBeDefined()
  // Nothing wrong with the requirements yet, so they're folded until clicked.
  expect(await pane.find({ type: 'Text', text: /^○ 2  Commas are quoted$/ })).toBeUndefined()
  await pane.press({ key: 'toggle-requirements' })
  expect(await pane.find({ type: 'Text', text: /^○ 2  Commas are quoted$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^- No Excel output\.$/ })).toBeDefined()
  await pane.unmount()

  files['.tasks/export-csv/proof-build.md'] = PROOF
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/proof-build.md', content: PROOF })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // A failed requirement opens the section by itself.
  expect(await pane.find({ type: 'Text', text: /^2 of 3 met$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✗ 2  Commas are quoted$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✓ 3  Docs: add export to README\.md\.$/ })).toBeDefined()
  await pane.unmount()

  // The final proof's verdicts decide, with their evidence, even where every check passed.
  const FINAL = `${PROOF.replace('Result: 1 FAIL', 'Result: 1 FAIL').replace('| FAIL | 1 failed |', '| PASS | 1 passed |')}
## Requirements
| Req | Verdict | Evidence |
|---|---|---|
| 1 | MET | rows 1 pass; \`app/export.py:12\` is called from main() |
| 2 | PARTIAL | quotes commas, not quotes inside a field |
| 3 | MET | README.md:40 |
`
  files['.tasks/export-csv/proof-final.md'] = FINAL
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/proof-final.md', content: FINAL })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^2 of 3 met$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✗ 2  Commas are quoted  PARTIAL  quotes commas, not quotes inside a field$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✓ 1  export writes a CSV of every customer\.  rows 1 pass; app\/export\.py:12 is called from main\(\)$/ })).toBeDefined()
  await pane.unmount()
})

test('checks join eval.md with the latest proof', async ($, on) => {
  const files: Record<string, string> = repo('BUILDING')
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^3 not run yet$/ })).toBeDefined()
  await pane.unmount()

  files['.tasks/export-csv/proof-build.md'] = PROOF
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/proof-build.md', content: PROOF })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // A failed check opens Checks by itself, with a FAIL badge on its row.
  expect(await pane.find({ type: 'Text', text: /^4\/5 pass @ 1a2b3c4$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /proof-build.md at 1a2b3c4/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^ FAIL $/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^quotes commas$/ })).toBeDefined()
  expect(await pane.findAll({ type: 'Text', text: /^ PASS $/ })).toHaveLength(4)
  await pane.unmount()
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^checks 4\/5$/ })).toBeDefined()
  await band.unmount()
})

test('escalated_cause, stop_timeouts: a task with only timeouts shows the Stop-hook line in both places', async ($, on) => {
  expect(stopHookNote(0, 0)).toBe('')
  expect(stopHookNote(2, 0)).toBe('Stop hook blocked 2 times')
  expect(stopHookNote(0, 1)).toBe('Stop hook timed out 1 time')
  expect(stopHookNote(1, 3)).toBe('Stop hook blocked 1 time, timed out 3 times')
  const files: Record<string, string> = repo('BUILDING')
  files['.tasks/export-csv/state.md'] = state('BUILDING').replace('stop_blocks: 0', 'stop_blocks: 0\nstop_timeouts: 2')
  files['.tasks/export-csv/proof-build.md'] = PROOF
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // Wide enough that checksRow keeps the whole note beside `4/5 pass @ 1a2b3c4`.
  const pane = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 80 }, surface: 'terminal' })
  // The Checks row's note, and the open section's line.
  expect(await pane.find({ type: 'Text', text: /^\s*Stop hook timed out 2 times$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Stop hook timed out 2 times in a row$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /Stop hook blocked/ })).toBeUndefined()
  await pane.unmount()
})

test('a finished task with no proof file says so, shows the log, and hides stale Stop-hook blocks', async ($, on) => {
  const files: Record<string, string> = repo('AWAITING-HUMAN')
  files['.tasks/export-csv/state.md'] = state('AWAITING-HUMAN').replace('stop_blocks: 0', 'stop_blocks: 4')
    + '\n## Stage 7\nAll eval checks pass on 673fa13 (fast checks 117/117). Status set to AWAITING-HUMAN.\n'
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^no proof saved$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /proof-final.md is missing, so \/quorum:pr-draft will stop/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /Round log: All eval checks pass on 673fa13/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /not run yet/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /Stop hook blocked/ })).toBeUndefined()
  // The log says every check passed: requirements and checks are marked, muted, as reported.
  expect(await pane.find({ type: 'Text', text: /^3 reported passing$/ })).toBeDefined()
  await pane.press({ key: 'toggle-requirements' })
  expect(await pane.find({ type: 'Text', text: /^From the round log, not a saved proof$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✓ 2  Commas are quoted$/ })).toBeDefined()
  await pane.unmount()
})

test('a finished task shows its PR from GitHub, asking again only after the TTL or a gh pr command', async ($, on) => {
  const files: Record<string, string> = repo('AWAITING-HUMAN')
  files['.tasks/export-csv/pr.md'] = '## Summary\n'
  const seen = world(on, files)
  const calls: string[][] = []
  let answer = '[]'
  on('process.run', (_, e) => {
    calls.push([...e.argv])
    return { value: { exitCode: 0, stdout: answer, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(calls[0]).toEqual(['gh', 'pr', 'list', '--head', 'feat/export-csv', '--state', 'all', '--limit', '1', '--json', 'number,state,isDraft,url'])
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /pr\.md drafted, PR not opened yet$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Push the branch and open the PR/ })).toBeDefined()
  await pane.unmount()

  // An ordinary refresh within the TTL doesn't ask again.
  await $.tool.call({ tool: 'Bash', command: 'quorum-state get status' })
  await settle()
  expect(calls.length).toBe(1)

  answer = '[{"number":33807,"state":"OPEN","isDraft":false,"url":"https://github.com/o/r/pull/33807"}]'
  await $.tool.call({ tool: 'Bash', command: 'gh pr create --title "x" --body-file .tasks/export-csv/pr-body.md' })
  await settle()
  expect(calls.length).toBe(2)
  expect(seen.status).toEqual([undefined])
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // The number is the link, and the state follows it as a word, so "open" can't be read as the link's label.
  const link = await pane.find({ type: 'Link' })
  expect(link?.props).toMatchObject({ href: 'https://github.com/o/r/pull/33807', label: 'PR #33807' })
  expect(await pane.find({ type: 'Text', text: /^open$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^Get PR #33807 reviewed and merged$/ })).toBeDefined()
  await pane.press({ key: 'copy-pr' })
  expect(seen.copied).toEqual(['https://github.com/o/r/pull/33807'])
  await pane.unmount()

  answer = answer.replace('OPEN', 'MERGED')
  await $.tool.call({ tool: 'Bash', command: 'gh pr view 33807' })
  await settle()
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  // Merged: every stage's dot is ticked, and the PR stage it finished has no label left beside it.
  const dots = await band.findAll({ type: 'Text', text: /^[✓●○◆✗–]$/ })
  expect(dots.map(d => d.text).join('')).toBe('✓✓✓✓✓✓')
  expect(await band.find({ type: 'Text', text: /PR #33807/ })).toBeUndefined()
  await band.unmount()
  // Every stage done before the sweep sets MERGED: the badge reads merged, as at MERGED, not a running `no status`.
  expect(await bandBadge($, 140)).toMatchObject({ badge: ' merged ', color: 'success', buttons: ['▶ /quorum:retro', 'Dashboard'] })
  // The merged PR ticks the PR stage only: a task back in review keeps its own stage's label.
  await reload($, files, repo('IN_REVIEW'))
  await settle()
  expect(await bandRail($)).toBe('✓✓✓●○✓ Review 2/3')
})

test('a PR recorded in state.md is asked about by its URL, and shown even without gh', async ($, on) => {
  const files: Record<string, string> = repo('AWAITING-HUMAN')
  files['.tasks/export-csv/state.md'] = state('AWAITING-HUMAN', 'pr: https://github.com/o/r/pull/42\n')
  world(on, files)
  const calls: string[][] = []
  on('process.run', (_, e) => {
    calls.push([...e.argv])
    return { value: { exitCode: 1, stdout: '', stderr: 'gh: not logged in', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(calls[0]).toEqual(['gh', 'pr', 'view', 'https://github.com/o/r/pull/42', '--json', 'number,state,isDraft,url'])
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // Without gh the state is unknown: the linked number stands alone.
  expect((await pane.find({ type: 'Link' }))?.props).toMatchObject({ href: 'https://github.com/o/r/pull/42', label: 'PR #42' })
  expect(await pane.find({ type: 'Text', text: /^open$/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^Get PR #42 reviewed and merged$/ })).toBeDefined()
  await pane.unmount()
})

test('merged: isPrStage is false, and gh is never asked about its PR', async ($, on) => {
  expect(isPrStage('MERGED')).toBe(false)
  const files: Record<string, string> = repo('MERGED')
  files['.tasks/export-csv/state.md'] = state('MERGED', 'pr: https://github.com/o/r/pull/42\n')
  world(on, files)
  const calls: string[][] = []
  on('process.run', (_, e) => {
    calls.push([...e.argv])
    return { value: { exitCode: 0, stdout: '[]', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await pane.unmount()
  await $.tool.call({ tool: 'Bash', command: 'gh pr view 42' })
  await settle()
  expect(calls.filter(c => c[0] === 'gh')).toEqual([])
})

test('without gh, a finished task still says pr.md is drafted, and never claims no PR exists', async ($, on) => {
  const files: Record<string, string> = repo('AWAITING-HUMAN')
  files['.tasks/export-csv/pr.md'] = '## Summary\n'
  world(on, files)
  on('process.run', () => { throw new Error('gh: command not found') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /pr\.md drafted$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /not opened/ })).toBeUndefined()
  await pane.unmount()
})

test('a proof from before HEAD is flagged as possibly out of date', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  files['.tasks/export-csv/proof-build.md'] = PROOF
  files['.git/refs/heads/feat/export-csv'] = `1a2b3c4${'0'.repeat(33)}\n`
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^proof-build\.md at 1a2b3c4$/ })).toBeDefined()
  await pane.unmount()

  // A fix commit lands, packed this time.
  delete files['.git/refs/heads/feat/export-csv']
  files['.git/packed-refs'] = `${'9'.repeat(40)} refs/heads/feat/export-csv\n`
  await $.tool.call({ tool: 'Bash', command: 'quorum-state get round' })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^proof-build\.md ran at 1a2b3c4, before HEAD \(9999999\): these results may be out of date$/ })).toBeDefined()
  await pane.unmount()
})

// ---- The unmet requirement

// A task whose rd.md has these requirement titles, eval.md a check for each one but `unchecked`, and the given
// proofs. HEAD is `head`, by default the proofs' commit, 1a2b3c4….
const AT_HEAD = `1a2b3c4${'0'.repeat(33)}`
const rdWith = (titles: string[]) => `# Export customers as CSV\n\n- **Slug:** \`export-csv\`\n\n## Goal\nUsers can export.\n\n## Requirements\n${titles.map((t, i) => `${i + 1}. **${t}.** More words.\n`).join('')}\n## Non-goals\n- No Excel output.\n`
const evalWith = (n: number, unchecked: number[] = []) =>
  `# Eval\n\n## Task checks\n| # | Requirement | Command | Passes when |\n|---|---|---|---|\n${Array.from({ length: n }, (_, i) => i + 1).filter(i => !unchecked.includes(i)).map(i => `| ${i} | r${i} | \`check ${i}\` | ok |\n`).join('')}`
// A proof at 1a2b3c4: every check in `pass` passes and every one in `fail` fails; `verdicts` adds a final proof's table.
const proofWith = (pass: number[], fail: number[] = [], verdicts: Record<number, string> = {}) =>
  `Proof: export-csv at 1a2b3c4\nResult: ${fail.length} FAIL\n\n| # | Check | Result | Evidence |\n|---|---|---|---|\n| fast | bash .claude/hooks/verify-completion.sh | PASS | ok |\n${[...pass.map(i => [i, 'PASS']), ...fail.map(i => [i, 'FAIL'])].map(([i, r]) => `| ${i} | check ${i} | ${r} | x |\n`).join('')}${Object.keys(verdicts).length ? `\n## Requirements\n| Req | Verdict | Evidence |\n|---|---|---|\n${Object.entries(verdicts).map(([n, v]) => `| ${n} | ${v} | x |\n`).join('')}` : ''}`
const FOUR = ['Rows', 'Commas', 'Totals', 'Help']
function reqTask(status: string, o: { titles?: string[]; unchecked?: number[]; build?: string; final?: string; head?: string } = {}): Record<string, string> {
  const titles = o.titles ?? FOUR
  const files: Record<string, string> = {
    ...repo(status),
    '.git/refs/heads/feat/export-csv': `${o.head ?? AT_HEAD}\n`,
    '.tasks/export-csv/rd.md': rdWith(titles),
    '.tasks/export-csv/eval.md': evalWith(titles.length, o.unchecked),
  }
  if (o.build !== undefined) files['.tasks/export-csv/proof-build.md'] = o.build
  if (o.final !== undefined) files['.tasks/export-csv/proof-final.md'] = o.final
  return files
}
const REQS = 'toggle-requirements'

test('the Requirements row names the unmet requirement and is never green while one is unmet', async ($, on) => {
  const WIDE = { ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: 100 } }
  const files = reqTask('IN_REVIEW', { final: proofWith([1, 2, 3, 4], [], { 1: 'MET', 2: 'MET', 3: 'PARTIAL', 4: 'MET' }) })
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const color = async (pane: Drawn, summary: string) => (await pane.find({ type: 'Text', text: new RegExp(`^${summary}$`) }))?.props.color
  const row = async (pane: Drawn) => pane.find({ type: 'Button', key: REQS })

  // A final proof gives requirement 3 PARTIAL: red, named, and the fold opens by itself.
  let pane = await $.ui.mount(WIDE)
  expect(await color(pane, '3 of 4 met')).toBe('error')
  expect((await row(pane))?.text).toBe('▾ Requirements   3 of 4 met  R3 Totals unmet')
  expect((await row(pane))?.props.label).toBe('Requirements, 3 of 4 met, R3 Totals unmet, open')
  await pane.press({ key: REQS })
  expect((await row(pane))?.props.label).toBe('Requirements, 3 of 4 met, R3 Totals unmet, folded')
  await pane.unmount()

  // Two unmet: the first in rd.md order, and how many more.
  await reload($, files, reqTask('IN_REVIEW', { final: proofWith([1, 2, 3, 4], [], { 1: 'MET', 2: 'PARTIAL', 3: 'MISSING', 4: 'MET' }) }))
  pane = await $.ui.mount(WIDE)
  expect(await color(pane, '2 of 4 met')).toBe('error')
  expect((await row(pane))?.text).toContain('2 of 4 met  R2 Commas unmet, and 1 more')
  await pane.unmount()

  // No final proof, and a build proof's check for requirement 3 fails: unmet, but amber.
  await reload($, files, reqTask('IN_REVIEW', { build: proofWith([1, 2, 4], [3]) }))
  pane = await $.ui.mount(WIDE)
  expect(await color(pane, '3 of 4 met')).toBe('warning')
  expect((await row(pane))?.text).toContain('3 of 4 met  R3 Totals unmet')
  await pane.unmount()

  // None unmet, but requirement 4's check hasn't run: amber, and no unmet note.
  await reload($, files, reqTask('IN_REVIEW', { build: proofWith([1, 2, 3]) }))
  pane = await $.ui.mount(WIDE)
  expect(await color(pane, '3 of 4 met')).toBe('warning')
  expect((await row(pane))?.text).not.toContain('unmet')
  await pane.unmount()

  // Every requirement met: green.
  await reload($, files, reqTask('IN_REVIEW', { build: proofWith([1, 2, 3, 4]) }))
  pane = await $.ui.mount(WIDE)
  expect(await color(pane, '4 of 4 met')).toBe('success')
  expect((await row(pane))?.text).not.toContain('unmet')
  await pane.unmount()

  // A requirement with no check, and none unmet, keeps today's note.
  await reload($, files, reqTask('IN_REVIEW', { unchecked: [4], build: proofWith([1, 2, 3]) }))
  pane = await $.ui.mount(WIDE)
  expect(await color(pane, '3 of 4 met')).toBe('warning')
  expect((await row(pane))?.text).toContain('3 of 4 met  4 has no check')
  await pane.unmount()

  // A verdict for a requirement rd.md doesn't have is never looked at.
  await reload($, files, reqTask('IN_REVIEW', { final: proofWith([1, 2, 3, 4], [], { 1: 'MET', 2: 'MET', 3: 'MET', 4: 'MET', 9: 'PARTIAL' }) }))
  pane = await $.ui.mount(WIDE)
  expect(await color(pane, '4 of 4 met')).toBe('success')
  expect((await row(pane))?.text).not.toContain('unmet')
  await pane.unmount()

  // No proof: the summary reads as today, and the row is given no label, so it's read by its drawn words.
  await reload($, files, reqTask('IN_REVIEW'))
  pane = await $.ui.mount(WIDE)
  expect(await color(pane, '4 in rd\\.md')).toBe('inactive')
  expect((await row(pane))?.props.label).toBe('▸ Requirements   4 in rd.md')
  await pane.unmount()
})

test('the unmet requirement note keeps R, unmet and the count and never overflows', async ($, on) => {
  const LONG = `E${'x'.repeat(89)}`
  const twelve = (r10: string) => Array.from({ length: 12 }, (_, i) => (i === 9 ? r10 : i === 10 ? 'Other' : `Req ${i + 1}`))
  const upTo12 = (skip: number[]) => Array.from({ length: 12 }, (_, i) => i + 1).filter(i => !skip.includes(i))
  const files = reqTask('IN_REVIEW', { titles: twelve(LONG), build: proofWith(upTo12([10, 11]), [10, 11]) })
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // The note on its own line under the row (a Text's key isn't reported, so it's found by its text and its cut).
  const note = async (pane: Drawn) => (await pane.findAll({ type: 'Text' })).find(t => /^  R\d+ /.test(t.text) && t.props.wrap === 'truncate-end')?.text

  // (i) R10 and R11 unmet, R10's title 90 characters: the note moves under the row, its title cut.
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^10 of 12 met$/ })).toBeDefined()
  const row = (await pane.find({ type: 'Button', key: REQS }))?.text ?? ''
  expect(row).toBe('▾ Requirements   10 of 12 met')
  const under = (await note(pane)) ?? ''
  expect(under.startsWith('  R10 E')).toBe(true)
  for (const part of ['R10', '…', ' unmet', ', and 1 more']) expect(under).toContain(part)
  expect(under.endsWith(' unmet, and 1 more')).toBe(true)
  expect(cols(row)).toBeLessThanOrEqual(50)
  expect(cols(under)).toBeLessThanOrEqual(50)
  expect((await pane.find({ type: 'Button', key: REQS }))?.props.label).toBe(`Requirements, 10 of 12 met, R10 ${LONG} unmet, and 1 more, open`)
  await pane.unmount()

  // (ii) Only R10 unmet, title CSV: it fits beside the summary (19 columns of room, a 13-column note).
  await reload($, files, reqTask('IN_REVIEW', { titles: twelve('CSV'), build: proofWith(upTo12([10]), [10]) }))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^11 of 12 met$/ })).toBeDefined()
  expect((await pane.find({ type: 'Button', key: REQS }))?.text).toBe('▾ Requirements   11 of 12 met  R10 CSV unmet')
  expect(await note(pane)).toBeUndefined()
  await pane.unmount()

  // (iii) Every requirement unmet, R1's title 30 characters.
  await reload($, files, reqTask('IN_REVIEW', { titles: ['A'.repeat(30), 'B', 'C', 'D'], build: proofWith([], [1, 2, 3, 4]) }))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^0 of 4 met$/ })).toBeDefined()
  const all = (await note(pane)) ?? ''
  expect(all.startsWith('  R1 ')).toBe(true)
  expect(all.endsWith(' unmet, and 3 more')).toBe(true)
  expect(cols(all)).toBeLessThanOrEqual(50)
  await pane.unmount()

  // unmetNote directly, with R10 first and 1 more.
  const r10 = (title: string) => ({ n: '10', title })
  expect(unmetNote(r10('CSV'), 1, 60, 80)).toEqual({ beside: 'R10 CSV unmet, and 1 more', under: '' })
  expect(unmetNote(r10('Export the CSV files'), 1, 5, 80)).toEqual({ beside: '', under: 'R10 Export the CSV files unmet, and 1 more' })
  const cut = unmetNote(r10(LONG), 1, 5, 30)
  expect(cut.beside).toBe('')
  expect(cut.under.startsWith('R10 E')).toBe(true)
  expect(cut.under.endsWith(' unmet, and 1 more')).toBe(true)
  expect(cut.under).toContain('…')
  expect(cellWidth(cut.under)).toBe(30)
  expect(unmetNote(r10(LONG), 1, 5, 24).under).toBe('R10 E… unmet, and 1 more')
  expect(unmetNote(r10(LONG), 1, 5, 23).under).toBe('R10 unmet, and 1 more')
  expect(unmetNote(r10(LONG), 1, 5, 22).under).toBe('R10 unmet, and 1 more')
  expect(unmetNote(r10('CSV'), 0, 60, 80)).toEqual({ beside: 'R10 CSV unmet', under: '' })
})

test('from CONVERGED on a requirement unmet by a current proof shows on the stepper, the details line, the Now title and the band', async ($, on) => {
  const files = reqTask('CONVERGED', { build: proofWith([1, 2, 4], [3]) })
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // What the four places draw, and the Requirements row, with the project's files swapped for `next`.
  const look4 = async (next: Record<string, string>) => {
    await reload($, files, next)
    const pane = await $.ui.mount(ON_TERMINAL)
    const texts = await pane.findAll({ type: 'Text' })
    // The stepper's Review stage: its glyph, then its name and round.
    const review = texts.find(t => /^ ─ \S?Review( \d+\/\d+)?$/.test(t.text))
    const details = texts.find(t => /^converged with/.test(t.text))?.text
    const title = texts.find(t => t.text.startsWith('Now · '))?.text ?? ''
    const requirements = (await pane.find({ type: 'Button', key: REQS }))?.text ?? ''
    await pane.unmount()
    // At 160 columns the badge's words (`ready for blind test`) leave the problem whole.
    const band = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 160 }, surface: 'terminal' })
    // The problem, not the rail's ✗ (a failing final proof at HEAD draws one).
    const problem = (await band.findAll({ type: 'Text' })).find(t => t.props.color === 'error' && t.text !== GLYPH.stuck[0])?.text ?? ''
    await band.unmount()
    return { review: review?.text ?? '', reviewColor: review?.props.color, details, title, problem, requirements }
  }
  const unchanged = (r: Awaited<ReturnType<typeof look4>>) => {
    expect(r.review).not.toContain('!')
    expect(r.reviewColor).not.toBe('warning')
    expect(r.details).toBeUndefined()
    expect(r.title).not.toContain('unmet')
    expect(r.problem).not.toContain('unmet')
  }

  // A proof at HEAD fails requirement 3's check, in each status from CONVERGED on.
  for (const status of ['CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN']) {
    const r = await look4(reqTask(status, { build: proofWith([1, 2, 4], [3]) }))
    expect(r.review).toContain('!Review')
    expect(r.reviewColor).toBe('warning')
    expect(r.details?.startsWith('converged with requirement 3 unmet')).toBe(true)
    expect(r.title.endsWith(' · R3 unmet')).toBe(true)
    expect(r.problem.startsWith('R3 unmet')).toBe(true)
  }

  // Two unmet: counted.
  const two = await look4(reqTask('CONVERGED', { build: proofWith([1, 4], [2, 3]) }))
  expect(two.details?.startsWith('converged with 2 requirements unmet')).toBe(true)
  expect(two.title.endsWith(' · 2 unmet')).toBe(true)
  expect(two.problem.startsWith('2 unmet')).toBe(true)

  // Still in review: nothing changes.
  unchanged(await look4(reqTask('IN_REVIEW', { build: proofWith([1, 2, 4], [3]) })))

  // A stale proof doesn't count, whether a failing check or a PARTIAL verdict decides; the Requirements row still
  // names R3.
  const STALE = '9'.repeat(40)
  for (const status of ['CONVERGED', 'BLIND-TEST']) {
    const failing = await look4(reqTask(status, { build: proofWith([1, 2, 4], [3]), head: STALE }))
    unchanged(failing)
    expect(failing.requirements).toContain('R3 Totals unmet')
    const partial = await look4(reqTask(status, { final: proofWith([1, 2, 3, 4], [], { 1: 'MET', 2: 'MET', 3: 'PARTIAL', 4: 'MET' }), head: STALE }))
    unchanged(partial)
    expect(partial.requirements).toContain('R3 Totals unmet')
  }
  // That PARTIAL proof-final.md at HEAD counts.
  const partial = await look4(reqTask('CONVERGED', { final: proofWith([1, 2, 3, 4], [], { 1: 'MET', 2: 'MET', 3: 'PARTIAL', 4: 'MET' }) }))
  expect(partial.title.endsWith(' · R3 unmet')).toBe(true)
  expect(partial.problem.startsWith('R3 unmet')).toBe(true)

  // Every requirement met, one with no check only, or a verdict for a requirement rd.md doesn't have: nothing.
  unchanged(await look4(reqTask('CONVERGED', { build: proofWith([1, 2, 3, 4]) })))
  unchanged(await look4(reqTask('CONVERGED', { unchecked: [4], build: proofWith([1, 2, 3]) })))
  unchanged(await look4(reqTask('CONVERGED', { final: proofWith([1, 2, 3, 4], [], { 1: 'MET', 2: 'MET', 3: 'MET', 4: 'MET', 9: 'PARTIAL' }) })))
})

// ---- The Checks row's commit

// A task with 23 requirements, each with a check, and a build proof at `rev` passing every one but `fail`, so its
// Checks reads `P/24 pass` with the verify-completion row. HEAD is `head`; nothing is pending unless `pending`.
const CHECKS = 'toggle-checks'
const TWENTY_THREE = Array.from({ length: 23 }, (_, i) => `Req ${i + 1}`)
function checksTask(status: string, rev: string, head: string, o: { fail?: number[]; pending?: boolean; noRev?: boolean } = {}): Record<string, string> {
  const fail = o.fail ?? []
  const proof = proofWith(TWENTY_THREE.map((_, i) => i + 1).filter(i => !fail.includes(i)), fail)
  const files = reqTask(status, { titles: TWENTY_THREE, head, build: o.noRev ? proof.replace(/^Proof: .*\n/, '') : proof.replace('at 1a2b3c4', `at ${rev}`) })
  if (!o.pending) files['.tasks/export-csv/state.md'] = state(status).replace('pending_findings: ["app/report.py:42"]', 'pending_findings: []')
  return files
}

test('the Checks summary names the commit the proof ran on', async ($, on) => {
  const EB = `eb6c1c1${'0'.repeat(33)}`
  const files = checksTask('BUILDING', 'eb6c1c1', EB)
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const look = async (next: Record<string, string>) => {
    await reload($, files, next)
    const pane = await $.ui.mount(ON_TERMINAL)
    const texts = await pane.findAll({ type: 'Text' })
    const summary = texts.find(t => /^\d+\/\d+ pass/.test(t.text))
    const row = await pane.find({ type: 'Button', key: CHECKS })
    await pane.unmount()
    return { summary: summary?.text, color: summary?.props.color, text: row?.text ?? '', label: row?.props.label }
  }

  // Every check passes at HEAD and nothing is pending, so the fold is folded.
  let r = await look(checksTask('BUILDING', 'eb6c1c1', EB))
  expect(r.summary).toBe('24/24 pass @ eb6c1c1')
  expect(r.color).toBe('success')
  expect(r.label).toBe('Checks, 24 of 24 pass at eb6c1c1, folded')

  // A 12-character rev, and a 40-character one equal to HEAD, show their first 7.
  r = await look(checksTask('BUILDING', 'eb6c1c100000', EB))
  expect(r.summary).toBe('24/24 pass @ eb6c1c1')
  expect(r.color).toBe('success')
  r = await look(checksTask('BUILDING', EB, EB))
  expect(r.summary).toBe('24/24 pass @ eb6c1c1')
  expect(r.label).toBe('Checks, 24 of 24 pass at eb6c1c1, folded')

  // An upper-case rev at HEAD isn't stale (isStaleProof lower-cases it), and shows as written.
  r = await look(checksTask('BUILDING', 'EB6C1C1', EB))
  expect(r.summary).toBe('24/24 pass @ EB6C1C1')
  expect(r.color).toBe('success')
  expect(r.text).not.toContain('stale')

  // No `Proof: … at` line: no commit to name.
  r = await look(checksTask('BUILDING', '', EB, { noRev: true }))
  expect(r.summary).toBe('24/24 pass')
  expect(r.label).toBe('Checks, 24 of 24 pass, folded')

  // At the handoff with no proof-final.md: as today, and the row is given no label, so it's read by its drawn words.
  await reload($, files, reqTask('AWAITING-HUMAN', { titles: TWENTY_THREE }))
  const pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^no proof saved$/ })).toBeDefined()
  const row = await pane.find({ type: 'Button', key: CHECKS })
  expect(row?.text).toContain('no proof saved  proof-final.md missing')
  expect(row?.text).not.toContain('@')
  expect(row?.props.label).toBe(row?.text)
  await pane.unmount()

  // checksRow directly.
  const NOTE = 'proof older than HEAD'
  expect(checksRow('24/24 pass', 'eb6c1c1', false, NOTE, 60)).toEqual({ summary: '24/24 pass @ eb6c1c1', note: NOTE })
  const b = checksRow('24/24 pass', 'eb6c1c1', true, NOTE, 40)
  expect(b.summary).toBe('24/24 pass @ eb6c1c1 · stale')
  expect(cellWidth(b.note)).toBe(10)
  expect(b.note.endsWith('…')).toBe(true)
  expect(checksRow('24/24 pass', 'eb6c1c1', true, NOTE, 36)).toEqual({ summary: '24/24 pass @ eb6c1c1 · stale', note: 'proof…' })
  expect(checksRow('24/24 pass', 'eb6c1c1', true, NOTE, 35)).toEqual({ summary: '24/24 pass @ eb6c1c1 · stale', note: '' })
  expect(checksRow('24/24 pass', 'eb6c1c1', true, NOTE, 33)).toEqual({ summary: '24/24 pass @ eb6c1c1 · stale', note: '' })
  expect(checksRow('24/24 pass', 'eb6c1c1', true, NOTE, 23)).toEqual({ summary: '24/24 pass @ e… · stale', note: '' })
  expect(checksRow('24/24 pass', 'eb6c1c1', true, NOTE, 22)).toEqual({ summary: '24/24 pass · stale', note: '' })
  expect(checksRow('24/24 pass', 'eb6c1c1', true, NOTE, 20)).toEqual({ summary: '24/24 pass · stale', note: '' })
  expect(checksRow('24/24 pass', 'eb6c1c100000', false, '', 60)).toEqual({ summary: '24/24 pass @ eb6c1c1', note: '' })
  expect(checksRow('24/24 pass', '', false, '', 60)).toEqual({ summary: '24/24 pass', note: '' })
})

test('a stale proof reads as stale in the summary, the badges and the band, and fits', async ($, on) => {
  const WIDE = { ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: 100 } }
  const STALE = '9'.repeat(40)
  const files = checksTask('BUILDING', '1a2b3c4', STALE)
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const look = async (next: Record<string, string>, at: typeof ON_TERMINAL | typeof WIDE = WIDE) => {
    await reload($, files, next)
    const pane = await $.ui.mount(at)
    const texts = await pane.findAll({ type: 'Text' })
    const summary = texts.find(t => /^\d+\/\d+ pass/.test(t.text))
    const row = await pane.find({ type: 'Button', key: CHECKS })
    if ((row?.props.label as string | undefined)?.endsWith(', folded')) await pane.press({ key: CHECKS })
    const pass = (await pane.findAll({ type: 'Text' })).filter(t => t.text === ' PASS ').map(t => t.props.backgroundColor)
    const fail = (await pane.findAll({ type: 'Text' })).filter(t => t.text === ' FAIL ').map(t => t.props.backgroundColor)
    const warning = (await pane.findAll({ type: 'Text' })).find(t => / ran at .*: these results may be out of date$/.test(t.text))?.text
    await pane.unmount()
    const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
    // The dim progress, not the rail's ` Build · checks failing` label (a FAIL row draws it).
    const progress = (await band.findAll({ type: 'Text' })).find(t => t.props.dimColor === true && /(^| · )checks \S+$/.test(t.text))?.text
    await band.unmount()
    return { summary: summary?.text, color: summary?.props.color, text: row?.text ?? '', label: row?.props.label, pass, fail, warning, progress }
  }

  // Every check passes, at a commit before HEAD: stale, amber, muted badges.
  let r = await look(checksTask('BUILDING', '1a2b3c4', STALE))
  expect(r.summary).toBe('24/24 pass @ 1a2b3c4 · stale')
  expect(r.color).toBe('warning')
  expect(r.text).toBe('▾ Checks         24/24 pass @ 1a2b3c4 · stale  proof older than HEAD')
  expect(r.label).toBe('Checks, 24 of 24 pass at 1a2b3c4, stale, proof older than HEAD, open')
  expect(r.warning).toBe('proof-build.md ran at 1a2b3c4, before HEAD (9999999): these results may be out of date')
  expect(r.pass).toHaveLength(24)
  expect(r.pass).not.toContain('success')
  expect(r.progress?.endsWith('checks stale')).toBe(true)

  // One fails: red, and its FAIL badge keeps its colour.
  r = await look(checksTask('BUILDING', '1a2b3c4', STALE, { fail: [23] }))
  expect(r.summary).toBe('23/24 pass @ 1a2b3c4 · stale')
  expect(r.color).toBe('error')
  expect(r.pass).toHaveLength(23)
  expect(r.pass).not.toContain('success')
  expect(r.fail).toEqual(['error'])
  expect(r.progress?.endsWith('checks stale')).toBe(true)

  // At 50 columns the note gives way, and the row keeps pass and stale within the card.
  r = await look(checksTask('BUILDING', '1a2b3c4', STALE), ON_TERMINAL)
  expect(cols(r.text)).toBeLessThanOrEqual(50)
  expect(r.text).toContain('pass')
  expect(r.text).toContain('stale')
  expect(r.label).toBe('Checks, 24 of 24 pass at 1a2b3c4, stale, proof older than HEAD, open')

  // The same proof at HEAD: green badges, and the band counts.
  r = await look(checksTask('BUILDING', '1a2b3c4', AT_HEAD))
  expect(r.summary).toBe('24/24 pass @ 1a2b3c4')
  expect(r.color).toBe('success')
  expect(r.pass).toHaveLength(24)
  expect(r.pass.every(c => c === 'success')).toBe(true)
  expect(r.progress?.endsWith('checks 24/24')).toBe(true)
})

test('merged: expectedProof is proof-final.md and the proof is never stale', async ($, on) => {
  expect(expectedProof('MERGED', 5)).toBe('proof-final.md')
  // A final proof at 1a2b3c4 and HEAD well past it, as after a merge: no stale mark anywhere.
  const WIDE = { ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: 100 } }
  const proof = proofWith(TWENTY_THREE.map((_, i) => i + 1))
  world(on, reqTask('MERGED', { titles: TWENTY_THREE, head: '9'.repeat(40), final: proof }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(WIDE)
  const row = await pane.find({ type: 'Button', key: CHECKS })
  if ((row?.props.label as string | undefined)?.endsWith(', folded')) await pane.press({ key: CHECKS })
  const texts = await pane.findAll({ type: 'Text' })
  expect(texts.find(t => /^\d+\/\d+ pass/.test(t.text))?.text).toBe('24/24 pass @ 1a2b3c4')
  expect(texts.some(t => t.text.includes('· stale'))).toBe(false)
  expect(texts.some(t => t.text.includes('proof older than HEAD'))).toBe(false)
  expect(texts.some(t => /these results may be out of date/.test(t.text))).toBe(false)
  await pane.unmount()
})

test('the spec and blind-test stages show their own reports', async ($, on) => {
  const files: Record<string, string> = repo('DRAFT-AWAITING-VISUAL-SIGNOFF')
  files['.tasks/export-csv/spec-review/feasibility.md'] = 'Summary: 0 issues found. Ready to build.\n'
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /3 requirements in rd.md · 3 checks in eval.md/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✓ Feasibility critic\s+clean$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^○ Spec improver\s+waiting$/ })).toBeDefined()
  await pane.unmount()

  files['.tasks/export-csv/state.md'] = state('BLIND-TEST').replace('blind_runs: 0', 'blind_runs: 1')
  files['.tasks/export-csv/blind/blind-1.md'] = BLIND
  files['.tasks/export-csv/blind/triage-1.md'] = TRIAGE
  await $.tool.call({ tool: 'Bash', command: 'quorum-state set status BLIND-TEST' })
  pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /Blind test, run 1/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /did not reach the goal · 1 blocker · 2 friction/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /1 item caused by this change/ })).toBeDefined()
  await pane.unmount()
})

test('a reload marks agents the engine no longer runs as finished', async ($, on) => {
  const seen = world(on, repo('IN_REVIEW'))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const spawn = (description: string) => $.agent.spawn({ tool_use_id: description, prompt: 'fix', description, subagentType: 'quorum:builder', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  await spawn('gone')
  await spawn('alive')
  seen.live = ['alive']

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await pane.find({ type: 'Text', text: /^1 running · 1 done$/ })).toBeDefined()
  await pane.unmount()
  // The Agents pane draws the two builders, oldest first: `gone` ended, `alive` still running.
  const heads = (await agentsDrawn($)).filter(r => r.type === 'Button' && (r.key ?? '').startsWith('agent:')).map(r => r.text.slice(0, 2))
  expect(heads).toEqual(['✓ ', '● '])
})

describe('findings tree helpers', () => {
  // A round's survivors.md, from `[TAG] loc — Pattern Category: title` lines.
  const kept = (...lines: string[]) => `Summary: ${lines.length} kept\n\n${lines.map(l => `${l}\n`).join('')}`
  const imp = (loc: string, title = 'Unescaped CSV fields') => `[IMPORTANT] ${loc} — Pattern Category: ${title}`
  const nit = (loc: string, title = 'Naming') => `[NIT] ${loc} — Pattern Category: ${title}`
  const pre = (loc: string, title = 'Old debt') => `[PRE-EXISTING] ${loc} — Pattern Category: ${title}`
  const ELSEWHERE = nit('lib/z.py:5')
  const rounds = (...texts: string[]) => texts.map((t, i) => roundKept(i + 1, t, '', null))
  const runs = (ends: string[], ...texts: string[]) => texts.map((t, i) => roundKept(i + 1, t, '', ends[i] ?? null))
  const states = (v: FindingsView | null) => (v?.findings ?? []).map(f => `${f.state} ${f.path}:${f.line} r${f.round}${f.fixedBy === null ? '' : `>${f.fixedBy}`}`)
  // Width as the terminal draws it: code points, a Private Use Area icon or an East Asian wide or fullwidth character as 2.
  const width = (text: string) => [...text].reduce((n, c) => n + (TWO_CELLS.test(c) ? 2 : 1), 0)
  const rowText = (r: TreeRow) => r.parts.map(p => p.text).join('')
  const finding = (path: string, line: number | null, tag: TreeFinding['tag'], title: string, extra: Partial<TreeFinding> = {}): TreeFinding =>
    ({ path, line, tag, title, confidence: null, security: null, state: 'open', round: 1, fixedBy: null, ...extra })
  const view = (findings: TreeFinding[], extra: Partial<FindingsView> = {}): FindingsView => ({ unit: 'round', round: 1, kept: findings.length, dropped: 0, findings, ...extra })
  const opts = (extra: Partial<Parameters<typeof treeRows>[1]> = {}) => ({ scope: 's', width: 46, icons: false, isHigh: false, folds: {}, ...extra })

  test('repoPath joins ./, roots at a boundary, longest first, and backslashes', () => {
    const roots = ['/repo', '/repo/.claude/worktrees/export-csv', 'C:/repo']
    for (const loc of ['./app/x.py', 'app/x.py', '/repo/app/x.py', '/repo/.claude/worktrees/export-csv/app/x.py', 'C:\\repo\\app\\x.py']) {
      expect(repoPath(loc, roots)).toBe('app/x.py')
    }
    expect(repoPath('/repo2/app/x.py', roots)).toBe('/repo2/app/x.py')
    // Longest first: /repo never eats the worktree's own prefix.
    expect(repoPath('/repo/.claude/worktrees/s/app/x.py', ['/repo', '/repo/.claude/worktrees/s'])).toBe('app/x.py')
    // A backslash root, a trailing slash, and an empty root.
    expect(repoPath('D:\\work\\src\\a.ts', ['D:\\work\\', ''])).toBe('src/a.ts')
    expect(splitLoc('C:/repo/app/x.py:13')).toEqual({ path: 'C:/repo/app/x.py', line: 13 })
    expect(splitLoc('')).toEqual({ path: '', line: null })
    expect(disputeDrops('DROP [IMPORTANT] ./app/x.py:3 — (b) handled\nDROP [NIT] a.py:1 — style\nKEEP [IMPORTANT] b.py:2 — real\n')).toEqual(['./app/x.py:3'])
    const log = `---\nrange: a..f\n---\n## Run 1 (a..b, MEDIUM)\n## Run 2 (a..c, HIGH)\n`
    expect(runEnds(log, 3, 'a..d')).toEqual({ 1: 'b', 2: 'c', 3: 'd' })
    expect(runEnds(log, 2, 'a..d')).toEqual({ 1: 'b', 2: 'c' })
  })

  test('trackFindings pairs by path and category at any severity, nearest line first', () => {
    expect(trackFindings([], [], 'round')).toBeNull()
    // The line moved: still open, at its new line.
    expect(states(trackFindings(rounds(kept(imp('app/x.py:3')), kept(imp('app/x.py:6'))), [], 'round'))).toEqual(['open app/x.py:6 r2'])
    // The severity changed: open at the new severity, never fixed.
    const nitNow = trackFindings(rounds(kept(imp('app/x.py:3')), kept(nit('app/x.py:3', 'unescaped  CSV Fields'))), [], 'round')
    expect(states(nitNow)).toEqual(['open app/x.py:3 r2'])
    expect(nitNow?.findings[0]?.tag).toBe('NIT')
    // Two kept, one left: the kept one pairs with the nearest line, so :3 is the fixed one.
    expect(states(trackFindings(rounds(kept(imp('app/x.py:3'), imp('app/x.py:9')), kept(imp('app/x.py:8'))), [], 'round')))
      .toEqual(['fixed app/x.py:3 r1>2', 'open app/x.py:8 r2'])
    // Another path, or another category, is another finding.
    expect(states(trackFindings(rounds(kept(imp('app/x.py:3')), kept(imp('app/y.py:3'), imp('app/x.py:3', 'Other'))), [], 'round')))
      .toEqual(['fixed app/x.py:3 r1>2', 'open app/x.py:3 r2', 'open app/y.py:3 r2'])
  })

  test('trackFindings decides fixed and dropped against the round on show', () => {
    // Kept in rounds 1 and 3 but not 2: it came back, so it's open.
    expect(states(trackFindings(rounds(kept(imp('app/x.py:3')), kept(ELSEWHERE), kept(imp('app/x.py:3'), ELSEWHERE)), [], 'round')))
      .toEqual(['open app/x.py:3 r3', 'open lib/z.py:5 r3'])
    // IMPORTANT in rounds 1 and 2, gone in 3.
    expect(states(trackFindings(rounds(kept(imp('app/x.py:3')), kept(imp('app/x.py:3')), kept(ELSEWHERE)), [], 'round')))
      .toEqual(['fixed app/x.py:3 r2>3', 'open lib/z.py:5 r3'])
    // IMPORTANT in round 1, a NIT in round 2, gone in 3: the round is the last that kept it as IMPORTANT.
    const demoted = trackFindings(rounds(kept(imp('app/x.py:3')), kept(nit('app/x.py:3', 'Unescaped CSV fields')), kept(ELSEWHERE)), [], 'round')
    expect(states(demoted)).toEqual(['fixed app/x.py:3 r1>3', 'open lib/z.py:5 r3'])
    expect(demoted?.findings[0]?.tag).toBe('IMPORTANT')
    // Fixed by round 2, shown under round 3: fixedBy is the round after the last that kept it.
    expect(states(trackFindings(rounds(kept(imp('app/x.py:3'), ELSEWHERE), kept(ELSEWHERE), kept(ELSEWHERE)), [], 'round')))
      .toEqual(['fixed app/x.py:3 r1>2', 'open lib/z.py:5 r3'])
    // A NIT that goes away is let go.
    expect(states(trackFindings(rounds(kept(nit('app/x.py:3')), kept(ELSEWHERE)), [], 'round'))).toEqual(['open lib/z.py:5 r2'])
    // The round on show kept nothing: only the fixed findings stay.
    const none = trackFindings(rounds(kept(imp('app/x.py:3'), ELSEWHERE), 'Summary: 0 issues found. Ready to land.\n'), [], 'round')
    expect(states(none)).toEqual(['fixed app/x.py:3 r1>2'])
    expect(none?.kept).toBe(0)
    expect(none?.round).toBe(2)

    // Runs: a fix counts only across runs over a different range end.
    expect(states(trackFindings(runs(['b', 'b', 'c'], kept(imp('app/x.py:3'), ELSEWHERE), kept(ELSEWHERE), kept(ELSEWHERE)), [], 'run')))
      .toEqual(['fixed app/x.py:3 r1>3', 'open lib/z.py:5 r3'])
    expect(states(trackFindings(runs(['b', 'c', 'c'], kept(imp('app/x.py:3'), ELSEWHERE), kept(ELSEWHERE), kept(ELSEWHERE)), [], 'run')))
      .toEqual(['fixed app/x.py:3 r1>2', 'open lib/z.py:5 r3'])
    expect(states(trackFindings(runs(['b', 'c', 'd'], kept(imp('app/x.py:3'), ELSEWHERE), kept(ELSEWHERE), kept(ELSEWHERE)), [], 'run')))
      .toEqual(['fixed app/x.py:3 r1>2', 'open lib/z.py:5 r3'])
    // Last kept by run 2, over the same end as run 3: the same code, so it's let go.
    expect(states(trackFindings(runs(['b', 'c', 'c'], kept(imp('app/x.py:3'), ELSEWHERE), kept(imp('app/x.py:3'), ELSEWHERE), kept(ELSEWHERE)), [], 'run')))
      .toEqual(['open lib/z.py:5 r3'])
    // A short SHA and its full form are the same end.
    expect(states(trackFindings(runs(['1a2b3c4', '1a2b3c4'.padEnd(40, '0')], kept(imp('app/x.py:3'), ELSEWHERE), kept(ELSEWHERE)), [], 'run')))
      .toEqual(['open lib/z.py:5 r2'])
    expect(trackFindings(runs(['b', 'c'], kept(imp('app/x.py:3')), kept(ELSEWHERE)), [], 'run')?.unit).toBe('run')

    // A drop in an earlier round, written another way, joins its finding: dropped, not fixed.
    const earlier = trackFindings([roundKept(1, kept(imp('app/x.py:3')), 'DROP [IMPORTANT] /repo/app/x.py:3 — (b) handled', null), roundKept(2, kept(ELSEWHERE), '', null)], ['/repo'], 'round')
    expect(states(earlier)).toEqual(['dropped app/x.py:3 r1', 'open lib/z.py:5 r2'])
    expect(earlier?.dropped).toBe(0)
    // A drop in the round on show wins over open, and the view counts it.
    const own = trackFindings([roundKept(1, kept(imp('app/x.py:3'), ELSEWHERE), 'DROP [IMPORTANT] ./app/x.py:3 — (b) handled\n', null)], ['/repo'], 'round')
    expect(states(own)).toEqual(['dropped app/x.py:3 r1', 'open lib/z.py:5 r1'])
    expect(own?.dropped).toBe(1)
    expect(own?.kept).toBe(2)
  })

  test('treeRows merges single-child folders, splits where they branch, sorts, rolls up, and cuts to width', () => {
    const v = view([
      finding('z.ts', 1, 'PRE-EXISTING', 'Old debt'),
      finding('a/b/d/y.ts', 2, 'NIT', 'Naming'),
      finding('a/b/c/x.ts', 3, 'IMPORTANT', 'Unescaped CSV fields'),
      finding('b.ts', 4, 'NIT', 'Spacing'),
    ])
    const rows = treeRows(v, opts())
    expect(rows.filter(r => r.kind !== 'finding').map(r => r.key)).toEqual(['s:tree:a/b/', 's:tree:a/b/c/', 's:tree:a/b/c/x.ts', 's:tree:a/b/d/', 's:tree:a/b/d/y.ts', 's:tree:b.ts', 's:tree:z.ts'])
    expect(rows.some(r => r.key === 's:tree:a/')).toBe(false)
    // Files with open findings start open; findings start folded.
    expect(rows.filter(r => r.kind === 'finding').map(r => r.key)).toEqual(['s:tree:a/b/c/x.ts:3#0', 's:tree:a/b/d/y.ts:2#0', 's:tree:b.ts:4#0', 's:tree:z.ts:1#0'])
    const top = rows[0]
    expect(top?.label).toBe('a/b/ folder, 2 files, 1 important, 1 nit, open')
    // Every row is the card's width, with the counts in right-aligned mark columns.
    expect(rowText(top as TreeRow)).toMatch(/^▾ a\/b\/ +2 files  ✗1  n1    $/)
    expect(rowText(rows.find(r => r.key === 's:tree:z.ts') as TreeRow)).toMatch(/ {8}p1$/)
    for (const r of rows.filter(r => r.kind !== 'finding')) expect(width(rowText(r))).toBe(46)
    expect(rowText(rows.find(r => r.key === 's:tree:a/b/c/x.ts:3#0') as TreeRow)).toBe('        ✗ :3 Unescaped CSV fields')
    expect(rows.find(r => r.key === 's:tree:a/b/c/x.ts:3#0')?.label).toBe('important at a/b/c/x.ts:3: Unescaped CSV fields, folded')

    // A fold wins over the default; folding never moves a column.
    const folded = treeRows(v, opts({ folds: { 's:tree:a/b/': false } }))
    expect(folded.map(r => r.key)[0]).toBe('s:tree:a/b/')
    expect(folded[0]?.label).toEndWith(', folded')
    expect(folded.some(r => r.key.startsWith('s:tree:a/b/c'))).toBe(false)
    expect(rowText(folded[0] as TreeRow)).toMatch(/^▸ a\/b\/ +2 files  ✗1  n1    $/)

    // Fixed and dropped rows, a file whose only finding is fixed starting folded, and the `other` row last.
    const marks = view([
      finding('app/x.py', 3, 'IMPORTANT', 'Unescaped CSV fields', { state: 'fixed', round: 1, fixedBy: 2 }),
      finding('app/y.py', 9, 'IMPORTANT', 'Wrong env var', { state: 'dropped' }),
      finding('', null, 'NIT', 'Summary wording'),
    ], { round: 2 })
    const m = treeRows(marks, opts({ folds: { 's:tree:app/x.py:3#0': true } }))
    expect(m.map(r => r.key)).toEqual(['s:tree:app/', 's:tree:app/x.py', 's:tree:app/y.py', 's:tree:app/y.py:9#0', 's:tree::other', 's:tree::other:#0'])
    expect(m[1]?.label).toBe('app/x.py, 1 fixed, folded')
    expect(rowText(m[1] as TreeRow)).toMatch(/^ {2}▸ x\.py +✓1 {4}$/)
    expect(rowText(m[3] as TreeRow)).toBe('      · :9 dropped on dispute in round 1')
    expect(m[3]?.parts.every(p => p.dim)).toBe(true)
    expect(rowText(m[5] as TreeRow)).toBe('    n (no location) Summary wording')
    expect(m[5]?.copy).toBeNull()
    // On a HIGH task the fixed one's file opens.
    const high = treeRows(marks, opts({ isHigh: true }))
    expect(rowText(high.find(r => r.key === 's:tree:app/x.py:3#0') as TreeRow)).toBe('      ✓ :3 round 1 → fixed by round 2')

    // Cuts: a 70-character name keeps its extension, a long chain its first and last folder, a long title ends in …
    const long = `${'n'.repeat(67)}.ts`
    const chain = `${['first', 'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta'].join('/')}/last`
    const title = 'A very long Pattern Category that cannot possibly fit on a single row of the docked pane at all'
    const cut = view([finding(`${chain}/${long}`, 12, 'IMPORTANT', title, { confidence: 92 }), finding(`${chain}/b.ts`, 1, 'NIT', 'x')])
    for (const icons of [false, true]) {
      const open = treeRows(cut, opts({ icons, folds: { [`s:tree:${chain}/${long}:12#0`]: true } }))
      const f = open.find(r => r.kind === 'finding' && r.isOpen) as TreeRow
      expect(f.copy).toBe(`${chain}/${long}:12`)
      expect(f.confidence).toBe(92)
      expect(f.more.length).toBeGreaterThan(0)
      expect([rowText(f).trimStart().replace(/^✗ :12 /, ''), ...f.more.map(l => l.trim())].join(' ')).toBe(title)
      const lines = [...open.map(rowText), ...f.more, confidenceRow(f, 46).map(p => p.text).join('')]
      for (const l of lines) expect(width(l)).toBeLessThanOrEqual(46)
      expect(confidenceRow(f, 46).map(p => p.text).join('')).toMatch(/confidence 92 +copy path$/)
      const file = open.find(r => r.kind === 'file' && r.copy === null && r.key.endsWith(long)) as TreeRow
      expect(rowText(file)).toMatch(/…n+\.ts +✗1 {4}$/)
      expect(rowText(open[0] as TreeRow)).toMatch(/^▾ (\S+ )?first\/…\/last\/ /)
      for (const r of open) expect(r.label).toMatch(/, (open|folded)$/)
      const closed = treeRows(cut, opts({ icons })).find(r => r.kind === 'finding' && r.key.includes(long)) as TreeRow
      expect(rowText(closed)).toEndWith('…')
      expect(width(rowText(closed))).toBeLessThanOrEqual(46)
    }
    // Icons: the type's glyph and colour, the test tube for tests, and the open folder.
    const iconRows = treeRows(view([finding('src/a.ts', 1, 'NIT', 'x'), finding('src/a.test.ts', 1, 'NIT', 'x'), finding('README.md', 1, 'NIT', 'x')]), opts({ icons: true }))
    expect(iconRows[0]?.parts.find(p => p.text === '\uE5FE')?.color).toBe('#8b8b8b')
    expect(iconRows.find(r => r.key === 's:tree:src/a.ts')?.parts.find(p => p.text === '\uE628')?.color).toBe('#519aba')
    expect(iconRows.find(r => r.key === 's:tree:src/a.test.ts')?.parts.find(p => p.text === '\u{F0668}')?.color).toBe('#519aba')
    expect(iconRows.find(r => r.key === 's:tree:README.md')?.parts.some(p => p.text === '\u{F0219}')).toBe(true)
    expect(iconRows.some(r => r.parts.some(p => p.text.includes('\uE609')))).toBe(false)
    expect(iconsOn('nerd', 'terminal')).toBe(true)
    expect(iconsOn('nerd', 'vscode')).toBe(false)
    expect(iconsOn('off', 'terminal')).toBe(false)
    expect(iconsOn('yes', 'terminal')).toBe(false)
    expect(cellWidth('a\uE628\u{F0668}')).toBe(5)
    // A cut keeps whole characters.
    expect(cutEnd('naïve😀😀😀', 7)).toBe('naïve😀…')
    expect(cutMiddle(`${'😀'.repeat(20)}.md`, 10)).toBe('😀😀😀…😀😀😀.md')
    expect(cutChain('a/b/c/d/', 6)).toBe('a/…/d/')
  })

  test('an open security finding hangs its wrapped title and copy path under its title, as a plain one does', () => {
    const title = 'Spreadsheet formulas in exported cells run when the file is opened in Excel'
    const v = view([
      finding('app/report.py', 41, 'IMPORTANT', title, { confidence: 92 }),
      finding('app/report.py', 44, 'IMPORTANT', title, { confidence: 92, security: 'injection' }),
    ])
    const rows = treeRows(v, opts({ folds: { 's:tree:app/report.py:41#0': true, 's:tree:app/report.py:44#0': true } }))
    const at = (line: number) => rows.find(r => r.key === `s:tree:app/report.py:${line}#0`) as TreeRow
    const lead = (s: string) => s.length - s.trimStart().length
    // The column the title starts at, its wrapped lines' column, and the copy line's column.
    const columns = (f: TreeRow) => ({
      title: rowText(f).indexOf('Spreadsheet'),
      more: f.more.map(lead),
      copy: lead(confidenceRow(f, 46).map(p => p.text).join('')),
    })
    const plain = at(41)
    const security = at(44)
    expect(rowText(security)).toContain(':44 security Spreadsheet')
    const s = columns(security)
    expect(security.more.length).toBeGreaterThan(0)
    expect(s.more).toEqual(security.more.map(() => s.title))
    expect(s.copy).toBe(s.title)
    // Every line fits the card, and the title reads in full.
    for (const l of [rowText(security), ...security.more]) expect(width(l)).toBeLessThanOrEqual(46)
    expect([rowText(security).slice(s.title), ...security.more.map(l => l.trim())].join(' ')).toBe(title)
    // A plain finding is unchanged: its title, wrapped lines and copy path share the column after `:41 `.
    const p = columns(plain)
    expect(p.title).toBe(s.title - 'security '.length)
    expect(p.more).toEqual(plain.more.map(() => p.title))
    expect(p.copy).toBe(p.title)
    expect([rowText(plain), ...plain.more]).toEqual([
      '      ✗ :41 Spreadsheet formulas in exported',
      '            cells run when the file is opened',
      '            in Excel',
    ])
  })

  test('treeHeader wraps the key and keeps the header when nothing is kept', () => {
    expect(treeHeader(null, 46)).toBeNull()
    expect(treeHeader(view([], { kept: 0 }), 46)).toEqual({ header: 'the verifier kept nothing in round 1', key: [] })
    const text = (k: { text: string }[][]) => k.map(l => l.map(p => p.text).join(''))
    const two = treeHeader(view([finding('src/a.ts', 1, 'IMPORTANT', 'x'), finding('src/b.ts', 2, 'NIT', 'y')], { round: 3, unit: 'run' }), 46)
    expect(two?.header).toBe('the verifier kept these in run 3')
    expect(text(two?.key ?? [])).toEqual(['key: ✗ important  n nit'])
    const all = treeHeader(view([
      finding('a.ts', 1, 'IMPORTANT', 'x'), finding('b.ts', 1, 'IMPORTANT', 'x', { state: 'fixed', fixedBy: 2 }),
      finding('c.ts', 1, 'NIT', 'x'), finding('d.ts', 1, 'PRE-EXISTING', 'x'),
    ]), 46)
    expect(text(all?.key ?? [])).toEqual(['key: ✗ important  ✓ fixed this run  n nit', '     p pre-existing'])
    for (const l of text(all?.key ?? [])) expect(width(l)).toBeLessThanOrEqual(46)
    // Nothing kept, but an earlier fix: the header says so, and the key names only ✓.
    expect(treeHeader(view([finding('a.ts', 1, 'IMPORTANT', 'x', { state: 'fixed', fixedBy: 2 })], { kept: 0, round: 2 }), 46))
      .toEqual({ header: 'the verifier kept nothing in round 2', key: [[{ text: 'key: ', dim: true }, { text: '✓', color: 'success' }, { text: ' fixed this run', dim: true }]] })
  })

  // A files.tsv row, and the change the tree joins: step 1 built unless the test says otherwise.
  const changed = (path: string, letter: ChangedFile['letter'], added: ChangedFile['added'], removed: ChangedFile['removed'], steps: number[], extra: Partial<ChangedFile> = {}): ChangedFile =>
    ({ letter, added, removed, path, oldPath: '', steps, fix: null, ...extra })
  const change = (files: ChangedFile[], extra: Partial<TreeChange> = {}): TreeChange => ({ files, hasPlan: true, built: [1], allBuilt: false, rereview: [], ...extra })
  const keyText = (k: { text: string }[][]) => k.map(l => l.map(p => p.text).join(''))

  test('treeRows joins the recorded change with lead columns, counts, steps, unplanned, and ↻', () => {
    const files = [
      changed('src/a.ts', 'M', 86, 3, [1]),
      changed('src/b.ts', 'A', 12, 0, [2]),
      changed('src/c.ts', 'A', null, null, [2]),
      changed('src/d.ts', 'M', 1, 1, []),
      changed('src/logo.png', 'M', 'bin', 'bin', [1]),
      changed('src/two.ts', 'M', 5, 0, [1, 2]),
      changed('new.ts', 'R', 2, 2, [1], { oldPath: 'old.ts' }),
    ]
    const row = (rows: TreeRow[], path: string) => rows.find(r => r.key === `s:tree:${path}`) as TreeRow
    // Build: no findings view, so no mark block.
    const build = treeRows(null, opts({ change: change(files) }))
    expect(build.map(r => r.key)).toEqual(['s:tree:src/', ...['a.ts', 'b.ts', 'c.ts', 'd.ts', 'logo.png', 'two.ts'].map(n => `s:tree:src/${n}`), 's:tree:new.ts'])
    for (const r of build) expect(width(rowText(r))).toBe(46)
    expect(rowText(row(build, 'src/'))).toMatch(/^ {4}▾ src\/ +\(\+104 −4\) {3}$/)
    expect(row(build, 'src/').label).toBe('src/ folder, 6 files, 104 lines added, 4 removed, open')
    expect(rowText(row(build, 'src/a.ts'))).toMatch(/^✓ M {5}a\.ts + \+86 −3 s1$/)
    expect(rowText(row(build, 'src/b.ts'))).toMatch(/^○ A {5}b\.ts + {3}\+12 s2$/)
    expect(rowText(row(build, 'src/c.ts'))).toMatch(/^○ A {5}c\.ts + {8}s2$/)
    expect(rowText(row(build, 'src/d.ts'))).toMatch(/^\* M {5}d\.ts +unplanned {3}\+1 −1 {3}$/)
    expect(rowText(row(build, 'src/logo.png'))).toMatch(/ {5}bin s1$/)
    // Steps 1 and 2 name it, and only step 1 is built.
    expect(rowText(row(build, 'src/two.ts'))).toMatch(/^○ M /)
    // Colours: ✓ success, ○ * and the unplanned word dim, the letter dim only while planned, +N success, −N error.
    const part = (r: TreeRow, text: string) => r.parts.find(p => p.text === text)
    expect(part(row(build, 'src/a.ts'), '✓')?.color).toBe('success')
    expect(part(row(build, 'src/a.ts'), 'M')?.dim).toBeUndefined()
    expect(part(row(build, 'src/a.ts'), '+86')?.color).toBe('success')
    expect(part(row(build, 'src/a.ts'), '−3')?.color).toBe('error')
    expect(part(row(build, 'src/b.ts'), '○')?.dim).toBe(true)
    expect(part(row(build, 'src/c.ts'), 'A')?.dim).toBe(true)
    expect(part(row(build, 'src/d.ts'), '*')?.dim).toBe(true)
    expect(part(row(build, 'src/d.ts'), 'unplanned')?.dim).toBe(true)
    // A file row with no findings has nothing to fold: no ▸, even folded, and no state word.
    const folded = treeRows(null, opts({ change: change(files), folds: { 's:tree:src/a.ts': false } }))
    for (const r of folded.filter(r => r.kind === 'file')) expect(rowText(r)).not.toContain('▸')
    expect(row(build, 'src/a.ts').label).toBe('src/a.ts, step 1 built, modified, 86 lines added, 3 removed')
    expect(row(build, 'src/b.ts').label).toBe('src/b.ts, step 2 not built yet, added, 12 lines added')
    expect(row(build, 'src/c.ts').label).toBe('src/c.ts, step 2 not built yet, added, not changed yet')
    expect(row(build, 'src/d.ts').label).toBe('src/d.ts, unplanned, modified, 1 line added, 1 removed')
    expect(row(build, 'src/logo.png').label).toBe('src/logo.png, step 1 built, modified, binary')
    expect(row(build, 'src/two.ts').label).toBe('src/two.ts, step 1 built, step 2 not built yet, modified, 5 lines added')
    expect(row(build, 'new.ts').label).toBe('new.ts, step 1 built, renamed from old.ts, 2 lines added, 2 removed')
    // An unsliced build with its proof: every planned file is built. With no plan the progress column is gone.
    const unsliced = treeRows(null, opts({ change: change(files, { built: [], allBuilt: true }) }))
    expect(rowText(row(unsliced, 'src/b.ts'))).toMatch(/^✓ A /)
    // A planned file its built step hasn't changed yet stays ○, sliced or not: ✓ needs the change too.
    for (const rows of [unsliced, treeRows(null, opts({ change: change(files, { built: [1, 2] }) }))]) {
      expect(rowText(row(rows, 'src/c.ts'))).toMatch(/^○ A /)
      expect(part(row(rows, 'src/c.ts'), '○')?.dim).toBe(true)
      expect(row(rows, 'src/c.ts').label).toBe('src/c.ts, step 2 built, not changed yet, added')
    }
    const noPlan = treeRows(null, opts({ change: change(files.map(f => ({ ...f, steps: [] })), { hasPlan: false }) }))
    expect(rowText(row(noPlan, 'src/a.ts'))).toMatch(/^M {5}a\.ts + \+86 −3 {3}$/)
    expect(row(noPlan, 'src/d.ts').label).toBe('src/d.ts, modified, 1 line added, 1 removed')
    // The headers, and the lead key: only the marks shown.
    expect(changeHeader('build', change(files), 2)).toBe('5 of 6 planned files changed · 1 unplanned')
    expect(changeHeader('build', change(files.slice(0, 1)), 2)).toBe('1 of 1 planned file changed')
    expect(changeHeader('build', change(files, { hasPlan: false }), 0)).toBe('6 files changed')
    const planned = [changed('app/report.py', 'M', null, null, [1]), changed('app/util.py', 'A', null, null, [2]), changed('README.md', 'M', null, null, [4])]
    expect(changeHeader('plan', change(planned), 4)).toBe('4 steps · 3 files, 1 new')
    const plan = treeRows(null, opts({ change: change(planned, { built: [] }) }))
    for (const r of plan.filter(r => r.kind === 'file')) expect(r.parts.find(p => /^[MA]$/.test(p.text))?.dim).toBe(true)
    expect(treeHeader(null, 46, change(files))).toEqual({ header: '', key: [[
      { text: 'key: ', dim: true }, { text: '✓', color: 'success' }, { text: ' built', dim: true }, { text: '  ' },
      { text: '○', dim: true }, { text: ' not yet', dim: true }, { text: '  ' }, { text: '*', dim: true }, { text: ' unplanned', dim: true },
    ]] })
    expect(keyText(treeHeader(null, 46, change(planned, { built: [] }))?.key ?? [])).toEqual(['key: ○ not yet'])
    expect(treeHeader(null, 46, change(files, { hasPlan: false }))).toEqual({ header: '', key: [] })

    // Review: a kept IMPORTANT on a file the fix changed is ↻, beside a fixed one and a nit, each its own term.
    const findings = [
      finding('src/a.ts', 41, 'IMPORTANT', 'Ignored argument'),
      finding('src/a.ts', 9, 'IMPORTANT', 'Header row twice', { state: 'fixed', fixedBy: 2 }),
      finding('src/d.ts', 7, 'NIT', 'Magic number'),
    ]
    const v = view(findings, { kept: 2 })
    const review = treeRows(v, opts({ change: change(files, { rereview: ['src/a.ts'] }) }))
    for (const r of review.filter(r => r.kind !== 'finding')) expect(width(rowText(r))).toBe(46)
    expect(rowText(row(review, 'src/a.ts'))).toMatch(/^✓ M {5}a\.ts + \+86 −3 s1  ↻1  ✓1 {4}$/)
    expect(part(row(review, 'src/a.ts'), '↻1')?.color).toBe('warning')
    expect(row(review, 'src/a.ts').label).toBe('src/a.ts, step 1 built, modified, 86 lines added, 3 removed, 1 awaiting re-review, 1 fixed, open')
    expect(row(review, 'src/a.ts').label).not.toContain('fixed, awaiting')
    expect(row(review, 'src/').label).toBe('src/ folder, 6 files, 104 lines added, 4 removed, 2 open findings, 1 awaiting re-review, 1 fixed, 1 nit, open')
    const awaiting = row(review, 'src/a.ts:41#0')
    expect(rowText(awaiting)).toBe(`${' '.repeat(10)}↻ :41 Ignored argument`)
    expect(awaiting.parts.find(p => p.text === '↻')?.color).toBe('warning')
    expect(awaiting.label).toBe('important at src/a.ts:41: Ignored argument, awaiting re-review, folded')
    // A file with no findings in the review still has no state word.
    expect(row(review, 'src/b.ts').label).toBe('src/b.ts, step 2 not built yet, added, 12 lines added')
    expect(keyText(treeHeader(v, 46, change(files, { rereview: ['src/a.ts'] }))?.key ?? []))
      .toEqual(['key: ↻ awaiting re-review  ✓ fixed this run', '     n nit', 'key: ✓ built  ○ not yet  * unplanned'])
    // Not changed since the round: ✗, as today.
    expect(rowText(row(treeRows(v, opts({ change: change(files) })), 'src/a.ts'))).toMatch(/✗1  ✓1 {4}$/)
    expect(awaitingOf(v, ['src/a.ts'])).toBe(1)
    expect(awaitingOf(v, [])).toBe(0)
    expect(awaitingOf(null, ['src/a.ts'])).toBe(0)
    const reply = '[IMPORTANT] /repo/src/a.ts:40 — Pattern Category: ignored  Argument\n[IMPORTANT] src/d.ts:7 — Pattern Category: Magic number\n[NIT] src/a.ts:41 — Pattern Category: Ignored argument\n'
    expect(awaitingFrom(reply, v, ['src/a.ts'], ['/repo'])).toBe(1)
    expect(awaitingFrom(reply, v, [], ['/repo'])).toBe(0)
    // A finding on a file the list doesn't hold keeps blank lead columns.
    const elsewhere = treeRows(view([finding('lib/z.py', 5, 'NIT', 'x')]), opts({ change: change(files) }))
    expect(rowText(row(elsewhere, 'lib/z.py'))).toMatch(/^ {8}z\.py +n1$/)

    // Past 15 files, clean folders start folded; a folder with an open or ↻ finding, or an unplanned file, stays open.
    const many = (n: number) => [
      ...Array.from({ length: n }, (_, i) => changed(`clean/f${String(i).padStart(2, '0')}.ts`, 'M', 1, 0, [1])),
      changed('bad/x.ts', 'M', 1, 0, [1]), changed('odd/u.ts', 'M', 1, 0, []), changed('fix/r.ts', 'M', 1, 0, [1]),
    ]
    const v2 = view([finding('bad/x.ts', 1, 'NIT', 'x'), finding('fix/r.ts', 2, 'IMPORTANT', 'y')])
    const big = change(many(13), { rereview: ['fix/r.ts'] })
    expect(isBigTree(v2, big)).toBe(true)
    expect(isBigTree(v2, change(many(12)))).toBe(false)
    expect(isBigTree(v2, null)).toBe(false)
    const bigRows = treeRows(v2, opts({ change: big }))
    expect(['bad/', 'clean/', 'fix/', 'odd/'].map(p => row(bigRows, p).isOpen)).toEqual([true, false, true, true])
    expect(bigRows.some(r => r.key.startsWith('s:tree:clean/f'))).toBe(false)
    expect(treeRows(v2, opts({ change: big, folds: { 's:tree:clean/': true } })).some(r => r.key === 's:tree:clean/f00.ts')).toBe(true)
    expect(treeRows(v2, opts({ change: change(many(12), { rereview: ['fix/r.ts'] }) })).filter(r => r.kind === 'folder').every(r => r.isOpen)).toBe(true)
  })

  test("the change's columns give way in order: name, unplanned, step, then counts", () => {
    const files = [changed('src/a-really-long-file-name.ts', 'M', 12345, 6789, []), changed('src/b.ts', 'M', 1, 0, [12])]
    const v = view([finding('src/b.ts', 1, 'NIT', 'x')])
    const at = (w: number) => treeRows(v, opts({ width: w, change: change(files) }))
    const text = (rows: TreeRow[], path: string) => rowText(rows.find(r => r.key === `s:tree:${path}`) as TreeRow)
    const long = 'src/a-really-long-file-name.ts'
    // 60: the name is cut first, and everything else shows.
    const wide = at(60)
    expect(text(wide, long)).toMatch(/^\* M {5}a-r\S*…\S*\.ts unplanned \+12345 −6789 {12}$/)
    expect(text(wide, 'src/b.ts')).toMatch(/ s12 {6}n1$/)
    // 46: the unplanned word goes; the * and the label keep it.
    const no = at(46)
    expect(text(no, long)).not.toContain('unplanned')
    expect(text(no, long)).toMatch(/^\* M /)
    expect(no.find(r => r.key === `s:tree:${long}`)?.label).toContain('unplanned')
    expect(text(no, 'src/b.ts')).toMatch(/ s12 {6}n1$/)
    // 36: the step column goes.
    const noStep = at(36)
    expect(text(noStep, 'src/b.ts')).not.toContain('s12')
    expect(text(noStep, 'src/b.ts')).toMatch(/\+1 {6}n1$/)
    expect(text(noStep, 'src/')).toContain('(+12346 −6789)')
    // 30: the line counts go, and the folder's rollup with them.
    const noCounts = at(30)
    expect(text(noCounts, long)).not.toContain('+12345')
    expect(text(noCounts, 'src/')).not.toContain('(')
    expect(text(noCounts, 'src/b.ts')).toMatch(/b\.ts +n1$/)
    for (const [w, rows] of [[60, wide], [46, no], [36, noStep], [30, noCounts]] as const) {
      for (const r of rows.filter(r => r.kind !== 'finding')) expect(width(rowText(r))).toBe(w)
      // The name keeps at least 4 columns.
      expect(text(rows, long).slice(8).replace(/ .*$/, '').length).toBeGreaterThanOrEqual(4)
    }
  })

  test("footprint names the latest voted round's severities, not reviewed yet, and as of", () => {
    const head = `abc1234${'0'.repeat(33)}`
    const list = (files: ChangedFile[], extra: Partial<FileList> = {}): FileList => ({ head, base: 'f'.repeat(40), since: '', recorded: 1763300000, files, ...extra })
    const files = [changed('a.ts', 'M', 86, 3, [1]), changed('b.ts', 'A', 12, 0, [2]), changed('c.png', 'M', 'bin', 'bin', []), changed('d.ts', 'M', null, null, [3])]
    const items = (fp: ReturnType<typeof footprint>) => fp?.parts.map(item => item.map(p => p.text).join(''))
    const fresh = footprint(list(files), [], head)
    // The planned-only d.ts isn't counted, and bin adds no lines.
    expect(fresh?.files).toBe(3)
    expect(items(fresh)).toEqual(['3 files', '+98 −3', 'not reviewed yet'])
    expect(fresh?.words).toEqual(['3 files', '98 lines added, 3 removed', 'not reviewed yet'])
    expect(fresh?.parts[1]?.find(p => p.text === '+98')?.color).toBe('success')
    expect(fresh?.parts[1]?.find(p => p.text === '−3')?.color).toBe('error')
    expect(fresh?.parts[2]?.[0]?.dim).toBe(true)
    // The latest voted round, not a later one still reviewing.
    const voted = footprint(list(files), [{ n: 1, findings: { important: 1, nit: 2, preExisting: 1 }, candidates: 4 }, { n: 2, findings: null, candidates: null }], head)
    expect(items(voted)).toEqual(['3 files', '+98 −3', '1 important', '2 nits', '1 pre'])
    expect(voted?.words).toEqual(['3 files', '98 lines added, 3 removed', '1 important', '2 nits', '1 pre-existing'])
    expect(voted?.parts[2]?.[0]?.color).toBe('error')
    expect(voted?.parts[3]?.[0]?.dim).toBe(true)
    const clean = footprint(list(files), [{ n: 1, findings: { important: 1, nit: 0, preExisting: 0 }, candidates: 1 }, { n: 2, findings: { important: 0, nit: 0, preExisting: 0 }, candidates: 0 }], head)
    expect(items(clean)?.at(-1)).toBe('no open findings')
    // A kept IMPORTANT awaiting re-review is counted as that, as the tree and key count it, not as important.
    const rounds1 = [{ n: 1, findings: { important: 2, nit: 1, preExisting: 0 }, candidates: 3 }]
    const awaits = footprint(list(files), rounds1, head, 1)
    expect(items(awaits)).toEqual(['3 files', '+98 −3', '1 important', '1 awaiting re-review', '1 nit'])
    expect(awaits?.words).toEqual(['3 files', '98 lines added, 3 removed', '1 important', '1 awaiting re-review', '1 nit'])
    expect(awaits?.parts[3]?.[0]?.color).toBe('warning')
    expect(items(footprint(list(files), rounds1, head, 2))).toEqual(['3 files', '+98 −3', '2 awaiting re-review', '1 nit'])
    expect(clean?.parts.at(-1)?.[0]?.color).toBe('success')
    // An old list says when it was recorded.
    const old = footprint(list(files), [], `def5678${'0'.repeat(33)}`)
    expect(items(old)?.at(-1)).toBe('as of abc1234')
    expect(old?.parts.at(-1)?.[0]?.dim).toBe(true)
    expect(old?.words.at(-1)).toBe('as of abc1234')
    // Only planned rows: no files and no lines yet. Before the build (base '-'), no footprint.
    expect(items(footprint(list([files[3] as ChangedFile]), [], head))).toEqual(['0 files', 'not reviewed yet'])
    expect(footprint(list(files, { base: '' }), [], head)).toBeNull()
    expect(items(footprint(list([changed('x.ts', 'D', 0, 7, [1])]), [], head))).toEqual(['1 file', '−7', 'not reviewed yet'])
  })

  test('keptFindings keeps a finding with no location', () => {
    expect(keptFindings('[NIT] Summary wording\n[IMPORTANT] app/x.py:3 — Pattern Category: Real\n')).toEqual([
      { tag: 'NIT', loc: '', title: 'Summary wording', confidence: null, security: null },
      { tag: 'IMPORTANT', loc: 'app/x.py:3', title: 'Real', confidence: null, security: null },
    ])
    expect(keptFindings('[NIT] Summary wording\n').length).toBe(countFindings('[NIT] Summary wording\n').nit)
  })

  test('markWords spells out the counts', () => {
    expect(markWords({ important: 1, nit: 1, preExisting: 0 })).toBe('1 important, 1 nit')
    expect(markWords({ important: 0, nit: 2, preExisting: 1 })).toBe('2 nits, 1 pre-existing')
    expect(markWords({ important: 0, nit: 0, preExisting: 0 })).toBe('clean')
    expect(markText({ important: 1, nit: 1, preExisting: 1 })).toBe('✗1 n1 p1')
    expect(markText({ important: 0, nit: 3, preExisting: 0 })).toBe('n3')
    expect(plural(1, 'file')).toBe('1 file')
    expect(plural(4, 'file')).toBe('4 files')
  })
})

// ---- The findings tree on the Now card

// A survivors.md, from `[TAG] loc — Pattern Category: title` lines (a line may add `Confidence: N` after it).
const survivorsMd = (...lines: string[]) => `Summary: ${lines.length} kept\n\n${lines.map(l => `${l}\n`).join('')}`
const impAt = (loc: string, title = 'Unescaped CSV fields') => `[IMPORTANT] ${loc} — Pattern Category: ${title}`
const nitAt = (loc: string, title = 'Naming') => `[NIT] ${loc} — Pattern Category: ${title}`
const preAt = (loc: string, title = 'Old debt') => `[PRE-EXISTING] ${loc} — Pattern Category: ${title}`
const NOTHING_KEPT = 'Summary: 0 issues found. Ready to land.\n'

// A task whose review rounds kept these survivors.md texts, in order; null is a round still reviewing (its first
// reviewer replied, its vote isn't in). `dir: 'plan-review'` makes them plan review rounds, during planning.
type TreeFixture = { risk?: string; status?: string; dir?: 'review' | 'plan-review'; disputes?: Record<number, string>; extra?: string }
function inRounds(rounds: (string | null)[], o: TreeFixture = {}): Record<string, string> {
  const dir = o.dir ?? 'review'
  const status = o.status ?? (dir === 'plan-review' ? 'PLANNING' : 'IN_REVIEW')
  const files: Record<string, string> = {
    '.git/HEAD': 'ref: refs/heads/feat/export-csv\n',
    '.tasks/export-csv/state.md': state(status, o.extra ?? '')
      .replace(/^risk: \w+$/m, `risk: ${o.risk ?? 'MEDIUM'}`)
      .replace(/^round: \d+$/m, `round: ${dir === 'review' ? rounds.length : 0}`)
      .replace(/^plan_rounds: \d+$/m, `plan_rounds: ${dir === 'plan-review' ? rounds.length : 0}`),
    '.tasks/export-csv/rd.md': RD,
  }
  rounds.forEach((text, i) => {
    files[`.tasks/export-csv/${dir}/round-${i + 1}/logic.md`] = 'Summary: 0 issues found.\n'
    if (text !== null) files[`.tasks/export-csv/${dir}/round-${i + 1}/survivors.md`] = text
  })
  for (const [n, text] of Object.entries(o.disputes ?? {})) files[`.tasks/export-csv/${dir}/round-${n}/disputes.md`] = text
  return files
}

type Drawn = { find: (q: ElementQuery) => Promise<FoundElement | undefined>; findAll: (q: ElementQuery) => Promise<FoundElement[]> }
const ON_TERMINAL = { ...PANE, surface: 'terminal' } as const
// The Files pane at `at`'s props and surface: the tab that draws the task on show's tree.
const filesOf = <T extends { props: object }>(at: T) => ({ ...at, requestId: 'quorum-files' as const, props: { ...at.props, title: 'Files' as const } })
const TREE = 'export-csv:tree:'
// The tree's rows (folders, files, `other`, and findings): each is a Button, whose text is the row as drawn.
const treeButtons = async (pane: Drawn) => (await pane.findAll({ type: 'Button' })).filter(b => b.key?.includes(':tree:') && !b.key.endsWith(':copy') && !b.key.endsWith(':show-all'))
const treeKeys = async (pane: Drawn) => (await treeButtons(pane)).map(b => b.key ?? '')
const rowOf = async (pane: Drawn, key: string) => (await pane.find({ type: 'Button', key }))?.text
const allRows = async (pane: Drawn) => (await treeButtons(pane)).map(b => b.text)
// Width as the terminal draws it: code points, a Private Use Area icon or an East Asian wide or fullwidth character as 2.
const cols = (text: string) => [...text].reduce((n, c) => n + (TWO_CELLS.test(c) ? 2 : 1), 0)
// A Nerd Font icon (a Private Use Area code point), and a row with its icons and their spaces taken out.
const PUA = /[\uE000-\uF8FF\u{F0000}-\u{FFFFD}]/u
const bare = (text: string) => text.replace(/[\uE000-\uF8FF\u{F0000}-\u{FFFFD}] /gu, '')

// Swaps the project's files for `next` and saves a task file, which re-reads the task.
async function reload($: Engine, files: Record<string, string>, next: Record<string, string>) {
  for (const k of Object.keys(files)) delete files[k]
  Object.assign(files, next)
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/state.md', content: '' })
}

// Two plan rounds (round 1 kept an IMPORTANT, round 2 nothing) and two code rounds: round 1 kept SURVIVORS, and
// round 2 is reviewing, with Logic's reply at 1 IMPORTANT and 1 NIT, Architecture's clean, and Patterns' a NIT.
function inBothReviews(): Record<string, string> {
  const files: Record<string, string> = {
    ...repo('IN_REVIEW'),
    '.tasks/export-csv/plan-review/round-1/survivors.md': survivorsMd(impAt('.tasks/export-csv/plan.md:14')),
    '.tasks/export-csv/plan-review/round-2/survivors.md': NOTHING_KEPT,
    '.tasks/export-csv/review/round-2/logic.md': SURVIVORS,
    '.tasks/export-csv/review/round-2/architecture.md': NOTHING_KEPT,
    '.tasks/export-csv/review/round-2/patterns.md': survivorsMd(nitAt('app/report.py:7')),
  }
  delete files['.tasks/export-csv/review/round-2/candidates.md']
  return files
}

test('kept findings show as a tree of their files, from the project root, with single-child folders merged', async ($, on) => {
  const C = 'app/frontend/src/components'
  const survivors = survivorsMd(nitAt('README.md:1'), nitAt('src/export/csv.ts:8'), impAt(`${C}/Table.tsx:20`), nitAt(`${C}/Table.tsx:5`), nitAt(`${C}/Button.tsx:10`, 'Spacing'), nitAt(`${C}/Button.tsx:3`))
  world(on, inRounds([survivors]))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await treeKeys(pane)).toEqual([
    `${TREE}${C}/`, `${TREE}${C}/Button.tsx`, `${TREE}${C}/Button.tsx:3#0`, `${TREE}${C}/Button.tsx:10#0`,
    `${TREE}${C}/Table.tsx`, `${TREE}${C}/Table.tsx:5#0`, `${TREE}${C}/Table.tsx:20#0`,
    `${TREE}src/export/`, `${TREE}src/export/csv.ts`, `${TREE}src/export/csv.ts:8#0`,
    `${TREE}README.md`, `${TREE}README.md:1#0`,
  ])
  for (const partial of ['app/', 'app/frontend/', 'app/frontend/src/', 'src/']) expect(await pane.find({ type: 'Button', key: `${TREE}${partial}` })).toBeUndefined()
  expect(await rowOf(pane, `${TREE}${C}/`)).toBe('▾ app/frontend/src/components/ 2 files  ✗1  n3')
  // Every kept finding, the 5 NITs included.
  const findings = (await treeKeys(pane)).filter(k => /#\d+$/.test(k))
  expect(findings.length).toBe(6)
  const { important, nit, preExisting } = countFindings(survivors)
  expect(findings.length).toBe(important + nit + preExisting)
  await pane.unmount()
})

test("a finding's path is read repo-relative, so ./, the roots, and the task's worktree join the same file", async ($, on) => {
  const survivors = survivorsMd(impAt('./app/x.py:3'), nitAt('app/x.py:5', 'b'), preAt('/repo/app/x.py:9', 'c'),
    nitAt('/repo/.claude/worktrees/export-csv/app/x.py:11', 'd'), nitAt('C:\\repo\\app\\x.py:13', 'e'), nitAt('/repo2/app/x.py:1', 'f'))
  // The session runs in the task's linked worktree, whose main working tree, where .tasks/ is, is /repo. The test
  // engine reads a `C:/` path against its own folder, so the Windows root is state.md's `worktree`, the one root
  // the dashboard never reads through.
  const task = inRounds([survivors], { extra: 'worktree: C:/repo\n' })
  const files: Record<string, string> = {
    '.git': 'gitdir: /repo/.git/worktrees/export-csv\n',
    '/repo/.git/worktrees/export-csv/HEAD': 'ref: refs/heads/feat/export-csv\n',
    '/repo/.git/worktrees/export-csv/commondir': '../..\n',
  }
  for (const [k, v] of Object.entries(task)) if (k.startsWith('.tasks/')) files[`/repo/${k}`] = v
  world(on, files, '/repo/.claude/worktrees/export-csv')
  await $.session.start({ cwd: '/repo/.claude/worktrees/export-csv', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const keys = await treeKeys(pane)
  expect(keys.filter(k => k.startsWith(`${TREE}app/x.py:`))).toHaveLength(5)
  expect(keys).toContain(`${TREE}app/x.py`)
  expect(keys).toContain(`${TREE}/repo2/app/x.py`)
  expect(keys.filter(k => k.startsWith(`${TREE}/repo2/app/x.py:`))).toHaveLength(1)
  await pane.unmount()
})

test('while the next round reviews, the tree keeps the last voted round and says which', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(await look($, async p => p.find({ type: 'Text', text: /^○ Verifier vote\s+waiting$/ }))).toBeDefined()
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in round 1$/ })).toBeDefined()
  expect(await treeKeys(pane)).toContain(`${TREE}app/report.py:42#0`)
  await pane.unmount()

  files['.tasks/export-csv/review/round-1/survivors.md'] = NOTHING_KEPT
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/review/round-1/survivors.md', content: NOTHING_KEPT })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^the verifier kept nothing in round 1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^key:/ })).toBeUndefined()
  expect(await treeKeys(pane)).toEqual([])
  await pane.unmount()
})

test('a folder rolls up its findings by mark beside its file count, and the key names only the marks shown', async ($, on) => {
  const files = inRounds([survivorsMd(impAt('src/a.ts:1'), nitAt('src/b.ts:2'))])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/`)).toMatch(/ 2 files {2}✗1 {2}n1$/)
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/ ✗1 {4}$/)
  expect(await pane.find({ type: 'Text', text: /^key: ✗ important {2}n nit$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^key:.*(✓|p pre)/ })).toBeUndefined()
  await pane.unmount()

  // Right-aligned: a two-digit count widens its column for every row.
  const tenNits = Array.from({ length: 10 }, (_, i) => nitAt(`src/a.ts:${i + 2}`, `Naming ${i}`))
  await reload($, files, inRounds([survivorsMd(impAt('src/a.ts:1'), ...tenNits, nitAt('src/b.ts:1'))]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const folder = await rowOf(pane, `${TREE}src/`) ?? ''
  const a = await rowOf(pane, `${TREE}src/a.ts`) ?? ''
  const b = await rowOf(pane, `${TREE}src/b.ts`) ?? ''
  expect(folder).toMatch(/ 2 files {2}✗1 {2}n11$/)
  expect(a).toMatch(/ ✗1 {2}n10$/)
  expect(b).toMatch(/b\.ts +n1$/)
  expect(b).toMatch(/ {5}n1$/)
  expect(new Set([cols(folder), cols(a), cols(b)]).size).toBe(1)
  await pane.unmount()
})

test('a finding fixed since an earlier round shows ✓ under its file, folded unless the task is HIGH', async ($, on) => {
  const r1 = survivorsMd(impAt('app/x.py:3'))
  const elsewhere = survivorsMd(nitAt('lib/z.py:5'))
  const files = inRounds([r1, elsewhere])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const fixedRow = `${TREE}app/x.py:3#0`
  // MEDIUM: the folder is open, and the file shows ✓1, folded.
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/`)).toMatch(/^▾ app\//)
  expect(await rowOf(pane, `${TREE}app/x.py`)).toMatch(/^ {2}▸ x\.py +✓1 {4}$/)
  expect((await treeKeys(pane)).filter(k => k.startsWith(`${TREE}app/x.py:`))).toEqual([])
  await pane.unmount()

  // HIGH: the fixed row shows without a press.
  await reload($, files, inRounds([r1, elsewhere], { risk: 'HIGH' }))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, fixedRow)).toMatch(/✓ :3 round 1 → fixed by round 2$/)
  await pane.unmount()

  // Kept in rounds 1 and 2, gone in round 3.
  await reload($, files, inRounds([r1, r1, elsewhere], { risk: 'HIGH' }))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, fixedRow)).toMatch(/✓ :3 round 2 → fixed by round 3$/)
  await pane.unmount()

  // IMPORTANT in round 1, a NIT in round 2, gone in round 3: the round is the last that kept it as IMPORTANT.
  await reload($, files, inRounds([r1, survivorsMd(nitAt('app/x.py:3', 'Unescaped CSV fields')), elsewhere], { risk: 'HIGH' }))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, fixedRow)).toMatch(/✓ :3 round 1 → fixed by round 3$/)
  await pane.unmount()

  // Fixed by round 2, shown under round 3.
  await reload($, files, inRounds([survivorsMd(impAt('app/x.py:3'), nitAt('lib/z.py:5')), elsewhere, elsewhere], { risk: 'HIGH' }))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in round 3$/ })).toBeDefined()
  expect(await rowOf(pane, fixedRow)).toMatch(/✓ :3 round 1 → fixed by round 2$/)
  await pane.unmount()

  // Round 2 kept nothing: the fix still shows, and the key names only ✓.
  await reload($, files, inRounds([r1, NOTHING_KEPT]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^the verifier kept nothing in round 2$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^key: ✓ fixed this run$/ })).toBeDefined()
  expect(await rowOf(pane, `${TREE}app/x.py`)).toMatch(/x\.py +✓1$/)
  // On MEDIUM a press opens the file to its fixed row.
  expect(await rowOf(pane, fixedRow)).toBeUndefined()
  await pane.press({ key: `${TREE}app/x.py` })
  expect(await rowOf(pane, fixedRow)).toMatch(/✓ :3 round 1 → fixed by round 2$/)
  await pane.unmount()
})

test('a finding whose line moved, or whose severity changed, is not shown as fixed', async ($, on) => {
  const files = inRounds([survivorsMd(impAt('app/x.py:3')), survivorsMd(impAt('app/x.py:6'))])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const noFix = async (pane: Drawn) => expect((await allRows(pane)).some(t => t.includes('✓'))).toBe(false)
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/x.py`)).toMatch(/x\.py +✗1 *$/)
  expect(await rowOf(pane, `${TREE}app/x.py:6#0`)).toMatch(/✗ :6 Unescaped CSV fields$/)
  await noFix(pane)
  await pane.unmount()

  await reload($, files, inRounds([survivorsMd(impAt('app/x.py:3')), survivorsMd(nitAt('app/x.py:3', 'Unescaped CSV fields'))]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/x.py`)).toMatch(/x\.py +n1 *$/)
  await noFix(pane)
  await pane.unmount()

  // Two kept, one left: the one kept pairs with the nearest line, so :3 is the fixed one.
  await reload($, files, inRounds([survivorsMd(impAt('app/x.py:3'), impAt('app/x.py:9')), survivorsMd(impAt('app/x.py:8'))]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/x.py`)).toMatch(/x\.py +✗1 {2}✓1$/)
  expect(await rowOf(pane, `${TREE}app/x.py:3#0`)).toMatch(/✓ :3 round 1 → fixed by round 2$/)
  expect(await rowOf(pane, `${TREE}app/x.py:8#0`)).toMatch(/✗ :8 /)
  await pane.unmount()

  // Kept in round 1, gone in round 2, back in round 3: open again.
  await reload($, files, inRounds([survivorsMd(impAt('app/x.py:3')), survivorsMd(nitAt('lib/z.py:5')), survivorsMd(impAt('app/x.py:3'))]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/x.py`)).toMatch(/x\.py +✗1$/)
  await noFix(pane)
  await pane.unmount()
})

test('a finding dropped on dispute reads as dropped, not fixed', async ($, on) => {
  const drop = { 1: 'DROP [IMPORTANT] ./app/x.py:3 — (b) handled by the caller\n' }
  // Dropped in round 1, written another way than the survivors.md line; round 2 keeps a finding elsewhere.
  const files = inRounds([survivorsMd(impAt('app/x.py:3')), survivorsMd(nitAt('lib/z.py:5'))], { disputes: drop })
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const dropped = await pane.find({ type: 'Button', key: `${TREE}app/x.py:3#0` })
  expect(dropped?.text).toBe('      · :3 dropped on dispute in round 1')
  // Dim throughout: the row's Text, and every part of it.
  const row = dropped?.children[0] as { props: { dimColor?: boolean }; children: { props?: { dimColor?: boolean } }[] }
  expect(row.props.dimColor).toBe(true)
  expect(row.children.every(c => c.props?.dimColor === true)).toBe(true)
  expect((await allRows(pane)).some(t => t.includes('✓'))).toBe(false)
  await pane.unmount()

  // Dropped in the round on show, while the builder fixes the rest: dim at once, and out of the counts.
  const survivors = survivorsMd(impAt('app/x.py:3'), nitAt('lib/z.py:5'))
  await reload($, files, inRounds([survivors], { disputes: drop, status: 'FIXING' }))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/x.py:3#0`)).toBe('      · :3 dropped on dispute in round 1')
  const rows = await allRows(pane)
  expect(rows.some(t => t.includes('✗'))).toBe(false)
  expect(await pane.find({ type: 'Text', text: /^key: n nit$/ })).toBeDefined()
  // The files' mark totals plus the dropped rows are what the voter kept.
  const fileKeys = (await treeKeys(pane)).filter(k => !k.endsWith('/') && !/#\d+$/.test(k))
  let marks = 0
  for (const k of fileKeys) for (const m of (await rowOf(pane, k) ?? '').matchAll(/ [✗np](\d+)/g)) marks += Number(m[1])
  const droppedRows = rows.filter(t => t.includes('dropped on dispute')).length
  const { important, nit, preExisting } = countFindings(survivors)
  expect(await rowOf(pane, `${TREE}lib/z.py`)).toMatch(/z\.py +n1$/)
  expect(droppedRows).toBe(1)
  expect(marks + droppedRows).toBe(important + nit + preExisting)
  // The voter row says what it dropped, so its counts reconcile with the tree's.
  await pane.unmount()
  expect(await look($, async p => p.find({ type: 'Text', text: /^✗ Verifier vote\s+kept ✗1 n1 · 1 dropped on dispute → fix round$/ }))).toBeDefined()
})

test('a finding is one line, cut at the end; a press shows it in full with a copy path button', async ($, on) => {
  const title = Array.from({ length: 22 }, (_, i) => `quoting${i}`).join(' ')
  expect(title.length).toBeGreaterThanOrEqual(120)
  const seen = world(on, inRounds([`${survivorsMd(impAt('app/x.py:22', title))}Confidence: 92\n`]))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const key = `${TREE}app/x.py:22#0`
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const cut = await rowOf(pane, key) ?? ''
  expect(cut).toEndWith('…')
  expect(cols(cut)).toBeLessThanOrEqual(46)
  expect(await pane.find({ type: 'Button', key: `${key}:copy` })).toBeUndefined()

  await pane.press({ key })
  const first = /^\s*✗ :22 (.*)$/.exec(await rowOf(pane, key) ?? '')?.[1] ?? ''
  const more = (await pane.findAll({ type: 'Box' })).filter(b => b.key?.startsWith(`${key}:more-`)).map(b => b.text.trim())
  expect(more.length).toBeGreaterThan(0)
  expect([first, ...more].join(' ')).toBe(title)
  expect((await pane.find({ type: 'Box', key: `${key}:detail` }))?.text).toMatch(/^ +confidence 92 {2}copy path$/)
  const copyButton = await pane.find({ type: 'Button', key: `${key}:copy` })
  expect(copyButton?.props.label).toBe('copy path')
  await pane.press({ key: `${key}:copy` })
  expect(seen.copied).toEqual(['app/x.py:22'])

  await pane.press({ key })
  expect(await pane.find({ type: 'Button', key: `${key}:copy` })).toBeUndefined()
  expect(await rowOf(pane, key)).toEndWith('…')
  await pane.unmount()
})

test('a press folds or opens a folder or file, and the choice survives a new round', async ($, on) => {
  const files = inRounds([survivorsMd(nitAt('src/export/csv.ts:8'), impAt('src/export/json.ts:3'), nitAt('app/x.py:1')), null])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  const folder = `${TREE}src/export/`
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Button', key: `${folder}csv.ts` })).toBeDefined()
  await pane.press({ key: folder })
  expect(await pane.find({ type: 'Button', key: `${folder}csv.ts` })).toBeUndefined()
  expect(await pane.find({ type: 'Button', key: `${folder}json.ts` })).toBeUndefined()
  expect(await rowOf(pane, folder)).toMatch(/^▸ src\/export\//)
  await pane.unmount()

  // Round 2's vote lands, still with a finding under src/export/: the folder stays folded.
  const r2 = survivorsMd(nitAt('src/export/csv.ts:8'))
  files['.tasks/export-csv/review/round-2/survivors.md'] = r2
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/review/round-2/survivors.md', content: r2 })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in round 2$/ })).toBeDefined()
  expect(await pane.find({ type: 'Button', key: folder })).toBeDefined()
  expect(await pane.find({ type: 'Button', key: `${folder}csv.ts` })).toBeUndefined()

  await pane.press({ key: folder })
  expect(await pane.find({ type: 'Button', key: `${folder}csv.ts` })).toBeDefined()
  await pane.unmount()
})

test("plan-review findings sit under the task's plan.md", async ($, on) => {
  world(on, inRounds([survivorsMd(impAt('.tasks/export-csv/plan.md:14', 'Plan skips the docs step'))], { dir: 'plan-review' }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(await look($, async p => p.find({ type: 'Text', text: /Plan review, round 1 of 2/ }))).toBeDefined()
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await treeKeys(pane)).toEqual([`${TREE}.tasks/export-csv/`, `${TREE}.tasks/export-csv/plan.md`, `${TREE}.tasks/export-csv/plan.md:14#0`])
  expect(await rowOf(pane, `${TREE}.tasks/export-csv/plan.md:14#0`)).toMatch(/✗ :14 Plan skips the docs step$/)
  await pane.unmount()
})

test('with file_icons set to nerd, the terminal shows file type icons, and other surfaces and off show none', { options: { file_icons: 'nerd' } }, async ($, on) => {
  world(on, inRounds([survivorsMd(impAt('src/a.ts:1'), nitAt('src/a.test.ts:2'), nitAt('README.md:3'))]))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  // Each icon is its own Text, in its file type's colour.
  const icon = await pane.find({ type: 'Text', text: /^$/ })
  expect(icon?.props.color).toBe('#519aba')
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toContain(' a.ts')
  expect(await rowOf(pane, `${TREE}src/a.test.ts`)).toContain('\u{F0668} a.test.ts')
  expect(await rowOf(pane, `${TREE}README.md`)).toContain('\u{F0219} README.md')
  expect((await allRows(pane)).some(r => r.includes(''))).toBe(false)
  await pane.unmount()
  // Another surface draws no icon, even with nerd set.
  const other = await $.ui.mount(filesOf({ ...PANE, surface: 'vscode' }))
  expect(await rowOf(other, `${TREE}src/a.ts`)).toBeDefined()
  for (const t of await other.findAll({ type: 'Text' })) expect(t.text).not.toMatch(PUA)
  for (const r of await allRows(other)) expect(r).not.toMatch(PUA)
  await other.unmount()
  expect(iconsOn('off', 'terminal')).toBe(false)
  expect(iconsOn('yes', 'terminal')).toBe(false)
})

test('no tree row is wider than the card, with or without icons', { options: { file_icons: 'nerd' } }, async ($, on) => {
  const long = `${'n'.repeat(67)}.ts`
  const chain = 'first/alpha/bravo/charlie/delta/echo/foxtrot/golf/hotel/last'
  expect(long.length).toBe(70)
  expect(chain.length).toBe(60)
  const title = 'A very long Pattern Category that cannot possibly fit on one row of the docked pane'
  const r2 = survivorsMd(`${impAt(`${chain}/${long}:12`, title)}\nConfidence: 92`, nitAt(`${chain}/b.ts:1`), preAt('lib/old.py:4'))
  world(on, inRounds([survivorsMd(impAt('app/x.py:3')), r2]))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const key = `${TREE}${chain}/${long}:12#0`
  // With nerd on the terminal (icons on), then on vscode (icons off). The open finding stays open across mounts.
  for (const surface of ['terminal', 'vscode'] as const) {
    const pane = await $.ui.mount(filesOf({ ...PANE, surface }))
    if (!(await pane.find({ type: 'Box', key: `${key}:detail` }))) {
      expect(await rowOf(pane, key)).toEndWith('…')
      await pane.press({ key })
    }
    // The rows, an open finding's further lines, the key's lines, and its confidence with the copy button.
    const boxes = await pane.findAll({ type: 'Box' })
    const rows = await allRows(pane)
    const lines = [...rows, ...boxes.filter(b => /:more-\d+$|:tree-key-\d+$|:detail$/.test(b.key ?? '')).map(b => b.text)]
    expect(rows.some(r => PUA.test(r))).toBe(surface === 'terminal')
    expect(boxes.find(b => b.key === `${key}:detail`)?.text).toMatch(/confidence 92 +copy path$/)
    expect(lines.length).toBeGreaterThan(8)
    for (const l of lines) expect(cols(l)).toBeLessThanOrEqual(46)
    // All four marks: the key wraps onto a second line.
    expect(boxes.filter(b => /:tree-key-\d+$/.test(b.key ?? '')).map(b => b.text)).toEqual(['key: ✗ important  ✓ fixed this run  n nit', '     p pre-existing'])
    expect(bare(await rowOf(pane, `${TREE}${chain}/`) ?? '')).toMatch(/^▾ first\/…\/last\/ /)
    expect(bare(await rowOf(pane, `${TREE}${chain}/${long}`) ?? '')).toMatch(/…n+\.ts +✗1/)
    await pane.unmount()
  }
})

test('every tree row is a labelled button, and the copy button reads copy path', async ($, on) => {
  const files = inRounds([survivorsMd(impAt('app/x.py:3')), `${survivorsMd(nitAt('src/a.ts:1'), impAt('src/b.ts:2'))}`])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const buttons = (await pane.findAll({ type: 'Button' })).filter(b => b.key?.includes(':tree:'))
  expect(buttons.length).toBeGreaterThan(4)
  for (const b of buttons) {
    expect(typeof b.props.label).toBe('string')
    expect(b.props.label).toMatch(/\S.*, (open|folded)$/)
  }
  const label = async (key: string) => (await pane.find({ type: 'Button', key }))?.props.label
  expect(await label(`${TREE}src/`)).toBe('src/ folder, 2 files, 1 important, 1 nit, open')
  expect(await label(`${TREE}app/x.py`)).toBe('app/x.py, 1 fixed, folded')
  const finding = `${TREE}src/a.ts:1#0`
  expect(await label(finding)).toBe('nit at src/a.ts:1: Naming, folded')
  await pane.press({ key: finding })
  expect(await label(finding)).toBe('nit at src/a.ts:1: Naming, open')
  expect(await label(`${finding}:copy`)).toBe('copy path')
  // A key press reaches folder and file rows too.
  await pane.press({ key: `${TREE}app/x.py` })
  expect(await label(`${TREE}app/x.py`)).toBe('app/x.py, 1 fixed, open')
  await pane.press({ key: `${TREE}src/` })
  expect(await label(`${TREE}src/`)).toBe('src/ folder, 2 files, 1 important, 1 nit, folded')
  await pane.unmount()

  // The two toggles whose on-screen text is now marks keep their names in words, with their state last.
  await reload($, files, inBothReviews())
  let rounds = await $.ui.mount(ON_TERMINAL)
  const name = 'Review rounds, plan round 1: 1 important, round 2: clean; code round 1: 1 important, round 2: reviewing'
  expect((await rounds.find({ type: 'Button', key: 'toggle-rounds' }))?.props.label).toBe(`${name}, folded`)
  await rounds.press({ key: 'toggle-rounds' })
  expect((await rounds.find({ type: 'Button', key: 'toggle-rounds' }))?.props.label).toBe(`${name}, open`)
  await rounds.unmount()

  files['.tasks/review-pr-12/state.md'] = reviewState('REVIEWED')
  files['.tasks/review-pr-12/run-1/survivors.md'] = SURVIVORS
  await $.tool.call({ tool: 'Bash', command: 'quorum-state --task review-pr-12 set status REVIEWED' })
  rounds = await $.ui.mount(ON_TERMINAL)
  // Beside a task, Reviews starts folded.
  await rounds.press({ key: 'toggle-reviews' })
  const past = (await rounds.find({ type: 'Button', key: 'past-toggle-review-pr-12' }))?.props.label
  expect(past).toMatch(/^review-pr-12, 1 important, 1 nit, MEDIUM, 1 run, .+, folded$/)
  await rounds.unmount()
})

test('tree edge cases: no vote yet, a root file, an outside path, no location, many findings, unicode, an unknown file_icons value', { options: { file_icons: 'yes' } }, async ($, on) => {
  // No round voted yet: no tree and no key, and the reviewer rows as before.
  const files = inRounds([null])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await treeKeys(pane)).toEqual([])
  expect(await pane.find({ type: 'Text', text: /^key:|^the verifier kept/ })).toBeUndefined()
  await pane.unmount()
  expect(await look($, async p => p.find({ type: 'Text', text: /^✓ Logic & edge cases\s+clean$/ }))).toBeDefined()

  // A round counter ahead of the folders on disk: round 1's tree, and nothing throws.
  const ahead = inRounds([survivorsMd(impAt('app/x.py:3'))])
  ahead['.tasks/export-csv/state.md'] = (ahead['.tasks/export-csv/state.md'] ?? '').replace(/^round: \d+$/m, 'round: 2').replace(/^plan_rounds: \d+$/m, 'plan_rounds: 2')
  ahead['.tasks/export-csv/plan-review/round-1/survivors.md'] = NOTHING_KEPT
  await reload($, files, ahead)
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in round 1$/ })).toBeDefined()
  expect(await treeKeys(pane)).toContain(`${TREE}app/x.py:3#0`)
  await pane.unmount()
  expect(await look($, async p => p.find({ type: 'Text', text: /^plan r1 clean  code r1 ✗1 · r2 reviewing$/ }))).toBeDefined()

  // A root file, a path outside the roots, no location, 12 findings on one file, and unicode names.
  const astral = `${'😀'.repeat(40)}.md`
  const many = Array.from({ length: 12 }, (_, i) => nitAt(`lib/many.py:${i + 1}`, `Naming ${i}`))
  const survivors = survivorsMd(nitAt('README.md:3'), nitAt('/repo2/app/x.py:1'), '[NIT] Summary wording', ...many, nitAt('docs/café/naïve.md:2'), nitAt(`docs/${astral}:1`))
  await reload($, files, inRounds([survivors]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const keys = await treeKeys(pane)
  expect(keys).toContain(`${TREE}README.md`)
  expect(await rowOf(pane, `${TREE}README.md`)).toMatch(/^ {2}README\.md /)
  expect(keys).toContain(`${TREE}/repo2/app/x.py`)
  // No location: under `other`, after every file.
  const other = keys.indexOf(`${TREE}:other`)
  expect(other).toBeGreaterThan(-1)
  expect(keys.slice(other)).toEqual([`${TREE}:other`, `${TREE}:other:#0`])
  expect(await rowOf(pane, `${TREE}:other:#0`)).toMatch(/n \(no location\) Summary wording$/)
  const { important, nit, preExisting } = countFindings(survivors)
  expect(keys.filter(k => /#\d+$/.test(k))).toHaveLength(important + nit + preExisting)
  expect(keys.filter(k => k.startsWith(`${TREE}lib/many.py:`))).toHaveLength(12)
  expect(await rowOf(pane, `${TREE}lib/many.py`)).toMatch(/many\.py +n12$/)
  expect(keys).toContain(`${TREE}docs/café/naïve.md`)
  const rows = await allRows(pane)
  // An unknown file_icons value draws no icons.
  for (const t of await pane.findAll({ type: 'Text' })) expect(t.text).not.toMatch(PUA)
  for (const r of rows) {
    expect(r).not.toMatch(PUA)
    expect(cols(r)).toBeLessThanOrEqual(46)
    expect(r).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/)
  }
  expect(await rowOf(pane, `${TREE}docs/${astral}`)).toMatch(/😀…😀+\.md /u)
  await pane.unmount()
})

// ---- The findings tree for standalone reviews

// A standalone review this session runs, with no task: each run's survivors.md, and the range end its state.md log
// line records (`## Run <N> (A..<end>, <tier>)`); the frontmatter's range is the latest run's.
function inRuns(id: string, status: string, runs: { end: string; survivors: string }[], risk = 'MEDIUM'): Record<string, string> {
  const files: Record<string, string> = {
    '.git/HEAD': 'ref: refs/heads/main\n',
    [`.tasks/${id}/state.md`]: `---\nslug: ${id}\nkind: review\nrange: 1a2b3c4..${runs.at(-1)?.end ?? ''}\nsession: sess-a\nrisk: ${risk}\nstatus: ${status}\nround: 0\n---\n${runs.map((r, i) => `## Run ${i + 1} (1a2b3c4..${r.end}, ${risk})\n`).join('')}`,
  }
  runs.forEach((r, i) => {
    files[`.tasks/${id}/run-${i + 1}/logic.md`] = 'Summary: 0 issues found.\n'
    files[`.tasks/${id}/run-${i + 1}/survivors.md`] = r.survivors
  })
  return files
}

test('a standalone review shows a fix only when a later run reviewed a different range end', async ($, on) => {
  const id = 'review-abc1234'
  const scope = `${id}:tree:`
  const once = survivorsMd(impAt('app/x.py:3'))
  const elsewhere = survivorsMd(nitAt('lib/z.py:5'))
  const files = inRuns(id, 'REVIEWING', [{ end: 'b2b2b2b', survivors: once }, { end: 'b2b2b2b', survivors: elsewhere }])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const swap = async (next: Record<string, string>) => {
    for (const k of Object.keys(files)) delete files[k]
    Object.assign(files, next)
    await $.tool.call({ tool: 'Write', file_path: `/repo/.tasks/${id}/state.md`, content: '' })
  }

  // Two runs over the same end reviewed the same code: no ✓.
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in run 2$/ })).toBeDefined()
  expect(await rowOf(pane, `${scope}lib/z.py`)).toMatch(/z\.py +n1$/)
  expect(await pane.find({ type: 'Button', key: `${scope}app/x.py` })).toBeUndefined()
  expect((await allRows(pane)).join('\n')).not.toContain('✓')
  await pane.unmount()

  // Run 2 over a different end: the finding only run 1 kept is fixed.
  await swap(inRuns(id, 'REVIEWING', [{ end: 'b2b2b2b', survivors: once }, { end: 'c3c3c3c', survivors: elsewhere }]))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await rowOf(pane, `${scope}app/x.py`)).toMatch(/x\.py +✓1/)
  await pane.press({ key: `${scope}app/x.py` })
  expect(await rowOf(pane, `${scope}app/x.py:3#0`)).toMatch(/✓ :3 run 1 → fixed by run 2$/)
  await pane.unmount()

  // Ends B, B, C: the run over a new end shows the fix.
  await swap(inRuns(id, 'REVIEWING', [{ end: 'b2b2b2b', survivors: once }, { end: 'b2b2b2b', survivors: elsewhere }, { end: 'c3c3c3c', survivors: elsewhere }]))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in run 3$/ })).toBeDefined()
  expect(await rowOf(pane, `${scope}app/x.py`)).toMatch(/x\.py +✓1/)
  // Still open from the press above: the fold choice is kept per review id.
  expect(await rowOf(pane, `${scope}app/x.py:3#0`)).toMatch(/✓ :3 run 1 → fixed by run 3$/)
  await pane.unmount()
})

test('a /quorum:review card and a past review show their kept findings as the same tree, with fixes from earlier runs', async ($, on) => {
  const id = 'review-pr-12'
  const scope = `${id}:tree:`
  const runs = [
    { end: 'b2b2b2b', survivors: survivorsMd(impAt('app/x.py:3'), nitAt('lib/z.py:5')) },
    { end: 'c3c3c3c', survivors: survivorsMd(impAt('lib/z.py:9', 'Wrong env var'), nitAt('lib/z.py:5')) },
  ]
  const files = inRuns(id, 'REVIEWING', runs)
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // The live card: the latest run's findings as a tree, and run 1's fix as ✓.
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in run 2$/ })).toBeDefined()
  const live = await treeKeys(pane)
  expect(live).toEqual([`${scope}app/`, `${scope}app/x.py`, `${scope}lib/`, `${scope}lib/z.py`, `${scope}lib/z.py:5#0`, `${scope}lib/z.py:9#0`])
  expect(await rowOf(pane, `${scope}app/x.py`)).toMatch(/x\.py +✓1/)
  expect(await rowOf(pane, `${scope}lib/z.py:9#0`)).toMatch(/✗ :9 Wrong env var$/)
  await pane.unmount()

  // Finished, it's history: its row opens to the same tree.
  files[`.tasks/${id}/state.md`] = (files[`.tasks/${id}/state.md`] ?? '').replace(/^status: \w+$/m, 'status: REVIEWED')
  await $.tool.call({ tool: 'Bash', command: `quorum-state --task ${id} set status REVIEWED` })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await treeKeys(pane)).toEqual([])
  await pane.press({ key: `past-toggle-${id}` })
  expect(await treeKeys(pane)).toEqual(live)
  expect(await rowOf(pane, `${scope}app/x.py`)).toMatch(/x\.py +✓1/)
  await pane.unmount()
})

// ---- One vocabulary on the rows around the tree

test('reviewer, voter, builder, and round rows use the tree marks, and the verdict sits on the voter row', async ($, on) => {
  const files = inBothReviews()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // Round 2 is reviewing: each reviewer's counts in marks, ✗ only with an IMPORTANT, ✓ only when clean.
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^✗ Logic & edge cases\s+✗1 n1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✓ Architecture & drift\s+clean$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^• Patterns\s+n1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^○ Verifier vote\s+waiting$/ })).toBeDefined()
  // Review rounds groups the plan and code rounds; opened, a round reads its counts in marks.
  expect(await pane.find({ type: 'Text', text: /^plan r1 ✗1 · r2 clean  code r1 ✗1 · r2 reviewing$/ })).toBeDefined()
  await pane.press({ key: 'toggle-rounds' })
  expect(await pane.find({ type: 'Text', text: /^plan r1  ✗1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^plan r2  clean$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^code r1  ✗1 n1  \(voter kept 2 of 4\)$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^✗1 n1$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^code r2  reviewing…$/ })).toBeDefined()
  await pane.unmount()

  // The vote is in: the voter row carries the verdict, and no separate verdict line renders.
  files['.tasks/export-csv/review/round-2/votes.md'] = SURVIVORS
  files['.tasks/export-csv/review/round-2/survivors.md'] = SURVIVORS
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/review/round-2/survivors.md', content: SURVIVORS })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^✗ Verifier vote\s+kept ✗1 n1 → fix round$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /survives?\b/ })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /^plan r1 ✗1 · r2 clean  code r1 ✗1 · r2 ✗1$/ })).toBeDefined()
  await pane.unmount()

  // A standalone review the builder fixes: its builder row in marks.
  files['.tasks/review-pr-12/state.md'] = reviewState('FIXING')
  files['.tasks/review-pr-12/run-1/survivors.md'] = survivorsMd(impAt('app/report.py:42'))
  await $.tool.call({ tool: 'Bash', command: 'quorum-state --task review-pr-12 set status FIXING' })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^✗ Verifier vote\s+kept ✗1 → fix$/ })).toBeDefined()
  expect(await pane.find({ type: 'Text', text: /^○ Builder\s+fixes ✗1$/ })).toBeDefined()
  await pane.unmount()
})

test("the voter row's next step follows the pipeline: fix round, halts, converges, revise, your call, ready, fix, done", async ($, on) => {
  // A REVIEWED review has no card, but its next step is still done.
  expect(voterNext('standalone', 1, 1, 1, 'REVIEWED')).toBe('done')
  // A map's task breakdown: ready for the person when clean, else their call.
  expect(voterNext('breakdown', 0, 1, 0, '')).toBe('ready for you')
  expect(voterNext('breakdown', 2, 1, 0, '')).toBe('your call')

  const imp = survivorsMd(impAt('app/x.py:3'))
  const nit = survivorsMd(nitAt('app/x.py:3'))
  const files = inRounds([imp])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const voter = async () => {
    const pane = await $.ui.mount(ON_TERMINAL)
    const text = (await pane.find({ type: 'Text', text: /^[✓✗] Verifier vote/ }))?.text
    await pane.unmount()
    return text
  }

  // Code review, of max_rounds 3.
  expect(await voter()).toMatch(/^✗ Verifier vote\s+kept ✗1 → fix round$/)
  await reload($, files, inRounds([imp, imp, imp]))
  expect(await voter()).toMatch(/^✗ Verifier vote\s+kept ✗1 → halts$/)
  await reload($, files, inRounds([nit]))
  expect(await voter()).toMatch(/^✓ Verifier vote\s+kept n1 → converges$/)
  await reload($, files, inRounds([NOTHING_KEPT]))
  expect(await voter()).toMatch(/^✓ Verifier vote\s+kept nothing → converges$/)

  // Plan review: revised once, then the person's call.
  await reload($, files, inRounds([imp], { dir: 'plan-review' }))
  expect(await voter()).toMatch(/^✗ Verifier vote\s+kept ✗1 → revise the plan$/)
  await reload($, files, inRounds([imp, imp], { dir: 'plan-review' }))
  expect(await voter()).toMatch(/^✗ Verifier vote\s+kept ✗1 → your call$/)
  await reload($, files, inRounds([nit], { dir: 'plan-review' }))
  expect(await voter()).toMatch(/^✓ Verifier vote\s+kept n1 → ready for you$/)

  // The counts are survivors.md's, after the nit cap, not votes.md's.
  const capped = inRounds([survivorsMd(nitAt('app/x.py:3'), nitAt('app/x.py:5'))])
  capped['.tasks/export-csv/review/round-1/votes.md'] = survivorsMd(nitAt('app/x.py:3'), nitAt('app/x.py:5'), nitAt('app/x.py:7'))
  await reload($, files, capped)
  expect(await voter()).toMatch(/^✓ Verifier vote\s+kept n2 → converges$/)

  // A standalone review: fix while FIXING, else done.
  const id = 'review-abc1234'
  for (const [status, next] of [['FIXING', 'fix'], ['REVIEWING', 'done']] as const) {
    for (const k of Object.keys(files)) delete files[k]
    Object.assign(files, inRuns(id, status, [{ end: 'b2b2b2b', survivors: imp }]))
    await $.tool.call({ tool: 'Write', file_path: `/repo/.tasks/${id}/state.md`, content: '' })
    expect(await voter()).toMatch(new RegExp(`^✗ Verifier vote\\s+kept ✗1 → ${next}$`))
  }
})

// ---- The recorded change on the Now card

// When a list was recorded, in unix seconds as `date +%s` gives it, and a survivors.md written 5 seconds before
// that, in milliseconds as fs.stat gives it: a real pair, so a gate that forgets the `× 1000` fails.
const RECORDED = 1763300000
const VOTED_BEFORE = 1763299995000
const LIST = '.tasks/export-csv/files.tsv'
const PLAN = '.tasks/export-csv/plan.md'
// A files.tsv as bin/quorum-files record writes it: the header, then `LETTER ADDED REMOVED PATH OLD_PATH STEPS FIX`.
const fileRow = (letter: string, added: string, removed: string, path: string, steps = '-', fix = '-', old = '-') =>
  [letter, added, removed, path, old, steps, fix].join('\t')
const filesTsv = (rows: string[], o: { base?: string; since?: string; recorded?: number } = {}) =>
  `# quorum-files 1 head=${'c'.repeat(40)} base=${o.base ?? 'b'.repeat(40)} since=${o.since ?? '-'} recorded=${o.recorded ?? RECORDED}\n${rows.map(r => `${r}\n`).join('')}`
const planMd = (steps: number) => `# Plan\n\n## Steps\n${Array.from({ length: steps }, (_, i) => `${i + 1}. **Step ${i + 1}** — \`x\`\n`).join('')}`
// state.md's built_steps, as quorum-state push writes them.
const builtSteps = (...ns: number[]) => `built_steps:\n${ns.map(n => `  - "${n}"\n`).join('')}`
// The Text a tree row draws `text` in: one of the parts inside its Button's Text, each holding its string.
type Part = { props?: Record<string, unknown>; children: unknown[] }
async function partOf(pane: Drawn, key: string, text: string): Promise<Part | undefined> {
  const inner = ((await pane.find({ type: 'Button', key }))?.children[0] as Part | undefined)?.children ?? []
  return inner.find((c): c is Part => typeof c === 'object' && c !== null && (c as Part).children.join('') === text)
}

// The Review fixture (eval.md): base `b`×40, head `c`×40. export.ts and stream.ts under src/report/, an unplanned
// util.ts, a binary docs/a.png, an added test, a rename, and a planned src/later.ts not changed yet.
const REVIEW_TSV = filesTsv([
  fileRow('M', '86', '3', 'src/report/export.ts', '1'),
  fileRow('M', '41', '0', 'src/report/stream.ts', '3'),
  fileRow('M', '4', '0', 'src/util.ts'),
  fileRow('A', 'bin', 'bin', 'docs/a.png', '2'),
  fileRow('A', '73', '0', 'tests/new.test.ts', '4'),
  fileRow('R', '2', '1', 'src/renamed.ts', '2', '-', 'src/old.ts'),
  fileRow('A', '-', '-', 'src/later.ts', '4'),
])
// Round 1 kept two IMPORTANT findings on export.ts. Round 2 keeps :120 (open), so :88 is fixed by it, plus a nit on
// util.ts and a nit with no location (the `other` group). A fixed finding needs a later round, so round 2 is voted.
const REVIEW_R1 = survivorsMd(impAt('src/report/export.ts:88', 'Unquoted cells'), impAt('src/report/export.ts:120', 'Empty report'))
const REVIEW_R2 = survivorsMd(impAt('src/report/export.ts:120', 'Empty report'), nitAt('src/util.ts:3'), '[NIT] Summary wording')

test('a Files tab folder row rolls up its lines and open findings', { timeoutMs: 60_000 }, () => {
  const view = trackFindings([roundKept(1, REVIEW_R1, '', null), roundKept(2, REVIEW_R2, '', null)], ['/repo'], 'round')
  const change: TreeChange = { files: parseFileList(REVIEW_TSV)?.files ?? [], hasPlan: true, built: [], allBuilt: true, rereview: [] }
  const rows = (show: ShowFilter, width = 120) => treeRows(view, { scope: 's', width, icons: false, isHigh: false, folds: {}, change, show })
  const rowOf = (rs: TreeRow[], path: string) => rs.find(r => r.key === `s:tree:${path}`) as TreeRow
  const textOf = (r: TreeRow) => r.parts.map(p => p.text).join('')
  const cells = (text: string) => [...text].reduce((n, c) => n + (TWO_CELLS.test(c) ? 2 : 1), 0)
  // The rollup drawn on a row, or '' with none.
  const rollupOf = (r: TreeRow) => /\([^)]*\)/.exec(textOf(r))?.[0] ?? ''

  const part = (r: TreeRow, text: string) => r.parts.find(p => p.text === text)

  const all = rows('all')
  // export.ts +86 −3 and stream.ts +41; the open IMPORTANT at :120 counts, the fixed one at :88 doesn't.
  expect(rollupOf(rowOf(all, 'src/report/'))).toBe('(+127 −3 · 1 open)')
  expect(textOf(rowOf(all, 'src/report/'))).not.toContain('files')
  // src/ adds util.ts (+4, its nit open), renamed.ts (+2 −1), and later.ts (not changed yet, nothing).
  expect(rollupOf(rowOf(all, 'src/'))).toBe('(+133 −4 · 2 open)')
  expect(rollupOf(rowOf(all, 'tests/'))).toBe('(+73)')
  // A binary file adds nothing: a rollup of all zeros isn't drawn, and the folder keeps its dim `1 file`.
  expect(rollupOf(rowOf(all, 'docs/'))).toBe('')
  expect(part(rowOf(all, 'docs/'), '1 file')?.dim).toBe(true)
  expect(part(rowOf(all, 'src/report/'), '+127')?.color).toBe('success')
  expect(part(rowOf(all, 'src/report/'), '−3')?.color).toBe('error')
  expect(part(rowOf(all, 'src/report/'), '(')).toEqual({ text: '(', italic: true })
  expect(part(rowOf(all, 'src/report/'), ' · 1 open')).toEqual({ text: ' · 1 open', italic: true })
  expect(rowOf(all, 'src/report/').label).toBe('src/report/ folder, 2 files, 127 lines added, 3 removed, 1 open finding, 1 important, 1 fixed, open')
  expect(rowOf(all, 'src/').label).toBe('src/ folder, 5 files, 133 lines added, 4 removed, 2 open findings, 1 important, 1 fixed, 1 nit, open')
  expect(rowOf(all, 'tests/').label).toBe('tests/ folder, 1 file, 73 lines added, open')
  expect(rowOf(all, 'docs/').label).toBe('docs/ folder, 1 file, open')

  // Only the shown files count: under findings, export.ts and util.ts.
  const findings = rows('findings')
  expect(rollupOf(rowOf(findings, 'src/'))).toBe('(+90 −3 · 2 open)')
  expect(rowOf(findings, 'src/').label).toMatch(/^src\/ folder, 2 files, 90 lines added, 3 removed, 2 open findings,/)
  // A folder counts the files the filter shows: src/report/ holds export.ts and stream.ts, but only export.ts shows.
  expect(rowOf(findings, 'src/report/').label).toMatch(/^src\/report\/ folder, 1 file, 86 lines added, 3 removed, 1 open finding,/)
  expect(rollupOf(rowOf(rows('unplanned'), 'src/'))).toBe('(+4 · 1 open)')
  expect(rowOf(rows('unplanned'), 'src/').label).toMatch(/^src\/ folder, 1 file, 4 lines added, 1 open finding,/)

  // A dropped finding isn't open: util.ts's IMPORTANT dropped on dispute leaves src/ with export.ts's one.
  const withDrop = trackFindings([roundKept(1, survivorsMd(impAt('src/report/export.ts:120', 'Empty report'), impAt('src/util.ts:3')), 'DROP [IMPORTANT] src/util.ts:3 — handled', null)], ['/repo'], 'round')
  const dropRows = treeRows(withDrop, { scope: 's', width: 120, icons: false, isHigh: false, folds: {}, change, show: 'all' })
  expect(rollupOf(rowOf(dropRows, 'src/'))).toBe('(+133 −4 · 1 open)')
  expect(rowOf(dropRows, 'src/').label).toMatch(/^src\/ folder, 5 files, 133 lines added, 4 removed, 1 open finding,/)

  // Each part of the rollup's words stands alone: a folder with only removed lines reads `5 removed`.
  const gone: TreeChange = { files: parseFileList(filesTsv([fileRow('D', '0', '5', 'gone/old.ts')]))?.files ?? [], hasPlan: true, built: [], allBuilt: true, rereview: [] }
  const goneRow = rowOf(treeRows(null, { scope: 's', width: 120, icons: false, isHigh: false, folds: {}, change: gone, show: 'all' }), 'gone/')
  expect(rollupOf(goneRow)).toBe('(−5)')
  expect(goneRow.label).toBe('gone/ folder, 1 file, 5 removed, open')

  // Narrowing the pane drops `· K open` first, then the rollup, and never brings either back. A file row keeps its
  // line counts whenever a rollup draws.
  const seen: string[] = []
  for (let w = 120; w >= 24; w--) {
    const at = rows('all', w)
    for (const r of at.filter(r => r.kind !== 'finding')) expect(cells(textOf(r))).toBeLessThanOrEqual(w)
    const end = rollupOf(rowOf(at, 'src/report/'))
    const form = end === '(+127 −3 · 1 open)' ? 'full' : end === '(+127 −3)' ? 'lines' : end === '' ? 'none' : `other ${end}`
    if (seen.at(-1) !== form) seen.push(form)
    if (form !== 'none') expect(textOf(rowOf(at, 'src/report/export.ts'))).toContain('+86 −3')
  }
  expect(seen).toEqual(['full', 'lines', 'none'])
})

test('treeRows keeps only the files a show filter shows, their folders unfolded', () => {
  const view = trackFindings([roundKept(1, REVIEW_R1, '', null), roundKept(2, REVIEW_R2, '', null)], ['/repo'], 'round')
  const change: TreeChange = { files: parseFileList(REVIEW_TSV)?.files ?? [], hasPlan: true, built: [], allBuilt: true, rereview: [] }
  const base = { scope: 's', width: 80, icons: false, isHigh: false, folds: {}, change }
  const shown = (rows: TreeRow[], kind: TreeRow['kind']) => rows.filter(r => r.kind === kind).map(r => r.key.slice('s:tree:'.length))
  const at = (show: ShowFilter, extra: Partial<Parameters<typeof treeRows>[1]> = {}) => treeRows(view, { ...base, ...extra, show })
  expect(shown(at('all'), 'file')).toEqual(['docs/a.png', 'src/report/export.ts', 'src/report/stream.ts', 'src/later.ts', 'src/renamed.ts', 'src/util.ts', 'tests/new.test.ts'])
  // A fixed finding counts; a dropped one doesn't. The `other` group stays only under all and findings.
  expect(shown(at('findings'), 'file')).toEqual(['src/report/export.ts', 'src/util.ts'])
  expect(shown(at('findings'), 'other')).toEqual([':other'])
  expect(shown(at('changed'), 'file')).toEqual(['docs/a.png', 'src/report/export.ts', 'src/report/stream.ts', 'src/renamed.ts', 'src/util.ts', 'tests/new.test.ts'])
  expect(shown(at('changed'), 'other')).toEqual([])
  expect(shown(at('unplanned'), 'file')).toEqual(['src/util.ts'])
  expect(shown(at('not-yet'), 'file')).toEqual(['src/later.ts'])
  // A folder with no shown file has no row.
  expect(shown(at('unplanned'), 'folder')).toEqual(['src/'])
  const onlyDropped = trackFindings([roundKept(1, survivorsMd(impAt('src/util.ts:3')), 'DROP [IMPORTANT] src/util.ts:3 — handled', null)], ['/repo'], 'round')
  expect(shown(treeRows(onlyDropped, { ...base, show: 'findings' }), 'file')).toEqual([])
  // A filter holds every folder open, whatever its stored fold.
  expect(shown(at('findings', { folds: { 's:tree:src/': false, 's:tree:src/report/': false } }), 'file')).toEqual(['src/report/export.ts', 'src/util.ts'])
  // In a 16-file tree a clean folder starts folded under all, and still shows its fixed finding's file under findings.
  const many = [...Array.from({ length: 15 }, (_, i) => fileRow('M', '1', '0', `clean/f${String(i).padStart(2, '0')}.ts`, '1')), fileRow('M', '1', '0', 'src/fixed/x.ts', '1')]
  const fixed = trackFindings([roundKept(1, survivorsMd(impAt('src/fixed/x.ts:1')), '', null), roundKept(2, survivorsMd(nitAt('clean/f00.ts:1')), '', null)], ['/repo'], 'round')
  const big = { ...base, change: { ...change, files: parseFileList(filesTsv(many))?.files ?? [] } }
  expect(shown(treeRows(fixed, { ...big, show: 'all' }), 'file')).not.toContain('src/fixed/x.ts')
  expect(shown(treeRows(fixed, { ...big, show: 'findings' }), 'file')).toEqual(['clean/f00.ts', 'src/fixed/x.ts'])
  // The live row of a file the list doesn't hold shows under all and changed only; a listed file only when kept.
  const live = { path: 'src/new.ts', isFlash: false }
  for (const show of ['all', 'changed'] as const) expect(shown(at(show, { edit: live }), 'file')).toContain('src/new.ts')
  for (const show of ['findings', 'unplanned', 'not-yet'] as const) expect(shown(at(show, { edit: live }), 'file')).not.toContain('src/new.ts')
  expect(shown(at('not-yet', { edit: { path: 'src/util.ts', isFlash: false } }), 'file')).toEqual(['src/later.ts'])
  expect(shown(at('unplanned', { edit: { path: 'src/util.ts', isFlash: false } }), 'file')).toEqual(['src/util.ts'])
})

// ---- The Files tab's show filter line

// The Review fixture as a task: IN_REVIEW (or `status`), round 2 voted, all four plan steps built.
const reviewRepo = (status = 'IN_REVIEW') => ({ ...inRounds([REVIEW_R1, REVIEW_R2], { status, extra: builtSteps(1, 2, 3, 4) }), [PLAN]: planMd(4), [LIST]: REVIEW_TSV })
// The filter Buttons a pane draws, in order.
const showButtons = async (pane: Drawn) => (await pane.findAll({ type: 'Button' })).filter(b => (b.key ?? '').startsWith('files-show:'))
// The filter drawn current: the Button whose text is in brackets, by its key's filter.
const currentShow = async (pane: Drawn) => (await showButtons(pane)).filter(b => /^\[.*\]$/.test(b.text)).map(b => (b.key ?? '').slice('files-show:'.length))
// The file rows a tree draws: tree keys that aren't a folder, a finding or the `other` group, by path.
const fileRowsOf = async (pane: Drawn) => (await treeKeys(pane)).filter(k => !k.endsWith('/') && !k.includes('#') && !k.endsWith('::other')).map(k => k.slice(TREE.length))
// Presses the filter Button `filter` on a Files pane mounted for the press.
async function pressShow($: Engine, filter: ShowFilter, at: ReturnType<typeof filesOf<typeof ON_TERMINAL>> | ReturnType<typeof filesAt> = filesOf(ON_TERMINAL)) {
  const pane = await $.ui.mount(at)
  await pane.press({ key: `files-show:${filter}` })
  await pane.unmount()
}

test('the Files tab draws a show filter line with hotkeys a f h u n', async ($, on) => {
  world(on, reviewRepo())
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const buttons = await showButtons(pane)
  expect(buttons.map(b => [b.key, b.props.hotkey, b.props.plain])).toEqual([
    ['files-show:all', 'a', true], ['files-show:findings', 'f', true], ['files-show:changed', 'h', true], ['files-show:unplanned', 'u', true], ['files-show:not-yet', 'n', true],
  ])
  expect(buttons.map(b => String(b.props.label).split(',')[0])).toEqual([
    'show all: every file', 'show findings: files with a finding that is not dropped', 'show changed: files with changed lines',
    'show unplanned: files no plan step names', 'show not yet: files not changed yet',
  ])
  // One in brackets, the current one, which its label says; the others quiet: italic, in the text colour.
  expect(buttons.map(b => b.text)).toEqual(['all', '[findings]', 'changed', 'unplanned', 'not yet'])
  expect(buttons.filter(b => String(b.props.label).includes(', current')).map(b => b.key)).toEqual(['files-show:findings'])
  expect(buttons.map(b => (b.children[0] as Part | undefined)?.props?.italic)).toEqual([true, undefined, true, true, true])
  expect(buttons.map(b => (b.children[0] as Part | undefined)?.props?.color)).toEqual([undefined, undefined, undefined, undefined, undefined])
  // The line starts `show `, under the tree's key.
  const lines = (await pane.findAll({ type: 'Box' })).filter(b => /^export-csv:show-\d+$/.test(b.key ?? ''))
  expect(lines[0]?.text.startsWith('show all  [findings]')).toBe(true)
  // No Button in the Files pane takes c (group by commit is task 5's).
  expect((await pane.findAll({ type: 'Button' })).filter(b => b.props.hotkey === 'c')).toEqual([])
  await pane.unmount()
})

test('each show filter keeps only its files and their folders', { timeoutMs: 60_000 }, async ($, on) => {
  const files = reviewRepo()
  world(on, files)
  gitRuns(on)
  const sets = stateWrites(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const drawn = async () => look($, async p => ({ files: await fileRowsOf(p), keys: await treeKeys(p) }), filesOf(ON_TERMINAL))
  const seven = ['docs/a.png', 'src/report/export.ts', 'src/report/stream.ts', 'src/later.ts', 'src/renamed.ts', 'src/util.ts', 'tests/new.test.ts']
  const expected: [ShowFilter, string[]][] = [
    ['findings', ['src/report/export.ts', 'src/util.ts']],
    ['changed', seven.filter(p => p !== 'src/later.ts')],
    ['unplanned', ['src/util.ts']],
    ['not-yet', ['src/later.ts']],
    ['all', seven],
  ]
  for (const [filter, paths] of expected) {
    await pressShow($, filter)
    const d = await drawn()
    expect({ filter, files: d.files }).toEqual({ filter, files: paths })
    // The `other` group: under all and findings only.
    expect({ filter, other: d.keys.includes(`${TREE}:other`) }).toEqual({ filter, other: filter === 'all' || filter === 'findings' })
    if (filter === 'unplanned') expect(d.keys.filter(k => k.endsWith('/'))).toEqual([`${TREE}src/`])
  }

  // A 16-file tree: src/fixed/ holds only a fixed finding and starts folded under all; findings draws its file.
  const many = [...Array.from({ length: 15 }, (_, i) => fileRow('M', '1', '0', `clean/f${String(i).padStart(2, '0')}.ts`, '1')), fileRow('M', '1', '0', 'src/fixed/x.ts', '1')]
  await reload($, files, { ...inRounds([survivorsMd(impAt('src/fixed/x.ts:1')), survivorsMd(nitAt('clean/f00.ts:1'))], { extra: builtSteps(1) }), [PLAN]: planMd(1), [LIST]: filesTsv(many) })
  await pressShow($, 'all')
  expect((await drawn()).files).not.toContain('src/fixed/x.ts')
  await pressShow($, 'findings')
  expect((await drawn()).files).toEqual(['clean/f00.ts', 'src/fixed/x.ts'])

  // A live edit row the list doesn't hold, at IN_REVIEW: under all and changed only.
  await reload($, files, reviewRepo())
  await edit($, '/repo/src/new.ts')
  for (const filter of ['all', 'changed', 'findings', 'unplanned', 'not-yet'] as const) {
    await pressShow($, filter)
    expect({ filter, live: (await drawn()).files.includes('src/new.ts') }).toEqual({ filter, live: filter === 'all' || filter === 'changed' })
  }

  // Under findings every folder is held open, so a press on src/ stores no fold and draws the same rows.
  await reload($, files, reviewRepo())
  await pressShow($, 'findings')
  await drain()
  const before = await drawn()
  const folds = sets.length
  await pressFiles($, `${TREE}src/`)
  expect(sets.slice(folds).filter(s => s.key === 'sections')).toEqual([])
  expect(await drawn()).toEqual(before)

  // export.ts's diff stays open under a filter that shows it, and closes under one that hides it: back under all it
  // reads diff closed, no Code draws, and its row keeps its fold (its finding rows still draw).
  const exportKey = `${TREE}src/report/export.ts`
  const codes = () => look($, async p => (await p.findAll({ type: 'Code' })).map(c => c.props.path), filesOf(ON_TERMINAL))
  await pressShow($, 'all')
  await pressFiles($, exportKey)
  expect(await codes()).toEqual(['src/report/export.ts'])
  await pressShow($, 'findings')
  await drain()
  expect(await codes()).toEqual(['src/report/export.ts'])
  expect((await diffOf($, 'src/report/export.ts')).label).toMatch(/, diff open$/)
  // all shows export.ts too, so the press from findings back to all keeps its diff open.
  await pressShow($, 'all')
  await drain()
  expect(await codes()).toEqual(['src/report/export.ts'])
  expect((await diffOf($, 'src/report/export.ts')).label).toMatch(/, diff open$/)
  await pressShow($, 'not-yet')
  await drain()
  await pressShow($, 'all')
  await drain()
  expect((await diffOf($, 'src/report/export.ts')).label).toMatch(/, diff closed$/)
  expect(await codes()).toEqual([])
  expect((await drawn()).keys.filter(k => k.startsWith(`${exportKey}:`))).toEqual([`${exportKey}:88#0`, `${exportKey}:120#0`])
})

test('a show filter with no match says so and keeps the filter line', async ($, on) => {
  // Two planned files, both changed, and a round that kept nothing.
  const planned = filesTsv([fileRow('M', '5', '1', 'app/report.py', '1'), fileRow('A', '9', '0', 'app/util.py', '2')])
  world(on, { ...inRounds([NOTHING_KEPT], { extra: builtSteps(1, 2) }), [PLAN]: planMd(2), [LIST]: planned })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const check = async (filter: ShowFilter, line: string) => {
    await pressShow($, filter)
    const pane = await $.ui.mount(filesOf(ON_TERMINAL))
    const texts = (await pane.findAll({ type: 'Text' })).map(t => t.text)
    expect({ filter, line: texts.includes(line), hint: texts.includes('press a to show all') }).toEqual({ filter, line: true, hint: true })
    // The header and the filter line stay; no file row is drawn.
    expect(texts).toContain('the verifier kept nothing in round 1')
    expect((await showButtons(pane)).length).toBe(5)
    expect(await fileRowsOf(pane)).toEqual([])
    const current = (await showButtons(pane)).find(b => b.key === `files-show:${filter}`)
    expect(String(current?.props.label)).toMatch(new RegExp(`, current, ${line.replace(/^N/, 'n')}$`))
    await pane.unmount()
  }
  await check('unplanned', 'No file is unplanned')
  await check('findings', 'No file has findings')
  // Pressing all brings the rows back.
  await pressShow($, 'all')
  expect(await look($, fileRowsOf, filesOf(ON_TERMINAL))).toEqual(['app/report.py', 'app/util.py'])
  expect(await look($, async p => (await p.findAll({ type: 'Text' })).some(t => t.text === 'press a to show all'), filesOf(ON_TERMINAL))).toBe(false)
})

test('the Files tab starts on findings in Review and keeps a chosen filter until the stage changes', { timeoutMs: 60_000 }, async ($, on) => {
  const files = reviewRepo()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const current = () => look($, currentShow, filesOf(ON_TERMINAL))
  // In Review with a kept finding: findings.
  expect(await current()).toEqual(['findings'])
  // In Review with only a dropped finding, and in Build: all.
  await reload($, files, { ...inRounds([survivorsMd(impAt('src/util.ts:3'))], { disputes: { 1: 'DROP [IMPORTANT] src/util.ts:3 — handled\n' }, extra: builtSteps(1, 2, 3, 4) }), [PLAN]: planMd(4), [LIST]: REVIEW_TSV })
  expect(await current()).toEqual(['all'])
  await reload($, files, reviewRepo('BUILDING'))
  expect(await current()).toEqual(['all'])

  // A press holds through a redraw and a module reload (a session start keeps the atoms) while the stage stays.
  await reload($, files, reviewRepo())
  expect(await current()).toEqual(['findings'])
  await pressShow($, 'changed')
  expect(await current()).toEqual(['changed'])
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(await current()).toEqual(['changed'])

  // CONVERGED puts the rail on Blind test: that stage's default, all. The Files row is folded there; press it open.
  await reload($, files, reviewRepo('CONVERGED'))
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  await pane.press({ key: 'export-csv:files' })
  expect(await currentShow(pane)).toEqual(['all'])
  await pane.unmount()

  // The blind test sends it back to IN_REVIEW: the stage changed twice, so Review's default, not the old press.
  await reload($, files, reviewRepo())
  expect(await current()).toEqual(['findings'])

  // A press holds for its own task only: a refresh that shows another task in another stage leaves it, so the
  // task's return in the same stage finds it again.
  await reload($, files, reviewRepo())
  await pressShow($, 'changed')
  await reload($, files, { ...reviewRepo(), '.git/HEAD': 'ref: refs/heads/feat/import-xls\n', '.tasks/import-xls/state.md': slugState('import-xls', 'BUILDING') })
  await reload($, files, reviewRepo())
  expect(await current()).toEqual(['changed'])
  // Another task, or another stage, gets the default.
  expect(showOf({ slug: 'export-csv', stage: 'Review', filter: 'changed' }, 'export-csv', 'Review', 'findings')).toBe('changed')
  expect(showOf({ slug: 'other-task', stage: 'Review', filter: 'changed' }, 'export-csv', 'Review', 'findings')).toBe('findings')
  expect(showOf({ slug: 'export-csv', stage: 'Build', filter: 'changed' }, 'export-csv', 'Review', 'findings')).toBe('findings')
})

test('the Files tab keeps grouping by folder with no group switch', async ($, on) => {
  world(on, reviewRepo())
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all')
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  // The same rows treeRows gives the task's view and change with no filter, in the pane's width (50 less 4).
  const view = trackFindings([roundKept(1, REVIEW_R1, '', null), roundKept(2, REVIEW_R2, '', null)], ['/repo'], 'round')
  const change: TreeChange = { files: parseFileList(REVIEW_TSV)?.files ?? [], hasPlan: true, built: [1, 2, 3, 4], allBuilt: true, rereview: [] }
  const rows = treeRows(view, { scope: 'export-csv', width: 46, icons: false, isHigh: false, folds: {}, change })
  expect((await treeButtons(pane)).map(b => [b.key, b.text])).toEqual(rows.map(r => [r.key, r.parts.map(p => p.text).join('')]))
  // No group switch: no line reads `by folder` or `by commit`.
  expect((await pane.findAll({ type: 'Text' })).filter(t => /\bby (folder|commit)\b/.test(t.text))).toEqual([])
  await pane.unmount()
})

// A drawn element's text with each plain hotkey Button's `k: ` added, as the terminal paints it (FoundElement.text
// leaves the hotkey prefix out).
type PaintedNode = { type?: string; props?: Record<string, unknown>; children?: unknown[] }
const paintedOf = (node: unknown): string => {
  if (typeof node === 'string') return node
  if (typeof node !== 'object' || node === null) return ''
  const d = node as PaintedNode
  const hotkey = d.props?.hotkey
  return `${typeof hotkey === 'string' ? `${hotkey}: ` : ''}${(d.children ?? []).map(paintedOf).join('')}`
}

test('the Files tab with filters, rollups and a diff fits 38 and 120 columns', { timeoutMs: 60_000 }, async ($, on) => {
  const wide = fileRow('M', '7', '0', 'src/报告/导出数据处理模块.ts', '1')
  world(on, { ...reviewRepo(), [LIST]: filesTsv([...REVIEW_TSV.trim().split('\n').slice(1), wide]) })
  const git = gitRuns(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // A lone surrogate is half a character.
  const isWhole = (text: string) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text)
  for (const columns of [38, 120]) {
    // The tree's width: the body less the pane's 4 columns, so a line that fits it fits the body.
    const width = columns - 4
    for (const filter of ['all', 'findings', 'changed', 'unplanned', 'not-yet'] as const) {
      await pressShow($, filter, filesAt(columns))
      const pane = await $.ui.mount(filesAt(columns))
      const lines = (await pane.findAll({ type: 'Box' })).filter(b => /^export-csv:show-(\d+|empty-\d+|hint-\d+)$/.test(b.key ?? ''))
      const drawn = [...lines.map(b => (b.children ?? []).map(paintedOf).join('')), ...(await treeButtons(pane)).map(b => b.text)]
      for (const text of drawn) expect({ columns, filter, text, fits: cols(text) <= width && isWhole(text) }).toEqual({ columns, filter, text, fits: true })
      const show = lines.filter(b => /show-\d+$/.test(b.key ?? ''))
      // At 38 the filter line wraps between Buttons: each line holds whole items, every filter once.
      if (columns === 38) expect(show.length).toBeGreaterThan(1)
      else expect(show.length).toBe(1)
      expect((await showButtons(pane)).length).toBe(5)
      if (filter === 'all' || filter === 'changed' || filter === 'findings') expect(await rowOf(pane, `${TREE}src/report/export.ts`)).toContain('+86 −3')
      await pane.unmount()
    }
  }

  // export.ts's long diff open alone (a status-free Code and Show all): its lines fit, and the Code takes the tree's
  // width. Then the CJK file's failure with a long stderr line, which closes export.ts, and later.ts unfolded with
  // `no diff yet`: each diff line fits.
  git.answer = argv => (argv.at(-1) === 'src/报告/导出数据处理模块.ts' ? { ...exited(128), stderr: `fatal: ${'很长的错误'.repeat(30)}\n` }
    : exited(0, [hunkAt(1, 6), hunkAt(20, 8), hunkAt(40, 9)].join('')))
  await pressShow($, 'all', filesAt(38))
  const diffLines = async (columns: number, keys: string[]) => {
    const width = columns - 4
    const pane = await $.ui.mount(filesAt(columns))
    const lines = (await pane.findAll({ type: 'Box' })).filter(b => /:(no-diff|diff-status|show-all-line|diff-long)$/.test(b.key ?? ''))
    expect({ columns, keys: lines.map(b => (b.key ?? '').replace(/^.*:/, '')) }).toEqual({ columns, keys })
    const drawn = [...lines.map(b => (b.children ?? []).map(paintedOf).join('')), ...(await treeButtons(pane)).map(b => b.text)]
    for (const text of drawn) expect({ columns, text, fits: cols(text) <= width && isWhole(text) }).toEqual({ columns, text, fits: true })
    expect(await rowOf(pane, `${TREE}src/report/export.ts`)).toContain('+86 −3')
    return pane
  }
  await pressFiles($, `${TREE}src/report/export.ts`, filesAt(38))
  for (const columns of [38, 120]) {
    const pane = await diffLines(columns, ['show-all-line'])
    expect((await pane.find({ type: 'Box', key: `${TREE}src/report/export.ts:diff` }))?.props.width).toBe(columns - 4)
    await pane.unmount()
  }
  for (const path of ['src/报告/导出数据处理模块.ts', 'src/later.ts']) await pressFiles($, `${TREE}${path}`, filesAt(38))
  // The failure line is cut to the body width with `…` (rd.md requirement 12).
  for (const columns of [38, 120]) {
    const pane = await diffLines(columns, ['diff-status', 'no-diff'])
    const status = (await pane.find({ type: 'Box', key: `${TREE}src/报告/导出数据处理模块.ts:diff-status` }))?.text.trim() ?? ''
    expect({ columns, status, isCut: /^diff failed: fatal:.*…$/.test(status) }).toEqual({ columns, status, isCut: true })
    await pane.unmount()
  }
})

test('Files tab controls are labelled for the keyboard', { timeoutMs: 60_000 }, async ($, on) => {
  world(on, reviewRepo())
  const git = gitRuns(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const labels = (await showButtons(pane)).map(b => [b.props.hotkey, b.props.label])
  expect(labels).toEqual([
    ['a', 'show all: every file'],
    ['f', 'show findings: files with a finding that is not dropped, current, 2 files shown'],
    ['h', 'show changed: files with changed lines'],
    ['u', 'show unplanned: files no plan step names'],
    ['n', 'show not yet: files not changed yet'],
  ])
  // A filter press sets the filter. It also moves the focus to the pressed Button (`$.ui.focus`), which this kit
  // can't answer: its call rejects with `no implementation for ui.focus` whatever hook the test registers, and the
  // press still lands.
  await pane.press({ key: 'files-show:changed' })
  await pane.unmount()
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect((await showButtons(pane)).find(b => b.key === 'files-show:changed')?.props.label).toBe('show changed: files with changed lines, current, 6 files shown')
  await pane.unmount()

  // A changed file's row says its diff is closed, then open; a file not changed yet says neither.
  await pressShow($, 'all')
  const label = async (path: string) => (await diffOf($, path)).label
  const stream = 'src/report/stream.ts'
  expect(await label(stream)).toMatch(/, diff closed$/)
  expect(await label('src/later.ts')).not.toMatch(/diff (open|closed)/)
  git.answer = () => exited(0, [hunkAt(1, 6), hunkAt(20, 8), hunkAt(40, 9)].join(''))
  await pressFiles($, `${TREE}${stream}`)
  expect(await label(stream)).toMatch(/, diff open$/)
  // Show all names the lines it will draw, and draws them. Its press also moves the focus to the file's row, which
  // this kit can't answer (as for the filter press above).
  expect((await diffOf($, stream)).showAll).toBe('Show all, 23 lines of the diff')
  await pressFiles($, `${TREE}${stream}:show-all`)
  expect((await diffOf($, stream)).code[0]?.split('\n')).toHaveLength(23)
  // A run in flight, then a failed one: the label carries the line the row draws.
  git.answer = () => 'hold'
  await pressFiles($, `${TREE}src/util.ts`)
  expect(await label('src/util.ts')).toMatch(/, diff open, loading diff…$/)
  git.held.shift()?.release(exited(2))
  await drain()
  expect(await label('src/util.ts')).toMatch(/, diff open, diff failed: exit 2$/)
})

test('the filter hotkeys work only while the Files pane draws them', async ($, on) => {
  world(on, reviewRepo('BUILDING'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const files = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await currentShow(files)).toEqual(['all'])
  // The Button with hotkey f is findings'.
  const f = (await showButtons(files)).find(b => b.props.hotkey === 'f')
  await files.press({ key: f?.key ?? '' })
  expect(await currentShow(files)).toEqual(['findings'])
  await files.unmount()
  // The Quorum pane draws none of the five hotkeys.
  const quorum = await $.ui.mount(ON_TERMINAL)
  expect((await quorum.findAll({ type: 'Button' })).filter(b => ['a', 'f', 'h', 'u', 'n'].includes(String(b.props.hotkey)))).toEqual([])
  await quorum.unmount()
})

// ---- The Files tab's diff on press

// A hunk of `size` lines in all (its `@@` line and `size - 1` context lines), its lines from `a`, each naming `tag`.
const hunkAt = (a: number, size: number, tag = 'l') =>
  `@@ -${a},${size - 1} +${a},${size - 1} @@\n${Array.from({ length: size - 1 }, (_, i) => ` ${tag}${a}.${i}\n`).join('')}`
// What the fake git answers a run: a finished child, an Error (the run rejects), or 'hold' (pending until released).
type GitAnswer = ReturnType<typeof exited> | Error | 'hold'
type GitRun = { argv: string[]; cwd: string | undefined; env: Record<string, string> | undefined; timeoutMs: number | undefined }
// The fake process.run beneath the Files tab's diff: each run whose argv[0] is `git` is recorded (its argv, cwd, env
// and timeout) and answered by `git.answer(argv)`, by default a 3-line hunk naming the argv's last path; a held run
// waits in `git.held` until the test calls its `release`. Any other command (gh, quorum-map) rejects as not found, as
// the other tests' fakes answer it. `git.of(path)`: the runs whose argv names `path`.
function gitRuns(on: On) {
  const git = {
    runs: [] as GitRun[],
    held: [] as { argv: string[]; release: (r: ReturnType<typeof exited> | Error) => void }[],
    answer: (argv: string[]): GitAnswer => exited(0, hunkAt(1, 3, argv.at(-1) ?? '')),
    of: (path: string) => git.runs.filter(r => r.argv.includes(path)),
  }
  on('process.run', (_, e) => {
    if (e.argv[0] !== 'git') throw new Error(`${e.argv[0]}: command not found`)
    const argv = [...e.argv]
    git.runs.push({ argv, cwd: e.init?.cwd, env: e.init?.env, timeoutMs: e.init?.timeoutMs })
    const a = git.answer(argv)
    if (a === 'hold') {
      return new Promise<{ value: ReturnType<typeof exited> }>((resolve, reject) => {
        git.held.push({ argv, release: r => (r instanceof Error ? reject(r) : resolve({ value: r })) })
      })
    }
    if (a instanceof Error) throw a
    return { value: a }
  })
  return git
}
// A world for the diff tests: `world()` with a fake clock the test moves (`clock.now`), whose next `clock.fails` reads
// are refused, a turn's end the engine answers, and the fake git. `mtimes` is `world()`'s, which a test may write to move a file's mtime.
function diffWorld(on: On, files: Record<string, string>, mtimes: Record<string, number> = {}) {
  const seen = world(on, files, '/repo', mtimes, [], { clock: false })
  const clock = { now: 1_000, fails: 0 }
  on('clock.now', () => {
    if (clock.fails <= 0) return { value: clock.now }
    clock.fails--
    return { deny: 'test' }
  })
  on('clock.every', () => ({ deny: 'test' }))
  on('clock.after', () => ({ value: undefined }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  return { seen, clock, git: gitRuns(on) }
}
// Lets a diff run the dashboard started go as far as it can: its reads and stats take more turns than one settle.
const drain = async () => {
  for (let i = 0; i < 10; i++) await settle()
}
type FilesAt = ReturnType<typeof filesOf<typeof ON_TERMINAL>> | ReturnType<typeof filesAt>
// Mounts the Files pane (the terminal's, unless given), presses `key`, unmounts, and lets what the press started run.
async function pressFiles($: Engine, key: string, at: FilesAt = filesOf(ON_TERMINAL)) {
  const pane = await $.ui.mount(at)
  await pane.press({ key })
  await pane.unmount()
  await drain()
}
// A file's diff as the terminal Files pane draws it (at 50 body columns, unless given): its row's label, the source of
// each `Code` drawn for it, the text of each of its diff lines (`no diff yet`, the status line, the too-long note), and
// its `Show all` Button's label.
async function diffOf($: Engine, path: string, at: FilesAt = filesOf(ON_TERMINAL)) {
  const key = `${TREE}${path}`
  return look($, async p => ({
    label: String((await p.find({ type: 'Button', key }))?.props.label ?? ''),
    code: (await p.findAll({ type: 'Code' })).filter(c => c.props.path === path).map(c => String(c.props.source)),
    lines: (await p.findAll({ type: 'Box' })).filter(b => [`${key}:no-diff`, `${key}:diff-status`, `${key}:diff-long`].includes(b.key ?? '')).map(b => b.text.trim()),
    showAll: (await p.find({ type: 'Button', key: `${key}:show-all` }))?.props.label,
  }), at as ReturnType<typeof filesOf<typeof ON_TERMINAL>>)
}
// Whether a file's diff status line draws quiet (italic) in the terminal Files pane (at 50 body columns, unless
// given).
async function statusDim($: Engine, path: string, at: FilesAt = filesOf(ON_TERMINAL)) {
  return look($, async p => {
    const line = await p.find({ type: 'Box', key: `${TREE}${path}:diff-status` })
    return (line?.children[0] as Part | undefined)?.props?.italic === true
  }, at as ReturnType<typeof filesOf<typeof ON_TERMINAL>>)
}
const DIFF_ARGV = ['git', 'diff', '--no-ext-diff', '--no-textconv', '--no-color']
const BASE = 'b'.repeat(40)
// The Review fixture with state.md's `worktree` set to /wt.
const inWorktree = () => {
  const files: Record<string, string> = reviewRepo()
  files['.tasks/export-csv/state.md'] = files['.tasks/export-csv/state.md']!.replace('\n---\n## Round 1', '\nworktree: /wt\n---\n## Round 1')
  return files
}

test('a press on a file opens its findings then its diff, and a second press closes it', { timeoutMs: 60_000 }, async ($, on) => {
  const files = reviewRepo()
  const { git } = diffWorld(on, files)
  await $.session.start(START)
  await pressShow($, 'all')
  const exportKey = `${TREE}src/report/export.ts`
  const findingRows = () => look($, async p => (await treeKeys(p)).filter(k => k.startsWith(`${exportKey}:`)), filesOf(ON_TERMINAL))
  const codes = () => look($, async p => (await p.findAll({ type: 'Code' })).map(c => [c.props.format, c.props.path]), filesOf(ON_TERMINAL))
  // Before any press, export.ts is unfolded for its open finding, and nothing draws a Code.
  expect(await findingRows()).toEqual([`${exportKey}:88#0`, `${exportKey}:120#0`])
  expect(await codes()).toEqual([])
  // A first press keeps the finding rows and adds one Code, the file's diff; a second removes it and folds the row.
  await pressFiles($, exportKey)
  expect(await findingRows()).toEqual([`${exportKey}:88#0`, `${exportKey}:120#0`])
  expect(await codes()).toEqual([['diff', 'src/report/export.ts']])
  await pressFiles($, exportKey)
  expect(await findingRows()).toEqual([])
  expect(await codes()).toEqual([])
  // A file with no findings unfolds and opens too.
  await pressFiles($, `${TREE}src/report/stream.ts`)
  expect(await codes()).toEqual([['diff', 'src/report/stream.ts']])
  // A file not changed yet toggles its fold, an unfolded one drawing `no diff yet`, and runs nothing.
  const runs = git.runs.length
  await pressFiles($, `${TREE}src/later.ts`)
  expect((await diffOf($, 'src/later.ts')).lines).toEqual(['no diff yet'])
  await pressFiles($, `${TREE}src/later.ts`)
  expect((await diffOf($, 'src/later.ts')).lines).toEqual([])
  // With the list's base `-`, a changed file's press toggles its fold too.
  await reload($, files, { ...reviewRepo(), [LIST]: filesTsv(REVIEW_TSV.trim().split('\n').slice(1), { base: '-' }) })
  await pressFiles($, exportKey)
  expect(await findingRows()).toEqual([`${exportKey}:88#0`, `${exportKey}:120#0`])
  expect(await diffOf($, 'src/report/export.ts')).toMatchObject({ code: [], lines: ['no diff yet'] })
  expect(git.runs.length).toBe(runs)
})

test("opening a file's diff closes the one that was open", { timeoutMs: 60_000 }, async ($, on) => {
  const { git } = diffWorld(on, reviewRepo())
  await $.session.start(START)
  await pressShow($, 'all')
  const exportKey = `${TREE}src/report/export.ts`
  const codes = () => look($, async p => (await p.findAll({ type: 'Code' })).map(c => c.props.path), filesOf(ON_TERMINAL))
  const findingRows = () => look($, async p => (await treeKeys(p)).filter(k => k.startsWith(`${exportKey}:`)), filesOf(ON_TERMINAL))
  const label = async (path: string) => (await diffOf($, path)).label

  // export.ts's run is held: a press on stream.ts closes export.ts and starts no run until export.ts's ends, and
  // export.ts's result then draws nothing.
  git.answer = argv => (argv.at(-1) === 'src/report/export.ts' ? 'hold' : exited(0, hunkAt(1, 3, argv.at(-1) ?? '')))
  await pressFiles($, exportKey)
  await pressFiles($, `${TREE}src/report/stream.ts`)
  expect(git.runs.map(r => r.argv.at(-1))).toEqual(['src/report/export.ts'])
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'export')))
  await drain()
  expect(git.runs.map(r => r.argv.at(-1))).toEqual(['src/report/export.ts', 'src/report/stream.ts'])
  expect(await codes()).toEqual(['src/report/stream.ts'])
  expect(await label('src/report/export.ts')).toMatch(/, diff closed$/)
  // A later press on export.ts, HEAD and its mtime unchanged, draws its cached result with no run.
  await pressFiles($, exportKey)
  expect(git.of('src/report/export.ts')).toHaveLength(1)
  expect(await codes()).toEqual(['src/report/export.ts'])

  // With export.ts's diff open, a press on stream.ts leaves one Code, stream.ts's; export.ts reads diff closed and keeps
  // its fold, its finding rows still drawn.
  await pressFiles($, `${TREE}src/report/stream.ts`)
  expect(await codes()).toEqual(['src/report/stream.ts'])
  expect(await label('src/report/export.ts')).toMatch(/, diff closed$/)
  expect(await label('src/report/stream.ts')).toMatch(/, diff open$/)
  expect(await findingRows()).toEqual([`${exportKey}:88#0`, `${exportKey}:120#0`])

  // The swap closes util.ts as a second press would, so Show all is cleared: reopened with HEAD and its mtime
  // unchanged, it draws its first 20 lines and Show all again, with no new run.
  git.answer = argv => exited(0, argv.at(-1) === 'src/util.ts' ? hunkAt(1, 31) : hunkAt(1, 3, argv.at(-1) ?? ''))
  await pressFiles($, `${TREE}src/util.ts`)
  const first = await diffOf($, 'src/util.ts')
  expect({ rows: first.code[0]?.split('\n').length, showAll: first.showAll }).toEqual({ rows: 20, showAll: 'Show all, 31 lines of the diff' })
  await pressFiles($, `${TREE}src/util.ts:show-all`)
  expect((await diffOf($, 'src/util.ts')).code[0]?.split('\n')).toHaveLength(31)
  await pressFiles($, `${TREE}src/report/stream.ts`)
  await pressFiles($, `${TREE}src/util.ts`)
  const again = await diffOf($, 'src/util.ts')
  expect({ rows: again.code[0]?.split('\n').length, showAll: again.showAll, runs: git.of('src/util.ts').length })
    .toEqual({ rows: 20, showAll: 'Show all, 31 lines of the diff', runs: 1 })
})

test("a file's diff runs git with -- before every path in every form", { timeoutMs: 60_000 }, async ($, on) => {
  const files = reviewRepo()
  const { git } = diffWorld(on, files)
  // tests/new.test.ts is untracked: its tracked diff prints nothing, check-ignore says it isn't ignored, and the
  // --no-index form exits 1 with its hunk.
  git.answer = argv => (argv[1] === 'check-ignore' ? exited(1)
    : argv.includes('--no-index') ? exited(1, hunkAt(1, 2, 'untracked'))
      : argv.at(-1) === 'tests/new.test.ts' ? exited(0, '')
        : exited(0, hunkAt(1, 3, argv.at(-1) ?? '')))
  await $.session.start(START)
  await pressShow($, 'all')
  // The session start, the filter press and the draws ran no git.
  await look($, async p => p.findAll({}), filesOf(ON_TERMINAL))
  expect(git.runs).toEqual([])
  await pressFiles($, `${TREE}src/report/export.ts`)
  await pressFiles($, `${TREE}src/renamed.ts`)
  await pressFiles($, `${TREE}tests/new.test.ts`)
  expect(git.runs.map(r => r.argv)).toEqual([
    [...DIFF_ARGV, BASE, '--', 'src/report/export.ts'],
    [...DIFF_ARGV, '-M', BASE, '--', 'src/old.ts', 'src/renamed.ts'],
    [...DIFF_ARGV, BASE, '--', 'tests/new.test.ts'],
    ['git', 'check-ignore', '-q', '--', 'tests/new.test.ts'],
    [...DIFF_ARGV, '--no-index', '--', '/dev/null', 'tests/new.test.ts'],
  ])
  const env = { GIT_OPTIONAL_LOCKS: '0', GIT_LITERAL_PATHSPECS: '1' }
  expect(git.runs.map(r => [r.cwd, r.env, r.timeoutMs])).toEqual(git.runs.map(() => ['/repo', env, 10_000]))
  expect((await diffOf($, 'tests/new.test.ts')).code).toEqual(['@@ -1,1 +1,1 @@\n untracked1.0'])
  // A worktree in state.md whose .git exists is the code tree; one whose .git is gone falls back to the session root.
  await reload($, files, { ...inWorktree(), '/wt/.git': 'gitdir: /repo/.git/worktrees/wt\n' })
  await pressFiles($, `${TREE}src/report/stream.ts`)
  expect(git.of('src/report/stream.ts').map(r => r.cwd)).toEqual(['/wt'])
  await reload($, files, inWorktree())
  await pressFiles($, `${TREE}src/util.ts`)
  expect(git.of('src/util.ts').map(r => r.cwd)).toEqual(['/repo'])
})

test('a file path outside the repo runs no git', { timeoutMs: 60_000 }, async ($, on) => {
  const REFUSED = "diff refused: the path isn't inside the repo"
  // Each leaves the repo or reaches .git: also by Windows' trailing dot or space, its 8.3 short name, or an NTFS stream.
  const bad = ['../x.ts', '/etc/passwd', 'C:/x.ts', 'a/../../b.ts', './a.ts', '.git/config', 'src/.GIT/x', 'a\\..\\..\\b.ts',
    '.git./config', 'GIT~1/config', 'src/.git /x', 'a:b']
  const rows = [
    fileRow('M', '1', '0', 'src/ok.ts'),
    fileRow('R', '2', '1', 'src/renamed.ts', '-', '-', 'src/old.ts'),
    ...bad.map(p => fileRow('M', '1', '0', p)),
    fileRow('R', '1', '1', 'src/moved.ts', '-', '-', '..\\x'),
    // An R row whose old path is `-`.
    fileRow('R', '1', '1', 'src/kept.ts'),
    fileRow('A', '3', '0', '.env'),
    fileRow('A', 'bin', 'bin', 'docs/a.png'),
  ]
  const files = { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(1), [LIST]: filesTsv(rows) }
  const { git } = diffWorld(on, files)
  git.answer = argv => (argv[1] === 'check-ignore' ? exited(0)
    : argv.at(-1) === 'src/ok.ts' ? 'hold'
      : argv.at(-1) === '.env' ? exited(0, '')
        : argv.at(-1) === 'docs/a.png' ? exited(0, 'Binary files a and b differ\n')
          : exited(0, hunkAt(1, 3)))
  await $.session.start(START)
  // Each file is read at 120 columns, so no line is cut.
  // While ok.ts's run is held, renamed.ts waits in the press slot; its old path turns bad in files.tsv, and the turn's
  // end reloads the list, before its run would start.
  await pressFiles($, `${TREE}src/ok.ts`)
  await pressFiles($, `${TREE}src/renamed.ts`)
  expect(git.runs.map(r => r.argv.at(-1))).toEqual(['src/ok.ts'])
  files[LIST] = filesTsv(rows.map(r => r.replace('\tsrc/old.ts\t', '\t..\\..\\x\t')))
  await endTurn($)
  await drain()
  git.held.shift()?.release(exited(0, hunkAt(1, 3)))
  await drain()
  expect(git.of('src/renamed.ts')).toEqual([])
  expect((await diffOf($, 'src/renamed.ts', filesAt(120))).lines).toEqual([REFUSED])
  // Each path that leaves the repo, or reaches .git, and each bad old path: a press runs nothing and reads refused, and
  // a second press runs nothing, removes the refusal line and closes the diff.
  for (const path of [...bad, 'src/moved.ts', 'src/kept.ts']) {
    await pressFiles($, `${TREE}${path}`)
    const d = await diffOf($, path, filesAt(120))
    expect({ path, lines: d.lines, label: d.label.endsWith(`, diff open, ${REFUSED}`) }).toEqual({ path, lines: [REFUSED], label: true })
    await pressFiles($, `${TREE}${path}`)
    const again = await diffOf($, path, filesAt(120))
    expect({ path, lines: again.lines, label: again.label.endsWith(', diff closed') }).toEqual({ path, lines: [], label: true })
  }
  expect(git.runs.map(r => r.argv.at(-1))).toEqual(['src/ok.ts'])
  // An ignored .env: its empty tracked diff, then the check, and no --no-index run.
  await pressFiles($, `${TREE}.env`)
  expect(git.of('.env').map(r => r.argv.slice(0, 3))).toEqual([['git', 'diff', '--no-ext-diff'], ['git', 'check-ignore', '-q']])
  expect((await diffOf($, '.env', filesAt(120))).lines).toEqual(['diff refused: the path is ignored'])
  // A binary file's path passes: its press runs one diff, which reads as binary.
  await pressFiles($, `${TREE}docs/a.png`)
  expect(git.of('docs/a.png').map(r => r.argv.slice(0, 2))).toEqual([['git', 'diff']])
  expect(await diffOf($, 'docs/a.png', filesAt(120))).toMatchObject({ code: [], lines: ['binary file: no diff'] })
})

test('git output is cleaned line by line before Code draws it', { timeoutMs: 60_000 }, async ($, on) => {
  const { git } = diffWorld(on, reviewRepo())
  const noisy = [
    'diff --git a/src/report/export.ts b/src/report/export.ts\r', 'index 1234567..89abcde 100644', '--- a/src/report/export.ts', '+++ b/src/report/export.ts',
    '@@ -1,3 +1,4 @@\r', ' \u001b[31mred\u001b[0m\r', '-old\u007f', '+\tx\u0085', '+\u001b]0;title\u0007osc', ' end', '',
  ].join('\n')
  // A body's removed `-- x` and added `++y`, then a second file's header between two hunks.
  const headed = ['@@ -1,1 +1,1 @@', '--- x', '+++y', 'diff --git a/b b/b', '--- a/b', '+++ b/b', '@@ -5,1 +5,1 @@', '-a', '+b', ''].join('\n')
  // A hunk that a `@@` line ends after two of its five lines a side; a hunk a `@@` line ends with no line kept, then
  // one the output's end cuts after its `-` line; and an empty line inside a hunk the output's end cuts.
  const early = ['@@ -1,5 +1,5 @@', ' c1', ' c2', '@@ -9 +9 @@', '-x', '+y', ''].join('\n')
  const cutOff = ['@@ -5 +5 @@', '@@ -1 +1 @@', '-a', ''].join('\n')
  const blank = ['@@ -1,4 +1,4 @@', ' a', '', ' b', ''].join('\n')
  const out: Record<string, string> = { 'src/report/export.ts': noisy, 'src/report/stream.ts': headed, 'src/util.ts': early, 'src/renamed.ts': cutOff, 'tests/new.test.ts': blank }
  git.answer = argv => exited(0, out[argv.at(-1) ?? ''] ?? '')
  await $.session.start(START)
  await pressShow($, 'all')
  // Each file is read before the next press, which closes it.
  await pressFiles($, `${TREE}src/report/export.ts`)
  const [source = ''] = (await diffOf($, 'src/report/export.ts')).code
  expect(source.startsWith('@@ -1,3 +1,4 @@\n')).toBe(true)
  expect([...source].filter(c => c !== '\n' && (c < ' ' || (c >= '\u007f' && c <= '\u009f')))).toEqual([])
  expect(source.split('\n')).toHaveLength(6)
  expect(source.split('\n')).toContain(`+${' '.repeat(8)}x`)
  expect(source).not.toContain('diff --git')
  await pressFiles($, `${TREE}src/report/stream.ts`)
  expect((await diffOf($, 'src/report/stream.ts')).code).toEqual(['@@ -1,1 +1,1 @@\n--- x\n+++y\n@@ -5,1 +5,1 @@\n-a\n+b'])
  // A hunk that ends early keeps its lines, its header written from them.
  await pressFiles($, `${TREE}src/util.ts`)
  expect((await diffOf($, 'src/util.ts')).code).toEqual(['@@ -1,2 +1,2 @@\n c1\n c2\n@@ -9 +9 @@\n-x\n+y'])
  await pressFiles($, `${TREE}src/renamed.ts`)
  expect((await diffOf($, 'src/renamed.ts')).code).toEqual(['@@ -1,1 +1,0 @@\n-a'])
  // The empty line draws as ` ` and counts on both sides.
  await pressFiles($, `${TREE}tests/new.test.ts`)
  expect((await diffOf($, 'tests/new.test.ts')).code).toEqual(['@@ -1,3 +1,3 @@\n a\n \n b'])
})

test('a long diff is cut only at hunk edges, with Show all to 400', { timeoutMs: 60_000 }, async ($, on) => {
  // The Review fixture, plus a file whose diff is one 900-line hunk and one whose hunks are 10 and 396 lines.
  const files: Record<string, string> = { ...reviewRepo(), [LIST]: filesTsv([...REVIEW_TSV.trim().split('\n').slice(1), fileRow('M', '899', '0', 'src/big.ts'), fileRow('M', '404', '0', 'src/two.ts')]) }
  const { git } = diffWorld(on, files)
  // One 30-line hunk: its body mixes context, removed and added lines, with a `\` line among them.
  const body = Array.from({ length: 29 }, (_, i) => (i === 10 ? '\\ No newline at end of file' : [' c', '-r', '+a'][i % 3]!))
  const counted = (lines: string[]) => `@@ -1,${lines.filter(l => l[0] === ' ' || l[0] === '-').length} +1,${lines.filter(l => l[0] === ' ' || l[0] === '+').length} @@`
  const three = [hunkAt(1, 6), hunkAt(20, 8), hunkAt(40, 9)]
  const fifty = Array.from({ length: 50 }, (_, i) => hunkAt(1 + 20 * i, 12))
  const out: Record<string, string> = {
    'src/report/export.ts': three.join(''),
    'src/report/stream.ts': `${[counted(body), ...body].join('\n')}\n`,
    'src/util.ts': fifty.join(''),
    'src/renamed.ts': hunkAt(1, 12),
    'docs/a.png': 'Binary files a and b differ\n',
    'src/big.ts': hunkAt(1, 900),
    'src/two.ts': hunkAt(1, 10) + hunkAt(100, 396),
  }
  git.answer = argv => (argv[1] === 'check-ignore' ? exited(1) : exited(0, out[argv.at(-1) ?? ''] ?? ''))
  await $.session.start(START)
  await pressShow($, 'all')
  const lines = (text: string) => text.trimEnd().split('\n')
  // Each file is pressed, then read before the next press.
  const open = async (path: string, at: FilesAt = filesOf(ON_TERMINAL)) => {
    await pressFiles($, `${TREE}${path}`)
    return diffOf($, path, at)
  }
  // Hunks of 6, 8 and 9 lines: the first two, 14 lines, then Show all.
  const e = await open('src/report/export.ts')
  expect(e.code).toEqual([lines(three[0]! + three[1]!).join('\n')])
  expect(e.showAll).toBe('Show all, 23 lines of the diff')
  // One 30-line hunk: its first 20 lines, its header written out from the kept lines.
  const kept = body.slice(0, 19)
  expect((await open('src/report/stream.ts')).code).toEqual([[counted(kept), ...kept].join('\n')])
  // 50 hunks of 12 lines: Show all draws 33 whole hunks, and says the rest is cut.
  expect((await open('src/util.ts')).code[0]?.split('\n')).toHaveLength(12)
  await pressFiles($, `${TREE}src/util.ts:show-all`)
  // At 120 columns, so the note isn't cut.
  const u = await diffOf($, 'src/util.ts', filesAt(120))
  expect(u.code).toEqual([lines(fifty.slice(0, 33).join('')).join('\n')])
  expect(u.lines).toEqual(['diff too long: 396 of 600 lines shown'])
  expect(u.showAll).toBeUndefined()
  // A 12-line diff draws whole, with no Show all.
  const r = await open('src/renamed.ts')
  expect(r).toMatchObject({ code: [lines(hunkAt(1, 12)).join('\n')], lines: [] })
  expect(r.showAll).toBeUndefined()
  // A binary file, and a diff with no hunk.
  expect(await open('docs/a.png')).toMatchObject({ code: [], lines: ['binary file: no diff'] })
  expect(await open('tests/new.test.ts')).toMatchObject({ code: [], lines: ['no changes against base'] })

  // One 900-line hunk: its first 20 lines, then after Show all its first 400, each under a header written out from
  // the kept lines, the too-long note, and no Show all.
  const bigBody = lines(hunkAt(1, 900)).slice(1)
  const firstOf = (n: number) => [`@@ -1,${n - 1} +1,${n - 1} @@`, ...bigBody.slice(0, n - 1)].join('\n')
  const b = await open('src/big.ts')
  expect({ code: b.code, showAll: b.showAll }).toEqual({ code: [firstOf(20)], showAll: 'Show all, 400 lines of the diff' })
  await pressFiles($, `${TREE}src/big.ts:show-all`)
  const bAll = await diffOf($, 'src/big.ts', filesAt(120))
  expect(bAll).toMatchObject({ code: [firstOf(400)], lines: ['diff too long: 400 of 900 lines shown'] })
  expect(bAll.showAll).toBeUndefined()
  // A close and a reopen clear Show all: 20 lines and the Button again.
  await pressFiles($, `${TREE}src/big.ts`)
  const reopened = await open('src/big.ts')
  expect({ code: reopened.code, showAll: reopened.showAll }).toEqual({ code: [firstOf(20)], showAll: 'Show all, 400 lines of the diff' })
  // So does a refresh run: Show all, then a HEAD move and a turn's end run big.ts's diff again.
  await pressFiles($, `${TREE}src/big.ts:show-all`)
  expect((await diffOf($, 'src/big.ts')).code).toEqual([firstOf(400)])
  const runs = git.of('src/big.ts').length
  files['.git/refs/heads/feat/export-csv'] = `${'9'.repeat(40)}\n`
  await endTurn($)
  await drain()
  expect(git.of('src/big.ts').length).toBe(runs + 1)
  const refreshed = await diffOf($, 'src/big.ts')
  expect({ code: refreshed.code, showAll: refreshed.showAll }).toEqual({ code: [firstOf(20)], showAll: 'Show all, 400 lines of the diff' })

  // Hunks of 10 and 396 lines: the first view draws the first hunk and Show all, though 400 lines draw no more; after
  // it, the too-long note.
  const twoFirst = lines(hunkAt(1, 10)).join('\n')
  const t = await open('src/two.ts')
  expect({ code: t.code, showAll: t.showAll }).toEqual({ code: [twoFirst], showAll: 'Show all, 10 lines of the diff' })
  await pressFiles($, `${TREE}src/two.ts:show-all`)
  const tAll = await diffOf($, 'src/two.ts', filesAt(120))
  expect(tAll).toMatchObject({ code: [twoFirst], lines: ['diff too long: 10 of 406 lines shown'] })
  expect(tAll.showAll).toBeUndefined()
})

test('each drawn diff line is cut at 120 characters and Code ends rows at the pane edge', { timeoutMs: 60_000 }, async ($, on) => {
  const paths = ['src/lines.ts', 'src/wide.ts', 'src/astral.ts', 'src/huge.ts']
  const files: Record<string, string> = {
    ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(1),
    [LIST]: filesTsv(paths.map(p => fileRow('M', '1', '0', p))),
  }
  const { git } = diffWorld(on, files)
  const smile = '\u{1F600}'
  // One hunk: a 300000-character added line, a line of exactly 120, a context line of 300000 spaces, a CJK line,
  // `+x` then astral characters (its 119th character a pair's first half), and a line of astral characters.
  const one = ['@@ -1,1 +1,6 @@', `+${'a'.repeat(300_000)}`, `+${'b'.repeat(119)}`, ` ${' '.repeat(300_000)}`, `+${'漢'.repeat(300)}`, `+x${smile.repeat(1_000)}`, `+${smile.repeat(150_000)}`]
  // 50 hunks of 12 lines, each body line 600 characters: of letters, and of astral characters.
  const fifty = (fill: (i: number) => string) => Array.from({ length: 50 }, (_, h) => [`@@ -${1 + 20 * h},11 +${1 + 20 * h},11 @@`, ...Array.from({ length: 11 }, (_, i) => ` ${fill(i)}`)].join('\n')).join('\n')
  const out: Record<string, string> = {
    'src/lines.ts': one.join('\n'),
    'src/wide.ts': fifty(i => String(i % 10).repeat(599)),
    'src/astral.ts': fifty(() => `${smile.repeat(299)}y`),
    // A first hunk of 30 lines of 300000 characters each.
    'src/huge.ts': ['@@ -1,29 +1,29 @@', ...Array.from({ length: 29 }, (_, i) => ` ${String(i % 10).repeat(300_000)}`)].join('\n'),
  }
  git.answer = argv => exited(0, `${out[argv.at(-1) ?? ''] ?? ''}\n`)
  await $.session.start(START)
  const isWhole = (text: string) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text)
  const open = async (path: string) => {
    await pressFiles($, `${TREE}${path}`)
    return diffOf($, path, filesAt(120))
  }

  // Each long line keeps its first character and its first 118 more, then `…`; the 120-character line stays whole;
  // the hunk's counts don't change; an astral line is cut before a pair's first half, never inside the pair.
  const l = await open('src/lines.ts')
  expect(l.code[0]?.split('\n')).toEqual([
    '@@ -1,1 +1,6 @@', `+${'a'.repeat(118)}…`, `+${'b'.repeat(119)}`, ` ${' '.repeat(118)}…`, `+${'漢'.repeat(118)}…`, `+x${smile.repeat(58)}…`, `+${smile.repeat(59)}…`,
  ])
  expect(l.code[0]!.split('\n').map(x => x.length <= 120 && isWhole(x))).toEqual(Array(7).fill(true))
  // Code ends each row at the pane's edge.
  expect(await look($, async p => (await p.findAll({ type: 'Code' })).map(c => c.props.wrap), filesOf(ON_TERMINAL))).toEqual(['truncate-end'])

  // After Show all, 396 lines of 600 characters (letters or astral) draw within 48399 characters, and the too-long
  // note is a dim line after the Code, not in its source.
  for (const path of ['src/wide.ts', 'src/astral.ts']) {
    await open(path)
    await pressFiles($, `${TREE}${path}:show-all`)
    const d = await diffOf($, path, filesAt(120))
    const source = d.code[0] ?? ''
    expect({ path, rows: source.split('\n').length, fits: source.length <= 48_399, whole: source.split('\n').every(x => x.length <= 120 && isWhole(x)) })
      .toEqual({ path, rows: 396, fits: true, whole: true })
    expect(d.lines).toEqual(['diff too long: 396 of 600 lines shown'])
    expect(source).not.toContain('diff too long')
    const after = await look($, async p => {
      const keys = (await p.findAll({ type: 'Box' })).map(b => b.key ?? '')
      const note = await p.find({ type: 'Box', key: `${TREE}${path}:diff-long` })
      return { isAfter: keys.indexOf(`${TREE}${path}:diff-long`) > keys.indexOf(`${TREE}${path}:diff`), dim: (note?.children[0] as Part | undefined)?.props?.italic === true }
    }, filesOf(ON_TERMINAL))
    expect({ path, ...after }).toEqual({ path, isAfter: true, dim: true })
  }

  // A first hunk of 30 lines of 300000 characters: 20 lines, each cut, and Show all.
  const h = await open('src/huge.ts')
  expect({ rows: h.code[0]?.split('\n').length, head: h.code[0]?.split('\n')[0], long: Math.max(...(h.code[0] ?? '').split('\n').map(x => x.length)), showAll: h.showAll })
    .toEqual({ rows: 20, head: '@@ -1,19 +1,19 @@', long: 120, showAll: 'Show all, 30 lines of the diff' })
})

test("the diff is drawn by one Code element under the file's findings", async ($, on) => {
  diffWorld(on, reviewRepo())
  await $.session.start(START)
  await pressShow($, 'all')
  const k = `${TREE}src/report/export.ts`
  // The open IMPORTANT finding's details open, then the file's diff.
  await pressFiles($, `${k}:120#0`)
  await pressFiles($, k)
  const order = await look($, async p => (await p.findAll({})).flatMap(e => (e.type === 'Code' ? [`Code ${String(e.props.path)}`]
    : (e.type === 'Button' || e.type === 'Box') && (e.key ?? '').startsWith(k) ? [`${e.type} ${(e.key ?? '').slice(k.length)}`] : [])), filesOf(ON_TERMINAL))
  expect(order).toEqual(['Button ', 'Button :88#0', 'Button :120#0', 'Box :120#0:detail', 'Button :120#0:copy', 'Box :diff', 'Code src/report/export.ts'])
  // A press on another file: still one Code in the pane, that file's.
  await pressFiles($, `${TREE}src/report/stream.ts`)
  expect(await look($, async p => (await p.findAll({ type: 'Code' })).map(c => [c.props.format, c.props.path]), filesOf(ON_TERMINAL)))
    .toEqual([['diff', 'src/report/stream.ts']])
})

test('the Files tab scrolls its tree, so rows a long diff pushes down are counted below it', async ($, on) => {
  diffWorld(on, reviewRepo())
  await $.session.start(START)
  await pressShow($, 'all')
  await pressFiles($, `${TREE}src/report/export.ts`)
  // The engine's scrolling Box counts the rows below what shows (overflowY: 'scroll'): the pane holds one, and it
  // holds every tree row, the rows after the open diff included, and the diff, while the keys line stays above it.
  const keysIn = (node: unknown): string[] => {
    if (typeof node !== 'object' || node === null) return []
    const n = node as { type?: string; props?: { key?: string }; children?: unknown[] }
    return [...(n.type === 'Button' && n.props?.key ? [n.props.key] : []), ...(n.children ?? []).flatMap(keysIn)]
  }
  const drawn = await lookFiles($, async p => {
    const scrolls = (await p.findAll({ type: 'Box' })).filter(b => b.props.overflowY === 'scroll')
    const inside = scrolls.flatMap(b => b.children.flatMap(keysIn))
    const rows = await treeKeys(p)
    return {
      scrolls: scrolls.length,
      rowsInside: rows.length > 0 && rows.every(k => inside.includes(k)),
      hasCode: scrolls.some(b => JSON.stringify(b.children).includes('"Code"')),
      keysOutside: !scrolls.some(b => JSON.stringify(b.children).includes('"tab-keys"')),
    }
  })
  expect(drawn).toEqual({ scrolls: 1, rowsInside: true, hasCode: true, keysOutside: true })
})

test('one diff run at a time, the latest press queued', { timeoutMs: 60_000 }, async ($, on) => {
  const untracked = ['src/new.ts', 'src/new2.ts', 'src/new3.ts', 'src/new4.ts', 'src/new5.ts']
  const list = [...Array.from({ length: 10 }, (_, i) => fileRow('M', '1', '0', `src/f${i + 1}.ts`)), ...untracked.map(p => fileRow('A', '3', '0', p))]
  const files: Record<string, string> = { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(1), [LIST]: filesTsv(list) }
  const { seen, git, clock } = diffWorld(on, files)
  const answers: Record<string, GitAnswer> = { 'src/f1.ts': 'hold', 'src/f3.ts': 'hold' }
  // The untracked files' check-ignore and --no-index answers, by path: exit 1 and a hunk unless set here.
  const ignoreAnswers: Record<string, GitAnswer> = { 'src/new2.ts': { ...exited(128), stderr: 'fatal: x\n' }, 'src/new4.ts': new Error('spawn git ENOENT') }
  const noIndexAnswers: Record<string, GitAnswer> = { 'src/new3.ts': exited(2), 'src/new5.ts': new Error('spawn git ENOENT') }
  git.answer = argv => {
    const path = argv.at(-1) ?? ''
    if (argv[1] === 'check-ignore') return ignoreAnswers[path] ?? exited(1)
    if (argv.includes('--no-index')) return noIndexAnswers[path] ?? exited(1, hunkAt(1, 2, 'untracked'))
    if (untracked.includes(path)) return exited(0, '')
    return answers[path] ?? exited(0, hunkAt(1, 3, path))
  }
  const press = (n: number | string) => pressFiles($, `${TREE}${typeof n === 'number' ? `src/f${n}.ts` : n}`)
  const d = (n: number) => diffOf($, `src/f${n}.ts`)
  const ran = () => git.runs.map(r => r.argv.at(-1))
  const runsOf = (n: number) => git.of(`src/f${n}.ts`).length
  const REF = '.git/refs/heads/feat/export-csv'
  await $.session.start(START)

  // Three presses while the first runs: one run. Each press closes the diff open before it, so the third, the open
  // one, reads loading, and the first two read diff closed.
  await press(1)
  await press(2)
  await press(3)
  expect(ran()).toEqual(['src/f1.ts'])
  expect((await d(3)).lines).toEqual(['loading diff…'])
  for (const n of [1, 2]) expect({ n, label: (await d(n)).label.endsWith(', diff closed') }).toEqual({ n, label: true })
  // When the first run ends, only the third file's starts: the second, closed by the third's press, never runs.
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'f1')))
  await drain()
  expect(ran()).toEqual(['src/f1.ts', 'src/f3.ts'])
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'f3')))
  await drain()
  expect((await d(3)).code).toHaveLength(1)
  // f1's and f3's later runs answer at once.
  delete answers['src/f1.ts']
  delete answers['src/f3.ts']

  // A failing exit reads its first stderr line. While f4 is open, the failure isn't cached: it still reads after a
  // redraw, a turn's end after HEAD moves doesn't run it again, and one press runs it once more, its row still open.
  answers['src/f4.ts'] = { ...exited(128), stderr: 'fatal: bad revision\n' }
  await press(4)
  expect((await d(4)).lines).toEqual(['diff failed: fatal: bad revision'])
  expect(await statusDim($, 'src/f4.ts')).toBe(false)
  expect((await d(4)).lines).toEqual(['diff failed: fatal: bad revision'])
  files[REF] = `${'d'.repeat(40)}\n`
  await endTurn($)
  await drain()
  expect(runsOf(4)).toBe(1)
  expect((await d(4)).lines).toEqual(['diff failed: fatal: bad revision'])
  answers['src/f4.ts'] = exited(0, hunkAt(1, 3, 'f4'))
  await press(4)
  expect(runsOf(4)).toBe(2)
  expect(await d(4)).toMatchObject({ code: ['@@ -1,2 +1,2 @@\n f41.0\n f41.1'], lines: [] })
  expect((await d(4)).label).toMatch(/, diff open$/)

  // An exit code with blank stderr reads the code; a --no-index exit 1 is a diff.
  answers['src/f5.ts'] = exited(2)
  await press(5)
  expect((await d(5)).lines).toEqual(['diff failed: exit 2'])
  await press('src/new.ts')
  expect((await diffOf($, 'src/new.ts')).code).toEqual(['@@ -1,1 +1,1 @@\n untracked1.0'])
  // A check-ignore that fails or doesn't start can't say the file isn't ignored: it reads failed, and no --no-index
  // runs. A --no-index exit other than 0 or 1, or one that doesn't start, reads failed too.
  const noIndexRuns = (p: string) => git.of(p).filter(r => r.argv.includes('--no-index'))
  await press('src/new2.ts')
  expect({ lines: (await diffOf($, 'src/new2.ts')).lines, noIndex: noIndexRuns('src/new2.ts') }).toEqual({ lines: ['diff failed: fatal: x'], noIndex: [] })
  await press('src/new4.ts')
  expect({ lines: (await diffOf($, 'src/new4.ts')).lines, noIndex: noIndexRuns('src/new4.ts') }).toEqual({ lines: ['diff failed: git could not start'], noIndex: [] })
  await press('src/new3.ts')
  expect({ lines: (await diffOf($, 'src/new3.ts')).lines, code: (await diffOf($, 'src/new3.ts')).code }).toEqual({ lines: ['diff failed: exit 2'], code: [] })
  await press('src/new5.ts')
  expect((await diffOf($, 'src/new5.ts')).lines).toEqual(['diff failed: git could not start'])
  // A run that rejects after 10 s timed out; one that rejects at once didn't start.
  answers['src/f6.ts'] = 'hold'
  await press(6)
  clock.now += 10_000
  git.held.shift()?.release(new Error('timed out'))
  await drain()
  expect((await d(6)).lines).toEqual(['diff timed out after 10 s'])
  answers['src/f7.ts'] = new Error('spawn git ENOENT')
  await press(7)
  expect((await d(7)).lines).toEqual(['diff failed: git could not start'])

  // f8 runs, held. f9's press closes f8 and waits in the press slot; a second press on f9 closes it, so it leaves the
  // slot and never runs. f8, closed mid-run, caches its result and draws nothing; a reopen draws it with no run.
  answers['src/f8.ts'] = 'hold'
  await press(8)
  await press(9)
  await press(9)
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'f8')))
  await drain()
  expect(git.of('src/f9.ts')).toEqual([])
  expect(await d(8)).toMatchObject({ code: [], lines: [] })
  expect((await d(8)).label).toMatch(/, diff closed$/)
  await press(8)
  expect(runsOf(8)).toBe(1)
  expect((await d(8)).code).toHaveLength(1)

  // A reopen while the file's own run is held: f9 runs, held; f8's press closes it mid-run, and f9's press reopens
  // it. No second run starts, f9 reads loading until its run ends, then draws its diff; f8, closed again, runs nothing.
  answers['src/f9.ts'] = 'hold'
  await press(9)
  await press(8)
  await press(9)
  expect((await d(9)).lines).toEqual(['loading diff…'])
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'f9')))
  await drain()
  expect({ f8: runsOf(8), f9: runsOf(9) }).toEqual({ f8: 1, f9: 1 })
  expect(await d(9)).toMatchObject({ code: ['@@ -1,2 +1,2 @@\n f91.0\n f91.1'], lines: [] })

  // A reopen during a run that fails: HEAD moves, so f8's cached diff no longer serves. f8 runs, held; f9's press
  // closes it; f8's press reopens it and closes f9. f8 reads loading, and once its one run fails it reads the failure;
  // f9 runs nothing.
  files[REF] = `${'1'.repeat(40)}\n`
  await press(8)
  await press(9)
  await press(8)
  expect((await d(8)).lines).toEqual(['loading diff…'])
  git.held.shift()?.release({ ...exited(128), stderr: 'fatal: bad revision\n' })
  await drain()
  expect({ f8: runsOf(8), f9: runsOf(9) }).toEqual({ f8: 2, f9: 1 })
  expect((await d(8)).lines).toEqual(['diff failed: fatal: bad revision'])

  // A reopen during a refresh run draws no old diff. f10 draws its Code; a HEAD move and a turn's end start its
  // refresh run, held; f9's press closes f10, and f10's press reopens it: it reads loading and draws no Code. When the
  // run ends, f10 draws the new diff with no other run, and f9 runs nothing.
  await press(10)
  expect((await d(10)).code).toHaveLength(1)
  answers['src/f10.ts'] = 'hold'
  files[REF] = `${'9'.repeat(40)}\n`
  await endTurn($)
  await drain()
  expect(runsOf(10)).toBe(2)
  await press(9)
  await press(10)
  expect(await d(10)).toMatchObject({ code: [], lines: ['loading diff…'] })
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'f10b')))
  await drain()
  expect(await d(10)).toMatchObject({ code: ['@@ -1,2 +1,2 @@\n f10b1.0\n f10b1.1'], lines: [] })
  expect({ f9: runsOf(9), f10: runsOf(10) }).toEqual({ f9: 1, f10: 2 })

  // After a module reload, an open diff with no result since reads `press to load the diff`, and runs only on a press,
  // its row staying open.
  await press(1)
  const before = git.runs.length
  await $.session.start(START)
  await drain()
  expect(await d(1)).toMatchObject({ code: [], lines: ['press to load the diff'] })
  expect(await statusDim($, 'src/f1.ts')).toBe(true)
  expect(git.runs).toHaveLength(before)
  await press(1)
  expect(git.runs).toHaveLength(before + 1)
  expect(await d(1)).toMatchObject({ code: ['@@ -1,2 +1,2 @@\n src/f1.ts1.0\n src/f1.ts1.1'], lines: [] })
  expect((await d(1)).label).toMatch(/, diff open$/)

  // A press on another file closes the file whose refresh reads its stat: the refresh finds f1 closed and never
  // queues it, and only the pressed file runs.
  seen.statHeld = '/repo/src/f1.ts'
  files[REF] = `${'e'.repeat(40)}\n`
  const queued = git.runs.length
  await endTurn($)
  await press(5)
  expect((await d(1)).label).toMatch(/, diff closed$/)
  seen.statHeld = ''
  seen.releaseStat()
  await drain()
  expect(git.runs.slice(queued).map(r => r.argv.at(-1))).toEqual(['src/f5.ts'])

  // A reopen whose run ends with no result runs again. With the task's worktree set, f8's run waits in the stat of
  // `/wt/.git`; f9's press closes f8 and f8's press reopens it. The run's clock read then fails, so it sets nothing:
  // f8 runs once more and draws its diff, and f9 runs nothing.
  expect((await d(8)).label).toMatch(/, diff closed$/)
  delete answers['src/f8.ts']
  await reload($, files, { ...inRounds([], { status: 'BUILDING', extra: `${builtSteps(1)}worktree: /wt\n` }), [PLAN]: planMd(1), [LIST]: filesTsv(list), '/wt/.git': 'gitdir: /repo/.git/worktrees/wt\n' })
  seen.statHeld = '/wt/.git'
  const [f8Runs, f9Runs] = [runsOf(8), runsOf(9)]
  await press(8)
  await press(9)
  await press(8)
  expect((await d(8)).lines).toEqual(['loading diff…'])
  clock.fails = 1
  seen.statHeld = ''
  seen.releaseStat()
  await drain()
  expect({ f8: runsOf(8) - f8Runs, f9: runsOf(9) - f9Runs, fails: clock.fails }).toEqual({ f8: 1, f9: 0, fails: 0 })
  expect(await d(8)).toMatchObject({ code: ['@@ -1,2 +1,2 @@\n src/f8.ts1.0\n src/f8.ts1.1'], lines: [] })
})

test('a cached diff redraws without git and refreshes when HEAD or the file moves', { timeoutMs: 60_000 }, async ($, on) => {
  const paths = ['src/x.ts', 'src/y.ts', 'src/z.ts', 'src/w.ts']
  const files: Record<string, string> = {
    ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(1),
    [LIST]: filesTsv(paths.map(p => fileRow('M', '1', '0', p))), ...Object.fromEntries(paths.map(p => [p, 'text\n'])),
  }
  const mtimes: Record<string, number> = {}
  const { seen, git, clock } = diffWorld(on, files, mtimes)
  const held = new Set<string>()
  git.answer = argv => (held.has(argv.at(-1) ?? '') ? 'hold' : exited(0, hunkAt(1, 3, argv.at(-1) ?? '')))
  const REF = '.git/refs/heads/feat/export-csv'
  let heads = 0
  const moveHead = () => { files[REF] = `${(++heads % 16).toString(16).repeat(40)}\n` }
  const press = (p: string) => pressFiles($, `${TREE}${p}`)
  const runsOf = (p: string) => git.of(p).length
  // Read at 120 columns, so the line isn't cut.
  const STALE = 'changed since this diff · press to refresh'
  await $.session.start(START)

  // A close and a reopen with HEAD and the mtime unchanged: no new run.
  await press('src/x.ts')
  await press('src/x.ts')
  await press('src/x.ts')
  expect(runsOf('src/x.ts')).toBe(1)
  expect((await diffOf($, 'src/x.ts')).code).toHaveLength(1)

  // A HEAD move, then a turn's end: x runs again once. The hook resolves while that run is held, and x keeps drawing
  // its cached diff, with no `loading diff…`.
  moveHead()
  held.add('src/x.ts')
  await endTurn($)
  await drain()
  expect(runsOf('src/x.ts')).toBe(2)
  expect(await diffOf($, 'src/x.ts')).toMatchObject({ code: [expect.any(String)], lines: [] })
  held.delete('src/x.ts')
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'x2')))
  await drain()

  // An mtime move, then an agent's hand-back: x runs again once.
  mtimes['src/x.ts'] = 2
  await endTurn($, 'answer', 'agent-1')
  await drain()
  expect(runsOf('src/x.ts')).toBe(3)

  // A press on y closes x: a HEAD move runs only the open file again, never a closed one.
  await press('src/y.ts')
  moveHead()
  const two = git.runs.length
  await endTurn($)
  await drain()
  expect(git.runs.slice(two).map(r => r.argv.at(-1))).toEqual(['src/y.ts'])

  // z's run takes 1 500 ms. A close and a reopen (a cache hit) keep that time, so a HEAD move draws the stale line and
  // runs nothing; the next press runs it once, the row staying unfolded.
  held.add('src/z.ts')
  await press('src/z.ts')
  clock.now += 1_500
  held.delete('src/z.ts')
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'z')))
  await drain()
  await press('src/z.ts')
  await press('src/z.ts')
  expect(runsOf('src/z.ts')).toBe(1)
  moveHead()
  await endTurn($)
  await drain()
  expect(await diffOf($, 'src/z.ts', filesAt(120))).toMatchObject({ code: [expect.any(String)], lines: [STALE] })
  expect(await statusDim($, 'src/z.ts', filesAt(120))).toBe(true)
  expect(runsOf('src/z.ts')).toBe(1)
  await press('src/z.ts')
  expect(runsOf('src/z.ts')).toBe(2)
  expect(await diffOf($, 'src/z.ts')).toMatchObject({ code: [expect.any(String)], lines: [] })
  expect((await diffOf($, 'src/z.ts')).label).toMatch(/, diff open$/)

  // Stale cleared: w's 1 500 ms run at HEAD A goes stale at B, and HEAD back at A clears the line with no run.
  await press('src/z.ts')
  held.add('src/w.ts')
  await press('src/w.ts')
  clock.now += 1_500
  held.delete('src/w.ts')
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'w')))
  await drain()
  const atA = files[REF]
  moveHead()
  await endTurn($)
  await drain()
  expect((await diffOf($, 'src/w.ts', filesAt(120))).lines).toEqual([STALE])
  files[REF] = atA!
  await endTurn($)
  await drain()
  expect((await diffOf($, 'src/w.ts')).lines).toEqual([])
  expect(runsOf('src/w.ts')).toBe(1)
  // A cached diff that matches HEAD again: w is stale at C, and a press runs it there (1 500 ms again), so A's and C's
  // diffs are both cached. HEAD back at A draws A's diff with no stale line and no run.
  const codeAtA = (await diffOf($, 'src/w.ts')).code
  moveHead()
  await endTurn($)
  await drain()
  expect((await diffOf($, 'src/w.ts', filesAt(120))).lines).toEqual([STALE])
  held.add('src/w.ts')
  await press('src/w.ts')
  clock.now += 1_500
  held.delete('src/w.ts')
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'w2')))
  await drain()
  expect(runsOf('src/w.ts')).toBe(2)
  expect((await diffOf($, 'src/w.ts')).code).not.toEqual(codeAtA)
  files[REF] = atA!
  await endTurn($)
  await drain()
  expect(await diffOf($, 'src/w.ts', filesAt(120))).toMatchObject({ code: codeAtA, lines: [] })
  expect(runsOf('src/w.ts')).toBe(2)
  await press('src/w.ts')

  // A file closed, HEAD moved, then pressed reads `loading diff…`, not its old diff, until its one run ends.
  const wRuns = runsOf('src/w.ts')
  moveHead()
  held.add('src/w.ts')
  await press('src/w.ts')
  expect(await diffOf($, 'src/w.ts')).toMatchObject({ code: [], lines: ['loading diff…'] })
  expect(runsOf('src/w.ts')).toBe(wRuns + 1)
  held.delete('src/w.ts')
  git.held.shift()?.release(exited(0, hunkAt(1, 3, 'w3')))
  await drain()
  expect(await diffOf($, 'src/w.ts')).toMatchObject({ code: ['@@ -1,2 +1,2 @@\n w31.0\n w31.1'], lines: [] })
  expect(runsOf('src/w.ts')).toBe(wRuns + 1)

  // Overlapping refreshes: x is open with a fast diff. With x's stat held, a HEAD move, then a turn's end and an
  // agent's hand-back both start a refresh. Once the stat answers, the first queues x's run, held, and the second finds
  // it in flight. x's refresh fails, which isn't cached, and x has run once since the move.
  await press('src/x.ts')
  expect((await diffOf($, 'src/x.ts')).code).toHaveLength(1)
  seen.statHeld = '/repo/src/x.ts'
  moveHead()
  held.add('src/x.ts')
  const xRuns = runsOf('src/x.ts')
  await endTurn($)
  await endTurn($, 'answer', 'agent-1')
  seen.statHeld = ''
  seen.releaseStat()
  await drain()
  expect(runsOf('src/x.ts')).toBe(xRuns + 1)
  git.held.shift()?.release({ ...exited(128), stderr: 'fatal: x\n' })
  await drain()
  expect(runsOf('src/x.ts')).toBe(xRuns + 1)
  expect((await diffOf($, 'src/x.ts')).lines).toEqual(['diff failed: fatal: x'])
})

test('diff text never enters an atom and the cache keeps 20', { timeoutMs: 60_000 }, async ($, on) => {
  const name = (n: number) => `src/f${String(n).padStart(2, '0')}.ts`
  const files = { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(1), [LIST]: filesTsv(Array.from({ length: 25 }, (_, i) => fileRow('M', '1', '0', name(i + 1)))) }
  const sets = stateWrites(on)
  const { git } = diffWorld(on, files)
  git.answer = argv => exited(0, hunkAt(1, 3, `MARK-${argv.at(-1) ?? ''}`))
  await $.session.start(START)
  const runsOf = (n: number) => git.of(name(n)).length
  // Opens file n, lets its diff load, and closes it: the close's mount draws it, the only draw while it's open.
  const show = async (n: number) => {
    await pressFiles($, `${TREE}${name(n)}`)
    await pressFiles($, `${TREE}${name(n)}`)
  }

  // Files 1 to 20, each drawn once. File 1 is shown again (from the cache) and file 21 loads: file 2, the least
  // recently shown, is the one dropped.
  for (let n = 1; n <= 20; n++) await show(n)
  await show(1)
  expect(runsOf(1)).toBe(1)
  await show(21)
  await show(1)
  expect(runsOf(1)).toBe(1)
  await show(2)
  expect(runsOf(2)).toBe(2)

  // A reload empties the cache. 25 files load; 6 to 25 reopen with no run, then 1 to 5 run once each.
  await $.session.start(START)
  const at = git.runs.length
  for (let n = 1; n <= 25; n++) await show(n)
  expect(git.runs.length).toBe(at + 25)
  for (let n = 6; n <= 25; n++) await show(n)
  expect(git.runs.length).toBe(at + 25)
  const first = Array.from({ length: 5 }, (_, i) => runsOf(i + 1))
  for (let n = 1; n <= 5; n++) await show(n)
  expect(Array.from({ length: 5 }, (_, i) => runsOf(i + 1))).toEqual(first.map(k => k + 1))
  expect(git.runs.length).toBe(at + 30)
  // No atom the dashboard wrote holds the diffs' text.
  expect(sets.filter(s => JSON.stringify(s.value).includes('MARK-'))).toEqual([])
  expect(sets.some(s => s.key === 'diffopen')).toBe(true)
})

test('on Desktop a file press runs no git and draws no diff', async ($, on) => {
  const { git } = diffWorld(on, reviewRepo())
  await $.session.start({ cwd: '/repo', surface: 'desktop', isInteractive: true })
  const desktop = filesOf({ ...PANE, surface: 'desktop' } as const)
  const k = `${TREE}src/report/export.ts`
  const drawn = () => look($, async p => ({
    filters: (await showButtons(p)).length,
    rollup: (await rowOf(p, `${TREE}src/report/`)) ?? '',
    findings: (await treeKeys(p)).filter(key => key.startsWith(`${k}:`)),
    label: String((await p.find({ type: 'Button', key: k }))?.props.label ?? ''),
    codes: (await p.findAll({ type: 'Code' })).length,
    diffLines: (await p.findAll({ type: 'Box' })).filter(b => /:(no-diff|diff-status|diff|diff-long|show-all-line)$/.test(b.key ?? '')).length,
  }), desktop as unknown as ReturnType<typeof filesOf<typeof ON_TERMINAL>>)
  const before = await drawn()
  // The filter line and the rollups draw.
  expect(before.filters).toBe(5)
  expect(before.rollup).toContain('(+86 −3')
  expect(before.findings.length).toBeGreaterThan(0)
  // A press folds the file as any row's press does: no run, no Code, no diff line, and no diff words in its label.
  const pane = await $.ui.mount(desktop)
  await pane.press({ key: k })
  await pane.unmount()
  await drain()
  const after = await drawn()
  expect(after).toMatchObject({ findings: [], codes: 0, diffLines: 0 })
  expect([before.label, after.label].filter(l => /diff (open|closed)/.test(l))).toEqual([])
  expect(git.runs).toEqual([])
})

test('a quorum-files command refreshes the dashboard', async ($, on) => {
  const files = { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(1), [LIST]: filesTsv([fileRow('A', '-', '-', 'src/a.ts', '1')]) }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  // Step 1 is built but a.ts isn't changed yet: ○, not ✓.
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/^○ A {5}a\.ts +s1$/)
  expect(await pane.find({ type: 'Button', key: `${TREE}src/b.ts` })).toBeUndefined()
  await pane.unmount()

  files[LIST] = filesTsv([fileRow('A', '12', '0', 'src/a.ts', '1'), fileRow('M', '1', '1', 'src/b.ts')])
  await $.tool.call({ tool: 'Bash', command: 'quorum-files record' })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/^✓ A {5}a\.ts +\+12 s1$/)
  expect(await rowOf(pane, `${TREE}src/b.ts`)).toMatch(/^\* M {5}b\.ts +unplanned +\+1 −1 {3}$/)
  await pane.unmount()
})

test('a file row reads progress, git letter, name, line counts, step, and marks, and folders show their file count', async ($, on) => {
  const rows = [
    fileRow('M', '86', '3', 'src/a.ts', '1'),
    fileRow('A', '12', '0', 'src/b.ts', '2'),
    fileRow('A', '-', '-', 'src/c.ts', '2'),
    fileRow('M', '1', '1', 'src/d.ts'),
    fileRow('M', 'bin', 'bin', 'img/logo.png', '1'),
  ]
  const task = (o: TreeFixture, rounds: string[] = [], list = rows) => ({ ...inRounds(rounds, o), [LIST]: filesTsv(list) })
  // Step 1 is built and step 2 isn't.
  const files: Record<string, string> = { ...task({ status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(2) }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/`)).toMatch(/^ {4}▾ src\/ +\(\+99 −4\) {3}$/)
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/^✓ M {5}a\.ts +\+86 −3 s1$/)
  expect(await rowOf(pane, `${TREE}src/b.ts`)).toMatch(/^○ A {5}b\.ts +\+12 s2$/)
  expect(await rowOf(pane, `${TREE}src/c.ts`)).toMatch(/^○ A {5}c\.ts +s2$/)
  // Unplanned: the word before the counts, and no step.
  expect(await rowOf(pane, `${TREE}src/d.ts`)).toMatch(/^\* M {5}d\.ts +unplanned +\+1 −1 {3}$/)
  expect(await rowOf(pane, `${TREE}img/logo.png`)).toMatch(/^✓ M {5}logo\.png +bin s1$/)
  // Colours: ✓ success; ○, *, and the word dim; the letter dim only while planned; +N success and −N error.
  expect((await partOf(pane, `${TREE}src/a.ts`, '✓'))?.props?.color).toBe('success')
  expect((await partOf(pane, `${TREE}src/b.ts`, '○'))?.props?.dimColor).toBe(true)
  expect((await partOf(pane, `${TREE}src/d.ts`, '*'))?.props?.dimColor).toBe(true)
  expect((await partOf(pane, `${TREE}src/d.ts`, 'unplanned'))?.props?.dimColor).toBe(true)
  expect((await partOf(pane, `${TREE}src/c.ts`, 'A'))?.props?.dimColor).toBe(true)
  expect(await partOf(pane, `${TREE}src/b.ts`, 'A')).toBeDefined()
  expect((await partOf(pane, `${TREE}src/b.ts`, 'A'))?.props?.dimColor).toBeFalsy()
  expect((await partOf(pane, `${TREE}src/a.ts`, '+86'))?.props?.color).toBe('success')
  expect((await partOf(pane, `${TREE}src/a.ts`, '−3'))?.props?.color).toBe('error')
  await pane.unmount()

  // In review, a finding on a.ts adds its marks after the step, and the folder rolls it up.
  await reload($, files, { ...task({ extra: builtSteps(1, 2) }, [survivorsMd(impAt('src/a.ts:3'))]), [PLAN]: planMd(2) })
  await pressShow($, 'all') // Review starts on findings; the folder rolls up every file
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/^✓ M {5}a\.ts +\+86 −3 s1 {6}✗1$/)
  expect(await rowOf(pane, `${TREE}src/a.ts:3#0`)).toMatch(/✗ :3 Unescaped CSV fields$/)
  expect(await rowOf(pane, `${TREE}src/`)).toMatch(/ \(\+99 −4 · 1 open\) {9}✗1$/)
  await pane.unmount()

  // With no plan the progress column is gone.
  const noSteps = rows.map(r => r.split('\t').map((f, i) => (i === 5 ? '-' : f)).join('\t'))
  await reload($, files, task({ status: 'BUILDING' }, [], noSteps))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/^M {5}a\.ts +\+86 −3 {3}$/)
  expect(await rowOf(pane, `${TREE}src/d.ts`)).toMatch(/^M {5}d\.ts +\+1 −1 {3}$/)
  await pane.unmount()

  // A 3-step plan is built in one go: with no built_steps, its proof-build.md marks every planned file built, and
  // every changed one ✓. The planned-only c.ts stays ○.
  await reload($, files, { ...task({ status: 'BUILDING' }), [PLAN]: planMd(3), '.tasks/export-csv/proof-build.md': PROOF })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  for (const f of ['src/a.ts', 'src/b.ts', 'img/logo.png']) expect(await rowOf(pane, `${TREE}${f}`)).toMatch(/^✓ /)
  expect(await rowOf(pane, `${TREE}src/c.ts`)).toMatch(/^○ /)
  expect((await pane.find({ type: 'Button', key: `${TREE}src/c.ts` }))?.props.label).toBe('src/c.ts, step 2 built, not changed yet, added')
  expect(await rowOf(pane, `${TREE}src/d.ts`)).toMatch(/^\* /)
  await pane.unmount()
  // A 4-step plan is sliced: its steps are built only once built_steps names them.
  await reload($, files, { ...task({ status: 'BUILDING' }), [PLAN]: planMd(4), '.tasks/export-csv/proof-build.md': PROOF })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/^○ /)
  await pane.unmount()
})

test('the line-count, step, and mark columns keep their minimum widths and line up when folders open or close', async ($, on) => {
  // Where a row's line counts, step, and marks end, in columns. Each column is right-aligned, so a column that ends
  // at the same column on every row starts at the same column too.
  const ends = (text: string) => ({
    count: /^.*(?:[+−]\d+|bin|\d+ files?|\))/.exec(text)?.[0].length ?? -1,
    step: /^.*\bs\d+/.exec(text)?.[0].length ?? -1,
    marks: /^.*[✗↻✓np]\d+/.exec(text)?.[0].length ?? -1,
  })
  // The narrowest values (+1, no step, one n1): the long name is cut to fill its room and is followed by one space,
  // so what's left is the minimum widths: the line counts 7 (`     +1`), a space, the step 2, two spaces, the marks 6.
  const long = `${'l'.repeat(40)}.ts`
  const files: Record<string, string> = { ...inRounds([survivorsMd(nitAt('src/b.ts:1'))]), [LIST]: filesTsv([fileRow('M', '1', '0', `src/${long}`), fileRow('M', '1', '0', 'src/b.ts')]) }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/${long}`)).toMatch(/^M {5}l+…l+\.ts {6}\+1 {11}$/)
  expect(await rowOf(pane, `${TREE}src/b.ts`)).toMatch(/^M {5}b\.ts +\+1 {9}n1$/)
  expect(cols(await rowOf(pane, `${TREE}src/${long}`) ?? '')).toBe(46)
  await pane.unmount()

  // The widest values, all in deep/: `+12345 −6789`, `s12`, and a two-mark block. Folding deep/ moves no column.
  await reload($, files, {
    ...inRounds([survivorsMd(impAt('deep/w.ts:3'), nitAt('deep/w.ts:5'), nitAt('top.ts:1'))], { extra: builtSteps(1) }),
    [PLAN]: planMd(12),
    [LIST]: filesTsv([fileRow('M', '12345', '6789', 'deep/w.ts', '12'), fileRow('M', '1', '0', 'top.ts', '1')]),
  })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const [folder = '', w = '', top = ''] = await Promise.all([`${TREE}deep/`, `${TREE}deep/w.ts`, `${TREE}top.ts`].map(async k => (await rowOf(pane, k)) ?? ''))
  expect(w).toMatch(/ \+12345 −6789 s12  ✗1  n1$/)
  expect(top).toMatch(/ {11}\+1  s1 {6}n1$/)
  expect(folder).toMatch(/^ {4}▾ deep\/ +\(\+12345 −6789\) {6}✗1  n1$/)
  for (const row of [folder, w, top]) {
    expect(ends(row).count).toBe(ends(w).count)
    expect(ends(row).marks).toBe(46)
  }
  expect(ends(top).step).toBe(ends(w).step)
  await pane.press({ key: `${TREE}deep/` })
  expect(await pane.find({ type: 'Button', key: `${TREE}deep/w.ts` })).toBeUndefined()
  expect(await rowOf(pane, `${TREE}top.ts`)).toBe(top)
  expect(await rowOf(pane, `${TREE}deep/`)).toBe(folder.replace('▾', '▸'))
  await pane.unmount()
})

test('the tree shows the planned files during Plan and the change so far during Build', async ($, on) => {
  // Plan: the list holds only the planned rows, recorded before the build (`base=-`).
  const planned = [fileRow('M', '-', '-', 'app/report.py', '1'), fileRow('A', '-', '-', 'app/util.py', '2'), fileRow('M', '-', '-', 'README.md', '2')]
  const files: Record<string, string> = {
    ...inRounds([survivorsMd(impAt('.tasks/export-csv/plan.md:14', 'Plan skips the docs step'))], { dir: 'plan-review' }),
    [PLAN]: planMd(2),
    [LIST]: filesTsv(planned, { base: '-' }),
  }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(await look($, async p => p.find({ type: 'Text', text: /Plan review, round 1 of 2/ }))).toBeDefined()
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^2 steps · 3 files, 1 new$/ })).toBeDefined()
  expect(await treeKeys(pane)).toEqual([
    `${TREE}.tasks/export-csv/`, `${TREE}.tasks/export-csv/plan.md`, `${TREE}.tasks/export-csv/plan.md:14#0`,
    `${TREE}app/`, `${TREE}app/report.py`, `${TREE}app/util.py`, `${TREE}README.md`,
  ])
  expect(await rowOf(pane, `${TREE}.tasks/export-csv/plan.md:14#0`)).toMatch(/✗ :14 Plan skips the docs step$/)
  expect(await rowOf(pane, `${TREE}app/report.py`)).toMatch(/^○ M {5}report\.py +s1 {8}$/)
  expect(await rowOf(pane, `${TREE}app/util.py`)).toMatch(/^○ A {5}util\.py +s2 {8}$/)
  expect((await partOf(pane, `${TREE}app/report.py`, 'M'))?.props?.dimColor).toBe(true)
  await pane.unmount()

  // Build: the change so far against the plan, with no findings.
  const change = [fileRow('M', '40', '2', 'app/report.py', '1'), fileRow('A', '5', '0', 'app/util.py'), fileRow('M', '-', '-', 'README.md', '2'), fileRow('A', '-', '-', 'tests/test_report.py', '2')]
  await reload($, files, { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(2), [LIST]: filesTsv(change) })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^1 of 3 planned files changed · 1 unplanned$/ })).toBeDefined()
  expect(await treeKeys(pane)).toEqual([`${TREE}app/`, `${TREE}app/report.py`, `${TREE}app/util.py`, `${TREE}tests/`, `${TREE}tests/test_report.py`, `${TREE}README.md`])
  expect(await rowOf(pane, `${TREE}app/report.py`)).toMatch(/^✓ M {5}report\.py +\+40 −2 s1$/)
  expect(await rowOf(pane, `${TREE}app/util.py`)).toMatch(/^\* A {5}util\.py +unplanned +\+5 {3}$/)
  expect(await rowOf(pane, `${TREE}README.md`)).toMatch(/^○ M {3}README\.md +s2$/)
  expect(await pane.find({ type: 'Text', text: /^the verifier kept/ })).toBeUndefined()
  await pane.unmount()

  // Spec has no tree, even with a list.
  await reload($, files, { ...inRounds([], { status: 'DRAFT-AWAITING-VISUAL-SIGNOFF' }), [PLAN]: planMd(2), [LIST]: filesTsv(change) })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await treeKeys(pane)).toEqual([])
  await pane.unmount()
})

test('during review the tree joins the recorded change with the findings of the round on show', async ($, on) => {
  const list = filesTsv([fileRow('M', '40', '2', 'app/report.py', '1'), fileRow('A', '5', '0', 'app/util.py')])
  const task = (rounds: (string | null)[], o: TreeFixture = {}) => ({ ...inRounds(rounds, { extra: builtSteps(1), ...o }), [PLAN]: planMd(1), [LIST]: list })
  const kept = survivorsMd(impAt('app/report.py:42'), nitAt('app/cli.py:3'))
  const files: Record<string, string> = task([kept])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in round 1$/ })).toBeDefined()
  // The finding on a recorded file sits under its row; the one on a file the list doesn't hold still shows.
  expect(await treeKeys(pane)).toEqual([`${TREE}app/`, `${TREE}app/cli.py`, `${TREE}app/cli.py:3#0`, `${TREE}app/report.py`, `${TREE}app/report.py:42#0`, `${TREE}app/util.py`])
  expect(await rowOf(pane, `${TREE}app/`)).toMatch(/ \(\+45 −2 · 2 open\) {5}✗1  n1$/)
  expect(await rowOf(pane, `${TREE}app/report.py`)).toMatch(/^✓ M {5}report\.py +\+40 −2 s1  ✗1 {4}$/)
  expect(await rowOf(pane, `${TREE}app/report.py:42#0`)).toMatch(/✗ :42 Unescaped CSV fields$/)
  expect(await rowOf(pane, `${TREE}app/cli.py`)).toMatch(/^ {8}cli\.py +n1$/)
  expect(await rowOf(pane, `${TREE}app/util.py`)).toMatch(/^\* A {5}util\.py +unplanned +\+5 {11}$/)
  await pane.unmount()

  // Before any round has voted, the header is the Build one.
  await reload($, files, task([null]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^1 of 1 planned file changed · 1 unplanned$/ })).toBeDefined()
  expect(await treeKeys(pane)).toEqual([`${TREE}app/`, `${TREE}app/report.py`, `${TREE}app/util.py`])
  await pane.unmount()

  // HALTED during blind test: the Review tree, under the blind-test rows.
  await reload($, files, task([kept], { status: 'HALTED', extra: `${builtSteps(1)}blind_runs: 1\n` }))
  expect(await look($, async p => p.find({ type: 'Text', text: /Blind test, run 1/ }))).toBeDefined()
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in round 1$/ })).toBeDefined()
  expect(await rowOf(pane, `${TREE}app/report.py`)).toMatch(/^✓ M {5}report\.py +\+40 −2 s1  ✗1 {4}$/)
  await pane.unmount()
})

test('past 15 files clean folders start folded and folders with problems stay open', async ($, on) => {
  const SURVIVORS_AT = '.tasks/export-csv/review/round-1/survivors.md'
  const mtimes: Record<string, number> = { [SURVIVORS_AT]: VOTED_BEFORE }
  // bad/ holds an open nit, fix/ an IMPORTANT whose file the fix changed (↻), odd/ an unplanned file; clean/ nothing.
  const task = (clean: number) => ({
    ...inRounds([survivorsMd(nitAt('bad/x.ts:1'), impAt('fix/r.ts:2'))], { extra: builtSteps(1) }),
    [PLAN]: planMd(1),
    [LIST]: filesTsv([
      fileRow('M', '1', '0', 'bad/x.ts', '1', '0'),
      ...Array.from({ length: clean }, (_, i) => fileRow('M', '1', '0', `clean/f${String(i).padStart(2, '0')}.ts`, '1', '0')),
      fileRow('M', '1', '0', 'fix/r.ts', '1', '1'),
      fileRow('M', '1', '0', 'odd/u.ts', '-', '0'),
    ], { since: 'def456' }),
  })
  const leads = async (pane: Drawn) => Promise.all(['bad/', 'clean/', 'fix/', 'odd/'].map(async f => /^ *([▾▸])/.exec((await rowOf(pane, `${TREE}${f}`)) ?? '')?.[1]))
  // 15 files: every folder starts open, as today.
  const files: Record<string, string> = task(12)
  world(on, files, '/repo', mtimes)
  gitRuns(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await leads(pane)).toEqual(['▾', '▾', '▾', '▾'])
  expect(await pane.find({ type: 'Box', key: 'export-csv:tree-big' })).toBeUndefined()
  await pane.unmount()

  // 16 files: only clean/ starts folded, and the header says why.
  await reload($, files, task(13))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await leads(pane)).toEqual(['▾', '▸', '▾', '▾'])
  expect((await pane.find({ type: 'Box', key: 'export-csv:tree-big' }))?.text).toBe('clean folders folded (15+ files)')
  expect(await rowOf(pane, `${TREE}fix/`)).toMatch(/↻1/)
  expect(await pane.find({ type: 'Button', key: `${TREE}clean/f00.ts` })).toBeUndefined()
  await pane.unmount()
  // A filter holds clean/ open, so f00.ts's diff opens under changed. Back under all, clean/ draws folded with no
  // stored fold, which hides f00.ts: the press closes its diff, and unfolding clean/ draws it closed with no Code.
  await pressShow($, 'changed')
  await pressFiles($, `${TREE}clean/f00.ts`)
  const codes = () => look($, async p => (await p.findAll({ type: 'Code' })).map(c => c.props.path), filesOf(ON_TERMINAL))
  expect(await codes()).toEqual(['clean/f00.ts'])
  await pressShow($, 'all')
  await drain()
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect((await leads(pane))[1]).toBe('▸')
  // A press opens it, and the choice is kept across a refresh.
  await pane.press({ key: `${TREE}clean/` })
  expect(await pane.find({ type: 'Button', key: `${TREE}clean/f00.ts` })).toBeDefined()
  expect(String((await pane.find({ type: 'Button', key: `${TREE}clean/f00.ts` }))?.props.label)).toMatch(/, diff closed$/)
  expect(await pane.findAll({ type: 'Code' })).toEqual([])
  await pane.unmount()
  await reload($, files, task(13))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect((await leads(pane))[1]).toBe('▾')
  expect(await pane.find({ type: 'Button', key: `${TREE}clean/f00.ts` })).toBeDefined()
  await pane.unmount()
  // With clean/'s stored fold open, all draws f00.ts, so the press back to all keeps the diff opened under changed.
  await pressShow($, 'changed')
  await pressFiles($, `${TREE}clean/f00.ts`)
  await pressShow($, 'all')
  await drain()
  expect(await codes()).toEqual(['clean/f00.ts'])
  expect((await diffOf($, 'clean/f00.ts')).label).toMatch(/, diff open$/)
  await pressFiles($, `${TREE}clean/f00.ts`)

  // Recorded in the second round 1 voted, but before its survivors.md: no ↻, and fix/ stays open for its ✗.
  mtimes[SURVIVORS_AT] = RECORDED * 1000 + 500
  await reload($, files, task(13))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}fix/`)).toMatch(/✗1/)
  expect(await rowOf(pane, `${TREE}fix/`)).not.toMatch(/↻/)
  expect((await leads(pane))[2]).toBe('▾')
  await pane.unmount()
})

test('no file row is wider than the card with every column and icons', { options: { file_icons: 'nerd' } }, async ($, on) => {
  const long = `${'n'.repeat(67)}.ts`
  const chain = 'first/alpha/bravo/charlie/delta/echo/foxtrot/golf/hotel/last'
  // Round 1's IMPORTANT on app/x.py is fixed in round 2 (✓); round 2 keeps an IMPORTANT (✗), one on a file the fix
  // changed (↻), a NIT, and a PRE-EXISTING.
  const r2 = survivorsMd(impAt(`${chain}/${long}:12`), nitAt(`${chain}/b.png:1`), preAt('lib/old.py:4'), impAt('app/r.ts:5', 'Ignored argument'))
  const files = {
    ...inRounds([survivorsMd(impAt('app/x.py:3')), r2], { extra: builtSteps(1, 2, 3) }),
    [PLAN]: planMd(12),
    [LIST]: filesTsv([
      fileRow('M', '3', '1', 'app/r.ts', '2', '1'),
      fileRow('M', '2', '0', 'app/x.py', '1', '0'),
      fileRow('M', 'bin', 'bin', `${chain}/b.png`, '3', '0'),
      fileRow('M', '12345', '6789', `${chain}/${long}`, '12', '0'),
      fileRow('M', '1', '1', 'lib/old.py', '-', '0'),
    ], { since: 'def456' }),
  }
  world(on, files, '/repo', { '.tasks/export-csv/review/round-2/survivors.md': VOTED_BEFORE })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  for (const surface of ['terminal', 'vscode'] as const) {
    const pane = await $.ui.mount(filesOf({ ...PANE, surface }))
    const buttons = await treeButtons(pane)
    const boxes = (await pane.findAll({ type: 'Box' })).filter(b => /:tree-(header|big|key-\d+)$/.test(b.key ?? ''))
    expect(buttons.some(b => PUA.test(b.text))).toBe(surface === 'terminal')
    for (const l of [...buttons.map(b => b.text), ...boxes.map(b => b.text)]) expect(cols(l)).toBeLessThanOrEqual(46)
    const fileRows = buttons.filter(b => /\.(ts|py|png)$/.test(b.key ?? ''))
    expect(fileRows).toHaveLength(5)
    for (const m of ['✗1', '↻1', '✓1', 'n1', 'p1']) expect(fileRows.some(b => b.text.includes(m))).toBe(true)
    // Each ends with its marks, and keeps at least 4 columns of its name.
    for (const b of fileRows) {
      expect(b.text).toMatch(/[✗↻✓np]\d+ *$/)
      const key = b.key ?? ''
      const name = bare(b.text).slice(4).replace(/^[\s▸▾]+/, '').split(' ')[0] ?? ''
      expect(cols(name)).toBeGreaterThanOrEqual(4)
      expect(name === key.slice(key.lastIndexOf('/') + 1) || name.includes('…')).toBe(true)
    }
    await pane.unmount()
  }
})

// Three recorded files, `+99 −4` in all: a.ts and the unplanned d.ts modified, b.ts added.
const THREE = [fileRow('M', '86', '3', 'src/a.ts', '1'), fileRow('A', '12', '0', 'src/b.ts', '1'), fileRow('M', '1', '1', 'src/d.ts')]
const FILES_ROW = 'export-csv:files'
const footprintOf = async (pane: Drawn) => (await pane.find({ type: 'Box', key: 'footprint' }))?.text

test('the dashboard reads files.tsv from .tasks only, and a missing or malformed list is no list', async ($, on) => {
  const good = filesTsv([fileRow('M', '2', '1', 'src/a.ts', '1'), fileRow('A', '5', '0', 'src/b.ts', '1')])
  const task = (list: string | null) => ({ ...inRounds([survivorsMd(nitAt('src/a.ts:1'))], { extra: builtSteps(1) }), [PLAN]: planMd(1), ...(list === null ? {} : { [LIST]: list }) })
  const files: Record<string, string> = task(good)
  const seen = world(on, files)
  const calls: string[][] = []
  on('process.run', (_, e) => {
    calls.push([...e.argv])
    return { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/b.ts`)).toMatch(/^✓ A {5}b\.ts +\+5 s1 {8}$/)
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/^✓ M /)
  await pane.unmount()
  expect(await look($, footprintOf)).toBe('2 files · +7 −1 · 1 nit')

  // Missing, a bad header, or a row with 3 fields: no file rows, no footprint, and bundle 13's findings tree.
  for (const list of [null, good.replace('# quorum-files 1 ', '# quorum-files 2 '), `${good}M\t1\tsrc/c.ts\n`]) {
    await reload($, files, task(list))
    pane = await $.ui.mount(filesOf(ON_TERMINAL))
    expect(await pane.find({ type: 'Button', key: `${TREE}src/b.ts` })).toBeUndefined()
    expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/^ +a\.ts +n1$/)
    await pane.unmount()
    expect(await look($, footprintOf)).toBeUndefined()
  }
  // Every read is under .tasks/ or git's own files, the list was one of them, and no git ran.
  expect(seen.reads).toContain('/repo/.tasks/export-csv/files.tsv')
  expect(seen.reads.filter(p => !/^\/repo\/\.(tasks|git)(\/|$)/.test(p))).toEqual([])
  expect(calls.filter(argv => argv[0] === 'git')).toEqual([])
})

test('after the review converges the files fold to one row that a press opens', async ($, on) => {
  const task = (status: string, extra = '') => ({ ...inRounds([survivorsMd(nitAt('src/a.ts:1'))], { status, extra: `${builtSteps(1)}${extra}` }), [PLAN]: planMd(1), [LIST]: filesTsv(THREE) })
  const files: Record<string, string> = task('AWAITING-HUMAN')
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // Every stage is done: the Files row, folded, after the done text; no file rows.
  expect(await look($, async p => p.find({ type: 'Text', text: /^Every stage is done/ }))).toBeDefined()
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, FILES_ROW)).toBe('▸ Files  3 files · +99 −4 · 1 nit')
  expect(await treeKeys(pane)).toEqual([])
  await pane.unmount()

  // CONVERGED: the Files row replaces the Review tree, under the round's rows.
  await reload($, files, task('CONVERGED'))
  expect(await look($, async p => p.find({ type: 'Text', text: /^✓ Verifier vote\s+kept n1 → converges$/ }))).toBeDefined()
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, FILES_ROW)).toBe('▸ Files  3 files · +99 −4 · 1 nit')
  expect(await treeKeys(pane)).toEqual([])
  expect(await pane.find({ type: 'Text', text: /^the verifier kept/ })).toBeUndefined()
  await pane.unmount()

  // BLIND-TEST, after the blind run's rows: a press opens the Review tree, and the choice survives a refresh.
  await reload($, files, task('BLIND-TEST', 'blind_runs: 1\n'))
  expect(await look($, async p => p.find({ type: 'Text', text: /Blind test, run 1/ }))).toBeDefined()
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, FILES_ROW)).toBe('▸ Files  3 files · +99 −4 · 1 nit')
  expect(await treeKeys(pane)).toEqual([])
  await pane.press({ key: FILES_ROW })
  expect(await rowOf(pane, FILES_ROW)).toBe('▾ Files  3 files · +99 −4 · 1 nit')
  expect(await pane.find({ type: 'Text', text: /^the verifier kept these in round 1$/ })).toBeDefined()
  expect(await treeKeys(pane)).toEqual([`${TREE}src/`, `${TREE}src/a.ts`, `${TREE}src/a.ts:1#0`, `${TREE}src/b.ts`, `${TREE}src/d.ts`])
  await pane.unmount()
  await reload($, files, task('BLIND-TEST', 'blind_runs: 1\n'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, FILES_ROW)).toMatch(/^▾ Files/)
  expect(await treeKeys(pane)).toContain(`${TREE}src/a.ts`)
  await pane.press({ key: FILES_ROW })
  expect(await treeKeys(pane)).toEqual([])
  await pane.unmount()

  // HALTED: the full tree, and no Files row.
  await reload($, files, task('HALTED'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Button', key: FILES_ROW })).toBeUndefined()
  expect(await treeKeys(pane)).toContain(`${TREE}src/a.ts:1#0`)
  await pane.unmount()

  // Spec: no tree, and no Files row.
  await reload($, files, task('DRAFT-AWAITING-VISUAL-SIGNOFF'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await pane.find({ type: 'Button', key: FILES_ROW })).toBeUndefined()
  expect(await treeKeys(pane)).toEqual([])
  await pane.unmount()
})

test('file tree edge cases: an empty list, only planned files, a deleted file with a finding, and a path with a space', async ($, on) => {
  // An empty list: no file rows; with base set and no vote, 0 files; before the build, no footprint.
  const files: Record<string, string> = { ...inRounds([], { status: 'BUILDING' }), [LIST]: filesTsv([]) }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await treeKeys(pane)).toEqual([])
  await pane.unmount()
  expect(await look($, footprintOf)).toBe('0 files · not reviewed yet')
  await reload($, files, { ...inRounds([], { status: 'BUILDING' }), [LIST]: filesTsv([], { base: '-' }) })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await treeKeys(pane)).toEqual([])
  await pane.unmount()
  expect(await look($, footprintOf)).toBeUndefined()

  // Only planned files, before any change: every row ○, its letter dim, and no counts.
  await reload($, files, {
    ...inRounds([], { status: 'BUILDING' }),
    [PLAN]: planMd(2),
    [LIST]: filesTsv([fileRow('M', '-', '-', 'app/report.py', '1'), fileRow('A', '-', '-', 'app/new.py', '2')]),
  })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/report.py`)).toMatch(/^○ M {5}report\.py +s1$/)
  expect(await rowOf(pane, `${TREE}app/new.py`)).toMatch(/^○ A {5}new\.py +s2$/)
  expect((await partOf(pane, `${TREE}app/report.py`, 'M'))?.props?.dimColor).toBe(true)
  expect((await partOf(pane, `${TREE}app/new.py`, 'A'))?.props?.dimColor).toBe(true)
  await pane.unmount()
  expect(await look($, footprintOf)).toBe('0 files · not reviewed yet')

  // A deleted file with a finding: D with its removed count, and the finding under it.
  await reload($, files, {
    ...inRounds([survivorsMd(impAt('app/gone.py:4'))], { extra: builtSteps(1) }),
    [PLAN]: planMd(1),
    [LIST]: filesTsv([fileRow('D', '0', '5', 'app/gone.py', '1')]),
  })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await treeKeys(pane)).toEqual([`${TREE}app/`, `${TREE}app/gone.py`, `${TREE}app/gone.py:4#0`])
  expect(await rowOf(pane, `${TREE}app/gone.py`)).toMatch(/^✓ D {5}gone\.py +−5 s1 {6}✗1$/)
  expect(await rowOf(pane, `${TREE}app/gone.py:4#0`)).toMatch(/✗ :4 Unescaped CSV fields$/)
  await pane.unmount()

  // A path with a space and unicode renders as written.
  await reload($, files, { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: planMd(1), [LIST]: filesTsv([fileRow('A', '3', '0', 'docs/café notes.md', '1')]) })
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}docs/café notes.md`)).toMatch(/^✓ A {5}café notes\.md +\+3 s1$/)
  await pane.unmount()
  expect(await look($, footprintOf)).toBe('1 file · +3 · not reviewed yet')
})

test('a kept important finding whose file changed since the round shows as awaiting re-review', async ($, on) => {
  const R1 = '.tasks/export-csv/review/round-1/survivors.md'
  const R2 = '.tasks/export-csv/review/round-2/survivors.md'
  // round 1's survivors.md was written 5 seconds before the list was recorded.
  const mtimes: Record<string, number> = { [R1]: VOTED_BEFORE, [R2]: VOTED_BEFORE }
  const kept = survivorsMd(impAt('src/a.ts:3'))
  const task = (rounds: (string | null)[], fix: string, status?: string) => {
    const t: Record<string, string> = {
      ...inRounds(rounds, { status, extra: builtSteps(1) }),
      [PLAN]: planMd(1),
      [LIST]: filesTsv([fileRow('M', '4', '1', 'src/a.ts', '1', fix), fileRow('M', '1', '0', 'src/b.ts', '1', '0')], { since: 'def456' }),
    }
    // Logic raised round 1's IMPORTANT.
    t['.tasks/export-csv/review/round-1/logic.md'] = kept
    return t
  }
  const label = async (pane: Drawn, key: string) => (await pane.find({ type: 'Button', key }))?.props.label as string | undefined
  const voter = async (pane: Drawn) => (await pane.find({ type: 'Text', text: /^\S Verifier vote/ }))?.text
  const logic = async (pane: Drawn) => (await pane.find({ type: 'Text', text: /^\S Logic & edge cases/ }))?.text
  const files: Record<string, string> = task([kept], '1')
  world(on, files, '/repo', mtimes)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // Round 1's fix changed a.ts after the vote: ↻, in the finding row, the key, the labels, and the voter's verdict.
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts:3#0`)).toMatch(/^\s*↻ :3 Unescaped CSV fields$/)
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/ s1 {6}↻1$/)
  expect((await pane.find({ type: 'Box', key: 'export-csv:tree-key-0' }))?.text).toBe('key: ↻ awaiting re-review')
  expect(await label(pane, `${TREE}src/a.ts`)).toContain('1 awaiting re-review')
  expect(await label(pane, `${TREE}src/`)).toContain('1 awaiting re-review')
  expect(await label(pane, `${TREE}src/a.ts:3#0`)).toContain('awaiting re-review')
  expect((await pane.find({ type: 'Text', text: /^↻1$/ }))?.props.color).toBe('warning')
  await pane.unmount()
  let quorum = await $.ui.mount(ON_TERMINAL)
  expect(await voter(quorum)).toMatch(/^↻ Verifier vote\s+kept ↻1 → re-review$/)
  expect((await quorum.find({ type: 'Text', text: /^↻1$/ }))?.props.color).toBe('warning')
  // During round 1's fix, the reviewer that raised it says so, with the • glyph.
  expect(await logic(quorum)).toMatch(/^• Logic & edge cases\s+↻1 found ✗1$/)
  // The footprint counts it as awaiting re-review too, not as important.
  expect(await footprintOf(quorum)).toBe('2 files · +5 −1 · 1 awaiting re-review')
  expect((await quorum.find({ type: 'Text', text: /^1 awaiting re-review$/ }))?.props.color).toBe('warning')
  await quorum.unmount()

  // So does the folded Files row from Blind test on.
  await reload($, files, task([kept], '1', 'CONVERGED'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await label(pane, FILES_ROW)).toBe('Files, 2 files, 5 lines added, 1 removed, 1 awaiting re-review, folded')
  await pane.unmount()

  // Round 2 starts reviewing with no vote yet: the voter row keeps round 1's verdict, labelled, and the reviewer
  // rows are round 2's own.
  await reload($, files, task([kept, null], '1'))
  quorum = await $.ui.mount(ON_TERMINAL)
  expect(await voter(quorum)).toMatch(/^↻ Verifier vote\s+round 1: kept ↻1 → re-review$/)
  expect(await logic(quorum)).toMatch(/^✓ Logic & edge cases\s+clean$/)
  await quorum.unmount()

  // FIX 0: the fix didn't touch a.ts, so it's ✗ and a fix round; in round 2 with no vote, the voter waits.
  await reload($, files, task([kept], '0'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts:3#0`)).toMatch(/^\s*✗ :3 /)
  expect(await pane.find({ type: 'Text', text: /awaiting re-review/ })).toBeUndefined()
  await pane.unmount()
  quorum = await $.ui.mount(ON_TERMINAL)
  expect(await voter(quorum)).toMatch(/^✗ Verifier vote\s+kept ✗1 → fix round$/)
  expect(await logic(quorum)).toMatch(/^✗ Logic & edge cases\s+✗1$/)
  expect(await footprintOf(quorum)).toBe('2 files · +5 −1 · 1 important')
  expect(await quorum.find({ type: 'Text', text: /awaiting re-review/ })).toBeUndefined()
  await quorum.unmount()
  await reload($, files, task([kept, null], '0'))
  quorum = await $.ui.mount(ON_TERMINAL)
  expect(await voter(quorum)).toMatch(/^○ Verifier vote\s+waiting$/)
  await quorum.unmount()

  // Recorded in the second round 1 voted, but before its survivors.md was written: no ↻ (a gate that compares
  // seconds with milliseconds would say there is).
  mtimes[R1] = RECORDED * 1000 + 500
  await reload($, files, task([kept], '1'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts:3#0`)).toMatch(/^\s*✗ :3 /)
  await pane.unmount()
  expect(await look($, voter)).toMatch(/^✗ Verifier vote\s+kept ✗1 → fix round$/)

  // Round 2 kept the IMPORTANT again after the list was recorded: ✗ and a fix round, though FIX is 1.
  mtimes[R1] = VOTED_BEFORE
  mtimes[R2] = RECORDED * 1000 + 5000
  await reload($, files, task([kept, kept], '1'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts:3#0`)).toMatch(/^\s*✗ :3 /)
  await pane.unmount()
  expect(await look($, voter)).toMatch(/^✗ Verifier vote\s+kept ✗1 → fix round$/)

  // One fixed (✓, round 1's :9) and one awaiting re-review (↻, round 2's :3) on the same file.
  mtimes[R2] = VOTED_BEFORE
  await reload($, files, task([survivorsMd(impAt('src/a.ts:3'), impAt('src/a.ts:9', 'Wrong env var')), kept], '1'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}src/a.ts`)).toMatch(/↻1  ✓1$/)
  expect(await label(pane, `${TREE}src/a.ts`)).toContain('1 awaiting re-review, 1 fixed')
  expect((await pane.find({ type: 'Box', key: 'export-csv:tree-key-0' }))?.text).toBe('key: ↻ awaiting re-review  ✓ fixed this run')
  await pane.unmount()
  expect(await look($, voter)).toMatch(/^↻ Verifier vote\s+kept ↻1 → re-review$/)
})

// ---- Security findings in the tree

// A kept IMPORTANT with a `Security: <kind>` line under its header.
const secAt = (loc: string, title: string, kind = 'injection') => `${impAt(loc, title)}\nSecurity: ${kind}`
// A tree row's drawn parts, each a Text inside its Button's Text: its text and its props.
type RowPart = { children?: unknown[]; props?: Record<string, unknown> }
const partsAt = async (pane: Drawn, key: string) =>
  (((await pane.find({ type: 'Button', key }))?.children[0] as RowPart | undefined)?.children ?? [] as unknown[])
    .map(c => ({ text: ((c as RowPart).children ?? []).join(''), props: (c as RowPart).props ?? {} }))
const labelAt = async (pane: Drawn, key: string) => (await pane.find({ type: 'Button', key }))?.props.label as string | undefined
const treeKeyLine = async (pane: Drawn, id = 'export-csv') => (await pane.find({ type: 'Box', key: `${id}:tree-key-0` }))?.text

test('a security finding shows its word, a ! on the counts above it, and the key', async ($, on) => {
  const R1 = '.tasks/export-csv/review/round-1/survivors.md'
  const two = survivorsMd(impAt('app/report.py:42'), secAt('app/report.py:44', 'CSV formula injection'))
  const files = inRounds([two])
  world(on, files, '/repo', { [R1]: VOTED_BEFORE })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // The finding row: `security` in error before its title, and its kind in the label.
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/report.py:44#0`)).toMatch(/✗ :44 security CSV formula injection$/)
  expect((await partsAt(pane, `${TREE}app/report.py:44#0`)).find(p => p.text === 'security ')?.props.color).toBe('error')
  expect(await labelAt(pane, `${TREE}app/report.py:44#0`)).toContain('CSV formula injection, security: injection')
  expect(await rowOf(pane, `${TREE}app/report.py:42#0`)).toMatch(/✗ :42 Unescaped CSV fields$/)
  // The file and folder above it: `✗2!`, the ! in error, and the count in words.
  expect(await rowOf(pane, `${TREE}app/report.py`)).toMatch(/ ✗2!$/)
  expect(await rowOf(pane, `${TREE}app/`)).toMatch(/ ✗2!$/)
  expect((await partsAt(pane, `${TREE}app/report.py`)).find(p => p.text === '!')?.props.color).toBe('error')
  expect(await labelAt(pane, `${TREE}app/report.py`)).toContain('2 important, 1 of them security')
  expect(await labelAt(pane, `${TREE}app/`)).toContain('2 important, 1 of them security')
  expect(await treeKeyLine(pane)).toBe('key: ✗ important  ! security')
  await pane.unmount()

  // The builder's fix is awaiting re-review (the list is newer than the round's survivors): `↻2!`.
  const awaiting = {
    ...inRounds([two], { extra: builtSteps(1) }),
    [PLAN]: planMd(1),
    [LIST]: filesTsv([fileRow('M', '4', '1', 'app/report.py', '1', '1')], { since: 'def456' }),
  }
  await reload($, files, awaiting)
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/report.py`)).toMatch(/ ↻2!$/)
  expect(await rowOf(pane, `${TREE}app/`)).toMatch(/ ↻2!$/)
  expect(await labelAt(pane, `${TREE}app/report.py`)).toContain('2 awaiting re-review, 1 of them security')
  expect(await treeKeyLine(pane)).toBe('key: ↻ awaiting re-review  ! security')
  await pane.unmount()

  // Without the Security: line, no ! and no word, and the key has no `! security`.
  const plain = survivorsMd(impAt('app/report.py:42'), impAt('app/report.py:44', 'CSV formula injection'))
  await reload($, files, inRounds([plain]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect((await allRows(pane)).some(t => t.includes('!') || t.includes('security'))).toBe(false)
  expect(await treeKeyLine(pane)).toBe('key: ✗ important')
  await pane.unmount()

  // A Unicode kind is read verbatim into the label.
  await reload($, files, inRounds([survivorsMd(secAt('app/report.py:44', 'CSV formula injection', 'injection — “quoted”'))]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await labelAt(pane, `${TREE}app/report.py:44#0`)).toContain('security: injection — “quoted”')
  await pane.unmount()

  // A NIT with a Security: line shows the word, but only IMPORTANT counts get a !, so no key entry either.
  await reload($, files, inRounds([survivorsMd(`${nitAt('app/report.py:7')}\nSecurity: injection`)]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/report.py:7#0`)).toMatch(/n :7 security Naming$/)
  expect(await rowOf(pane, `${TREE}app/report.py`)).not.toContain('!')
  expect(await rowOf(pane, `${TREE}app/`)).not.toContain('!')
  expect(await treeKeyLine(pane)).toBe('key: n nit')
  await pane.unmount()

  // An IMPORTANT with no file:line goes under `other`, with the word and `✗1!`.
  await reload($, files, inRounds([survivorsMd('[IMPORTANT] Pattern Category: No auth\nSecurity: auth bypass')]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}:other`)).toMatch(/other +✗1!$/)
  expect(await rowOf(pane, `${TREE}:other:#0`)).toMatch(/✗ \(no location\) security No auth$/)
  expect(await labelAt(pane, `${TREE}:other:#0`)).toContain('with no location: No auth, security: auth bypass')
  await pane.unmount()

  // A Security: line after a blank line and a prose line belongs to no finding.
  await reload($, files, inRounds([survivorsMd(`${impAt('app/report.py:44', 'CSV formula injection')}\n\nThe export is fine otherwise.\nSecurity: injection`)]))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect((await allRows(pane)).some(t => t.includes('!') || t.includes('security'))).toBe(false)
  await pane.unmount()

  // Read as quorum-findings reads it: a key line after a blank line still belongs to the finding; an empty kind is
  // no kind, and the first kind stands.
  expect(keptFindings('[IMPORTANT] a.py:1 — Pattern Category: X\nConfidence: 90\n\nSecurity: xss\nSecurity: other\n').map(f => f.security)).toEqual(['xss'])
  expect(keptFindings('[IMPORTANT] a.py:1 — Pattern Category: X\nSecurity:   \n').map(f => f.security)).toEqual([null])
  expect(keptFindings('[IMPORTANT] a.py:1 — Pattern Category: X\n## Dropped\nSecurity: xss\n').map(f => f.security)).toEqual([null])
})

test('a fixed or dropped security finding keeps its word muted and adds no !', async ($, on) => {
  // Round 2 no longer keeps round 1's security finding: fixed.
  const files = inRounds([survivorsMd(impAt('app/report.py:42'), secAt('app/report.py:44', 'CSV formula injection')), survivorsMd(impAt('app/report.py:42'))])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/report.py:44#0`)).toMatch(/✓ :44 security round 1 → fixed by round/)
  const fixed = (await partsAt(pane, `${TREE}app/report.py:44#0`)).find(p => p.text === 'security ')
  expect(fixed?.props.dimColor).toBe(true)
  expect(fixed?.props.color).toBeUndefined()
  expect(await rowOf(pane, `${TREE}app/report.py`)).toMatch(/ ✗1 {2}✓1$/)
  expect(await rowOf(pane, `${TREE}app/`)).not.toContain('!')
  expect(await labelAt(pane, `${TREE}app/report.py`)).not.toContain('security')
  expect(await treeKeyLine(pane)).toBe('key: ✗ important  ✓ fixed this run')
  await pane.unmount()

  // Dropped on dispute in round 1: dim throughout, the word included, and no !.
  const drop = { 1: 'DROP [IMPORTANT] app/x.py:3 — (b) handled by the caller\n' }
  await reload($, files, inRounds([survivorsMd(secAt('app/x.py:3', 'SQL injection')), survivorsMd(nitAt('lib/z.py:5'))], { disputes: drop }))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}app/x.py:3#0`)).toMatch(/^ {6}· :3 security dropped on dispute in/)
  const parts = await partsAt(pane, `${TREE}app/x.py:3#0`)
  expect(parts.find(p => p.text === 'security ')?.props.dimColor).toBe(true)
  expect(parts.every(p => p.props.dimColor === true)).toBe(true)
  expect((await allRows(pane)).some(t => t.includes('!'))).toBe(false)
  expect(await treeKeyLine(pane)).toBe('key: n nit')
  await pane.unmount()
})

test('the security marks fit at 50 columns and line up', { options: { file_icons: 'nerd' } }, async ($, on) => {
  const kept = survivorsMd(secAt('app/export/report.py:44', 'CSV formula injection in every exported cell'), impAt('lib/util.py:9', 'Unescaped CSV fields in the header row'))
  const files = inRounds([kept])
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const check = async () => {
    const pane = await $.ui.mount(filesOf(ON_TERMINAL))
    for (const t of await allRows(pane)) expect(cols(t)).toBeLessThanOrEqual(46)
    const a = [...(await rowOf(pane, `${TREE}app/export/report.py`) ?? '')]
    const b = [...(await rowOf(pane, `${TREE}lib/util.py`) ?? '')]
    // Measured in columns: an icon is two.
    const at = (cs: string[]) => cols(cs.slice(0, cs.indexOf('✗')).join(''))
    expect(at(a)).toBeGreaterThan(0)
    expect(at(a)).toBe(at(b))
    expect(a[a.indexOf('✗') + 2]).toBe('!')
    expect(b[b.indexOf('✗') + 2]).toBe(' ')
    expect(cols(a.join(''))).toBe(cols(b.join('')))
    await pane.unmount()
  }
  await check()
  // With the recorded change's columns too.
  await reload($, files, {
    ...inRounds([kept]),
    [LIST]: filesTsv([fileRow('M', '120', '45', 'app/export/report.py'), fileRow('A', '300', '0', 'lib/util.py')]),
  })
  await check()
})

test('the review card shows security findings the same way', async ($, on) => {
  const id = 'review-pr-12'
  const scope = `${id}:tree:`
  world(on, inRuns(id, 'REVIEWING', [{ end: 'b2b2b2b', survivors: survivorsMd(`${impAt('app/log.py:8', 'Token written to the log')}\nSecurity: secret in log`) }]))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(ON_TERMINAL)
  expect(await rowOf(pane, `${scope}app/log.py:8#0`)).toMatch(/✗ :8 security Token written to the log$/)
  expect(await labelAt(pane, `${scope}app/log.py:8#0`)).toContain('security: secret in log')
  expect(await rowOf(pane, `${scope}app/log.py`)).toMatch(/ ✗1!$/)
  expect(await treeKeyLine(pane, id)).toBe('key: ✗ important  ! security')
  await pane.unmount()
})

test('a plan-review security finding shows under the task folder', async ($, on) => {
  world(on, inRounds([survivorsMd('[IMPORTANT] .tasks/export-csv/plan.md:12 — Pattern Category: Auth bypass\nSecurity: auth bypass')], { dir: 'plan-review' }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await rowOf(pane, `${TREE}.tasks/export-csv/`)).toMatch(/ ✗1!$/)
  expect(await rowOf(pane, `${TREE}.tasks/export-csv/plan.md`)).toMatch(/ ✗1!$/)
  expect(await rowOf(pane, `${TREE}.tasks/export-csv/plan.md:12#0`)).toMatch(/✗ :12 security Auth bypass$/)
  expect(await treeKeyLine(pane)).toBe('key: ✗ important  ! security')
  await pane.unmount()
})

test('the task card shows the footprint line, not reviewed yet before a vote, and as of when the list is old', async ($, on) => {
  const HEAD_REF = '.git/refs/heads/feat/export-csv'
  // README.md is planned and not changed yet, so it isn't counted.
  const rows = [...THREE, fileRow('M', '-', '-', 'README.md', '2')]
  const task = (rounds: string[], o: TreeFixture = {}, list: string | null = filesTsv(rows), head = 'c'.repeat(40)) => ({
    ...inRounds(rounds, o), [PLAN]: planMd(2), [HEAD_REF]: `${head}\n`, ...(list === null ? {} : { [LIST]: list }),
  })
  const files: Record<string, string> = task([], { status: 'BUILDING' })
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await footprintOf(pane)).toBe('3 files · +99 −4 · not reviewed yet')
  expect((await pane.find({ type: 'Text', text: /^not reviewed yet$/ }))?.props.dimColor).toBe(true)
  await pane.unmount()

  // A code round voted, keeping an IMPORTANT and a NIT.
  await reload($, files, task([survivorsMd(impAt('src/a.ts:3'), nitAt('src/b.ts:1'))]))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await footprintOf(pane)).toBe('3 files · +99 −4 · 1 important · 1 nit')
  expect((await pane.find({ type: 'Text', text: /^1 important$/ }))?.props.color).toBe('error')
  expect((await pane.find({ type: 'Text', text: /^1 nit$/ }))?.props.dimColor).toBe(true)
  await pane.unmount()

  // One that kept nothing.
  await reload($, files, task([NOTHING_KEPT]))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await footprintOf(pane)).toBe('3 files · +99 −4 · no open findings')
  expect((await pane.find({ type: 'Text', text: /^no open findings$/ }))?.props.color).toBe('success')
  await pane.unmount()

  // HEAD moved on since the list was recorded.
  await reload($, files, task([NOTHING_KEPT], {}, filesTsv(rows), 'd'.repeat(40)))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await footprintOf(pane)).toBe('3 files · +99 −4 · no open findings · as of ccccccc')
  await pane.unmount()

  // A list with base set whose rows are all planned-only.
  await reload($, files, task([], { status: 'BUILDING' }, filesTsv([fileRow('M', '-', '-', 'README.md', '2')])))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await footprintOf(pane)).toBe('0 files · not reviewed yet')
  await pane.unmount()

  // No list, or the Plan stage's list with base=-: no footprint line.
  await reload($, files, task([], { status: 'BUILDING' }, null))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await footprintOf(pane)).toBeUndefined()
  await pane.unmount()
  await reload($, files, task([NOTHING_KEPT], { dir: 'plan-review' }, filesTsv(rows.map(r => r.replace(/^(\w)\t\w+\t\w+\t/, '$1\t-\t-\t')), { base: '-' })))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /Plan review, round 1 of 2/ })).toBeDefined()
  expect(await footprintOf(pane)).toBeUndefined()
  await pane.unmount()
})

test('the band shows the file count at 110 columns or more', async ($, on) => {
  const files: Record<string, string> = { ...inRounds([], { status: 'BUILDING' }), [LIST]: filesTsv(THREE) }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const band = async (bodyColumns: number) => {
    const b = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns }, surface: 'terminal' })
    const count = await b.find({ type: 'Text', text: /^3 files$/ })
    await b.unmount()
    return count
  }
  expect((await band(120))?.props.dimColor).toBe(true)
  expect(await band(110)).toBeDefined()
  expect(await band(100)).toBeUndefined()
  // No list, no count.
  await reload($, files, inRounds([], { status: 'BUILDING' }))
  expect(await band(120)).toBeUndefined()
})

test('file rows and the files row are labelled in words and the key names the lead marks', async ($, on) => {
  const rows = [fileRow('M', '86', '3', 'src/a.ts', '1'), fileRow('R', '12', '0', 'b.ts', '1', '-', 'old.ts'), fileRow('M', '1', '1', 'src/d.ts')]
  const task = (status?: string) => ({ ...inRounds([survivorsMd(nitAt('src/a.ts:1'))], { status, extra: builtSteps(1) }), [PLAN]: planMd(1), [LIST]: filesTsv(rows) })
  const files: Record<string, string> = task()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  const label = async (pane: Drawn, key: string) => (await pane.find({ type: 'Button', key }))?.props.label as string | undefined
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  const a = await label(pane, `${TREE}src/a.ts`) ?? ''
  for (const w of ['step 1 built', 'modified', '86 lines added, 3 removed', '1 nit']) expect(a).toContain(w)
  expect(await label(pane, `${TREE}b.ts`)).toContain('renamed from old.ts')
  expect(await label(pane, `${TREE}src/d.ts`)).toContain('unplanned')
  // The lead marks' key, on its own line after the finding marks', names only the marks shown (no ○ here).
  const keys = (await pane.findAll({ type: 'Box' })).filter(b => /:tree-key-\d+$/.test(b.key ?? '')).map(b => b.text)
  expect(keys).toEqual(['key: n nit', 'key: ✓ built  * unplanned'])
  expect((await partOf(pane, `${TREE}src/a.ts`, '✓'))?.props?.color).toBe('success')
  expect((await partOf(pane, `${TREE}src/a.ts`, '+86'))?.props?.color).toBe('success')
  await pane.unmount()

  // The folded Files row spells out its footprint and its state.
  await reload($, files, task('CONVERGED'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  expect(await label(pane, FILES_ROW)).toBe('Files, 3 files, 99 lines added, 4 removed, 1 nit, folded')
  await pane.press({ key: FILES_ROW })
  expect(await label(pane, FILES_ROW)).toBe('Files, 3 files, 99 lines added, 4 removed, 1 nit, open')
  await pane.unmount()
})

test('every file row and the files row is a button a key press reaches', async ($, on) => {
  const task = (status?: string) => ({ ...inRounds([survivorsMd(nitAt('src/a.ts:1'))], { status, extra: builtSteps(1) }), [PLAN]: planMd(1), [LIST]: filesTsv(THREE) })
  const files: Record<string, string> = task()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  const reach = async (pane: Drawn & { press: (q: { key: string }) => Promise<unknown> }, key: string) => {
    const before = await pane.find({ type: 'Button', key })
    expect(typeof before?.props.label).toBe('string')
    expect((before?.props.label as string).trim()).not.toBe('')
    await pane.press({ key })
  }
  let pane = await $.ui.mount(filesOf(ON_TERMINAL))
  // A clean file row, a file row with a finding, and a folder row.
  for (const key of [`${TREE}src/b.ts`, `${TREE}src/a.ts`, `${TREE}src/`]) await reach(pane, key)
  await pane.unmount()
  await reload($, files, task('CONVERGED'))
  pane = await $.ui.mount(filesOf(ON_TERMINAL))
  await reach(pane, FILES_ROW)
  // Open, it shows the tree (src/ as the press above left it, folded).
  expect(await treeKeys(pane)).toEqual([`${TREE}src/`])
  await pane.unmount()
})

// ---- Plan steps in the Now card

// A plan whose steps name requirements and files, with indented lines and blank lines between steps. Step 1 spans
// lines 4-6, step 2 lines 8-9, step 3 lines 11-12; line 2 is before `## Steps`, and line 10 is between steps 2 and 3.
const STEPS_PLAN = [
  '# Plan',
  '',
  '## Steps',
  '1. **Read the rows** — `app/report.py` · requirements: 1, 2',
  '   - read each customer',
  '   - keep their order',
  '',
  '2. **Quote commas** — `app/util.py`, `README.md` · requirements: 2',
  '   - wrap a field with a comma in quotes',
  '',
  '3. **Docs** — `README.md`',
  '   - name export in README.md',
  '',
  '## Tests',
  '',
].join('\n')
// The planned files: step 1 names one, step 2 two, step 3 one.
const STEPS_FILES = [fileRow('M', '-', '-', 'app/report.py', '1'), fileRow('A', '-', '-', 'app/util.py', '2'), fileRow('M', '-', '-', 'README.md', '2,3')]
const STEP = 'export-csv:step:'
// A step row as drawn, found by its key only.
const stepRow = async (pane: Drawn, n: number) => (await pane.find({ key: `${STEP}${n}` }))?.text
const stepLabel = async (pane: Drawn, n: number) => ((await pane.find({ key: `${STEP}${n}` }))?.props?.label as string | undefined) ?? ''
const texts = async (pane: Drawn) => (await pane.findAll({ type: 'Text' })).map(x => x.text)
// A pane's texts but its keys line's, the Text in each `tab-keys-<n>` Box.
const textsUnderKeys = async (pane: Drawn) => {
  const keys = new Set((await pane.findAll({ type: 'Box' })).filter(b => (b.key ?? '').startsWith('tab-keys-')).map(b => b.text))
  return (await texts(pane)).filter(x => !keys.has(x))
}

test('during Plan the Now card lists the steps with their files and requirements above the tree', async ($, on) => {
  const planning = (rounds: string[], extra: Record<string, string> = {}) =>
    ({ ...inRounds(rounds, { dir: 'plan-review' }), [PLAN]: STEPS_PLAN, ...extra })
  const files: Record<string, string> = planning([survivorsMd(impAt('.tasks/export-csv/plan.md:14', 'Plan skips the docs step'))], { [LIST]: filesTsv(STEPS_FILES, { base: '-' }) })
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // Round 1: directly under the Now title and before the reviewer rows, a row per step and the hint; the tree's
  // header heads the Files pane, so it doesn't read as the steps' header.
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await stepRow(pane, 1)).toMatch(/^○ 1 Read the rows +1 file · req 1, 2$/)
  expect(await stepRow(pane, 2)).toMatch(/^○ 2 Quote commas +2 files · req 2 {3}$/)
  expect(await stepRow(pane, 3)).toMatch(/^○ 3 Docs +1 file {11}$/)
  for (const n of [1, 2, 3]) expect(cols((await stepRow(pane, n)) ?? '')).toBe(46)
  let all = await texts(pane)
  const title = all.findIndex(x => x.startsWith('Now · '))
  const header = all.indexOf('Plan steps')
  const hint = all.findIndex(x => x.startsWith('press a step to light its files'))
  const replied = all.findIndex(x => / replied$/.test(x))
  const voter = all.findIndex(x => /Verifier vote/.test(x))
  expect(title).toBeGreaterThan(-1)
  expect(all.slice(title + 1, header).every(x => all[title]?.includes(x))).toBe(true)
  expect(header).toBeGreaterThan(title)
  // Plan, which the session start opened, is up: its tab hint sits between the header and the steps hint.
  expect(all.slice(header + 1, hint).join(' ')).toBe(PLAN_TAB_HINT)
  expect(all.findIndex(x => /^○ 1 Read the rows/.test(x))).toBeGreaterThan(hint)
  expect(replied).toBeGreaterThan(all.findIndex(x => /^○ 3 Docs/.test(x)))
  expect(voter).toBeGreaterThan(replied)
  await pane.unmount()
  // The tree's header is the Files pane's first row under its keys line.
  expect((await lookFiles($, textsUnderKeys))[0]).toBe('3 steps · 3 files, 1 new')

  // Before the first round: directly under the Now title, with no hint.
  await reload($, files, planning([], { [LIST]: filesTsv(STEPS_FILES, { base: '-' }) }))
  pane = await $.ui.mount(ON_TERMINAL)
  all = await texts(pane)
  const now = all.findIndex(x => x.startsWith('Now · '))
  expect(now).toBeGreaterThan(-1)
  expect(all.slice(now + 1, all.indexOf('Plan steps')).every(x => all[now]?.includes(x))).toBe(true)
  expect(all.indexOf('Plan steps')).toBeGreaterThan(now)
  expect(await hintOf(pane)).toBe('')
  expect(await stepRow(pane, 1)).toMatch(/^○ 1 Read the rows +1 file · req 1, 2$/)
  await pane.unmount()

  // Without files.tsv: no files part; a step with no requirements has no req part.
  await reload($, files, planning([survivorsMd(impAt('.tasks/export-csv/plan.md:14', 'Plan skips the docs step'))]))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await stepRow(pane, 1)).toMatch(/^○ 1 Read the rows +req 1, 2$/)
  expect(await stepRow(pane, 2)).toMatch(/^○ 2 Quote commas +req 2 {3}$/)
  expect(await stepRow(pane, 3)).toMatch(/^○ 3 Docs *$/)
  await pane.unmount()

  // Spec has no plan yet, so no list, even with a plan.md on disk.
  await reload($, files, { ...inRounds([], { status: 'DRAFT-AWAITING-VISUAL-SIGNOFF' }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(STEPS_FILES, { base: '-' }) })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: 'Plan steps' })).toBeUndefined()
  expect(await stepRow(pane, 1)).toBeUndefined()
  await pane.unmount()
})

test('a plan finding is counted on the step whose lines include it', async ($, on) => {
  const at = (line: number) => `.tasks/export-csv/plan.md:${line}`
  world(on, {
    ...inRounds([survivorsMd(impAt(at(8), 'Quote rule'), nitAt(at(6), 'Order'), nitAt(at(10), 'Blank line'), nitAt(at(2), 'Title'))], { dir: 'plan-review' }),
    [PLAN]: STEPS_PLAN,
    [LIST]: filesTsv(STEPS_FILES, { base: '-' }),
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(ON_TERMINAL)
  // The IMPORTANT on step 2's number line, and the NIT on step 1's last indented line; the NITs on the blank line
  // between steps 2 and 3 and before ## Steps are on no step.
  expect(await stepRow(pane, 1)).toMatch(/^○ 1 Read the rows +n1 {3}1 file · req 1, 2$/)
  expect(await stepRow(pane, 2)).toMatch(/^○ 2 Quote commas +✗1  2 files · req 2 {3}$/)
  expect(await stepRow(pane, 3)).toMatch(/^○ 3 Docs +1 file {11}$/)
  expect(await stepRow(pane, 3)).not.toMatch(/✗|↻|n\d|p\d/)
  // The labels say the same in words.
  expect(await stepLabel(pane, 1)).toMatch(/^step 1, Read the rows, .*, 1 nit$/)
  expect(await stepLabel(pane, 2)).toMatch(/^step 2, Quote commas, .*, 1 important$/)
  expect(await stepLabel(pane, 3)).toMatch(/^step 3, Docs, /)
  expect(await stepLabel(pane, 3)).not.toMatch(/important|nit|awaiting|pre-existing/)
  await pane.unmount()
  // Every finding still shows under plan.md in the tree.
  for (const line of [2, 6, 8, 10]) expect(await lookFiles($, async p => rowOf(p, `${TREE}.tasks/export-csv/plan.md:${line}#0`))).toBeDefined()

  // Both ends of step 2's span count, and the lines just outside it don't.
  const step2 = parsePlanSteps(STEPS_PLAN)[1]
  expect(step2).toMatchObject({ n: 2, from: 8, to: 9 })
  const countAt = (line: number) => stepFindings(trackFindings([roundKept(1, survivorsMd(impAt(at(line))), '', null)], ['/repo'], 'round'), '.tasks/export-csv/plan.md', step2 ?? { from: 0, to: 0 }, [])
  expect([7, 8, 9, 10].map(line => countAt(line).important)).toEqual([0, 1, 1, 0])
})

test('during Build each step shows built, being built, or not yet', async ($, on) => {
  // Four steps, step 1 built; plan review kept an IMPORTANT and a NIT on step 2's line, which Build never shows.
  const building = (plan: string, extra = builtSteps(1), more: Record<string, string> = {}) => {
    const files = inRounds([], { status: 'BUILDING', extra })
    files['.tasks/export-csv/state.md'] = (files['.tasks/export-csv/state.md'] ?? '').replace(/^plan_rounds: \d+$/m, 'plan_rounds: 1')
    return {
      ...files,
      '.tasks/export-csv/plan-review/round-1/logic.md': NOTHING_KEPT,
      '.tasks/export-csv/plan-review/round-1/survivors.md': survivorsMd(impAt(`${PLAN}:5`), nitAt(`${PLAN}:5`)),
      [PLAN]: plan,
      ...more,
    }
  }
  // One planned file in every step, so the rows are pressable Buttons with their labels.
  const files: Record<string, string> = building(planMd(4), builtSteps(1), { [LIST]: filesTsv([fileRow('M', '-', '-', 'x', '1,2,3,4')], { base: '-' }) })
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const marks = async (pane: Drawn, ns: number[]) => Promise.all(ns.map(async n => (await stepRow(pane, n))?.slice(0, 3)))

  // No builder running: step 2 isn't being built.
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await marks(pane, [1, 2, 3, 4])).toEqual(['✓ 1', '○ 2', '○ 3', '○ 4'])
  await pane.unmount()

  // A running builder: the first unbuilt step is being built. No step shows plan-review findings.
  await $.agent.spawn({ tool_use_id: 'b1', prompt: 'Build step 2', description: 'b1', subagentType: 'quorum:builder', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await marks(pane, [1, 2, 3, 4])).toEqual(['✓ 1', '● 2', '○ 3', '○ 4'])
  for (const n of [1, 2, 3, 4]) {
    expect(await stepRow(pane, n)).toMatch(/^[✓●○] \d Step \d +1 file$/)
    expect(await stepLabel(pane, n)).toBe(`step ${n}, Step ${n}, ${['built', 'being built', 'not built yet', 'not built yet'][n - 1]}, 1 file`)
    expect(await stepLabel(pane, n)).not.toMatch(/important|nit|awaiting/)
  }
  await pane.unmount()

  // This session's standalone review is FIXING: the running builder is its fixer, so no step is being built.
  files['.tasks/review-pr-12/state.md'] = reviewState('FIXING')
  await $.tool.call({ tool: 'Bash', command: 'quorum-state --task review-pr-12 set status FIXING' })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await marks(pane, [1, 2])).toEqual(['✓ 1', '○ 2'])
  await pane.unmount()

  // Another session's FIXING review doesn't count.
  files['.tasks/review-pr-12/state.md'] = reviewState('FIXING', 'MEDIUM', 'sess-b')
  await $.tool.call({ tool: 'Bash', command: 'quorum-state --task review-pr-12 set status FIXING' })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await marks(pane, [1, 2])).toEqual(['✓ 1', '● 2'])
  await pane.unmount()

  // Steps numbered 1, 3, 2 with only 1 built: plan order puts ● on step 3.
  await reload($, files, building('# Plan\n\n## Steps\n1. **One**\n3. **Three**\n2. **Two**\n'))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await marks(pane, [1, 3, 2])).toEqual(['✓ 1', '● 3', '○ 2'])
  await pane.unmount()

  // An unsliced plan with a passing build proof: every step is built.
  await reload($, files, building(planMd(2), '', { '.tasks/export-csv/proof-build.md': PROOF }))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await marks(pane, [1, 2])).toEqual(['✓ 1', '✓ 2'])
  await pane.unmount()
})

test('no step row is wider than the card and long titles are cut at the end', async ($, on) => {
  const LONG = 'Long title for a step '.repeat(5).slice(0, 90)
  const plan = `# Plan\n\n## Steps\n1. **${LONG}** — \`app/report.py\` · requirements: 1, 2, 3, 4, 5, 6, 7, 8\n2. **Quote commas** — \`app/util.py\` · requirements: 2\n3. **Docs** — \`README.md\`\n`
  const files: Record<string, string> = {
    ...inRounds([survivorsMd(impAt('.tasks/export-csv/plan.md:4'))], { dir: 'plan-review' }),
    [PLAN]: plan,
    [LIST]: filesTsv(STEPS_FILES, { base: '-' }),
  }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(ON_TERMINAL)
  const rows = await Promise.all([1, 2, 3].map(async n => (await stepRow(pane, n)) ?? ''))
  for (const row of rows) expect(cols(row)).toBeLessThanOrEqual(46)
  // The title is cut at its end, before the marks; the requirements list is cut before the file count.
  expect(rows[0]).toMatch(/^○ 1 Long[^…]*… +✗1 {3}1 file · req 1, 2[^·]*…$/)
  expect(rows[0]).not.toContain(LONG)
  // The files column ends at the same offset on every row, and the marks sit at a fixed place before it.
  const filesEnd = rows.map(r => { const m = /\d+ files?/.exec(r); return m ? m.index + m[0].length : -1 })
  expect(new Set(filesEnd).size).toBe(1)
  expect(rows[0]?.indexOf('✗1')).toBe((filesEnd[0] ?? 0) - 7 - 4)
  expect(rows[1]).toMatch(/^○ 2 Quote commas +2 files · req 2 +$/)
  await pane.unmount()

  // In review the fold row fits too, folded and opened, and so do the step rows it opens.
  await reload($, files, { ...inRounds([survivorsMd(nitAt('app/report.py:1'))], { extra: builtSteps(1) }), [PLAN]: plan, [LIST]: filesTsv(STEPS_FILES) })
  pane = await $.ui.mount(ON_TERMINAL)
  const folded = (await rowOf(pane, STEPS_FOLD)) ?? ''
  expect(folded).toMatch(/^▸ Plan steps/)
  expect(cols(folded)).toBeLessThanOrEqual(46)
  await pane.press({ key: STEPS_FOLD })
  const opened = (await rowOf(pane, STEPS_FOLD)) ?? ''
  expect(opened).toMatch(/^▾ Plan steps/)
  expect(cols(opened)).toBeLessThanOrEqual(46)
  for (const n of [1, 2, 3]) {
    const row = (await stepRow(pane, n)) ?? ''
    expect(row).toMatch(new RegExp(`^[✓○] ${n} `))
    expect(cols(row)).toBeLessThanOrEqual(46)
  }
  await pane.unmount()

  // Narrower still, the requirements go once fewer than 6 columns are left for them; the files stay.
  const narrow = stepRows([{ n: 1, title: LONG, requirements: [1, 2, 3], mark: '○', files: 2, findings: null, isSelected: false }], 28)
  expect(narrow[0]?.parts.map(p => p.text).join('')).toMatch(/^○ 1 Long title for… +2 files$/)
})

const STEPS_FOLD = 'export-csv:steps'
// The fold row's count, as its own Text inside the Button.
const foldCount = async (pane: Drawn, text: string) => (await partOf(pane, STEPS_FOLD, text))?.props?.color

test('from review on the steps fold to one row that a press opens', async ($, on) => {
  const changed = [fileRow('M', '5', '1', 'app/report.py', '1'), fileRow('A', '9', '0', 'app/util.py', '2'), fileRow('M', '2', '0', 'README.md', '2,3')]
  const task = (status: string, extra = '') =>
    ({ ...inRounds([survivorsMd(nitAt('app/report.py:1'))], { status, extra: `${builtSteps(1, 2)}${extra}` }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(changed) })
  const files: Record<string, string> = task('IN_REVIEW')
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const buttonKeys = async (pane: Drawn) => (await pane.findAll({ type: 'Button' })).map(b => b.key ?? '')

  // IN_REVIEW: one folded Button row, after the voter row; no step rows. The tree heads the Files pane.
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await rowOf(pane, STEPS_FOLD)).toBe('▸ Plan steps  2 of 3 built')
  expect((await pane.find({ type: 'Button', key: STEPS_FOLD }))?.props.label).toBe('Plan steps, 2 of 3 steps built, folded')
  expect(await foldCount(pane, '2 of 3 built')).not.toBe('success')
  for (const n of [1, 2, 3]) expect(await stepRow(pane, n)).toBeUndefined()
  const all = await texts(pane)
  const fold = all.indexOf('▸ Plan steps  2 of 3 built')
  expect(fold).toBeGreaterThan(all.findIndex(x => /Verifier vote/.test(x)))
  expect(await hintOf(pane)).toBe('')
  const tree = await lookFiles($, async p => ({ keys: await buttonKeys(p), treeKeys: await treeKeys(p), all: await textsUnderKeys(p) }))
  expect(tree.keys.find(k => !k.startsWith('files-show:'))).toBe(tree.treeKeys[0])
  expect(tree.all[0]).toBe('the verifier kept these in round 1')

  // A press opens the list: the hint, then each step with its built mark.
  await pane.press({ key: STEPS_FOLD })
  expect(await rowOf(pane, STEPS_FOLD)).toBe('▾ Plan steps  2 of 3 built')
  expect((await pane.find({ type: 'Button', key: STEPS_FOLD }))?.props.label).toBe('Plan steps, 2 of 3 steps built, open')
  expect(await hintOf(pane)).toBe('press a step to light its files in the Files tab')
  expect(await stepRow(pane, 1)).toMatch(/^✓ 1 Read the rows +1 file · req 1, 2$/)
  expect(await stepRow(pane, 2)).toMatch(/^✓ 2 Quote commas +2 files · req 2 +$/)
  expect(await stepRow(pane, 3)).toMatch(/^○ 3 Docs +1 file +$/)
  await pane.unmount()

  // The open state is kept under export-csv:steps across a reload; a second press folds it again.
  await reload($, files, task('IN_REVIEW'))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await rowOf(pane, STEPS_FOLD)).toBe('▾ Plan steps  2 of 3 built')
  expect(await stepRow(pane, 1)).toBeDefined()
  await pane.press({ key: STEPS_FOLD })
  expect(await stepRow(pane, 1)).toBeUndefined()
  await pane.unmount()

  // AWAITING-HUMAN: folded, and the folded Files row heads the Files pane.
  await reload($, files, task('AWAITING-HUMAN'))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await rowOf(pane, STEPS_FOLD)).toBe('▸ Plan steps  2 of 3 built')
  for (const n of [1, 2, 3]) expect(await stepRow(pane, n)).toBeUndefined()
  await pane.unmount()
  expect((await lookFiles($, buttonKeys))[0]).toBe(FILES_ROW)

  // inBothReviews keeps a plan-review IMPORTANT at plan.md:14, inside step 2, and a builder runs: opened, the
  // rows show only built and not-yet marks, with no findings.
  const plan14 = ['# Plan', '', 'Context', '', '', '', '', '', '', '', '## Steps', '1. **Read the rows** · requirements: 1', '2. **Quote commas** · requirements: 2', '   - wrap a field', '   - in quotes', '3. **Docs**', ''].join('\n')
  expect(parsePlanSteps(plan14)[1]).toMatchObject({ n: 2, from: 13, to: 15 })
  await reload($, files, { ...inBothReviews(), [PLAN]: plan14, [LIST]: filesTsv(changed) })
  await $.agent.spawn({ tool_use_id: 'b1', prompt: 'Fix round 1', description: 'b1', subagentType: 'quorum:builder', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  pane = await $.ui.mount(ON_TERMINAL)
  await pane.press({ key: STEPS_FOLD })
  for (const n of [1, 2, 3]) {
    expect(await stepRow(pane, n)).toMatch(/^○ \d \S/)
    expect(await stepRow(pane, n)).not.toMatch(/[●✗↻]|(^|\s)[np]\d/)
    expect(await stepLabel(pane, n)).toMatch(new RegExp(`^step ${n}, .+, not built yet, \\d files?`))
    expect(await stepLabel(pane, n)).not.toMatch(/important|nit|awaiting|being built/)
  }
  await pane.press({ key: STEPS_FOLD })
  await pane.unmount()

  // A fast-path task, and a task with no plan.md, show neither the row nor the list.
  const fast: Record<string, string> = task('IN_REVIEW')
  fast['.tasks/export-csv/state.md'] = (fast['.tasks/export-csv/state.md'] ?? '').replace('risk: MEDIUM', 'risk: LOW\nfast: true')
  await reload($, files, fast)
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Button', key: STEPS_FOLD })).toBeUndefined()
  expect(await stepRow(pane, 1)).toBeUndefined()
  await pane.unmount()
  const noPlan: Record<string, string> = task('IN_REVIEW')
  delete noPlan[PLAN]
  await reload($, files, noPlan)
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Button', key: STEPS_FOLD })).toBeUndefined()
  expect(await pane.find({ type: 'Text', text: /Plan steps/ })).toBeUndefined()
  await pane.unmount()
})

// The Text a tree row draws its name in, found among the Button's parts.
const isBoldName = async (pane: Drawn, key: string) => (await partOf(pane, key, key.split(':tree:')[1]?.split('/').at(-1) ?? ''))?.props?.bold === true
const isLit = async (pane: Drawn, key: string) => ((await rowOf(pane, key)) ?? '').includes('▎') && (await isBoldName(pane, key))

test('pressing a step highlights its files and opens their folders, and a second press clears it', async ($, on) => {
  // Build with 16 files, so every clean folder starts folded: a/ holds step 1's 13 files, b/ and b/deep/ step 2's,
  // c/ step 3's; step 4 names no file.
  const plan = '# Plan\n\n## Steps\n1. **One** — `a`\n2. **Two** — `b`\n3. **Three** — `c`\n4. **Four** — `d`\n'
  const sixteen = [
    ...Array.from({ length: 13 }, (_, i) => fileRow('M', '1', '0', `a/f${String(i).padStart(2, '0')}.ts`, '1')),
    fileRow('M', '1', '0', 'b/x.ts', '2'),
    fileRow('A', '1', '0', 'b/deep/y.ts', '2'),
    fileRow('M', '1', '0', 'c/z.ts', '3'),
  ]
  const files: Record<string, string> = { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: plan, [LIST]: filesTsv(sixteen) }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const B = `${TREE}b/`
  // In the tree's order: b/deep/ before b/'s own files.
  const STEP2 = [`${TREE}b/deep/y.ts`, `${TREE}b/x.ts`]
  const indexOf = async (pane: Drawn, key: string) => (await treeKeys(pane)).indexOf(key)
  // A step press stays on the Quorum pane; the tree is read from the Files pane, mounted after it.
  let pane = await $.ui.mount(ON_TERMINAL)
  let tree = await $.ui.mount(filesOf(ON_TERMINAL))
  const remount = async () => {
    await tree.unmount()
    tree = await $.ui.mount(filesOf(ON_TERMINAL))
  }
  expect(await pane.find({ type: 'Button', key: `${STEP}2` })).toBeDefined()
  expect(await rowOf(tree, B)).toMatch(/▸ b\//)
  for (const key of STEP2) expect(await tree.find({ type: 'Button', key })).toBeUndefined()
  const before = await indexOf(tree, B)
  expect(before).toBeGreaterThan(-1)
  const stepBefore = (await stepRow(pane, 2)) ?? ''
  expect(stepBefore).toMatch(/^○ 2 Two /)

  // Step 2: its files are lit, and the folders above them are held open, in place.
  await pane.press({ key: `${STEP}2` })
  await remount()
  // The step's own row is marked as its files are, in place: a `▎` in the space before its bold title.
  expect(await stepRow(pane, 2)).toBe(stepBefore.replace('2 Two', '2▎Two'))
  expect((await partOf(pane, `${STEP}2`, 'Two'))?.props?.bold).toBe(true)
  for (const n of [1, 3, 4]) expect(await stepRow(pane, n)).not.toContain('▎')
  expect(await rowOf(tree, B)).toMatch(/▾ b\//)
  expect(await indexOf(tree, B)).toBe(before)
  expect((await tree.find({ type: 'Button', key: B }))?.props.label).toContain('held open for step 2')
  expect((await tree.find({ type: 'Button', key: `${TREE}b/deep/` }))?.props.label).toContain('held open for step 2')
  for (const key of STEP2) expect(await isLit(tree, key)).toBe(true)
  expect(await hintOf(pane)).toBe("step 2's files are lit in the Files tab")
  expect((await treeButtons(tree)).filter(b => b.text.includes('▎')).map(b => b.key)).toEqual(STEP2)
  // The lit row's columns don't move: the bar takes the lead's last space.
  expect(((await rowOf(tree, `${TREE}b/x.ts`)) ?? '').replace('▎', ' ')).toMatch(/^○ M {5}x\.ts/)

  // A second press clears both.
  await pane.press({ key: `${STEP}2` })
  await remount()
  expect(await stepRow(pane, 2)).toBe(stepBefore)
  expect((await partOf(pane, `${STEP}2`, 'Two'))?.props?.bold).not.toBe(true)
  expect(await rowOf(tree, B)).toMatch(/▸ b\//)
  expect(await indexOf(tree, B)).toBe(before)
  expect((await tree.find({ type: 'Button', key: B }))?.props.label).not.toContain('held open')
  for (const key of STEP2) expect(await tree.find({ type: 'Button', key })).toBeUndefined()
  expect(await hintOf(pane)).toBe('press a step to light its files in the Files tab')

  // Step 1 then step 3 moves the highlight.
  await pane.press({ key: `${STEP}1` })
  await remount()
  expect(await isLit(tree, `${TREE}a/f00.ts`)).toBe(true)
  expect(await rowOf(tree, `${TREE}c/`)).toMatch(/▸ c\//)
  await pane.press({ key: `${STEP}3` })
  await remount()
  expect(await tree.find({ type: 'Button', key: `${TREE}a/f00.ts` })).toBeUndefined()
  expect(await rowOf(tree, `${TREE}a/`)).toMatch(/▸ a\//)
  expect(await isLit(tree, `${TREE}c/z.ts`)).toBe(true)
  expect(await hintOf(pane)).toBe("step 3's files are lit in the Files tab")

  // A step with no files selects nothing, and doesn't throw.
  await pane.press({ key: `${STEP}4` })
  await remount()
  expect((await treeButtons(tree)).some(b => b.text.includes('▎'))).toBe(false)
  expect(await rowOf(tree, `${TREE}c/`)).toMatch(/▸ c\//)
  expect(await hintOf(pane)).toBe('press a step to light its files in the Files tab')
  await pane.unmount()
  await tree.unmount()

  // READY with the Files row folded and the steps fold opened: a step press opens Files to show its lit files.
  const changed = [fileRow('M', '5', '1', 'app/report.py', '1'), fileRow('A', '9', '0', 'app/util.py', '2'), fileRow('M', '2', '0', 'README.md', '2,3')]
  await reload($, files, { ...inRounds([survivorsMd(nitAt('app/report.py:1'))], { status: 'READY', extra: builtSteps(1, 2, 3) }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(changed) })
  pane = await $.ui.mount(ON_TERMINAL)
  await pane.press({ key: STEPS_FOLD })
  tree = await $.ui.mount(filesOf(ON_TERMINAL))
  expect((await tree.find({ type: 'Button', key: FILES_ROW }))?.props.label).toMatch(/folded$/)
  expect(await treeKeys(tree)).toEqual([])
  await pane.press({ key: `${STEP}2` })
  await remount()
  expect((await tree.find({ type: 'Button', key: FILES_ROW }))?.props.label).toMatch(/open$/)
  for (const key of [`${TREE}app/util.py`, `${TREE}README.md`]) expect(await isLit(tree, key)).toBe(true)
  expect(((await rowOf(tree, `${TREE}app/report.py`)) ?? '')).not.toContain('▎')
  await pane.press({ key: `${STEP}2` })
  await remount()
  expect((await treeButtons(tree)).some(b => b.text.includes('▎'))).toBe(false)
  expect((await tree.find({ type: 'Button', key: FILES_ROW }))?.props.label).toMatch(/open$/)
  await pane.unmount()
  await tree.unmount()

  // No tree under the rows: PLANNING before the first round, and IN_REVIEW at round 0 with the fold opened. The
  // rows are drawn, but not as Buttons, and nothing invites a press.
  for (const status of ['PLANNING', 'IN_REVIEW']) {
    await reload($, files, { ...inRounds([], { status }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(changed) })
    pane = await $.ui.mount(ON_TERMINAL)
    // The READY case above left the steps fold stored open; open it only if it isn't.
    if (status === 'IN_REVIEW' && (await rowOf(pane, STEPS_FOLD))?.startsWith('▸')) await pane.press({ key: STEPS_FOLD })
    if (status === 'IN_REVIEW') expect(await rowOf(pane, STEPS_FOLD)).toMatch(/^▾ Plan steps/)
    expect(await pane.find({ type: 'Text', text: /Quote commas/ })).toBeDefined()
    expect(await pane.find({ type: 'Button', key: `${STEP}2` })).toBeUndefined()
    expect(await hintOf(pane)).toBe('')
    await pane.unmount()
  }
})

test('step rows and the folded row are labelled in words', async ($, on) => {
  // Plan, round 1: an IMPORTANT on step 2's line and a NIT on step 1's.
  const files: Record<string, string> = {
    ...inRounds([survivorsMd(impAt(`${PLAN}:8`), nitAt(`${PLAN}:6`))], { dir: 'plan-review' }),
    [PLAN]: STEPS_PLAN,
    [LIST]: filesTsv(STEPS_FILES, { base: '-' }),
  }
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await stepLabel(pane, 1)).toBe('step 1, Read the rows, not built yet, 1 file, requirements 1 and 2, 1 nit')
  expect(await stepLabel(pane, 2)).toBe('step 2, Quote commas, not built yet, 2 files, requirement 2, 1 important')
  expect(await stepLabel(pane, 3)).toBe('step 3, Docs, not built yet, 1 file')
  // Selected, the row says so, and its files in the plan tree say which step lit them.
  await pane.press({ key: `${STEP}2` })
  expect(await stepLabel(pane, 2)).toBe('step 2, Quote commas, not built yet, 2 files, requirement 2, 1 important, selected')
  expect(await stepLabel(pane, 1)).not.toContain('selected')
  const tree = await $.ui.mount(filesOf(ON_TERMINAL))
  for (const key of [`${TREE}app/util.py`, `${TREE}README.md`]) expect((await tree.find({ type: 'Button', key }))?.props.label).toMatch(/^[^,]+, in step 2, /)
  expect((await tree.find({ type: 'Button', key: `${TREE}app/report.py` }))?.props.label).not.toContain('in step')
  await tree.unmount()
  await pane.press({ key: `${STEP}2` })
  await pane.unmount()

  // Build with step 1 built and a builder running: built, being built, not built yet.
  await reload($, files, { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1) }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(STEPS_FILES) })
  await $.agent.spawn({ tool_use_id: 'b1', prompt: 'Build step 2', description: 'b1', subagentType: 'quorum:builder', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await stepLabel(pane, 1)).toBe('step 1, Read the rows, built, 1 file, requirements 1 and 2')
  expect(await stepLabel(pane, 2)).toBe('step 2, Quote commas, being built, 2 files, requirement 2')
  expect(await stepLabel(pane, 3)).toBe('step 3, Docs, not built yet, 1 file')
  await pane.unmount()

  // The folded row says how many steps are built of how many.
  await reload($, files, { ...inRounds([survivorsMd(nitAt('app/report.py:1'))], { extra: builtSteps(1, 2) }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(STEPS_FILES) })
  pane = await $.ui.mount(ON_TERMINAL)
  expect((await pane.find({ type: 'Button', key: STEPS_FOLD }))?.props.label).toContain('2 of 3 steps built')
  await pane.unmount()
})

test('the demo task shows its plan steps folded in review', async ($, on) => {
  // The demo's review stage: IN_REVIEW in round 2, its three-step plan built in one go with a build proof.
  world(on, { ...repo('IN_REVIEW'), [PLAN]: DEMO_PLAN, '.tasks/export-csv/proof-build.md': PROOF })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(ON_TERMINAL)
  expect(await rowOf(pane, STEPS_FOLD)).toBe('▸ Plan steps  3 of 3 built')
  expect(await foldCount(pane, '3 of 3 built')).toBe('success')
  await pane.unmount()
})

// treeRows and treeHeader on their own, for the file being edited: a files.tsv row, its change (step 1 built), the
// options at 50 columns, and a row's text.
const editFile = (path: string, letter: ChangedFile['letter'], added: ChangedFile['added'], steps: number[]): ChangedFile =>
  ({ letter, added, removed: added === null ? null : 0, path, oldPath: '', steps, fix: null })
const editChange = (files: ChangedFile[], extra: Partial<TreeChange> = {}): TreeChange => ({ files, hasPlan: true, built: [1], allBuilt: false, rereview: [], ...extra })
const editOpts = (extra: Partial<Parameters<typeof treeRows>[1]> = {}) => ({ scope: 's', width: 50, icons: false, isHigh: false, folds: {}, ...extra })
const editText = (r: TreeRow | undefined) => (r?.parts ?? []).map(p => p.text).join('')
const keyLine = (k: { text: string }[][] | undefined) => (k ?? []).map(l => l.map(p => p.text).join(''))

test('the folders above the edited file open while it carries the dot', () => {
  // 16 files, so the clean folder deep/ (inside app/) starts folded, and the user has folded it too.
  const files = [
    ...Array.from({ length: 14 }, (_, i) => editFile(`lib/f${String(i).padStart(2, '0')}.ts`, 'M', 1, [1])),
    editFile('app/deep/a.ts', 'M', 1, [1]),
    editFile('app/b.ts', 'M', 1, [1]),
  ]
  const ch = editChange(files)
  const DEEP = 's:tree:app/deep/'
  const folds = { [DEEP]: false }
  const at = (rows: TreeRow[], key: string) => rows.find(r => r.key === key)
  const index = (rows: TreeRow[], key: string) => rows.filter(r => r.kind !== 'finding').map(r => r.key).indexOf(key)

  const held = treeRows(null, editOpts({ change: ch, folds, edit: { path: 'app/deep/a.ts', isFlash: false } }))
  expect(at(held, DEEP)?.isOpen).toBe(true)
  expect(at(held, DEEP)?.label).toContain('open, held open while editing')
  expect(at(held, 's:tree:app/')?.isOpen).toBe(true)
  expect(at(held, 's:tree:app/deep/a.ts')).toBeDefined()
  expect(editText(at(held, 's:tree:app/deep/a.ts'))).toMatch(/^● M/)
  expect(at(held, 's:tree:app/deep/a.ts')?.label).toMatch(/^app\/deep\/a\.ts, editing, /)
  // The other big-tree folder stays folded: only the edited file's folders are held.
  expect(at(held, 's:tree:lib/')?.isOpen).toBe(false)

  // The dot moves to a file outside deep/: the user's fold applies again, in the same place under the same key.
  const released = treeRows(null, editOpts({ change: ch, folds, edit: { path: 'app/b.ts', isFlash: false } }))
  expect(at(released, DEEP)?.isOpen).toBe(false)
  expect(at(released, DEEP)?.label).not.toContain('held open')
  expect(at(released, 's:tree:app/deep/a.ts')).toBeUndefined()
  expect(index(released, DEEP)).toBe(index(held, DEEP))
  expect(index(held, DEEP)).toBeGreaterThan(-1)

  // A flash: the bar and the bold name, both in the claude colour, winning over a selected step's plain bar.
  const flash = at(treeRows(null, editOpts({ change: ch, folds, selected: 1, edit: { path: 'app/b.ts', isFlash: true } })), 's:tree:app/b.ts')
  expect(editText(flash)).toContain('▎')
  expect(flash?.parts.find(p => p.text === '▎')?.color).toBe('claude')
  expect(flash?.parts.find(p => p.text === 'b.ts')).toMatchObject({ bold: true, color: 'claude' })
  const lit = at(treeRows(null, editOpts({ change: ch, folds, selected: 1, edit: { path: 'app/b.ts', isFlash: false } })), 's:tree:app/b.ts')
  expect(lit?.parts.find(p => p.text === 'b.ts')?.color).toBeUndefined()
  // The word slot: editing in the claude colour, and the row is still 50 columns.
  expect(flash?.parts.find(p => p.text === 'editing')?.color).toBe('claude')
  for (const r of held.filter(r => r.kind !== 'finding')) expect(cols(editText(r))).toBe(50)
})

test('the key line names the editing dot when one shows', () => {
  // A planned file (step 2, not built), a built one, an edited one, and an unplanned one.
  const files = [editFile('a.ts', 'M', null, [2]), editFile('b.ts', 'M', 3, [1]), editFile('c.ts', 'M', 2, [1]), editFile('d.ts', 'M', 1, [])]
  expect(keyLine(treeHeader(null, 50, editChange(files), { path: 'c.ts', isFlash: false })?.key)).toEqual(['key: ✓ built  ○ not yet  ● editing  * unplanned'])
  // The edited row gives ●, not its own mark: with only built files, editing one of two leaves ✓ for the other.
  const built = [editFile('b.ts', 'M', 3, [1]), editFile('c.ts', 'M', 2, [1])]
  expect(keyLine(treeHeader(null, 50, editChange(built), { path: 'c.ts', isFlash: false })?.key)).toEqual(['key: ✓ built  ● editing'])
  expect(keyLine(treeHeader(null, 50, editChange(built.slice(1)), { path: 'c.ts', isFlash: false })?.key)).toEqual(['key: ● editing'])
  // Every row built and the edit on a path the list doesn't hold: the live row's ● still reaches the key.
  expect(keyLine(treeHeader(null, 50, editChange(built), { path: 'app/new.ts', isFlash: false })?.key)).toEqual(['key: ✓ built  ● editing'])
  const header = treeHeader(null, 50, editChange(built), { path: 'app/new.ts', isFlash: false })
  expect(header?.key[0]?.find(p => p.text === '●')?.color).toBe('claude')
  // Without an edit, no ● editing, and the order holds.
  expect(keyLine(treeHeader(null, 50, editChange(files))?.key)).toEqual(['key: ✓ built  ○ not yet  * unplanned'])
  expect(keyLine(treeHeader(null, 50, editChange(files), null)?.key)).toEqual(['key: ✓ built  ○ not yet  * unplanned'])

  // The live row: under its folders, ● with no letter, counts or step, and the words editing unplanned.
  const rows = treeRows(null, editOpts({ change: editChange(built), edit: { path: 'app/new.ts', isFlash: false } }))
  const live = rows.find(r => r.key === 's:tree:app/new.ts')
  expect(rows.map(r => r.key)).toEqual(['s:tree:app/', 's:tree:app/new.ts', 's:tree:b.ts', 's:tree:c.ts'])
  expect(editText(live)).toMatch(/^● {7}new\.ts +editing unplanned {11}$/)
  expect(live?.label).toBe('app/new.ts, editing, unplanned')
  expect(live?.parts.find(p => p.text === 'unplanned')?.dim).toBe(true)
  for (const r of rows) expect(cols(editText(r))).toBe(50)
  // An edited unplanned file in the list shows ● and both words; its label keeps its own.
  const odd = treeRows(null, editOpts({ change: editChange(files), edit: { path: 'd.ts', isFlash: false } })).find(r => r.key === 's:tree:d.ts')
  expect(editText(odd)).toMatch(/^● M {3}d\.ts +editing unplanned +\+1 {3}$/)
  expect(odd?.label).toBe('d.ts, editing, unplanned, modified, 1 line added')
  // With no plan the progress column appears for the dot alone.
  const noPlan = treeRows(null, editOpts({ change: editChange(built.map(f => ({ ...f, steps: [] })), { hasPlan: false }), edit: { path: 'b.ts', isFlash: false } }))
  expect(editText(noPlan.find(r => r.key === 's:tree:b.ts'))).toMatch(/^● M {3}b\.ts +editing +\+3 {3}$/)
  expect(editText(noPlan.find(r => r.key === 's:tree:c.ts'))).toMatch(/^ {2}M {3}c\.ts/)
})

test('in Build the edit shows on a file only while one of its steps is unbuilt or being built', () => {
  const files = [editFile('a.ts', 'M', 1, [1]), editFile('b.ts', 'M', 1, [1, 2]), editFile('u.ts', 'M', 1, [])]
  const ch = editChange(files)
  // Step 1 built, step 2 being built: a.ts's steps are all built and none is being built.
  expect(isEditShown('a.ts', ch, true, 2)).toBe(false)
  expect(isEditShown('a.ts', ch, true, null)).toBe(false)
  expect(isEditShown('a.ts', ch, true, 1)).toBe(true)
  expect(isEditShown('b.ts', ch, true, 2)).toBe(true)
  expect(isEditShown('b.ts', editChange(files, { built: [1, 2] }), true, null)).toBe(false)
  expect(isEditShown('b.ts', editChange(files, { built: [], allBuilt: true }), true, null)).toBe(false)
  // A file no step names, and one the list doesn't hold, always show it; so does review.
  expect(isEditShown('u.ts', ch, true, null)).toBe(true)
  expect(isEditShown('app/new.ts', ch, true, null)).toBe(true)
  expect(isEditShown('a.ts', ch, false, null)).toBe(true)
})

// ---- The file being edited, from tool.call

// A Build at step 1 built: step 2 names app/a.ts, app/b.ts and the notebook, and wt.ts sits in the task's worktree.
const EDIT_PLAN = '# Plan\n\n## Steps\n1. **One** — `x`\n2. **Two** — `app`\n'
const EDIT_FILES = [fileRow('M', '1', '0', 'app/a.ts', '2'), fileRow('M', '1', '0', 'app/b.ts', '2'), fileRow('A', '1', '0', 'nb/x.ipynb', '2'), fileRow('M', '1', '0', 'wt.ts', '2')]
const editTask = (status = 'BUILDING', extra = builtSteps(1)): Record<string, string> =>
  ({ ...inRounds([], { status, extra: `${extra}worktree: /wt/export-csv\n` }), [PLAN]: EDIT_PLAN, [LIST]: filesTsv(EDIT_FILES) })
const BUILDER = { prompt: 'Build step 2', description: 'b1', subagentType: 'quorum:builder', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' as const }, background: false, fork: false }
// The tree rows that carry the dot, by path, and whether a row is lit.
const dotted = async (pane: Drawn) => (await treeButtons(pane)).filter(b => b.text.startsWith('●')).map(b => (b.key ?? '').slice(TREE.length))
const barred = async (pane: Drawn) => (await treeButtons(pane)).filter(b => b.text.includes('▎')).map(b => (b.key ?? '').slice(TREE.length))
const edit = ($: Engine, file_path: string, agentId?: string) =>
  $.tool.call({ tool: 'Edit', file_path, old_string: 'a', new_string: 'b', ...(agentId ? { agentId } : {}) })
const finish = ($: Engine, agentId?: string) =>
  $.turn.complete({ ...(agentId ? { agentId } : {}), turnId: 'x', answer: 'done', reason: 'answer', durationMs: 1, isAborted: false })
// Mounts `at` (the Quorum pane unless given), reads it, and unmounts it. lookFiles reads the Files pane, the task's tree.
async function look<T>($: Engine, read: (pane: Drawn) => Promise<T>, at: typeof ON_TERMINAL | ReturnType<typeof filesOf<typeof ON_TERMINAL>> = ON_TERMINAL): Promise<T> {
  const pane = await $.ui.mount(at)
  const out = await read(pane)
  await pane.unmount()
  return out
}
const lookFiles = <T,>($: Engine, read: (pane: Drawn) => Promise<T>) => look($, read, filesOf(ON_TERMINAL))

test('an Edit, Write, or NotebookEdit in Build or review marks that file, and denied, failed, .tasks, and other-stage calls do not', async ($, on) => {
  const files = editTask()
  const o: { cwd?: string } = {}
  // The Edit tool's answer beneath the dashboard: answered (by the world's tool.call), refused, or an error.
  // Registered before world(), so it sits above the world's own tool.call hook.
  let answer: 'ok' | 'deny' | 'error' = 'ok'
  on('tool.call', { tool: 'Edit' }, (_, e, next) => (answer === 'deny' ? { deny: 'refused' } : answer === 'error' ? { isError: true as const, result: 'boom' } : next(e)))
  world(on, files, '/repo', {}, [], o)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // Nothing marked: a denied call, a failed one, a path under .tasks/, and paths under none of the roots.
  answer = 'deny'
  await edit($, '/repo/app/a.ts')
  answer = 'error'
  await edit($, '/repo/app/a.ts')
  answer = 'ok'
  await edit($, '/repo/.tasks/export-csv/notes.md')
  await edit($, '/elsewhere/x.ts')
  await edit($, '/repo/../etc/x.ts')
  expect(await lookFiles($, dotted)).toEqual([])
  expect(await lookFiles($, async p => p.find({ type: 'Text', text: /editing/ }))).toBeUndefined()

  // An absolute path under the repo, then a Write, a relative path, a NotebookEdit, a ./ path, and the worktree.
  await edit($, '/repo/app/a.ts')
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  expect(await lookFiles($, async p => rowOf(p, `${TREE}app/a.ts`))).toContain('editing')
  expect(await lookFiles($, async p => (await p.find({ type: 'Button', key: `${TREE}app/a.ts` }))?.props.label)).toMatch(/^app\/a\.ts, editing, /)
  await $.tool.call({ tool: 'Write', file_path: '/repo/app/b.ts', content: '' })
  expect(await lookFiles($, dotted)).toEqual(['app/b.ts'])
  await edit($, 'app/a.ts')
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  await $.tool.call({ tool: 'NotebookEdit', notebook_path: '/repo/nb/x.ipynb', new_source: '' })
  expect(await lookFiles($, dotted)).toEqual(['nb/x.ipynb'])
  await edit($, './app/b.ts')
  expect(await lookFiles($, dotted)).toEqual(['app/b.ts'])
  await edit($, '/wt/export-csv/wt.ts')
  expect(await lookFiles($, dotted)).toEqual(['wt.ts'])

  // The cwd isn't the root: a relative path is read against the cwd, so no live a.ts row appears at the top.
  o.cwd = '/repo/app'
  await edit($, 'a.ts')
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  expect(await lookFiles($, async p => p.find({ type: 'Button', key: `${TREE}a.ts` }))).toBeUndefined()
  expect(await lookFiles($, async p => p.find({ type: 'Text', text: /editing unplanned/ }))).toBeUndefined()
  o.cwd = undefined

  // A Write under .tasks/ still refreshes the task.
  files[LIST] = filesTsv([...EDIT_FILES, fileRow('A', '2', '0', 'app/c.ts', '2')])
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/files.tsv', content: '' })
  expect(await lookFiles($, async p => rowOf(p, `${TREE}app/c.ts`))).toMatch(/c\.ts/)

  // In PLANNING an Edit records nothing, even once the task is back in Build.
  await reload($, files, editTask('PLANNING', ''))
  await edit($, '/repo/app/b.ts')
  await reload($, files, editTask())
  expect(await lookFiles($, dotted)).toEqual([])

  // editPath on its own: either slash, `.` and `..` resolved, and nothing outside the roots or under .tasks/.
  expect(editPath('a.ts', '/repo/app', ['/repo'])).toBe('app/a.ts')
  expect(editPath('a.ts', 'C:\\repo\\app', ['C:\\repo'])).toBe('app/a.ts')
  expect(editPath('C:\\repo\\.\\app\\a.ts', 'C:\\repo', ['C:\\repo'])).toBe('app/a.ts')
  expect(editPath('.\\app\\a.ts', 'C:\\repo', ['C:\\repo'])).toBe('app/a.ts')
  expect(editPath('C:\\repo\\..\\other\\x.ts', 'C:\\repo', ['C:\\repo'])).toBeNull()
  expect(editPath('C:\\repo\\app\\..\\.tasks\\s\\plan.md', 'C:\\repo', ['C:\\repo'])).toBeNull()
  expect(editPath('/repo/app/../../etc/x', '/repo', ['/repo'])).toBeNull()
  expect(editPath('/repo', '/repo', ['/repo'])).toBeNull()
})

test('the edited file flashes for 2.5 s then keeps its dot until another file is edited or its agent finishes', async ($, on) => {
  const files = editTask()
  world(on, files, '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const words = async (p: Drawn) => (await p.findAll({ type: 'Text' })).some(t => /\bediting\b/.test(t.text))

  // A builder's edit: the dot, the word, and the lit row.
  await edit($, '/repo/app/a.ts', 'b1')
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  expect(await lookFiles($, words)).toBe(true)
  expect(await lookFiles($, barred)).toEqual(['app/a.ts'])
  expect(await lookFiles($, async p => isLit(p, `${TREE}app/a.ts`))).toBe(true)
  // 2.5 s on: the highlight is gone, the dot and the word stay.
  await clock.advance(2500)
  expect(await lookFiles($, barred)).toEqual([])
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  expect(await lookFiles($, words)).toBe(true)
  // Another agent finishing leaves them; another file edited moves them; the editing agent finishing clears them.
  await finish($, 'b2')
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  await edit($, '/repo/app/b.ts', 'b1')
  expect(await lookFiles($, dotted)).toEqual(['app/b.ts'])
  await finish($, 'b1')
  expect(await lookFiles($, dotted)).toEqual([])
  expect(await lookFiles($, words)).toBe(false)

  // A main-session edit clears on a turn.complete with no agentId.
  await edit($, '/repo/app/a.ts')
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  await finish($)
  expect(await lookFiles($, dotted)).toEqual([])

  // Crossed pairs: a subagent's edit outlives the main session's turn, and a main-session edit outlives a subagent's.
  await edit($, '/repo/app/a.ts', 'b1')
  await finish($)
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  expect(await lookFiles($, words)).toBe(true)
  await edit($, '/repo/app/b.ts')
  await finish($, 'b1')
  expect(await lookFiles($, dotted)).toEqual(['app/b.ts'])
  expect(await lookFiles($, words)).toBe(true)

  // Leaving Build and review clears them, and coming back to review shows no old edit.
  await reload($, files, editTask('CONVERGED'))
  expect(await lookFiles($, dotted)).toEqual([])
  expect(await lookFiles($, words)).toBe(false)
  await reload($, files, { ...inRounds([survivorsMd(nitAt('app/a.ts:1'))], { extra: builtSteps(1) }), [PLAN]: EDIT_PLAN, [LIST]: filesTsv(EDIT_FILES) })
  await pressShow($, 'all') // Review starts on findings, which leaves out b.ts
  expect(await lookFiles($, async p => rowOf(p, `${TREE}app/b.ts`))).toBeDefined()
  expect(await lookFiles($, dotted)).toEqual([])
  expect(await lookFiles($, words)).toBe(false)
})

test('the flash schedules one redraw and leaves no timer running', async ($, on) => {
  const files = editTask()
  world(on, files, '/repo', {}, [], { clock: false })
  // The engine takes one unmatched hook per event, so a counting hook can't sit beside mock.clock's own: mock.clock
  // registers through this `on`, which counts each clock.after (its ms) and clock.every before mock.clock answers it.
  const afters: number[] = []
  let everies = 0
  const register = on as unknown as (event: string, ...rest: unknown[]) => void
  const counting = ((event: string, ...rest: unknown[]) => {
    const answer = rest.pop() as (_: unknown, e: { ms: number }, ...more: unknown[]) => unknown
    register(event, ...rest, (_: unknown, e: { ms: number }, ...more: unknown[]) => {
      if (event === 'clock.after') afters.push(e.ms)
      if (event === 'clock.every') everies++
      return answer(_, e, ...more)
    })
  }) as unknown as typeof on
  const clock = mock.clock(counting)
  let redraws = 0
  on('ui.invalidate', (_, e, next) => { redraws++; return next(e) })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const ticks = everies

  // 1. An edit at 0 ms: one redraw timer, no interval.
  await edit($, '/repo/app/a.ts')
  expect(afters).toEqual([2500])
  expect(everies).toBe(ticks)
  // 2. A second edit at 1000 ms schedules its own.
  await clock.set(1000)
  await edit($, '/repo/app/b.ts')
  expect(afters).toEqual([2500, 2500])
  const before = redraws
  // 3. The first edit's deadline: its timer was cancelled, so nothing redraws and b.ts still flashes.
  await clock.set(2500)
  expect(redraws).toBe(before)
  expect(await lookFiles($, barred)).toEqual(['app/b.ts'])
  // 4. The second's: exactly one redraw, and the flash is over while the dot stays.
  await clock.set(3500)
  expect(redraws).toBe(before + 1)
  expect(await lookFiles($, barred)).toEqual([])
  expect(await lookFiles($, dotted)).toEqual(['app/b.ts'])
  // 5. No timer left.
  const after = redraws
  await clock.advance(10000)
  expect(redraws).toBe(after)
  expect(everies).toBe(ticks)
})

test('in Build a file whose steps are all built and not being built shows its progress mark, not editing', async ($, on) => {
  // app/a.ts is step 1's only; app/b.ts is step 2's.
  const plan = '# Plan\n\n## Steps\n1. **One** — `a`\n2. **Two** — `b`\n'
  const rows = [fileRow('M', '1', '0', 'app/a.ts', '1'), fileRow('M', '1', '0', 'app/b.ts', '2')]
  const at = (extra: string): Record<string, string> => ({ ...inRounds([], { status: 'BUILDING', extra }), [PLAN]: plan, [LIST]: filesTsv(rows) })
  const files: Record<string, string> = at('')
  world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await $.agent.spawn({ tool_use_id: 'b1', ...BUILDER })

  // Step 1 is being built: its file shows the dot.
  await edit($, '/repo/app/a.ts', 'b1')
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  // Step 1 built, step 2 being built: a.ts shows ✓, no dot and no editing.
  files['.tasks/export-csv/state.md'] = at(builtSteps(1))['.tasks/export-csv/state.md'] ?? ''
  await $.tool.call({ tool: 'Bash', command: 'quorum-state --task export-csv push built_steps 1' })
  const row = await lookFiles($, async p => rowOf(p, `${TREE}app/a.ts`))
  expect(row).toMatch(/^✓ M/)
  expect(row).not.toContain('editing')
  expect(await lookFiles($, dotted)).toEqual([])
  // A file of step 2, the one being built, keeps the dot.
  await edit($, '/repo/app/b.ts', 'b1')
  expect(await lookFiles($, dotted)).toEqual(['app/b.ts'])
  expect(await lookFiles($, async p => rowOf(p, `${TREE}app/b.ts`))).toContain('editing')
})

test('in review an edited planned file shows the dot and editing even though its steps are built', async ($, on) => {
  // An unsliced plan with a passing build proof: every step is built.
  const counted = STEPS_FILES.map(r => r.replace('\t-\t-\t', '\t1\t0\t'))
  world(on, { ...inRounds([survivorsMd(nitAt('app/report.py:1'))]), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(counted), '.tasks/export-csv/proof-build.md': PROOF })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressShow($, 'all') // Review starts on findings; these checks read the whole tree
  expect(await lookFiles($, async p => rowOf(p, `${TREE}README.md`))).toMatch(/^✓/)
  await edit($, '/repo/README.md')
  expect(await lookFiles($, dotted)).toEqual(['README.md'])
  expect(await lookFiles($, async p => rowOf(p, `${TREE}README.md`))).toContain('editing')
  expect(await lookFiles($, async p => (await p.find({ type: 'Button', key: `${TREE}README.md` }))?.props.label)).toMatch(/^README\.md, editing, /)
})

test('an edited file missing from the list shows as a live unplanned row until the next record', async ($, on) => {
  const files: Record<string, string> = { ...inRounds([], { status: 'BUILDING', extra: builtSteps(1, 2, 3) }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(STEPS_FILES) }
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const before = JSON.stringify(files)
  const written = seen.writes.length
  await edit($, '/repo/app/new.ts')
  // Under app/, ● with no letter, the name, and editing unplanned, with no counts or step.
  const live = await lookFiles($, async p => rowOf(p, `${TREE}app/new.ts`))
  // The fixed clock keeps the flash on, so the lead's last column may hold its bar.
  expect(live).toMatch(/^● {6}[ ▎]new\.ts +editing unplanned *$/)
  expect(await lookFiles($, treeKeys)).toContain(`${TREE}app/new.ts`)
  // The edit wrote nothing: no fs.write reached the engine, and no file changed.
  expect(seen.writes.slice(written)).toEqual([])
  expect(JSON.stringify(files)).toBe(before)
  // The next record replaces it with the recorded row: its letter and counts.
  files[LIST] = filesTsv([...STEPS_FILES, fileRow('A', '7', '0', 'app/new.ts', '-')])
  await $.tool.call({ tool: 'Bash', command: 'quorum-files record' })
  const recorded = await lookFiles($, async p => rowOf(p, `${TREE}app/new.ts`))
  expect(recorded).toMatch(/^● A +[ ▎]new\.ts +editing unplanned +\+7/)
})

test('the current edit and step selection are not stored', async ($, on) => {
  const files = editTask()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await edit($, '/repo/app/a.ts')
  let pane = await $.ui.mount(ON_TERMINAL)
  await pane.press({ key: `${STEP}2` })
  expect(await stepLabel(pane, 2)).toContain('selected')
  await pane.unmount()
  expect(await lookFiles($, dotted)).toEqual(['app/a.ts'])
  expect((await lookFiles($, barred)).length).toBeGreaterThan(0)

  // A new session on the same stored atoms: no dot, no highlight, no selection.
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(await lookFiles($, dotted)).toEqual([])
  expect(await lookFiles($, barred)).toEqual([])
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await stepLabel(pane, 2)).not.toContain('selected')
  expect(await stepLabel(pane, 2)).toMatch(/^step 2, /)
  await pane.unmount()
})

test('a Write or Edit under .tasks given with backslashes refreshes the task', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files)
  await $.session.start({ cwd: 'C:\\repo', surface: 'terminal', isInteractive: true })
  files['.tasks/export-csv/proof-build.md'] = PROOF
  await $.tool.call({ tool: 'Write', file_path: 'C:\\repo\\.tasks\\export-csv\\proof-build.md', content: PROOF })
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^2 of 3 met$/ })).toBeDefined()
  await pane.unmount()

  // Round 2's vote lands as an Edit of its survivors file.
  expect(await look($, async p => p.find({ type: 'Text', text: /^✗ Verifier vote\s+kept ✗1 n1/ }))).toBeUndefined()
  files['.tasks/export-csv/review/round-2/survivors.md'] = SURVIVORS
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\repo\\.tasks\\export-csv\\review\\round-2\\survivors.md', old_string: 'a', new_string: 'b' })
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^✗ Verifier vote\s+kept ✗1 n1/ })).toBeDefined()
  await pane.unmount()
})

test('a value stored by the previous shape is dropped, not misread', async ($, on) => {
  // Each state.get for one key answers what the engine holds, but as the previous shape's code stored it: wrapped
  // under its old tag. Every read sees that, the band's included, and a write still lands at the engine's version.
  const old: { task: unknown; reviews: unknown } = { task: undefined, reviews: undefined }
  const latest: { task: unknown; reviews: unknown } = { task: undefined, reviews: undefined }
  type Read = { value: { value: unknown; version: number } }
  const stand = (key: 'task' | 'reviews', tag: string) => async (_: unknown, e: unknown, next: (e: unknown) => Promise<Read>) => {
    const r = await next(e)
    const stored = r.value.value as { value?: unknown } | undefined
    if (stored?.value !== undefined && stored.value !== null && !(Array.isArray(stored.value) && stored.value.length === 0)) latest[key] = stored.value
    return old[key] === undefined ? r : { value: { value: { shape: tag, value: old[key] }, version: r.value.version } }
  }
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.get', { plugin: 'quorum', key: 'task' }, stand('task', 'task-18'))
  register('state.get', { plugin: 'quorum', key: 'reviews' }, stand('reviews', 'reviews-2'))
  const reviewing = {
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.tasks/review-pr-12/state.md': reviewState('REVIEWING'),
    '.tasks/review-pr-12/run-1/logic.md': SURVIVORS,
  }
  const files: Record<string, string> = { ...repo('IN_REVIEW') }
  world(on, files)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const band = async () => {
    const b = await $.ui.mount({ ...BAND, surface: 'terminal' })
    const drawn = { engine: await b.find({ type: 'Text', text: /^engine$/ }), task: await b.find({ type: 'Text', text: /^ Review · paused $/ }), review: await b.find({ type: 'Text', text: /^ REVIEWING $/ }) }
    await b.unmount()
    return drawn
  }
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // A real IN_REVIEW snapshot and a running review of this session's, as the dashboard keeps them.
  expect((await band()).task).toBeDefined()
  const snapshot = latest.task
  await reload($, files, reviewing)
  expect((await band()).review).toBeDefined()
  const running = latest.reviews
  expect(snapshot).toBeDefined()
  expect(running).toBeDefined()

  // (a) A task stored under task-18, with no task on disk: declined, so the band is the engine's.
  await reload($, files, { '.git/HEAD': 'ref: refs/heads/main\n' })
  old.task = snapshot
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/state.md', content: '' })
  let drawn = await band()
  expect(drawn.task).toBeUndefined()
  expect(drawn.engine).toBeDefined()

  // (b) A running review stored under reviews-2: declined too.
  old.task = undefined
  old.reviews = running
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/state.md', content: '' })
  drawn = await band()
  expect(drawn.review).toBeUndefined()
  expect(drawn.engine).toBeDefined()
})

// ---- The blind test at the PR handoff

const BLIND_FOLD = 'export-csv:blind'
const REACHED = 'Goal: export customers\nResult: REACHED\n\nFriction:\n- FRICTION: ran export --help — no example\n'
const NOTHING_CAUSED = 'Triage: export-csv, 1 friction item\n\nRELATED:\n- "no example" — help text predates this change\n'
const AT_80 = { ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: 80 } }
// The pane docked in a 120-column terminal: the dock is capped at 45% of the width, about 53 columns inside.
const DOCKED_120 = { ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: 53 } }
// A task at the PR handoff (AWAITING-HUMAN unless `status` says), its plan's steps built, whose last blind run is
// `runs` (2 unless given), with run R's blind-R.md and triage-R.md as given (a clean run's when not given, left out
// when null), and a11y-R.md and security-R.md only when given.
type Handoff = { status?: string; risk?: string; runs?: number; extra?: string; blind?: string | null; triage?: string | null; a11y?: string; security?: string }
function atHandoff(o: Handoff = {}): Record<string, string> {
  const run = o.runs ?? 2
  const changed = [fileRow('M', '5', '1', 'app/report.py', '1'), fileRow('A', '9', '0', 'app/util.py', '2'), fileRow('M', '2', '0', 'README.md', '2,3')]
  const files: Record<string, string> = {
    ...inRounds([survivorsMd(nitAt('app/report.py:1'))], { status: o.status ?? 'AWAITING-HUMAN', risk: o.risk, extra: `${builtSteps(1, 2, 3)}${o.extra ?? ''}` }),
    [PLAN]: STEPS_PLAN,
    [LIST]: filesTsv(changed),
  }
  files['.tasks/export-csv/state.md'] = (files['.tasks/export-csv/state.md'] ?? '').replace('blind_runs: 0', `blind_runs: ${run}`)
  const at = (name: string) => `.tasks/export-csv/blind/${name}-${run}.md`
  if (o.blind !== null) files[at('blind')] = o.blind ?? REACHED
  if (o.triage !== null) files[at('triage')] = o.triage ?? NOTHING_CAUSED
  if (o.a11y !== undefined) files[at('a11y')] = o.a11y
  if (o.security !== undefined) files[at('security')] = o.security
  return files
}
const ONE_IMPORTANT = survivorsMd(impAt('app/report.py:3', 'Low contrast'))
const blindButton = async (pane: Drawn) => pane.find({ type: 'Button', key: BLIND_FOLD })
const blindLabel = async (pane: Drawn) => (await blindButton(pane))?.props?.label
// Swaps the project's files for `next` and mounts at `at`: the Blind test row's text, the Buttons' keys in order, every
// Text, and the colour of a part of the row.
async function lookBlind($: Engine, files: Record<string, string>, next: Record<string, string>, at: typeof ON_TERMINAL | typeof AT_80 | typeof DOCKED_120 | typeof AT_100 = AT_80) {
  await reload($, files, next)
  const pane = await $.ui.mount(at)
  const row = (await blindButton(pane))?.text
  const buttons = (await pane.findAll({ type: 'Button' })).map(b => b.key ?? '')
  const all = await texts(pane)
  const color = async (text: string) => (await partOf(pane, BLIND_FOLD, text))?.props?.color
  return { pane, row, buttons, all, color }
}

test('at the handoff the Now card shows the last blind run as one row that opens', async ($, on) => {
  const files: Record<string, string> = atHandoff()
  // Every write of the open folds, as the dashboard stores it, passed on to the engine.
  const sets: unknown[] = []
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', { plugin: 'quorum', key: 'sections' }, async (_: unknown, e: { value: unknown }, next: (e: unknown) => Promise<unknown>) => {
    sets.push(e.value)
    return next(e)
  })
  world(on, files)
  on('process.run', () => { throw new Error('gh: command not found') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const CLEAN = 'run 2 · reached · 0 blockers · 0 caused'

  // Clean, with no PR known: folded, in success, after the "Every stage is done" line and before the steps fold.
  let v = await lookBlind($, files, atHandoff())
  expect(v.row).toBe(`▸ Blind test  ${CLEAN}`)
  expect(await v.color(CLEAN)).toBe('success')
  const done = v.all.indexOf('Every stage is done.')
  expect(done).toBeGreaterThan(-1)
  expect(v.all[done + 1]).toBe(v.row)
  expect(v.buttons[v.buttons.indexOf(BLIND_FOLD) + 1]).toBe(STEPS_FOLD)
  expect(v.all.findIndex(x => /^. Blind user/.test(x))).toBe(-1)
  await v.pane.unmount()
  // At 50 columns the row fits the card and keeps its start.
  v = await lookBlind($, files, atHandoff(), ON_TERMINAL)
  const clean50 = v.row ?? ''
  expect(cols(clean50)).toBeLessThanOrEqual(46)
  expect(clean50.startsWith('▸ Blind test  run 2 ·')).toBe(true)
  await v.pane.unmount()
  // With a PR known the done line goes, and the row sits directly under the Now title.
  v = await lookBlind($, files, atHandoff({ extra: 'pr: https://github.com/o/r/pull/42\n' }))
  expect(v.all.indexOf('Every stage is done.')).toBe(-1)
  const title = v.all.findIndex(x => x.startsWith('Now · '))
  expect(v.all.slice(title + 1, v.all.indexOf(v.row ?? ''))).toEqual(['Now · ', 'Waiting for you'])
  expect(v.buttons[v.buttons.indexOf(BLIND_FOLD) + 1]).toBe(STEPS_FOLD)
  await v.pane.unmount()

  // A run that isn't clean is in warning and open by itself, its problem parts first, and at 50 columns still
  // differs from a clean run's row without colour.
  const warnings: { o: Handoff; text: string; opened: RegExp[]; absent: RegExp[] }[] = [
    { o: { a11y: ONE_IMPORTANT, security: ONE_IMPORTANT }, text: 'run 2 · security 1 · a11y 1 · reached · 0 blockers · 0 caused', opened: [/^✗ Accessibility\s+1 IMPORTANT$/, /^✗ Security\s+1 IMPORTANT$/], absent: [] },
    { o: { security: ONE_IMPORTANT }, text: 'run 2 · security 1 · reached · 0 blockers · 0 caused', opened: [/^✗ Security\s+1 IMPORTANT$/], absent: [/^. Accessibility/] },
    { o: { a11y: ONE_IMPORTANT }, text: 'run 2 · a11y 1 · reached · 0 blockers · 0 caused', opened: [/^✗ Accessibility\s+1 IMPORTANT$/], absent: [/^. Security/] },
    { o: { triage: TRIAGE }, text: 'run 2 · 1 caused · reached · 0 blockers', opened: [/^✗ Friction triage\s+1 item caused by this change$/], absent: [/^. Accessibility/, /^. Security/] },
    { o: { blind: BLIND }, text: 'run 2 · 1 blocker · not reached · 0 caused', opened: [/^✗ Blind user\s+did not reach the goal · 1 blocker · 2 friction$/], absent: [] },
    { o: { triage: null }, text: 'run 2 · triage: no report · reached · 0 blockers', opened: [/^○ Friction triage\s+no report$/, /^✓ Blind user\s+reached the goal · 0 blockers · 1 friction$/], absent: [] },
    { o: { blind: null }, text: 'run 2 · no report · 0 blockers · 0 caused', opened: [/^○ Blind user\s+no report$/, /^✓ Friction triage\s+nothing caused by this change$/], absent: [] },
  ]
  for (const w of warnings) {
    v = await lookBlind($, files, atHandoff(w.o))
    expect(v.row).toBe(`▾ Blind test  ${w.text}`)
    expect(await v.color(w.text)).toBe('warning')
    for (const re of w.opened) expect(v.all.some(x => re.test(x))).toBe(true)
    for (const re of w.absent) expect(v.all.some(x => re.test(x))).toBe(false)
    await v.pane.unmount()
    v = await lookBlind($, files, atHandoff(w.o), ON_TERMINAL)
    const drawn = v.row ?? ''
    expect(cols(drawn)).toBeLessThanOrEqual(46)
    expect(drawn.startsWith('▾ Blind test  run 2 ·')).toBe(true)
    expect(drawn.slice(2)).not.toBe(clean50.slice(2))
    if (w.o.security) expect(drawn).toContain('security 1')
    await v.pane.unmount()
  }

  // No row for a LOW task, with no blind run, or in the blind-test stage itself.
  for (const o of [{ risk: 'LOW' }, { runs: 0 }, { status: 'BLIND-TEST' }]) {
    v = await lookBlind($, files, atHandoff(o))
    expect(v.row).toBeUndefined()
    await v.pane.unmount()
  }

  // A press opens a clean run: its blind user and triage rows, and an accessibility row since a11y-2.md exists,
  // with no security row since security-2.md doesn't. The open state is stored under export-csv:blind.
  v = await lookBlind($, files, atHandoff({ a11y: NOTHING_KEPT }))
  expect(v.row).toBe(`▸ Blind test  ${CLEAN}`)
  await v.pane.press({ key: BLIND_FOLD })
  expect((await blindButton(v.pane))?.text).toBe(`▾ Blind test  ${CLEAN}`)
  const opened = await texts(v.pane)
  expect(opened.some(x => /^✓ Blind user\s+reached the goal · 0 blockers · 1 friction$/.test(x))).toBe(true)
  expect(opened.some(x => /^✓ Friction triage\s+nothing caused by this change$/.test(x))).toBe(true)
  expect(opened.some(x => /^✓ Accessibility\s+clean$/.test(x))).toBe(true)
  expect(opened.some(x => /^. Security/.test(x))).toBe(false)
  await v.pane.unmount()
  const last = sets[sets.length - 1] as { value?: Record<string, boolean> } | undefined
  expect(last?.value?.[BLIND_FOLD]).toBe(true)
  // Per task: another task's clean run is folded, and back on this one it is still open.
  const other = JSON.parse(JSON.stringify(atHandoff()).split('export-csv').join('export-pdf')) as Record<string, string>
  v = await lookBlind($, files, other)
  expect((await v.pane.find({ type: 'Button', key: 'export-pdf:blind' }))?.text).toBe(`▸ Blind test  ${CLEAN}`)
  await v.pane.unmount()
  v = await lookBlind($, files, atHandoff())
  expect(v.row).toBe(`▾ Blind test  ${CLEAN}`)
  await v.pane.unmount()
})

test('the blind test row is a Button labelled in words', async ($, on) => {
  const files: Record<string, string> = atHandoff()
  world(on, files)
  on('process.run', () => { throw new Error('gh: command not found') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(ON_TERMINAL)
  expect((await blindButton(pane))?.type).toBe('Button')
  expect(await blindLabel(pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, 0 caused, folded')
  await pane.press({ key: BLIND_FOLD })
  expect(await blindLabel(pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, 0 caused, open')
  await pane.unmount()

  // The label keeps its usual order, the reports' counts last; the row opens by itself.
  await reload($, files, atHandoff({ a11y: ONE_IMPORTANT, security: ONE_IMPORTANT }))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await blindLabel(pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, 0 caused, 1 accessibility IMPORTANT, 1 security IMPORTANT, open')
  await pane.unmount()
  await reload($, files, atHandoff({ triage: null }))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await blindLabel(pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, triage: no report, open')
  await pane.unmount()
  await reload($, files, atHandoff({ blind: BLIND, triage: TRIAGE }))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await blindLabel(pane)).toBe('Blind test, run 2, did not reach the goal, 1 blocker, 1 caused, open')
  await pane.unmount()
  await reload($, files, atHandoff({ blind: null }))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await blindLabel(pane)).toBe('Blind test, run 2, no report, 0 blockers, 0 caused, open')
  // A press toggles it.
  await pane.press({ key: BLIND_FOLD })
  expect(await blindLabel(pane)).toBe('Blind test, run 2, no report, 0 blockers, 0 caused, folded')
  expect((await blindButton(pane))?.text.startsWith('▸ Blind test  ')).toBe(true)
  await pane.unmount()
})

test('the Blind test row adds a low count that never makes the run unclean', async ($, on) => {
  const files: Record<string, string> = atHandoff()
  world(on, files)
  on('process.run', () => { throw new Error('gh: command not found') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const LOW = 'run 2 · reached · 0 blockers · 0 caused · 2 low'
  const CAUSED_LOW = 'run 2 · 1 caused · reached · 0 blockers · 2 low'

  // Only CAUSED-LOW items: clean, so folded and in success, the low count last.
  let v = await lookBlind($, files, atHandoff({ triage: LOW_ONLY }))
  expect(v.row).toBe(`▸ Blind test  ${LOW}`)
  expect(await v.color(LOW)).toBe('success')
  expect(await blindLabel(v.pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, 0 caused, 2 low, folded')
  await v.pane.unmount()

  // A CAUSED item too: in warning and open by itself, the caused part first and the low count still last.
  v = await lookBlind($, files, atHandoff({ triage: TRIAGE_LOW }))
  expect(v.row).toBe(`▾ Blind test  ${CAUSED_LOW}`)
  expect(await v.color(CAUSED_LOW)).toBe('warning')
  expect(await blindLabel(v.pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, 1 caused, 2 low, open')
  await v.pane.unmount()
  // Opened at 100 columns, the triage line holds the low count beside the caused words (it fits at 80 too, checked
  // below): its mark comes from the caused item alone.
  v = await lookBlind($, files, atHandoff({ triage: TRIAGE_LOW }), AT_100)
  expect(v.all.some(x => /^✗ Friction triage\s+1 item caused by this change · 2 low, not blocking$/.test(x))).toBe(true)
  await v.pane.unmount()

  // The low words come right after the caused words, before the reports' counts.
  v = await lookBlind($, files, atHandoff({ triage: LOW_ONLY, a11y: ONE_IMPORTANT, security: ONE_IMPORTANT }))
  expect(await blindLabel(v.pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, 0 caused, 2 low, 1 accessibility IMPORTANT, 1 security IMPORTANT, open')
  await v.pane.unmount()

  // At 50 columns each row fits the card and keeps its start, and the caused part survives the cut.
  v = await lookBlind($, files, atHandoff({ triage: LOW_ONLY }), ON_TERMINAL)
  expect(cols(v.row ?? '')).toBeLessThanOrEqual(46)
  expect((v.row ?? '').startsWith('▸ Blind test  run 2 ·')).toBe(true)
  await v.pane.unmount()
  v = await lookBlind($, files, atHandoff({ triage: TRIAGE_LOW }), ON_TERMINAL)
  expect(cols(v.row ?? '')).toBeLessThanOrEqual(46)
  expect((v.row ?? '').startsWith('▾ Blind test  run 2 ·')).toBe(true)
  expect(v.row).toContain('1 caused')
  await v.pane.unmount()

  // With no CAUSED-LOW items, or no triage report, the row and its label are as before.
  v = await lookBlind($, files, atHandoff())
  expect(v.row).toBe('▸ Blind test  run 2 · reached · 0 blockers · 0 caused')
  expect(await blindLabel(v.pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, 0 caused, folded')
  await v.pane.unmount()
  v = await lookBlind($, files, atHandoff({ triage: null }))
  expect(v.row).toBe('▾ Blind test  run 2 · triage: no report · reached · 0 blockers')
  expect(await blindLabel(v.pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, triage: no report, open')
  await v.pane.unmount()

  // At the widths the pane reaches, the low note is never cut away: it goes on its own dim line, whole, when it
  // doesn't fit beside its row's text. An opened row's lines get the card's width less the 2-column margin.
  const NOTE = '  2 low, not blocking'
  const triageLine = (all: string[]) => all.find(x => /^. Friction triage/.test(x)) ?? ''
  const noteLine = async (pane: Drawn) => (await pane.findAll({ type: 'Text' })).filter(x => x.text === NOTE)
  // The index of the row after line in a findAll list, where a Text comes before the Texts nested in it: past the
  // pieces right after line that join to it, so the note is checked to be the very next row.
  const rowAfter = (all: string[], line: string) => {
    let i = all.indexOf(line) + 1
    for (let joined = ''; i < all.length && joined !== line && line.startsWith(joined + all[i]); i++) joined += all[i]
    return i
  }
  // At 80 columns the caused run's triage line fits the note beside it.
  v = await lookBlind($, files, atHandoff({ triage: TRIAGE_LOW }), AT_80)
  expect(triageLine(v.all)).toMatch(/^✗ Friction triage\s+1 item caused by this change · 2 low, not blocking$/)
  expect(cols(triageLine(v.all))).toBeLessThanOrEqual(80 - 6)
  expect(await noteLine(v.pane)).toHaveLength(0)
  await v.pane.unmount()
  // Docked at 120 columns, the folded row ends where the caused words are cut, and the note goes under the open
  // triage line, once, with no colour of its own.
  v = await lookBlind($, files, atHandoff({ triage: TRIAGE_LOW }), DOCKED_120)
  expect(cols(v.row ?? '')).toBeLessThanOrEqual(53 - 4)
  expect(v.row).not.toContain('low')
  expect(triageLine(v.all)).toMatch(/^✗ Friction triage\s+1 item caused by this change$/)
  let notes = await noteLine(v.pane)
  expect(notes).toHaveLength(1)
  expect(v.all.indexOf(NOTE)).toBe(rowAfter(v.all, triageLine(v.all)))
  expect(notes[0]?.props.color).toBeUndefined()
  expect(notes[0]?.props.dimColor).toBe(true)
  await v.pane.unmount()

  // Last, since a press stores the fold's state for the task: the clean low-only run opened, at 100 columns, shows a
  // ticked triage line with the low count; at 80 columns and docked the note goes under it; a press folds it again,
  // and folded and docked the note goes under the row.
  v = await lookBlind($, files, atHandoff({ triage: LOW_ONLY }), AT_100)
  await v.pane.press({ key: BLIND_FOLD })
  expect((await blindButton(v.pane))?.text).toBe(`▾ Blind test  ${LOW}`)
  expect((await texts(v.pane)).some(x => /^✓ Friction triage\s+nothing caused by this change · 2 low, not blocking$/.test(x))).toBe(true)
  await v.pane.unmount()
  for (const [at, width] of [[AT_80, 80], [DOCKED_120, 53]] as const) {
    v = await lookBlind($, files, atHandoff({ triage: LOW_ONLY }), at)
    expect(v.row?.startsWith('▾ Blind test  run 2 ·')).toBe(true)
    expect(triageLine(v.all)).toMatch(/^✓ Friction triage\s+nothing caused by this change$/)
    notes = await noteLine(v.pane)
    expect(notes).toHaveLength(1)
    expect(cols(NOTE)).toBeLessThanOrEqual(width - 6)
    expect(v.all.indexOf(NOTE)).toBe(rowAfter(v.all, triageLine(v.all)))
    if (at === DOCKED_120) {
      await v.pane.press({ key: BLIND_FOLD })
      const row = (await blindButton(v.pane))?.text ?? ''
      expect(row.startsWith('▸ Blind test  run 2 ·')).toBe(true)
      expect(cols(row)).toBeLessThanOrEqual(width - 4)
      expect(row).not.toContain('low')
      const all = await texts(v.pane)
      notes = await noteLine(v.pane)
      expect(notes).toHaveLength(1)
      expect(all.indexOf(NOTE)).toBe(rowAfter(all, row))
      expect(all.findIndex(x => /^. Friction triage/.test(x))).toBe(-1)
      expect(notes[0]?.props.color).toBeUndefined()
      expect(notes[0]?.props.dimColor).toBe(true)
      expect(await blindLabel(v.pane)).toBe('Blind test, run 2, reached the goal, 0 blockers, 0 caused, 2 low, folded')
    }
    await v.pane.unmount()
  }
  // At 80 columns, folded, the whole text fits, so nothing goes under the row.
  v = await lookBlind($, files, atHandoff({ triage: LOW_ONLY }), AT_80)
  expect(v.row).toBe(`▸ Blind test  ${LOW}`)
  expect(await noteLine(v.pane)).toHaveLength(0)
  await v.pane.unmount()
  // At 60 columns the row's room (42) holds the text without the count (39 columns) but not the whole text (47):
  // the row shows that text whole, and the count goes on its own line under it.
  const HEAD = 'run 2 · reached · 0 blockers · 0 caused'
  expect([cols(HEAD), cols(LOW)]).toEqual([39, 47])
  v = await lookBlind($, files, atHandoff({ triage: LOW_ONLY }), { ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: 60 } })
  expect(v.row).toBe(`▸ Blind test  ${HEAD}`)
  notes = await noteLine(v.pane)
  expect(notes).toHaveLength(1)
  expect(v.all.indexOf(NOTE)).toBe(rowAfter(v.all, v.row ?? ''))
  await v.pane.unmount()

  // The Blind test stage, HALTED after the run: docked at 120 columns, and at 60 where the room after the label (32)
  // holds the detail (29 columns) but not the detail with the count (51), its triage line leaves the count out and
  // the count goes on its own dim line after it; at 100 columns it stays beside the detail.
  expect([cols('nothing caused by this change'), cols('nothing caused by this change · 2 low, not blocking')]).toEqual([29, 51])
  for (const at of [DOCKED_120, { ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: 60 } }]) {
    v = await lookBlind($, files, atHandoff({ status: 'HALTED', triage: LOW_ONLY }), at)
    expect(v.row).toBeUndefined()
    expect(triageLine(v.all)).toMatch(/^✓ Friction triage\s+nothing caused by this change$/)
    notes = await noteLine(v.pane)
    expect(notes).toHaveLength(1)
    expect(v.all.indexOf(NOTE)).toBe(rowAfter(v.all, triageLine(v.all)))
    expect(notes[0]?.props.dimColor).toBe(true)
    await v.pane.unmount()
  }
  v = await lookBlind($, files, atHandoff({ status: 'HALTED', triage: LOW_ONLY }), AT_100)
  expect(triageLine(v.all)).toMatch(/^✓ Friction triage\s+nothing caused by this change · 2 low, not blocking$/)
  expect(await noteLine(v.pane)).toHaveLength(0)
  await v.pane.unmount()
})

test('the demo handoff shows the blind run row, the stamped checks and the fixed security finding', async ($, on) => {
  // The demo's --stage done files, their placeholders filled in: one commit, DEMO_HEAD, stands for every SHA.
  const DEMO_HEAD = '0123456789abcdef0123456789abcdef01234567'
  const restore = (text: string) => text.split('<time>').join('2000000000').split('<sha>').join(DEMO_HEAD).split('<short>').join(DEMO_HEAD.slice(0, 7))
  const files: Record<string, string> = {
    '.git/HEAD': 'ref: refs/heads/feat/csv-export\n',
    '.git/refs/heads/feat/csv-export': `${DEMO_HEAD}\n`,
    '.tasks/csv-export/plan.md': DEMO_PLAN,
  }
  for (const [name, text] of Object.entries(DEMO_DONE)) files[`.tasks/csv-export/${name}`] = restore(text)
  expect(parseFileList(files['.tasks/csv-export/files.tsv'] ?? '')).not.toBeNull()
  world(on, files)
  on('process.run', () => { throw new Error('gh: command not found') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(AT_80)

  // With the PR recorded, the clean blind run's row sits directly under the Now title, folded.
  const row = (await pane.find({ type: 'Button', key: 'csv-export:blind' }))?.text
  expect(row).toBe('▸ Blind test  run 1 · reached · 0 blockers · 0 caused')
  const all = await texts(pane)
  const title = all.findIndex(x => x.startsWith('Now · '))
  expect(title).toBeGreaterThan(-1)
  expect(all.slice(title + 1, all.indexOf(row ?? ''))).toEqual(['Now · ', 'Waiting for you'])
  // The final proof ran at HEAD, and says so.
  expect(await pane.find({ type: 'Text', text: `6/6 pass @ ${DEMO_HEAD.slice(0, 7)}` })).toBeDefined()
  await pane.unmount()

  // Round 1's security finding, fixed by round 2, in the opened Files tree with its word muted.
  const tree = await $.ui.mount(filesOf(AT_80))
  await tree.press({ key: 'csv-export:files' })
  const report = 'csv-export:tree:app/report.py'
  const fixed = `${report}:44#0`
  if (await tree.find({ type: 'Button', key: report }) === undefined) await tree.press({ key: 'csv-export:tree:app/' })
  if (await tree.find({ type: 'Button', key: fixed }) === undefined) await tree.press({ key: report })
  expect(await rowOf(tree, fixed)).toMatch(/✓ :44 security round 1 → fixed by round 2/)
  expect(await labelAt(tree, fixed)).toContain('CSV formula injection, security: injection')
  expect((await partsAt(tree, fixed)).find(p => p.text === 'security ')?.props.dimColor).toBe(true)
  await tree.unmount()
})

// Every drawn element, in findAll order: each Text with its look, each Button with its key and label, and each keyed
// Box. Text keys aren't included, because the engine doesn't report them, and neither is a prop the element leaves
// unset, as the no-map baseline recorded them.
type DrawnRow = { type: string; text: string; key?: string; label?: unknown; color?: unknown; bold?: unknown; italic?: unknown; dimColor?: unknown; backgroundColor?: unknown }
async function drawnRows(d: Drawn): Promise<DrawnRow[]> {
  const set = (row: DrawnRow) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as DrawnRow
  return (await d.findAll({})).flatMap((e): DrawnRow[] => {
    if (e.type === 'Text') return [{ type: e.type, text: e.text, color: e.props.color, bold: e.props.bold, italic: e.props.italic, dimColor: e.props.dimColor, backgroundColor: e.props.backgroundColor }]
    if (e.type === 'Button') return [{ type: e.type, key: e.key, text: e.text, label: e.props.label }]
    if (e.type === 'Box' && e.key !== undefined) return [{ type: e.type, key: e.key, text: e.text }]
    return []
  }).map(set)
}

test('a task with no map and a session with no map session draw as they did', async ($, on) => {
  // One world per test, so the files change in place: the IN_REVIEW task first, then a repo with no .tasks/, each
  // read by a fresh session start.
  const files: Record<string, string> = repo('IN_REVIEW')
  world(on, files)
  on('process.run', () => { throw new Error('gh: command not found') })
  // With no task the band leaves the row to the engine, which draws this. Claude Code 2.1.328 hands quorum's row on
  // to a hook matched to quorum, and asks this test for a band of its own (as plugin `test`), left empty so nothing is
  // drawn beside quorum's; 2.1.311 hands it to the unmatched hook, with no plugin.
  const engine: Parameters<typeof on<'ui.render'>>[1] = ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  }
  on('ui.render', { plugin: 'quorum' }, engine)
  on('ui.render', ($, e, next) => (e.plugin === undefined ? engine($, e, next) : next(e)))
  const start = async () => {
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await settle()
  }
  const draw = async (at: typeof ON_TERMINAL | typeof INLINE | typeof ON_BAND) => {
    const d = await $.ui.mount(at)
    const rows = await drawnRows(d)
    await d.unmount()
    return rows
  }
  const INLINE = { ...ON_TERMINAL, props: { ...PANE.props, placement: 'inline' } } as const
  const ON_BAND = { ...BAND, surface: 'terminal' } as const
  await start()
  const reviewPane = await draw(ON_TERMINAL)
  const reviewInline = await draw(INLINE)
  const reviewBand = await draw(ON_BAND)
  for (const k of Object.keys(files)) delete files[k]
  files['.git/HEAD'] = 'ref: refs/heads/main\n'
  await start()
  const emptyPane = await draw(ON_TERMINAL)
  const emptyBand = await draw(ON_BAND)
  const rows = { reviewPane, reviewInline, reviewBand, emptyPane, emptyBand }
  expect(rows).toEqual(NO_MAP_BASELINE)
})

// ---- The Files pane

// The Files pane as the terminal mounts it, at `columns` body columns.
const filesAt = (columns = 50) => ({ ...PANE, requestId: 'quorum-files', props: { ...PANE.props, title: 'Files', bodyColumns: columns }, surface: 'terminal' }) as const
// What the Files pane draws under its keys line, in order: the keys line's `tab-keys` Boxes and the Text in each are
// left out ("every tab names the keys to reach a tab and to close one" checks them).
async function filesDrawn($: Engine, columns = 50): Promise<DrawnRow[]> {
  const pane = await $.ui.mount(filesAt(columns))
  const rows = await drawnRows(pane)
  await pane.unmount()
  // The show filter line (files-filters-diff) is left out too, from each `:show-N` Box to the next keyed row that isn't
  // one of its Buttons, and its text taken out of the Boxes that hold it: its own tests check it. So are a file's diff
  // lines (`no diff yet`, the status line, the `Code` and `Show all`), and a file row label's `, diff closed` or
  // `, diff open…`, which the terminal Files pane adds: their own tests check them too.
  const isLine = (r: DrawnRow) => /:show-\d+$|:tree:.*:(no-diff|diff-status|diff|show-all-line|diff-long)$/.test(r.key ?? '')
  const isLineButton = (r: DrawnRow) => (r.key ?? '').startsWith('files-show:') || (r.key ?? '').endsWith(':show-all')
  let inLine = false
  const kept = rows.filter(r => {
    if (isLine(r)) inLine = true
    else if (r.type !== 'Text' && !isLineButton(r)) inLine = false
    return !inLine
  }).map(r => (r.type === 'Box' ? { ...r, text: rows.filter(isLine).reduce((t, line) => t.replace(line.text, ''), r.text) }
    : r.type === 'Button' && typeof r.label === 'string' ? { ...r, label: r.label.replace(/, diff (closed|open).*$/, '') } : r))
  return kept.filter((r, i) => !(r.key ?? '').startsWith('tab-keys') && !(i > 0 && r.type === 'Text' && (kept[i - 1]!.key ?? '').startsWith('tab-keys-')))
}
// The change the Review stage's task recorded: three files over the plan's three steps.
const STAGE_CHANGE = [fileRow('M', '5', '1', 'app/report.py', '1'), fileRow('A', '9', '0', 'app/util.py', '2'), fileRow('M', '2', '0', 'README.md', '2,3')]

// The fixtures and the presses are the ones fixtures/stage-trees.ts was recorded with, against the Quorum pane.
test('the Files tab draws the tree the Quorum tab drew', async ($, on) => {
  const files: Record<string, string> = {}
  world(on, files)
  on('process.run', () => { throw new Error('gh: command not found') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const at = async (next: Record<string, string>) => {
    await reload($, files, next)
    await settle()
  }
  const press = async (pane: typeof ON_TERMINAL | ReturnType<typeof filesAt>, key: string) => {
    const d = await $.ui.mount(pane)
    await d.press({ key })
    await d.unmount()
    await settle()
  }

  // Plan round 1: the plan's tree, with the plan review's finding on plan.md.
  await at({ ...inRounds([survivorsMd(impAt('.tasks/export-csv/plan.md:14', 'Plan skips the docs step'))], { dir: 'plan-review' }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(STEPS_FILES, { base: '-' }) })
  expect(await filesDrawn($)).toEqual(STAGE_TREES.plan)
  // Review round 2, its vote not in: round 1's tree over the change.
  await at({ ...inRounds([survivorsMd(impAt('app/report.py:42'), nitAt('app/report.py:7')), null], { extra: builtSteps(1, 2, 3) }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(STAGE_CHANGE) })
  // Review starts on findings; the recording drew every file.
  await press(filesAt(), 'files-show:all')
  expect(await filesDrawn($)).toEqual(STAGE_TREES.review)
  // Blind test: the folded Files row.
  await at(atHandoff({ status: 'BLIND-TEST' }))
  expect(await filesDrawn($)).toEqual(STAGE_TREES.blind)
  // Done: the Files row, pressed open here, on the Files pane.
  await at(atHandoff())
  await press(filesAt(), 'export-csv:files')
  expect(await filesDrawn($)).toEqual(STAGE_TREES.done)
  // Build: app/b.ts being edited, and step 2 pressed on the Quorum pane, whose step rows light its files.
  await at(editTask())
  await edit($, '/repo/app/b.ts')
  await press(ON_TERMINAL, 'export-csv:step:2')
  expect(await filesDrawn($)).toEqual(STAGE_TREES.build)

  // A map session with the Build task on show: the Quorum pane is the map's, and the Files pane still the task's tree.
  await at({ ...editTask(), ...mapFiles(), '.tasks/.map-sessions/sess-a': 'csv-everywhere\n' })
  expect(await look($, async p => p.find({ type: 'Box', key: 'map-card' }))).toBeDefined()
  const inSessionRows = await filesDrawn($)
  expect(inSessionRows).toEqual(STAGE_TREES.build)
  expect(inSessionRows.some(r => (r.key ?? '').startsWith('map-card'))).toBe(false)

  // A task with no recorded change: no file has changed yet, wrapped whole at the pane's width.
  await at(repo('DRAFT-AWAITING-VISUAL-SIGNOFF'))
  expect((await filesDrawn($)).filter(r => r.type === 'Text')).toEqual([
    { type: 'Text', text: 'No file has changed yet' },
    { type: 'Text', text: 'The tree appears once the build records its', dimColor: true },
    { type: 'Text', text: 'first file.', dimColor: true },
  ])
  // No task on show.
  await at({ '.git/HEAD': 'ref: refs/heads/main\n' })
  expect((await filesDrawn($)).map(r => r.text)).toEqual(['No active Quorum task'])
})

// ---- The Quorum tab: its cards, and the Agents and Files summary lines

// The step hint's wrapped lines, joined: '' when no hint is drawn.
const hintOf = async (pane: Drawn) => (await pane.findAll({ type: 'Box' })).filter(b => (b.key ?? '').startsWith('export-csv:steps-hint')).map(b => b.text).join(' ')
const keysOf = (rows: DrawnRow[]) => rows.flatMap(r => (r.key === undefined ? [] : [r.key]))

// The stage fixtures and presses are row 8's, whose tree rows fixtures/stage-trees.ts recorded on the Quorum pane.
test('the Quorum tab draws no task tree and no Other agents fold', async ($, on) => {
  const files: Record<string, string> = {}
  world(on, files)
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return { value: exited(0, tasksOut('AWAITING-HUMAN', 'merged', 'ready')) }
  })
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const at = async (next: Record<string, string>) => {
    await reload($, files, next)
    await settle()
  }
  // A running agent no card names: the Other agents fold listed it at every stage.
  await spawnPrompted($, 'w1', 'quorum:pr-writer', 'Draft the PR.')
  const quorumRows = async () => {
    const d = await $.ui.mount(ON_TERMINAL)
    const rows = await drawnRows(d)
    await d.unmount()
    return rows
  }
  // The Task and Now cards are drawn; no keyed row of the stage's recorded tree, no key line, no Other agents row.
  const check = async (stage: keyof typeof STAGE_TREES) => {
    const rows = await quorumRows()
    const keys = keysOf(rows)
    expect({ stage, header: keys.includes('header'), now: keys.includes('now') }).toEqual({ stage, header: true, now: true })
    expect({ stage, tree: keys.filter(k => keysOf(STAGE_TREES[stage]).includes(k)) }).toEqual({ stage, tree: [] })
    expect({ stage, key: rows.filter(r => /^key: /.test(r.text)).map(r => r.text) }).toEqual({ stage, key: [] })
    expect({ stage, agents: rows.filter(r => /Other agents/.test(r.text) || r.key === 'toggle-agents').map(r => r.text) }).toEqual({ stage, agents: [] })
  }

  await at({ ...inRounds([survivorsMd(impAt('.tasks/export-csv/plan.md:14', 'Plan skips the docs step'))], { dir: 'plan-review' }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(STEPS_FILES, { base: '-' }) })
  await check('plan')
  await at({ ...inRounds([survivorsMd(impAt('app/report.py:42'), nitAt('app/report.py:7')), null], { extra: builtSteps(1, 2, 3) }), [PLAN]: STEPS_PLAN, [LIST]: filesTsv(STAGE_CHANGE) })
  await check('review')
  await at(atHandoff({ status: 'BLIND-TEST' }))
  await check('blind')
  await at(atHandoff())
  await check('done')
  await at(editTask())
  await edit($, '/repo/app/b.ts')
  const d = await $.ui.mount(ON_TERMINAL)
  await d.press({ key: 'export-csv:step:2' })
  await d.unmount()
  await check('build')

  // A map's task on show at the PR handoff: the Map card's Tasks list still opens merged task 2's tree.
  const importTask = {
    '.tasks/csv-import/state.md': '---\nslug: csv-import\nrisk: MEDIUM\nstatus: AWAITING-HUMAN\nround: 1\nmap: csv-everywhere\nmap_task: 2\npr: https://github.com/acme/app/pull/55\n---\n',
    '.tasks/csv-import/files.tsv': filesTsv([fileRow('A', '12', '0', 'src/a.ts')]),
  }
  await at({ ...onMap('AWAITING-HUMAN'), [LIST]: filesTsv(STAGE_CHANGE), ...importTask })
  let pane = await $.ui.mount(AT_100)
  await pane.press({ key: 'export-csv:maptask:2' })
  expect((await treeKeys(pane)).some(k => k.startsWith('csv-import:tree:src/'))).toBe(true)
  expect((await treeKeys(pane)).some(k => k.startsWith(TREE))).toBe(false)
  await pane.unmount()

  // A standalone review's card still draws its tree.
  await at(inRuns('review-pr-12', 'REVIEWING', [{ end: 'b2b2b2b', survivors: survivorsMd(impAt('app/x.py:3')) }]))
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await treeKeys(pane)).toEqual(['review-pr-12:tree:app/', 'review-pr-12:tree:app/x.py', 'review-pr-12:tree:app/x.py:3#0'])
  await pane.unmount()
})

test("the Quorum tab's summary lines name the Agents and Files tabs", async ($, on) => {
  // Round 1 kept 1 IMPORTANT finding over a change of 8 files.
  const R1 = '.tasks/export-csv/review/round-1/survivors.md'
  const eight = Array.from({ length: 8 }, (_, i) => fileRow('M', '2', '1', `app/f${i}.ts`))
  const files: Record<string, string> = { ...inRounds([survivorsMd(impAt('app/f0.ts:3'))]), [LIST]: filesTsv(eight) }
  world(on, files, '/repo', { [R1]: VOTED_BEFORE })
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const line = async (key: string) => look($, p => boxText(p, key))

  // No agent yet. The tab names are drawn, in bold, not only put in a label.
  expect(await line('summary:agents')).toBe('Agents tab  none has run yet')
  expect(await line('summary:files')).toBe('Files tab  8 files · 1 important open')
  const drawn = await look($, drawnRows)
  expect(drawn.filter(r => r.type === 'Text' && /^(Agents|Files) tab$/.test(r.text))).toEqual([
    { type: 'Text', text: 'Agents tab', bold: true },
    { type: 'Text', text: 'Files tab', bold: true },
  ])
  // Both lines come right after the Now card.
  expect(keysOf(drawn).filter(k => ['header', 'now', 'summary:agents', 'summary:files'].includes(k))).toEqual(['header', 'now', 'summary:agents', 'summary:files'])

  // 7 agents, 4 of them ended.
  for (const id of ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7']) await spawnPrompted($, id, 'quorum:code-reviewer', 'Persona: Logic.')
  for (const id of ['a1', 'a2', 'a3', 'a4']) await endTurn($, 'answer', id)
  expect(await line('summary:agents')).toBe('Agents tab  3 running · 4 done')

  // At 38 body columns no line of the pane is wider than the body. A Text drawn with wrap="truncate-end", and a
  // Button whose row is one, is cut at its box's edge by the engine, so only the texts inside it may run on.
  const AT_38 = { ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: 38 } }
  const narrowPane = await $.ui.mount(AT_38)
  const narrow = await narrowPane.findAll({})
  await narrowPane.unmount()
  const isCut = (r: FoundElement) => r.props.wrap === 'truncate-end' || (r.type === 'Button' && (r.children[0] as Part | undefined)?.props?.wrap === 'truncate-end')
  expect(narrow.some(r => r.key === 'summary:files')).toBe(true)
  expect(narrow.filter(r => (r.type === 'Text' || r.type === 'Button') && !isCut(r) && cols(r.text) > 38).map(r => r.text)).toEqual([])

  // 2 IMPORTANT findings, a.ts's awaiting re-review (round 1's fix changed it after the vote): the line reads them as
  // the Task card's footprint does.
  const twoKept = survivorsMd(impAt('src/a.ts:3'), impAt('src/b.ts:1', 'Wrong env var'))
  await reload($, files, {
    ...inRounds([twoKept], { extra: builtSteps(1) }),
    [PLAN]: planMd(1),
    [LIST]: filesTsv([fileRow('M', '4', '1', 'src/a.ts', '1', '1'), fileRow('M', '1', '0', 'src/b.ts', '1', '0')], { since: 'def456' }),
  })
  const wide = await $.ui.mount(AT_80)
  expect(await boxText(wide, 'summary:files')).toBe('Files tab  2 files · 1 important open · 1 awaiting re-review')
  await wide.unmount()
  // At 50 columns the summary is cut by cells at the body's edge.
  expect(await line('summary:files')).toBe('Files tab  2 files · 1 important open · 1 awaitin…')
  expect(await look($, footprintOf)).toBe('2 files · +5 −1 · 1 important · 1 awaiting re-review')

  // No vote yet; no recorded change; no task on show.
  await reload($, files, { ...inRounds([null]), [LIST]: filesTsv(eight) })
  expect(await line('summary:files')).toBe('Files tab  8 files · not reviewed yet')
  await reload($, files, repo('IN_REVIEW'))
  expect(await line('summary:files')).toBe('Files tab  no file has changed yet')
  await reload($, files, { '.git/HEAD': 'ref: refs/heads/main\n' })
  expect(await line('summary:files')).toBeUndefined()

  // A map session's Now card has the Agents line under it, and the Files line only with a task on show.
  const mapLines = async () => look($, async p => keysOf(await drawnRows(p)).filter(k => k === 'map-now' || k.startsWith('summary:')))
  await reload($, files, inSession())
  expect(await mapLines()).toEqual(['map-now', 'summary:agents'])
  expect(await line('summary:agents')).toBe('Agents tab  3 running · 4 done')
  await reload($, files, { ...editTask(), ...mapFiles(), '.tasks/.map-sessions/sess-a': 'csv-everywhere\n' })
  expect(await mapLines()).toEqual(['map-now', 'summary:agents', 'summary:files'])
  expect(await line('summary:files')).toBe('Files tab  4 files · not reviewed yet')
})

test('a step press lights its files in the Files tab', async ($, on) => {
  // Build at step 1 built: step 2 names app/a.ts, app/b.ts, nb/x.ipynb and wt.ts.
  const files: Record<string, string> = editTask()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await hintOf(pane)).toBe('press a step to light its files in the Files tab')
  await pane.press({ key: `${STEP}2` })
  expect(await hintOf(pane)).toBe("step 2's files are lit in the Files tab")
  // The Quorum pane draws no tree; the Files pane lights step 2's files.
  expect(await treeKeys(pane)).toEqual([])
  await pane.unmount()
  expect(await lookFiles($, barred)).toEqual(['app/a.ts', 'app/b.ts', 'nb/x.ipynb', 'wt.ts'])
  // A second press clears it.
  pane = await $.ui.mount(ON_TERMINAL)
  await pane.press({ key: `${STEP}2` })
  expect(await hintOf(pane)).toBe('press a step to light its files in the Files tab')
  await pane.unmount()

  // Done, with the Files row folded: a press on step 2 in the opened steps fold opens the Files row in the Files pane.
  await reload($, files, atHandoff())
  expect(await lookFiles($, async p => (await p.find({ type: 'Button', key: FILES_ROW }))?.props.label)).toMatch(/folded$/)
  pane = await $.ui.mount(ON_TERMINAL)
  await pane.press({ key: STEPS_FOLD })
  expect(await hintOf(pane)).toBe('press a step to light its files in the Files tab')
  await pane.press({ key: `${STEP}2` })
  expect(await pane.find({ type: 'Button', key: FILES_ROW })).toBeUndefined()
  await pane.unmount()
  expect(await lookFiles($, async p => (await p.find({ type: 'Button', key: FILES_ROW }))?.props.label)).toMatch(/open$/)
  expect(await lookFiles($, barred)).toEqual(['app/util.py', 'README.md'])
})

// ---- Maps (hooks/dashboard/map.ts)

const MAP_MD = `# Map: Export the sales rows everywhere

## Destination

<!-- What reaching the end of this map looks like: a set of tasks ready to spec, a decision to lock, or a change to
     make. One or two lines; every session reads it before choosing a ticket. -->
Every export the sales team uses
  writes the same rows.

## Notes

<!-- The domain. -->

## Decisions so far

<!-- One line per resolved ticket. -->
- [Which formats count as everywhere](tickets/01-which-formats-count-as-everywhere.md): CSV, XLSX and the web page
- [How spreadsheets treat formula cells](tickets/02-how-spreadsheets-treat-formula-cells.md): prefix = + - @ with a quote

## Not yet specified

## Out of scope

- [A PDF export](tickets/03-a-pdf-export.md): printing the web page covers it
- Anything for the mobile app
`

const TICKET_FILES: Record<string, string> = {
  '01-which-formats-count-as-everywhere.md': `# Which formats count as everywhere

Type: grilling
Blocked by: none
Status: resolved
Answered by: user

## Question

Which export formats does
the sales team use?

## Answer

CSV, XLSX and the web page.
`,
  '02-how-spreadsheets-treat-formula-cells.md': `# How spreadsheets treat formula cells

Type: research
Blocked by: 01
Status: resolved
Answered by: agent

## Question

Which leading characters make a cell a formula?

## Answer

= + - @
`,
  '03-a-pdf-export.md': `# A PDF export

Type: prototype
Blocked by: none
Status: out-of-scope

## Question

Does anyone need a PDF?

## Out of scope

printing the web page covers it
`,
  '04-where-the-export-button-goes.md': `# Where the export button goes

Type: task
Blocked by: 01, 03
Status:   claimed  

## Question

Where on the page does the button sit?
`,
  '05-how-large-a-download.md': `# How large a download the browser handles

Type: grilling
Blocked by: 4
Status: open

## Question

How many rows at most?

## Notes

Status: resolved
`,
}

const TASKS_MD = `# Tasks

1. Export the sales rows as CSV · tier: MEDIUM · blocked by: none · decisions: 01, 02
2. Import the rows back · tier: MEDIUM · blocked by: 1 · decisions: 01
3. Add XLSX · tier: LOW · blocked by: 1, 2 · decisions: 02
Not a task: 4. at the start
10.no space after the dot
`

const mapView = (over: Partial<MapView> = {}): MapView => ({
  slug: 'csv-everywhere', title: 'Export the sales rows everywhere', destination: '', decisions: [], outOfScope: [],
  tickets: [], tasks: null, review: null, runs: [], isSession: false, ...over,
})
const tk = (n: string, status: string, over: Partial<MapTicket> = {}): MapTicket => ({
  n, title: `Ticket ${n}`, type: 'research', blockedBy: [], status, answeredBy: status === 'resolved' ? 'agent' : '', question: 'Why?', gist: '', ...over,
})
// A map task's run: its build has a base_sha, and every other marker is absent unless `over.marks` says otherwise.
const mapRun = (n: number, slug: string, status: string, over: Partial<MapTaskRun> = {}): MapTaskRun => ({
  n, slug, status, risk: 'MEDIUM', stage: stageOf(status, undefined), isFast: false, pr: null, files: null, rounds: [], codeView: null, rereview: [], hasPlan: false,
  marks: { ...noMarks, hasBaseSha: true }, ...over,
})
const voted = (important: number | null) => ({
  round: 1, exists: true, reviewers: [], voter: { role: 'voter', findings: important === null ? null : { important, nit: 0, preExisting: 0 } }, survivors: null,
})
const stepperText = (m: MapView, s: MapStates | null = null) => mapStepper(m, s).map(p => p.map(x => x.text).join('')).join(' ')
const statesFor = (slug: string, states: Record<string, string> | null): MapStates => ({ slug, states, triedAt: 0, ready: null, isHandoff: false })

// A map's files under .tasks/map-<slug>/: MAP_MD, TICKET_FILES and TASKS_MD unless given, and null leaves one out
// (`tickets: null`, the whole tickets/ folder).
type MapFiles = { slug?: string; mapMd?: string | null; tickets?: Record<string, string> | null; tasksMd?: string | null }
function mapFiles(o: MapFiles = {}): Record<string, string> {
  const dir = `.tasks/map-${o.slug ?? 'csv-everywhere'}`
  const out: Record<string, string> = {}
  if (o.mapMd !== null) out[`${dir}/map.md`] = o.mapMd ?? MAP_MD
  for (const [name, text] of Object.entries(o.tickets === null ? {} : o.tickets ?? TICKET_FILES)) out[`${dir}/tickets/${name}`] = text
  if (o.tasksMd !== null) out[`${dir}/tasks.md`] = o.tasksMd ?? TASKS_MD
  return out
}
// The export-csv task in `status`, its state.md naming map `map` and, unless `k` is null, `map_task: k`, beside that
// map's files (`files`, as mapFiles takes them).
const onMap = (status: string, map = 'csv-everywhere', k: number | null = 1, files: MapFiles = {}): Record<string, string> => ({
  ...repo(status),
  '.tasks/export-csv/state.md': state(status, `map: ${map}\n${k === null ? '' : `map_task: ${k}\n`}`),
  ...mapFiles({ slug: map, ...files }),
})
// A keyed Box's text, as drawn.
const boxText = async (d: Drawn, key: string) => (await d.find({ type: 'Box', key }))?.text
// What process.run answers for a finished child.
const exited = (exitCode: number, stdout = '') => ({ exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false })
const MAP_DIR = '.tasks/map-csv-everywhere'
// A map session with no task on show: `main` checked out, and this session's marker (sess-a) naming csv-everywhere,
// beside the map's files (`o`, as mapFiles takes them) and `extra`.
const inSession = (o: MapFiles = {}, extra: Record<string, string> = {}): Record<string, string> => ({
  '.git/HEAD': 'ref: refs/heads/main\n', ...mapFiles(o), '.tasks/.map-sessions/sess-a': 'csv-everywhere\n', ...extra,
})
// TICKET_FILES, with the tickets `status` names given that Status: line, and those `type` names that Type: line.
const ticketsWith = (status: Record<string, string>, type: Record<string, string> = {}): Record<string, string> =>
  Object.fromEntries(Object.entries(TICKET_FILES).map(([name, text]) => {
    const n = name.slice(0, 2)
    const s = status[n]
    const ty = type[n]
    return [name, (ty === undefined ? text : text.replace(/^Type:.*$/m, `Type: ${ty}`)).replace(/^Status:.*$/m, l => (s === undefined ? l : `Status: ${s}`))]
  }))

test("a map's title, destination, decisions, tickets and tasks are read as quorum-map reads them", async ($, on) => {
  // The pane cases at the end read these files: the export-csv task, started from the map as its task 1.
  const files = onMap('BUILDING')
  world(on, files)
  on('process.run', () => { throw new Error('quorum-map: not run in this test') })

  const m = parseMapMd(MAP_MD)
  expect(m.title).toBe('Export the sales rows everywhere')
  expect(m.destination).toBe('Every export the sales team uses writes the same rows.')
  expect(m.decisions).toEqual([
    { text: '[Which formats count as everywhere](tickets/01-which-formats-count-as-everywhere.md): CSV, XLSX and the web page', ticket: '01', title: 'Which formats count as everywhere', gist: 'CSV, XLSX and the web page' },
    { text: '[How spreadsheets treat formula cells](tickets/02-how-spreadsheets-treat-formula-cells.md): prefix = + - @ with a quote', ticket: '02', title: 'How spreadsheets treat formula cells', gist: 'prefix = + - @ with a quote' },
  ])
  expect(m.outOfScope).toEqual([
    { text: '[A PDF export](tickets/03-a-pdf-export.md): printing the web page covers it', ticket: '03', title: 'A PDF export', gist: 'printing the web page covers it' },
    { text: 'Anything for the mobile app', ticket: '', title: '', gist: '' },
  ])
  // A Destination holding only the template's comment is empty, and a title without `Map: ` is kept whole.
  const bare = parseMapMd('# Sales exports\n\n## Destination\n\n<!-- What reaching the end looks like.\n     One or two lines. -->\n\n## Notes\n')
  expect(bare).toEqual({ title: 'Sales exports', destination: '', decisions: [], outOfScope: [] })

  const parsed = Object.keys(TICKET_FILES).sort().map(f => parseTicket(f, TICKET_FILES[f] ?? ''))
  const tickets = joinGists(parsed.filter((t): t is MapTicket => t !== null), m.decisions, m.outOfScope)
  expect(tickets).toEqual([
    { n: '01', title: 'Which formats count as everywhere', type: 'grilling', blockedBy: [], status: 'resolved', answeredBy: 'user', question: 'Which export formats does the sales team use?', gist: 'CSV, XLSX and the web page' },
    { n: '02', title: 'How spreadsheets treat formula cells', type: 'research', blockedBy: ['01'], status: 'resolved', answeredBy: 'agent', question: 'Which leading characters make a cell a formula?', gist: 'prefix = + - @ with a quote' },
    { n: '03', title: 'A PDF export', type: 'prototype', blockedBy: [], status: 'out-of-scope', answeredBy: '', question: 'Does anyone need a PDF?', gist: 'printing the web page covers it' },
    // The value is trimmed, as `field` trims it.
    { n: '04', title: 'Where the export button goes', type: 'task', blockedBy: ['01', '03'], status: 'claimed', answeredBy: '', question: 'Where on the page does the button sit?', gist: '' },
    // A blocker is padded to two digits; a `Status:` line after the first `## ` heading isn't the ticket's.
    { n: '05', title: 'How large a download the browser handles', type: 'grilling', blockedBy: ['04'], status: 'open', answeredBy: '', question: 'How many rows at most?', gist: '' },
  ])
  // No `Status:` line before the first heading gives no ticket, so readMap gives no map.
  expect(parseTicket('06-no-status.md', '# No status\n\nType: grilling\nBlocked by: none\n\n## Question\n\nWhy?\n\nStatus: open\n')).toBeNull()

  expect(parseTasksMd(TASKS_MD)).toEqual([
    { n: 1, request: 'Export the sales rows as CSV', tier: 'MEDIUM', blockedBy: [] },
    { n: 2, request: 'Import the rows back', tier: 'MEDIUM', blockedBy: [1] },
    { n: 3, request: 'Add XLSX', tier: 'LOW', blockedBy: [1, 2] },
  ])
  // quorum-map tasks' lines for tasks.md's numbers only.
  expect(parseTaskStates('1\tmerged\tcsv-export\t-\tExport\n9\tmerged\t-\t-\tGone\n3\tready\t-\t1,2\tAdd XLSX\nnoise\n', [1, 2, 3]))
    .toEqual({ 1: 'merged', 3: 'ready' })

  expect(isMapSlug('csv-everywhere')).toBe(true)
  expect(isMapSlug('v1.2')).toBe(true)
  for (const bad of ['../x', '-x', 'CSV', '', 'a/b', 'a b']) expect(isMapSlug(bad)).toBe(false)
  expect(isSessionId('sess-a_1')).toBe(true)
  for (const bad of ['../x', '-x', '_x', '', 'a.b', 'a/b']) expect(isSessionId(bad)).toBe(false)

  // Through the pane: the map's files read, so its task shows the Map card.
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(await look($, async p => p.find({ type: 'Box', key: 'map-card' }))).toBeDefined()
  // No map.md, or a ticket file with no Status: line: no map, so no card, and nothing throws.
  await reload($, files, onMap('BUILDING', 'csv-everywhere', 1, { mapMd: null }))
  expect(await look($, async p => p.find({ type: 'Box', key: 'map-card' }))).toBeUndefined()
  expect(await look($, async p => p.find({ type: 'Box', key: 'header' }))).toBeDefined()
  await reload($, files, onMap('BUILDING', 'csv-everywhere', 1, { tickets: { ...TICKET_FILES, '06-no-status.md': '# No status\n\nType: grilling\nBlocked by: none\n\n## Question\n\nWhy?\n\nStatus: open\n' } }))
  expect(await look($, async p => p.find({ type: 'Box', key: 'map-card' }))).toBeUndefined()
  // No tickets/ folder: a map with no tickets, in the Chart phase.
  await reload($, files, onMap('BUILDING', 'csv-everywhere', 1, { tickets: null }))
  expect(await look($, async p => boxText(p, 'map-card:stepper'))).toMatch(/^● Chart/)

  // A map session with no task on show (`main` checked out): every ticket closed, 04 and 05 out of scope, and
  // tasks.md's three tasks with no tasks-review/: Hand off.
  const closed = ticketsWith({ '04': 'out-of-scope', '05': 'out-of-scope' })
  await reload($, files, inSession({ tickets: closed }))
  expect(await look($, async p => boxText(p, 'map-card:stepper'))).toBe('✓ Chart ✓ Tickets 2/2 in scope ● Hand off ○ Tasks 0/3')
  // The breakdown's round-1 voted: Tasks, waiting on the user to approve it.
  await reload($, files, inSession({ tickets: closed }, { [`${MAP_DIR}/tasks-review/round-1/votes.md`]: NOTHING_KEPT }))
  expect(await look($, async p => boxText(p, 'map-card:stepper'))).toBe('✓ Chart ✓ Tickets 2/2 in scope ✓ Hand off ◆ Tasks 0/3')
  // No votes.md, but another task, on another branch, was started from the map: Tasks.
  await reload($, files, inSession({ tickets: closed }, { '.tasks/import-rows/state.md': state('BUILDING', 'map: csv-everywhere\nmap_task: 2\n') }))
  expect(await look($, async p => boxText(p, 'map-card:stepper'))).toBe('✓ Chart ✓ Tickets 2/2 in scope ✓ Hand off ● Tasks 0/3')
})

test('the demo map reads the same tickets quorum-map lists', () => {
  // The demo's ticket files, parsed in file-name order, as quorum-map tickets prints them:
  // NN<TAB>TYPE<TAB>STATUS<TAB>BLOCKED_BY<TAB>TITLE, BLOCKED_BY being - or a list like 01,03.
  const map: Record<string, string> = DEMO_MAP
  const files = Object.keys(map).filter(k => k.startsWith('map-csv-everywhere/tickets/')).sort()
  const rows = files.map(k => parseTicket(k.slice(k.lastIndexOf('/') + 1), map[k] ?? ''))
    .map(t => (t === null ? 'no ticket' : [t.n, t.type, t.status, t.blockedBy.length === 0 ? '-' : t.blockedBy.join(','), t.title].join('\t')))
  expect(rows.length).toBe(5)
  expect(rows.map(r => `${r}\n`).join('')).toBe(DEMO_MAP_TICKETS)
})

test("the map's phase and counts follow its tickets, tasks.md and session", () => {
  const tasks = parseTasksMd(TASKS_MD)
  const closed = [tk('01', 'resolved', { answeredBy: 'user', type: 'grilling' }), tk('02', 'resolved'), tk('03', 'out-of-scope')]

  // No tickets: Chart.
  expect(mapPhase(mapView())).toBe(0)
  expect(stepperText(mapView())).toBe('● Chart ○ Tickets ○ Hand off ○ Tasks')
  const chart = mapStepper(mapView(), null)
  expect(chart[0]).toEqual([{ text: '●', color: 'claude' }, { text: ' Chart', bold: true }])
  expect(chart[1]).toEqual([{ text: '○', color: 'inactive' }, { text: ' Tickets', dim: true }])

  // An open ticket and an out-of-scope one among five: resolved of in-scope.
  const five = [tk('01', 'resolved'), tk('02', 'resolved'), tk('03', 'open'), tk('04', 'claimed'), tk('05', 'out-of-scope')]
  expect(mapPhase(mapView({ tickets: five }))).toBe(1)
  expect(stepperText(mapView({ tickets: five }))).toBe('✓ Chart ● Tickets 2/4 in scope ○ Hand off ○ Tasks')
  // With no ticket out of scope, every ticket counts, so the count says no more.
  expect(stepperText(mapView({ tickets: five.slice(0, 4) }))).toBe('✓ Chart ● Tickets 2/4 ○ Hand off ○ Tasks')
  expect(mapStepper(mapView({ tickets: five }), null)[0]).toEqual([{ text: '✓', color: 'success' }, { text: ' Chart', dim: true }])

  // Every ticket closed and no tasks.md: Hand off.
  expect(stepperText(mapView({ tickets: closed }))).toBe('✓ Chart ✓ Tickets 2/2 in scope ● Hand off ○ Tasks')
  // tasks.md with no review stays at Hand off, in a map session or not: no marker plays a part.
  for (const isSession of [true, false]) {
    expect(mapPhase(mapView({ tickets: closed, tasks, isSession }))).toBe(2)
    expect(stepperText(mapView({ tickets: closed, tasks, isSession }))).toBe('✓ Chart ✓ Tickets 2/2 in scope ● Hand off ○ Tasks 0/3')
  }
  // A round whose votes.md isn't written yet doesn't count.
  expect(stepperText(mapView({ tickets: closed, tasks, review: voted(null) }))).toBe('✓ Chart ✓ Tickets 2/2 in scope ● Hand off ○ Tasks 0/3')

  // A reviewed breakdown with no task started waits on the user to approve it.
  const reviewed = mapView({ tickets: closed, tasks, review: voted(1) })
  expect(mapPhase(reviewed)).toBe(3)
  expect(mapWaits(reviewed)).toBe(true)
  expect(stepperText(reviewed)).toBe('✓ Chart ✓ Tickets 2/2 in scope ✓ Hand off ◆ Tasks 0/3')
  expect(mapStepper(reviewed, null)[3]?.[0]).toEqual({ text: '◆', color: 'warning' })

  // Once a task names the map, the agent works it.
  const started = mapView({ tickets: closed, tasks, review: voted(1), runs: [mapRun(1, 'csv-export', 'BUILDING')] })
  expect(mapWaits(started)).toBe(false)
  expect(stepperText(started)).toBe('✓ Chart ✓ Tickets 2/2 in scope ✓ Hand off ● Tasks 0/3')
  // A run alone, with no review, is Tasks too.
  expect(mapPhase(mapView({ tickets: closed, tasks, runs: [mapRun(1, 'csv-export', 'BUILDING')] }))).toBe(3)

  // Merged of all, from the states stored for this map only.
  const merged = statesFor('csv-everywhere', { 1: 'merged', 2: 'BUILDING', 3: 'ready' })
  expect(stepperText(started, merged)).toBe('✓ Chart ✓ Tickets 2/2 in scope ✓ Hand off ● Tasks 1/3')
  expect(mergedCount(started, merged)).toBe(1)
  expect(readyTasks(started, merged).map(t => t.n)).toEqual([3])
  const beta = { ...merged, slug: 'beta' }
  expect(stepperText(started, beta)).toBe('✓ Chart ✓ Tickets 2/2 in scope ✓ Hand off ● Tasks 0/3')
  expect(statesOf(started, beta)).toBeNull()
  expect(readyTasks(started, beta)).toEqual([])

  // A claimed ticket wins over a started task: the phase is Tickets.
  const reopened = mapView({ tickets: [...closed, tk('04', 'claimed')], tasks, runs: [mapRun(1, 'csv-export', 'BUILDING')] })
  expect(mapPhase(reopened)).toBe(1)
  expect(stepperText(reopened)).toBe('✓ Chart ● Tickets 2/3 in scope ○ Hand off ○ Tasks 0/3')
})

test('tickets sit under their first blocker, at most three levels deep, each drawn once', () => {
  // 02's first blocker doesn't exist, so it sits at the top level; 04 and 05 wait on each other.
  const tickets = [tk('01', 'open'), tk('02', 'open', { blockedBy: ['09'] }), tk('03', 'open', { blockedBy: ['01'] }), tk('04', 'open', { blockedBy: ['05'] }), tk('05', 'open', { blockedBy: ['04'] })]
  expect(ticketOrder(tickets).map(e => [e.ticket.n, e.depth])).toEqual([['01', 0], ['03', 1], ['02', 0], ['04', 0], ['05', 1]])
  expect(openBlockers(tickets[1] as MapTicket, tickets)).toEqual(['09'])
  expect(ticketStatus(tickets[1] as MapTicket, tickets, false).word).toBe('after 09')

  // A chain of ten: the walk goes all the way down, and the depth stops at three.
  const chain = Array.from({ length: 10 }, (_, i) => tk(String(i + 1).padStart(2, '0'), 'open', { blockedBy: i === 0 ? [] : [String(i).padStart(2, '0')] }))
  expect(MAX_TICKET_DEPTH).toBe(3)
  expect(ticketOrder(chain).map(e => e.depth)).toEqual([0, 1, 2, 3, 3, 3, 3, 3, 3, 3])
  expect(ticketOrder(chain).map(e => e.ticket.n)).toEqual(chain.map(t => t.n))
})

test('a ticket reads its status, mark and type, and the map its summary and the ticket being worked', () => {
  const all = [
    tk('01', 'resolved', { type: 'grilling', answeredBy: 'user' }),
    tk('02', 'resolved', { type: 'research', answeredBy: 'agent' }),
    tk('03', 'claimed', { type: 'grilling' }),
    tk('04', 'claimed', { type: 'research' }),
    tk('05', 'open', { type: 'grilling', blockedBy: ['01'] }),
    tk('06', 'open', { type: 'task', blockedBy: ['04', '02', '03'] }),
    tk('07', 'out-of-scope', { type: 'prototype' }),
    tk('08', 'claimed', { type: 'prototype' }),
  ]
  const at = (n: string, running = false) => ticketStatus(all.find(t => t.n === n) as MapTicket, all, running)
  expect(at('01')).toEqual({ mark: '✓', markColor: 'success', word: 'by you', wordColor: 'success', type: null, words: 'resolved, decided by you' })
  expect(at('02')).toEqual({ mark: '✓', markColor: 'inactive', word: 'by agent', wordColor: 'claude', type: null, words: 'resolved, decided by the agent' })
  expect(at('03', true)).toEqual({ mark: '◆', markColor: 'warning', word: 'your answer', wordColor: 'warning', type: 'grilling', words: 'your answer' })
  expect(at('08').mark).toBe('◆')
  // A claimed research ticket is in progress only while an agent runs, so a stale claim never looks busy.
  expect(at('04', true)).toEqual({ mark: '●', markColor: 'claude', word: 'in progress', wordColor: 'claude', type: 'research', words: 'in progress' })
  expect(at('04', false)).toEqual({ mark: '○', markColor: 'inactive', word: 'claimed', wordColor: '', type: 'research', words: 'claimed' })
  expect(at('05')).toEqual({ mark: '○', markColor: 'inactive', word: 'ready', wordColor: 'text', type: 'grilling', words: 'ready' })
  // Every blocker still open, in Blocked by order.
  expect(at('06')).toEqual({ mark: '○', markColor: 'inactive', word: 'after 04, 03', wordColor: 'inactive', type: 'task', words: 'after 04, 03' })
  expect(at('07')).toEqual({ mark: '–', markColor: 'inactive', word: 'out of scope', wordColor: '', type: null, words: 'out of scope' })

  expect(isClosed(all[0] as MapTicket)).toBe(true)
  expect(isClosed(all[6] as MapTicket)).toBe(true)
  expect(isClosed(all[2] as MapTicket)).toBe(false)
  expect(all.filter(t => isFrontier(t, all)).map(t => t.n)).toEqual(['05'])

  expect(ticketSummary(all)).toBe('8 tickets · 2 resolved · 1 out of scope · 1 ready')
  expect(ticketSummary([tk('01', 'open'), tk('02', 'open', { blockedBy: ['01'] })])).toBe('2 tickets · 0 resolved · 1 ready')
  expect(ticketSummary([tk('01', 'resolved')])).toBe('1 ticket · 1 resolved')

  // A claimed grilling or prototype ticket wins over an earlier claimed one, since it waits on the user.
  const both = [tk('01', 'resolved'), tk('02', 'claimed', { type: 'research' }), tk('03', 'open'), tk('04', 'claimed', { type: 'grilling' })]
  expect(nowTicket(both)?.n).toBe('04')
  expect(mapWaits(mapView({ tickets: both }))).toBe(true)
  const research = [tk('01', 'resolved'), tk('02', 'claimed', { type: 'research' }), tk('03', 'claimed', { type: 'task' })]
  expect(nowTicket(research)?.n).toBe('02')
  expect(mapWaits(mapView({ tickets: research }))).toBe(false)
  expect(nowTicket([tk('01', 'open')])).toBeNull()

  // A ticket with no Type: line has no type to show, so its row draws no ` · ` and is exactly the card's width.
  const untyped = tk('01', 'open', { type: '' })
  expect(ticketStatus(untyped, [untyped], false).type).toBeNull()
  const row = ticketRow({ ticket: untyped, depth: 0 }, [untyped], false, false, 50).parts.map(p => p.text).join('')
  expect(row).not.toContain('·')
  expect(cellWidth(row)).toBe(50)
})

test("a map task's state reads as one word and one mark, for the map its states belong to", () => {
  const tasks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => ({ n, request: `Task ${n}`, tier: 'MEDIUM', blockedBy: n === 4 ? [1, 2, 3] : [] }))
  const m = mapView({ tasks })
  const s = statesFor('csv-everywhere', {
    1: 'merged', 2: 'BUILDING', 3: 'ready', 4: 'blocked', 5: 'READY', 6: 'AWAITING-HUMAN', 7: 'DRAFT-AWAITING-VISUAL-SIGNOFF', 8: 'HALTED', 9: 'ESCALATED', 10: 'unknown',
  })
  const at = (n: number, running = false, states: MapStates | null = s) => taskState(tasks[n - 1] as (typeof tasks)[number], m, states, running)
  expect(at(1)).toEqual({ word: 'merged', mark: '✓', color: 'success' })
  expect(at(2, true)).toEqual({ word: 'building', mark: '●', color: 'claude' })
  expect(at(2, false)).toEqual({ word: 'building', mark: '○', color: 'inactive' })
  expect(at(3)).toEqual({ word: 'ready', mark: '○', color: 'inactive' })
  // Its blockers that aren't merged.
  expect(at(4)).toEqual({ word: 'after task 2, 3', mark: '○', color: 'inactive' })
  for (const n of [5, 6, 7]) expect(at(n, true)).toEqual({ word: 'your move', mark: '◆', color: 'warning' })
  expect(at(8)).toEqual({ word: 'halted', mark: '✗', color: 'error' })
  expect(at(9)).toEqual({ word: 'escalated', mark: '✗', color: 'error' })
  expect(at(10)).toBeNull()
  expect(at(11)).toBeNull()
  expect(at(1, false, null)).toBeNull()
  expect(taskState(tasks[0] as (typeof tasks)[number], m, { ...s, slug: 'beta' }, false)).toBeNull()
  for (const [status, word] of [['IN_REVIEW', 'in review'], ['BLIND-TEST', 'blind test'], ['PLANNING', 'planning'], ['CONVERGED', 'converged']]) {
    expect(taskState(tasks[1] as (typeof tasks)[number], m, statesFor('csv-everywhere', { 2: status ?? '' }), false)?.word).toBe(word)
  }
  expect(isHandoffOf(m, { ...s, isHandoff: true })).toBe(true)
  expect(isHandoffOf(m, { ...s, slug: 'beta', isHandoff: true })).toBe(false)
  expect(isHandoffOf(m, null)).toBe(false)
})

test("a map task's dots follow its state.md, and a merged task's are done", () => {
  const glyphs = (d: { parts: { text: string }[] }) => d.parts.map(p => p.text).join('')
  const building = taskDots(mapRun(1, 'csv-export', 'BUILDING'), 'MEDIUM', false)
  expect(glyphs(building)).toBe('✓✓●○○○')
  expect(building.stage).toBe('Build')
  expect(building.parts[2]).toEqual({ text: '●', color: 'claude' })
  // No run yet: every stage to do, with a LOW task's blind test skipped.
  const none = taskDots(null, 'LOW', false)
  expect(glyphs(none)).toBe('○○○○–○')
  expect(none.stage).toBe('')
  // A run's own risk wins over tasks.md's tier; merged turns every stage but a skipped one done.
  const merged = taskDots(mapRun(2, 'csv-import', 'READY', { risk: 'LOW' }), 'MEDIUM', true)
  expect(glyphs(merged)).toBe('✓✓✓✓–✓')
  expect(merged.stage).toBe('done')
  expect(taskDots(mapRun(2, 'csv-import', 'READY'), 'MEDIUM', false).stage).toBe('PR')
  expect(taskDots(mapRun(2, 'csv-import', 'CONVERGED'), 'MEDIUM', false).stage).toBe('Blind')
  expect(taskDots(mapRun(2, 'csv-import', 'HALTED', { stage: 3 }), 'MEDIUM', false).stage).toBe('Review')
  expect(glyphs(taskDots(mapRun(3, 'fast', 'BUILDING', { risk: 'LOW', isFast: true }), 'LOW', false))).toBe('✓–●○–○')
})

test("a quorum-map tasks result is stored for its map, and a task newly ready marks a hand-off", () => {
  const tasks = parseTasksMd(TASKS_MD)
  // The first result only records the ready set.
  const first = nextStates(null, 'csv-everywhere', { 1: 'merged', 2: 'blocked', 3: 'blocked' }, 1000, tasks)
  expect(first).toEqual({ value: { slug: 'csv-everywhere', states: { 1: 'merged', 2: 'blocked', 3: 'blocked' }, triedAt: 1000, ready: [], isHandoff: false }, isReadyChange: false })
  // Task 2 turns ready.
  const second = nextStates(first.value, 'csv-everywhere', { 1: 'merged', 2: 'ready', 3: 'blocked' }, 2000, tasks)
  expect(second).toEqual({ value: { slug: 'csv-everywhere', states: { 1: 'merged', 2: 'ready', 3: 'blocked' }, triedAt: 2000, ready: [2], isHandoff: true }, isReadyChange: true })
  // The hand-off stays until a new map; a result with nothing newly ready isn't a change.
  const third = nextStates(second.value, 'csv-everywhere', { 1: 'merged', 2: 'ready', 3: 'blocked' }, 3000, tasks)
  expect(third.isReadyChange).toBe(false)
  expect(third.value.isHandoff).toBe(true)
  // A failed run keeps the last states and ready set, and stamps the attempt.
  const failed = nextStates(second.value, 'csv-everywhere', null, 4000, tasks)
  expect(failed).toEqual({ value: { ...second.value, triedAt: 4000 }, isReadyChange: false })
  // With no ready set recorded (after a reload), a ready task only records it.
  const reloaded = nextStates({ ...first.value, ready: null, isHandoff: false }, 'csv-everywhere', { 1: 'merged', 2: 'ready', 3: 'blocked' }, 5000, tasks)
  expect(reloaded.isReadyChange).toBe(false)
  expect(reloaded.value.isHandoff).toBe(false)
  expect(reloaded.value.ready).toEqual([2])
  // Another map's result carries nothing over, whether the run fails or not.
  expect(nextStates(second.value, 'beta', null, 6000, tasks)).toEqual({ value: { slug: 'beta', states: null, triedAt: 6000, ready: null, isHandoff: false }, isReadyChange: false })
  const beta = nextStates(second.value, 'beta', { 1: 'ready' }, 7000, tasks)
  expect(beta.isReadyChange).toBe(false)
  expect(beta.value).toEqual({ slug: 'beta', states: { 1: 'ready' }, triedAt: 7000, ready: [1], isHandoff: false })
})

// ---- The Map card during a map's task

const AT_100 = { ...ON_TERMINAL, props: { ...PANE.props, bodyColumns: 100 } } as const
const INLINE_100 = { ...AT_100, props: { ...AT_100.props, placement: 'inline' } } as const
// The cards' keyed Boxes in drawn order: the Map card, the Task card and the Now card.
const cardOrder = async (d: Drawn) => (await d.findAll({ type: 'Box' })).map(b => b.key ?? '').filter(k => ['map-card', 'header', 'now'].includes(k))
const isQuorumMap = (argv: readonly string[]) => /\/bin\/quorum-map$/.test(argv[0] ?? '')

test("a map's task shows a Map card above its Task card, and a task with no map shows none", async ($, on) => {
  // state.md names the map but not which of its tasks this is: no card, and quorum-map isn't run.
  const files = onMap('BUILDING', 'csv-everywhere', null)
  world(on, files)
  const runs: string[][] = []
  on('process.run', (_, e) => {
    runs.push([...e.argv])
    return { value: exited(0, '1\tBUILDING\texport-csv\t-\tExport\n2\tblocked\t-\t1\tImport\n3\tready\t-\t1,2\tAdd XLSX\n') }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(await look($, async p => p.find({ type: 'Box', key: 'map-card' }))).toBeUndefined()
  expect(runs.filter(isQuorumMap)).toEqual([])

  // Task 1 of the map: the card sits above the Task card, docked, with the title, the slug, the stepper and the line.
  await reload($, files, onMap('BUILDING'))
  await settle()
  expect(runs.filter(isQuorumMap).length).toBe(1)
  let d = await $.ui.mount(AT_100)
  expect(await cardOrder(d)).toEqual(['map-card', 'header', 'now'])
  const title = await boxText(d, 'map-card:title')
  // The Box's text joins the title's Text and the slug's.
  expect(title).toBe('Map · Export the sales rows everywherecsv-everywhere')
  expect(await boxText(d, 'map-card:stepper')).toBe('✓ Chart ● Tickets 2/4 in scope ○ Hand off ○ Tasks 0/3')
  expect((await d.findAll({ type: 'Box' })).filter(b => /^map-card:phase-\d$/.test(b.key ?? '')).length).toBe(4)
  expect(await boxText(d, 'map-task-line')).toBe('task 1 of 3 · Export the sales rows as CSV · next: 3 Add XLSX')
  expect(await boxText(d, 'map-task-line:0')).toBe('task 1 of 3 · Export the sales rows as CSV')
  expect(await boxText(d, 'map-task-line:1')).toBe(' · next: 3 Add XLSX')
  await d.unmount()
  // Above the prompt: the Now card, the Task card, then the Map card.
  d = await $.ui.mount(INLINE_100)
  expect(await cardOrder(d)).toEqual(['now', 'header', 'map-card'])
  await d.unmount()
  // At 50 columns the title is cut at the end and never runs into the slug.
  d = await $.ui.mount(ON_TERMINAL)
  const cut = await boxText(d, 'map-card:title')
  expect(cut).toMatch(/^Map · Export the sales rows ev…/)
  expect(cut).toMatch(/csv-everywhere$/)
  expect(cellWidth((cut ?? '').replace(/ *csv-everywhere$/, '')) + 1 + cellWidth('csv-everywhere')).toBeLessThanOrEqual(PANE.props.bodyColumns - 4)
  await d.unmount()

  // map_task beyond tasks.md's three tasks: just `task 4`.
  await reload($, files, onMap('BUILDING', 'csv-everywhere', 4))
  expect(await look($, async p => boxText(p, 'map-task-line'))).toBe('task 4')
  // No tasks.md: just `task 1`.
  await reload($, files, onMap('BUILDING', 'csv-everywhere', 1, { tasksMd: null }))
  expect(await look($, async p => boxText(p, 'map-task-line'))).toBe('task 1')

  // A title with typographic quotes and an astral letter at the cut's last cell: cut by cells, whole characters.
  const unicode = MAP_MD.replace('# Map: Export the sales rows everywhere', '# Map: Export — “quoted” rows 𝔼 everywhere for each region')
  await reload($, files, onMap('BUILDING', 'csv-everywhere', 1, { mapMd: unicode }))
  const odd = await look($, async p => boxText(p, 'map-card:title'))
  expect(odd?.startsWith('Map · Export — “quoted” rows 𝔼…')).toBe(true)
  expect(odd).toMatch(/csv-everywhere$/)
  expect(odd).not.toMatch(/\p{Cs}/u)

  // No map, and a map whose folder is missing: no card, and the same rows.
  await reload($, files, repo('BUILDING'))
  const plain = await look($, drawnRows)
  expect(plain.some(r => r.type === 'Box' && r.key === 'map-card')).toBe(false)
  await reload($, files, { ...repo('BUILDING'), '.tasks/export-csv/state.md': state('BUILDING', 'map: csv-everywhere\nmap_task: 1\n') })
  expect(await look($, drawnRows)).toEqual(plain)
})

test('a map state stored by the previous shape is dropped, not misread', async ($, on) => {
  // As the shape test above: each state.get answers what the engine holds, wrapped under an earlier tag once `old`
  // holds a value, and keeps the engine's version so a write still lands.
  const old: { task: unknown; mapstates: unknown } = { task: undefined, mapstates: undefined }
  const latest: { task: unknown; mapstates: unknown } = { task: undefined, mapstates: undefined }
  type Read = { value: { value: unknown; version: number } }
  const stand = (key: 'task' | 'mapstates', tag: string) => async (_: unknown, e: unknown, next: (e: unknown) => Promise<Read>) => {
    const r = await next(e)
    const stored = r.value.value as { value?: unknown } | undefined
    if (stored?.value !== undefined && stored.value !== null) latest[key] = stored.value
    return old[key] === undefined ? r : { value: { value: { shape: tag, value: old[key] }, version: r.value.version } }
  }
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.get', { plugin: 'quorum', key: 'mapstates' }, stand('mapstates', 'mapstates-0'))
  register('state.get', { plugin: 'quorum', key: 'task' }, stand('task', 'task-18'))
  const files = onMap('BUILDING')
  world(on, files)
  let answer = exited(0, '1\tmerged\tcsv-export\t-\tExport\n2\tblocked\t-\t1\tImport\n3\tready\t-\t1,2\tAdd XLSX\n')
  on('process.run', () => ({ value: answer }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const line = () => look($, async p => boxText(p, 'map-task-line'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  // A real result for the map, as the dashboard keeps it.
  expect(await line()).toBe('task 1 of 3 · Export the sales rows as CSV · next: 3 Add XLSX')
  const states = latest.mapstates
  const snapshot = latest.task
  expect(states).toMatchObject({ slug: 'csv-everywhere', states: { 1: 'merged' } })
  expect(snapshot).toBeDefined()

  // (a) That result stored under mapstates-0: declined, so after a reload the states are unknown, and the next run,
  // which fails, finds none to keep.
  old.mapstates = states
  answer = exited(1)
  await reload($, files, onMap('BUILDING'))
  await settle()
  expect(await line()).toMatch(/ · task states unknown$/)
  expect(await look($, async p => boxText(p, 'map-card:stepper'))).toMatch(/Tasks 0\/3$/)

  // (b) A task stored under task-18, with no task on disk: declined, so the band is the engine's.
  old.mapstates = undefined
  await reload($, files, { '.git/HEAD': 'ref: refs/heads/main\n' })
  old.task = snapshot
  await $.tool.call({ tool: 'Write', file_path: '/repo/.tasks/export-csv/state.md', content: '' })
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await band.find({ type: 'Text', text: /^ BUILDING $/ })).toBeUndefined()
  expect(await band.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
  await band.unmount()
})

test('task states come from quorum-map in the background, cached for two minutes, and a failed run keeps the last result', async ($, on) => {
  // The export-csv task is the map's task 2. Each quorum-map run waits until the test answers it.
  const files = onMap('BUILDING', 'csv-everywhere', 2)
  world(on, files, '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  // While `gate` is set, the next read of the stored states waits until the test opens it, so a lookup can be held
  // between its in-flight check and its run.
  let gate: { hit: () => void; open: Promise<void> } | null = null
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.get', { plugin: 'quorum', key: 'mapstates' }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<unknown>) => {
    const held = gate
    if (held) {
      gate = null
      held.hit()
      await held.open
    }
    return next(e)
  })
  type Run = { argv: readonly string[]; init: unknown; answer: (r: ReturnType<typeof exited> | Error) => Promise<void> }
  const runs: Run[] = []
  on('process.run', (_, e) => new Promise((resolve, reject) => {
    runs.push({
      argv: e.argv,
      init: e.init,
      answer: async r => {
        if (r instanceof Error) reject(r)
        else resolve({ value: r })
        await clock.settle()
      },
    })
  }))
  const STATES = exited(0, '1\tmerged\tcsv-old\t-\tExport\n2\tBUILDING\texport-csv\t1\tImport\n3\tready\t-\t1,2\tAdd XLSX\n9\tmerged\t-\t-\tGone\n')
  const card = () => look($, async p => ({ stepper: await boxText(p, 'map-card:stepper') ?? '', line: await boxText(p, 'map-task-line') ?? '' }))
  // A refresh, or a reload of the files, then what it started in the background, up to a pending run.
  const refresh = async () => {
    await $.tool.call({ tool: 'Bash', command: 'quorum-state get status' })
    await clock.settle()
  }
  const swap = async (next: Record<string, string>) => {
    await reload($, files, next)
    await clock.settle()
  }
  const withStatus = (status: string) => onMap(status, 'csv-everywhere', 2)
  // Each task row's lead and mark, and its second line, with the list opened if it's folded.
  const taskLines = async () => {
    const p = await $.ui.mount(ON_TERMINAL)
    if ((await p.find({ type: 'Button', key: 'export-csv:maptasks' }))?.text.startsWith('▸')) await p.press({ key: 'export-csv:maptasks' })
    const out = await Promise.all([1, 2, 3].map(async n => [(await boxText(p, `export-csv:maptask:${n}`))?.slice(0, 4), await boxText(p, `export-csv:maptask:${n}:sub`)]))
    await p.unmount()
    return out
  }

  // A session start runs it once, in the background: the hook returns while the run is pending.
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await clock.settle()
  expect(runs.length).toBe(1)
  expect(isQuorumMap(runs[0]?.argv ?? [])).toBe(true)
  expect(runs[0]?.argv.slice(1)).toEqual(['--map', 'csv-everywhere', 'tasks'])
  expect(runs[0]?.init).toEqual({ cwd: '/repo', env: { CLAUDE_PROJECT_DIR: '/repo' }, timeoutMs: 15_000 })
  // With no states yet the line says so; a refresh while the run is in flight starts none.
  expect((await card()).line).toBe('task 2 of 3 · Import the rows back · task states unknown')
  // With no states the task rows show no state word and no mark.
  expect(await taskLines()).toEqual([['    ', '    MEDIUM'], ['    ', '    MEDIUM'], ['    ', '    LOW']])
  await refresh()
  expect(runs.length).toBe(1)
  await runs[0]?.answer(STATES)
  // Task 9 isn't in tasks.md, so it isn't counted: 1 of 3 merged.
  expect(await card()).toEqual({ stepper: '✓ Chart ● Tickets 2/4 in scope ○ Hand off ○ Tasks 1/3', line: 'task 2 of 3 · Import the rows back · next: 3 Add XLSX' })
  // The rows read each task's state from the result.
  expect(await taskLines()).toEqual([['  ✓ ', '    merged · MEDIUM'], ['  ○ ', '    building · MEDIUM'], ['  ○ ', '    ready · LOW']])

  // Within 2 minutes nothing runs; at 2 minutes it runs again.
  await clock.advance(60_000)
  await refresh()
  expect(runs.length).toBe(1)
  await clock.advance(60_000)
  await refresh()
  expect(runs.length).toBe(2)
  // A blocked task waits on its blockers not merged.
  await runs[1]?.answer(exited(0, '1\tready\t-\t-\tExport\n2\tblocked\texport-csv\t1\tImport\n3\tblocked\t-\t1,2\tAdd XLSX\n'))
  expect(await taskLines()).toEqual([['  ○ ', '    ready · MEDIUM'], ['  ○ ', '    after task 1 · MEDIUM'], ['  ○ ', '    after task 1, 2 · LOW']])

  // A status change of the task on show runs it at once.
  await swap(withStatus('IN_REVIEW'))
  expect(runs.length).toBe(3)
  await runs[2]?.answer(STATES)
  // A status change while a run is in flight starts one more run when it ends.
  await swap(withStatus('BUILDING'))
  expect(runs.length).toBe(4)
  await swap(withStatus('IN_REVIEW'))
  expect(runs.length).toBe(4)
  // A minute on, so the queued run's attempt is stamped later than runs[3]'s.
  await clock.advance(60_000)
  await runs[3]?.answer(STATES)
  expect(runs.length).toBe(5)

  // A non-zero exit keeps the states and stamps the attempt: a minute later nothing runs, though it's two minutes
  // since runs[3] began.
  await runs[4]?.answer(exited(1))
  expect(await card()).toEqual({ stepper: '✓ Chart ● Tickets 2/4 in scope ○ Hand off ○ Tasks 1/3', line: 'task 2 of 3 · Import the rows back · next: 3 Add XLSX' })
  await clock.advance(60_000)
  await refresh()
  expect(runs.length).toBe(5)
  // So does a rejection (a timeout, or no such program).
  await clock.advance(60_000)
  await refresh()
  expect(runs.length).toBe(6)
  await runs[5]?.answer(new Error('timed out'))
  expect((await card()).stepper).toBe('✓ Chart ● Tickets 2/4 in scope ○ Hand off ○ Tasks 1/3')
  await clock.advance(60_000)
  await refresh()
  expect(runs.length).toBe(6)

  // Another map: csv-everywhere's states don't read as beta's. While beta's run is pending its tasks are unknown.
  const beta = MAP_MD.replace('# Map: Export the sales rows everywhere', '# Map: Beta')
  await swap({ ...onMap('IN_REVIEW', 'beta', 2, { mapMd: beta }), ...mapFiles() })
  expect(runs.length).toBe(7)
  expect(runs[6]?.argv.slice(1)).toEqual(['--map', 'beta', 'tasks'])
  expect(await card()).toEqual({ stepper: '✓ Chart ● Tickets 2/4 in scope ○ Hand off ○ Tasks 0/3', line: 'task 2 of 3 · Import the rows back · task states unknown' })
  await runs[6]?.answer(exited(0, ''))

  // No task on show, and this session's map-session marker: the same runs, for the map it names.
  await swap({ '.git/HEAD': 'ref: refs/heads/main\n', ...mapFiles(), '.tasks/.map-sessions/sess-a': 'csv-everywhere\n' })
  expect(runs.length).toBe(8)
  expect(runs[7]?.argv.slice(1)).toEqual(['--map', 'csv-everywhere', 'tasks'])
  await refresh()
  expect(runs.length).toBe(8)
  await runs[7]?.answer(STATES)
  await clock.advance(60_000)
  await refresh()
  expect(runs.length).toBe(8)
  await clock.advance(60_000)
  await refresh()
  expect(runs.length).toBe(9)
  await runs[8]?.answer(STATES)

  // Past the 2 minutes, a second lookup starts while the first still awaits the stored states: only one runs.
  await clock.advance(120_000)
  let open = () => {}
  const hit = new Promise<void>(resolve => { gate = { hit: resolve, open: new Promise<void>(o => { open = o }) } })
  await $.tool.call({ tool: 'Bash', command: 'quorum-state get status' })
  await hit
  await $.tool.call({ tool: 'Bash', command: 'quorum-state get status' })
  open()
  await clock.settle()
  expect(runs.length).toBe(10)
  await runs[9]?.answer(STATES)
  expect(runs.length).toBe(10)
})

// ---- The Map card's task list

const MAP_TASKS = 'export-csv:maptasks'
const MAP_KEY = 'key: the dots are Spec, Plan, Build, Review, Blind test, PR · – skipped'
// `quorum-map tasks`' stdout for the three tasks of TASKS_MD, in these states.
const tasksOut = (s1: string, s2: string, s3: string) => `1\t${s1}\texport-csv\t-\tExport\n2\t${s2}\t-\t1\tImport\n3\t${s3}\t-\t1,2\tAdd XLSX\n`
// A task row (a Button when it opens, else a Box): its text, label, and each part's text and look.
async function taskRow(d: Drawn, n: number) {
  const key = `export-csv:maptask:${n}`
  const row = (await d.find({ type: 'Button', key })) ?? (await d.find({ type: 'Box', key }))
  if (!row) return undefined
  const parts = (((row.children[0] as Part | undefined)?.children ?? []) as Part[]).map(p => ({ text: p.children.join(''), color: p.props?.color, bold: p.props?.bold }))
  return { type: row.type, text: row.text, label: row.props?.label, parts, sub: await boxText(d, `${key}:sub`) }
}
// The task rows drawn, by key.
const taskKeys = async (d: Drawn) => [...await d.findAll({ type: 'Box' }), ...await d.findAll({ type: 'Button' })].map(x => x.key ?? '').filter(k => /:maptask:\d+$/.test(k))

test("the map's task list folds during a task, opens at a hand-off, and shows each task's dots, state and footprint", async ($, on) => {
  // Every hook goes in before the first $ call. mapstates reads as stored under an earlier shape while `old` holds a
  // value, keeping the engine's version so a write still lands.
  // `stored`: the value the engine holds.
  let old: unknown
  let stored = null as MapStates | null
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.get', { plugin: 'quorum', key: 'mapstates' }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<{ value: { value: unknown; version: number } }>) => {
    const r = await next(e)
    stored = (r.value.value as { value?: MapStates | null } | undefined)?.value ?? stored
    return old === undefined ? r : { value: { value: { shape: 'mapstates-0', value: old }, version: r.value.version } }
  })
  // The export-csv task is the map's task 1, with a recorded change.
  const withList = (status: string, more: Record<string, string> = {}) => ({ ...onMap(status), [LIST]: filesTsv([fileRow('M', '3', '1', 'app/report.py', '1')]), ...more })
  const files = withList('BUILDING')
  const seen = world(on, files, '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  // Each quorum-map run waits until the test answers it.
  const runs: { argv: readonly string[]; answer: (stdout: string) => Promise<void> }[] = []
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return new Promise(resolve => {
      runs.push({ argv: e.argv, answer: async stdout => { resolve({ value: exited(0, stdout) }); await clock.settle() } })
    })
  })
  const refresh = async () => {
    await $.tool.call({ tool: 'Bash', command: 'quorum-state get status' })
    await clock.settle()
  }
  const swap = async (next: Record<string, string>) => {
    await reload($, files, next)
    await clock.settle()
  }
  // The next run, two minutes on, answered with `stdout`.
  const rerun = async (stdout: string) => {
    const n = runs.length
    await clock.advance(120_000)
    await refresh()
    expect(runs.length).toBe(n + 1)
    await runs[n]?.answer(stdout)
  }
  const wide = async <T,>(read: (d: Drawn) => Promise<T>) => {
    const d = await $.ui.mount(AT_100)
    const out = await read(d)
    await d.unmount()
    return out
  }
  const list = (d: Drawn) => d.find({ type: 'Button', key: MAP_TASKS })
  // Whether the list is open: its glyph, and whether any task row is drawn.
  const isOpen = () => wide(async d => {
    const text = (await list(d))?.text ?? ''
    const keys = await taskKeys(d)
    expect(text.startsWith('▾') ? keys.length : 0).toBe(keys.length)
    return text.startsWith('▾')
  })
  const press = async (key: string) => {
    const d = await $.ui.mount(AT_100)
    await d.press({ key })
    await d.unmount()
  }
  const mark = (row: Awaited<ReturnType<typeof taskRow>>) => row?.parts[1]
  const start = async () => {
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await clock.settle()
  }

  // During Build the list is folded to one row.
  await start()
  expect(runs.length).toBe(1)
  let d = await $.ui.mount(AT_100)
  expect((await list(d))?.text).toBe('▸ Tasks  0 of 3 merged')
  expect((await list(d))?.props?.label).toBe('Tasks, 0 of 3 merged, folded')
  expect(await taskKeys(d)).toEqual([])
  // A press opens it: the key line, then a row per task. With no states yet, no row has a state word or mark.
  await d.press({ key: MAP_TASKS })
  expect((await list(d))?.text).toBe('▾ Tasks  0 of 3 merged')
  expect((await list(d))?.props?.label).toBe('Tasks, 0 of 3 merged, open')
  expect(await boxText(d, 'export-csv:maptasks-key')).toBe(MAP_KEY)
  expect(await taskKeys(d)).toEqual(['export-csv:maptask:1', 'export-csv:maptask:2', 'export-csv:maptask:3'])
  expect((await taskRow(d, 1))?.text).toMatch(/^ {4}1 Export the sales rows as CSV +✓✓●○○○ Build +$/)
  expect((await taskRow(d, 1))?.sub).toBe('    MEDIUM · 1 file · +3 −1 · 1 important · 1 nit')
  expect((await taskRow(d, 3))?.sub).toBe('    LOW')
  // At 70 columns the key wraps, and `· – skipped` goes onto the next line whole: `skipped` never sits alone.
  await d.unmount()
  const narrow = await $.ui.mount({ ...ON_TERMINAL, props: { ...PANE.props, bodyColumns: 70 } })
  expect(await boxText(narrow, 'export-csv:maptasks-key')).toBe('key: the dots are Spec, Plan, Build, Review, Blind test, PR')
  expect(await boxText(narrow, 'export-csv:maptasks-key-1')).toBe('     · – skipped')
  await narrow.unmount()
  d = await $.ui.mount(AT_100)
  // A second press folds it again, and the choice is stored.
  await d.press({ key: MAP_TASKS })
  expect((await list(d))?.text).toBe('▸ Tasks  0 of 3 merged')
  await d.unmount()

  // The first result only records the ready set.
  await runs[0]?.answer(tasksOut('BUILDING', 'blocked', 'blocked'))
  expect(await isOpen()).toBe(false)
  // Task 3 turns ready between two results: a hand-off, so the folded list opens by itself.
  await rerun(tasksOut('BUILDING', 'blocked', 'ready'))
  expect(await isOpen()).toBe(true)
  d = await $.ui.mount(AT_100)
  // The task on show: bold, no lead since it doesn't open, its dots and current stage, and its footprint.
  const one = await taskRow(d, 1)
  expect(one?.type).toBe('Box')
  expect(one?.text).toMatch(/^ {2}○ 1 Export the sales rows as CSV +✓✓●○○○ Build +$/)
  expect(cellWidth(one?.text ?? '')).toBe(AT_100.props.bodyColumns - 4)
  expect(one?.parts.find(p => p.text.startsWith('1 Export'))?.bold).toBe(true)
  expect(mark(one)).toMatchObject({ text: '○', color: 'inactive' })
  expect(one?.sub).toBe('    building · MEDIUM · 1 file · +3 −1 · 1 important · 1 nit')
  // Task 2 waits on task 1; task 3 is ready, and as a LOW task its fifth dot is skipped.
  const two = await taskRow(d, 2)
  expect(two?.text).toMatch(/^ {2}○ 2 Import the rows back +○○○○○○ +$/)
  expect(two?.parts.find(p => p.text.startsWith('2 Import'))?.bold).toBeFalsy()
  expect(mark(two)).toMatchObject({ text: '○', color: 'inactive' })
  expect(two?.sub).toBe('    after task 1 · MEDIUM')
  const three = await taskRow(d, 3)
  expect(three?.text).toMatch(/^ {2}○ 3 Add XLSX +○○○○–○ +$/)
  expect(mark(three)).toMatchObject({ text: '○', color: 'inactive' })
  expect(three?.sub).toBe('    ready · LOW')
  await d.unmount()
  // A press after that keeps it folded, across results that change nothing, until the next such change.
  await press(MAP_TASKS)
  expect(await isOpen()).toBe(false)
  await rerun(tasksOut('BUILDING', 'blocked', 'ready'))
  expect(await isOpen()).toBe(false)
  await rerun(tasksOut('BUILDING', 'blocked', 'blocked'))
  expect(await isOpen()).toBe(false)
  await rerun(tasksOut('BUILDING', 'blocked', 'ready'))
  expect(await isOpen()).toBe(true)

  // A reload: the first run after a session start answers task 3 blocked, and the next one after another session
  // start answers it ready. The start forgot the ready set, so that only records it, and the list stays folded.
  await clock.advance(120_000)
  await start()
  expect(runs.length).toBe(6)
  await runs[5]?.answer(tasksOut('BUILDING', 'blocked', 'blocked'))
  expect(await isOpen()).toBe(false)
  await start()
  expect(runs.length).toBe(6)
  await clock.advance(120_000)
  await swap(withList('BUILDING'))
  expect(runs.length).toBe(7)
  expect(runs[6]?.argv.slice(1)).toEqual(['--map', 'csv-everywhere', 'tasks'])
  await runs[6]?.answer(tasksOut('BUILDING', 'blocked', 'ready'))
  expect(await isOpen()).toBe(false)

  // A value stored under mapstates-0 with task 3 blocked, tried just now, is dropped: with no attempt time a run starts
  // at once, and its ready task 3 is only recorded. Read again, the stored states are this run's, and the list stays
  // folded. Misread, the run would wait, and task 3 turning ready would open the list.
  expect(stored?.triedAt).toBeGreaterThan(0)
  old = { ...stored, states: { 1: 'BUILDING', 2: 'blocked', 3: 'blocked' }, ready: [], isHandoff: false }
  await refresh()
  expect(runs.length).toBe(8)
  await runs[7]?.answer(tasksOut('BUILDING', 'blocked', 'ready'))
  old = undefined
  expect(await isOpen()).toBe(false)
  expect(await wide(async x => boxText(x, 'map-task-line'))).toBe('task 1 of 3 · Export the sales rows as CSV · next: 3 Add XLSX')

  // While the task waits on the person at the PR handoff, the list starts open; a press folds it, kept after a reload.
  await swap(withList('AWAITING-HUMAN'))
  expect(runs.length).toBe(9)
  await runs[8]?.answer(tasksOut('AWAITING-HUMAN', 'blocked', 'ready'))
  expect(await isOpen()).toBe(true)
  d = await $.ui.mount(AT_100)
  expect(mark(await taskRow(d, 1))).toMatchObject({ text: '◆', color: 'warning' })
  // With no pr.md yet, its PR stage is next, and the second line says so.
  expect((await taskRow(d, 1))?.sub).toMatch(/^ {4}your move · PR next · MEDIUM · /)
  await d.unmount()
  await press(MAP_TASKS)
  expect(await isOpen()).toBe(false)
  await swap(withList('AWAITING-HUMAN'))
  expect(runs.length).toBe(9)
  expect(await isOpen()).toBe(false)
  await press(MAP_TASKS)
  expect(await isOpen()).toBe(true)

  // Each state's word and mark. In review with no agent running: ○; a halted task ✗; unknown: no word or mark.
  await swap(withList('IN_REVIEW'))
  expect(runs.length).toBe(10)
  await runs[9]?.answer(tasksOut('IN_REVIEW', 'HALTED', 'unknown'))
  d = await $.ui.mount(AT_100)
  expect(mark(await taskRow(d, 1))).toMatchObject({ text: '○', color: 'inactive' })
  expect((await taskRow(d, 1))?.sub).toMatch(/^ {4}in review · MEDIUM · /)
  expect(mark(await taskRow(d, 2))).toMatchObject({ text: '✗', color: 'error' })
  expect((await taskRow(d, 2))?.sub).toBe('    halted · MEDIUM')
  expect((await taskRow(d, 3))?.text.slice(0, 4)).toBe('    ')
  expect((await taskRow(d, 3))?.sub).toBe('    LOW')
  await d.unmount()
  // With an agent running, the task on show's row is ●; another task in review stays ○, since the agents atom
  // records no task. A merged LOW task: every dot done but its skipped blind test, and `done`.
  await $.agent.spawn({ tool_use_id: 'b1', prompt: 'Fix round 2', description: 'b1', subagentType: 'quorum:builder', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  seen.live.push('b1')
  await rerun(tasksOut('IN_REVIEW', 'IN_REVIEW', 'merged'))
  d = await $.ui.mount(AT_100)
  expect(mark(await taskRow(d, 1))).toMatchObject({ text: '●', color: 'claude' })
  expect(mark(await taskRow(d, 2))).toMatchObject({ text: '○', color: 'inactive' })
  expect((await taskRow(d, 2))?.sub).toBe('    in review · MEDIUM')
  expect(mark(await taskRow(d, 3))).toMatchObject({ text: '✓', color: 'success' })
  expect((await taskRow(d, 3))?.text).toMatch(/ ✓✓✓✓–✓ done +$/)
  expect((await taskRow(d, 3))?.sub).toBe('    merged · LOW')
  await d.unmount()
  // Another task waiting on the person: your move, ◆. Task 3 turning ready opens the list as a hand-off.
  seen.live.length = 0
  await finish($, 'b1')
  await rerun(tasksOut('IN_REVIEW', 'AWAITING-HUMAN', 'ready'))
  d = await $.ui.mount(AT_100)
  expect(mark(await taskRow(d, 1))).toMatchObject({ text: '○', color: 'inactive' })
  expect(mark(await taskRow(d, 2))).toMatchObject({ text: '◆', color: 'warning' })
  expect((await taskRow(d, 2))?.sub).toBe('    your move · MEDIUM')
  await d.unmount()

  // Task 2 merged, from its own worktree, with a PR, a recorded change, and a finding kept at its worktree's path.
  // Its row opens to its file tree, read with its own roots, so the finding sits under src/.
  const importTask = {
    '.tasks/csv-import/state.md': '---\nslug: csv-import\nrisk: MEDIUM\nstatus: AWAITING-HUMAN\nround: 1\nmap: csv-everywhere\nmap_task: 2\nworktree: /wt/csv-import\npr: https://github.com/acme/app/pull/55\n---\n',
    '.tasks/csv-import/files.tsv': filesTsv([fileRow('A', '12', '0', 'src/a.ts')]),
    '.tasks/csv-import/review/round-1/survivors.md': survivorsMd(impAt('/wt/csv-import/src/a.ts:3')),
  }
  await swap(withList('IN_REVIEW', importTask))
  await rerun(tasksOut('IN_REVIEW', 'merged', 'ready'))
  d = await $.ui.mount(AT_100)
  expect((await list(d))?.text).toBe('▾ Tasks  1 of 3 merged')
  expect((await partOf(d, MAP_TASKS, '1'))?.props?.color).toBeUndefined()
  const merged = await taskRow(d, 2)
  expect(merged?.type).toBe('Button')
  expect(merged?.text).toMatch(/^▸ ✓ 2 Import the rows back +✓✓✓✓✓✓ done +$/)
  expect(merged?.label).toBe('Task 2, Import the rows back, merged, done, MEDIUM, folded')
  expect(merged?.sub).toBe('    merged · PR #55 · MEDIUM · 1 file · +12 · 1 important')
  expect((await treeButtons(d)).some(b => b.key?.startsWith('csv-import:tree:'))).toBe(false)
  await d.press({ key: 'export-csv:maptask:2' })
  expect((await taskRow(d, 2))?.text.startsWith('▾ ✓ 2 Import')).toBe(true)
  expect((await taskRow(d, 2))?.label).toBe('Task 2, Import the rows back, merged, done, MEDIUM, open')
  const tree = (await treeButtons(d)).map(b => b.key ?? '').filter(k => k.startsWith('csv-import:'))
  expect(tree.some(k => k.startsWith('csv-import:tree:src/'))).toBe(true)
  expect(tree.some(k => k.includes('/wt/'))).toBe(false)
  // The task on show never opens: its row stays a Box.
  expect((await taskRow(d, 1))?.type).toBe('Box')
  await d.unmount()
  // Task 2's fix changed a.ts after round 1 voted (its list names a round sha and is newer than survivors.md): its row
  // and its open tree count the kept finding as awaiting re-review, as the Task card does, not as important.
  const fixed = filesTsv([fileRow('A', '12', '0', 'src/a.ts', '-', '1')], { since: 'def456' })
  await swap(withList('IN_REVIEW', { ...importTask, '.tasks/csv-import/files.tsv': fixed }))
  d = await $.ui.mount(AT_100)
  expect((await taskRow(d, 2))?.sub).toBe('    merged · PR #55 · MEDIUM · 1 file · +12 · 1 awaiting re-review')
  expect(await boxText(d, 'csv-import:tree-key-0')).toBe('key: ↻ awaiting re-review')
  await d.unmount()
  // Every task merged: M in success.
  await rerun(tasksOut('merged', 'merged', 'merged'))
  d = await $.ui.mount(AT_100)
  expect((await list(d))?.text).toBe('▾ Tasks  3 of 3 merged')
  expect((await partOf(d, MAP_TASKS, '3'))?.props?.color).toBe('success')
  expect((await list(d))?.props?.label).toBe('Tasks, 3 of 3 merged, open')
  await d.unmount()

  // In a map session the map takes the pane and the task's Now card isn't drawn, so the task on show, finished
  // with a recorded change, opens to its file tree from its row.
  await swap({ ...withList('AWAITING-HUMAN'), '.tasks/.map-sessions/sess-a': 'csv-everywhere\n' })
  await runs.at(-1)?.answer(tasksOut('AWAITING-HUMAN', 'merged', 'merged'))
  d = await $.ui.mount(AT_100)
  const shownKey = `${MAP_SCOPE}:maptask:1`
  expect((await d.find({ type: 'Button', key: shownKey }))?.props.label).toBe('Task 1, Export the sales rows as CSV, your move, PR next, MEDIUM, folded')
  expect((await treeButtons(d)).some(b => b.key?.startsWith('export-csv:tree:'))).toBe(false)
  await d.press({ key: shownKey })
  expect((await treeButtons(d)).some(b => b.key?.startsWith('export-csv:tree:app/'))).toBe(true)
  await d.unmount()
})

test("the task breakdown's review expects architecture and patterns, and security for a HIGH task or its reply", () => {
  const roles = (risk: string, files: Record<string, string> = {}) => roundReviewers('breakdown', risk, files).map(r => r.role)
  expect(roles('MEDIUM')).toEqual(['architecture', 'patterns'])
  expect(roles('MEDIUM', { 'security.md': NOTHING_KEPT })).toEqual(['architecture', 'patterns', 'security'])
  expect(roles('HIGH')).toEqual(['architecture', 'patterns', 'security'])
  // The breakdown review runs no logic reviewer, so a stray logic.md adds nothing.
  expect(roles('MEDIUM', { 'logic.md': SURVIVORS })).toEqual(['architecture', 'patterns'])
  expect(roundReviewers('breakdown', 'MEDIUM', { 'patterns.md': SURVIVORS })[1]?.findings).toEqual({ important: 1, nit: 1, preExisting: 0 })
})

// ---- The map session's pane

const MAP_SCOPE = 'map-csv-everywhere'
const MAP_BAND = { ...BAND, surface: 'terminal' } as const
// TICKET_FILES as the demo has them: 04 a claimed grilling ticket, waiting on the user.
const DEMO_LIKE = ticketsWith({}, { '04': 'grilling' })
// A ticket file, NN-<name>.md's text.
const ticketMd = (title: string, type: string, blockedBy: string, status: string, extra = '') =>
  `# ${title}\n\nType: ${type}\nBlocked by: ${blockedBy}\nStatus: ${status}\n${extra}\n## Question\n\nWhy ${title}?\n`
// The map Now card's title, its `map-now:title-<i>` Boxes joined with a space, and its body lines.
const mapNowTitle = async (d: Drawn) => (await d.findAll({ type: 'Box' })).filter(b => /^map-now:title-\d+$/.test(b.key ?? '')).map(b => b.text).join(' ')
const mapNowLines = async (d: Drawn) => (await d.findAll({ type: 'Box' })).filter(b => /^map-now:line-\d+$/.test(b.key ?? '')).map(b => b.text)
const ticketKey = (n: string) => `${MAP_SCOPE}:ticket:${n}`
// The ticket rows drawn, by number, in drawn order; a ticket's detail lines; its label.
const ticketNs = async (d: Drawn) => (await d.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => /:ticket:\d\d$/.test(k)).map(k => k.slice(-2))
const ticketText = async (d: Drawn, n: string) => (await d.find({ type: 'Button', key: ticketKey(n) }))?.text
const ticketLabel = async (d: Drawn, n: string) => (await d.find({ type: 'Button', key: ticketKey(n) }))?.props.label as string | undefined
const ticketMore = async (d: Drawn, n: string) => (await d.findAll({ type: 'Box' })).filter(b => (b.key ?? '').startsWith(`${ticketKey(n)}:more-`)).map(b => b.text)
// The spaces a ticket row puts between its mark's space and its number: 2 per level.
const indentOf = (row: string | undefined) => /^[▸▾] \S ( *)\d\d /.exec(row ?? '')?.[1]?.length
const RESEARCHER = { tool_use_id: 'r1', prompt: 'Research ticket 02', description: 'r1', subagentType: 'quorum:researcher', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' as const }, background: false, fork: false }

test("this session's map session marker makes the map take the pane, and another session's doesn't", async ($, on) => {
  const files: Record<string, string> = inSession()
  const mtimes: Record<string, number> = {}
  const seen = world(on, files, '/repo', mtimes)
  on('process.run', () => { throw new Error('quorum-map: not run in this test') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()

  // No task: the map takes the pane, which opens by itself, with the Map card, the Now card, Tickets and Decisions.
  expect(quorumOpens(seen)).toBe(1)
  let d = await $.ui.mount(ON_TERMINAL)
  for (const key of ['map-card', 'map-now']) expect(await d.find({ type: 'Box', key })).toBeDefined()
  for (const key of [`${MAP_SCOPE}:tickets`, `${MAP_SCOPE}:decisions`]) expect(await d.find({ type: 'Button', key })).toBeDefined()
  expect(await d.find({ type: 'Box', key: 'empty' })).toBeUndefined()
  await d.unmount()

  // A task on show, waiting on the user: the map still takes the pane, and that task is the first of Other tasks,
  // ahead of a newer one.
  const csvExport = {
    '.git/HEAD': 'ref: refs/heads/feat/csv-export\n',
    '.tasks/csv-export/state.md': state('AWAITING-HUMAN', 'map: csv-everywhere\nmap_task: 1\n'),
    '.tasks/import-xls/state.md': state('BUILDING'),
  }
  mtimes['.tasks/import-xls/state.md'] = 5
  await reload($, files, { ...inSession(), ...csvExport })
  d = await $.ui.mount(ON_TERMINAL)
  expect(await d.find({ type: 'Box', key: 'map-now' })).toBeDefined()
  expect(await d.find({ type: 'Box', key: 'header' })).toBeUndefined()
  await d.press({ key: 'toggle-tasks' })
  const others = (await d.findAll({ type: 'Text' })).map(x => x.text).filter(x => /^(csv-export|import-xls)\s/.test(x))
  expect(others.map(o => o.split(' ')[0])).toEqual(['csv-export', 'import-xls'])
  expect(others[0]).toMatch(/^csv-export\s+AWAITING-HUMAN · MEDIUM/)
  await d.unmount()

  // The marker goes: the task's pane returns.
  const withTask: Record<string, string> = { ...inSession(), ...csvExport }
  delete withTask['.tasks/.map-sessions/sess-a']
  await reload($, files, withTask)
  d = await $.ui.mount(ON_TERMINAL)
  expect(await d.find({ type: 'Box', key: 'header' })).toBeDefined()
  expect(await d.find({ type: 'Box', key: 'map-now' })).toBeUndefined()
  await d.unmount()

  // Another session's marker (one a crashed session left), or this session's naming a missing map: nothing here.
  for (const marker of [{ '.tasks/.map-sessions/sess-b': 'csv-everywhere\n' }, { '.tasks/.map-sessions/sess-a': 'no-such-map\n' }] as Record<string, string>[]) {
    await reload($, files, { '.git/HEAD': 'ref: refs/heads/main\n', ...mapFiles(), ...marker })
    d = await $.ui.mount(ON_TERMINAL)
    expect(await d.find({ type: 'Box', key: 'empty' })).toBeDefined()
    expect(await d.find({ type: 'Box', key: 'map-now' })).toBeUndefined()
    await d.unmount()
  }

  // quorum-map claims 04, with no .tasks/ in the command and no turn end: the pane reads the claim at once.
  const asGrilling = (status: string) => ticketsWith({ '04': status }, { '04': 'grilling' })
  await reload($, files, inSession({ tickets: asGrilling('open') }))
  expect(await look($, mapNowTitle)).not.toContain('answer ticket 04')
  files[`${MAP_DIR}/tickets/04-where-the-export-button-goes.md`] = asGrilling('claimed')['04-where-the-export-button-goes.md'] ?? ''
  await $.tool.call({ tool: 'Bash', command: 'quorum-map --map csv-everywhere claim 04' })
  expect(await look($, mapNowTitle)).toBe('Now · ◆ waiting for you · answer ticket 04')
})

test('in a map session the band shows a MAP badge with the phase dots', async ($, on) => {
  const files: Record<string, string> = inSession({ tickets: DEMO_LIKE })
  world(on, files)
  on('process.run', () => { throw new Error('quorum-map: not run in this test') })
  // With no map session the band leaves the row to the engine, which draws this.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const band = async () => {
    const d = await $.ui.mount(MAP_BAND)
    const texts = await d.findAll({ type: 'Text' })
    const out = {
      texts: texts.map(x => x.text).slice(0, 3),
      badge: texts.find(x => x.text === ' MAP ')?.props.backgroundColor,
      buttons: (await d.findAll({ type: 'Button' })).map(b => b.props.label),
    }
    await d.unmount()
    return out
  }

  // A claimed grilling ticket: the badge is amber, then the slug, the four phase dots and the phase.
  expect(await band()).toEqual({ texts: [' MAP ', 'csv-everywhere', '✓◆○○ Tickets 2/4 in scope'], badge: 'warning', buttons: ['Dashboard'] })
  // Tasks, with the breakdown waiting for approval: amber.
  const closed = ticketsWith({ '04': 'out-of-scope', '05': 'out-of-scope' })
  await reload($, files, inSession({ tickets: closed }, { [`${MAP_DIR}/tasks-review/round-1/votes.md`]: NOTHING_KEPT }))
  expect(await band()).toEqual({ texts: [' MAP ', 'csv-everywhere', '✓✓✓◆ Tasks 0/3'], badge: 'warning', buttons: ['Dashboard'] })
  // Only a research ticket claimed: the accent colour.
  await reload($, files, inSession({ tickets: ticketsWith({ '02': 'claimed', '04': 'open' }) }))
  expect(await band()).toEqual({ texts: [' MAP ', 'csv-everywhere', '✓●○○ Tickets 1/4 in scope'], badge: 'claude', buttons: ['Dashboard'] })
  // The marker goes: the engine's row again.
  const gone = inSession()
  delete gone['.tasks/.map-sessions/sess-a']
  await reload($, files, gone)
  expect((await band()).texts).toEqual(['engine'])
})

test("the map's Now card says what the session is doing in each phase", async ($, on) => {
  const files: Record<string, string> = inSession({ tickets: null })
  world(on, files)
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return { value: exited(0, tasksOut('ready', 'blocked', 'ready')) }
  })
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const now = async () => {
    const d = await $.ui.mount(ON_TERMINAL)
    const out = {
      title: await mapNowTitle(d),
      lines: await mapNowLines(d),
      border: (await d.find({ type: 'Box', key: 'map-now' }))?.props.borderColor,
    }
    await d.unmount()
    return out
  }
  const titleBoxes = () => look($, async d => (await d.findAll({ type: 'Box' })).filter(b => /^map-now:title-\d+$/.test(b.key ?? '')).length)

  // Chart: no tickets yet.
  expect(await now()).toEqual({ title: 'Now · charting the map', lines: [], border: 'claude' })
  // A claimed grilling ticket waits on the user: amber, and the ticket's title and question.
  await reload($, files, inSession({ tickets: DEMO_LIKE }))
  expect(await now()).toEqual({
    title: 'Now · ◆ waiting for you · answer ticket 04',
    lines: ['Where the export button goes', 'Where on the page does the button sit?'],
    border: 'warning',
  })
  // At 44 columns the title wraps with `ticket 04` whole, so the number never sits alone on a line.
  const at44 = await $.ui.mount({ ...ON_TERMINAL, props: { ...PANE.props, bodyColumns: 44 } })
  expect((await at44.findAll({ type: 'Box' })).filter(b => /^map-now:title-\d+$/.test(b.key ?? '')).map(b => b.text))
    .toEqual(['Now · ◆ waiting for you · answer', 'ticket 04'])
  await at44.unmount()
  // A prototype: the title doesn't fit beside `Now · ` at 50 columns, so it wraps whole onto two lines.
  await reload($, files, inSession({ tickets: ticketsWith({}, { '04': 'prototype' }) }))
  expect((await now()).title).toBe('Now · ◆ waiting for you · pick a variant for ticket 04')
  expect(await titleBoxes()).toBe(2)
  // Nothing claimed: between tickets, and how many are ready (02 and 04; 05 waits on 04).
  await reload($, files, inSession({ tickets: ticketsWith({ '02': 'open', '04': 'open' }) }))
  expect(await now()).toEqual({ title: 'Now · between tickets', lines: ['2 ready'], border: 'claude' })

  // Hand off: every ticket closed, the breakdown being written, then reviewed.
  const closed = ticketsWith({ '04': 'out-of-scope', '05': 'out-of-scope' })
  await reload($, files, inSession({ tickets: closed }))
  expect(await now()).toEqual({ title: 'Now · hand off · writing the task breakdown', lines: [], border: 'claude' })
  const review = `${MAP_DIR}/tasks-review/round-1`
  await reload($, files, inSession({ tickets: closed }, { [`${review}/architecture.md`]: NOTHING_KEPT }))
  let n = await now()
  expect(n.title).toBe('Now · hand off · reviewing the task breakdown')
  expect(n.lines.length).toBe(3)
  expect(n.lines[0]).toMatch(/^✓ Architecture & drift\s+clean$/)
  expect(n.lines[1]).toMatch(/^○ Patterns\s+waiting$/)
  expect(n.lines[2]).toMatch(/^○ Verifier vote\s+waiting$/)
  // A security reviewer that runs joins the breakdown's roster before it replies.
  await spawnPrompted($, 's1', 'quorum:security-reviewer', `Report file: ${review}/security.md`)
  n = await now()
  expect(n.lines.length).toBe(4)
  expect(n.lines[2]).toMatch(/^● Security\b.*running/)
  await endTurn($, 'answer', 's1')

  // Tasks, with no task started: the user approves the breakdown; what the round kept, then the ready tasks.
  await reload($, files, inSession({ tickets: closed }, { [`${review}/votes.md`]: NOTHING_KEPT, [`${review}/survivors.md`]: NOTHING_KEPT }))
  expect(await now()).toEqual({
    title: 'Now · ◆ waiting for you · approve the task breakdown',
    lines: ['clean', 'ready: task 1 Export the sales rows as CSV', 'ready: task 3 Add XLSX'],
    border: 'warning',
  })
  expect(await titleBoxes()).toBe(2)
  await reload($, files, inSession({ tickets: closed }, { [`${review}/votes.md`]: SURVIVORS, [`${review}/survivors.md`]: survivorsMd(impAt('tasks.md:3')) }))
  expect((await now()).lines[0]).toBe('kept ✗1')
  // Once a task started: its number and its word.
  await reload($, files, inSession({ tickets: closed }, { '.tasks/csv-export/state.md': state('BUILDING', 'map: csv-everywhere\nmap_task: 1\n') }))
  n = await now()
  expect(n.title).toBe('Now · task 1 · building')
  expect(n.border).toBe('claude')

  // A claimed research ticket: its number and type, its title and question, then the running researcher.
  await reload($, files, inSession({ tickets: ticketsWith({ '02': 'claimed', '04': 'open' }) }))
  expect(await now()).toEqual({
    title: 'Now · ticket 02 · research',
    // Each cut at the end: the question is 47 cells.
    lines: ['How spreadsheets treat formula cells', 'Which leading characters make a cell a formul…'],
    border: 'claude',
  })
  await $.agent.spawn(RESEARCHER)
  n = await now()
  expect(n.lines.length).toBe(3)
  expect(n.lines[2]).toMatch(/^● Researcher\s+running \d+s$/)
  // 02 (research) and 04 (grilling) both claimed: the one waiting on the user is shown.
  await reload($, files, inSession({ tickets: ticketsWith({ '02': 'claimed' }, { '04': 'grilling' }) }))
  expect((await now()).title).toBe('Now · ◆ waiting for you · answer ticket 04')
})

test('tickets sit under their first blocker with their status, type and who decided', async ($, on) => {
  const files: Record<string, string> = inSession({ tickets: DEMO_LIKE })
  world(on, files)
  on('process.run', () => { throw new Error('quorum-map: not run in this test') })
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()

  let d = await $.ui.mount(ON_TERMINAL)
  // The summary, whole on the Map card and in the label; beside `▾ Tickets  ` it's cut to the card's 46 cells.
  expect(await boxText(d, 'map-card:summary')).toBe('5 tickets · 2 resolved · 1 out of scope')
  const section = await d.find({ type: 'Button', key: `${MAP_SCOPE}:tickets` })
  expect(section?.text).toBe('▾ Tickets  5 tickets · 2 resolved · 1 out of…')
  expect(section?.props.label).toBe('Tickets, 5 tickets · 2 resolved · 1 out of scope, open')
  // 02 and 04 under 01 (their first blocker), 05 under 04, then 03.
  expect(await ticketNs(d)).toEqual(['01', '02', '04', '05', '03'])
  expect(await ticketText(d, '01')).toBe('▾ ✓ 01 Which formats count as everywhe… by you')
  expect(await ticketText(d, '02')).toBe('▾ ✓   02 How spreadsheets treat form… by agent')
  expect(await ticketText(d, '04')).toMatch(/^▸ ◆ {3}04 Where the export button…\s+your answer$/)
  expect(await ticketText(d, '05')).toMatch(/^▸ ○ {5}05 How large .*…\s+after 04$/)
  expect(await ticketText(d, '03')).toMatch(/^▾ – 03 A PDF export\s+out of scope$/)
  for (const [n, indent] of [['01', 0], ['02', 2], ['04', 2], ['05', 4], ['03', 0]] as const) expect(indentOf(await ticketText(d, n))).toBe(indent)
  // The user's decision has a green ✓, the agent's a muted one.
  expect((await partOf(d, ticketKey('01'), '✓'))?.props?.color).toBe('success')
  expect((await partOf(d, ticketKey('02'), '✓'))?.props?.color).toBe('inactive')
  // Resolved and out-of-scope tickets start open: the gist and who decided, or the reason; open and claimed folded.
  // Wrapped, who decided stays on one line: `decided by` never ends a line with `you` on the next.
  expect(await ticketMore(d, '01')).toEqual(['CSV, XLSX and the web page', '· decided by you'])
  expect(await ticketMore(d, '02')).toEqual(['prefix = + - @ with a quote', '· decided by the agent'])
  expect(await ticketMore(d, '03')).toEqual(['printing the web page covers it'])
  expect(await ticketMore(d, '04')).toEqual([])
  expect(await ticketMore(d, '05')).toEqual([])
  const more = await d.find({ type: 'Box', key: `${ticketKey('03')}:more-0` })
  expect((more?.children[0] as Part | undefined)?.props?.dimColor).toBe(true)
  expect(await ticketLabel(d, '01')).toBe('Ticket 01, Which formats count as everywhere, grilling, resolved, decided by you, open')
  expect(await ticketLabel(d, '04')).toBe('Ticket 04, Where the export button goes, grilling, your answer, folded')
  // A press opens 04's question and folds 01's gist; the choice is kept after a reload.
  await d.press({ key: ticketKey('04') })
  await d.press({ key: ticketKey('01') })
  expect(await ticketMore(d, '04')).toEqual(['Where on the page does the button sit?'])
  expect(await ticketMore(d, '01')).toEqual([])
  expect(await ticketText(d, '04')).toMatch(/^▾ /)
  expect(await ticketText(d, '01')).toMatch(/^▸ /)
  expect(await ticketLabel(d, '04')).toMatch(/, open$/)
  expect(await ticketLabel(d, '01')).toMatch(/, folded$/)
  await d.unmount()
  await reload($, files, inSession({ tickets: DEMO_LIKE }))
  d = await $.ui.mount(ON_TERMINAL)
  expect(await ticketMore(d, '04')).toEqual(['Where on the page does the button sit?'])
  expect(await ticketMore(d, '01')).toEqual([])
  await d.unmount()

  // 04 resolved: 05 is a frontier ticket, so the summary counts it ready.
  await reload($, files, inSession({ tickets: ticketsWith({ '04': 'resolved' }) }))
  d = await $.ui.mount(ON_TERMINAL)
  expect((await d.find({ type: 'Button', key: `${MAP_SCOPE}:tickets` }))?.props.label).toBe('Tickets, 5 tickets · 3 resolved · 1 out of scope · 1 ready, open')
  expect(await boxText(d, 'map-card:summary')).toBe('5 tickets · 3 resolved · 1 out of scope · 1 r…')
  expect(await ticketText(d, '05')).toMatch(/ ready$/)
  // `ready` is drawn in the text colour and its ○ as a blocked ticket's, both well above 4.5:1 (the subtle colour isn't).
  expect((await partOf(d, ticketKey('05'), 'ready'))?.props).toMatchObject({ color: 'text' })
  expect((await partOf(d, ticketKey('05'), '○'))?.props?.color).toBe('inactive')
  await d.unmount()

  // A blocker that doesn't exist puts its ticket at the top level, naming the number; a cycle draws each once.
  await reload($, files, inSession({ tickets: {
    ...DEMO_LIKE,
    '06-orphan.md': ticketMd('Orphan', 'research', '09', 'open'),
    '07-first.md': ticketMd('First', 'research', '08', 'open'),
    '08-second.md': ticketMd('Second', 'research', '07', 'open'),
    '10-short.md': ticketMd('Short', 'grilling', 'none', 'open'),
  } }))
  d = await $.ui.mount(ON_TERMINAL)
  expect(await ticketNs(d)).toEqual(['01', '02', '04', '05', '03', '06', '10', '07', '08'])
  expect(indentOf(await ticketText(d, '06'))).toBe(0)
  // An open ticket shows its type before its status while the row has room.
  expect(await ticketText(d, '06')).toMatch(/^▸ ○ 06 Orphan\s+research · after 09$/)
  expect(await ticketText(d, '10')).toMatch(/^▸ ○ 10 Short\s+grilling · ready$/)
  expect(await ticketText(d, '07')).toMatch(/ after 08$/)
  expect(await ticketText(d, '08')).toMatch(/ after 07$/)
  await d.unmount()

  // A claimed research ticket: `claimed` with ○ while no agent runs, `in progress` with ● while a researcher does.
  await reload($, files, inSession({ tickets: ticketsWith({ '02': 'claimed', '04': 'open' }) }))
  d = await $.ui.mount(ON_TERMINAL)
  expect(await ticketText(d, '02')).toMatch(/ claimed$/)
  expect((await partOf(d, ticketKey('02'), '○'))?.props?.color).toBe('inactive')
  // `claimed` is drawn dim, not in the subtle colour.
  const claimedWord = (await partOf(d, ticketKey('02'), 'claimed'))?.props
  expect([claimedWord?.color, claimedWord?.dimColor]).toEqual([undefined, true])
  await d.unmount()
  await $.agent.spawn(RESEARCHER)
  d = await $.ui.mount(ON_TERMINAL)
  expect(await ticketText(d, '02')).toMatch(/ in progress$/)
  expect((await partOf(d, ticketKey('02'), '●'))?.props?.color).toBe('claude')
  await d.unmount()

  // A 10-ticket chain, each blocked by the one before: indents stop at 6 columns, and each row names its blocker.
  const nn = (i: number) => String(i).padStart(2, '0')
  const chain = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`${nn(i + 1)}-step.md`, ticketMd(`Step ${nn(i + 1)}`, 'research', i === 0 ? 'none' : nn(i), 'open')]))
  await reload($, files, inSession({ tickets: chain }))
  d = await $.ui.mount(ON_TERMINAL)
  const ns = Array.from({ length: 10 }, (_, i) => nn(i + 1))
  expect(await ticketNs(d)).toEqual(ns)
  const rows = await Promise.all(ns.map(n => ticketText(d, n)))
  expect(rows.map(indentOf)).toEqual([0, 2, 4, 6, 6, 6, 6, 6, 6, 6])
  rows.slice(1).forEach((row, i) => expect(row).toMatch(new RegExp(` after ${nn(i + 1)}$`)))
  await d.unmount()

  // A resolved ticket at depth 2 whose gist holds a 60-character path: its detail lines wrap the path whole.
  const path = 'src/exports/quarterly/all-sales-rows-by-region-and-format.ts'
  expect(path.length).toBe(60)
  const gist = `each cell is quoted by ${path} before it is written`
  const deep = MAP_MD.replace(/## Decisions so far[\s\S]*?## Not yet specified/, `## Decisions so far\n\n- [A](tickets/01-a.md): first\n- [B](tickets/02-b.md): second\n- [C](tickets/03-c.md): ${gist}\n\n## Not yet specified`)
  await reload($, files, inSession({ mapMd: deep, tickets: {
    '01-a.md': ticketMd('A', 'grilling', 'none', 'resolved', 'Answered by: user\n'),
    '02-b.md': ticketMd('B', 'research', '01', 'resolved', 'Answered by: agent\n'),
    '03-c.md': ticketMd('C', 'grilling', '02', 'resolved', 'Answered by: user\n'),
  } }))
  d = await $.ui.mount(ON_TERMINAL)
  expect(indentOf(await ticketText(d, '03'))).toBe(4)
  const lines = await ticketMore(d, '03')
  expect(lines.length).toBeGreaterThan(1)
  for (const l of lines) {
    expect(cellWidth(l)).toBeLessThanOrEqual(PANE.props.bodyColumns - 4 - 8)
    expect(l).not.toContain('…')
  }
  expect(lines.join('').replace(/\s/g, '')).toBe(`${gist}·decidedbyyou`.replace(/\s/g, ''))
  await d.unmount()

  // A long title with typographic quotes and an astral letter at the cut's last cell: the type drops first, then
  // the title is cut by cells, whole characters only. The label keeps the type.
  await reload($, files, inSession({ tickets: { '01-export.md': ticketMd('Export — “quoted” rows to each 𝔼 region of the sales map', 'grilling', 'none', 'open') } }))
  d = await $.ui.mount(ON_TERMINAL)
  const odd = await ticketText(d, '01')
  expect(odd).toBe('▸ ○ 01 Export — “quoted” rows to each 𝔼… ready')
  expect(odd).not.toMatch(/\p{Cs}/u)
  expect(await ticketLabel(d, '01')).toBe('Ticket 01, Export — “quoted” rows to each 𝔼 region of the sales map, grilling, ready, folded')
  await d.unmount()
})

test("the Decisions section lists map.md's decisions with who decided, folded", async ($, on) => {
  const files: Record<string, string> = inSession({ tickets: DEMO_LIKE })
  world(on, files)
  on('process.run', () => { throw new Error('quorum-map: not run in this test') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const decisionLines = async (d: Drawn) => (await d.findAll({ type: 'Box' })).filter(b => (b.key ?? '').startsWith(`${MAP_SCOPE}:decision:`))

  const d = await $.ui.mount(ON_TERMINAL)
  const key = `${MAP_SCOPE}:decisions`
  expect((await d.find({ type: 'Button', key }))?.text).toBe('▸ Decisions  2 so far')
  expect((await d.find({ type: 'Button', key }))?.props.label).toBe('Decisions, 2 so far, folded')
  expect(await decisionLines(d)).toEqual([])
  await d.press({ key })
  expect((await d.find({ type: 'Button', key }))?.text).toBe('▾ Decisions  2 so far')
  expect((await d.find({ type: 'Button', key }))?.props.label).toBe('Decisions, 2 so far, open')
  const drawn = await decisionLines(d)
  // Each decision wraps to the section's width, one Box per line, `<i>-<j>`.
  const byDecision = (i: number) => drawn.filter(b => (b.key ?? '').startsWith(`${MAP_SCOPE}:decision:${i}-`)).map(b => b.text).join(' ')
  expect(byDecision(0)).toBe('Which formats count as everywhere: CSV, XLSX and the web page · you')
  expect(byDecision(1)).toBe('How spreadsheets treat formula cells: prefix = + - @ with a quote · agent')
  for (const b of drawn) expect(cellWidth(b.text)).toBeLessThanOrEqual(PANE.props.bodyColumns - 4 - 2)
  await d.unmount()
  // At 70 columns the first decision wraps before `· you`, which stays whole: `you` never sits alone.
  const at70 = await $.ui.mount({ ...ON_TERMINAL, props: { ...PANE.props, bodyColumns: 70 } })
  expect((await decisionLines(at70)).filter(b => (b.key ?? '').startsWith(`${MAP_SCOPE}:decision:0-`)).map(b => b.text))
    .toEqual(['Which formats count as everywhere: CSV, XLSX and the web page', '· you'])
  await at70.unmount()

  // No decisions yet; the press above is kept, so the section stays open, with nothing under it.
  await reload($, files, inSession({ tickets: DEMO_LIKE, mapMd: MAP_MD.replace(/^- \[.*\]\(tickets\/0[12]-.*$\n/gm, '') }))
  expect(await look($, async p => (await p.find({ type: 'Button', key }))?.text)).toBe('▾ Decisions  none yet')
  expect(await look($, decisionLines)).toEqual([])
})

test('wrapWhole splits a word too long for a line, and wraps other words as wrap does', () => {
  expect(wrapWhole('x'.repeat(60), 20, 20)).toEqual(['x'.repeat(20), 'x'.repeat(20), 'x'.repeat(20)])
  const text = 'the quick brown fox jumps over the lazy dog'
  expect(wrapWhole(text, 12, 16)).toEqual(wrap(text, 12, 16))
  // An astral letter is one piece, never split in half.
  expect(wrapWhole('𝔼'.repeat(5), 2, 2)).toEqual(['𝔼𝔼', '𝔼𝔼', '𝔼'])
  // Words glued together wrap as one, and draw with plain spaces.
  expect(wrap(`aaaa bbbb ${glue('· cc')}`, 11, 11)).toEqual(['aaaa bbbb', '· cc'])
  expect(wrapWhole(`aaaa bbbb ${glue('· cc')}`, 11, 11)).toEqual(['aaaa bbbb', '· cc'])
  expect(wrap(`aaaa ${glue('· cc')}`, 11, 11)).toEqual(['aaaa · cc'])
})

// ---- The map pane's layout, marks and labels

const INLINE = { ...ON_TERMINAL, props: { ...PANE.props, placement: 'inline' } } as const
const MAP_PARTS = ['map-card', 'map-now', `${MAP_SCOPE}:tickets`, `${MAP_SCOPE}:maptasks`, `${MAP_SCOPE}:decisions`]
// The map pane's cards and sections, in drawn order.
const mapOrder = async (d: Drawn) => (await d.findAll({})).map(e => e.key ?? '').filter(k => MAP_PARTS.includes(k))
// Every keyed row of the map's pane a line of its own: what mapRowsFit measures, besides each `map-` Button.
const MAP_ROWS = /^(map-card:(phase-\d+|destination|summary)|map-now:(title|line)-\d+|map-task-line:\d+|.+:maptasks-key(-\d+)?|.+:maptask:\d+(:sub)?|.+:ticket:\d\d:more-\d+|.+:decision:\d+-\d+)$/
// Each drawn row of the map's pane wider than the card (46 cells at 50 columns), measured whole: every Button keyed
// `map-…` and every row Box in MAP_ROWS, and the title row as its title, one gap and the slug, whether or not the
// engine puts the gap in the Box's text. `measured` counts the rows, so a pane with none can't pass.
async function mapRowsFit(d: Drawn, slug = 'csv-everywhere') {
  const width = PANE.props.bodyColumns - 4
  const over: string[] = []
  let measured = 0
  for (const b of await d.findAll({ type: 'Button' })) {
    const key = b.key ?? ''
    if (!key.startsWith('map-') && !MAP_ROWS.test(key)) continue
    measured++
    if (cellWidth(b.text) > width) over.push(`${key} (${cellWidth(b.text)}): ${b.text}`)
  }
  for (const b of await d.findAll({ type: 'Box' })) {
    const key = b.key ?? ''
    const w = key === 'map-card:title' ? cellWidth(b.text.replace(new RegExp(` *${slug}$`), '')) + 1 + cellWidth(slug)
      : MAP_ROWS.test(key) ? cellWidth(b.text) : null
    if (w === null) continue
    measured++
    if (w > width) over.push(`${key} (${w}): ${b.text}`)
  }
  return { measured, over }
}
// A row showing `full` whole, or cut at the end: a start of it followed by `…`.
const isWholeOrCut = (row: string | undefined, full: string) =>
  (row ?? '').includes(full) || Array.from({ length: full.length - 1 }, (_, k) => full.slice(0, k + 1)).some(p => (row ?? '').includes(`${p}…`))
// The map session's task rows drawn, by number, in drawn order.
const mapTaskNs = async (d: Drawn) => (await d.findAll({})).map(e => e.key ?? '').filter(k => k.startsWith(`${MAP_SCOPE}:maptask:`) && /:\d+$/.test(k)).map(k => Number(k.split(':').at(-1)))

test("the map pane's order and folded rows follow the layout, and fit at 50 columns", async ($, on) => {
  // Task 1 merged, 2 and 3 ready; ticket 04 claimed, 01 to 03 closed.
  const files: Record<string, string> = inSession({ tickets: DEMO_LIKE })
  world(on, files)
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return { value: exited(0, tasksOut('merged', 'ready', 'ready')) }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const fits = async (d: Drawn) => {
    const { measured, over } = await mapRowsFit(d)
    expect(over).toEqual([])
    expect(measured).toBeGreaterThan(10)
  }
  const button = (d: Drawn, key: string) => d.find({ type: 'Button', key })
  const FINISHED = `${MAP_SCOPE}:finished`
  const MERGED = `${MAP_SCOPE}:merged`
  const titles: Record<string, string> = { '01': 'Which formats count as everywhere', '02': 'How spreadsheets treat formula cells', '03': 'A PDF export', '04': 'Where the export button goes', '05': 'How large a download the browser handles' }

  // Docked: the Map card, Now, Tickets, Tasks, Decisions, every row drawn, nothing folded away.
  let d = await $.ui.mount(ON_TERMINAL)
  expect(await mapOrder(d)).toEqual(MAP_PARTS)
  expect(await button(d, FINISHED)).toBeUndefined()
  expect(await button(d, MERGED)).toBeUndefined()
  expect(await ticketNs(d)).toEqual(['01', '02', '04', '05', '03'])
  expect(await mapTaskNs(d)).toEqual([1, 2, 3])
  for (const [n, title] of Object.entries(titles)) expect(isWholeOrCut(await ticketText(d, n), title)).toBe(true)
  expect(await ticketText(d, '05')).toContain('…')
  await fits(d)
  await d.unmount()

  // Above the prompt: Now first, then the Map card, Tickets, Tasks, and Decisions folded. The finished tickets and the
  // merged task fold to one row each, at the top of their section's body; the open rows keep their depth.
  d = await $.ui.mount(INLINE)
  expect(await mapOrder(d)).toEqual(['map-now', 'map-card', `${MAP_SCOPE}:tickets`, `${MAP_SCOPE}:maptasks`, `${MAP_SCOPE}:decisions`])
  expect((await button(d, `${MAP_SCOPE}:decisions`))?.text).toBe('▸ Decisions  2 so far')
  expect((await button(d, FINISHED))?.text).toBe('▸ ✓ 3 finished tickets')
  expect((await partOf(d, FINISHED, '✓'))?.props?.color).toBe('success')
  expect(await ticketNs(d)).toEqual(['04', '05'])
  expect(indentOf(await ticketText(d, '04'))).toBe(2)
  expect(indentOf(await ticketText(d, '05'))).toBe(4)
  expect((await d.findAll({ type: 'Box' })).some(b => /:ticket:0[123]:more-/.test(b.key ?? ''))).toBe(false)
  expect((await button(d, MERGED))?.text).toBe('▸ ✓ 1 merged task')
  expect(await mapTaskNs(d)).toEqual([2, 3])
  const keys = (await d.findAll({})).map(e => e.key ?? '')
  expect(keys.indexOf(`${MAP_SCOPE}:tickets`)).toBeLessThan(keys.indexOf(FINISHED))
  expect(keys.indexOf(FINISHED)).toBeLessThan(keys.indexOf(ticketKey('04')))
  expect(keys.indexOf(`${MAP_SCOPE}:maptasks-key`)).toBeLessThan(keys.indexOf(MERGED))
  expect(keys.indexOf(MERGED)).toBeLessThan(keys.indexOf(`${MAP_SCOPE}:maptask:2`))
  await fits(d)
  // A press opens each to the rows it holds.
  await d.press({ key: FINISHED })
  await d.press({ key: MERGED })
  expect((await button(d, FINISHED))?.text).toBe('▾ ✓ 3 finished tickets')
  expect((await button(d, MERGED))?.text).toBe('▾ ✓ 1 merged task')
  expect(await ticketNs(d)).toEqual(['01', '02', '04', '05', '03'])
  expect(await ticketMore(d, '03')).toEqual(['printing the web page covers it'])
  expect(await mapTaskNs(d)).toEqual([1, 2, 3])
  await fits(d)
  // The choice is kept, so fold the finished tickets again for the 99-ticket map below.
  await d.press({ key: FINISHED })
  expect(await ticketNs(d)).toEqual(['04', '05'])
  await d.unmount()

  // Tasks, with no task started and task 3's request 60 characters long: its ready line is cut at the end to the card.
  const long = 'Add an XLSX download beside each CSV export on the sale page'
  expect(long.length).toBe(60)
  const closed = ticketsWith({ '04': 'out-of-scope', '05': 'out-of-scope' })
  await reload($, files, inSession({ tickets: closed, tasksMd: TASKS_MD.replace('Add XLSX', long) }, { [`${MAP_DIR}/tasks-review/round-1/votes.md`]: NOTHING_KEPT }))
  d = await $.ui.mount(ON_TERMINAL)
  const ready = (await mapNowLines(d)).find(l => l.startsWith('ready: task 3 '))
  expect(cellWidth(ready ?? '')).toBeLessThanOrEqual(PANE.props.bodyColumns - 4)
  expect(ready?.endsWith('…')).toBe(true)
  const row3 = (await d.find({ type: 'Box', key: `${MAP_SCOPE}:maptask:3` }))?.text
  expect(isWholeOrCut(row3, `3 ${long}`)).toBe(true)
  expect(row3).toContain('…')
  await fits(d)
  await d.unmount()

  // 99 tickets, 01 to 60 resolved and 61 to 99 open, each blocked by the one before, and no tasks.md.
  const nn = (i: number) => String(i).padStart(2, '0')
  const many = Object.fromEntries(Array.from({ length: 99 }, (_, i) => [
    `${nn(i + 1)}-step.md`,
    ticketMd(`Step ${nn(i + 1)}`, 'research', i === 0 ? 'none' : nn(i), i < 60 ? 'resolved' : 'open', i < 60 ? 'Answered by: agent\n' : ''),
  ]))
  await reload($, files, inSession({ tickets: many, tasksMd: null }))
  const all = Array.from({ length: 99 }, (_, i) => nn(i + 1))
  // Docked: every ticket drawn once, none indented past 6 columns.
  d = await $.ui.mount(ON_TERMINAL)
  const drawn = await ticketNs(d)
  expect([...drawn].sort()).toEqual(all)
  for (const n of all) expect(indentOf(await ticketText(d, n)) ?? 99).toBeLessThanOrEqual(6)
  await fits(d)
  await d.unmount()
  // Above the prompt: the 60 finished fold to one row, and only 61 to 99 have rows.
  d = await $.ui.mount(INLINE)
  expect((await button(d, FINISHED))?.text).toBe('▸ ✓ 60 finished tickets')
  expect(await ticketNs(d)).toEqual(all.slice(60))
  await fits(d)
  await d.unmount()
})

test('one mark per state: ◆ for your turn, ● while an agent works', async ($, on) => {
  // At the PR handoff with pr.md drafted, so its PR stage waits on the user too.
  const files: Record<string, string> = { ...onMap('AWAITING-HUMAN'), '.tasks/export-csv/pr.md': '## Summary\nExport customers as CSV.\n' }
  const seen = world(on, files)
  let answer = tasksOut('AWAITING-HUMAN', 'blocked', 'blocked')
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return { value: exited(0, answer) }
  })
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  // The task row's state mark, and its current stage dot: the one dot neither done, to do nor skipped.
  const marks = async (d: Drawn, key: string) => {
    const row = (await d.find({ type: 'Button', key })) ?? (await d.find({ type: 'Box', key }))
    const parts = (((row?.children[0] as Part | undefined)?.children ?? []) as Part[]).map(p => ({ text: p.children.join(''), color: p.props?.color }))
    return { mark: parts[1], dot: parts.slice(5, 11).find(p => !['✓', '○', '–'].includes(p.text)) }
  }
  const openList = async (d: Drawn & { press: (q: { key: string }) => Promise<unknown> }, key: string) => {
    if (!(await d.find({ type: 'Button', key }))?.text.startsWith('▾')) await d.press({ key })
  }

  // The task on show waits on the user: ◆ in warning, on its row and its current dot.
  let d = await $.ui.mount(AT_100)
  await openList(d, MAP_TASKS)
  expect(await marks(d, 'export-csv:maptask:1')).toEqual({ mark: { text: '◆', color: 'warning' }, dot: { text: '◆', color: 'warning' } })
  await d.unmount()
  // Building, with a builder running: ● in the accent colour, on both. With no base_sha yet the Build dot is ◎ until
  // an agent runs, so the ● there is the builder's.
  const unstarted = (f: Record<string, string>) => ({ ...f, [STATE_MD]: (f[STATE_MD] ?? '').replace('base_sha: abc123\n', '') })
  expect(unstarted(onMap('BUILDING'))[STATE_MD]).not.toContain('base_sha')
  answer = tasksOut('BUILDING', 'blocked', 'blocked')
  await reload($, files, unstarted(onMap('BUILDING')))
  await settle()
  seen.live.push('b1')
  await $.agent.spawn({ tool_use_id: 'b1', ...BUILDER })
  d = await $.ui.mount(AT_100)
  await openList(d, MAP_TASKS)
  expect(await marks(d, 'export-csv:maptask:1')).toEqual({ mark: { text: '●', color: 'claude' }, dot: { text: '●', color: 'claude' } })
  await d.unmount()
  await finish($, 'b1')
  seen.live.length = 0

  // In a map session, with the same task on show and a researcher running: the running agent is the map's, so the
  // task's row gets ○, not ●, and its unstarted Build dot stays ◎.
  await reload($, files, { ...unstarted(onMap('BUILDING')), '.tasks/.map-sessions/sess-a': 'csv-everywhere\n' })
  await $.agent.spawn(RESEARCHER)
  d = await $.ui.mount(ON_TERMINAL)
  expect(await marks(d, `${MAP_SCOPE}:maptask:1`)).toEqual({ mark: { text: '○', color: 'inactive' }, dot: { text: '◎', color: 'claude' } })
  await d.unmount()

  // Tickets: a claimed grilling ticket waits on the user (◆), a claimed research ticket's agent works (●).
  const titles: string[] = []
  const nowTitle = async (d: Drawn) => {
    const title = await mapNowTitle(d)
    titles.push(title)
    return title
  }
  await reload($, files, inSession({ tickets: ticketsWith({ '02': 'claimed' }, { '04': 'grilling' }) }))
  d = await $.ui.mount(ON_TERMINAL)
  expect((await partOf(d, ticketKey('04'), '◆'))?.props?.color).toBe('warning')
  expect((await partOf(d, ticketKey('02'), '●'))?.props?.color).toBe('claude')
  await nowTitle(d)
  await d.unmount()
  // Every title that says it's the user's turn starts with ◆: answer, pick a variant, approve the breakdown.
  await reload($, files, inSession({ tickets: ticketsWith({}, { '04': 'prototype' }) }))
  await look($, nowTitle)
  const closed = ticketsWith({ '04': 'out-of-scope', '05': 'out-of-scope' })
  await reload($, files, inSession({ tickets: closed }, { [`${MAP_DIR}/tasks-review/round-1/votes.md`]: NOTHING_KEPT }))
  await look($, nowTitle)
  expect(titles.length).toBe(3)
  for (const title of titles) {
    expect(title).toContain('waiting for you')
    expect(title.replace(/^Now · /, '').startsWith('◆ ')).toBe(true)
  }
})

// The csv-import task, the map's task 2, in `status` with state.md's `extra` lines, in its own folder.
const IMPORT_DIR = '.tasks/csv-import'
const importState = (status: string, extra = '') => state(status, `map: csv-everywhere\nmap_task: 2\n${extra}`).replace('slug: export-csv', 'slug: csv-import')
// The map's task rows 1 and 2 at 100 columns, with the task list opened first.
async function mapRows($: Engine) {
  const d = await $.ui.mount(AT_100)
  if (!(await d.find({ type: 'Button', key: MAP_TASKS }))?.text.startsWith('▾')) await d.press({ key: MAP_TASKS })
  const out = { one: await taskRow(d, 1), two: await taskRow(d, 2) }
  await d.unmount()
  return out
}
// A row's six stage dots, as drawn: the six parts before its stage name.
const rowDots = (row: Awaited<ReturnType<typeof taskRow>>) => (row?.parts ?? []).slice(-7, -1).map(p => p.text).join('')

test("the map's status mark never shows the next glyph", async ($, on) => {
  // The status mark: ◆, ●, ○, ✓ or ✗ for every state, with or without an agent, never ◎. SPECCING reads speccing.
  const tasks = parseTasksMd(TASKS_MD)
  const m = mapView({ tasks })
  const second = tasks[1] as (typeof tasks)[number]
  for (const st of ['SPECCING', 'DRAFT-AWAITING-VISUAL-SIGNOFF', 'PLANNING', 'BUILDING', 'IN_REVIEW', 'CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN', 'HALTED', 'ESCALATED', 'merged', 'ready', 'blocked']) {
    for (const isRunning of [false, true]) expect(['◆', '●', '○', '✓', '✗']).toContain(taskState(second, m, statesFor('csv-everywhere', { 2: st }), isRunning)?.mark)
  }
  expect(taskState(second, m, statesFor('csv-everywhere', { 2: 'SPECCING' }), true)).toEqual({ word: 'speccing', mark: '●', color: 'claude' })
  expect(taskState(second, m, statesFor('csv-everywhere', { 2: 'SPECCING' }), false)).toEqual({ word: 'speccing', mark: '○', color: 'inactive' })

  // The dots come from the rail, so they can show ◎, and the current stage is found by any of ●, ◎, ◆ and ✗, by its
  // short name only. `spoken` says a next or failing stage in words.
  const glyphs = (d: { parts: { text: string }[] }) => d.parts.map(p => p.text).join('')
  const run = (status: string, marks: Partial<RailMarks> = {}, over: Partial<MapTaskRun> = {}) => mapRun(1, 'csv-export', status, { marks: { ...noMarks, hasBaseSha: true, ...marks }, ...over })
  const dots = (r: MapTaskRun, live?: { isAgentRunning: boolean; isFinalFailing: boolean }) => {
    const d = taskDots(r, 'MEDIUM', false, live)
    return { glyphs: glyphs(d), stage: d.stage, spoken: d.spoken }
  }
  const built = taskDots(run('BUILDING', { buildProof: 'pass' }), 'MEDIUM', false)
  expect(built.parts[2]).toEqual({ text: '◎', color: 'claude' })
  expect(dots(run('BUILDING', { buildProof: 'pass' }))).toEqual({ glyphs: '✓✓◎○○○', stage: 'Build', spoken: 'Build next' })
  expect(dots(run('BUILDING'))).toEqual({ glyphs: '✓✓●○○○', stage: 'Build', spoken: 'Build' })
  expect(dots(run('READY', { isPrDone: true }))).toEqual({ glyphs: '✓✓✓✓✓◆', stage: 'PR', spoken: 'PR' })
  expect(dots(run('HALTED', {}, { stage: 3 }))).toEqual({ glyphs: '✓✓✓✗○○', stage: 'Review', spoken: 'Review' })
  expect(dots(run('BUILDING', { buildProof: 'fail' }))).toEqual({ glyphs: '✓✓✗○○○', stage: 'Build', spoken: 'Build, checks failing' })
  // Never a long label: `Blind`, not `Blind test`, and `Review`, not `Review · early blind`.
  expect(dots(run('CONVERGED'))).toEqual({ glyphs: '✓✓✓✓◎○', stage: 'Blind', spoken: 'Blind next' })
  expect(dots(run('CONVERGED'), { isAgentRunning: true, isFinalFailing: false })).toEqual({ glyphs: '✓✓✓✓●○', stage: 'Blind', spoken: 'Blind' })
  expect(dots(run('CONVERGED'), { isAgentRunning: false, isFinalFailing: true })).toEqual({ glyphs: '✓✓✓✓✗○', stage: 'Blind', spoken: 'Blind, checks failing' })
  expect(dots(run('BUILDING', { buildProof: 'pass', hasSimplify: true, hasBlindMarker: true }))).toEqual({ glyphs: '✓✓✓●○○', stage: 'Review', spoken: 'Review' })

  // readMap reads each task's markers from its own folder. Task 1 is on show, so its row is a Box that doesn't open;
  // task 2 is in review after its early blind test, with no pending findings yet.
  const at = '.tasks/export-csv'
  const reviewing = importState('IN_REVIEW', 'early_blind: blocked\n').replace(/^round: 2$/m, 'round: 0')
  const base = { ...onMap('BUILDING'), [`${at}/proof-build.md`]: proofWith([1, 2, 3, 4]), [`${IMPORT_DIR}/state.md`]: reviewing }
  const files: Record<string, string> = { ...base }
  world(on, files)
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return { value: exited(0, tasksOut('BUILDING', 'IN_REVIEW', 'blocked')) }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  // Task 1 built, with no simplify.md: ◎ on Build, the first line keeps `Build`, and the drawn second line says it.
  let rows = await mapRows($)
  expect(rows.one?.type).toBe('Box')
  expect(rowDots(rows.one)).toBe('✓✓◎○○○')
  expect(rows.one?.text).toMatch(/^ {2}○ 1 Export the sales rows as CSV +✓✓◎○○○ Build +$/)
  expect(cellWidth(rows.one?.text ?? '')).toBe(AT_100.props.bodyColumns - 4)
  expect(rows.one?.sub).toBe('    building · Build next · MEDIUM')
  expect(rowDots(rows.two)).toBe('✓✓✓◎○○')
  expect(rows.two?.sub).toBe('    in review · Review next · MEDIUM')
  // simplify.md and the early blind test's marker at MEDIUM: ● on Review; task 2 with a pending-<n>.md: ● on Review.
  await reload($, files, { ...base, [`${at}/simplify.md`]: 'Simplify: nothing to change\n', [`${at}/.blind-mode-active`]: '', [`${IMPORT_DIR}/review/pending-1.md`]: 'x\n' })
  await settle()
  rows = await mapRows($)
  expect(rowDots(rows.one)).toBe('✓✓✓●○○')
  expect(rows.one?.text).toMatch(/✓✓✓●○○ Review$/)
  expect(rows.one?.sub).toBe('    building · MEDIUM')
  expect(rowDots(rows.two)).toBe('✓✓✓●○○')
  expect(rows.two?.sub).toBe('    in review · MEDIUM')
  // A FAIL row in task 1's build proof: ✗ on Build, and the second line says the checks fail. Task 2 at READY: ◎ on PR
  // with an empty pr.md, ◆ once its pr.md holds text.
  const ready = { ...base, [`${at}/proof-build.md`]: proofWith([1, 2, 4], [3]), [`${IMPORT_DIR}/state.md`]: importState('READY'), [`${IMPORT_DIR}/pr.md`]: '\n' }
  await reload($, files, ready)
  await settle()
  rows = await mapRows($)
  expect(rowDots(rows.one)).toBe('✓✓✗○○○')
  expect(rows.one?.text).toMatch(/✓✓✗○○○ Build +$/)
  expect(rows.one?.sub).toBe('    building · Build, checks failing · MEDIUM')
  expect(rowDots(rows.two)).toBe('✓✓✓✓✓◎')
  expect(rows.two?.sub).toContain(' · PR next · ')
  await reload($, files, { ...ready, [`${IMPORT_DIR}/pr.md`]: '## Summary\nImport the rows.\n' })
  await settle()
  rows = await mapRows($)
  expect(rowDots(rows.two)).toBe('✓✓✓✓✓◆')
  expect(rows.two?.sub).not.toContain('next')
})

test('only the task on show draws its failing final proof on the map', async ($, on) => {
  // Task 1 (on show) and task 2 both at CONVERGED, each with a final proof at HEAD that fails requirement 3's check.
  const failing = proofWith([1, 2, 4], [3])
  const shown = onMap('CONVERGED')
  const files: Record<string, string> = {
    ...shown, ...reqTask('CONVERGED', { final: failing }), [STATE_MD]: shown[STATE_MD] ?? '',
    [`${IMPORT_DIR}/state.md`]: importState('CONVERGED'), [`${IMPORT_DIR}/proof-final.md`]: failing,
  }
  world(on, files)
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return { value: exited(0, tasksOut('CONVERGED', 'CONVERGED', 'blocked')) }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const { one, two } = await mapRows($)
  // The task on show checks its final proof against HEAD: ✗ on Blind test.
  expect(rowDots(one)).toBe('✓✓✓✓✗○')
  expect(one?.sub).toContain('Blind, checks failing')
  // Task 2 has no HEAD to check its proof against, so its Blind test is next, not failing.
  expect(rowDots(two)).toBe('✓✓✓✓◎○')
  expect(two?.sub).toContain('Blind next')
  expect(two?.sub).not.toContain('checks failing')
})

test("the map's rows are Buttons labelled in words", async ($, on) => {
  const files: Record<string, string> = onMap('BUILDING')
  world(on, files)
  let answer = tasksOut('BUILDING', 'blocked', 'blocked')
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return { value: exited(0, answer) }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const label = async (d: Drawn, key: string) => (await d.find({ type: 'Button', key }))?.props.label as string | undefined

  // The task's Map card: the list row says how many merged, and whether it's open.
  let d = await $.ui.mount(AT_100)
  expect(await label(d, MAP_TASKS)).toBe('Tasks, 0 of 3 merged, folded')
  await d.press({ key: MAP_TASKS })
  expect(await label(d, MAP_TASKS)).toBe('Tasks, 0 of 3 merged, open')
  await d.unmount()

  // A map session above the prompt, with task 2 merged and its change recorded, and the task on show in review.
  const importTask = {
    '.tasks/csv-import/state.md': '---\nslug: csv-import\nrisk: MEDIUM\nstatus: AWAITING-HUMAN\nround: 1\nmap: csv-everywhere\nmap_task: 2\npr: https://github.com/acme/app/pull/55\n---\n',
    '.tasks/csv-import/files.tsv': filesTsv([fileRow('A', '12', '0', 'src/a.ts')]),
  }
  answer = tasksOut('IN_REVIEW', 'merged', 'ready')
  await reload($, files, { ...onMap('IN_REVIEW', 'csv-everywhere', 1, { tickets: DEMO_LIKE }), ...importTask, '.tasks/.map-sessions/sess-a': 'csv-everywhere\n' })
  await settle()
  d = await $.ui.mount(INLINE)
  expect(await label(d, `${MAP_SCOPE}:maptasks`)).toBe('Tasks, 1 of 3 merged, open')
  expect(await label(d, `${MAP_SCOPE}:finished`)).toBe('3 finished tickets, 01, 02, 03, folded')
  expect(await label(d, `${MAP_SCOPE}:merged`)).toBe('1 merged task, 2, folded')
  await d.press({ key: `${MAP_SCOPE}:finished` })
  await d.press({ key: `${MAP_SCOPE}:merged` })
  expect(await label(d, `${MAP_SCOPE}:finished`)).toBe('3 finished tickets, 01, 02, 03, open')
  expect(await label(d, `${MAP_SCOPE}:merged`)).toBe('1 merged task, 2, open')
  // A task row that opens names its number, request, state, stage, tier and whether it's open.
  expect(await label(d, `${MAP_SCOPE}:maptask:2`)).toBe('Task 2, Import the rows back, merged, done, MEDIUM, folded')
  await d.press({ key: `${MAP_SCOPE}:maptask:2` })
  expect(await label(d, `${MAP_SCOPE}:maptask:2`)).toBe('Task 2, Import the rows back, merged, done, MEDIUM, open')
  // A ticket row names its number, title, type and status, with who decided.
  expect(await ticketLabel(d, '01')).toBe('Ticket 01, Which formats count as everywhere, grilling, resolved, decided by you, open')
  expect(await ticketLabel(d, '02')).toBe('Ticket 02, How spreadsheets treat formula cells, research, resolved, decided by the agent, open')
  expect(await ticketLabel(d, '04')).toBe('Ticket 04, Where the export button goes, grilling, your answer, folded')
  // Every row of the map's pane is a Button labelled in words, not its drawn text.
  const rows = (await d.findAll({ type: 'Button' })).filter(b => (b.key ?? '').startsWith(`${MAP_SCOPE}:`))
  expect(rows.length).toBeGreaterThan(8)
  for (const b of rows) {
    const l = b.props.label as string
    expect(l).toMatch(/[a-z]{2,}/)
    expect(l).not.toBe(b.text)
  }
  await d.unmount()
})

test("the demo map's task shows its Map card, and its session shows ticket 04 waiting on you", async ($, on) => {
  // The demo's --stage done --map files, their placeholders filled in as the demo handoff test fills them; the map's
  // csv-export/state.md, which names the map, stands in for the plain one.
  const DEMO_HEAD = '0123456789abcdef0123456789abcdef01234567'
  const restore = (text: string) => text.split('<time>').join('2000000000').split('<sha>').join(DEMO_HEAD).split('<short>').join(DEMO_HEAD.slice(0, 7))
  const files: Record<string, string> = {
    '.git/HEAD': 'ref: refs/heads/feat/csv-export\n',
    '.git/refs/heads/feat/csv-export': `${DEMO_HEAD}\n`,
    '.tasks/csv-export/plan.md': DEMO_PLAN,
  }
  for (const [name, text] of Object.entries(DEMO_DONE)) files[`.tasks/csv-export/${name}`] = restore(text)
  for (const [path, text] of Object.entries(DEMO_MAP)) files[`.tasks/${path}`] = restore(text)
  expect(files['.tasks/csv-export/state.md']).toContain('map: csv-everywhere')
  world(on, files)
  on('process.run', (_, e) => {
    if (!isQuorumMap(e.argv)) throw new Error('gh: command not found')
    return { value: exited(0, DEMO_MAP_TASKS) }
  })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()

  // The task: its Map card above the Task card, as task 1 of the map's 3.
  let d = await $.ui.mount(AT_100)
  expect(await cardOrder(d)).toEqual(['map-card', 'header', 'now'])
  expect(await boxText(d, 'map-task-line:0')).toBe('task 1 of 3 · Export the sales rows as CSV')
  await d.unmount()

  // This session's marker names the map: the map takes the pane, and ticket 04 waits on the user.
  await reload($, files, { ...files, '.tasks/.map-sessions/sess-a': 'csv-everywhere\n' })
  d = await $.ui.mount(ON_TERMINAL)
  expect(await d.find({ type: 'Box', key: 'header' })).toBeUndefined()
  expect(await mapNowTitle(d)).toBe('Now · ◆ waiting for you · answer ticket 04')
  expect((await d.find({ type: 'Box', key: 'map-now' }))?.props.borderColor).toBe('warning')
  await d.unmount()
})

test("the run's next stop comes from the status, the risk, --until and --yes", () => {
  const same = (word: string) => ({ long: word, short: word })
  const LAST = { long: 'PR drafted, then your review', short: 'your review' }
  const LATER = ['BUILDING', 'IN_REVIEW', 'CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN']

  // DRAFT-AWAITING-VISUAL-SIGNOFF: the end of the spec under --until spec, else the mockup's sign-off, --yes or not.
  for (const isYes of [false, true]) {
    expect(nextStop('DRAFT-AWAITING-VISUAL-SIGNOFF', 'MEDIUM', 'spec', isYes)).toEqual(same('end of spec'))
    for (const until of ['', 'plan', 'build', 'review', 'blind', 'pr'] as const) {
      expect(nextStop('DRAFT-AWAITING-VISUAL-SIGNOFF', 'MEDIUM', until, isYes)).toEqual(same('mockup sign-off'))
    }
  }

  // PLANNING: --until spec is honoured first, then plan approval unless --yes skips it, then --until plan.
  expect(nextStop('PLANNING', 'MEDIUM', 'spec', false)).toEqual(same('end of spec'))
  expect(nextStop('PLANNING', 'MEDIUM', 'spec', true)).toEqual(same('end of spec'))
  expect(nextStop('PLANNING', 'MEDIUM', '', false)).toEqual(same('plan approval'))
  expect(nextStop('PLANNING', 'MEDIUM', 'plan', false)).toEqual(same('plan approval'))
  expect(nextStop('PLANNING', 'MEDIUM', 'build', false)).toEqual(same('plan approval'))
  expect(nextStop('PLANNING', 'LOW', 'plan', true)).toEqual(same('end of plan'))
  expect(nextStop('PLANNING', 'MEDIUM', 'plan', true)).toEqual(same('end of plan'))
  // With --yes and no stop at the plan, PLANNING goes on to the later stops.
  expect(nextStop('PLANNING', 'MEDIUM', 'build', true)).toEqual(same('end of build'))
  expect(nextStop('PLANNING', 'MEDIUM', 'review', true)).toEqual(same('end of review'))
  expect(nextStop('PLANNING', 'MEDIUM', 'blind', true)).toEqual(same('end of blind test'))
  expect(nextStop('PLANNING', 'MEDIUM', '', true)).toEqual(LAST)
  expect(nextStop('PLANNING', 'LOW', '', true)).toEqual(same('PR drafted'))
  // HIGH with --yes: plan approval is still asked, whatever --until says past the spec.
  expect(nextStop('PLANNING', 'HIGH', '', true)).toEqual(same('plan approval'))
  expect(nextStop('PLANNING', 'HIGH', 'plan', true)).toEqual(same('plan approval'))
  expect(nextStop('PLANNING', 'HIGH', 'review', true)).toEqual(same('plan approval'))
  expect(nextStop('PLANNING', 'HIGH', 'spec', true)).toEqual(same('end of spec'))

  // --until build, review or blind stops there while the status's stage is at or before it, and is ignored after:
  // `reached` counts the statuses of LATER that sit at or before the stage.
  const STOPS = [['build', 'end of build', 1], ['review', 'end of review', 2], ['blind', 'end of blind test', 4]] as const
  for (const [until, word, reached] of STOPS) {
    LATER.forEach((status, i) => {
      expect(nextStop(status, 'MEDIUM', until, false)).toEqual(i < reached ? same(word) : LAST)
      expect(nextStop(status, 'HIGH', until, true)).toEqual(i < reached ? same(word) : LAST)
    })
  }
  // --until plan behind a status in review, and --until spec past PLANNING, are ignored.
  expect(nextStop('IN_REVIEW', 'MEDIUM', 'plan', false)).toEqual(LAST)
  expect(nextStop('BUILDING', 'MEDIUM', 'plan', true)).toEqual(LAST)
  expect(nextStop('BUILDING', 'MEDIUM', 'spec', false)).toEqual(LAST)
  expect(nextStop('BUILDING', 'LOW', 'spec', false)).toEqual(same('PR drafted'))

  // A LOW task has no blind test: --until blind is ignored, and its other stops are kept.
  for (const status of ['PLANNING', ...LATER]) expect(nextStop(status, 'LOW', 'blind', true)).toEqual(same('PR drafted'))
  expect(nextStop('BUILDING', 'LOW', 'build', false)).toEqual(same('end of build'))
  expect(nextStop('BUILDING', 'LOW', 'review', false)).toEqual(same('end of review'))

  // The last stop, with no --until and under --until pr: PR drafted for LOW; MEDIUM and HIGH add the review,
  // and theirs is the only stop whose short form differs.
  for (const status of LATER) {
    for (const until of ['', 'pr'] as const) {
      expect(nextStop(status, 'LOW', until, false)).toEqual(same('PR drafted'))
      expect(nextStop(status, 'MEDIUM', until, false)).toEqual(LAST)
      expect(nextStop(status, 'HIGH', until, true)).toEqual(LAST)
    }
  }

  // HALTED, ESCALATED and any other status have no next stop, whatever the flags.
  for (const status of ['HALTED', 'ESCALATED', 'DRAFT', 'DONE', '']) {
    for (const until of ['', 'spec', 'plan', 'build', 'review', 'blind', 'pr'] as const) {
      expect(nextStop(status, 'MEDIUM', until, false)).toBeNull()
      expect(nextStop(status, 'LOW', until, true)).toBeNull()
    }
  }
})

test('a run at SPECCING stops at the end of spec with --until spec, else as at PLANNING', () => {
  // rd.md requirement 6: `end of spec` under --until spec; on the fast path, the stop at BUILDING; else the stop at
  // PLANNING. The spec has no gate of its own.
  const same = (word: string) => ({ long: word, short: word })
  const LAST = { long: 'PR drafted, then your review', short: 'your review' }

  for (const isFast of [false, true]) {
    for (const isYes of [false, true]) {
      for (const risk of ['LOW', 'MEDIUM', 'HIGH']) expect(nextStop('SPECCING', risk, 'spec', isYes, isFast)).toEqual(same('end of spec'))
    }
  }

  // Not fast: as at PLANNING, so plan approval unless --yes skips it, and HIGH always asks it.
  expect(nextStop('SPECCING', 'MEDIUM', '', false)).toEqual(same('plan approval'))
  expect(nextStop('SPECCING', 'LOW', '', false)).toEqual(same('plan approval'))
  expect(nextStop('SPECCING', 'LOW', '', true)).toEqual(same('PR drafted'))
  expect(nextStop('SPECCING', 'LOW', 'plan', true)).toEqual(same('end of plan'))
  expect(nextStop('SPECCING', 'MEDIUM', 'build', true)).toEqual(same('end of build'))
  expect(nextStop('SPECCING', 'HIGH', '', true)).toEqual(same('plan approval'))
  expect(nextStop('SPECCING', 'HIGH', 'review', true)).toEqual(same('plan approval'))

  // The fast path has no plan: as at BUILDING, with or without --yes, and never plan approval.
  for (const isYes of [false, true]) {
    expect(nextStop('SPECCING', 'LOW', '', isYes, true)).toEqual(same('PR drafted'))
    expect(nextStop('SPECCING', 'LOW', 'build', isYes, true)).toEqual(same('end of build'))
    expect(nextStop('SPECCING', 'LOW', 'review', isYes, true)).toEqual(same('end of review'))
    expect(nextStop('SPECCING', 'MEDIUM', '', isYes, true)).toEqual(LAST)
    for (const until of ['', 'plan', 'build', 'review', 'blind', 'pr'] as const) {
      for (const risk of ['LOW', 'MEDIUM']) {
        const stop = nextStop('SPECCING', risk, until, isYes, true)
        expect(stop).toEqual(nextStop('BUILDING', risk, until, isYes))
        expect(stop?.long).not.toBe('plan approval')
      }
    }
  }

  expect(gateNow('SPECCING')).toBe('')
})

test('merged: nextStop is null', () => {
  for (const until of ['', 'spec', 'plan', 'build', 'review', 'blind', 'pr'] as const) {
    for (const isYes of [false, true]) {
      expect(nextStop('MERGED', 'MEDIUM', until, isYes)).toBeNull()
      expect(nextStop('MERGED', 'LOW', until, isYes)).toBeNull()
    }
  }
})

test('parseRunMarker reads a marker with saved settings', () => {
  // The lines bin/quorum-run writes below `until` and `yes`: the run's other flags, its slug and stage count, and
  // the adoption's `adopted` and `carried`. The dashboard still reads the stage and --yes, as before.
  const marker = '2026-12-16 09:30\nuntil review\nyes\nresearch\nno-research\ndeep-research deep\nmodels\nslug my-task\nstages 3\ncarried\nadopted\n'
  expect(parseRunMarker(marker)).toEqual({ since: '09:30', until: 'review', isYes: true })
})

test('the gate open now is named for mockup sign-off and plan approval only', () => {
  expect(gateNow('DRAFT-AWAITING-VISUAL-SIGNOFF')).toBe('mockup sign-off')
  expect(gateNow('PLANNING')).toBe('plan approval')
  for (const status of ['BUILDING', 'IN_REVIEW', 'CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN', 'HALTED', 'ESCALATED', 'DRAFT', '']) {
    expect(gateNow(status)).toBe('')
  }
  // The gate comes from the status alone: under --yes the next stop at PLANNING is a later one, and the gate's
  // name is still plan approval.
  expect(nextStop('PLANNING', 'MEDIUM', '', true)?.long).toBe('PR drafted, then your review')
})

// ---- A /quorum:run on the band (hooks/dashboard/run.ts)

// This session's run marker, as `quorum-run enter sess-a` writes it with no flags.
const RUN_MARKER = '.tasks/.run-sessions/sess-a'
const RUN_SINCE = '2026-11-22 09:41\n'
const bandAt = (columns: number) => ({ ...BAND, props: { ...BAND.props, bodyColumns: columns }, surface: 'terminal' }) as const
// state.md with no pending finding, so the band has no problem to show.
const calm = (status: string) => state(status).replace('pending_findings: ["app/report.py:42"]', 'pending_findings: []')
// The run's words on the band: every Text that reads as one of their forms.
const runWords = async (d: Drawn) => (await d.findAll({ type: 'Text' })).filter(x => /^(autopilot ·|auto ·|▸▸|waiting|◆|run stopped)/.test(x.text))
// What a run that goes or waits leaves of the buttons: no Next, and Dashboard.
async function expectNoNext(d: Drawn) {
  expect(await d.find({ type: 'Button', key: 'next' })).toBeUndefined()
  expect((await d.find({ type: 'Button', key: 'open' }))?.text).toBe('Dashboard')
}

test("the run marker is read from the main tree's .tasks, flags or not", async ($, on) => {
  // A session in the task's worktree: its .git names its git dir, whose commondir leads to the main tree, and the
  // marker is the main tree's.
  const MAIN_MARKER = `/repo/${RUN_MARKER}`
  const files: Record<string, string> = {
    '.git': 'gitdir: /repo/.git/worktrees/export-csv\n',
    '/repo/.git/worktrees/export-csv/HEAD': 'ref: refs/heads/feat/export-csv\n',
    '/repo/.git/worktrees/export-csv/commondir': '../..\n',
    // No plan round yet: ready to plan, so the band has a Next outside a run.
    '/repo/.tasks/export-csv/state.md': calm('PLANNING').replace('plan_rounds: 2', 'plan_rounds: 0'),
    '/repo/.tasks/export-csv/rd.md': RD,
    // A marker in the worktree's own .tasks/ is nobody's: with none in the main tree there is no run.
    [RUN_MARKER]: `${RUN_SINCE}until spec\n`,
  }
  const seen = world(on, files, '/repo/.claude/worktrees/export-csv')
  await $.session.start({ cwd: '/repo/.claude/worktrees/export-csv', surface: 'terminal', isInteractive: true })
  const words = async () => {
    await $.tool.call({ tool: 'Bash', command: 'bin/quorum-state get status' })
    const band = await $.ui.mount(bandAt(140))
    const found = (await runWords(band)).map(x => x.text)
    const next = (await band.find({ type: 'Button', key: 'next' }))?.text
    await band.unmount()
    return { found, next }
  }
  expect(await words()).toEqual({ found: [], next: '▶ /quorum:plan' })
  expect(seen.reads).toContain(MAIN_MARKER)
  expect(seen.reads).not.toContain(`/repo/.claude/worktrees/export-csv/${RUN_MARKER}`)

  const stop = (text: string) => ({ found: [`autopilot · next stop: ${text}`], next: undefined })
  // Both flags: --yes takes the run past plan approval, to where --until says.
  files[MAIN_MARKER] = `${RUN_SINCE}until review\nyes\n`
  expect(await words()).toEqual(stop('end of review'))
  // Each flag alone, and both in the other order.
  files[MAIN_MARKER] = `${RUN_SINCE}yes\n`
  expect(await words()).toEqual(stop('PR drafted, then your review'))
  files[MAIN_MARKER] = `${RUN_SINCE}until review\n`
  expect(await words()).toEqual(stop('plan approval'))
  files[MAIN_MARKER] = `${RUN_SINCE}yes\nuntil plan\n`
  expect(await words()).toEqual(stop('end of plan'))
  // Line 1 alone, as an older quorum-run wrote it, and an empty marker: a run with no flags.
  files[MAIN_MARKER] = RUN_SINCE
  expect(await words()).toEqual(stop('plan approval'))
  files[MAIN_MARKER] = ''
  expect(await words()).toEqual(stop('plan approval'))
  // A line it doesn't know is passed over, and the flags beside it are still read. With CRLF line ends too.
  // `escalated` is one: `quorum-run escalated` adds it for the run guard, and the run reads as before.
  files[MAIN_MARKER] = `${RUN_SINCE}cap 12\nuntil spec\nUNTIL review\nyes\nescalated\n`
  expect(await words()).toEqual(stop('end of spec'))
  files[MAIN_MARKER] = '2026-11-22 09:41\r\nuntil review\r\nyes\r\n'
  expect(await words()).toEqual(stop('end of review'))
  // The marker gone: no run.
  delete files[MAIN_MARKER]
  expect(await words()).toEqual({ found: [], next: '▶ /quorum:plan' })
})

test('the band changes as soon as quorum-run enters and leaves', async ($, on) => {
  // No base_sha: the build hasn't started, so the band is ready to build, with a Next outside a run.
  const files: Record<string, string> = { ...repo('BUILDING'), '.tasks/export-csv/state.md': calm('BUILDING').replace('base_sha: abc123\n', '') }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let band = await $.ui.mount(bandAt(120))
  expect(await runWords(band)).toEqual([])
  expect((await band.find({ type: 'Button', key: 'next' }))?.text).toBe('▶ /quorum:build')
  await band.unmount()

  // The run enters: the Bash call that names quorum-run re-reads, with nothing else to prompt it.
  files[RUN_MARKER] = `${RUN_SINCE}until review\n`
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-run enter sess-a --until review' })
  band = await $.ui.mount(bandAt(120))
  expect((await runWords(band)).map(x => x.text)).toEqual(['autopilot · next stop: end of review'])
  await expectNoNext(band)
  await band.unmount()

  // And leaves: Next is back, and the words are gone.
  delete files[RUN_MARKER]
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-run leave sess-a' })
  band = await $.ui.mount(bandAt(120))
  expect(await runWords(band)).toEqual([])
  expect((await band.find({ type: 'Button', key: 'next' }))?.text).toBe('▶ /quorum:build')
  await band.unmount()
})

test("during a run the band shows the run's words in place of Next, by width", async ($, on) => {
  // BUILDING, MEDIUM, no problem, progress or file count: at 120 the row is the badge (` Build · paused `, 16), the
  // slug and risk (19), the dots and `Build` (12), the long form (51) and Dashboard (`[ Dashboard ]`, 13) with four
  // gaps, 119 columns, so each width draws its own form.
  const files: Record<string, string> = { ...repo('BUILDING'), '.tasks/export-csv/state.md': calm('BUILDING'), [RUN_MARKER]: RUN_SINCE }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const FORMS = [
    [120, 'autopilot · next stop: PR drafted, then your review'],
    [119, 'autopilot · next stop: PR drafted, then your review'],
    [109, 'auto · next: your review'],
    [100, 'auto · next: your review'],
    [90, 'auto · next: your review'],
    [89, '▸▸ your review'],
    [80, '▸▸ your review'],
  ] as const
  for (const [columns, words] of FORMS) {
    const band = await $.ui.mount(bandAt(columns))
    const found = await runWords(band)
    expect(found.map(x => x.text)).toEqual([words])
    expect(found[0]?.props.color).toBe('claude')
    expect(found[0]?.props.bold).not.toBe(true)
    await expectNoNext(band)
    // The rest of the row is as it is outside a run.
    expect(await band.find({ type: 'Text', text: columns >= 110 ? /^ Build · paused $/ : /^ paused $/ })).toBeDefined()
    expect(await band.find({ type: 'Text', text: /^ Build$/ })).toBeDefined()
    expect((await band.find({ type: 'Text', text: /^export-csv · MEDIUM$/ })) !== undefined).toBe(columns >= 90)
    // The words are the last thing before the buttons.
    const row = await drawnRows(band)
    expect(row.slice(-2)).toMatchObject([{ type: 'Text', text: words }, { type: 'Button', key: 'open' }])
    await band.unmount()
  }

  // A going run with no next stop: a status outside the table, which outside a run draws a Next.
  files['.tasks/export-csv/state.md'] = calm('DRAFT')
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-state set status DRAFT' })
  for (const columns of [120, 100, 80]) {
    const band = await $.ui.mount(bandAt(columns))
    expect(await band.find({ type: 'Text', text: columns >= 110 ? /^ Build · paused $/ : /^ paused $/ })).toBeDefined()
    expect(await runWords(band)).toEqual([])
    await expectNoNext(band)
    await band.unmount()
  }
})

test("a problem comes first: the run's words drop a size, and go under 110 columns", async ($, on) => {
  // The same task with a pending finding, the band's problem (`1 pending`, 9): at 120 the row with the 90-to-109
  // form (41) is 114 columns, and under 110 the row with the under-90 form (14) is 87, or 66 without the slug.
  const files: Record<string, string> = { ...repo('BUILDING'), [RUN_MARKER]: RUN_SINCE }
  world(on, files)
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let band = await $.ui.mount(bandAt(120))
  const found = await runWords(band)
  expect(found.map(x => x.text)).toEqual(['auto · next: PR drafted, then your review'])
  expect(found[0]?.props.color).toBe('claude')
  // The problem is whole, in its own color, and comes before the words.
  const row = (await drawnRows(band)).map(x => x.text)
  expect(await band.find({ type: 'Text', text: /^1 pending$/ })).toMatchObject({ props: { color: 'error' } })
  expect(row.indexOf('1 pending')).toBeGreaterThan(-1)
  expect(row.indexOf('1 pending')).toBeLessThan(row.indexOf('auto · next: PR drafted, then your review'))
  await expectNoNext(band)
  await band.unmount()

  // Under 110 the words take the under-90 form, after the problem, so the band still tells a going run from a
  // waiting one and from no run. Next still isn't drawn.
  for (const columns of [109, 100, 90, 80]) {
    band = await $.ui.mount(bandAt(columns))
    const short = await runWords(band)
    expect(short.map(x => x.text)).toEqual(['▸▸ your review'])
    expect(short[0]?.props.color).toBe('claude')
    const shortRow = (await drawnRows(band)).map(x => x.text)
    expect(shortRow.indexOf('1 pending')).toBeGreaterThan(-1)
    expect(shortRow.indexOf('1 pending')).toBeLessThan(shortRow.indexOf('▸▸ your review'))
    await expectNoNext(band)
    await band.unmount()
    expect((await bandRow($, columns)).width).toBeLessThanOrEqual(columns)
  }

  // The same while the run waits on the person: its turn ended, and the re-read (at once, on this world's clock)
  // found the run still there. The 90-to-109 form at 120, after the problem.
  await finish($)
  await settle()
  band = await $.ui.mount(bandAt(120))
  const waiting = await runWords(band)
  expect(waiting.map(x => x.text)).toEqual(['waiting for you'])
  expect(waiting[0]?.props).toMatchObject({ color: 'warning', bold: true })
  const waitingRow = (await drawnRows(band)).map(x => x.text)
  expect(waitingRow.indexOf('1 pending')).toBeGreaterThan(-1)
  expect(waitingRow.indexOf('1 pending')).toBeLessThan(waitingRow.indexOf('waiting for you'))
  await expectNoNext(band)
  await band.unmount()
  for (const columns of [109, 100, 90, 80]) {
    band = await $.ui.mount(bandAt(columns))
    const short = await runWords(band)
    expect(short.map(x => x.text)).toEqual(['◆ waiting'])
    expect(short[0]?.props).toMatchObject({ color: 'warning', bold: true })
    const shortRow = (await drawnRows(band)).map(x => x.text)
    expect(shortRow.indexOf('1 pending')).toBeGreaterThan(-1)
    expect(shortRow.indexOf('1 pending')).toBeLessThan(shortRow.indexOf('◆ waiting'))
    await expectNoNext(band)
    await band.unmount()
    expect((await bandRow($, columns)).width).toBeLessThanOrEqual(columns)
  }
  // And where the status names a gate, the short form names it.
  expect(runForms({ state: 'waiting', reason: null, stop: null, gate: 'plan approval' }, 100, true)?.forms).toEqual(['◆ plan approval'])
  expect(runForms({ state: 'waiting', reason: null, stop: null, gate: 'plan approval' }, 120, true)?.forms).toEqual(['waiting: plan approval', '◆ plan approval'])
  expect(runForms({ state: 'going', reason: null, stop: { long: 'PR drafted, then your review', short: 'your review' }, gate: '' }, 89, true)?.forms).toEqual(['▸▸ your review'])
})

test('nothing of the run is drawn with no task or in a map session', async ($, on) => {
  const files: Record<string, string> = {}
  world(on, files)
  on('process.run', () => { throw new Error('quorum-map: command not found') })
  // With no task the band leaves the row to the engine (the no-map baseline test says why there are two hooks).
  const engine: Parameters<typeof on<'ui.render'>>[1] = ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  }
  on('ui.render', { plugin: 'quorum' }, engine)
  on('ui.render', ($, e, next) => (e.plugin === undefined ? engine($, e, next) : next(e)))
  // The band and the pane, as a session started on these files draws them.
  const look = async (next: Record<string, string>) => {
    for (const k of Object.keys(files)) delete files[k]
    Object.assign(files, next)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await settle()
    const drawn: DrawnRow[][] = []
    for (const at of [bandAt(120), bandAt(80), ON_TERMINAL]) {
      const d = await $.ui.mount(at)
      drawn.push(await drawnRows(d))
      await d.unmount()
    }
    return drawn
  }
  const marker = { [RUN_MARKER]: `${RUN_SINCE}until review\nyes\n` }

  // No task on show.
  const empty = { '.git/HEAD': 'ref: refs/heads/main\n' }
  const bare = await look(empty)
  expect(await look({ ...empty, ...marker })).toEqual(bare)
  expect(bare.flat().some(x => x.text === 'engine')).toBe(true)

  // A map session, with a task on show: the band and the pane are the map's.
  const session = { ...onMap('BUILDING'), '.tasks/.map-sessions/sess-a': 'csv-everywhere\n' }
  const onTheMap = await look(session)
  expect(await look({ ...session, ...marker })).toEqual(onTheMap)
  expect(onTheMap.flat().some(x => x.text === ' MAP ')).toBe(true)
  expect(onTheMap.flat().some(x => /autopilot|auto ·|▸▸|run stopped/.test(x.text))).toBe(false)

  // The map session over, the task takes the band back, and the run is drawn with it.
  delete files['.tasks/.map-sessions/sess-a']
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-map leave sess-a' })
  const band = await $.ui.mount(bandAt(120))
  expect((await runWords(band)).map(x => x.text)).toEqual(['auto · next: end of review'])
  await expectNoNext(band)
  await band.unmount()
  expect((await runCard($, PANE.props.bodyColumns)).isDrawn).toBe(true)
})

// ---- A run's turn: waiting, stopped by a dead turn, and the re-read

// RUN_REREAD_MS in hooks/dashboard/register.tsx: how long after a main-session turn ends the task is read again.
const REREAD_MS = 500
// A world whose clock the test moves, so the re-read fires when the test says; the engine beneath answers a turn's
// start and end.
function runWorld(on: On, files: Record<string, string>) {
  const seen = world(on, files, '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  return { seen, clock }
}
// AskUserQuestion calls stay open until the test answers them, oldest first; `count` is how many are open now.
// Registered before world(), so it sits above the world's own tool.call hook.
function heldQuestions(on: On) {
  const open: (() => void)[] = []
  on('tool.call', { tool: 'AskUserQuestion' }, () => new Promise<{ result: Record<string, never> }>(resolve => { open.push(() => resolve({ result: {} })) }))
  return { answer: () => open.shift()?.(), count: () => open.length }
}
// Once `isArmed` is set, the next write of the atom `key` waits for `release`, which is null again once called: a
// test's way into the middle of a refresh (`run`: between its write of the task and its write of the run) or of a
// re-read's settling of the agent list (`agents`). `heldReads` holds the next read of the atom the same way.
const heldWrites = (on: On, key: 'run' | 'agents') => heldState(on, 'state.set', key)
const heldReads = (on: On, key: 'task') => heldState(on, 'state.get', key)
function heldState(on: On, event: 'state.get' | 'state.set', key: string) {
  const hold: { isArmed: boolean; release: (() => void) | null } = { isArmed: false, release: null }
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register(event, { plugin: 'quorum', key }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<unknown>) => {
    if (hold.isArmed) {
      hold.isArmed = false
      await new Promise<void>(resolve => { hold.release = () => { hold.release = null; resolve() } })
    }
    return next(e)
  })
  return hold
}
const ask = ($: Engine, agentId?: string) => $.tool.call({
  tool: 'AskUserQuestion',
  questions: [{ question: 'Approve the plan?', header: 'Plan', options: [{ label: 'Yes', description: 'Approve it' }, { label: 'No', description: 'Revise it' }], multiSelect: false }],
  ...(agentId ? { agentId } : {}),
})
const startTurn = ($: Engine, agentId?: string) => $.turn.start({ text: '', turnId: 'x', ...(agentId ? { agentId } : {}) })
function endTurn($: Engine, reason: 'answer' | 'error' | 'refusal' | 'aborted' = 'answer', agentId?: string) {
  const base = { ...(agentId ? { agentId } : {}), turnId: 'x', answer: '', durationMs: 1, isAborted: reason === 'aborted' }
  return reason === 'refusal' ? $.turn.complete({ ...base, reason, refusal: { category: null, explanation: null } }) : $.turn.complete({ ...base, reason })
}
// The band's row as drawn, from the root Box's direct children: each Text's whole text, the buttons' labels, and the
// row's width (a Text as its cells, a Button as the terminal draws it, `[ label ]`, its label plus 4, 1 between
// buttons, 2 between items).
type Drawing = { props?: Record<string, unknown>; children?: unknown[] }
const isDrawing = (c: unknown): c is Drawing => typeof c === 'object' && c !== null
const drawingText = (c: unknown): string => (typeof c === 'string' ? c : isDrawing(c) ? (c.children ?? []).map(drawingText).join('') : '')
async function bandRow($: Engine, columns: number) {
  const band = await $.ui.mount(bandAt(columns))
  const items = ((await band.findAll({ type: 'Box' }))[0]?.children ?? []).filter(isDrawing)
  await band.unmount()
  const texts: string[] = []
  const buttons: string[] = []
  let width = 2 * Math.max(0, items.length - 1)
  for (const item of items) {
    const labels = (item.children ?? []).filter(isDrawing).map(b => b.props?.label).filter((l): l is string => typeof l === 'string')
    if (labels.length > 0) {
      buttons.push(...labels)
      width += labels.reduce((n, l) => n + cellWidth(l) + 4, 0) + labels.length - 1
    } else {
      texts.push(drawingText(item))
      width += cellWidth(texts[texts.length - 1] ?? '')
    }
  }
  // The run's words are the row's last text, when it reads as one of their forms.
  const last = texts[texts.length - 1] ?? ''
  return { texts, buttons, width, words: /^(autopilot ·|auto ·|▸▸|waiting|◆ |◆…|run stopped)/.test(last) ? last : '' }
}
// The look of the Text that reads exactly `text` on the band.
async function wordsLook($: Engine, columns: number, text: string) {
  const band = await $.ui.mount(bandAt(columns))
  const props = (await band.findAll({ type: 'Text' })).find(x => x.text === text)?.props
  await band.unmount()
  return { color: props?.color, bold: props?.bold === true }
}
// Whether the Text that reads exactly `text` on the band can't wrap onto a second row: it is cut at the end if it
// must be, inside a Box that doesn't shrink.
async function wordsHeld($: Engine, columns: number, text: string) {
  const band = await $.ui.mount(bandAt(columns))
  const isCut = (await band.findAll({ type: 'Text' })).find(x => x.text === text)?.props.wrap === 'truncate-end'
  const isFixed = (await band.findAll({ type: 'Box' })).some(b => b.text === text && b.props.flexShrink === 0)
  await band.unmount()
  return isCut && isFixed
}
const STATE_MD = '.tasks/export-csv/state.md'
const inRun = (status: string, marker = RUN_SINCE): Record<string, string> => ({ ...repo(status), [STATE_MD]: calm(status), [RUN_MARKER]: marker })
// A run at BUILDING whose build's proof passes: a finished stage, so a run stopped there has a Next.
const builtRun = (marker = RUN_SINCE): Record<string, string> => ({ ...inRun('BUILDING', marker), '.tasks/export-csv/proof-build.md': proofWith([1, 2, 3]) })

test('a run waits on you from a question until its answer, and after a turn ends until the next begins', async ($, on) => {
  const held = heldQuestions(on)
  const files = inRun('PLANNING')
  const { clock } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const GOING = 'autopilot · next stop: plan approval'
  const WAITING = 'autopilot · waiting for you: plan approval'
  const words = async () => (await bandRow($, 140)).words
  expect(await words()).toBe(GOING)

  // (a) A question the main session asks: waiting from the call until it returns.
  let asked = ask($)
  await clock.settle()
  expect(await words()).toBe(WAITING)
  expect((await bandRow($, 140)).buttons).toEqual(['Dashboard'])
  held.answer()
  await asked
  expect(await words()).toBe(GOING)
  // A subagent's question changes nothing.
  asked = ask($, 'b1')
  await clock.settle()
  expect(await words()).toBe(GOING)
  held.answer()
  await asked
  expect(await words()).toBe(GOING)
  // Two questions open at once: waiting until the second returns.
  const first = ask($)
  const second = ask($)
  await clock.settle()
  held.answer()
  await first
  expect(await words()).toBe(WAITING)
  held.answer()
  await second
  expect(await words()).toBe(GOING)

  // (b) The turn ends with an answer: waiting begins at the re-read, not before, and ends at the next turn's start.
  await endTurn($)
  expect(await words()).toBe(GOING)
  await clock.advance(REREAD_MS - 1)
  expect(await words()).toBe(GOING)
  await clock.advance(1)
  expect(await words()).toBe(WAITING)
  // A subagent's turn starting or ending leaves the wait as it is.
  await startTurn($, 'b1')
  await endTurn($, 'error', 'b1')
  await clock.advance(REREAD_MS)
  expect(await words()).toBe(WAITING)
  await startTurn($)
  expect(await words()).toBe(GOING)
  // A subagent's turn ending never starts a wait, or a re-read.
  await endTurn($, 'answer', 'b1')
  await clock.advance(REREAD_MS)
  expect(await words()).toBe(GOING)

  // The questions of the turn that entered the run count too: the turn began outside a run.
  delete files[RUN_MARKER]
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-run leave sess-a' })
  await startTurn($)
  expect(await words()).toBe('')
  files[RUN_MARKER] = RUN_SINCE
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-run enter sess-a' })
  expect(await words()).toBe(GOING)
  asked = ask($)
  await clock.settle()
  expect(await words()).toBe(WAITING)
  held.answer()
  await asked
  expect(await words()).toBe(GOING)
})

test('a stop the Stop hook sends back to work never reads as waiting', async ($, on) => {
  const { clock } = runWorld(on, inRun('BUILDING'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const GOING = 'autopilot · next stop: PR drafted, then your review'
  const drawn: string[] = []
  const look = async () => { drawn.push((await bandRow($, 140)).words) }
  await look()
  // The turn ends with an answer, and the work goes on in a new turn before the delay is over.
  await endTurn($)
  await look()
  await clock.advance(REREAD_MS - 100)
  await look()
  await startTurn($)
  await look()
  // The re-read fires in the new turn: it reads the task, and starts no wait.
  await clock.advance(100)
  await look()
  await clock.advance(10 * REREAD_MS)
  await look()
  expect(drawn).toEqual([GOING, GOING, GOING, GOING, GOING, GOING])
})

test("what a turn's end left to write never lands on the turn that started since", async ($, on) => {
  const held = heldQuestions(on)
  // runWorld(), with an engine that answers a turn's end only when the test lets it, once `gate.isShut`.
  const gate = { isShut: false, waiting: [] as (() => void)[], arrived: [] as (() => void)[] }
  // The task's file calls `atRead.next` once, the next time the dashboard reads its files: the test's way into the
  // middle of a refresh.
  const atRead: { next: (() => void) | null } = { next: null }
  const files = inRun('PLANNING')
  const stateMd = files[STATE_MD]
  Object.defineProperty(files, STATE_MD, { enumerable: true, get: () => { const act = atRead.next; atRead.next = null; act?.(); return stateMd } })
  world(on, files, '/repo', {}, [], { clock: false })
  const clock = mock.clock(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', async (_, e) => {
    if (gate.isShut) {
      await new Promise<void>(resolve => {
        gate.waiting.push(resolve)
        for (const a of gate.arrived.splice(0)) a()
      })
    }
    return { text: e.answer }
  })
  const reached = () => (gate.waiting.length > 0 ? Promise.resolve() : new Promise<void>(resolve => { gate.arrived.push(resolve) }))
  const open = () => { gate.isShut = false; for (const w of gate.waiting.splice(0)) w() }
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const GOING = 'autopilot · next stop: plan approval'
  const WAITING = 'autopilot · waiting for you: plan approval'
  const words = async () => (await bandRow($, 140)).words
  expect(await words()).toBe(GOING)

  for (const reason of ['error', 'refusal', 'aborted', 'answer'] as const) {
    // The next turn starts while the end of the last one still reads the task.
    const ended = endTurn($, reason)
    await startTurn($)
    await ended
    // The new turn works: no dead turn is told of it, and the re-read starts no wait in it.
    expect(await words()).toBe(GOING)
    await clock.advance(10 * REREAD_MS)
    expect(await words()).toBe(GOING)

    // The next turn starts before the engine has answered the end of the last one.
    gate.isShut = true
    const late = endTurn($, reason)
    await reached()
    await startTurn($)
    open()
    await late
    expect(await words()).toBe(GOING)
    await clock.advance(10 * REREAD_MS)
    expect(await words()).toBe(GOING)
  }

  // The engine answers a turn's end only after the next turn has started and ended with an answer: the late end
  // leaves the second turn's re-read as it is, so the wait begins at it.
  gate.isShut = true
  const overtaken = endTurn($)
  await reached()
  gate.isShut = false
  await startTurn($)
  await endTurn($)
  open()
  await overtaken
  expect(await words()).toBe(GOING)
  await clock.advance(REREAD_MS - 1)
  expect(await words()).toBe(GOING)
  await clock.advance(1)
  expect(await words()).toBe(WAITING)
  await startTurn($)

  // The engine answers a turn's end only after the session has started again: the re-read the start dropped isn't
  // set again, so the task isn't read a second time.
  gate.isShut = true
  const outlived = endTurn($)
  await reached()
  gate.isShut = false
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  open()
  await outlived
  let isReadAgain = false
  atRead.next = () => { isReadAgain = true }
  await clock.advance(10 * REREAD_MS)
  expect(isReadAgain).toBe(false)
  atRead.next = null
  expect(await words()).toBe(GOING)
  await startTurn($)

  // A turn ends with an answer, and its re-read is reading the task when the next turn starts and ends as well:
  // the wait begins at the second turn's own re-read, not at the first's.
  await endTurn($)
  let nextTurn: Promise<unknown> = Promise.resolve()
  atRead.next = () => { nextTurn = startTurn($).then(() => endTurn($)) }
  await clock.advance(REREAD_MS)
  expect(atRead.next).toBeNull()
  await nextTurn
  expect(await words()).toBe(GOING)
  await clock.advance(REREAD_MS - 1)
  expect(await words()).toBe(GOING)
  await clock.advance(1)
  expect(await words()).toBe(WAITING)

  // A question still open when the next turn starts isn't counted in it: its late return leaves the new turn's
  // own question open.
  await startTurn($)
  const asked = ask($)
  expect(await words()).toBe(WAITING)
  await startTurn($)
  expect(await words()).toBe(GOING)
  const askedNext = ask($)
  expect(await words()).toBe(WAITING)
  held.answer()
  await asked
  expect(await words()).toBe(WAITING)
  held.answer()
  await askedNext
  expect(await words()).toBe(GOING)
})

test('a run has stopped on a stuck status or a dead turn, and a status reason outlasts the next turn', async ($, on) => {
  const held = heldQuestions(on)
  const files = inRun('BUILDING')
  const { clock } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const GOING = 'autopilot · next stop: PR drafted, then your review'
  const words = async () => (await bandRow($, 140)).words
  const color = async () => (await wordsLook($, 140, 'run stopped')).color
  const to = async (status: string) => {
    files[STATE_MD] = calm(status)
    await $.tool.call({ tool: 'Bash', command: `bin/quorum-state set status ${status}` })
  }
  expect(await words()).toBe(GOING)

  // A dead turn: an API error, a refusal, an interrupt. Each clears at the next turn's start.
  for (const [reason, look] of [['error', 'error'], ['refusal', 'error'], ['aborted', 'warning']] as const) {
    await endTurn($, reason)
    expect(await words()).toBe('run stopped')
    expect(await color()).toBe(look)
    // The re-read doesn't turn a dead turn into a wait.
    await clock.advance(REREAD_MS)
    expect(await words()).toBe('run stopped')
    // A subagent's turn starting clears nothing.
    await startTurn($, 'b1')
    expect(await words()).toBe('run stopped')
    await startTurn($)
    expect(await words()).toBe(GOING)
  }
  // A subagent's dead turn stops nothing.
  await endTurn($, 'error', 'b1')
  expect(await words()).toBe(GOING)

  // A stuck status, with the marker: stopped, and still stopped after the next turn starts.
  for (const status of ['ESCALATED', 'HALTED']) {
    await to(status)
    expect(await words()).toBe('run stopped')
    expect(await color()).toBe('error')
    await startTurn($)
    expect(await words()).toBe('run stopped')
    // A status reason wins over a turn reason: an interrupt alone would read amber.
    await endTurn($, 'aborted')
    expect(await words()).toBe('run stopped')
    expect(await color()).toBe('error')
    // Stopped wins over waiting: an answered turn's re-read, and an open question.
    await startTurn($)
    await endTurn($)
    await clock.advance(REREAD_MS)
    expect(await words()).toBe('run stopped')
    const asked = ask($)
    await clock.settle()
    expect(await words()).toBe('run stopped')
    held.answer()
    await asked
    await startTurn($)
  }
  // The status's part holds until the status changes.
  await to('BUILDING')
  expect(await words()).toBe(GOING)
  // A dead turn wins over an open question too.
  const asked = ask($)
  await clock.settle()
  expect(await words()).toBe('autopilot · waiting for you')
  await endTurn($, 'error')
  expect(await words()).toBe('run stopped')
  held.answer()
  await asked
  // And with the marker gone nothing has stopped: the band is today's, a build in mid-stage with no Next.
  delete files[RUN_MARKER]
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-run leave sess-a' })
  expect(await words()).toBe('')
  expect((await bandRow($, 140)).buttons).toEqual(['Dashboard'])
})

test("an ESCALATED written after the turn's end is seen at the re-read, as stopped", async ($, on) => {
  const files = inRun('BUILDING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const GOING = 'autopilot · next stop: PR drafted, then your review'
  const words = async () => (await bandRow($, 140)).words
  const reads = () => seen.reads.filter(p => p === `/repo/${STATE_MD}`).length
  // How many times one re-read of the task reads state.md.
  let before = reads()
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-state get status' })
  const once = reads() - before
  expect(once).toBeGreaterThan(0)

  // The turn ends, and only then the Stop hook writes ESCALATED, with nothing to prompt a re-read. The turn's end
  // returned with the clock where it was: it didn't wait for the delay.
  await endTurn($)
  expect(clock.now()).toBe(0)
  files[STATE_MD] = calm('ESCALATED')
  const drawn = [await words()]
  await clock.advance(REREAD_MS - 1)
  drawn.push(await words())
  expect((await bandRow($, 140)).texts[0]).toBe(' Build · paused ')
  await clock.advance(1)
  drawn.push(await words())
  await clock.advance(10 * REREAD_MS)
  drawn.push(await words())
  // Stopped at the re-read, and never the waiting words.
  expect(drawn).toEqual([GOING, GOING, 'run stopped', 'run stopped'])
  expect(await bandRow($, 140)).toMatchObject({ buttons: ['Dashboard'] })
  expect((await bandRow($, 140)).texts[0]).toBe(' escalated · Build ')

  // A second turn ending before the first's re-read fires leaves one re-read, the second's.
  files[STATE_MD] = calm('BUILDING')
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-state set status BUILDING' })
  await startTurn($)
  await endTurn($)
  await clock.advance(300)
  await startTurn($)
  await endTurn($)
  before = reads()
  // The first's time, and up to the second's: the first timer was cancelled, so nothing is read.
  await clock.advance(200)
  expect(reads()).toBe(before)
  await clock.advance(REREAD_MS - 200 - 1)
  expect(reads()).toBe(before)
  expect(await words()).toBe(GOING)
  // The second's: one re-read, and the wait begins.
  await clock.advance(1)
  expect(reads()).toBe(before + once)
  expect(await words()).toBe('autopilot · waiting for you')
  await clock.advance(10 * REREAD_MS)
  expect(reads()).toBe(before + once)

  // The run left after the turn's end (the marker is gone, with nothing to prompt a re-read): the re-read finds no
  // marker and draws nothing of the run.
  await startTurn($)
  await endTurn($)
  delete files[RUN_MARKER]
  await clock.advance(REREAD_MS)
  expect(await bandRow($, 140)).toMatchObject({ words: '', buttons: ['Dashboard'] })
  // Outside a run a turn's end sets no re-read.
  await startTurn($)
  await endTurn($)
  before = reads()
  await clock.advance(10 * REREAD_MS)
  expect(reads()).toBe(before)
})

test('while the run waits on you the words are amber and name the gate open now', async ($, on) => {
  const files = inRun('PLANNING')
  const { clock } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // A turn that ended with an answer, once the re-read has found the run still there.
  const wait = async (next: Record<string, string>) => {
    await reload($, files, next)
    await startTurn($)
    await endTurn($)
    await clock.advance(REREAD_MS)
  }
  const check = async (forms: readonly (readonly [number, string])[]) => {
    for (const [columns, words] of forms) {
      const row = await bandRow($, columns)
      expect(row.words).toBe(words)
      expect(row.width).toBeLessThanOrEqual(columns)
      // No Next at any width: the run isn't waiting for a command.
      expect(row.buttons).toEqual(['Dashboard'])
      expect(await wordsLook($, columns, words)).toEqual({ color: 'warning', bold: true })
      expect(await wordsHeld($, columns, words)).toBe(true)
    }
  }
  // A gate the status names. With the plan review's progress (13) the row with the long form is 123 columns, so
  // under that it steps down (the overflow test).
  await wait(inRun('PLANNING'))
  expect((await bandRow($, 125)).width).toBe(123)
  await check([[125, 'autopilot · waiting for you: plan approval'], [123, 'autopilot · waiting for you: plan approval'], [109, 'waiting: plan approval'], [100, 'waiting: plan approval'], [90, 'waiting: plan approval'], [89, '◆ plan approval'], [80, '◆ plan approval']])
  await wait(inRun('DRAFT-AWAITING-VISUAL-SIGNOFF'))
  // (The sign-off's long badge leaves less room: each form here is the first that fits its width.)
  await check([[150, 'autopilot · waiting for you: mockup sign-off'], [131, 'autopilot · waiting for you: mockup sign-off'], [130, 'waiting: mockup sign-off'], [110, '◆ mockup sign-off'], [109, 'waiting: mockup sign-off'], [89, '◆ mockup sign-off']])
  // With --yes the run's next stop at PLANNING is past plan approval, and the gate open now is still plan approval.
  await wait(inRun('PLANNING', `${RUN_SINCE}yes\n`))
  await check([[125, 'autopilot · waiting for you: plan approval'], [100, 'waiting: plan approval'], [80, '◆ plan approval']])
  await startTurn($)
  expect((await bandRow($, 140)).words).toBe('autopilot · next stop: PR drafted, then your review')
  // No gate to name: the generic words.
  await wait(inRun('BUILDING'))
  await check([[120, 'autopilot · waiting for you'], [110, 'autopilot · waiting for you'], [109, 'waiting for you'], [100, 'waiting for you'], [90, 'waiting for you'], [89, '◆ waiting'], [80, '◆ waiting']])
})

test('a stopped run reads run stopped, with a Next that fills /quorum:run', async ($, on) => {
  const files = inRun('BUILDING')
  const { seen } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // What one press of Next filled. One press, one fill, so the text read is this press's own and not an earlier one's.
  const press = async (columns: number) => {
    const before = seen.filled.length
    const band = await $.ui.mount(bandAt(columns))
    await band.press({ key: 'next' })
    await settle()
    await band.unmount()
    expect(seen.filled.length).toBe(before + 1)
    return seen.filled[seen.filled.length - 1]
  }
  // `run stopped` whole, in its color and held to one row, beside a Next and Dashboard, on a row that fits.
  const check = async (color: string, next: string, fills: string) => {
    for (const columns of [120, 110, 109, 100, 80, 70]) {
      const row = await bandRow($, columns)
      expect(row.words).toBe('run stopped')
      expect(row.buttons).toEqual([columns >= 110 ? next : '▶ Next', 'Dashboard'])
      expect(row.width).toBeLessThanOrEqual(columns)
      expect(await wordsLook($, columns, 'run stopped')).toEqual({ color, bold: false })
      expect(await wordsHeld($, columns, 'run stopped')).toBe(true)
    }
    expect(await press(120)).toBe(fills)
    expect(await press(80)).toBe(fills)
  }

  // `run stopped` whole, in its color and held to one row, beside Dashboard alone.
  const checkNoNext = async (color: string) => {
    for (const columns of [120, 110, 109, 100, 80, 70]) {
      const row = await bandRow($, columns)
      expect(row.words).toBe('run stopped')
      expect(row.buttons).toEqual(['Dashboard'])
      expect(row.width).toBeLessThanOrEqual(columns)
      expect(await wordsLook($, columns, 'run stopped')).toEqual({ color, bold: false })
      expect(await wordsHeld($, columns, 'run stopped')).toBe(true)
    }
  }

  // A dead turn at a finished stage (the build's proof passes): an API error and a refusal in red, an interrupt in
  // amber.
  await reload($, files, builtRun())
  await endTurn($, 'error')
  await check('error', '▶ /quorum:run', '/quorum:run ')
  await startTurn($)
  await endTurn($, 'refusal')
  await check('error', '▶ /quorum:run', '/quorum:run ')
  await startTurn($)
  await endTurn($, 'aborted')
  await check('warning', '▶ /quorum:run', '/quorum:run ')
  await startTurn($)
  // At an unfinished stage the badge reads paused, with no Next.
  await reload($, files, inRun('BUILDING'))
  await endTurn($, 'error')
  await checkNoNext('error')
  expect((await bandRow($, 120)).texts[0]).toBe(' Build · paused ')
  await startTurn($)
  // ESCALATED, in a run or not, draws no Next.
  await reload($, files, { ...repo('ESCALATED'), [STATE_MD]: calm('ESCALATED') })
  expect((await bandRow($, 120)).buttons).toEqual(['Dashboard'])
  await reload($, files, inRun('ESCALATED'))
  await checkNoNext('error')
  // Beside a problem `run stopped` is whole too.
  await reload($, files, { ...repo('ESCALATED'), [RUN_MARKER]: RUN_SINCE })
  expect((await bandRow($, 120)).texts).toContain('1 pending')
  await checkNoNext('error')
  // The Next continues the run to where it was started to stop: the marker's --until, never its --yes, whatever
  // their order in the marker, in the label from 110 columns and in what a press fills at any width.
  const UNTIL = '/quorum:run --until review'
  for (const [marker, command] of [
    [`${RUN_SINCE}until review\nyes\n`, UNTIL],
    [`${RUN_SINCE}yes\nuntil review\n`, UNTIL],
    [`${RUN_SINCE}until review\n`, UNTIL],
    [`${RUN_SINCE}yes\n`, '/quorum:run'],
    // The line `quorum-run escalated` adds for the run guard changes nothing here.
    [`${RUN_SINCE}until review\nyes\nescalated\n`, UNTIL],
    [`${RUN_SINCE}escalated\n`, '/quorum:run'],
  ] as const) {
    await reload($, files, builtRun(marker))
    await endTurn($, 'error')
    await check('error', `▶ ${command}`, `${command} `)
    await startTurn($)
  }
  // The same for an interrupt, and beside a problem.
  await reload($, files, builtRun(`${RUN_SINCE}until review\nyes\n`))
  await endTurn($, 'aborted')
  await check('warning', `▶ ${UNTIL}`, `${UNTIL} `)
  await startTurn($)
  await reload($, files, { ...builtRun(`${RUN_SINCE}until review\nyes\n`), [STATE_MD]: state('BUILDING') })
  await endTurn($, 'error')
  expect((await bandRow($, 200)).texts).toContain('1 pending')
  await check('error', `▶ ${UNTIL}`, `${UNTIL} `)
  // A draft that is already the command is never doubled: the bare command gives way to the command with the run's
  // flags, and the command with its flags, with more after them, or with flags of the person's own stays as typed.
  await reload($, files, builtRun(`${RUN_SINCE}until review\n`))
  for (const [draft, fills] of [
    ['/quorum:run', '/quorum:run --until review '],
    ['/quorum:run --until review', '/quorum:run --until review'],
    ['/quorum:run --until review --models', '/quorum:run --until review --models'],
    ['/quorum:run --yes', '/quorum:run --yes'],
    // Whatever whitespace follows the command in the draft.
    ['/quorum:run\n--yes', '/quorum:run\n--yes'],
    ['/quorum:run\t--yes', '/quorum:run\t--yes'],
    ['focus on the CSV quoting', '/quorum:run --until review focus on the CSV quoting'],
  ] as const) {
    seen.draft = draft
    expect(await press(120)).toBe(fills)
    expect(await press(80)).toBe(fills)
  }
  await reload($, files, builtRun())
  seen.draft = '/quorum:run'
  expect(await press(120)).toBe('/quorum:run')
  seen.draft = ''
  await startTurn($)
  // HALTED keeps the status's own Next, as it is outside a run: /quorum:run doesn't continue a halted task, with
  // the run's flags or without.
  await reload($, files, { ...repo('HALTED'), [STATE_MD]: calm('HALTED') })
  const own = (await bandRow($, 120)).buttons[0] ?? ''
  expect(own).toMatch(/^▶ \/quorum:(?!run$)/)
  await reload($, files, inRun('HALTED'))
  await check('error', own, `${own.slice(2)} `)
  await reload($, files, inRun('HALTED', `${RUN_SINCE}until review\nyes\n`))
  await check('error', own, `${own.slice(2)} `)
})

test("the band never overflows during a run: the run's words are cut at the end", async ($, on) => {
  const LONG = 'export-customers-as-csv-file'
  expect(cellWidth(`${LONG} · MEDIUM`)).toBe(37)
  // The same files for a task with the long slug.
  const long = (from: Record<string, string>) => Object.fromEntries(Object.entries(from).map(([k, v]) => [k.split('export-csv').join(LONG), v.split('export-csv').join(LONG)]))
  const noPending = (from: Record<string, string>) => Object.fromEntries(Object.entries(from).map(([k, v]) => [k, v.replace('pending_findings: ["app/report.py:42"]', 'pending_findings: []')]))
  const twelve = filesTsv(Array.from({ length: 12 }, (_, i) => fileRow('M', '1', '0', `src/f${i}.ts`)))
  const one = filesTsv([fileRow('M', '1', '0', 'src/a.ts')])
  const STALE = '9'.repeat(40)
  const files = inRun('DRAFT-AWAITING-VISUAL-SIGNOFF')
  const { clock } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // The task in `next`, in a run that goes, waits (an answered turn, re-read), or stopped on a dead turn.
  const to = async (next: Record<string, string>, turn: 'going' | 'waiting' | 'error' = 'going') => {
    await reload($, files, { ...next, [RUN_MARKER]: RUN_SINCE })
    await startTurn($)
    if (turn !== 'going') await endTurn($, turn === 'waiting' ? 'answer' : 'error')
    if (turn === 'waiting') await clock.advance(REREAD_MS)
  }
  // The columns the words have, their gap aside: what the row leaves once everything else on it is drawn.
  const room = (columns: number, row: { width: number; words: string }) => columns - row.width + cellWidth(row.words)
  const DOTS = /^[✓●◆✗○–]{6}/

  // Waiting at 56 at the mockup sign-off (` sign off `, 10): beside the stage dots and the stage's name (11) the
  // shortest form (17) has 16 columns, so the dots give way and it is drawn whole.
  await to(inRun('DRAFT-AWAITING-VISUAL-SIGNOFF'), 'waiting')
  let row = await bandRow($, 56)
  expect(cellWidth('◆ mockup sign-off')).toBe(17)
  expect(row.width + 2 + 11).toBeGreaterThan(56)
  expect(row.width).toBeLessThanOrEqual(56)
  expect(row.texts).toEqual([' sign off ', '◆ mockup sign-off'])
  expect(row.buttons).toEqual(['Dashboard'])
  expect(await wordsHeld($, 56, row.words)).toBe(true)
  // At 43 the form doesn't fit whole even without the dots (44), so they stay, and it is cut at the end to the 3
  // columns left: the rest is whole.
  row = await bandRow($, 43)
  expect(room(43, row)).toBe(3)
  expect(row.width).toBeLessThanOrEqual(43)
  expect(row.words).toMatch(/^◆.*…$/)
  expect(row.texts[0]).toBe(' sign off ')
  expect(row.texts[1]).toMatch(DOTS)
  expect(row.texts.length).toBe(3)
  expect(row.buttons).toEqual(['Dashboard'])
  expect(await wordsHeld($, 43, row.words)).toBe(true)

  // ESCALATED at 70 with a problem: the problem is cut, and `run stopped` is whole. ESCALATED has no Next.
  await to(checksTask('ESCALATED', '1a2b3c4', STALE, { fail: [1, 2], pending: true }))
  const whole = '✗ 2 checks failing'
  row = await bandRow($, 70)
  expect(row.width - cellWidth(row.texts[row.texts.length - 2] ?? '') + cellWidth(whole)).toBeGreaterThan(70)
  expect(row.width).toBeLessThanOrEqual(70)
  expect(row.texts[row.texts.length - 2]).toMatch(/^✗ .*…$/)
  expect(whole.startsWith((row.texts[row.texts.length - 2] ?? '').slice(0, -1))).toBe(true)
  expect(row.words).toBe('run stopped')
  expect(row.buttons).toEqual(['Dashboard'])
  // The words can't wrap onto a second row, whatever the terminal makes of the rest.
  expect(await wordsHeld($, 70, 'run stopped')).toBe(true)

  // Going at 120, the row leaving the words 42 columns: the long form (51) steps down to the 90-to-109 form, whole.
  await to({ ...inRun('BUILDING'), [LIST]: twelve })
  row = await bandRow($, 120)
  expect(row.texts.slice(0, -1).map(cellWidth)).toEqual([16, 19, 12, 8])
  expect(room(120, row)).toBe(42)
  expect(cellWidth('autopilot · next stop: PR drafted, then your review')).toBe(51)
  expect(row.words).toBe('auto · next: PR drafted, then your review')
  expect(row.texts).toEqual([' Build · paused ', 'export-csv · MEDIUM', expect.stringMatching(/ Build$/), '12 files', row.words])
  expect(row.buttons).toEqual(['Dashboard'])

  // Going at 120 with the long slug, progress and a file count: beside the slug (37) the words have 5 columns,
  // under the shortest form's 31, so the slug and risk give way and the forms are tried again: 44 columns, where
  // the 90-to-109 form (41) is drawn whole. The dots stay.
  const reviewing = { ...long(noPending(inRounds([NOTHING_KEPT, null]))), [`.tasks/${LONG}/files.tsv`]: one }
  await to(reviewing)
  row = await bandRow($, 120)
  expect(row.texts.slice(0, -1).map(cellWidth)).toEqual([17, 17, 13, 6])
  expect(room(120, row)).toBe(44)
  expect(cellWidth('▸▸ PR drafted, then your review')).toBe(31)
  expect(row.width).toBeLessThanOrEqual(120)
  expect(row.words).toBe('auto · next: PR drafted, then your review')
  expect(row.texts.slice(0, -1)).toEqual([' Review · paused ', expect.stringMatching(/ Review 2\/3$/), expect.stringMatching(/^reviewers \d\/\d$/), '1 file'])
  expect(row.buttons).toEqual(['Dashboard'])
  // At 166 there is room for the slug beside the long form.
  row = await bandRow($, 166)
  expect(row.texts).toContain(`${LONG} · MEDIUM`)
  expect(row.words).toBe('autopilot · next stop: PR drafted, then your review')

  // Going at 126 with the long slug, check progress, a file count and a review beside the task: the row is wider
  // than the band without any words, and no form fits whole even with the slug and the dots gone (25 columns, under
  // the shortest form's 31). So the slug goes, since the row is too wide with it, the dots stay, and the shortest
  // form is cut at the end to the 6 columns left; the rest of the row is whole.
  const crowded = { ...long(noPending(checksTask('IN_REVIEW', '1a2b3c4', AT_HEAD))), [`.tasks/${LONG}/files.tsv`]: one, '.tasks/review-pr-12/state.md': reviewState('REVIEWING', 'HIGH') }
  await to(crowded)
  row = await bandRow($, 126)
  expect(row.texts.slice(0, -1).map(cellWidth)).toEqual([17, 17, 28, 6, 27])
  expect(room(126, row)).toBe(6)
  expect(room(126, row) + 2 + 17).toBeLessThan(31)
  expect(row.width).toBeLessThanOrEqual(126)
  expect(row.words).toBe('▸▸ PR…')
  expect(row.texts.slice(0, -1)).toEqual([' Review · paused ', expect.stringMatching(/ Review 2\/3$/), expect.stringMatching(/^reviewers \d\/\d · checks 24\/24$/), '1 file', expect.stringMatching(/^review-pr-12: reviewers \d\/\d$/)])
  expect(row.buttons).toEqual(['Dashboard'])

  // The first task at 100, where the progress and the file count aren't drawn: 17 columns, under the 90-to-109
  // form's 24, and the under-90 form (14) is drawn whole, beside the slug.
  await to(reviewing)
  row = await bandRow($, 100)
  expect(row.texts.slice(0, -1).map(cellWidth)).toEqual([8, 37, 17])
  expect(room(100, row)).toBe(17)
  expect(cellWidth('auto · next: your review')).toBe(24)
  expect(row.words).toBe('▸▸ your review')
  expect(row.width).toBeLessThanOrEqual(100)

  // Going at 110 with three problems: no form fits whole even without the slug and the dots, and the row is too
  // wide without any words, so the slug and the dots go, no words are drawn, and then the problems are cut; the
  // progress and the file count are whole.
  const three = { ...long(checksTask('IN_REVIEW', '1a2b3c4', STALE, { fail: [1], pending: true })), [`.tasks/${LONG}/files.tsv`]: one }
  await to(three)
  const joined = '✗ 1 check failing · proof older than HEAD · 1 pending'
  row = await bandRow($, 110)
  expect(row.texts.length).toBe(4)
  const [badge, progress, count, problems] = row.texts
  // The badge, progress, file count, joined problems, Dashboard and gaps are more than the band.
  expect(row.width - cellWidth(problems ?? '') + cellWidth(joined)).toBeGreaterThan(110)
  expect(row.width).toBeLessThanOrEqual(110)
  expect(badge).toBe(' Review · paused ')
  expect(progress).toMatch(/^reviewers \d\/\d · checks stale$/)
  expect(count).toBe('1 file')
  expect(problems).toMatch(/…$/)
  expect(joined.startsWith((problems ?? '').slice(0, -1))).toBe(true)
  expect(row.words).toBe('')
  expect(row.buttons).toEqual(['Dashboard'])

  // Stopped at 90 (ESCALATED, no problem) with the long slug: the slug and risk give way, and the row fits.
  await to(long(inRun('ESCALATED')))
  row = await bandRow($, 90)
  expect(row.width + 2 + 37).toBeGreaterThan(90)
  expect(row.width).toBeLessThanOrEqual(90)
  expect(row.texts).toEqual([' escalated ', expect.stringMatching(DOTS), 'run stopped'])
  expect(row.buttons).toEqual(['Dashboard'])
  // At 140 there is room for it.
  expect((await bandRow($, 140)).texts).toContain(`${LONG} · MEDIUM`)

  // Stopped by a turn that died at 61, at the mockup sign-off, which keeps its own Next: the stage dots and the
  // stage's name (11) give way.
  await to(inRun('DRAFT-AWAITING-VISUAL-SIGNOFF'), 'error')
  row = await bandRow($, 61)
  expect(row.width + 2 + 11).toBeGreaterThan(61)
  expect(row.width).toBeLessThanOrEqual(61)
  expect(row.texts).toEqual([' sign off ', 'run stopped'])
  expect(row.buttons).toEqual(['▶ Next', 'Dashboard'])
  expect((await bandRow($, 140)).texts[2]).toMatch(DOTS)

  // Stopped at 120 with two problems: the joined problems are cut, and the row fits.
  // (Escalated from Build, so the row has no reviewers to count and the problems keep some of their room.)
  await to(Object.fromEntries(Object.entries(checksTask('ESCALATED', '1a2b3c4', STALE, { pending: true })).map(([k, v]) => [k, v.replace('stop_blocks: 0\n', 'stop_blocks: 0\nescalated_from: BUILDING\n')])))
  const two = 'proof older than HEAD · 1 pending'
  row = await bandRow($, 120)
  const cut = row.texts[row.texts.length - 2] ?? ''
  expect(row.width - cellWidth(cut) + cellWidth(two)).toBeGreaterThan(120)
  expect(row.width).toBeLessThanOrEqual(120)
  expect(cut).toMatch(/^proof .*…$/)
  expect(two.startsWith(cut.slice(0, -1))).toBe(true)
  expect(row.words).toBe('run stopped')
  expect(row.buttons).toEqual(['Dashboard'])

  // Stopped at 110 with reviewer and check progress, a file count and a review beside the task: after the slug and
  // the dots, the three extras give way, and `run stopped` is whole. Review in mid-stage has no Next.
  const beside = { ...noPending(checksTask('IN_REVIEW', '1a2b3c4', AT_HEAD)), [LIST]: one, '.tasks/review-pr-12/state.md': reviewState('REVIEWING', 'HIGH') }
  await to(beside, 'error')
  const wide = await bandRow($, 200)
  expect(wide.texts).toEqual([' Review · paused ', 'export-csv · MEDIUM', expect.stringMatching(/ Review 2\/3$/), expect.stringMatching(/^reviewers \d\/\d · checks 24\/24$/), '1 file', expect.stringMatching(/^review-pr-12: reviewers \d\/\d$/), 'run stopped'])
  // Without the slug and the dots the row is still wider than 110.
  expect(wide.width - 2 * 2 - cellWidth(wide.texts[1] ?? '') - cellWidth(wide.texts[2] ?? '')).toBeGreaterThan(110)
  row = await bandRow($, 110)
  expect(row.width).toBeLessThanOrEqual(110)
  expect(row.texts).toEqual([' Review · paused ', 'run stopped'])
  expect(row.buttons).toEqual(['Dashboard'])

  // fitRun called directly. Going and waiting never read the same, whatever room the words get, and a cut form keeps
  // its own first glyph: at PLANNING the next stop and the gate are the same words.
  const marker = { since: '09:41', until: '' as const, isYes: false }
  const base = { badge: ' PLANNING ', id: '', rail: '', extras: [] as string[], problem: '', buttons: ['Dashboard'] }
  const taken = cellWidth(base.badge) + 2 + cellWidth('Dashboard') + 4
  for (const status of ['PLANNING', 'DRAFT-AWAITING-VISUAL-SIGNOFF', 'BUILDING']) {
    const going = runView(marker, status, 'MEDIUM', { asking: 0, ended: null, isIdle: false })
    const waiting = runView(marker, status, 'MEDIUM', { asking: 0, ended: 'answer', isIdle: true })
    expect([going.state, waiting.state]).toEqual(['going', 'waiting'])
    for (const size of [120, 100, 80]) {
      const goes = runForms(going, size, false)?.forms ?? []
      const waits = runForms(waiting, size, false)?.forms ?? []
      for (let cells = 1; cells <= 60; cells++) {
        // `cells` columns for the words, after their gap.
        const g = fitRun(taken + 2 + cells, base, goes, false).words
        const w = fitRun(taken + 2 + cells, base, waits, false).words
        expect(cellWidth(g)).toBeLessThanOrEqual(cells)
        expect(cellWidth(w)).toBeLessThanOrEqual(cells)
        if (g !== '' || w !== '') expect(g).not.toBe(w)
        if (g !== '' && !goes.includes(g)) expect(g).toMatch(/^▸▸.*…$/)
        if (w !== '' && !waits.includes(w)) expect(w).toMatch(/^◆.*…$/)
      }
      // The least drawn is the first glyph and the cut's mark.
      expect(fitRun(taken + 2 + 3, base, goes, false).words).toBe('▸▸…')
      expect(fitRun(taken + 2 + 2, base, goes, false).words).toBe('')
      expect(fitRun(taken + 2 + 2, base, waits, false).words).toBe('◆…')
      expect(fitRun(taken + 2 + 1, base, waits, false).words).toBe('')
    }
  }
  // A trail gets what the rest leaves it, 2 from the badge: whole, cut at the end, or '' when not even its first
  // word and the cut's mark fit.
  const trailed = { ...base, trail: 'Bash grep foo' }
  expect(fitRun(taken + 2 + 13, trailed, [], false).trail).toBe('Bash grep foo')
  expect(fitRun(taken + 2 + 5, trailed, [], false).trail).toBe('Bash…')
  expect(fitRun(taken + 2 + 4, trailed, [], false).trail).toBe('')
  // No forms (a going run with no next stop): no words, and nothing thrown, at any width.
  for (const columns of [0, 1, 20, 120]) expect(fitRun(columns, base, [], false).words).toBe('')
  expect(fitRun(120, base, [], true).words).toBe('')
  // The extras go last: on a band too small for them once the slug, the dots, the words and the problem have gone.
  const full = { badge: ' IN_REVIEW ', id: 'export-csv · MEDIUM', rail: '✓✓✓●○○ Review 2/3', extras: ['reviewers 1/3', '1 file'], problem: '1 pending', buttons: ['Dashboard'] }
  expect(fitRun(30, full, ['▸▸ your review'], false)).toEqual({ words: '', problem: '', hasId: false, hasRail: false, hasExtras: false })
  // With the columns the badge, the extras and Dashboard need, they stay.
  expect(fitRun(11 + 2 + 13 + 2 + 6 + 2 + 13, full, ['▸▸ your review'], false)).toEqual({ words: '', problem: '', hasId: false, hasRail: false, hasExtras: true })
  const stopped = { ...full, buttons: ['▶ Next', 'Dashboard'] }
  expect(fitRun(50, stopped, ['run stopped'], true)).toEqual({ words: 'run stopped', problem: '', hasId: false, hasRail: false, hasExtras: false })
  expect(fitRun(11 + 2 + 13 + 2 + 6 + 2 + 11 + 2 + 24, stopped, ['run stopped'], true)).toEqual({ words: 'run stopped', problem: '', hasId: false, hasRail: false, hasExtras: true })
  // A Button is counted as the terminal draws it, `[ ▶ Next ]` and `[ Dashboard ]`: the label plus 4. The row the
  // blind test saw wrap on a 72-column band (a 140-column terminal with the pane docked): with the buttons at 10
  // and 13 the problem has 1 column left and goes, and the row is 69. Counted as the label plus 2 it kept `✗ 1…`
  // on a row the terminal drew 75 wide.
  const seenRow = { badge: ' ESCALATED ', id: '', rail: '✓✓✓✗○○ Review 2/3', extras: [] as string[], problem: '✗ 1 check failing', buttons: ['▶ Next', 'Dashboard'] }
  expect(fitRun(72, seenRow, ['run stopped'], true)).toEqual({ words: 'run stopped', problem: '', hasId: true, hasRail: true, hasExtras: true })
  expect(11 + 2 + 17 + 2 + 11 + 2 + (6 + 4) + 1 + (9 + 4)).toBe(69)
  // Three columns more and the problem is back, cut, on a row of exactly 75.
  expect(fitRun(75, seenRow, ['run stopped'], true).problem).toBe('✗ 1…')
  // The same band while the run goes, beside the problem: the under-90 form has 6 columns beside the dots, so the
  // dots give way and it is drawn whole.
  const goingRow = { ...seenRow, badge: ' IN_REVIEW ', buttons: ['Dashboard'] }
  expect(fitRun(72, goingRow, ['▸▸ your review'], false)).toEqual({ words: '▸▸ your review', problem: '✗ 1 check failing', hasId: true, hasRail: false, hasExtras: true })
  // At 80 the form fits beside the dots, and they stay.
  expect(fitRun(80, goingRow, ['▸▸ your review'], false)).toEqual({ words: '▸▸ your review', problem: '✗ 1 check failing', hasId: true, hasRail: true, hasExtras: true })
  expect(fitRun(79, goingRow, ['▸▸ your review'], false).hasRail).toBe(false)
  // The row the blind test saw with no words on a 140-column band: 148 columns with the slug and no words. No form
  // fits whole beside the slug, so the slug and risk give way and the forms are tried again: 11 columns for the
  // words. Waiting, the under-90 form fits whole. Going, none does even without the dots (30 columns for 31), so
  // the dots stay and the shortest form is cut at the end.
  const blindRow = { badge: ' IN_REVIEW ', id: 'csv-export · MEDIUM', rail: '✓✓✓●○○ Review 2/3', extras: ['reviewers 2/4 · checks stale', '3 files'], problem: '✗ 1 check failing · proof older than HEAD', buttons: ['Dashboard'] }
  expect([blindRow.badge, blindRow.id, blindRow.rail, ...blindRow.extras, blindRow.problem].map(cellWidth)).toEqual([11, 19, 17, 28, 7, 41])
  expect(11 + 19 + 17 + 28 + 7 + 41 + (9 + 4) + 6 * 2).toBe(148)
  const blindWaits = runForms(runView(marker, 'IN_REVIEW', 'MEDIUM', { asking: 0, ended: 'answer', isIdle: true }), 140, true)?.forms ?? []
  const blindGoes = runForms(runView(marker, 'IN_REVIEW', 'MEDIUM', { asking: 0, ended: null, isIdle: false }), 140, true)?.forms ?? []
  expect(blindWaits).toEqual(['waiting for you', '◆ waiting'])
  expect(blindGoes).toEqual(['auto · next: PR drafted, then your review', '▸▸ PR drafted, then your review'])
  expect(fitRun(140, blindRow, blindWaits, false)).toEqual({ words: '◆ waiting', problem: blindRow.problem, hasId: false, hasRail: true, hasExtras: true })
  expect(fitRun(140, blindRow, blindGoes, false)).toEqual({ words: '▸▸ PR draf…', problem: blindRow.problem, hasId: false, hasRail: true, hasExtras: true })
  // With room for a form beside the slug, the slug stays.
  expect(fitRun(159, blindRow, blindWaits, false)).toEqual({ words: '◆ waiting', problem: blindRow.problem, hasId: true, hasRail: true, hasExtras: true })
  // A cut form outranks the slug too. A row that fits exactly with the slug on it, with no column for any words:
  // without the slug the under-90 form has 9 columns for its 13, so the slug gives way and the form is drawn cut.
  const tightRow = { badge: ' IN_REVIEW ', id: 'csv · LOW', rail: '', extras: ['reviewers 2/4 · checks stale'], problem: '', buttons: ['Dashboard'] }
  expect(11 + 9 + 28 + (9 + 4) + 3 * 2).toBe(67)
  expect(fitRun(67, tightRow, ['▸▸ PR drafted'], false)).toEqual({ words: '▸▸ PR dr…', problem: '', hasId: false, hasRail: true, hasExtras: true })
  // The same row and band where even that can't be drawn: a form whose first word and the cut's mark take 10
  // columns has 9 without the slug, so the slug stays, on a row that fits, and no words are drawn.
  const LONG_FIRST = 'autopilot · next stop: PR drafted'
  expect(fitRun(67, tightRow, [LONG_FIRST], false)).toEqual({ words: '', problem: '', hasId: true, hasRail: true, hasExtras: true })
  // One column more and its first word is drawn, without the slug.
  expect(fitRun(68, tightRow, [LONG_FIRST], false)).toEqual({ words: 'autopilot…', problem: '', hasId: false, hasRail: true, hasExtras: true })
  // The dots give way for a cut form as well, after the slug: with both gone that form has 28 columns for its 32.
  // A whole form still comes before a cut one: the under-90 form fits whole with both gone, so it isn't drawn cut
  // beside the dots.
  const dotsRow = { ...tightRow, rail: '✓✓✓●○○ Review 2/3' }
  const cutLong = fitRun(86, dotsRow, [LONG_FIRST], false)
  expect({ ...cutLong, words: '' }).toEqual({ words: '', problem: '', hasId: false, hasRail: false, hasExtras: true })
  expect(cutLong.words).toMatch(/^autopilot · next stop.*…$/)
  expect(cellWidth(cutLong.words)).toBe(28)
  expect(fitRun(86, dotsRow, ['▸▸ PR drafted'], false)).toEqual({ words: '▸▸ PR drafted', problem: '', hasId: false, hasRail: false, hasExtras: true })
})

// ---- A run's announcements: the channel, a halt or an escalation, the run's end, and the quiet toasts

const HALTED_TEXT = 'export-csv: run stopped · HALTED · see the post-mortem'
const ESCALATED_TEXT = 'export-csv: run stopped · ESCALATED · find why the checks fail, then /quorum:run'
const START = { cwd: '/repo', surface: 'terminal', isInteractive: true } as const
const ON_MAIN = 'ref: refs/heads/main\n'
const ON_TASK = 'ref: refs/heads/feat/export-csv\n'
// A Bash call after which the dashboard reads the task and the marker again.
const readAgain = ($: Engine) => $.tool.call({ tool: 'Bash', command: 'bin/quorum-state get status' })
// The Bash call the run skill enters a run with.
const enterRun = ($: Engine) => $.tool.call({ tool: 'Bash', command: 'bin/quorum-run enter sess-a' })
type Seen = ReturnType<typeof world>
const forget = (seen: Seen) => { seen.notified.length = 0; seen.toasts.length = 0; seen.toastMs.length = 0 }

test("an announcement is a notification, or a toast when it wasn't sent", async ($, on) => {
  const files = inRun('IN_REVIEW')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  // A change to HALTED in a run, with the notification answered as `mode` says.
  const halt = async (mode: Seen['notify']) => {
    files[STATE_MD] = calm('IN_REVIEW')
    await readAgain($)
    await clock.settle()
    forget(seen)
    seen.notify = mode
    files[STATE_MD] = calm('HALTED')
    await readAgain($)
    await clock.settle()
  }
  // Sent through a channel that shows the text: the notification alone.
  await halt('sent')
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([])
  // Through the bell (no text shown), not sent, rejected, and with a hook that throws: the same text as a toast
  // that stays 15 seconds, once, and the Bash call that found the halt has resolved.
  for (const mode of ['bell', 'unsent', 'reject', 'throw'] as const) {
    await halt(mode)
    expect({ mode, notified: seen.notified }).toEqual({ mode, notified: [HALTED_TEXT] })
    expect({ mode, toasts: seen.toasts }).toEqual({ mode, toasts: [HALTED_TEXT] })
    expect({ mode, toastMs: seen.toastMs }).toEqual({ mode, toastMs: [15000] })
  }
  // An answer that comes after the session moved on to its next turn: one toast, then.
  await halt('held')
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([])
  await startTurn($)
  await clock.settle()
  expect(seen.toasts).toEqual([])
  expect(seen.held.length).toBe(1)
  seen.held[0]?.({ isSent: false, reason: 'disabled' })
  await clock.settle()
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([HALTED_TEXT])
  expect(seen.toastMs).toEqual([15000])
})

const WAITING_PLAN = 'export-csv: waiting for you · plan approval'
const WAITING_NO_GATE = 'export-csv: the run is waiting for you'
// A Quorum agent as a stage of a run starts one: in the background, so the main session's turn ends while it works.
const RESEARCHER_BG = { prompt: 'Research the task', description: 'researcher', subagentType: 'quorum:researcher', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: true, fork: false } as const
// What one question dialog announces: read while the dialog is still open, and unchanged once it is answered.
async function dialog($: Engine, seen: Seen, clock: { settle: () => Promise<void> }, held: ReturnType<typeof heldQuestions>, agentId?: string) {
  forget(seen)
  const asked = ask($, agentId)
  await clock.settle()
  const announced = [...seen.notified]
  expect(held.count()).toBe(1)
  held.answer()
  await asked
  await clock.settle()
  expect(seen.notified).toEqual(announced)
  return announced
}

test('no hook waits for a notification to settle', async ($, on) => {
  const held = heldQuestions(on)
  const files = inRun('PLANNING')
  const { seen, clock } = runWorld(on, files)
  let redraws = 0
  on('ui.invalidate', (_, e, next) => { redraws++; return next(e) })
  await $.session.start(START)
  const words = async () => (await bandRow($, 140)).words
  // The three paths that announce, each reached to its end: a question's call, a turn's end, and the re-read.
  const paths = async () => {
    files[STATE_MD] = calm('PLANNING')
    await readAgain($)
    await startTurn($)
    await clock.settle()
    forget(seen)
    // The dialog: announced, and the call went on to the dialog, which is answered and returns.
    const asked = ask($)
    await clock.settle()
    expect(seen.notified).toEqual([WAITING_PLAN])
    expect(held.count()).toBe(1)
    held.answer()
    await asked
    // The turn's end, whose refresh finds the escalation: it returns.
    files[STATE_MD] = calm('ESCALATED')
    let isEnded = false
    const ended = endTurn($).then(() => { isEnded = true })
    await clock.settle()
    expect(isEnded).toBe(true)
    await ended
    expect(seen.notified).toEqual([WAITING_PLAN, ESCALATED_TEXT])
    expect(await words()).toBe('run stopped')
    // The re-read's timer, in a turn of its own: the wait is announced, and the redraw after it is made.
    files[STATE_MD] = calm('PLANNING')
    await readAgain($)
    await startTurn($)
    await endTurn($)
    await clock.settle()
    const before = redraws
    await clock.advance(REREAD_MS)
    expect(seen.notified).toEqual([WAITING_PLAN, ESCALATED_TEXT, WAITING_PLAN])
    expect(redraws).toBe(before + 1)
    expect(await words()).toBe('autopilot · waiting for you: plan approval')
  }
  // A notification that never settles.
  seen.notify = 'held'
  await paths()
  expect(seen.held.length).toBe(3)
  expect(seen.toasts).toEqual([])
  // One that rejects (the hook's `{ deny }`), and one whose hook throws: each text is a toast.
  for (const mode of ['reject', 'throw'] as const) {
    seen.notify = mode
    await paths()
    await clock.settle()
    expect({ mode, toasts: seen.toasts }).toEqual({ mode, toasts: [WAITING_PLAN, ESCALATED_TEXT, WAITING_PLAN] })
    expect({ mode, toastMs: seen.toastMs }).toEqual({ mode, toastMs: [15000, 15000, 15000] })
  }
  // A toast that fails, by a hook that throws and by one that denies: each was tried, and nothing came of it.
  seen.notify = 'unsent'
  for (const fails of ['throw', 'deny'] as const) {
    seen.toastFails = fails
    await paths()
    await clock.settle()
    expect({ fails, toasts: seen.toasts }).toEqual({ fails, toasts: [WAITING_PLAN, ESCALATED_TEXT, WAITING_PLAN] })
  }
})

test('a question dialog in a run is announced once, with its gate', async ($, on) => {
  const held = heldQuestions(on)
  const files = inRun('PLANNING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  await startTurn($)
  const to = async (status: string) => {
    files[STATE_MD] = calm(status)
    await readAgain($)
    await clock.settle()
  }
  // The gate of the task on show, or the words with no gate; each before the dialog is answered.
  expect(await dialog($, seen, clock, held)).toEqual([WAITING_PLAN])
  await to('DRAFT-AWAITING-VISUAL-SIGNOFF')
  expect(await dialog($, seen, clock, held)).toEqual(['export-csv: waiting for you · mockup sign-off'])
  await to('BUILDING')
  expect(await dialog($, seen, clock, held)).toEqual([WAITING_NO_GATE])
  expect(seen.toasts).toEqual([])
  // Two calls open at once: one announcement each.
  forget(seen)
  const first = ask($)
  const second = ask($)
  await clock.settle()
  expect(seen.notified).toEqual([WAITING_NO_GATE, WAITING_NO_GATE])
  expect(held.count()).toBe(2)
  held.answer()
  held.answer()
  await first
  await second
  // A sub-agent's call announces nothing.
  expect(await dialog($, seen, clock, held, 'b1')).toEqual([])

  // The run's task no longer on show: its slug, and no gate (a task off show has none).
  await to('PLANNING')
  await $.session.start(START)
  await startTurn($)
  files['.git/HEAD'] = ON_MAIN
  await readAgain($)
  expect(await dialog($, seen, clock, held)).toEqual([WAITING_NO_GATE])
  // No task on show and none shown before: no prefix.
  await $.session.start(START)
  await startTurn($)
  expect(await dialog($, seen, clock, held)).toEqual(['the run is waiting for you'])
  // A task that went off show during the quiet start is not the run's task once the quiet start has ended either,
  // whether it was the run's task before the run was entered again or is first read at the entering read: the run
  // has none until one comes on show.
  files['.git/HEAD'] = ON_TASK
  await readAgain($)
  expect(await dialog($, seen, clock, held)).toEqual([WAITING_PLAN])
  await enterRun($)
  files['.git/HEAD'] = ON_MAIN
  await readAgain($)
  await startTurn($)
  expect(await dialog($, seen, clock, held)).toEqual(['the run is waiting for you'])
  files['.git/HEAD'] = ON_TASK
  await readAgain($)
  expect(await dialog($, seen, clock, held)).toEqual([WAITING_PLAN])
  files['.git/HEAD'] = ON_MAIN
  await $.session.start(START)
  await startTurn($)
  // Under another session id with no read since (a /clear): the marker last read is another session's.
  seen.session = 'sess-b'
  expect(await dialog($, seen, clock, held)).toEqual([])
})

test('a turn that ends on a question is announced when the run starts to wait', async ($, on) => {
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  const files = inRun('PLANNING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  // Nothing at the turn's end, and one announcement at the re-read.
  await startTurn($)
  await endTurn($)
  await clock.settle()
  expect(seen.notified).toEqual([])
  await clock.advance(REREAD_MS - 1)
  expect(seen.notified).toEqual([])
  await clock.advance(1)
  await clock.settle()
  expect(seen.notified).toEqual([WAITING_PLAN])
  await clock.advance(10 * REREAD_MS)
  expect(seen.notified).toEqual([WAITING_PLAN])
  expect(seen.toasts).toEqual([])

  // The run's task no longer on show: its slug, and no gate.
  forget(seen)
  await $.session.start(START)
  files['.git/HEAD'] = ON_MAIN
  await readAgain($)
  await startTurn($)
  await endTurn($)
  await clock.advance(REREAD_MS)
  await clock.settle()
  expect(seen.notified).toEqual([WAITING_NO_GATE])

  // A turn that started before the re-read: the run goes on, and nothing is announced.
  forget(seen)
  files['.git/HEAD'] = ON_TASK
  await readAgain($)
  await startTurn($)
  await endTurn($)
  await clock.advance(REREAD_MS - 1)
  await startTurn($)
  await clock.advance(10 * REREAD_MS)
  await clock.settle()
  expect(seen.notified).toEqual([])

  // The marker gone before the re-read: the run's end alone.
  await endTurn($)
  delete files[RUN_MARKER]
  await clock.advance(REREAD_MS)
  await clock.settle()
  expect(seen.notified).toEqual(['export-csv: run ended · PLANNING'])

  // A Quorum agent still running at the re-read: the run is going, and nothing is announced.
  files[RUN_MARKER] = RUN_SINCE
  await readAgain($)
  await startTurn($)
  seen.live.push('r1')
  await $.agent.spawn({ tool_use_id: 'r1', ...RESEARCHER_BG })
  forget(seen)
  await endTurn($)
  await clock.advance(10 * REREAD_MS)
  await clock.settle()
  expect(seen.notified).toEqual([])
  expect(seen.toasts).toEqual([])
})

test('the opening questions of a run are not announced', async ($, on) => {
  const held = heldQuestions(on)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  const spawn = (id: string, subagentType: string) =>
    $.agent.spawn({ tool_use_id: id, prompt: 'Build step 1', description: id, subagentType, parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  const files = inRun('PLANNING')
  delete files[RUN_MARKER]
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  const asked = () => dialog($, seen, clock, held)
  // A run entered from none, in a turn of its own: the marker comes, and `by` is the Bash call that finds it.
  const enter = async (by = enterRun) => {
    delete files[RUN_MARKER]
    await readAgain($)
    await startTurn($)
    files[RUN_MARKER] = RUN_SINCE
    await by($)
    await clock.settle()
  }
  // A turn that ends on a plain-text question, and its re-read.
  const endOnQuestion = async () => {
    forget(seen)
    await endTurn($)
    await clock.advance(REREAD_MS)
    await clock.settle()
    return [...seen.notified]
  }

  // The quiet start: a dialog and a plain-text end announce nothing, whether `quorum-run enter` or another read
  // found the marker. A dialog in the next main-session turn is announced, and so is that turn's end.
  for (const by of [enterRun, readAgain]) {
    await enter(by)
    expect(await asked()).toEqual([])
    expect(await endOnQuestion()).toEqual([])
    await startTurn($)
    expect(await asked()).toEqual([WAITING_PLAN])
    expect(await endOnQuestion()).toEqual([WAITING_PLAN])
  }

  // An agent that isn't Quorum's and a sub-agent's turn leave it quiet; a Quorum agent's start ends it, in the
  // same turn.
  await enter()
  await spawn('a1', 'general-purpose')
  expect(await asked()).toEqual([])
  await startTurn($, 'b1')
  expect(await asked()).toEqual([])
  await spawn('a2', 'quorum:builder')
  expect(await asked()).toEqual([WAITING_PLAN])
  await endTurn($, 'answer', 'a2')
  // The task on show changing status ends it.
  await enter()
  expect(await asked()).toEqual([])
  files[STATE_MD] = calm('BUILDING')
  await readAgain($)
  expect(await asked()).toEqual([WAITING_NO_GATE])
  files[STATE_MD] = calm('PLANNING')
  // A new task coming on show ends it.
  files['.git/HEAD'] = ON_MAIN
  await enter()
  expect(await asked()).toEqual([])
  files['.git/HEAD'] = ON_TASK
  await readAgain($)
  expect(await asked()).toEqual([WAITING_PLAN])
  // The task going off show with none in its place doesn't.
  await enter()
  files['.git/HEAD'] = ON_MAIN
  await readAgain($)
  expect(await asked()).toEqual([])
  files['.git/HEAD'] = ON_TASK
  await readAgain($)
  expect(await asked()).toEqual([WAITING_PLAN])

  // Another task replacing the one on show ends it, in the same status.
  files['.tasks/quote-cells/state.md'] = calm('PLANNING').replace('slug: export-csv', 'slug: quote-cells')
  await enter()
  expect(await asked()).toEqual([])
  files['.git/HEAD'] = 'ref: refs/heads/feat/quote-cells\n'
  await readAgain($)
  expect(await asked()).toEqual(['quote-cells: waiting for you · plan approval'])
  files['.git/HEAD'] = ON_TASK
  delete files['.tasks/quote-cells/state.md']
  // A change that the read entering the run finds was made before the run: it doesn't end the quiet start.
  await enter(async engine => {
    files[STATE_MD] = calm('BUILDING')
    return enterRun(engine)
  })
  expect(await asked()).toEqual([])
  files[STATE_MD] = calm('PLANNING')
  await readAgain($)

  // `quorum-run enter` over a marker that never went (a run continued) quiets again.
  await startTurn($)
  expect(await asked()).toEqual([WAITING_PLAN])
  await enterRun($)
  expect(await asked()).toEqual([])
  // A session that starts with the marker there has entered no run: its first dialog is announced.
  await $.session.start(START)
  expect(await asked()).toEqual([WAITING_PLAN])
  // And so is the first one after a read under a new session id, its marker there (a resume): the quiet start
  // of the id before is forgotten.
  await startTurn($)
  await enterRun($)
  expect(await asked()).toEqual([])
  files['.tasks/.run-sessions/sess-b'] = RUN_SINCE
  seen.session = 'sess-b'
  await readAgain($)
  expect(await asked()).toEqual([WAITING_PLAN])
})

test('an escalation wins over a waiting message', async ($, on) => {
  const files = inRun('BUILDING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  // ESCALATED written before the turn's end: the end's refresh announces it, and the re-read adds no wait.
  await startTurn($)
  files[STATE_MD] = calm('ESCALATED')
  await endTurn($)
  await clock.settle()
  expect(seen.notified).toEqual([ESCALATED_TEXT])
  await clock.advance(REREAD_MS)
  await clock.settle()
  expect(seen.notified).toEqual([ESCALATED_TEXT])
  // Written between the end and the re-read: the re-read's refresh announces it, alone.
  files[STATE_MD] = calm('BUILDING')
  await readAgain($)
  await clock.settle()
  forget(seen)
  await startTurn($)
  await endTurn($)
  await clock.settle()
  expect(seen.notified).toEqual([])
  files[STATE_MD] = calm('ESCALATED')
  await clock.advance(REREAD_MS)
  await clock.settle()
  expect(seen.notified).toEqual([ESCALATED_TEXT])
  expect(seen.toasts).toEqual([])
})

test('a halt or an escalation in a run is announced once, with no status toast', async ($, on) => {
  // The task's file calls `atRead.next` once, the next time the dashboard reads its files: the test's way into the
  // middle of a refresh.
  const atRead: { next: (() => void) | null } = { next: null }
  const md = { text: calm('IN_REVIEW') }
  const files = inRun('IN_REVIEW')
  Object.defineProperty(files, STATE_MD, { enumerable: true, get: () => { const act = atRead.next; atRead.next = null; act?.(); return md.text } })
  // Armed, it lets a second refresh reach its own writes while the first is between its two.
  const hold = heldWrites(on, 'run')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  const to = async (status: string) => {
    md.text = calm(status)
    await readAgain($)
    await clock.settle()
  }

  // Both messages word for word, each once, and no status toast; a second refresh adds nothing.
  await to('HALTED')
  expect(seen.notified).toEqual([HALTED_TEXT])
  await to('HALTED')
  expect(seen.notified).toEqual([HALTED_TEXT])
  // A task that escalates, recovers and escalates again is announced twice.
  await to('IN_REVIEW')
  await to('ESCALATED')
  await to('ESCALATED')
  await to('IN_REVIEW')
  await to('ESCALATED')
  expect(seen.notified).toEqual([HALTED_TEXT, ESCALATED_TEXT, ESCALATED_TEXT])
  expect(seen.toasts).toEqual([])

  // Two refreshes that overlap over one change: one of them sees the edge.
  await to('IN_REVIEW')
  forget(seen)
  md.text = calm('HALTED')
  await Promise.all([readAgain($), readAgain($)])
  await clock.settle()
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([])
  // The same with the second started from inside the first's read of the task.
  await to('IN_REVIEW')
  forget(seen)
  md.text = calm('ESCALATED')
  const inside: Promise<unknown>[] = []
  atRead.next = () => { inside.push(readAgain($)) }
  await readAgain($)
  expect(inside.length).toBe(1)
  await Promise.all(inside)
  await clock.settle()
  expect(seen.notified).toEqual([ESCALATED_TEXT])
  expect(seen.toasts).toEqual([])
  // Two overlapping refreshes that find the halt and the marker gone: the halt alone, and no run's end.
  await to('IN_REVIEW')
  forget(seen)
  md.text = calm('HALTED')
  delete files[RUN_MARKER]
  await Promise.all([readAgain($), readAgain($)])
  await clock.settle()
  await readAgain($)
  await clock.settle()
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([])

  // A session start under the same id that finds both: the read before counts for the halt, and only the run's
  // end is silent there.
  files[RUN_MARKER] = RUN_SINCE
  await to('IN_REVIEW')
  forget(seen)
  md.text = calm('HALTED')
  delete files[RUN_MARKER]
  await $.session.start(START)
  await clock.settle()
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([])

  // A halt found at the read that first finds the marker: in a run at this read, though not at the one before.
  await to('IN_REVIEW')
  forget(seen)
  md.text = calm('HALTED')
  files[RUN_MARKER] = RUN_SINCE
  await readAgain($)
  await clock.settle()
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([])

  // Two overlapping refreshes that find the halt and the marker gone, the first held between its write of the
  // task and its write of the marker until the second has gone as far as it can: the second waits its turn, so
  // the first still reads the marker of the read before, and the halt is announced, with no status toast.
  await to('IN_REVIEW')
  forget(seen)
  md.text = calm('HALTED')
  delete files[RUN_MARKER]
  hold.isArmed = true
  const both = Promise.all([readAgain($), readAgain($)])
  await clock.settle()
  expect(hold.release).not.toBeNull()
  hold.release?.()
  await both
  await clock.settle()
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([])

  // Another task that comes on show already HALTED, in place of this one: another slug is no edge, so nothing is
  // announced and no toast is raised.
  files[RUN_MARKER] = RUN_SINCE
  await to('IN_REVIEW')
  forget(seen)
  files['.tasks/quote-cells/state.md'] = calm('HALTED').replace('slug: export-csv', 'slug: quote-cells')
  files['.git/HEAD'] = 'ref: refs/heads/feat/quote-cells\n'
  await readAgain($)
  await clock.settle()
  expect(seen.notified).toEqual([])
  expect(seen.toasts).toEqual([])
})

test('the marker going after a halt or an escalation is silent', async ($, on) => {
  const files = inRun('IN_REVIEW')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  const to = async (status: string) => {
    files[STATE_MD] = calm(status)
    await readAgain($)
    await clock.settle()
  }
  const leave = async () => {
    delete files[RUN_MARKER]
    await readAgain($)
    await clock.settle()
  }

  // The run's own leave after a halt, the halted task taken off show first: nothing after the halt's message.
  await to('HALTED')
  expect(seen.notified).toEqual([HALTED_TEXT])
  files['.git/HEAD'] = ON_MAIN
  await readAgain($)
  await leave()
  expect(seen.notified).toEqual([HALTED_TEXT])

  // An escalated run's marker, removed by hand later.
  files['.git/HEAD'] = ON_TASK
  files[RUN_MARKER] = RUN_SINCE
  await to('IN_REVIEW')
  forget(seen)
  await to('ESCALATED')
  await readAgain($)
  await leave()
  expect(seen.notified).toEqual([ESCALATED_TEXT])

  // A session that starts with the task already ESCALATED: no edge to announce, and the marker's removal is
  // silent too, from the status alone.
  forget(seen)
  files[RUN_MARKER] = RUN_SINCE
  await $.session.start(START)
  await clock.settle()
  await leave()
  expect(seen.notified).toEqual([])

  // A task that escalated and went back to IN_REVIEW: its run's end is announced.
  files[RUN_MARKER] = RUN_SINCE
  await to('IN_REVIEW')
  await to('ESCALATED')
  await to('IN_REVIEW')
  await leave()
  expect(seen.notified).toEqual([ESCALATED_TEXT, 'export-csv: run ended · IN_REVIEW'])
  expect(seen.toasts).toEqual([])
})

test('a turn that dies in a run is announced, an interrupt is not', async ($, on) => {
  const ERROR = 'export-csv: run stopped · API error · /quorum:run continues it'
  const REFUSED = 'export-csv: run stopped · refused · /quorum:run continues it'
  const files = inRun('BUILDING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  // What a turn's end announces, its re-read included: a dead turn's end is told once.
  const ends = async (reason: 'answer' | 'error' | 'refusal' | 'aborted', agentId?: string) => {
    forget(seen)
    await endTurn($, reason, agentId)
    await clock.settle()
    await clock.advance(REREAD_MS)
    await clock.settle()
    return [...seen.notified]
  }
  const again = async () => {
    await readAgain($)
    await clock.settle()
  }

  // An API error and a refusal, each with the run's task's slug.
  await startTurn($)
  expect(await ends('error')).toEqual([ERROR])
  await startTurn($)
  expect(await ends('refusal')).toEqual([REFUSED])
  // An interrupt, and a sub-agent's turn that dies: nothing.
  await startTurn($)
  expect(await ends('aborted')).toEqual([])
  await startTurn($)
  await startTurn($, 'b1')
  expect(await ends('error', 'b1')).toEqual([])
  expect(await ends('refusal', 'b1')).toEqual([])

  // During the quiet start too: right after the run was entered, and entered again over a marker that never went.
  delete files[RUN_MARKER]
  await again()
  files[RUN_MARKER] = RUN_SINCE
  await enterRun($)
  expect(await ends('error')).toEqual([ERROR])
  await enterRun($)
  expect(await ends('refusal')).toEqual([REFUSED])

  // The run's task no longer on show: its slug still.
  files[STATE_MD] = calm('PLANNING')
  await $.session.start(START)
  files['.git/HEAD'] = ON_MAIN
  await again()
  await startTurn($)
  expect(await ends('error')).toEqual([ERROR])
  // No task on show and none shown before: no prefix.
  await $.session.start(START)
  await startTurn($)
  expect(await ends('error')).toEqual(['run stopped · API error · /quorum:run continues it'])
  expect(await ends('refusal')).toEqual(['run stopped · refused · /quorum:run continues it'])

  // A task that is HALTED or ESCALATED: its own message was the announcement, and the dead turn adds none.
  files['.git/HEAD'] = ON_TASK
  for (const [status, text] of [['HALTED', HALTED_TEXT], ['ESCALATED', ESCALATED_TEXT]] as const) {
    files[STATE_MD] = calm('BUILDING')
    await $.session.start(START)
    await startTurn($)
    forget(seen)
    files[STATE_MD] = calm(status)
    await again()
    expect(seen.notified).toEqual([text])
    expect(await ends('error')).toEqual([])
    expect(await ends('refusal')).toEqual([])
    // Found at the dying turn's own refresh: the halt or the escalation alone.
    files[STATE_MD] = calm('BUILDING')
    await again()
    await startTurn($)
    files[STATE_MD] = calm(status)
    expect(await ends('error')).toEqual([text])
    // A session that starts with the task already stuck: no edge, and still nothing for the dead turn.
    await $.session.start(START)
    await startTurn($)
    expect(await ends('error')).toEqual([])
  }
  expect(seen.toasts).toEqual([])
})

test("the run's end is announced with the task's status", async ($, on) => {
  const ENDED = 'export-csv: run ended · AWAITING-HUMAN'
  const files = inRun('AWAITING-HUMAN')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  const again = async () => {
    await readAgain($)
    await clock.settle()
  }
  const leave = async () => {
    delete files[RUN_MARKER]
    await again()
  }

  // The marker goes with the task on show; the read after it announces nothing more.
  await leave()
  expect(seen.notified).toEqual([ENDED])
  await again()
  expect(seen.notified).toEqual([ENDED])

  // The task taken off show before the marker went (off its branch, a finished task): the last task shown, with
  // its last status.
  forget(seen)
  files[RUN_MARKER] = RUN_SINCE
  await $.session.start(START)
  files['.git/HEAD'] = ON_MAIN
  await again()
  await leave()
  expect(seen.notified).toEqual([ENDED])

  // A run with no task.
  forget(seen)
  files[RUN_MARKER] = RUN_SINCE
  await $.session.start(START)
  await leave()
  expect(seen.notified).toEqual(['run ended'])

  // A run whose only task went off show during the quiet start (one the person chose not to continue).
  forget(seen)
  files['.git/HEAD'] = ON_TASK
  await again()
  files[RUN_MARKER] = RUN_SINCE
  await enterRun($)
  files['.git/HEAD'] = ON_MAIN
  await again()
  await leave()
  expect(seen.notified).toEqual(['run ended'])

  // The same once the quiet start has ended (the next turn started): still no run's task, though the task was the
  // run's before the run was entered again over its marker.
  forget(seen)
  files['.git/HEAD'] = ON_TASK
  files[RUN_MARKER] = RUN_SINCE
  await $.session.start(START)
  await enterRun($)
  files['.git/HEAD'] = ON_MAIN
  await again()
  await startTurn($)
  await leave()
  expect(seen.notified).toEqual(['run ended'])

  // A task read on show only during the quiet start and taken off show after it ended (a turn started, with no
  // read between) is the run's task, with the status it was last read with: found off show at a read of its own,
  // and at the read that finds the marker gone.
  for (const isOneRead of [false, true]) {
    forget(seen)
    files['.git/HEAD'] = ON_TASK
    await again()
    files[RUN_MARKER] = RUN_SINCE
    await enterRun($)
    await startTurn($)
    files['.git/HEAD'] = ON_MAIN
    if (!isOneRead) await again()
    await leave()
    expect({ isOneRead, notified: seen.notified }).toEqual({ isOneRead, notified: [ENDED] })
  }

  // A run that begins and ends inside its quiet start.
  forget(seen)
  files['.git/HEAD'] = ON_TASK
  await again()
  files[RUN_MARKER] = RUN_SINCE
  await enterRun($)
  await leave()
  expect(seen.notified).toEqual([ENDED])

  // The read at a session start that finds the marker gone is no run ending, and neither is the one after it.
  forget(seen)
  files[RUN_MARKER] = RUN_SINCE
  await $.session.start(START)
  delete files[RUN_MARKER]
  await $.session.start(START)
  await clock.settle()
  await again()
  expect(seen.notified).toEqual([])

  // A /clear after the run left: the session goes on under a new id with no session start.
  files[RUN_MARKER] = RUN_SINCE
  await $.session.start(START)
  delete files[RUN_MARKER]
  seen.session = 'sess-b'
  await again()
  await again()
  expect(seen.notified).toEqual([])
  expect(seen.toasts).toEqual([])

  // A /clear straight from a read in a run, whose marker is still there: the first read under the new id counts
  // no read before, so a halt it finds is the toast of a session with no run, and no run has ended.
  seen.session = 'sess-a'
  files[RUN_MARKER] = RUN_SINCE
  files[STATE_MD] = calm('PLANNING')
  await $.session.start(START)
  await clock.settle()
  forget(seen)
  seen.session = 'sess-b'
  files[STATE_MD] = calm('HALTED')
  await again()
  expect(seen.toasts).toEqual(['export-csv: HALTED; see the post-mortem'])
  expect(seen.toastMs).toEqual([undefined])
  expect(seen.notified).toEqual([])

  // A start read forgets the run's task: one that went off show before it is not named when the run ends.
  seen.session = 'sess-a'
  files[STATE_MD] = calm('PLANNING')
  await $.session.start(START)
  await clock.settle()
  forget(seen)
  files['.git/HEAD'] = ON_MAIN
  await $.session.start(START)
  await leave()
  expect(seen.notified).toEqual(['run ended'])
  expect(seen.toasts).toEqual([])

  // Where it stopped, in this order: `PR drafted` once the task's pr.md exists, whatever the status; `plan approved`
  // for BUILDING before the build started (state.md has no base_sha, or a null one), or `spec written` for such a
  // task on the fast path (`fast: true`: it has no plan); else the status. Each with the task on show, and with it
  // taken off show before the marker went.
  const NO_BASE = calm('BUILDING').replace('base_sha: abc123\n', '')
  const fast = (text: string) => text.replace('risk: MEDIUM\n', 'risk: MEDIUM\nfast: true\n')
  expect(fast(NO_BASE)).toContain('fast: true')
  const PR_MD = '.tasks/export-csv/pr.md'
  expect(NO_BASE).not.toContain('base_sha')
  const stateReads = () => seen.reads.filter(path => path === `/repo/${STATE_MD}`).length
  const stops: [text: string, hasPr: boolean, where: string][] = [
    [NO_BASE, false, 'plan approved'],
    [calm('BUILDING').replace('base_sha: abc123', 'base_sha: null'), false, 'plan approved'],
    [calm('BUILDING'), false, 'BUILDING'],
    [calm('PLANNING').replace('base_sha: abc123\n', ''), false, 'PLANNING'],
    [fast(NO_BASE), false, 'spec written'],
    [fast(calm('BUILDING').replace('base_sha: abc123', 'base_sha: null')), false, 'spec written'],
    [fast(calm('BUILDING')), false, 'BUILDING'],
    [NO_BASE.replace('risk: MEDIUM\n', 'risk: MEDIUM\nfast: false\n'), false, 'plan approved'],
    [fast(NO_BASE), true, 'PR drafted'],
    [NO_BASE, true, 'PR drafted'],
    [calm('READY'), true, 'PR drafted'],
    [calm('AWAITING-HUMAN'), true, 'PR drafted'],
  ]
  for (const [text, hasPr, where] of stops) {
    for (const isShown of [true, false]) {
      files['.git/HEAD'] = ON_TASK
      files[STATE_MD] = text
      delete files[PR_MD]
      if (hasPr) files[PR_MD] = '# Export customers as CSV\n'
      files[RUN_MARKER] = RUN_SINCE
      await $.session.start(START)
      await clock.settle()
      forget(seen)
      if (!isShown) {
        files['.git/HEAD'] = ON_MAIN
        await again()
      }
      const before = stateReads()
      await leave()
      expect({ where, isShown, notified: seen.notified }).toEqual({ where, isShown, notified: [`export-csv: run ended · ${where}`] })
      // A read of a task on show checks that its state.md exists and reads it; only for a BUILDING task is it read
      // once more, for its base_sha.
      if (isShown) expect({ where, reads: stateReads() - before }).toEqual({ where, reads: text.includes('status: BUILDING') ? 3 : 2 })
    }
  }
  // The rule alone: pr.md first, then BUILDING with no base_sha (`spec written` on the fast path), and no other
  // status reads `plan approved` or `spec written`.
  expect(stoppedAt('BUILDING', false, false, false)).toBe('plan approved')
  expect(stoppedAt('BUILDING', false, false, true)).toBe('spec written')
  expect(stoppedAt('BUILDING', false, true, false)).toBe('BUILDING')
  expect(stoppedAt('BUILDING', false, true, true)).toBe('BUILDING')
  expect(stoppedAt('PLANNING', false, false, false)).toBe('PLANNING')
  expect(stoppedAt('IN_REVIEW', false, false, true)).toBe('IN_REVIEW')
  expect(stoppedAt('HALTED', true, false, false)).toBe('PR drafted')
  expect(stoppedAt('BUILDING', true, false, true)).toBe('PR drafted')
  // The build starts while the run goes on: the end reads the status once state.md has a base_sha.
  files['.git/HEAD'] = ON_TASK
  files[STATE_MD] = NO_BASE
  delete files[PR_MD]
  files[RUN_MARKER] = RUN_SINCE
  await $.session.start(START)
  files[STATE_MD] = calm('BUILDING')
  await again()
  forget(seen)
  await leave()
  expect(seen.notified).toEqual(['export-csv: run ended · BUILDING'])
  // A task read on show only during the quiet start, and found off show at the read that finds the marker gone:
  // where it stopped as that one read found it.
  files[STATE_MD] = NO_BASE
  await again()
  files[RUN_MARKER] = RUN_SINCE
  await enterRun($)
  await startTurn($)
  files['.git/HEAD'] = ON_MAIN
  forget(seen)
  await leave()
  expect(seen.notified).toEqual(['export-csv: run ended · plan approved'])
  // A halted task whose pr.md exists: still silent, by its status.
  files['.git/HEAD'] = ON_TASK
  files[STATE_MD] = calm('HALTED')
  files[PR_MD] = '# Export customers as CSV\n'
  files[RUN_MARKER] = RUN_SINCE
  await $.session.start(START)
  await clock.settle()
  forget(seen)
  await leave()
  expect(seen.notified).toEqual([])
  expect(seen.toasts).toEqual([])
})

test('one moment gets one message', async ($, on) => {
  const files = inRun('BUILDING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  const reread = async () => {
    await clock.settle()
    await clock.advance(REREAD_MS)
    await clock.settle()
  }
  const back = async (status: string) => {
    files[STATE_MD] = calm(status)
    files[RUN_MARKER] = RUN_SINCE
    await $.session.start(START)
    await clock.settle()
    forget(seen)
    await startTurn($)
  }

  // A turn that dies at the refresh that finds the marker gone: the run's end only, and the re-read adds nothing.
  await startTurn($)
  delete files[RUN_MARKER]
  await endTurn($, 'error')
  await clock.settle()
  expect(seen.notified).toEqual(['export-csv: run ended · BUILDING'])
  await reread()
  expect(seen.notified).toEqual(['export-csv: run ended · BUILDING'])

  // The same for a refusal.
  await back('BUILDING')
  delete files[RUN_MARKER]
  await endTurn($, 'refusal')
  await reread()
  expect(seen.notified).toEqual(['export-csv: run ended · BUILDING'])

  // A turn that ends on a question as its run ends: no waiting message at the re-read, whether the turn's end or
  // the re-read finds the marker gone.
  await back('PLANNING')
  delete files[RUN_MARKER]
  await endTurn($)
  await reread()
  expect(seen.notified).toEqual(['export-csv: run ended · PLANNING'])
  await back('PLANNING')
  await endTurn($)
  await clock.settle()
  expect(seen.notified).toEqual([])
  delete files[RUN_MARKER]
  await reread()
  expect(seen.notified).toEqual(['export-csv: run ended · PLANNING'])

  // One refresh that finds both the status changed to HALTED and the marker gone: the halt only.
  await back('IN_REVIEW')
  files[STATE_MD] = calm('HALTED')
  delete files[RUN_MARKER]
  await readAgain($)
  await clock.settle()
  expect(seen.notified).toEqual([HALTED_TEXT])

  // The same found by a dying turn's refresh: still the halt only.
  await back('IN_REVIEW')
  files[STATE_MD] = calm('HALTED')
  delete files[RUN_MARKER]
  await endTurn($, 'error')
  await reread()
  expect(seen.notified).toEqual([HALTED_TEXT])
  expect(seen.toasts).toEqual([])
})

test('in a run the quiet toasts say what the run does next', async ($, on) => {
  const files = inRun('IN_REVIEW')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  // The toasts a change from `from` to `status` raises, under a marker with `until` ('' for none).
  const toasts = async (status: string, until: string, o: { risk?: string; from?: string } = {}) => {
    const md = (s: string) => calm(s).replace('risk: MEDIUM', `risk: ${o.risk ?? 'MEDIUM'}`)
    files[RUN_MARKER] = until ? `${RUN_SINCE}until ${until}\n` : RUN_SINCE
    files[STATE_MD] = md(o.from ?? 'IN_REVIEW')
    await readAgain($)
    await clock.settle()
    seen.toasts.length = 0
    files[STATE_MD] = md(status)
    await readAgain($)
    await clock.settle()
    return [...seen.toasts]
  }
  // Each row of the table: the full toast with no `until` and with one past the status, the status alone with
  // the row's `until`, and the full toast under the other rows' `until`.
  for (const until of ['', 'pr', 'blind']) expect({ until, toasts: await toasts('CONVERGED', until) }).toEqual({ until, toasts: ['export-csv: CONVERGED · blind test next'] })
  expect(await toasts('CONVERGED', 'review')).toEqual(['export-csv: CONVERGED'])
  for (const until of ['', 'pr', 'blind']) expect({ until, toasts: await toasts('READY', until) }).toEqual({ until, toasts: ['export-csv: READY · drafting the PR'] })
  expect(await toasts('READY', 'review')).toEqual(['export-csv: READY'])
  for (const until of ['', 'pr', 'review']) expect({ until, toasts: await toasts('AWAITING-HUMAN', until) }).toEqual({ until, toasts: ['export-csv: AWAITING-HUMAN · drafting the PR'] })
  expect(await toasts('AWAITING-HUMAN', 'blind')).toEqual(['export-csv: AWAITING-HUMAN'])
  // A LOW task has no blind test: its review goes on to the proof whatever `until` says, and stops at READY.
  for (const until of ['', 'review']) expect({ until, toasts: await toasts('CONVERGED', until, { risk: 'LOW' }) }).toEqual({ until, toasts: ['export-csv: CONVERGED · final proof next'] })
  expect(await toasts('READY', 'review', { risk: 'LOW', from: 'CONVERGED' })).toEqual(['export-csv: READY'])
  // Every one a toast of the default length, and none a notification.
  expect(seen.toastMs.length).toBeGreaterThan(0)
  expect(seen.toastMs.filter(ms => ms !== undefined)).toEqual([])
  expect(seen.notified).toEqual([])
})

test('outside a run the toasts read as before and nothing is announced', async ($, on) => {
  const held = heldQuestions(on)
  const files: Record<string, string> = repo('IN_REVIEW')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  const to = async (status: string) => {
    files[STATE_MD] = calm(status)
    await readAgain($)
    await clock.settle()
  }
  // The six status toasts, word for word, each of the default length.
  for (const status of ['CONVERGED', 'HALTED', 'ESCALATED', 'READY', 'AWAITING-HUMAN', 'MERGED']) {
    await to('IN_REVIEW')
    await to(status)
  }
  expect(seen.toasts).toEqual([
    'export-csv: review converged',
    'export-csv: HALTED; see the post-mortem',
    'export-csv: ESCALATED: the Stop-hook checks failed',
    'export-csv: READY for /quorum:pr-draft',
    'export-csv: waiting for your review',
    'export-csv: merged; done',
  ])
  expect(seen.toastMs).toEqual([undefined, undefined, undefined, undefined, undefined, undefined])
  // A question, a turn that dies with its re-read, and a status change: no notification.
  await to('IN_REVIEW')
  await startTurn($)
  const asked = ask($)
  await clock.settle()
  held.answer()
  await asked
  await endTurn($, 'error')
  await clock.advance(REREAD_MS)
  await to('HALTED')
  expect(seen.notified).toEqual([])
})

test('escalated_cause: the escalation toast names the cause', async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  const to = async (text: string) => {
    files[STATE_MD] = text
    await readAgain($)
    await clock.settle()
  }
  const escalated = (counts: string) => calm('ESCALATED').replace('stop_blocks: 0\n', `${counts}\n`)
  for (const counts of [
    'stop_blocks: 0\nstop_timeouts: 3\nescalated_cause: timeout',
    'stop_blocks: 1\nstop_timeouts: 2\nescalated_cause: killed',
    'stop_blocks: 3\nstop_timeouts: 1\nescalated_cause: failed',
    'stop_blocks: 3\nstop_timeouts: 0\nescalated_cause: null',
  ]) {
    await to(calm('IN_REVIEW'))
    await to(escalated(counts))
  }
  expect(seen.toasts).toEqual([
    'export-csv: ESCALATED: the Stop-hook checks timed out 3 times in a row',
    'export-csv: ESCALATED: the system ended the Stop-hook checks 2 times in a row',
    'export-csv: ESCALATED: the Stop-hook checks failed 3 times in a row',
    'export-csv: ESCALATED: the Stop-hook checks failed',
  ])
  expect(seen.notified).toEqual([])
})

test('escalated_cause: the Run card row and the next step name the cause', () => {
  expect(stopRow('ESCALATED')).toBe('ESCALATED · find why the checks fail, then /quorum:run')
  expect(stopRow('ESCALATED', '')).toBe('ESCALATED · find why the checks fail, then /quorum:run')
  expect(stopRow('ESCALATED', 'failed')).toBe('ESCALATED · find why the checks fail, then /quorum:run')
  expect(stopRow('ESCALATED', 'timeout')).toBe('ESCALATED · checks timed out: raise verify_timeout_s, then /quorum:run')
  expect(stopRow('ESCALATED', 'killed')).toBe('ESCALATED · the system ended the checks: raise verify_timeout_s, then /quorum:run')
  expect(stopRow('HALTED', 'timeout')).toBe('HALTED · see the post-mortem')
  expect(stoppedText('export-csv', 'ESCALATED', 'killed')).toBe('export-csv: run stopped · ESCALATED · the system ended the checks: raise verify_timeout_s, then /quorum:run')
  // The Run card's last row carries the cause, and only an escalation keeps it.
  const marker = { since: '', until: '', isYes: false } as const
  const turn = { asking: 0, ended: null, isIdle: false }
  const view = runView(marker, 'ESCALATED', 'HIGH', turn, false, 'timeout')
  expect(runCardRows(marker, view).at(-1)).toBe('ESCALATED · checks timed out: raise verify_timeout_s, then /quorum:run')
  expect(runView(marker, 'HALTED', 'HIGH', turn, false, 'timeout').cause).toBeUndefined()
  for (const cause of ['timeout', 'killed'] as const) expect(nextStep('ESCALATED', 'HIGH', cause)).toContain('verify_timeout_s')
  for (const cause of ['failed', ''] as const) expect(nextStep('ESCALATED', 'HIGH', cause)).not.toContain('verify_timeout_s')
  expect(nextStep('ESCALATED', 'HIGH')).not.toContain('verify_timeout_s')
  expect(nextStep('BUILDING', 'HIGH', 'timeout')).toBe(nextStep('BUILDING', 'HIGH'))
})

test('a message is sent without control characters', async ($, on) => {
  // The status is free text in state.md: here it holds an ESC and a BEL.
  const files = inRun('READY')
  files[STATE_MD] = calm('READY').replace('status: READY', 'status: REA\u001bDY\u0007')
  const { seen, clock } = runWorld(on, files)
  seen.notify = 'unsent'
  await $.session.start(START)
  delete files[RUN_MARKER]
  await readAgain($)
  await clock.settle()
  // The text given to the notification, and to the toast that stands in for it, has neither.
  expect(seen.notified).toEqual(['export-csv: run ended · READY'])
  expect(seen.toasts).toEqual(seen.notified)
  expect(stripControls('a\u001b\u0007\u007f\u0085b')).toBe('ab')
})

// ---- The Run card, and the Now card during a run

// The pane at `columns`, docked or above the prompt.
const paneAt = (columns: number, placement: 'dock' | 'inline' = 'dock') => ({ ...ON_TERMINAL, props: { ...PANE.props, bodyColumns: columns, placement } }) as const
// The pane's cards in drawn order, the Run card among them: the keyed Boxes `run`, `map-card`, `header` and `now`.
const cardsWithRun = async (d: Drawn) => (await d.findAll({ type: 'Box' })).map(b => b.key ?? '').filter(k => ['run', 'map-card', 'header', 'now'].includes(k))
// The Run card as the pane draws it: its border, every drawn line (`run:<row>-<line>`), its rows (a wrapped row's
// lines joined by a space), the cards' order, and the look of the first Text that reads exactly `text`.
async function runCard($: Engine, columns = 44, placement: 'dock' | 'inline' = 'dock') {
  const d = await $.ui.mount(paneAt(columns, placement))
  const card = await d.find({ type: 'Box', key: 'run' })
  const lines = (await d.findAll({ type: 'Box' })).filter(b => /^run:\d-\d+$/.test(b.key ?? ''))
  const rows: string[] = []
  for (const l of lines) {
    const n = Number((l.key ?? '')[4])
    rows[n] = rows[n] === undefined ? l.text : `${rows[n]} ${l.text}`
  }
  const texts = await d.findAll({ type: 'Text' })
  const order = await cardsWithRun(d)
  await d.unmount()
  const look = (text: string) => {
    const props = texts.find(x => x.text === text)?.props
    return { color: props?.color, bold: props?.bold === true, dim: props?.dimColor === true }
  }
  return { isDrawn: card !== undefined, border: card?.props.borderColor, lines: lines.map(l => l.text), rows, order, look }
}
const CONTINUES = '/quorum:run continues it'

test('the Run card sits on top of the pane and says how the run was started', async ($, on) => {
  const held = heldQuestions(on)
  const files = inRun('BUILDING', `${RUN_SINCE}until review\nyes\n`)
  const { clock } = runWorld(on, files)
  on('process.run', () => { throw new Error('quorum-map: command not found') })
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // The card at a 44-column pane (40 cells inside the border and padding), each drawn line measured.
  let measured = 0
  const card = async (columns = 44, placement: 'dock' | 'inline' = 'dock') => {
    const c = await runCard($, columns, placement)
    for (const line of c.lines) {
      measured++
      expect(cellWidth(line)).toBeLessThanOrEqual(columns - 4)
    }
    return c
  }
  const SINCE = 'Run · autopilot · since 09:41'
  const STOPPED = 'Run · stopped · started 09:41'
  const NO_FLAGS = 'stops only where you must decide'

  // Going, with both flags: the three rows, the default border, and first in both placements.
  let c = await card()
  expect(c.rows).toEqual([SINCE, 'started with --until review --yes', 'next stop: end of review'])
  expect(c.border).toBe('subtle')
  expect(c.order).toEqual(['run', 'header', 'now'])
  expect((await card(44, 'inline')).order).toEqual(['run', 'header', 'now'])
  // `Run · ` is bold, the second row dim, and the third in the going band's color.
  expect(c.look('Run · ')).toMatchObject({ bold: true })
  expect(c.look('started with --until review --yes')).toMatchObject({ dim: true })
  expect(c.look('next stop: end of review')).toEqual({ color: 'claude', bold: false, dim: false })

  // One flag, then none: only the flags given.
  await reload($, files, inRun('PLANNING', `${RUN_SINCE}until plan\n`))
  expect((await card()).rows).toEqual([SINCE, 'started with --until plan', 'next stop: plan approval'])
  await reload($, files, inRun('BUILDING', `${RUN_SINCE}yes\n`))
  // The last stop's long name, at any pane width.
  expect((await card()).rows).toEqual([SINCE, 'started with --yes', 'next stop: PR drafted, then your review'])
  await reload($, files, inRun('BUILDING'))
  expect((await card()).rows).toEqual([SINCE, NO_FLAGS, 'next stop: PR drafted, then your review'])
  // A start time that doesn't read, and an empty marker: no `· since`.
  await reload($, files, inRun('BUILDING', 'yesterday\nyes\n'))
  expect((await card()).rows).toEqual(['Run · autopilot', 'started with --yes', 'next stop: PR drafted, then your review'])
  await reload($, files, inRun('BUILDING', ''))
  expect((await card()).rows).toEqual(['Run · autopilot', NO_FLAGS, 'next stop: PR drafted, then your review'])
  // A going run with no next stop (a status outside the table): two rows.
  await reload($, files, inRun('DRAFT'))
  c = await card()
  expect(c.rows).toEqual([SINCE, NO_FLAGS])
  expect(c.border).toBe('subtle')

  // Waiting: the gate open now, or the generic words; amber and bold, with an amber border.
  for (const [status, words] of [['PLANNING', 'waiting for you: plan approval'], ['DRAFT-AWAITING-VISUAL-SIGNOFF', 'waiting for you: mockup sign-off'], ['BUILDING', 'waiting for you']] as const) {
    await reload($, files, inRun(status))
    const asked = ask($)
    await clock.settle()
    c = await card()
    expect(c.rows).toEqual([SINCE, NO_FLAGS, words])
    expect(c.border).toBe('warning')
    expect(c.look(words)).toEqual({ color: 'warning', bold: true, dim: false })
    held.answer()
    await asked
  }

  // Stopped by a dead turn: why, and what continues it. Red, and amber for an interrupt.
  for (const [reason, why, color] of [['error', 'API error', 'error'], ['refusal', 'refused', 'error'], ['aborted', 'interrupted', 'warning']] as const) {
    await endTurn($, reason)
    c = await card()
    expect(c.rows).toEqual([STOPPED, NO_FLAGS, `${why} · ${CONTINUES}`])
    expect(c.border).toBe(color)
    expect(c.look(`${why} · ${CONTINUES}`)).toEqual({ color, bold: false, dim: false })
    expect(c.look('Run · ')).toMatchObject({ bold: true })
    await startTurn($)
  }
  // Stopped on the status: ESCALATED says to find why the checks fail first, since /quorum:run stops again until they
  // pass, and HALTED points at the post-mortem.
  await reload($, files, inRun('ESCALATED', `${RUN_SINCE}until blind\nyes\n`))
  c = await card()
  expect(c.rows).toEqual([STOPPED, 'started with --until blind --yes', 'ESCALATED · find why the checks fail, then /quorum:run'])
  expect(c.border).toBe('error')
  expect(c.lines.join(' ')).not.toContain('continues it')
  await reload($, files, inRun('HALTED', ''))
  c = await card()
  expect(c.rows).toEqual(['Run · stopped', NO_FLAGS, 'HALTED · see the post-mortem'])
  expect(c.border).toBe('error')
  expect(c.look('HALTED · see the post-mortem')).toEqual({ color: 'error', bold: false, dim: false })

  // A narrower pane wraps the rows, each line within the card, and the words are the same.
  await reload($, files, inRun('BUILDING', `${RUN_SINCE}until review\nyes\n`))
  await endTurn($, 'aborted')
  c = await card(30)
  expect(c.rows).toEqual([STOPPED, 'started with --until review --yes', `interrupted · ${CONTINUES}`])
  expect(c.lines.length).toBeGreaterThan(3)
  await startTurn($)

  // On a map's task the Run card is still first: above the Map card docked, above the Now card over the prompt.
  await reload($, files, { ...onMap('BUILDING'), [RUN_MARKER]: RUN_SINCE })
  expect((await card()).order).toEqual(['run', 'map-card', 'header', 'now'])
  expect((await card(44, 'inline')).order).toEqual(['run', 'now', 'header', 'map-card'])
  expect(measured).toBeGreaterThan(40)

  // With the marker gone there is no card.
  delete files[RUN_MARKER]
  await $.tool.call({ tool: 'Bash', command: 'bin/quorum-run leave sess-a' })
  c = await card()
  expect(c.isDrawn).toBe(false)
  expect(c.lines).toEqual([])
  expect(c.order).toEqual(['map-card', 'header', 'now'])
})

test('during a run the Now card draws no Next, and says the run goes on by itself', async ($, on) => {
  const held = heldQuestions(on)
  const files = inRun('BUILDING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const GOES = 'the run goes on by itself'
  // The Now card at a 44-column pane: its Next button's label, the run's lines (`now-run:<line>`), its whole text,
  // the Task card's text, the looks of every Text that reads exactly `text`, and what a press of Next filled.
  const nowCard = async (press = false, columns = 44) => {
    const before = seen.filled.length
    const d = await $.ui.mount(paneAt(columns))
    const next = await d.find({ type: 'Button', key: 'next' })
    const lines = (await d.findAll({ type: 'Box' })).filter(b => /^now-run:\d+$/.test(b.key ?? '')).map(b => b.text)
    for (const line of lines) expect(cellWidth(line)).toBeLessThanOrEqual(40)
    // The button fits the card, drawn as `[ label ]`.
    if (typeof next?.props.label === 'string') expect(cellWidth(next.props.label) + 4).toBeLessThanOrEqual(columns - 4)
    const texts = await d.findAll({ type: 'Text' })
    const looks = (text: string) => texts.filter(x => x.text === text).map(x => ({ color: x.props.color, bold: x.props.bold === true, dim: x.props.dimColor === true }))
    const out = { label: next?.props.label, lines, now: await boxText(d, 'now') ?? '', task: await boxText(d, 'header'), looks }
    if (press) {
      await d.press({ key: 'next' })
      await settle()
      // One press, one fill: `filled` is this press's own.
      expect(seen.filled.length).toBe(before + 1)
    }
    await d.unmount()
    return { ...out, filled: seen.filled[seen.filled.length - 1] }
  }
  const DIM = { color: undefined, bold: false, dim: true }
  const AMBER = { color: 'warning', bold: true, dim: false }

  // Going: no Next, and two dim lines, inside the Now card.
  let n = await nowCard()
  expect(n.label).toBeUndefined()
  expect(n.lines).toEqual([GOES, 'next stop: PR drafted, then your review'])
  expect(n.looks(GOES)).toEqual([DIM])
  expect(n.now).toContain(GOES)
  expect(n.now).toContain('next stop: PR drafted, then your review')
  expect(n.now).not.toContain('fills the prompt')
  const taskInRun = n.task
  // Going with no next stop: the first line alone.
  await reload($, files, inRun('DRAFT'))
  n = await nowCard()
  expect(n.label).toBeUndefined()
  expect(n.lines).toEqual([GOES])

  // Waiting on a question: the Run card's words, amber and bold, in both cards; no Next, and not `goes on by itself`.
  await reload($, files, inRun('PLANNING'))
  const asked = ask($)
  await clock.settle()
  n = await nowCard()
  expect(n.label).toBeUndefined()
  expect(n.lines).toEqual(['waiting for you: plan approval'])
  expect(n.looks('waiting for you: plan approval')).toEqual([AMBER, AMBER])
  expect(n.now).not.toContain(GOES)
  held.answer()
  await asked
  // Waiting after a turn's end, at a status with no gate to name, the build finished.
  await reload($, files, builtRun())
  await endTurn($)
  await clock.advance(REREAD_MS)
  n = await nowCard()
  expect(n.label).toBeUndefined()
  expect(n.lines).toEqual(['waiting for you'])
  expect(n.looks('waiting for you')).toEqual([AMBER, AMBER])
  expect(n.now).not.toContain(GOES)
  await startTurn($)
  expect((await nowCard()).lines).toEqual([GOES, 'next stop: PR drafted, then your review'])

  // Stopped by a dead turn at a finished stage: neither line, and a Next that fills /quorum:run.
  for (const reason of ['error', 'refusal', 'aborted'] as const) {
    await endTurn($, reason)
    n = await nowCard(true)
    expect(n.label).toBe('▶ Next: /quorum:run')
    expect(n.filled).toBe('/quorum:run ')
    expect(n.lines).toEqual([])
    expect(n.now).toContain('fills the prompt')
    expect(n.looks('fills the prompt')).toEqual([DIM])
    expect(n.now).not.toContain(GOES)
    expect(n.now).not.toContain('waiting for you')
    await startTurn($)
  }
  // Stopped on ESCALATED: no Next button, in a run or not.
  await reload($, files, { ...repo('ESCALATED'), [STATE_MD]: calm('ESCALATED') })
  expect((await nowCard()).label).toBeUndefined()
  await reload($, files, inRun('ESCALATED'))
  n = await nowCard()
  expect(n.label).toBeUndefined()
  expect(n.lines).toEqual([])
  // The Next continues the run to where it was started to stop: it fills the marker's --until, never its --yes. The
  // label names it where the button fits the card, and reads `…` for it where it doesn't.
  await reload($, files, builtRun(`${RUN_SINCE}until review\n`))
  await endTurn($, 'error')
  n = await nowCard(true)
  expect(n.label).toBe('▶ Next: /quorum:run --until review')
  expect(n.filled).toBe('/quorum:run --until review ')
  await reload($, files, builtRun(`${RUN_SINCE}yes\nuntil review\n`))
  n = await nowCard(true, 40)
  expect(n.label).toBe('▶ Next: /quorum:run …')
  expect(n.filled).toBe('/quorum:run --until review ')
  expect(n.now).toContain('fills the prompt')
  n = await nowCard(true, 60)
  expect(n.label).toBe('▶ Next: /quorum:run --until review')
  expect(n.filled).toBe('/quorum:run --until review ')
  // A marker with --yes alone: the bare command.
  await reload($, files, builtRun(`${RUN_SINCE}yes\n`))
  n = await nowCard(true)
  expect(n.label).toBe('▶ Next: /quorum:run')
  expect(n.filled).toBe('/quorum:run ')
  // HALTED keeps the status's own row, as outside a run, once the main turn has ended (while one runs the Now card
  // draws no Next).
  await reload($, files, { ...repo('HALTED'), [STATE_MD]: calm('HALTED') })
  const halted = await nowCard(true)
  expect(halted.label).toMatch(/^▶ Next: \/quorum:(?!run$)/)
  for (const marker of [RUN_SINCE, `${RUN_SINCE}until review\nyes\n`]) {
    await reload($, files, inRun('HALTED', marker))
    n = await nowCard(true)
    expect(n.label).toBe(halted.label)
    expect(n.filled).toBe(halted.filled)
    expect(n.now).toBe(halted.now)
    expect(n.lines).toEqual([])
  }

  // With no run the row is today's, a build in mid-stage with no Next, and the Task card is the same in and out of
  // a run.
  await reload($, files, { ...repo('BUILDING'), [STATE_MD]: calm('BUILDING') })
  n = await nowCard()
  expect(n.label).toBeUndefined()
  expect(n.lines).toEqual([])
  expect(n.task).toBe(taskInRun)
})

test('a fast run at SPECCING names the build\'s stop on the band and the Now card', async ($, on) => {
  // A LOW task on the fast path, its spec being written, beside a going run with no flags. The fast path has no
  // plan, so the run's next stop is the one it has at BUILDING, never plan approval.
  const fastLow = (status: string) => calm(status).replace('risk: MEDIUM', 'risk: LOW\nfast: true')
  const files: Record<string, string> = { ...inRun('SPECCING'), [STATE_MD]: fastLow('SPECCING') }
  runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const drawn = async () => {
    const band = await $.ui.mount(bandAt(120))
    const words = (await runWords(band)).map(x => x.text)
    await band.unmount()
    const pane = await $.ui.mount(paneAt(44))
    const lines = (await pane.findAll({ type: 'Box' })).filter(b => /^now-run:\d+$/.test(b.key ?? '')).map(b => b.text)
    await pane.unmount()
    return { words, stop: lines.filter(l => l.startsWith('next stop:')) }
  }

  const atSpec = await drawn()
  expect(atSpec.words).toHaveLength(1)
  expect(atSpec.stop).toHaveLength(1)
  for (const text of [...atSpec.words, ...atSpec.stop]) expect(text).not.toContain('plan approval')

  await reload($, files, { ...inRun('BUILDING'), [STATE_MD]: fastLow('BUILDING') })
  expect(atSpec).toEqual(await drawn())
  expect(atSpec).toEqual({ words: ['autopilot · next stop: PR drafted'], stop: ['next stop: PR drafted'] })
})

test('no state of the run is told by color alone', async ($, on) => {
  const held = heldQuestions(on)
  const files = inRun('PLANNING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const WIDTHS = [120, 100, 80]
  // A state as text alone: the band's words at each width, and the Run card's rows.
  const told = async () => {
    const band: string[] = []
    for (const columns of WIDTHS) {
      const words = (await bandRow($, columns)).words
      expect(words).not.toBe('')
      // The words' color is one the band already draws text in.
      expect(['claude', 'warning', 'error']).toContain((await wordsLook($, columns, words)).color)
      band.push(words)
    }
    const card = await runCard($)
    expect(card.isDrawn).toBe(true)
    return { band, card: card.rows.join('\n'), third: card.rows[2] ?? '' }
  }
  for (const status of ['PLANNING', 'BUILDING']) {
    await reload($, files, inRun(status))
    const going = await told()
    const asked = ask($)
    await clock.settle()
    const waiting = await told()
    held.answer()
    await asked
    // An interrupt is amber as waiting is, and an API error red: both read `stopped` in words.
    const stopped: Awaited<ReturnType<typeof told>>[] = []
    for (const reason of ['aborted', 'error'] as const) {
      await endTurn($, reason)
      stopped.push(await told())
      // Both stages are unfinished, so the stopped band has no Next: `run stopped`, then Dashboard.
      for (const columns of WIDTHS) {
        const band = await $.ui.mount(bandAt(columns))
        expect((await drawnRows(band)).slice(-2)).toMatchObject([{ type: 'Text', text: 'run stopped' }, { type: 'Button', key: 'open' }])
        await band.unmount()
      }
      await startTurn($)
    }
    for (const [a, b] of [[going, waiting], ...stopped.flatMap(s => [[going, s], [waiting, s]])] as const) {
      WIDTHS.forEach((_, i) => expect(a.band[i]).not.toBe(b.band[i]))
      expect(a.card).not.toBe(b.card)
      expect(a.third).not.toBe(b.third)
    }
    // Each state has its own words: waiting says so or shows ◆, and stopped reads `run stopped` and `Run · stopped`.
    for (const words of waiting.band) expect(words).toMatch(/waiting|◆/)
    expect(waiting.card).toContain('waiting for you')
    expect(going.band.some(words => /waiting|◆|stopped/.test(words))).toBe(false)
    for (const s of stopped) {
      expect(s.band).toEqual(['run stopped', 'run stopped', 'run stopped'])
      expect(s.card).toContain('Run · stopped')
    }
  }
})

test('a run whose agents are still working is going, not waiting', async ($, on) => {
  const held = heldQuestions(on)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  // Armed, it holds a re-read at its refresh: the test's way into the middle of one.
  const hold = heldWrites(on, 'run')
  // Armed, it holds a re-read where it settles the agent list against the engine's.
  const settling = heldWrites(on, 'agents')
  // Armed, it holds a re-read at its read of the task, after its refresh and its first look at whether it is due.
  const reading = heldReads(on, 'task')
  const files = inRun('PLANNING')
  const { seen, clock } = runWorld(on, files)
  await $.session.start(START)
  // An agent the engine runs is on its own list (`seen.live`), with its type, from its start to its end.
  const spawn = (id: string, subagentType: string = RESEARCHER_BG.subagentType) => {
    seen.live.push(id)
    seen.listedAs[id] = { type: subagentType }
    return $.agent.spawn({ tool_use_id: id, ...RESEARCHER_BG, subagentType })
  }
  const endAgent = (id: string, reason: 'answer' | 'error' | 'aborted' = 'answer') => {
    seen.live = seen.live.filter(live => live !== id)
    return endTurn($, reason, id)
  }
  // The run as the band (140 columns), the Run card's last row and the Now card's run lines read.
  const reads = async () => {
    const d = await $.ui.mount(paneAt(44))
    const now = (await d.findAll({ type: 'Box' })).filter(b => /^now-run:\d+$/.test(b.key ?? '')).map(b => b.text)
    await d.unmount()
    return { band: (await bandRow($, 140)).words, card: (await runCard($)).rows[2], now }
  }
  const GOING = { band: 'autopilot · next stop: plan approval', card: 'next stop: plan approval', now: ['the run goes on by itself', 'next stop: plan approval'] }
  const WAITING = { band: 'autopilot · waiting for you: plan approval', card: 'waiting for you: plan approval', now: ['waiting for you: plan approval'] }
  // How many times the task's state.md was asked for: more with every refresh.
  const taskReads = () => seen.reads.filter(path => path === `/repo/${STATE_MD}`).length
  // A main-session turn that starts `ids` in the background and ends with them running, read after its re-read.
  const turnWith = async (...ids: string[]) => {
    await startTurn($)
    for (const id of ids) await spawn(id)
    forget(seen)
    await endTurn($)
    await clock.advance(REREAD_MS)
    await clock.settle()
  }
  const later = async (ms: number) => {
    await clock.advance(ms)
    await clock.settle()
  }
  expect(await reads()).toEqual(GOING)

  // The turn ends with its agent at work: going everywhere after the re-read, and nothing is announced, however
  // long the agent takes.
  await turnWith('r1')
  expect(await reads()).toEqual(GOING)
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  expect(seen.toasts).toEqual([])
  // The agent ends with no turn started since: the task is read once more, as after a turn's end, and the run then
  // reads as waiting, announced once.
  await endAgent('r1')
  await later(REREAD_MS - 1)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  await later(1)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  await later(20 * REREAD_MS)
  expect(seen.notified).toEqual([WAITING_PLAN])
  expect(seen.toasts).toEqual([])

  // Two agents: only after the second ends.
  await turnWith('s1', 's2')
  await endAgent('s1')
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  await endAgent('s2')
  await later(REREAD_MS)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])

  // The agent's report starts the next turn: started before the agent ended, and started after it within the
  // re-read's delay, the run goes on and nothing is announced.
  await turnWith('p1')
  await startTurn($)
  await endAgent('p1')
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  await endTurn($)
  await later(REREAD_MS)
  expect(seen.notified).toEqual([WAITING_PLAN])
  await turnWith('p2')
  await endAgent('p2')
  await later(REREAD_MS - 1)
  await startTurn($)
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])

  // An agent that ends in a turn still running, and one that ends after a turn that died, set no read.
  await spawn('f1')
  await later(20 * REREAD_MS)
  let before = taskReads()
  await endAgent('f1')
  await later(20 * REREAD_MS)
  expect(taskReads()).toBe(before)
  await spawn('f2')
  await endTurn($, 'error')
  await later(20 * REREAD_MS)
  forget(seen)
  before = taskReads()
  await endAgent('f2')
  await later(20 * REREAD_MS)
  expect(taskReads()).toBe(before)
  expect(seen.notified).toEqual([])

  // A dialog opened while an agent runs is announced, and reads as waiting until it is answered.
  await startTurn($)
  await spawn('d1')
  forget(seen)
  const asked = ask($)
  await clock.settle()
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  held.answer()
  await asked
  expect(await reads()).toEqual(GOING)
  await endAgent('d1')
  await later(20 * REREAD_MS)
  expect(seen.notified).toEqual([WAITING_PLAN])

  // An agent that isn't Quorum's, still running at the re-read (the engine's list holds it), doesn't hold the wait
  // back, and its end sets no read and announces nothing more.
  await startTurn($)
  await spawn('g1', 'general-purpose')
  forget(seen)
  await endTurn($)
  await later(REREAD_MS)
  expect(seen.live).toEqual(['g1'])
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  before = taskReads()
  await endAgent('g1')
  await later(20 * REREAD_MS)
  expect(taskReads()).toBe(before)
  expect(seen.notified).toEqual([WAITING_PLAN])
  // One that ends before the turn's re-read doesn't put that re-read off.
  await startTurn($)
  await spawn('g2', 'general-purpose')
  forget(seen)
  await endTurn($)
  await later(100)
  await endAgent('g2')
  await later(REREAD_MS - 100)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  await later(20 * REREAD_MS)
  expect(seen.notified).toEqual([WAITING_PLAN])

  // A last agent that ends with an error or an interrupt starts the wait as one that ends with an answer does.
  for (const reason of ['error', 'aborted'] as const) {
    await turnWith(`x-${reason}`)
    await endAgent(`x-${reason}`, reason)
    await later(REREAD_MS - 1)
    expect({ reason, ...(await reads()) }).toEqual({ reason, ...GOING })
    expect(seen.notified).toEqual([])
    await later(1)
    expect({ reason, ...(await reads()) }).toEqual({ reason, ...WAITING })
    expect(seen.notified).toEqual([WAITING_PLAN])
    await later(20 * REREAD_MS)
    expect(seen.notified).toEqual([WAITING_PLAN])
  }

  // An agent that ends before the turn's re-read: one message, RUN_REREAD_MS after the agent's end.
  await startTurn($)
  await spawn('q1')
  forget(seen)
  await endTurn($)
  await later(100)
  await endAgent('q1')
  await later(REREAD_MS - 1)
  expect(seen.notified).toEqual([])
  await later(20 * REREAD_MS)
  expect(seen.notified).toEqual([WAITING_PLAN])

  // An agent that ends while the turn's re-read is reading: that re-read starts no wait and leaves it to the one
  // the agent's end set, RUN_REREAD_MS after that end (the turn the agent's report starts comes first).
  await startTurn($)
  await spawn('h1')
  forget(seen)
  await endTurn($)
  hold.isArmed = true
  await later(REREAD_MS)
  expect(hold.release).not.toBeNull()
  await endAgent('h1')
  hold.release?.()
  await later(REREAD_MS - 1)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  await later(1)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  await later(20 * REREAD_MS)
  expect(seen.notified).toEqual([WAITING_PLAN])
  // The same with the agent's report starting a turn within the delay: the run goes on, and nothing is announced.
  await startTurn($)
  await spawn('h2')
  forget(seen)
  await endTurn($)
  hold.isArmed = true
  await later(REREAD_MS)
  expect(hold.release).not.toBeNull()
  await endAgent('h2')
  hold.release?.()
  await later(REREAD_MS - 1)
  await startTurn($)
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])

  // A newer re-read's timer firing while the turn's re-read, which found it pending, reads on: that re-read still
  // starts no wait, and the newer one finds the other agent at work, so the run is going until that agent ends.
  await startTurn($)
  await spawn('k1')
  await spawn('k2')
  forget(seen)
  await endTurn($)
  hold.isArmed = true
  await later(REREAD_MS)
  expect(hold.release).not.toBeNull()
  await endAgent('k1')
  reading.isArmed = true
  hold.release?.()
  await clock.settle()
  expect(reading.release).not.toBeNull()
  await later(REREAD_MS)
  reading.release?.()
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  await endAgent('k2')
  await later(REREAD_MS)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])

  // An agent the engine's list holds as not yet ended, whatever it says it is doing (not started, waiting on an
  // Agent call of its own, between turns), is at work: the run is going until that agent's own end.
  for (const status of ['pending', 'waiting', 'idle'] as const) {
    await startTurn($)
    await spawn(`w-${status}`)
    seen.listedAs[`w-${status}`] = { type: RESEARCHER_BG.subagentType, status }
    forget(seen)
    await endTurn($)
    await later(20 * REREAD_MS)
    expect({ status, ...(await reads()) }).toEqual({ status, ...GOING })
    expect(seen.notified).toEqual([])
    await endAgent(`w-${status}`)
    await later(REREAD_MS)
    expect({ status, ...(await reads()) }).toEqual({ status, ...WAITING })
    expect(seen.notified).toEqual([WAITING_PLAN])
  }
  // One the engine's list holds as ended, whose end never reached the dashboard, doesn't hold the wait back.
  for (const status of ['completed', 'failed', 'killed'] as const) {
    await startTurn($)
    await spawn(`e-${status}`)
    seen.listedAs[`e-${status}`] = { type: RESEARCHER_BG.subagentType, status }
    forget(seen)
    await endTurn($)
    await later(REREAD_MS)
    expect({ status, ...(await reads()) }).toEqual({ status, ...WAITING })
    expect(seen.notified).toEqual([WAITING_PLAN])
  }

  // An unended agent the engine no longer runs (its end never reached the dashboard) doesn't hold the wait back:
  // the re-read that would start the wait asks the engine's own list, and the wait starts there. That agent's end,
  // should it come late, announces nothing more.
  await spawn('z1')
  seen.live = []
  forget(seen)
  let listed = seen.listed
  await endTurn($)
  await later(REREAD_MS - 1)
  expect(seen.notified).toEqual([])
  expect(seen.listed).toBe(listed)
  await later(1)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  expect(seen.listed).toBe(listed + 1)
  await endTurn($, 'answer', 'z1')
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  // With another the engine still runs, the run is going until that one ends.
  await startTurn($)
  await spawn('z2')
  await spawn('z3')
  seen.live = ['z3']
  forget(seen)
  await endTurn($)
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  await endAgent('z3')
  await later(REREAD_MS)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  // The engine's list refusing to answer: the dashboard's own list stands, so the run is going while it holds a
  // running agent, and waits once that agent has ended.
  await startTurn($)
  await spawn('z6')
  seen.listFails = true
  forget(seen)
  listed = seen.listed
  await endTurn($)
  await later(20 * REREAD_MS)
  expect(seen.listed).toBe(listed + 1)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  await endAgent('z6')
  await later(REREAD_MS)
  expect(seen.listed).toBe(listed + 2)
  expect(await reads()).toEqual(WAITING)
  expect(seen.notified).toEqual([WAITING_PLAN])
  seen.listFails = false
  // A re-read that starts no wait (a turn started before it) doesn't ask the engine.
  await startTurn($)
  await spawn('z4')
  seen.live = []
  forget(seen)
  await endTurn($)
  await later(REREAD_MS - 1)
  await startTurn($)
  listed = seen.listed
  await later(20 * REREAD_MS)
  expect(seen.listed).toBe(listed)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  // A turn that starts while the re-read asks the engine: no wait is started.
  await spawn('z5')
  seen.live = []
  await endTurn($)
  settling.isArmed = true
  await later(REREAD_MS)
  expect(settling.release).not.toBeNull()
  await startTurn($)
  settling.release?.()
  await later(20 * REREAD_MS)
  expect(await reads()).toEqual(GOING)
  expect(seen.notified).toEqual([])
  await endTurn($)
  await later(REREAD_MS)
  expect(seen.notified).toEqual([WAITING_PLAN])

  // The marker gone when the last agent ends: the run's end alone.
  await turnWith('m1')
  delete files[RUN_MARKER]
  listed = seen.listed
  await endAgent('m1')
  await later(20 * REREAD_MS)
  expect(seen.notified).toEqual(['export-csv: run ended · PLANNING'])
  expect(seen.listed).toBe(listed)

  // The task ESCALATED when the last agent ends: the escalation's message alone.
  files[RUN_MARKER] = RUN_SINCE
  await readAgain($)
  await turnWith('e1')
  files[STATE_MD] = calm('ESCALATED')
  await endAgent('e1')
  await later(20 * REREAD_MS)
  expect(seen.notified).toEqual([ESCALATED_TEXT])
  expect(seen.toasts).toEqual([])
  expect((await reads()).band).toBe('run stopped')
})

// ---- The Plan pane: opened at the plan question and from the Plan card, closed once the plan is done with

const PLAN_ID = 'quorum-plan'
// The Plan pane's keys line, last in its first box.
const PLAN_KEYS = tabKeysHint(PLAN_ID)
// The Plan pane as a terminal surface draws it, `columns` wide, docked or above the prompt.
const planPaneAt = (columns = 50, placement: 'dock' | 'inline' = 'dock') => ({ ...PANE, requestId: PLAN_ID, props: { ...PANE.props, title: 'Plan', bodyColumns: columns, placement }, surface: 'terminal' }) as const
// Task `slug` at `status` with the plan-tab fixtures: a four-step plan (one Decide line, a Checks changes entry), an
// rd.md of five requirements with Ticket criteria, a ticket.md, a files.tsv and two plan review rounds.
const planTask = (slug: string, status: string, plan = PLAN_TAB, extra = ''): Record<string, string> => ({
  [`.tasks/${slug}/state.md`]: state(status, extra),
  [`.tasks/${slug}/rd.md`]: RD_TICKET,
  [`.tasks/${slug}/eval.md`]: EVAL,
  [`.tasks/${slug}/plan.md`]: plan,
  [`.tasks/${slug}/ticket.md`]: TICKET_MD,
  [`.tasks/${slug}/files.tsv`]: FILES_TSV,
  [`.tasks/${slug}/plan-review/round-1/survivors.md`]: SURVIVORS_1,
  [`.tasks/${slug}/plan-review/round-2/survivors.md`]: SURVIVORS_2,
})
const onBranch = (slug: string) => ({ '.git/HEAD': `ref: refs/heads/feat/${slug}\n` })
const planRepo = (status = 'PLANNING', plan = PLAN_TAB, extra = ''): Record<string, string> => ({ ...onBranch('export-csv'), ...planTask('export-csv', status, plan, extra) })
const NO_STEPS = '# Plan: Nothing yet\n\n- **Risk tier:** MEDIUM\n\n## Steps\n'
// The opens and closes of the Plan pane the world recorded.
const planOpens = (seen: Seen) => seen.panes.filter(p => p.id === PLAN_ID)
const planCloses = (seen: Seen) => seen.closes.filter(c => c.id === PLAN_ID).length
// The Plan pane's open in an unasked open of the set (a session start, a command skill's jobs): no focus.
const UNASKED_PLAN = { id: PLAN_ID, title: 'Plan', focus: undefined }
// A Bash command that names a .tasks/ path rereads the task; the Plan pane's own check runs after it, unawaited.
async function rereadTask($: Engine, command = 'bin/quorum-state get status') {
  await $.tool.call({ tool: 'Bash', command })
  await settle()
  await settle()
}
// Press the Plan card's Plan button on the dashboard pane.
async function pressPlan($: Engine) {
  const pane = await $.ui.mount(ON_TERMINAL)
  await pane.press({ key: 'plan-open' })
  await pane.unmount()
}
// The Plan pane's atom as the dashboard last stored it, its shape tag and value: every write is recorded on its way
// to the engine. Registered before world(), as the folds' writes are. After `holdWrite(slug)`, a write that records
// `slug` waits, unstored, for `releaseWrite()`; after `holdRead()`, the next read answers what the engine held then,
// but only once `releaseRead()` is called.
function planTabWrites(on: On) {
  const sets: { shape?: string; value?: PlanTab | null }[] = []
  let heldSlug: string | null = null
  const heldWrites: (() => void)[] = []
  let isReadHeld = false
  const heldReads: (() => void)[] = []
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', { plugin: 'quorum', key: 'plantab' }, async (_: unknown, e: { value: { shape?: string; value?: PlanTab | null } }, next: (e: unknown) => Promise<unknown>) => {
    if (heldSlug !== null && e.value.value?.openedFor === heldSlug) await new Promise<void>(go => { heldWrites.push(go) })
    sets.push(e.value)
    return next(e)
  })
  register('state.get', { plugin: 'quorum', key: 'plantab' }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<unknown>) => {
    const got = await next(e)
    if (isReadHeld) {
      isReadHeld = false
      await new Promise<void>(go => { heldReads.push(go) })
    }
    return got
  })
  return {
    last: () => sets[sets.length - 1],
    holdWrite: (slug: string) => { heldSlug = slug },
    releaseWrite: () => { heldSlug = null; for (const go of heldWrites.splice(0)) go() },
    holdRead: () => { isReadHeld = true },
    releaseRead: () => { for (const go of heldReads.splice(0)) go() },
  }
}

test('the Plan pane opens as quorum-plan titled Plan and a rejected open never throws', async ($, on) => {
  const files = planRepo()
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  // The session start's open of the set opens it unasked, with no focus.
  expect(planOpens(seen)).toEqual([UNASKED_PLAN])
  await pressPlan($)
  expect(planOpens(seen)).toEqual([UNASKED_PLAN, { id: PLAN_ID, title: 'Plan', focus: true }])
  expect(seen.up).toContain(PLAN_ID)

  // Another mod holds the id: the open rejects, and the press resolves all the same.
  seen.up = seen.up.filter(id => id !== PLAN_ID)
  seen.refused = [PLAN_ID]
  await pressPlan($)
  expect(planOpens(seen)).toHaveLength(3)
  expect(seen.up).not.toContain(PLAN_ID)
  let pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: 'Plan steps' })).toBeDefined()
  await pane.unmount()

  // Once that open has settled, nothing is left in flight: the pane up past BUILDING is closed, once.
  seen.refused = []
  seen.up.push(PLAN_ID)
  files['.tasks/export-csv/state.md'] = state('IN_REVIEW')
  await rereadTask($)
  expect(planCloses(seen)).toBe(1)
  expect(seen.closes.filter(c => c.id === PLAN_ID)).toEqual([{ id: PLAN_ID, origin: 'plugin' }])

  // A refused close is caught: the refresh resolves and the dashboard still draws.
  seen.refused = [PLAN_ID]
  seen.up.push(PLAN_ID)
  await rereadTask($)
  expect(planCloses(seen)).toBe(2)
  expect(seen.up).toContain(PLAN_ID)
  pane = await $.ui.mount(ON_TERMINAL)
  expect(await pane.find({ type: 'Text', text: /^ IN_REVIEW $|^Now · / })).toBeDefined()
  await pane.unmount()
  seen.refused = []
})

test('the plan question opens the Plan pane with focus and nothing else when the engine declines', async ($, on) => {
  const held = heldQuestions(on)
  const files = planRepo()
  const seen = world(on, files)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(planOpens(seen)).toEqual([UNASKED_PLAN])
  // Ask a question, check what opened while it is held, then answer it.
  const during = async (agentId?: string) => {
    const before = planOpens(seen).length
    const asked = ask($, agentId)
    await settle()
    await settle()
    const opened = planOpens(seen).slice(before)
    held.answer()
    await asked
    return opened
  }
  const OPENED = [{ id: PLAN_ID, title: 'Plan', focus: true }]
  expect(await during()).toEqual(OPENED)
  // Each question opens it again, the round-2 grilling's as well as the approval's.
  expect(await during()).toEqual(OPENED)
  // A task started by /quorum:run --map.
  files['.tasks/export-csv/state.md'] = state('PLANNING', 'map: plan-review\nmap_task: 3\n')
  await rereadTask($)
  expect(await during()).toEqual(OPENED)
  // A subagent's question, a BUILDING task and a plan with no steps open nothing.
  expect(await during('b1')).toEqual([])
  files['.tasks/export-csv/state.md'] = state('BUILDING')
  await rereadTask($)
  expect(await during()).toEqual([])
  files['.tasks/export-csv/state.md'] = state('PLANNING')
  files['.tasks/export-csv/plan.md'] = NO_STEPS
  await rereadTask($)
  expect(await during()).toEqual([])
  files['.tasks/export-csv/plan.md'] = PLAN_TAB
  await rereadTask($)

  // In a run, the question's own announcement is the only one, whether the engine places the pane or not; an
  // unplaced open isn't tried again during the question. A turn start ends the run's quiet start.
  files[RUN_MARKER] = RUN_SINCE
  await rereadTask($)
  await startTurn($)
  const raised = async () => {
    const was = { notified: seen.notified.length, toasts: seen.toasts.length, opens: planOpens(seen).length }
    const asked = ask($)
    for (let i = 0; i < 5; i++) await settle()
    const out = { notified: seen.notified.slice(was.notified), toasts: seen.toasts.slice(was.toasts), opens: planOpens(seen).length - was.opens }
    held.answer()
    await asked
    return out
  }
  const placed = await raised()
  expect(placed.opens).toBe(1)
  expect(placed.notified).toHaveLength(1)
  seen.paneAnswer = 'unplaced'
  const unplaced = await raised()
  expect(unplaced).toEqual(placed)
  seen.paneAnswer = 'placed'
  delete files[RUN_MARKER]
  await rereadTask($)

  // The person closes the pane during a question: no open of its own until the next question, though a press opens it.
  const asked = ask($)
  await settle()
  await settle()
  const opens = planOpens(seen).length
  // The person's close mark: the engine drops the pane (the test's `$` has no ui.close of its own).
  seen.up = seen.up.filter(id => id !== PLAN_ID)
  seen.closes.push({ id: PLAN_ID, origin: 'person' })
  await rereadTask($)
  expect(planOpens(seen)).toHaveLength(opens)
  await pressPlan($)
  expect(planOpens(seen)).toHaveLength(opens + 1)
  held.answer()
  await asked
  expect(await during()).toEqual(OPENED)
})

test('the Plan card shows a Plan button that always opens the Plan pane with focus', async ($, on) => {
  const files = planRepo()
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const planButton = async () => {
    const pane = await $.ui.mount(ON_TERMINAL)
    const found = await pane.find({ type: 'Button', key: 'plan-open' })
    await pane.unmount()
    return found
  }
  for (const status of ['PLANNING', 'BUILDING']) {
    files['.tasks/export-csv/state.md'] = state(status)
    await rereadTask($)
    expect((await planButton())?.props.label).toBe('Plan')
    // One open with focus per press, whether or not the pane is up already.
    const before = planOpens(seen).length
    await pressPlan($)
    expect(seen.up).toContain(PLAN_ID)
    await pressPlan($)
    expect(planOpens(seen).slice(before)).toEqual([{ id: PLAN_ID, title: 'Plan', focus: true }, { id: PLAN_ID, title: 'Plan', focus: true }])
  }
  expect(seen.focusCalls).toBe(0)
  // None on the band.
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await band.findAll({ type: 'Button' })).map(b => b.props.label)).not.toContain('Plan')
  await band.unmount()

  // An unplaced open: nothing else happens.
  files['.tasks/export-csv/state.md'] = state('PLANNING')
  await rereadTask($)
  seen.paneAnswer = 'unplaced'
  const was = { panes: seen.panes.length, closes: seen.closes.length, notified: seen.notified.length, toasts: seen.toasts.length }
  await pressPlan($)
  expect({ panes: seen.panes.length, closes: seen.closes.length, notified: seen.notified.length, toasts: seen.toasts.length }).toEqual({ ...was, panes: was.panes + 1 })
  expect(seen.focusCalls).toBe(0)
  seen.paneAnswer = 'placed'

  // No button past BUILDING, or for a plan with no steps.
  files['.tasks/export-csv/state.md'] = state('IN_REVIEW')
  await rereadTask($)
  expect(await planButton()).toBeUndefined()
  files['.tasks/export-csv/state.md'] = state('PLANNING')
  files['.tasks/export-csv/plan.md'] = NO_STEPS
  await rereadTask($)
  expect(await planButton()).toBeUndefined()
})

// The Plan card's hint while the Plan tab is up, as rd.md 10b words it.
const PLAN_TAB_HINT = 'Plan tab open: Shift+Tab past ✕ and the tabs right of Plan, then Enter (or click it)'

test('the Plan card says where the Plan tab is while it is open', async ($, on) => {
  const held = heldQuestions(on)
  const files = { ...planRepo(), ...planTask('alpha', 'PLANNING') }
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const was = { toasts: seen.toasts.length, notified: seen.notified.length }
  // A mount at `columns`: the hint's rows (the Text in each `plan-tab-hint-*` Box), every Text that holds
  // `Plan tab open`, and the pane's Button keys.
  const drawn = async (columns = 50) => {
    const pane = await $.ui.mount(paneAt(columns))
    const texts = await pane.findAll({ type: 'Text' })
    const rows = (await pane.findAll({ type: 'Box' })).filter(b => b.key?.startsWith('plan-tab-hint-'))
    const out = {
      hint: rows.map(b => ({ text: b.text, props: (b.children.find(isDrawing)?.props ?? {}) as Record<string, unknown> })),
      holding: texts.filter(x => x.text.includes('Plan tab open')),
      buttons: (await pane.findAll({ type: 'Button' })).map(b => b.key ?? '').sort(),
    }
    await pane.unmount()
    return out
  }
  const isShown = async () => (await drawn()).holding.length > 0

  // A placed press: the next mounts, with no refresh between, draw the hint as dim Text wrapped to the card's room.
  await pressPlan($)
  await settle()
  const shown = { 50: await drawn(50), 90: await drawn(90) }
  for (const columns of [50, 90] as const) {
    const { hint } = shown[columns]
    expect(hint.length).toBeGreaterThan(0)
    expect(hint.every(x => x.props.dimColor === true)).toBe(true)
    expect(hint.map(x => x.text).join(' ')).toBe(PLAN_TAB_HINT)
    for (const x of hint) expect(cellWidth(x.text)).toBeLessThanOrEqual(columns - 4)
  }
  expect(shown[50].hint.length).toBeGreaterThan(1)

  // Each clear starts from a drawn row.
  const placedPress = async () => {
    seen.refused = []
    seen.paneAnswer = 'placed'
    seen.unplaced = []
    await pressPlan($)
    await settle()
    expect(await isShown()).toBe(true)
  }
  const isCleared = async (why: string) => expect({ why, holding: (await drawn()).holding.length }).toEqual({ why, holding: 0 })
  const show = async (slug: string) => {
    Object.assign(files, onBranch(slug))
    await rereadTask($)
  }

  await placedPress()
  seen.refused = [PLAN_ID]
  await pressPlan($)
  await settle()
  await isCleared('a refused open')
  // The row is plain Text: the card's buttons are the same with and without it.
  expect((await drawn()).buttons).toEqual(shown[50].buttons)

  await placedPress()
  seen.paneAnswer = 'unplaced'
  await pressPlan($)
  await settle()
  await isCleared('an unplaced open')

  await placedPress()
  seen.up = seen.up.filter(id => id !== PLAN_ID)
  await rereadTask($)
  await isCleared('a refresh with the pane absent')

  // Listed but undrawn, with no open.
  await placedPress()
  seen.unplaced.push(PLAN_ID)
  await rereadTask($)
  await isCleared('a refresh with the pane unplaced')

  await placedPress()
  seen.paneAnswer = 'unplaced'
  const asked = ask($)
  await settle()
  await settle()
  await rereadTask($)
  await isCleared('an unplaced open at the question')
  held.answer()
  await asked

  // A refresh whose pane list was read before a close: it lists the pane placed, and another refresh closes the
  // pane, as alpha comes on show, before that answer arrives.
  await placedPress()
  seen.panesHeld = seen.panesAtCall = true
  await rereadTask($)
  seen.panesHeld = false
  seen.panesAtCall = false
  const closes = planCloses(seen)
  await show('alpha')
  expect(planCloses(seen)).toBe(closes + 1)
  await isCleared('the close of a task no longer on show')
  seen.releasePanes()
  await settle()
  await settle()
  await isCleared('a pane list read before a close')

  // A refresh that starts during another refresh's close, after that close is counted but before it takes effect:
  // its pane list, read then, lists the pane placed, and arrives after the close has cleared the mark.
  await placedPress()
  seen.closesHeld = true
  await show('export-csv')
  expect(planCloses(seen)).toBe(closes + 2)
  seen.closesHeld = false
  seen.panesHeld = seen.panesAtCall = true
  await rereadTask($)
  seen.panesHeld = false
  seen.panesAtCall = false
  seen.releaseCloses()
  await settle()
  await settle()
  await isCleared('the close of the press\'s task, no longer on show')
  seen.releasePanes()
  await settle()
  await settle()
  await isCleared('a pane list read during a close')
  await show('alpha')

  // Each path sets it, from a cleared mark, alpha on show. The question's own open:
  const clear = async () => {
    seen.up = seen.up.filter(id => id !== PLAN_ID)
    await rereadTask($)
    expect(await isShown()).toBe(false)
  }
  seen.paneAnswer = 'placed'
  const asking = ask($)
  await settle()
  await settle()
  expect(await isShown()).toBe(true)
  held.answer()
  await asking
  await clear()
  // A refresh that finds the pane up and placed, as after a reload.
  seen.up = [...seen.up, PLAN_ID]
  await rereadTask($)
  expect(await isShown()).toBe(true)
  await clear()
  // A press while BUILDING.
  files['.tasks/alpha/state.md'] = state('BUILDING')
  await rereadTask($)
  await pressPlan($)
  await settle()
  expect(await isShown()).toBe(true)

  // No toast and no announcement, all along.
  expect({ toasts: seen.toasts.length, notified: seen.notified.length }).toEqual(was)
})

test('the Plan pane closes once the task is past BUILDING or no longer on show', async ($, on) => {
  const written = planTabWrites(on)
  const files = { ...planRepo(), ...planTask('alpha', 'PLANNING'), ...planTask('beta', 'PLANNING') }
  const seen = world(on, files)
  // After a module reload, the set is up and no slug is recorded: a PLANNING task's refresh keeps it. (With every tab
  // up, the session start's open of the set closes and reopens none.)
  seen.up = ['quorum-dashboard', PLAN_ID, 'quorum-agents', 'quorum-files']
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await rereadTask($)
  expect(planCloses(seen)).toBe(0)
  expect(seen.up).toContain(PLAN_ID)
  const to = async (status: string) => {
    files['.tasks/export-csv/state.md'] = state(status)
    await rereadTask($)
  }
  // PLANNING → BUILDING keeps it; BUILDING → IN_REVIEW, PLANNING → HALTED and BUILDING → ESCALATED close it.
  await to('BUILDING')
  expect(planCloses(seen)).toBe(0)
  for (const [from, past] of [['BUILDING', 'IN_REVIEW'], ['PLANNING', 'HALTED'], ['BUILDING', 'ESCALATED']] as const) {
    await to(from)
    await pressPlan($)
    const before = planCloses(seen)
    await to(past)
    expect({ past, closes: planCloses(seen) - before }).toEqual({ past, closes: 1 })
    expect(seen.up).not.toContain(PLAN_ID)
  }
  // Found up with the task already at IN_REVIEW and no transition.
  seen.up.push(PLAN_ID)
  await to('IN_REVIEW')
  expect(seen.up).not.toContain(PLAN_ID)

  // Another task on show, or none, closes it.
  await to('PLANNING')
  await pressPlan($)
  Object.assign(files, onBranch('alpha'))
  await rereadTask($)
  expect(seen.up).not.toContain(PLAN_ID)
  await pressPlan($)
  Object.assign(files, { '.git/HEAD': 'ref: refs/heads/main\n' })
  await rereadTask($)
  expect(seen.up).not.toContain(PLAN_ID)

  // A refused close is caught.
  seen.up.push(PLAN_ID)
  seen.refused = [PLAN_ID]
  let before = planCloses(seen)
  await rereadTask($)
  expect(planCloses(seen)).toBe(before + 1)
  seen.refused = []
  seen.up = seen.up.filter(id => id !== PLAN_ID)

  // Opened for alpha, its close refused while beta came on show at PLANNING: the atom still names alpha.
  const alphaThenBeta = async () => {
    Object.assign(files, onBranch('alpha'))
    await rereadTask($)
    await pressPlan($)
    seen.refused = [PLAN_ID]
    Object.assign(files, onBranch('beta'))
    await rereadTask($)
    seen.refused = []
    expect(seen.up).toContain(PLAN_ID)
    expect(written.last()?.value?.openedFor).toBe('alpha')
  }
  // (a) A press whose open and write are still pending, so the atom still names alpha: a refresh closes nothing;
  // once they settle, IN_REVIEW closes it once.
  await alphaThenBeta()
  seen.paneAnswer = 'held'
  written.holdWrite('beta')
  const pane = await $.ui.mount(ON_TERMINAL)
  const pressed = pane.press({ key: 'plan-open' })
  await settle()
  before = planCloses(seen)
  await rereadTask($)
  expect(planCloses(seen)).toBe(before)
  expect(written.last()?.value?.openedFor).toBe('alpha')
  seen.release()
  written.releaseWrite()
  await pressed
  await pane.unmount()
  await settle()
  expect(written.last()?.value?.openedFor).toBe('beta')
  seen.paneAnswer = 'placed'
  files['.tasks/beta/state.md'] = state('IN_REVIEW')
  await rereadTask($)
  expect(planCloses(seen)).toBe(before + 1)
  files['.tasks/beta/state.md'] = state('PLANNING')

  // (b) A press while the refresh waits for the pane list, whose write lands, and whose open settles, only after that
  // refresh read alpha from the atom: that refresh closes nothing, and neither does the next.
  await alphaThenBeta()
  before = planCloses(seen)
  // Drawn before the pane list is held, since the draw reads that list for the Plan button.
  const drawn = await $.ui.mount(ON_TERMINAL)
  seen.panesHeld = true
  await rereadTask($)
  written.holdWrite('beta')
  // Its press redraws, and that draw waits for the held list, so the press settles only after the release.
  const pressedB = drawn.press({ key: 'plan-open' })
  await settle()
  written.holdRead()
  seen.panesHeld = false
  seen.releasePanes()
  await pressedB
  await drawn.unmount()
  await settle()
  written.releaseWrite()
  await settle()
  await settle()
  expect(written.last()?.value?.openedFor).toBe('beta')
  written.releaseRead()
  await settle()
  await settle()
  expect(planCloses(seen)).toBe(before)
  expect(seen.up).toContain(PLAN_ID)
  await rereadTask($)
  expect(planCloses(seen)).toBe(before)
  expect(written.last()?.value?.openedFor).toBe('beta')
})

// `/quorum-dashboard` as the person types it at a 120-column terminal.
const DASHBOARD_COMMAND = { command: 'quorum-dashboard', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } } as const

test('the dashboard command and session start open and close the Plan pane with the set', async ($, on) => {
  const files = planRepo()
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(seen.panes.map(p => p.id)).toEqual(SET_IDS)
  const was = { notified: seen.notified.length, toasts: seen.toasts.length }
  await pressPlan($)
  expect(seen.up).toEqual(SET_IDS)
  // With every due tab up the command closes the whole set, each pane its own close; then it opens the set again.
  const panes = seen.panes.length
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.closes.map(c => c.id).sort()).toEqual([...SET_IDS].sort())
  expect(seen.closes.every(c => c.origin === 'plugin')).toBe(true)
  expect(seen.up).toEqual([])
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.panes.slice(panes).map(p => p.id)).toEqual(SET_IDS)
  expect(seen.up).toEqual(SET_IDS)
  // Opening and closing the Plan pane raises no announcement.
  files['.tasks/export-csv/state.md'] = state('IN_REVIEW')
  await rereadTask($)
  expect(seen.up).toEqual(['quorum-dashboard', 'quorum-agents', 'quorum-files'])
  expect(seen.notified.length).toBe(was.notified)
  expect(seen.toasts.slice(was.toasts).filter(t => /plan/i.test(t))).toEqual([])
  // A session start at PLANNING opens the set, Plan in its place.
  files['.tasks/export-csv/state.md'] = state('PLANNING')
  const opened = seen.panes.length
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(seen.panes.slice(opened).map(p => p.id)).toEqual(SET_IDS)
  expect(seen.up).toEqual(SET_IDS)
})

test('the Plan pane rereads the plan when the plan skill waits for the saved file', async ($, on) => {
  const written = planTabWrites(on)
  const files = planRepo()
  const seen = world(on, files)
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const steps = async () => written.last()?.value?.view?.plan.steps.map(s => s.n)
  expect(written.last()?.shape).toBe('plantab-5')
  expect(await steps()).toEqual([1, 2, 3, 4])

  // The hook saves plan.md with no Write event; the skill's wait for it rereads it.
  const twoSteps = PLAN_TAB.replace(/\n3\. \*\*Name the columns[\s\S]*?(?=\n## Docs)/, '\n')
  files['.tasks/export-csv/plan.md'] = twoSteps
  await rereadTask($, 'test -s .tasks/export-csv/plan.md')
  expect(await steps()).toEqual([1, 2])
  // A command naming no .tasks/ path doesn't; neither does a planner's end alone.
  files['.tasks/export-csv/plan.md'] = PLAN_TAB
  await rereadTask($, 'ls')
  expect(await steps()).toEqual([1, 2])
  // The planner is spawned, so the turn's end reaches its agent branch; no main turn has ended, so no reread is set.
  await $.agent.spawn({ tool_use_id: 'planner-1', prompt: 'Task: export-csv.', description: 'planner-1', subagentType: 'quorum:planner', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  await endTurn($, 'answer', 'planner-1')
  await settle()
  expect(await steps()).toEqual([1, 2])
  await rereadTask($, 'cmp -s .tasks/export-csv/plan.md .tasks/export-csv/tmp/plan.md')
  expect(await steps()).toEqual([1, 2, 3, 4])

  // One refresh reads state.md, plan.md, rd.md and ticket.md once each: the view is built from snapshot's own texts.
  const count = (name: string) => seen.fileReads.filter(p => p === `/repo/.tasks/export-csv/${name}`).length
  const NAMES = ['state.md', 'plan.md', 'rd.md', 'ticket.md']
  const before = NAMES.map(count)
  await rereadTask($, 'test -s .tasks/export-csv/plan.md')
  expect(NAMES.map((n, i) => [n, count(n) - (before[i] ?? 0)])).toEqual(NAMES.map(n => [n, 1]))
})

test('the Plan header counts covered requirements and flags open questions and checks changes', async ($, on) => {
  const files = planRepo()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const header = async (columns = 50) => {
    const pane = await $.ui.mount(planPaneAt(columns))
    const box = await pane.find({ key: 'plan:header' })
    // The header box's own rows but its last, the keys line (PLAN_KEYS), or with no header the whole pane's.
    const rows = box ? (box.children ?? []).flat(9).filter(isDrawing).filter(c => !String(c.props?.key ?? '').startsWith('planrow:tab-keys-')).map(drawingText) : (await pane.findAll({ type: 'Text' })).map(x => x.text)
    const title = (await pane.findAll({ type: 'Text' })).find(x => x.props.bold === true)?.text
    await pane.unmount()
    return { box, rows, title }
  }
  let h = await header()
  expect(h.box?.props.borderStyle).toBe('round')
  expect(h.title).toBe('Export the report as CSV')
  expect(h.rows).toContain('MEDIUM · 4 steps')
  // At 50 columns the items wrap between items, never inside one.
  const items = h.rows.slice(h.rows.indexOf('MEDIUM · 4 steps') + 1).join(' ')
  expect(items).toBe('4 of 5 requirements covered · 1 open question · checks change')
  expect(h.rows.every(r => cellWidth(r) <= 46)).toBe(true)
  h = await header(120)
  expect(h.rows).toContain('4 of 5 requirements covered · 1 open question · checks change')

  // Two Decide lines; then neither a Decide line nor a Checks changes entry.
  files['.tasks/export-csv/plan.md'] = PLAN_TAB.replace('- **Decide:** Ship', '- **Decide:** Keep the old route?\n- **Decide:** Ship')
  await rereadTask($)
  expect((await header(120)).rows).toContain('4 of 5 requirements covered · 2 open questions · checks change')
  files['.tasks/export-csv/plan.md'] = PLAN_TAB.replace(/- \*\*Decide:\*\*.*/, '- **Decide:** none').replace('- `.github/workflows/ci.yml`: runs the new test file.', '- None')
  await rereadTask($)
  h = await header(120)
  expect(h.rows).toContain('4 of 5 requirements covered')
  expect(h.rows.some(r => /open question|checks change/.test(r))).toBe(false)

  // A lettered rd.md item is part of its number, as bin/quorum-validate counts: `2b.` adds no requirement, and a
  // step naming `2b` covers 2.
  const RD_LETTERED = '# Lettered\n\n## Requirements\n1. **One.** a\n2. **Two.** b\n2b. **Two b.** c\n'
  files['.tasks/export-csv/rd.md'] = RD_LETTERED
  files['.tasks/export-csv/plan.md'] = PLAN_TAB.replace('· requirements: 2\n', '· requirements: 2b\n').replace('· requirements: 3', '· requirements: 1').replace('· requirements: 4b', '· requirements: 1')
  await rereadTask($)
  expect((await header(120)).rows).toContain('2 of 2 requirements covered · 1 open question · checks change')

  // One requirement, covered by step 1; steps 2-4 name requirements this rd.md lacks, which count for nothing.
  files['.tasks/export-csv/rd.md'] = '# One\n\n## Requirements\n1. **One.** a\n'
  files['.tasks/export-csv/plan.md'] = PLAN_TAB
  await rereadTask($)
  expect((await header(120)).rows).toContain('1 of 1 requirement covered · 1 open question · checks change')

  // No plan steps: the one no-plan box.
  files['.tasks/export-csv/plan.md'] = NO_STEPS
  await rereadTask($)
  h = await header()
  expect(h.box).toBeUndefined()
  expect(h.rows[0]).toBe('No plan to show yet.')
  expect(h.rows.slice(1).join(' ')).toBe(PLAN_KEYS)
})

test('the Plan pane draws a wrapped Approach whole, its continuation line included', async ($, on) => {
  // plan.md's Approach goes on to an indented second line; the pane reads it whole, as plan.html does, where a
  // one-line read of the head stopped at the first line.
  const wrapped = PLAN_TAB.replace('the header and the docs.', 'the header and the docs.\n  The wrapped line ends approach-continuation-control.')
  expect(wrapped).not.toBe(PLAN_TAB)
  world(on, planRepo('PLANNING', wrapped))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(planPaneAt(120))
  const rows = (await pane.findAll({ type: 'Box' })).filter(b => b.key?.startsWith('planrow:plan:approach-')).map(drawingText)
  await pane.unmount()
  expect(rows.join(' ')).toBe('Four steps. The route comes first, then the writer, the header and the docs. The wrapped line ends approach-continuation-control.')
})

test('the Plan pane draws an Approach\'s sub-bullets each on its own row, and its paragraph after a blank line', async ($, on) => {
  const nested = PLAN_TAB.replace('the header and the docs.', 'the header and the docs.\n  - approach-sub-one\n  - approach-sub-two\n\n  approach-paragraph-two.')
  expect(nested).not.toBe(PLAN_TAB)
  world(on, planRepo('PLANNING', nested))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const pane = await $.ui.mount(planPaneAt(120))
  const rows = (await pane.findAll({ type: 'Box' })).filter(b => b.key?.startsWith('planrow:plan:approach-')).map(drawingText)
  await pane.unmount()
  expect(rows).toEqual(['Four steps. The route comes first, then the writer, the header and the docs.', '- approach-sub-one', '- approach-sub-two', 'approach-paragraph-two.'])
})

// The Plan pane at `columns`: each drawn row (a `planrow:` Box) as its text, and the pane itself (unmount it).
async function planDrawn($: Engine, columns = 50) {
  const pane = await $.ui.mount(planPaneAt(columns))
  const rows = (await pane.findAll({ type: 'Box' })).filter(b => b.key?.startsWith('planrow:')).map(drawingText)
  return { pane, rows }
}
// Press a Plan pane fold, by its sections key.
async function pressPlanFold($: Engine, key: string) {
  const pane = await $.ui.mount(planPaneAt())
  await pane.press({ key })
  await pane.unmount()
}

test('the Ticket box links only an https URL and draws the summary as plain text', async ($, on) => {
  const files = planRepo()
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let { pane, rows } = await planDrawn($)
  expect((await pane.find({ key: 'plan:ticket' }))?.props.borderStyle).toBe('round')
  expect(rows).toContain('Ticket')
  expect(rows).toContain('octo/app#12 · open · priority P2')
  expect(rows).toContain('snapshot 2026-12-02')
  expect(rows.slice(rows.indexOf('snapshot 2026-12-02') + 1, rows.indexOf('snapshot 2026-12-02') + 3)).toEqual(['line one', 'line two'])
  expect((await pane.findAll({ type: 'Link' })).map(l => [l.props.href, l.props.label])).toEqual([['https://github.com/octo/app/issues/12', 'https://github.com/octo/app/issues/12']])
  // Beside the Link, in its row, a copy button: a Link is not a focus stop, so the button is the keyboard's way to the URL.
  const urlRow = await pane.find({ key: 'planrow:ticket:url' })
  expect(urlRow?.children.filter(isDrawing).map(c => c.props?.key)).toContain('ticket-copy')
  expect((await pane.find({ type: 'Button', key: 'ticket-copy' }))?.props.label).toBe('copy ticket link')
  await pane.press({ key: 'ticket-copy' })
  await settle()
  expect(seen.copied).toEqual(['https://github.com/octo/app/issues/12'])
  expect(await pane.findAll({ type: 'Markdown' })).toEqual([])
  // The criteria sit behind a folded row, labelled with its drawn text and its state.
  const fold = await pane.find({ type: 'Button', key: 'export-csv:plan:ticket' })
  expect(fold?.props.label).toBe('3 acceptance criteria, folded')
  expect(rows).toContain('▸ 3 acceptance criteria')
  expect(rows.some(r => r.startsWith('AC1'))).toBe(false)
  await pane.unmount()
  await pressPlanFold($, 'export-csv:plan:ticket')
  ;({ pane, rows } = await planDrawn($))
  expect((await pane.find({ type: 'Button', key: 'export-csv:plan:ticket' }))?.props.label).toBe('3 acceptance criteria, open')
  expect(rows).toContain('AC1 The report downloads as a CSV file.')
  expect(rows).toContain('AC3 The header row names every column.')
  await pane.unmount()

  // A refused copy, denied or thrown, is tried once and leaves the Plan pane drawing its Ticket box.
  for (const fails of ['deny', 'throw'] as const) {
    seen.copyFails = fails
    const tried = seen.copied.length
    ;({ pane } = await planDrawn($))
    await pane.press({ key: 'ticket-copy' })
    await settle()
    await settle()
    await pane.unmount()
    expect(seen.copied.length).toBe(tried + 1)
    ;({ pane, rows } = await planDrawn($))
    expect(await pane.find({ key: 'planrow:ticket:url' })).toBeDefined()
    expect(rows).toContain('Ticket')
    await pane.unmount()
  }
  seen.copyFails = ''

  // A javascript: URL is text, never a Link, and a title's ESC, BEL and C1 bytes are never drawn.
  files['.tasks/export-csv/ticket.md'] = TICKET_MD.replace('https://github.com/octo/app/issues/12', 'javascript:alert(1)')
    .replace('- **Title:** Export the report as CSV', '- **Title:** \u001b[31mA hostile\u0007 title\u009b')
  await rereadTask($)
  ;({ pane, rows } = await planDrawn($))
  expect(rows).toContain('no https link')
  expect(await pane.findAll({ type: 'Link' })).toEqual([])
  expect((await pane.findAll({ type: 'Button' })).some(b => b.props.label === 'copy ticket link')).toBe(false)
  expect(rows).toContain('[31mA hostile title')
  expect(rows.some(r => /[\u0000-\u001f\u007f-\u009f]/.test(r))).toBe(false)
  await pane.unmount()

  // Without ticket.md there is no Ticket box.
  delete files['.tasks/export-csv/ticket.md']
  await rereadTask($)
  ;({ pane, rows } = await planDrawn($))
  expect(await pane.find({ key: 'plan:ticket' })).toBeUndefined()
  await pane.unmount()
})

test('the Plan header links plan.html with a copy button while the page exists', async ($, on) => {
  const written = planTabWrites(on)
  const HTML = '.tasks/export-csv/plan.html'
  const files: Record<string, string> = { ...planRepo(), [HTML]: '<!doctype html>\n' }
  // The task root holds a space, so the href shows its percent-encoding (%20) while the copy is the path as it is.
  const seen = world(on, files, '/my repo')
  await $.session.start({ cwd: '/my repo', surface: 'terminal', isInteractive: true })
  expect(written.last()?.shape).toBe('plantab-5')
  expect(written.last()?.value?.view?.html).toBe('/my repo/.tasks/export-csv/plan.html')
  const fileLinks = async (pane: Awaited<ReturnType<typeof planDrawn>>['pane']) => (await pane.findAll({ type: 'Link' }))
    .filter(l => String(l.props.href).startsWith('file:')).map(l => [l.props.href, l.props.label])
  let { pane } = await planDrawn($)
  // The row is the Header box's last before the keys line, after its items: a Link labelled plan.html and, beside it,
  // the copy button.
  const header = await pane.find({ key: 'plan:header' })
  const last = (header?.children ?? []).flat(9).filter(isDrawing).filter(c => !String(c.props?.key ?? '').startsWith('planrow:tab-keys-')).pop()
  expect(last?.props?.key).toBe('planrow:header:html')
  expect(await fileLinks(pane)).toEqual([['file:///my%20repo/.tasks/export-csv/plan.html', 'plan.html']])
  const row = await pane.find({ key: 'planrow:header:html' })
  expect(row?.children.filter(isDrawing).map(c => c.props?.key)).toContain('plan-html-copy')
  const copy = await pane.find({ type: 'Button', key: 'plan-html-copy' })
  expect(copy?.props.label).toBe('copy plan.html path')
  await pane.press({ key: 'plan-html-copy' })
  await settle()
  expect(seen.copied).toEqual(['/my repo/.tasks/export-csv/plan.html'])
  await pane.unmount()

  // A refused copy, denied or thrown, is tried once and leaves the row drawn.
  for (const fails of ['deny', 'throw'] as const) {
    seen.copyFails = fails
    const tried = seen.copied.length
    ;({ pane } = await planDrawn($))
    await pane.press({ key: 'plan-html-copy' })
    await settle()
    await settle()
    await pane.unmount()
    expect(seen.copied.length).toBe(tried + 1)
    ;({ pane } = await planDrawn($))
    expect(await pane.find({ key: 'planrow:header:html' })).toBeDefined()
    await pane.unmount()
  }
  seen.copyFails = ''

  // The row, its gap and the button's text counted, and every other row fit inside the box at 50 and 90 columns.
  for (const columns of [50, 90]) {
    const w = await planWalk($, columns)
    const html = w.rows.find(r => r.key === 'planrow:header:html')
    // planWalk counts the button's text, then the Link's label.
    expect(html?.text).toBe('copyplan.html')
    const over = w.rows.filter(r => r.margin + r.gaps + cellWidth(r.text) > columns - 4).map(r => `${r.key}: ${r.text}`)
    expect(over).toEqual([])
    await w.pane.unmount()
  }

  // The href is percent-encoded: backslashes read as /, a / before a drive letter, and # and ? escaped too.
  expect(pv.fileHref('C:\\a b\\p#?.html')).toBe('file:///C:/a%20b/p%23%3F.html')
  expect(pv.fileHref('/repo/.tasks/t/plan.html')).toBe('file:///repo/.tasks/t/plan.html')

  // Without the file, neither the Link nor the button is drawn.
  delete files[HTML]
  await rereadTask($)
  expect(written.last()?.value?.view?.html).toBeNull()
  ;({ pane } = await planDrawn($))
  expect(await fileLinks(pane)).toEqual([])
  expect(await pane.find({ key: 'planrow:header:html' })).toBeUndefined()
  expect(await pane.find({ type: 'Button', key: 'plan-html-copy' })).toBeUndefined()
  await pane.unmount()
})

test('a quorum-render-plan command refreshes the Plan tab\'s link', async ($, on) => {
  const files = planRepo()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let { pane } = await planDrawn($)
  expect(await pane.find({ key: 'planrow:header:html' })).toBeUndefined()
  await pane.unmount()
  // The render writes plan.html with no Write event; its command alone brings the link in.
  files['.tasks/export-csv/plan.html'] = '<!doctype html>\n'
  await $.tool.call({ tool: 'Bash', command: 'quorum-render-plan --task export-csv' })
  await settle()
  ;({ pane } = await planDrawn($))
  expect((await pane.findAll({ type: 'Link' })).map(l => l.props.href)).toContain('file:///repo/.tasks/export-csv/plan.html')
  expect((await pane.find({ type: 'Button', key: 'plan-html-copy' }))?.props.label).toBe('copy plan.html path')
  await pane.unmount()
})

test('the plan box lists waves and opens a step to its files findings and diff', async ($, on) => {
  const files = planRepo()
  // The review rounds' findings, on this task's plan.md.
  const here = (s: string) => s.replace(/(\/work\/app\/)?\.tasks\/report-csv\//g, '.tasks/export-csv/')
  files['.tasks/export-csv/plan-review/round-1/survivors.md'] = here(SURVIVORS_1)
  files['.tasks/export-csv/plan-review/round-2/survivors.md'] = here(SURVIVORS_2)
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let { pane, rows } = await planDrawn($, 90)
  expect((await pane.find({ key: 'plan:plan' }))?.props.borderStyle).toBe('round')
  expect(rows).toContain('The plan')
  expect(rows).toContain('Four steps. The route comes first, then the writer, the header and the docs.')
  // The waves, under the dim row that says what a wave is.
  const legend = rows.indexOf('steps in one wave share no files and wait on no step in it')
  expect(legend).toBeGreaterThan(-1)
  expect(rows.indexOf('wave 1: steps 1 and 3')).toBe(legend + 1)
  expect(rows.indexOf('wave 2: steps 2 and 4')).toBe(legend + 2)
  expect((await pane.find({ type: 'Text', text: 'steps in one wave share no files and wait on no step in it' }))?.props.dimColor).toBe(true)
  // A closed step shows only its title row.
  expect(rows).toContain('▸ 2. Use the writer')
  expect((await pane.find({ type: 'Button', key: 'export-csv:plan:step:2' }))?.props.label).toBe('2. Use the writer, folded')
  expect(rows.some(r => /Why|csv writer|round two finding/.test(r))).toBe(false)
  await pane.unmount()

  await pressPlanFold($, 'export-csv:plan:step:2')
  ;({ pane, rows } = await planDrawn($, 90))
  expect((await pane.find({ type: 'Button', key: 'export-csv:plan:step:2' }))?.props.label).toBe('2. Use the writer, open')
  for (const r of ['Why: the csv writer quotes commas.', 'Depends on: none', 'Commit: Quote fields with the csv writer', 'Kind: backend, tests']) expect(rows).toContain(r)
  for (const r of ['M app/report.py', 'A tests/test_report.py', 'D −12 app/legacy.py', '? docs/unlisted.md', 'Reqs 2']) expect(rows).toContain(r)
  // The Diff keeps its - and +, red and green, a tab drawn as four spaces; any other line starts with a space.
  expect(rows).toContain(' def export(rows):')
  expect(await pane.find({ type: 'Text', text: '-    return join(rows)' })).toMatchObject({ props: { color: 'error' } })
  expect(await pane.find({ type: 'Text', text: '+    if ok:' })).toMatchObject({ props: { color: 'success' } })
  // The current round's finding on its span, not an earlier round's.
  expect(rows).toContain('IMPORTANT A3: round two finding')
  expect(rows.some(r => r.includes('round one finding'))).toBe(false)
  // Other steps stay closed.
  expect(rows).not.toContain('Commit: Add the CSV route')
  await pane.unmount()
})

test('the Criteria table maps criteria to requirements and steps with or without a ticket', async ($, on) => {
  const files = planRepo()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // The Criteria box's own rows.
  const criteria = async () => {
    const { pane } = await planDrawn($, 90)
    const box = await pane.find({ key: 'plan:criteria' })
    const rows = (box?.children ?? []).flat(9).filter(isDrawing).map(drawingText)
    await pane.unmount()
    return { box, rows }
  }
  let c = await criteria()
  expect(c.box?.props.borderStyle).toBe('round')
  expect(c.rows).toContain('Criteria')
  expect(c.rows).toContain('▸ ✓ AC1  req 2, 4b · steps 2, 4')
  expect(c.rows).toContain('− AC2 left out: not in this release')
  expect(c.rows).toContain('▸ ✓ AC3  req 3 · step 3')
  expect(c.rows).toContain('! req 5 · no step names it · Docs')
  expect(c.rows.some(r => r.includes('The report downloads'))).toBe(false)
  await pressPlanFold($, 'export-csv:plan:crit:AC1')
  c = await criteria()
  expect(c.rows).toContain('The report downloads as a CSV file.')
  expect(c.rows).toContain('req 2 · step 2')
  expect(c.rows).toContain('req 4b · step 4 · wait on step 3')

  // Without a ticket, and with a ticket but no Ticket criteria, and with only `- none: …`: a row per requirement,
  // `!` on an unnamed one's own row, its text in exactly that row.
  const perRequirement = ['req 1 · step 1 · A CSV route', 'req 2 · step 2 · Quoting', 'req 3 · step 3 · Header row', 'req 4 · step 4 · Encoding', '! req 5 · no step names it · Docs']
  const noTicket = async () => {
    c = await criteria()
    expect(c.rows).toEqual(['Criteria', ...perRequirement])
    expect(c.rows.filter(r => r.includes('Docs'))).toEqual(['! req 5 · no step names it · Docs'])
  }
  delete files['.tasks/export-csv/ticket.md']
  await rereadTask($)
  await noTicket()
  files['.tasks/export-csv/ticket.md'] = TICKET_MD
  files['.tasks/export-csv/rd.md'] = RD_TICKET.replace(/## Ticket criteria[\s\S]*?(?=## Non-goals)/, '')
  await rereadTask($)
  await noTicket()
  files['.tasks/export-csv/rd.md'] = RD_NONE
  await rereadTask($)
  await noTicket()

  // A left-out reason holding ESC and BEL is drawn without them.
  files['.tasks/export-csv/rd.md'] = RD_TICKET.replace('left out: not in this release', 'left out: not \u001b[1min\u0007 this release')
  await rereadTask($)
  c = await criteria()
  expect(c.rows).toContain('− AC2 left out: not [1min this release')
})

// The Plan pane at `columns` and `placement`, walked once down its outermost element: each `planrow:` Box with its
// total left margin (its own and every ancestor's `marginLeft`), its `gaps` (a numeric `gap` times one less than its
// drawn children) and its drawn text (a Link's label included), each
// string leaf with whether a `planrow:` element is among its ancestors, the top-level boxes, and the drawn Texts.
type PlanRow = { key: string; margin: number; gaps: number; text: string }
async function planWalk($: Engine, columns = 50, placement: 'dock' | 'inline' = 'dock') {
  const pane = await $.ui.mount(planPaneAt(columns, placement))
  const root: unknown = await pane.drawn()
  const rows: PlanRow[] = []
  const leaves: { text: string; inRow: boolean }[] = []
  const labelsOf = (c: unknown): string[] => (isDrawing(c)
    ? [...((c as { type?: string }).type === 'Link' && typeof c.props?.label === 'string' ? [c.props.label] : []), ...(c.children ?? []).flatMap(labelsOf)]
    : [])
  const go = (c: unknown, margin: number, inRow: boolean) => {
    if (typeof c === 'string') {
      leaves.push({ text: c, inRow })
      return
    }
    if (!isDrawing(c)) return
    const key = typeof c.props?.key === 'string' ? c.props.key : ''
    const left = margin + (typeof c.props?.marginLeft === 'number' ? c.props.marginLeft : 0)
    const isRow = key.startsWith('planrow:')
    const gaps = typeof c.props?.gap === 'number' ? c.props.gap * Math.max(0, (c.children ?? []).length - 1) : 0
    if (isRow) rows.push({ key, margin: left, gaps, text: drawingText(c) + labelsOf(c).join('') })
    for (const k of c.children ?? []) go(k, left, inRow || isRow)
  }
  go(root, 0, false)
  const top = isDrawing(root) && root.props?.borderStyle === undefined ? (root.children ?? []).filter(isDrawing) : [root].filter(isDrawing)
  const boxes = top.map(b => ({ key: typeof b.props?.key === 'string' ? b.props.key : '', border: b.props?.borderStyle, first: (b.children ?? []).filter(isDrawing).map(drawingText)[0] ?? '', bold: firstBold(b) }))
  const texts = await pane.findAll({ type: 'Text' })
  return { pane, rows, leaves, boxes, texts }
}
// Whether a box's first row draws its text bold.
const firstBold = (b: Drawing): boolean => {
  const row = (b.children ?? []).filter(isDrawing)[0]
  const text = (row?.children ?? []).filter(isDrawing)[0]
  return text?.props?.bold === true
}
// The drawn rows whose `planrow:` keys match `keys`, in drawn order.
const boxRows = (w: { rows: PlanRow[] }, keys: RegExp) => w.rows.filter(r => keys.test(r.key)).map(r => r.text)
// Press every folded Plan pane fold until none is left folded.
async function openEveryPlanFold($: Engine) {
  for (let pass = 0; pass < 20; pass++) {
    const pane = await $.ui.mount(planPaneAt())
    const folded = (await pane.findAll({ type: 'Button' })).find(b => typeof b.props.label === 'string' && /, folded(, has a note)?$/.test(b.props.label))
    if (folded?.key) await pane.press({ key: folded.key })
    await pane.unmount()
    if (!folded) return
  }
  throw new Error('folds never all opened')
}
const PLAN_TITLES = ['Export the report as CSV', 'Ticket', 'The plan', 'Criteria', 'Decide', 'Top risks', 'More', 'Notes']

test('the Plan pane draws its boxes in the page order, the Notes box last', async ($, on) => {
  const files = planRepo()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let w = await planWalk($, 90)
  expect(w.boxes.map(b => b.first)).toEqual(PLAN_TITLES)
  expect(w.boxes.map(b => b.key)).toEqual(['plan:header', 'plan:ticket', 'plan:plan', 'plan:criteria', 'plan:decide', 'plan:risks', 'plan:more', 'plan:notes'])
  expect(w.boxes.every(b => b.border === 'round' && b.bold)).toBe(true)
  await w.pane.unmount()

  // Without ticket.md there is no Ticket box; with Decide `none` and no risks, no Decide or Top risks box.
  delete files['.tasks/export-csv/ticket.md']
  files['.tasks/export-csv/plan.md'] = PLAN_TAB.replace(/- \*\*Decide:\*\*.*/, '- **Decide:** none').replace(/## Risks and open questions\n(- .*\n)+/, '## Risks and open questions\n- none\n')
  await rereadTask($)
  w = await planWalk($, 90)
  expect(w.boxes.map(b => b.first)).toEqual(['Export the report as CSV', 'The plan', 'Criteria', 'More', 'Notes'])
  expect(w.boxes.every(b => b.border === 'round' && b.bold)).toBe(true)
  await w.pane.unmount()
})

// ---- Notes in the Plan pane: a box under each open step and one for the whole plan, saved to plan-notes.md

const NOTES_MD = '.tasks/export-csv/plan-notes.md'
const NOTES_PATH = `/repo/${NOTES_MD}`
const NOTE_PLACEHOLDER = 'sent to the planner with Revise · saved in .tasks/export-csv/plan-notes.md'
// A box's error row for the world's refused write: the engine puts its own prefix (`quorum: $.fs.write: `) before the
// refusal's message.
const DENIED = (what: string) => new RegExp(`^${what} not saved: (.+: )?EACCES: permission denied$`)
// Type `text` into the Plan pane's Input `key` (Enter by default), let the save settle, and unmount.
async function typeNote($: Engine, key: string, text: string, kind: 'submit' | 'change' = 'submit') {
  const pane = await $.ui.mount(planPaneAt())
  await pane.input({ key, text, kind })
  await settle()
  await pane.unmount()
}
// The Plan pane's Box `key` as drawn at `columns`: its children's types, keys, texts and values, and the pane (unmount
// it).
async function noteBox($: Engine, key: string, columns = 90) {
  const pane = await $.ui.mount(planPaneAt(columns))
  const box = await pane.find({ type: 'Box', key })
  const kids = (box?.children ?? []).filter(isDrawing) as (Drawing & { type?: string })[]
  return { pane, kids: kids.map(c => ({ type: c.type, key: c.props?.key, text: drawingText(c), value: c.props?.value })) }
}

test('cellWidth counts East Asian wide and fullwidth characters as two cells', () => {
  expect(cellWidth('中文')).toBe(4)
  expect(cellWidth('ＡＢ')).toBe(4)
  expect(cellWidth('ｱ')).toBe(1)
  expect(cellWidth('「かな」、カナ。한글　')).toBe(22)
  expect(cutEnd('中'.repeat(10), 7)).toBe('中中中…')
  // The test-local rule agrees.
  for (const s of ['中文', 'ＡＢ', 'ｱ', '「かな」、カナ。한글　', 'naïve😀😀😀']) expect(cols(s)).toBe(cellWidth(s))
  // Emoji stay one cell.
  expect(cutEnd('naïve😀😀😀', 7)).toBe('naïve😀…')
  expect(cutMiddle(`${'😀'.repeat(20)}.md`, 10)).toBe('😀😀😀…😀😀😀.md')
})

test('the Plan pane shows a note box under each open step and a Notes box only while PLANNING', async ($, on) => {
  const CJK = '中文標題'.repeat(10)
  const LONG = Array.from({ length: 80 }, (_, i) => `line ${String(i).padStart(2, '0')} ${'x'.repeat(42)}`).join('\n')
  expect(LONG.length).toBeGreaterThan(4000)
  const files = planRepo('PLANNING', PLAN_TAB.replace('**Name the columns**', `**${CJK}**`))
  files[NOTES_MD] = [
    '# Plan notes: export-csv',
    '',
    '## Step 1: Add the CSV route',
    '  raw \u001b[31mred\u0007 bell\u009b end',
    '',
    '## Step 2: Use the writer',
    '  Quote the header row too.',
    '  ## Step 9: fake',
    '',
    '## Step 4: Document the route',
    ...LONG.split('\n').map(l => `  ${l}`),
    '',
    '## Whole plan',
    '  Keep the route behind the flag.',
    '',
  ].join('\n')
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await openEveryPlanFold($)
  for (const columns of [50, 90]) {
    const w = await planWalk($, columns)
    const inputs = await w.pane.findAll({ type: 'Input' })
    expect(inputs.map(i => i.key)).toEqual(['note-step-1', 'note-step-2', 'note-step-3', 'note-step-4', 'note-whole'])
    expect(inputs.map(i => i.props.label)).toEqual(['Note on step 1', 'Note on step 2', 'Note on step 3', 'Note on step 4', 'Note on the whole plan'])
    for (const i of inputs) {
      expect(i.props.rows).toBe(3)
      expect(i.props.placeholder).toBe(NOTE_PLACEHOLDER)
    }
    const value = (key: string) => inputs.find(i => i.key === key)?.props.value
    // Each box holds its saved note: control bytes gone, a heading-like line as text, a long note whole.
    expect(value('note-step-1')).toBe('raw [31mred bell end')
    expect(value('note-step-2')).toBe('Quote the header row too.\n## Step 9: fake')
    expect(value('note-step-3')).toBe('')
    expect(value('note-step-4')).toBe(LONG)
    expect(value('note-whole')).toBe('Keep the route behind the flag.')
    // Each step's box ends its open detail, inside a `planrow:` Box indented as the detail is.
    for (const n of [1, 2, 3, 4]) {
      const at = w.rows.findIndex(r => r.key === `planrow:step:${n}:note`)
      expect(at).toBeGreaterThan(0)
      expect(w.rows[at]?.margin).toBe(2)
      expect(w.rows[at + 1]?.key).toBe(n === 4 ? 'planrow:crit:title' : `planrow:export-csv:plan:step:${n + 1}`)
    }
    // The Notes box comes after More: its bold title, the count, then the whole-plan box.
    expect(w.boxes.map(b => b.key).slice(-2)).toEqual(['plan:more', 'plan:notes'])
    expect(boxRows(w, /^planrow:notes:/)).toEqual(['Notes', '✎ 4 notes pending'])
    const notesBox = await w.pane.find({ type: 'Box', key: 'plan:notes' })
    const last = ((notesBox?.children ?? []).filter(isDrawing) as (Drawing & { type?: string })[]).pop()
    expect([last?.type, last?.props?.key]).toEqual(['Input', 'note-whole'])
    // A step with a note shows ✎ after its number and says so in its fold label.
    const labels = (await w.pane.findAll({ type: 'Button' })).map(b => String(b.props.label))
    expect(boxRows(w, /^planrow:export-csv:plan:step:2$/)).toEqual(['▾ 2. ✎ Use the writer'])
    expect(labels).toContain('2. Use the writer, open, has a note')
    expect(labels).toContain('4. Document the route, open, has a note')
    expect(labels.filter(l => l.startsWith('3. ')).map(l => l.endsWith(', open'))).toEqual([true])
    // No control byte reaches a drawn string, and every row fits, the CJK title cut by the cells it takes.
    expect(w.leaves.filter(l => /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/.test(l.text))).toEqual([])
    const over = w.rows.filter(r => r.margin + r.gaps + cols(r.text) > columns - 4).map(r => `${r.key} (${r.margin}+${r.gaps}+${cols(r.text)}): ${r.text}`)
    expect(over).toEqual([])
    if (columns === 50) expect(boxRows(w, /^planrow:export-csv:plan:step:3$/)[0]?.endsWith('…')).toBe(true)
    await w.pane.unmount()
  }

  // One note is counted in the singular, and with no notes file the box says so.
  files[NOTES_MD] = PLAN_NOTES.replace(/## Whole plan[\s\S]*/, '')
  await rereadTask($)
  let w = await planWalk($, 50)
  expect(boxRows(w, /^planrow:notes:/)).toEqual(['Notes', '✎ 1 note pending'])
  await w.pane.unmount()
  delete files[NOTES_MD]
  await rereadTask($)
  w = await planWalk($, 50)
  expect(boxRows(w, /^planrow:notes:/)).toEqual(['Notes', 'no notes yet'])
  await w.pane.unmount()

  // BUILDING: no note box, no Notes box and no ✎, whatever the notes file holds.
  files[NOTES_MD] = PLAN_NOTES
  files['.tasks/export-csv/state.md'] = state('BUILDING')
  await rereadTask($)
  for (const columns of [50, 90]) {
    w = await planWalk($, columns)
    expect(await w.pane.findAll({ type: 'Input' })).toEqual([])
    expect(w.boxes.map(b => b.key)).not.toContain('plan:notes')
    expect(w.rows.filter(r => r.text.includes('✎'))).toEqual([])
    expect((await w.pane.findAll({ type: 'Button' })).filter(b => String(b.props.label).includes('has a note'))).toEqual([])
    await w.pane.unmount()
  }
})

test('a note save reads the notes file first and writes only plan-notes.md', async ($, on) => {
  const files = planRepo()
  files[NOTES_MD] = PLAN_NOTES
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressPlanFold($, 'export-csv:plan:step:2')
  const notesLog = () => seen.fsLog.filter(l => l.endsWith('/plan-notes.md'))
  const saved = () => files[NOTES_PATH] ?? ''

  // (a) A submit reads the file, then writes it, at the task root.
  seen.fsLog = []
  await typeNote($, 'note-step-2', 'Quote every field.')
  expect(notesLog()).toEqual([`read ${NOTES_PATH}`, `write ${NOTES_PATH}`])
  expect(saved()).toBe('# Plan notes: export-csv\n\n## Step 2: Use the writer\n  Quote every field.\n\n## Whole plan\n  Keep the route behind the flag.\n')

  // (b) A section another writer added since the last refresh is kept.
  files[NOTES_PATH] = saved().replace('## Step 2', '## Step 1: Add the CSV route\n  From another session.\n\n## Step 2')
  seen.fsLog = []
  await typeNote($, 'note-whole', 'Ship it.')
  expect(notesLog()).toEqual([`read ${NOTES_PATH}`, `write ${NOTES_PATH}`])
  expect(saved()).toContain('## Step 1: Add the CSV route\n  From another session.\n')
  expect(saved()).toContain('## Whole plan\n  Ship it.\n')

  // (c) A missing file is found by fs.exists, not by the read's message, and the save starts the file.
  delete files[NOTES_PATH]
  seen.readFails[NOTES_PATH] = 'gone'
  seen.fsLog = []
  await typeNote($, 'note-step-2', 'Fresh.')
  expect(notesLog()).toEqual([`read ${NOTES_PATH}`, `exists ${NOTES_PATH}`, `write ${NOTES_PATH}`])
  expect(saved()).toBe('# Plan notes: export-csv\n\n## Step 2: Use the writer\n  Fresh.\n')
  delete seen.readFails[NOTES_PATH]

  // (d) A refused write: the row under step 2's box names it, and the box keeps the text; another box's save leaves
  // it; its own save clears it.
  seen.writeFails = 'EACCES: permission denied'
  await typeNote($, 'note-step-2', 'Typed text')
  let box = await noteBox($, 'planrow:step:2:note')
  expect(box.kids.map(k => k.type)).toEqual(['Input', 'Text'])
  expect(box.kids[0]?.value).toBe('Typed text')
  expect(box.kids[1]?.text).toMatch(DENIED('note on step 2'))
  expect(box.kids[1]?.type === 'Text' && (await box.pane.find({ type: 'Text', text: /^note on step 2 not saved/ }))?.props.color).toBe('error')
  expect(saved()).toBe('# Plan notes: export-csv\n\n## Step 2: Use the writer\n  Fresh.\n')
  await box.pane.unmount()
  // At 50 columns the row wraps to the box, one Text per line.
  box = await noteBox($, 'planrow:step:2:note', 50)
  expect(box.kids.map(k => k.type)).toEqual(['Input', 'Text', 'Text'])
  expect(box.kids.slice(1).map(k => k.text).join(' ')).toMatch(DENIED('note on step 2'))
  await box.pane.unmount()
  seen.writeFails = ''
  await typeNote($, 'note-whole', 'Whole ok.')
  expect(saved()).toContain('## Whole plan\n  Whole ok.\n')
  box = await noteBox($, 'planrow:step:2:note')
  expect(box.kids.map(k => k.type)).toEqual(['Input', 'Text'])
  expect(box.kids[1]?.text).toMatch(DENIED('note on step 2'))
  expect(await box.pane.find({ text: /note on the whole plan not saved/ })).toBeUndefined()
  await box.pane.unmount()
  await typeNote($, 'note-step-2', 'Typed text')
  box = await noteBox($, 'planrow:step:2:note')
  expect(box.kids.map(k => k.type)).toEqual(['Input'])
  expect(box.kids[0]?.value).toBe('Typed text')
  expect(saved()).toContain('## Step 2: Use the writer\n  Typed text\n')
  await box.pane.unmount()

  // (e) The whole-plan box's error follows its own Input, and no step's row shows.
  seen.writeFails = 'EACCES: permission denied'
  await typeNote($, 'note-whole', 'Again.')
  box = await noteBox($, 'plan:notes')
  const at = box.kids.findIndex(k => k.key === 'note-whole')
  expect(box.kids[at]?.value).toBe('Again.')
  expect(box.kids[at + 1]?.text).toMatch(DENIED('note on the whole plan'))
  expect(await box.pane.find({ text: /note on step/ })).toBeUndefined()
  await box.pane.unmount()
  seen.writeFails = ''

  // (f) A read refused for a reason other than a missing file writes nothing.
  seen.readFails[NOTES_PATH] = 'EIO: i/o error'
  const before = saved()
  seen.fsLog = []
  await typeNote($, 'note-step-2', 'Kept text')
  expect(notesLog().filter(l => l.startsWith('write'))).toEqual([])
  expect(saved()).toBe(before)
  box = await noteBox($, 'planrow:step:2:note')
  expect(box.kids.map(k => k.type)).toEqual(['Input', 'Text'])
  expect(box.kids[1]?.text).toMatch(/^note on step 2 not saved: (.+: )?EIO: i\/o error$/)
  expect(box.kids[0]?.value).toBe('Kept text')
  await box.pane.unmount()

  // (g) Every note box submits as `save note`, and nothing but plan-notes.md was written.
  const pane = await $.ui.mount(planPaneAt())
  const inputs = await pane.findAll({ type: 'Input' })
  expect(inputs.length).toBe(2)
  expect(inputs.every(i => i.props.submitLabel === 'save note')).toBe(true)
  await pane.unmount()
  expect(seen.writes.length).toBeGreaterThan(0)
  expect(seen.writes.filter(p => p !== NOTES_PATH)).toEqual([])
})

test('a half-typed note survives a redraw of the Plan pane', async ($, on) => {
  const written = planTabWrites(on)
  const files = planRepo()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressPlanFold($, 'export-csv:plan:step:2')
  const pane = await $.ui.mount(planPaneAt())
  await pane.input({ key: 'note-step-2', text: 'half a thou', kind: 'change' })
  const was = written.last()
  await rereadTask($)
  expect(written.last()).not.toBe(was)
  expect((await pane.find({ type: 'Input', key: 'note-step-2' }))?.props.value).toBe('half a thou')
  await pane.unmount()
  const again = await $.ui.mount(planPaneAt())
  expect((await again.find({ type: 'Input', key: 'note-step-2' }))?.props.value).toBe('half a thou')
  await again.unmount()
})

test('a refresh that read the notes file before a save keeps the saved note', async ($, on) => {
  // Armed, it holds a refresh at its write of the run, after it read plan-notes.md and before it writes the Plan tab.
  const hold = heldWrites(on, 'run')
  const files = planRepo()
  files[NOTES_MD] = PLAN_NOTES
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressPlanFold($, 'export-csv:plan:step:3')
  hold.isArmed = true
  const reread = rereadTask($)
  for (let i = 0; i < 50 && hold.release === null; i++) await settle()
  expect(hold.release).not.toBeNull()
  await typeNote($, 'note-step-3', 'Name every column.')
  expect(files[NOTES_PATH]).toContain('## Step 3: Name the columns\n  Name every column.\n')
  hold.release?.()
  await reread
  const pane = await $.ui.mount(planPaneAt())
  expect((await pane.find({ type: 'Input', key: 'note-step-3' }))?.props.value).toBe('Name every column.')
  await pane.unmount()
  const w = await planWalk($, 90)
  expect(boxRows(w, /^planrow:notes:/)).toEqual(['Notes', '✎ 3 notes pending'])
  await w.pane.unmount()
})

test('Decide risks and More show their sections and History lists rounds with finding IDs', async ($, on) => {
  const files = planRepo()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let w = await planWalk($, 90)
  expect(boxRows(w, /^planrow:decide:/)).toEqual(['Decide', 'Ship the route behind a flag? (recommended: yes, off by default)'])
  // The first three risks, each with the steps its trailing `(step N)`/`(steps N, M)` names, and no others.
  expect(boxRows(w, /^planrow:risks:/)).toEqual(['Top risks', 'A large report is slow.', 'step 1', 'The docs may drift from the tests', 'steps 2, 3', 'If step 12 ever lands, the route moves.'])
  expect(w.texts.find(x => x.text === 'steps 2, 3')?.props.dimColor).toBe(true)
  // More: a fold per section with content; the placeholder-only Accessibility and Lessons have none.
  expect(boxRows(w, /^planrow:(more:|export-csv:plan:(files|docs|accessibility|security|lessons|history))/)).toEqual(['More', '▸ Files (6)', '▸ Docs', '▸ Security', '▸ History'])
  await w.pane.unmount()

  for (const s of ['files', 'docs', 'security', 'history']) await pressPlanFold($, `export-csv:plan:${s}`)
  w = await planWalk($, 90)
  const more = boxRows(w, /^planrow:(more:|export-csv:plan:(files|docs|security|history))/)
  for (const r of ['M app/report.py', 'A tests/test_report.py', 'D −12 app/legacy.py', '? docs/unlisted.md', 'M README.md', 'A docs/export.md']) expect(more).toContain(r)
  expect(more.some(r => r.startsWith('· ') && r.includes('docs/export.md') && r.includes('the CSV route.'))).toBe(true)
  expect(more.some(r => r.startsWith('· ') && r.includes('written as CSV, never run.'))).toBe(true)
  const history = more.slice(more.indexOf('▾ History') + 1)
  expect(history).toEqual(['Changes in round 2', '· Step 2: the writer quotes every field (answers L1)', '· Tests: the empty report is covered', 'Round 1 findings: L1, T2', 'Round 2 findings: A3'])
  expect(w.texts.find(x => x.text === 'Changes in round 2')?.props.bold).toBe(true)
  await w.pane.unmount()
})

test('Plan pane folds keep their state across a refresh and a reopen', async ($, on) => {
  const files = { ...planRepo(), ...planTask('beta', 'PLANNING') }
  // Every write of the open folds, as the dashboard stores it, passed on to the engine.
  const sets: Record<string, boolean>[] = []
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', { plugin: 'quorum', key: 'sections' }, async (_: unknown, e: { value: { value?: Record<string, boolean> } }, next: (e: unknown) => Promise<unknown>) => {
    sets.push(e.value.value ?? {})
    return next(e)
  })
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressPlan($)
  await pressPlanFold($, 'export-csv:plan:step:2')
  await pressPlanFold($, 'export-csv:plan:history')
  const labels = async () => {
    const pane = await $.ui.mount(planPaneAt())
    const out = (await pane.findAll({ type: 'Button' })).map(b => b.props.label)
    await pane.unmount()
    return out
  }
  const OPEN = ['2. Use the writer, open', 'History, open']
  for (const l of OPEN) expect(await labels()).toContain(l)
  // A refresh, then the pane closed and opened again.
  await rereadTask($)
  seen.up = seen.up.filter(id => id !== PLAN_ID)
  await pressPlan($)
  for (const l of OPEN) expect(await labels()).toContain(l)

  // Another task's folds are its own.
  files['.git/HEAD'] = 'ref: refs/heads/feat/beta\n'
  await rereadTask($)
  let now = await labels()
  expect(now).toContain('2. Use the writer, folded')
  expect(now).toContain('History, folded')
  files['.git/HEAD'] = 'ref: refs/heads/feat/export-csv\n'
  await rereadTask($)
  for (const l of OPEN) expect(await labels()).toContain(l)

  // The Plan pane's More → Files leaves the dashboard's own Files fold (`<slug>:files`) as it was.
  expect(sets[sets.length - 1]).toEqual({ 'export-csv:plan:step:2': true, 'export-csv:plan:history': true })
  await pressPlanFold($, 'export-csv:plan:files')
  now = await labels()
  expect(now).toContain('Files (6), open')
  expect(sets[sets.length - 1]).toEqual({ 'export-csv:plan:step:2': true, 'export-csv:plan:history': true, 'export-csv:plan:files': true })
  expect(Object.keys(sets[sets.length - 1] ?? {}).filter(k => !k.includes(':plan:'))).toEqual([])
})

test('every Plan pane row fits inside the box at 50 and 90 columns docked and inline', async ($, on) => {
  const LONG_TITLE = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ').slice(0, 300)
  const LONG_PATH = `app/${'deep/'.repeat(28)}report.py`.slice(0, 150)
  const plan = PLAN_TAB.replace('**Add the CSV route** — `app/report.py`', `**${LONG_TITLE}** — \`${LONG_PATH}\``)
    .replace('     +\tif ok:', `     +\tif ok:\n     +${'x'.repeat(199)}`)
  const LONG_URL = 'https://github.com/octo/app/issues/' + '1'.repeat(85)
  const files = planRepo('PLANNING', plan)
  files['.tasks/export-csv/ticket.md'] = TICKET_MD.replace('> line two', `> ${Array.from({ length: 150 }, (_, i) => `sum${i}`).join(' ').slice(0, 900)}`)
    .replace('https://github.com/octo/app/issues/12', LONG_URL)
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(cellWidth(LONG_TITLE)).toBe(300)
  expect(LONG_PATH).toHaveLength(150)
  expect(LONG_URL).toHaveLength(120)
  await openEveryPlanFold($)
  for (const columns of [50, 90]) {
    for (const placement of ['dock', 'inline'] as const) {
      const w = await planWalk($, columns, placement)
      // Every box is there and every fold is open.
      expect(w.boxes.map(b => b.first)).toEqual(PLAN_TITLES)
      expect((await w.pane.findAll({ type: 'Button' })).filter(b => b.key?.includes(':plan:')).every(b => String(b.props.label).endsWith(', open'))).toBe(true)
      // The long inputs are drawn.
      expect(w.rows.some(r => r.text.includes('word0'))).toBe(true)
      expect(w.rows.some(r => r.text.includes('sum0'))).toBe(true)
      expect(w.rows.some(r => r.text.startsWith('+xxx'))).toBe(true)
      expect(w.rows.some(r => r.text.includes('app/deep/'))).toBe(true)
      // The long URL's row holds its copy button, and its Link's label is cut while its target stays whole.
      const url = w.rows.find(r => r.key === 'planrow:ticket:url')
      expect(url?.text).toContain('copy')
      expect((url?.margin ?? 0) + (url?.gaps ?? 0) + cellWidth(url?.text ?? '')).toBeLessThanOrEqual(columns - 4)
      const links = await w.pane.findAll({ type: 'Link' })
      expect(links.map(l => l.props.href)).toEqual([LONG_URL])
      expect(String(links[0]?.props.label).endsWith('…')).toBe(true)
      expect(String(links[0]?.props.label).length).toBeLessThan(LONG_URL.length)
      if (columns === 50 && placement === 'dock') {
        await w.pane.press({ key: 'ticket-copy' })
        await settle()
        expect(seen.copied).toEqual([LONG_URL])
      }
      // Each whole row, its indent and gaps counted, fits; and no string is drawn outside a `planrow:` Box.
      const over = w.rows.filter(r => r.margin + r.gaps + cellWidth(r.text) > columns - 4).map(r => `${r.key} (${r.margin}+${r.gaps}+${cellWidth(r.text)}): ${r.text}`)
      expect(over).toEqual([])
      expect(w.rows.some(r => r.margin > 0)).toBe(true)
      expect(w.leaves.filter(l => !l.inRow)).toEqual([])
      expect(w.leaves.length).toBeGreaterThan(50)
      await w.pane.unmount()
    }
  }
})

test('the Plan pane shows a no-plan box and survives missing and hostile inputs', async ($, on) => {
  const files: Record<string, string> = {}
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // No task on show, then a plan.md with no steps: one box, its texts the no-plan line and the keys line.
  const noPlan = async () => {
    const w = await planWalk($)
    expect(w.boxes.map(b => b.border)).toEqual(['round'])
    expect((await w.pane.findAll({ type: 'Box' })).filter(b => b.props.borderStyle !== undefined)).toHaveLength(1)
    expect(w.texts[0]?.text).toBe('No plan to show yet.')
    expect(w.texts.slice(1).map(x => x.text).join(' ')).toBe(PLAN_KEYS)
    await w.pane.unmount()
  }
  await noPlan()
  Object.assign(files, planRepo('PLANNING', NO_STEPS))
  await rereadTask($)
  await noPlan()

  // Each missing input drops only what reads from it.
  const titles = async () => {
    const w = await planWalk($, 90)
    const out = { titles: w.boxes.map(b => b.first), rows: w.rows.map(r => r.text), leaves: w.leaves.map(l => l.text), links: await w.pane.findAll({ type: 'Link' }), labels: (await w.pane.findAll({ type: 'Button' })).map(b => String(b.props.label)) }
    await w.pane.unmount()
    return out
  }
  Object.assign(files, planRepo())
  await rereadTask($)
  await pressPlanFold($, 'export-csv:plan:step:2')
  await pressPlanFold($, 'export-csv:plan:history')
  let t = await titles()
  expect(t.titles).toEqual(PLAN_TITLES)
  expect(t.rows).toContain('M app/report.py')
  expect(t.rows).toContain('Round 1 findings: L1, T2')
  delete files['.tasks/export-csv/rd.md']
  await rereadTask($)
  t = await titles()
  expect(t.titles).toEqual(PLAN_TITLES.filter(x => x !== 'Criteria'))
  expect(t.rows.some(r => r.includes('requirements covered'))).toBe(false)
  files['.tasks/export-csv/rd.md'] = RD_TICKET
  delete files['.tasks/export-csv/ticket.md']
  await rereadTask($)
  t = await titles()
  expect(t.titles).toEqual(PLAN_TITLES.filter(x => x !== 'Ticket'))
  files['.tasks/export-csv/ticket.md'] = TICKET_MD
  delete files['.tasks/export-csv/files.tsv']
  await rereadTask($)
  t = await titles()
  expect(t.titles).toEqual(PLAN_TITLES)
  expect(t.rows).toContain('app/report.py')
  expect(t.rows).not.toContain('M app/report.py')
  files['.tasks/export-csv/files.tsv'] = FILES_TSV
  delete files['.tasks/export-csv/plan-review/round-1/survivors.md']
  await rereadTask($)
  t = await titles()
  expect(t.titles).toEqual(PLAN_TITLES)
  expect(t.rows.some(r => r.startsWith('Round 1 findings'))).toBe(false)
  expect(t.rows).toContain('Round 2 findings: A3')
  files['.tasks/export-csv/plan-review/round-1/survivors.md'] = SURVIVORS_1

  // An empty rd.md at PLANNING: the pane still draws, the Header without a requirement count.
  files['.tasks/export-csv/rd.md'] = ''
  await rereadTask($)
  t = await titles()
  expect(t.titles[0]).toBe('Export the report as CSV')
  expect(t.rows).toContain('MEDIUM · 4 steps')
  expect(t.rows.some(r => r.includes('requirements covered'))).toBe(false)
  files['.tasks/export-csv/rd.md'] = RD_TICKET

  // javascript:, http: and file: ticket URLs are text.
  for (const url of ['javascript:alert(1)', 'http://x', 'file:///etc/passwd']) {
    files['.tasks/export-csv/ticket.md'] = TICKET_MD.replace('https://github.com/octo/app/issues/12', url)
    await rereadTask($)
    t = await titles()
    expect(t.links).toEqual([])
    expect(t.rows).toContain('no https link')
  }

  // ESC, BEL and C1 bytes in a ticket title, summary, criterion and left-out reason, a plan title and a step title
  // never reach a drawn string or a label.
  const HOSTILE = /[\u0000-\u001f\u007f-\u009f]/
  files['.tasks/export-csv/ticket.md'] = TICKET_MD.replace('- **Title:** Export the report as CSV', '- **Title:** \u001b[31mA hostile\u0007 title\u009b')
    .replace('> line one', '> \u001b[2Jsummary\u0007 one\u0085').replace('- AC1: The report', '- AC1: \u001b]0;x\u0007The\u009b report')
  files['.tasks/export-csv/rd.md'] = RD_TICKET.replace('left out: not in this release', 'left out: not \u001b[1min\u0007 this\u0090 release')
  files['.tasks/export-csv/plan.md'] = PLAN_TAB.replace('# Plan: Export the report as CSV', '# Plan: \u001b[31mExport\u0007 the report\u009b')
    .replace('**Use the writer**', '**\u001b[31mUse\u0007 the writer\u009b**')
  await rereadTask($)
  await pressPlanFold($, 'export-csv:plan:ticket')
  t = await titles()
  expect(t.titles[0]).toBe('[31mExport the report')
  expect(t.rows).toContain('▾ 2. [31mUse the writer')
  expect(t.labels).toContain('2. [31mUse the writer, open')
  expect(t.rows).toContain('[31mA hostile title')
  expect(t.rows).toContain('[2Jsummary one')
  expect(t.rows.some(r => r.startsWith('AC1') && r.includes('The report'))).toBe(true)
  expect(t.rows).toContain('− AC2 left out: not [1min this release')
  expect(t.leaves.filter(l => HOSTILE.test(l))).toEqual([])
  expect(t.labels.filter(l => HOSTILE.test(l))).toEqual([])
})

test('every Plan pane fold has a label naming its row and state and marks carry meaning without colour', async ($, on) => {
  const files = planRepo()
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const buttons = async () => {
    const pane = await $.ui.mount(planPaneAt(90))
    const out = await pane.findAll({ type: 'Button' })
    await pane.unmount()
    return out
  }
  let all = await buttons()
  expect(all.length).toBeGreaterThan(5)
  expect(all.every(b => typeof b.props.label === 'string' && b.props.label !== '')).toBe(true)
  expect(all.find(b => b.key === 'export-csv:plan:step:2')?.props.label).toBe('2. Use the writer, folded')
  expect(all.find(b => b.key === 'export-csv:plan:files')?.props.label).toBe('Files (6), folded')
  // In the closed pane every Criteria row is one of criteriaRows' rows: a mark, or a requirement it names.
  let w = await planWalk($, 90)
  const firsts = w.rows.filter(r => /^planrow:(export-csv:plan:crit:|crit:(?!title).*-0$)/.test(r.key)).map(r => r.text.replace(/^[▸▾] /, ''))
  expect(firsts.length).toBeGreaterThan(3)
  for (const r of firsts) expect(/^([✓−!] |req \d)/.test(r)).toBe(true)
  await w.pane.unmount()

  await pressPlanFold($, 'export-csv:plan:step:2')
  all = await buttons()
  expect(all.find(b => b.key === 'export-csv:plan:step:2')?.props.label).toBe('2. Use the writer, open')
  expect(all.filter(b => b.key?.includes(':plan:')).every(b => typeof b.props.label === 'string' && /, (open|folded)$/.test(b.props.label))).toBe(true)
  // The Ticket box's copy button says what it copies.
  expect(all.find(b => b.key === 'ticket-copy')?.props.label).toBe('copy ticket link')
  // Every Diff row starts with -, + or a space, so the prefix carries the change without its colour.
  w = await planWalk($, 90)
  const diff = w.rows.filter(r => /^planrow:step:2:diff-\d+$/.test(r.key)).map(r => r.text)
  expect(diff.length).toBe(3)
  for (const r of diff) expect(/^[-+ ]/.test(r)).toBe(true)
  await w.pane.unmount()

  // The Plan card's button is labelled Plan.
  const dash = await $.ui.mount(ON_TERMINAL)
  expect((await dash.find({ type: 'Button', key: 'plan-open' }))?.props.label).toBe('Plan')
  await dash.unmount()
})

// ---- The approval frame: a summary of the plan drawn above the plan skill's approval question

// The plan skill's approval call (requirement 1), as the dialog draws it.
const APPROVAL_QUESTIONS = [{
  question: 'Approve the plan for export-csv?',
  header: 'Approve plan',
  multiSelect: false,
  options: [
    { label: 'Approve', description: 'Then confirms any check file it unlocks' },
    { label: 'Revise', description: 'Sends your Plan tab notes to the planner, or asks what to change' },
    { label: 'Change the spec', description: 'Sets the plan aside and halts the task for /quorum:spec-and-eval --redesign' },
  ],
}]
type DialogSurface = 'terminal' | 'desktop'
// The AskUserQuestion dialog, the approval call unless `o` gives it another source (null for none) or other questions.
// The kit's mount needs a `plugin` (whose keys its acts press); the hook's `e` for this component carries none.
const approvalAt = (surface: DialogSurface, o: { source?: string | null; questions?: unknown[] } = {}) => ({
  plugin: 'quorum',
  component: 'AskUserQuestion',
  requestId: 'toolu_approve',
  surface,
  props: { tool: 'AskUserQuestion', questions: o.questions ?? APPROVAL_QUESTIONS, ...(o.source === null ? {} : { metadataSource: o.source ?? 'quorum-plan-approval' }) },
}) as unknown as Parameters<Engine['ui']['mount']>[0]
type Tree = { type?: string; props?: Record<string, unknown>; children?: unknown[] }
// Every element of a tree, its root first.
const elementsOf = (n: unknown): Tree[] => (isDrawing(n) ? [n as Tree, ...((n as Tree).children ?? []).flatMap(elementsOf)] : [])
// The 40-column lines a row wraps to, as the terminal wraps it: greedily by word, each word's width counted by `cols`,
// the spaces between two words on one line counted as written (a row's leading spaces with its first word), a break
// dropping the spaces it falls on, and a word wider than 40 split.
function lines40(row: string): number {
  const parts = row.split(/( +)/)
  let lines = 1
  let cur = 0
  let gap = 0
  for (const [i, part] of parts.entries()) {
    if (i % 2 === 1) {
      gap = part.length
      continue
    }
    if (part === '') {
      if (i === 0) cur = 0
      continue
    }
    const w = cols(part)
    if (cur + gap + w <= 40) cur += gap + w
    else if (w <= 40) {
      lines++
      cur = w
    } else {
      // Too wide for a line: split, its first piece after the gap if any room is left.
      if (cur + gap >= 40) {
        lines++
        cur = 0
      } else cur += gap
      for (const c of part) {
        if (cur + cols(c) > 40) {
          lines++
          cur = 0
        }
        cur += cols(c)
      }
    }
    gap = 0
  }
  return lines
}
// A mounted dialog's tree as last drawn: the root, its children, the frame's rows (each child but the engine node,
// its strings joined), the 40-column lines they take, and how many engine nodes the whole tree holds.
async function readFrame(d: { drawn: () => Promise<unknown> }) {
  const root = (await d.drawn()) as Tree
  const all = elementsOf(root)
  const kids = root.type === 'engine' ? [] : ((root.children ?? []).filter(isDrawing) as Tree[])
  const rows = kids.filter(k => k.type !== 'engine').map(drawingText)
  return { root, all, kids, rows, lines: rows.reduce((n, r) => n + lines40(r), 0), engines: all.filter(e => e.type === 'engine').length }
}
async function frameAt($: Engine, surface: DialogSurface, o: { source?: string | null; questions?: unknown[] } = {}) {
  const d = await $.ui.mount(approvalAt(surface, o))
  const f = await readFrame(d)
  await d.unmount()
  return f
}
// A plan for the frame's fixtures: three steps, the Approach, Decide lines, Checks changes paths and first risk given.
type FrameFix = { approach: string; decide?: string[]; checks?: string[]; risk?: string; ticket?: boolean; files?: boolean }
const framePlan = (o: FrameFix) => [
  '# Plan: Export the report as CSV',
  '',
  '- **Slug:** `export-csv`',
  '- **Risk tier:** MEDIUM',
  `- **Approach:** ${o.approach}`,
  '',
  '## At a glance',
  ...(o.decide ?? ['none']).map(d => `- **Decide:** ${d}`),
  '',
  '## Steps',
  '1. **Add the CSV route** — `app/report.py` · requirements: 1',
  '   - Why: the report needs a route.',
  '2. **Use the writer** — `app/report.py`, `tests/test_report.py` · requirements: 2',
  '   - Why: the csv writer quotes commas.',
  '3. **Name the columns** — `README.md` · requirements: 3',
  '   - Why: the first row names the columns.',
  '',
  '## Checks changes',
  ...((o.checks ?? []).length > 0 ? (o.checks ?? []).map(c => `- \`${c}\`: runs the new test file.`) : ['- None']),
  '',
  '## Risks and open questions',
  `- ${o.risk ?? 'A large report is slow (step 1).'}`,
  '',
].join('\n')
// The export-csv task at PLANNING with that plan, plan review round 2's survivors (1 IMPORTANT), and ticket.md and
// files.tsv unless left out.
function frameRepo(o: FrameFix): Record<string, string> {
  const files = planRepo('PLANNING', framePlan(o))
  if (o.ticket === false) delete files['.tasks/export-csv/ticket.md']
  if (o.files === false) delete files['.tasks/export-csv/files.tsv']
  return files
}
const SMALL_FRAME: FrameFix = { approach: 'Three steps.', ticket: false }
// A NIT kept in plan review round 2, after SURVIVORS_2's IMPORTANT.
const NIT_SURVIVOR = `
[NIT] .tasks/export-csv/plan.md:3 — Pattern Category: a nit finding
Confidence: 70
ID: N4
Mechanism: the step's title could be shorter.
`
const LONG_DECIDE = 'Ship the route behind a feature flag? (recommended: yes)'
const SHORT_DECIDE = 'Ship it? (recommended: yes)'
const CHECKS_ROWS = /^! Checks {3}/

test('the approval frame draws only for the plan approval call and holds the dialog once', async ($, on) => {
  const files = frameRepo(SMALL_FRAME)
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const notified = seen.notified.length
  const toasts = seen.toasts.length
  for (const surface of ['terminal', 'desktop'] as const) {
    const f = await frameAt($, surface)
    // Rows of Text above the engine's dialog, which is the root's last child and the only engine node.
    expect(f.root.type).toBe('Box')
    expect(f.rows.length).toBeGreaterThan(3)
    expect(f.kids.at(-1)?.type).toBe('engine')
    expect(f.engines).toBe(1)
    expect(f.kids.slice(0, -1).every(k => k.type === 'Text')).toBe(true)
    expect(f.all.filter(e => e.props?.position === 'absolute' || (e.props !== undefined && 'blur' in e.props))).toEqual([])
  }
  // No source, another source, or another header: the engine's dialog alone.
  const other = [{ ...APPROVAL_QUESTIONS[0], header: 'Approve' }]
  for (const o of [{ source: null }, { source: 'quorum-grilling' }, { questions: other }, { questions: ['Approve plan'] }]) {
    const f = await frameAt($, 'terminal', o)
    expect(f.root.type).toBe('engine')
    expect(f.engines).toBe(1)
  }
  // A BUILDING task, or a plan with no steps: the engine's dialog alone.
  files['.tasks/export-csv/state.md'] = state('BUILDING')
  await rereadTask($)
  expect((await frameAt($, 'terminal')).root.type).toBe('engine')
  files['.tasks/export-csv/state.md'] = state('PLANNING')
  files['.tasks/export-csv/plan.md'] = NO_STEPS
  await rereadTask($)
  expect((await frameAt($, 'terminal')).root.type).toBe('engine')
  // Drawing it raised no notification and no toast.
  expect(seen.notified.length).toBe(notified)
  expect(seen.toasts.length).toBe(toasts)
})

test('the approval frame shows the title, approach, checks, decide, scope, risk and notes rows', async ($, on) => {
  // ESC, BEL and a C1 byte in the Approach, a Checks path, a Decide line and the first risk: none is drawn.
  const files = frameRepo({
    approach: 'Three steps.\u001b The route first,\u009b then the writer\u0007 and the header row.',
    decide: ['Ship it\u001b behind a flag\u0007? (recommended: yes)'],
    checks: ['tests/test_report.py', '.github/workflows/\u001b]0;\u0007ci\u009b.yml'],
    risk: 'A large\u001b report\u009b is slow\u0007 (step 1).',
  })
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  let f = await frameAt($, 'desktop')
  expect(f.rows).toEqual([
    'Quorum · plan for export-csv · octo/app#12 · MEDIUM · round 2',
    '  Approach Three steps. The route first,',
    '           then the writer and the head…',
    '! Checks   unlocks tests/test_report.py for the build (step 2)',
    '! Checks   unlocks .github/workflows/]0;ci.yml for the build',
    '? Decide   Ship it behind a flag? (recommended: yes)',
    '  Scope    3 steps · 3 files, 1 new · review: 1 important, 0 nits',
    '  Risk     A large report is slow. (step 1)',
    '✎ Notes    none · add notes in the Plan tab',
  ])
  // The title is bold, each mark its own Text in its colour, and each label dim.
  const [title, , , checks, , decide, , , notes] = f.kids
  expect(title?.props?.bold).toBe(true)
  const part = (row: Tree | undefined, i: number) => (row?.children ?? []).filter(isDrawing)[i] as Tree | undefined
  expect([part(checks, 0)?.props?.color, drawingText(part(checks, 0))]).toEqual(['error', '!'])
  expect([part(decide, 0)?.props?.color, drawingText(part(decide, 0))]).toEqual(['warning', '?'])
  expect([part(notes, 0)?.props?.color, drawingText(part(notes, 0))]).toEqual(['claude', '✎'])
  expect([part(checks, 1)?.props?.dimColor, drawingText(part(checks, 1))]).toEqual([true, 'Checks   '])
  // No control byte is drawn, and there is no Changed row.
  expect(f.rows.filter(r => /[\u0000-\u001f\u007f-\u009f]/.test(r))).toEqual([])
  expect(f.rows.filter(r => r.includes('Changed'))).toEqual([])

  // Without ticket.md the title has no ticket id; without files.tsv Scope counts no new files.
  delete files['.tasks/export-csv/ticket.md']
  delete files['.tasks/export-csv/files.tsv']
  await rereadTask($)
  f = await frameAt($, 'desktop')
  expect(f.rows[0]).toBe('Quorum · plan for export-csv · MEDIUM · round 2')
  expect(f.rows[6]).toBe('  Scope    3 steps · 3 files · review: 1 important, 0 nits')

  // A NIT survivor and notes on step 2 and the whole plan: Scope counts the nit, Notes names both notes in order.
  files['.tasks/export-csv/plan-review/round-2/survivors.md'] = SURVIVORS_2.replace('0 NIT', '1 NIT') + NIT_SURVIVOR
  files[NOTES_PATH] = PLAN_NOTES
  await rereadTask($)
  f = await frameAt($, 'desktop')
  expect(f.rows[6]).toBe('  Scope    3 steps · 3 files · review: 1 important, 1 nit')
  expect(f.rows.at(-1)).toBe('✎ Notes    2 pending: step 2, whole plan · details in the Plan tab')
})

test('a note saved while the approval question waits changes the frame count', async ($, on) => {
  const files = frameRepo(SMALL_FRAME)
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await pressPlanFold($, 'export-csv:plan:step:2')
  const frame = await $.ui.mount(approvalAt('desktop'))
  const notesRow = async () => (await readFrame(frame)).rows.at(-1)
  expect(await notesRow()).toBe('✎ Notes    none · add notes in the Plan tab')
  // A note on step 2, submitted in the Plan pane while the dialog stays up.
  await typeNote($, 'note-step-2', 'Quote every field.')
  expect(files[NOTES_PATH]).toContain('## Step 2: Use the writer')
  expect(await notesRow()).toBe('✎ Notes    1 pending: step 2 · details in the Plan tab')
  // The skill takes the notes file away: the next refresh draws none again.
  delete files[NOTES_PATH]
  await rereadTask($)
  expect(await notesRow()).toBe('✎ Notes    none · add notes in the Plan tab')
  await frame.unmount()
})

test('the approval frame fits 12 terminal rows counted at 40 columns in the cut order', async ($, on) => {
  const files = frameRepo(SMALL_FRAME)
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // Mount the fixture's frame at desktop, where every row is drawn, and at terminal.
  const both = async (o: FrameFix) => {
    for (const k of Object.keys(files)) delete files[k]
    Object.assign(files, frameRepo(o))
    await rereadTask($)
    return { desktop: await frameAt($, 'desktop'), terminal: await frameAt($, 'terminal') }
  }
  const noMarkdown = (f: { all: Tree[] }) => expect(f.all.filter(e => e.type === 'Markdown')).toEqual([])
  const fits = (f: { rows: string[]; lines: number }) => {
    expect(f.lines).toBeLessThanOrEqual(12)
    expect(f.rows.filter(r => r.trim() === '')).toEqual([])
  }

  // Big: three Checks files, three Decide lines (one of them CJK), a 300-character Approach half of CJK, and a CJK
  // first risk.
  const cjkApproach = 'Export 导出 the rows 数据行列 '.repeat(20).slice(0, 300)
  const big = await both({
    approach: cjkApproach,
    decide: [LONG_DECIDE, 'Write the header row from the column names? (recommended: yes)', '是否把每一个字段都加上引号，而不只是含有逗号的字段？ (recommended: no)'],
    checks: ['.github/workflows/ci.yml', 'tests/test_report.py', '.claude/hooks/verify-completion.sh'],
    risk: '大型报表的导出很慢，需要按行分批写出所有数据 (step 1)',
  })
  expect(big.desktop.lines).toBeGreaterThan(12)
  expect(big.desktop.rows.filter(r => r.startsWith('  Approach'))).toHaveLength(1)
  expect(big.desktop.rows.filter(r => /^ {11}\S/.test(r))).toHaveLength(1)
  expect(big.desktop.rows.filter(r => r.startsWith('  Risk '))).toHaveLength(1)
  expect(big.desktop.rows.filter(r => r.startsWith('✎ Notes'))).toHaveLength(1)
  fits(big.terminal)
  expect(big.terminal.rows[0]?.startsWith('Quorum · plan for export-csv')).toBe(true)
  expect(big.terminal.rows.filter(r => /^ {11}\S/.test(r))).toEqual([])
  expect(big.terminal.rows.filter(r => r.startsWith('  Approach'))).toHaveLength(1)
  expect(big.terminal.rows.filter(r => r.startsWith('  Risk '))).toEqual([])
  // Scope and Risk share the Scope row, cut to one line past where the risk starts.
  expect(big.terminal.rows.filter(r => r.startsWith('  Scope    3 steps · 3 files, 1 new · r') && r.endsWith('…'))).toHaveLength(1)
  expect(big.terminal.rows.filter(r => r.startsWith('✎ Notes'))).toEqual([])
  expect(big.terminal.rows.filter(r => CHECKS_ROWS.test(r))).toHaveLength(3)
  expect(big.terminal.rows.filter(r => r.startsWith('? Decide'))).toHaveLength(3)
  for (const r of big.terminal.rows) expect(cols(r)).toBeLessThanOrEqual(40)
  noMarkdown(big.terminal)
  noMarkdown(big.desktop)

  // Approach only: over 12 with the Approach on two rows; at terminal one Approach row is enough.
  const approachOnly = await both({ approach: 'Three steps. The route first, then the writer and the header row.', decide: [LONG_DECIDE, LONG_DECIDE], risk: 'Slow.' })
  expect(approachOnly.desktop.lines).toBeGreaterThan(12)
  expect(approachOnly.desktop.rows.filter(r => r.startsWith('  Approach'))).toHaveLength(1)
  expect(approachOnly.desktop.rows.filter(r => /^ {11}\S/.test(r))).toHaveLength(1)
  fits(approachOnly.terminal)
  expect(approachOnly.terminal.rows.filter(r => /^ {11}\S/.test(r))).toEqual([])
  expect(approachOnly.terminal.rows.filter(r => r.startsWith('  Approach'))).toEqual(['  Approach Three steps. The route first…'])
  expect(approachOnly.terminal.rows.filter(r => r.startsWith('  Risk '))).toHaveLength(1)
  expect(approachOnly.terminal.rows.filter(r => r.startsWith('✎ Notes'))).toHaveLength(1)
  noMarkdown(approachOnly.terminal)

  // Merge: still over 12 with the Approach on one row, and within 12 once Scope and Risk share a row.
  const merge = await both({ approach: 'Three steps. The route first, then the writer and the header row.', decide: [LONG_DECIDE, LONG_DECIDE, SHORT_DECIDE], risk: 'Slow.', files: false })
  expect(merge.desktop.lines).toBeGreaterThan(13)
  fits(merge.terminal)
  expect(merge.terminal.rows.filter(r => r.startsWith('  Scope'))).toEqual(['  Scope    3 steps · 3 files · review: 1 important, 0 nits · risk: Slow.'])
  expect(merge.terminal.rows.filter(r => r.startsWith('  Risk '))).toEqual([])
  expect(merge.terminal.rows.filter(r => r.startsWith('✎ Notes'))).toHaveLength(1)
  noMarkdown(merge.terminal)

  // Notes: still over 12 once Scope and Risk share a row, and within 12 once the Notes row goes, so no row is cut.
  const notesCut = await both({ approach: 'Three steps. The route first, then the writer and the header row.', decide: [LONG_DECIDE, LONG_DECIDE, SHORT_DECIDE, SHORT_DECIDE], risk: 'Slow.', files: false })
  fits(notesCut.terminal)
  expect(notesCut.terminal.rows.filter(r => r.startsWith('  Scope'))).toEqual(['  Scope    3 steps · 3 files · review: 1 important, 0 nits · risk: Slow.'])
  expect(notesCut.terminal.rows.filter(r => r.startsWith('✎ Notes'))).toEqual([])
  expect(notesCut.terminal.rows.filter(r => r.startsWith('? Decide'))).toEqual(notesCut.desktop.rows.filter(r => r.startsWith('? Decide')))
  expect(notesCut.terminal.rows.filter(r => r.startsWith('? Decide') && cols(r) > 40)).toHaveLength(2)
  noMarkdown(notesCut.terminal)

  // Many checks: seven Checks files fold past the third into one row.
  const seven = Array.from({ length: 7 }, (_, i) => `.github/workflows/check-${i + 1}.yml`)
  const many = await both({ approach: 'Three steps.', decide: [LONG_DECIDE, LONG_DECIDE, SHORT_DECIDE], checks: seven })
  expect(many.desktop.lines).toBeGreaterThan(12)
  expect(many.desktop.rows.filter(r => CHECKS_ROWS.test(r))).toHaveLength(7)
  fits(many.terminal)
  const checksRows = many.terminal.rows.filter(r => CHECKS_ROWS.test(r))
  expect(checksRows).toHaveLength(4)
  expect(checksRows.slice(0, 3)).toEqual(seven.slice(0, 3).map(p => cutEnd(`! Checks   unlocks ${p} for the build`, 40)))
  expect(checksRows[3]).toBe('! Checks   and 4 more files')
  for (const r of many.terminal.rows) expect(cols(r)).toBeLessThanOrEqual(40)
  expect(many.terminal.root.type).toBe('Box')
  expect(many.terminal.kids.filter(k => k.type === 'Text').length).toBeGreaterThan(0)
  expect(many.terminal.kids.at(-1)?.type).toBe('engine')

  // Small: within 12 as it is, so every row is kept unchanged.
  const small = await both(SMALL_FRAME)
  expect(small.desktop.lines).toBeLessThanOrEqual(12)
  expect(small.terminal.rows).toEqual(small.desktop.rows)
  expect(small.terminal.rows.filter(r => r.startsWith('  Risk '))).toHaveLength(1)
  expect(small.terminal.rows.filter(r => r.startsWith('✎ Notes'))).toHaveLength(1)
  noMarkdown(small.terminal)

  // Past 48 lines at desktop: the engine's dialog alone there, while the terminal's cut still fits 12.
  const many25 = Array.from({ length: 25 }, (_, i) => `.github/workflows/check-${i + 1}.yml`)
  const huge = await both({ approach: 'Three steps.', checks: many25 })
  expect(huge.desktop.root.type).toBe('engine')
  expect(huge.desktop.engines).toBe(1)
  expect(huge.terminal.root.type).toBe('Box')
  fits(huge.terminal)
  expect(huge.terminal.rows.filter(r => CHECKS_ROWS.test(r)).at(-1)).toBe('! Checks   and 22 more files')
  // fitFrame gives no rows past 48 lines off the terminal, not rows the engine would refuse, and keeps 48 one-line rows
  // whole.
  const checksRow = (i: number): pv.FrameRow => ({ kind: 'checks', mark: '!', label: 'Checks', text: `unlocks check-${i + 1}.yml` })
  const lineRows = (n: number) => Array.from({ length: n }, (_, i) => checksRow(i))
  expect(pv.fitFrame(lineRows(48), 'desktop')).toEqual(lineRows(48))
  expect(pv.fitFrame(lineRows(49), 'desktop')).toBeNull()
})

test('frameLines counts a row\'s 40-column lines by display width', () => {
  expect(pv.frameLines('a'.repeat(40))).toBe(1)
  expect(pv.frameLines('a'.repeat(41))).toBe(2)
  expect(pv.frameLines('中'.repeat(20))).toBe(1)
  expect(pv.frameLines('中'.repeat(21))).toBe(2)
  expect(pv.frameLines(`${'a'.repeat(39)} abcdef`)).toBe(2)
})

// ---- The true stage rail on the band, the Task card and the Now card (task.ts railOf, register.tsx railFor)

// The band's stage dots with the current stage's label, as one text ('' when the dots aren't drawn).
const bandRail = async ($: Engine, columns = 140) => (await bandRow($, columns)).texts.find(x => /^[✓●◎◆✗○–]{6}/.test(x)) ?? ''
// Whether the band and the pane draw a Next button, and the Now card's `Next:` line (null with a button there).
async function nextsAt($: Engine, columns: number) {
  const band = await $.ui.mount(bandAt(columns))
  const onBand = (await band.find({ type: 'Button', key: 'next' })) !== undefined
  await band.unmount()
  const pane = await $.ui.mount(paneAt(columns))
  const onPane = (await pane.find({ type: 'Button', key: 'next' })) !== undefined
  const texts = (await pane.findAll({ type: 'Text' })).map(x => x.text)
  await pane.unmount()
  const line = texts.find(x => x.startsWith('Next: '))
  return { onBand, onPane, line: line === undefined ? null : line.slice('Next: '.length) }
}
// The Task card's stepper at `columns`: the row's flexWrap, and each stage Box's text by stage name.
async function stepperAt($: Engine, columns: number) {
  const pane = await $.ui.mount(paneAt(columns))
  const row = await pane.find({ type: 'Box', key: 'task-card:stepper' })
  const stages: Record<string, string> = {}
  for (const name of STAGES) stages[name] = (await pane.find({ type: 'Box', key: `task-card:stepper:${name}` }))?.text ?? ''
  await pane.unmount()
  return { wrap: row?.props.flexWrap, stages }
}
const FAILING_LINE = 'Fix the failing checks, then rerun the stage'

test('no Next is drawn while the spec is being written', async ($, on) => {
  const files: Record<string, string> = { ...repo('SPECCING'), [STATE_MD]: calm('SPECCING') }
  const { seen } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  for (const columns of [80, 120]) {
    expect(await nextsAt($, columns)).toEqual({ onBand: false, onPane: false, line: 'The spec is being written; spec-and-eval <slug> resumes it if it stopped' })
  }
  // A /quorum:run stopped at SPECCING, an unfinished stage, reads paused with no Next either.
  await reload($, files, { ...files, [RUN_MARKER]: RUN_SINCE })
  await endTurn($, 'error')
  expect((await bandRow($, 120)).buttons).toEqual(['Dashboard'])
  expect((await bandRow($, 120)).texts[0]).toBe(' Spec · paused ')
  expect(seen.filled).toEqual([])
})

test('LOW at CONVERGED stays on Review', async ($, on) => {
  const low = (files: Record<string, string>) => ({ ...files, [STATE_MD]: calm('CONVERGED').replace('risk: MEDIUM', 'risk: LOW') })
  const files = low(reqTask('CONVERGED', { build: proofWith([1, 2, 3, 4]) }))
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(await bandRail($)).toBe('✓✓✓●–○ Review 2/3')
  let stepper = await stepperAt($, 50)
  expect(stepper.stages.Review).toBe(' ─ ●Review 2/3')
  expect(stepper.stages['Blind test']).toBe(' ─ –Blind test')
  // A final proof at HEAD failing requirement 3's check: the current Review takes ✗ and checks failing, not the `!`
  // a finished Review takes for an unmet requirement.
  await reload($, files, low(reqTask('CONVERGED', { final: proofWith([1, 2, 4], [3]) })))
  expect(await bandRail($)).toBe('✓✓✓✗–○ Review · checks failing')
  stepper = await stepperAt($, 50)
  expect(stepper.stages.Review).toBe(' ─ ✗Review · checks failing')
  expect(Object.values(stepper.stages).join('')).not.toContain('!')
})

test('a failing proof reads checks failing with no Next', async ($, on) => {
  const calmed = (status: string, files: Record<string, string>) => ({ ...files, [STATE_MD]: calm(status) })
  const files = calmed('BUILDING', reqTask('BUILDING', { build: proofWith([1, 2, 4], [3]) }))
  const { seen } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const failing = { onBand: false, onPane: false, line: FAILING_LINE }
  expect(await bandRail($)).toBe('✓✓✗○○○ Build · checks failing')
  for (const columns of [80, 120]) expect(await nextsAt($, columns)).toEqual(failing)
  // Even a stopped run draws no Next while the proof fails.
  await reload($, files, { ...files, [RUN_MARKER]: RUN_SINCE })
  await endTurn($, 'error')
  expect((await bandRow($, 120)).buttons).toEqual(['Dashboard'])
  expect(await nextsAt($, 120)).toEqual(failing)
  await reload($, files, files)
  // A final proof at HEAD with a FAIL row, or a requirement verdict that isn't MET.
  for (const status of ['CONVERGED', 'BLIND-TEST']) {
    for (const final of [proofWith([1, 2, 4], [3]), proofWith([1, 2, 3, 4], [], { 1: 'MET', 2: 'MET', 3: 'MISSING', 4: 'MET' })]) {
      await reload($, files, calmed(status, reqTask(status, { final })))
      expect(await bandRail($)).toBe('✓✓✓✓✗○ Blind test · checks failing')
      for (const columns of [80, 120]) expect(await nextsAt($, columns)).toEqual(failing)
    }
    // The same proof at another commit: no ✗, and the Next is back.
    await reload($, files, calmed(status, reqTask(status, { final: proofWith([1, 2, 4], [3]), head: '9'.repeat(40) })))
    expect(await bandRail($)).not.toContain('✗')
    expect((await nextsAt($, 120)).line).not.toBe(FAILING_LINE)
  }
  expect(seen.filled).toEqual([])
})

test('the new labels fit the band and the stepper', async ($, on) => {
  // MEDIUM BUILDING past its build and simplify-diff, with the early blind test's marker; and BLIND-TEST with a failing
  // final proof at HEAD. Both keep state.md's pending finding, so the band has a problem to cut too.
  const simplified = { ...reqTask('BUILDING', { build: proofWith([1, 2, 3, 4]) }), '.tasks/export-csv/simplify.md': 'Simplify: nothing to change\n' }
  const early = { ...simplified, '.tasks/export-csv/.blind-mode-active': '' }
  const blind = reqTask('BLIND-TEST', { final: proofWith([1, 2, 4], [3]) })
  const files = { ...early }
  world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  for (const [next, label] of [[early, 'Review · early blind'], [blind, 'Blind test · checks failing']] as const) {
    await reload($, files, next)
    expect(await bandRail($)).toContain(label)
    for (const columns of [80, 100, 120]) expect((await bandRow($, columns)).width).toBeLessThanOrEqual(columns)
    // At the pane's tested width the stepper wraps between stages, and each stage's label is whole on one line.
    const stepper = await stepperAt($, 44)
    expect(stepper.wrap).toBe('wrap')
    const current = Object.values(stepper.stages).find(x => x.includes(label))
    expect(current).toBeDefined()
    for (const text of Object.values(stepper.stages)) expect(cellWidth(text)).toBeLessThanOrEqual(40)
  }
  // Outside a run the row gives way in a stopped run's order: the problem is cut before the slug or the dots go. At
  // 137 columns BLIND-TEST's row, with its badge's words, is too wide by a few columns, so only its problem is cut.
  const row = await bandRow($, 137)
  expect(row.texts).toContain('export-csv · MEDIUM')
  expect(row.texts).toContain('✓✓✓✓✗○ Blind test · checks failing')
  expect(row.texts[row.texts.length - 1]).toMatch(/…$/)
  // With colours ignored, the next, working and to-do rails still differ in their text.
  await reload($, files, simplified)
  const nextRail = await bandRail($)
  await reload($, files, early)
  const workingRail = await bandRail($)
  expect(nextRail.slice(0, 6)).toBe('✓✓✓◎○○')
  expect(workingRail.slice(0, 6)).toBe('✓✓✓●○○')
  expect(new Set([GLYPH.next[0], GLYPH.active[0], GLYPH.todo[0]]).size).toBe(3)
})

test('the band reads each marker from the task folder', async ($, on) => {
  const at = '.tasks/export-csv'
  const proof = proofWith([1, 2, 3, 4])
  const building = { ...reqTask('BUILDING', { build: proof }), [`${at}/simplify.md`]: 'Simplify: nothing to change\n' }
  const files: Record<string, string> = { ...building, [`${at}/.blind-mode-active`]: '' }
  const { seen } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(await bandRail($)).toBe('✓✓✓●○○ Review · early blind')
  await reload($, files, building)
  expect(await bandRail($)).toBe('✓✓✓◎○○ Review next')
  // A marker of that name outside the task folder counts for nothing.
  await reload($, files, { ...building, '.tasks/.blind-mode-active': '', '.tasks/other/.blind-mode-active': '' })
  expect(await bandRail($)).toBe('✓✓✓◎○○ Review next')

  // IN_REVIEW round 0 after the early blind test: next until a review/pending-<n>.md is written.
  const inReview = { ...building, [STATE_MD]: state('IN_REVIEW', 'early_blind: blocked\n').replace(/^round: 2$/m, 'round: 0') }
  await reload($, files, inReview)
  expect(await bandRail($)).toBe('✓✓✓◎○○ Review next')
  await reload($, files, { ...inReview, [`${at}/review/pending-findings.md`]: 'x\n', [`${at}/review/old-pending-1.md`]: 'x\n' })
  expect(await bandRail($)).toBe('✓✓✓◎○○ Review next')
  await reload($, files, { ...inReview, [`${at}/review/pending-1.md`]: '[IMPORTANT] app/report.py:3 — Pattern Category: X\n' })
  expect(await bandRail($)).toBe('✓✓✓●○○ Review')

  // READY: an empty pr.md isn't drafted, on the rail or in the Now card's Next; one with text is.
  const PR_NEXT = 'Push the branch and open the PR with pr.md (gh pr create)'
  const ready = reqTask('READY', { build: proof })
  for (const pr of [undefined, '', '  \n']) {
    await reload($, files, pr === undefined ? ready : { ...ready, [`${at}/pr.md`]: pr })
    expect(await bandRail($)).toBe('✓✓✓✓✓◎ PR')
    const pane = await $.ui.mount(paneAt(120))
    const texts = (await pane.findAll({ type: 'Text' })).map(x => x.text).join('\n')
    await pane.unmount()
    expect(texts).not.toContain(PR_NEXT)
  }
  await reload($, files, { ...ready, [`${at}/pr.md`]: '## Summary\nExport customers as CSV.\n' })
  expect(await bandRail($)).toMatch(/^✓✓✓✓✓◆ pr\.md drafted/)
  expect(seen.filled).toEqual([])
})

test('each situation draws its mark and label', async ($, on) => {
  const at = '.tasks/export-csv'
  const PASS = proofWith([1, 2, 3, 4])
  const FAIL = proofWith([1, 2, 4], [3])
  const SIMPLIFY = { [`${at}/simplify.md`]: 'Simplify: nothing to change\n' }
  const LOW = (s: string) => s.replace('risk: MEDIUM', 'risk: LOW')
  const NO_BASE = (s: string) => s.replace(/^base_sha: abc123\n/m, '')
  const ROUND_0 = (s: string) => s.replace(/^round: 2$/m, 'round: 0')
  const FRESH = (s: string) => ROUND_0(s).replace(/^plan_rounds: 2$/m, 'plan_rounds: 0')
  // One case per row of requirement 11's table, in its order. state.md is MEDIUM, round 2, plan_rounds 2, with a
  // base_sha, unless `edit` changes it; `extra` adds lines; `files` adds files to the task folder.
  type Case = { status: string; edit?: (s: string) => string; extra?: string; files?: Record<string, string>; isRunning?: boolean; rail: string; label: string }
  const cases: Case[] = [
    { status: 'ESCALATED', extra: 'escalated_from: IN_REVIEW\n', rail: '✓✓✓✗○○', label: 'Review 2/3' },
    { status: 'HALTED', edit: s => s.replace('blind_runs: 0', 'blind_runs: 1'), rail: '✓✓✓✓✗○', label: 'Blind test' },
    { status: 'BUILDING', files: { [`${at}/proof-build.md`]: FAIL }, rail: '✓✓✗○○○', label: 'Build · checks failing' },
    { status: 'CONVERGED', files: { [`${at}/proof-final.md`]: FAIL }, rail: '✓✓✓✓✗○', label: 'Blind test · checks failing' },
    { status: 'BLIND-TEST', files: { [`${at}/proof-final.md`]: FAIL }, rail: '✓✓✓✓✗○', label: 'Blind test · checks failing' },
    { status: 'SPECCING', edit: FRESH, rail: '●○○○○○', label: 'Spec' },
    { status: 'PLANNING', edit: FRESH, rail: '✓◎○○○○', label: 'Plan' },
    { status: 'DRAFT-AWAITING-VISUAL-SIGNOFF', edit: FRESH, rail: '✓◎○○○○', label: 'Plan' },
    // A redesigned task: its old plan.md and state.md moved aside.
    { status: 'PLANNING', edit: FRESH, files: { [`${at}/plan.halted-1.md`]: EDIT_PLAN, [`${at}/state.halted-1.md`]: state('HALTED') }, rail: '✓◎○○○○', label: 'Plan' },
    { status: 'PLANNING', edit: FRESH, files: { [PLAN]: EDIT_PLAN }, rail: '✓●○○○○', label: 'Plan' },
    { status: 'PLANNING', edit: ROUND_0, rail: '✓●○○○○', label: 'Plan' },
    { status: 'PLANNING', edit: FRESH, isRunning: true, rail: '✓●○○○○', label: 'Plan' },
    { status: 'BUILDING', edit: NO_BASE, rail: '✓✓◎○○○', label: 'Build' },
    { status: 'BUILDING', edit: NO_BASE, isRunning: true, rail: '✓✓●○○○', label: 'Build' },
    // The fast path: a LOW task with no base_sha and no agent running.
    { status: 'BUILDING', edit: s => LOW(NO_BASE(ROUND_0(s))), extra: 'fast: true\n', rail: '✓–◎○–○', label: 'Build' },
    { status: 'BUILDING', rail: '✓✓●○○○', label: 'Build' },
    { status: 'BUILDING', extra: builtSteps(1), files: { [PLAN]: '# Plan\n\n## Steps\n1. a\n2. b\n3. c\n4. d\n', [`${at}/proof-build.md`]: PASS }, rail: '✓✓●○○○', label: 'Build 1/4' },
    { status: 'BUILDING', files: { [`${at}/proof-build.md`]: PASS }, rail: '✓✓◎○○○', label: 'Build · simplify next' },
    { status: 'BUILDING', files: { [`${at}/proof-build.md`]: PASS }, isRunning: true, rail: '✓✓●○○○', label: 'Build · simplify next' },
    { status: 'BUILDING', files: { [`${at}/proof-build.md`]: PASS, ...SIMPLIFY, [`${at}/.blind-mode-active`]: '' }, rail: '✓✓✓●○○', label: 'Review · early blind' },
    { status: 'BUILDING', extra: 'early_blind: passed\n', files: { [`${at}/proof-build.md`]: PASS, ...SIMPLIFY }, rail: '✓✓✓●○○', label: 'Review · early blind' },
    { status: 'BUILDING', files: { [`${at}/proof-build.md`]: PASS, ...SIMPLIFY }, isRunning: true, rail: '✓✓✓●○○', label: 'Review · early blind' },
    { status: 'BUILDING', edit: LOW, files: { [`${at}/proof-build.md`]: PASS, ...SIMPLIFY }, isRunning: true, rail: '✓✓✓●–○', label: 'Review' },
    { status: 'BUILDING', files: { [`${at}/proof-build.md`]: PASS, ...SIMPLIFY }, rail: '✓✓✓◎○○', label: 'Review next' },
    { status: 'BUILDING', edit: LOW, files: { [`${at}/proof-build.md`]: PASS, ...SIMPLIFY, [`${at}/.blind-mode-active`]: '' }, rail: '✓✓✓◎–○', label: 'Review next' },
    { status: 'IN_REVIEW', edit: ROUND_0, extra: 'early_blind: blocked\n', rail: '✓✓✓◎○○', label: 'Review next' },
    { status: 'IN_REVIEW', edit: ROUND_0, extra: 'early_blind: blocked\n', isRunning: true, rail: '✓✓✓●○○', label: 'Review' },
    { status: 'IN_REVIEW', rail: '✓✓✓●○○', label: 'Review 2/3' },
    { status: 'IN_REVIEW', edit: ROUND_0, rail: '✓✓✓●○○', label: 'Review' },
    { status: 'CONVERGED', edit: LOW, rail: '✓✓✓●–○', label: 'Review 2/3' },
    { status: 'CONVERGED', rail: '✓✓✓✓◎○', label: 'Blind test' },
    { status: 'CONVERGED', isRunning: true, rail: '✓✓✓✓●○', label: 'Blind test' },
    { status: 'BLIND-TEST', rail: '✓✓✓✓●○', label: 'Blind test' },
    { status: 'READY', rail: '✓✓✓✓✓◎', label: 'PR' },
    { status: 'AWAITING-HUMAN', files: { [`${at}/pr.md`]: '' }, rail: '✓✓✓✓✓◎', label: 'PR' },
    { status: 'READY', files: { [`${at}/pr.md`]: '## Summary\nExport customers as CSV.\n' }, rail: '✓✓✓✓✓◆', label: 'pr.md drafted' },
  ]
  // The task folder's files as railMarks takes them, for the map row's dots of the same situation.
  const railFilesFrom = (f: Record<string, string>) => ({
    plan: f[PLAN] ?? '', proofBuild: f[`${at}/proof-build.md`], proofFinal: f[`${at}/proof-final.md`],
    hasSimplify: f[`${at}/simplify.md`] !== undefined, hasBlindMarker: f[`${at}/.blind-mode-active`] !== undefined,
    hasPendingReview: Object.keys(f).some(k => /^\.tasks\/export-csv\/review\/pending-\d+\.md$/.test(k)), isPrDrafted: (f[`${at}/pr.md`] ?? '').trim() !== '',
  })
  // The current stage's label on the band, and its Box in the stepper, with whether each is bold.
  const looks = async (name: string, label: string) => {
    const band = await $.ui.mount(bandAt(140))
    const bandBold = (await band.findAll({ type: 'Text' })).find(x => x.text === ` ${label}`)?.props?.bold
    await band.unmount()
    const pane = await $.ui.mount(paneAt(120))
    const box = await pane.find({ type: 'Box', key: `task-card:stepper:${name}` })
    await pane.unmount()
    return { bandBold, stepper: box?.text, stepperBold: (box?.children[0] as Part | undefined)?.props?.bold }
  }

  const files: Record<string, string> = {}
  const seen = world(on, files)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.description }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  for (const c of cases) {
    const text = (c.edit ?? (s => s))(state(c.status, c.extra ?? '').replace('pending_findings: ["app/report.py:42"]', 'pending_findings: []'))
    const next = { ...reqTask(c.status), [STATE_MD]: text, ...c.files }
    await reload($, files, next)
    if (c.isRunning) {
      seen.live.push('b1')
      await $.agent.spawn({ tool_use_id: 'b1', ...BUILDER })
    }
    const where = `${c.status} ${c.rail} ${c.label}`
    const i = [...c.rail].findIndex(g => '●◎◆✗'.includes(g))
    const mark = [...c.rail][i] ?? ''
    const name = STAGES[i] ?? ''
    // The band and the stepper. Each check carries the case, so a failure names it.
    expect([where, await bandRail($)]).toEqual([where, `${c.rail} ${c.label}`])
    const look = await looks(name, c.label)
    expect([where, look.stepper]).toEqual([where, `${i > 0 ? ' ─ ' : ''}${mark}${c.label}`])
    if (mark === '◎') expect([where, look.bandBold, look.stepperBold]).toEqual([where, true, true])
    // The map row's dots for the same situation, as the task on show: the same rail, with the stage's short name.
    const fm = parseFrontmatter(text)
    const marks = railMarks(fm, railFilesFrom(next), AT_HEAD)
    const run = mapRun(1, 'export-csv', c.status, { risk: String(fm.risk), stage: stageFor(fm), isFast: fm.fast === 'true', marks: { ...marks, isFinalFailing: false } })
    const dots = taskDots(run, 'MEDIUM', false, { isAgentRunning: c.isRunning ?? false, isFinalFailing: marks.isFinalFailing })
    expect([where, dots.parts.map(p => p.text).join(''), dots.stage]).toEqual([where, c.rail, name === 'Blind test' ? 'Blind' : name])
    if (c.isRunning) {
      seen.live.length = 0
      await finish($, 'b1')
    }
  }

  // A map row not on show: a passing proof-build.md with no simplify.md draws ◎ on Build with the short name, and a
  // failing proof-final.md makes no ✗, since the row has no HEAD to check it against.
  const notShown = (status: string, f: Record<string, string>) => {
    const fm = parseFrontmatter(state(status))
    return taskDots(mapRun(2, 'csv-import', status, { stage: stageFor(fm), marks: railMarks(fm, railFilesFrom(f), '') }), 'MEDIUM', false)
  }
  const built = notShown('BUILDING', { [`${at}/proof-build.md`]: PASS })
  expect([built.parts.map(p => p.text).join(''), built.stage]).toEqual(['✓✓◎○○○', 'Build'])
  const converged = notShown('CONVERGED', { [`${at}/proof-final.md`]: FAIL })
  expect([converged.parts.map(p => p.text).join(''), converged.stage]).toEqual(['✓✓✓✓◎○', 'Blind'])
})

// ---- The skill record: the command skill a session runs, from prompt.submit and skill.prompt (register.tsx)

// The `skill` atom's record as the dashboard last stored it, unwrapped from its shape (null before any write). The
// kit's engine `$` reads no state, so a state.set hook beneath the dashboard keeps each write that went through.
function skillRecords(on: On): () => SkillRecord | null {
  let last: SkillRecord | null = null
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', { plugin: 'quorum', key: 'skill' }, async (_: unknown, e: { value: unknown }, next: (e: unknown) => Promise<unknown>) => {
    const r = await next(e)
    const v = e.value as { shape?: string; value?: unknown } | null
    last = (v !== null && typeof v === 'object' && 'shape' in v ? v.value : v) as SkillRecord | null
    return r
  })
  return () => last
}
// The engine beneath prompt.submit and skill.prompt. A submission runs `below.inside` inside its `next(e)` first, as
// the engine runs the skill's prompt and the turn's start there (research.md, case 1), then enters (`below.answer`,
// else its text back) unless `below.drop` is set. A skill's prompt reads as its text, and a turn starts.
function submitWorld(on: On) {
  const below: { drop: string | null; inside: (() => Promise<unknown>) | null; answer: { text: string; context?: string[] } | null } = { drop: null, inside: null, answer: null }
  on('prompt.submit', async (_, e) => {
    const inside = below.inside
    below.inside = null
    if (inside) await inside()
    return below.drop !== null ? { drop: below.drop } : (below.answer ?? { text: e.text })
  })
  on('skill.prompt', (_, e) => ({ text: e.text }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  return below
}
// A typed slash command, as the engine raises it: `command` set, from the person's Enter; `turnId` when typed over a
// running turn.
const typed = ($: Engine, name: string, args: string, turnId?: string) =>
  $.prompt.submit({ text: `/${name} ${args}`.trimEnd(), command: { name, args }, origin: { kind: 'composer' }, wait: false, ...(turnId ? { turnId } : {}) })
// A Quorum skill's prompt, as the engine expands it.
const skillPrompt = ($: Engine, skill: string, text = 'the skill', pluginName: string | undefined = 'quorum') =>
  $.skill.prompt({ skill, text, ...(pluginName ? { pluginName } : {}) })

test('prompt.submit and skill.prompt write one skill record keyed by the normalized name', async ($, on) => {
  const skillRecord = skillRecords(on)
  const below = submitWorld(on)
  const seen = world(on, repo('IN_REVIEW'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  expect(skillRecord()).toBeNull()

  // A typed /quorum:plan: skill.prompt runs inside prompt.submit's next(e); one record with the typed arguments.
  below.inside = async () => { await skillPrompt($, 'quorum:plan'); await startTurn($) }
  await typed($, 'quorum:plan', 'x --flag')
  expect(skillRecord()).toMatchObject({ name: 'quorum:plan', args: 'x --flag', session: 'sess-a', state: 'live' })

  // skill.prompt alone, named without the plugin's prefix: the record has no arguments. A later typed command of the
  // same name sets them, and skill.prompt never clears them.
  await skillPrompt($, 'build')
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', args: '', state: 'live' })
  await typed($, 'quorum:build', 'demo')
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', args: 'demo' })
  await skillPrompt($, 'quorum:build')
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', args: 'demo' })
  // The same skill in another session starts its own record: the arguments aren't carried over.
  seen.session = 'sess-b'
  await skillPrompt($, 'quorum:build')
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', args: '', session: 'sess-b' })
  seen.session = 'sess-a'
  // A bare command's empty arguments replace the old ones: `e.command.args` always sets them.
  await typed($, 'quorum:build', '')
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', args: '' })

  // map, research and retro name their request in the text.
  await skillPrompt($, 'quorum:map', 'Run the map. The request: `demo --yes`. Then stop.')
  expect(skillRecord()).toMatchObject({ name: 'quorum:map', args: 'demo --yes' })

  // Skills and commands that aren't command skills leave a live quorum:run record and the pane as they are.
  await typed($, 'quorum:run', '--until build')
  const running = skillRecord()
  expect(running).toMatchObject({ name: 'quorum:run', args: '--until build', state: 'live' })
  await settle()
  const opened = seen.opened
  await skillPrompt($, 'quorum:debugging')
  await skillPrompt($, 'grilling')
  await skillPrompt($, 'commit', 'the skill', undefined)
  await typed($, 'compact', '')
  await typed($, 'quorum:pipeline-laws', 'x')
  expect(skillRecord()).toEqual(running)
  await settle()
  expect(seen.opened).toBe(opened)

  // A main-session tool call puts its masked words on the live record; a subagent's doesn't, and a main turn's start
  // clears them. The token is built here, so the repo's secret scan finds none in this file.
  const hidden = 'ghp_' + 'a'.repeat(36)
  await $.tool.call({ tool: 'Bash', command: `GH_TOKEN=${hidden} gh pr view` })
  const tool = skillRecord()!.tool
  expect([tool.startsWith('Bash GH_TOKEN='), tool.includes(hidden.slice(0, 8))]).toEqual([true, false])
  await $.tool.call({ tool: 'Bash', command: 'git status', agentId: 'agent-1' })
  expect(skillRecord()!.tool).toBe(tool)
  await startTurn($)
  expect(skillRecord()).toMatchObject({ name: 'quorum:run', tool: '' })
})

test('the first-word fallback records only a typed command skill', async ($, on) => {
  const skillRecord = skillRecords(on)
  submitWorld(on)
  world(on, repo('IN_REVIEW'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const said = (text: string, kind: 'composer' | 'bridge' | 'sdk' | 'task-notification' | 'scheduled-trigger' = 'composer', isMeta?: true) =>
    $.prompt.submit({ text, origin: { kind } as never, wait: false, ...(isMeta ? { isMeta } : {}) })

  let n = 0
  for (const kind of ['composer', 'bridge', 'sdk'] as const) {
    for (const text of ['quorum:plan x', '/quorum:plan x']) {
      await said(text, kind)
      const r = skillRecord()
      expect([kind, text, r?.name, r?.args]).toEqual([kind, text, 'quorum:plan', 'x'])
      expect(r!.n).toBeGreaterThan(n)
      n = r!.n
    }
  }
  const before = skillRecord()
  await said('quorum:build x', 'composer', true)
  await said('quorum:build x', 'task-notification')
  await said('quorum:build x', 'scheduled-trigger')
  await said('quorum:pipeline-laws x')
  await said('quorum:buildx x')
  await said('quorum:build-it x')
  await said('please run quorum:build x')
  expect(skillRecord()).toEqual(before)
})

test('prompt.submit records only an entered command, and a held one at its own turn', async ($, on) => {
  // A write of the skill atom throws while `fails` is set.
  let fails = false
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', { plugin: 'quorum', key: 'skill' }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<unknown>) => {
    if (fails) throw new Error('state.set: test')
    return next(e)
  })
  const skillRecord = skillRecords(on)
  const below = submitWorld(on)
  world(on, repo('IN_REVIEW'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // A dropped submission records nothing.
  below.drop = 'no'
  expect(await typed($, 'quorum:build', 'a')).toEqual({ drop: 'no' })
  expect(skillRecord()).toBeNull()
  below.drop = null

  // Typed over a running turn: nothing at Enter, and a live record stays; the next main turn.start records it.
  await typed($, 'quorum:build', 'b')
  const live = skillRecord()
  expect(live).toMatchObject({ name: 'quorum:build', args: 'b', state: 'live' })
  await typed($, 'quorum:plan', 'p1', 'turn-1')
  expect(skillRecord()).toEqual(live)
  await startTurn($)
  expect(skillRecord()).toMatchObject({ name: 'quorum:plan', args: 'p1', state: 'live' })

  // When its skill.prompt comes before the turn starts, that writes it, with the held arguments.
  await typed($, 'quorum:review-loop', 'r', 'turn-2')
  await skillPrompt($, 'quorum:review-loop')
  const fromSkill = skillRecord()
  expect(fromSkill).toMatchObject({ name: 'quorum:review-loop', args: 'r' })
  await startTurn($)
  expect(skillRecord()?.n).toBe(fromSkill!.n)

  // A second held submission replaces the first.
  await typed($, 'quorum:plan', 'one', 'turn-3')
  await typed($, 'quorum:build', 'two', 'turn-3')
  await startTurn($)
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', args: 'two' })

  // A held one is dropped when another submission starts the next main turn.
  await typed($, 'quorum:plan', 'h', 'turn-4')
  const kept = skillRecord()
  await $.prompt.submit({ text: 'hello', origin: { kind: 'composer' }, wait: false })
  await startTurn($)
  expect(skillRecord()).toEqual(kept)

  // The hook returns what next(e) returned, also when the atom's write throws. The kit's engine hands back a copy, so
  // the check is deep-equal: a context the bottom attached comes back whole.
  below.answer = { text: '/quorum:plan x', context: ['from below'] }
  fails = true
  const got = await typed($, 'quorum:plan', 'x')
  fails = false
  expect(got).toEqual({ text: '/quorum:plan x', context: ['from below'] })
  expect(skillRecord()).toEqual(kept)
})

test('the old skill hook\'s jobs run once per command', async ($, on) => {
  const below = submitWorld(on)
  const seen = world(on, repo('IN_REVIEW'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()

  // skill.prompt alone runs the jobs once: the pane opens, and the agent list is settled.
  let opened = quorumOpens(seen)
  let listed = seen.listed
  await skillPrompt($, 'quorum:plan')
  await settle()
  expect(quorumOpens(seen) - opened).toBe(1)
  const listedOnce = seen.listed - listed

  // A typed command seen by both hooks, skill.prompt inside prompt.submit's next(e): once.
  opened = quorumOpens(seen)
  listed = seen.listed
  below.inside = async () => { await skillPrompt($, 'quorum:plan'); await startTurn($) }
  await typed($, 'quorum:plan', 'x')
  await settle()
  expect([quorumOpens(seen) - opened, seen.listed - listed]).toEqual([1, listedOnce])

  // Two in a row: twice.
  opened = quorumOpens(seen)
  for (let i = 0; i < 2; i++) {
    below.inside = async () => { await skillPrompt($, 'quorum:plan') }
    await typed($, 'quorum:plan', 'x')
  }
  await settle()
  expect(quorumOpens(seen) - opened).toBe(2)

  // A dropped one: not at all.
  opened = quorumOpens(seen)
  below.drop = 'no'
  await typed($, 'quorum:plan', 'x')
  below.drop = null
  await settle()
  expect(quorumOpens(seen)).toBe(opened)
})

// ---- The band's badge and Next, drawn from the status, the rail, the running agent and the skill record

// A task's files at `status` with no pending finding, the same files with `extra` lines in state.md, and a running
// Quorum agent of `type` (its id `id`).
const at = (status: string, extra = '', more: Record<string, string> = {}): Record<string, string> => ({ ...repo(status), [STATE_MD]: calm(status).replace('---\n## Round 1', `${extra}---\n## Round 1`), ...more })
const spawnAgent = ($: Engine, id: string, type: string) =>
  $.agent.spawn({ tool_use_id: id, prompt: 'go', description: id, subagentType: type, parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
// The band at `columns`, `isWorking` as given: the badge's text and colour, every text, and the buttons.
async function bandBadge($: Engine, columns: number, isWorking = false) {
  const band = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: columns, isWorking }, surface: 'terminal' })
  const texts = await band.findAll({ type: 'Text' })
  const buttons = (await band.findAll({ type: 'Button' })).map(b => b.props.label)
  await band.unmount()
  return { badge: texts[0]?.text ?? '', color: texts[0]?.props.backgroundColor, texts: texts.map(x => x.text), buttons }
}
// The Now card's Next label at an 80-column pane (undefined for none).
async function nowNext($: Engine) {
  const d = await $.ui.mount(paneAt(80))
  const label = (await d.find({ type: 'Button', key: 'next' }))?.props.label
  await d.unmount()
  return label
}
// A world that answers a turn's start and end, the engine's agent spawn, and prompt.submit.
function badgeWorld(on: On, files: Record<string, string>) {
  const below = submitWorld(on)
  const seen = world(on, files)
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  return { seen, below }
}

test('the band never draws a secret from a tool call', async ($, on) => {
  const skillRecord = skillRecords(on)
  // Every value the dashboard stores, as written.
  const stored: string[] = []
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.set', { plugin: 'quorum' }, async (_: unknown, e: { value: unknown }, next: (e: unknown) => Promise<unknown>) => {
    stored.push(JSON.stringify(e.value))
    return next(e)
  })
  badgeWorld(on, at('BUILDING'))
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await typed($, 'quorum:build', '')
  await startTurn($)
  // The tokens are built here, so the repo's secret scan finds none in this file.
  const sk = 'sk-ant-' + 'api03-' + 'b'.repeat(40)
  const gh = 'ghp_' + 'c'.repeat(36)
  const drawn = async () => [...(await bandBadge($, 200)).texts, ...(await bandBadge($, 80)).texts].join('\n')
  const holdsNone = (text: string, secrets: string[]) => secrets.filter(s => text.includes(s))

  await $.tool.call({ tool: 'Bash', command: `curl -H "Authorization: Bearer ${sk}" https://api.example.test/v1` })
  let band = await drawn()
  // The trail is drawn: the tool and the start of its argument.
  expect(band).toContain('Bash curl')
  expect(holdsNone(band, ['sk-ant-', sk])).toEqual([])
  await $.tool.call({ tool: 'Bash', command: `export GH_TOKEN=${gh}` })
  band = await drawn()
  expect(band).toContain('Bash export GH_TOKEN=')
  expect(holdsNone(band, ['ghp_', gh])).toEqual([])
  expect(holdsNone(stored.join('\n'), ['sk-ant-', sk, 'ghp_', gh])).toEqual([])

  // A 10,000-character argument and wide characters: the row stays within the band.
  await $.tool.call({ tool: 'Bash', command: `echo ${'x'.repeat(10000)}` })
  for (const columns of [200, 110, 80]) expect((await bandRow($, columns)).width).toBeLessThanOrEqual(columns)
  expect(cellWidth(skillRecord()!.tool)).toBeLessThanOrEqual(200)
  await $.tool.call({ tool: 'Bash', command: `echo ${'表計算のエクスポート'.repeat(20)}` })
  for (const columns of [200, 110, 80]) expect((await bandRow($, columns)).width).toBeLessThanOrEqual(columns)

  // A tool's secret-named argument: neither the band nor the skill record holds its value.
  await $.tool.call({ tool: 'mcp__x__login', token: 'plain-value-123' } as never)
  expect(skillRecord()!.tool).toMatch(/^mcp__x__login /)
  expect(await drawn()).not.toContain('plain-value-123')
  expect(JSON.stringify(skillRecord())).not.toContain('plain-value-123')

  // An agent's description is masked in the agent list.
  await $.agent.spawn({ tool_use_id: 'b1', prompt: 'Fix round 1', description: 'fix it, Bearer eyJhbGciOiJIUzI1NiJ9.x.y', subagentType: 'quorum:builder', parentModel: 'claude-opus-5-5', provider: { plugin: 'quorum', tier: 'user' }, background: false, fork: false })
  const agentWrites = stored.filter(s => s.includes('fix it'))
  expect(agentWrites.length).toBeGreaterThan(0)
  expect(holdsNone(agentWrites.join('\n'), ['eyJhbGci'])).toEqual([])
})

test('the badge shows the words by width and the Task card keeps the status', async ($, on) => {
  // Four steps, step 1 built, a builder at work: step 2 of 4.
  const sliced = at('BUILDING', builtSteps(1), { [PLAN]: planMd(4) })
  const files: Record<string, string> = { ...sliced }
  badgeWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await spawnAgent($, 'b1', 'quorum:builder')
  // The long form from 110 columns, the short one under.
  for (const [columns, badge] of [[140, ' building 2/4 '], [110, ' building 2/4 '], [109, ' build 2/4 '], [100, ' build 2/4 ']] as const) {
    const drawn = await bandBadge($, columns)
    expect([columns, drawn.badge]).toEqual([columns, badge])
    expect(drawn.texts.some(x => /\bBUILDING\b/.test(x))).toBe(false)
  }
  // The Task card still shows the status.
  const pane = await $.ui.mount(paneAt(60))
  expect(await boxText(pane, 'header')).toContain('BUILDING')
  await pane.unmount()
  // Running in the accent colour, ready in amber, halted in red.
  expect((await bandBadge($, 140)).color).toBe('claude')
  await endTurn($, 'answer', 'b1')
  await reload($, files, { ...at('BUILDING'), [STATE_MD]: calm('BUILDING').replace('base_sha: abc123\n', '') })
  expect(await bandBadge($, 140)).toMatchObject({ badge: ' ready to build ', color: 'warning' })
  await reload($, files, at('HALTED'))
  expect(await bandBadge($, 140)).toMatchObject({ color: 'error' })
  expect((await bandBadge($, 140)).badge).toMatch(/^ halted · /)
  // A map session keeps its own badge: the test "in a map session the band shows a MAP badge with the phase dots".
})


test("a running agent's role picks the word within the stage", async ($, on) => {
  const files: Record<string, string> = at('SPECCING')
  badgeWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const sliced = at('BUILDING', builtSteps(1), { [PLAN]: planMd(4) })
  const unsliced = at('BUILDING', '', { [PLAN]: planMd(2) })
  const blindRun1 = { ...at('BLIND-TEST'), [STATE_MD]: calm('BLIND-TEST').replace('blind_runs: 0', 'blind_runs: 1') }
  // Requirement 8's roles, each at a status where it runs, plan and diff modes alike: the long form at 140 columns.
  const ROLES: [Record<string, string>, string, string][] = [
    [at('SPECCING'), 'researcher', 'researching'],
    [at('SPECCING'), 'source-verifier', 'researching'],
    [at('SPECCING'), 'spec-reviewer', 'spec review'],
    [at('PLANNING'), 'planner', 'planning'],
    [at('PLANNING'), 'code-reviewer', 'plan review · round 2'],
    [at('PLANNING'), 'pattern-auditor', 'plan review · round 2'],
    [at('PLANNING'), 'docs-auditor', 'plan review · round 2'],
    [at('PLANNING'), 'security-reviewer', 'plan review · round 2'],
    [at('PLANNING'), 'a11y-auditor', 'plan review · round 2'],
    [at('PLANNING'), 'verifier-voter', 'plan review · round 2'],
    [at('IN_REVIEW'), 'code-reviewer', 'reviewing · round 2'],
    [at('IN_REVIEW'), 'pattern-auditor', 'reviewing · round 2'],
    [at('IN_REVIEW'), 'docs-auditor', 'reviewing · round 2'],
    [at('IN_REVIEW'), 'security-reviewer', 'reviewing · round 2'],
    [at('IN_REVIEW'), 'a11y-auditor', 'reviewing · round 2'],
    [at('IN_REVIEW'), 'verifier-voter', 'voting · round 2'],
    [at('IN_REVIEW'), 'builder', 'fixing · round 2'],
    [sliced, 'builder', 'building 2/4'],
    [unsliced, 'builder', 'building'],
    [at('BUILDING'), 'prover', 'proving'],
    [at('CONVERGED'), 'prover', 'final proof'],
    [at('BLIND-TEST'), 'prover', 'final proof'],
    [at('READY'), 'prover', 'final proof'],
    [at('AWAITING-HUMAN'), 'prover', 'final proof'],
    [blindRun1, 'blind-user', 'blind test 1'],
    [blindRun1, 'a11y-auditor', 'blind test 1'],
    [blindRun1, 'security-reviewer', 'blind test 1'],
    [at('BUILDING'), 'blind-user', 'early blind test'],
    [at('BUILDING'), 'a11y-auditor', 'early blind test'],
    [at('BUILDING'), 'security-reviewer', 'early blind test'],
    [at('BLIND-TEST'), 'friction-triager', 'triaging'],
    [at('READY'), 'pr-writer', 'drafting PR'],
    // A role not in the list: the stage verb.
    [at('SPECCING'), 'grilling-coach', 'speccing'],
  ]
  let n = 0
  for (const [task, type, word] of ROLES) {
    await reload($, files, task)
    const id = `a${++n}`
    await spawnAgent($, id, `quorum:${type}`)
    expect([type, (await bandBadge($, 140)).badge]).toEqual([type, ` ${word} `])
    await endTurn($, 'answer', id)
  }

  // A live record, a main turn running and no agent: the stage verb, and beside it the turn's last tool call, cut to
  // the band's width.
  await reload($, files, at('SPECCING'))
  await typed($, 'quorum:spec-and-eval', 'x')
  await startTurn($)
  expect((await bandBadge($, 140)).badge).toBe(' speccing ')
  expect((await bandRow($, 140)).texts).not.toContain('Write .tasks/x/rd.md')
  await $.tool.call({ tool: 'Write', file_path: '.tasks/x/rd.md', content: 'x' })
  expect((await bandRow($, 140)).texts).toContain('Write .tasks/x/rd.md')
  await $.tool.call({ tool: 'Bash', command: `grep -rn "Export customers as CSV" ${'src/a-long-folder-name/'.repeat(4)}` })
  const narrow = await bandRow($, 80)
  const trail = narrow.texts.find(x => x.startsWith('Bash grep')) ?? ''
  expect(trail).toMatch(/…$/)
  expect(narrow.width).toBeLessThanOrEqual(80)
  // The turn ends at an unfinished Spec: paused. The next turn resumes it with no tool call yet: the verb alone.
  await endTurn($)
  expect((await bandBadge($, 140)).badge).toBe(' Spec · paused ')
  await startTurn($)
  const resumed = await bandRow($, 140)
  expect(resumed.texts[0]).toBe(' speccing ')
  expect(resumed.texts.some(x => /^(Bash|Write) /.test(x))).toBe(false)
})

test('a turn end pauses an unfinished stage and ends a finished one', async ($, on) => {
  const skillRecord = skillRecords(on)
  const reading = heldReads(on, 'task')
  const files: Record<string, string> = at('BUILDING')
  const { seen } = badgeWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const badge = async () => (await bandBadge($, 140)).badge

  // An unfinished Build: the turn's end pauses the record, the next turn's start makes it live, and its end pauses
  // it again.
  await typed($, 'quorum:build', '')
  await startTurn($)
  expect(await badge()).toBe(' building ')
  await endTurn($)
  expect([skillRecord()?.state, await badge()]).toEqual(['paused', ' Build · paused '])
  await startTurn($)
  expect([skillRecord()?.state, await badge()]).toEqual(['live', ' building '])
  await endTurn($)
  expect([skillRecord()?.state, await badge()]).toEqual(['paused', ' Build · paused '])

  // A Quorum agent still at work at the turn's end: the record stays live.
  await startTurn($)
  await spawnAgent($, 'b1', 'quorum:builder')
  seen.live = ['b1']
  seen.listedAs = { b1: { type: 'quorum:builder' } }
  await endTurn($)
  expect(skillRecord()?.state).toBe('live')
  seen.live = []
  await endTurn($, 'answer', 'b1')

  // A finished Build (its proof all PASS): the turn's end ends the record.
  await reload($, files, { ...at('BUILDING'), '.tasks/export-csv/proof-build.md': proofWith([1, 2, 3]) })
  await typed($, 'quorum:build', '')
  await startTurn($)
  await endTurn($)
  expect([skillRecord()?.state, await badge()]).toEqual(['ended', ' ready to simplify '])
  // A main turn's start with no record and no held submission changes nothing.
  await startTurn($)
  expect(await badge()).toBe(' ready to simplify ')
  await endTurn($)

  // A plan waiting on approval ends the record, so the next turn's start leaves `approve the plan`.
  await reload($, files, { ...at('PLANNING'), [STATE_MD]: calm('PLANNING').replace('plan_rounds: 2', 'plan_rounds: 1'), [PLAN]: planMd(3) })
  await typed($, 'quorum:plan', '')
  await startTurn($)
  await endTurn($)
  expect(skillRecord()?.state).toBe('ended')
  await startTurn($)
  expect(await badge()).toBe(' approve the plan ')
  await endTurn($)

  // quorum:retro at MERGED ends: `merged`, with its Next.
  await reload($, files, at('MERGED'))
  await typed($, 'quorum:retro', '')
  await startTurn($)
  await endTurn($)
  expect(skillRecord()?.state).toBe('ended')
  expect(await bandBadge($, 140)).toMatchObject({ badge: ' merged ', color: 'success', buttons: ['▶ /quorum:retro', 'Dashboard'] })

  // The race: a turn's end owns the live quorum:plan record (Plan active: a plan.md, no round yet). While its refresh
  // is held, the next turn starts and quorum:build writes a newer live record, which the end leaves as it is.
  await reload($, files, { ...at('PLANNING'), [STATE_MD]: calm('PLANNING').replace('plan_rounds: 2', 'plan_rounds: 0'), [PLAN]: planMd(3) })
  await typed($, 'quorum:plan', '')
  await startTurn($)
  const owned = skillRecord()
  expect(owned).toMatchObject({ name: 'quorum:plan', state: 'live' })
  reading.isArmed = true
  const ending = endTurn($)
  for (let i = 0; i < 100 && reading.release === null; i++) await settle()
  expect(reading.release).not.toBeNull()
  await startTurn($)
  await typed($, 'quorum:build', '')
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', state: 'live' })
  reading.release?.()
  await ending
  await settle()
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', state: 'live' })
})

test('the badge follows the records, not isWorking', async ($, on) => {
  const skillRecord = skillRecords(on)
  // Until `seeded` is null, each read of the skill atom answers it, as a record a previous load of the module stored.
  let seeded: SkillRecord | null = { name: 'quorum:build', args: '', at: 0, n: 7, session: 'sess-a', state: 'live', tool: '' }
  type Read = { value: { value: unknown; version: number } }
  const register = on as unknown as (event: string, matcher: unknown, hook: unknown) => void
  register('state.get', { plugin: 'quorum', key: 'skill' }, async (_: unknown, e: unknown, next: (e: unknown) => Promise<Read>) => {
    const r = await next(e)
    return seeded === null ? r : { value: { value: { shape: 'skill-1', value: seeded }, version: r.value.version } }
  })
  const files: Record<string, string> = at('BUILDING')
  const { seen } = badgeWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })

  // The stored record is read back: `building`, with no hook event before the band.
  expect((await bandBadge($, 140)).badge).toBe(' building ')
  // Another session's live record leaves this band alone: no record, so the active Build reads paused.
  seeded = { ...seeded, session: 'sess-b' }
  expect((await bandBadge($, 140)).badge).toBe(' Build · paused ')
  seeded = null
  expect((await bandBadge($, 140)).badge).toBe(' Build · paused ')

  // No record and isWorking true: the ready word, with Next hidden.
  await reload($, files, { ...at('BUILDING'), [STATE_MD]: calm('BUILDING').replace('base_sha: abc123\n', '') })
  expect(await bandBadge($, 140, true)).toMatchObject({ badge: ' ready to build ', buttons: ['Dashboard'] })
  expect(await bandBadge($, 140, false)).toMatchObject({ badge: ' ready to build ', buttons: ['▶ /quorum:build', 'Dashboard'] })

  // A record written through prompt.submit is the atom's.
  await reload($, files, at('BUILDING'))
  await typed($, 'quorum:build', '')
  expect(skillRecord()).toMatchObject({ name: 'quorum:build', state: 'live', session: 'sess-a' })
  expect((await bandBadge($, 140)).badge).toBe(' building ')
  await startTurn($)
  await endTurn($)
  // A main turn's start in another session leaves this session's paused record paused.
  expect(skillRecord()).toMatchObject({ state: 'paused', session: 'sess-a' })
  seen.session = 'sess-b'
  await startTurn($)
  expect(skillRecord()).toMatchObject({ state: 'paused', session: 'sess-a' })
  seen.session = 'sess-a'
  await endTurn($)

  // A background Quorum agent with isWorking false: the agent's word.
  await spawnAgent($, 'p1', 'quorum:prover')
  expect((await bandBadge($, 140, false)).badge).toBe(' proving ')
  await endTurn($, 'answer', 'p1')
})

test('Next shows only on ready, sign-off and halted moments', async ($, on) => {
  const files: Record<string, string> = at('BUILDING')
  const { seen } = badgeWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // The band's Next and the Now card's, with what a press of the band's fills.
  const nexts = async () => {
    const band = await bandBadge($, 140)
    return { badge: band.badge, band: band.buttons.filter(b => b !== 'Dashboard'), now: await nowNext($) }
  }
  const press = async () => {
    const band = await $.ui.mount(bandAt(140))
    await band.press({ key: 'next' })
    await settle()
    await band.unmount()
    return seen.filled[seen.filled.length - 1]
  }
  const toBuild = { ...at('BUILDING'), [STATE_MD]: calm('BUILDING').replace('base_sha: abc123\n', '') }
  // Each moment with a Next, and the command it fills.
  const SHOWN: [Record<string, string>, string, string][] = [
    [{ ...at('PLANNING'), [STATE_MD]: calm('PLANNING').replace('plan_rounds: 2', 'plan_rounds: 0') }, ' ready to plan ', '/quorum:plan'],
    [toBuild, ' ready to build ', '/quorum:build'],
    [{ ...at('BUILDING'), '.tasks/export-csv/proof-build.md': proofWith([1, 2, 3]) }, ' ready to simplify ', '/quorum:simplify-diff'],
    [readyForReview(), ' ready for review ', '/quorum:review-loop'],
    [at('READY'), ' ready to draft PR ', '/quorum:pr-draft'],
    [at('DRAFT-AWAITING-VISUAL-SIGNOFF'), ' sign off the mockup ', '/quorum:plan'],
    [at('HALTED'), ' halted · Spec ', '/quorum:spec-and-eval --redesign export-csv'],
    [at('MERGED'), ' merged ', '/quorum:retro'],
  ]
  for (const [task, badge, command] of SHOWN) {
    await reload($, files, task)
    expect(await nexts()).toEqual({ badge, band: [`▶ ${command}`], now: `▶ Next: ${command}` })
    expect(await press()).toBe(`${command} `)
  }
  // Never on your review, a paused stage, ESCALATED or failing checks.
  const HIDDEN: [Record<string, string>, string][] = [
    [{ ...at('AWAITING-HUMAN'), '.tasks/export-csv/pr.md': '# Export customers as CSV\n\nThe PR.\n' }, ' review the PR '],
    [at('IN_REVIEW'), ' Review · paused '],
    [at('ESCALATED'), ' escalated · Review '],
    [{ ...at('BUILDING'), '.tasks/export-csv/proof-build.md': proofWith([1, 2], [3]) }, ' Build · checks failing '],
  ]
  for (const [task, badge] of HIDDEN) {
    await reload($, files, task)
    expect(await nexts()).toEqual({ badge, band: [], now: undefined })
  }

  // Hidden while an agent runs, while the record is live, and while isWorking.
  await reload($, files, toBuild)
  await spawnAgent($, 'b1', 'quorum:builder')
  expect(await nexts()).toMatchObject({ band: [], now: undefined })
  await endTurn($, 'answer', 'b1')
  expect((await nexts()).band).toEqual(['▶ /quorum:build'])
  expect((await bandBadge($, 140, true)).buttons).toEqual(['Dashboard'])
  // A main turn's start hides the Now card's Next too, and its end shows it again.
  await startTurn($)
  expect(await nowNext($)).toBeUndefined()
  await endTurn($)
  expect(await nowNext($)).toBe('▶ Next: /quorum:build')
  await typed($, 'quorum:build', '')
  expect(await nexts()).toMatchObject({ badge: ' building ', band: [], now: undefined })
  await startTurn($)
  await endTurn($)

  // A standalone review's code-reviewer leaves a READY task's badge and Next alone.
  await reload($, files, { ...at('READY'), '.tasks/review-pr-12/state.md': reviewState('REVIEWING') })
  await typed($, 'quorum:review', '')
  await spawnAgent($, 'r1', 'quorum:code-reviewer')
  expect(await nexts()).toEqual({ badge: ' ready to draft PR ', band: ['▶ /quorum:pr-draft'], now: '▶ Next: /quorum:pr-draft' })
  await endTurn($, 'answer', 'r1')
})

test("a stopped run's Next never carries --yes from the marker", async ($, on) => {
  const files = builtRun(`${RUN_SINCE}until build\nyes\n`)
  const { seen } = runWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await startTurn($)
  await endTurn($, 'error')
  expect((await bandRow($, 140)).buttons).toEqual(['▶ /quorum:run --until build', 'Dashboard'])
  expect(await nowNext($)).toBe('▶ Next: /quorum:run --until build')
  const band = await $.ui.mount(bandAt(140))
  await band.press({ key: 'next' })
  await settle()
  await band.unmount()
  expect(seen.filled).toEqual(['/quorum:run --until build '])
})

// ---- Your move above a question, and the Now card while a question is open

const YOUR_MOVE = /^◆ your move · /
// A plan whose frame the terminal's cut leaves at exactly 12 rows (the Approach on one row), so the your-move line
// makes it give up one more.
const FULL_FRAME: FrameFix = { approach: 'Three steps. The route first, then the writer and the header row.', decide: [LONG_DECIDE, LONG_DECIDE], risk: 'Slow.' }

test('a question during a Quorum command draws your move above the dialog', async ($, on) => {
  const held = heldQuestions(on)
  const files = frameRepo(FULL_FRAME)
  badgeWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  // The dialog as drawn while a main-session question is open; the question is answered after.
  const asking = async (o: { source?: string | null; questions?: unknown[] } = {}) => {
    const asked = ask($)
    await settle()
    const f = await frameAt($, 'terminal', o)
    held.answer()
    await asked
    return f
  }
  const OTHER = { source: null }

  // No skill record: the frame alone, no line, filling the 12 rows.
  let f = await asking()
  expect(f.rows[0]?.startsWith('Quorum · plan for export-csv')).toBe(true)
  expect(f.rows.filter(r => YOUR_MOVE.test(r))).toEqual([])
  expect(f.lines).toBe(12)

  // A live record but no question open: no line.
  await typed($, 'quorum:plan', '')
  f = await frameAt($, 'terminal')
  expect(f.rows.filter(r => YOUR_MOVE.test(r))).toEqual([])

  // The plan approval: the line first, bold in warning, then the frame cut so both fit 12 terminal rows.
  f = await asking()
  expect(f.rows[0]).toBe('◆ your move · approve the plan')
  expect([f.kids[0]?.type, f.kids[0]?.props?.color, f.kids[0]?.props?.bold]).toEqual(['Text', 'warning', true])
  expect(f.rows[1]?.startsWith('Quorum · plan for export-csv')).toBe(true)
  expect(f.rows.filter(r => r.startsWith('? Decide'))).toHaveLength(2)
  expect(f.lines).toBeLessThanOrEqual(12)
  // The line holds no Button and nothing that takes the focus: the dialog, the one engine node and the last child,
  // keeps its keys.
  expect(f.all.filter(e => ['Button', 'Input', 'Select', 'Client'].includes(e.type ?? '') || e.props?.autoFocus !== undefined)).toEqual([])
  expect(f.engines).toBe(1)
  expect(f.kids.at(-1)?.type).toBe('engine')

  // Any other question: the line alone above the dialog.
  f = await asking(OTHER)
  expect(f.rows).toEqual(['◆ your move · answer below'])
  expect(f.kids.map(k => k.type)).toEqual(['Text', 'engine'])

  // At DRAFT-AWAITING-VISUAL-SIGNOFF: sign off the mockup.
  files[STATE_MD] = state('DRAFT-AWAITING-VISUAL-SIGNOFF')
  await rereadTask($)
  f = await asking(OTHER)
  expect(f.rows).toEqual(['◆ your move · sign off the mockup'])

  // Once the turn ends the record is no longer live: the engine's dialog alone.
  await startTurn($)
  await endTurn($)
  f = await asking(OTHER)
  expect(f.root.type).toBe('engine')
})

// The Now card as the pane draws it at its default width (50 columns, a 46-cell tree): its border and its title line.
async function nowCard($: Engine) {
  const d = await $.ui.mount(ON_TERMINAL)
  const border = (await d.find({ type: 'Box', key: 'now' }))?.props.borderColor
  const title = (await d.findAll({ type: 'Text' })).find(x => x.text.startsWith('Now · '))?.text ?? ''
  await d.unmount()
  return { border, title }
}

test('the Now card turns amber while a question is open', async ($, on) => {
  // AskUserQuestion calls stay open until the test answers or fails them, oldest first.
  const open: { answer: () => void; fail: () => void }[] = []
  on('tool.call', { tool: 'AskUserQuestion' }, () => new Promise<{ result: Record<string, never> }>((resolve, reject) => {
    open.push({ answer: () => resolve({ result: {} }), fail: () => reject(new Error('the dialog failed')) })
  }))
  // PLANNING before its first round, where the title is longest.
  const files = { ...at('PLANNING'), [STATE_MD]: calm('PLANNING').replace('plan_rounds: 2', 'plan_rounds: 0') }
  badgeWorld(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  const calmCard = await nowCard($)
  expect(calmCard.border).toBe('claude')
  expect(calmCard.title).not.toContain('question open')
  const isAmber = async () => {
    const card = await nowCard($)
    expect(card.border).toBe('warning')
    // The words come first, so the end-of-line cut never takes them.
    expect(card.title.startsWith('Now · question open · ')).toBe(true)
  }

  // From the call until it returns.
  let asked = ask($)
  await settle()
  await isAmber()
  open.shift()?.answer()
  await asked
  expect(await nowCard($)).toEqual(calmCard)

  // Until it fails: the call ends with the error.
  const failed = ask($).then(() => 'answered', () => 'failed')
  await settle()
  await isAmber()
  open.shift()?.fail()
  expect(await failed).toBe('failed')
  expect(await nowCard($)).toEqual(calmCard)

  // Until the main turn's end, when Esc closed the dialog without a result.
  await startTurn($)
  asked = ask($)
  await settle()
  await isAmber()
  await endTurn($)
  expect(await nowCard($)).toEqual(calmCard)
  open.shift()?.answer()
  await asked
  expect(await nowCard($)).toEqual(calmCard)

  // A subagent's question changes nothing.
  asked = ask($, 'sub-1')
  await settle()
  expect(await nowCard($)).toEqual(calmCard)
  open.shift()?.answer()
  await asked
})

// ---- The four tabs open and close as one set

// Another plugin whose `/close <id>` closes that pane: its close reaches the dashboard's `ui.close` hooks, as the
// person's does.
const closer: Plugin = {
  name: 'closer',
  register: on => {
    on('command.run', { command: 'close' }, async ($, e) => {
      await $.ui.close({ id: e.args })
      return { text: '' }
    })
  },
}
// A close by hand of the pane `id`, through the closer plugin, then what the dashboard does after it. The kit's `$`
// has no `ui.close` of its own, so another plugin's close stands for the person's.
async function closeByHand($: Engine, id: string) {
  await $.command.run({ ...DASHBOARD_COMMAND, command: 'close', args: id })
  await settle()
  await settle()
}
// A press of the band's Dashboard button, drawn now.
async function pressDashboardButton($: Engine) {
  const band = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await band.press({ key: 'open' })
  await band.unmount()
  await settle()
}
// The plan skill's approval question, held open by heldQuestions until answered.
const askApproval = ($: Engine) => $.tool.call({
  tool: 'AskUserQuestion',
  questions: [{ question: 'Approve the plan?', header: 'Approve plan', options: [{ label: 'Approve', description: 'Approve it' }, { label: 'Revise', description: 'Revise it' }], multiSelect: false }],
  metadata: { source: 'quorum-plan-approval' },
})
// A command skill's prompt, as the engine expands it, then what its jobs open.
async function jobs($: Engine) {
  await skillPrompt($, 'quorum:plan')
  await settle()
}
// Each tab's open as the set makes it, `focus` on the first only.
const TABS = [
  { id: 'quorum-dashboard', title: 'Quorum' },
  { id: 'quorum-plan', title: 'Plan' },
  { id: 'quorum-agents', title: 'Agents' },
  { id: 'quorum-files', title: 'Files' },
]
const opensOf = (ids: string[], isFocused: boolean) => TABS.filter(t => ids.includes(t.id)).map((t, i) => ({ ...t, focus: isFocused && i === 0 ? true as const : undefined }))
const QAF = ['quorum-dashboard', 'quorum-agents', 'quorum-files']

test('the dashboard opens its tabs in the order Quorum, Plan, Agents, Files', { plugins: [closer] }, async ($, on) => {
  const marks = stateWrites(on, 'handclosed')
  const held = heldQuestions(on)
  on('skill.prompt', (_, e) => ({ text: e.text }))
  const files = planRepo()
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const to = async (status: string) => {
    files['.tasks/export-csv/state.md'] = state(status)
    await rereadTask($)
  }

  // At PLANNING, with every due tab up, the command closes them; run again, it opens the four in order, only
  // Quorum's open asking for focus.
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.up).toEqual([])
  let from = seen.panes.length
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.panes.slice(from)).toEqual(opensOf(SET_IDS, true))
  expect(seen.up).toEqual(SET_IDS)
  // Plan's open recorded its slug: a refresh at BUILDING keeps the pane, one at IN_REVIEW closes it.
  const shut = planCloses(seen)
  await to('BUILDING')
  expect(planCloses(seen)).toBe(shut)
  await to('IN_REVIEW')
  expect(planCloses(seen)).toBe(shut + 1)
  expect(seen.up).toEqual(QAF)
  // At IN_REVIEW the set is three tabs.
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.up).toEqual([])
  from = seen.panes.length
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.panes.slice(from)).toEqual(opensOf(QAF, true))

  // (a) The set opened at SPECCING, then a command skill at PLANNING: Plan opens in its place, Agents and Files
  // closing and reopening behind it with no hand-close mark, so the next command skill opens them again.
  await to('SPECCING')
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.up).toEqual([])
  await jobs($)
  expect(seen.up).toEqual(QAF)
  await to('PLANNING')
  await jobs($)
  expect(seen.up).toEqual(SET_IDS)
  expect(marks.filter(m => (m.value as string[]).some(id => id === 'quorum-agents' || id === 'quorum-files'))).toEqual([])
  from = seen.panes.length
  await jobs($)
  expect(seen.panes.slice(from).map(p => p.id)).toEqual(SET_IDS)

  // (b) All four up: a command skill and a plan question close nothing and leave the order as it is.
  const closes = seen.closes.length
  await jobs($)
  const asked = askApproval($)
  await settle()
  await settle()
  expect(seen.closes.slice(closes)).toEqual([])
  expect(seen.up).toEqual(SET_IDS)
  held.answer()
  await asked

  // (c) The person closes Plan, then presses the Plan button: Plan opens with focus in its place, and Agents and
  // Files reopen behind it with none.
  await closeByHand($, PLAN_ID)
  expect(seen.up).toEqual(QAF)
  from = seen.panes.length
  await pressPlan($)
  await settle()
  expect(seen.up).toEqual(SET_IDS)
  expect(seen.panes.slice(from)).toEqual([{ id: PLAN_ID, title: 'Plan', focus: true }, ...opensOf(['quorum-agents', 'quorum-files'], false)])

  // (d) The press reopens Agents and Files before it awaits their closes: the engine holds an open made after a
  // press's first await undrawn below 110 columns, with no tab (live-check.md). Closes that land after their reopens
  // are made good once they have: the tabs open again behind Plan.
  await closeByHand($, PLAN_ID)
  from = seen.panes.length
  const pane = await $.ui.mount(ON_TERMINAL)
  seen.closesHeld = true
  const pressed = pane.press({ key: 'plan-open' })
  await settle()
  expect(seen.panes.slice(from).map(p => p.id)).toEqual([PLAN_ID, 'quorum-agents', 'quorum-files'])
  seen.closesHeld = false
  seen.releaseCloses()
  await pressed
  await pane.unmount()
  await settle()
  await settle()
  expect(seen.up).toEqual(SET_IDS)

  // No other pane id is ever opened.
  expect(seen.panes.filter(p => !SET_IDS.includes(p.id))).toEqual([])
})

test('unasked opens skip a tab closed by hand', { plugins: [closer] }, async ($, on) => {
  on('skill.prompt', (_, e) => ({ text: e.text }))
  const files = planRepo()
  const seen = world(on, files)
  const to = async (status: string) => {
    files['.tasks/export-csv/state.md'] = state(status)
    await rereadTask($)
  }
  // A session start and a command skill each open the set, Plan in it at PLANNING, with no focus.
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(seen.panes).toEqual(opensOf(SET_IDS, false))
  let from = seen.panes.length
  await jobs($)
  expect(seen.panes.slice(from)).toEqual(opensOf(SET_IDS, false))

  // A close the dashboard makes itself (a refresh closing Plan past BUILDING) is no hand close: back at PLANNING the
  // next command skill opens Plan again.
  await to('IN_REVIEW')
  expect(seen.up).toEqual(QAF)
  await to('PLANNING')
  from = seen.panes.length
  await jobs($)
  expect(seen.panes.slice(from).map(p => p.id)).toContain(PLAN_ID)
  expect(seen.up).toEqual(SET_IDS)

  // The person closes Files: the next command skill opens the rest, not Files.
  await closeByHand($, 'quorum-files')
  expect(seen.up).toEqual(['quorum-dashboard', PLAN_ID, 'quorum-agents'])
  from = seen.panes.length
  await jobs($)
  expect(seen.panes.slice(from).map(p => p.id)).toEqual(['quorum-dashboard', PLAN_ID, 'quorum-agents'])
  expect(seen.up).toEqual(['quorum-dashboard', PLAN_ID, 'quorum-agents'])

  // The person closes Quorum: the next two command skills open nothing, and a session start opens the whole set.
  await closeByHand($, 'quorum-dashboard')
  expect(seen.up).toEqual([])
  from = seen.panes.length
  await jobs($)
  await jobs($)
  expect(seen.panes.slice(from)).toEqual([])
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(seen.panes.slice(from)).toEqual(opensOf(SET_IDS, false))
})

test('the command and the Dashboard button reopen missing tabs', { plugins: [closer] }, async ($, on) => {
  const written = planTabWrites(on)
  const held = heldQuestions(on)
  on('skill.prompt', (_, e) => ({ text: e.text }))
  const files: Record<string, string> = repo('IN_REVIEW')
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  expect(seen.up).toEqual(QAF)

  // Quorum up and Files closed by hand: the command opens only Files, and forgets its mark, so the next command skill
  // opens it again.
  await closeByHand($, 'quorum-files')
  let from = seen.panes.length
  const opened = await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.panes.slice(from)).toEqual(opensOf(['quorum-files'], true))
  expect(opened).toMatchObject({ text: expect.stringContaining('Files') })
  from = seen.panes.length
  await jobs($)
  expect(seen.panes.slice(from).map(p => p.id)).toContain('quorum-files')

  // Quorum closed by hand: the Dashboard button opens the whole set, Quorum first with focus, and (a) forgets every
  // mark, so the next command skill opens the set again.
  await closeByHand($, 'quorum-dashboard')
  expect(seen.up).toEqual([])
  from = seen.panes.length
  await pressDashboardButton($)
  expect(seen.panes.slice(from)).toEqual(opensOf(QAF, true))
  from = seen.panes.length
  await jobs($)
  expect(seen.panes.slice(from)).toEqual(opensOf(QAF, false))

  // Every due tab up: the button opens nothing new and closes nothing; the command closes every pane and says so.
  let closes = seen.closes.length
  from = seen.panes.length
  await pressDashboardButton($)
  expect(seen.panes.slice(from)).toEqual(opensOf(['quorum-dashboard'], true))
  expect(seen.closes.slice(closes)).toEqual([])
  const closed = await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(closed).toMatchObject({ text: expect.stringContaining('closed') })
  expect(seen.up).toEqual([])
  expect(seen.closes.slice(closes).map(c => c.id).sort()).toEqual([...SET_IDS].sort())

  // (b) Every due pane listed but held undrawn: the command opens them, Quorum's open with focus, closes nothing and
  // doesn't say closed; in the same state the button opens Agents and Files too.
  seen.up = [...QAF]
  seen.unplaced = [...QAF]
  closes = seen.closes.length
  from = seen.panes.length
  const unplaced = await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.panes.slice(from)).toEqual(opensOf(QAF, true))
  expect(seen.closes.slice(closes)).toEqual([])
  expect(unplaced).not.toMatchObject({ text: expect.stringContaining('closed') })
  seen.unplaced = [...QAF]
  from = seen.panes.length
  await pressDashboardButton($)
  expect(seen.panes.slice(from)).toEqual(opensOf(QAF, true))
  expect(seen.closes.slice(closes)).toEqual([])
  seen.unplaced = []

  // (c) At PLANNING with the four up, the person closes Agents, then the command: the tab row keeps the set's order.
  files['.tasks/export-csv/state.md'] = state('PLANNING')
  files['.tasks/export-csv/plan.md'] = PLAN_TAB
  await rereadTask($)
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.up).toEqual(SET_IDS)
  await closeByHand($, 'quorum-agents')
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.up).toEqual(SET_IDS)

  // (d) With a plan question open the person closes Quorum (Plan stays), then the command: Quorum goes before Plan.
  const asked = askApproval($)
  await settle()
  await closeByHand($, 'quorum-dashboard')
  expect(seen.up).toEqual([PLAN_ID])
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.up).toEqual(SET_IDS)

  // (e) The same, with Plan's close and open refused: Plan stays up, first, and its mark still reads up.
  await closeByHand($, 'quorum-dashboard')
  seen.refused = [PLAN_ID]
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  seen.refused = []
  expect(seen.up).toEqual([PLAN_ID, 'quorum-dashboard', 'quorum-agents', 'quorum-files'])
  expect(written.last()?.value?.isUp).toBe(true)
  held.answer()
  await asked
})

// A press of the button keyed `key` on the Quorum pane, mounted for it.
async function pressOn($: Engine, key: string) {
  const pane = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await pane.press({ key })
  await pane.unmount()
}
test("the Quorum tab's Agents and Files lines say a closed tab is closed and reopen it", { plugins: [closer] }, async ($, on) => {
  on('skill.prompt', (_, e) => ({ text: e.text }))
  const files: Record<string, string> = repo('IN_REVIEW')
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const line = async (key: string) => look($, p => boxText(p, key))
  expect(await line('summary:agents')).toBe('Agents tab  none has run yet')
  // A tab that is up has no button: a press in the pane can't show another tab.
  expect(await look($, p => p.find({ type: 'Button', key: 'open-quorum-agents' }))).toBeUndefined()
  expect(await look($, p => p.find({ type: 'Button', key: 'open-quorum-files' }))).toBeUndefined()

  // Agents closed by hand: its line says so and how to reopen it; a press of the line's tab name opens it, with focus,
  // and forgets its mark, so the next command skill opens it again.
  await closeByHand($, 'quorum-agents')
  expect(await line('summary:agents')).toMatch(/^Agents tab {2}closed, press to reopen · /)
  let from = seen.panes.length
  await pressOn($, 'open-quorum-agents')
  await settle()
  // Files, to its right, closes and reopens behind it, so the tab row keeps the set's order.
  expect(seen.panes.slice(from)[0]).toEqual(opensOf(['quorum-agents'], true)[0])
  expect(seen.up).toEqual(QAF)
  expect(await line('summary:agents')).toBe('Agents tab  none has run yet')
  await closeByHand($, 'quorum-files')
  expect(await line('summary:files')).toMatch(/^Files tab {2}closed, press to reopen · /)
  from = seen.panes.length
  await pressOn($, 'open-quorum-files')
  await settle()
  expect(seen.panes.slice(from)).toEqual(opensOf(['quorum-files'], true))
  await closeByHand($, 'quorum-agents')
  from = seen.panes.length
  await jobs($)
  expect(seen.panes.slice(from).map(p => p.id)).not.toContain('quorum-agents')
  await pressOn($, 'open-quorum-agents')
  await settle()
  from = seen.panes.length
  await jobs($)
  expect(seen.panes.slice(from).map(p => p.id)).toContain('quorum-agents')
})

test("the Quorum tab's Agents and Files lines offer a reopen for a tab held undrawn", { plugins: [closer] }, async ($, on) => {
  const files: Record<string, string> = repo('IN_REVIEW')
  const seen = world(on, files)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await settle()
  const line = async (key: string) => look($, p => boxText(p, key))
  // The engine lists Agents and Files but holds them undrawn, with no tab (live-check.md): each line reads closed and
  // its tab name is the button that opens it.
  seen.unplaced = ['quorum-agents', 'quorum-files']
  expect(await line('summary:agents')).toMatch(/^Agents tab {2}closed, press to reopen · /)
  expect(await line('summary:files')).toMatch(/^Files tab {2}closed, press to reopen · /)
  expect(await look($, p => p.find({ type: 'Button', key: 'open-quorum-agents' }))).toBeDefined()
  const from = seen.panes.length
  await pressOn($, 'open-quorum-agents')
  await settle()
  expect(seen.panes.slice(from)[0]).toEqual(opensOf(['quorum-agents'], true)[0])
  expect(await line('summary:agents')).toBe('Agents tab  none has run yet')
})

test('closing Quorum closes the other tabs, and Plan only without a plan question', { plugins: [closer] }, async ($, on) => {
  const written = planTabWrites(on)
  const held = heldQuestions(on)
  const files = planRepo()
  const seen = world(on, files)
  const reopen = async () => {
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await settle()
    await settle()
    expect(seen.up).toEqual(SET_IDS)
  }
  await reopen()
  expect(written.last()?.value?.isUp).toBe(true)

  // The person closes Quorum: Agents, Files and Plan close too, and the Plan mark reads down.
  await closeByHand($, 'quorum-dashboard')
  expect(seen.up).toEqual([])
  expect(seen.closes.map(c => c.id).sort()).toEqual([...SET_IDS].sort())
  expect(written.last()?.value?.isUp).toBe(false)

  // With the plan approval question open at PLANNING, Plan stays up.
  await reopen()
  let asked = askApproval($)
  await settle()
  await closeByHand($, 'quorum-dashboard')
  expect(seen.up).toEqual([PLAN_ID])
  held.answer()
  await asked

  // Asked and answered: the question is over, so Plan closes with Quorum.
  await reopen()
  asked = askApproval($)
  await settle()
  held.answer()
  await asked
  await closeByHand($, 'quorum-dashboard')
  expect(seen.up).toEqual([])

  // The command's close does the same, each pane closed by the command itself; with a question open Plan stays.
  await reopen()
  let closes = seen.closes.length
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.up).toEqual([])
  expect(seen.closes.slice(closes).map(c => c.id).sort()).toEqual([...SET_IDS].sort())
  await reopen()
  asked = askApproval($)
  await settle()
  await $.command.run(DASHBOARD_COMMAND)
  await settle()
  expect(seen.up).toEqual([PLAN_ID])
  held.answer()
  await asked

  // A close of Agents, Files or Plan closes only that pane.
  for (const id of ['quorum-agents', 'quorum-files', PLAN_ID]) {
    await reopen()
    closes = seen.closes.length
    await closeByHand($, id)
    expect(seen.closes.slice(closes).map(c => c.id)).toEqual([id])
    expect(seen.up).toEqual(SET_IDS.filter(x => x !== id))
  }
})

// Blind test 2: only the Plan card named a key to move between tabs, and the person found no way to close one tab.
// Each tab draws its own keys line (tabKeysHint, whose words tabs.test.ts checks), dim and wrapped whole: Quorum's,
// whose ctrl+x x closes the dashboard, on the Quorum tab, and each other tab's on that tab.
test('every tab names the keys to reach a tab and to close one', async ($, on) => {
  const files = planRepo()
  world(on, files)
  on('process.run', () => { throw new Error('gh: command not found') })
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: e.tool_use_id }))
  const start = async () => {
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await settle()
  }
  // The hint's lines on a pane at `columns`: each a dim Text in its own `tab-keys-<n>` Box (`planrow:tab-keys-<n>` in
  // the Plan pane, whose rows are all `planrow:` Boxes).
  const keysOn = async (at: (columns: number) => Parameters<Engine['ui']['mount']>[0], columns: number) => {
    const d = await $.ui.mount(at(columns))
    const boxes = (await d.findAll({ type: 'Box' })).filter(b => /^(planrow:)?tab-keys-/.test(b.key ?? ''))
    const texts = (await d.findAll({ type: 'Text' })).filter(t => t.props.dimColor === true)
    await d.unmount()
    return { lines: boxes.map(b => b.text), isDim: boxes.every(b => texts.some(t => t.text === b.text)) }
  }
  const quorumAt = (columns: number) => ({ ...ON_TERMINAL, props: { ...ON_TERMINAL.props, bodyColumns: columns } })
  const check = async (what: string, at: (columns: number) => Parameters<Engine['ui']['mount']>[0], id: string) => {
    for (const columns of [38, 120]) {
      const { lines, isDim } = await keysOn(at, columns)
      expect({ what, columns, hint: lines.join(' '), isDim }).toEqual({ what, columns, hint: tabKeysHint(id), isDim: true })
      expect({ what, columns, wide: lines.filter(l => cellWidth(l) > columns) }).toEqual({ what, columns, wide: [] })
    }
  }
  await start()
  await check('Quorum, a task', quorumAt, 'quorum-dashboard')
  await check('Plan', planPaneAt, PLAN_ID)
  await check('Agents, none run', agentsAt, 'quorum-agents')
  await check('Files, a task', filesAt, 'quorum-files')
  await spawnPrompted($, 'a1', 'quorum:code-reviewer', 'Persona: Logic & Edge-Case Hunter. Task: export-csv.')
  await check('Agents, one running', agentsAt, 'quorum-agents')
  // With no task on show.
  for (const k of Object.keys(files)) delete files[k]
  files['.git/HEAD'] = 'ref: refs/heads/main\n'
  await start()
  await check('Quorum, no task', quorumAt, 'quorum-dashboard')
  await check('Files, no task', filesAt, 'quorum-files')
})
