import { expect, test } from 'claude-code/testing'

import { GENERIC_SOURCE, KEY_SOURCES, MASKED, mask } from '../../hooks/dashboard/model/mask'
import { SECRETS_PATTERN_LINES } from './fixtures/quorum-secrets'

// A control character: C0, DEL or C1, the set stripControls deletes.
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

// Values shaped like real secrets are assembled at run time (`join`), so this file holds none for a secret scan.
const join = (...parts: string[]) => parts.join('')
const QUOTED = 'abcdefghijklmn'
const PEM = 'PRIVATE KEY'

test('the mask hides each secret rule and strips control characters', () => {
  // Each row names its rule, and its input matches that rule only, so removing the rule fails that row. `hidden` is
  // the text that must not survive; `out`, when given, is the whole output.
  const rows: { rule: string; text: string; hidden: string; out?: string }[] = [
    { rule: 'AWS access key ID', text: `use ${join('AKIA', 'ABCDEFGHIJKLMNOP')} now`, hidden: 'ABCDEFGHIJKLMNOP' },
    { rule: 'GitHub token', text: `use ${join('ghp_', 'a1B2c3D4e5'.repeat(4))} now`, hidden: 'a1B2c3D4e5' },
    { rule: 'GitHub fine-grained token', text: `use ${join('github_pat_', '11ABCDEFG0123456789_abcdefghij')} now`, hidden: '11ABCDEFG0123456789' },
    { rule: 'Slack token', text: `use ${join('xoxb-', '1234567890-abcdefghij')} now`, hidden: '1234567890-abcdefghij' },
    { rule: 'Stripe live key', text: `use ${join('sk_live_', 'abcdefghij0123456789')} now`, hidden: 'abcdefghij0123456789' },
    { rule: 'Google API key', text: `use ${join('AIza', 'Sy0123456789abcdefghijklmnopqrstuvw')} now`, hidden: 'Sy0123456789abcdefghij' },
    { rule: 'Anthropic API key', text: `use ${join('sk-ant-', 'api03-abcdefghijKLMNOPQRST')} now`, hidden: 'abcdefghijKLMNOPQRST' },
    { rule: 'OpenAI API key', text: `use ${join('sk-', 'abcdEFGH12'.repeat(4))} now`, hidden: 'abcdEFGH12' },
    {
      rule: 'private key block',
      text: `-----BEGIN OPENSSH ${PEM}-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQ\n-----END OPENSSH ${PEM}----- done`,
      hidden: 'b3BlbnNz', out: `${MASKED} done`,
    },
    {
      rule: 'private key block with no END line',
      text: `cat > id <<EOF\n-----BEGIN RSA ${PEM}-----\nMIIEowIBAAKCAQEAx`,
      hidden: 'MIIEow', out: `cat > id <<EOF ${MASKED}`,
    },
    { rule: 'generic, quoted with spaces round =', text: `api_key = "${QUOTED}"`, hidden: QUOTED },
    { rule: 'generic, upper case with a colon (the i flag)', text: `PASSWORD: "${QUOTED}"`, hidden: QUOTED },
    { rule: 'NAME= assignment', text: 'API_TOKEN=abc123def456', hidden: 'abc123def456' },
    { rule: 'NAME= assignment inside another value', text: '--from-literal=API_KEY=s3cr3tvalue', hidden: 's3cr3tvalue' },
    { rule: 'NAME= assignment after a ;', text: 'A=1;API_KEY=abc123', hidden: 'abc123' },
    { rule: 'NAME= assignment on the next line', text: 'HOST=db.local\nDB_PASSWORD=hunter2', hidden: 'hunter2', out: `HOST=db.local DB_PASSWORD=${MASKED}` },
    { rule: 'Authorization header', text: 'Authorization: Basic dXNlcjpodW50ZXIy', hidden: 'dXNlcjpodW50ZXIy' },
    { rule: 'Authorization, quoted name', text: "{'Authorization': 'Basic dXNlcjpodW50ZXIy'}", hidden: 'dXNlcjpodW50ZXIy' },
    { rule: 'Bearer', text: 'Bearer eyJhbGciOiJIUzI1NiJ9.x.y', hidden: 'eyJhbGci' },
    { rule: 'Bearer after a tab', text: 'Bearer\teyJhbGciOiJIUzI1NiJ9.x.y', hidden: 'eyJhbGci' },
    { rule: 'Bearer after a line feed', text: 'Bearer\neyJhbGciOiJIUzI1NiJ9.x.y', hidden: 'eyJhbGci' },
    { rule: 'URL query parameter', text: 'https://x.test/a?b=1&sig=abc123def', hidden: 'abc123def' },
    { rule: 'controls: an escape sequence', text: 'red \x1b[31mtext\x1b[0m', hidden: '\x1b' },
    { rule: 'controls: a C1 character', text: 'a\u009bb', hidden: '\u009b' },
    // eval row 5's own inputs, which more than one rule masks.
    { rule: 'eval: ?token=', text: 'https://x.test/cb?token=abc123def456', hidden: 'abc123def456' },
    { rule: 'eval: PASSWORD="…"', text: `PASSWORD="${QUOTED}"`, hidden: QUOTED },
  ]
  for (const row of rows) {
    const out = mask(row.text)
    expect({ rule: row.rule, holdsSecret: out.includes(row.hidden) }).toEqual({ rule: row.rule, holdsSecret: false })
    expect({ rule: row.rule, holdsControl: CONTROL.test(out) }).toEqual({ rule: row.rule, holdsControl: false })
    if (row.out !== undefined) expect(out).toBe(row.out)
  }
  expect(mask('Write .tasks/x/rd.md')).toBe('Write .tasks/x/rd.md')
})

