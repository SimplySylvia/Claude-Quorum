import { expect, test } from 'claude-code/testing'

import { cleanDiff, cutDiff, diffArgv, failedText, type Hunk, ignoreArgv, isRepoPath, rejectedText, untrackedArgv } from '../../hooks/dashboard/diff'

const B = 'b'.repeat(40)
const DIFF = ['git', 'diff', '--no-ext-diff', '--no-textconv', '--no-color']

test('diffArgv puts -- before every path in each git form', () => {
  const rows = [
    { f: { letter: 'M' as const, path: 'src/report/export.ts', oldPath: '' }, argv: [...DIFF, B, '--', 'src/report/export.ts'] },
    { f: { letter: 'A' as const, path: 'tests/new.test.ts', oldPath: '' }, argv: [...DIFF, B, '--', 'tests/new.test.ts'] },
    { f: { letter: 'D' as const, path: 'src/gone.ts', oldPath: '' }, argv: [...DIFF, B, '--', 'src/gone.ts'] },
    { f: { letter: 'M' as const, path: '-p.ts', oldPath: '' }, argv: [...DIFF, B, '--', '-p.ts'] },
    { f: { letter: 'R' as const, path: 'src/renamed.ts', oldPath: 'src/old.ts' }, argv: [...DIFF, '-M', B, '--', 'src/old.ts', 'src/renamed.ts'] },
  ]
  for (const row of rows) expect({ f: row.f, argv: diffArgv(row.f, B) }).toEqual(row)
  expect(ignoreArgv('tests/new.test.ts')).toEqual(['git', 'check-ignore', '-q', '--', 'tests/new.test.ts'])
  expect(untrackedArgv('tests/new.test.ts')).toEqual([...DIFF, '--no-index', '--', '/dev/null', 'tests/new.test.ts'])
})

test('isRepoPath refuses a path that leaves the repo', () => {
  const refused = [
    // eval.md row 8
    '../x.ts', '/etc/passwd', 'C:/x.ts', 'a/../../b.ts', './a.ts', '.git/config', 'src/.GIT/x', 'a\\..\\..\\b.ts', '..\\x',
    // rd.md requirement 8: empty, a leading `\`, any control character
    '', '\\etc\\passwd', 'a\u001bb.ts', 'a\rb.ts', 'a\u007fb.ts', 'a\u009bb.ts',
    // Windows and HFS+ aliases of `.git` (plan.md, ## Deviations)
    '.git./config', '.GIT /x', 'GIT~1/config', 'src/.git::$INDEX_ALLOCATION/x', '.../x', '.g\u200cit/config', '.git\ufeff/x',
  ]
  for (const path of refused) expect({ path, ok: isRepoPath(path) }).toEqual({ path, ok: false })
  for (const path of ['src/a.ts', 'a/.gitignore', 'docs/..x', '文档/说明.md']) expect({ path, ok: isRepoPath(path) }).toEqual({ path, ok: true })

  const argv = [
    { f: { letter: 'R' as const, path: 'src/renamed.ts', oldPath: '' }, argv: null },
    { f: { letter: 'R' as const, path: 'src/renamed.ts', oldPath: '..\\x' }, argv: null },
    { f: { letter: 'M' as const, path: '../x', oldPath: '' }, argv: null },
    { f: { letter: 'R' as const, path: 'src/renamed.ts', oldPath: 'src/old.ts' }, argv: [...DIFF, '-M', B, '--', 'src/old.ts', 'src/renamed.ts'] },
  ]
  for (const row of argv) expect({ f: row.f, argv: diffArgv(row.f, B) }).toEqual(row)
})

