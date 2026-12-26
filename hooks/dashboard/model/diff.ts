// The Files tab diff's pure parts: the check a path from files.tsv passes before git sees it, git's argv forms for a
// file's diff (`--` always before the first path), the reader that keeps only hunk bodies from git's output, each
// line cleaned of tabs, control characters and format characters and cut to LINE_MAX characters, the cut at hunk
// edges, and the lines a failed run reads. No `$` here, so tests can call it directly.

import type { ChangedFile } from '../../../types'
import { stripControls } from './plan-md.js'
import { cellWidth } from './tree'

// A hunk: its `@@` line, then its kept body lines.
export type Hunk = { header: string; lines: string[] }
export type CleanDiff = { hunks: Hunk[]; isBinary: boolean }
type DiffRow = Pick<ChangedFile, 'letter' | 'path' | 'oldPath'>

export const DIFF_TIMEOUT_MS = 10_000, REFRESH_MAX_MS = 1_000, FIRST_LINES = 20, ALL_LINES = 400, CACHE_MAX = 20
// The longest drawn diff line, in characters (UTF-16 units): 400 lines of it and their newlines are 48 399, within the
// 100 000 the engine draws of a pane.
export const LINE_MAX = 120
// The app and the terminal draw a diff with its colours. VS Code would show its raw text, so it gets none.
export const drawsDiffs = (surface: string) => surface === 'terminal' || surface === 'desktop'
export const GIT_ENV = { GIT_OPTIONAL_LOCKS: '0', GIT_LITERAL_PATHSPECS: '1' }
const DIFF = ['git', 'diff', '--no-ext-diff', '--no-textconv', '--no-color']

const CONTROL = /[\u0000-\u001f\u007f-\u009f]/
// A format character (Unicode Cf: zero-width, bidi and joiner marks, U+FEFF, the soft hyphen, tags): the terminal
// draws one as U+FFFD, so a diff line drops it as it drops a control character.
const FORMAT = /\p{Cf}/u
const FORMATS = /\p{Cf}/gu
// The code points HFS+ ignores in a name (git's `core.protectHFS` list), so `.g‌it` can't name `.git` there.
const HFS_IGNORED = /[‌-‏‪-‮⁪-⁯﻿]/

// A path relative to the repo, inside it, and not in `.git`: not empty, no leading `/` or `\`, no `:` (a drive
// letter or an NTFS stream), no control or HFS+-ignored character, and no segment (split on `/` and `\`) that is
// empty, `.git` or `git~N` once its trailing dots and spaces are trimmed (Windows drops them), in any case.
export function isRepoPath(path: string): boolean {
  if (path === '' || path[0] === '/' || path[0] === '\\' || path.includes(':') || CONTROL.test(path) || HFS_IGNORED.test(path)) return false
  return path.split(/[/\\]/).every(segment => {
    if (segment === '') return true
    const name = segment.replace(/[. ]+$/, '').toLowerCase()
    return name !== '' && name !== '.git' && !/^git~\d+$/.test(name)
  })
}

// A row's path passes, and its old path too: an `R` row needs one, any other row may have none.
export function pathsOk(f: DiffRow): boolean {
  if (!isRepoPath(f.path)) return false
  if (f.letter === 'R') return f.oldPath !== '' && isRepoPath(f.oldPath)
  return f.oldPath === '' || isRepoPath(f.oldPath)
}

// The tracked diff's argv for a row against `base`, or null when its paths don't pass. Every git run takes its paths
// from this, so none can skip the check.
export function diffArgv(f: DiffRow, base: string): string[] | null {
  if (!pathsOk(f)) return null
  return f.letter === 'R' ? [...DIFF, '-M', base, '--', f.oldPath, f.path] : [...DIFF, base, '--', f.path]
}

export const ignoreArgv = (path: string) => ['git', 'check-ignore', '-q', '--', path]
export const untrackedArgv = (path: string) => [...DIFF, '--no-index', '--', '/dev/null', path]

// Each tab to spaces up to the next multiple of 8 columns from the text's start; a control or format character takes
// no column, since `cleanLine` removes it next.
function expandTabs(text: string): string {
  let out = ''
  let col = 0
  for (const c of text) {
    if (c === '\t') {
      const n = 8 - (col % 8)
      out += ' '.repeat(n)
      col += n
    } else {
      out += c
      if (!CONTROL.test(c) && !FORMAT.test(c)) col += cellWidth(c)
    }
  }
  return out
}

// `text`'s first characters, as many as fit in `n` UTF-16 units, never half of a pair.
function cutChars(text: string, n: number): string {
  let out = ''
  for (const c of text) {
    if (out.length + c.length > n) break
    out += c
  }
  return out
}

// A drawn diff line: its first LINE_MAX - 1 characters, never half a pair, then `…`, once it passes LINE_MAX.
export const cutLine = (line: string) => (line.length > LINE_MAX ? `${cutChars(line, LINE_MAX - 1)}…` : line)

const cleanLine = (raw: string) => stripControls(expandTabs(raw)).replace(FORMATS, '')

