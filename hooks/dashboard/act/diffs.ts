// The Files tab's diffs, in the terminal and the app: one git run at a time, its result kept, and what an open diff says meanwhile.

import type { EngineInterface } from 'claude-code'
import type { ChangedFile, Snapshot } from '../../../types'
import {
  CACHE_MAX, cleanDiff, DIFF_TIMEOUT_MS, diffArgv, failedText, GIT_ENV, ignoreArgv, pathsOk, REFRESH_MAX_MS,
  rejectedText, untrackedArgv,
} from '../model/diff'
import { branchFromHead } from '../model/task'
import { gitPaths, headCommit, readOr } from '../read/files'
import { getDiffOpen, getTask, updateDiffOpen, updateSections } from '../state/atoms'
import { memory } from '../state/memory'
import type { Cached, DiffOutcome } from '../state/memory'
import { redraw } from './redraw'

// ---- The Files tab's diff on press

// The folder git runs in: the task's worktree (state.md's `worktree`, the task atom's `roots[2]`) while its `.git`
// exists, else the session's root.
export async function codeTreeOf($: EngineInterface, t: Snapshot): Promise<string> {
  const worktree = t.roots[2] ?? ''
  if (worktree !== '' && (await $.fs.stat(`${worktree}/.git`).then(() => true, () => false))) return worktree
  return $.session.root()
}

// HEAD's commit in the code tree `root`, '' when it can't be read.
async function treeHead($: EngineInterface, root: string): Promise<string> {
  const { gitdir } = await gitPaths($, root)
  const headFile = (await readOr($, `${gitdir}/HEAD`)) ?? ''
  return headCommit($, gitdir, headFile, branchFromHead(headFile))
}

// A file's diff as cached: its path and old path, the base, HEAD, and the file's mtime (0 when it has none, as a
// deleted file). Only a row whose paths passed `diffArgv` comes here, so the stat stays inside the code tree.
async function cacheKeyOf($: EngineInterface, tree: string, head: string, base: string, f: ChangedFile): Promise<string> {
  const mtime = await $.fs.stat(`${tree}/${f.path}`).then(s => s.mtimeMs, () => 0)
  return [f.path, f.oldPath, base, head, String(mtime)].join('\t')
}

// A file can show a diff once its list row has line counts and the list has a base.
export const canDiff = (f: ChangedFile | null, base: string): f is ChangedFile => f !== null && f.added !== null && base !== ''

// What an open diff draws, first match first: refused paths; a reopen waiting for its own run; a cached diff; a run
// pending; the last failure; an ignored path; else nothing since the load, so a press loads it.
type DiffView = 'refused' | 'code' | 'loading' | 'press' | 'failed' | 'ignored'
export function diffView(k: string, f: ChangedFile): DiffView {
  const run = memory.diffRun
  const outcome = run.outcomes.get(k)
  if (!pathsOk(f)) return 'refused'
  if (run.reopened.has(k)) return 'loading'
  if (outcome?.kind === 'diff' && run.cache.has(outcome.cacheKey)) return 'code'
  if (run.inFlight === k || run.pressSlot === k || run.queue.includes(k)) return 'loading'
  if (outcome?.kind === 'failed') return 'failed'
  if (outcome?.kind === 'ignored') return 'ignored'
  return 'press'
}

// The cached diff an open diff draws, under view `code`.
function cachedOf(k: string): Cached | null {
  const outcome = memory.diffRun.outcomes.get(k)
  return outcome?.kind === 'diff' ? memory.diffRun.cache.get(outcome.cacheKey) ?? null : null
}

// The one status line an open diff draws, and its row's label repeats: '' for a diff drawn as plain `Code`.
export function diffStatus(k: string, f: ChangedFile): string {
  const view = diffView(k, f)
  if (view === 'refused') return "diff refused: the path isn't inside the repo"
  if (view === 'loading') return 'loading diff…'
  if (view === 'press') return 'press to load the diff'
  if (view === 'ignored') return 'diff refused: the path is ignored'
  if (view === 'failed') {
    const outcome = memory.diffRun.outcomes.get(k)
    return outcome?.kind === 'failed' ? outcome.text : ''
  }
  const diff = cachedOf(k)?.diff
  if (diff && diff.hunks.length === 0) return diff.isBinary ? 'binary file: no diff' : 'no changes against base'
  return memory.diffRun.stale.has(k) ? 'changed since this diff · press to refresh' : ''
}

