// plan.html's page code. bin/quorum-render-plan inlines it after hooks/dashboard/plan-md.js in one module script
// element, so plan-md.js's functions are in scope here. It reads the task's files from the plan-data JSON block and
// builds the Plan view as the dashboard does (hooks/dashboard/register.tsx), a missing file read as '' before any
// reader sees it. Every structure and count comes from plan-md.js. Plan and spec text that is Markdown reaches the
// page only through markdown(), as a sanitized fragment; every other string goes in as text.

const data = JSON.parse(document.getElementById('plan-data').textContent)

const view = planViewOf({
  slug: data.slug,
  plan: data.plan ?? '',
  rd: data.rd ?? '',
  ticket: data.ticket,
  files: parseFileList(data.files ?? '')?.files ?? null,
  requirements: parseRequirements(data.rd ?? ''),
  rounds: data.survivors.map(s => ({ n: s.round, survivors: s.text })),
  current: data.current,
  roots: data.roots,
})

// The one sanitizer config, passed on every call: only these tags and attributes, and links only to https:, http:,
// mailto: and in-page targets.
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

// Each `tag` element of a sanitized fragment, wrapped in a named region the keyboard can scroll: `<name> <i>`, counted
// from 1 in that fragment.
function regions(frag, tag, name) {
  frag.querySelectorAll(tag).forEach((node, i) => {
    const box = h('div', { class: 'scroll', role: 'region', tabindex: '0', 'aria-label': `${name} ${i + 1}` })
    node.replaceWith(box)
    box.append(node)
  })
}

// `text` as Markdown into `el`: parsed, sanitized with the one config above, each link given rel="noopener noreferrer", each code
// block and table wrapped in a region named after `label` (the field's name, such as `Why, step 2`).
function markdown(el, text, label) {
  const frag = DOMPurify.sanitize(marked.parse(text), CONFIG)
  frag.querySelectorAll('a').forEach(a => a.setAttribute('rel', 'noopener noreferrer'))
  regions(frag, 'pre', `${label}, code block`)
  regions(frag, 'table', `${label}, table`)
  el.replaceChildren(frag)
  return el
}

const stepsText = ns => `${ns.length === 1 ? 'step' : 'steps'} ${ns.join(', ')}`

// ---- The header: the title, the risk tier and step count, the pills, and the Checks changes list.

function drawHeader(v) {
  const head = planHeader(v)
  const top = document.getElementById('top')
  const pills = head.items.map(item => h('li', null, item === 'checks change' ? 'checks change → Decide' : item))
  const counts = criteriaCounts(v)
  if (counts.total > 0) pills.push(h('li', null, `${counts.mapped} of ${counts.total} criteria mapped, ${counts.leftOut} left out`))
  top.append(h('p', { class: 'line' }, head.line))
  if (pills.length > 0) top.append(h('ul', { class: 'pills', 'aria-label': 'Plan summary' }, pills))
  if (v.plan.checksChanges.length > 0) {
    top.append(
      h('p', { id: 'checks-label', class: 'label' }, 'Checks changes'),
      h('ul', { 'aria-labelledby': 'checks-label' }, v.plan.checksChanges.map((c, i) => markdown(h('li'), c, `Checks change ${i + 1}`))),
    )
  }
}

// ---- The ticket card: closed to start, its facts as text, the link only for the URL the render script checked.

function ticketCard(v) {
  const tk = v.ticket
  if (tk === null) return null
  const leftOut = criteriaCounts(v).leftOut
  const facts = [tk.tracker, tk.id, tk.title, tk.status, leftOut > 0 ? `${leftOut} left out` : null].filter(f => f !== null)
  const open = []
  if (tk.summary !== '') open.push(h('p', { class: 'summary' }, tk.summary))
  const more = [tk.priority === null ? null : `priority ${tk.priority}`, tk.snapshot === null ? null : `snapshot ${tk.snapshot}`].filter(f => f !== null)
  if (more.length > 0) open.push(h('p', { class: 'muted' }, more.join(' · ')))
  if (tk.criteria.length > 0) {
    open.push(h('p', { id: 'ticket-criteria-label', class: 'label' }, 'Acceptance criteria'))
    open.push(h('ul', { 'aria-labelledby': 'ticket-criteria-label' }, tk.criteria.map(c => h('li', null, `${c.id}: ${c.text}`))))
  }
  const card = h('details', { id: 'ticket' },
    h('summary', null, h('h2', null, 'Ticket'), h('span', { class: 'facts' }, facts.join(' · '))),
    open)
  const isLink = data.ticketUrl !== null && data.ticketUrl === tk.url
  const link = isLink ? h('a', { class: 'ticket-link', href: data.ticketUrl, rel: 'noopener noreferrer' }, `Open in ${tk.tracker ?? 'the tracker'}`) : null
  return h('div', { class: 'card ticket-card' }, card, link)
}

// ---- The plan: the approach, Design, the build waves and a card per step.

// What a file mark means, read by a screen reader in place of the mark.
const MARK_WORDS = Object.freeze({ A: 'added', M: 'modified', R: 'renamed', '?': 'not in files.tsv' })

