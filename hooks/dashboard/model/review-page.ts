// The Review panel's pages: what isn't proven, each requirement and how we know, what was found and what happened to
// it, and what a first-time user met. A fact no file holds is said to be missing, never guessed. No `$` here.

import type { ReviewFacts, ReviewReport, Snapshot, TaskPage, TreeFinding } from '../../../types'
import { capped, filled } from './blocks'
import type { Block, Row } from './blocks'
import type { Page } from './page-names'
import { keptFindings, plain, plural, repoPath, section, splitLoc } from './plan-md.js'
import { requirementState } from './task'
import { parseAside } from './task-page'
import { awaitingOf } from './tree'

// The reviewers by role, in the words the panel uses.
const READER: Record<string, string> = {
  logic: 'Logic', architecture: 'Design', patterns: 'Patterns', docs: 'Docs', tests: 'Tests', a11y: 'Accessibility', security: 'Security',
}
export const readerName = (role: string) => READER[role] ?? role

const same = (title: string) => title.toLowerCase().replace(/\s+/g, ' ').trim()

// Each finding's own words under its heading, by its `<location>` and title: the Mechanism, without its label.
function mechanisms(text: string): { loc: string; title: string; how: string }[] {
  const out: { loc: string; title: string; how: string }[] = []
  const heads = keptFindings(text)
  let i = -1
  for (const l of text.split('\n')) {
    if (/^\[(IMPORTANT|NIT|PRE-EXISTING)\]/.test(l)) {
      i++
      const h = heads[i]
      if (h) out.push({ loc: h.loc, title: h.title, how: '' })
    } else if (/^## /.test(l)) i = heads.length
    else if (i >= 0 && i < heads.length && l.trim() !== '' && !/^(Confidence|ID|Security):/.test(l)) {
      const at = out[i]
      if (at) at.how = `${at.how} ${l.trim()}`.trim()
    }
  }
  return out.map(f => ({ ...f, how: plain(f.how.replace(/^Mechanism:\s*/, '')) }))
}

export type RoundTexts = { n: number; survivors: string | null; votes: string; outOfScope: string; replies: Record<string, string> }

// One round's report: what was kept, in its own words and with who raised it, and what was set aside and why.
export function reviewReport(r: RoundTexts, roots: string[]): ReviewReport {
  const raised = Object.entries(r.replies).map(([role, text]) => ({ role, found: keptFindings(text).map(f => ({ ...splitLoc(f.loc), title: same(f.title) })) }))
  return {
    n: r.n,
    readers: Object.keys(r.replies),
    kept: r.survivors === null ? null : mechanisms(r.survivors).map(f => {
      const at = splitLoc(f.loc)
      const by = raised.filter(x => x.found.some(y => repoPath(y.path, roots) === repoPath(at.path, roots) && (y.title === same(f.title) || y.line === at.line))).map(x => x.role)
      return { path: repoPath(at.path, roots), line: at.line, title: f.title, how: f.how, by }
    }),
    aside: parseAside(r.votes),
    outOfScope: parseAside(r.outOfScope),
  }
}

// The proof's evidence by row, from its `| # | Check | Result | Evidence |` table.
export function parseEvidence(proof: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const l of proof.split(/^## /m)[0]?.split('\n') ?? []) {
    const cells = l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))
    if (cells.length >= 4 && /^(PASS|FAIL|SKIPPED)\b/.test(cells[2] ?? '')) out[cells[0] ?? ''] = plain(cells.slice(3).join(' | '))
  }
  return out
}

// The `- ` items under a report's `## Needs a human`.
export const parseHuman = (report: string): string[] =>
  section(report, 'Needs a human').flatMap(l => (/^[-*] /.test(l) && !/^[-*]\s+none\b/i.test(l) ? [plain(l.slice(2)).trim()] : []))

// A first-time user's steps: what they did, and what they saw.
export const parseSteps = (blind: string): ReviewFacts['steps'] =>
  section(blind.replace(/^Steps:/m, '## Steps'), 'Steps').flatMap(l => {
    const m = /^\d+\.\s+(.*?)(?:\s+(?:→|->)\s+(.*))?$/.exec(l)
    return m ? [{ did: plain(m[1] ?? ''), saw: plain(m[2] ?? '') }] : []
  })

const foldOf = (slug: string, key: string, folds: Record<string, boolean>) => ({ key: `${slug}:review:${key}`, isOpen: folds[`${slug}:review:${key}`] === true })
const place = (path: string, line: number | null) => (path === '' ? '' : `${path}${line === null ? '' : `:${line}`}`)

