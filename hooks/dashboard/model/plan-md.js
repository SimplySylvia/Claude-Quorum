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

// A placeholder bullet, with a trailing `.` removed: `None` or `None apply` (any case), alone or with only spaces
// after it, or followed by a reason in parentheses, after a colon, after a full stop and a space, after an em dash
// (—) or an en dash (–), or after a hyphen with a space before it and a space or the end after it (`None-shot`,
// `None.md`, `None- x` and `None -x` stay entries); or anything starting `Not applicable`, in any case.
function isPlaceholder(b) {
  const t = b.replace(/\.$/, '')
  return /^none( apply)?(\s*(\(.*\)|:.*|\.(\s.*)?|[—–].*)?|\s+-(\s.*)?)$/i.test(t) || /^not applicable\b/i.test(t)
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

// The part of a step's line that lists its files, by libexec/step-files.sh's step_list: after its bold title, or after
// the first " — " when the title isn't bold, up to " · requirements:"; '' when there is neither.
function fileListOf(line) {
  const bold = /^[0-9]+\.[ \t]+\*\*/.exec(line)?.[0].length ?? 0
  const end = bold > 0 ? line.indexOf('** ', bold) : -1
  const dash = line.indexOf(' — ')
  if (end < 0 && dash < 0) return ''
  const s = line.slice(end < 0 ? dash + 3 : end + 3)
  const j = s.indexOf(' · requirements:')
  return j < 0 ? s : s.slice(0, j)
}

// A step's paths: the backticked words in that part, as bin/quorum-files' plan join reads them (no blank, no leading -,
// no trailing /, a :line dropped, .tasks/ left out), each with `deleted` when " (delete)" follows it. A path named twice is listed once, deleted if either marks it.
function stepFiles(line) {
  const part = fileListOf(line).split('`')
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

// `1`, `1 and 2`, `1, 2 and 3`.
export const andList = ns => (ns.length < 2 ? ns.join('') : `${ns.slice(0, -1).join(', ')} and ${ns.at(-1)}`)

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

// ---- Folder rules the Files tab and the plan page share: a PathFolder tree of a list of paths

// Code-point order, so an astral character sorts by its value rather than its UTF-16 halves.
export function byCodePoint(a, b) {
  const x = [...a]
  const y = [...b]
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = (x[i]?.codePointAt(0) ?? 0) - (y[i]?.codePointAt(0) ?? 0)
    if (d !== 0) return d
  }
  return x.length - y.length
}

// A Map's values sorted by name, in code-point order.
export const sortedByName = m => [...m.values()].sort((a, b) => byCodePoint(a.name, b.name))

// Every file under a folder, its subfolders' first.
export const filesUnder = folder => [...[...folder.folders.values()].flatMap(filesUnder), ...folder.files.values()]

// The file node for `path`, made with `leaf(path, name)` and its folders if it's new; null for a path with no name
// (no location).
export function placePath(root, path, leaf) {
  const lead = path.startsWith('/') ? '/' : ''
  const segs = path.slice(lead.length).split('/').filter(s => s !== '')
  const name = segs.pop()
  if (name === undefined) return null
  // A leading `/` stays on the first segment: `/repo2/app/`.
  let dir = root
  segs.forEach((seg, i) => {
    const s = i === 0 ? lead + seg : seg
    let next = dir.folders.get(s)
    if (!next) dir.folders.set(s, next = { path: `${dir.path}${s}/`, name: s, folders: new Map(), files: new Map() })
    dir = next
  })
  const fileName = segs.length === 0 ? lead + name : name
  let file = dir.files.get(fileName)
  if (!file) dir.files.set(fileName, file = leaf(`${dir.path}${fileName}`, fileName))
  return file
}

// A folder merged with the folders below it while each holds only one folder and no file: the last of them, and the
// chain's name (`a/b/c/`).
export function mergeChain(folder) {
  let node = folder
  let name = `${folder.name}/`
  while (node.files.size === 0 && node.folders.size === 1) {
    const only = [...node.folders.values()][0]
    if (!only) break
    node = only
    name += `${only.name}/`
  }
  return { node, name }
}

// ---- The Plan model: join a task's plan.md, rd.md, ticket.md, files.tsv and plan review rounds into one PlanView,
// then give each part its counts and rows from it, so the header's covered count and the Criteria table's `!` marks
// come from the same coverage.

// The plan as review round `n` read it, the text its findings' line numbers are for: the round's own copy when the plan
// stage saved one, else, once plan.md holds a later round's changes, plan-prev.md (`prev`), the plan before its last
// revision. Null when plan.md is still that text, or when neither copy exists.
export function reviewedPlan(plan, copy, prev, n) {
  const text = copy ?? (parsePlan(plan).changes.some(c => c.round > n) ? prev : null)
  return text === null || text === undefined || text.trim() === '' || text === plan ? null : text
}

// Where a plan review's findings are in plan.md as it stands: each `findings` item on it (`planPath`) with its line moved
// from `reviewed`, the text the reviewers read (reviewedPlan; null leaves every line as it is). In a step, the line
// goes to the same step, found by its title, else by the most lines in common, else by its number: to the line with
// the same words nearest the same place in it, or to the step's own line when those words are gone. Outside the
// steps, to the nearest line with the same words, or to its section's `## ` heading. Null when the step or section is
// gone.
export function followPlan(findings, planPath, reviewed, plan) {
  if (reviewed === null || !findings.some(f => f.path === planPath && f.line !== null)) return findings
  const [was, now] = [reviewed.split('\n'), plan.split('\n')]
  const [wasSteps, nowSteps] = [parsePlan(reviewed).steps, parsePlan(plan).steps]
  const words = (lines, s) => new Set(lines.slice(s.from, s.to).map(l => l.trim()).filter(l => l !== ''))
  const home = new Map()
  const free = () => nowSteps.filter(s => ![...home.values()].includes(s))
  for (const s of wasSteps) {
    const same = free().find(t => t.title === s.title)
    if (same) home.set(s, same)
  }
  for (const s of wasSteps.filter(t => !home.has(t))) {
    const mine = words(was, s)
    const scored = free().map(t => ({ t, score: [...words(now, t)].filter(l => mine.has(l)).length })).sort((a, b) => b.score - a.score)
    const to = scored[0]?.score > 0 ? scored[0].t : free().find(t => t.n === s.n)
    if (to) home.set(s, to)
  }
  const inStep = (steps, n) => steps.find(s => n >= s.from && n <= s.to)
  const lineFor = line => {
    const text = (was[line - 1] ?? '').trim()
    const step = inStep(wasSteps, line)
    const to = step && home.get(step)
    if (step && !to) return null
    if (to && line === step.from) return to.from
    const at = line - (step ? step.from - to.from : 0)
    const places = now.flatMap((l, i) => (text !== '' && l.trim() === text && inStep(nowSteps, i + 1) === to ? [i + 1] : []))
    places.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))
    if (places.length > 0 || to) return places[0] ?? to.from
    const heading = was.slice(0, line).findLast(l => /^##?\s/.test(l))
    const found = heading === undefined ? -1 : now.indexOf(heading)
    return found < 0 ? null : found + 1
  }
  return findings.map(f => (f.path === planPath && f.line !== null ? { ...f, line: lineFor(f.line) } : f))
}

