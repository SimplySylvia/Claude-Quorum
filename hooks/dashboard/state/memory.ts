// What the dashboard remembers in memory only: lost when the plugin reloads, and never drawn again on its own. An
// import can't be assigned, so every value that changes is a field of the one `memory` object.

import type { ReviewReport } from '../../../types'
import type { Timer } from 'claude-code'
import { CallRuns } from '../model/calls'
import type { OfferView } from '../model/clear-offer'
import type { CleanDiff } from '../model/diff'
import type { Ready } from '../model/ready'
import type { ResumeCard } from '../model/resume-card'
import type { RunTurn } from '../model/run'

// A typed command submission, and whether its jobs (runJobs) have run.
type Job = { name: string; isDone: boolean }
// The session ids whose cleared record was read, so each is placed once, for the life of the process (a session start
// leaves it).
export const clearedSeen = new Set<string>()
// The /clear offers this session showed, the newest 20 by id. `memory.liveOffer` is the id of the live one: the card
// the person can act on. Only the offer of the latest turn that ended with one is live; a turn start, a session start
// or end retires it (retireOffer), and a read that began before then no longer makes it live (`offerEpoch`). Memory only, never an atom:
// no other session or reload may draw a card for an offer this process did not see (requirement 9).
// `isPlaced`: the engine placed this offer's row, so the band draws no card for it.
export type OfferCard = OfferView & { id: number; isPlaced: boolean }
export const offers = new Map<number, OfferCard>()
// The terminal keys c and k (CLEAR_KEYS), which a key hook has 50 ms to answer, so it reads only these: `isPromptEmpty`,
// whether the prompt box held no text at its last edit, change or the card's own read (false when unknown); `keysShown`,
// whether the last terminal draw showed the live card's choice rows. One object, exported for the tests with
// the functions of act/clear-offer.ts: the engine runs the hooks in a module copy of its own, so a test reaches them
// only by calling these.
export const offerKeys = { isPromptEmpty: false, keysShown: false }
// The Files tab's diff runs, by `<slug>\t<path>`: the one in flight ('' for none), the one a press asked for next (a
// later press replaces it), and the refreshes waiting after it, in turn. `outcomes`: each file's last result since the
// load (a diff by its cache key, a failure's line, or an ignored path). `cache`: the cleaned diffs by cache key, the
// least recently shown first, at most CACHE_MAX, each with how long its real run took. `stale`: the files whose cached
// diff HEAD or the file has passed. `full`: the files drawn to ALL_LINES after a `Show all`, until their diff closes
// or runs again. `reopened`: the files reopened during their own run, until that run ends; each reads `loading diff…`.
// Memory only; a session start replaces it, so a run from before only settles its own.
export type DiffOutcome = { kind: 'diff'; cacheKey: string; tookMs: number } | { kind: 'failed'; text: string } | { kind: 'ignored' }
export type Cached = { diff: CleanDiff; tookMs: number }
export const newDiffRun = () => ({
  inFlight: '', pressSlot: '', queue: [] as string[], outcomes: new Map<string, DiffOutcome>(),
  cache: new Map<string, Cached>(), stale: new Set<string>(), full: new Set<string>(), reopened: new Set<string>(),
})
// The runs of Quorum's own calls in the main conversation, each drawn as one line. Memory only: after a reload the older
// calls draw as the engine draws them.
export const callRuns = new CallRuns()
// When each recorded agent's latest streamed chunk came, by agent id, and the agents whose turn has ended, so a clock
// read that resolves late never notes a chunk for an ended agent. Memory only: a reload starts both empty.
export const chunkAt = new Map<string, number>()
export const doneIds = new Set<string>()
// The file being edited (repo-relative), by which agent (null for the main session) and when, kept in memory only.
type Edit = { slug: string; path: string; agentId: string | null; at: number }
// A run's task as a read found it: its slug, its status, and where a run that ends on it stopped (stoppedAt).
export type RunTask = { slug: string; status: string; where: string }