type Met = { met: number; total: number; isFinal: boolean }
function metOf(t: Snapshot): Met {
  const all = t.spec?.requirements ?? []
  const verdicts = t.proof?.verdicts ?? []
  return { met: all.filter(r => requirementState(r.n, t.checks, verdicts).state === 'pass').length, total: all.length, isFinal: verdicts.length > 0 }
}

// The first line of the panel: whether the work is proven, in one sentence.
export function verdictLine(t: Snapshot): string {
  const { met, total, isFinal } = metOf(t)
  if (t.isProofStale) return 'The code changed after its last proof, so nothing here is proven yet.'
  if (!isFinal) return total === 0 ? 'Not proven yet.' : 'Not proven yet. The final proof runs after the review.'
  return met === total ? `All ${total} requirements are met.` : `${met} of ${total} requirements are met.`
}

const isTriedDue = (t: Snapshot) => t.risk === 'MEDIUM' || t.risk === 'HIGH'

// What no check covers. It always shows, even when it has nothing, since an empty list isn't a promise.
function notProven(t: Snapshot, p: TaskPage | null, f: ReviewFacts): Block {
  const verdicts = t.proof?.verdicts ?? []
  const reqs = (t.spec?.requirements ?? []).flatMap((r): Row[] => {
    const s = requirementState(r.n, t.checks, verdicts)
    if (s.verdict && s.verdict.verdict !== 'MET') return [{ mark: 'stopped', text: `R${r.n} ${r.title}`, right: 'not met', sub: plain(s.verdict.evidence) }]
    if (s.state === 'fail') return [{ mark: 'stopped', text: `R${r.n} ${r.title}`, right: 'a check fails' }]
    return s.checks === 0 ? [{ mark: 'yours', text: `R${r.n} ${r.title}`, right: 'no check' }] : []
  })
  const rows: Row[] = [
    ...(t.isProofStale ? [{ mark: 'again', text: 'The code changed after the last proof', right: 'runs again' } as Row] : []),
    ...reqs,
    ...t.checks.filter(c => c.result === 'SKIPPED').map((c): Row => ({ mark: 'yours', text: plain(c.label), right: 'skipped', sub: plain(c.note ?? '') })),
    ...(p?.notChecked ?? []).map((n): Row => ({ mark: 'yours', text: n.text, right: 'the builder couldn’t check' })),
    ...(f.hasSecurity ? [] : [{ mark: 'todo', text: 'A security review', right: 'not run' } as Row]),
    ...(t.spec?.isUi && !f.hasA11y ? [{ mark: 'todo', text: 'An accessibility review', right: 'not run' } as Row] : []),
    ...(p?.tried && !p.tried.isEarly ? [] : [{ mark: 'todo', text: 'A first-time user trying it', right: isTriedDue(t) ? 'not yet' : 'not run', ...(isTriedDue(t) ? {} : { sub: 'Low-risk tasks skip it.' }) } as Row]),
  ]
  return { key: 'not-proven', title: 'Not proven', isCard: rows.some(r => r.mark === 'yours' || r.mark === 'stopped'), rows, note: rows.length === 0 ? 'Nothing Quorum knows of. That isn’t a promise that nothing is left to find.' : '' }
}

function needsYou(p: TaskPage | null, f: ReviewFacts): Block | null {
  const rows: Row[] = [
    ...(p?.carried ?? []).filter(c => c.kind === 'saved').map((c): Row => ({ mark: 'yours', text: c.text, right: 'your call' })),
    ...(p?.extra ?? []).map((text): Row => ({ mark: 'yours', text, right: 'nobody asked for it' })),
    ...f.human.map((text): Row => ({ mark: 'todo', text, right: 'try it' })),
  ]
  return rows.length === 0 ? null : { key: 'needs-you', title: 'For you to judge', right: String(rows.length), rows: capped(rows, 10) }
}

