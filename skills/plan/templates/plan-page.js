// plan.html's page code. bin/quorum-render-plan inlines it after hooks/dashboard/plan-md.js in one module script
// element, so plan-md.js's functions are in scope here. It reads the task's files from the plan-data JSON block and
// builds the Plan view as the dashboard does (hooks/dashboard/register.tsx), a missing file read as '' before any
// reader sees it. Every structure and count comes from plan-md.js. Markup reaches the page by three paths only, each a
// sanitized fragment: plan and spec Markdown through markdown() with the Markdown config, highlighter output through
// colour() with HL_CONFIG and its class filter, and the vendored icons through icon() with ICON_CONFIG. Every other
// string goes in as text.

const data = JSON.parse(document.getElementById('plan-data').textContent)

// Each plan review round's survivors text, by round number.
const reviewRounds = data.survivors.map(s => ({ n: s.round, survivors: s.text }))

const view = planViewOf({
  slug: data.slug,
  plan: data.plan ?? '',
  rd: data.rd ?? '',
  ticket: data.ticket,
  files: parseFileList(data.files ?? '')?.files ?? null,
  requirements: parseRequirements(data.rd ?? ''),
  rounds: reviewRounds,
  current: data.current,
  roots: data.roots,
})

// The Markdown sanitizer config, passed on every Markdown call: only these tags and attributes, and links only to
// https:, http:, mailto: and in-page targets.
const CONFIG = Object.freeze({
  RETURN_DOM_FRAGMENT: true,
  ALLOWED_TAGS: Object.freeze(['p', 'ul', 'ol', 'li', 'a', 'em', 'strong', 'del', 'code', 'pre', 'blockquote', 'hr', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td']),
  ALLOWED_ATTR: Object.freeze(['href', 'title', 'align', 'start']),
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|#)/i,
  SANITIZE_NAMED_PROPS: true,
})

// An element with attributes (a null or false value is left out) and children (a string goes in as a text node).
// Listeners are added by name with addEventListener, never as attributes.
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v !== null && v !== undefined && v !== false) e.setAttribute(k, String(v))
  }
  for (const k of kids.flat(Infinity)) {
    if (k === null || k === undefined || k === false || k === '') continue
    e.append(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k)
  }
  return e
}

// A list of nodes with a space between each two, for siblings laid out apart by a flex or grid gap, SVG text drawn
// apart by its coordinates, or inline siblings whose margin allows for the space: read as text (a dump, or a screen
// reader) they stay separate phrases instead of running together.
const spaced = nodes => nodes.flatMap((n, i) => (i === 0 ? [n] : [' ', n]))

// Each `tag` element of a sanitized fragment made a named region the keyboard can scroll: `<name> <i>`, counted from 1
// in that fragment. A pre scrolls itself, so it is the region; a table is wrapped in a div.scroll that scrolls it.
function regions(frag, tag, name) {
  frag.querySelectorAll(tag).forEach((node, i) => {
    const attrs = { role: 'region', tabindex: '0', 'aria-label': `${name} ${i + 1}` }
    if (tag === 'pre') {
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
      return
    }
    const box = h('div', { class: 'scroll', ...attrs })
    node.replaceWith(box)
    box.append(node)
  })
}

// `text` as Markdown into `el`: parsed, sanitized with the Markdown config above, each link given rel="noopener noreferrer", each code
// block and table made a region named after `label` (the field's name, such as `Why, step 2`).
function markdown(el, text, label) {
  const frag = DOMPurify.sanitize(marked.parse(text), CONFIG)
  frag.querySelectorAll('a').forEach(a => a.setAttribute('rel', 'noopener noreferrer'))
  regions(frag, 'pre', `${label}, code block`)
  regions(frag, 'table', `${label}, table`)
  el.replaceChildren(frag)
  return el
}

// ---- Code colour and icons.

// The highlighter's output: spans with a class, nothing else.
const HL_CONFIG = Object.freeze({ ALLOWED_TAGS: Object.freeze(['span']), ALLOWED_ATTR: Object.freeze(['class']), RETURN_DOM_FRAGMENT: true })

// Each Sketch language that is coloured, to the registered language that colours it. Read only with get, so a name
// such as constructor finds nothing.
const HL_LANGS = Object.freeze(new Map([
  ['bash', 'bash'], ['sh', 'bash'], ['shell', 'shell'], ['javascript', 'javascript'], ['js', 'javascript'],
  ['typescript', 'typescript'], ['ts', 'typescript'], ['python', 'python'], ['py', 'python'], ['json', 'json'],
  ['yaml', 'yaml'], ['yml', 'yaml'], ['diff', 'diff'], ['markdown', 'markdown'],
]))

// The class tokens the highlighter writes: hljs-<scope>, and a sub-scope's word_ (as in `hljs-title function_`).
const HL_CLASS = /^hljs-|^[a-z]+_+$/

// `codeEl`'s text coloured as `lang`, when lang is one HL_LANGS lists: highlighted, sanitized with HL_CONFIG, every
// class token the highlighter wouldn't write removed, then put in place of the text. Any other language, or a
// highlighter error, leaves the text plain.
function colour(codeEl, lang) {
  const language = HL_LANGS.get(lang)
  if (language === undefined) return
  let frag
  try {
    frag = DOMPurify.sanitize(hljs.highlight(codeEl.textContent, { language, ignoreIllegals: true }).value, HL_CONFIG)
  } catch {
    return
  }
  frag.querySelectorAll('[class]').forEach(el => {
    for (const c of [...el.classList]) if (!HL_CLASS.test(c)) el.classList.remove(c)
    if (el.classList.length === 0) el.removeAttribute('class')
  })
  codeEl.replaceChildren(frag)
}

// The vendored icons: SVG only.
const ICON_CONFIG = Object.freeze({ USE_PROFILES: Object.freeze({ svg: true }), RETURN_DOM_FRAGMENT: true })

// Each vendored icon's svg, sanitized once on first use; null for a name the data block doesn't hold.
const ICONS = new Map()

// The icon `name` (always a name from the page code's own tables) as span[data-icon] holding a copy of its svg,
// hidden from assistive tech, since a text label always goes beside it; null when there is no such icon.
function icon(name) {
  if (!ICONS.has(name)) {
    const text = data.icons.find(i => i.name === name)?.text
    ICONS.set(name, text === undefined ? null : DOMPurify.sanitize(text, ICON_CONFIG).querySelector('svg'))
  }
  const svg = ICONS.get(name)?.cloneNode(true)
  if (svg === undefined) return null
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  return h('span', { 'data-icon': name }, svg)
}

// Each kind with a colour and icon of its own, to its class; every other kind is k-other.
const KIND_CLASS = Object.freeze(new Map([
  ['frontend', 'k-frontend'], ['backend', 'k-backend'], ['data', 'k-data'], ['ci', 'k-ci'], ['docs', 'k-docs'],
]))
const KIND_ICON = Object.freeze(new Map([
  ['k-frontend', 'monitor'], ['k-backend', 'server'], ['k-data', 'database'], ['k-ci', 'zap'], ['k-docs', 'book'], ['k-other', 'shapes'],
]))

// The page's other icons, by what each marks, to its vendored file's name.
const PAGE_ICON = Object.freeze(new Map([
  ['home', 'house'], ['ticket', 'ticket'], ['map', 'map'], ['layers', 'layers'], ['branch', 'git-branch'], ['list', 'list-checks'],
  ['grid', 'grid-3x3'], ['help', 'circle-question-mark'], ['alert', 'triangle-alert'], ['doc', 'file-text'], ['history', 'history'],
  ['file', 'file'], ['external', 'external-link'], ['shield', 'shield'], ['check', 'circle-check'], ['eye', 'eye'],
  ['bulb', 'lightbulb'], ['scale', 'scale'], ['code', 'code'], ['commit', 'git-commit-horizontal'], ['flask', 'flask-conical'],
  ['message', 'message-square'], ['target', 'target'], ['link', 'link'], ['compass', 'compass'], ['lock', 'lock'],
  ['workflow', 'workflow'],
]))

// Each risk tier with a colour, by the tier trimmed and upper-cased, to its class; any other tier has none.
const RISK_CLASS = Object.freeze(new Map([['LOW', 'risk-low'], ['MEDIUM', 'risk-medium'], ['HIGH', 'risk-high']]))

// Kinds of work as their colour classes, each once in order; no kind gives k-other.
const kindClasses = kinds => [...new Set(kinds.length === 0 ? ['k-other'] : kinds.map(k => KIND_CLASS.get(k) ?? 'k-other'))]

// The stops of a vertical blend across colour classes, as the mockup's (mockup.html:955-956): each class solid at its
// own end, mixed through the middle; offsets in percent. The charts' gradients and the CSS ones share it.
function kindStops(classes) {
  const n = classes.length
  const pc = f => Math.round(f * 10000) / 100
  return classes.flatMap((cls, i) => [
    { cls, offset: pc(Math.max(0, i / n + (i > 0 ? 0.15 : 0))) },
    { cls, offset: pc(Math.min(1, (i + 1) / n - (i < n - 1 ? 0.15 : 0))) },
  ])
}

// A CSS blend of the colour classes at kindStops' offsets, at the angle `deg`, for a --kbar or --kg property: each
// class is one of KIND_CLASS's or k-other, so the custom property it names is the page's own.
const kindGradient = (classes, deg) =>
  `linear-gradient(${deg}deg, ${kindStops(classes).map(t => `var(--fg-kind-${t.cls.slice(2)}) ${t.offset}%`).join(', ')})`

// A kind of work as its icon and its name as text, in the kind's colour class.
function kindLabel(kind) {
  const cls = KIND_CLASS.get(kind) ?? 'k-other'
  return h('span', { class: `kind ${cls}` }, icon(KIND_ICON.get(cls)), kind)
}

// A kind of work as its icon in the kind's colour, its name for a screen reader alone.
function kindIcon(kind) {
  const cls = KIND_CLASS.get(kind) ?? 'k-other'
  return h('span', { class: `kind ${cls}` }, icon(KIND_ICON.get(cls)), h('span', { class: 'sr-only' }, kind))
}

// ---- The header: the eyebrow, the title and the pills.