// Every value that changes, in one object.
export const memory = {
  // The finished review rounds' reports by folder, since they don't change any more; dropped when a review starts over.
  reviewReports: {} as Record<string, ReviewReport>,
  // A typed command submission whose jobs (runJobs) are owed: whichever hook runs them sets `isDone` first, so they
  // run once per submission. Memory only; a session start clears it.
  pending: null as Job | null,
  // The one command typed over a running turn: recorded at the next main turn.start, or by its skill.prompt if that
  // comes first; `job` is its pending entry. Memory only; a session start clears it.
  held: null as { name: string; args: string; job: Job } | null,
  // The second the plugin's latest session start ran, set at every one; a cleared record written before it is not a
  // live clear.
  clearedLoad: null as number | null,
  // The record path of the session id last checked, kept until another id is checked or a session starts; a check that
  // throws keeps nothing. Safe because the main tree a session's root resolves to doesn't change between two session
  // starts (the root may move into a worktree of the same repo, whose `commondir` leads to the same main tree), so a
  // check then costs one read of the record.
  clearedAt: null as { id: string; path: string } | null,
  // The id of the offer the person can act on (see `offers` above); null for none.
  liveOffer: null as number | null,
  // The card whose Clear and continue was pressed over a draft: it shows the warning until the next press or retirement.
  warnedOffer: null as number | null,
  // The card whose Clear and continue put `/clear` in the prompt, while it is still what Enter would send.
  filledOffer: null as number | null,
  offerEpoch: 0,
  // The stop card the latest turn's answer printed, drawn in the band until a turn or a session starts or ends
  // (retireOffer). Memory only, as the offers are.
  liveResume: null as ResumeCard | null,
  // The card that offers to go on, set as a clear ends the session or by an answer's last word (showNext), and dropped at the next turn or session (retireOffer).
  // It is here and not in an atom because a clear resets the atoms and leaves the module as it is.
  ready: null as Ready | null,
  // The newest card's id: a card's id is the clock's, or one more than this when the clock has not moved on, so an id
  // is never used twice, not even by a reload's card beside an older row.
  lastOfferId: 0,
  // The `quorum-map tasks` run in flight, by map slug ('' for none), and the map whose run waits for it to end.
  // Kept in memory only; a session start replaces it, so a run from before only settles its own.
  mapRun: { inFlight: '', queued: '' },
  // The Files tab's diff runs (see `newDiffRun` above).
  diffRun: newDiffRun(),
  // The timer that bumps the clock atom every second while a Quorum agent runs.
  ticker: null as Timer | null,
  // The plan step whose files the tree highlights, chosen by a press on its row. Kept in memory only, never stored.
  selected: null as { slug: string; n: number } | null,
  // The Plan pane's note boxes, by `<slug>:step:<n>` or `<slug>:whole`: the text typed and not yet saved, and the
  // message of that box's last failed save, until it saves. Kept in memory only; a session start clears both.
  noteDrafts: {} as Record<string, string>,
  noteErrors: {} as Record<string, string>,
  // The note saves that wrote plan-notes.md, ever: a refresh that read the file before one of them keeps the notes
  // that save left in the planTab atom, not its own older read. Memory only.
  noteSaves: 0,
  // The comment boxes, by `<slug>\t<path>`: the text typed and not yet saved, the last failed save's message, and the
  // number of the comment being edited. Then the saves ever made, as `noteSaves`, and the save in flight, which the next
  // one waits for. Memory only.
  commentDrafts: {} as Record<string, string>,
  commentErrors: {} as Record<string, string>,
  commentEdits: {} as Record<string, number>,
  commentSaves: 0,
  commentQueue: Promise.resolve() as Promise<void>,
  // The file being edited (see `Edit` above); `flash` is the timer that redraws once its highlight is over.
  edit: null as Edit | null,
  flash: null as Timer | null,
  // The Plan pane's opens in flight, and how many were ever started. A refresh closes no pane while one is in flight,
  // nor after one started since it looked. Memory only; a session start leaves both.
  planOpening: 0,
  planOpens: 0,
  // Closes of `quorum-plan` seen: bumped by the `ui.close` hook, which hears the person's and other plugins' closes,
  // and by syncPlanPane as it makes its own, which the mod's own hooks don't hear; each bumps it once before the close
  // and once after it takes effect, so a check whose pane list straddles the close sees a change. Memory only.
  planShuts: 0,
  // What the main session's turn tells of the run: its open questions, how its last turn ended, and whether it now
  // waits on the person. Kept in memory only; a session start replaces it.
  runTurn: { asking: 0, ended: null, isIdle: false } as RunTurn,
  // What a run's announcements remember. Each is kept in memory only, so a plugin reload drops it: after one there
  // is no quiet start, and the run's task is the one on show.
  // The quiet start: from entering the run until a Quorum agent starts, the task on show changes, or the next
  // main-session turn starts. The person has just typed the command, so its questions aren't announced.
  isQuiet: false,
  // The last task on show in a run outside the quiet start, as it read then. Memory only.
  lastShown: null as RunTask | null,
  // Whether the task on show at the last decided read had a base_sha (true with none on show, and after a reload).
  // Not a field of the task atom, and the next read may find that task off show. Memory only.
  wasBased: true,
  // The session id the last decided read was made under. A `/clear` and a resume go on under a new id with no
  // `session.start`, and the first read under one counts no read before it. Memory only.
  runSession: null as string | null,
  // The end of the last refresh's write-and-decide section: the next one starts after it. Memory only.
  deciding: Promise.resolve() as Promise<unknown>,
  // How many main-session turns have started. A hook that awaits takes it first, and after the await writes `runTurn`
  // only if it's unchanged: what an earlier turn left to write must not land on a later turn's state.
  turnNo: 0,
  // The one pending re-read; a later turn's end, or a Quorum agent's, replaces it, and a session start drops it. Kept
  // in memory only.
  reread: null as Timer | null,
  // The turn count (`turnNo`) at the last re-read set or dropped: the end of an earlier turn sets none.
  rereadTurn: 0,
}
