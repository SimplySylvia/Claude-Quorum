import { expect, test } from 'claude-code/testing'

import { callOf, headsOf, lensOf, modelWord, readsOf, reportPathOf, secs, whereOf } from '../../hooks/dashboard/model/agents'
import { MASKED } from '../../hooks/dashboard/model/mask'

// A token shaped like a GitHub one is assembled at run time, so this file holds none for a secret scan.
const GH = ['ghp_', 'a'.repeat(36)].join('')

test('the report path rule keeps only the paths report_path_ok keeps', () => {
  // The rows follow report_path_ok in hooks/report-scope.sh: under .tasks/, no `:`, `//`, `/.` or `./` in the rest,
  // and not rd.md, eval.md or state.md in any case. The line pick follows hooks/save-report.sh.
  const rows: { prompt: string; out: string }[] = [
    { prompt: 'Review it.\nReport file: .tasks/x/review/logic.md', out: '.tasks/x/review/logic.md' },
    { prompt: 'Report file: .tasks\\x\\a.md', out: '.tasks/x/a.md' },
    { prompt: 'Report file: ../etc/passwd', out: '' },
    { prompt: 'Report file: C:/x/.tasks/a.md', out: '' },
    { prompt: 'Report file: .tasks/x/rd.md', out: '' },
    { prompt: 'Report file: .tasks/x/EVAL.md', out: '' },
    { prompt: 'Report file: .tasks/x/state.md', out: '' },
    { prompt: 'Report file: .tasks/a/.h.md', out: '' },
    { prompt: 'Report file: .tasks/a./b.md', out: '' },
    { prompt: 'Report file: .tasks//a.md', out: '' },
    { prompt: 'Report file: .tasks/a:b.md', out: '' },
    { prompt: 'Report file: .tasks/../a.md', out: '' },
    { prompt: 'Report file: .tasks/a/one.md\nmore\nReport file: .tasks/a/two.md \t\r\n', out: '.tasks/a/two.md' },
    { prompt: 'No report line here.', out: '' },
    { prompt: 'See the Report file: .tasks/a/b.md line', out: '' },
  ]
  for (const row of rows) expect({ prompt: row.prompt, out: reportPathOf(row.prompt) }).toEqual(row)
})

test("a report path names the stage and round its agent's work belongs to", () => {
  // The paths are the stages' `Report file:` lines (skills/*/steps.md, skills/map/SKILL.md), filled in.
  const rows: { path: string; out: string }[] = [
    { path: '.tasks/export-csv/spec-review/feasibility.md', out: 'spec' },
    { path: '.tasks/export-csv/plan-review/round-2/logic.md', out: 'plan r2' },
    { path: '.tasks/export-csv/plan-review/round-1/votes.md', out: 'plan r1' },
    { path: '.tasks/export-csv/review/round-1/tests.md', out: 'code r1' },
    { path: '.tasks/export-csv/review/round-3/disputes.md', out: 'code r3' },
    { path: '.tasks/map-csv/tasks-review/round-1/architecture.md', out: 'tasks r1' },
    { path: '.tasks/review-pr-12/run-2/logic.md', out: 'run 2' },
    { path: '.tasks/export-csv/blind/early-2.md', out: 'early blind 2' },
    { path: '.tasks/export-csv/blind/early-triage-2.md', out: 'early blind 2' },
    { path: '.tasks/export-csv/blind/blind-1.md', out: 'blind 1' },
    { path: '.tasks/export-csv/blind/triage-1.md', out: 'blind 1' },
    { path: '.tasks/export-csv/blind/a11y-1.md', out: 'blind 1' },
    { path: '.tasks/map-csv/research/03.md', out: 'ticket 03' },
    { path: '.tasks/map-csv/research/03-facts.md', out: 'ticket 03' },
    { path: '.tasks/map-csv/review/03-feasibility.md', out: 'ticket 03' },
    // No stage or round in the path.
    { path: '.tasks/export-csv/plan.md', out: '' },
    { path: '.tasks/export-csv/review/builder.md', out: '' },
    { path: '', out: '' },
  ]
  for (const row of rows) expect({ path: row.path, out: whereOf(row.path) }).toEqual(row)
})

test('repeated row heads get their place among the repeats', () => {
  const rows: { heads: string[]; out: string[] }[] = [
    { heads: ['planner', 'Logic · plan r1', 'planner', 'Logic · code r1'], out: ['planner · #1', 'Logic · plan r1', 'planner · #2', 'Logic · code r1'] },
    { heads: ['a', 'b', 'a', 'a'], out: ['a · #1', 'b', 'a · #2', 'a · #3'] },
    { heads: ['a', 'b'], out: ['a', 'b'] },
    { heads: [], out: [] },
  ]
  for (const row of rows) expect({ heads: row.heads, out: headsOf(row.heads) }).toEqual(row)
})

test("a prompt's lens is its Lens word", () => {
  const rows: { prompt: string; out: string }[] = [
    // skills/research/steps.md's prompt line, filled in.
    { prompt: 'Research it.\nLens: `docs`. Sub-question: about x. Budget: 8 tool calls.\nGo.', out: 'docs' },
    { prompt: 'Lens: docs\nSub-question: about x.', out: 'docs' },
    { prompt: 'Persona: Logic. No lens.', out: '' },
  ]
  for (const row of rows) expect({ prompt: row.prompt, out: lensOf(row.prompt) }).toEqual(row)
})

