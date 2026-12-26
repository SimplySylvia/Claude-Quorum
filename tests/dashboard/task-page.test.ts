// The Quorum panel's pages as plain functions: what is read from a task's files, and which blocks each stage shows.

import { expect, test } from 'claude-code/testing'
import type { Home, HomeTask, Snapshot, Stage } from '../../types'
import { rowLines } from '../../hooks/dashboard/model/blocks'
import type { Block } from '../../hooks/dashboard/model/blocks'
import { folderBlocks, homeBlocks, homeTitle, mapProgress, parseCommands, parseRules, settingsOf, waitingOf } from '../../hooks/dashboard/model/home'
import { parseCarried, parseRecord, parseRequest, parseTried, sinceBlock, span, stageBlocks, taskPageOf } from '../../hooks/dashboard/model/task-page'
import type { PageFiles } from '../../hooks/dashboard/model/task-page'

const NONE: PageFiles = { request: null, rd: '', plan: '', state: '', record: '', notChecked: '', look: '', proofFinal: '', votes: '', outOfScope: '', work: [], drafts: [], blind: '', isEarly: false, triage: '', simplify: null, failed: '' }
const page = (f: Partial<PageFiles>) => taskPageOf('csv', { ...NONE, ...f })
const task = (o: Partial<Snapshot>) => ({
  slug: 'csv', status: 'BUILDING', risk: 'MEDIUM', isFast: false, planSteps: 0, builtSteps: 0, steps: [], files: null, planReviewRounds: [], rounds: [], codeView: null,
  rereview: [], spec: null, stopBlocks: 0, stopTimeouts: 0, marks: { hasSimplify: false }, ...o,
}) as unknown as Snapshot
const NAMES = ['Spec', 'Plan', 'Build', 'Review', 'Blind test', 'PR']
const at = (name: string): Stage[] => NAMES.map((n, i) => ({ name: n, state: i < NAMES.indexOf(name) ? 'done' : n === name ? 'active' : 'todo' }))
const keys = (bs: Block[]) => bs.map(b => b.key).join(' ')
const texts = (bs: Block[], key: string) => (bs.find(b => b.key === key)?.rows ?? []).map(r => [r.text, r.sub ?? '', r.right ?? ''].join('|'))
const show = (name: string, t: Partial<Snapshot>, f: Partial<PageFiles>) => stageBlocks(task(t), page(f), at(name), 0, 0)

test('the request is what the person wrote, without the answers saved under it', () => {
  expect(parseRequest('# Request\nadd a way to\nexport CSV\n\n## Answers\n- print it\n')).toBe('add a way to export CSV')
})

test('a record row with a bad time or no kind is skipped', () => {
  expect(parseRecord('# quorum-record 1\n1766700000\tstatus\t-\tPLANNING\nx\tstatus\ta\tb\n1766700001\n').length).toBe(1)
})

test('with no file read, a stage shows only what it knows', () => {
  expect(keys(show('Spec', {}, {}))).toBe('')
  expect(keys(show('Blind test', {}, {}))).toBe('')
  expect(keys(show('PR', {}, {}))).toBe('')
})

test('another task’s page is never drawn', () => {
  expect(stageBlocks(task({ slug: 'other' }), page({ request: 'x' }), at('Spec'), 0, 0).length).toBe(0)
})

test('Spec says what was asked, why it has its risk, and how to undo it', () => {
  const bs = show('Spec', {}, { request: 'add export', rd: '- **Risk tier:** MEDIUM. People run it.\n\n## Rollback plan (one step)\n<!-- x -->\nRevert the merge.\n' })
  expect(texts(bs, 'said')).toEqual(['“add export”||'])
  expect(texts(bs, 'risk')).toEqual(['People run it.||'])
  expect(texts(bs, 'undo')).toEqual(['Revert the merge.||'])
})

test('Plan lists what it asks, and "none" is no question', () => {
  const plan = '## At a glance\n- **Decide:** Keep the old writer? (recommended: no)\n\n## Checks changes\n- `tests/a.py`: one old test changes\n'
  expect(texts(show('Plan', { planReviewRounds: [{ n: 1, findings: { important: 3, nit: 0, preExisting: 0 }, candidates: 5 }, { n: 2, findings: null, candidates: null }] }, { plan }), 'drafts')).toEqual(['Draft 1||3 important', 'Draft 2||being read'])
  expect(texts(show('Plan', {}, { plan }), 'asks').map(t => t.split('|')[0])).toEqual(['Keep the old writer? (recommended: no)', 'Unlock tests/a.py'])
  expect(keys(show('Plan', {}, { plan: '## At a glance\n- **Decide:** none\n\n## Checks changes\n- none\n' }))).toBe('')
})