// The view of one task. `rounds` are the plan review's rounds as roundHistory reads them; `current` is state.md's
// `plan_rounds`, whose survivors alone give `findings`; `roots` are the roots a finding's path is made relative to;
// `reviewed` is the text that round read, when plan.md has changed since (reviewedPlan; left out, it hasn't);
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
    findings: followPlan(findings, `.tasks/${input.slug}/plan.md`, input.reviewed ?? null, input.plan),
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

// The build waves as rows, `wave <n>: steps <a>, <b> and <c>`, or `step <a>` alone.
export function waveRows(v) {
  return planWaves(v.plan.steps).map((wave, i) => `wave ${i + 1}: ${wave.length === 1 ? 'step' : 'steps'} ${andList(wave)}`)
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

const INFRA_NAME = /^(.+\.tf|.+\.tf\.json|.+\.tofu|\.terraform\.lock\.hcl|Chart\.yaml|kustomization\.ya?ml|Dockerfile|.+\.Dockerfile|(docker-)?compose\.ya?ml|cdk\.json|Pulumi(\..+)?\.yaml)$/
const CI_NAME = /^(Jenkinsfile|\.gitlab-ci\.yml|azure-pipelines\.yml)$/
const BUILD_NAMES = new Set(['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'Cargo.toml', 'Cargo.lock',
  'go.mod', 'go.sum', 'pyproject.toml', 'poetry.lock', 'uv.lock', 'Gemfile', 'Gemfile.lock', 'build.gradle', 'build.gradle.kts',
  'settings.gradle', 'settings.gradle.kts', 'pom.xml', 'pubspec.yaml', 'pubspec.lock', 'composer.json', 'composer.lock'])
const TEST_DIRS = ['tests', 'test', '__tests__', 'e2e']
const TEST_NAME = /\.(test|spec)\.|_test\.go$|^test_.*\.py$|\.bats$/
const FIRST_FOLDER_KIND = new Map([['agents', 'agents'], ['skills', 'skills'], ['hooks', 'hooks'], ['bin', 'scripts'],
  ['libexec', 'scripts'], ['modules', 'infra'], ['policies', 'infra']])

// Every kind whose rule matches the slashed path p, once each: the stack-specific names (infra, ci, build, tests,
// changelog, in that order), then, only when folders is true, the plugin and infra folders.
function ruleKinds(p, folders) {
  const segs = p.split('/')
  const name = segs[segs.length - 1] ?? ''
  const dirs = segs.slice(0, -1)
  const out = []
  if (INFRA_NAME.test(name)) out.push('infra')
  if (CI_NAME.test(name) || ['.buildkite/', '.circleci/', '.github/workflows/'].some(d => p.startsWith(d))) out.push('ci')
  if (BUILD_NAMES.has(name)) out.push('build')
  if (dirs.some(d => TEST_DIRS.includes(d)) || TEST_NAME.test(name)) out.push('tests')
  if (p.startsWith('changelog.d/') || name === 'CHANGELOG.md') out.push('changelog')
  if (folders) {
    const first = dirs.length > 0 ? FIRST_FOLDER_KIND.get(dirs[0] ?? '') : undefined
    if (first !== undefined) out.push(first)
    if (dirs.includes('templates') || dirs.includes('crds')) out.push('infra')
  }
  return [...new Set(out)]
}

// A path's kinds of work. In a step with a `Kind:` list, a file takes the listed kinds its name or folder rules
// match, else the listed kinds no other file of the step matched, else the whole list. Without a list, the first
// stack-specific name rule decides, then today's path rules, else [] (which the page labels `other`). Backslashes
// read as `/`.
export function fileKinds(path, step) {
  const p = slashes(path)
  if (step && step.kind && step.kind.length > 0) {
    const listed = q => step.kind.filter(k => ruleKinds(q, true).includes(k))
    const own = listed(p)
    if (own.length > 0) return own
    const others = (step.files ?? []).filter(f => f.path !== path)
    const claimed = new Set(others.flatMap(f => listed(slashes(f.path))))
    const rest = step.kind.filter(k => !claimed.has(k))
    return rest.length > 0 ? rest : [...step.kind]
  }
  const named = ruleKinds(p, false)
  if (named.length > 0) return [named[0]]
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

// Each known kind's home colour slot (plan.html's `.k-s<n>`): today's five keep today's colours, and a plugin kind
// shares a core kind's home.
const HOME_SLOT = new Map([['frontend', 1], ['build', 2], ['backend', 3], ['tests', 4], ['ci', 5], ['data', 6],
  ['infra', 7], ['changelog', 8], ['docs', 9], ['skills', 1], ['scripts', 3], ['hooks', 6], ['agents', 7]])
const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

// Each kind of the plan but `other` and '' with its colour slot, in plan order (each step's kinds, then its files',
// then the Flow nodes'). A known kind takes its home slot when no earlier kind holds it; a kind whose home is held,
// and a kind the page doesn't know, take the lowest free slot that is no known kind's home in this plan, else the
// lowest free slot; past ten kinds, slots repeat from 1.
export function kindSlots(plan) {
  const kinds = union([...plan.steps.flatMap(s => [s.kind, ...s.files.map(f => fileKinds(f.path, s))]),
    plan.flow.nodes.map(n => n.kind)]).filter(k => k !== '' && k !== 'other')
  const wanted = new Set(kinds.filter(k => HOME_SLOT.has(k)).map(k => HOME_SLOT.get(k)))
  const held = new Set()
  return kinds.map((k, i) => {
    const home = HOME_SLOT.get(k)
    const slot = home !== undefined && !held.has(home) ? home
      : SLOTS.find(n => !held.has(n) && !wanted.has(n)) ?? SLOTS.find(n => !held.has(n)) ?? (i % 10) + 1
    held.add(slot)
    return [k, slot]
  })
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

// ---- The plan page's visuals: the counts and structures its file panel, waves chart, criteria matrix and flow chart
// draw, so the page only lays them out.

// The planned paths' counts: files and steps, then new, edited (a rename too) and deleted by files.tsv's letter (a path
// it doesn't list counts only in files), and the panel's counts line, which says when there is no files.tsv.
export function fileCounts(v) {
  const planned = plannedFiles(v)
  const letter = path => v.files?.find(f => f.path === path)?.letter
  const letters = planned.map(f => letter(f.path))
  const added = letters.filter(l => l === 'A').length
  const edited = letters.filter(l => l === 'M' || l === 'R').length
  const deleted = letters.filter(l => l === 'D').length
  const recorded = v.files !== null
  const files = plural(planned.length, 'file')
  const line = recorded ? `${files} · ${added} new · ${edited} edited · ${deleted} deleted · ${plural(v.plan.steps.length, 'step')}` : `${files} · no change record`
  return { files: planned.length, added, edited, deleted, steps: v.plan.steps.length, recorded, line }
}

// The kinds every view lists first, in this order: the core kinds, then the plugin kinds.
const KIND_ORDER = ['frontend', 'backend', 'data', 'tests', 'build', 'infra', 'ci', 'docs', 'changelog', 'agents', 'skills', 'hooks', 'scripts']

// Each planned path with its kinds (`other` for none), and each kind present with its file count: KIND_ORDER's first,
// then the rest first-seen, then `other`, which a step's literal `Kind: other` joins.
export function panelKinds(v) {
  const files = plannedFiles(v).map(f => {
    const kinds = pathKinds(f.path, v.plan.steps)
    return { path: f.path, kinds: kinds.length > 0 ? kinds : ['other'] }
  })
  const counts = new Map()
  for (const f of files) for (const k of f.kinds) counts.set(k, (counts.get(k) ?? 0) + 1)
  const seen = [...counts.keys()]
  const order = [...KIND_ORDER.filter(k => counts.has(k)), ...seen.filter(k => !KIND_ORDER.includes(k) && k !== 'other'), ...(counts.has('other') ? ['other'] : [])]
  return { files, kinds: order.map(kind => ({ kind, files: counts.get(kind) })) }
}

// The build waves, read once: the waves, the summary line (k counts the steps in waves holding more than one), each
// step's wave from 1 and the other steps in it, and one edge per `Depends on:` number naming an earlier step, once each.
export function waveSummary(v) {
  const waves = planWaves(v.plan.steps)
  const waveOf = new Map()
  waves.forEach((wave, i) => { for (const n of wave) waveOf.set(n, i) })
  const steps = v.plan.steps.map(s => {
    const w = waveOf.get(s.n)
    return { n: s.n, wave: w + 1, others: waves[w].filter(n => n !== s.n) }
  })
  const edges = []
  const placed = new Set()
  for (const s of v.plan.steps) {
    for (const d of new Set(s.dependsOn)) if (placed.has(d)) edges.push({ from: d, to: s.n })
    placed.add(s.n)
  }
  const k = waves.filter(w => w.length > 1).reduce((sum, w) => sum + w.length, 0)
  const line = `${plural(v.plan.steps.length, 'step')} in ${plural(waves.length, 'wave')} · ${k === 0 ? 'none' : k} can run in parallel`
  return { waves, line, steps, edges }
}

// The criteria matrix: each step with its kinds, and the requirement rows in bands. A row's cell for a step `builds`
// when the step names it, `enables` when it doesn't but a step that does depends on it, directly or not, and has
// `test` beside `builds` when a testRows row of the step's names it. Bands follow criteriaRows: one per mapped
// criterion (a requirement an earlier band showed goes in `under`; a number with no requirement gets no row), one for
// the left-out criteria with their reasons, then `unmapped`, every requirement no mapped criterion lists, when there
// is one. With no criterion rows, every requirement is in one `all` band.
export function matrixRows(v) {
  const steps = v.plan.steps.map(s => ({ n: s.n, title: s.title, kinds: stepKinds(s) }))
  const byN = new Map(v.plan.steps.map(s => [s.n, s]))
  const tests = testRows(v)
  const enabling = n => {
    const out = new Set()
    const todo = v.plan.steps.filter(s => s.requirements.includes(n)).flatMap(s => s.dependsOn)
    while (todo.length > 0) {
      const d = todo.pop()
      if (out.has(d) || !byN.has(d)) continue
      out.add(d)
      todo.push(...byN.get(d).dependsOn)
    }
    return out
  }
  const titles = new Map(v.requirements.map(r => [Number(r.n), r.title]))
  const row = n => {
    const enables = enabling(n)
    const cells = v.plan.steps.map(s => {
      const builds = s.requirements.includes(n)
      return { step: s.n, builds, enables: !builds && enables.has(s.n), test: builds && tests.some(t => t.steps.includes(s.n) && t.reqs.includes(n)) }
    })
    return { n, title: titles.get(n), cells }
  }
  const band = (kind, id, text, reqs, under, rows, leftOut) => ({ kind, id, text, reqs, under, rows, leftOut })
  const all = [...titles.keys()]
  const crit = criteriaRows(v).filter(r => r.mark === '✓' || r.mark === '−')
  if (crit.length === 0) return { steps, bands: [band('all', '', '', all, [], all.map(row), [])] }

  const bands = []
  const shownIn = new Map()
  for (const c of crit.filter(r => r.mark === '✓')) {
    const reqs = [...new Set(c.reqs.map(reqNumber))]
    const under = reqs.filter(n => shownIn.has(n)).map(n => ({ n, id: shownIn.get(n) }))
    const fresh = reqs.filter(n => titles.has(n) && !shownIn.has(n))
    for (const n of fresh) shownIn.set(n, c.id)
    bands.push(band('criterion', c.id, c.text, reqs, under, fresh.map(row), []))
  }
  const left = crit.filter(r => r.mark === '−').map(r => ({ id: r.id, text: r.text, reason: r.leftOut }))
  if (left.length > 0) bands.push(band('leftOut', '', '', [], [], [], left))
  const unmapped = all.filter(n => !shownIn.has(n))
  if (unmapped.length > 0) bands.push(band('unmapped', '', '', unmapped, [], unmapped.map(row), []))
  return { steps, bands }
}

// The flow chart's graph. Lanes: frontend, backend and data when present, the other kinds first-seen, then '' for
// kindless nodes. In Flow order an edge is a back edge when it is a self edge or its target already reaches its
// source over the forward edges before it; then, in Flow order, a forward edge is dropped when two forward edges still
// kept join its ends. A node's column is its longest path from a source over the drawn forward edges, and its row its
// place, in Flow order, among the nodes in its lane and column.
export function flowGraph(flow) {
  const kinds = [...new Set(flow.nodes.map(n => n.kind))]
  const lanes = [...['frontend', 'backend', 'data'].filter(k => kinds.includes(k)), ...kinds.filter(k => k !== '' && !['frontend', 'backend', 'data'].includes(k)), ...(kinds.includes('') ? [''] : [])]

  const forward = []
  const reaches = (from, to) => {
    const seen = new Set([from])
    const todo = [from]
    while (todo.length > 0) {
      const at = todo.pop()
      if (at === to) return true
      for (const e of forward) if (e.from === at && !seen.has(e.to)) { seen.add(e.to); todo.push(e.to) }
    }
    return false
  }
  const marked = flow.edges.map(e => {
    const back = e.from === e.to || reaches(e.to, e.from)
    const m = { from: e.from, to: e.to, label: e.label, back }
    if (!back) forward.push(m)
    return m
  })

  const kept = new Set(forward)
  const dropped = []
  for (const e of forward) {
    const via = [...kept].filter(a => a !== e && a.from === e.from)
    if (via.some(a => [...kept].some(b => b !== e && b.from === a.to && b.to === e.to))) {
      kept.delete(e)
      dropped.push({ from: e.from, to: e.to, label: e.label })
    }
  }
  const edges = marked.filter(e => e.back || kept.has(e))

  const column = new Map()
  const columnOf = name => {
    if (!column.has(name)) {
      column.set(name, 0)
      const ins = edges.filter(e => !e.back && e.to === name)
      column.set(name, ins.reduce((c, e) => Math.max(c, columnOf(e.from) + 1), 0))
    }
    return column.get(name)
  }
  const cells = new Map()
  const nodes = flow.nodes.map(n => {
    const lane = lanes.indexOf(n.kind)
    const col = columnOf(n.name)
    const key = `${lane} ${col}`
    const row = cells.get(key) ?? 0
    cells.set(key, row + 1)
    return { name: n.name, kind: n.kind, new: n.new, step: n.step, lane, column: col, row }
  })
  return { lanes, nodes, edges, dropped }
}

// ---- The plan page's derived values: its header, step rows and cards, matrix totals and history, each from the one
// rule the Plan tab also reads where both show it.

// `text` whole at max code points or fewer, else cut at its last space at index max−2 or before, or at index max−1
// when there is none, with `…` after. Counted by code point, so a non-BMP character is one.
export function cutAt(text, max) {
  const cps = [...text]
  if (cps.length <= max) return text
  const space = cps.lastIndexOf(' ', max - 2)
  return `${cps.slice(0, space >= 0 ? space : max - 1).join('')}…`
}

// A step row's one-line summary: its Why as plain text, cut at 110.
export function stepSummary(step) {
  return cutAt(plain(step.why), 110)
}

// The current round's kept findings by tag: IMPORTANT and NIT.
export function findingCounts(v) {
  return { important: v.findings.filter(f => f.tag === 'IMPORTANT').length, nits: v.findings.filter(f => f.tag === 'NIT').length }
}

// Why the current round (`current`, state.md's plan_rounds) has no findings to count: `none yet` before the first
// round, `not voted yet` until the round's survivors.md exists, so a count of none is never read as a clean review;
// '' once it's voted.
export function reviewGap(v, current) {
  if (current < 1) return 'none yet'
  return v.rounds.some(r => r.n === current) ? '' : 'not voted yet'
}

// One row per Checks changes bullet: its first backticked span as written (plain() would drop a `__` in it), else the
// bullet as plain text without control characters, and the first step whose Files hold that path (null for none).
export function checksRows(v) {
  return v.plan.checksChanges.map(bullet => {
    const span = /`([^`]+)`/.exec(bullet)?.[1]
    const path = span === undefined ? stripControls(plain(bullet)) : span
    const step = v.plan.steps.find(s => s.files.some(f => f.path === path))
    return { path, coded: span !== undefined, step: step ? step.n : null }
  })
}

// The page header's eyebrow and pill values. The round is `current` (state.md's plan_rounds), 1 with none; past 2
// the eyebrow drops `of 2`. `criteria` is null without ticket criteria.
export function pageHeader(v, current) {
  const n = Math.max(current, 1)
  const counts = fileCounts(v)
  const findings = findingCounts(v)
  const criteria = criteriaCounts(v)
  return {
    eyebrow: `Implementation plan · ${v.slug} · round ${n}${n <= 2 ? ' of 2' : ''}`,
    risk: v.plan.risk,
    steps: v.plan.steps.length,
    files: counts.files,
    added: counts.added,
    deleted: counts.deleted,
    important: findings.important,
    nits: findings.nits,
    criteria: criteria.total === 0 ? null : criteria,
    questions: v.plan.decide.length,
    checks: checksRows(v).length,
  }
}

// Each `## Tests` row: the backticked path before `:` in its test cell as `file` ('' without one) and the rest as
// `name`, its requirement numbers, and its steps. Those are the steps whose Files hold the file, narrowed to the ones
// naming one of its requirements when several do and at least one names one; with no step holding the file, the
// steps naming one of its requirements.
export function testRows(v) {
  return v.plan.tests.map(t => {
    const m = /^`([^`]+)`:\s*(.*)$/.exec(t.test)
    const file = m ? m[1] : ''
    const reqs = requirementNumbers(t.requirement)
    const names = s => s.requirements.some(n => reqs.includes(n))
    const holding = file === '' ? [] : v.plan.steps.filter(s => s.files.some(f => f.path === file))
    const naming = holding.filter(names)
    const steps = holding.length === 0 ? v.plan.steps.filter(names) : naming.length > 0 ? naming : holding
    return { file, name: m ? m[2] : t.test, reqs, asserts: t.asserts, whyFails: t.whyFails, steps: steps.map(s => s.n) }
  })
}

// A step's tests, grouped by test file in the order the files first appear.
export function stepTests(v, step) {
  const out = []
  for (const t of testRows(v).filter(r => r.steps.includes(step.n))) {
    const group = out.find(g => g.file === t.file)
    if (group) group.tests.push(t)
    else out.push({ file: t.file, tests: [t] })
  }
  return out
}

// A step's requirements with their rd.md titles and the ticket criteria mapping each, as criteriaRows reads them (none
// without a ticket); an empty `from` is the plan's own.
export function stepMeets(v, step) {
  const mapped = criteriaRows(v).filter(c => c.mark === '✓')
  return step.requirements.map(n => ({
    n,
    title: v.requirements.find(r => Number(r.n) === n)?.title ?? '',
    from: mapped.filter(c => c.reqs.some(r => reqNumber(r) === n)).map(c => c.id),
  }))
}

// The texts of the top risks (riskRows) that name the step.
export function stepRisks(v, step) {
  return riskRows(v).filter(r => r.steps.includes(step.n)).map(r => r.text)
}

// A shell word: bare when it is only path characters, else single-quoted with each ' as '\''.
const shellWord = p => (/^[A-Za-z0-9._/@%+=:,-]+$/.test(p) ? p : `'${p.replace(/'/g, `'\\''`)}'`)

// The step's planned commit as two shell lines: `git add` with its own paths (`--` first when one starts with `-`),
// and `git commit -m` with its Commit in double quotes, \ " $ and ` escaped, and each ! closed out of the quotes as
// "'!'" so history expansion can't read it.
export function plannedCommit(step) {
  const paths = step.files.map(f => f.path)
  const dashes = paths.some(p => p.startsWith('-')) ? ' --' : ''
  const message = step.commit.replace(/[\\"$`]/g, '\\$&').replace(/!/g, `"'!'"`)
  return `git add${dashes} ${paths.map(shellWord).join(' ')}\ngit commit -m "${message}"`
}

// A path's line counts from files.tsv, each a number or null (no row, `-`, `bin`, or no files.tsv).
export function lineCounts(v, path) {
  const row = v.files?.find(f => f.path === path)
  const count = c => (typeof c === 'number' ? c : null)
  return { added: count(row?.added), removed: count(row?.removed) }
}

// Each rd.md requirement's tests (their names and steps) and, when no test names it, the checks cell of the first
// `## Requirement coverage` row naming it ('' otherwise).
export function verifiedBy(v) {
  const tests = testRows(v)
  return v.requirements.map(r => {
    const n = Number(r.n)
    const named = tests.filter(t => t.reqs.includes(n)).map(t => ({ name: t.name, steps: t.steps }))
    const row = v.plan.coverage.find(c => requirementNumbers(c.requirement).includes(n))
    return { n, tests: named, checks: named.length === 0 && row ? row.checks : '' }
  })
}

// The matrix's totals per step: the requirement rows it builds, and the testRows whose steps hold it.
export function matrixTotals(v) {
  const rows = matrixRows(v).bands.flatMap(b => b.rows)
  const tests = testRows(v)
  return v.plan.steps.map(s => ({
    step: s.n,
    builds: rows.filter(r => r.cells.some(c => c.step === s.n && c.builds)).length,
    tests: tests.filter(t => t.steps.includes(s.n)).length,
  }))
}

// The revision awaiting review: once a round is reviewed (`current`, state.md's plan_rounds, 1 or more), the highest
// `## Changes in round <n>` past it, with the finding IDs those later Changes answer; null with no such round.
export function pendingRevision(v, current) {
  const later = current < 1 ? [] : v.plan.changes.filter(c => c.round > current)
  if (later.length === 0) return null
  return { round: Math.max(...later.map(c => c.round)), answers: [...new Set(later.flatMap(c => c.lines).flatMap(l => l.ids))] }
}

// Plan history, rounds 1 to the larger of `current` and the highest `## Changes in round <n>`: each round's Changes
// bullets with their answered IDs, each tagged from the round before's survivors (null for an ID they don't hold),
// and its review: `unreviewed` with no survivors text or past `current`, `open` at `current`, `found` before it, with
// the kept findings of a reviewed round.
export function planHistory(v, rounds, current) {
  const survivors = n => rounds.find(r => r.n === n)?.survivors ?? null
  const last = Math.max(current, ...v.plan.changes.map(c => c.round))
  const out = []
  for (let n = 1; n <= last; n++) {
    const before = survivors(n - 1)
    const prior = before === null ? [] : keptFindings(before)
    const changes = v.plan.changes.filter(c => c.round === n).flatMap(c => c.lines).map(l => ({
      text: l.text,
      answers: l.ids.map(id => ({ id, tag: prior.find(f => f.id === id)?.tag ?? null })),
    }))
    const text = survivors(n)
    const review = text === null || n > current ? 'unreviewed' : n === current ? 'open' : 'found'
    out.push({ n, changes, review, findings: review === 'unreviewed' ? [] : keptFindings(text) })
  }
  return out
}
