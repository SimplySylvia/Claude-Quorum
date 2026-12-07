// The dependency-free readers of a task's files (plan.md, files.tsv, survivors, ticket.md, rd.md) and the Plan model
// both plan views share. The dashboard imports it, and plan.html inlines it as is in its module script element. So it
// is plain JavaScript: no imports, no type syntax, and no Node or browser globals. Its types are in plan-md.d.ts.
//
// Comments in plan.md: a same-line <!-- … --> is removed from a value, and a line inside a multi-line <!-- … -->
// block is never read as a field, heading, bullet, risk or Changes line. Fenced blocks are read as code only.

// The lines under a "## <heading>" line, up to the next # or ## heading.
export function section(text, heading) {
  const lines = text.split('\n')
  const start = lines.findIndex(l => l.trim() === `## ${heading}`)
  if (start < 0) return []
  const end = lines.findIndex((l, i) => i > start && /^#{1,2}\s/.test(l))
  return lines.slice(start + 1, end < 0 ? undefined : end)
}

// A markdown table's body rows as trimmed cells, header and separator left out. In a cell, \| is a literal |.
export function tableRows(lines) {
  const rows = lines.filter(l => l.trim().startsWith('|'))
    .map(l => l.trim().replace(/\\\|/g, '\u0001').replace(/^\||\|$/g, '').split('|').map(c => c.replace(/\u0001/g, '|').trim()))
  return rows.filter((cells, i) => !cells.every(c => /^:?-+:?$/.test(c)) && !(i === 0 && cells[0] === '#'))
}

// Markdown down to plain text for a one-line label: no emphasis, code ticks, or links.
export function plain(text) {
  return text.replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim()
}

// How many steps plan.md has under "## Steps" (bin/quorum-plan steps).
export function countPlanSteps(plan) {
  return section(plan, 'Steps').filter(l => /^\d+\.\s/.test(l)).length
}

// plan.md's steps, with the lines `quorum-plan show N` prints for each (bin/quorum-plan's steps_section and show awk,
// rule for rule): the section runs from the line "## Steps" to the next # or ## heading; a step is its numbered line,
// then each line that repeats its own number or is indented, skipping blank ones, up to the next numbered or
// unindented line. A number already read is ignored, with its indented lines, since `show N` stops at its first run.
export function parsePlanSteps(plan) {
  const lines = plan.split('\n')
  const start = lines.indexOf('## Steps')
  if (start < 0) return []
  const steps = []
  const seen = new Set()
  let cur = null
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i] ?? ''
    if (/^#{1,2}[ \t]/.test(l)) break
    const num = /^(\d+)\.[ \t]/.exec(l)?.[1]
    if (cur && num === cur.num) { cur.step.to = i + 1; continue }
    if (num !== undefined) {
      cur = null
      if (seen.has(num)) continue
      seen.add(num)
      const bold = /\*\*(.+?)\*\*/.exec(l)?.[1]
      const reqs = /·[ \t]*requirements:([^·]*)/.exec(l)?.[1] ?? ''
      const step = {
        n: Number(num),
        title: plain(bold ?? l.replace(/^\d+\.[ \t]+/, '')),
        requirements: requirementNumbers(reqs),
        from: i + 1,
        to: i + 1,
      }
      steps.push(step)
      cur = { num, step }
      continue
    }
    if (!cur || /^[ \t]*$/.test(l)) continue
    if (/^[ \t]/.test(l)) cur.step.to = i + 1
    else cur = null
  }
  return steps
}

const isFence = l => l.trim().startsWith('```')

// Each line of the plan as the parser reads it, by index: null inside a multi-line comment or when only a comment
// was on it, else the line with its same-line comments removed. Fenced lines (the fences included) come back as is,
// with `fenced` true, since a <!-- in code isn't a comment; an opening fence also has `opens` true.
function readLines(text) {
  const out = []
  let inComment = false
  let inFence = false
  for (const raw of text.split('\n')) {
    if (inFence) {
      out.push({ text: raw, fenced: true })
      if (isFence(raw)) inFence = false
      continue
    }
    let l = raw
    if (inComment) {
      const close = l.indexOf('-->')
      if (close < 0) { out.push({ text: null, fenced: false }); continue }
      inComment = false
      l = l.slice(close + 3)
    } else if (isFence(l)) {
      inFence = true
      out.push({ text: raw, fenced: true, opens: true })
      continue
    }
    const had = l !== raw || l.includes('<!--')
    l = l.replace(/<!--.*?-->/g, '')
    const open = l.indexOf('<!--')
    if (open >= 0) { inComment = true; l = l.slice(0, open) }
    out.push({ text: had && l.trim() === '' ? null : l.trimEnd(), fenced: false })
  }
  return out
}