test('Build shows each step once, and never says checks passed when they were not confirmed', () => {
  const record = ['1766700000\tstep\t1\tabcdef1234\t2\tpass\t61', '1766700100\tstep\t2\t-\t1\tunconfirmed\t-', '1766700200\tstep\t1\tfedcba9876\t3\tpass\t240'].join('\n')
  const steps = [{ n: 1, title: 'Export', requirements: [], from: 1, to: 2 }, { n: 2, title: 'Tests', requirements: [], from: 3, to: 4 }]
  expect(texts(show('Build', { planSteps: 2, steps }, { record }), 'built')).toEqual(['1 Export|4m · 3 files · checks pass|fedcba9', '2 Tests|1 file · checks not confirmed|'])
})

test('a failed check shows its last lines only while the checks are failing', () => {
  expect(keys(show('Build', { stopBlocks: 1 }, { failed: 'a\nb\n' }))).toBe('failed after')
  expect(keys(show('Build', {}, { failed: 'a\nb\n' }))).toBe('after')
})

test('Review counts what was raised, set aside and kept, and says why', () => {
  const bs = show('Review', { rounds: [{ n: 1, findings: { important: 1, nit: 1, preExisting: 0 }, candidates: 7 }] }, { votes: 'DROP [NIT] a.py:1 — (c) style preference.\nKEEP x\n', outOfScope: 'DROP b.py:2 — out of scope: not in the diff\n' })
  expect(texts(bs, 'funnel').map(t => t.replace(/ *▇* *\|\|/, ' '))).toEqual(['Raised 7', 'Outside this change 1', 'Set aside 1', 'Kept 2'])
  expect(texts(bs, 'aside')).toEqual(['style preference.|a.py:1|'])
})

test('a try’s snags are counted by whose doing they are', () => {
  const t = parseTried('Goal: export\nResult: NOT REACHED\n\nBlockers:\n- BLOCKER: ran it — crash — a file\n\nFriction:\n- FRICTION: slow\n\nSteps:\n1. a → b\n2. c → d\n', 'CAUSED:\n- "x"\n\nCAUSED-LOW:\nnone\n\nRELATED:\n- "y"\n\nUNRELATED:\n- none\n', false)
  expect([t?.result, t?.stuck.length, t?.small.length, t?.steps, t?.caused, t?.near, t?.before].join(' ')).toBe('NOT REACHED 1 1 2 1 1 0')
})

test('the hand-off names where to look, what nobody checked and what nobody asked for', () => {
  const bs = show('PR', {}, { look: 'a.py:4: how it is made safe\n', notChecked: '2\topening it in Excel\n', proofFinal: 'Unrequested: none\n', state: '## Default taken\n- default: accepted · from: review\n- saved — a slow query\n' })
  expect(keys(bs)).toBe('look carried unchecked')
  expect(texts(bs, 'look')).toEqual(['a.py:4|how it is made safe|'])
  expect(texts(bs, 'carried')).toEqual(['a slow query||for you to judge'])
})

test('only the newest default taken counts', () => {
  expect(parseCarried('## Default taken\n- fixing: old\n\n## Round 2\n\n## Default taken\n- fixing: new\n').map(c => c.text)).toEqual(['new'])
})

test('"Since you left" needs half an hour away, a prompt to count from, and something that happened', () => {
  const p = page({ record: '1766700000\tstatus\tBUILDING\tIN_REVIEW\n' })
  const t = 1766700000_000
  expect(sinceBlock(p, 0, t + 1)).toBeNull()
  expect(sinceBlock(p, t - 60_000, t + 60_000)).toBeNull()
  expect(sinceBlock(p, t + 1, t + 9_000_000)).toBeNull()
  const b = sinceBlock(p, t - 3_600_000, t + 3_600_000)
  expect(b?.title).toBe('Since you left, 2h ago')
  expect(b?.rows[0]?.text).toBe('In review')
})

const DAY = 86_400_000
const other = (slug: string, status: string, changedAt: number): HomeTask => ({ slug, status, risk: 'LOW', worktree: '', changedAt, title: '' })
const home = (o: Partial<Home> = {}): Home => ({ tasks: [], maps: [], later: [], merged: 0, reports: [], setup: { hasChecks: true, hasReview: true, hasCommands: true, commands: [], rules: [] }, ...o })

