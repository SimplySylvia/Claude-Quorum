// The dashboard's secret mask: every tool word, command argument and agent text the dashboard stores in `$.state` or
// draws passes through `mask` first. It holds bin/quorum-secrets' key patterns and its quoted-value `generic` rule,
// plus rules for a `NAME=value` secret, an Authorization header, a Bearer token and a URL's secret query value, and
// it removes control characters. No `$` here, so tests can call it directly.

import { stripControls } from './plan-md.js'

// What a masked secret reads as. It holds none of the secret.
export const MASKED = '••••'

// bin/quorum-secrets' `re[n]` patterns, each the awk text after unquoting. Keep them in step with that script.
export const KEY_SOURCES: readonly string[] = [
  String.raw`(A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}`,
  String.raw`-----BEGIN ([A-Z]+ )*PRIVATE KEY( BLOCK)?-----`,
  String.raw`(gh[pousr]_[A-Za-z0-9]{36}[A-Za-z0-9]*|github_pat_[A-Za-z0-9_]{22}[A-Za-z0-9_]*)`,
  String.raw`xox[abposr]-[A-Za-z0-9-]{10}[A-Za-z0-9-]*`,
  String.raw`(sk|rk)_live_[A-Za-z0-9]{20}[A-Za-z0-9]*`,
  String.raw`AIza[0-9A-Za-z_-]{35}`,
  String.raw`sk-ant-[A-Za-z0-9_-]{20}[A-Za-z0-9_-]*`,
  String.raw`sk-(proj-)?[A-Za-z0-9]{32}[A-Za-z0-9]*`,
]

// bin/quorum-secrets' `generic` value, held the same way: `[ \t]` stays a backslash and a `t`.
export const GENERIC_SOURCE = String.raw`(password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)["']?[ \t]*[:=][ \t]*["'][^"' \t]{12}[^"' \t]*["']`

// The private-key pattern matches only the header line, so the mask runs from the header through the next END line,
// or to the end of the text when there is none, to hide the key's body too. No m flag: `$` is the end of the text.
const PK = KEY_SOURCES.find(s => s.includes('PRIVATE KEY'))!
const PRIVATE_BLOCK = new RegExp(`${PK}[\\s\\S]*?(?:${PK.replace('BEGIN', 'END')}|$)`, 'g')
const KEYS = KEY_SOURCES.filter(s => s !== PK).map(s => new RegExp(s, 'g'))
// bin/quorum-secrets matches it on tolower(text), so here it ignores case.
const GENERIC = new RegExp(GENERIC_SOURCE, 'gi')

// A `NAME=` value: one quoted span, or the text up to whitespace, a quote, `&` or `;`.
const VALUE = /"[^"]*"?|'[^']*'?|[^\s"'&;]*/y

// `text` with the value of each `NAME=` whose name holds token, key, secret or password (any case) masked. Each
// `NAME=` start is tested on its own, so one inside another value (`--from-literal=API_KEY=…`) is still found. The
// name starts at a word boundary, which keeps the scan linear.
function maskAssignments(text: string): string {
  let out = ''
  let at = 0
  for (const m of text.matchAll(/\b([A-Za-z0-9_]+)=/g)) {
    const start = m.index + m[0].length
    if (start <= at || !/token|key|secret|password/i.test(m[1]!)) continue // inside a masked value, or not secret
    VALUE.lastIndex = start
    VALUE.exec(text)
    out += text.slice(at, start) + MASKED
    at = VALUE.lastIndex
  }
  return out + text.slice(at)
}

// `text` with each secret replaced by MASKED and no control character left. A tab or line break becomes a space
// first, so two words it split stay two words (`Bearer<TAB>token` reads `Bearer token`).
export function mask(text: string): string {
  let out = stripControls(text.replace(/[\t\n\v\f\r]/g, ' ')).replace(PRIVATE_BLOCK, MASKED)
  for (const re of KEYS) out = out.replace(re, MASKED)
  out = maskAssignments(out.replace(GENERIC, MASKED))
  out = out.replace(/(\bauthorization["']?[ \t]*:[ \t]*["']?)(?:[A-Za-z]+[ \t]+)?[^\s"',;]+/gi, `$1${MASKED}`)
  out = out.replace(/(\bbearer[ \t]+)[^\s"',;]+/gi, `$1${MASKED}`)
  return out.replace(/([?&](?:token|key|sig|secret)=)[^&#\s"']+/gi, `$1${MASKED}`)
}
