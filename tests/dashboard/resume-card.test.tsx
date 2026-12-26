import { expect, test } from 'claude-code/testing'
import type { On, RenderSurface } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import { parseResumeCard, resumeFields, resumeRows, spans, stopFrom } from '../../hooks/dashboard/model/resume-card'
import { CHECKS_CARD, RETHINK_CARD } from './fixtures/resume-card'
import { settle, world } from './fixtures/world'

const card = (title: string, command: string, slug = 'a-1') => `**${title}**\n\n${slug} · Plan\n\n- **Why:** one\n- **Safe:** two\n- **Continue:** \`${command}\``

test('stop card: reads the card a run printed, with text before and after it', () => {
  const want = {
    slug: 'csv-export', where: 'Build, step 3 of 4', title: 'Stopped: the checks failed 3 times', tone: 'error',
    why: 'Each fix left at least one check failing', safe: '2 of 4 steps, committed on `feat/csv-export`', owed: '', undo: '', ways: [],
    label: 'Find the cause', command: 'Find out why the checks of csv-export fail, and fix the cause', after: '/quorum:run csv-export',
  }
  const text = `The last check output is above.\n${CHECKS_CARD}\nShould I look for the cause?`
  expect(parseResumeCard(text)).toEqual(want)
  expect(parseResumeCard(text.replaceAll('\n', '\r\n'))).toEqual(want)
  expect(parseResumeCard(text.replace('at least', 'at\n  least'))).toEqual(want)
})

test('stop card: a rethink is amber, and lists the ways on', () => {
  const c = parseResumeCard(RETHINK_CARD)
  expect([c?.tone, c?.command]).toEqual(['warning', '/quorum:spec-and-eval --redesign csv-export'])
  expect(c?.ways).toEqual(['Make every cell safe in one place (low risk, 1 step)', 'Write files instead of printing (a new plan)'])
  expect(c && resumeFields(c).map(f => [f.key, f.isWarning])).toEqual([['why', false], ['safe', false], ['owed', true]])
})

// The undo is a command to read, never one the button puts in the prompt.
test('stop card: a merge that broke the main branch shows its undo as a fact', () => {
  const c = parseResumeCard(card('The main branch fails after the merge', '/quorum:run a-1').replace('- **Continue', '- **Undo the merge:** `git revert -m 1 abc`\n- **Check again'))
  expect([c?.tone, c?.label, c?.command]).toEqual(['error', 'Check again', '/quorum:run a-1'])
  expect(c && resumeFields(c).map(f => f.value)).toEqual(['one', 'two', '`git revert -m 1 abc`'])
})

test('stop card: only a card for its own task, with a command it knows, and no example', () => {
  expect(parseResumeCard(card('You stopped the run', '/quorum:run a-1'))?.tone).toBe(null)
  expect(parseResumeCard(card('You stopped the run', '/quorum:run b-2'))).toBe(null)
  expect(parseResumeCard(card('You stopped the run', '/clear'))).toBe(null)
  expect(parseResumeCard(card('All done', '/quorum:run a-1'))).toBe(null)
  expect(parseResumeCard(`An example:\n\`\`\`markdown\n${card('You stopped the run', '/quorum:run a-1')}\n\`\`\``)).toBe(null)
  expect(parseResumeCard('Done.')).toBe(null)
  expect(spans('`a` then **b**')).toEqual([{ text: 'a', isCode: true }, { text: ' then b', isCode: false }])
})

const task = {
  slug: 'a-1', branch: 'feat/a-1', status: 'BUILDING', risk: 'MEDIUM', isFast: false, round: 0, rounds: [], planSteps: 4, builtSteps: 1,
  builtList: [1], steps: [1, 2, 3, 4].map(n => ({ n })), escalatedCause: 'failed', stopBlocks: 3, stopTimeouts: 1,
} as unknown as Parameters<typeof stopFrom>[0]