test('cleanDiff reads hunk bodies by their counts and drops every other line', () => {
  const rows: { name: string; out: string; want: ReturnType<typeof cleanDiff> }[] = [
    {
      name: 'headers dropped, body lines kept whatever follows their first character, controls gone, tabs expanded',
      out: [
        'diff --git a/f b/f', 'index 1111111..2222222 100644', '--- a/f', '+++ b/f',
        '@@ -1,3 +1,3 @@ fn()', ' keep\r', '--- x', '-gone', '+++y', '+\tx',
        'diff --git a/g b/g', '--- a/g', '+++ b/g',
        '@@ -5 +5 @@', '-\u001b[31mred\u001b[0m', '+del\u007f c1\u0085 osc\u001b]0;title\u0007end', '',
      ].join('\n'),
      want: {
        hunks: [
          { header: '@@ -1,3 +1,3 @@ fn()', lines: [' keep', '--- x', '-gone', '+++y', `+${' '.repeat(8)}x`] },
          { header: '@@ -5 +5 @@', lines: ['-[31mred[0m', '+del c1 osc]0;titleend'] },
        ],
        isBinary: false,
      },
    },
    {
      name: 'a hunk cut short by the end of the output gets counts from its kept lines',
      out: '@@ -1,5 +1,5 @@\n a\n-b\n+c\n',
      want: { hunks: [{ header: '@@ -1,2 +1,2 @@', lines: [' a', '-b', '+c'] }], isBinary: false },
    },
    {
      name: 'a line with another first character ends the hunk early and is read outside it',
      out: '@@ -1,3 +1,3 @@\n a\n@@ -9 +9 @@\n-x\n+y\n',
      want: { hunks: [{ header: '@@ -1,1 +1,1 @@', lines: [' a'] }, { header: '@@ -9 +9 @@', lines: ['-x', '+y'] }], isBinary: false },
    },
    {
      name: 'a hunk with no body line kept is dropped',
      out: '@@ -1,2 +1,2 @@\ndiff --git a/h b/h\n',
      want: { hunks: [], isBinary: false },
    },
    {
      name: 'a binary file with no hunk',
      out: 'diff --git a/a.png b/a.png\nindex 0000000..1111111\nBinary files /dev/null and b/a.png differ\n',
      want: { hunks: [], isBinary: true },
    },
    {
      name: 'an empty line inside a body with room on both sides is a blank context line',
      out: ['@@ -1,11 +1,11 @@', ' l1', ' l2', '', ' l4', ' l5', ' l6', ' l7', ' l8', ' l9', ' l10', ' l11', ''].join('\n'),
      want: { hunks: [{ header: '@@ -1,11 +1,11 @@', lines: [' l1', ' l2', ' ', ' l4', ' l5', ' l6', ' l7', ' l8', ' l9', ' l10', ' l11'] }], isBinary: false },
    },
    {
      name: 'a \\ line right after a used-up body joins it',
      out: '@@ -1 +1 @@\n-a\n+b\n\\ No newline at end of file\n',
      want: { hunks: [{ header: '@@ -1 +1 @@', lines: ['-a', '+b', '\\ No newline at end of file'] }], isBinary: false },
    },
    {
      name: 'a \\ line inside a body uses neither count',
      out: '@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+b\n\\ No newline at end of file\n',
      want: { hunks: [{ header: '@@ -1 +1 @@', lines: ['-a', '\\ No newline at end of file', '+b', '\\ No newline at end of file'] }], isBinary: false },
    },
    { name: 'empty output', out: '', want: { hunks: [], isBinary: false } },
  ]
  for (const row of rows) expect({ name: row.name, got: cleanDiff(row.out) }).toEqual({ name: row.name, got: row.want })
})

test('a failed diff run reads its first stderr line or its exit code', () => {
  expect(failedText('\n fatal: bad revision\n', 128)).toBe('diff failed: fatal: bad revision')
  expect(failedText('', 2)).toBe('diff failed: exit 2')
  expect(failedText(' \n\t\n', 2)).toBe('diff failed: exit 2')
  expect(failedText('\u001b[31merror\u001b[0m: no\u0007 such path\n', 1)).toBe('diff failed: [31merror[0m: no such path')
  expect(rejectedText(10_000)).toBe('diff timed out after 10 s')
  expect(rejectedText(25_000)).toBe('diff timed out after 10 s')
  expect(rejectedText(9_999)).toBe('diff failed: git could not start')
  expect(rejectedText(0)).toBe('diff failed: git could not start')
})

// A small seeded generator (mulberry32), so the random diffs are the same on every run.
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/
const oldSide = (lines: string[]) => lines.filter(l => l[0] === ' ' || l[0] === '-').length
const newSide = (lines: string[]) => lines.filter(l => l[0] === ' ' || l[0] === '+').length
const hunkOf = (header: string, body: string[]): Hunk => ({ header, lines: body })
const contextHunk = (start: number, size: number) => hunkOf(`@@ -${start},${size - 1} +${start},${size - 1} @@`, Array.from({ length: size - 1 }, (_, i) => ` l${i}`))

function randomHunk(rand: () => number, start: number): Hunk {
  const body: string[] = []
  const n = 1 + Math.floor(rand() * 30)
  for (let i = 0; i < n; i++) {
    const r = rand()
    if (r < 0.1 && body.length && body[body.length - 1]?.[0] !== '\\') body.push('\\ No newline at end of file')
    else body.push(`${r < 0.4 ? ' ' : r < 0.7 ? '-' : '+'}line ${i}`)
  }
  const count = (k: number) => (k === 1 && rand() < 0.5 ? '' : `,${k}`)  // git's short form leaves a count of 1 out
  return hunkOf(`@@ -${start}${count(oldSide(body))} +${start}${count(newSide(body))} @@`, body)
}

