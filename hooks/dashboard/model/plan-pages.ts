// The Plan panel's pages: which ones a plan has something for, and the blocks on each. The Summary, Steps and
// Requirements pages also hold what draw/plan-pane.tsx draws itself. No `$` here.

import type { PlanView, Snapshot, TaskPage } from '../../../types'
import { capped, filled } from './blocks'
import type { Block, Row } from './blocks'
import { fileMark, flowGraph, plain, planHistory, plannedFiles, plural, stepKinds, testRows, verifiedBy, waveSummary } from './plan-md.js'
import { span } from './task-page'
import { requirementState } from './task'

export type PlanPageId = 'progress' | 'summary' | 'different' | 'order' | 'steps' | 'parts' | 'requirements' | 'tests' | 'files' | 'risks' | 'docs' | 'promises' | 'review'

const TITLE: Record<PlanPageId, string> = {
  progress: 'Progress', summary: 'Summary', different: 'Different', order: 'Order', steps: 'Steps', parts: 'Parts', requirements: 'Requirements',
  tests: 'Tests', files: 'Files', risks: 'Risks', docs: 'Docs', promises: 'Promises', review: 'Review',
}

// The plan is still being agreed; after that the panel follows the build.
export const isAgreeing = (status: string) => status === 'PLANNING'

const stepsWord = (ns: number[]) => (ns.length === 0 ? '' : `${ns.length === 1 ? 'step' : 'steps'} ${ns.join(', ')}`)
const reqsWord = (ns: (number | string)[]) => ns.map(n => `R${n}`).join(' ')
const bare = (text: string) => plain(text).trim()
const isNothing = (text: string) => /^(none|not applicable|n\/a)\b/i.test(bare(text))
const listed = (key: string, title: string, items: string[]): Block | null => {
  const rows = items.filter(t => !isNothing(t)).map((t): Row => ({ mark: 'todo', text: bare(t) }))
  return rows.length === 0 ? null : { key, title, right: String(rows.length), rows }
}

// The chain of steps that decides how long the build takes: the longest by number of steps, the first of equals.
export function longestPath(v: PlanView): number[] {
  const best = new Map<number, number[]>()
  for (const s of v.plan.steps) {
    const before = s.dependsOn.map(d => best.get(d) ?? []).reduce<number[]>((a, b) => (b.length > a.length ? b : a), [])
    best.set(s.n, [...before, s.n])
  }
  return [...best.values()].reduce<number[]>((a, b) => (b.length > a.length ? b : a), [])
}

function orderBlocks(v: PlanView): (Block | null)[] {
  const w = waveSummary(v)
  const long = longestPath(v)
  return [
    ...w.waves.map((wave, i): Block => ({
      key: `wave-${i + 1}`, title: `Wave ${i + 1}`, right: wave.length > 1 ? `${wave.length} could run together` : '',
      rows: wave.flatMap((n): Row[] => {
        const s = v.plan.steps.find(x => x.n === n)
        if (!s) return []
        const next = w.edges.filter(e => e.from === n).map(e => e.to)
        return [{
          tag: String(n), text: s.title, right: plural(s.files.length, 'file'),
          sub: [stepKinds(s).join(', '), s.dependsOn.length > 0 ? `after ${s.dependsOn.join(', ')}` : 'starts first', next.length > 0 ? `then ${next.join(', ')}` : '', reqsWord(s.requirements)].filter(Boolean).join(' · '),
        }]
      }),
    })),
    long.length < 2 ? null : { key: 'longest', title: 'Longest path', rows: [{ text: long.join(' → ') }], note: 'It decides how long the build takes.' },
    { key: 'waves-note', title: 'What a wave is', rows: [], note: 'Steps in one wave don’t wait for each other and share no file. Quorum still builds them one at a time, in number order.' },
  ]
}

function partsBlocks(v: PlanView): (Block | null)[] {
  const g = flowGraph(v.plan.flow)
  const { endpoint, items } = v.plan.contract
  return [
    g.nodes.length === 0 ? null : {
      key: 'flow', title: 'How the parts talk',
      rows: g.nodes.flatMap((n): Row[] => [
        { mark: n.new === true ? 'yours' : 'todo', text: bare(n.name), right: n.step === null ? '' : `step ${n.step}`, sub: [n.kind, n.new === null ? '' : n.new ? 'new' : 'already here'].filter(Boolean).join(' · ') },
        ...v.plan.flow.edges.filter(e => e.from === n.name).map((e): Row => ({ tag: ' →', text: bare(e.to), sub: bare(e.label) })),
      ]),
    },
    endpoint.path === '' && items.length === 0 ? null : {
      key: 'contract', title: 'Agreements between parts',
      rows: [...(endpoint.path === '' ? [] : [{ tag: endpoint.method, text: bare(endpoint.path) }]), ...items.map((i): Row => ({ mark: 'todo', text: bare(i.text), sub: [bare(i.label), i.side].filter(Boolean).join(' · ') }))],
    },
  ]
}