test('stop card: a run that ended without one still says why, and what is safe', () => {
  const c = stopFrom(task, 'error')
  expect([c.title, c.where, c.safe, c.command]).toEqual(['Interrupted by an error', 'Build, step 2', '1 of 4 steps, committed on `feat/a-1`', '/quorum:run a-1'])
  expect(stopFrom(task, 'escalated').title).toBe('Stopped: the checks failed 3 times')
  expect(stopFrom({ ...task, escalatedCause: 'timeout' }, 'escalated').label).toBe('Raise the limit')
  expect(stopFrom({ ...task, escalatedCause: 'killed' }, 'escalated').label).toBe('Try again')
})

test('stop card: terminal rows fit, with the whole command', () => {
  for (const [text, first] of [[CHECKS_CARD, '✗'], [RETHINK_CARD, '◆']] as const) {
    const c = parseResumeCard(text)
    if (!c) throw new Error('no card')
    for (const columns of [120, 80, 50]) {
      const { head, resume, foot } = resumeRows(c, columns)
      const lines = (rows: typeof head) => rows.map(r => r.parts.map(p => p.text).join(''))
      for (const line of [...lines(head), ...lines(foot)]) expect(`${columns}: ${line.length <= columns - 1}`).toBe(`${columns}: true`)
      expect(lines(head)[0]?.[0]).toBe(first)
      expect(lines(resume).join(' ')).toContain(c.command)
    }
  }
})

function kit(on: On) {
  on('config.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  return world(on, {})
}
const later = async () => { for (let i = 0; i < 5; i++) await settle() }
const startTurn = ($: Engine) => $.turn.start({ text: '', turnId: 'x' })
async function answer($: Engine, text: string, o: { agentId?: string; reason?: 'answer' | 'aborted' } = {}) {
  const reason = o.reason ?? 'answer'
  await $.turn.complete({ ...(o.agentId ? { agentId: o.agentId } : {}), turnId: 'x', answer: text, durationMs: 1, isAborted: reason === 'aborted', reason })
  await later()
}
const mount = ($: Engine, surface: RenderSurface) => $.ui.mount({
  plugin: 'quorum', component: 'AbovePrompt', requestId: 'band', surface,
  props: { bodyColumns: 120, hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, scroll: { offset: 0, bodyRows: 6 }, view: {} },
})
async function drawn($: Engine, surface: RenderSurface) {
  const ui = await mount($, surface)
  const keys = (await ui.findAll({ type: 'Box' })).map(b => b.key ?? '').filter(k => k.startsWith('resume-card'))
  const buttons = (await ui.findAll({ type: 'Button' })).filter(b => b.key === 'resume-card:resume')
  const text = (await ui.findAll({ type: 'Box' })).map(b => b.text).join('\n')
  await ui.unmount()
  return { keys, buttons: buttons.length, text }
}

test('stop card: the band draws it on the terminal and the app until the next turn', async ($, on) => {
  kit(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await startTurn($)
  await answer($, CHECKS_CARD)
  const app = await drawn($, 'desktop')
  expect(app.keys).toEqual(['resume-card', 'resume-card:title', 'resume-card:why', 'resume-card:safe'])
  expect(app.buttons).toBe(1)
  for (const want of ['csv-export · Build, step 3 of 4', 'Stopped: the checks failed 3 times', '2 of 4 steps, committed on feat/csv-export']) expect(app.text).toContain(want)
  expect(app.text).not.toMatch(/`|\*\*/)
  const terminal = await drawn($, 'terminal')
  expect(terminal.buttons).toBe(1)
  expect(terminal.text).toContain('▶ Find the cause')
  await startTurn($)
  expect((await drawn($, 'desktop')).keys).toEqual([])
})

test("stop card: an agent's or an aborted turn draws none", async ($, on) => {
  kit(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  for (const o of [{ agentId: 'sub-1' }, { reason: 'aborted' }] as const) {
    await startTurn($)
    await answer($, CHECKS_CARD, o)
    expect((await drawn($, 'desktop')).keys).toEqual([])
  }
})

test('stop card: its button puts the command in the prompt and sends nothing', async ($, on) => {
  const seen = kit(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await startTurn($)
  await answer($, CHECKS_CARD)
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'resume-card:resume' })
  await later()
  await ui.unmount()
  expect(seen.filled).toEqual(['Find out why the checks of csv-export fail, and fix the cause '])
})