// The revision awaiting review (pendingRevision), whether it answers a finding ID, and after a finding of the reviewed
// round that it answers, a muted `answered in round <n>`, so the step cards and the history agree with the revised text.
const revision = pendingRevision(view, data.current)
const answers = id => revision !== null && id !== undefined && revision.answers.includes(id)
const answered = id => answers(id) ? h('span', { class: 'answered' }, `answered in round ${revision.round}`) : null

// The eyebrow before the h1; while a revision awaits review, a line saying the page shows it; then pageHeader's pills:
// Risk, Scope and Review (`Review round <n>: …, <a> answered in round <m>` while a revision awaits review), then a link to
// the matrix with a ticket and to Decide with a question or a checks change (naming only the ones there are), each in
// the warn style when it needs the reader.
function drawHeader(v) {
  const head = pageHeader(v, data.current)
  const top = document.getElementById('top')
  const pill = (name, ...kids) => h('li', null, spaced([icon(PAGE_ICON.get(name)), ...kids]))
  const link = (warn, href, name, value, rest) => h('li', { class: warn ? 'warn' : null },
    h('a', { href }, spaced([icon(PAGE_ICON.get(name)), h('b', null, value), rest])))
  const pills = []
  if (head.risk !== '') pills.push(pill('shield', 'Risk', h('b', { class: RISK_CLASS.get(head.risk.trim().toUpperCase()) ?? null }, head.risk)))
  pills.push(pill('layers', 'Scope', h('b', null, `${plural(head.steps, 'step')} · ${plural(head.files, 'file')}: ${head.added} new, ${head.deleted} deleted`)))
  // While a revision awaits review, the Review pill names the round its findings are from, then how many of the ones
  // it counts the revision answers (by the rule `answered` marks each with) and its round, left off when none.
  const found = h('b', null, `${head.important} important · ${plural(head.nits, 'nit')}`)
  const met = v.findings.filter(f => (f.tag === 'IMPORTANT' || f.tag === 'NIT') && answers(f.id)).length
  pills.push(revision === null ? pill('eye', 'Review', found)
    : h('li', null, spaced([icon(PAGE_ICON.get('eye')), `Review round ${data.current}:`, found]), met > 0 ? `, ${met} answered in round ${revision.round}` : null))
  const c = head.criteria
  if (c !== null) pills.push(link(c.leftOut > 0, '#criteria', 'check', `${c.mapped} of ${c.total}`, `criteria mapped, ${c.leftOut} left out`))
  if (head.questions > 0 || head.checks > 0) {
    const asks = [head.questions > 0 ? plural(head.questions, 'open question') : null, head.checks > 0 ? plural(head.checks, 'checks change') : null]
    pills.push(link(true, '#decide', 'help', asks.filter(a => a !== null).join(' · '), '→ Decide'))
  }
  top.prepend(h('p', { class: 'eyebrow' }, head.eyebrow))
  if (revision !== null) top.append(h('p', { class: 'revised' }, `This draft is round ${revision.round}'s revision, after round ${data.current}'s review, and is not reviewed yet.`))
  top.append(h('ul', { class: 'pills', 'aria-label': 'Plan summary' }, pills))
}

// ---- The ticket card: closed to start, its facts as text, the link only for the URL the render script checked.

// The card: the `Open in <tracker>` link first (so Tab reaches it before the summary and never jumps back up past the
// criteria's links), drawn top right; then the details, whose summary's h2 holds the tracker and ID and the title,
// then the status and the left-out count as tags. Opened: the priority and the snapshot line, the summary, and each
// criterion as an AC row with its requirement links, or `left out` and its reason, muted.
function ticketCard(v) {
  const tk = v.ticket
  if (tk === null) return null
  const leftOut = criteriaCounts(v).leftOut
  const tag = (cls, text) => h('span', { class: cls }, text)
  const head = h('h2', null, spaced([
    h('span', { class: 'tid' }, icon(PAGE_ICON.get('ticket')), [tk.tracker, tk.id].filter(f => f !== null).join(' · ')),
    tk.title === null ? null : h('span', { class: 'ttitle' }, tk.title),
  ].filter(n => n !== null)))
  const tags = [tk.status === null ? null : tag('tag blue', tk.status), leftOut > 0 ? tag('tag', `${leftOut} left out`) : null]
  const meta = [
    tk.priority === null ? null : tag('tag amber', `${tk.priority} priority`),
    h('span', null, tk.snapshot === null ? 'Snapshot' : `Snapshot from ${tk.snapshot}`, ' · ',
      h('code', null, `.tasks/${data.slug}/ticket.md`), ' · the live ticket may have changed'),
  ]
  const open = [h('div', { class: 'tmeta' }, spaced(meta.filter(m => m !== null)))]
  if (tk.summary !== '') open.push(h('p', { class: 'summary' }, tk.summary))
  if (tk.criteria.length > 0) {
    const rows = criteriaRows(v)
    // A criterion's requirements as its matrix band holds them, each token as its number once (`4b` is R4); a number
    // with no matrix row is text, as the band's group row draws it.
    const m = matrixRows(v)
    const rowNs = new Set(m.bands.flatMap(b => b.rows.map(r => r.n)))
    const reqsOf = id => m.bands.find(b => b.kind === 'criterion' && b.id === id)?.reqs ?? []
    open.push(h('ol', { class: 'ac', 'aria-label': 'Acceptance criteria' }, tk.criteria.map(c => {
      const row = rows.find(r => r.id === c.id)
      const n = c.id.slice(2)
      let end = null
      if (row !== undefined && row.leftOut !== '') end = h('span', { class: 'tags' }, h('span', { class: 'left-out' }, `left out · ${row.leftOut}`))
      else if (row !== undefined) {
        end = h('span', { class: 'tags' }, spaced(reqsOf(c.id).map(r => (rowNs.has(r) ? h('a', { class: 'tag', href: `#req-${r}` }, `R${r}`) : h('span', null, `R${r}`)))))
      }
      return h('li', { id: `ac-${n}`, tabindex: '-1' }, h('span', { class: 'acn' }, c.id), ' ', h('span', null, c.text), end === null ? null : [' ', end])
    })))
  }
  const card = h('details', { id: 'ticket' },
    h('summary', null, spaced([head, ...tags.filter(t => t !== null)])),
    h('div', { class: 'tbody' }, open))
  const isLink = data.ticketUrl !== null && data.ticketUrl === tk.url
  const link = isLink ? h('a', { class: 'ticket-open', href: data.ticketUrl, rel: 'noopener noreferrer' }, `Open in ${tk.tracker ?? 'the tracker'}`, icon(PAGE_ICON.get('external'))) : null
  return h('div', { class: 'card ticket-card' }, link, card)
}

// ---- Charts: laid out from the plan alone, never by reading the page's layout, so the same plan always gives the
// same SVG.

const SVG_NS = 'http://www.w3.org/2000/svg'

// The only attributes a chart element takes: geometry, classes for colour, and the ids and roles that name it.
const SVG_ATTRS = Object.freeze(new Set(['class', 'id', 'role', 'aria-labelledby', 'aria-describedby', 'x', 'y', 'width', 'height', 'd', 'points', 'transform',
  'offset', 'x1', 'y1', 'x2', 'y2', 'rx', 'viewBox']))

// An SVG element with attributes from SVG_ATTRS (any other throws; a null or false value is left out) and children
// (a string goes in as a text node).
function s(tag, attrs, ...kids) {
  const e = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (!SVG_ATTRS.has(k)) throw new Error(`s(): ${k} is not a chart attribute`)
    if (v !== null && v !== undefined && v !== false) e.setAttribute(k, String(v))
  }
  for (const k of kids.flat(Infinity)) {
    if (k === null || k === undefined || k === false || k === '') continue
    e.append(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k)
  }
  return e
}

// The chart grid's sizes in CSS px: a text's width is `cp` per code point (twice that at or above U+1100, which are
// drawn wide), 8 for the charts' 13 px monospace text and 7 for an arrow's 11 px label, wrapped to lines of
// labelMax code points `labelLine` apart; a How it works box's name wraps at nameMax. A corner of an arrow is rounded
// at most `radius`.
const CH = Object.freeze({ pad: 12, line: 18, boxMin: 52, port: 20, track: 12, arrow: 8, gapMin: 24, stripe: 6, laneStripe: 4,
  labelCp: 7, labelMax: 16, labelLine: 13, nameMax: 12, radius: 10 })
const textWidth = (t, cp = 8) => [...t].reduce((w, c) => w + (c.codePointAt(0) >= 0x1100 ? 2 * cp : cp), 0)

// Text broken at its spaces into lines of at most `max` code points; a word longer than `max` gets a line of its own.
const wrap = (text, max) => text.split(/\s+/).filter(w => w !== '').reduce((lines, w) => {
  const last = lines[lines.length - 1]
  if (last !== undefined && [...last].length + 1 + [...w].length <= max) lines[lines.length - 1] = `${last} ${w}`
  else lines.push(w)
  return lines
}, [])

// A path through axis-aligned integer points: each straight run an H or V, and each corner rounded by a cubic whose
// two control points sit at the corner, of radius at most CH.radius and half of each run beside it, so every value
// stays an integer.
function roundedPath(points) {
  const run = (a, b) => Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])
  const pts = points.filter((p, i) => i === 0 || run(points[i - 1], p) > 0)
  const turns = pts.filter((p, i) => i === 0 || i === pts.length - 1 ||
    !((pts[i - 1][0] === p[0] && p[0] === pts[i + 1][0]) || (pts[i - 1][1] === p[1] && p[1] === pts[i + 1][1])))
  const toward = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])]
  const line = (from, p) => (run(from, p) === 0 ? '' : p[1] === from[1] ? ` H ${p[0]}` : ` V ${p[1]}`)
  let d = `M ${turns[0][0]} ${turns[0][1]}`
  let at = turns[0]
  for (let i = 1; i < turns.length - 1; i++) {
    const [a, c, b] = [turns[i - 1], turns[i], turns[i + 1]]
    const r = Math.min(CH.radius, Math.floor(run(a, c) / 2), Math.floor(run(c, b) / 2))
    const [ix, iy] = toward(a, c)
    const [ox, oy] = toward(c, b)
    const before = [c[0] - ix * r, c[1] - iy * r]
    d += line(at, before)
    at = [c[0] + ox * r, c[1] + oy * r]
    if (r > 0) d += ` C ${c[0]} ${c[1]} ${c[0]} ${c[1]} ${at[0]} ${at[1]}`
  }
  return d + line(at, turns[turns.length - 1])
}