test('home puts what needs the person first, and a day without a change reads as gone quiet', () => {
  const h = home({ tasks: [other('a', 'HALTED', 0), other('b', 'AWAITING-HUMAN', 0), other('c', 'BUILDING', 9 * DAY), other('d', 'PLANNING', 8 * DAY)] })
  expect(homeTitle(h)).toBe('Two things need you')
  const bs = homeBlocks(h, 9 * DAY)
  expect(keys(bs)).toBe('needs going quiet start')
  expect(bs[0]?.rows.map(r => r.button?.press.kind === 'fill' && r.button.press.command)).toEqual(['/quorum:spec-and-eval --redesign a', '/quorum:run b'])
  expect(bs[2]?.rows[0]?.sub).toBe('it stopped at Plan')
})

test('a task with a question is listed once, under its question, the oldest first', () => {
  const asks = (slug: string, status: string, question: string, since: string) => ({ ...other(slug, status, 9 * DAY), waiting: { question, since } })
  const h = home({ tasks: [asks('new', 'READY', 'Merge it?', '2026-12-26 09:00'), asks('old', 'PLANNING', 'Approve the plan?', '2026-12-25 22:10'), other('c', 'BUILDING', 9 * DAY)] })
  expect(homeTitle(h)).toBe('Two things need you')
  const bs = homeBlocks(h, 9 * DAY)
  expect(keys(bs)).toBe('waiting going start')
  expect(bs[0]?.rows.map(r => `${r.text}|${r.sub}|${r.right}`)).toEqual(['Approve the plan?|old|2026-12-25', 'Merge it?|new|2026-12-26'])
  expect(bs[0]?.rows.map(r => r.button?.press.kind === 'fill' && r.button.press.command)).toEqual(['/quorum:run old', '/quorum:run new'])
})

test('a saved question reads without its kind', () => {
  expect(waitingOf('end: Merge it: now or later?', '2026-12-26 09:00')).toEqual({ question: 'Merge it: now or later?', since: '2026-12-26 09:00' })
  expect(waitingOf('', '')).toBeNull()
})

test('setup is one card naming only what is missing', () => {
  expect(keys(homeBlocks(home(), 0))).toBe('start')
  const bs = homeBlocks(home({ setup: { hasChecks: false, hasReview: true, hasCommands: true, commands: [], rules: [] } }), 0)
  expect(texts(bs, 'setup').length).toBe(1)
})

test('a map’s next task is the first not started whose blockers are all merged', () => {
  const t = (n: number, blockedBy: number[]) => ({ n, request: `r${n}`, tier: 'LOW', blockedBy })
  expect(mapProgress('m', 'M', [t(1, []), t(2, []), t(3, [1]), t(4, [2])], { 1: 'MERGED', 2: 'BUILDING' })).toEqual({ slug: 'm', title: 'M', merged: 1, total: 4, next: 'r3' })
})

test('the folder’s page reads its commands, learned rules and settings', () => {
  expect(parseCommands('## Verification Commands\n- **Test:** `pytest`\n- **Dev / start:** none\n- **Lint**: `ruff`\n\n## Other\n- **X:** y\n')).toEqual([{ name: 'Test', command: 'pytest' }, { name: 'Lint', command: 'ruff' }])
  expect(parseRules('## 5. Loop\n- not this\n## 6. Learned Rules (x)\n<!-- a -->\n- CSV goes through one function\n')).toEqual(['CSV goes through one function'])
  const bs = folderBlocks(home(), settingsOf({ clear_gate: 0, security_on_medium: true }))
  expect(texts(bs, 'settings').map(t => t.split('|')[2])).toEqual(['asked once a task', 'asked once a task', 'medium and high risk', '3 at most', 'never'])
})

test('a long row wraps whole and its fact never overflows', () => {
  const r = rowLines({ mark: 'done', text: 'one two three four five', right: 'a very long fact here' }, 20)
  expect(r.lines.join(' ')).toBe('one two three four five')
  expect(r.right).toBe('')
  expect(r.subs.join(' ')).toBe('a very long fact here')
  expect(Math.max(...[...r.lines, ...r.subs].map(l => l.length))).toBeLessThanOrEqual(18)
})

test('a time reads in its two largest units', () => {
  expect([45_000, 420_000, 4_800_000, 7_200_000].map(span)).toEqual(['45s', '7m', '1h 20m', '2h'])
})
