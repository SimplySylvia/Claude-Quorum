// Writing the person's comments on files: saved to .tasks/<slug>/comments.tsv, and put in the prompt for them to send.

import type { EngineInterface } from 'claude-code'
import type { FileComment } from '../../../types'
import { commentsText, entryOf, parseComments, parseEntry, sendText, sentIn } from '../model/comments'
import { isRepoPath } from '../model/diff'
import { stripControls } from '../model/run'
import { gitPaths, readOr } from '../read/files'
import { getComments, getTask, updateComments } from '../state/atoms'
import { memory } from '../state/memory'
import { codeTreeOf } from './diffs'
import { redraw } from './redraw'

async function fileOf($: EngineInterface, slug: string): Promise<string> {
  const { tasksRoot } = await gitPaths($, await $.session.root())
  return `${tasksRoot}/.tasks/${slug}/comments.tsv`
}

// Read the task's comments again. A read from before a save doesn't undo what the save left on show.
export async function loadComments($: EngineInterface, slug: string): Promise<void> {
  const savesAt = memory.commentSaves
  const list = slug === '' ? [] : parseComments((await readOr($, await fileOf($, slug))) ?? '')
  if (memory.commentSaves === savesAt) await updateComments($, () => ({ slug, list }))
}

// Change the comments of task `slug`, one change at a time, from the file as it is now. A file that is there and can't
// be read is never written over.
function change($: EngineInterface, slug: string, next: (all: FileComment[]) => FileComment[]): Promise<void> {
  const run = memory.commentQueue.then(async () => {
    const path = await fileOf($, slug)
    const text = await $.fs.read(path).catch(async (err: unknown) => {
      if (await $.fs.exists(path)) throw err
      return ''
    })
    const list = next(parseComments(text))
    const after = commentsText(list)
    if (after !== text) await $.fs.write(path, after)
    memory.commentSaves++
    await updateComments($, was => (was.slug === slug || was.slug === '' ? { slug, list } : was))
  })
  memory.commentQueue = run.catch(() => undefined)
  return run
}

const partsOf = (key: string) => ({ slug: key.slice(0, key.indexOf('\t')), path: key.slice(key.indexOf('\t') + 1) })
const messageOf = (err: unknown) => stripControls(err instanceof Error ? err.message : String(err))

// Save what the person typed on the file `key` (`<slug>\t<path>`): a new comment, or the one being edited. The line's
// own text is kept with it, so the comment still says which line it meant once the numbers move. A failure keeps the
// words in the box with the reason. Never throws.
export async function saveComment($: EngineInterface, key: string, typed: string): Promise<void> {
  const { slug, path } = partsOf(key)
  const { line, text } = parseEntry(typed)
  try {
    const t = await getTask($)
    if (text === '') return
    if (t?.slug !== slug || !isRepoPath(path)) throw new Error('this task is no longer on show')
    const editing = memory.commentEdits[key] ?? 0
    const quote = line === 0 ? '' : ((await readOr($, `${await codeTreeOf($, t)}/${path}`)) ?? '').split(/\r?\n/)[line - 1]?.trim().slice(0, 200) ?? ''
    await change($, slug, all => {
      const old = all.find(c => c.n === editing && c.sent === 0)
      return old
        ? all.map(c => (c === old ? { ...c, line, quote, text } : c))
        : [...all, { n: Math.max(0, ...all.map(c => c.n)) + 1, sent: 0, path, line, quote, text }]
    })
    delete memory.commentDrafts[key]
    delete memory.commentErrors[key]
    delete memory.commentEdits[key]
  } catch (err) {
    memory.commentDrafts[key] = typed
    memory.commentErrors[key] = messageOf(err)
  }
  redraw($)
}

// Put a comment's words back in its file's box, to change them.
export function editComment($: EngineInterface, key: string, c: FileComment): void {
  memory.commentDrafts[key] = entryOf(c)
  memory.commentEdits[key] = c.n
  redraw($)
}

// Take a comment back before it is sent.
export async function removeComment($: EngineInterface, key: string, n: number): Promise<void> {
  try {
    await change($, partsOf(key).slug, all => all.filter(c => c.n !== n || c.sent > 0))
    if (memory.commentEdits[key] === n) {
      delete memory.commentEdits[key]
      delete memory.commentDrafts[key]
    }
    delete memory.commentErrors[key]
  } catch (err) {
    memory.commentErrors[key] = messageOf(err)
  }
  redraw($)
}

// Put every comment not sent yet in the prompt. It never sends: the person reads it and presses Enter.
export async function fillComments($: EngineInterface): Promise<void> {
  const { slug, list } = await getComments($)
  const draft = (await $.prompt.read().catch(() => null))?.text ?? ''
  const text = sendText(slug, list, draft)
  if (text !== '') await $.prompt.fill({ text, cursor: text.length }).catch(() => undefined)
}

// After a prompt entered: the comments it held are sent. A save that fails leaves them unsent, so the panel offers
// them again.
export async function noteSent($: EngineInterface, prompt: string): Promise<void> {
  const { slug, list } = await getComments($)
  const sent = sentIn(slug, list, prompt)
  if (sent.length === 0) return
  const now = await $.clock.now()
  await change($, slug, all => all.map(c => (sent.includes(c.n) && c.sent === 0 ? { ...c, sent: now } : c))).catch(() => undefined)
}
