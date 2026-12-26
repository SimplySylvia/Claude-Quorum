// The Quorum panel's pages for a map, a review and a research report, each read when it is opened and while it shows.

import type { EngineInterface } from 'claude-code'
import type { ReadingPage, Review } from '../../../types'
import { mapBlocks, parseUnclear, researchBlocks, reviewBlocks, reviewTitle } from '../model/reading-pages'
import { reviewReport } from '../model/review-page'
import { plain, plural } from '../model/plan-md.js'
import { stripControls } from '../model/run'
import { isReviewId } from '../model/task'
import { parseLater } from '../model/task-page'
import { readFiles, readOr } from './files'
import { readMap } from './map'
import { REVIEW_FILES } from './reviews'

// The intent or question as one line, without comments, headings or its first line when that says where it came from.
const oneLine = (text: string) => plain(text.replace(/<!--[\s\S]*?-->/g, ' ').split(/\r?\n/).filter(l => !/^#/.test(l)).join(' ')).replace(/\s+/g, ' ').trim()

async function mapPage($: EngineInterface, root: string, sessionRoot: string, slug: string): Promise<Omit<ReadingPage, 'page'> | null> {
  const m = await readMap($, root, slug, sessionRoot, false)
  if (!m) return null
  const later: { text: string; from: string }[] = []
  for (const run of m.runs) {
    const dir = `${root}/.tasks/${run.slug}/blind`
    for (const e of (await $.fs.list(dir).catch(() => [])).filter(x => /^(early-)?triage-\d+\.md$/.test(x.name))) {
      for (const text of parseLater((await readOr($, `${dir}/${e.name}`)) ?? '')) if (!later.some(l => l.text === text)) later.push({ text, from: run.slug })
    }
  }
  return { title: m.title || slug, sub: 'Map', blocks: mapBlocks(m, { unclear: parseUnclear((await readOr($, `${root}/.tasks/map-${slug}/map.md`)) ?? ''), later }) }
}

async function researchPage($: EngineInterface, root: string, slug: string): Promise<Omit<ReadingPage, 'page'> | null> {
  const dir = `${root}/.tasks/research-${slug}`
  const question = await readOr($, `${dir}/question.md`)
  const report = await readOr($, `${dir}/research.md`)
  const names = (await $.fs.list(`${dir}/research`).catch(() => [])).map(e => e.name).filter(n => /^[\w-]+\.md$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  if (question === null && report === null && names.length === 0) return null
  const files = await Promise.all(names.map(async name => ({ name, text: (await readOr($, `${dir}/research/${name}`)) ?? '' })))
  const asked = oneLine(question ?? '') || slug
  return { title: asked, sub: 'Research', blocks: researchBlocks({ slug, question: asked, report, files, hasEvidence: await $.fs.exists(`${dir}/evidence.md`) }) }
}

async function reviewPage($: EngineInterface, root: string, sessionRoot: string, id: string, reviews: Review[]): Promise<Omit<ReadingPage, 'page'> | null> {
  const r = reviews.find(x => x.id === id)
  if (!r || !isReviewId(id)) return null
  const dir = `${root}/.tasks/${id}`
  const files = r.run > 0 ? await readFiles($, `${dir}/run-${r.run}`, [...REVIEW_FILES, 'out-of-scope.md']) : {}
  const replies = Object.fromEntries(Object.entries(files).filter(([f]) => !['votes.md', 'survivors.md', 'out-of-scope.md'].includes(f)).map(([f, text]) => [f.replace(/\.md$/, ''), text ?? '']))
  const report = r.run > 0 ? reviewReport({ n: r.run, survivors: files['survivors.md'] ?? null, votes: files['votes.md'] ?? '', outOfScope: files['out-of-scope.md'] ?? '', replies }, [sessionRoot, root]) : null
  // intent.md's first line says where the words came from.
  const intent = oneLine(((await readOr($, `${dir}/intent.md`)) ?? '').split(/\r?\n/).slice(1).join('\n'))
  return { title: reviewTitle(id), sub: ['Review', r.risk ? `${r.risk.toLowerCase()} risk` : '', plural(r.run, 'run')].filter(Boolean).join(' · '), blocks: reviewBlocks(r, report, intent.length > 400 ? `${intent.slice(0, 399)}…` : intent) }
}

// The page `page` names, `map:<slug>`, `research:<slug>` or `review:<id>`; null when its folder is gone or the name
// couldn't be one.
export async function readReadingPage($: EngineInterface, root: string, sessionRoot: string, page: string, reviews: Review[]): Promise<ReadingPage | null> {
  const [kind = '', name = ''] = [page.slice(0, page.indexOf(':')), page.slice(page.indexOf(':') + 1)]
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) return null
  const got = kind === 'map' ? await mapPage($, root, sessionRoot, name) : kind === 'research' ? await researchPage($, root, name) : kind === 'review' ? await reviewPage($, root, sessionRoot, name, reviews) : null
  return got && { page, ...got, title: stripControls(got.title) }
}