test("cutDiff keeps whole hunks and rewrites a cut first hunk's header", () => {
  // eval.md row 10's sizes: 6, 8 and 9 lines draw the first two; 50 hunks of 12 at 400 draw 33; 12 lines draw whole.
  const three = [contextHunk(1, 6), contextHunk(20, 8), contextHunk(40, 9)]
  expect(cutDiff(three, 20)).toEqual({ lines: [three[0], three[1]].flatMap(h => [h!.header, ...h!.lines]), isCut: true, isCharCut: false, shown: 14, total: 23 })
  const fifty = Array.from({ length: 50 }, (_, i) => contextHunk(1 + i * 20, 12))
  expect({ ...cutDiff(fifty, 400), lines: [] }).toEqual({ lines: [], isCut: true, isCharCut: false, shown: 396, total: 600 })
  const twelve = [contextHunk(1, 12)]
  expect(cutDiff(twelve, 20)).toEqual({ lines: [twelve[0]!.header, ...twelve[0]!.lines], isCut: false, isCharCut: false, shown: 12, total: 12 })
  expect(cutDiff([], 20)).toEqual({ lines: [], isCut: false, isCharCut: false, shown: 0, total: 0 })

  const rand = seeded(20261214)
  let cutFirst = 0
  for (let i = 0; i < 200; i++) {
    const hunks = Array.from({ length: 1 + Math.floor(rand() * 20) }, (_, k) => randomHunk(rand, 1 + k * 50))
    const limit = i % 2 ? 2 + Math.floor(rand() * 59) : 20
    const sizes = hunks.map(h => 1 + h.lines.length)
    const got = cutDiff(hunks, limit)
    expect({ i, total: got.total, shown: got.shown }).toEqual({ i, total: sizes.reduce((a, b) => a + b, 0), shown: got.lines.length })
    expect(got.lines.length).toBeLessThanOrEqual(limit)
    const first = hunks[0]!
    if (sizes[0]! > limit) {
      cutFirst++
      const kept = first.lines.slice(0, limit - 1)
      const [, a, c] = HEADER.exec(first.header) ?? []
      expect({ i, lines: got.lines, isCut: got.isCut }).toEqual({ i, lines: [`@@ -${a},${oldSide(kept)} +${c},${newSide(kept)} @@`, ...kept], isCut: true })
    } else {
      let k = 0
      for (let n = 0; k < hunks.length && n + sizes[k]! <= limit; k++) n += sizes[k]!
      expect({ i, lines: got.lines, isCut: got.isCut }).toEqual({ i, lines: hunks.slice(0, k).flatMap(h => [h.header, ...h.lines]), isCut: k < hunks.length })
    }
  }
  expect(cutFirst).toBeGreaterThan(0)
})

test("cutDiff keeps the drawn source within Code's 100000 characters", () => {
  // Code draws 100000 characters of source in all, and a diff cut mid-hunk doesn't parse: a minified file's one long
  // changed line is cut at its end, the hunk's header written out from what is kept.
  const long = [hunkOf('@@ -1 +1 @@', [`-${'a'.repeat(300_000)}`, `+${'b'.repeat(300_000)}`])]
  for (const limit of [20, 400]) {
    const got = cutDiff(long, limit)
    const source = got.lines.join('\n')
    expect(source.length).toBeLessThanOrEqual(100_000)
    expect({ isCut: got.isCut, isCharCut: got.isCharCut }).toEqual({ isCut: true, isCharCut: true })
    expect(got.lines[0]).toBe(`@@ -1,1 +1,${got.lines.length - 2} @@`)
    expect(got.lines[1]?.startsWith('-aaa')).toBe(true)
    expect(got.lines.slice(1).every(l => l[0] === '-' || l[0] === '+')).toBe(true)
  }
  // Whole hunks stop where the next would pass the limit: two hunks of 60000 characters draw the first alone.
  const two = [hunkOf('@@ -1,1 +1,1 @@', [`+${'x'.repeat(60_000)}`]), hunkOf('@@ -9,1 +9,1 @@', [`+${'y'.repeat(60_000)}`])]
  expect(cutDiff(two, 400)).toEqual({ lines: [two[0]!.header, ...two[0]!.lines], isCut: true, isCharCut: true, shown: 2, total: 4 })
  // A cut never splits a character in two.
  const wide = cutDiff([hunkOf('@@ -1,1 +1,1 @@', [`+${'😀'.repeat(60_000)}`])], 20)
  expect(wide.lines.join('\n').length).toBeLessThanOrEqual(100_000)
  expect(/[\uD800-\uDBFF]$/.test(wide.lines[1] ?? '')).toBe(false)
  // The room left shrinks with each kept line: of three 40000-character lines, two are kept whole and the third cut.
  const forty = (c: string) => `+${c.repeat(40_000)}`
  const three = cutDiff([hunkOf('@@ -1,0 +1,3 @@', [forty('p'), forty('q'), forty('r')])], 20)
  expect(three.lines.join('\n').length).toBeLessThanOrEqual(100_000)
  expect(three.lines.slice(0, 3)).toEqual(['@@ -1,0 +1,3 @@', forty('p'), forty('q')])
  expect(three.lines[3]?.startsWith('+rrr')).toBe(true)
  expect(three.lines[3]!.length).toBeLessThan(40_001)
})