function fourKinds(t: Snapshot, p: TaskPage | null): Block {
  const { met, total, isFinal } = metOf(t)
  const ran = t.checks.filter(c => c.result !== null)
  const passed = ran.filter(c => c.result === 'PASS').length
  const open = t.codeView?.findings.filter(x => x.state === 'open' && x.tag === 'IMPORTANT').length ?? 0
  const waits = awaitingOf(t.codeView, t.rereview)
  const read = t.rounds.filter(r => r.findings !== null).length
  const tried = p?.tried
  return {
    key: 'kinds', title: 'Four kinds of proof', rows: [
      { mark: !isFinal ? 'todo' : met === total ? 'done' : 'stopped', text: 'Asked for', right: isFinal ? `${met} of ${total} met` : 'not judged yet' },
      { mark: ran.length === 0 ? 'todo' : passed === ran.length ? 'done' : 'stopped', text: 'Checks', right: ran.length === 0 ? 'none run yet' : `${passed} of ${ran.length} pass` },
      { mark: read === 0 ? 'todo' : waits > 0 ? 'again' : open > 0 ? 'stopped' : 'done', text: 'Reviewed', right: read === 0 ? 'not read yet' : `${plural(read, 'round')}, ${waits > 0 ? 'fixes being read' : open > 0 ? `${open} important open` : 'nothing important left'}` },
      { mark: !tried ? 'todo' : tried.result === 'REACHED' ? 'done' : 'stopped', text: 'Tried', right: !tried ? 'not yet' : `${tried.isEarly ? 'early, ' : ''}${tried.result === 'REACHED' ? 'reached the goal' : 'didn’t get there'}` },
    ],
    note: 'They are kept apart, so a weak one shows.',
  }
}

// Every time something was looked for, and how many important problems came of it.
function caught(t: Snapshot, p: TaskPage | null): Block | null {
  const each = [
    ...t.planReviewRounds.map(r => ({ name: `Plan, draft ${r.n}`, n: r.findings?.important ?? null })),
    ...t.rounds.map(r => ({ name: `Code, round ${r.n}`, n: r.findings?.important ?? null })),
    ...(p?.tried ? [{ name: p.tried.isEarly ? 'Early try' : 'First-time user', n: p.tried.stuck.length }] : []),
  ]
  if (each.length === 0) return null
  const most = Math.max(1, ...each.map(e => e.n ?? 0))
  return {
    key: 'caught', title: 'What each look caught', right: 'important only',
    rows: each.map((e): Row => ({ text: `${e.name.padEnd(17)}${'▇'.repeat(e.n ? Math.max(1, Math.round((e.n / most) * 12)) : 0)}`, right: e.n === null ? 'being read' : e.n === 0 ? 'none' : String(e.n) })),
    note: 'Fewer each time is what you want to see.',
  }
}

// One requirement's way from asked to proven, ending on what is still open.
function chain(t: Snapshot, f: ReviewFacts, n: string): Row[] {
  const steps = t.steps.filter(s => s.requirements.includes(Number(n)))
  const mine = t.checks.filter(c => c.id.split(/[,\s]+/).some(id => new RegExp(`^${n}[a-z]?$`).test(id)))
  const s = requirementState(n, t.checks, t.proof?.verdicts)
  const files = (t.files?.files ?? []).filter(x => x.steps.some(k => steps.some(y => y.n === k))).map(x => x.path)
  const found = (t.codeView?.findings ?? []).filter(x => files.includes(x.path) && x.tag === 'IMPORTANT')
  const open = [
    ...(mine.length === 0 ? ['No check covers it.'] : []),
    ...(s.verdict && s.verdict.verdict !== 'MET' ? [plain(s.verdict.evidence)] : []),
    ...mine.filter(c => c.result === 'SKIPPED').map(c => `Check ${c.id} was skipped.`),
    ...(t.isProofStale ? ['The code changed after the proof.'] : []),
  ]
  return [
    { mark: steps.length > 0 ? 'done' : 'todo', text: 'Built', sub: steps.length > 0 ? `${steps.map(x => `step ${x.n}, ${x.title}`).join(' · ')}${files.length > 0 ? ` · ${plural(files.length, 'file')}` : ''}` : 'no step of the plan names it' },
    ...mine.map((c): Row => ({ mark: c.result === 'PASS' ? 'done' : c.result === 'FAIL' ? 'stopped' : 'todo', text: `Check ${c.id}: ${plain(c.label)}`, right: c.result === 'PASS' ? 'passes' : c.result === 'FAIL' ? 'fails' : c.result === 'SKIPPED' ? 'skipped' : 'not run yet', sub: f.evidence[c.id] ?? '' })),
    ...(found.length > 0 ? [{ mark: found.some(x => x.state === 'open') ? 'stopped' : 'done', text: 'Reviewed', sub: `${plural(found.length, 'important problem')} found in its files, ${found.filter(x => x.state === 'fixed').length} fixed` } as Row] : []),
    ...(s.verdict?.verdict === 'MET' ? [{ mark: 'done', text: 'Judged met', sub: plain(s.verdict.evidence) } as Row] : []),
    ...open.map((sub): Row => ({ mark: 'yours', text: 'Still open', sub })),
  ]
}

