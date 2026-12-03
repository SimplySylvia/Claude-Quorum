// The dependency-free readers of a task's files every plan view shares: plan.md, and the files.tsv, survivors,
// ticket.md and rd.md readers beside it. The dashboard imports it, and plan.html inlines it as is in a
// <script type="module">. So it is plain JavaScript: no imports, no type syntax, and no Node or browser globals. Its
// types are in plan-md.d.ts.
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
  if (!m || (attrs[1] !== 'new' && attrs[1] !== 'existing')) return { name: text, kind: '', new: false, step: null }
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
    head.push(r.text)
  }
  const item = name => {
    const m = head.map(l => new RegExp(`^-\\s+\\*\\*${name}:\\*\\*\\s*(.*)$`).exec(l)).find(Boolean)
    return m ? m[1].trim() : ''
  }
  const title = head.map(l => /^#\s+Plan:\s*(.*)$/.exec(l)).find(Boolean)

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
