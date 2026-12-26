// The app's drawings as plain functions: nothing in a plan can break the picture, and the words match it.

import { expect, test } from 'claude-code/testing'
import type { PlanView } from '../../types'
import { fold, orderDrawing, partsDrawing } from '../../hooks/dashboard/model/drawing'

const step = (n: number, title: string, dependsOn: number[] = []) => ({ n, title, dependsOn, files: [{ path: `f${n}` }], requirements: [], kind: [], from: n, to: n })
const view = (steps: ReturnType<typeof step>[], flow: object = { nodes: [], edges: [] }) => ({ plan: { steps, flow } }) as unknown as PlanView
const count = (text: string, part: string) => text.split(part).length - 1

test('a title with markup in it is text in the drawing', () => {
  const d = orderDrawing(view([step(1, '<script>x</script> & "y"\u0007'), step(2, 'b', [1])]), [1, 2])
  expect(d?.source).toContain('&lt;script&gt;')
  expect(d?.source).not.toContain('<script>')
  expect(d?.source).not.toContain('\u0007')
})

test('every step has a box and every wait an arrow', () => {
  const d = orderDrawing(view([step(1, 'a'), step(2, 'b'), step(3, 'c', [1]), step(4, 'd', [1, 2])]), [1, 3])
  // One rect is the ground.
  expect(count(d?.source ?? '', '<rect ')).toBe(5)
  expect(count(d?.source ?? '', 'marker-end=')).toBe(3)
  expect(d?.alt).toContain('The longest path is 1, 3.')
})

test('a wait on a step more than one row up goes round the side, so it does not seem to stop on the way', () => {
  // `b` and `c` wait on `a`, and all three share a file, so each has its own row.
  const row = (n: number, title: string, on: number[] = []) => ({ ...step(n, title, on), files: [{ path: 'same' }] })
  const d = orderDrawing(view([row(1, 'a'), row(2, 'b', [1]), row(3, 'c', [1])]), [])
  const starts = [...(d?.source ?? '').matchAll(/<path d="M([\d.]+) [\d.]+C([\d.]+)/g)].map(m => Number(m[2]) - Number(m[1]))
  // Straight down keeps its column; round the side swings left.
  expect(starts.map(Math.sign)).toEqual([0, -1])
})

test('a plan too small or too big for a picture gets none', () => {
  expect(orderDrawing(view([step(1, 'a')]), [])).toBeNull()
  expect(orderDrawing(view(Array.from({ length: 31 }, (_, i) => step(i + 1, 'x'))), [])).toBeNull()
  expect(partsDrawing(view([]))).toBeNull()
})

test('a call that goes back is dashed', () => {
  const nodes = ['a', 'b'].map(name => ({ name, kind: 'backend', new: name === 'b', step: null }))
  const d = partsDrawing(view([], { nodes, edges: [{ from: 'a', to: 'b', label: '' }, { from: 'b', to: 'a', label: '' }] }))
  expect(count(d?.source ?? '', 'stroke-dasharray')).toBe(1)
  expect(d?.alt).toBe('How the parts talk: a to b, b to a.')
})

test('a long title is cut with a mark that says so', () => {
  expect(fold('one two three four five', 9, 2)).toEqual(['one two', 'three…'])
  expect(fold('abcdefghijkl', 6, 2)).toEqual(['abcde…'])
})