// A grid chart in the svg `id`: `cells` ({ col, row, lines, kinds, cls, names, num }, one per column and row; the first
// `names` lines, 1 when left out, are the box's name and the rest its marks; `kinds` its kinds of work, `cls` any other
// class, and `num` a number drawn in a tspan.n before the name's one line, which starts 10 px after it) as boxes, `edges` ({ from, to, label }, cell indexes) as arrows, and `lanes` ({ name, first, last, cls },
// row ranges) as labelled bands behind them, each with a stripe in its kind's colour.
// A box is edged, and striped down its left side, in its first kind's colour; with two or more kinds, in a vertical
// gradient of them, which its g's --paint names by a counted id.
// Arrows leave a box's right side and enter its target's left side, their ends spread along each side in the other
// end's row order, each in its source box's first kind's colour. They run only through the gaps between columns (one
// vertical track per edge in each) and between rows (one channel per edge), which hold no box, so no arrow crosses a
// box. An edge into the next column runs to the gap and curves to its target in one cubic whose control points sit on
// its track, so the curve stays in the gap: M H C. Any other goes through the row gap above its target, M H V H V H
// with each corner rounded. An arrow's label is wrapped to lines of CH.labelMax and sits right-aligned above the
// arrow's end, in the gap, its ports spaced so a label clears the arrow above it. The grid starts `top` px down,
// leaving room above it, and column k is at least `colMin[k]` wide. Returns the chart's width, height and parts (the gradients, lanes, then nodes, then edges in
// input order), with the column and row positions.
function gridChart({ id, cells, edges, lanes, top = 0, colMin = [] }) {
  const cols = Math.max(0, ...cells.map(c => c.col + 1))
  const rows = Math.max(0, ...cells.map(c => c.row + 1))
  const byOther = (end, i) => [cells[edges[i][end]].row, i]
  const order = (a, b) => (a[0] - b[0]) || (a[1] - b[1])
  const ports = (side, end) => cells.map((_, c) => edges.map((_e, i) => i).filter(i => edges[i][side] === c)
    .sort((a, b) => order(byOther(end, a), byOther(end, b))))
  const outs = ports('from', 'to')
  const ins = ports('to', 'from')
  const labels = edges.map(e => wrap(e.label, CH.labelMax))
  // Arrows arrive CH.port apart, or further when a label after the first needs the room above its arrow.
  const inGap = list => Math.max(CH.port, ...list.slice(1).map(i => labels[i].length * CH.labelLine + 8))
  const inset = CH.pad + CH.stripe
  const numW = c => (c.num === undefined ? 0 : textWidth(c.num) + 10)

  const boxes = cells.map((c, i) => ({
    w: Math.max(...c.lines.map((t, k) => textWidth(t) + (k === 0 ? numW(c) : 0))) + inset + CH.pad,
    h: Math.max(CH.boxMin, c.lines.length * CH.line + 16, CH.port * (outs[i].length + 1), inGap(ins[i]) * (ins[i].length + 1)),
  }))
  const colW = Array.from({ length: cols }, (_, k) => Math.max(colMin[k] ?? 0, ...cells.flatMap((c, i) => (c.col === k ? [boxes[i].w] : []))))
  const rowH = Array.from({ length: rows }, (_, k) => Math.max(0, ...cells.flatMap((c, i) => (c.row === k ? [boxes[i].h] : []))))

  // Gap g lies before column g (gap `cols` after the last); row gap r lies above row r. Each holds its tracks in
  // edge order.
  const gapTracks = Array.from({ length: cols + 1 }, () => [])
  const rowTracks = Array.from({ length: rows }, () => [])
  const labelW = Array.from({ length: cols + 1 }, () => -1)
  const routes = edges.map((e, i) => {
    const a = cells[e.from]
    const b = cells[e.to]
    labelW[b.col] = Math.max(labelW[b.col], 0, ...labels[i].map(t => textWidth(t, CH.labelCp)))
    const out = [a.col + 1, gapTracks[a.col + 1].push(i) - 1]
    if (b.col === a.col + 1) return { out }
    return { out, channel: [b.row, rowTracks[b.row].push(i) - 1], into: [b.col, gapTracks[b.col].push(i) - 1] }
  })
  const laneW = lanes.length === 0 ? 0 : Math.max(...lanes.map(l => textWidth(l.name))) + 2 * CH.pad + CH.laneStripe
  const gapW = gapTracks.map((t, g) => Math.max(CH.gapMin, CH.track * (t.length + 1) + (labelW[g] < 0 ? 0 : labelW[g] + CH.arrow + 8)))
  const rowGapH = rowTracks.map(t => Math.max(CH.gapMin, CH.track * (t.length + 1)))

  const gapX = []
  const colX = []
  let x = laneW
  for (let g = 0; g <= cols; g++) {
    gapX.push(x)
    x += gapW[g]
    if (g < cols) { colX.push(x); x += colW[g] }
  }
  const width = x
  const rowGapY = []
  const rowY = []
  let y = top
  for (let r = 0; r < rows; r++) {
    rowGapY.push(y)
    y += rowGapH[r]
    rowY.push(y)
    y += rowH[r]
  }
  const height = y + CH.gapMin

  const at = cells.map((c, i) => ({ x: colX[c.col], y: rowY[c.row], ...boxes[i] }))
  const portY = (list, c, i) => at[c].y + Math.round(at[c].h * (list[c].indexOf(i) + 1) / (list[c].length + 1))
  const trackX = ([g, k]) => gapX[g] + CH.track * (k + 1)
  const paints = cells.map(c => kindClasses(c.kinds))

  const laneParts = lanes.map((l, k) => {
    const top = rowY[l.first] - 8
    const bottom = rowY[l.last] + rowH[l.last] + 8
    return s('g', { class: `lane ${l.cls}${k % 2 === 1 ? ' alt' : ''}` },
      s('rect', { class: 'band', x: 0, y: top, width, height: bottom - top }),
      s('rect', { class: 'stripe', x: 0, y: top, width: CH.laneStripe, height: bottom - top }),
      s('text', { class: 'lane-name', x: CH.pad + CH.laneStripe, y: Math.round((top + bottom) / 2) + 5 }, l.name))
  })
  const gradients = []
  const nodeParts = cells.map((c, i) => {
    const b = at[i]
    const top = b.y + Math.round((b.h - c.lines.length * CH.line) / 2) + 13
    const g = s('g', { class: ['node', paints[i][0], c.cls ?? ''].filter(t => t !== '').join(' ') },
      s('rect', { class: 'box', x: b.x, y: b.y, width: b.w, height: b.h, rx: 10 }),
      s('rect', { class: 'stripe', x: b.x + 1, y: b.y + 1, width: CH.stripe, height: b.h - 2, rx: 3 }),
      // The name is one text with a tspan per wrapped line, so it copies and reads as one label; each mark line after it
      // is its own text.
      spaced([
        s('text', { class: 'name', x: b.x + inset, y: top }, c.num === undefined
          ? spaced(c.lines.slice(0, c.names ?? 1).map((t, k) => s('tspan', { x: b.x + inset, y: top + k * CH.line }, t)))
          : spaced([s('tspan', { class: 'n', x: b.x + inset, y: top }, c.num), s('tspan', { x: b.x + inset + numW(c), y: top }, c.lines[0])])),
        ...c.lines.slice(c.names ?? 1).map((t, k) => s('text', { class: 'mark', x: b.x + inset, y: top + ((c.names ?? 1) + k) * CH.line }, t)),
      ]))
    if (paints[i].length > 1) {
      const gid = `${id}-grad-${gradients.length + 1}`
      gradients.push(s('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 },
        kindStops(paints[i]).map(t => s('stop', { class: t.cls, offset: `${t.offset}%` }))))
      g.style.setProperty('--paint', `url(#${gid})`)
    }
    return g
  })
  const edgeParts = edges.map((e, i) => {
    const r = routes[i]
    const sx = at[e.from].x + at[e.from].w
    const sy = portY(outs, e.from, i)
    const tx = at[e.to].x
    const ty = portY(ins, e.to, i)
    const gm = trackX(r.out)
    const d = r.channel === undefined
      ? `M ${sx} ${sy} H ${gapX[r.out[0]]} C ${gm} ${sy} ${gm} ${ty} ${tx} ${ty}`
      : roundedPath([[sx, sy], [gm, sy], [gm, rowGapY[r.channel[0]] + CH.track * (r.channel[1] + 1)],
        [trackX(r.into), rowGapY[r.channel[0]] + CH.track * (r.channel[1] + 1)], [trackX(r.into), ty], [tx, ty]])
    const lx = tx - CH.arrow - 4
    const ly = ty - 4 - (labels[i].length - 1) * CH.labelLine
    return s('g', { class: `edge ${paints[e.from][0]}` },
      s('path', { d }),
      s('polygon', { points: `${tx},${ty} ${tx - CH.arrow},${ty - 4} ${tx - CH.arrow},${ty + 4}` }),
      labels[i].length === 0 ? null : s('text', { class: 'label', x: lx, y: ly },
        spaced(labels[i].map((t, k) => s('tspan', { x: lx, y: ly + k * CH.labelLine }, t)))))
  })
  const defs = gradients.length === 0 ? [] : [s('defs', null, gradients)]
  return { width, height, parts: [...defs, ...laneParts, ...nodeParts, ...edgeParts], colX, colW, rowY, rowH }
}

// A chart's svg, `width` wide, in its named region: the svg scales down to fit its column, but no further than half
// its width, past which the region scrolls.
function chartRegion(label, svg, width) {
  svg.style.setProperty('min-width', `${Math.round(0.5 * width)}px`)
  return h('div', { class: 'scroll', role: 'region', tabindex: '0', 'aria-label': label }, svg)
}

