// plan.html's page code. bin/quorum-render-plan inlines it after hooks/dashboard/model/plan-md.js in one module script
// element, so plan-md.js's functions are in scope here. It reads the task's files from the plan-data JSON block and
// builds the Plan view as the dashboard does (hooks/dashboard/read/snapshot.ts), a missing file read as '' before any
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
  reviewed: reviewedPlan(data.plan ?? '', data.copy, data.prev, data.current),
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
// block and table made a region named after `label` (the field's name, such as `Why, step 2`). `el` is marked
// data-md, a Markdown block, and each link that is the only text of its paragraph or list item data-alone: below
// 60rem a link in a line with other text keeps its line height, and every other link is a 44px target (rd.md
// requirement 10), which CSS alone can't tell apart.
function markdown(el, text, label) {
  const frag = DOMPurify.sanitize(marked.parse(text), CONFIG)
  frag.querySelectorAll('a').forEach(a => a.setAttribute('rel', 'noopener noreferrer'))
  regions(frag, 'pre', `${label}, code block`)
  regions(frag, 'table', `${label}, table`)
  el.replaceChildren(frag)
  el.setAttribute('data-md', '')
  el.querySelectorAll('a').forEach(a => {
    const line = a.closest('p, li')
    if (line === null || !el.contains(line) || line.textContent.trim() === a.textContent.trim()) a.setAttribute('data-alone', '')
  })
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

// Each kind's colour slot in this plan, from kindSlots, to its class k-s<n>; a kind without one (other, a kindless
// step, file or node) is k-other. The class comes from the slot's number alone, never from the plan's text.
const SLOT = new Map(kindSlots(view.plan))
const kindClass = kind => (SLOT.has(kind) ? `k-s${SLOT.get(kind)}` : 'k-other')
// Each kind's icon; `unknown` is the icon of every kind without an entry of its own.
const KIND_ICON = Object.freeze(new Map([
  ['frontend', 'monitor'], ['backend', 'server'], ['data', 'database'], ['ci', 'zap'], ['docs', 'book'],
  ['tests', 'flask-conical'], ['changelog', 'history'], ['skills', 'workflow'], ['scripts', 'code'], ['build', 'package'],
  ['infra', 'cloud'], ['agents', 'bot'], ['hooks', 'anchor'], ['other', 'shapes'], ['unknown', 'sparkle'],
]))
const kindIconName = kind => KIND_ICON.get(kind) ?? KIND_ICON.get('unknown')
// A colour class's slot as its custom properties name it: `7` for k-s7, `other` for k-other.
const slotName = cls => (cls === 'k-other' ? 'other' : cls.slice(3))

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
const kindClasses = kinds => [...new Set(kinds.length === 0 ? ['k-other'] : kinds.map(kindClass))]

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
// class is a k-s<n> from kindClass, n from 1 to 10, or k-other, so the property slotName names is one the page defines.
const kindGradient = (classes, deg) =>
  `linear-gradient(${deg}deg, ${kindStops(classes).map(t => `var(--fg-kind-${slotName(t.cls)}) ${t.offset}%`).join(', ')})`

// A kind of work as its icon and its name as text, in the kind's colour class.
function kindLabel(kind) {
  return h('span', { class: `kind ${kindClass(kind)}` }, icon(kindIconName(kind)), kind)
}

// A kind of work as its icon in the kind's colour, its name for a screen reader alone.
function kindIcon(kind) {
  return h('span', { class: `kind ${kindClass(kind)}` }, icon(kindIconName(kind)), h('span', { class: 'sr-only' }, kind))
}

// ---- The header: the eyebrow, the title and the pills.

// The revision awaiting review (pendingRevision), whether it answers a finding ID, and after a finding of the reviewed
// round that it answers, a muted `answered in round <n>`, so the step cards and the history agree with the revised text.
const revision = pendingRevision(view, data.current)
const answers = id => revision !== null && id !== undefined && revision.answers.includes(id)
const answered = id => answers(id) ? h('span', { class: 'answered' }, `answered in round ${revision.round}`) : null

// The eyebrow before the h1; while a revision awaits review, a line saying the page shows it; then pageHeader's pills:
// Risk, Scope and Review (`Review round <n>: …, <a> answered in round <m>` while a revision awaits review), then a link to
// the matrix with a ticket and to Ready to approve with a question or a checks change (naming only the ones there
// are), each in the warn style when it needs the reader.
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
  // A round with no vote yet has no count: the pill says so.
  const gap = reviewGap(v, data.current)
  const found = h('b', null, gap !== '' ? gap : `${head.important} important · ${plural(head.nits, 'nit')}`)
  const met = v.findings.filter(f => (f.tag === 'IMPORTANT' || f.tag === 'NIT') && answers(f.id)).length
  pills.push(revision === null && (gap === '' || data.current < 1) ? pill('eye', 'Review', found)
    : h('li', null, spaced([icon(PAGE_ICON.get('eye')), `Review round ${data.current}:`, found]), met > 0 && revision !== null ? `, ${met} answered in round ${revision.round}` : null))
  const c = head.criteria
  if (c !== null) pills.push(link(c.leftOut > 0, '#criteria', 'check', `${c.mapped} of ${c.total}`, `criteria mapped, ${c.leftOut} left out`))
  if (head.questions > 0 || head.checks > 0) {
    const asks = [head.questions > 0 ? plural(head.questions, 'open question') : null, head.checks > 0 ? plural(head.checks, 'checks change') : null]
    pills.push(link(true, '#ready', 'help', asks.filter(a => a !== null).join(' · '), '→ Decide'))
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
  'offset', 'x1', 'y1', 'x2', 'y2', 'rx', 'viewBox', 'refX', 'refY', 'markerWidth', 'markerHeight', 'orient', 'marker-end']))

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
// drawn wide), 8 for the charts' 13 px monospace text and 7 for an arrow label's 11 px; a How it works box's name
// wraps at nameMax. Build waves sizes each gap from its `track`s and `arrow`. An arrow runs `stub` px straight out of
// its box, which fills its column, and into its target; a gap an arrow curves through on a detour or back edge is at
// least `detour` wide, and that arrow's channel runs half a row gap plus `channel` past the boxes it passes. A label
// pill is `pillH` tall, its text cut at `pillMax` code points and padded `pillPad` each side; it has `pillRoom` each
// side in its gap and stays `pillClear` from any box and any other pill, and from any other arrow where it can. How it
// works sets its columns `flowGap` apart, stacks a column's boxes `rowGap` apart, and pads each lane `lanePad` above
// and below its boxes.
const CH = Object.freeze({ pad: 12, line: 18, boxMin: 52, port: 20, track: 12, arrow: 8, gapMin: 24, stripe: 6, laneStripe: 4,
  labelCp: 7, nameMax: 12, stub: 14, detour: 74, channel: 6, pillH: 20, pillPad: 7, pillMax: 24, pillRoom: 8, pillClear: 4,
  flowGap: 70, rowGap: 22, lanePad: 22 })
const textWidth = (t, cp = 8) => [...t].reduce((w, c) => w + (c.codePointAt(0) >= 0x1100 ? 2 * cp : cp), 0)

// A value rounded to the nearest half, so a chart's coordinates print the same in every render.
const half = v => Math.round(2 * v) / 2

// Text broken at its spaces into lines of at most `max` code points; a word longer than `max` gets a line of its own.
const wrap = (text, max) => text.split(/\s+/).filter(w => w !== '').reduce((lines, w) => {
  const last = lines[lines.length - 1]
  if (last !== undefined && [...last].length + 1 + [...w].length <= max) lines[lines.length - 1] = `${last} ${w}`
  else lines.push(w)
  return lines
}, [])

// The room a cell's number takes before its name: its width and 10 px, or none.
const numW = c => (c.num === undefined ? 0 : textWidth(c.num) + 10)

// Each cell's box size: as wide as its widest line (the first with its number) plus its insets, and as tall as its
// lines, CH.boxMin, and CH.port between each two of its `outs[i]` outgoing and of its `ins[i]` incoming arrows.
function boxSizes(cells, outs, ins) {
  return cells.map((c, i) => ({
    w: Math.max(...c.lines.map((t, k) => textWidth(t) + (k === 0 ? numW(c) : 0))) + CH.pad + CH.stripe + CH.pad,
    h: Math.max(CH.boxMin, c.lines.length * CH.line + 16, CH.port * (outs[i] + 1), CH.port * (ins[i] + 1)),
  }))
}

