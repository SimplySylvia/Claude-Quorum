import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import { settle, world } from './fixtures/world'

// The engine beneath: `ids` lists each call's id in order, a command holding `fail` ends in an error, and every row the
// plugin leaves alone draws `engine`.
function arena(on: On) {
  const ids: string[] = []
  on('tool.call', { tool: 'Bash' }, (_, e, next) => {
    ids.push(e.tool_use_id)
    return e.command.includes('fail') ? { isError: true as const, result: 'boom' } : next(e)
  })
  // After the hook above, so that one sits above the world's own tool.call hook.
  world(on, {})
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{e.component === 'ToolGroup' && e.props.isExpanded ? 'engine, unfolded' : 'engine'}</Text>
  })
  return ids
}
const bash = ($: Engine, command: string) => $.tool.call({ tool: 'Bash', command })
const mount = ($: Engine, component: string, props: Record<string, unknown>) =>
  $.ui.mount({ plugin: 'quorum', component, surface: 'terminal', viewport: { columns: 100, rows: 30 }, props } as never)
const use = (id: string | undefined, more: Record<string, unknown> = {}) =>
  ({ tool_use_id: id, tool: 'Bash', input: {}, isRunning: false, isErrored: false, isInterrupted: false, isExpanded: false, ...more })
const result = (id: string | undefined, more: Record<string, unknown> = {}) =>
  ({ tool_use_id: id, tool: 'Bash', output: { stdout: '' }, isErrored: false, isExpanded: false, ...more })
async function texts($: Engine, component: string, props: Record<string, unknown>) {
  const ui = await mount($, component, props)
  const all = (await ui.findAll({ type: 'Text' })).map(t => t.text)
  await ui.unmount()
  return all
}

test('tool rows: Quorum\'s own calls in a row draw one line, and a press opens them', async ($, on) => {
  const ids = arena(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await bash($, 'quorum-state get status')
  await bash($, 'quorum-state set status BUILDING')
  await bash($, 'quorum-files record')
  await settle()
  expect(ids.length).toBe(3)
  expect(await texts($, 'ToolUse', use(ids[0]))).toEqual(['› Quorum saved the task · 3 calls'])
  expect(await texts($, 'ToolUse', use(ids[1]))).toEqual([])
  expect(await texts($, 'ToolResult', result(ids[0]))).toEqual([])
  expect(await texts($, 'ToolUse', use(ids[1], { isExpanded: true }))).toEqual(['engine'])

  const ui = await mount($, 'ToolUse', use(ids[0]))
  await ui.press({ key: `quorum-calls:${ids[0]}` })
  await settle()
  await ui.unmount()
  expect(await texts($, 'ToolUse', use(ids[0]))).toEqual(['⌄ Quorum saved the task · 3 calls', 'engine'])
  expect(await texts($, 'ToolUse', use(ids[2]))).toEqual(['engine'])
  expect(await texts($, 'ToolResult', result(ids[2]))).toEqual(['engine'])
})

test('tool rows: other work ends the run, and a failed call shows in full', async ($, on) => {
  const ids = arena(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await bash($, 'quorum-state get status')
  await bash($, 'npm test')
  await bash($, 'quorum-state get risk')
  await bash($, 'quorum-state get fail')
  await settle()
  expect(await texts($, 'ToolUse', use(ids[0]))).toEqual(['› Quorum checked the task · 1 call'])
  expect(await texts($, 'ToolUse', use(ids[1]))).toEqual(['engine'])
  expect(await texts($, 'ToolUse', use(ids[2]))).toEqual(['› Quorum checked the task · 1 call'])
  expect(await texts($, 'ToolUse', use(ids[3], { isErrored: true }))).toEqual(['engine'])
  expect(await texts($, 'ToolResult', result(ids[3], { isErrored: true, output: 'boom' }))).toEqual(['engine'])
})

test('tool rows: a group folds only when every call in it is Quorum\'s', async ($, on) => {
  const ids = arena(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await bash($, 'quorum-state get status')
  await bash($, 'quorum-state get risk')
  await bash($, 'ls')
  await settle()
  const group = (list: (string | undefined)[], more: Record<string, unknown> = {}) =>
    ({ calls: list.map(id => use(id)), isActive: false, isExpanded: false, isCallsOnly: true, ...more })
  expect(await texts($, 'ToolGroup', group([ids[0], ids[1]]))).toEqual(['› Quorum checked the task · 2 calls'])
  expect(await texts($, 'ToolGroup', group(ids))).toEqual(['engine'])
  expect(await texts($, 'ToolGroup', group([ids[0], ids[1]], { isCallsOnly: false }))).toEqual(['engine'])
  const ui = await mount($, 'ToolGroup', group([ids[0], ids[1]]))
  await ui.press({ key: `quorum-calls:${ids[0]}` })
  await settle()
  await ui.unmount()
  expect(await texts($, 'ToolGroup', group([ids[0], ids[1]]))).toEqual(['engine, unfolded'])
})

test('tool rows: a call a guard refused draws what was held back', async ($, on) => {
  arena(on)
  const said = 'BLOCKED BY QUORUM: Edit tests/test_report.py is a protected check file.\nMore for Claude.'
  const card = (await texts($, 'ToolResult', result('x', { tool: 'Edit', isErrored: true, output: said }))).join('\n')
  expect(card).toContain('Held back: an edit to a file the checks use')
  expect(card).toContain('tests/test_report.py')
  expect(card).not.toContain('BLOCKED')
  // The same words in a result that is no error, and an ordinary error, stay the engine's.
  expect(await texts($, 'ToolResult', result('x', { output: said }))).toEqual(['engine'])
  expect(await texts($, 'ToolResult', result('x', { isErrored: true, output: 'old_string not found' }))).toEqual(['engine'])
  expect(await texts($, 'ToolResult', result('x', { isErrored: true, isExpanded: true, output: said }))).toEqual(['engine'])
})
