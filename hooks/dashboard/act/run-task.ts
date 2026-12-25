// The task a /quorum:run is on, and the queue that keeps two refreshes from deciding at once.

import type { Snapshot } from '../../../types'
import { stoppedAt } from '../model/run'
import { memory } from '../state/memory'
import type { RunTask } from '../state/memory'

// The task `t` as a run's task, `hasBase` saying whether its state.md has a base_sha.
export const shownAs = (t: Snapshot, hasBase: boolean): RunTask => ({ slug: t.slug, status: t.status, where: stoppedAt(t.status, t.prDrafted, hasBase, t.isFast) })
// The run's task: the task on show, else the last one shown since the quiet start ended; null for none. Only the
// run's end reads `where`, and it gives `hasBase`.
export const runTaskOf = (t: Snapshot | null, hasBase = true): RunTask | null => (t ? shownAs(t, hasBase) : memory.isQuiet ? null : memory.lastShown)
// Run `work` once every `work` given before it has ended, whether it failed or not. A failed one rejects only its
// own caller.
export function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const mine = memory.deciding.then(work, work)
  memory.deciding = mine.then(() => undefined, () => undefined)
  return mine
}
