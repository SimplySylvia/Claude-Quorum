// Comments on files as plain functions: what is saved, what is sent, and what came back.

import { expect, test } from 'claude-code/testing'
import type { FileComment } from '../../types'
import { answersOf, commentBlocks, commentsText, parseComments, parseEntry, sendText, sentIn, sentRows } from '../../hooks/dashboard/model/comments'

const c = (n: number, o: Partial<FileComment> = {}): FileComment => ({ n, sent: 0, path: 'src/a.py', line: 0, quote: '', text: `said ${n}`, ...o })

test('a line number needs its colon, so a sentence that starts with a number stays whole', () => {
  expect(parseEntry('44: why twice?')).toEqual({ line: 44, text: 'why twice?' })
  expect(parseEntry(' line 7:why ')).toEqual({ line: 7, text: 'why' })
  expect(parseEntry('2 of these are wrong')).toEqual({ line: 0, text: '2 of these are wrong' })
  expect(parseEntry('44:')).toEqual({ line: 0, text: '44:' })
})

test('a comment reads back as it was written, on one row whatever it holds', () => {
  const all = [c(1, { line: 4, quote: 'x\t= 1' }), c(2, { sent: 1700000000000, text: 'one\ntwo\tthree' })]
  const text = commentsText(all)
  expect(text.split('\n').length).toBe(4)
  expect(parseComments(text)).toEqual([c(1, { line: 4, quote: 'x = 1' }), c(2, { sent: 1700000000000, text: 'one two three' })])
  expect(parseComments('# quorum-comments 1\nnot a row\n0\t0\ta\t0\t\tx\n')).toEqual([])
  expect(commentsText([])).toBe('')
})

test('a second press replaces what the first put in the prompt and keeps the words of the person', () => {
  const first = sendText('csv', [c(1), c(3, { sent: 5 })], 'also check the docs')
  expect(first).toContain('1. src/a.py: said 1')
  expect(first).not.toContain('said 3')
  const second = sendText('csv', [c(1), c(2, { line: 9, quote: 'return x' })], first)
  expect(second.split('said 1').length).toBe(2)
  expect(second).toContain('2. src/a.py:9 (return x): said 2')
  expect(second.endsWith('\n\nalso check the docs')).toBe(true)
  expect(sendText('csv', [c(3, { sent: 5 })], 'x')).toBe('')
})

test('only the comments left in the sent prompt count as sent', () => {
  const all = [c(1), c(2), c(12)]
  const cut = sendText('csv', all, '').split('\n').filter(l => !l.startsWith('2. ')).join('\n')
  expect(sentIn('csv', all, cut)).toEqual([1, 12])
  // Another task's comments, and words that only look like one.
  expect(sentIn('other', all, cut)).toEqual([])
  expect(sentIn('csv', all, '1. src/a.py: said 1')).toEqual([])
})

test('the newest answer holds, and a comment left undone is the move of the person', () => {
  const answers = answersOf([
    { at: 1, kind: 'answer', fields: ['1', 'left', 'too risky'] }, { at: 2, kind: 'answer', fields: ['1', 'done', 'a1b2c3d'] },
    { at: 3, kind: 'answer', fields: ['2', 'left', 'a reader needs it'] }, { at: 4, kind: 'status', fields: ['3', 'done'] },
  ])
  const sent = [c(1, { sent: 1 }), c(2, { sent: 1, line: 4 }), c(3, { sent: 1 })]
  expect(sentRows(sent, 'src/a.py', answers).map(r => [r.mark, r.right, r.sub])).toEqual([['done', 'done', 'a1b2c3d'], ['yours', 'not done', 'line 4 · a reader needs it'], ['todo', 'no answer yet', '']])
  expect(sentRows(sent, 'src/b.py', answers)).toEqual([])
})

test('the list counts what waits, and says nothing when there is nothing', () => {
  expect(commentBlocks('csv', [], {})).toEqual([])
  const [mine, sent] = commentBlocks('csv', [c(1), c(2), c(3, { sent: 5 })], {})
  expect(mine?.buttons?.map(b => b.label)).toEqual(['Put 2 in the prompt'])
  expect(sent?.rows.map(r => r.text)).toEqual(['said 3'])
})