test('no mask rule backtracks more than linearly', () => {
  // Each input nearly matches one rule. `out` is the whole output: the input itself where no rule applies.
  const rows: { text: string; out: string }[] = [
    { text: `${'k'.repeat(200000)}-=`, out: `${'k'.repeat(200000)}-=` },
    { text: `-----BEGIN ${'A '.repeat(100000)}`, out: `-----BEGIN ${'A '.repeat(100000)}` },
    { text: `-----BEGIN ${PEM}----- -----END ${'A '.repeat(100000)}`, out: MASKED },
    { text: `authorization: ${'a'.repeat(200000)}`, out: `authorization: ${MASKED}` },
    { text: `bearer ${'x'.repeat(200000)}`, out: `bearer ${MASKED}` },
    { text: `?token=${'x'.repeat(200000)}`, out: `?token=${MASKED}` },
    { text: `password: "${'a'.repeat(200000)}`, out: `password: "${'a'.repeat(200000)}` },
  ]
  for (const row of rows) {
    const start = Date.now()
    const out = mask(row.text)
    const ms = Date.now() - start
    const input = row.text.slice(0, 20)
    expect({ input, fast: ms < 2000 }).toEqual({ input, fast: true })
    expect({ input, sameOutput: out === row.out }).toEqual({ input, sameOutput: true })
  }
})

test('the mask holds every pattern bin/quorum-secrets has', () => {
  // The script's pattern lines, as tests/bin/quorum-secrets.bats checks the fixture holds them. Undo the shell
  // quoting ('\'' is a ') and the awk string escapes (\" is a ").
  const unquote = (s: string) => s.replace(/'\\''/g, "'").replace(/\\"/g, '"')
  const values = (name: string) =>
    [...SECRETS_PATTERN_LINES.matchAll(new RegExp(String.raw`\b${name} = "((?:\\.|[^"\\])*)"`, 'g'))].map(m => unquote(m[1]!))
  const keys = values(String.raw`re\[n\]`)
  const generic = values('generic')
  expect(keys.length).toBe(8)
  expect(generic.length).toBe(1)
  for (const key of keys) expect({ key, held: KEY_SOURCES.includes(key) }).toEqual({ key, held: true })
  expect(GENERIC_SOURCE).toBe(generic[0]!)
})