// A name with its first code point upper-cased, as a lane's.
const capitalised = t => { const [c = '', ...rest] = [...t]; return c.toUpperCase() + rest.join('') }

// The How it works chart in its card: flowGraph's lanes as bands named by kind (a kindless node in Other), each
// lane's cells stacking their nodes by row, an existing part's box dashed, and its drawn edges as arrows, in
// flowGraph's order; then a legend of each lane's kind and the dashes. Null for a plan with no Flow.
function flowChart(v) {
  const g = flowGraph(v.plan.flow)
  if (g.nodes.length === 0) return null
  const laneRows = g.lanes.map((_, l) => Math.max(...g.nodes.filter(n => n.lane === l).map(n => n.row)) + 1)
  const first = laneRows.map((_, l) => laneRows.slice(0, l).reduce((a, b) => a + b, 0))
  const index = new Map(g.nodes.map((n, i) => [n.name, i]))
  const lanes = g.lanes.map((k, l) => ({ name: k === '' ? 'Other' : capitalised(k), first: first[l], last: first[l] + laneRows[l] - 1, cls: kindClasses(k === '' ? [] : [k])[0] }))
  const chart = gridChart({
    id: 'flow-chart',
    cells: g.nodes.map(n => {
      const name = wrap(n.name, CH.nameMax)
      return {
        col: n.column,
        row: first[n.lane] + n.row,
        lines: n.new === null ? name : [...name, `${n.new ? 'new' : 'existing'}${n.step === null ? '' : ` · step ${n.step}`}`],
        names: name.length,
        kinds: n.kind === '' ? [] : [n.kind],
        cls: n.new === false ? 'existing' : '',
      }
    }),
    edges: g.edges.map(e => ({ from: index.get(e.from), to: index.get(e.to), label: e.label })),
    lanes,
  })
  const desc = `${plural(g.nodes.length, 'part')} in ${plural(g.lanes.length, 'lane')}, ${plural(g.edges.length, 'arrow')}; every part and connection is listed below`
  const svg = s('svg', { id: 'flow-chart', class: 'chart', role: 'img', 'aria-labelledby': 'flow-chart-title', 'aria-describedby': 'flow-chart-desc',
    width: chart.width, height: chart.height, viewBox: `0 0 ${chart.width} ${chart.height}` },
  spaced([s('title', { id: 'flow-chart-title' }, 'How it works'),
    s('desc', { id: 'flow-chart-desc' }, desc),
    ...chart.parts]))
  return h('div', { class: 'chart-card' },
    chartRegion('How it works, chart', svg, chart.width),
    h('ul', { class: 'legend' },
      lanes.map(l => h('li', { class: `kind ${l.cls}` }, icon(KIND_ICON.get(l.cls)), l.name)),
      h('li', null, 'dashed = existing code')))
}

// The room above the waves chart's grid for each band's `Wave n`.
const WAVE_HEAD = 28

// The Build waves chart in its card, from one waveSummary result `ws`: a column per wave behind a band named `Wave n`
// (with ` · k in parallel`, and dashed, when it holds more than one step), a box per step with its number, its title
// cut to 22 and a line of its kinds and file count, edged in its kinds' colours, and an unlabelled arrow per
// dependency, in waveSummary's order; then a legend of each kind and the dashed band. A kindless step is `other`.
function wavesChart(v, ws) {
  const byN = new Map(v.plan.steps.map(st => [st.n, st]))
  const kindsOf = st => (stepKinds(st).length === 0 ? ['other'] : stepKinds(st))
  const index = new Map()
  const cells = ws.waves.flatMap((wave, col) => wave.map((n, row) => {
    index.set(n, index.size)
    const st = byN.get(n)
    return {
      col,
      row,
      num: String(n),
      lines: [cutAt(st.title, 22), `${kindsOf(st).join(' + ')} · ${plural(st.files.length, 'file')}`],
      kinds: stepKinds(st),
      cls: 'step',
    }
  }))
  const par = wave => (wave.length > 1 ? ` · ${wave.length} in parallel` : '')
  const chart = gridChart({
    id: 'waves-chart',
    cells,
    edges: ws.edges.map(e => ({ from: index.get(e.from), to: index.get(e.to), label: '' })),
    lanes: [],
    top: WAVE_HEAD,
    colMin: ws.waves.map((wave, k) => textWidth(`Wave ${k + 1}${par(wave)}`, CH.labelCp)),
  })
  const bands = ws.waves.map((wave, k) => s('g', { class: wave.length > 1 ? 'band parallel' : 'band' },
    s('rect', { x: chart.colX[k] - 8, y: 4, width: chart.colW[k] + 16, height: chart.height - 8, rx: 12 }),
    s('text', { class: 'band-name', x: chart.colX[k], y: WAVE_HEAD - 8 }, `Wave ${k + 1}`, wave.length > 1 ? s('tspan', { class: 'par' }, par(wave)) : null)))
  const desc = `${ws.edges.length > 0 ? `${plural(ws.edges.length, 'arrow')}; ` : ''}every wave is listed below`
  const svg = s('svg', { id: 'waves-chart', class: 'chart', role: 'img', 'aria-labelledby': 'waves-chart-title', 'aria-describedby': 'waves-chart-desc',
    width: chart.width, height: chart.height, viewBox: `0 0 ${chart.width} ${chart.height}` },
  spaced([s('title', { id: 'waves-chart-title' }, 'Steps by wave'),
    s('desc', { id: 'waves-chart-desc' }, desc),
    ...bands,
    ...chart.parts]))
  const kinds = [...new Set(v.plan.steps.flatMap(kindsOf))]
  return h('div', { class: 'chart-card' },
    chartRegion('Build waves, chart', svg, chart.width),
    h('ul', { class: 'legend' },
      kinds.map(k => { const cls = KIND_CLASS.get(k) ?? 'k-other'; return h('li', { class: `kind ${cls}` }, icon(KIND_ICON.get(cls)), k) }),
      h('li', { class: 'par' }, 'dashed band = steps that can build in parallel')))
}

// ---- The plan: the approach, Design, the build waves and a card per step.

// The contract's sides with a colour of their own, by the side lower-cased, to the label's class; any other side is
// side-other, so no class comes from the plan's text.
const SIDE_CLASS = Object.freeze(new Map([['frontend', 'side-frontend'], ['backend', 'side-backend'], ['shared', 'side-shared']]))

// The Contract card, under its p.subh label: the endpoint row, its method in a chip, then one list of the items in the
// plan's order, each its label in its side's colour (with the side as text for any other side) and its text, all as
// text. Null for a plan with no Contract.
function contractCard(v) {
  const c = v.plan.contract
  const { method, path } = c.endpoint
  if (method === '' && path === '' && c.items.length === 0) return null
  const item = it => {
    const cls = SIDE_CLASS.get(it.side.toLowerCase())
    return h('li', null,
      h('span', { class: `k ${cls ?? 'side-other'}` }, it.label, cls === undefined && it.side !== '' ? ` (${it.side})` : null, h('span', { class: 'sr-only' }, ': ')),
      ' ', h('span', null, codeSpans(it.text)))
  }
  return [h('p', { id: 'contract-label', class: 'subh' }, icon(PAGE_ICON.get('link')), 'Contract'),
    h('div', { class: 'contract', role: 'group', 'aria-labelledby': 'contract-label' },
      method === '' && path === '' ? null : h('div', { class: 'ep' }, method === '' ? null : [h('span', { class: 'verb' }, method), ' '], path),
      c.items.length === 0 ? null : h('ul', null, c.items.map(item)))]
}