test("a reviewer's Bash reads name the files of cat and git diff", () => {
  const rows: { command: string; paths: string[]; isAll: boolean }[] = [
    { command: 'cat a b', paths: ['a', 'b'], isAll: false },
    { command: 'cat -n a', paths: ['a'], isAll: false },
    { command: 'FOO=1 cat a && ls', paths: ['a'], isAll: false },
    { command: 'cat a 2>/dev/null', paths: ['a'], isAll: false },
    { command: 'cat a 2> /dev/null', paths: ['a'], isAll: false },
    { command: 'cat "a b"', paths: ['a b'], isAll: false },
    { command: 'git diff main -- x y', paths: ['x', 'y'], isAll: false },
    { command: 'git diff main hooks/a.ts', paths: ['hooks/a.ts'], isAll: false },
    { command: 'git diff hooks/a.ts', paths: ['hooks/a.ts'], isAll: false },
    { command: 'git diff main HEAD', paths: [], isAll: true },
    { command: 'git diff abc1234 def5678', paths: [], isAll: true },
    { command: 'git diff $(git merge-base HEAD main)', paths: [], isAll: true },
    { command: 'git diff main HEAD -- x', paths: ['x'], isAll: false },
    { command: '/usr/local/bin/git diff main -- x', paths: ['x'], isAll: false },
    { command: 'C:\\x\\git.exe diff main -- x', paths: ['x'], isAll: false },
    { command: 'git --no-pager diff a..b', paths: [], isAll: true },
    { command: 'git -C /r diff a..b', paths: [], isAll: true },
    { command: 'git diff --stat', paths: [], isAll: false },
    { command: 'ls | head', paths: [], isAll: false },
  ]
  for (const row of rows) {
    const got = readsOf({ name: 'Bash', input: { command: row.command } })
    expect({ command: row.command, paths: got.paths, isAll: got.isAll }).toEqual(row)
  }

  // Read, Grep and Glob name their file or folder; a Grep with no path names nothing.
  expect(readsOf({ name: 'Read', input: { file_path: '/tmp/a b/c.ts' } })).toEqual({ paths: ['/tmp/a b/c.ts'], isAll: false })
  expect(readsOf({ name: 'Grep', input: { pattern: 'x', path: 'hooks' } })).toEqual({ paths: ['hooks'], isAll: false })
  expect(readsOf({ name: 'Glob', input: { pattern: '*.ts', path: 'tests' } })).toEqual({ paths: ['tests'], isAll: false })
  expect(readsOf({ name: 'Grep', input: { pattern: 'x' } })).toEqual({ paths: [], isAll: false })
  expect(readsOf({ name: 'Edit', input: { file_path: 'a' } })).toEqual({ paths: [], isAll: false })
  expect(readsOf({ name: 'Bash', input: 'cat a' })).toEqual({ paths: [], isAll: false })
})

test("a call's tool keeps its name and its words are masked", () => {
  // The input's own `tool` key can't replace the tool's name.
  expect(callOf({ name: 'Read', input: { tool: 'Spoof', file_path: 'hooks/x.ts' } })).toEqual({ tool: 'Read', words: 'Read hooks/x.ts' })
  // An input that isn't an object gives the tool's name alone.
  expect(callOf({ name: 'Bash', input: 'cat a' })).toEqual({ tool: 'Bash', words: 'Bash' })
  const secret = callOf({ name: 'Bash', input: { command: `GITHUB_TOKEN=${GH} gh pr list` } })
  expect(secret.words.includes(GH)).toBe(false)
  expect(secret.words.includes(MASKED)).toBe(true)
  expect(callOf({ name: 'x'.repeat(60), input: {} }).tool).toBe(`${'x'.repeat(39)}…`)
})

// Blind test 2: a Bash call led by `cd "<worktree>" &&` showed only the path, cut, and not what the command does.
test("a Bash call's words drop its leading cd, so the command shows", () => {
  const dir = 'C:/Users/someone/AppData/Local/Temp/claude/worktrees/dashboard-engine-tabs'
  expect(callOf({ name: 'Bash', input: { command: `cd "${dir}" && cat CLAUDE.md` } }).words).toBe('Bash cat CLAUDE.md')
  expect(callOf({ name: 'Bash', input: { command: `cd ${dir}; cd 'sub dir' && git diff --stat` } }).words).toBe('Bash git diff --stat')
  // A cd with nothing after it, or one whose failure the command handles, is the command itself.
  expect(callOf({ name: 'Bash', input: { command: 'cd /repo' } }).words).toBe('Bash cd /repo')
  expect(callOf({ name: 'Bash', input: { command: 'cd /repo || exit 1' } }).words).toBe('Bash cd /repo || exit 1')
  // Only Bash's command loses it, and only at its start.
  expect(callOf({ name: 'Bash', input: { command: 'make && cd out && ls' } }).words).toBe('Bash make && cd out && ls')
  expect(callOf({ name: 'Grep', input: { pattern: 'cd a && b' } }).words).toBe('Grep cd a && b')
})

test('a model id reads as its family word', () => {
  const rows = [
    { id: 'claude-opus-5-5', out: 'opus' },
    { id: 'claude-sonnet-4-5-20250929', out: 'sonnet' },
    { id: 'claude-haiku-4-5', out: 'haiku' },
    { id: 'gpt-x', out: 'gpt-x' },
  ]
  for (const row of rows) expect({ id: row.id, out: modelWord(row.id) }).toEqual(row)
})

test('a span reads in whole seconds and never below zero', () => {
  expect([secs(42_400), secs(500), secs(0), secs(-3000)]).toEqual(['42s', '1s', '0s', '0s'])
})