// The requirements nothing tests, no step builds, and, once there is a proof, how each one stands.
function requirementBlocks(v: PlanView, t: Snapshot | null): (Block | null)[] {
  const checked = verifiedBy(v)
  const missing = v.requirements.filter(r => !v.plan.steps.some(s => s.requirements.includes(Number(r.n))))
  const verdicts = t?.proof?.verdicts ?? []
  const stands = t && t.proof ? v.requirements.map(r => ({ r, s: requirementState(r.n, t.checks, verdicts) })) : []
  const WORD = { pass: 'met', fail: 'not met', open: 'not proved yet', none: 'no check' } as const
  const MARKS = { pass: 'done', fail: 'stopped', open: 'todo', none: 'yours' } as const
  return [
    missing.length === 0 ? null : { key: 'gaps', title: 'No step builds these', isCard: true, rows: missing.map((r): Row => ({ tag: `R${r.n}`, text: r.title })) },
    stands.length === 0 ? null : {
      key: 'stands', title: 'How each one stands', right: `${stands.filter(x => x.s.state === 'pass').length} of ${stands.length} met`,
      rows: stands.map(({ r, s }): Row => ({ mark: MARKS[s.state], text: `${r.n}  ${r.title}`, right: WORD[s.state], ...(s.verdict && s.verdict.verdict !== 'MET' ? { sub: bare(s.verdict.evidence) } : {}) })),
      note: t?.isProofStale ? 'The code changed after this proof.' : '',
    },
    v.plan.tests.length + v.plan.coverage.length === 0 ? null : {
      key: 'checked', title: 'How each one is checked',
      rows: v.requirements.map((r): Row => {
        const c = checked.find(x => x.n === Number(r.n))
        const names = (c?.tests ?? []).map(x => bare(x.name)).filter(Boolean)
        const sub = names.length > 0 ? names.join(' · ') : bare(c?.checks ?? '')
        return { mark: sub === '' ? 'yours' : 'todo', text: `${r.n}  ${r.title}`, sub: sub === '' ? 'the plan names no check' : sub, right: names.length > 0 ? plural(names.length, 'test') : '' }
      }),
    },
  ]
}

const testRow = (x: ReturnType<typeof testRows>[number]): Row => ({
  mark: 'todo', text: bare(x.name) || bare(x.asserts), right: [reqsWord(x.reqs), stepsWord(x.steps)].filter(Boolean).join(' · '),
  sub: [bare(x.name) === '' ? '' : bare(x.asserts), bare(x.whyFails) === '' ? '' : `Fails if: ${bare(x.whyFails)}`].filter(Boolean).join(' '),
})

function testBlocks(v: PlanView): (Block | null)[] {
  const rows = testRows(v).filter(x => bare(x.name) !== '' || bare(x.asserts) !== '')
  const files = [...new Set(rows.map(x => x.file))]
  return files.map((f, i): Block => ({ key: `tests-${i}`, title: f === '' ? 'Tests' : f, right: plural(rows.filter(x => x.file === f).length, 'test'), rows: rows.filter(x => x.file === f).map(testRow) }))
}

// The planned files by folder, with the steps that touch each. `D` marks a planned delete before files.tsv has it.
function fileBlocks(v: PlanView): (Block | null)[] {
  const files = plannedFiles(v)
  const folder = (p: string) => p.slice(0, p.lastIndexOf('/') + 1)
  return [
    ...[...new Set(files.map(f => folder(f.path)))].sort().map((d, i): Block => ({
      key: `folder-${i}`, title: d === '' ? 'The top folder' : d.slice(0, -1),
      rows: files.filter(f => folder(f.path) === d).map((f): Row => ({
        tag: (fileMark(f.path, v.files) || (f.deleted ? 'D' : '·')).split(' ')[0] ?? '·', text: f.path.slice(d.length),
        right: stepsWord(v.plan.steps.filter(s => s.files.some(x => x.path === f.path)).map(s => s.n)),
      })),
    })),
    { key: 'files-open', title: 'What each file holds now', rows: [], buttons: [{ label: 'Open Files', press: { kind: 'panel', id: 'quorum-files' } }], note: v.files === null ? '' : 'A new · M edited · D deleted · ? not recorded yet' },
  ]
}

