// Which page the Quorum and Files panels show, and reading the ones that aren't the task's.

import type { EngineInterface } from 'claude-code'
import type { PanelPage } from '../../../types'
import { gitPaths } from '../read/files'
import { readHome } from '../read/home'
import { updateFilesView, updateHome, updatePanelPage } from '../state/atoms'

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

// A press that goes to another page: the page first, so the press shows at once, then what it holds.
export async function showPage($: EngineInterface, page: PanelPage): Promise<void> {
  await updatePanelPage($, () => page).catch(() => undefined)
  if (page !== 'task') await loadHome($)
}

// Open a file's own page in the Files panel, by its `<slug>\t<path>`; '' goes back to the list it was opened from.
export async function showFile($: EngineInterface, key: string): Promise<void> {
  await updateFilesView($, v => ({ ...v, file: key })).catch(() => undefined)
}