// A contract item's text with each `code` span as a code element and the rest as text, so the item stays inert text
// (it isn't Markdown) and a backticked name doesn't show its backticks. An unpaired backtick stays as it is.
const codeSpans = text => text.split(/`([^`\n]+)`/).map((part, i) => (i % 2 === 1 ? h('code', null, part) : part))

// A Flow node as text: its lane as the chart names it, then new or existing and its step when the plan gives them.
function partText(n) {
  const facts = [n.kind === '' ? 'Other' : n.kind, n.new === null ? null : n.new ? 'new' : 'existing', n.step === null ? null : `step ${n.step}`]
  return `${n.name}: ${facts.filter(f => f !== null).join(', ')}`
}

// Design: the How it works heading and chart, the Flow's every node and every edge as lists (the implied edges too),
// then the Contract card.
function design(v) {
  const edges = v.plan.flow.edges.map(e => h('li', null, `${e.from} → ${e.to}: ${e.label}`))
  const parts = v.plan.flow.nodes.map(n => h('li', null, partText(n)))
  const card = contractCard(v)
  if (edges.length === 0 && card === null) return null
  const count = [edges.length > 0 ? 'how it works' : null, card === null ? null : 'the frontend ↔ backend contract'].filter(c => c !== null).join(' · ')
  return h('details', { open: '', id: 'design' },
    h('summary', null, spaced([h('h3', null, icon(PAGE_ICON.get('layers')), 'Design'), h('span', { class: 'count' }, count)])),
    edges.length > 0 ? [h('p', { class: 'subh' }, icon(PAGE_ICON.get('workflow')), 'How it works'), flowChart(v),
      h('p', { id: 'parts-label', class: 'label sr-only' }, 'Parts'), h('ul', { class: 'sr-only', 'aria-labelledby': 'parts-label' }, parts),
      h('p', { id: 'flow-label', class: 'label sr-only' }, 'Flow'), h('ul', { class: 'sr-only', 'aria-labelledby': 'flow-label' }, edges)] : null,
    card)
}

// Build waves: the heading with waveSummary's line as its count, the mockup's gloss (mockup.html:1090), the chart, then
// each wave as a list item, for a screen reader and a text dump only, as the mockup shows only the chart.
function waves(v, ws) {
  const rows = waveRows(v)
  if (rows.length === 0) return null
  return h('details', { open: '', id: 'waves' },
    h('summary', null, spaced([h('h3', null, icon(PAGE_ICON.get('branch')), 'Build waves'), h('span', { class: 'count' }, ws.line)])),
    h('p', { class: 'gloss' }, 'A step joins the earliest wave after every step it depends on. Steps in the same wave don\'t depend on each other ' +
      'and touch no file in common, so they could be built at the same time. Today Quorum builds them one after another.'),
    wavesChart(v, ws),
    h('ul', { class: 'sr-only' }, rows.map(r => h('li', null, r))))
}

// A Sketch or Diff as a scrollable region; a Diff's lines each in a span classed by how it starts (`@@` a hunk, `+` an
// add, `-` a delete), which stays in the text. A Sketch is coloured later, by colour().
function code(kind, n, lines, isDiff) {
  const body = h('code')
  lines.forEach((line, i) => {
    if (i > 0) body.append('\n')
    body.append(isDiff ? h('span', { class: line.startsWith('@@') ? 'hunk' : line[0] === '+' ? 'add' : line[0] === '-' ? 'del' : 'ctx' }, line) : line)
  })
  return h('pre', { role: 'region', tabindex: '0', 'aria-label': `${kind}, step ${n}` }, body)
}

// A path's files.tsv line counts as `+N` and `−M`, each with its words for a screen reader; nothing for a count
// files.tsv doesn't give as a number.
function lineCountNodes(v, path) {
  const { added, removed } = lineCounts(v, path)
  return [
    added === null ? null : h('span', { class: 'ea' }, `+${added}`, h('span', { class: 'sr-only' }, ' lines added')),
    removed === null ? null : h('span', { class: 'ed' }, `−${removed}`, h('span', { class: 'sr-only' }, ' lines removed')),
  ].filter(n => n !== null)
}

// A step's planned path in its card: the badge from files.tsv's letter (BADGES' word), or `delete` for a path the
// plan marks deleted that files.tsv doesn't list, then the path and its line counts, all as text.
function stepFile(v, f) {
  const letter = v.files?.find(r => r.path === f.path)?.letter ?? (f.deleted ? 'D' : null)
  const word = letter === null ? undefined : BADGES.get(letter)?.[1]
  return h('li', { class: letter === 'D' ? 'fl del' : 'fl' }, spaced([
    word === undefined ? null : h('span', { class: `op ${word}` }, word),
    h('span', { class: 'fp' }, f.path),
    ...lineCountNodes(v, f.path),
  ].filter(n => n !== null)))
}

// A Tests cell as text with its code spans as code, one trailing period dropped, since the line adds its own.
const testCell = text => codeSpans(text.replace(/\.$/, ''))

// A step card's sections under its row, as the mockup's (mockup.html:1100-1116), each a group named by its p.lbl:
// Why; Trade-offs and risks (its Trade-off and the top risks naming it); Meets; the Diff, then the Sketch; Reuses,
// Follows and Files; its tests by file; this round's findings on it; and the planned commit. Markdown goes through
// markdown(); requirement titles, test cells, findings and the commit are text. Sibling blocks, lines and list items
// are spaced(), so a text dump reads each apart.
function stepBody(v, s) {
  const id = name => `step-${s.n}-${name}`
  const apart = (...kids) => spaced(kids.flat(Infinity).filter(k => k !== null))
  const group = (name, cls, iconName, label, ...kids) => h('div', { class: cls, role: 'group', 'aria-labelledby': id(name) },
    apart(h('p', { class: 'lbl', id: id(name) }, icon(PAGE_ICON.get(iconName)), label), kids))
  const md = (text, label) => markdown(h('div', { class: 'md' }), text, label)
  const box = (lang, pre) => h('div', { class: 'codebox' }, apart(lang === '' ? null : h('span', { class: 'lang' }, lang), pre))
  const risks = stepRisks(v, s)
  const meets = stepMeets(v, s)
  const tests = stepTests(v, s)
  const findings = planStepFindings(v, s)
  const reqLink = n => h('a', { class: 'tag rl', href: `#req-${n}` }, `R${n}`)
  const kv = [
    s.reuses === '' ? null : [h('span', { class: 'k' }, icon(PAGE_ICON.get('link')), 'Reuses'), md(s.reuses, `Reuses, step ${s.n}`)],
    s.convention === '' ? null : [h('span', { class: 'k' }, icon(PAGE_ICON.get('compass')), 'Follows'), md(s.convention, `Convention, step ${s.n}`)],
    s.files.length === 0 ? null : [h('span', { class: 'k' }, icon(PAGE_ICON.get('file')), 'Files'), h('ul', { class: 'files' }, apart(s.files.map(f => stepFile(v, f))))],
  ].filter(x => x !== null)
  let sketch = null
  if (s.sketch !== null) {
    sketch = code('Sketch', s.n, s.sketch.code, false)
    colour(sketch.firstElementChild, s.sketch.lang.split(/\s+/)[0])
  }
  let commit = null
  if (s.commit !== '') {
    commit = code('Commit', s.n, plannedCommit(s).split('\n'), false)
    colour(commit.firstElementChild, 'bash')
  }
  return h('div', { class: 'sbody' }, apart(
    s.why === '' ? null : group('why', 'callout blue', 'bulb', 'Why', md(s.why, `Why, step ${s.n}`)),
    s.tradeOff === '' && risks.length === 0 ? null : group('risks', 'callout amber', 'scale', 'Trade-offs and risks',
      s.tradeOff === '' ? null : md(s.tradeOff, `Trade-off, step ${s.n}`),
      risks.map((r, i) => md(r, `Risk ${i + 1}, step ${s.n}`))),
    meets.length === 0 ? null : group('meets', 'sec', 'target', 'Meets', h('ul', { class: 'reqs' }, apart(meets.map(m => h('li', null,
      h('a', { href: `#req-${m.n}` }, h('strong', null, `R${m.n}`)), ' ',
      h('span', null, m.title === '' ? null : h('span', { class: 'rt' }, m.title),
        h('span', { class: 'from' }, m.from.length > 0 ? ` · from ${m.from.join(', ')}` : ' · the plan\'s own'))))))),
    s.diff === null ? null : group('diff', 'sec', 'code', s.diff.path === '' ? 'Diff' : ['Diff · ', h('code', null, s.diff.path)],
      box('planned change · removed lines in red', code('Diff', s.n, s.diff.code, true))),
    sketch === null ? null : group('sketch', 'sec', 'code', 'Sketch', box(s.sketch.lang, sketch)),
    kv.length === 0 ? null : h('div', { class: 'sec kv' }, spaced(kv.flat())),
    tests.length === 0 ? null : group('tests', 'sec', 'flask', 'Tests', tests.map(g => h('div', { class: 'run' }, apart(
      g.file === '' ? null : h('p', { class: 'file' }, g.file),
      g.tests.map(t => [h('p', { class: 'name' }, spaced([t.name, ...t.reqs.map(reqLink)])),
        h('p', { class: 'why' }, 'Asserts ', testCell(t.asserts), '. Fails without the change: ', testCell(t.whyFails), '.')]))))),
    findings.length === 0 ? null : group('review', 'sec', 'message', `Review, round ${data.current}`, h('ul', { class: 'finds' }, apart(findings.map(f =>
      h('li', null, spaced([findingTag(f.tag, f.id), h('span', null, f.title), answered(f.id)].filter(n => n !== null))))))),
    commit === null ? null : group('commit', 'sec', 'commit', 'Commit', box('planned commit · the builder may deviate', commit))))
}

// A step card, striped in its kinds' colours (a blend of two or more; a kindless step is k-other). Its summary: the h3
// of its number badge and title; the wave line, from waveSummary's entry `w` for the step: its wave, the steps it comes
// after or `starts first`, and the steps in that wave beside it; stepSummary's line, shown while the card is closed;
// and the chips: each kind (a kindless step's reads `other`), `checks change` when a checksRows row names the step,
// `mechanical`, and the file count.
function stepCard(v, s, w) {
  const par = w.others.length > 0
  const waits = h('span', { class: 'waits' }, h('span', { class: par ? 'wv par' : 'wv' }, `wave ${w.wave}`),
    s.dependsOn.length > 0 ? ` · after ${stepList(s.dependsOn)}` : ' · starts first',
    par ? h('span', { class: 'parw' }, ` · parallel with ${stepList(w.others)}`) : null)
  const summary = stepSummary(s)
  const kinds = stepKinds(s)
  const classes = kindClasses(kinds)
  const chip = (cls, text) => h('span', { class: cls }, text)
  const tags = [...(kinds.length === 0 ? ['other'] : kinds).map(k => { const c = kindLabel(k); c.classList.add('tag'); return c }),
    checksRows(v).some(r => r.step === s.n) ? chip('tag red', 'checks change') : null,
    s.mechanical ? chip('tag', 'mechanical') : null,
    chip('tag', plural(s.files.length, 'file'))].filter(t => t !== null)
  const card = h('details', { id: `step-${s.n}`, class: `step ${classes[0]}` },
    h('summary', null, spaced([
      h('h3', null, spaced([h('span', { class: 'num' }, String(s.n)), h('span', { class: 'title' }, s.title)])),
      waits,
      summary === '' ? null : h('span', { class: 'first' }, summary),
      h('span', { class: 'tags' }, spaced(tags)),
    ].filter(n => n !== null))),
    stepBody(v, s))
  if (classes.length > 1) card.style.setProperty('--kbar', kindGradient(classes, 180))
  return card
}

// The Steps section: its heading and count, Open all and Close all, which open or close only the step cards and say
// so in #fold-status, then a card per step; null with no step.
function stepsSection(v, ws) {
  const steps = v.plan.steps
  if (steps.length === 0) return null
  const status = document.getElementById('fold-status')
  const button = (text, isOpen, said) => {
    const b = h('button', { type: 'button' }, text)
    b.addEventListener('click', () => {
      document.querySelectorAll('details.step').forEach(d => { d.open = isOpen })
      status.textContent = said
    })
    return b
  }
  return h('section', { id: 'steps' },
    spaced([h('h3', { id: 'steps-title' }, icon(PAGE_ICON.get('list')), 'Steps'),
      h('span', { class: 'count' }, `${steps.length} · in build order · click a step to open it`),
      button('Open all', true, 'Every step open'),
      button('Close all', false, 'Every step closed')]),
    steps.map((s, i) => stepCard(v, s, ws.steps[i])))
}