function riskBlocks(v: PlanView): (Block | null)[] {
  const rows = v.plan.risks.map((r): Row => ({ mark: 'yours', text: bare(r.text.replace(/\s*\(steps? \d+(?:, \d+)*\)(\.?)$/, '$1')), right: stepsWord(r.steps) }))
  return [rows.length === 0 ? null : { key: 'risks', title: 'What could go wrong', right: String(rows.length), rows }, listed('lessons', 'Lessons from earlier tasks', v.plan.lessons)]
}

// Each draft with what its reviewers kept, and what the next one changed for it. A point is ticked once a later
// draft's changes name its ID.
function reviewBlocks(v: PlanView, p: TaskPage | null, planRounds: number): (Block | null)[] {
  const rounds = (p?.drafts ?? []).map(d => ({ n: d.n, survivors: d.kept }))
  const h = planHistory(v, rounds, planRounds)
  const answered = new Map<string, number>()
  for (const r of h) for (const id of r.changes.flatMap(c => c.answers.map(a => a.id))) if (!answered.has(`${r.n - 1}:${id}`)) answered.set(`${r.n - 1}:${id}`, r.n)
  return h.flatMap(r => {
    const kept = r.findings.map((f): Row => {
      const by = f.id === undefined ? undefined : answered.get(`${r.n}:${f.id}`)
      return {
        mark: by === undefined ? 'yours' : 'done', text: bare(f.title), right: f.id ?? '',
        sub: [f.tag === 'IMPORTANT' ? 'important' : f.tag === 'NIT' ? 'small' : 'there before', by === undefined ? '' : `answered in draft ${by}`, f.confidence === null ? '' : `${f.confidence} sure`].filter(Boolean).join(' · '),
      }
    })
    return [
      r.changes.length === 0 ? null : { key: `changes-${r.n}`, title: `From draft ${r.n - 1} to draft ${r.n}`, rows: r.changes.map((c): Row => ({ mark: 'done', text: bare(c.text.replace(/\s*\(answers [^()]*\)\.?$/, '')), right: c.answers.map(a => a.id).join(' ') })) },
      r.n > planRounds ? null : {
        key: `draft-${r.n}`, title: `Draft ${r.n}`, right: r.review === 'unreviewed' ? 'not read to the end yet' : plural(kept.length, 'point'), rows: kept,
        note: r.review !== 'unreviewed' && kept.length === 0 ? 'Its reviewers kept nothing to fix.' : r.review === 'unreviewed' ? 'Its reviewers are still reading, or haven’t started.' : '',
      },
    ]
  })
}

// How far to trust the draft: whether it was read, whether every requirement has a step and a check, and its risks.
export function trustBlock(v: PlanView, p: TaskPage | null, planRounds: number): Block {
  const drafts = Array.from({ length: Math.max(0, planRounds) }, (_, i) => i + 1).map((n): Row => {
    const d = p?.drafts.find(x => x.n === n)
    if (!d || d.kept === null) return { mark: 'yours', text: `Draft ${n} hasn’t been fully read` }
    const kept = planHistory(v, [{ n, survivors: d.kept }], n).find(r => r.n === n)?.findings ?? []
    const important = kept.filter(f => f.tag === 'IMPORTANT').length
    return { mark: important > 0 && n === planRounds ? 'yours' : 'done', text: `Draft ${n} was read`, right: plural(kept.length, 'point'), ...(kept.length > 0 ? { sub: `${important} important, ${kept.length - important} small` } : {}) }
  })
  const covered = v.requirements.filter(r => v.plan.steps.some(s => s.requirements.includes(Number(r.n))))
  const unchecked = v.plan.tests.length + v.plan.coverage.length === 0 ? [] : verifiedBy(v).filter(x => x.tests.length === 0 && bare(x.checks) === '')
  return {
    key: 'trust', title: 'Can you trust this draft?', rows: [
      ...(drafts.length > 0 ? drafts : [{ mark: 'yours', text: 'Nobody has read it yet' } as Row]),
      ...(v.requirements.length === 0 ? [] : [{ mark: covered.length === v.requirements.length ? 'done' : 'yours', text: covered.length === v.requirements.length ? 'Every requirement has a step' : 'A requirement has no step', right: `${covered.length} of ${v.requirements.length}` } as Row]),
      ...(unchecked.length === 0 ? [] : [{ mark: 'yours', text: `${plural(unchecked.length, 'requirement')} without a check`, right: reqsWord(unchecked.map(x => x.n)) } as Row]),
      ...(v.plan.risks.length === 0 ? [] : [{ mark: 'yours', text: plural(v.plan.risks.length, 'risk'), right: 'on Risks' } as Row]),
    ],
  }
}