// A cell's node in the svg `id`, in its box `b` ({ x, y, w, h }): the box edged, and striped down its left side, in
// its first kind's colour (`paint`, from kindClasses); with two or more kinds, in a vertical gradient of them, pushed
// to `gradients` under a counted id that the g's --paint names. The first `names` lines (1 when left out) are its name,
// as one text with a tspan per line, and `num`, when given, a tspan.n before its one line; the rest are its marks.
function nodePart(id, c, b, paint, gradients) {
  const inset = CH.pad + CH.stripe
  const top = b.y + Math.round((b.h - c.lines.length * CH.line) / 2) + 13
  const g = s('g', { class: ['node', paint[0], c.cls ?? ''].filter(t => t !== '').join(' ') },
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
  if (paint.length > 1) {
    const gid = `${id}-grad-${gradients.length + 1}`
    gradients.push(s('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 },
      kindStops(paint).map(t => s('stop', { class: t.cls, offset: `${t.offset}%` }))))
    g.style.setProperty('--paint', `url(#${gid})`)
  }
  return g
}

// Each edge's route ({ from, to, label }, box indexes), from the boxes' y alone ({ y, h, col, lane }): its ports, y1
// down its source's right side and y2 down its target's left side, each side's arrows at y + round(h·(i+1)/(n+1)) in
// the order of their other end's centre, ties in edge order; its kind, `back` when its target's column is at or
// before its source's (`self` too when they are one box), `detour` when a box in a column strictly between, in any
// lane, overlaps the band from y1 to y2 with CH.channel px of room, else `direct`; for a detour or a back edge its
// channel's y, half `rowGap` plus CH.channel past the boxes it passes (a detour's above the boxes in between when its
// middle is above theirs, else below; a back edge's below every box in the columns from its target's to its
// source's); whether it crosses lanes; and its label, cut to its pill's text, and that pill's width.
function arrowRoutes(boxes, edges, rowGap) {
  const centre = b => boxes[b].y + boxes[b].h / 2
  const ports = (side, other) => boxes.map((_, b) => edges.map((_e, i) => i).filter(i => edges[i][side] === b)
    .sort((p, q) => centre(edges[p][other]) - centre(edges[q][other])))
  const outs = ports('from', 'to')
  const ins = ports('to', 'from')
  const portY = (list, b, i) => boxes[b].y + Math.round(boxes[b].h * (list[b].indexOf(i) + 1) / (list[b].length + 1))
  const off = rowGap / 2 + CH.channel
  const bottom = list => Math.max(...list.map(x => x.y + x.h))
  return edges.map((e, i) => {
    const a = boxes[e.from]
    const b = boxes[e.to]
    const y1 = portY(outs, e.from, i)
    const y2 = portY(ins, e.to, i)
    let kind = 'direct'
    let ch = null
    if (b.col <= a.col) {
      kind = 'back'
      ch = bottom(boxes.filter(x => x.col >= b.col && x.col <= a.col)) + off
    } else {
      const between = boxes.filter(x => x.col > a.col && x.col < b.col)
      if (between.some(x => x.y - CH.channel < Math.max(y1, y2) && x.y + x.h + CH.channel > Math.min(y1, y2))) {
        kind = 'detour'
        const top = Math.min(...between.map(x => x.y))
        ch = (y1 + y2) / 2 < (top + bottom(between)) / 2 ? top - off : bottom(between) + off
      }
    }
    const label = e.label ?? ''
    const text = label === '' ? '' : cutAt(label, CH.pillMax)
    return { from: e.from, to: e.to, c1: a.col, c2: b.col, y1, y2, kind, self: e.from === e.to, ch, cross: a.lane !== b.lane,
      label, text, pillW: textWidth(text, CH.labelCp) + 2 * CH.pillPad }
  })
}

// The least width each gap needs for `routes` in a chart of `cols` columns, gap g lying before column g and gap
// `cols` after the last: CH.detour in the gap after a detour's or back edge's source and in the gap before its target,
// for its curves; a labelled direct arrow into the next column, its pill's width and CH.pillRoom each side.
function arrowGaps(routes, cols) {
  const need = Array.from({ length: cols + 1 }, () => 0)
  for (const r of routes) {
    if (r.kind !== 'direct') {
      need[r.c1 + 1] = Math.max(need[r.c1 + 1], CH.detour)
      need[r.c2] = Math.max(need[r.c2], CH.detour)
    } else if (r.text !== '' && r.c2 === r.c1 + 1) need[r.c2] = Math.max(need[r.c2], r.pillW + 2 * CH.pillRoom)
  }
  return need
}

// A point of the cubic from p0 to p3 with control points p1 and p2, at t.
const cubicAt = (t, p0, p1, p2, p3) => [0, 1].map(k => (1 - t) ** 3 * p0[k] + 3 * (1 - t) ** 2 * t * p1[k] + 3 * (1 - t) * t ** 2 * p2[k] + t ** 3 * p3[k])

// The arrows of the svg `id` for `routes` (arrowRoutes) over the boxes `at` ({ x, y, w, h }), columns `colX` and
// `colW`, lane names `laneW` wide, in a view box `width` by `height`. Each arrow leaves its source's right edge x1
// (its column's right edge sx, since every box fills its column) with a CH.stub straight run, and ends CH.stub
// straight into its target's left edge x2. A direct arrow is one cubic between, both control points at the middle mx
// of sx and x2: M x1 y1 H x1+14 C mx y1, mx y2, x2-14 y2 H x2. A detour curves from its stub into its channel within
// the gap after sx, runs along it and curves out within the gap before x2; a back or self edge curves down from its
// stub into its channel in the gap after sx, runs left, and curves up in the gap before x2. Each ends in its colour's
// marker (`<id>-arrow-1`, and `-2` across lanes), tip on x2. Each label is a pill: its whole label as its title, its
// cut text centred on its arrow (at the first clear point of its curve's
// t = .5, .4, .6, .3, .7, .2, .8, or of its channel's run from the middle out by 24 px), clear when it is CH.pillClear
// from every box and placed pill, inside the view box and right of the lane names. It takes the first clear point
// that is also CH.pillClear from every other arrow's path (but where that path runs along its own, as on a shared
// channel), else the first clear point, drawn over the arrow it crosses. A pill with no clear point returns
// `widen`, the gap or column (`{ gap, by }` or `{ col, by }`) whose growth lengthens the run it sits on, and nothing
// else; `force` places every pill at its first point instead. Returns { markers, edges, pills, widen, cross }.
function arrowParts({ id, routes, at, colX, colW, laneW, width, height, force }) {
  const cross = routes.some(r => r.cross)
  const markers = [1, ...(cross ? [2] : [])].map(n => s('marker', { id: `${id}-arrow-${n}`, class: n === 2 ? 'head cross' : 'head',
    viewBox: '0 0 10 10', refX: 10, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, s('path', { d: 'M0 1 L10 5 L0 9 z' })))
  const placed = []
  const pills = []
  const meets = (a, b, room) => a.x - room < b.x + b.w && b.x < a.x + a.w + room && a.y - room < b.y + b.h && b.y < a.y + a.h + room
  const clear = rc => rc.x >= laneW && rc.y >= 0 && rc.x + rc.w <= width && rc.y + rc.h <= height &&
    !at.some(b => meets(rc, b, CH.pillClear)) && !placed.some(b => meets(rc, b, CH.pillClear))
  const edges = []
  const paths = routes.map(r => {
    const x1 = at[r.from].x + at[r.from].w
    const sx = colX[r.c1] + colW[r.c1]
    const x2 = at[r.to].x
    const { y1, y2, ch } = r
    if (r.kind === 'direct') {
      const mx = half((sx + x2) / 2)
      const curve = [[x1 + CH.stub, y1], [mx, y1], [mx, y2], [x2 - CH.stub, y2]]
      return { segs: [[[x1, y1], curve[0]], curve, [curve[3], [x2, y2]]],
        points: [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8].map(t => cubicAt(t, ...curve).map(half)) }
    }
    const [b, c] = r.kind === 'detour' ? [44, CH.detour] : [60, CH.stub]
    const lo = Math.min(sx + c, x2 - c)
    const hi = Math.max(sx + c, x2 - c)
    const mid = half((sx + x2) / 2)
    const points = [[mid, ch]]
    for (let k = 24; mid - k >= lo || mid + k <= hi; k += 24) points.push(...[[mid - k, ch], [mid + k, ch]].filter(p => p[0] >= lo && p[0] <= hi))
    return { segs: [[[x1, y1], [x1 + CH.stub, y1]], [[x1 + CH.stub, y1], [sx + b, y1], [sx + b, ch], [sx + c, ch]], [[sx + c, ch], [x2 - c, ch]],
      [[x2 - c, ch], [x2 - b, ch], [x2 - b, y2], [x2 - CH.stub, y2]], [[x2 - CH.stub, y2], [x2, y2]]], points }
  })
  // Whether the rect rc, grown by CH.pillClear, meets arrow j's path anywhere off arrow i's own: each H run as a line
  // (less the part of it that arrow i's own runs at its y cover, as on a shared channel), each cubic at 200 points.
  const onPath = (rc, j, i) => paths[j].segs.some(g => {
    const room = CH.pillClear
    if (g.length === 4) {
      return Array.from({ length: 201 }, (_, k) => cubicAt(k / 200, ...g))
        .some(([x, y]) => x > rc.x - room && x < rc.x + rc.w + room && y > rc.y - room && y < rc.y + rc.h + room)
    }
    const y = g[0][1]
    if (y <= rc.y - room || y >= rc.y + rc.h + room) return false
    let parts = [[Math.max(Math.min(g[0][0], g[1][0]), rc.x - room), Math.min(Math.max(g[0][0], g[1][0]), rc.x + rc.w + room)]]
    for (const o of paths[i].segs.filter(o => o.length === 2 && o[0][1] === y)) {
      const [a, b] = [Math.min(o[0][0], o[1][0]), Math.max(o[0][0], o[1][0])]
      parts = parts.flatMap(([p, q]) => [[p, Math.min(q, a)], [Math.max(p, b), q]])
    }
    return parts.some(([p, q]) => q > p)
  })
  for (const [i, r] of routes.entries()) {
    const d = paths[i].segs.map((g, k) => (k === 0 ? `M ${g[0][0]} ${g[0][1]} ` : '') +
      (g.length === 2 ? `H ${g[1][0]}` : `C ${g[1][0]} ${g[1][1]}, ${g[2][0]} ${g[2][1]}, ${g[3][0]} ${g[3][1]}`)).join(' ')
    edges.push(s('g', { class: `edge${r.cross ? ' cross' : ''}${r.text === '' ? '' : ' labelled'}` },
      s('path', { d, 'marker-end': `url(#${id}-arrow-${r.cross ? 2 : 1})` })))
    if (r.text === '') continue
    const rect = ([cx, cy]) => ({ x: cx - r.pillW / 2, y: cy - CH.pillH / 2, w: r.pillW, h: CH.pillH, cx, cy })
    const free = rc => clear(rc) && !paths.some((_, j) => j !== i && onPath(rc, j, i))
    const spots = paths[i].points.map(rect)
    const spot = spots.find(free) ?? spots.find(clear) ?? (force ? spots[0] : undefined)
    if (spot === undefined) {
      const by = r.pillW + 2 * CH.pillRoom
      const widen = r.kind !== 'back' ? { gap: r.c1 + 1, by } : r.self ? { col: r.c1, by } : { gap: r.c1, by }
      return { markers, edges, pills, widen, cross }
    }
    placed.push(spot)
    pills.push(s('g', { class: `label-pill${r.cross ? ' cross' : ''}` }, spaced([s('title', null, r.label),
      s('rect', { x: spot.x, y: spot.y, width: spot.w, height: spot.h, rx: CH.pillH / 2 }),
      s('text', { x: spot.cx, y: spot.cy + 4 }, r.text)])))
  }
  return { markers, edges, pills, widen: null, cross }
}

// A chart's layout with its arrows routed (arrowRoutes, arrowGaps, arrowParts) for `edges` ({ from, to, label }, box
// indexes) in the svg `id`, its channels `rowGap` past the boxes. `place({ minGap, addGap, addCol })` lays the chart
// out with gap g at least minGap[g] wide and then addGap[g] wider, and column k addCol[k] wider than its own width; it
// returns { at, colX, colW, laneW, width, height, … }, `at` the boxes as { x, y, w, h, col, lane }, their y the same
// whatever it is given. Each round lays the chart out and draws its arrows; while a pill finds no clear spot, the gap
// or column that lengthens its run grows by its width and CH.pillRoom each side, up to 3 rounds an edge and 3 more,
// the last placing every pill where it first would go. Returns the layout with `parts` (arrowParts) and `cross`.
function routedLayout({ id, edges, rowGap, place }) {
  const first = place({ minGap: [], addGap: [], addCol: [] })
  const cols = first.colX.length
  const routes = arrowRoutes(first.at, edges, rowGap)
  const minGap = arrowGaps(routes, cols)
  const addGap = Array.from({ length: cols + 1 }, () => 0)
  const addCol = Array.from({ length: cols }, () => 0)
  const rounds = 3 * edges.length + 3
  for (let round = 1; ; round++) {
    const lay = place({ minGap, addGap, addCol })
    const parts = arrowParts({ id, routes, at: lay.at, colX: lay.colX, colW: lay.colW, laneW: lay.laneW, width: lay.width, height: lay.height, force: round === rounds })
    if (parts.widen === null) return { ...lay, parts, cross: parts.cross }
    if (parts.widen.gap !== undefined) addGap[parts.widen.gap] += parts.widen.by
    else addCol[parts.widen.col] += parts.widen.by
  }
}

// The Build waves grid in the svg `id`: `cells` ({ col, row, lines, kinds, cls, names, num }, one per column and row;
// see nodePart for the lines) as boxes and `edges` ({ from, to, label }, cell indexes) as arrows. Every box fills its
// column, as the mockup's wave boxes do, so each arrow leaves its column's edge; a box's text stays left-aligned and
// its height is its own. The grid's gaps between columns and rows are sized from the tracks the arrows once took, so
// each step keeps its place in its wave's band, and a gap is widened only where routedLayout needs room for a detour:
// arrows are routedLayout's neutral S-curves, ports and detours, not the source's kind colour. The grid starts `top`
// px down, leaving room above it, and column k is at least `colMin[k]` wide. `sized` ({ from, to }, cell indexes;
// `edges` when left out) are the arrows the boxes' ports and the gaps are sized for, so leaving an arrow out of
// `edges` moves no box. Returns the chart's width, height and parts (the markers and gradients, arrows, then nodes, so
// a box's edge covers an arrow's round cap), with the column and row positions.
function gridChart({ id, cells, edges, sized = edges, top = 0, colMin = [] }) {
  const cols = Math.max(0, ...cells.map(c => c.col + 1))
  const rows = Math.max(0, ...cells.map(c => c.row + 1))
  const count = side => cells.map((_, c) => sized.filter(e => e[side] === c).length)
  const boxes = boxSizes(cells, count('from'), count('to'))
  const colW = Array.from({ length: cols }, (_, k) => Math.max(colMin[k] ?? 0, ...cells.flatMap((c, i) => (c.col === k ? [boxes[i].w] : []))))
  const rowH = Array.from({ length: rows }, (_, k) => Math.max(0, ...cells.flatMap((c, i) => (c.row === k ? [boxes[i].h] : []))))

  // Gap g lies before column g (gap `cols` after the last); row gap r lies above row r. Each is sized by the number
  // of tracks an arrow took through it, and a gap before a column an arrow enters by the room its head took.
  const gapTracks = Array.from({ length: cols + 1 }, () => 0)
  const rowTracks = Array.from({ length: rows }, () => 0)
  const entered = Array.from({ length: cols + 1 }, () => false)
  for (const e of sized) {
    const a = cells[e.from]
    const b = cells[e.to]
    entered[b.col] = true
    gapTracks[a.col + 1]++
    if (b.col !== a.col + 1) { rowTracks[b.row]++; gapTracks[b.col]++ }
  }
  const gapW = gapTracks.map((t, g) => Math.max(CH.gapMin, CH.track * (t + 1) + (entered[g] ? CH.arrow + 8 : 0)))
  const rowGapH = rowTracks.map(t => Math.max(CH.gapMin, CH.track * (t + 1)))
  const rowY = []
  let y = top
  for (let r = 0; r < rows; r++) {
    y += rowGapH[r]
    rowY.push(y)
    y += rowH[r]
  }
  const height = y + CH.gapMin

  const place = ({ minGap, addGap, addCol }) => {
    const colX = []
    const cw = colW.map((w, k) => w + (addCol[k] ?? 0))
    let x = 0
    for (let g = 0; g <= cols; g++) {
      x += Math.max(gapW[g], minGap[g] ?? 0) + (addGap[g] ?? 0)
      if (g < cols) { colX.push(x); x += cw[g] }
    }
    const at = cells.map((c, i) => ({ x: colX[c.col], y: rowY[c.row], w: cw[c.col], h: boxes[i].h, col: c.col }))
    return { at, colX, colW: cw, laneW: 0, width: x, height }
  }
  const lay = routedLayout({ id, edges, rowGap: CH.gapMin, place })
  const gradients = []
  const nodeParts = cells.map((c, i) => nodePart(id, c, lay.at[i], kindClasses(c.kinds), gradients))
  const defs = s('defs', null, lay.parts.markers, gradients)
  return { width: lay.width, height, parts: [defs, ...lay.parts.edges, ...lay.parts.pills, ...nodeParts], colX: lay.colX, colW: lay.colW, rowY, rowH }
}

// The How it works chart in the svg `id`: `cells` ({ col, lane, lines, names, kinds, cls }; see nodePart for the
// lines) as boxes in `lanes` ({ name, cls }, by lane index), and `edges` ({ from, to, label }, cell indexes) as
// routedLayout's arrows. Lanes stack from CH.pad, each a band named on its left with a stripe in its kind's colour. In
// a lane, the boxes of one column stack in cell order CH.rowGap apart, and a column whose stack is shorter than the
// lane's tallest is centred in it; the lane is its tallest stack with CH.lanePad above and below. Every box is as wide
// as its column, the widest box in it, so each arrow leaves its column's edge. Columns sit CH.flowGap apart, with
// CH.gapMin before the first and after the last, each gap and column widened where routedLayout needs room. Returns
// the chart's width, height and parts (the markers and gradients, lanes, arrows, pills, then nodes, so a box's edge
// covers an arrow's round cap), and whether an arrow crosses lanes.
function laneChart({ id, cells, edges, lanes }) {
  const cols = Math.max(0, ...cells.map(c => c.col + 1))
  const count = side => cells.map((_, c) => edges.filter(e => e[side] === c).length)
  const boxes = boxSizes(cells, count('from'), count('to'))
  const colW = Array.from({ length: cols }, (_, k) => Math.max(0, ...cells.flatMap((c, i) => (c.col === k ? [boxes[i].w] : []))))
  const stack = (l, k) => cells.flatMap((c, i) => (c.lane === l && c.col === k ? [i] : []))
  const stackH = list => list.reduce((t, i) => t + boxes[i].h, 0) + CH.rowGap * Math.max(0, list.length - 1)
  const ys = []
  const bands = []
  let y = CH.pad
  lanes.forEach((_, l) => {
    const inner = Math.max(0, ...Array.from({ length: cols }, (_c, k) => stackH(stack(l, k))))
    for (let k = 0; k < cols; k++) {
      let top = y + CH.lanePad + Math.round((inner - stackH(stack(l, k))) / 2)
      for (const i of stack(l, k)) {
        ys[i] = top
        top += boxes[i].h + CH.rowGap
      }
    }
    bands.push({ top: y, bottom: y + inner + 2 * CH.lanePad })
    y += inner + 2 * CH.lanePad
  })
  const height = y + CH.pad
  const laneW = Math.max(...lanes.map(l => textWidth(l.name))) + 2 * CH.pad + CH.laneStripe

  const place = ({ minGap, addGap, addCol }) => {
    const colX = []
    const cw = colW.map((w, k) => w + (addCol[k] ?? 0))
    let x = laneW
    for (let g = 0; g <= cols; g++) {
      x += Math.max(g === 0 || g === cols ? CH.gapMin : CH.flowGap, minGap[g] ?? 0) + (addGap[g] ?? 0)
      if (g < cols) { colX.push(x); x += cw[g] }
    }
    const at = cells.map((c, i) => ({ x: colX[c.col], y: ys[i], w: cw[c.col], h: boxes[i].h, col: c.col, lane: c.lane }))
    return { at, colX, colW: cw, laneW, width: x, height }
  }
  const lay = routedLayout({ id, edges, rowGap: CH.rowGap, place })
  const width = lay.width

  const laneParts = lanes.map((ln, k) => {
    const { top, bottom } = bands[k]
    return s('g', { class: `lane ${ln.cls}${k % 2 === 1 ? ' alt' : ''}` },
      s('rect', { class: 'band', x: 0, y: top, width, height: bottom - top }),
      s('rect', { class: 'stripe', x: 0, y: top, width: CH.laneStripe, height: bottom - top }),
      s('text', { class: 'lane-name', x: CH.pad + CH.laneStripe, y: Math.round((top + bottom) / 2) + 5 }, ln.name))
  })
  const gradients = []
  const nodeParts = cells.map((c, i) => nodePart(id, c, lay.at[i], kindClasses(c.kinds), gradients))
  return { width, height, parts: [s('defs', null, lay.parts.markers, gradients), ...laneParts, ...lay.parts.edges, ...lay.parts.pills, ...nodeParts], cross: lay.cross }
}

// A chart's svg, `width` wide, in its named region: the svg scales down to fit its column, but no further than half
// its width, past which the region scrolls.
function chartRegion(label, svg, width) {
  svg.style.setProperty('min-width', `${Math.round(0.5 * width)}px`)
  return h('div', { class: 'scroll', role: 'region', tabindex: '0', 'aria-label': label }, svg)
}

// A name with its first code point upper-cased, as a lane's.
const capitalised = t => { const [c = '', ...rest] = [...t]; return c.toUpperCase() + rest.join('') }

// The How it works chart in its card: flowGraph's lanes as bands named by kind (a kindless node in Other), each part
// in its dependency layer's column, except that a part no forward edge points at sits one column before the earliest
// part it feeds by one (never before column 0), laid out by laneChart, an existing part's box dashed, and its drawn
// edges as arrows, in flowGraph's order; then a legend of each lane's kind, the dashes and, when an arrow crosses
// lanes, the lighter arrow. Null for a plan with no Flow.
function flowChart(v) {
  const g = flowGraph(v.plan.flow)
  if (g.nodes.length === 0) return null
  const fwd = g.edges.filter(e => !e.back)
  const layer = new Map(g.nodes.map(n => [n.name, n.column]))
  const column = n => {
    const feeds = fwd.filter(e => e.from === n.name).map(e => layer.get(e.to))
    return feeds.length === 0 || fwd.some(e => e.to === n.name) ? n.column : Math.max(0, Math.min(...feeds) - 1)
  }
  const index = new Map(g.nodes.map((n, i) => [n.name, i]))
  const lanes = g.lanes.map(k => ({ name: k === '' ? 'Other' : capitalised(k), kind: k === '' ? 'other' : k, cls: kindClasses(k === '' ? [] : [k])[0] }))
  const chart = laneChart({
    id: 'flow-chart',
    cells: g.nodes.map(n => {
      const name = wrap(n.name, CH.nameMax)
      return {
        col: column(n),
        lines: n.new === null ? name : [...name, `${n.new ? 'new' : 'existing'}${n.step === null ? '' : ` · step ${n.step}`}`],
        names: name.length,
        kinds: n.kind === '' ? [] : [n.kind],
        cls: n.new === false ? 'existing' : '',
        lane: n.lane,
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
      lanes.map(l => h('li', { class: `kind ${l.cls}` }, icon(kindIconName(l.kind)), l.name)),
      h('li', null, 'dashed = existing code'),
      chart.cross ? h('li', null, 'lighter arrow = crosses lanes') : null))
}

// The room above the waves chart's grid for each band's `Wave n`.
const WAVE_HEAD = 28

// The Build waves chart in its card, from one waveSummary result `ws`: a column per wave behind a band named `Wave n`
// (with ` · k in parallel`, and dashed, when it holds more than one step), a box per step with its number, its title
// cut to 22 and a line of its kinds and file count, edged in its kinds' colours, and an unlabelled arrow per
// dependency, in waveSummary's order, less each one another of the step's dependencies implies (mockup.html:1091: d
// is left out when another dependency of the step has d among its ancestors); then a legend of each kind and the
// dashed band. A kindless step is `other`. The step cards keep every dependency (the waves list names only each
// wave's steps), and the grid stays sized for every one, so each box keeps the place and size it had with an arrow
// per dependency.
function wavesChart(v, ws) {
  const byN = new Map(v.plan.steps.map(st => [st.n, st]))
  const ancestors = new Map()
  for (const st of v.plan.steps) ancestors.set(st.n, new Set(ws.edges.filter(e => e.to === st.n).flatMap(e => [e.from, ...ancestors.get(e.from)])))
  const drawn = ws.edges.filter(e => !ws.edges.some(o => o.to === e.to && o.from !== e.from && ancestors.get(o.from).has(e.from)))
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
    edges: drawn.map(e => ({ from: index.get(e.from), to: index.get(e.to), label: '' })),
    sized: ws.edges.map(e => ({ from: index.get(e.from), to: index.get(e.to) })),
    top: WAVE_HEAD,
    colMin: ws.waves.map((wave, k) => textWidth(`Wave ${k + 1}${par(wave)}`, CH.labelCp)),
  })
  const bands = ws.waves.map((wave, k) => s('g', { class: wave.length > 1 ? 'band parallel' : 'band' },
    s('rect', { x: chart.colX[k] - 8, y: 4, width: chart.colW[k] + 16, height: chart.height - 8, rx: 12 }),
    s('text', { class: 'band-name', x: chart.colX[k], y: WAVE_HEAD - 8 }, `Wave ${k + 1}`, wave.length > 1 ? s('tspan', { class: 'par' }, par(wave)) : null)))
  const desc = `${drawn.length > 0 ? `${plural(drawn.length, 'arrow')}; ` : ''}every wave is listed below`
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
      kinds.map(k => h('li', { class: `kind ${kindClass(k)}` }, icon(kindIconName(k)), k)),
      h('li', { class: 'par' }, 'dashed band = steps that can build in parallel')))
}

// ---- The plan: the approach, Design, the build waves and a card per step.

// The contract's sides with a colour of their own, by the side lower-cased, to the label's class; any other side is
// side-other, so no class comes from the plan's text.
const SIDE_CLASS = Object.freeze(new Map([['frontend', 'side-frontend'], ['backend', 'side-backend'], ['shared', 'side-shared']]))

// The Contract card, under its p.subh label: the endpoint row, its method in a chip, then one list of the items in the
// plan's order, each its label in its side's colour (with the side as text for any other side) and its text, all as
// text. The card and the frontend labels take frontend's slot class, the endpoint row and the backend labels backend's,
// each its home slot (1 or 3) in a plan without that kind. Null for a plan with no Contract.
function contractCard(v) {
  const c = v.plan.contract
  const { method, path } = c.endpoint
  if (method === '' && path === '' && c.items.length === 0) return null
  const front = `k-s${SLOT.get('frontend') ?? 1}`
  const back = `k-s${SLOT.get('backend') ?? 3}`
  const slotOf = new Map([['side-frontend', front], ['side-backend', back]])
  const item = it => {
    const cls = SIDE_CLASS.get(it.side.toLowerCase())
    const slot = slotOf.get(cls)
    return h('li', null,
      h('span', { class: `k ${cls ?? 'side-other'}${slot === undefined ? '' : ` ${slot}`}` }, it.label, cls === undefined && it.side !== '' ? ` (${it.side})` : null, h('span', { class: 'sr-only' }, ': ')),
      ' ', h('span', null, codeSpans(it.text)))
  }
  return [h('p', { id: 'contract-label', class: 'subh' }, icon(PAGE_ICON.get('link')), 'Contract'),
    h('div', { class: `contract ${front}`, role: 'group', 'aria-labelledby': 'contract-label' },
      method === '' && path === '' ? null : h('div', { class: `ep ${back}` }, method === '' ? null : [h('span', { class: 'verb' }, method), ' '], path),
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

// A Flow node's kind class, as its lane in the How it works chart: a kindless node, or a name no node has, is k-other.
const partClass = n => kindClasses(n === undefined || n.kind === '' ? [] : [n.kind])[0]

// Design: the How it works heading and chart, the Flow's every node and every edge as lists (the implied edges too),
// each part in its kind's class and each edge in its source part's, then the Contract card. The lists are chart-list:
// shown in place of the chart below 60rem, for a screen reader only from 60rem.
function design(v) {
  const byName = new Map(v.plan.flow.nodes.map(n => [n.name, n]))
  const edges = v.plan.flow.edges.map(e => h('li', { class: partClass(byName.get(e.from)) }, `${e.from} → ${e.to}: ${e.label}`))
  const parts = v.plan.flow.nodes.map(n => h('li', { class: partClass(n) }, partText(n)))
  const card = contractCard(v)
  if (edges.length === 0 && card === null) return null
  const count = [edges.length > 0 ? 'how it works' : null, card === null ? null : 'the frontend ↔ backend contract'].filter(c => c !== null).join(' · ')
  return h('details', { open: '', id: 'design' },
    h('summary', null, spaced([h('h3', null, icon(PAGE_ICON.get('layers')), 'Design'), h('span', { class: 'count' }, count)])),
    edges.length > 0 ? [h('p', { class: 'subh' }, icon(PAGE_ICON.get('workflow')), 'How it works'), flowChart(v),
      h('p', { id: 'parts-label', class: 'label chart-list' }, 'Parts'), h('ul', { class: 'chart-list', 'aria-labelledby': 'parts-label' }, parts),
      h('p', { id: 'flow-label', class: 'label chart-list' }, 'Flow'), h('ul', { class: 'chart-list', 'aria-labelledby': 'flow-label' }, edges)] : null,
    card)
}

// Build waves: the heading with waveSummary's line as its count, the mockup's gloss (mockup.html:1090), the chart, then
// each wave as a list item, as waveRows words it (`wave 1: steps 1, 3 and 4`) with each step number a span in its
// step's first kind class: a chart-list, shown in place of the chart below 60rem and for a screen reader only from
// 60rem, as the mockup shows only the chart.
function waves(v, ws) {
  if (ws.waves.length === 0) return null
  const byN = new Map(v.plan.steps.map(st => [st.n, st]))
  const num = n => h('span', { class: kindClasses(stepKinds(byN.get(n)))[0] }, String(n))
  const items = ws.waves.map((wave, i) => h('li', null, `wave ${i + 1}: ${wave.length === 1 ? 'step' : 'steps'} `,
    wave.map((n, j) => [j === 0 ? null : j === wave.length - 1 ? ' and ' : ', ', num(n)])))
  return h('details', { open: '', id: 'waves' },
    h('summary', null, spaced([h('h3', null, icon(PAGE_ICON.get('branch')), 'Build waves'), h('span', { class: 'count' }, ws.line)])),
    h('p', { class: 'gloss' }, 'A step joins the earliest wave after every step it depends on. Steps in the same wave don\'t depend on each other ' +
      'and touch no file in common, so they could be built at the same time. Today Quorum builds them one after another.'),
    wavesChart(v, ws),
    h('ul', { class: 'chart-list' }, items))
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
// Follows and Files; its tests, each a block with its file; this round's findings on it; and the planned commit. The
// Diff, the Sketch and the Commit box each sit in a code fold of its own, whose summary names the part, its path or
// language and its line count, under a `Code` label; then the row of the previous step's link, Close and the next
// step's link. The folds' summaries, the Code label and the row show below 60rem only. Each part carries its band
// (data-band), which arrange() orders by the width. Markdown goes through markdown(); requirement titles, test cells,
// findings and the commit are text. Sibling blocks, lines and list items are spaced(), so a text dump reads each apart.
function stepBody(v, s) {
  const id = name => `step-${s.n}-${name}`
  const apart = (...kids) => spaced(kids.flat(Infinity).filter(k => k !== null))
  const group = (name, cls, iconName, label, ...kids) => h('div', { class: cls, role: 'group', 'aria-labelledby': id(name), 'data-band': name },
    apart(h('p', { class: 'lbl', id: id(name) }, icon(PAGE_ICON.get(iconName)), label), kids))
  const md = (text, label) => markdown(h('div', { class: 'md' }), text, label)
  const box = (lang, pre) => h('div', { class: 'codebox' }, apart(lang === '' ? null : h('span', { class: 'lang' }, lang), pre))
  const codeFold = (name, part, facts, content) => h('details', { id: id(`${name}-code`), class: 'codefold', open: name === 'diff' ? '' : null },
    spaced([h('summary', null, h('span', { class: 'part' }, part), h('span', { class: 'sub' }, facts.filter(f => f !== '').map(f => ` · ${f}`).join(''))), content]))
  const risks = stepRisks(v, s)
  const meets = stepMeets(v, s)
  const tests = stepTests(v, s)
  const findings = planStepFindings(v, s)
  const reqLink = n => h('a', { class: 'tag rl', href: `#req-${n}` }, `R${n}`)
  const pair = (band, iconName, label, value) => h('div', { class: 'pair', 'data-band': band }, spaced([h('span', { class: 'k' }, icon(PAGE_ICON.get(iconName)), label), value]))
  const kv = [
    s.reuses === '' ? null : pair('reuses', 'link', 'Reuses', md(s.reuses, `Reuses, step ${s.n}`)),
    s.convention === '' ? null : pair('follows', 'compass', 'Follows', md(s.convention, `Convention, step ${s.n}`)),
    s.files.length === 0 ? null : pair('files', 'file', 'Files', h('ul', { class: 'files' }, apart(s.files.map(f => stepFile(v, f))))),
  ].filter(x => x !== null)
  let sketch = null
  if (s.sketch !== null) {
    sketch = code('Sketch', s.n, s.sketch.code, false)
    colour(sketch.firstElementChild, s.sketch.lang.split(/\s+/)[0])
  }
  let commit = null
  const commitLines = s.commit === '' ? [] : plannedCommit(s).split('\n')
  if (s.commit !== '') {
    commit = code('Commit', s.n, commitLines, false)
    colour(commit.firstElementChild, 'bash')
  }
  const hasCode = s.diff !== null || sketch !== null || commit !== null
  const steps = v.plan.steps
  const at = steps.indexOf(s)
  const prev = steps[at - 1]
  const next = steps[at + 1]
  const close = h('button', { type: 'button', class: 'close' }, 'Close')
  close.addEventListener('click', () => {
    const card = close.closest('details.step')
    shut(card)
    card.firstElementChild.focus({ preventScroll: true })
  })
  return h('div', { class: 'sbody' }, apart(
    s.why === '' ? null : group('why', 'callout blue', 'bulb', 'Why', md(s.why, `Why, step ${s.n}`)),
    s.tradeOff === '' && risks.length === 0 ? null : group('risks', 'callout amber', 'scale', 'Trade-offs and risks',
      s.tradeOff === '' ? null : md(s.tradeOff, `Trade-off, step ${s.n}`),
      risks.map((r, i) => md(r, `Risk ${i + 1}, step ${s.n}`))),
    meets.length === 0 ? null : group('meets', 'sec', 'target', 'Meets', h('ul', { class: 'reqs' }, apart(meets.map(m => h('li', null,
      h('a', { href: `#req-${m.n}` }, h('strong', null, `R${m.n}`)), ' ',
      h('span', null, m.title === '' ? null : h('span', { class: 'rt' }, m.title),
        h('span', { class: 'from' }, m.from.length > 0 ? ` · from ${m.from.join(', ')}` : ' · the plan\'s own'))))))),
    hasCode ? h('p', { class: 'lbl code-lbl', 'data-band': 'code' }, icon(PAGE_ICON.get('code')), 'Code') : null,
    s.diff === null ? null : group('diff', 'sec', 'code', s.diff.path === '' ? 'Diff' : ['Diff · ', h('code', null, s.diff.path)],
      codeFold('diff', 'Diff', [s.diff.path, plural(s.diff.code.length, 'line')], box('planned change · removed lines in red', code('Diff', s.n, s.diff.code, true)))),
    sketch === null ? null : group('sketch', 'sec', 'code', 'Sketch',
      codeFold('sketch', 'Sketch', [s.sketch.lang, plural(s.sketch.code.length, 'line')], box(s.sketch.lang, sketch))),
    kv.length === 0 ? null : h('div', { class: 'sec kv', 'data-band': 'kv' }, spaced(kv)),
    tests.length === 0 ? null : group('tests', 'sec', 'flask', 'Tests', tests.map(g => h('div', { class: 'run' }, apart(
      g.tests.map(t => h('div', { class: 'test' }, apart(
        g.file === '' ? null : h('p', { class: 'file' }, g.file),
        h('p', { class: 'name' }, spaced([t.name, ...t.reqs.map(reqLink)])),
        h('p', { class: 'why' }, h('span', { class: 'asserts' }, 'Asserts ', testCell(t.asserts), '.'), ' ',
          h('span', { class: 'fails' }, 'Fails without the change: ', testCell(t.whyFails), '.'))))))))),
    findings.length === 0 ? null : group('review', 'sec', 'message', `Review, round ${data.current}`, h('ul', { class: 'finds' }, apart(findings.map(f =>
      h('li', null, spaced([findingTag(f.tag, f.id), h('span', null, f.title), answered(f.id)].filter(n => n !== null))))))),
    commit === null ? null : group('commit', 'sec', 'commit', 'Commit',
      codeFold('commit', 'Planned commit', [plural(commitLines.length, 'line')], box('planned commit · the builder may deviate', commit))),
    h('div', { class: 'step-row', 'data-band': 'row' }, spaced([
      prev === undefined ? null : h('a', { class: 'prev', href: `#step-${prev.n}` }, `‹ Step ${prev.n}`),
      close,
      next === undefined ? null : h('a', { class: 'next', href: `#step-${next.n}` }, `Step ${next.n} ›`),
    ].filter(n => n !== null)))))
}

// A step body's bands in the order of each width: the wide one as the cards have always read, the narrow one as the
// mockup's frame C2 (mockup.html:347-357), with the label grid's pairs first among the facts and the Commit fold in
// the Code band. The Tab order follows the visual order (WCAG 2.4.3), so the DOM is rebuilt, not reordered by CSS.
const BANDS = Object.freeze({
  wide: Object.freeze(['why', 'risks', 'meets', 'code', 'diff', 'sketch', 'kv', 'tests', 'review', 'commit', 'row']),
  narrow: Object.freeze(['why', 'risks', 'meets', 'kv', 'code', 'diff', 'sketch', 'commit', 'tests', 'review', 'row']),
})
const PAIRS = Object.freeze({ wide: Object.freeze(['reuses', 'follows', 'files']), narrow: Object.freeze(['files', 'reuses', 'follows']) })

// Rebuild a step body, and its label grid, in the order of the width: narrow (below 60rem) or wide, spaced() apart.
function arrange(body, narrow) {
  const sort = (el, order) => {
    const kids = [...el.children]
    el.replaceChildren(...spaced(order.flatMap(band => kids.filter(k => k.dataset.band === band))))
  }
  sort(body, narrow ? BANDS.narrow : BANDS.wide)
  const kv = body.querySelector(':scope > .kv')
  if (kv !== null) sort(kv, narrow ? PAIRS.narrow : PAIRS.wide)
}

// Close a step card. Its summary, pinned at the window's top while the card was open below 60rem, drops back to its
// place, which may be above the window: it is scrolled into view there.
function shut(card) {
  card.open = false
  const summary = card.firstElementChild
  if (summary.getBoundingClientRect().top < 0) summary.scrollIntoView({ block: 'start' })
}

// The pinned summary's height, as --pin-h on its card while the card is open, for the scroll margin of the controls
// in its body: a summary's height changes with its title's lines and the width.
const pins = new ResizeObserver(entries => {
  for (const e of entries) e.target.parentElement.style.setProperty('--pin-h', `${e.target.offsetHeight}px`)
})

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
  // Following the summary of an open card closes it through shut(), which brings back a summary that was pinned; an
  // open card's summary is measured for its body's scroll margin.
  const head = card.firstElementChild
  head.addEventListener('click', e => {
    if (!card.open) return
    e.preventDefault()
    shut(card)
  })
  card.addEventListener('toggle', e => {
    if (e.target !== card) return
    if (card.open) pins.observe(head)
    else pins.unobserve(head)
  })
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

// The plan: its heading, the Approach, Design and Build waves, from the waveSummary result `ws` the step cards also
// read. The Steps section follows it in main.
function thePlan(v, ws) {
  const approach = v.plan.approach === '' ? null : markdown(h('div', { class: 'callout plain' }), v.plan.approach, 'Approach')
  return h('section', { id: 'plan' },
    h('h2', null, icon(PAGE_ICON.get('map')), 'The plan'),
    approach,
    design(v),
    waves(v, ws))
}

// ---- After the step cards: criteria, risks, the rest and history, each drawn only with something to show.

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

// A matrix cell of step n's column, in a cell classed by the step's first kind: a `Step <n>` link to its card, shown
// only below 60rem where the row is a card, then its pills, each named in text: builds filled in that kind's colour
// with ✓ test beside it when the step's own tests cover the requirement, and the cell tinted; or an outlined enables.
// A cell with neither is blank: empty, and not drawn below 60rem.
function matrixCell(c, cls, n) {
  const step = () => [h('a', { class: 'cell-step', href: `#step-${n}` }, `Step ${n}`), ' ']
  if (c.builds) {
    return h('td', { class: `cell ${cls} b` }, step(), h('span', { class: 'pill builds' }, 'builds'), c.test ? [' ', h('span', { class: 'pill test' }, '✓ test')] : null)
  }
  if (c.enables) return h('td', { class: `cell ${cls}` }, step(), h('span', { class: 'pill enables' }, 'enables'))
  return h('td', { class: `cell ${cls} blank` })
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
    h('th', { scope: 'col', class: 'vb' }, 'Verified by'))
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
        r.cells.map((c, i) => matrixCell(c, firstKind[i], m.steps[i].n)),
        h('td', { class: 'chk' }, check(r.n)))))
  })
  const totals = matrixTotals(v)
  const total = (label, key) => h('tr', null, h('th', { scope: 'row', colspan: 2 }, label),
    totals.map(t => h('td', { class: t[key] === 0 && key === 'tests' ? 'zero' : null, 'data-step': `Step ${t.step}` }, String(t[key]))), h('td'))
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

