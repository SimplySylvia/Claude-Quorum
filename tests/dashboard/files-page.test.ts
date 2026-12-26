// The Files panel's reading order and one file's page as plain functions.

import { expect, test } from 'claude-code/testing'
import type { ChangedFile, ReadMarks, Snapshot } from '../../types'
import { changeSize, fileKey, filePage, hashOf, kindOf, orderBlocks, readingOrder, stepBlocks } from '../../hooks/dashboard/model/files-page'
import { roundKept, trackFindings } from '../../hooks/dashboard/model/tree'

const file = (path: string, o: Partial<ChangedFile> = {}): ChangedFile => ({ letter: 'M', added: 30, removed: 5, path, oldPath: '', steps: [1], fix: false, ...o })
const FOUND = '[IMPORTANT] app/report.py:41 — Pattern Category: Ignored argument\nConfidence: 60\nMechanism: x\n'
const task = (files: ChangedFile[], o: Partial<Snapshot> = {}) => ({
  slug: 'csv', planSteps: 2, rereview: [], codeView: null, rounds: [{ n: 1, findings: { important: 0, nit: 0, preExisting: 0 }, candidates: 0 }],
  steps: [{ n: 1, title: 'Export', requirements: [1, 2], from: 0, to: 1 }, { n: 2, title: 'Guide', requirements: [2], from: 2, to: 3 }],
  spec: { title: '', goal: '', isUi: false, nonGoals: [], requirements: [{ n: '1', title: 'Prints CSV' }, { n: '2', title: 'Quotes fields' }] },
  files: { head: 'a', base: 'b', since: '', recorded: 1, files }, ...o,
}) as unknown as Snapshot
const order = (t: Snapshot) => readingOrder(t).map(p => `${p.group} ${p.file.path}: ${p.why}`)

test('tests, docs and code are told apart by path', () => {
  expect(['tests/a.py', 'src/a.test.ts', 'app/test_a.py', 'x/run.bats', 'src/spec/a.rb'].map(kindOf)).toEqual(['test', 'test', 'test', 'test', 'test'])
  expect(['README.md', 'docs/a.html', 'guides/x.png'].map(kindOf)).toEqual(['doc', 'doc', 'doc'])
  // Names that only look like tests or docs.
  expect(['src/latest.ts', 'src/contest.py', 'app/inspector.ts', 'src/docstring.py'].map(kindOf)).toEqual(['code', 'code', 'code', 'code'])
})

test('what can be skimmed says why, and an open problem or a late change is never skimmed', () => {
  const skim = [
    file('package-lock.json', { added: 900 }), file('a.d.ts'), file('gone.py', { letter: 'D', added: 0, removed: 40 }), file('moved.py', { letter: 'R', oldPath: 'old.py', added: 0, removed: 0 }),
    file('shrunk.py', { added: 2, removed: 60 }), file('tiny.py', { added: 2, removed: 1 }), file('logo.bin', { added: 'bin', removed: 'bin' }),
  ]
  expect(readingOrder(task(skim)).filter(p => p.group !== 'skim')).toEqual([])
  expect(readingOrder(task(skim)).map(p => p.why).sort()).toEqual(['A few lines', 'Deleted', 'Made by a tool', 'Mostly removed', 'Moved, nothing else', 'Not text', 'Types only'])
  expect(order(task([file('tiny.py', { added: 1, removed: 1, fix: true })]))).toEqual(['closely tiny.py: Changed after the review · 2 requirements'])
  const open = task([file('app/report.py', { added: 1, removed: 0 })], { codeView: trackFindings([roundKept(1, FOUND, '', null)], ['/repo'], 'round') })
  expect(order(open)).toEqual(['closely app/report.py: 1 important problem open · 2 requirements'])
})

test('before a review has finished, no file reads as changed after it', () => {
  expect(order(task([file('a.py', { fix: true })], { rounds: [] }))).toEqual(['closely a.py: 2 requirements'])
})

test('the groups come in order, and a close read leads with the late change, then the most requirements', () => {
  const t = task([file('z.md', { steps: [2] }), file('later.py', { added: null, removed: null }), file('tests/a.py'), file('one.py', { steps: [2], added: 500 }), file('two.py'), file('late.py', { steps: [2], fix: true }), file('x.lock.map')])
  expect(readingOrder(t).map(p => p.file.path)).toEqual(['late.py', 'two.py', 'one.py', 'x.lock.map', 'tests/a.py', 'z.md', 'later.py'])
})

test('the size leaves out what a tool made, and says when there are no tests', () => {
  expect(changeSize(task([file('a.py', { added: 40 }), file('tests/a.py', { added: 60, removed: 0 }), file('yarn.lock', { added: 9000 })])).text).toBe('+100 −5 · 60% of it is tests')
  expect(changeSize(task([file('a.py')])).text).toBe('+30 −5 · no tests in it')
  expect(changeSize(task([file('a.py', { added: null, removed: null })])).text).toBe('')
})

test('a file no step names is listed as not in the plan, and that list shows when it is empty', () => {
  const off = (t: Snapshot) => stepBlocks(t, {}).find(b => b.key === 'off')
  expect(off(task([file('a.py'), file('b.py', { steps: [] })]))?.rows.map(r => r.text)).toEqual(['b.py'])
  expect(off(task([file('a.py')]))?.note).toBe('Nothing. A step names every changed file.')
  expect(stepBlocks(task([file('a.py')], { steps: [] }), {})).toEqual([])
})

test('a file read and then changed is not counted as read', () => {
  const marks: ReadMarks = { [fileKey('csv', 'a.py')]: { mtime: 1, hash: 'x', isChanged: false }, [fileKey('csv', 'b.py')]: { mtime: 1, hash: 'x', isChanged: true } }
  const [reading, closely] = orderBlocks(task([file('a.py'), file('b.py'), file('c.py')]), marks)
  expect([reading?.right, reading?.rows[0]?.right]).toEqual(['1 of 3', '1'])
  expect(closely?.rows.map(r => r.mark)).toEqual(['done', 'again', 'todo'])
  expect(closely?.rows[1]?.sub).toBe('Changed since you read it · 2 requirements')
  // Another task's mark on the same path is not this one's.
  expect(orderBlocks(task([file('a.py')]), { [fileKey('other', 'a.py')]: { mtime: 1, hash: 'x', isChanged: false } })[0]?.key).toBe('closely')
})

test("a file's page names its reasons and does not claim its tests cover it", () => {
  const t = task([file('app/report.py'), file('tests/test_other.py'), file('tests/test_report.py'), file('b.py', { steps: [] })])
  const page = filePage(t, 'app/report.py', {})
  expect([page?.at, page?.total, page?.next]).toEqual([1, 4, 'b.py'])
  expect(page?.blocks.find(b => b.key === 'why')?.rows.map(r => [r.tag, r.text, r.right].join(' '))).toEqual(['1 Export step', 'R1 Prints CSV step 1', 'R2 Quotes fields step 1'])
  const tests = page?.blocks.find(b => b.key === 'tests')
  expect(tests?.rows.map(r => r.text)).toEqual(['test_report.py', 'test_other.py'])
  expect(tests?.note).toContain('doesn’t prove')
  expect(filePage(t, 'b.py', {})?.blocks[0]?.note).toBe('No step of the plan names it.')
  expect(filePage(t, 'gone.py', {})).toBeNull()
})

test('two texts of the same length do not read as the same', () => {
  expect(hashOf('abc') === hashOf('acb')).toBe(false)
  expect(hashOf('abc')).toBe(hashOf('abc'))
})
