// Reading .tasks/ and git's own files: where they are, which task the session is on, and a folder's files.

import type { EngineInterface } from 'claude-code'
import { isSessionId } from '../model/map'
import { absPath, branchFromHead, packedRef, slugFromHead } from '../model/task'
import type { RailFiles } from '../model/task'

export function readOr($: EngineInterface, path: string) {
  return $.fs.read(path).catch(() => null)
}

// The session's git dir, and the root whose .tasks/ it uses (bin/quorum-active-task --root, except in a session opened
// on a non-git folder above the repo: there the helper may take the cwd's repo and this keeps that folder): for a
// linked worktree, whose .git is a file naming its git dir and whose commondir leads to the main one, the main working
// tree. Git for Windows names the git dir as `C:/…`, which is absolute too.
export async function gitPaths($: EngineInterface, root: string): Promise<{ gitdir: string; tasksRoot: string; isLinked: boolean }> {
  const pointer = /^gitdir:\s*(.+)$/m.exec((await readOr($, `${root}/.git`)) ?? '')?.[1]?.trim()
  if (!pointer) return { gitdir: `${root}/.git`, tasksRoot: root, isLinked: false }
  const gitdir = absPath(pointer, root)
  const common = ((await readOr($, `${gitdir}/commondir`)) ?? '').trim()
  const main = common ? absPath(common, gitdir) : ''
  return main.endsWith('/.git') ? { gitdir, tasksRoot: main.slice(0, -'/.git'.length), isLinked: true } : { gitdir, tasksRoot: root, isLinked: false }
}

// The slug bin/quorum-active-task would print, with the same exception: a feat/ or fix/ branch with a task folder,
// then, for a valid session id, this session's pointer (.tasks/.active-sessions/<id>) and never .tasks/.active, else
// .tasks/.active. Both belong to the main working tree, so a linked worktree never falls back to them. `root` is the
// session's project root, which follows the session into a worktree; `session` is the session's id.
export async function activeSlug(
  $: EngineInterface, root: string, session: string,
): Promise<{ slug: string; branch: string; head: string; tasksRoot: string }> {
  const { gitdir, tasksRoot, isLinked } = await gitPaths($, root)
  const headFile = (await readOr($, `${gitdir}/HEAD`)) ?? ''
  const branch = branchFromHead(headFile)
  const head = await headCommit($, gitdir, headFile, branch)
  const fromBranch = slugFromHead(headFile)
  if (fromBranch && (await $.fs.exists(`${tasksRoot}/.tasks/${fromBranch}/state.md`))) return { slug: fromBranch, branch, head, tasksRoot }
  const pointer = isSessionId(session) ? `.active-sessions/${session}` : '.active'
  const active = isLinked ? ''
    : ((await readOr($, `${tasksRoot}/.tasks/${pointer}`)) ?? '').split('\n')[0]?.trim() ?? ''
  return { slug: /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(active) ? active : '', branch, head, tasksRoot }
}

// HEAD's commit: detached, the branch's loose ref, or packed-refs; a worktree's refs live in its commondir.
export async function headCommit($: EngineInterface, gitdir: string, headFile: string, branch: string): Promise<string> {
  if (/^[0-9a-f]{40}\s*$/.test(headFile)) return headFile.trim()
  if (!branch) return ''
  const common = ((await readOr($, `${gitdir}/commondir`)) ?? '').trim()
  const dirs = [gitdir, ...(common ? [common.startsWith('/') ? common : `${gitdir}/${common}`] : [])]
  for (const dir of dirs) {
    const loose = ((await readOr($, `${dir}/refs/heads/${branch}`)) ?? '').trim()
    if (/^[0-9a-f]{40}$/.test(loose)) return loose
    const packed = packedRef((await readOr($, `${dir}/packed-refs`)) ?? '', `refs/heads/${branch}`)
    if (packed) return packed
  }
  return ''
}

// The files among `names` under `dir` that exist, by name.
export async function readFiles($: EngineInterface, dir: string, names: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const name of names) {
    const text = await readOr($, `${dir}/${name}`)
    if (text !== null) out[name] = text
  }
  return out
}

// The rail's markers in a task folder that no other reader returns (task.ts railMarks): whether simplify.md and
// .blind-mode-active exist, whether review/ holds a pending-<n>.md, and whether pr.md holds text that isn't blank.
export async function railFiles($: EngineInterface, dir: string): Promise<Pick<RailFiles, 'hasSimplify' | 'hasBlindMarker' | 'hasPendingReview' | 'isPrDrafted'>> {
  return {
    hasSimplify: await $.fs.exists(`${dir}/simplify.md`),
    hasBlindMarker: await $.fs.exists(`${dir}/.blind-mode-active`),
    hasPendingReview: (await $.fs.list(`${dir}/review`).catch(() => [])).some(e => /^pending-\d+\.md$/.test(e.name)),
    isPrDrafted: ((await readOr($, `${dir}/pr.md`)) ?? '').trim() !== '',
  }
}