function thePlan(v) {
  const approach = v.plan.approach === '' ? null : markdown(h('div', { class: 'callout plain' }), v.plan.approach, 'Approach')
  const ws = waveSummary(v)
  return h('section', { id: 'plan' },
    h('h2', null, icon(PAGE_ICON.get('map')), 'The plan'),
    approach,
    design(v),
    waves(v, ws),
    stepsSection(v, ws))
}

// ---- After the step cards: criteria, Decide, risks, the rest and history, each drawn only with something to show.

// A fold of its own: a native details, its summary holding the section's h2 (`head`, its text or its nodes).
function fold(id, head, isOpen, ...kids) {
  return h('details', { id, open: isOpen ? '' : null }, h('summary', null, h('h2', null, head)), kids)
}

// `text` as Markdown in `el`, as markdown() draws it, with the `lead` nodes at the start of its first paragraph and
// the `tail` nodes at the end of its last, so a one-paragraph text reads as one line with them.
function mdLine(el, lead, text, label, tail) {
  markdown(el, text, label)
  const first = el.firstElementChild?.localName === 'p' ? el.firstElementChild : el
  const last = el.lastElementChild?.localName === 'p' ? el.lastElementChild : el
  first.prepend(...lead)
  last.append(...tail)
  return el
}

// Each text as Markdown in its own list item, labelled `<label> <i>`.
function mdList(texts, label) {
  return h('ul', { class: 'section-list' }, texts.map((t, i) => markdown(h('li'), t, `${label} ${i + 1}`)))
}

// A band's group row (mockup.html:1136-1146): its label chip, its text, and for a criterion each requirement drawn
// under an earlier band as `also met by R…, above` and a link to every requirement it lists that has a row; null for
// the one band of a plan with no criteria. `hasRow` says whether a requirement has a row to link to.
function bandTitle(b, hasRow) {
  if (b.kind === 'all') return null
  const parts = {
    leftOut: ['Left out', 'Ticket criteria the plan does not build, each with its reason'],
    unmapped: ['Plan', 'The plan\'s own requirements · no ticket criterion asked for these'],
  }[b.kind] ?? [b.id, b.text]
  const again = b.kind === 'criterion' && b.under.length > 0 ? h('span', { class: 'gagain' }, ` · also met by ${b.under.map(u => `R${u.n}`).join(', ')}, above`) : null
  const reqs = b.kind === 'criterion' && b.reqs.length > 0
    ? h('span', { class: 'gmeta' }, '→ ', b.reqs.map((n, i) => [i > 0 ? ', ' : null, hasRow(n) ? h('a', { href: `#req-${n}` }, `R${n}`) : `R${n}`]))
    : null
  return spaced([h('span', { class: 'acl' }, parts[0]), h('span', { class: 'gtx' }, parts[1], again), reqs].filter(n => n !== null))
}

// A matrix cell's pills, each named in text, in a cell classed by the step's first kind: builds filled in that kind's
// colour with ✓ test beside it when the step's own tests cover the requirement, and the cell tinted; or an outlined
// enables; nothing in a blank cell.
function matrixCell(c, cls) {
  if (c.builds) {
    return h('td', { class: `cell ${cls} b` }, h('span', { class: 'pill builds' }, 'builds'), c.test ? [' ', h('span', { class: 'pill test' }, '✓ test')] : null)
  }
  return h('td', { class: `cell ${cls}` }, c.enables ? h('span', { class: 'pill enables' }, 'enables') : null)
}

// The criteria matrix (mockup.html:191-204, :261-278, :1123-1155): Req, Requirement, a column per step and Verified by.
// A step's header links to its card with its number, its title cut to 16 and its kinds, under a 3px border in its kind
// colour or a 90deg blend of its kinds. A tbody per matrixRows band, opened by its group row (none for the one band of
// a plan with no criteria), then a row per requirement (or, for the left-out band, per criterion with its reason),
// each a focus target for the R<n> links; then the totals and the legend, which says what a Verified by cell's
// coverage checks (`rows 1, 1b`) are when one shows them.
function criteria(v) {
  const m = matrixRows(v)
  if (m.bands.every(b => b.rows.length === 0 && b.leftOut.length === 0)) return null
  const counts = criteriaCounts(v)
  const ticketed = counts.total > 0
  const caption = ticketed
    ? 'Each ticket criterion\'s requirements by step: builds where the step names the requirement, enables where a step that builds it depends on the step, and ✓ test where the step\'s own tests cover it'
    : 'Each requirement by step: builds where the step names it, enables where a step that builds it depends on the step, and ✓ test where the step\'s own tests cover it'
  const span = m.steps.length + 3
  const firstKind = m.steps.map(s => kindClasses(s.kinds)[0])
  const head = h('tr', null, h('th', { scope: 'col' }, 'Req'), h('th', { scope: 'col' }, 'Requirement'),
    m.steps.map((s, i) => {
      const classes = kindClasses(s.kinds)
      const th = h('th', { scope: 'col', class: `sc ${firstKind[i]}` }, spaced([
        h('a', { href: `#step-${s.n}` }, `Step ${s.n}`),
        h('span', { class: 'stt' }, cutAt(s.title, 16)),
        h('span', { class: 'kinds' }, (s.kinds.length > 0 ? s.kinds : ['other']).map((k, j) => [j > 0 ? h('span', { class: 'sr-only' }, ', ') : null, kindLabel(k)])),
      ]))
      if (classes.length > 1) th.style.setProperty('--kg', kindGradient(classes, 90))
      return th
    }),
    h('th', { scope: 'col' }, 'Verified by'))
  const rowNs = new Set(m.bands.flatMap(b => b.rows.map(r => r.n)))
  const verified = new Map(verifiedBy(v).map(r => [r.n, r]))
  // The legend glosses `rows` only when a fallback cell's coverage checks text starts with `row` or `rows`.
  const fallback = [...verified.values()].some(r => r.tests.length === 0 && /^rows?\b/.test(r.checks))
  const check = n => {
    const r = verified.get(n)
    if (r === undefined || (r.tests.length === 0 && r.checks === '')) return '—'
    if (r.tests.length === 0) return h('span', null, r.checks)
    return spaced(r.tests.map(t => (t.steps.length > 0 ? h('a', { href: `#step-${t.steps[0]}` }, t.name) : h('span', null, t.name))))
  }
  const bands = { criterion: 'criterion', leftOut: 'left-out', unmapped: 'plan', all: 'all' }
  const bodies = m.bands.map(b => {
    const title = bandTitle(b, n => rowNs.has(n))
    return h('tbody', { class: bands[b.kind] },
      title === null ? null : h('tr', { class: 'grp' }, h('th', { scope: 'rowgroup', colspan: span }, title)),
      b.leftOut.map(l => h('tr', null, h('td', { class: 'req' }, l.id), h('th', { scope: 'row' }, l.text),
        h('td', { colspan: m.steps.length + 1 }, `left out · ${l.reason}`))),
      b.rows.map(r => h('tr', { id: `req-${r.n}`, tabindex: '-1' }, h('td', { class: 'req' }, `R${r.n}`), h('th', { scope: 'row' }, r.title ?? ''),
        r.cells.map((c, i) => matrixCell(c, firstKind[i])),
        h('td', { class: 'chk' }, check(r.n)))))
  })
  const totals = matrixTotals(v)
  const total = (label, key) => h('tr', null, h('th', { scope: 'row', colspan: 2 }, label),
    totals.map(t => h('td', { class: t[key] === 0 && key === 'tests' ? 'zero' : null }, String(t[key]))), h('td'))
  const table = h('table', { class: 'matrix' },
    h('caption', { id: 'criteria-caption' }, caption),
    h('thead', null, head),
    bodies,
    h('tfoot', null, total('requirements this step builds', 'builds'), total('tests this step adds', 'tests')))
  const reqs = plural(v.requirements.length, 'requirement')
  const key = (cls, text, gloss) => h('li', null, h('span', { class: `pill ${cls}` }, text), ` ${gloss}`)
  return h('section', { id: 'criteria' },
    spaced([h('h2', null, icon(PAGE_ICON.get('grid')), ticketed ? 'Ticket criteria → requirements → steps' : 'Requirements → steps'),
      h('span', { class: 'count' }, ticketed ? `${counts.mapped} of ${counts.total} criteria mapped · ${reqs}` : reqs),
      h('div', { class: 'scroll', role: 'region', tabindex: '0', 'aria-labelledby': 'criteria-caption' }, table),
      h('ul', { class: 'legend', 'aria-label': 'Matrix key' },
        key('builds', 'builds', 'the step names the requirement'),
        key('enables', 'enables', 'a step the builder depends on'),
        key('test', '✓ test', 'the step adds its test'),
        fallback ? h('li', null, h('b', null, 'rows'), ' eval.md checks, from Requirement coverage in plan.md, where no test names the requirement') : null)]))
}

// Decide (mockup.html:1158-1160): an open amber callout, drawn with an open question or a checks change. Each
// question bold-led `Open question:` with its recommendation; then each checksRows row led by the lock, unlocking its
// path (code when the bullet's was) for the step whose Files list holds it, or for the build as the Plan tab's frame
// says, the first such row ending with the mockup's gloss.
function decide(v) {
  const qs = v.plan.decide
  const checks = checksRows(v)
  if (qs.length === 0 && checks.length === 0) return null
  const questions = qs.map((d, i) => mdLine(h('li'), [h('strong', null, 'Open question:'), ' '],
    d.recommended === '' ? d.question : `${d.question} (recommended: ${d.recommended})`, `Decide ${i + 1}`, []))
  const locks = checks.map((r, i) => h('li', null, icon(PAGE_ICON.get('lock')), h('strong', null, 'Checks changes:'),
    ' approving unlocks ', r.coded ? h('code', null, r.path) : r.path, ' for ',
    r.step === null ? 'the build' : h('a', { href: `#step-${r.step}` }, `step ${r.step}`), '.',
    i === 0 ? [' ', h('span', { class: 'gloss' }, 'Checks files (CI, test and lint config) are locked during the build unless the approved plan names them.')] : null))
  const d = fold('decide', [icon(PAGE_ICON.get('help')), 'What you need to decide'], true, h('ul', null, questions, locks))
  d.classList.add('callout', 'amber')
  return d
}