// Ready to approve (mockup.html:1158-1160): an amber callout first in main, always drawn, holding no control. Each
// open question bold-led `Open question:` with its recommendation; then the findings the current round keeps, as
// findingCounts counts them; then each checksRows row led by the lock, unlocking its path (code when the bullet's was)
// for the step whose Files list holds it, or for the build as the Plan tab's frame says, the first such row ending with
// the mockup's gloss. With no question, finding or checks change, one line says nothing is open.
function readyToApprove(v) {
  const qs = v.plan.decide
  const checks = checksRows(v)
  const { important, nits } = findingCounts(v)
  const head = h('h2', null, icon(PAGE_ICON.get('help')), 'Ready to approve')
  // Before the first round there is no vote to wait for (a --fast plan has none).
  const isUnvoted = data.current >= 1 && reviewGap(v, data.current) !== ''
  if (qs.length === 0 && important === 0 && nits === 0 && checks.length === 0 && !isUnvoted) {
    return h('section', { id: 'ready', class: 'callout amber' }, head, h('p', null, 'Nothing open: the plan is ready to approve.'))
  }
  const questions = qs.map((d, i) => mdLine(h('li'), [h('strong', null, 'Open question:'), ' '],
    d.recommended === '' ? d.question : `${d.question} (recommended: ${d.recommended})`, `Decide ${i + 1}`, []))
  const left = h('li', null, h('strong', null, 'Findings left:'), isUnvoted ? ` round ${data.current} is not voted yet` : ` ${important} important, ${plural(nits, 'nit')}`)
  const locks = checks.map((r, i) => h('li', null, icon(PAGE_ICON.get('lock')), h('strong', null, 'Checks changes:'),
    ' approving unlocks ', r.coded ? h('code', null, r.path) : r.path, ' for ',
    r.step === null ? 'the build' : h('a', { href: `#step-${r.step}` }, `step ${r.step}`), '.',
    i === 0 ? [' ', h('span', { class: 'gloss' }, 'Checks files (CI, test and lint config) are locked during the build unless the approved plan names them.')] : null))
  return h('section', { id: 'ready', class: 'callout amber' }, head, h('ul', null, questions, left, locks))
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
// file count and a chip per kind, both from panelKinds, after an All chip, in a row region named Kinds of work (it
// scrolls sideways below 60rem, rd.md requirement 8c, and its chips take focus); then the planned paths as a tree,
// folders before files, each folder a button with its merged chain's name and file count, controlling its list (ids
// counted, never made from a path); then the hint. Null for a plan that names no file.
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
    const seg = h('span', { class: kindClass(k.kind) })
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
    h('div', { class: 'chip-row', role: 'region', 'aria-label': 'Kinds of work' }, chips),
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

// Open `id`'s fold and every fold around it, mark its link, then focus its target: a summary, a heading or main; for
// a page's anchor (#page-<name>), that page's heading.
function goTo(id) {
  const el = document.getElementById(id)
  if (el !== null) for (let d = el.closest('details'); d !== null; d = d.parentElement.closest('details')) d.open = true
  follow(el)
  if (el === null) return
  if (el.classList.contains('page-top')) pageHead(el.dataset.page)?.focus()
  else focusTarget(el)?.focus()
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
  const nav = document.querySelector('nav[aria-label="Plan sections"]')
  nav.prepend(...[
    group('why', 'Why', [item('top', 'home', 'Overview'), item('ready', 'help', 'Ready to approve'), item('ticket', 'ticket', 'Ticket')]),
    group('plan', 'Plan', [item('plan', 'map', 'The plan'), item('design', 'layers', 'Design'), item('waves', 'branch', 'Build waves'),
      item('steps', 'list', 'Steps', steps), item('criteria', 'grid', 'Criteria → steps')]),
    group('review', 'Review', [item('risks', 'alert', 'Top risks')]),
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
  // Collapse all leaves the code folds open while wide, where they draw no summary to open them again.
  const setAll = (isOpen, said) => {
    document.querySelectorAll('main details').forEach(d => { d.open = isOpen || (WIDE.matches && d.classList.contains('codefold')) })
    status.textContent = said
  }
  document.getElementById('expand-all').addEventListener('click', () => setAll(true, 'Every section open'))
  document.getElementById('collapse-all').addEventListener('click', () => setAll(false, 'Every section closed'))

  // A link to `#id` goes through navigate, and a hash the browser changes (Back, Forward, a typed hash) through route.
  // The sanitizer keeps an a whose URL it dropped, with no href, so a null href is passed over.
  document.addEventListener('click', e => {
    const a = e.target instanceof Element ? e.target.closest('a') : null
    if (a === null) return
    const href = a.getAttribute('href')
    if (href !== null && href[0] === '#') navigate(href.slice(1), e)
  })
  window.addEventListener('hashchange', route)
  window.addEventListener('popstate', route)

  // The current link, in the wide layout only: in the narrow one the section nav is not shown, so no link is marked,
  // and the tab bar's aria-current="page" is the only marker. The last link marked in the wide layout is kept in
  // wideAt, for layout to show its page when the window narrows. A followed link (`at`) is set only by a follow, and is released only by a follow that no nav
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
    const current = !WIDE.matches ? -1 : at >= 0 ? at : scrolled()
    if (current >= 0) wideAt = targets[current]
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

// ---- The pages: below 60rem the page is five pages under a bottom tab bar, one shown at a time, each change of page a
// history entry; from 60rem every section shows at once beside the section nav.

// The five pages in the tab bar's order, each with its tab's label and its vendored icon's name.
const PAGES = Object.freeze([
  Object.freeze({ name: 'approve', label: 'Approve', icon: PAGE_ICON.get('check') }),
  Object.freeze({ name: 'plan', label: 'Plan', icon: PAGE_ICON.get('map') }),
  Object.freeze({ name: 'steps', label: 'Steps', icon: PAGE_ICON.get('list') }),
  Object.freeze({ name: 'review', label: 'Review', icon: PAGE_ICON.get('grid') }),
  Object.freeze({ name: 'files', label: 'Files', icon: 'folder' }),
])
const isPage = name => PAGES.some(p => p.name === name)
const isPageAnchor = id => PAGES.some(p => `page-${p.name}` === id)

// The wide layout, as the stylesheet's 60rem rules draw it.
const WIDE = matchMedia('(min-width: 60rem)')

// The page shown (in the narrow layout; kept in the wide one for when it narrows), and the section nav's target the
// wide layout last marked, which drawNav's mark keeps.
let shown = null
let wideAt = null

// Each part of the page by the page it belongs to, by selector.
const PAGE_PARTS = Object.freeze([
  ['header#top', 'approve'], ['#ready', 'approve'], ['.ticket-card', 'approve'], ['.foot', 'approve'],
  ['#plan', 'plan'], ['#steps', 'steps'],
  ['#criteria', 'review'], ['#risks', 'review'], ['#rest', 'review'], ['#history', 'review'],
  ['#file-panel', 'files'],
])

// A page's heading, the one its tab focuses: the first heading of its first part, or the summary holding it.
function pageHead(name) {
  const first = document.querySelector(`[data-page="${name}"]:not(.page-top)`)
  const head = first === null ? null : first.matches('h1, h2, h3') ? first : first.querySelector('h1, h2, h3')
  return head?.closest('summary') ?? head
}

// Mark each part with its page. A page with no part drawn gets a section of its heading and one line saying so,
// Files' after main where the panel would be, the others' in main before the footer. Each page then gets its anchor,
// an empty span#page-<name> just before its first part, and its heading, when not a summary, a tabindex of -1.
function placePages() {
  for (const [sel, name] of PAGE_PARTS) document.querySelector(sel)?.setAttribute('data-page', name)
  const main = document.getElementById('main')
  const heads = { steps: 'Steps', review: 'Review', files: 'File changes' }
  for (const [name, text] of Object.entries(heads)) {
    if (document.querySelector(`[data-page="${name}"]`) !== null) continue
    const empty = h('section', { class: 'empty-page', 'data-page': name },
      h('h2', { id: name === 'files' ? 'files-title' : null }, text), h('p', null, 'Nothing on this page for this plan.'))
    if (name === 'files') main.after(empty)
    else main.insertBefore(empty, main.querySelector(':scope > .foot'))
  }
  for (const p of PAGES) {
    document.querySelector(`[data-page="${p.name}"]`).before(h('span', { class: 'page-top', id: `page-${p.name}`, 'data-page': p.name }))
    const head = pageHead(p.name)
    if (head !== null && head.localName !== 'summary') head.setAttribute('tabindex', '-1')
  }
}

// The tab bar, last in body: a nav of a link per page, each its icon and its label.
const tabLinks = new Map()
function drawTabs() {
  const items = PAGES.map(p => {
    const a = h('a', { href: `#page-${p.name}` }, icon(p.icon), h('span', null, p.label))
    tabLinks.set(p.name, a)
    return h('li', null, a)
  })
  document.body.append(h('nav', { class: 'tabs', 'aria-label': 'Plan pages' }, h('ul', null, items)))
}

// Show page `name` (one PAGES holds, else Approve): its tab current, and in the narrow layout every other page's parts
// marked page-off, which the stylesheet hides there. The wide layout marks none, so no part is hidden when it narrows.
function showPage(name) {
  shown = isPage(name) ? name : 'approve'
  for (const [n, a] of tabLinks) {
    if (n === shown) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  const narrow = !WIDE.matches
  for (const el of document.querySelectorAll('[data-page]')) el.classList.toggle('page-off', narrow && el.dataset.page !== shown)
}

// The page of the element with id `id`: undefined when no element has it, null for an element on no page (main, the
// section nav), else the page of the element's closest part.
function pageOfId(id) {
  const el = document.getElementById(id)
  if (el === null) return undefined
  return el.closest('[data-page]')?.dataset.page ?? null
}

// Show page `name` at its top, its heading focused, and release the followed link, so a later widening marks the
// section in view.
function topOf(name) {
  follow(null)
  showPage(name)
  scrollTo(0, 0)
  pageHead(shown)?.focus({ preventScroll: true })
}

// Follow `#id` from a link. Wide: as goTo does. Narrow: show the page holding the target with one history entry, or
// with none when it is the page shown, then focus the target; a missing id shows Approve, and an element on no page
// (main) keeps the page shown. Each entry records its page, so Back to an entry on no page shows that page again.
// (window.history, since history is the Plan history section's function.)
// A viewer that embeds the page's text in a frame gives it an about: URL of its own but the viewer's address as its
// base, which a bare `#id` resolves against: pushState refuses that URL, and a link loads the viewer in the frame. So
// the entry's URL is built from the page's own, and there a wide link sets the hash itself.
function navigate(id, e) {
  const own = location.href.split('#')[0]
  if (WIDE.matches) {
    if (document.baseURI.split('#')[0] !== own) {
      e.preventDefault()
      location.hash = id
    }
    return goTo(id)
  }
  e.preventDefault()
  const page = pageOfId(id)
  const into = page === undefined ? 'approve' : page ?? shown
  window.history[into === shown ? 'replaceState' : 'pushState']({ page: into }, '', `${own}#${id}`)
  if (page === undefined || isPageAnchor(id)) topOf(into)
  else {
    showPage(into)
    goTo(id)
  }
}

// Show what the URL's hash names, for Back, Forward, a typed hash and a load with a hash. Wide: as goTo does. Narrow:
// an empty hash or a missing id shows Approve at its top; an element on no page shows the page the history entry
// recorded (Approve when it recorded none) and focuses it; anything else shows its page, then focuses it, a page
// anchor at its page's top. Back can fire popstate and hashchange both; a second run shows and focuses the same.
function route() {
  const id = location.hash.slice(1)
  if (WIDE.matches) return goTo(id)
  const page = id === '' ? undefined : pageOfId(id)
  if (page === undefined) return topOf('approve')
  if (isPageAnchor(id)) return topOf(page)
  showPage(page ?? window.history.state?.page)
  goTo(id)
}

// Functions to run on each change of layout, after the page is chosen and before focus and scroll are settled; each
// gets whether the layout is wide.
const layoutFns = []
const onLayout = fn => layoutFns.push(fn)

// Lay the page out for the window's width. At load (`changed` false) it only runs the onLayout functions. Narrowing
// shows the page of the section the wide nav last marked; widening shows every part. Then the onLayout functions,
// then focus: the element focused before, when it is still drawn, else the shown page's heading (focus on body stays);
// last, widening scrolls the shown page's heading to the top, after anything above it has changed. Neither adds a
// history entry or changes the hash.
function layout(changed) {
  const wide = WIDE.matches
  window.history.scrollRestoration = wide ? 'auto' : 'manual'
  const was = document.activeElement
  if (changed) showPage(wide ? shown : wideAt?.closest('[data-page]')?.dataset.page ?? shown)
  for (const fn of layoutFns) fn(wide)
  if (!changed) return
  if (was !== null && was !== document.body) {
    if (was.getClientRects().length > 0) was.focus({ preventScroll: true })
    else pageHead(shown)?.focus({ preventScroll: true })
  }
  if (wide) pageHead(shown)?.scrollIntoView({ block: 'start' })
}

const pageTitle = view.plan.title === '' ? `Plan: ${data.slug}` : view.plan.title
document.getElementById('title').textContent = pageTitle
document.title = pageTitle
drawHeader(view)
const ws = waveSummary(view)
document.getElementById('main').append(...[readyToApprove(view), ticketCard(view), thePlan(view, ws), stepsSection(view, ws),
  criteria(view), risks(view), theRest(view), history(view), footer()].filter(x => x !== null))
const panel = filePanel(view)
if (panel !== null) {
  document.getElementById('main').after(panel)
  lightSteps(view)
}
drawNav(view)
placePages()
drawTabs()
// Below 60rem the matrix's header row is hidden visually, so its step links leave the Tab order, and the charts are
// not displayed, so they leave the accessibility tree while their lists stand for them (rd.md requirements 6 and 8).
onLayout(wide => {
  for (const a of document.querySelectorAll('.matrix thead a')) {
    if (wide) a.removeAttribute('tabindex')
    else a.setAttribute('tabindex', '-1')
  }
  for (const svg of [document.getElementById('flow-chart'), document.getElementById('waves-chart')]) {
    if (svg === null) continue
    if (wide) svg.removeAttribute('aria-hidden')
    else svg.setAttribute('aria-hidden', 'true')
  }
})
// The step bodies in the width's order, and their code folds: every one open while wide, where they draw no summary;
// below 60rem the Diff open and the Sketch and the Commit closed (rd.md requirement 8b).
onLayout(wide => {
  for (const body of document.querySelectorAll('details.step > .sbody')) arrange(body, !wide)
  for (const f of document.querySelectorAll('details.codefold')) f.open = wide || f.id.endsWith('-diff-code')
})
// A control focused inside a region that scrolls sideways, such as a Verified by link in a matrix wider than its region,
// is scrolled fully into the region: Chrome leaves a partly shown one where it is, its focus ring cut off.
document.addEventListener('focusin', e => {
  const up = e.target.parentElement
  if (up !== null && up.closest('.scroll') !== null) e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
})
layout(false)
WIDE.addEventListener('change', () => layout(true))
if (location.hash.length > 1) {
  route()
  // After a load with a hash naming an element that takes no focus (a section), Chrome clears the focus once the load
  // completes, a frame after the load event: route again two frames after it, when focus is on body.
  addEventListener('load', () => requestAnimationFrame(() => requestAnimationFrame(() => {
    if (document.activeElement === document.body) route()
  })), { once: true })
} else showPage('approve')
