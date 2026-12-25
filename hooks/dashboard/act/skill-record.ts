// The command skill this session last started, and the badge it gives.

import type { EngineInterface } from 'claude-code'
import type { PullRequest, SkillRecord, Snapshot } from '../../../types'
import { badgeFor, isApproveWait } from '../model/badge'
import type { Badge } from '../model/badge'
import { currentStage, liveReview } from '../model/task'
import { prOf, railFor } from '../model/words'
import { getAgents, getPr, getReviews, getSkill, getTask, updateAgents, updateSkill } from '../state/atoms'
import { memory } from '../state/memory'
import { settleAgents } from './agents'
import { refresh } from './refresh'
import { openUnasked } from './tabs'

// Start a skill record of `name`: live, with `args`, or with no `args` (undefined) the args of a record of the same
// name and session that isn't ended ('' else); its tool words stay only from a live one of the same name. An `args`
// of '' sets ''. `n` is the stored one plus 1.
export async function writeRecord($: EngineInterface, name: string, args?: string): Promise<void> {
  const at = await $.clock.now()
  const session = await $.session.id().catch(() => '')
  await updateSkill($, (r): SkillRecord => {
    const same = r !== null && r.name === name && r.session === session && r.state !== 'ended'
    return { name, args: args ?? (same ? r.args : ''), at, n: (r?.n ?? 0) + 1, session, state: 'live', tool: same && r.state === 'live' ? r.tool : '' }
  })
}

// What a command skill's start owes, once per submission: a fresh agent list, a refresh, and the set opened unasked.
export async function runJobs($: EngineInterface, maxRounds: number): Promise<void> {
  await updateAgents($, all => all.filter(a => a.endedAt === null))
  await refresh($, maxRounds)
  void openUnasked($)
}

// This session's skill record while it isn't ended, else null.
export async function liveRecord($: EngineInterface): Promise<SkillRecord | null> {
  const r = await getSkill($)
  return r !== null && r.state !== 'ended' && r.session === (await $.session.id().catch(() => '')) ? r : null
}

// At the end of the main turn `turn`, settle the live skill record `owned` (its `n`, read at that end; null for none)
// once no Quorum agent is live: ended with no task on show, at MERGED, at a plan waiting on approval, or at a finished
// stage (the current mark `next`, `waiting` or `stuck`), and paused at an unfinished one (`active`). The write checks
// the turn and the record inside the update, so a turn started since, or a newer command's record, stays as it is.
export async function settleRecord($: EngineInterface, turn: number, owned: number | null): Promise<void> {
  if (owned === null) return
  const all = await settleAgents($).catch(() => getAgents($))
  if (all.some(a => a.endedAt === null)) return
  const t = await getTask($)
  let state: 'ended' | 'paused' = 'ended'
  if (t && t.status !== 'MERGED' && !isApproveWait(t.status, t.marks)) {
    const current = currentStage(railFor(t, prOf(t, await getPr($)), false).stages)
    if (current?.state === 'active') state = 'paused'
  }
  await updateSkill($, r => (turn === memory.turnNo && r?.n === owned && r.state === 'live' ? { ...r, state } : r))
}

// The task badge the band and the Now card draw (badgeFor), with what decided it: the rail, the type of the latest
// started Quorum agent still running (null while this session's standalone review runs, since its agents leave the
// task badge alone), and this session's skill record's state and tool words (no state for a standalone review's
// record, `quorum:review`).
export async function badgeNow($: EngineInterface, t: Snapshot, known: PullRequest | null): Promise<{ badge: Badge; rail: ReturnType<typeof railFor>; agentType: string | null; record: 'live' | 'paused' | null; tool: string }> {
  const isReviewing = liveReview(await getReviews($)) !== null
  const agentType = isReviewing ? null : (await getAgents($)).findLast(a => a.endedAt === null)?.type ?? null
  const r = await liveRecord($)
  const record = r && r.name !== 'quorum:review' && r.state !== 'ended' ? r.state : null
  const rail = railFor(t, known, agentType !== null)
  const badge = badgeFor({ slug: t.slug, status: t.status, risk: t.risk, isFast: t.isFast, blindRuns: t.blindRuns, marks: t.marks, rail, agentType, record })
  return { badge, rail, agentType, record, tool: record === 'live' ? r?.tool ?? '' : '' }
}