// Top risks (mockup.html:1163-1164): open, its count beside the heading, and riskRows numbered in a plain callout,
// each risk as Markdown ending with a `(step <n>)` link per step it names.
function risks(v) {
  const rows = riskRows(v)
  if (rows.length === 0) return null
  return fold('risks', [icon(PAGE_ICON.get('alert')), 'Top risks ', h('span', { class: 'count' }, String(rows.length))], true,
    h('div', { class: 'callout plain' }, h('ol', null, rows.map((r, i) => mdLine(h('li'), [], r.text, `Risk ${i + 1}`,
      r.steps.flatMap(n => [' ', h('a', { href: `#step-${n}` }, `(step ${n})`)]))))))
}

// The rest (mockup.html:1166-1167): closed, its count naming the parts it holds, each part a plain callout of its list
// in an auto-fit grid.
function theRest(v) {
  const parts = [['Docs', v.plan.docs], ['Accessibility', v.plan.accessibility], ['Security', v.plan.security],
    ['Lessons', v.plan.lessons], ['Checks changes', v.plan.checksChanges]].filter(([, list]) => list.length > 0)
  if (parts.length === 0) return null
  return fold('rest', [icon(PAGE_ICON.get('doc')), 'The rest of the plan ', h('span', { class: 'count' }, parts.map(([name]) => name.toLowerCase()).join(' · '))], false,
    h('div', { class: 'grid2' }, parts.map(([name, list]) => h('div', { class: 'callout plain' }, h('h3', null, name), mdList(list, name)))))
}

// A finding's tag, its severity a word as well as a colour: `important L1` red, `nit P5` amber, a pre-existing one
// plain; a finding whose tag isn't known (null) shows its bare ID in blue.
function findingTag(tag, id) {
  if (tag === null) return h('span', { class: 'tag blue' }, id)
  const cls = tag === 'IMPORTANT' ? 'red' : tag === 'NIT' ? 'amber' : ''
  return h('span', { class: `tag ${cls}`.trim() }, [tag.toLowerCase(), id].filter(x => x !== undefined).join(' '))
}

// Each review state's label in the history.
const REVIEW_LABEL = Object.freeze({ found: 'What the reviewers found', open: 'Still open after review', unreviewed: 'Not reviewed yet' })

// Plan history (mockup.html:1169-1180): closed, a timeline of planHistory's rounds. Each round's heading and gloss;
// What changed, each bullet as Markdown named `Changes in round <N>, bullet <i>` with a tag per finding it answers;
// then the round's review: its findings, each tag and title as text, or `Nothing.`; or `Not reviewed yet`.
function history(v) {
  const rounds = planHistory(v, reviewRounds, data.current)
  if (rounds.length === 0) return null
  const block = (label, ...kids) => h('div', { class: 'hblock' }, h('p', { class: 'lbl' }, label), kids)
  const answers = c => c.answers.length === 0 ? null : h('p', { class: 'prior' }, 'Answers ', spaced(c.answers.map(a => findingTag(a.tag, a.id))))
  return fold('history', [icon(PAGE_ICON.get('history')), 'Plan history ', h('span', { class: 'count' }, `${plural(data.current, 'round')} of review`)], false,
    h('ol', { class: 'history' }, rounds.map(r => h('li', { class: 'hround' },
      h('div', { class: 'hr' }, spaced([h('h3', null, `Round ${r.n}`),
        h('span', { class: 'count' }, r.n === 1 ? 'the planner\'s first draft' : `revised to answer round ${r.n - 1}`)])),
      r.changes.length === 0 ? null : block('What changed', h('ul', null, r.changes.map((c, i) =>
        h('li', null, spaced([markdown(h('div', { class: 'md' }), c.text, `Changes in round ${r.n}, bullet ${i + 1}`), answers(c)].filter(x => x !== null)))))),
      r.review === 'unreviewed' ? block(REVIEW_LABEL.unreviewed) : block(REVIEW_LABEL[r.review], r.findings.length === 0
        ? h('p', { class: 'gloss' }, 'Nothing.')
        : h('ul', null, r.findings.map(f => h('li', null, spaced([findingTag(f.tag, f.id), h('span', null, f.title), r.review === 'open' ? answered(f.id) : null].filter(n => n !== null))))))))))
}

// The footer (mockup.html:1181): the page is read-only, and which save of plan.md it was drawn from, saying so when it
// is a revision awaiting review.
function footer() {
  const round = revision === null ? `round ${Math.max(data.current, 1)}` : `round ${data.current}, revised, not reviewed yet`
  return h('p', { class: 'foot' }, `Read-only. Generated from .tasks/${data.slug}/plan.md when it was saved (${round}). Notes and approval happen in Claude Code.`)
}

// ---- The file panel, after main: the planned files' counts, their kinds as a bar and a chip each, and their tree.

// Each files.tsv letter's panel badge text and its class, the word a step card's file shows.
const BADGES = Object.freeze(new Map([['A', ['new', 'new']], ['M', ['edit', 'edit']], ['D', ['del', 'delete']], ['R', ['renamed', 'renamed']]]))

// The panel's file rows by step number: the rows of the files each step names.
const stepRows = new Map()

// A file row, as the mockup's (mockup.html:1191-1196): each kind's icon in its colour with its name for a screen reader,
// the name (struck through for a delete), its files.tsv line counts, the badge from files.tsv's letter with a
// rename's old path, and an `S<n>` chip per step that names the path, in that step's first kind colour. No badge for a
// path files.tsv doesn't list, or without files.tsv.
function fileRow(v, file) {
  const row = v.files?.find(f => f.path === file.path)
  const badge = row === undefined ? undefined : BADGES.get(row.letter)
  const gone = row?.letter === 'D'
  const steps = v.plan.steps.filter(s => s.files.some(f => f.path === file.path))
  const counts = lineCountNodes(v, file.path)
  const li = h('li', { class: 'file' }, spaced([
    h('span', { class: 'kinds' }, spaced(file.kinds.map(kindIcon))),
    h('span', { class: gone ? 'name gone' : 'name' }, file.name),
    counts.length === 0 ? null : h('span', { class: 'est' }, spaced(counts)),
    badge === undefined ? null : h('span', { class: `badge ${badge[1]}` }, badge[0]),
    row?.letter === 'R' ? h('span', { class: 'from' }, `from ${row.oldPath}`) : null,
    h('span', { class: 'schips' }, spaced(steps.map(s => h('a', { class: `schip ${kindClasses(stepKinds(s))[0]}`, href: `#step-${s.n}`, 'aria-label': `S${s.n}, step ${s.n}` }, `S${s.n}`)))),
  ].filter(n => n !== null)))
  for (const s of steps) stepRows.set(s.n, [...(stepRows.get(s.n) ?? []), li])
  return li
}

// The file panel, as the mockup's (mockup.html:1215-1223): the File changes heading with fileCounts' file count, its
// new, edited and deleted stats (or `no change record` without files.tsv), a bar of a segment per kind growing by its
// file count and a chip per kind, both from panelKinds, after an All chip; then the planned paths as a tree, folders
// before files, each folder a button with its merged chain's name and file count, controlling its list (ids counted,
// never made from a path); then the hint. Null for a plan that names no file.
// A folder button folds its list. A kind chip toggles its pressed state, and All clears them all; All is pressed while
// no kind is. The tree then shows the files having any pressed kind (every file with none pressed), hides each folder
// left with none, and gives each folder the count it shows; a status line reads out what is shown. The heading's count
// and the stats always count every file.
function filePanel(v) {
  const pk = panelKinds(v)
  if (pk.files.length === 0) return null
  const root = { path: '', name: '', folders: new Map(), files: new Map() }
  for (const f of pk.files) placePath(root, f.path, (_, name) => ({ path: f.path, kinds: f.kinds, name }))
  const rows = []
  const folders = []
  let dirs = 0
  const list = (folder, attrs) => h('ul', attrs,
    sortedByName(folder.folders).map(sub => {
      const { node, name } = mergeChain(sub)
      const id = `panel-dir-${++dirs}`
      const count = h('span', { class: 'dcount' })
      const button = h('button', { type: 'button', 'aria-expanded': 'true', 'aria-controls': id },
        icon('folder'), h('span', { class: 'dir' }, name), ' ', count)
      fileCount(count, filesUnder(node).length)
      const ul = list(node, { id })
      button.addEventListener('click', () => {
        const isOpen = button.getAttribute('aria-expanded') !== 'true'
        button.setAttribute('aria-expanded', String(isOpen))
        ul.hidden = !isOpen
      })
      const li = h('li', { class: 'folder' }, button, ul)
      folders.push({ li, count })
      return li
    }),
    sortedByName(folder.files).map(f => {
      const li = fileRow(v, f)
      rows.push({ li, kinds: f.kinds })
      return li
    }))
  const tree = list(root, { class: 'tree' })
  const bar = h('div', { class: 'bar', 'aria-hidden': 'true' }, pk.kinds.map(k => {
    const seg = h('span', { class: KIND_CLASS.get(k.kind) ?? 'k-other' })
    seg.style.setProperty('--n', String(k.files))
    return seg
  }))
  const status = h('p', { class: 'sr-only', role: 'status' })
  const pressed = new Set()
  const filter = () => {
    for (const r of rows) r.li.hidden = pressed.size > 0 && !r.kinds.some(k => pressed.has(k))
    for (const f of folders) {
      const n = [...f.li.querySelectorAll('li.file')].filter(li => !li.hidden).length
      f.li.hidden = n === 0
      fileCount(f.count, n)
    }
    const shown = rows.filter(r => !r.li.hidden).length
    const kinds = pk.kinds.map(k => k.kind).filter(k => pressed.has(k))
    status.textContent = kinds.length === 0
      ? `Showing all ${plural(rows.length, 'file')}`
      : `Showing ${shown} of ${plural(rows.length, 'file')}: ${kinds.join(', ')}`
  }
  const all = h('button', { type: 'button', 'aria-pressed': 'true' }, 'All')
  const kindChips = pk.kinds.map(k => {
    const chip = h('button', { type: 'button', 'aria-pressed': 'false' }, kindLabel(k.kind))
    chip.addEventListener('click', () => {
      if (pressed.has(k.kind)) pressed.delete(k.kind)
      else pressed.add(k.kind)
      chip.setAttribute('aria-pressed', String(pressed.has(k.kind)))
      all.setAttribute('aria-pressed', String(pressed.size === 0))
      filter()
    })
    return chip
  })
  all.addEventListener('click', () => {
    pressed.clear()
    for (const chip of kindChips) chip.setAttribute('aria-pressed', 'false')
    all.setAttribute('aria-pressed', 'true')
    filter()
  })
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Show files by kind' }, spaced([all, ...kindChips]))
  const counts = fileCounts(v)
  const stat = (cls, n, word) => h('span', { class: cls }, h('b', null, String(n)), ` ${word}`)
  return h('aside', { id: 'file-panel', 'aria-labelledby': 'files-title' },
    h('div', { class: 'head' }, h('h2', { id: 'files-title' }, icon(PAGE_ICON.get('file')), 'File changes'), ' ',
      h('span', { class: 'count' }, plural(counts.files, 'file'))),
    h('p', { class: 'stats' }, counts.recorded
      ? spaced([stat('st-new', counts.added, 'new'), stat('st-edit', counts.edited, 'edited'), stat('st-del', counts.deleted, 'deleted')])
      : 'no change record'),
    bar,
    chips,
    status,
    tree,
    h('p', { class: 'hint' }, '+N −M are the lines changed so far, from files.tsv; a planned delete shows the lines it will remove, and any other file shows none until it changes.'))
}

