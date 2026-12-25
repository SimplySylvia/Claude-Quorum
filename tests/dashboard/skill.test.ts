import { expect, test } from 'claude-code/testing'

import { MASKED } from '../../hooks/dashboard/model/mask'
import { COMMAND_SKILLS, normalizeSkill, requestArgs, toolWords, typedCommand } from '../../hooks/dashboard/model/skill'
import { cellWidth } from '../../hooks/dashboard/model/tree'
import { MODEL_INVOCATION_LINES } from './fixtures/skill-frontmatter'

// A token shaped like a GitHub one is assembled at run time, so this file holds none for a secret scan.
const GH = ['ghp_', 'a'.repeat(36)].join('')

test('the command skills list matches every SKILL.md that disables model invocation', () => {
  // The fixture is each skill's `disable-model-invocation:` line, which tests/skills/command-skills.bats checks
  // against skills/*/SKILL.md.
  const disabled = [...MODEL_INVOCATION_LINES.matchAll(/^skills\/([^/]+)\/SKILL\.md:disable-model-invocation: true$/gm)]
    .map(m => `quorum:${m[1]}`)
  expect(disabled.length).toBe(15)
  for (const name of disabled) expect({ name, listed: COMMAND_SKILLS.includes(name) }).toEqual({ name, listed: true })
  for (const name of COMMAND_SKILLS) expect({ name, disabled: disabled.includes(name) }).toEqual({ name, disabled: true })
})

test('a typed command gives its normalized name and masked arguments', () => {
  const composer = { kind: 'composer' } as const
  type Input = Parameters<typeof typedCommand>[0]
  const rows: { why: string; e: Input; out: { name: string; args: string } | null }[] = [
    { why: 'command', e: { text: '', origin: composer, command: { name: 'quorum:plan', args: 'x --flag' } }, out: { name: 'quorum:plan', args: 'x --flag' } },
    { why: 'bare command', e: { text: '', origin: composer, command: { name: 'quorum:build', args: '' } }, out: { name: 'quorum:build', args: '' } },
    { why: 'command not a Quorum command skill', e: { text: '', origin: composer, command: { name: 'quorum:debugging', args: 'x' } }, out: null },
    { why: 'fallback with a slash', e: { text: '/quorum:plan x', origin: composer }, out: { name: 'quorum:plan', args: 'x' } },
    { why: 'fallback without a slash', e: { text: 'quorum:plan x', origin: composer }, out: { name: 'quorum:plan', args: 'x' } },
    { why: 'fallback over the bridge', e: { text: '/quorum:run  demo ', origin: { kind: 'bridge' } }, out: { name: 'quorum:run', args: 'demo' } },
    { why: 'fallback: a near name', e: { text: 'quorum:planx x', origin: composer }, out: null },
    { why: 'fallback: a bare name', e: { text: 'plan x', origin: composer }, out: null },
    { why: 'fallback: a peer message', e: { text: '/quorum:plan x', origin: { kind: 'peer' } }, out: null },
    { why: 'fallback: a meta prompt', e: { text: '/quorum:plan x', origin: composer, isMeta: true }, out: null },
  ]
  for (const row of rows) expect({ why: row.why, out: typedCommand(row.e) }).toEqual({ why: row.why, out: row.out })

  const secretArgs = typedCommand({ text: '', origin: composer, command: { name: 'quorum:build', args: 'deploy API_TOKEN=abc123def456' } })
  expect(secretArgs?.args.includes('abc123def456')).toBe(false)
  expect(secretArgs?.args.includes(MASKED)).toBe(true)
  const secretText = typedCommand({ text: `quorum:plan x GH_TOKEN=${GH}`, origin: composer })
  expect(secretText?.name).toBe('quorum:plan')
  expect(secretText?.args.includes('ghp_')).toBe(false)

  expect(normalizeSkill('/quorum:plan')).toBe('quorum:plan')
  expect(normalizeSkill('plan', 'quorum')).toBe('quorum:plan')
  expect(normalizeSkill('plan')).toBe('plan')
  expect(normalizeSkill('other:plan', 'quorum')).toBe('other:plan')

  expect(requestArgs('Chart a map.\n\nThe request: `demo --yes`. It may hold `--yes`.')).toBe('demo --yes')
  expect(requestArgs('No request here.')).toBe('')

  expect(toolWords({ tool: 'Bash', tool_use_id: 't1', command: `GH_TOKEN=${GH} gh pr list` }).includes('ghp_')).toBe(false)
  // With the `Bash ` prefix the token spans cells 191-230, across the 200-cell cut: the mask must run first.
  expect(toolWords({ tool: 'Bash', command: `${'x'.repeat(185)} ${GH}` })).toBe(`Bash ${'x'.repeat(185)} ${MASKED}`)
  expect(toolWords({ tool: 'mcp__x__login', token: 'plain-value-123' }).includes('plain-value-123')).toBe(false)
  expect(toolWords({ tool: 'Read', tool_use_id: 't2', file_path: '.tasks/x/rd.md' })).toBe('Read .tasks/x/rd.md')
  expect(cellWidth(toolWords({ tool: 'Bash', command: '中'.repeat(10000) })) <= 200).toBe(true)
})
