import { expect, test } from 'claude-code/testing'
import type { On, RenderSurface } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import { parseResumeCard, resumeFields, resumeRows, spans } from '../../hooks/dashboard/model/resume-card'
import { RESUME_CARD_BLOCK } from './fixtures/resume-card'
import { settle, world } from './fixtures/world'

// The card a real run printed on 2026-12-23, with the question the run added under it.
const REAL = [
  'If you choose **"Leave it for now"**, everything stays as it is.',
  '',
  '**Resume card · plan-forecast**',
  '',
  '- **Status:** AWAITING-HUMAN · round 3 · MEDIUM',
  '- **Why it stopped:** the merge was refused because the main folder counts as busy (`quorum-branch` exit 5)',
  '- **Resume:** `/quorum:run plan-forecast`',
  '- **Branch:** `feat/plan-forecast`, `C:/work/repo/.claude/worktrees/plan-forecast`',
  '- **Owed:** nothing',
  '- **Proof:** `proof-final.md` · Result: ALL PASS',
  '',
  'Should I clear what blocks the merge, then try it again?',
].join('\n')
const card = (slug: string, status: string, resume: string) =>
  `**Resume card · ${slug}**\n\n- **Status:** ${status}\n- **Why it stopped:** the halt\n- **Resume:** \`${resume}\`\n- **Owed:** human review\n- **Proof:** no proof yet`

test('resume card: reads the card a run printed, with text before and after it', () => {
  const want = {
    slug: 'plan-forecast', status: 'AWAITING-HUMAN · round 3 · MEDIUM',
    why: 'the merge was refused because the main folder counts as busy (`quorum-branch` exit 5)',
    resume: '/quorum:run plan-forecast', branch: '`feat/plan-forecast`, `C:/work/repo/.claude/worktrees/plan-forecast`',
    owed: 'nothing', proof: '`proof-final.md` · Result: ALL PASS',
  }
  expect(parseResumeCard(REAL)).toEqual(want)
  expect(parseResumeCard(REAL.replaceAll('\n', '\r\n'))).toEqual(want)
  expect(parseResumeCard(REAL.replace('counts as busy', 'counts\n  as busy'))).toEqual(want)
})

test("resume card: reads every field of the run skill's block", () => {
  const c = parseResumeCard(RESUME_CARD_BLOCK.replaceAll('<slug>', 'csv-export'))
  expect(c?.resume).toBe('/quorum:run csv-export')
  expect(Object.values(c ?? {}).filter(v => v === '')).toEqual([])
  expect(c && resumeFields(c).map(f => f.key)).toEqual(['status', 'why', 'branch', 'owed', 'proof'])
})

test('resume card: takes a redesign command, and no command for another task or of another kind', () => {
  expect(parseResumeCard(card('a-1', 'HALTED · round 3 · HIGH', '/quorum:spec-and-eval --redesign a-1'))?.resume).toBe('/quorum:spec-and-eval --redesign a-1')
  expect(parseResumeCard(card('a-1', 'READY · round 1 · LOW', '/quorum:run b-2'))).toBeNull()
  expect(parseResumeCard(card('a-1', 'READY · round 1 · LOW', '/clear'))).toBeNull()
  expect(parseResumeCard(card('a-1', '', '/quorum:run a-1'))).toBeNull()
  expect(parseResumeCard(`An example:\n\`\`\`markdown\n${card('a-1', 'READY · round 1 · LOW', '/quorum:run a-1')}\n\`\`\``)).toBeNull()
  expect(parseResumeCard('Done.')).toBeNull()
})

test('resume card: tones follow the status, what is owed and the proof', () => {
  const tones = (text: string) => {
    const c = parseResumeCard(text)
    return c && Object.fromEntries(resumeFields(c).map(f => [f.key, f.tone]))
  }
  expect(tones(REAL)).toEqual({ status: null, why: null, branch: null, owed: null, proof: 'success' })
  expect(tones(card('a-1', 'ESCALATED (from BUILDING) · round 0 · LOW', '/quorum:run a-1'))).toEqual({ status: 'error', why: null, owed: 'warning', proof: null })
  expect(spans('`a` then **b**')).toEqual([{ text: 'a', isCode: true }, { text: ' then b', isCode: false }])
})

test('resume card: terminal rows fit, with the whole command', () => {
  const c = parseResumeCard(REAL)
  if (!c) throw new Error('no card')
  for (const columns of [120, 80, 50]) {
    const { head, resume, foot } = resumeRows(c, columns)
    const text = (rows: typeof head) => rows.map(r => r.parts.map(p => p.text).join(''))
    for (const line of [...text(head), ...text(foot)]) expect(line.length <= columns - 1, `${columns}: ${line}`).toBe(true)
    expect(text(resume)).toEqual(['▶ Resume /quorum:run plan-forecast'])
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

test('resume card: the band draws it on the terminal and the app until the next turn', async ($, on) => {
  kit(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await startTurn($)
  await answer($, REAL)
  const app = await drawn($, 'desktop')
  expect(app.keys).toEqual(['resume-card', 'resume-card:title', 'resume-card:status', 'resume-card:why', 'resume-card:branch', 'resume-card:owed', 'resume-card:proof', 'resume-card:hint'])
  expect(app.buttons).toBe(1)
  for (const want of ['plan-forecast', 'Pick up where it stopped', 'AWAITING-HUMAN · round 3 · MEDIUM', 'proof-final.md · Result: ALL PASS']) expect(app.text).toContain(want)
  expect(app.text).not.toMatch(/`|\*\*/)
  const terminal = await drawn($, 'terminal')
  expect(terminal.buttons).toBe(1)
  expect(terminal.text).toContain('▶ Resume /quorum:run plan-forecast')
  await startTurn($)
  expect((await drawn($, 'desktop')).keys).toEqual([])
})

test("resume card: an agent's or an aborted turn draws none", async ($, on) => {
  kit(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  for (const o of [{ agentId: 'sub-1' }, { reason: 'aborted' }] as const) {
    await startTurn($)
    await answer($, REAL, o)
    expect((await drawn($, 'desktop')).keys).toEqual([])
  }
})

test('resume card: its button puts the command in the prompt and sends nothing', async ($, on) => {
  const seen = kit(on)
  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
  await startTurn($)
  await answer($, REAL)
  const ui = await mount($, 'desktop')
  await ui.press({ key: 'resume-card:resume' })
  await later()
  await ui.unmount()
  expect(seen.filled).toEqual(['/quorum:run plan-forecast '])
})