// A folder's count pill: the number, then its word for a screen reader.
function fileCount(el, n) {
  el.replaceChildren(String(n), h('span', { class: 'sr-only' }, n === 1 ? ' file' : ' files'))
}

// The step-card highlight: a step card's panel rows (stepRows) are marked lit while the pointer is over the card or
// focus is inside it. Moving focus within a card fires focusout then focusin on it, so a focusout whose relatedTarget
// is still inside the card keeps it lit. A row several steps name stays lit while any of their cards is.
function lightSteps(v) {
  const active = new Set()
  const draw = () => {
    const lit = new Set([...active].flatMap(n => stepRows.get(n) ?? []))
    for (const list of stepRows.values()) for (const li of list) li.classList.toggle('lit', lit.has(li))
  }
  for (const st of v.plan.steps) {
    const card = document.getElementById(`step-${st.n}`)
    if (card === null || !stepRows.has(st.n)) continue
    let hover = false
    let focus = false
    const set = () => {
      if (hover || focus) active.add(st.n)
      else active.delete(st.n)
      draw()
    }
    card.addEventListener('mouseenter', () => { hover = true; set() })
    card.addEventListener('mouseleave', () => { hover = false; set() })
    card.addEventListener('focusin', () => { focus = true; set() })
    card.addEventListener('focusout', e => { focus = e.relatedTarget instanceof Node && card.contains(e.relatedTarget); set() })
  }
}

// ---- The nav: a link per section and step drawn, the folds' buttons, the in-page links and the scroll spy.

// What following a link focuses: for a fold or section, its first child, the fold's own summary or the section's h2
// (a tabindex on the details itself would take its summary out of Chrome's Tab order); for anything else, such as
// the skip link's `<main tabindex="-1">`, the target itself.
const focusTarget = el => (el.localName === 'details' || el.localName === 'section' ? el.firstElementChild : el)

// Follow an element, or null for an id not on the page: drawNav sets it to mark the nav link whose target holds the
// element, and to release the followed link when no nav target holds it (the skip link's main, a missing id).
let follow = () => {}

// Open `id`'s fold and every fold around it, mark its link, then focus its target: a summary, a heading or main.
function goTo(id) {
  const el = document.getElementById(id)
  if (el !== null) for (let d = el.closest('details'); d !== null; d = d.parentElement.closest('details')) d.open = true
  follow(el)
  if (el !== null) focusTarget(el)?.focus()
}

// The nav, as the mockup's (mockup.html:1230-1238): the Why, Plan, Review and Detail groups, each a label naming its
// list of links (only those whose target is drawn, each with its icon), Steps holding a link per step (its number in
// its first kind colour, its title as text and its kinds' icons with their names); then each kind of work the files
// have, its icon in its colour and its name, before the fold buttons. A group with no link drawn is left out. The
// links run parents before children, as the spy below needs.
function drawNav(v) {
  const item = (id, iconName, text, sub) => (document.getElementById(id) === null ? null
    : h('li', null, h('a', { href: `#${id}` }, icon(PAGE_ICON.get(iconName)), text), sub))
  const stepLink = s => h('li', null, h('a', { href: `#step-${s.n}` }, spaced([
    h('span', { class: `kn ${kindClasses(stepKinds(s))[0]}` }, String(s.n)),
    h('span', { class: 'st' }, s.title),
    h('span', { class: 'kinds' }, spaced((stepKinds(s).length === 0 ? ['other'] : stepKinds(s)).map(kindIcon))),
  ])))
  const steps = v.plan.steps.length === 0 ? null : h('ul', { class: 'sub' }, v.plan.steps.map(stepLink))
  const group = (name, label, items, cls) => {
    const drawn = items.filter(i => i !== null)
    return drawn.length === 0 ? null : [h('p', { class: 'lbl', id: `nav-${name}` }, label), h('ul', { class: cls, 'aria-labelledby': `nav-${name}` }, drawn)]
  }
  const kinds = group('kinds', 'Kinds of work', panelKinds(v).kinds.map(k => h('li', null, kindLabel(k.kind))), 'lg')
  if (kinds !== null) kinds[0].classList.add('kinds-lbl')
  const nav = document.querySelector('nav')
  nav.prepend(...[
    group('why', 'Why', [item('top', 'home', 'Overview'), item('ticket', 'ticket', 'Ticket')]),
    group('plan', 'Plan', [item('plan', 'map', 'The plan'), item('design', 'layers', 'Design'), item('waves', 'branch', 'Build waves'),
      item('steps', 'list', 'Steps', steps), item('criteria', 'grid', 'Criteria → steps')]),
    group('review', 'Review', [item('decide', 'help', 'Decide'), item('risks', 'alert', 'Top risks')]),
    group('detail', 'Detail', [item('rest', 'doc', 'The rest of the plan'), item('history', 'history', 'Plan history')]),
    kinds,
  ].filter(g => g !== null).flat())
  const links = [...nav.querySelectorAll('a')]
  const targets = links.map(a => document.getElementById(a.getAttribute('href').slice(1)))
  for (const t of targets) {
    const f = focusTarget(t)
    if (f.localName !== 'summary') f.setAttribute('tabindex', '-1')
  }

  const status = document.getElementById('fold-status')
  const setAll = (isOpen, said) => {
    document.querySelectorAll('main details').forEach(d => { d.open = isOpen })
    status.textContent = said
  }
  document.getElementById('expand-all').addEventListener('click', () => setAll(true, 'Every section open'))
  document.getElementById('collapse-all').addEventListener('click', () => setAll(false, 'Every section closed'))

  // A link to `#id` opens the folds around its target and focuses its summary or heading. The sanitizer keeps an a
  // whose URL it dropped, with no href, so a null href is passed over.
  document.addEventListener('click', e => {
    const a = e.target instanceof Element ? e.target.closest('a') : null
    if (a === null) return
    const href = a.getAttribute('href')
    if (href !== null && href[0] === '#') goTo(href.slice(1))
  })
  window.addEventListener('hashchange', () => goTo(location.hash.slice(1)))

  // The current link. A followed link (`at`) is set only by a follow, and is released only by a follow that no nav
  // target holds or by the reader's own scrolling: a wheel, a touchmove, an arrow key, Page Up, Page Down, Home or
  // End, or Space outside a button or summary (keys in a form control or editable text act on it, so they are left
  // out). Otherwise the current link is the Scrolled rule's: the first one at the top of the page, the last one at its
  // end, and in between the last whose target starts at or above a line a tenth of the way down the window. Scroll,
  // resize and fold toggles only redraw the marker from that state, so the order they arrive in cannot change it.
  let at = -1
  const scrolled = () => {
    if (window.scrollY <= 0) return 0
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) return targets.length - 1
    let i = 0
    targets.forEach((t, j) => { if (t.getBoundingClientRect().top <= window.innerHeight / 10) i = j })
    return i
  }
  const mark = () => {
    const current = at >= 0 ? at : scrolled()
    links.forEach((a, i) => {
      if (i === current) a.setAttribute('aria-current', 'true')
      else a.removeAttribute('aria-current')
    })
  }
  // The nav lists a parent (#plan) before the targets inside it, so the last target holding `el` is the innermost.
  follow = el => {
    at = -1
    if (el !== null) targets.forEach((t, i) => { if (t.contains(el)) at = i })
    mark()
  }
  const release = () => {
    if (at < 0) return
    at = -1
    mark()
  }
  const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'])
  document.addEventListener('keydown', e => {
    const t = e.target instanceof Element ? e.target : null
    if (t !== null && (t.isContentEditable || t.closest('input, textarea, select') !== null)) return
    if (scrollKeys.has(e.key) || (e.key === ' ' && (t === null || t.closest('button, summary') === null))) release()
  }, true)
  window.addEventListener('wheel', release, { passive: true })
  window.addEventListener('touchmove', release, { passive: true })
  window.addEventListener('scroll', mark, { passive: true })
  window.addEventListener('resize', mark)
  document.addEventListener('toggle', mark, true)
  mark()
}

const pageTitle = view.plan.title === '' ? `Plan: ${data.slug}` : view.plan.title
document.getElementById('title').textContent = pageTitle
document.title = pageTitle
drawHeader(view)
document.getElementById('main').append(...[ticketCard(view), thePlan(view), criteria(view), decide(view), risks(view),
  theRest(view), history(view), footer()].filter(x => x !== null))
const panel = filePanel(view)
if (panel !== null) {
  document.getElementById('main').after(panel)
  lightSteps(view)
}
drawNav(view)
if (location.hash.length > 1) goTo(location.hash.slice(1))