// The read lines under a "## <heading>" line outside comments and fences, up to the next # or ## heading.
function linesUnder(read, heading) {
  const start = read.findIndex(r => !r.fenced && r.text !== null && r.text.trim() === `## ${heading}`)
  if (start < 0) return []
  const out = []
  for (let i = start + 1; i < read.length; i++) {
    const r = read[i]
    if (!r.fenced && r.text !== null && /^#{1,2}\s/.test(r.text)) break
    out.push(r)
  }
  return out
}

// A step line's requirements: each token `<n>` or `<n><letter>` as its number n (bin/quorum-validate's
// `r=${r%[a-z]}`, so `4b` counts as 4), once each, in first-seen order; any other token is skipped.
function requirementNumbers(list) {
  const out = []
  for (const t of list.split(/[,\s]+/)) {
    const m = /^(\d+)[a-z]?$/.exec(t)
    if (m && !out.includes(Number(m[1]))) out.push(Number(m[1]))
  }
  return out
}

// A placeholder bullet, with a trailing `.` removed: `None` or `None apply`, alone or with a reason in parentheses or
// after a colon, or anything starting `Not applicable`, in any case.
function isPlaceholder(b) {
  const t = b.replace(/\.$/, '')
  return /^none( apply)?\s*(\(.*\)|:.*)?$/i.test(t) || /^not applicable\b/i.test(t)
}

// A section's column-0 bullets, each with the indented lines after it joined on, comments and fences left out.
function bullets(lines) {
  const out = []
  let cur = null
  for (const r of lines) {
    if (r.fenced || r.text === null) continue
    const m = /^-\s+(.*)$/.exec(r.text)
    if (m) { cur = out.push(m[1].trim()) - 1; continue }
    if (cur !== null && /^[ \t]+\S/.test(r.text)) out[cur] = `${out[cur]} ${r.text.trim()}`
    else cur = null
  }
  return out
}

// The head's column-0 bullets, joined on as bullets() joins them but keeping each field's Markdown: an indented
// `-`, `*`, `+` or `<n>.` line starts a line of its own, indented by how far it sits past the field's first
// indented line, and an indented line after a blank line starts a new paragraph. A line that isn't indented ends it.
function fieldBullets(lines) {
  const out = []
  let cur = null
  let base = 0
  let blank = false
  for (const r of lines) {
    if (r.fenced || r.text === null) continue
    const m = /^-\s+(.*)$/.exec(r.text)
    if (m) { cur = out.push(m[1].trim()) - 1; base = -1; blank = false; continue }
    if (cur === null) continue
    if (r.text.trim() === '') { blank = true; continue }
    const ind = /^[ \t]+/.exec(r.text)
    if (!ind) { cur = null; continue }
    if (base < 0) base = ind[0].length
    const t = r.text.trim()
    if (blank) out[cur] += `\n\n${t}`
    else if (/^([-*+]|\d+[.)])\s/.test(t)) out[cur] += `\n${' '.repeat(Math.max(0, ind[0].length - base))}${t}`
    else out[cur] += ` ${t}`
    blank = false
  }
  return out
}

// A table's rows after its header and separator, as trimmed cells.
function bodyRows(lines) {
  const rows = lines.filter(r => !r.fenced && r.text !== null && r.text.trim().startsWith('|')).map(r => r.text)
  return tableRows(rows.length > 1 && tableRows([rows[1]]).length === 0 ? rows.slice(2) : rows)
}

// The step numbers in "1, 2" or "1 and 2" text.
const numbers = text => (text.match(/\d+/g) ?? []).map(Number)

const FIELD = /^([ \t]+)- (Why|Depends on|Reuses|Convention|Trade-off|Commit|Kind|Sketch|Diff):(.*)$/
const KEYS = { Why: 'why', 'Depends on': 'dependsOn', Reuses: 'reuses', Convention: 'convention', 'Trade-off': 'tradeOff', Commit: 'commit', Kind: 'kind' }

// A step's paths: the backticked words after the step line's first " — " and before " · requirements:", as
// bin/quorum-files' plan join reads them (no blank, no leading -, no trailing /, a :line dropped, .tasks/ left out),
// each with `deleted` when " (delete)" follows it. A path named twice is listed once, deleted if either marks it.
function stepFiles(line) {
  const i = line.indexOf(' — ')
  if (i < 0) return []
  let s = line.slice(i + 3)
  const j = s.indexOf(' · requirements:')
  if (j >= 0) s = s.slice(0, j)
  const part = s.split('`')
  const files = []
  for (let m = 1; m < part.length - 1; m += 2) {
    let p = part[m] ?? ''
    if (p === '' || /[ \t]/.test(p) || p.startsWith('-') || p.endsWith('/')) continue
    p = p.replace(/:[0-9]+$/, '')
    if (p === '.tasks' || p.startsWith('.tasks/')) continue
    const deleted = /^ \(delete\)/.test(part[m + 1] ?? '')
    const had = files.find(f => f.path === p)
    if (had) had.deleted = had.deleted || deleted
    else files.push({ path: p, deleted })
  }
  return files
}

// `Depends on:`'s three forms; anything else is no dependency.
function dependsOn(value) {
  if (/^step \d+$/.test(value) || /^steps \d+(, \d+)+$/.test(value)) return numbers(value)
  return []
}