// `head` then `rest` cleaned, cut to LINE_MAX. Only a part of `rest` is cleaned, growing until it passes the cut by 2
// characters or is all of it: a tab's width and a control's or format character's removal hang on what comes before
// them, never after, so the kept characters are the same, and a 4 MiB line costs no more than its cut.
function cleanCut(head: string, rest: string): string {
  for (let n = 4 * LINE_MAX; ; n *= 4) {
    const line = head + cleanLine(rest.slice(0, n))
    if (n >= rest.length || line.length >= LINE_MAX + 2) return cutLine(line)
  }
}
// A body line's columns count from the one after its first character, which the cut keeps.
const cleanBody = (raw: string) => (raw === '' ? ' ' : cleanCut(raw[0]!, raw.slice(1)))

const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
const oldSide = (line: string) => line[0] === ' ' || line[0] === '-'
const newSide = (line: string) => line[0] === ' ' || line[0] === '+'

// A hunk's header written out from its kept lines: `a` and `c` stay, `b` counts the ` ` and `-` lines, `d` the ` `
// and `+` lines; a `\` line counts for neither.
function withCounts(header: string, lines: string[]): string {
  const m = HUNK.exec(header)
  return `@@ -${m?.[1] ?? '0'},${lines.filter(oldSide).length} +${m?.[3] ?? '0'},${lines.filter(newSide).length} @@`
}

// git's output with only its hunks kept, each read by its counts. Outside a body, a `@@` line opens a hunk and a
// `Binary files … differ` line marks a binary file; every other line is dropped. Inside a body, the raw first
// character decides; an empty line with room on both sides is a blank context line. A hunk that ends early (another
// first character, or the output's end) gets its header from its kept lines, and one with none kept is dropped. Each
// kept line, its `@@` line too, is cut to LINE_MAX once read; the cut changes no count and no first character.
export function cleanDiff(stdout: string): CleanDiff {
  const rows = stdout.split('\n')
  if (rows[rows.length - 1] === '') rows.pop()
  const hunks: Hunk[] = []
  let isBinary = false
  let hunk: Hunk | null = null
  let oldLeft = 0
  let newLeft = 0
  const endEarly = () => {
    if (hunk && hunk.lines.length) hunks.push({ header: withCounts(hunk.header, hunk.lines), lines: hunk.lines })
    hunk = null
  }
  for (const raw of rows) {
    if (hunk) {
      const c = raw[0]
      const isUsedUp = oldLeft === 0 && newLeft === 0
      if (isUsedUp) {
        if (c === '\\' && hunk.lines[hunk.lines.length - 1]?.[0] !== '\\') hunk.lines.push(cleanBody(raw))
        hunks.push(hunk)
        hunk = null
        if (c === '\\') continue
      } else if ((c === ' ' || raw === '') && oldLeft > 0 && newLeft > 0) {
        hunk.lines.push(cleanBody(raw))
        oldLeft--
        newLeft--
        continue
      } else if (c === '-' && oldLeft > 0) {
        hunk.lines.push(cleanBody(raw))
        oldLeft--
        continue
      } else if (c === '+' && newLeft > 0) {
        hunk.lines.push(cleanBody(raw))
        newLeft--
        continue
      } else if (c === '\\') {
        hunk.lines.push(cleanBody(raw))
        continue
      } else {
        endEarly()
      }
    }
    const line = cleanLine(raw)
    const m = HUNK.exec(line)
    if (m) {
      hunk = { header: cutLine(line), lines: [] }
      oldLeft = m[2] === undefined ? 1 : Number(m[2])
      newLeft = m[4] === undefined ? 1 : Number(m[4])
    } else if (/^Binary files .* differ$/.test(line)) {
      isBinary = true
    }
  }
  if (hunk && oldLeft === 0 && newLeft === 0) hunks.push(hunk)
  else endEarly()
  return { hunks, isBinary }
}

// The first view of a diff: whole hunks (a hunk counts as its `@@` line plus its body) while the total stays at most
// `limit` lines, and always the first. A first hunk over `limit` keeps its first `limit - 1` body lines, and its header
// is written out from them. `total` is the size of every hunk.
export function cutDiff(hunks: Hunk[], limit: number): { lines: string[]; isCut: boolean; shown: number; total: number } {
  const size = (h: Hunk) => 1 + h.lines.length
  const total = hunks.reduce((n, h) => n + size(h), 0)
  const first = hunks[0]
  if (first && size(first) > limit) {
    const body = first.lines.slice(0, Math.max(0, limit - 1))
    const lines = [withCounts(first.header, body), ...body]
    return { lines, isCut: true, shown: lines.length, total }
  }
  const lines: string[] = []
  let k = 0
  while (k < hunks.length && lines.length + size(hunks[k]!) <= limit) {
    lines.push(hunks[k]!.header, ...hunks[k]!.lines)
    k++
  }
  return { lines, isCut: k < hunks.length, shown: lines.length, total }
}

// A run that resolved with a failing exit: its first stderr line that isn't blank once cleaned, or its exit code.
// Not yet cut to the row.
export function failedText(stderr: string, exitCode: number): string {
  const line = stderr.split('\n').map(l => cleanLine(l).trim()).find(l => l !== '')
  return line ? `diff failed: ${line}` : `diff failed: exit ${exitCode}`
}

// A run that rejected: a timeout when it took the whole 10 s, else git didn't start.
export function rejectedText(elapsedMs: number): string {
  return elapsedMs >= DIFF_TIMEOUT_MS ? 'diff timed out after 10 s' : 'diff failed: git could not start'
}