// Start the next diff run when none is in flight: the press slot's, else the queue's first. Never awaits the run,
// and claims `inFlight` before it starts, so only one runs at a time. A file reopened during its run is redrawn when
// the run ends; when that run set it no result (it found the file closed, or it threw), it runs again, first.
function pump($: EngineInterface): void {
  const run = memory.diffRun
  if (run.inFlight !== '') return
  let k = run.pressSlot
  if (k !== '') run.pressSlot = ''
  else k = run.queue.shift() ?? ''
  if (k === '') return
  run.inFlight = k
  let isSet = false
  void runJob($, k, run).then(x => { isSet = x }).catch(() => undefined).finally(() => {
    if (run !== memory.diffRun) return
    run.inFlight = ''
    if (run.reopened.delete(k)) {
      if (!isSet) {
        run.outcomes.delete(k)
        run.stale.delete(k)
        run.queue.unshift(k)
      }
      redraw($)
    }
    pump($)
  })
}

// Forget diff `k`'s pending work: it leaves the queue, the press slot, the reopened mark and Show all. A run in flight
// still caches its result.
function forgetDiff(k: string): void {
  const run = memory.diffRun
  run.queue = run.queue.filter(x => x !== k)
  if (run.pressSlot === k) run.pressSlot = ''
  run.reopened.delete(k)
  run.full.delete(k)
}

// Close diff `k` as a second press would, its row's fold aside: forgetDiff, then no diff open while it still holds k.
export async function closeDiff($: EngineInterface, k: string): Promise<void> {
  forgetDiff(k)
  await updateDiffOpen($, cur => (cur === k ? '' : cur))
}

// A press on file row `rowKey`, whose diff is `k`. A closed diff opens and closes the one that was open (its
// row keeps its fold), its own row unfolds, and its last result is dropped so it reads `loading diff…` until its run
// ends (a cached diff needs no git); a refused path asks for nothing, and a reopen during the file's own run waits for
// that run. An open one that reads `press to load the diff`, a failure, or the stale line is asked for again, the row
// staying unfolded. Any other open diff closes (closeDiff) and its row folds.
export async function pressDiff($: EngineInterface, k: string, rowKey: string, f: ChangedFile): Promise<void> {
  const run = memory.diffRun
  const view = diffView(k, f)
  const ask = () => {
    if (run !== memory.diffRun) return
    run.pressSlot = k
    pump($)
    redraw($)
  }
  if ((await getDiffOpen($)) !== k) {
    let was = ''
    await updateDiffOpen($, cur => {
      was = cur
      return k
    })
    if (was !== '' && was !== k) forgetDiff(was)
    await updateSections($, all => ({ ...all, [rowKey]: true }))
    if (view === 'refused' || run !== memory.diffRun) return
    if (run.inFlight === k) {
      run.reopened.add(k)
      redraw($)
      return
    }
    run.outcomes.delete(k)
    run.stale.delete(k)
    return ask()
  }
  if (view === 'press' || view === 'failed' || (view === 'code' && run.stale.has(k))) return ask()
  await closeDiff($, k)
  await updateSections($, all => ({ ...all, [rowKey]: false }))
}

// One file's diff: the row is read now, so a row that changed while the run waited is checked again, and git runs
// only with the argv `diffArgv` gives it. A cached diff for the same key needs no run. The result is kept, and drawn
// while the file's diff is still open. True once it has set the file's result.
async function runJob($: EngineInterface, k: string, run: typeof memory.diffRun): Promise<boolean> {
  const t = await getTask($)
  const open = await getDiffOpen($)
  const tab = k.indexOf('\t')
  const slug = k.slice(0, tab)
  const path = k.slice(tab + 1)
  if (!t || t.slug !== slug || open !== k) return false
  const base = t.files?.base ?? ''
  const f = t.files?.files.find(x => x.path === path) ?? null
  if (!canDiff(f, base)) return false
  const argv = diffArgv(f, base)
  if (argv === null) return false
  const tree = await codeTreeOf($, t)
  const start = await $.clock.now()
  const cacheKey = await cacheKeyOf($, tree, await treeHead($, tree), base, f)
  const hit = run.cache.get(cacheKey)
  const outcome: DiffOutcome = hit ? { kind: 'diff', cacheKey, tookMs: hit.tookMs } : await runGit($, f, argv, tree, start, cacheKey, run)
  // A diff that ran again, a refresh included, draws its first view: Show all is for the run it was pressed on.
  if (!hit) run.full.delete(k)
  run.outcomes.set(k, outcome)
  if (outcome.kind === 'diff') run.stale.delete(k)
  if (run === memory.diffRun && (await getDiffOpen($)) === k) redraw($)
  return true
}