// A planned path as a list item: its files.tsv mark, a hidden word saying what the mark means, then the path. Without
// files.tsv there is no mark and no word.
function fileItem(v, path) {
  const mark = fileMark(path, v.files)
  if (mark === '') return h('li', null, path)
  let word = MARK_WORDS[mark] ?? ''
  if (mark[0] === 'D') {
    const row = v.files.find(f => f.path === path)
    word = typeof row?.removed === 'number' ? `deleted, ${plural(row.removed, 'line')}` : 'deleted'
  }
  return h('li', null, h('span', { class: 'mark', 'aria-hidden': 'true' }, mark), h('span', { class: 'sr-only' }, word), ` ${path}`)
}

function design(v) {
  const edges = v.plan.flow.edges.map(e => h('li', null, `${e.from} → ${e.to}: ${e.label}`))
  const c = v.plan.contract
  const lines = []
  if (c.endpoint.method !== '' || c.endpoint.path !== '') lines.push(h('li', null, `Endpoint: ${c.endpoint.method} ${c.endpoint.path}`.trim()))
  for (const item of c.items) lines.push(h('li', null, `${item.label}${item.side === '' ? '' : ` (${item.side})`}: ${item.text}`))
  if (edges.length === 0 && lines.length === 0) return null
  return h('details', { open: '', id: 'design' },
    h('summary', null, h('h3', null, 'Design')),
    edges.length > 0 ? [h('p', { id: 'flow-label', class: 'label' }, 'Flow'), h('ul', { 'aria-labelledby': 'flow-label' }, edges)] : null,
    lines.length > 0 ? [h('p', { id: 'contract-label', class: 'label' }, 'Contract'), h('ul', { 'aria-labelledby': 'contract-label' }, lines)] : null)
}

function waves(v) {
  const rows = waveRows(v)
  if (rows.length === 0) return null
  return h('details', { open: '', id: 'waves' },
    h('summary', null, h('h3', null, 'Build waves')),
    h('ul', null, rows.map(r => h('li', null, r))))
}

// A Sketch or Diff as a scrollable region; a Diff's lines each in a span classed by their first character, which
// stays in the text.
function code(kind, n, lines, isDiff) {
  const body = h('code')
  lines.forEach((line, i) => {
    if (i > 0) body.append('\n')
    body.append(isDiff ? h('span', { class: line[0] === '+' ? 'add' : line[0] === '-' ? 'del' : 'ctx' }, line) : line)
  })
  return h('pre', { role: 'region', tabindex: '0', 'aria-label': `${kind}, step ${n}` }, body)
}

function stepCard(v, s) {
  const fields = []
  const field = (name, value) => fields.push(h('dt', null, name), value)
  const text = value => h('dd', null, value)
  const list = items => h('dd', null, h('ul', null, items))
  if (s.why !== '') field('Why', markdown(h('dd'), s.why, `Why, step ${s.n}`))
  if (s.dependsOn.length > 0) field('Depends on', text(stepsText(s.dependsOn)))
  if (s.commit !== '') field('Commit', text(s.commit))
  if (s.reuses !== '') field('Reuses', text(s.reuses))
  if (s.convention !== '') field('Convention', text(s.convention))
  if (s.tradeOff !== '') field('Trade-off', markdown(h('dd'), s.tradeOff, `Trade-off, step ${s.n}`))
  if (s.kind.length > 0) field('Kind', text(s.kind.join(', ')))
  if (s.files.length > 0) field('Files', list(s.files.map(f => fileItem(v, f.path))))
  if (s.requirements.length > 0) {
    field('Requirements', list(s.requirements.map(n => {
      const r = v.requirements.find(q => q.n === String(n))
      return h('li', null, r === undefined ? String(n) : `${r.n}. ${r.title}`)
    })))
  }
  const findings = planStepFindings(v, s)
  if (findings.length > 0) field('Findings', list(findings.map(f => h('li', null, [`[${f.tag}]`, f.id, f.title].filter(x => x !== undefined).join(' ')))))
  const blocks = []
  if (s.sketch !== null) blocks.push(code('Sketch', s.n, s.sketch.code, false))
  if (s.diff !== null) {
    if (s.diff.path !== '') blocks.push(h('p', { class: 'label' }, `Diff of ${s.diff.path}`))
    blocks.push(code('Diff', s.n, s.diff.code, true))
  }
  return h('details', { id: `step-${s.n}`, class: 'step' },
    h('summary', null, h('h3', null, `${s.n}. ${s.title}`), s.dependsOn.length > 0 ? h('span', { class: 'waits' }, `after ${stepsText(s.dependsOn)}`) : null),
    fields.length > 0 ? h('dl', null, fields) : null,
    blocks)
}

function thePlan(v) {
  const approach = v.plan.approach === '' ? null : markdown(h('div', { class: 'md' }), v.plan.approach, 'Approach')
  return h('section', { id: 'plan' },
    h('h2', null, 'The plan'),
    approach,
    design(v),
    waves(v),
    v.plan.steps.map(s => stepCard(v, s)))
}

const pageTitle = view.plan.title === '' ? `Plan: ${data.slug}` : view.plan.title
document.getElementById('title').textContent = pageTitle
document.title = pageTitle
drawHeader(view)
document.getElementById('main').append(...[ticketCard(view), thePlan(view)].filter(x => x !== null))