function requirementsPage(t: Snapshot, f: ReviewFacts, folds: Record<string, boolean>): (Block | null)[] {
  const all = t.spec?.requirements ?? []
  const verdicts = t.proof?.verdicts ?? []
  return [all.length === 0 ? null : {
    key: 'all', title: 'Every requirement, and how we know', right: `${metOf(t).met} of ${all.length}`,
    rows: all.flatMap((r): Row[] => {
      const s = requirementState(r.n, t.checks, verdicts)
      const fold = foldOf(t.slug, `req:${r.n}`, folds)
      const checks = s.checks === 0 ? 'no check' : plural(s.checks, 'check')
      return [
        { mark: s.state === 'pass' ? 'done' : s.state === 'fail' ? 'stopped' : s.state === 'none' ? 'yours' : 'todo', text: `R${r.n} ${r.title}`, right: s.state === 'fail' ? 'not met' : s.verdict && s.checks === 0 ? 'read, no check' : checks, fold },
        ...(fold.isOpen ? chain(t, f, r.n).map(x => ({ ...x, indent: 2 })) : []),
      ]
    }),
  }]
}

const TAG_WORD: Record<TreeFinding['tag'], string> = { IMPORTANT: 'important', NIT: 'small', 'PRE-EXISTING': 'there before' }

// What a finding says in its reviewer's words, and what happened to it, in order.
function story(t: Snapshot, f: ReviewFacts, x: TreeFinding): Row[] {
  const seen = f.rounds.flatMap(r => (r.kept ?? []).filter(k => k.path === x.path && same(k.title) === same(x.title)).map(k => ({ n: r.n, k })))
  const last = seen.at(-1)?.k
  const first = seen[0]
  const waits = x.state === 'open' && t.rereview.includes(x.path)
  return [
    ...(last?.how ? [{ text: last.how } as Row] : []),
    { mark: 'done', text: first && first.k.by.length > 0 ? `${first.k.by.map(readerName).join(' and ')} found it` : 'A reviewer found it', right: `round ${first?.n ?? x.round}`, sub: x.confidence === null ? '' : `${x.confidence} out of 100 sure it’s real. That isn’t how bad it is.` },
    { mark: 'done', text: 'The checker read the code again and kept it' },
    x.state === 'fixed' ? { mark: 'done', text: `Round ${x.fixedBy ?? x.round + 1} didn’t find it again`, sub: 'So it counts as fixed.' }
      : x.state === 'dropped' ? { mark: 'todo', text: 'Set aside after the builder objected', right: `round ${x.round}` }
        : waits ? { mark: 'again', text: 'Its file changed since, and is being read again' }
          : { mark: x.tag === 'IMPORTANT' ? 'stopped' : 'todo', text: x.tag === 'IMPORTANT' ? 'Still open' : 'Left as it is' },
  ]
}

function findingsPage(t: Snapshot, f: ReviewFacts, folds: Record<string, boolean>): (Block | null)[] {
  const rank = (x: TreeFinding) => (x.state === 'dropped' ? 3 : x.tag !== 'IMPORTANT' ? 2 : x.state === 'open' ? 0 : 1)
  const all = [...(t.codeView?.findings ?? [])].sort((a, b) => rank(a) - rank(b))
  const aside = f.rounds.flatMap(r => r.aside.map(a => ({ ...a, n: r.n })))
  const out = f.rounds.flatMap(r => r.outOfScope.map(a => ({ ...a, n: r.n })))
  return [
    all.length === 0 ? null : {
      key: 'kept', title: 'Kept', right: String(all.length),
      rows: all.flatMap((x): Row[] => {
        const fold = foldOf(t.slug, `found:${x.path}:${x.line ?? ''}:${same(x.title)}`, folds)
        const waits = x.state === 'open' && x.tag === 'IMPORTANT' && t.rereview.includes(x.path)
        return [
          {
            mark: x.state === 'fixed' ? 'done' : waits ? 'again' : x.state === 'open' && x.tag === 'IMPORTANT' ? 'stopped' : 'todo', text: x.title, fold,
            right: x.state === 'fixed' ? 'fixed' : x.state === 'dropped' ? 'set aside' : waits ? 'being read again' : TAG_WORD[x.tag],
            sub: [place(x.path, x.line), x.security ? `security, ${x.security}` : ''].filter(Boolean).join(' · '),
          },
          ...(fold.isOpen ? story(t, f, x).map(r => ({ ...r, indent: 2 })) : []),
        ]
      }),
      buttons: [{ label: 'Open Files', press: { kind: 'panel', id: 'quorum-files' } }],
    },
    aside.length === 0 ? null : { key: 'aside', title: 'Set aside, each with a reason', right: String(aside.length), rows: capped(aside.map((a): Row => ({ mark: 'todo', text: a.why, sub: `${a.at} · round ${a.n}` })), 20), note: 'Read the reason and disagree if you want to. Nothing is deleted.' },
    out.length === 0 ? null : { key: 'out', title: 'Never reached the checker', right: String(out.length), rows: capped(out.map((a): Row => ({ mark: 'todo', text: a.why, sub: `${a.at} · round ${a.n}` })), 12), note: 'A script sets aside points about lines this task didn’t touch.' },
    all.some(x => x.state === 'fixed') ? {
      key: 'lesson', title: 'Worth remembering next time?', rows: [{ text: 'A lesson from this task is checked in every review after it.' }],
      buttons: [{ label: 'Draft a lesson', press: { kind: 'fill', command: `/quorum:codify-lesson ${t.slug}` } }],
    } : null,
  ]
}

