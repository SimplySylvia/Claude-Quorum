// The files the person marked as read in the Files panel, and which of them changed since.

import type { EngineInterface } from 'claude-code'
import type { ReadMark, ReadMarks } from '../../../types'
import { isRepoPath } from '../model/diff'
import { hashOf } from '../model/files-page'
import { readOr } from '../read/files'
import { getFilesRead, getTask, updateFilesRead } from '../state/atoms'
import { codeTreeOf } from './diffs'

// The file as it is now: a deleted one is an empty text with no time.
async function stampOf($: EngineInterface, at: string): Promise<{ mtime: number; hash: string }> {
  const mtime = await $.fs.stat(at).then(s => s.mtimeMs, () => 0)
  return { mtime, hash: hashOf((await readOr($, at)) ?? '') }
}

const pathOf = (key: string) => key.slice(key.indexOf('\t') + 1)

// Mark a file of the task on show as read, or take the mark back.
export async function markRead($: EngineInterface, key: string, isRead: boolean): Promise<void> {
  const t = await getTask($)
  if (!t || !key.startsWith(`${t.slug}\t`) || !isRepoPath(pathOf(key))) return
  const mark: ReadMark | null = isRead ? { ...(await stampOf($, `${await codeTreeOf($, t)}/${pathOf(key)}`)), isChanged: false } : null
  await updateFilesRead($, all => {
    const { [key]: _, ...rest } = all
    return mark ? { ...rest, [key]: mark } : rest
  })
}

// Look at the marked files again. A file's text is read only when its time moved, and a mark on a file the change no
// longer holds stays, in case it comes back.
export async function checkRead($: EngineInterface): Promise<void> {
  const t = await getTask($)
  const all = await getFilesRead($)
  const mine = t ? Object.entries(all).filter(([k]) => k.startsWith(`${t.slug}\t`)) : []
  if (!t || mine.length === 0) return
  const tree = await codeTreeOf($, t)
  const moved: ReadMarks = {}
  for (const [k, was] of mine) {
    const at = `${tree}/${pathOf(k)}`
    const mtime = await $.fs.stat(at).then(s => s.mtimeMs, () => 0)
    if (mtime === was.mtime && !was.isChanged) continue
    const isChanged = (await stampOf($, at)).hash !== was.hash
    if (isChanged !== was.isChanged || (!isChanged && mtime !== was.mtime)) moved[k] = { ...was, isChanged, mtime: isChanged ? was.mtime : mtime }
  }
  // A mark taken or taken back meanwhile stays as the person left it.
  if (Object.keys(moved).length > 0) await updateFilesRead($, now => ({ ...now, ...Object.fromEntries(Object.entries(moved).filter(([k, m]) => now[k]?.hash === m.hash)) }))
}