// One step's fields, read from its lines from..to (1-based, inclusive). Sketch and Diff each take the next fence. A
// fence opens only where readLines opened one, so a step that starts inside an earlier step's unclosed fence skips
// those fenced lines and its closing fence, and never reads a comment line as code.
function readStep(step, read) {
  const line = read[step.from - 1]?.text ?? ''
  const fields = { why: '', dependsOn: '', reuses: '', convention: '', tradeOff: '', commit: '', kind: '' }
  let sketch = null
  let diff = null
  let want = null
  let fence = null
  for (let i = step.from; i < step.to; i++) {
    const r = read[i]
    if (fence) {
      if (isFence(r.text)) fence = null
      else fence.code.push(r.text.startsWith(fence.indent) ? r.text.slice(fence.indent.length) : '')
      continue
    }
    if (r.text === null) continue
    if (r.fenced) {
      if (!r.opens) continue
      const lang = r.text.trim().replace(/^`+/, '').trim()
      const code = []
      if (want?.field === 'Sketch') sketch = { lang, code }
      if (want?.field === 'Diff') diff = { path: want.path, lang, code }
      fence = { indent: /^[ \t]*/.exec(r.text)[0], code }
      want = null
      continue
    }
    const m = FIELD.exec(r.text)
    if (!m) continue
    const depth = m[1].length
    const parts = [m[3].trim()]
    for (let k = i + 1; k < step.to; k++) {
      const next = read[k]
      if (next.text === null) continue
      if (next.fenced || FIELD.test(next.text) || next.text.trim() === '' || /^[ \t]*/.exec(next.text)[0].length <= depth) break
      parts.push(next.text.trim())
      i = k
    }
    const value = parts.filter(v => v !== '').join(' ')
    if (m[2] === 'Sketch') want = { field: 'Sketch', path: '' }
    else if (m[2] === 'Diff') want = { field: 'Diff', path: /`([^`]+)`/.exec(value)?.[1] ?? '' }
    else fields[KEYS[m[2]]] = value
  }
  return {
    ...step,
    files: stepFiles(line),
    mechanical: /·\s*mechanical/.test(line),
    why: fields.why,
    dependsOn: dependsOn(fields.dependsOn),
    reuses: fields.reuses,
    convention: fields.convention,
    tradeOff: fields.tradeOff,
    commit: fields.commit,
    kind: fields.kind.split(',').map(k => k.trim()).filter(k => k !== ''),
    sketch,
    diff,
  }
}

// A Flow node: its name, then an optional " (kind, new|existing[, step N])".
function flowNode(text) {
  const m = /^(.*?)\s*\(([^()]*)\)$/.exec(text)
  const attrs = m ? m[2].split(',').map(a => a.trim()) : []
  if (!m || (attrs[1] !== 'new' && attrs[1] !== 'existing')) return { name: text, kind: '', new: null, step: null }
  const step = /^step (\d+)$/.exec(attrs[2] ?? '')
  return { name: m[1], kind: attrs[0] ?? '', new: attrs[1] === 'new', step: step ? Number(step[1]) : null }
}

// The whole plan as structured data. A missing section gives '', [], null or empty strings, and never throws.
export function parsePlan(text) {
  const read = readLines(text)
  const head = []
  for (const r of read) {
    if (r.fenced || r.text === null) continue
    if (/^##\s/.test(r.text)) break
    head.push(r)
  }
  // A `- **<name>:** ` field, with its indented continuation lines, sub-bullets and later paragraphs, as Markdown.
  const fields = fieldBullets(head)
  const item = name => {
    const m = fields.map(b => new RegExp(`^\\*\\*${name}:\\*\\*[ \\t]*([\\s\\S]*)$`).exec(b)).find(Boolean)
    return m ? m[1].trim() : ''
  }
  const title = head.map(r => /^#\s+Plan:\s*(.*)$/.exec(r.text)).find(Boolean)

  const decide = []
  for (const b of bullets(linesUnder(read, 'At a glance'))) {
    const m = /^\*\*Decide:\*\*\s*(.*)$/.exec(b)
    if (!m || m[1].trim() === 'none') continue
    const rec = /^(.*?)\s*\(recommended:\s*(.*)\)$/.exec(m[1].trim())
    decide.push(rec ? { question: rec[1], recommended: rec[2].trim() } : { question: m[1].trim(), recommended: '' })
  }

  const riskLines = linesUnder(read, 'Risks and open questions')
  const risks = bullets(riskLines.length ? riskLines : linesUnder(read, 'Risks'))
    .filter(b => !isPlaceholder(b))
    .map(b => ({ text: b, steps: numbers(/\(steps? (\d+(?:, \d+)*)\)\.?$/.exec(b)?.[1] ?? '') }))

  const changes = []
  read.forEach((r, i) => {
    const m = !r.fenced && r.text !== null ? /^## Changes in round (\d+)\s*$/.exec(r.text) : null
    if (!m) return
    const below = []
    for (let k = i + 1; k < read.length && (read[k].fenced || read[k].text === null || !/^#{1,2}\s/.test(read[k].text)); k++) below.push(read[k])
    const lines = bullets(below).map(b => {
      const answers = /\(answers ([^()]*)\)\.?$/.exec(b)?.[1] ?? ''
      const tokens = answers.split(/[,\s]+/)
      return {
        text: b,
        steps: numbers(/^Steps? (\d+(?:, \d+)*)[:,]/.exec(b)?.[1] ?? ''),
        ids: tokens.filter(t => /^[A-Z]\d+$/.test(t)),
        user: tokens.includes('user'),
      }
    })
    changes.push({ round: Number(m[1]), lines })
  })

  const nodes = []
  const edges = []
  for (const b of bullets(linesUnder(read, 'Flow'))) {
    const m = /^(.+?)\s+->\s+(.+?):\s+(.*)$/.exec(b)
    if (!m) continue
    const from = flowNode(m[1].trim())
    const to = flowNode(m[2].trim())
    for (const node of [from, to]) if (!nodes.some(n => n.name === node.name)) nodes.push(node)
    edges.push({ from: from.name, to: to.name, label: m[3].trim() })
  }

  const endpoint = { method: '', path: '' }
  const items = []
  for (const b of bullets(linesUnder(read, 'Contract'))) {
    const m = /^\*\*(.+?)(?:\s+\(([^()]*)\))?:\*\*\s*(.*)$/.exec(b)
    if (!m) continue
    if (m[1] === 'Endpoint') {
      const e = /^(\S+)\s*(.*)$/.exec(m[3].trim())
      endpoint.method = e?.[1] ?? ''
      endpoint.path = e?.[2] ?? ''
    } else items.push({ label: m[1], side: m[2] ?? '', text: m[3].trim() })
  }

  return {
    title: title ? title[1].trim() : '',
    slug: item('Slug').replace(/`/g, ''),
    risk: item('Risk tier'),
    approach: item('Approach'),
    decide,
    steps: parsePlanSteps(text).map(step => readStep(step, read)),
    tests: bodyRows(linesUnder(read, 'Tests')).map(c => ({ requirement: c[0] ?? '', test: c[1] ?? '', asserts: c[2] ?? '', whyFails: c[3] ?? '' })),
    coverage: bodyRows(linesUnder(read, 'Requirement coverage')).map(c => ({ requirement: c[0] ?? '', steps: c[1] ?? '', checks: c[2] ?? '' })),
    docs: bullets(linesUnder(read, 'Docs')).filter(b => !isPlaceholder(b)),
    accessibility: bullets(linesUnder(read, 'Accessibility')).filter(b => !isPlaceholder(b)),
    lessons: bullets(linesUnder(read, 'Lessons')).filter(b => !isPlaceholder(b)),
    checksChanges: bullets(linesUnder(read, 'Checks changes')).filter(b => !isPlaceholder(b)),
    security: bullets(linesUnder(read, 'Security')).filter(b => !isPlaceholder(b)),
    deviations: bullets(linesUnder(read, 'Deviations')),
    risks,
    changes,
    flow: { nodes, edges },
    contract: { endpoint, items },
  }
}

// ---- The files beside plan.md

// `text` without its control characters (C0, DEL and C1), so a message can't carry a terminal's control codes.
export function stripControls(text) {
  return text.replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
}

// .tasks/<slug>/files.tsv (bin/quorum-files record): its header, then one row per file, `LETTER ADDED REMOVED PATH
// OLD_PATH STEPS FIX` tab-separated, `-` for an empty field. Strict: a bad header or any bad row is no list (null).
export function parseFileList(text) {
  const [first = '', ...rest] = text.split('\n')
  const h = /^# quorum-files 1 head=([0-9a-f]{40}) base=([0-9a-f]{40}|-) since=([0-9a-f]{4,40}|-) recorded=(\d+)$/.exec(first)
  if (!h) return null
  const dash = v => (v === '-' ? '' : v)
  const lines = v => (v === '-' ? null : v === 'bin' ? 'bin' : Number(v))
  const files = []
  for (const row of rest) {
    if (row === '') continue
    const f = row.split('\t')
    const [letter = '', added = '', removed = '', path = '', oldPath = '', steps = '', fix = ''] = f
    if (f.length !== 7 || !/^[MADR]$/.test(letter) || !/^(\d+|bin|-)$/.test(added) || !/^(\d+|bin|-)$/.test(removed)
      || path === '' || oldPath === '' || !/^(-|\d+(,\d+)*)$/.test(steps) || !/^[01-]$/.test(fix)) return null
    files.push({
      letter,
      added: lines(added),
      removed: lines(removed),
      path,
      oldPath: dash(oldPath),
      steps: steps === '-' ? [] : steps.split(',').map(Number),
      fix: fix === '-' ? null : fix === '1',
    })
  }
  return { head: h[1] ?? '', base: dash(h[2] ?? ''), since: dash(h[3] ?? ''), recorded: Number(h[4]), files }
}

// The findings a voter's survivors.md kept, in order: `[TAG] file:line — Pattern Category: X`, then an optional
// `Confidence: N` line under it, and an optional `Security: <kind>` line in its body, as bin/quorum-findings reads
// them. The `file:line` is optional: a finding without one gets `loc: ''`, so the list's length matches
// countFindings. A Security: line counts only while its finding is open, as records() decides: a `#` heading or a
// DROP, KEEP or Summary: line closes it, and so does a line after a blank one that isn't indented and isn't a key.
// A plan-mode finding's `ID: <letter><digits>` line (what bin/quorum-validate reads) sets its `id` the same way; a
// finding without one has no `id` key.
export function keptFindings(text) {
  const out = []
  let isOpen = false
  let blank = false
  for (const line of text.split('\n')) {
    const m = /^\[(IMPORTANT|NIT|PRE-EXISTING)\]\s+(?:(\S+:\d+)\s*)?(?:[—-]+\s*)?(.*)$/.exec(line)
    if (m) {
      const rest = (m[3] ?? '').trim()
      out.push({ tag: m[1], loc: m[2] ?? '', title: /Pattern Category:\s*(.+)$/.exec(rest)?.[1]?.trim() ?? rest, confidence: null, security: null })
      isOpen = true
      continue
    }
    const c = /^Confidence:\s*(\d{1,3})\s*$/.exec(line)
    const last = out[out.length - 1]
    if (c && last && last.confidence === null) last.confidence = Number(c[1])
    if (/^#/.test(line) || /^(DROP|KEEP|Summary:)/.test(line)) isOpen = false
    if (!isOpen) continue
    if (/^[ \t]*$/.test(line)) { blank = true; continue }
    if (blank && !/^[ \t]/.test(line) && !/^(Confidence|Mechanism|Why|Fix|Evidence|Pattern Category|Security|ID):/.test(line)) { isOpen = false; blank = false; continue }
    blank = false
    const s = /^Security:\s*(.*\S)\s*$/.exec(line)
    if (s && last && last.security === null) last.security = s[1] ?? null
    const id = /^ID:\s*([A-Z]\d+)\b/.exec(line)
    if (id && last && last.id === undefined) last.id = id[1]
  }
  return out
}

// The items on plan.md (`planPath`, repo-relative) whose line falls in a step's span, `from` to `to`, both ends
// included; an item without a line is in no span.
export function findingsInSpan(findings, planPath, from, to) {
  return findings.filter(f => f.path === planPath && f.line !== null && f.line >= from && f.line <= to)
}

// .tasks/<slug>/ticket.md, in the format bin/quorum-ticket save writes: the `- **<Field>:** ` lines before the first
// `## ` line, `none` or empty giving null; `url` only when it is an https link of at most 2,048 characters (the
// engine's Link href limit); the Summary's `> ` lines joined with \n; and each `- AC<n>: <text>` criterion. Every
// string is stripped of control characters. An empty or blank text is no ticket (null).
export function parseTicketMd(text) {
  if (text.trim() === '') return null
  const lines = text.split('\n')
  const end = lines.findIndex(l => l.startsWith('## '))
  const head = end < 0 ? lines : lines.slice(0, end)
  const field = name => {
    const line = head.find(l => l.startsWith(`- **${name}:** `) || l === `- **${name}:**`)
    const v = line === undefined ? '' : stripControls(line.slice(`- **${name}:**`.length)).trim()
    return v === '' || v === 'none' ? null : v
  }
  const url = field('URL')
  const summary = section(text, 'Summary').filter(l => l.startsWith('>')).map(l => stripControls(l.replace(/^> ?/, '')))
  const criteria = []
  for (const l of section(text, 'Acceptance criteria')) {
    const m = /^- (AC\d+): (.*)$/.exec(l)
    if (m) criteria.push({ id: m[1] ?? '', text: stripControls(m[2] ?? '').trim() })
  }
  return {
    tracker: field('Tracker'),
    id: field('ID'),
    url: url !== null && /^https:\/\/\S+$/.test(url) && url.length <= 2048 ? url : null,
    title: field('Title'),
    status: field('Status'),
    priority: field('Priority'),
    snapshot: field('Snapshot'),
    summary: summary.join('\n'),
    criteria,
  }
}

// rd.md's `## Ticket criteria`, in bin/quorum-validate's ticket_criteria grammar: `- AC<n> → <n>, <n><letter>` maps
// a criterion to requirements, `- AC<n> → left out: <why>` leaves it out, and `- none: …` and any other line give no
// entry. Every string is stripped of control characters. No such section is null.
export function parseTicketCriteria(rd) {
  if (!rd.split('\n').some(l => l.trim() === '## Ticket criteria')) return null
  const out = []
  for (const raw of section(rd, 'Ticket criteria')) {
    if (!raw.startsWith('- ')) continue
    const l = stripControls(raw).replace(/[ \t]+$/, '')
    if (l.startsWith('- none:')) continue
    const m = /^- (AC\d+) → (.*)$/.exec(l)
    if (!m) continue
    const id = m[1] ?? ''
    const rest = m[2] ?? ''
    const out1 = /^left out:[ \t]*(.*)$/.exec(rest)
    if (out1) {
      const why = (out1[1] ?? '').trim()
      if (why !== '') out.push({ id, leftOut: why })
      continue
    }
    const reqs = rest.split(', ')
    if (reqs.every(r => /^\d+[a-z]?$/.test(r))) out.push({ id, reqs })
  }
  return out
}

// .tasks/<slug>/plan-notes.md, the notes the Plan tab saves and the plan skill reads: `# Plan notes: <slug>`, then one
// section per note, in step order with the whole plan last. A section is its heading at column 0,
// `## Step <n>: <title>` or `## Whole plan`, then the note's lines, each written with two leading spaces so that none
// can start a heading.

// `text` without its control characters other than \n (ESC, BEL, C1 bytes, \r and tabs go).
function stripNoteControls(text) {
  return text.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '')
}

// A note heading's key ('step:<n>' or 'whole'), step and title; any other line is null.
function noteHeading(line) {
  const l = stripNoteControls(line)
  if (l === '## Whole plan') return { key: 'whole', step: null, title: '' }
  const m = /^## Step (\d+): (.*)$/.exec(l)
  if (!m) return null
  const step = Number(m[1])
  return { key: `step:${step}`, step, title: (m[2] ?? '').trim() }
}

// The lines before the first note heading, and each note's key with its heading and lines as written.
function noteSections(text) {
  const preface = []
  const sections = []
  for (const l of text.split('\n')) {
    const h = noteHeading(l)
    const last = sections[sections.length - 1]
    if (h) sections.push({ key: h.key, heading: h, lines: [l] })
    else if (last) last.lines.push(l)
    else preface.push(l)
  }
  return { preface, sections }
}

// `lines` without its trailing blank lines.
function dropTrailingBlanks(lines) {
  const out = lines.slice()
  while (out.length > 0 && (out[out.length - 1] ?? '').trim() === '') out.pop()
  return out
}

// Each note with text, in file order: its key, step (null for the whole plan), title ('' for the whole plan) and
// text, without the two-space indent and trailing blank lines, inner newlines kept. Lines before the first note
// heading, and other column-0 lines starting with #, are skipped. Control characters other than \n are dropped.
export function parsePlanNotes(text) {
  const out = []
  for (const s of noteSections(text).sections) {
    const body = s.lines.slice(1).map(stripNoteControls).filter(l => !l.startsWith('#')).map(l => l.replace(/^ {2}/, ''))
    const note = dropTrailingBlanks(body).join('\n')
    if (note !== '') out.push({ key: s.key, step: s.heading.step, title: s.heading.title, text: note })
  }
  return out
}

// plan-notes.md's text with the note `at.key` set to `note`: its section replaced, with `at.title` as its heading's
// title, or added before the first section that sorts after it, or removed when the note is empty after trimming.
// Every other section's lines are kept as written. A blank `text` gets the `# Plan notes: <slug>` header first; the
// result ends with one \n, or is '' when nothing is left. A key other than `step:<n>` or `whole` changes nothing.
export function setPlanNote(text, at, note) {
  const m = /^step:(\d+)$/.exec(at.key)
  if (!m && at.key !== 'whole') return text
  const key = m ? `step:${Number(m[1])}` : 'whole'
  const order = k => (k === 'whole' ? Infinity : Number(k.slice('step:'.length)))
  const title = stripNoteControls(at.title).replace(/\s*\n\s*/g, ' ').trim()
  const lines = stripNoteControls(note).split('\n')
  while (lines.length > 0 && (lines[0] ?? '').trim() === '') lines.shift()
  const body = dropTrailingBlanks(lines)
  const heading = m ? `## Step ${order(key)}: ${title}` : '## Whole plan'
  const own = body.length === 0 ? [] : [heading, ...body.map(l => (l.trim() === '' ? '  ' : `  ${l}`)), '']

  const { preface, sections } = noteSections(text)
  const hit = sections.findIndex(s => s.key === key)
  if (hit < 0 && own.length === 0) return text
  const kept = sections.filter(s => s.key !== key)
  const after = kept.findIndex(s => order(s.key) > order(key))
  const where = hit >= 0 ? hit : after < 0 ? kept.length : after
  const head = text.trim() === '' ? [`# Plan notes: ${stripNoteControls(at.slug)}`, ''] : preface
  const all = [...head, ...kept.slice(0, where).flatMap(s => s.lines), ...own, ...kept.slice(where).flatMap(s => s.lines)]
  const out = all.join('\n').replace(/\n+$/, '')
  return out === '' ? '' : `${out}\n`
}

// The build waves (research decision 21k): in plan order, a step's wave is one past the highest wave of the steps it
// depends on that are already placed (0 with none; a number not in the plan, or not placed yet, is ignored, as
// bin/quorum-validate allows only earlier steps), moved up while that wave holds a step sharing one of its file paths,
// deleted or not. Each wave lists its step numbers in plan order; no steps give [].
export function planWaves(steps) {
  const waves = []
  const placed = new Map()
  for (const s of steps) {
    let w = 0
    for (const d of s.dependsOn) if (placed.has(d)) w = Math.max(w, placed.get(d) + 1)
    const paths = s.files.map(f => f.path)
    while (waves[w]?.some(o => o.files.some(f => paths.includes(f.path)))) w++
    placed.set(s.n, w)
    while (waves.length <= w) waves.push([])
    waves[w].push(s)
  }
  return waves.map(wave => wave.map(s => s.n))
}

// ---- Helpers the Plan model shares with the dashboard (task.ts and tree.ts re-export them)

// `1 file`, `4 files`.
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// `step 3`, `steps 2, 4`, or `no step`.
export const stepList = ns => (ns.length === 0 ? 'no step' : `${ns.length === 1 ? 'step' : 'steps'} ${ns.join(', ')}`)

export const clip = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

// A requirement's short name: its bold lead ("**One shared helper.**"), or after a one-word label like
// "**Docs:** add …", the whole line.
export function requirementTitle(text) {
  const lead = /^\*\*(.+?)\*\*\s*(.*)$/.exec(text)?.[1]
  if (lead && !/^\w+:$/.test(lead)) return clip(plain(lead).replace(/[.:]$/, ''), 90)
  return clip(plain(text), 90)
}

// rd.md's `## Requirements` items, `{ n, title }` each. An item numbered `<n><letter>.` is part of requirement `<n>`,
// as bin/quorum-validate counts, so it isn't an item of its own.
export function parseRequirements(rd) {
  const requirements = []
  for (const line of section(rd, 'Requirements')) {
    const m = /^(\d+)\.\s+(\S.*)$/.exec(line)
    if (m) requirements.push({ n: m[1] ?? '', title: requirementTitle(m[2] ?? '') })
  }
  return requirements
}

export const slashes = text => text.replace(/\\/g, '/')

// A finding's path, repo-relative: backslashes read as `/`, a leading `./` dropped, then the longest root it sits
// under stripped, only at a `/` boundary. A path under no root stays as written. No `..` is resolved and nothing
// is read: the path is only displayed.
export function repoPath(path, roots) {
  let p = slashes(path)
  while (p.startsWith('./')) p = p.slice(2)
  const bases = roots.map(r => slashes(r).replace(/\/+$/, '')).filter(r => r !== '').sort((a, b) => b.length - a.length)
  for (const base of bases) {
    if (p === base) return ''
    if (p.startsWith(`${base}/`)) return p.slice(base.length + 1)
  }
  return p
}

// `path:line` split at its last `:`; a location with no line number is all path.
export function splitLoc(loc) {
  const m = /^(.*):(\d+)$/.exec(loc)
  return m ? { path: m[1] ?? '', line: Number(m[2]) } : { path: loc, line: null }
}

// ---- The Plan model: join a task's plan.md, rd.md, ticket.md, files.tsv and plan review rounds into one PlanView,
// then give each part its counts and rows from it, so the header's covered count and the Criteria table's `!` marks
// come from the same coverage.

// The view of one task. `rounds` are the plan review's rounds as roundHistory reads them; `current` is state.md's
// `plan_rounds`, whose survivors alone give `findings`; `roots` are the roots a finding's path is made relative to;
// `html` is plan.html's absolute path while the file exists (left out, as the page itself does, it is null).
export function planViewOf(input) {
  const current = input.rounds.find(r => r.n === input.current)?.survivors ?? null
  const findings = (current === null ? [] : keptFindings(current)).map(f => {
    const at = splitLoc(f.loc)
    const finding = { path: repoPath(at.path, input.roots), line: at.line, tag: f.tag, title: f.title }
    if (f.id !== undefined) finding.id = f.id
    return finding
  })
  const rounds = []
  for (const r of input.rounds) {
    if (r.survivors !== null) rounds.push({ n: r.n, ids: keptFindings(r.survivors).flatMap(f => (f.id === undefined ? [] : [f.id])) })
  }
  return {
    slug: input.slug,
    plan: parsePlan(input.plan),
    requirements: input.requirements.map(r => ({ n: r.n, title: stripControls(r.title) })),
    ticket: parseTicketMd(input.ticket ?? ''),
    criteria: parseTicketCriteria(input.rd),
    files: input.files,
    findings,
    rounds,
    html: input.html ?? null,
  }
}

// A requirement token's number: `4b` is requirement 4.
const reqNumber = r => Number(/^\d+/.exec(r)?.[0] ?? NaN)

// The steps whose `requirements:` hold any of `reqs`, and the steps those wait on (their direct `Depends on`),
// each ascending and once.
function stepsFor(v, reqs) {
  const nums = reqs.map(reqNumber)
  const named = v.plan.steps.filter(s => s.requirements.some(n => nums.includes(n)))
  const asc = ns => [...new Set(ns)].sort((a, b) => a - b)
  return { steps: asc(named.map(s => s.n)), waitsOn: asc(named.flatMap(s => s.dependsOn)) }
}

// Each rd.md requirement with the steps that name it.
export function coverageOf(v) {
  return v.requirements.map(r => ({ n: r.n, title: r.title, steps: stepsFor(v, [r.n]).steps }))
}

// The Header's line, `<risk> · <N> steps`, and its items: `<N> of <M> requirements covered` when rd.md has
// requirements, the open questions (Decide lines that aren't `none`), and `checks change` for a non-empty Checks
// changes.
export function planHeader(v) {
  const steps = plural(v.plan.steps.length, 'step')
  const items = []
  const coverage = coverageOf(v)
  if (coverage.length > 0) items.push(`${coverage.filter(c => c.steps.length > 0).length} of ${plural(coverage.length, 'requirement')} covered`)
  if (v.plan.decide.length > 0) items.push(plural(v.plan.decide.length, 'open question'))
  if (v.plan.checksChanges.length > 0) items.push('checks change')
  return { line: v.plan.risk === '' ? steps : `${v.plan.risk} · ${steps}`, items }
}

// The build waves as rows, `wave <n>: step <a> ‖ step <b>`.
export function waveRows(v) {
  return planWaves(v.plan.steps).map((wave, i) => `wave ${i + 1}: ${wave.map(n => `step ${n}`).join(' ‖ ')}`)
}

// Every path the plan's steps name, once, in plan order; deleted when any step marks it `(delete)`.
export function plannedFiles(v) {
  const out = []
  for (const f of v.plan.steps.flatMap(s => s.files)) {
    const had = out.find(o => o.path === f.path)
    if (had) had.deleted = had.deleted || f.deleted
    else out.push({ path: f.path, deleted: f.deleted })
  }
  return out
}

// A path's kinds of work: a copy of the step's `Kind:` list when it has one, else the first path rule that matches,
// else [] (which the page labels `other`). Backslashes read as `/`.
export function fileKinds(path, step) {
  if (step && step.kind && step.kind.length > 0) return [...step.kind]
  const p = slashes(path)
  const segs = p.split('/')
  const dirs = segs.slice(0, -1)
  if (p.startsWith('.github/')) return ['ci']
  if (dirs.includes('docs') || p.endsWith('.md')) return ['docs']
  if (p.startsWith('server/db/') || segs.some(s => s.includes('queries'))) return ['data']
  if (p.startsWith('server/')) return ['backend']
  if (p.startsWith('web/')) return ['frontend']
  if (p.startsWith('shared/')) return ['frontend', 'backend']
  return []
}

// Lists joined once each, in first-seen order.
const union = lists => [...new Set(lists.flat())]

// A step's kinds: its `Kind:` list, else the union of its files' path kinds.
export function stepKinds(step) {
  return step.kind.length > 0 ? [...step.kind] : union(step.files.map(f => fileKinds(f.path, null)))
}

// A path's kinds: the union of fileKinds(path, s) over every step s that names it.
export function pathKinds(path, steps) {
  return union(steps.filter(s => s.files.some(f => f.path === path)).map(s => fileKinds(path, s)))
}

// A path's mark from files.tsv: its letter, `D −<removed>` for a delete with a line count, `?` for a path it doesn't
// list, and '' without files.tsv.
export function fileMark(path, files) {
  if (files === null) return ''
  const row = files.find(f => f.path === path)
  if (!row) return '?'
  return row.letter === 'D' && typeof row.removed === 'number' ? `D −${row.removed}` : row.letter
}

// The current round's findings on a step's span of `.tasks/<slug>/plan.md` (plan-view.ts re-exports it as
// stepFindings; tree.ts has a stepFindings of its own).
export function planStepFindings(v, step) {
  return findingsInSpan(v.findings, `.tasks/${v.slug}/plan.md`, step.from, step.to)
}

// The Criteria table. With a ticket and rd.md's criteria: one `✓`/`−` row per criterion, then one `!` row per
// requirement no step names. Otherwise (no ticket, no section, or its `- none:` line): one row per requirement,
// marked `!` when no step names it. [] with neither criteria nor requirements.
export function criteriaRows(v) {
  const coverage = coverageOf(v)
  const reqRow = c => ({ mark: c.steps.length > 0 ? '' : '!', id: '', reqs: [c.n], ...stepsFor(v, [c.n]), leftOut: '', text: c.title })
  if (v.ticket === null || v.criteria === null || v.criteria.length === 0) return coverage.map(reqRow)
  const ticket = v.ticket
  const rows = v.criteria.map(c => {
    const text = ticket.criteria.find(t => t.id === c.id)?.text ?? ''
    if ('leftOut' in c) return { mark: '−', id: c.id, reqs: [], steps: [], waitsOn: [], leftOut: c.leftOut, text }
    return { mark: '✓', id: c.id, reqs: c.reqs, ...stepsFor(v, c.reqs), leftOut: '', text }
  })
  return [...rows, ...coverage.filter(c => c.steps.length === 0).map(reqRow)]
}

// The ticket criteria criteriaRows maps (`✓`) and leaves out (`−`), and their total; all 0 without a ticket or
// rd.md's Ticket criteria.
export function criteriaCounts(v) {
  const rows = criteriaRows(v)
  const mapped = rows.filter(r => r.mark === '✓').length
  const leftOut = rows.filter(r => r.mark === '−').length
  return { mapped, leftOut, total: mapped + leftOut }
}

// The first three risks, each without its trailing `(step N)` or `(steps N, M)`, and the steps that names.
export function riskRows(v) {
  return v.plan.risks.slice(0, 3).map(r => ({ text: r.text.replace(/\s*\(steps? \d+(?:, \d+)*\)(\.?)$/, '$1'), steps: r.steps }))
}

// History: each `## Changes in round <n>` with its bullets, then each review round's finding IDs, or `none`.
export function historyRows(v) {
  const out = []
  for (const c of v.plan.changes) {
    out.push({ kind: 'changes', text: `Changes in round ${c.round}` })
    for (const l of c.lines) out.push({ kind: 'bullet', text: l.text })
  }
  for (const r of v.rounds) out.push({ kind: 'findings', text: `Round ${r.n} findings: ${r.ids.length > 0 ? r.ids.join(', ') : 'none'}` })
  return out
}