// At a turn's end or an agent's hand-back: the open diff of the task on show, when its last result is a diff and its
// row is still listed with paths that pass, is checked against HEAD and its file's mtime now. After the reads, a key
// still open and not pending already: an unchanged cache key clears the stale line; a cached one becomes the outcome
// with no run; else a last run of at most REFRESH_MAX_MS queues a re-run, and a longer one draws the stale line.
// The checks and pushes have no await between them, so two refreshes never queue a file twice.
export async function refreshDiffs($: EngineInterface): Promise<void> {
  const run = memory.diffRun
  const t = await getTask($)
  const base = t?.files?.base ?? ''
  if (!t || base === '') return
  const prefix = `${t.slug}\t`
  const kept = [await getDiffOpen($)].flatMap(k => {
    const f = k.startsWith(prefix) ? t.files?.files.find(x => x.path === k.slice(prefix.length)) ?? null : null
    return run.outcomes.get(k)?.kind === 'diff' && f !== null && pathsOk(f) ? [{ k, f }] : []
  })
  if (kept.length === 0) return
  const tree = await codeTreeOf($, t)
  const head = await treeHead($, tree)
  const keyed: { k: string; cacheKey: string }[] = []
  for (const { k, f } of kept) keyed.push({ k, cacheKey: await cacheKeyOf($, tree, head, base, f) })
  const open = await getDiffOpen($)
  if (run !== memory.diffRun) return
  let changed = false
  for (const { k, cacheKey } of keyed) {
    const outcome = run.outcomes.get(k)
    if (outcome?.kind !== 'diff' || open !== k || run.inFlight === k || run.pressSlot === k || run.queue.includes(k)) continue
    const hit = run.cache.get(cacheKey)
    if (cacheKey === outcome.cacheKey) {
      changed = run.stale.delete(k) || changed
    } else if (hit) {
      run.outcomes.set(k, { kind: 'diff', cacheKey, tookMs: hit.tookMs })
      run.stale.delete(k)
      changed = true
    } else if (outcome.tookMs <= REFRESH_MAX_MS) {
      run.queue.push(k)
    } else if (!run.stale.has(k)) {
      run.stale.add(k)
      changed = true
    }
  }
  pump($)
  if (changed) redraw($)
}

// git's runs for one file: its tracked diff, and for an `A` row that printed nothing, `check-ignore` then the
// untracked form. A run that rejects reads as timed out or not started, by its own time; a failing exit, as its
// stderr or code. A diff is cached, the oldest dropped past CACHE_MAX; a failure is not.
async function runGit($: EngineInterface, f: ChangedFile, argv: string[], tree: string, start: number, cacheKey: string, run: typeof memory.diffRun): Promise<DiffOutcome> {
  const exec = async (args: string[]) => {
    const runStart = await $.clock.now()
    try {
      return { ran: await $.process.run(args, { cwd: tree, env: GIT_ENV, timeoutMs: DIFF_TIMEOUT_MS }) }
    } catch {
      return { rejected: rejectedText((await $.clock.now()) - runStart) }
    }
  }
  const tracked = await exec(argv)
  if (!tracked.ran) return { kind: 'failed', text: tracked.rejected ?? '' }
  if (tracked.ran.exitCode !== 0) return { kind: 'failed', text: failedText(tracked.ran.stderr, tracked.ran.exitCode) }
  let stdout = tracked.ran.stdout
  if (f.letter === 'A' && stdout.trim() === '') {
    const check = await exec(ignoreArgv(f.path))
    if (!check.ran) return { kind: 'failed', text: check.rejected ?? '' }
    if (check.ran.exitCode === 0) return { kind: 'ignored' }
    if (check.ran.exitCode !== 1) return { kind: 'failed', text: failedText(check.ran.stderr, check.ran.exitCode) }
    const untracked = await exec(untrackedArgv(f.path))
    if (!untracked.ran) return { kind: 'failed', text: untracked.rejected ?? '' }
    if (untracked.ran.exitCode !== 0 && untracked.ran.exitCode !== 1) return { kind: 'failed', text: failedText(untracked.ran.stderr, untracked.ran.exitCode) }
    stdout = untracked.ran.stdout
  }
  const tookMs = (await $.clock.now()) - start
  run.cache.delete(cacheKey)
  run.cache.set(cacheKey, { diff: cleanDiff(stdout), tookMs })
  for (const old of run.cache.keys()) {
    if (run.cache.size <= CACHE_MAX) break
    run.cache.delete(old)
  }
  return { kind: 'diff', cacheKey, tookMs }
}
