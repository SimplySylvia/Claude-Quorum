// Which page the Quorum and Files panels show, and reading the ones that aren't the task's.

import type { EngineInterface } from 'claude-code'
import type { PanelPage } from '../../../types'
import { drawsDiffs } from '../model/diff'
import { gitPaths } from '../read/files'
import { readHome } from '../read/home'
import { readReadingPage } from '../read/reading-pages'
import { getDiffOpen, getPanelPage, getReviews, getTask, updateFilesView, updateHome, updatePanelPage, updateReadingPage } from '../state/atoms'
import { canDiff, pressDiff } from './diffs'

// Read the home page again. Never throws: the page keeps what it last held.
export async function loadHome($: EngineInterface): Promise<void> {
  try {
    const { tasksRoot } = await gitPaths($, await $.session.root())
    const home = await readHome($, tasksRoot)
    await updateHome($, () => home)
  } catch {
    // The dashboard only watches: the next refresh reads it again.
  }
}

// Read the map, review or research page on show again. One whose folder is gone goes back to the home page.
export async function loadReading($: EngineInterface): Promise<void> {
  const page = await getPanelPage($)
  if (!page.includes(':')) return
  try {
    const root = await $.session.root()
    const { tasksRoot } = await gitPaths($, root)
    const got = await readReadingPage($, tasksRoot, root, page, await getReviews($))
    if (got) await updateReadingPage($, () => got)
    // The person may have gone on meanwhile.
    else await updatePanelPage($, now => (now === page ? 'home' : now))
  } catch {
    // The dashboard only watches: the next refresh reads it again.
  }
}

// A press that goes to another page: the page first, so the press shows at once, then what it holds.
export async function showPage($: EngineInterface, page: PanelPage): Promise<void> {
  await updatePanelPage($, () => page).catch(() => undefined)
  if (page.includes(':')) await loadReading($)
  if (page !== 'task') await loadHome($)
}

// Open a file's own page in the Files panel, by its `<slug>\t<path>`, with its diff open where one can be drawn; '' goes
// back to the list it was opened from.
export async function showFile($: EngineInterface, key: string, surface = ''): Promise<void> {
  await updateFilesView($, v => ({ ...v, file: key })).catch(() => undefined)
  const t = await getTask($)
  const path = key.slice(key.indexOf('\t') + 1)
  const file = t && key.startsWith(`${t.slug}\t`) ? t.files?.files.find(f => f.path === path) ?? null : null
  if (t && drawsDiffs(surface) && canDiff(file, t.files?.base ?? '') && (await getDiffOpen($)) !== key) await pressDiff($, key, `${t.slug}:tree:${path}`, file).catch(() => undefined)
}