// Each step as built, being built or waiting, with its commit and time from the task's record.
function progressBlocks(v: PlanView, t: Snapshot, p: TaskPage | null): (Block | null)[] {
  const last = new Map((p?.record ?? []).filter(r => r.kind === 'step').map(r => [r.fields[0] ?? '', r]))
  const isAll = t.status !== 'BUILDING' || (t.builtList.length === 0 && t.hasBuildProof)
  const now = isAll ? null : v.plan.steps.find(s => !t.builtList.includes(s.n))?.n ?? null
  const built = v.plan.steps.filter(s => isAll || t.builtList.includes(s.n)).length
  const approved = /^\d{4}-\d\d-\d\d/.exec(t.planApproved)?.[0]
  const change = (n: number) => v.plan.deviations.filter(d => new RegExp(`\\bstep ${n}\\b`, 'i').test(d)).length
  return [
    {
      key: 'built', title: 'Steps', right: `${built} of ${v.plan.steps.length} built`,
      rows: v.plan.steps.map((s): Row => {
        const [, sha = '', , checks = '', secs = ''] = last.get(String(s.n))?.fields ?? []
        const isBuilt = isAll || t.builtList.includes(s.n)
        return {
          mark: isBuilt ? 'done' : s.n === now ? 'working' : 'todo', text: `${s.n}  ${s.title}`, right: /^[0-9a-f]{7,}$/.test(sha) ? sha.slice(0, 7) : '',
          sub: [/^\d+$/.test(secs) ? span(Number(secs) * 1000) : '', isBuilt && checks !== '' && checks !== 'pass' ? 'its checks are not confirmed' : '', change(s.n) > 0 ? `${plural(change(s.n), 'change')} of plan` : ''].filter(Boolean).join(' · '),
        }
      }),
      note: approved ? `You approved this plan on ${approved}.` : '',
    },
  ]
}

function differentBlocks(v: PlanView, t: Snapshot, p: TaskPage | null): (Block | null)[] {
  const planned = plannedFiles(v).map(f => f.path)
  const extra = t.files?.files.filter(f => f.added !== null && !planned.includes(f.path)) ?? []
  const isBuilt = t.status !== 'BUILDING'
  const skipped = isBuilt && t.files ? planned.filter(x => !t.files?.files.some(f => f.path === x && f.added !== null)) : []
  return [
    listed('left', 'Where it left the plan', v.plan.deviations),
    extra.length === 0 ? null : { key: 'extra', title: 'Changed, but not in the plan', right: plural(extra.length, 'file'), rows: capped(extra.map((f): Row => ({ tag: f.letter, text: f.path })), 12, 'in Files') },
    skipped.length === 0 ? null : { key: 'skipped', title: 'Planned, but not changed', right: plural(skipped.length, 'file'), rows: skipped.map((text): Row => ({ mark: 'todo', text })) },
    (p?.notChecked.length ?? 0) === 0 ? null : { key: 'unchecked', title: 'What the builder couldn’t check', rows: (p?.notChecked ?? []).map((n): Row => ({ mark: 'yours', text: n.text, right: /^\d+$/.test(n.step) ? `step ${n.step}` : '' })) },
  ]
}

export type PlanPage = { id: PlanPageId; title: string; count: string; blocks: Block[] }