function triedPage(t: Snapshot, p: TaskPage | null, f: ReviewFacts): (Block | null)[] {
  const x = p?.tried
  if (!x) return []
  const snags = x.stuck.length + x.small.length
  return [
    { key: 'goal', title: x.isEarly ? 'An early try, before the review' : 'The goal it was given', right: x.result === 'REACHED' ? 'reached' : x.result === '' ? '' : 'not reached', rows: [{ text: x.goal === '' ? 'Its report names no goal.' : `“${x.goal}”` }], note: 'Tried by an agent that only had the guides. It never saw the code.' },
    f.steps.length === 0 ? null : { key: 'steps', title: 'What it did', right: plural(f.steps.length, 'step'), rows: f.steps.map((s, i): Row => ({ tag: String(i + 1), text: s.did, sub: s.saw })) },
    snags === 0 ? null : { key: 'snags', title: 'Where it got stuck', right: String(snags), rows: [...x.stuck.map((text): Row => ({ mark: 'stopped', text, right: 'stuck' })), ...x.small.map((text): Row => ({ mark: 'yours', text, right: 'small' }))] },
    snags === 0 || x.caused + x.near + x.before === 0 ? null : {
      key: 'whose', title: 'Was it our doing?', rows: [
        { mark: x.caused > 0 ? 'yours' : 'done', text: 'Caused by this change', right: String(x.caused) },
        { mark: 'todo', text: 'Near this change', right: String(x.near) },
        { mark: 'todo', text: 'There before', right: String(x.before) },
      ],
    },
    {
      key: 'others', title: 'The other checks', rows: [
        { mark: f.hasSecurity ? 'done' : 'todo', text: 'Security', right: f.hasSecurity ? 'read' : 'not run' },
        ...(t.spec?.isUi || f.hasA11y ? [{ mark: f.hasA11y ? 'done' : 'todo', text: 'Accessibility', right: !f.hasA11y ? 'not run' : f.human.length > 0 ? `${f.human.length} left for you` : 'read' } as Row] : []),
        { mark: metOf(t).isFinal ? 'done' : 'todo', text: 'Final proof', right: metOf(t).isFinal ? `${metOf(t).met} of ${metOf(t).total}` : 'not run yet' },
      ],
    },
  ]
}

// The pages, first to last, with only those that have something to show; none before the first review round, try or proof.
export function reviewPages(t: Snapshot | null, page: TaskPage | null, facts: ReviewFacts | null, folds: Record<string, boolean>): Page[] {
  if (!t || facts?.slug !== t.slug || (t.rounds.length === 0 && !facts.hasTried && !metOf(t).isFinal)) return []
  const p = page?.slug === t.slug ? page : null
  const at = (id: string, title: string, blocks: (Block | null)[], count = 0): Page => ({ id, title, count: count > 0 ? String(count) : '', blocks: filled(blocks) })
  return [
    at('proof', 'Proof', [notProven(t, p, facts), needsYou(p, facts), fourKinds(t, p), caught(t, p)]),
    at('requirements', 'Requirements', requirementsPage(t, facts, folds), t.spec?.requirements.length ?? 0),
    at('findings', 'Findings', findingsPage(t, facts, folds), t.codeView?.findings.length ?? 0),
    at('tried', 'First-time user', triedPage(t, p, facts)),
  ].filter(x => x.blocks.length > 0)
}