// The panel's pages in order, with only those that have something to show. Summary, Steps and Requirements always
// show for a plan that has them, since the pane draws part of each.
export function planPages(v: PlanView, t: Snapshot | null, page: TaskPage | null): PlanPage[] {
  const mine = t?.slug === v.slug ? t : null
  const p = page?.slug === v.slug ? page : null
  const isAgreed = mine !== null && !isAgreeing(mine.status)
  const rounds = mine?.planRounds ?? 0
  const at = (id: PlanPageId, blocks: (Block | null)[], count = 0): PlanPage => ({ id, title: TITLE[id], count: count > 0 ? String(count) : '', blocks: filled(blocks) })
  const all: PlanPage[] = [
    ...(mine && isAgreed ? [at('progress', progressBlocks(v, mine, p), v.plan.steps.length)] : []),
    at('summary', [listed('unlocks', 'Approving it would unlock', v.plan.checksChanges), trustBlock(v, p, rounds)]),
    ...(mine && isAgreed ? [at('different', differentBlocks(v, mine, p), v.plan.deviations.filter(d => !isNothing(d)).length)] : []),
    at('order', orderBlocks(v), v.plan.steps.length),
    at('steps', [], v.plan.steps.length),
    at('parts', partsBlocks(v)),
    at('requirements', requirementBlocks(v, mine), v.requirements.length),
    at('tests', testBlocks(v), testRows(v).length),
    at('files', fileBlocks(v), plannedFiles(v).length),
    at('risks', riskBlocks(v), v.plan.risks.length),
    at('docs', [listed('docs', 'What it will write, and where', v.plan.docs)], v.plan.docs.filter(d => !isNothing(d)).length),
    at('promises', [listed('accessibility', 'Accessibility', v.plan.accessibility), listed('security', 'Security', v.plan.security), listed('checks', 'Checks it would unlock', v.plan.checksChanges)]),
    at('review', reviewBlocks(v, p, rounds)),
  ]
  return all.filter(x => x.blocks.length > 0 || x.id === 'steps' || (x.id === 'requirements' && v.requirements.length > 0))
}

// The page to show: the one the person pressed while the plan was in the same part of its life, else the first.
export const pageKey = (v: PlanView, t: Snapshot | null) => `${v.slug}:${t && !isAgreeing(t.status) ? 'build' : 'plan'}`
export function shownPage(pages: PlanPage[], picked: { key: string; page: string } | null, key: string): PlanPage | undefined {
  return (picked?.key === key ? pages.find(x => x.id === picked.page) : undefined) ?? pages[0]
}

// What a step says to do: its bullets that aren't fields, each with its own sub-bullets, in plain text. plan.html
// leaves these out. A fence, a comment, and the lines of a field are skipped.
export function stepWork(plan: string, steps: { n: number; from: number; to: number }[]): TaskPage['work'] {
  const all = plan.split('\n')
  return steps.flatMap(s => {
    const items: { text: string; depth: number }[] = []
    let isFenced = false
    let isComment = false
    let isField = false
    let base = -1
    for (const l of all.slice(s.from, s.to)) {
      if (/^\s*(```|~~~)/.test(l)) { isFenced = !isFenced; continue }
      if (isFenced) continue
      if (isComment) { isComment = !l.includes('-->'); continue }
      if (/^\s*<!--/.test(l)) { isComment = !l.includes('-->'); continue }
      const m = /^(\s+)[-*] (.*)$/.exec(l)
      if (m) {
        const depth = (m[1] ?? '').length
        if (base < 0) base = depth
        if (depth <= base) isField = /^\**(Why|Depends on|Reuses|Convention|Trade-off|Commit|Kind|Sketch|Diff)\**:/.test(m[2] ?? '')
        if (!isField) items.push({ text: m[2] ?? '', depth: depth > base ? 1 : 0 })
      } else if (!isField && l.trim() !== '' && items.length > 0) {
        const at = items[items.length - 1]
        if (at) at.text += ` ${l.trim()}`
      } else if (!isField && l.trim() !== '') items.push({ text: l.trim(), depth: 0 })
    }
    const lines = items.map(i => ({ text: bare(i.text.replace(/<!--[\s\S]*?-->/g, ' ')), depth: i.depth })).filter(i => i.text !== '')
    return lines.length === 0 ? [] : [{ step: s.n, lines }]
  })
}

// A step's part of the other pages, for its open detail: what would prove it, and its risks.
export function stepParts(v: PlanView, n: number): Block[] {
  const tests = testRows(v).filter(x => x.steps.includes(n) && (bare(x.name) !== '' || bare(x.asserts) !== ''))
  const risks = v.plan.risks.filter(r => r.steps.includes(n))
  return filled([
    risks.length === 0 ? null : { key: 'risk', title: 'Risk here', rows: risks.map((r): Row => ({ mark: 'yours', text: bare(r.text.replace(/\s*\(steps? \d+(?:, \d+)*\)(\.?)$/, '$1')) })) },
    tests.length === 0 ? null : { key: 'proof', title: 'How we’ll know it works', rows: tests.map(x => ({ ...testRow(x), right: reqsWord(x.reqs) })) },
  ])
}
