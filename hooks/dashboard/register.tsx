// Quorum's dashboard: a band above the prompt, and four tabs that open and close as one set, in the order Quorum,
// Plan, Agents, Files (Plan only while the task plans or builds). The Quorum tab shows what the current stage is
// doing (each reviewer of the round, the blind test's reports), how the task's checks stand, its stages, review
// rounds and running agents, and standalone reviews (/quorum:review): the one running now, and the ones before it;
// the Map card of the map a task was started from, and, in a /quorum:map session, the map itself. During a
// /quorum:run the band and the pane show the
// run: its next stop, that it waits on the person, or that it stopped; and the run's stops are announced (a
// notification, or a toast when it can't be sent). It reads .tasks/, and runs three commands in the
// background: `gh` for the task's PR, the plugin's `bin/quorum-map tasks` for the map's task states, which asks
// git, or GitHub through `gh` when a task records a PR, whether a task merged, and, only on a press of a changed file
// in the terminal Files tab, one at a time, `git diff` for that file in the task's code tree. The skills and bin/
// scripts stay the source of truth.
// Beside it, the Plan pane shows a PLANNING or BUILDING task's plan: opened at the plan question and from the Plan
// card's button, closed once the plan is done with. The dashboard's one write is the Plan pane's: on a note's submit,
// while the task is PLANNING, it writes .tasks/<slug>/plan-notes.md and nothing else. The Files pane draws the task on
// show's file tree, from the same render as the Quorum pane, and the Agents pane each recorded Quorum agent's calls.
// Closing the Quorum tab closes the others; a tab the person closed by hand stays closed until /quorum-dashboard or
// the band's Dashboard button reopens it.
// It also draws a stage's /clear offer as a card, in the band or as a placed row, whose buttons only fill the prompt,
// and a stopped run's resume card in the band, whose one button fills the prompt with the resume command.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Hook, Register, RenderComponent, RenderInput, Timer, TurnStepResult } from 'claude-code'

import type { Blind, ChangedFile, Check, ClearedRecord, FileList, Findings, FindingsView, ShowFilter, MapReview, MapTask, MapTaskRun, MapTicket, MapView, Now, OtherTask, PlanNote, PlanView, PullRequest, QuorumAgent, Review, Reviewer, Round, RoundKept, RunMarker, Section, SkillRecord, Snapshot, Stage } from '../../types'
import {
  GLYPH, ROLE_LABEL, STAGES, branchFromHead, isStaleProof, packedRef, checksNoteFromLog, isPrStage, isReportedPass, parsePr, prDetail, prFromUrl, prNext, count, countFindings, countRequirements, evalRows, expectedProof, isHookActive, joinChecks, parseSpec, requirementState, list, nextStep, parseBlind,
  parseFrontmatter, parseProof, reviewer, roleOf, roundReviewers, withRunning, scalar, slugFromHead, spendOf, modelMismatches, choiceLabel, isFinished, countPlanSteps, parsePlanSteps, stageFor, tokenCount,
  openByDefault, problemsOf, splitTicket, ago, isReviewId, isReviewRunning, latestRun, liveReview, shortRange, plural, voterNext, parseFileList, stepProgress, buildingStep, editPath, absPath, unmetNote, unmetNow, unmetWords, checksRow, blindSummary, whoseMove, isStuck,
  sessionsNote, railMarks, railOf, currentStage, FAILING_NEXT, causeOf, escalatedToast, stopHookNote,
} from './task'
import type { RailFiles } from './task'
import { QUIET, SHOW_EMPTY, SHOW_FILTERS, awaitingFrom, awaitingOf, cellWidth, changeHeader, cutAround, cutEnd, confidenceRow, fit, footprint, glue, iconsOn, isBigTree, isEditShown, markText, markWords, roundKept, runEnds, showDefault, showLines, showOf, slashes, stepFindings, stepRows, trackFindings, treeHeader, treeRows, wrap } from './tree'
import type { StepLine, TreeChange, TreeEdit, TreePart, TreeRow } from './tree'
import { ALL_LINES, CACHE_MAX, DIFF_TIMEOUT_MS, FIRST_LINES, GIT_ENV, REFRESH_MAX_MS, cleanDiff, cutDiff, diffArgv, failedText, ignoreArgv, pathsOk, rejectedText, untrackedArgv } from './diff'
import type { CleanDiff } from './diff'
import { isClosed, isFrontier, isHandoffOf, isMapSlug, isSessionId, joinGists, mapPhase, mapStepper, mapWaits, mergedCount, nextStates, nowTicket, parseMapMd, parseTaskStates, parseTasksMd, parseTicket, readyTasks, statesOf, taskDots, taskRow, taskState, ticketOrder, ticketRow, ticketSummary, wrapWhole } from './map'
import { BUTTON_FRAME, endedText, fitRun, gateNow, parseRunMarker, runCardRows, runForms, runToast, runView, stoppedAt, stoppedText, stripControls, waitingText, withSlug } from './run'
import type { RunTurn } from './run'
import { coverageOf, criteriaRows, fileHref, fileMark, fitFrame, FRAME_LABEL_WIDTH, frameRows, historyRows, planHeader, plannedFiles, planViewOf, riskRows, stepFindings as planStepFindings, stepList, waveRows } from './plan-view'
import { parsePlanNotes, setPlanNote } from './plan-md.js'
import { mask } from './mask'
import { clearedParts, clearedPath, clearedRoom, parseCleared } from './cleared'
import { BADGE_SVG, CARD_ICON, SAVED_FILES, appOffer, choiceLabels, gateOf, iconSvg, meterLegend, meterSvg, offerRows, parseClearOffer } from './clear-offer'
import type { OfferForm, OfferView } from './clear-offer'
import { RESUME_BADGE_SVG, RESUME_TEXT, parseResumeCard, resumeFields, resumeLabel, resumeRows, spans } from './resume-card'
import type { ResumeCard } from './resume-card'
import { COMMAND_SKILLS, normalizeSkill, requestArgs, toolWords, typedCommand } from './skill'
import { badgeFor, isApproveWait, nextOf } from './badge'
import type { Badge } from './badge'
import { LOG_CALLS, QUIET_MS, READS_MAX, REVIEWER_TYPES, callOf, headsOf, lensOf, modelWord, readsOf, reportPathOf, secs, whereOf } from './agents'
// The set's pane ids. PLAN_PANE: the plan of a PLANNING or BUILDING task. It changes only .tasks/<slug>/plan-notes.md,
// on a note's submit, while the task is PLANNING.
import { AGENTS_PANE, FILES_PANE, PLAN_PANE, QUORUM_PANE as PANE, TAB_ORDER, TAB_TITLE, dueTabs, reopenAfter, reopenTabs, tabKeysHint, unaskedTabs } from './tabs'

const COMMAND = 'quorum-dashboard'
// This plugin's name, as `next.origin.plugin` gives it on the dashboard's own calls.
const OWN = 'quorum'
// The /clear offer card's forms, from decision 06's probes. Each is true only where its probe passed.
// .tasks/clear-offer-card/research/probes.md, "Probe (a): prompt.fill in the Code tab": the app draws the card.
export const CLEAR_APP_CARD = true
// .tasks/clear-offer-card/research/probes.md, "Probe (b): keys over an empty terminal prompt": c and k fill it.
export const CLEAR_KEYS = true
// .tasks/clear-offer-card/research/probes.md, "Probe (c): Buttons in a placed row": a placed row, else the band.
export const CLEAR_PLACED_ROW = false
// The plan skill's approval call: its `metadata.source` and its first question's header (skills/plan/steps.md).
const APPROVAL_SOURCE = 'quorum-plan-approval'
const APPROVAL_HEADER = 'Approve plan'
// The approval frame's marks: a check file it unlocks, an open question, the notes. The mark carries the meaning.
const FRAME_MARK_COLOR: Record<string, string> = { '!': 'error', '?': 'warning', '✎': 'claude' }
// The Plan card's hint while the Plan tab is up: the engine adds the tab without showing it, so the person moves to it.
const PLAN_TAB_HINT = 'Plan tab open: Shift+Tab past ✕ and the tabs right of Plan, then Enter (or click it)'
// Change a tag when its value's fields change: it declines what an earlier version stored.
const task = atom({ plugin: 'quorum', key: 'task' } as const, null, { shape: 'task-23' })
const agents = atom({ plugin: 'quorum', key: 'agents' } as const, [], { shape: 'agents-4' })
const pr = atom({ plugin: 'quorum', key: 'pr' } as const, null, { shape: 'pr-1' })
const reviews = atom({ plugin: 'quorum', key: 'reviews' } as const, [], { shape: 'reviews-3' })
const otherTasks = atom({ plugin: 'quorum', key: 'others' } as const, [], { shape: 'others-1' })
// The tasks other sessions' pointers (.tasks/.active-sessions/<id>) name, in byte order, for a session with no task.
const sessionTasks = atom({ plugin: 'quorum', key: 'sessiontasks' } as const, [], { shape: 'sessiontasks-1' })
// Sections and rows the person opened or closed in the pane, by `<slug>:<section>`, `<scope>:tree:<path>` for a tree
// row, `<scope>:maptasks` for a map's task list and `<scope>:maptask:<n>` for one of its tasks (`<scope>` is the
// task's slug, the review's id, or `map-<map slug>` in a map session), and in a map session `map-<map slug>:tickets`,
// `map-<map slug>:ticket:<NN>`, `map-<map slug>:decisions`, `map-<map slug>:finished` and `map-<map slug>:merged`.
const sections = atom({ plugin: 'quorum', key: 'sections' } as const, {}, { shape: 'sections-1' })
// The map on show: this session's map (its map-session marker names it), else the task's; null for none.
const map = atom({ plugin: 'quorum', key: 'map' } as const, null, { shape: 'map-2' })
// The last `quorum-map tasks` result, for the map its slug names.
const mapStates = atom({ plugin: 'quorum', key: 'mapstates' } as const, null, { shape: 'mapstates-1' })
// This session's /quorum:run, as its marker reads (`quorum-run enter` writes it, `leave` removes it); null outside a run.
const run = atom({ plugin: 'quorum', key: 'run' } as const, null, { shape: 'run-1' })
// The Plan pane's atom: the slug of the task it was last opened for ('' for none recorded, as after a reload), and the plan
// on show while the task on show is PLANNING or BUILDING, else null, and `isUp`, whether the pane was last seen placed:
// a placed open or a refresh's placed listing sets it; a refused or unplaced open, any `ui.close` of the pane, or a
// refresh that doesn't list it placed clears it; and `notes`, the task's plan-notes.md while it is PLANNING, else [].
// Its own tag, so the task atom's stays.
const planTab = atom({ plugin: 'quorum', key: 'plantab' } as const, null, { shape: 'plantab-5' })
// The Files tab's show filter the person pressed (FilesShow): it holds for the task and rail stage it was pressed in,
// so it outlives a reload and lapses at a stage change; null before any press. A session start leaves it.
const filesShow = atom({ plugin: 'quorum', key: 'filesshow' } as const, null, { shape: 'filesshow-1' })
// The Files tab's one open diff, by `<slug>\t<path>`, or '' for none: opening another closes it. A diff's text never
// enters it: that stays in `diffRun`'s module memory. A session start leaves it, so an open diff with no result since
// then reads `press to load the diff`.
const diffOpen = atom({ plugin: 'quorum', key: 'diffopen' } as const, '', { shape: 'diffopen-1' })
// The set's tabs the person closed by hand, by pane id: a close of the pane that reached its `ui.close` hook (the
// person's or another plugin's, not the dashboard's own, which `next.origin` names). An unasked open skips them, and
// opens nothing while Quorum is among them; /quorum-dashboard and the Dashboard button forget the ones they reopen
// (every one when Quorum wasn't up), and a session start forgets them all.
const handClosed = atom({ plugin: 'quorum', key: 'handclosed' } as const, [], { shape: 'handclosed-1' })
// The command skill this session last started (SkillRecord), written by the prompt.submit and skill.prompt hooks;
// null before any.
const skill = atom({ plugin: 'quorum', key: 'skill' } as const, null, { shape: 'skill-1' })
// The divider on show after a clear that carried a task over: the session it is for, the record it draws, and whether
// the engine placed its row. A session start leaves it, so a reload of the plugin's code still draws it; the render
// hooks draw it only while `session` is this session's id.
const cleared = atom({ plugin: 'quorum', key: 'cleared' } as const, null, { shape: 'cleared-1' })
// A typed command submission whose jobs (runJobs) are owed: whichever hook runs them sets `isDone` first, so they run
// once per submission. Memory only; a session start clears it.
type Job = { name: string; isDone: boolean }
let pending: Job | null = null
// The one command typed over a running turn: recorded at the next main turn.start, or by its skill.prompt if that
// comes first; `job` is its pending entry. Memory only; a session start clears it.
let held: { name: string; args: string; job: Job } | null = null
// The session ids whose cleared record was read, so each is placed once, for the life of the process (a session start
// leaves it). `clearedLoad`: the second the plugin's latest session start ran, set at every one; a record written
// before it is not a live clear.
const clearedSeen = new Set<string>()
let clearedLoad: number | null = null
// The record path of the session id last checked, kept until another id is checked or a session starts; a check that
// throws keeps nothing. Safe because the main tree a session's root resolves to doesn't change between two session
// starts (the root may move into a worktree of the same repo, whose `commondir` leads to the same main tree), so a
// check then costs one read of the record.
let clearedAt: { id: string; path: string } | null = null
// The /clear offers this session showed, the newest 20 by id, and the id of the live one: the card the person can act
// on. Only the offer of the latest turn that ended with one is live; a turn start, a session start or end retires it
// (retireOffer), and a read that began before then no longer makes it live (`offerEpoch`). Memory only, never an atom:
// no other session or reload may draw a card for an offer this process did not see (requirement 9).
// `isPlaced`: the engine placed this offer's row, so the band draws no card for it.
type OfferCard = OfferView & { id: number; isPlaced: boolean }
const OFFERS_KEPT = 20
const offers = new Map<number, OfferCard>()
let liveOffer: number | null = null
// The card whose Clear now was pressed over a draft: it shows the warning until the next press or retirement.
let warnedOffer: number | null = null
// The terminal keys c and k (CLEAR_KEYS), which a key hook has 50 ms to answer, so it reads only these: `isPromptEmpty`,
// whether the prompt box held no text at its last edit, change or the card's own read (false when unknown); `keysShown`,
// whether the last terminal draw showed the live card's choice rows. One object, exported with the functions below it
// for the tests: the engine runs the hooks in a module copy of its own, so a test reaches them only by calling these.
export const offerKeys = { isPromptEmpty: false, keysShown: false }
let offerEpoch = 0
// The resume card the latest turn's answer printed, drawn in the band until a turn or a session starts or ends
// (retireOffer). Memory only, as the offers are.
let liveResume: ResumeCard | null = null
// The newest card's id: a card's id is the clock's, or one more than this when the clock has not moved on, so an id
// is never used twice, not even by a reload's card beside an older row.
let lastOfferId = 0
// How long a PR lookup stands before the next refresh asks GitHub again.
const PR_TTL_MS = 2 * 60 * 1000
// How long a `quorum-map tasks` attempt stands before the next refresh runs it again.
const MAP_TTL_MS = 120_000
// The `quorum-map tasks` run in flight, by map slug ('' for none), and the map whose run waits for it to end.
// Kept in memory only; a session start replaces it, so a run from before only settles its own.
let mapRun = { inFlight: '', queued: '' }
// The Files tab's diff runs, by `<slug>\t<path>`: the one in flight ('' for none), the one a press asked for next (a
// later press replaces it), and the refreshes waiting after it, in turn. `outcomes`: each file's last result since the
// load (a diff by its cache key, a failure's line, or an ignored path). `cache`: the cleaned diffs by cache key, the
// least recently shown first, at most CACHE_MAX, each with how long its real run took. `stale`: the files whose cached
// diff HEAD or the file has passed. `full`: the files drawn to ALL_LINES after a `Show all`, until their diff closes
// or runs again. `reopened`: the files reopened during their own run, until that run ends; each reads `loading diff…`.
// Memory only; a session start replaces it, so a run from before only settles its own.
type DiffOutcome = { kind: 'diff'; cacheKey: string; tookMs: number } | { kind: 'failed'; text: string } | { kind: 'ignored' }
type Cached = { diff: CleanDiff; tookMs: number }
const newDiffRun = () => ({
  inFlight: '', pressSlot: '', queue: [] as string[], outcomes: new Map<string, DiffOutcome>(),
  cache: new Map<string, Cached>(), stale: new Set<string>(), full: new Set<string>(), reopened: new Set<string>(),
})
let diffRun = newDiffRun()
// Bumped every second while a Quorum agent runs, so the pane's running times count up.
const clock = atom({ plugin: 'quorum', key: 'now' } as const, 0)
let ticker: Timer | null = null
// When each recorded agent's latest streamed chunk came, by agent id, and the agents whose turn has ended, so a clock
// read that resolves late never notes a chunk for an ended agent. Memory only: a reload starts both empty.
const chunkAt = new Map<string, number>()
const doneIds = new Set<string>()
// The most cells an agent's stored answer and its report's first line take.
const ANSWER_CELLS = 400
const OUTCOME_CELLS = 200
// The plan step whose files the tree highlights, chosen by a press on its row. Kept in memory only, never stored.
let selected: { slug: string; n: number } | null = null
// The Plan pane's note boxes, by `<slug>:step:<n>` or `<slug>:whole`: the text typed and not yet saved, and the
// message of that box's last failed save, until it saves. Kept in memory only; a session start clears both.
let noteDrafts: Record<string, string> = {}
let noteErrors: Record<string, string> = {}
// The note saves that wrote plan-notes.md, ever: a refresh that read the file before one of them keeps the notes
// that save left in the planTab atom, not its own older read. Memory only.
let noteSaves = 0
// The file being edited (repo-relative), by which agent (null for the main session) and when, kept in memory only.
// `flash` is the timer that redraws once its highlight is over.
type Edit = { slug: string; path: string; agentId: string | null; at: number }
let edit: Edit | null = null
let flash: Timer | null = null
// The Plan pane's opens in flight, and how many were ever started. A refresh closes no pane while one is in flight,
// nor after one started since it looked. Memory only; a session start leaves both.
let planOpening = 0
let planOpens = 0
// Closes of `quorum-plan` seen: bumped by the `ui.close` hook, which hears the person's and other plugins' closes,
// and by syncPlanPane as it makes its own, which the mod's own hooks don't hear; each bumps it once before the close
// and once after it takes effect, so a check whose pane list straddles the close sees a change. Memory only.
let planShuts = 0
const FLASH_MS = 2500
// How long an announcement's toast stays. The quiet toasts keep Claude Code's default.
const ANNOUNCE_TOAST_MS = 15_000
// The statuses an edit is recorded and shown in: Build and the code review's fix rounds.
const EDIT_STATUSES = ['BUILDING', 'IN_REVIEW']
// What the main session's turn tells of the run: its open questions, how its last turn ended, and whether it now
// waits on the person. Kept in memory only; a session start replaces it.
let runTurn: RunTurn = { asking: 0, ended: null, isIdle: false }
// What a run's announcements remember. Each is kept in memory only, so a plugin reload drops it: after one there
// is no quiet start, and the run's task is the one on show.
// The quiet start: from entering the run until a Quorum agent starts, the task on show changes, or the next
// main-session turn starts. The person has just typed the command, so its questions aren't announced.
let isQuiet = false
// A run's task as a read found it: its slug, its status, and where a run that ends on it stopped (stoppedAt).
type RunTask = { slug: string; status: string; where: string }
// The last task on show in a run outside the quiet start, as it read then. Memory only.
let lastShown: RunTask | null = null
// Whether the task on show at the last decided read had a base_sha (true with none on show, and after a reload).
// Not a field of the task atom, and the next read may find that task off show. Memory only.
let wasBased = true
// The session id the last decided read was made under. A `/clear` and a resume go on under a new id with no
// `session.start`, and the first read under one counts no read before it. Memory only.
let runSession: string | null = null
// The end of the last refresh's write-and-decide section: the next one starts after it. Memory only.
let deciding: Promise<unknown> = Promise.resolve()
// The task `t` as a run's task, `hasBase` saying whether its state.md has a base_sha.
const shownAs = (t: Snapshot, hasBase: boolean): RunTask => ({ slug: t.slug, status: t.status, where: stoppedAt(t.status, t.prDrafted, hasBase, t.isFast) })
// The run's task: the task on show, else the last one shown since the quiet start ended; null for none. Only the
// run's end reads `where`, and it gives `hasBase`.
const runTaskOf = (t: Snapshot | null, hasBase = true): RunTask | null => (t ? shownAs(t, hasBase) : isQuiet ? null : lastShown)
// Run `work` once every `work` given before it has ended, whether it failed or not. A failed one rejects only its
// own caller.
function inOrder<T>(work: () => Promise<T>): Promise<T> {
  const mine = deciding.then(work, work)
  deciding = mine.then(() => undefined, () => undefined)
  return mine
}
// How many main-session turns have started. A hook that awaits takes it first, and after the await writes `runTurn`
// only if it's unchanged: what an earlier turn left to write must not land on a later turn's state.
let turnNo = 0
// How long after a main-session turn ends, in a run, the task is read once more: only then does a turn that ended
// with an answer read as waiting on the person, which is announced there (no second timer), and a status the Stop
// hook wrote late is still seen. A Quorum agent still running holds the wait back, and the end of one sets the
// same re-read, this long after it: the turn its report starts comes first. From the trial
// in .tasks/map-release-0-13/trials/11-result.md (main working tree), on Claude Code 2.1.330, headless, Windows 11:
// (a) the Stop hook's write lands before `turn.complete`: the last hook's write came 47 to 63 ms before it, and
//     `turn.complete` fired only after the last Stop hook had finished. So the delay (a) needs is the least, 500 ms.
// (b) neither `turn.complete` nor `turn.start` fires for a stop the Stop hook blocks: the work the block sends
//     back stays inside the same turn, so there is no gap between a blocked stop's `turn.complete` and the
//     `turn.start` after it to measure (0 of 3 runs), and three times it adds nothing.
// The delay is the larger of the two, rounded up to 500 ms. Should a blocked stop ever end a turn with `answer`,
// the `turn.start` that follows within the delay keeps the run from reading as waiting (requirement 10).
const RUN_REREAD_MS = 500
// The one pending re-read; a later turn's end, or a Quorum agent's, replaces it, and a session start drops it. Kept
// in memory only.
let reread: Timer | null = null
// The turn count (`turnNo`) at the last re-read set or dropped: the end of an earlier turn sets none.
let rereadTurn = 0
function clearEdit() {
  flash?.cancel()
  flash = null
  edit = null
}

// Statuses worth interrupting for: the toasts outside a run. In a run `runToast` words three of them (CONVERGED,
// READY and AWAITING-HUMAN say what the run does next), and a halt or an escalation is announced. A halt comes from
// the review loop's round cap, blind test, or Change the spec at plan approval, so its toast names no cause. An
// escalation's toast names the Stop hook's cause (escalatedToast), so it isn't here.
const TOASTS: Record<string, string> = {
  CONVERGED: 'review converged',
  HALTED: 'HALTED; see the post-mortem',
  READY: 'READY for /quorum:pr-draft',
  'AWAITING-HUMAN': 'waiting for your review',
  MERGED: 'merged; done',
}

const REQUIREMENT_GLYPH = { pass: ['✓', 'success'], fail: ['✗', 'error'], open: ['○', 'inactive'], none: ['–', 'inactive'] } as const

// From Review on, the plan's steps fold to one row.
const FOLDED_STEPS = [
  'IN_REVIEW', 'CONVERGED', 'BLIND-TEST', 'READY', 'AWAITING-HUMAN', 'MERGED', 'HALTED', 'ESCALATED',
]

const REVIEW_FILES = ['logic.md', 'architecture.md', 'patterns.md', 'docs.md', 'tests.md', 'a11y.md', 'security.md', 'votes.md', 'survivors.md']


const readOr = ($: EngineInterface, path: string) => $.fs.read(path).catch(() => null)

// The session's git dir, and the root whose .tasks/ it uses (bin/quorum-active-task --root, except in a session opened
// on a non-git folder above the repo: there the helper may take the cwd's repo and this keeps that folder): for a
// linked worktree, whose .git is a file naming its git dir and whose commondir leads to the main one, the main working
// tree. Git for Windows names the git dir as `C:/…`, which is absolute too.
async function gitPaths($: EngineInterface, root: string): Promise<{ gitdir: string; tasksRoot: string; isLinked: boolean }> {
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
async function activeSlug(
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
async function headCommit($: EngineInterface, gitdir: string, headFile: string, branch: string): Promise<string> {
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
async function readFiles($: EngineInterface, dir: string, names: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const name of names) {
    const text = await readOr($, `${dir}/${name}`)
    if (text !== null) out[name] = text
  }
  return out
}

// The rail's markers in a task folder that no other reader returns (task.ts railMarks): whether simplify.md and
// .blind-mode-active exist, whether review/ holds a pending-<n>.md, and whether pr.md holds text that isn't blank.
async function railFiles($: EngineInterface, dir: string): Promise<Pick<RailFiles, 'hasSimplify' | 'hasBlindMarker' | 'hasPendingReview' | 'isPrDrafted'>> {
  return {
    hasSimplify: await $.fs.exists(`${dir}/simplify.md`),
    hasBlindMarker: await $.fs.exists(`${dir}/.blind-mode-active`),
    hasPendingReview: (await $.fs.list(`${dir}/review`).catch(() => [])).some(e => /^pending-\d+\.md$/.test(e.name)),
    isPrDrafted: ((await readOr($, `${dir}/pr.md`)) ?? '').trim() !== '',
  }
}

// One round of a plan or code review, as its files stand: what the voter kept, the candidates it voted on, and the
// findings it dropped on dispute (null while a file isn't written), and whether the round's folder exists yet.
type RoundFiles = { n: number; survivors: string | null; candidates: string | null; disputes: string | null; exists: boolean }

// Rounds 1..last under a review's folder. A counter ahead of the folders on disk reads as rounds with no files.
async function roundHistory($: EngineInterface, dir: string, last: number): Promise<RoundFiles[]> {
  const out: RoundFiles[] = []
  for (let n = 1; n <= last; n++) {
    const at = `${dir}/round-${n}`
    const files = await readFiles($, at, ['survivors.md', 'candidates.md', 'disputes.md'])
    out.push({
      n,
      survivors: files['survivors.md'] ?? null,
      candidates: files['candidates.md'] ?? null,
      disputes: files['disputes.md'] ?? null,
      exists: (await $.fs.list(at).catch(() => [])).length > 0,
    })
  }
  return out
}

const roundOf = (h: RoundFiles): Round => ({
  n: h.n,
  findings: h.survivors === null ? null : countFindings(h.survivors),
  candidates: h.candidates === null ? null : (({ important, nit, preExisting }) => important + nit + preExisting)(countFindings(h.candidates)),
})

// The findings tree for a task's review: the rounds with a survivors.md, the last of them on show.
const treeOf = (history: RoundFiles[], roots: string[]): FindingsView | null =>
  trackFindings(history.flatMap(h => (h.survivors === null ? [] : [roundKept(h.n, h.survivors, h.disputes ?? '', null)])), roots, 'round')

// One plan or code review round: its reviewers' replies, the voter's, what survived, the findings tree over the
// review's rounds so far, and how many of each reply's IMPORTANT findings are now awaiting re-review (`rereview`,
// the paths the fix changed; `roots`, what a reply's paths are read against).
async function roundNow($: EngineInterface, dir: string, kind: 'plan' | 'review', round: number, of: number, risk: string, tree: FindingsView | null, rereview: string[], roots: string[]): Promise<Now> {
  const files = await readFiles($, `${dir}/round-${round}`, REVIEW_FILES)
  const survivors = files['survivors.md']
  const reviewers = roundReviewers(kind, risk, files)
  const rereviewBy: Record<string, number> = {}
  for (const r of reviewers) {
    const reply = files[`${r.role}.md`]
    const k = reply === undefined || rereview.length === 0 ? 0 : awaitingFrom(reply, tree, rereview, roots)
    if (k > 0) rereviewBy[r.role] = k
  }
  return {
    kind,
    round,
    of,
    reviewers,
    voter: reviewer('voter', files['votes.md']),
    survivors: survivors === undefined ? null : countFindings(survivors),
    tree,
    rereviewBy,
  }
}

// Each review's rounds, and the roots a finding's path is read against (the session's, the main working tree's,
// and the task's worktree's).
type Histories = { code: RoundFiles[]; plan: RoundFiles[]; roots: string[] }

// What the current stage is doing, read from the files its skill saves.
async function nowFor($: EngineInterface, dir: string, t: Pick<Snapshot, 'stage' | 'risk' | 'round' | 'maxRounds' | 'planRounds' | 'blindRuns' | 'codeView' | 'rereview'>, rd: string, h: Histories): Promise<Now> {
  const codeRound = () => roundNow($, `${dir}/review`, 'review', t.round, t.maxRounds, t.risk, t.codeView, t.rereview, h.roots)
  // Blind run `run`'s reports, as its files stand.
  const readBlind = async (run: number) => {
    const files = await readFiles($, `${dir}/blind`, [`blind-${run}.md`, `a11y-${run}.md`, `security-${run}.md`, `triage-${run}.md`])
    return parseBlind(run, { blind: files[`blind-${run}.md`], a11y: files[`a11y-${run}.md`], security: files[`security-${run}.md`], triage: files[`triage-${run}.md`] })
  }
  switch (STAGES[t.stage]) {
    case 'Spec': {
      const files = await readFiles($, `${dir}/spec-review`, ['feasibility.md', 'improver.md'])
      return {
        kind: 'spec',
        requirements: countRequirements(rd),
        reviewers: [reviewer('feasibility', files['feasibility.md']), reviewer('improver', files['improver.md'])],
      }
    }
    case 'Plan': return roundNow($, `${dir}/plan-review`, 'plan', t.planRounds, 2, t.risk, treeOf(h.plan, h.roots), [], h.roots)
    case 'Build': return { kind: 'build' }
    case 'Review': return codeRound()
    case 'Blind test': {
      if (t.risk === 'LOW' || t.blindRuns === 0) return t.round > 0 ? codeRound() : { kind: 'done', blind: null }
      return { kind: 'blind', blind: await readBlind(t.blindRuns) }
    }
    // The PR handoff: the last blind run, when the task had one.
    default: return { kind: 'done', blind: t.risk !== 'LOW' && t.blindRuns >= 1 ? await readBlind(t.blindRuns) : null }
  }
}

// `out.view` is set to the Plan pane's view while the task is PLANNING or BUILDING, from the texts read here (only
// ticket.md is read for it alone), and left as it was otherwise; `out.notes` to plan-notes.md's notes while it is
// PLANNING, else [].
async function snapshot(
  $: EngineInterface, maxRounds: number, previous: Snapshot | null, session: string,
  out: { view: PlanView | null; notes: PlanNote[] },
): Promise<Snapshot | null> {
  const sessionRoot = await $.session.root()
  const { slug, branch, head, tasksRoot: root } = await activeSlug($, sessionRoot, session)
  if (!slug) return null
  const text = await readOr($, `${root}/.tasks/${slug}/state.md`)
  if (text === null) return null
  const fm = parseFrontmatter(text)
  const status = scalar(fm, 'status')
  const risk = scalar(fm, 'risk')
  const round = count(fm, 'round')
  const planRounds = count(fm, 'plan_rounds')

  const histories: Histories = {
    code: await roundHistory($, `${root}/.tasks/${slug}/review`, round),
    plan: await roundHistory($, `${root}/.tasks/${slug}/plan-review`, planRounds),
    roots: [sessionRoot, root, scalar(fm, 'worktree')],
  }

  const stage = stageFor(fm, previous?.slug === slug ? previous.stage : undefined)
  const blindRuns = count(fm, 'blind_runs')

  const dir = `${root}/.tasks/${slug}`
  const rd = (await readOr($, `${dir}/rd.md`)) ?? ''
  // Null for an empty or blank rd.md.
  const spec = parseSpec(rd)
  const evalMd = (await readOr($, `${dir}/eval.md`)) ?? ''
  const plan = (await readOr($, `${dir}/plan.md`)) ?? ''
  // proof-final.md is written after the review loop or blind test, so it is the newer one when both exist.
  const proofs = await readFiles($, dir, ['proof-final.md', 'proof-build.md'])
  const proofFile = proofs['proof-final.md'] !== undefined ? 'proof-final.md' : proofs['proof-build.md'] !== undefined ? 'proof-build.md' : ''
  const proof = proofFile ? parseProof(proofs[proofFile] ?? '', proofFile) : null
  // The recorded change, and the code review's findings tree.
  const files = parseFileList((await readOr($, `${dir}/files.tsv`)) ?? '')
  const rail = await railFiles($, dir)
  const codeView = treeOf(histories.code, histories.roots)
  const rereview = await rereviewOf($, dir, files, codeView)
  if (status === 'PLANNING' || status === 'BUILDING') {
    out.view = planViewOf({ slug, plan, rd, ticket: await readOr($, `${dir}/ticket.md`), files: files?.files ?? null, requirements: spec?.requirements ?? [], rounds: histories.plan, current: planRounds, roots: histories.roots, html: (await $.fs.exists(`${dir}/plan.html`)) ? `${dir}/plan.html` : null })
  }
  out.notes = status === 'PLANNING' ? parsePlanNotes((await readOr($, `${dir}/plan-notes.md`)) ?? '') : []

  return {
    slug,
    branch,
    prDrafted: rail.isPrDrafted,
    prUrl: scalar(fm, 'pr'),
    risk,
    isFast: scalar(fm, 'fast') === 'true',
    isBug: scalar(fm, 'bug') === 'true',
    planSteps: countPlanSteps(plan),
    steps: parsePlanSteps(plan),
    roots: histories.roots,
    builtSteps: list(fm, 'built_steps').length,
    builtList: list(fm, 'built_steps').map(Number).filter(n => Number.isInteger(n) && n > 0),
    hasBuildProof: proofs['proof-build.md'] !== undefined,
    reviewerModel: scalar(fm, 'reviewer_model'),
    standardModel: scalar(fm, 'standard_model'),
    workerModel: scalar(fm, 'worker_model'),
    helperModel: scalar(fm, 'helper_model'),
    status,
    stage,
    round,
    maxRounds,
    planRounds,
    planApproved: scalar(fm, 'plan_approved'),
    signoff: scalar(fm, 'signoff'),
    blindRuns,
    stopBlocks: count(fm, 'stop_blocks'),
    stopTimeouts: count(fm, 'stop_timeouts'),
    escalatedCause: causeOf(fm),
    pending: list(fm, 'pending_findings').length,
    rounds: histories.code.map(roundOf),
    planReviewRounds: histories.plan.filter(h => h.exists).map(roundOf),
    next: nextStep(status, risk, causeOf(fm)),
    now: await nowFor($, dir, { stage, risk, round, maxRounds, planRounds, blindRuns, codeView, rereview }, rd, histories),
    spec,
    checks: joinChecks(evalRows(evalMd), proof),
    proof,
    head,
    // HEAD moves past a merged task's proof by design, so a MERGED task's proof is never stale.
    isProofStale: proof !== null && status !== 'MERGED' && isStaleProof(proof.rev, head),
    expectedProof: expectedProof(status, stage),
    checksNote: proof ? '' : checksNoteFromLog(text),
    files,
    codeView,
    rereview,
    mapSlug: isMapSlug(scalar(fm, 'map')) ? scalar(fm, 'map') : '',
    mapTask: count(fm, 'map_task'),
    marks: railMarks(fm, { plan, proofBuild: proofs['proof-build.md'], proofFinal: proofs['proof-final.md'], ...rail }, head),
  }
}

// The files a breakdown review round may hold: its reviewers' replies, the voter's, and what survived.
const BREAKDOWN_FILES = ['architecture.md', 'patterns.md', 'security.md', 'votes.md', 'survivors.md']

// A map, from `${root}/.tasks/map-<slug>/` as bin/quorum-map reads it: map.md, its tickets, tasks.md, the latest
// tasks-review/round-N/, and every task whose state.md names it with a map_task. Null for an invalid slug, a missing
// map.md, or a ticket file with no Status: line. `sessionRoot` is one of the roots a run's finding paths are read
// against, as a task's are.
async function readMap($: EngineInterface, root: string, slug: string, sessionRoot: string, isSession: boolean): Promise<MapView | null> {
  if (!isMapSlug(slug)) return null
  const dir = `${root}/.tasks/map-${slug}`
  const mapMd = await readOr($, `${dir}/map.md`)
  if (mapMd === null) return null
  const { title, destination, decisions, outOfScope } = parseMapMd(mapMd)
  const names = (await $.fs.list(`${dir}/tickets`).catch(() => [])).map(e => e.name).filter(n => /^\d\d-.*\.md$/.test(n)).sort()
  const parsed: MapTicket[] = []
  for (const name of names) {
    const ticket = parseTicket(name, (await readOr($, `${dir}/tickets/${name}`)) ?? '')
    if (ticket === null) return null
    parsed.push(ticket)
  }
  const tasksMd = await readOr($, `${dir}/tasks.md`)
  const tasks = tasksMd === null ? null : parseTasksMd(tasksMd)

  // The breakdown's review: its reviewers as skills/map runs them (security when a task is HIGH).
  const round = latestRun((await $.fs.list(`${dir}/tasks-review`).catch(() => [])).filter(e => e.kind === 'dir').map(e => e.name), 'round')
  const files = round > 0 ? await readFiles($, `${dir}/tasks-review/round-${round}`, BREAKDOWN_FILES) : {}
  const risk = (tasks ?? []).some(t => t.tier === 'HIGH') ? 'HIGH' : 'MEDIUM'
  const review: MapReview = {
    round,
    exists: round > 0,
    reviewers: round > 0 ? roundReviewers('breakdown', risk, files) : [],
    voter: reviewer('voter', files['votes.md']),
    survivors: files['survivors.md'] === undefined ? null : countFindings(files['survivors.md']),
  }

  // The tasks started from the map: a folder, or a link to one in a task's worktree, as othersSnapshot reads them.
  const tasksDir = `${root}/.tasks`
  const runs: MapTaskRun[] = []
  for (const e of (await $.fs.list(tasksDir).catch(() => [])).filter(e => (e.kind === 'dir' || e.isLink) && !isReviewId(e.name))) {
    const text = await readOr($, `${tasksDir}/${e.name}/state.md`)
    if (text === null) continue
    const fm = parseFrontmatter(text)
    const n = count(fm, 'map_task')
    if (scalar(fm, 'map') !== slug || n <= 0) continue
    const at = `${tasksDir}/${e.name}`
    const history = await roundHistory($, `${at}/review`, count(fm, 'round'))
    const runFiles = parseFileList((await readOr($, `${at}/files.tsv`)) ?? '')
    // The run's own roots, as snapshot() builds a task's, so a path under its worktree reads repo-relative.
    const codeView = treeOf(history, [sessionRoot, root, scalar(fm, 'worktree')])
    const plan = (await readOr($, `${at}/plan.md`)) ?? ''
    runs.push({
      n,
      slug: e.name,
      status: scalar(fm, 'status'),
      risk: scalar(fm, 'risk'),
      stage: stageFor(fm),
      isFast: scalar(fm, 'fast') === 'true',
      pr: prFromUrl(e.name, scalar(fm, 'pr'))?.number ?? null,
      files: runFiles,
      rounds: history.map(roundOf),
      codeView,
      rereview: await rereviewOf($, at, runFiles, codeView),
      hasPlan: countPlanSteps(plan) > 0,
      // No HEAD: a row's own final proof can't be checked against one, so it never fails here (proof-final.md unread).
      marks: railMarks(fm, { plan, proofBuild: (await readOr($, `${at}/proof-build.md`)) ?? undefined, ...await railFiles($, at) }, ''),
    })
  }
  return { slug, title, destination, decisions, outOfScope, tickets: joinGists(parsed, decisions, outOfScope), tasks, review, runs, isSession }
}

// The files awaiting re-review in the task folder `dir`: a kept IMPORTANT on a file the list marks changed since the
// round sha is awaiting re-review only when the list was recorded after the round on show voted (`recorded` is in
// seconds, the mtime in milliseconds).
async function rereviewOf($: EngineInterface, dir: string, files: FileList | null, codeView: FindingsView | null): Promise<string[]> {
  const votedAt = codeView ? (await $.fs.stat(`${dir}/review/round-${codeView.round}/survivors.md`).catch(() => null))?.mtimeMs ?? null : null
  return files && files.since !== '' && votedAt !== null && files.recorded * 1000 > votedAt
    ? files.files.filter(f => f.fix === true).map(f => f.path) : []
}

// The map to show: the one this session's map-session marker names, if it reads, else the task's, if it has one
// (both `map` and `map_task`) and it reads; null otherwise.
async function mapToShow($: EngineInterface, root: string, session: string, sessionRoot: string, t: Snapshot | null): Promise<MapView | null> {
  if (isSessionId(session)) {
    const marker = ((await readOr($, `${root}/.tasks/.map-sessions/${session}`)) ?? '').split('\n')[0]?.trim() ?? ''
    const ours = isMapSlug(marker) ? await readMap($, root, marker, sessionRoot, true) : null
    if (ours) return ours
  }
  return t && t.mapSlug !== '' && t.mapTask > 0 ? readMap($, root, t.mapSlug, sessionRoot, false) : null
}

// This session's run marker, from the main working tree's .tasks/; null for no run. An empty marker is still a run.
async function readRun($: EngineInterface, tasksRoot: string, session: string): Promise<RunMarker | null> {
  if (!isSessionId(session)) return null
  const text = await readOr($, `${tasksRoot}/.tasks/.run-sessions/${session}`)
  return text === null ? null : parseRunMarker(text)
}

// The tasks other sessions' pointers name, each once and in byte order: a pointer whose file name is a valid id
// other than `session`, and whose line 1 is a slug with a state.md.
async function otherSessionSlugs($: EngineInterface, tasksRoot: string, session: string): Promise<string[]> {
  const dir = `${tasksRoot}/.tasks/.active-sessions`
  const ids = (await $.fs.list(dir).catch(() => [])).map(e => e.name).filter(id => isSessionId(id) && id !== session)
  const slugs = new Set<string>()
  for (const id of ids) {
    const slug = ((await readOr($, `${dir}/${id}`)) ?? '').split('\n')[0]?.trim() ?? ''
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug)) continue
    if (await $.fs.exists(`${tasksRoot}/.tasks/${slug}/state.md`)) slugs.add(slug)
  }
  return [...slugs].sort()
}

// How many other tasks the pane lists.
const OTHERS_SHOWN = 6

// The repo's other unfinished tasks (not standalone reviews), newest first: what else is in flight, in this working
// tree or in a worktree of its own. `shownFirst`, the task on show while a map session takes the pane, comes first
// whatever its status, and counts toward OTHERS_SHOWN.
async function othersSnapshot($: EngineInterface, root: string, current: string, shownFirst = ''): Promise<OtherTask[]> {
  const tasks = `${root}/.tasks`
  const taskAt = async (name: string) => {
    const changedAt = (await $.fs.stat(`${tasks}/${name}/state.md`).catch(() => null))?.mtimeMs ?? -1
    if (changedAt < 0) return null
    const fm = parseFrontmatter((await readOr($, `${tasks}/${name}/state.md`)) ?? '')
    return { fm, task: { slug: name, status: scalar(fm, 'status'), risk: scalar(fm, 'risk'), worktree: scalar(fm, 'worktree'), changedAt } }
  }
  // A task with its own worktree is a link to its folder there.
  const dirs = (await $.fs.list(tasks).catch(() => [])).filter(e => (e.kind === 'dir' || e.isLink) && e.name !== current && e.name !== shownFirst && !isReviewId(e.name))
  const out: OtherTask[] = []
  for (const e of dirs) {
    const found = await taskAt(e.name)
    if (!found) continue
    const { fm, task } = found
    if (scalar(fm, 'kind') === 'review' || !task.status || isFinished(task.status)) continue
    out.push(task)
  }
  const first = shownFirst ? (await taskAt(shownFirst))?.task : undefined
  return [...(first ? [first] : []), ...out.sort((a, b) => b.changedAt - a.changedAt)].slice(0, OTHERS_SHOWN)
}

// How many reviews the dashboard keeps: the live one and the history under it.
const REVIEWS_SHOWN = 6

// The newest standalone reviews (skills/review keeps each in .tasks/review-<id>/), by when state.md last changed.
// `session` is this session's id: a running review that records it is the live one. `sessionRoot` is one of the
// roots a finding's path is read against.
async function reviewsSnapshot($: EngineInterface, root: string, session: string, sessionRoot: string): Promise<Review[]> {
  const tasks = `${root}/.tasks`
  const dirs = (await $.fs.list(tasks).catch(() => [])).filter(e => e.kind === 'dir' && isReviewId(e.name))
  const dated = await Promise.all(dirs.map(async e => ({
    id: e.name,
    mtimeMs: (await $.fs.stat(`${tasks}/${e.name}/state.md`).catch(() => null))?.mtimeMs ?? -1,
  })))
  const out: Review[] = []
  for (const { id, mtimeMs } of dated.filter(d => d.mtimeMs >= 0).sort((a, b) => b.mtimeMs - a.mtimeMs)) {
    if (out.length >= REVIEWS_SHOWN) break
    const text = (await readOr($, `${tasks}/${id}/state.md`)) ?? ''
    const fm = parseFrontmatter(text)
    if (scalar(fm, 'kind') !== 'review') continue
    const risk = scalar(fm, 'risk')
    const run = latestRun((await $.fs.list(`${tasks}/${id}`).catch(() => [])).filter(e => e.kind === 'dir').map(e => e.name))
    const files = run > 0 ? await readFiles($, `${tasks}/${id}/run-${run}`, REVIEW_FILES) : {}
    const survivors = files['survivors.md']
    // Each run's kept findings, with the end of the range it reviewed; the latest run's come from `files`. A
    // standalone review has no disputes.md.
    const ends = runEnds(text, run, scalar(fm, 'range'))
    const runs: RoundKept[] = []
    for (let n = 1; n < run; n++) {
      const kept = await readOr($, `${tasks}/${id}/run-${n}/survivors.md`)
      if (kept !== null) runs.push(roundKept(n, kept, '', ends[n] ?? null))
    }
    if (survivors !== undefined) runs.push(roundKept(run, survivors, '', ends[run] ?? null))
    out.push({
      id,
      status: scalar(fm, 'status'),
      risk,
      isOurs: session !== '' && scalar(fm, 'session') === session,
      changedAt: mtimeMs,
      range: shortRange(scalar(fm, 'range')),
      run,
      reviewers: roundReviewers('standalone', risk, files),
      voter: reviewer('voter', files['votes.md']),
      survivors: survivors === undefined ? null : countFindings(survivors),
      tree: trackFindings(runs, [sessionRoot, root, scalar(fm, 'worktree')], 'run'),
    })
  }
  return out
}

// The task's PR as GitHub last reported it, else as state.md records it.
const prOf = (t: Snapshot, known: PullRequest | null) => (known?.slug === t.slug ? known : prFromUrl(t.slug, t.prUrl))


// Put a Quorum command in the prompt for the person to send, edit, or add to; never send it. A draft they already
// typed stays, after the command, as its arguments. The command is never doubled: a draft that is the start of it
// (the bare `/quorum:run`, for a stopped run's Next with flags) gives way to the command, and a draft that already
// starts with it, or is the same slash command with arguments of the person's own after any whitespace, stays as
// typed.
async function fillPrompt($: EngineInterface, cmd: string) {
  const draft = ((await $.prompt.read().catch(() => null))?.text ?? '').trim()
  const isSame = draft.startsWith(cmd) || draft.split(/\s/)[0] === cmd.split(' ')[0]
  const text = !draft || cmd.startsWith(`${draft} `) ? `${cmd} ` : isSame ? draft : `${cmd} ${draft}`
  await $.prompt.fill({ text, cursor: text.length }).catch(() => undefined)
}

// Ask GitHub for the task branch's PR, at most every PR_TTL_MS unless `force`d, and only once the task waits on one.
// It runs after the hook that started it; a missing or signed-out gh is remembered as UNKNOWN until the TTL passes.
async function lookupPr($: EngineInterface, t: Snapshot, force: boolean) {
  if (!isPrStage(t.status) || (!t.branch && !t.prUrl)) return
  const known = await read($, pr)
  const now = await $.clock.now()
  // A recorded lookup for this task, and for the PR state.md names if it names one, stands until the TTL.
  const isFresh = known?.slug === t.slug && (!t.prUrl || known.url === t.prUrl) && now - known.checkedAt < PR_TTL_MS
  if (!force && isFresh) return
  // The PR state.md records, else the newest one for the task's branch.
  const argv = t.prUrl
    ? ['gh', 'pr', 'view', t.prUrl, '--json', 'number,state,isDraft,url']
    : ['gh', 'pr', 'list', '--head', t.branch, '--state', 'all', '--limit', '1', '--json', 'number,state,isDraft,url']
  const ran = await $.process.run(argv, { cwd: await $.session.root(), timeoutMs: 15_000 }).catch(() => null)
  const found: PullRequest = ran && ran.exitCode === 0
    ? parsePr(t.slug, ran.stdout, now)
    : { ...(prFromUrl(t.slug, t.prUrl) ?? { slug: t.slug, number: 0, state: 'UNKNOWN', isDraft: false, url: '' }), checkedAt: now }
  await update($, pr, () => found)
}

// Run `bin/quorum-map --map <slug> tasks` for the map's task states, at most every MAP_TTL_MS unless `force`d, one run
// at a time: while one is in flight, a forced call or one for another map waits for it to end, then runs, forced, if
// that map is still on show. It runs after the hook that started it. A failed, non-zero or timed-out run keeps the
// last states and stamps the attempt. A task newly ready reopens the task lists (their `:maptasks` choices go).
async function lookupMapStates($: EngineInterface, slug: string, root: string, tasks: MapTask[], force: boolean) {
  const run = mapRun
  if (run.inFlight !== '') {
    if (force || slug !== run.inFlight) run.queued = slug
    return
  }
  // Claimed before any await, so a second call can't pass the check above before this one sets it.
  run.inFlight = slug
  try {
    const startedAt = await $.clock.now()
    const known = await read($, mapStates)
    if (!force && known?.slug === slug && startedAt - known.triedAt < MAP_TTL_MS) return
    const ran = await $.process.run([`${$.plugin.root}/bin/quorum-map`, '--map', slug, 'tasks'], { cwd: root, env: { CLAUDE_PROJECT_DIR: root }, timeoutMs: 15_000 }).catch(() => null)
    const parsed = ran && ran.exitCode === 0 ? parseTaskStates(ran.stdout, tasks.map(t => t.n)) : null
    let isReadyChange = false
    await update($, mapStates, prev => {
      const next = nextStates(prev, slug, parsed, startedAt, tasks)
      isReadyChange = next.isReadyChange
      return next.value
    })
    if (isReadyChange) await update($, sections, all => Object.fromEntries(Object.entries(all).filter(([k]) => !k.endsWith(':maptasks'))))
  } finally {
    run.inFlight = ''
    const queued = run.queued
    run.queued = ''
    const shown = queued ? await read($, map).catch(() => null) : null
    if (shown && shown.slug === queued && run === mapRun) void lookupMapStates($, queued, root, shown.tasks ?? [], true).catch(() => undefined)
  }
}

// ---- The Files tab's diff on press

// The folder git runs in: the task's worktree (state.md's `worktree`, the task atom's `roots[2]`) while its `.git`
// exists, else the session's root.
async function codeTreeOf($: EngineInterface, t: Snapshot): Promise<string> {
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
const canDiff = (f: ChangedFile | null, base: string): f is ChangedFile => f !== null && f.added !== null && base !== ''

// What an open diff draws, first match first: refused paths; a reopen waiting for its own run; a cached diff; a run
// pending; the last failure; an ignored path; else nothing since the load, so a press loads it.
type DiffView = 'refused' | 'code' | 'loading' | 'press' | 'failed' | 'ignored'
function diffView(k: string, f: ChangedFile): DiffView {
  const run = diffRun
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
  const outcome = diffRun.outcomes.get(k)
  return outcome?.kind === 'diff' ? diffRun.cache.get(outcome.cacheKey) ?? null : null
}

// The one status line an open diff draws, and its row's label repeats: '' for a diff drawn as plain `Code`.
function diffStatus(k: string, f: ChangedFile): string {
  const view = diffView(k, f)
  if (view === 'refused') return "diff refused: the path isn't inside the repo"
  if (view === 'loading') return 'loading diff…'
  if (view === 'press') return 'press to load the diff'
  if (view === 'ignored') return 'diff refused: the path is ignored'
  if (view === 'failed') {
    const outcome = diffRun.outcomes.get(k)
    return outcome?.kind === 'failed' ? outcome.text : ''
  }
  const diff = cachedOf(k)?.diff
  if (diff && diff.hunks.length === 0) return diff.isBinary ? 'binary file: no diff' : 'no changes against base'
  return diffRun.stale.has(k) ? 'changed since this diff · press to refresh' : ''
}

// Start the next diff run when none is in flight: the press slot's, else the queue's first. Never awaits the run,
// and claims `inFlight` before it starts, so only one runs at a time. A file reopened during its run is redrawn when
// the run ends; when that run set it no result (it found the file closed, or it threw), it runs again, first.
function pump($: EngineInterface): void {
  const run = diffRun
  if (run.inFlight !== '') return
  let k = run.pressSlot
  if (k !== '') run.pressSlot = ''
  else k = run.queue.shift() ?? ''
  if (k === '') return
  run.inFlight = k
  let isSet = false
  void runJob($, k, run).then(x => { isSet = x }).catch(() => undefined).finally(() => {
    if (run !== diffRun) return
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
  const run = diffRun
  run.queue = run.queue.filter(x => x !== k)
  if (run.pressSlot === k) run.pressSlot = ''
  run.reopened.delete(k)
  run.full.delete(k)
}

// Close diff `k` as a second press would, its row's fold aside: forgetDiff, then no diff open while it still holds k.
async function closeDiff($: EngineInterface, k: string): Promise<void> {
  forgetDiff(k)
  await update($, diffOpen, cur => (cur === k ? '' : cur))
}

// A terminal press on file row `rowKey`, whose diff is `k`. A closed diff opens and closes the one that was open (its
// row keeps its fold), its own row unfolds, and its last result is dropped so it reads `loading diff…` until its run
// ends (a cached diff needs no git); a refused path asks for nothing, and a reopen during the file's own run waits for
// that run. An open one that reads `press to load the diff`, a failure, or the stale line is asked for again, the row
// staying unfolded. Any other open diff closes (closeDiff) and its row folds.
async function pressDiff($: EngineInterface, k: string, rowKey: string, f: ChangedFile): Promise<void> {
  const run = diffRun
  const view = diffView(k, f)
  const ask = () => {
    if (run !== diffRun) return
    run.pressSlot = k
    pump($)
    redraw($)
  }
  if ((await read($, diffOpen)) !== k) {
    let was = ''
    await update($, diffOpen, cur => {
      was = cur
      return k
    })
    if (was !== '' && was !== k) forgetDiff(was)
    await update($, sections, all => ({ ...all, [rowKey]: true }))
    if (view === 'refused' || run !== diffRun) return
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
  await update($, sections, all => ({ ...all, [rowKey]: false }))
}

// One file's diff: the row is read now, so a row that changed while the run waited is checked again, and git runs
// only with the argv `diffArgv` gives it. A cached diff for the same key needs no run. The result is kept, and drawn
// while the file's diff is still open. True once it has set the file's result.
async function runJob($: EngineInterface, k: string, run: typeof diffRun): Promise<boolean> {
  const t = await read($, task)
  const open = await read($, diffOpen)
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
  if (run === diffRun && (await read($, diffOpen)) === k) redraw($)
  return true
}

// At a turn's end or an agent's hand-back: the open diff of the task on show, when its last result is a diff and its
// row is still listed with paths that pass, is checked against HEAD and its file's mtime now. After the reads, a key
// still open and not pending already: an unchanged cache key clears the stale line; a cached one becomes the outcome
// with no run; else a last run of at most REFRESH_MAX_MS queues a re-run, and a longer one draws the stale line.
// The checks and pushes have no await between them, so two refreshes never queue a file twice.
async function refreshDiffs($: EngineInterface): Promise<void> {
  const run = diffRun
  const t = await read($, task)
  const base = t?.files?.base ?? ''
  if (!t || base === '') return
  const prefix = `${t.slug}\t`
  const kept = [await read($, diffOpen)].flatMap(k => {
    const f = k.startsWith(prefix) ? t.files?.files.find(x => x.path === k.slice(prefix.length)) ?? null : null
    return run.outcomes.get(k)?.kind === 'diff' && f !== null && pathsOk(f) ? [{ k, f }] : []
  })
  if (kept.length === 0) return
  const tree = await codeTreeOf($, t)
  const head = await treeHead($, tree)
  const keyed: { k: string; cacheKey: string }[] = []
  for (const { k, f } of kept) keyed.push({ k, cacheKey: await cacheKeyOf($, tree, head, base, f) })
  const open = await read($, diffOpen)
  if (run !== diffRun) return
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
async function runGit($: EngineInterface, f: ChangedFile, argv: string[], tree: string, start: number, cacheKey: string, run: typeof diffRun): Promise<DiffOutcome> {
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

// What the stepper can't say: a requirement a current proof leaves unmet, the fast path, the mockup sign-off, the plan's
// rounds and approval, the blind-test runs, and a drafted PR before one is open. One line under the stepper.
function stageDetails(t: Snapshot, known: PullRequest | null): string {
  const plan = [t.planRounds ? `${t.planRounds} plan review round${t.planRounds === 1 ? '' : 's'}` : '',
    t.planApproved ? `approved ${t.planApproved}` : ''].filter(Boolean).join(', ')
  const unmet = unmetNow(t)
  return [
    unmet.length > 0 ? unmetWords(unmet).details : '',
    t.isBug ? 'bug fix: proven when its reproduction passes and fails without the fix' : '',
    t.isFast ? 'fast path: no plan round, one reviewer' : '',
    t.signoff ? `mockup signed off ${t.signoff}` : '',
    plan,
    t.risk !== 'LOW' && t.blindRuns ? `blind test: ${t.blindRuns} run${t.blindRuns === 1 ? '' : 's'}` : '',
    isPrStage(t.status) && !(known && known.number > 0) ? prDetail(known, t.prDrafted) : '',
  ].filter(Boolean).join(' · ')
}

// A known PR's state in a word or two, for after its linked number: '' when GitHub couldn't be asked.
const prState = (p: PullRequest) =>
  p.state === 'MERGED' ? 'merged' : p.state === 'CLOSED' ? 'closed without merging' : p.state === 'OPEN' ? (p.isDraft ? 'draft, open' : 'open') : ''

// Counts in the findings tree's marks (`✗1 n1 p1`), or `clean`.
const findingsText = (f: Findings) => markText(f) || 'clean'

// A review round in the Review rounds summary: `r1 ✗1`, `r2 clean`, `r3 reviewing`; in words for a label.
const roundText = (r: Round) => `r${r.n} ${r.findings === null ? 'reviewing' : r.findings.important > 0 ? `✗${r.findings.important}` : 'clean'}`
const roundWords = (r: Round) => `round ${r.n}: ${r.findings === null ? (r.candidates === null ? 'reviewing' : 'voting')
  : markWords({ important: r.findings.important, nit: 0, preExisting: 0 })}`

// Each recorded agent's row head, by id: its role's label, the lens its prompt gives, and the stage and round its
// report path names (whereOf), with a repeated head told apart by its place among the repeats (headsOf).
function agentHeads(crew: QuorumAgent[]): Map<string, string> {
  const heads = headsOf(crew.map(a => [ROLE_LABEL[a.role] ?? a.type, a.lens, whereOf(a.reportPath)].filter(Boolean).join(' · ')))
  return new Map(crew.map((a, i) => [a.id, heads[i] ?? a.type]))
}

// The roles of the recorded agents still running.
const runningRoles = (crew: QuorumAgent[]) => crew.filter(a => a.endedAt === null).map(a => a.role)
// A plan or code round's Now, from round 1 on, with the conditional reviewers that run joined to its roster
// (withRunning); any other Now as it is.
const nowWith = (now: Now, running: string[]): Now =>
  ((now.kind === 'plan' || now.kind === 'review') && now.round > 0 ? { ...now, reviewers: withRunning(now.kind, now.reviewers, running) } : now)
// A standalone review with the conditional reviewers that run joined to its roster, once its run has started.
const reviewWith = (r: Review, running: string[]): Review => (r.run > 0 ? { ...r, reviewers: withRunning('standalone', r.reviewers, running) } : r)

// How many of the round's reviewers have replied, for the band and the pane.
function reviewerProgress(now: Now): string {
  if (now.kind !== 'plan' && now.kind !== 'review' && now.kind !== 'spec') return ''
  const done = now.reviewers.filter(r => r.findings !== null).length
  return `reviewers ${done}/${now.reviewers.length}`
}

// Where a standalone review is: its reviewers, then the voter, then (FIXING) the builder.
function reviewProgress(r: Review): string {
  if (r.status === 'FIXING') return 'builder fixing'
  const done = r.reviewers.filter(x => x.findings !== null).length
  if (r.run > 0 && done === r.reviewers.length && r.voter.findings === null) return 'voter voting'
  return `reviewers ${done}/${r.reviewers.length}`
}

// A stale proof's counts may no longer hold, so they aren't shown.
function checkProgress(checks: Check[], hasProof: boolean, isStale: boolean): string {
  return !hasProof ? '' : isStale ? 'checks stale' : `checks ${checks.filter(c => c.result === 'PASS').length}/${checks.length}`
}

function nowTitle(now: Now, maxRounds: number): string {
  switch (now.kind) {
    case 'spec': return 'Spec review'
    case 'plan': return now.round === 0 ? 'Planning: the planner is writing plan.md' : `Plan review, round ${now.round} of ${now.of}`
    case 'review': return `Code review, round ${now.round} of ${now.of || maxRounds}`
    case 'build': return 'Build'
    case 'blind': return `Blind test, run ${now.blind.run}`
    case 'done': return 'Waiting for you'
  }
}

// The stage rail with the current stage's label (railOf), and the PR stage done once GitHub says the PR merged, which
// leaves a current PR stage with no label. `isAgentRunning`: an entry in the agents atom has no end.
function railFor(t: Snapshot, known: PullRequest | null, isAgentRunning: boolean): { stages: Stage[]; label: string; isFailing: boolean } {
  const r = railOf({ status: t.status, risk: t.risk, stage: t.stage, isFast: t.isFast, maxRounds: t.maxRounds, prDetail: prDetail(known, t.prDrafted), isAgentRunning, marks: t.marks })
  if (known?.state !== 'MERGED') return r
  const isCurrent = currentStage(r.stages)?.name === 'PR'
  return {
    stages: r.stages.map(s => (s.name === 'PR' ? { ...s, state: 'done' } : s)),
    label: isCurrent ? '' : r.label,
    isFailing: isCurrent ? false : r.isFailing,
  }
}

const nextFor = (t: Snapshot, known: PullRequest | null) => (isPrStage(t.status) ? prNext(known, t.prDrafted, t.next) : t.next)

const seconds = (a: QuorumAgent, now: number) => secs((a.endedAt ?? now) - a.startedAt)

// Place the cleared divider once, for this session's record, when an app surface is attached. Never awaited by a hook:
// it logs (without a `quorum:` prefix, which the app adds) what it can't do in an app, and throws nothing. It reads only this session's own record, never the folder; an id
// that isn't a plain id reads nothing.
async function checkCleared($: EngineInterface): Promise<void> {
  try {
    if (clearedLoad === null) return
    const id = await $.session.id().catch(() => '')
    if (!isSessionId(id)) return
    if (clearedAt === null || clearedAt.id !== id) {
      const { tasksRoot } = await gitPaths($, await $.session.root())
      const found = clearedPath(tasksRoot, id)
      if (found === null) return
      clearedAt = { id, path: found }
    }
    const { path } = clearedAt
    if (clearedSeen.has(id)) return
    const record = parseCleared((await readOr($, path)) ?? '')
    if (record === null || clearedSeen.has(id)) return
    clearedSeen.add(id)
    if (record.at === null || record.at < clearedLoad) return
    // A terminal alone draws no divider and says nothing: the hook's own line is the terminal's whole record.
    if (!(await $.session.surfaces()).some(s => s !== 'terminal')) return
    await update($, cleared, () => ({ session: id, record, isPlaced: false }))
    let why = ''
    try {
      const placed = await $.ui.place({ id: `cleared-${id}` })
      if (placed.isPlaced) {
        await update($, cleared, c => (c !== null && c.session === id ? { ...c, isPlaced: true } : c))
        return
      }
      why = placed.reason
    } catch (err) {
      why = err instanceof Error ? err.message : String(err)
    }
    await update($, cleared, c => (c !== null && c.session === id ? null : c))
    $.ui.log(`cleared divider not placed: ${why}`)
  } catch (err) {
    $.ui.log(`cleared divider check failed: ${err instanceof Error ? err.message : String(err)}`)
  }
}

// Re-read the task, the reviews, and the other tasks, and redraw. Announce a run's halt, escalation and end, and
// toast the other status changes worth interrupting for. The task's and the marker's writes and that decision run
// one refresh at a time (inOrder): each refresh decides from what the one before left in both atoms, so one change
// is one refresh's to tell. `o.isStart`: the read at a session start; `o.isEnter`: the read after `quorum-run enter`;
// `o.died`: the read after a main-session turn that ended on an API error or a refusal, announced here in a run.
async function refresh($: EngineInterface, maxRounds: number, forcePr = false, o: { isStart?: true; isEnter?: true; died?: 'error' | 'refusal' } = {}): Promise<Snapshot | null> {
  const before = await read($, task)
  const planned: { view: PlanView | null; notes: PlanNote[] } = { view: null, notes: [] }
  const session = await $.session.id().catch(() => '')
  const savesAt = noteSaves
  const after = await snapshot($, maxRounds, before, session, planned)
  if (edit && (!after || after.slug !== edit.slug || !EDIT_STATUSES.includes(after.status))) clearEdit()
  const sessionRoot = await $.session.root()
  const { tasksRoot } = await gitPaths($, sessionRoot)
  const marker = await readRun($, tasksRoot, session)
  // Whether the build has started, for where a run's end says it stopped: state.md's base_sha, which the task atom
  // doesn't hold. Read only for a BUILDING task.
  const hasBase = after?.status !== 'BUILDING' || scalar(parseFrontmatter((await readOr($, `${tasksRoot}/.tasks/${after.slug}/state.md`)) ?? ''), 'base_sha') !== ''
  const { isStatusChange } = await inOrder(async () => {
    // Each write answers the value it replaced, through a holder: the engine's scan takes an atom only where it is
    // named, so no helper can do the swap for both.
    const held: { was: Snapshot | null; ran0: RunMarker | null } = { was: after, ran0: marker }
    await update($, task, p => { held.was = p; return after })
    await update($, run, p => { held.ran0 = p; return marker })
    const { was, ran0 } = held
    // From here to the section's end nothing is awaited.
    // A start read, and the first read under another session id, count no read before them for entering a run
    // and for its end, and forget the quiet start and the run's task. For a halt the read before still counts
    // under the same id.
    const isNewId = session !== runSession
    const isFresh = o.isStart === true || isNewId
    runSession = session
    if (isFresh) {
      isQuiet = false
      lastShown = null
    }
    const ran = isFresh ? null : ran0
    const wasInRun = !isNewId && ran0 !== null
    const isStatusChange = was !== null && after !== null && was.slug === after.slug && was.status !== after.status
    // The quiet start ends when the task on show changes; a task going off show with none in its place isn't one.
    if (isQuiet && after && (!was || was.slug !== after.slug || was.status !== after.status)) isQuiet = false
    // Entering the run, after the line above: a change found at the entering read doesn't end the quiet it starts.
    if (marker && !isFresh && (ran === null || o.isEnter)) {
      isQuiet = true
      lastShown = null
    }
    // The task atom outlives a reload, so a fresh read doesn't take the run's task from it.
    if ((marker || ran) && !isQuiet) lastShown = after ? shownAs(after, hasBase) : was && !isFresh ? shownAs(was, wasBased) : lastShown
    wasBased = hasBase
    const mine = runTaskOf(after, hasBase)
    if (after && isStatusChange) {
      if ((marker || wasInRun) && (after.status === 'HALTED' || after.status === 'ESCALATED')) {
        // In a run at this read or the one before: announced, with no status toast.
        announce($, stoppedText(after.slug, after.status, after.escalatedCause))
      } else if (marker) {
        const words = runToast(after.status, after.risk, marker.until)
        if (words !== null) $.ui.toast(withSlug(after.slug, words))
      } else if (after.status === 'ESCALATED') {
        $.ui.toast(`${after.slug}: ${escalatedToast(after.escalatedCause, after.stopBlocks, after.stopTimeouts)}`)
      } else if (TOASTS[after.status]) {
        // Claude Code draws toasts under the plugin's name ("quorum"), so the text doesn't repeat it.
        $.ui.toast(`${after.slug}: ${TOASTS[after.status]}`)
      }
    }
    // A turn that died in a run, the quiet start included. A marker found gone at this read gives the run's end
    // alone, and a halt or an escalation its own message alone.
    if (o.died && marker && !(mine && isStuck(mine.status))) announce($, stoppedText(mine?.slug ?? '', o.died))
    // The run's end, with where it stopped. A halt or an escalation was announced already: the status says so, and
    // nothing is remembered.
    if (ran && !marker) {
      if (!(mine && isStuck(mine.status))) announce($, endedText(mine?.slug ?? '', mine?.where ?? ''))
      isQuiet = false
      lastShown = null
    }
    return { isStatusChange }
  })
  // A Files tab filter press holds only while its task stays in the stage it was pressed in: once this read finds that
  // task in another stage, the press is forgotten, so a later return to that stage starts on its default again.
  if (after) {
    const stage = currentStage(railFor(after, prOf(after, await read($, pr)), false).stages)?.name ?? ''
    await update($, filesShow, s => (s && s.slug === after.slug && s.stage !== stage ? null : s))
  }
  const found = await reviewsSnapshot($, tasksRoot, session, sessionRoot)
  await update($, reviews, () => found)
  const shown = await mapToShow($, tasksRoot, session, sessionRoot, after)
  await update($, map, () => shown)
  // While a map session takes the pane, the task on show is listed first under Other tasks.
  const elsewhere = await othersSnapshot($, tasksRoot, after?.slug ?? '', shown?.isSession && after ? after.slug : '')
  await update($, otherTasks, () => elsewhere)
  const named = !after && isSessionId(session) ? await otherSessionSlugs($, tasksRoot, session) : []
  await update($, sessionTasks, () => named)
  // A save that wrote plan-notes.md after this refresh read it left the newer notes in the atom.
  await update($, planTab, p => ({ openedFor: p?.openedFor ?? '', view: planned.view, isUp: p?.isUp ?? false, notes: noteSaves !== savesAt && p && p.view?.slug === planned.view?.slug ? p.notes : planned.notes }))
  void syncPlanPane($, after)
  // In the background, so a slow GitHub never holds up the turn; a failed lookup just leaves the last answer.
  if (after) void lookupPr($, after, forcePr).catch(() => undefined)
  // The same for quorum-map, run again at once when the task on show changes status.
  if (shown) void lookupMapStates($, shown.slug, tasksRoot, shown.tasks ?? [], isStatusChange).catch(() => undefined)
  // An ended agent's report, saved after its end, shows from this read on.
  await readOutcomes($)
  void checkCleared($)
  return after
}

// Tick while any Quorum agent runs, and stop once none does.
function keepTicking($: EngineInterface, all: QuorumAgent[]) {
  const isRunning = all.some(a => a.endedAt === null)
  if (isRunning && ticker === null) {
    ticker = $.clock.every(1000, () => { void $.clock.now().then(now => update($, clock, () => now)) })
  } else if (!isRunning && ticker !== null) {
    ticker.cancel()
    ticker = null
  }
}

// Mark agents the engine no longer runs as finished, and answer the list as settled: after a reload or resume, so
// none ticks forever, and at the re-read that would start a run's wait, so one whose end the dashboard never saw
// doesn't keep the run reading as going. An agent the engine lists is still at work unless its `status` is one of
// the three AgentStatus gives as ended (`completed`, `failed`, `killed`): `pending`, `running`, `waiting` (held
// mid-turn, as on an Agent call of its own) and `idle` all count as live, and so would a status a later engine adds.
// `status`, not `taskStatus`: its type names the ended ones outright, and `taskStatus` has `paused`, which it
// doesn't place on either side. Counting too many as live only puts the wait off until the agent's own end.
async function settleAgents($: EngineInterface): Promise<QuorumAgent[]> {
  const live = new Set((await $.agent.list()).filter(a => a.status !== 'completed' && a.status !== 'failed' && a.status !== 'killed').map(a => a.id))
  const now = await $.clock.now()
  const all = await update($, agents, list => list.map(a => (a.endedAt === null && !live.has(a.id) ? { ...a, endedAt: now, callSince: null } : a)))
  keepTicking($, all)
  return all
}

// Whether the agents atom holds `id`, read with no write: a step of any other agent records nothing. False when the
// read fails.
async function isRecorded($: EngineInterface, id: string): Promise<boolean> {
  try {
    return (await read($, agents)).some(a => a.id === id)
  } catch {
    return false
  }
}

// A recorded agent's step starts: its current call has ended. An agent marked ended runs again, as after a stop
// save-report.sh blocked (its turn ended, and it goes on): it reads as running, its outcome is read again at its next
// end, and the clock ticks. One agents write; a failure leaves the atom as it was.
async function endCall($: EngineInterface, id: string) {
  try {
    const now = await $.clock.now()
    const all = await update($, agents, list => list.map(a => (a.id === id ? { ...a, callSince: null, stepAt: now, ...(a.endedAt === null ? {} : { endedAt: null, outcome: null }) } : a)))
    doneIds.delete(id)
    keepTicking($, all)
  } catch {
    // The dashboard only watches: the call stays current until the step's end writes.
  }
}

// A recorded agent's step streamed a chunk: note its time in memory, with no write and nothing awaited. A clock read
// that resolves after the agent's end notes nothing.
function noteChunk($: EngineInterface, id: string) {
  void $.clock.now().then(now => {
    if (!doneIds.has(id)) chunkAt.set(id, now)
  }).catch(() => undefined)
}

// A recorded agent's step ended: add its usage to the tokens, its calls to the log (the last LOG_CALLS), its text that
// isn't empty as the answer, and for a reviewer the files its calls tried to read. One agents write, built from the
// atom's value inside `update`; a failure leaves the atom as it was.
async function recordStep($: EngineInterface, id: string, step: TurnStepResult) {
  try {
    const now = await $.clock.now()
    const used = step.usage
    const uses = step.toolUses
    const calls = uses.map(callOf)
    const answer = step.answer ? cutEnd(mask(step.answer), ANSWER_CELLS) : ''
    await update($, agents, all => all.map(a => {
      if (a.id !== id) return a
      let reads = a.reads
      let readsAll = a.readsAll
      if (REVIEWER_TYPES.includes(a.type)) {
        for (const use of uses) {
          const r = readsOf(use)
          reads = [...reads, ...r.paths.filter((p, i) => !reads.includes(p) && r.paths.indexOf(p) === i)].slice(0, READS_MAX)
          readsAll = readsAll || r.isAll
        }
      }
      const cached = used ? used.cache_read_input_tokens : 0
      return {
        ...a,
        tokensIn: a.tokensIn + (used ? used.input_tokens + cached + used.cache_creation_input_tokens : 0),
        tokensCached: a.tokensCached + cached,
        tokensOut: a.tokensOut + (used ? used.output_tokens : 0),
        calls: [...a.calls, ...calls].slice(-LOG_CALLS),
        callCount: a.callCount + calls.length,
        callSince: calls.length ? now : null,
        stepAt: now,
        answer: answer || a.answer,
        reads,
        readsAll,
      }
    }))
  } catch {
    // The dashboard only watches: the step's calls and usage go unrecorded.
  }
}

// Where an ended agent's report may be: the task's roots in the order a task's files are read, or with no task on
// show the session root and the root whose .tasks/ it uses; no '' and no repeats.
async function outcomeRoots($: EngineInterface): Promise<string[]> {
  const t = await read($, task)
  let roots = t?.roots
  if (!roots) {
    const sessionRoot = await $.session.root()
    roots = [sessionRoot, (await gitPaths($, sessionRoot)).tasksRoot]
  }
  return [...new Set(roots.filter(r => r !== ''))]
}

// Each ended agent with a report path and no outcome yet: the first line of the first `<root>/<reportPath>` found,
// masked and cut. One agents write lands every outcome found; an agent whose file is missing is read again next time.
// Never in turn.step. Failures are caught.
async function readOutcomes($: EngineInterface) {
  try {
    const due = (await read($, agents)).filter(a => a.endedAt !== null && a.reportPath !== '' && a.outcome === null)
    if (!due.length) return
    const roots = await outcomeRoots($)
    const found = new Map<string, string>()
    for (const a of due) {
      for (const root of roots) {
        const text = await readOr($, `${root}/${a.reportPath}`)
        if (text === null) continue
        found.set(a.id, cutEnd(mask(text.split('\n')[0] ?? ''), OUTCOME_CELLS))
        break
      }
    }
    if (found.size) await update($, agents, all => all.map(a => (a.outcome === null && found.has(a.id) ? { ...a, outcome: found.get(a.id)! } : a)))
  } catch {
    // The dashboard only watches: the rows read `no report` until a later read finds the file.
  }
}

// Record a successful Edit, Write or NotebookEdit of a file of the task, in Build or review, as its current edit:
// it flashes for FLASH_MS, with one timer that redraws when the flash ends. Reads no files, and never throws.
async function noteEdit($: EngineInterface, rawPath: string, agentId: string | undefined, ran: { deny?: string; isError?: true }) {
  try {
    if (ran.deny !== undefined || ran.isError) return
    const t = await read($, task)
    if (!t || !EDIT_STATUSES.includes(t.status)) return
    const cwd = await $.session.cwd().catch(() => $.session.root())
    const path = editPath(rawPath, cwd, t.roots)
    if (path === null) return
    edit = { slug: t.slug, path, agentId: agentId ?? null, at: await $.clock.now() }
    flash?.cancel()
    // A superseded timer was cancelled; the guard keeps one that still fires from clearing a newer one.
    const mine: Timer = $.clock.after(FLASH_MS, () => {
      if (flash === mine) flash = null
      $.ui.invalidate('ui.render')
    })
    flash = mine
    $.ui.invalidate('ui.render')
  } catch {
    // The dashboard only watches: a failed note leaves the last edit as it was.
  }
}

// Start a skill record of `name`: live, with `args`, or with no `args` (undefined) the args of a record of the same
// name and session that isn't ended ('' else); its tool words stay only from a live one of the same name. An `args`
// of '' sets ''. `n` is the stored one plus 1.
async function writeRecord($: EngineInterface, name: string, args?: string): Promise<void> {
  const at = await $.clock.now()
  const session = await $.session.id().catch(() => '')
  await update($, skill, (r): SkillRecord => {
    const same = r !== null && r.name === name && r.session === session && r.state !== 'ended'
    return { name, args: args ?? (same ? r.args : ''), at, n: (r?.n ?? 0) + 1, session, state: 'live', tool: same && r.state === 'live' ? r.tool : '' }
  })
}

// What a command skill's start owes, once per submission: a fresh agent list, a refresh, and the set opened unasked.
async function runJobs($: EngineInterface, maxRounds: number): Promise<void> {
  await update($, agents, all => all.filter(a => a.endedAt === null))
  await refresh($, maxRounds)
  void openUnasked($)
}

// This session's skill record while it isn't ended, else null.
async function liveRecord($: EngineInterface): Promise<SkillRecord | null> {
  const r = await read($, skill)
  return r !== null && r.state !== 'ended' && r.session === (await $.session.id().catch(() => '')) ? r : null
}

// At the end of the main turn `turn`, settle the live skill record `owned` (its `n`, read at that end; null for none)
// once no Quorum agent is live: ended with no task on show, at MERGED, at a plan waiting on approval, or at a finished
// stage (the current mark `next`, `waiting` or `stuck`), and paused at an unfinished one (`active`). The write checks
// the turn and the record inside the update, so a turn started since, or a newer command's record, stays as it is.
async function settleRecord($: EngineInterface, turn: number, owned: number | null): Promise<void> {
  if (owned === null) return
  const all = await settleAgents($).catch(() => read($, agents))
  if (all.some(a => a.endedAt === null)) return
  const t = await read($, task)
  let state: 'ended' | 'paused' = 'ended'
  if (t && t.status !== 'MERGED' && !isApproveWait(t.status, t.marks)) {
    const current = currentStage(railFor(t, prOf(t, await read($, pr)), false).stages)
    if (current?.state === 'active') state = 'paused'
  }
  await update($, skill, r => (turn === turnNo && r?.n === owned && r.state === 'live' ? { ...r, state } : r))
}

// The task badge the band and the Now card draw (badgeFor), with what decided it: the rail, the type of the latest
// started Quorum agent still running (null while this session's standalone review runs, since its agents leave the
// task badge alone), and this session's skill record's state and tool words (no state for a standalone review's
// record, `quorum:review`).
async function badgeNow($: EngineInterface, t: Snapshot, known: PullRequest | null): Promise<{ badge: Badge; rail: ReturnType<typeof railFor>; agentType: string | null; record: 'live' | 'paused' | null; tool: string }> {
  const isReviewing = liveReview(await read($, reviews)) !== null
  const agentType = isReviewing ? null : (await read($, agents)).findLast(a => a.endedAt === null)?.type ?? null
  const r = await liveRecord($)
  const record = r && r.name !== 'quorum:review' && r.state !== 'ended' ? r.state : null
  const rail = railFor(t, known, agentType !== null)
  const badge = badgeFor({ slug: t.slug, status: t.status, risk: t.risk, isFast: t.isFast, blindRuns: t.blindRuns, marks: t.marks, rail, agentType, record })
  return { badge, rail, agentType, record, tool: record === 'live' ? r?.tool ?? '' : '' }
}

// Redraw for a change of `runTurn`, which no atom holds. Never throws.
function redraw($: EngineInterface) {
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // The dashboard only watches: the next redraw shows it.
  }
}

// Save the Plan pane's note `key` (`step:<n>` or `whole`) of task `slug` as `value`: the dashboard's only write. It
// reads .tasks/<slug>/plan-notes.md afresh (a read that fails counts as an empty file only when fs.exists then says
// the file is missing), sets the note with setPlanNote, writes the result when it changed, and keeps the notes it
// wrote in the planTab atom. Only while the task on show is `slug` at PLANNING. A failure keeps `value` as that box's
// draft and its message as that box's error, leaving every other box's; a save clears only its own. Never awaited by
// the Input, and never throws.
async function saveNote($: EngineInterface, slug: string, key: string, value: string): Promise<void> {
  const k = `${slug}:${key}`
  try {
    const t = await read($, task)
    const p = await read($, planTab)
    if (t?.slug !== slug || t.status !== 'PLANNING') throw new Error('the plan no longer waits for approval')
    const n = /^step:(\d+)$/.exec(key)?.[1]
    const title = n === undefined || p?.view?.slug !== slug ? '' : (p.view.plan.steps.find(s => s.n === Number(n))?.title ?? '')
    const { tasksRoot } = await gitPaths($, await $.session.root())
    const path = `${tasksRoot}/.tasks/${slug}/plan-notes.md`
    const text = await $.fs.read(path).catch(async (err: unknown) => {
      if (await $.fs.exists(path)) throw err
      return ''
    })
    const next = setPlanNote(text, { slug, key, title }, value)
    if (next !== text) {
      await $.fs.write(path, next)
      noteSaves++
    }
    const notes = parsePlanNotes(next)
    await update($, planTab, q => (q && q.view?.slug === slug ? { ...q, notes } : q))
    delete noteDrafts[k]
    delete noteErrors[k]
  } catch (err) {
    noteDrafts[k] = value
    noteErrors[k] = stripControls(err instanceof Error ? err.message : String(err))
  }
  redraw($)
}

// Announce `text`, without its control characters: a native notification through the person's own channel, and
// the same text as a toast that stays ANNOUNCE_TOAST_MS when it wasn't sent, when the call failed, or when the
// channel only rings a bell and shows no text. Waits for neither, and never throws.
function announce($: EngineInterface, text: string): void {
  const clean = stripControls(text)
  const toast = () => {
    try {
      $.ui.toast(clean, { timeoutMs: ANNOUNCE_TOAST_MS })
    } catch {
      // The dashboard only watches: the band and the Run card say the same for as long as it lasts.
    }
  }
  try {
    void $.ui.notify(clean).then(r => { if (!r.isSent || r.channel === 'terminal_bell') toast() }, () => toast())
  } catch {
    toast()
  }
}

// A question dialog of the main session, in a run and after its quiet start: announce that the run waits on the
// person, with the gate of the task on show (a run's task that is off show has none). Nothing is announced before
// the first read under this session id: after a `/clear`, which fires no `session.start`, the `run` atom may still
// hold another session's marker. Never awaited by its caller, and never throws.
async function announceWaiting($: EngineInterface): Promise<void> {
  try {
    if (isQuiet) return
    if ((await $.session.id().catch(() => '')) !== runSession) return
    if ((await read($, run)) === null) return
    const t = await read($, task)
    // A refresh may have entered the run while those were read.
    if (isQuiet) return
    const mine = runTaskOf(t)
    announce($, waitingText(mine?.slug ?? '', t ? gateNow(t.status) : ''))
  } catch {
    // The dashboard only watches: the band says the run waits for as long as the dialog is open.
  }
}

// The main session's turn `turn` ended: note how, that no main turn runs, and that no question is open (Esc closed a
// dialog with no result), unless a later turn has started. Awaits nothing, so no turn can start between the check and
// the write. Never throws.
function noteTurnEnd($: EngineInterface, reason: RunTurn['ended'], turn: number) {
  if (turn !== turnNo) return
  runTurn = { ...runTurn, asking: 0, approvals: 0, ended: reason, isIdle: false, isRunning: false }
  redraw($)
}

// After the main session's turn `turn` ended, or after a Quorum agent ended once `turn` had ended with an answer:
// in a run set the one re-read of the task, RUN_REREAD_MS on, without waiting for it (a re-read still pending is
// replaced). Only at that re-read does an answered turn start to read as waiting, and only if no turn started
// since, the run is still there, and no Quorum agent is running: until its agents have ended the run is going. An
// unended agent the engine's own list no longer holds counts as ended there (settleAgents): its end never reached
// the dashboard. A re-read that finds a newer one pending once it has read (an agent ended meanwhile) starts no
// wait and leaves it to that one. The
// wait starts once for a turn, and is announced there, once, after the quiet start and unless the run's
// task is HALTED or ESCALATED (that was announced, or is at this read): nothing is awaited between the turn check
// and the write and the announcement. A turn's end that gets here after a later turn's end set its re-read, or after
// a session start dropped it, sets none: nothing is awaited between that check and the write. Never throws.
async function setReread($: EngineInterface, turn: number, maxRounds: number) {
  try {
    if ((await read($, run)) === null) return
    if (turn < rereadTurn) return
    rereadTurn = turn
    reread?.cancel()
    // A superseded timer was cancelled; the guard keeps one that still fires from doing a newer one's work.
    const mine: Timer = $.clock.after(RUN_REREAD_MS, () => {
      if (reread !== mine) return
      reread = null
      void (async () => {
        try {
          await refresh($, maxRounds)
          // Whether this re-read may start the wait. Not with a newer re-read pending (a Quorum agent ended while
          // this one read): that one starts it, RUN_REREAD_MS after the agent's end.
          const isDue = () => reread === null && turn === turnNo && runTurn.ended === 'answer' && !runTurn.isIdle
          // Only a re-read that would start the wait asks the engine which agents it still runs (with no answer,
          // the list as it is). That awaits, so the run and the task are read after it, and the turn is checked again:
          // the wait needs both answers, since one not due at first never asked about the agents, and a newer
          // re-read's timer may fire while this one reads on.
          const wasDue = isDue()
          const isWorking = wasDue && (await read($, run)) !== null && (await settleAgents($).catch(() => read($, agents))).some(a => a.endedAt === null)
          const isInRun = (await read($, run)) !== null
          const t = await read($, task)
          if (wasDue && isDue() && isInRun && !isWorking) {
            runTurn = { ...runTurn, isIdle: true }
            const mine = runTaskOf(t)
            if (!isQuiet && !(mine && isStuck(mine.status))) announce($, waitingText(mine?.slug ?? '', t ? gateNow(t.status) : ''))
          }
          redraw($)
        } catch {
          // A failed re-read leaves the run as it read; the next refresh reads the task again.
        }
      })()
    })
    reread = mine
  } catch {
    // The dashboard only watches: with no re-read the turn reads as it ended.
  }
}

function open($: EngineInterface, focus?: true) {
  return $.ui.open({ id: PANE, title: 'Quorum', ...(focus ? { focus } : {}) })
}

// Open the Plan pane for task `slug`, with focus when `focus` is true, and record the slug. The open comes before any
// await, so a press's open is the person's, and the slug is written in the same run; the in-flight count drops once
// the `isUp` mark's write has settled too. A refused or unplaced open clears the mark, and a placed one sets it unless
// a close of the pane came after the call. It does nothing else. Never throws.
async function openPlan($: EngineInterface, slug: string, focus: boolean): Promise<void> {
  planOpening++
  planOpens++
  try {
    const shutsAt = planShuts
    const opening = $.ui.open({ id: PLAN_PANE, title: TAB_TITLE[PLAN_PANE], ...(focus ? { focus } : {}) })
    const written = update($, planTab, p => ({ openedFor: slug, view: p?.view ?? null, isUp: p?.isUp ?? false, notes: p?.notes ?? [] }))
    const [opened] = await Promise.allSettled([opening, written])
    const isPlaced = opened.status === 'fulfilled' && opened.value.isPlaced
    await update($, planTab, p => (p === null ? p : !isPlaced ? { ...p, isUp: false } : planShuts === shutsAt ? { ...p, isUp: true } : p))
  } catch {
    // The dashboard only watches: the Plan card's button stays the way in.
  } finally {
    planOpening--
  }
}

// The plan question: open the Plan pane for a PLANNING task with steps, with focus, through openTabs, so it keeps its
// place in the set. An unasked open skips a Plan closed by hand; the next question opens it all the same. Never
// awaited by its caller, and never throws.
async function openPlanAtQuestion($: EngineInterface): Promise<void> {
  try {
    const t = await read($, task)
    if (!t || t.status !== 'PLANNING' || t.steps.length === 0) return
    const listed = (await $.ui.panes()).map(p => p.id)
    await openTabs($, [PLAN_PANE], t.slug, true, listed)
  } catch {
    // As openPlan.
  }
}

// The ids of `panes` that are up: listed and placed. A listed pane held undrawn counts as missing.
function upOf(panes: readonly { id: string; isPlaced: boolean }[]): string[] {
  return panes.filter(p => p.isPlaced).map(p => p.id)
}

// Close Plan as the dashboard's own close: counted in planShuts before and after it takes effect, with its `isUp` mark
// cleared, as syncPlanPane's close does. Never throws.
async function shutPlan($: EngineInterface): Promise<void> {
  planShuts++
  try {
    await $.ui.close({ id: PLAN_PANE })
  } catch {
    // A refused close leaves the pane up; the next refresh looks again.
  } finally {
    planShuts++
  }
  await update($, planTab, p => (p && p.isUp ? { ...p, isUp: false } : p)).catch(() => undefined)
}

// Open the set's tabs `ids` (in set order) for task `slug`, Plan through openPlan, with focus on the first only when
// `isFocusFirst`. `listed`: the ids the engine lists. An open of a tab not listed puts it last in the tab row, so the
// listed tabs after the first such one (reopenAfter) close and reopen behind it, in set order and with no focus.
// Those closes are the dashboard's own, so its `ui.close` hooks set no hand-close mark for them. The closes and all
// the opens are called before any await: the engine counts only a press's opens before its first await as the
// person's, and holds a later one undrawn below 110 columns, with no tab (live-check.md). Once all have settled, the
// Plan `isUp` mark, which its close cleared, is set from the pane list, and the reopened tabs whose close landed after
// their reopen (the test kit's engine does that) are opened again, once (`isRetry`): that time the reopened tabs wait
// for their closes. Once all have settled it redraws, since a pane the engine now lists changes what the Quorum pane
// draws and no atom holds the list. Resolves once all have settled; never throws.
async function openTabs($: EngineInterface, ids: string[], slug: string, isFocusFirst: boolean, listed: string[], isRetry = false): Promise<void> {
  const calls: Promise<unknown>[] = []
  const openOne = (id: string, focus: boolean) => (id === PLAN_PANE ? openPlan($, slug, focus) : $.ui.open({ id, title: TAB_TITLE[id] ?? id, ...(focus ? { focus } : {}) }))
  try {
    const again = reopenAfter(ids, listed)
    const closes = again.map(id => (id === PLAN_PANE ? shutPlan($) : $.ui.close({ id })))
    const opens = TAB_ORDER.filter(id => ids.includes(id) || again.includes(id))
    const firstAgain = isRetry ? opens.findIndex(id => again.includes(id)) : -1
    const now = firstAgain < 0 ? opens : opens.slice(0, firstAgain)
    now.forEach((id, i) => calls.push(openOne(id, isFocusFirst && i === 0)))
    if (firstAgain >= 0) {
      await Promise.allSettled(closes)
      for (const id of opens.slice(firstAgain)) calls.push(openOne(id, false))
    } else if (again.length > 0) {
      await Promise.allSettled([...closes, ...calls])
      const panes = await $.ui.panes()
      const lost = again.filter(id => !panes.some(p => p.id === id))
      if (again.includes(PLAN_PANE) && !lost.includes(PLAN_PANE)) {
        const isPlaced = panes.some(p => p.id === PLAN_PANE && p.isPlaced)
        await update($, planTab, p => (p === null ? p : { ...p, isUp: isPlaced }))
      }
      if (lost.length > 0) calls.push(openTabs($, lost, slug, false, panes.map(p => p.id), true))
    }
  } catch {
    // The dashboard only watches: the command and the Dashboard button stay the way in.
  }
  await Promise.allSettled(calls)
  redraw($)
}

// Forget the hand closes of the tabs `opened`, or every one when Quorum wasn't up (`isQuorumUp` false). Never throws.
async function forgetClosed($: EngineInterface, opened: string[], isQuorumUp: boolean): Promise<void> {
  await update($, handClosed, marks => (isQuorumUp ? marks.filter(id => !opened.includes(id)) : [])).catch(() => undefined)
}

// The unasked open (a session start, a command skill's jobs): the due tabs the person didn't close by hand, none while
// Quorum is among those, with no focus. Never throws.
async function openUnasked($: EngineInterface): Promise<void> {
  try {
    const t = await read($, task)
    const ids = unaskedTabs(dueTabs(t?.status ?? ''), await read($, handClosed))
    if (ids.length === 0) return
    const listed = (await $.ui.panes()).map(p => p.id)
    await openTabs($, ids, t?.slug ?? '', false, listed)
  } catch {
    // The dashboard only watches: the command opens it.
  }
}

// Close Agents and Files, and Plan unless a plan question is open (an approval call while the task on show is
// PLANNING). The dashboard's own closes: they set no hand-close mark. Never throws.
async function closeRest($: EngineInterface): Promise<void> {
  try {
    const t = await read($, task)
    const isAsked = (runTurn.approvals ?? 0) > 0 && t?.status === 'PLANNING'
    const closes: Promise<unknown>[] = [AGENTS_PANE, FILES_PANE].map(id => $.ui.close({ id }))
    if (!isAsked) closes.push(shutPlan($))
    await Promise.allSettled(closes)
  } catch {
    // A refused close leaves its pane up.
  }
}

// A press of the band's Dashboard button, with the due tabs, the ones up and the ones listed as its draw read them:
// it reopens the missing tabs (reopenTabs) with focus on the first, before any await, then forgets their hand closes
// (every one when Quorum wasn't up). With none missing it only brings Quorum forward. Never closes one.
async function pressDashboard($: EngineInterface, due: string[], up: string[], listed: string[], slug: string): Promise<void> {
  const ids = reopenTabs(due, up)
  if (ids.length === 0) {
    await open($, true).catch(() => undefined)
    return
  }
  await openTabs($, ids, slug, true, listed)
  await forgetClosed($, ids, up.includes(PANE))
}

// Close the Plan pane once the plan is done with: when it is up and no task is on show (`t`), the task on show isn't
// the one it was opened for (none recorded counts as it), or the task is neither PLANNING nor BUILDING. Not while an
// open is in flight, nor when one started during the awaits: what's judged is read after the last await, and
// nothing is awaited between that check and the close, so no press lands between them. The recorded slug is
// cleared only if it is still the one judged, so a press's later write stays; that close also clears the `isUp` mark.
// Last, it sets the mark from the latest `ui.panes()` answer (placed sets, absent or unplaced clears), unless an
// open or a close of the pane happened during its awaits. Never awaited, and never throws.
async function syncPlanPane($: EngineInterface, t: Snapshot | null): Promise<void> {
  try {
    if (planOpening > 0) return
    const gen = planOpens
    let shut = planShuts
    let listed = (await $.ui.panes()).find(p => p.id === PLAN_PANE)
    if (listed) {
      const judged = (await read($, planTab))?.openedFor ?? ''
      if (planOpening > 0 || planOpens !== gen) return
      const isDone = !t || (judged !== '' && judged !== t.slug) || (t.status !== 'PLANNING' && t.status !== 'BUILDING')
      if (isDone) {
        planShuts++
        await $.ui.close({ id: PLAN_PANE })
        planShuts++
        await update($, planTab, p => (p && p.openedFor === judged ? { ...p, openedFor: '', isUp: false } : p))
        shut = planShuts
        listed = (await $.ui.panes()).find(p => p.id === PLAN_PANE)
      }
    }
    await update($, planTab, p => (p && planOpening === 0 && planOpens === gen && planShuts === shut ? { ...p, isUp: listed?.isPlaced === true } : p))
  } catch {
    // A refused close leaves the pane up; the next refresh looks again.
  }
}

// The band's row, as the AbovePrompt hook draws it: null where the hook leaves the band to the engine (no task, review
// or map to show, or a survey owns the band).
async function bandItems($: EngineInterface, e: RenderOf<'AbovePrompt'>) {
  const t = await read($, task)
  // A running reviewer that hasn't replied yet counts in its round (nowWith, reviewWith).
  const running = runningRoles(await read($, agents))
  const live = liveReview(await read($, reviews))
  const r = live && reviewWith(live, running)
  const m = await read($, map)
  if ((!t && !r && !m?.isSession) || e.props.hasSurvey) return null
  const { Box, Button, Text } = $.ui.resolve(e)
  const columns = e.props.bodyColumns ?? 120
  // The Dashboard button's press (pressDashboard) works from the panes as this draw lists them.
  const panes = await $.ui.panes().catch(() => [])
  const pressOpen = () => pressDashboard($, dueTabs(t?.status ?? ''), upOf(panes), panes.map(p => p.id), t?.slug ?? '')
  // A map session: four items, so the band never crowds. The badge is amber while the map waits on the person; the
  // phase dots, then the current phase by name.
  if (m?.isSession) {
    const phases = mapStepper(m, await read($, mapStates))
    const current = phases[mapPhase(m)]
    return (
      <Box flexDirection="row" gap={2}>
        <Text backgroundColor={mapWaits(m) ? 'warning' : 'claude'} color="inverseText" bold> MAP </Text>
        <Text dimColor>{m.slug}</Text>
        <Text>
          {phases.map((p, i) => <Text key={`phase-${i}`} color={p[0]?.color}>{p[0]?.text}</Text>)}
          <Text bold>{current?.[1]?.text ?? ''}</Text>
        </Text>
        <Button key="open" label="Dashboard" onPress={pressOpen} />
      </Box>
    )
  }
  // No task, only a review: its status, what it reviews, and how far it got.
  if (!t && r) {
    return (
      <Box flexDirection="row" gap={2}>
        <Text backgroundColor="claude" color="inverseText" bold> {r.status} </Text>
        {columns >= 90 ? <Text dimColor>{r.id} · {r.risk}</Text> : null}
        <Text bold>{reviewProgress(r)}</Text>
        <Button key="open" label="Dashboard" onPress={pressOpen} />
      </Box>
    )
  }
  if (!t) return null
  const known = prOf(t, await read($, pr))
  // The badge's words, colour and Next from the status, the markers, the running agent and the skill record; the
  // raw status is the Task card's.
  const now = await badgeNow($, t, known)
  const { stages: rail, label: currentLabel } = now.rail
  const problems = problemsOf(t)
  const progress = [reviewerProgress(nowWith(t.now, running)), checkProgress(t.checks, t.proof !== null, t.isProofStale)].filter(Boolean).join(' · ')
  // The recorded change's file count, once the build has a base (the Task card's footprint line).
  const fp = t.files ? footprint(t.files, t.rounds, t.head, awaitingOf(t.codeView, t.rereview)) : null
  // Each item's text as drawn, '' for one not on show at this width.
  const badge = ` ${columns >= 110 ? now.badge.long : now.badge.short} `
  // While a command runs with no agent, the words of its last tool call in this turn, after the rail.
  const trail = now.record === 'live' && now.agentType === null ? now.tool : ''
  const id = columns >= 90 ? `${t.slug} · ${t.risk}` : ''
  const progressText = columns >= 110 ? progress : ''
  const filesText = columns >= 110 && fp ? plural(fp.files, 'file') : ''
  const problem = (columns >= 110 ? problems.join(' · ') : problems[0]) ?? ''
  // A review running beside the task, briefly: the pane has the rest.
  const reviewText = r && columns >= 110 ? `${r.id}: ${reviewProgress(r)}` : ''
  // During a run: its words in Next's place while it goes or waits, and `run stopped` beside a Next once it stopped.
  const marker = await read($, run)
  const view = marker ? runView(marker, t.status, t.risk, runTurn, t.isFast, t.escalatedCause) : null
  const isStopped = view?.state === 'stopped'
  const words = view ? runForms(view, columns, problem !== '') : null
  // Next only at a ready, sign-off, halted or merged moment, with nothing running (nextOf): a stopped run's ready
  // stage continues it with `/quorum:run` and its `--until`, never `--yes`.
  const nextCmd = nextOf(now.badge, { view, until: marker?.until ?? '' }, e.props.isWorking || now.agentType !== null || now.record === 'live')
  const nextLabel = columns >= 110 ? `▶ ${nextCmd}` : '▶ Next'
  // Outside a run the row gives way as a stopped run's does: the problem is cut, then the slug goes, then the dots
  // with their label, then the extras.
  const fit = fitRun(columns, {
    badge,
    id,
    rail: `${rail.map(s => GLYPH[s.state][0]).join('')}${currentLabel ? ` ${currentLabel}` : ''}`,
    extras: [progressText, filesText, reviewText],
    problem,
    buttons: [...(nextCmd ? [nextLabel] : []), 'Dashboard'],
    trail,
  }, view ? words?.forms ?? [] : [], view ? isStopped : true)
  const hasExtras = fit.hasExtras
  const shownProblem = fit.problem

  return (
    <Box flexDirection="row" gap={2}>
      <Text backgroundColor={now.badge.color} color="inverseText" bold>{badge}</Text>
      {id && fit.hasId ? <Text dimColor>{id}</Text> : null}
      {fit.hasRail ? (
        <Text>
          {rail.map(s => {
            const [glyph, color] = GLYPH[s.state]
            return <Text key={s.name} color={color}>{glyph}</Text>
          })}
          {currentLabel ? <Text bold> {currentLabel}</Text> : null}
        </Text>
      ) : null}
      {fit.trail ? <Text dimColor wrap="truncate-end">{fit.trail}</Text> : null}
      {progressText && hasExtras ? <Text dimColor>{progressText}</Text> : null}
      {filesText && hasExtras ? <Text dimColor>{filesText}</Text> : null}
      {shownProblem ? <Text color="error">{shownProblem}</Text> : null}
      {reviewText && hasExtras ? <Text dimColor>{reviewText}</Text> : null}
      {fit.words && words ? <Box flexShrink={0}><Text color={words.color} bold={words.isBold} wrap="truncate-end">{fit.words}</Text></Box> : null}
      <Box flexDirection="row" gap={1}>
        {nextCmd ? <Button key="next" variant="primary" label={nextLabel} onPress={() => void fillPrompt($, nextCmd)} /> : null}
        <Button key="open" label="Dashboard" onPress={pressOpen} />
      </Box>
    </Box>
  )
}

type RenderOf<C extends RenderComponent> = RenderInput<C>

type KeyArgs = Parameters<Hook<'ui.key'>>
// The key hooks' one body (they must be function literals, one per key): take the key and press the choice after
// answering, or let the key go on. Never awaits, so the answer is in time; the press's own failures end here.
export function takeKey(which: 'c' | 'k', $: KeyArgs[0], e: KeyArgs[1], next: KeyArgs[2]) {
  const id = liveOffer
  if (id === null || !offerKeys.keysShown || !offerKeys.isPromptEmpty || e.ctrl || e.meta || e.shift) return next(e)
  void Promise.resolve().then(() => (which === 'c' ? pressClear($, id) : pressContinue($, id, true))).catch(() => undefined)
  return {}
}

// Whether the prompt's text is empty: what the prompt hooks set offerKeys.isPromptEmpty from.
export const isEmptyText = (text: string) => !text.trim()

// Whether the keys show after the band's draw: only on the terminal, and only while the band draws the card's rows
// uncollapsed. null leaves them to the placed row's own hook (the live card is placed) or to a surface with no keys.
export function bandKeysShown(surface: string, isPlaced: boolean, hasCard: boolean, isCollapsed: boolean): boolean | null {
  return surface === 'terminal' && !isPlaced ? hasCard && !isCollapsed : null
}

// Whether the keys show after a placed row's draw: the live card's row in the viewport (an absent `onScreen` is the
// surface not saying); null for any other card or surface.
export function placedKeysShown(surface: string, isLive: boolean, onScreen: unknown): boolean | null {
  return surface === 'terminal' && isLive ? onScreen !== null : null
}

// Whether the live card shows the warning line.
export const isLiveWarned = () => liveOffer !== null && warnedOffer === liveOffer

export function retireOffer() {
  liveOffer = null
  liveResume = null
  warnedOffer = null
  offerKeys.isPromptEmpty = false
  offerKeys.keysShown = false
  offerEpoch++
}

// The card's form on a surface: the terminal's with keys or with buttons, the app's when probe (a) passed, else none.
export function formOf(surface: string): OfferForm | null {
  if (surface === 'terminal') return CLEAR_KEYS ? 'keys' : 'buttons'
  return CLEAR_APP_CARD ? 'app' : null
}

// The /clear offer card for `text`, the main turn's answer that ended with the offer: reads the gate setting and the
// task's files, keeps the card, and makes it the live one unless a turn or a session start or end came meanwhile.
// Never awaited by the turn's end and never throws: a read that fails draws the card with less on it.
export async function showOffer($: EngineInterface, text: string): Promise<void> {
  try {
    const epoch = offerEpoch
    const offer = parseClearOffer(text)
    if (offer === null) return
    const gate = gateOf(await $.config.list().catch(() => null))
    const root = await $.session.root().catch(() => null)
    // The slug's pattern allows no `/`, so no read leaves .tasks/.
    const dir = root === null ? null : `${(await gitPaths($, root)).tasksRoot}/.tasks/${offer.slug}`
    const found = await Promise.all(SAVED_FILES.map(async name => (dir !== null && (await readOr($, `${dir}/${name}`)) !== null ? name : null)))
    const id = Math.max(await $.clock.now().catch(() => 0), lastOfferId + 1)
    lastOfferId = id
    const placed = CLEAR_PLACED_ROW ? await $.ui.place({ id: `clear-offer-${id}` }).catch(() => null) : null
    const draft = await $.prompt.read().catch(() => null)
    offers.set(id, { ...offer, gate, saved: found.filter((n): n is (typeof SAVED_FILES)[number] => n !== null), id, isPlaced: placed?.isPlaced === true })
    for (const old of [...offers.keys()].slice(0, Math.max(0, offers.size - OFFERS_KEPT))) offers.delete(old)
    if (epoch !== offerEpoch) return
    liveOffer = id
    offerKeys.isPromptEmpty = draft !== null && draft.text.trim() === ''
    redraw($)
  } catch {
    // No card: the answer's own text still shows the offer.
  }
}

// The card as one column: its rows, each a Box keyed `clear-offer:<id>:<row>`, with the two choices' rows each inside a
// Button keyed `clear-offer:<id>:clear` and `:continue`, the card's only Buttons; null on a surface that draws none.
// Only the live card draws its choices; an older one keeps the lines that say what the offer was.
function offerCard($: EngineInterface, e: RenderOf<'AbovePrompt' | 'Placed'>, card: OfferCard, columns: number) {
  const form = formOf(e.surface)
  if (form === null) return null
  if (form === 'app') return appOfferCard($, e, card)
  const { Box, Button, Text } = $.ui.resolve(e)
  const rows = offerRows(card, form, columns, { isLive: card.id === liveOffer, isWarned: warnedOffer === card.id, isPlaced: card.isPlaced })
  const draw = (list: typeof rows.head) => list.map(row => (
    <Box key={`clear-offer:${card.id}:${row.key}`}>
      <Text>
        {row.parts.map((p, i) => <Text key={`part-${i}`} color={p.color} dimColor={p.isDim} bold={p.isBold}>{p.text}</Text>)}
      </Text>
    </Box>
  ))
  const labels = choiceLabels(card.resume)
  return (
    <Box flexDirection="column">
      {draw(rows.head)}
      {rows.clear.length > 0 ? (
        <Button key={`clear-offer:${card.id}:clear`} plain label={labels.clear} onPress={() => void pressClear($, card.id)}>
          <Box flexDirection="column">{draw(rows.clear)}</Box>
        </Button>
      ) : null}
      {rows.cont.length > 0 ? (
        <Button key={`clear-offer:${card.id}:continue`} plain label={labels.cont} onPress={() => void pressContinue($, card.id)}>
          <Box flexDirection="column">{draw(rows.cont)}</Box>
        </Button>
      ) : null}
      {draw(rows.foot)}
    </Box>
  )
}

// The app's card (form `app`), after prototypes/05-clear-offer.html "As a card": a bordered card with a header, the
// context bar and its gate mark, the saved files as chips, and the two choices side by side, each with its words and a
// native Button (the recommended one primary). Its Boxes are keyed as the terminal card's rows are
// (`clear-offer:<id>:<row>`), and its Buttons as theirs, so one press path serves both.
function appOfferCard($: EngineInterface, e: RenderOf<'AbovePrompt' | 'Placed'>, card: OfferCard) {
  const els = $.ui.resolve(e)
  const { Box, Button, Text } = els
  // The app's element table has Svg; a table without it (the terminal's, which never draws this card) draws no icon.
  const Svg = 'Svg' in els ? els.Svg : () => null
  const v = appOffer(card, { isLive: card.id === liveOffer, isWarned: warnedOffer === card.id })
  const labels = choiceLabels(card.resume)
  const k = (row: string) => `clear-offer:${card.id}:${row}`
  const press = (key: 'clear' | 'cont') => () => void (key === 'clear' ? pressClear($, card.id) : pressContinue($, card.id))
  return (
    <Box key={`clear-offer-card:${card.id}`} flexDirection="column" borderStyle="round" borderColor="claude" padding="sm" gap="sm">
      <Box key={k('title')} flexDirection="row" gap="sm" alignItems="center">
        <Svg source={BADGE_SVG} alt="clear" width={26} height={26} />
        <Box flexDirection="column">
          <Text size="caption" dimColor>{v.eyebrow}</Text>
          <Text weight="semibold">{v.title}</Text>
        </Box>
      </Box>
      <Box key={k('context')} flexDirection="row" gap="sm" alignItems="center">
        <Text size="footnote" dimColor>Context</Text>
        <Svg source={meterSvg(v.count, v.gate)} alt={v.gate === null ? `${v.count} requests` : `${v.count} requests, gate ${v.gate}`} />
      </Box>
      <Box key={k('legend')} flexDirection="row" flexWrap="wrap" columnGap="md" rowGap="xs" alignItems="center">
        {meterLegend(v.count, v.gate).map(l => (
          <Box key={`legend-${l.key}`} flexDirection="row" gap="xs" alignItems="center">
            <Svg source={iconSvg(l.icon, l.color)} alt={l.key} width={14} height={14} />
            <Text size="footnote" dimColor={l.key !== 'count'}>{l.text}</Text>
          </Box>
        ))}
      </Box>
      <Box key={k('saved')} flexDirection="row" gap="sm" alignItems="center">
        <Svg source={CARD_ICON.saved} alt="folder" width={14} height={14} />
        <Text size="footnote" dimColor>Saved</Text>
        {v.saved.length === 0 ? <Text mono size="footnote">{v.folder}</Text> : <Text color="success">✓</Text>}
        {v.saved.map(f => <Text key={`saved-${f}`} mono size="footnote">{f}</Text>)}
      </Box>
      {v.choices.length === 0 ? null : (
        <Box flexDirection="row" gap="sm">
          {v.choices.map(c => (
            <Box key={k(c.key)} flexDirection="column" flexGrow={1} borderStyle="round" borderColor={c.isRec ? 'claude' : 'subtle'} padding="sm" paddingBottom="md" gap="sm">
              <Box flexDirection="row" gap="xs" alignItems="center">
                <Svg source={c.key === 'clear' ? CARD_ICON.clear : CARD_ICON.cont} alt={c.key === 'clear' ? 'fresh' : 'keep going'} width={14} height={14} />
                <Text weight="semibold">{c.head}</Text>
                {c.isRec ? <Text size="caption" color="claude">recommended</Text> : null}
              </Box>
              <Text size="footnote" dimColor>{c.how}</Text>
              <Button key={k(c.key === 'clear' ? 'clear' : 'continue')} variant={c.isRec ? 'primary' : 'secondary'} label={c.key === 'clear' ? labels.clear : labels.cont} onPress={press(c.key)}>
                {c.button} <Text mono>{c.cmd}</Text>
              </Button>
            </Box>
          ))}
        </Box>
      )}
      {v.hint === '' ? null : <Box key={k('hint-0')}><Text size="footnote" dimColor>{v.hint}</Text></Box>}
      {v.warn === null ? null : <Box key={k('warn-0')}><Text color="warning">{v.warn}</Text></Box>}
    </Box>
  )
}

// Clear now: /clear alone, only over an empty draft, never sent; for the live card only. A draft it cannot read, or any
// other text, keeps the draft and shows the warning; a fill that fails or is refused shows nothing.
export async function pressClear($: EngineInterface, id: number): Promise<void> {
  if (id !== liveOffer) return
  warnedOffer = null
  redraw($)
  const draft = await $.prompt.read().catch(() => null)
  // A turn may have started while the read waited.
  if (id !== liveOffer) return
  if (draft !== null && draft.text === '/clear') return
  if (draft !== null && draft.text.trim() === '') {
    await $.prompt.fill({ text: '/clear', cursor: 6 }).catch(() => undefined)
    return
  }
  warnedOffer = id
  redraw($)
}

// Continue as is: the resume command through fillPrompt, the draft kept as its arguments; for the live card only.
// A key (`isKey`) went on the draft read when it was pressed, so it reads again: text that came since is kept and warned of.
export async function pressContinue($: EngineInterface, id: number, isKey = false): Promise<void> {
  if (id !== liveOffer) return
  const card = offers.get(id)
  warnedOffer = null
  redraw($)
  // The card's own `/clear` fill is not a draft of the person's: it gives way to the resume command, not its arguments.
  const draft = await $.prompt.read().catch(() => null)
  if (id !== liveOffer) return
  if (draft !== null && draft.text === '/clear') {
    if (card) await $.prompt.fill({ text: `${card.resume} `, cursor: card.resume.length + 1 }).catch(() => undefined)
    return
  }
  if (isKey && draft !== null && draft.text.trim() !== '') {
    warnedOffer = id
    redraw($)
    return
  }
  if (card) await fillPrompt($, card.resume)
}

// The live card under the band's row, or null: none while a survey owns the band or when the offer's row is placed
// in the conversation. A card that fails to draw drops only itself.
function bandCard($: EngineInterface, e: RenderOf<'AbovePrompt'>) {
  try {
    const card = liveOffer === null ? undefined : offers.get(liveOffer)
    if (!card || card.isPlaced || e.props.hasSurvey) return null
    return offerCard($, e, card, e.props.bodyColumns ?? 120)
  } catch {
    return null
  }
}

// The resume card for `text`, the main turn's answer: with none in it, the band draws no card. Reads nothing else, so the
// card says only what the run printed.
export function showResume($: EngineInterface, text: string): void {
  liveResume = parseResumeCard(text)
  if (liveResume !== null) redraw($)
}

// The live resume card under the band's row, or null: none while a survey owns the band. The terminal draws rows, the
// app a bordered card in the /clear offer card's style; each row's Box is keyed `resume-card:<row>`, and the one Button
// `resume-card:resume`. A card that fails to draw drops only itself: the answer's Markdown still shows it.
function bandResume($: EngineInterface, e: RenderOf<'AbovePrompt'>) {
  try {
    const card = liveResume
    if (card === null || e.props.hasSurvey) return null
    return e.surface === 'terminal' ? resumeTerminal($, e, card, e.props.bodyColumns ?? 120) : resumeApp($, e, card)
  } catch {
    return null
  }
}

function resumeTerminal($: EngineInterface, e: RenderOf<'AbovePrompt'>, card: ResumeCard, columns: number) {
  const { Box, Button, Text } = $.ui.resolve(e)
  const rows = resumeRows(card, columns)
  const draw = (list: typeof rows.head) => list.map(row => (
    <Box key={`resume-card:${row.key}`}>
      <Text>
        {row.parts.map((p, i) => <Text key={`part-${i}`} color={p.color} dimColor={p.isDim} bold={p.isBold}>{p.text}</Text>)}
      </Text>
    </Box>
  ))
  return (
    <Box flexDirection="column">
      {draw(rows.head)}
      <Button key="resume-card:resume" plain label={resumeLabel(card.resume)} onPress={() => void fillPrompt($, card.resume)}>
        <Box flexDirection="column">{draw(rows.resume)}</Box>
      </Button>
      {draw(rows.foot)}
    </Box>
  )
}

function resumeApp($: EngineInterface, e: RenderOf<'AbovePrompt'>, card: ResumeCard) {
  const els = $.ui.resolve(e)
  const { Box, Button, Text } = els
  const Svg = 'Svg' in els ? els.Svg : () => null
  return (
    <Box key="resume-card" flexDirection="column" borderStyle="round" borderColor="claude" padding="sm" gap="sm">
      <Box key="resume-card:title" flexDirection="row" gap="sm" alignItems="center">
        <Svg source={RESUME_BADGE_SVG} alt="resume" width={26} height={26} />
        <Box flexDirection="column">
          <Text size="caption" dimColor>{card.slug}</Text>
          <Text weight="semibold">{RESUME_TEXT.title}</Text>
        </Box>
      </Box>
      {resumeFields(card).map(f => (
        <Box key={`resume-card:${f.key}`} flexDirection="row" gap="sm">
          <Box width={64} flexShrink={0}><Text size="footnote" dimColor>{f.label}</Text></Box>
          <Box flexShrink={1}>
            <Text size="footnote" color={f.tone ?? undefined}>
              {spans(f.value).map((s, i) => <Text key={`span-${i}`} mono={s.isCode} size="footnote" color={f.tone ?? undefined}>{s.text}</Text>)}
            </Text>
          </Box>
        </Box>
      ))}
      <Box flexDirection="row">
        <Button key="resume-card:resume" variant="primary" label={resumeLabel(card.resume)} onPress={() => void fillPrompt($, card.resume)}>
          Resume <Text mono>{card.resume}</Text>
        </Button>
      </Box>
      <Box key="resume-card:hint"><Text size="footnote" dimColor>{RESUME_TEXT.appHint}</Text></Box>
    </Box>
  )
}

export const register: Register = (on, options) => {
  const maxRounds = Number(options.max_rounds ?? 3) || 3
  // File type icons in the findings tree: only `nerd`, and only on the terminal (iconsOn).
  const fileIcons = options.file_icons

  on('session.start', async ($, e, next) => {
    clearedLoad = Math.floor((await $.clock.now()) / 1000)
    clearedAt = null
    await $.command.register({ name: COMMAND, description: "Open the Quorum dashboard's missing tabs, or close every tab when all are up" })
    await settleAgents($)
    await update($, handClosed, () => []).catch(() => undefined)
    selected = null
    noteDrafts = {}
    noteErrors = {}
    pending = null
    held = null
    retireOffer()
    turnNo++
    runTurn = { asking: 0, ended: null, isIdle: false }
    reread?.cancel()
    reread = null
    rereadTurn = turnNo
    clearEdit()
    // A run from before settles only its own record. The first result after a reload only records the ready set;
    // the attempt's time stays, so the 2-minute wait still holds.
    mapRun = { inFlight: '', queued: '' }
    // A diff run from before settles only its own memory; the open diffs stay, each reading `press to load the diff`.
    diffRun = newDiffRun()
    if ((await read($, mapStates)) !== null) await update($, mapStates, s => (s === null ? s : { ...s, ready: null, isHandoff: false }))
    // The band above the prompt says it all, so Quorum keeps no status line; clear one an earlier version set.
    $.ui.status(undefined)
    if ((await refresh($, maxRounds, false, { isStart: true })) || liveReview(await read($, reviews)) || (await read($, map))?.isSession) void openUnasked($)
    return next(e)
  })

  // A close of the Quorum, Agents or Files pane by hand (the person's or another plugin's; not the dashboard's own,
  // which `next.origin` names, and not an unload, which is no one's): mark it closed by hand, pass the close on, and
  // redraw. Quorum's close then closes the rest of the set (closeRest). A failed write is caught, so the close is
  // never refused.
  for (const id of [PANE, AGENTS_PANE, FILES_PANE]) on('ui.close', { id }, async ($, e, next) => {
    const isHand = e.origin.kind !== 'unload' && next.origin.plugin !== OWN
    if (isHand) await update($, handClosed, marks => (marks.includes(id) ? marks : [...marks, id])).catch(() => undefined)
    const result = await next(e)
    redraw($)
    if (isHand && id === PANE) void closeRest($)
    return result
  })

  // A close of the Plan pane, whatever its origin (the person's, another plugin's, or the dashboard's own, which
  // syncPlanPane and shutPlan count as well): count it, clear the `isUp` mark, mark it closed by hand (not the
  // dashboard's own close, which `next.origin` names, nor an unload), pass the close on, count it again once the close
  // has taken effect, and redraw. A failed write is caught, so the close is never refused or held past it.
  on('ui.close', { id: PLAN_PANE }, async ($, e, next) => {
    planShuts++
    try {
      await update($, planTab, p => (p && p.isUp ? { ...p, isUp: false } : p))
      if (e.origin.kind !== 'unload' && next.origin.plugin !== OWN) await update($, handClosed, marks => (marks.includes(PLAN_PANE) ? marks : [...marks, PLAN_PANE]))
    } catch {
      // The next refresh reads the pane list again.
    }
    try {
      return await next(e)
    } finally {
      planShuts++
      redraw($)
    }
  })

  // `/quorum-dashboard`: with every due tab up, close the set; else open the missing tabs (reopenTabs), the first with
  // focus, and forget their hand closes (every one when Quorum wasn't up).
  on('command.run', { command: COMMAND }, async $ => {
    const t = await refresh($, maxRounds)
    const r = liveReview(await read($, reviews))
    const panes = await $.ui.panes()
    const up = upOf(panes)
    const due = dueTabs(t?.status ?? '')
    if (due.every(id => up.includes(id))) {
      await $.ui.close({ id: PANE })
      await closeRest($)
      return { text: 'Quorum dashboard closed.' }
    }
    const ids = reopenTabs(due, up)
    await openTabs($, ids, t?.slug ?? '', true, panes.map(p => p.id))
    await forgetClosed($, ids, up.includes(PANE))
    const names = ids.map(id => TAB_TITLE[id] ?? id).join(', ')
    return { text: t ? `Quorum dashboard opened for ${t.slug}: ${names}.` : r ? `Quorum dashboard opened for ${r.id}: ${names}.` : `Quorum dashboard opened: ${names}. No active task yet.` }
  }).catch(() => ({ text: 'Quorum dashboard: could not open; run claude --debug for the reason.' }))

  // A typed command skill (typedCommand), once it entered: run the jobs (runJobs) unless its skill.prompt did, and
  // write the skill record, or hold it until the next main turn starts when it was typed over a running turn. A
  // dropped one records nothing. It returns what next(e) returned; nothing before next(e) throws.
  on('prompt.submit', async ($, e, next) => {
    const cmd = typedCommand(e)
    // Another submission starts the next main turn, so a held command no longer does.
    if (!e.turnId) held = null
    const mine = cmd ? { name: cmd.name, isDone: false } : null
    if (mine) pending = mine
    const result = await next(e)
    void checkCleared($)
    try {
      if (!cmd || !mine) return result
      if (result.drop !== undefined) {
        if (pending === mine) pending = null
        return result
      }
      if (!mine.isDone) {
        mine.isDone = true
        await runJobs($, maxRounds)
      }
      if (e.turnId) held = { ...cmd, job: mine }
      else {
        if (pending === mine) pending = null
        await writeRecord($, cmd.name, cmd.args)
      }
    } catch {
      // The prompt entered; the record waits for the next command.
    }
    return result
  })

  // A command skill (COMMAND_SKILLS) starting: write the skill record unless prompt.submit did, and run the jobs
  // (runJobs) once per submission.
  on('skill.prompt', async ($, e, next) => {
    const name = normalizeSkill(e.skill, e.pluginName)
    if (!COMMAND_SKILLS.includes(name)) return next(e)
    try {
      if (pending?.name === name) {
        const job = pending
        pending = null
        if (!job.isDone) {
          job.isDone = true
          await runJobs($, maxRounds)
        }
      } else await runJobs($, maxRounds)
      if (held?.name === name) {
        const h = held
        held = null
        await writeRecord($, h.name, h.args)
      } else {
        const asked = requestArgs(e.text)
        await writeRecord($, name, asked === '' ? undefined : asked)
      }
    } catch {
      // The skill runs; the next command writes the record.
    }
    return next(e)
  })

  // A main-session tool call while this session's skill record stands: its masked words (toolWords) are the record's
  // `tool`. A failed write leaves the last words.
  on('tool.call', async ($, e, next) => {
    if (e.agentId === undefined) {
      try {
        const r = await liveRecord($)
        if (r) {
          const words = toolWords(e as unknown as Record<string, unknown>)
          await update($, skill, x => (x !== null && x.n === r.n ? { ...x, tool: words } : x))
        }
      } catch {
        // The dashboard only watches.
      }
    }
    return next(e)
  })

  // Every status change goes through bin/quorum-state or quorum-active-task, quorum-files records the change, and
  // quorum-map enters, claims, resolves and leaves a map, quorum-run enters and leaves a run, and quorum-render-plan
  // writes or removes plan.html, which the Plan tab links, so re-read after those. The dashboard only watches: if one
  // of its hooks fails, the call goes on as if it weren't there.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const ran = await next(e)
    // `gh pr create` or a push can open or change the PR: look it up again now.
    const isPrCommand = /\bgh\s+pr\b|\bgit\s+push\b/.test(e.command)
    // `quorum-run enter` (the run skill's call) enters a run even over a marker that never went.
    const isEnter = /\bquorum-run\s+enter\b/.test(e.command)
    if (isPrCommand || /quorum-(state|active-task|branch|files|map|run|render-plan)|\.tasks\//.test(e.command)) await refresh($, maxRounds, isPrCommand, isEnter ? { isEnter: true } : {})
    return ran
  }).catch(($, e, next) => next(e))

  // Reviewers' replies, proofs, and blind-test reports are saved with Write (or fixed with Edit), with either slash.
  // Any other file a Write, Edit or NotebookEdit changes in Build or review is the file being edited.
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const ran = await next(e)
    if (slashes(e.file_path).includes('/.tasks/')) await refresh($, maxRounds)
    await noteEdit($, e.file_path, e.agentId, ran)
    return ran
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const ran = await next(e)
    if (slashes(e.file_path).includes('/.tasks/')) await refresh($, maxRounds)
    await noteEdit($, e.file_path, e.agentId, ran)
    return ran
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: 'NotebookEdit' }, async ($, e, next) => {
    const ran = await next(e)
    await noteEdit($, e.notebook_path, e.agentId, ran)
    return ran
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    if (spawned.deny === undefined && spawned.agentId && e.subagentType.startsWith('quorum:')) {
      // The run's work has started: its quiet start is over.
      isQuiet = false
      const startedAt = await $.clock.now()
      const agent: QuorumAgent = {
        id: spawned.agentId,
        type: e.subagentType.slice('quorum:'.length),
        role: roleOf(e.subagentType.slice('quorum:'.length), e.prompt),
        description: mask(e.description),
        model: spawned.model,
        startedAt,
        endedAt: null,
        tokensIn: 0,
        tokensCached: 0,
        tokensOut: 0,
        lens: lensOf(e.prompt),
        reportPath: reportPathOf(e.prompt),
        outcome: null,
        calls: [],
        callCount: 0,
        callSince: null,
        stepAt: startedAt,
        answer: '',
        reads: [],
        readsAll: false,
      }
      keepTicking($, await update($, agents, all => [...all, agent].slice(-30)))
    }
    return spawned
  }).catch(($, e, next) => next(e))

  // Each request a recorded Quorum agent makes: its current call ends as the step starts (one agents write), each
  // streamed chunk passes through untouched with its time noted in memory, and the step's usage, calls, text and a
  // reviewer's reads are recorded at its end (one more). Reads and writes no file. A streaming hook can't fall back
  // with .catch, so each helper catches its own failures; the stream's own failures pass through untouched.
  on('turn.step', async function* ($, e, next) {
    // The recorded agent this step is for, else null (the main session's, or an agent the atom doesn't hold).
    const ours = e.agentId !== undefined && (await isRecorded($, e.agentId)) ? e.agentId : null
    if (ours !== null) await endCall($, ours)
    const stream = next(e)
    for await (const chunk of stream) {
      if (ours !== null) noteChunk($, ours)
      yield chunk
    }
    const step = await stream.result
    if (ours !== null) await recordStep($, ours, step)
    return step
  })

  on('turn.complete', async ($, e, next) => {
    const turn = turnNo
    const done = await next(e)
    // The agent that made the edit finished its turn: the main session's (no agentId) for its own edits.
    if (edit && edit.agentId === (e.agentId ?? null)) {
      clearEdit()
      $.ui.invalidate('ui.render')
    }
    if (e.agentId !== undefined) {
      const id = e.agentId
      const now = await $.clock.now()
      const all = await update($, agents, list => list.map(a => (a.id === id && a.endedAt === null ? { ...a, endedAt: now, callSince: null } : a)))
      chunkAt.delete(id)
      doneIds.add(id)
      keepTicking($, all)
      // A report saved before the agent's end shows now, with no other refresh.
      if (all.some(a => a.id === id && a.reportPath !== '')) void readOutcomes($)
      // A Quorum agent ended after the main session's turn ended with an answer: read again as after that turn's
      // end, and the run starts to wait there if this was the last one running and no turn has started.
      if (all.some(a => a.id === id) && runTurn.ended === 'answer') await setReread($, turnNo, maxRounds)
    } else {
      // Before the refresh, which awaits: a turn that starts while the task is read resets what this wrote.
      noteTurnEnd($, e.reason, turn)
      // The /clear offer card, beside the refresh and never awaited: it draws only for this turn's offer.
      if (e.reason === 'answer') void showOffer($, done.text)
      // A stopped run's resume card, from the same text.
      if (e.reason === 'answer') showResume($, done.text)
      // The skill record this turn owns, as it stood at its end: only that one is settled.
      const owned = await liveRecord($).then(r => r?.n ?? null, () => null)
      await refresh($, maxRounds, false, e.reason === 'error' || e.reason === 'refusal' ? { died: e.reason } : {})
      await setReread($, turn, maxRounds)
      try {
        await settleRecord($, turn, owned)
      } catch {
        // The record stays as it was; the next turn's end settles it.
      }
    }
    // Not awaited: the refresh's git runs end after the hook returns.
    void refreshDiffs($).catch(() => undefined)
    return done
  })

  // The main session's turn begins: the run goes on, so a wait, a dead turn or a quiet start is over. A pending re-read stays: it
  // still sees a late ESCALATED, and can't start a wait in a turn that hasn't ended.
  // A command typed over the last turn (held) is recorded now, a paused record is live again, and the record's tool
  // words start over.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      turnNo++
      runTurn = { asking: 0, ended: null, isIdle: false, isRunning: true }
      isQuiet = false
      retireOffer()
      redraw($)
      void checkCleared($)
      try {
        if (held) {
          const h = held
          held = null
          if (pending === h.job) pending = null
          await writeRecord($, h.name, h.args)
        }
        const session = await $.session.id().catch(() => '')
        await update($, skill, r => (r !== null && r.session === session && (r.tool !== '' || r.state === 'paused')
          ? { ...r, tool: '', state: r.state === 'paused' ? 'live' : r.state }
          : r))
      } catch {
        // The turn goes on; the record keeps its last words.
      }
    }
    return next(e)
  })

  // A question the main session asks: the run waits on the person from the call until it returns.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    const turn = turnNo
    // The plan skill's approval call, which keeps the Plan tab up through a Quorum tab close (closeRest).
    const isApproval = e.metadata?.source === APPROVAL_SOURCE
    runTurn = { ...runTurn, asking: runTurn.asking + 1, ...(isApproval ? { approvals: (runTurn.approvals ?? 0) + 1 } : {}) }
    redraw($)
    // Not awaited: the dialog opens without waiting for the announcement, or for the Plan pane.
    void announceWaiting($)
    void openPlanAtQuestion($)
    try {
      return await next(e)
    } finally {
      // A turn that started since has dropped this question from the count already.
      if (turn === turnNo) {
        runTurn = { ...runTurn, asking: Math.max(0, runTurn.asking - 1), ...(isApproval ? { approvals: Math.max(0, (runTurn.approvals ?? 0) - 1) } : {}) }
        redraw($)
      }
    }
  }).catch(($, e, next) => next(e))

  // The row `$.ui.place` made for the cleared divider: empty on the terminal, which shows the hook's line instead,
  // and on an app surface the rule, the glyph, the record's line and a rule, drawn from the `cleared` atom alone.
  on('ui.render', { component: 'Placed' }, async ($, e, next) => {
    const id = await $.session.id().catch(() => '')
    if (e.props.plugin !== OWN || e.props.id !== `cleared-${id}`) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    if (e.surface === 'terminal') return <Box />
    const shown = await read($, cleared)
    if (shown === null || shown.session !== id) return next(e)
    const columns = e.viewport?.columns
    const rule = (key: string) => (
      <Box key={key} flexGrow={1} flexShrink={1} minWidth={3}><Text color="claude" wrap="clip">{'─'.repeat(columns ?? 120)}</Text></Box>
    )
    return (
      <Box flexDirection="row" gap={1}>
        {rule('rule-l')}
        <Text color="claude">⌫</Text>
        <Box flexShrink={0}>
          <Text wrap="truncate-end" maxLines={1}>
            {fit(clearedParts(shown.record), clearedRoom(columns)).map((p, i) => (
              <Text key={`part-${i}`} color={p.color} bold={p.bold} mono={p.mono}>{p.text}</Text>
            ))}
          </Text>
        </Box>
        {rule('rule-r')}
      </Box>
    )
  })

  // The /clear offer's row the engine placed (`clear-offer-<id>`): the card of that offer, drawn the whole width of the
  // terminal as the row can't know a docked pane's. Any other row is left to the hooks that know it.
  on('ui.render', { component: 'Placed' }, async ($, e, next) => {
    const id = e.props.plugin === OWN ? /^clear-offer-(\d+)$/.exec(e.props.id)?.[1] : undefined
    const card = id === undefined ? undefined : offers.get(Number(id))
    // The keys show while the live card's row is in the viewport (an absent `onScreen` is the surface not saying).
    const shown = card ? placedKeysShown(e.surface, card.id === liveOffer, e.props.onScreen) : null
    if (shown !== null) offerKeys.keysShown = shown
    return (card && offerCard($, e, card, e.viewport?.columns ?? 80)) ?? next(e)
  }).catch(($, e, next) => next(e))

  // c and k over an empty terminal prompt put the card's two choices in the prompt, while the card shows its keys. A key
  // hook answers within 50 ms and takes the key it answers, so it reads only module state (offerKeys) and
  // never awaits: the press runs after it answers. One hook per key, as an unmatched key raises no wait.
  if (CLEAR_KEYS) {
    on('prompt.edit', async ($, e, next) => {
      const r = await next(e)
      offerKeys.isPromptEmpty = isEmptyText(r.text)
      return r
    }).catch(($, e, next) => next(e))
    on('prompt.change', ($, e, next) => {
      offerKeys.isPromptEmpty = isEmptyText(e.text)
      return next(e)
    }).catch(($, e, next) => next(e))
    on('ui.key', { component: 'Prompt', key: 'c' }, ($, e, next) => takeKey('c', $, e, next)).catch(($, e, next) => next(e))
    on('ui.key', { component: 'Prompt', key: 'k' }, ($, e, next) => takeKey('k', $, e, next)).catch(($, e, next) => next(e))
  }

  // A session ends (a /clear included, which fires no session.start): no card outlives it.
  on('session.end', ($, e, next) => {
    retireOffer()
    redraw($)
    return next(e)
  }).catch(($, e, next) => next(e))

  // The band: one row, most important first. A status badge colored by whose move it is, the task, a dot per stage
  // and the current one by name, the round's progress, then Next (it fills the prompt) and Dashboard. During a
  // /quorum:run the run's words take Next's place; on a row that doesn't fit, the words step down a form, then the
  // slug and the stage dots give way for a form that fits whole, else for the shortest form cut at the end; when
  // not even that can be drawn the words go, and the problem and the progress give way in that order. For a stopped
  // run the problem gives way first, and `run stopped` and Next stay whole.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const row = await bandItems($, e)
    const card = bandCard($, e)
    // The keys show while the band draws the card's rows; a placed row's own hook sets them for that form.
    const shown = bandKeysShown(e.surface, liveOffer !== null && offers.get(liveOffer)?.isPlaced === true, card !== null, e.props.isCollapsed === true)
    if (shown !== null) offerKeys.keysShown = shown
    const resume = card ? null : bandResume($, e)
    if (!card && !resume) return row ?? next(e)
    const { Box } = $.ui.resolve(e)
    return <Box flexDirection="column">{row}{card ?? resume}</Box>
  }).catch(($, e, next) => next(e))

  // The approval frame: above the plan skill's approval question (its source and its first question's header), while
  // the task on show is PLANNING with a plan of steps, a summary of that plan with the Plan tab's note count, cut to
  // the terminal's 12 rows (fitFrame); any other dialog draws as the engine draws it. The dialog is the engine's, so
  // the matcher names every plugin. It reads its atoms here, so a saved note draws it again. No toast or notice: the
  // band and announceWaiting already say the plan waits for approval.
  // Your move: while the skill record is live and a main-session question is open (runTurn.asking), a first line
  // `◆ your move · <ask>` says what the person answers, since the terminal draws no band beside a dialog. It is a Text
  // with no Button, so the dialog keeps its keys; the frame under it gives up one of its 12 rows.
  on('ui.render', { component: 'AskUserQuestion', plugin: '*' }, async ($, e, next) => {
    const first: unknown = e.props.questions[0]
    const header = typeof first === 'object' && first !== null ? (first as { header?: unknown }).header : undefined
    const isApproval = e.props.metadataSource === APPROVAL_SOURCE
    if (!isApproval && runTurn.asking === 0) return next(e)
    const t = await read($, task)
    const ask = runTurn.asking > 0 && (await liveRecord($))?.state === 'live'
      ? isApproval ? 'approve the plan' : t?.status === 'DRAFT-AWAITING-VISUAL-SIGNOFF' ? 'sign off the mockup' : 'answer below'
      : null
    const tab = isApproval && header === APPROVAL_HEADER ? await read($, planTab) : null
    const v = tab?.view ?? null
    const rows = t && t.status === 'PLANNING' && t.steps.length > 0 && v && v.slug === t.slug && v.plan.steps.length > 0
      ? fitFrame(frameRows(v, { slug: t.slug, risk: t.risk, planRounds: t.planRounds }, tab?.notes ?? []), e.surface, ask ? 1 : 0)
      : null
    if (rows === null && ask === null) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const dialog = await next(e)
    return (
      <Box flexDirection="column">
        {ask ? <Text key="your-move" color="warning" bold>◆ your move · {ask}</Text> : null}
        {(rows ?? []).map((r, i) => (r.kind === 'title'
          ? <Text key={`frame:${i}`} bold>{r.text}</Text>
          : (
            <Text key={`frame:${i}`}>
              <Text color={FRAME_MARK_COLOR[r.mark]}>{r.mark || ' '}</Text>
              {' '}
              <Text dimColor>{r.label.padEnd(FRAME_LABEL_WIDTH)}</Text>
              {r.text}
            </Text>
          )))}
        {dialog}
      </Box>
    )
  }).catch(($, e, next) => next(e))

  // The Plan pane: one round box per section, its first row its bold title. Every row is one `planrow:` Box, its
  // text stripped of control bytes and cut, or wrapped, to the room the box leaves after the row's indent. While the
  // task on show is PLANNING, a note box ends each open step and the Notes box follows More: a submit saves the note
  // to plan-notes.md (saveNote), the pane's only write.
  on('ui.render', { component: 'Pane', requestId: PLAN_PANE }, async ($, e) => {
    const { Box, Button, Input, Link, Text } = $.ui.resolve(e)
    const tab = await read($, planTab)
    const folds = await read($, sections)
    const t = await read($, task)
    // The room inside a box's border and padding.
    const W = Math.max(24, (e.props.bodyColumns ?? 50) - 4)
    type Look = { bold?: boolean; dimColor?: boolean; color?: string }
    // A one-line row, cut at its end.
    const planLine = (key: string, text: string, indent: number, look: Look = {}) => (
      <Box key={`planrow:${key}`} marginLeft={indent}>
        <Text bold={look.bold} dimColor={look.dimColor} color={look.color}>{cutEnd(stripControls(text), W - indent)}</Text>
      </Box>
    )
    // Prose: a row per wrapped line, nothing cut.
    const planProse = (key: string, text: string, indent: number, look: Look = {}) => wrapWhole(stripControls(text), W - indent, W - indent).map((l, j) => (
      <Box key={`planrow:${key}-${j}`} marginLeft={indent}>
        <Text bold={look.bold} dimColor={look.dimColor} color={look.color}>{l}</Text>
      </Box>
    ))
    // A fold row, as the map's `sectionRow` draws one: `▸`/`▾` and its text, cut, labelled with that text and its
    // state in words, pressing to toggle `sections[key]`. `o.drawn` is drawn in place of the text, and `o.labelTail`
    // ends the label.
    const planFold = (key: string, text: string, isOpen: boolean, o: { drawn?: string; labelTail?: string } = {}) => {
      const shown = stripControls(text)
      return (
        <Box key={`planrow:${key}`}>
          <Button key={key} plain hover={{ color: 'claude' }} label={`${shown}, ${isOpen ? 'open' : 'folded'}${o.labelTail ?? ''}`} onPress={() => void update($, sections, f => ({ ...f, [key]: !isOpen }))}>
            <Text>
              <Text dimColor>{isOpen ? '▾ ' : '▸ '}</Text>
              <Text>{cutEnd(stripControls(o.drawn ?? text), W - 2)}</Text>
            </Text>
          </Button>
        </Box>
      )
    }
    // A step's field: its dim label and its prose on one row, wrapped as prose under it.
    const planField = (key: string, label: string, text: string, indent: number) => wrapWhole(stripControls(`${label}: ${text}`), W - indent, W - indent).map((l, j) => (
      <Box key={`planrow:${key}-${j}`} marginLeft={indent}>
        {j === 0 && l.startsWith(`${label}:`) ? [<Text key="label" dimColor>{`${label}:`}</Text>, <Text key="text">{l.slice(label.length + 1)}</Text>] : <Text>{l}</Text>}
      </Box>
    ))
    // The keys line (tabKeysHint), dim, last in the first box: the Header, or the no-plan box.
    const keysLine = planProse('tab-keys', tabKeysHint(PLAN_PANE), 0, { dimColor: true })
    const v = tab?.view ?? null
    if (!v || v.plan.steps.length === 0) {
      return <Box key="plan:empty" borderStyle="round" flexDirection="column" paddingX={1}>{planProse('empty', 'No plan to show yet.', 0)}{keysLine}</Box>
    }
    // Notes are taken only while the plan on show waits for approval.
    const canNote = t?.status === 'PLANNING' && t.slug === v.slug
    const notes = canNote ? (tab?.notes ?? []) : []
    const savedNote = (key: string) => notes.find(n => n.key === key)?.text ?? ''
    // A note box: its Input, holding the box's unsaved text or else its saved note, and while its last save failed,
    // a row per wrapped line naming the box and the error, in the error colour, `width` wide.
    const noteInput = (key: string, label: string) => {
      const k = `${v.slug}:${key}`
      return (
        <Input
          key={key === 'whole' ? 'note-whole' : `note-${key.replace(':', '-')}`}
          label={label}
          rows={3}
          submitLabel="save note"
          placeholder={`sent to the planner with Revise · saved in .tasks/${v.slug}/plan-notes.md`}
          value={noteDrafts[k] ?? savedNote(key)}
          onInput={s => { noteDrafts[k] = s }}
          onSubmit={s => void saveNote($, v.slug, key, s)}
        />
      )
    }
    const noteError = (key: string, what: string, width: number) => {
      const error = noteErrors[`${v.slug}:${key}`]
      return error === undefined ? [] : wrapWhole(`${what} not saved: ${error}`, width, width)
    }
    // The Header: the plan's title, its risk tier and step count, then its items, wrapped only between items.
    const head = planHeader(v)
    const isOpen = (section: string) => folds[`${v.slug}:plan:${section}`] === true
    // The Ticket box: its fields, the link only for an https URL with a copy button beside it (a Link is no focus stop,
    // so the button is the keyboard's way to the URL; the dashboard's `copy` lives in another hook, so it's written out
    // here), the summary as plain rows, the criteria folded.
    const tk = v.ticket
    const ticketBox = tk ? (() => {
      const url = tk.url
      const facts = [tk.id, tk.status, tk.priority === null ? null : `priority ${tk.priority}`].filter((x): x is string => x !== null).join(' · ')
      const open = isOpen('ticket')
      return (
        <Box key="plan:ticket" borderStyle="round" flexDirection="column" paddingX={1}>
          {planLine('ticket:title-box', 'Ticket', 0, { bold: true })}
          {facts ? planLine('ticket:facts', facts, 0) : null}
          {tk.title ? planProse('ticket:title', tk.title, 0) : null}
          {url !== null
            ? (
              <Box key="planrow:ticket:url" flexDirection="row" gap={1}>
                {/* The 5 is `copy` and the gap before it. */}
                <Link href={url} label={cutEnd(url, W - 5)} />
                <Button key="ticket-copy" plain dimColor label="copy ticket link" onPress={press => void $.ui.copy({ text: url, surface: press.surface }).catch(() => undefined)}><Text>copy</Text></Button>
              </Box>
            )
            : planLine('ticket:url', 'no https link', 0, { dimColor: true })}
          {tk.snapshot ? planLine('ticket:snapshot', `snapshot ${tk.snapshot}`, 0, { dimColor: true }) : null}
          {tk.summary ? tk.summary.split('\n').flatMap((l, i) => planProse(`ticket:summary-${i}`, l, 0)) : null}
          {tk.criteria.length > 0 ? planFold(`${v.slug}:plan:ticket`, `${tk.criteria.length} acceptance ${tk.criteria.length === 1 ? 'criterion' : 'criteria'}`, open) : null}
          {open ? tk.criteria.flatMap(c => planProse(`ticket:${c.id}`, `${c.id} ${c.text}`, 2)) : null}
        </Box>
      )
    })() : null
    // A step's detail: its fields, files with their files.tsv marks, requirements, code and the current round's
    // findings on its span.
    const stepDetail = (s: (typeof v.plan.steps)[number]) => {
      const at = `step:${s.n}`
      const fields: [string, string][] = [
        ['Why', s.why],
        ['Depends on', s.dependsOn.length === 0 ? 'none' : stepList(s.dependsOn)],
        ['Commit', s.commit],
        ['Reuses', s.reuses],
        ['Convention', s.convention],
        ['Trade-off', s.tradeOff],
        ['Kind', s.kind.join(', ')],
      ]
      // Tabs are expanded before planLine strips the line, as stripControls drops them.
      const code = (l: string) => l.replace(/\t/g, '    ')
      const block = s.diff
        ? [planLine(`${at}:diff`, `Diff: ${s.diff.path}`, 2, { dimColor: true }), ...s.diff.code.map((l, i) => {
            const line = code(l)
            const look = line.startsWith('-') ? { color: 'error' } : line.startsWith('+') ? { color: 'success' } : {}
            return planLine(`${at}:diff-${i}`, /^[-+ ]/.test(line) ? line : ` ${line}`, 4, look)
          })]
        : s.sketch
          ? [planLine(`${at}:sketch`, 'Sketch:', 2, { dimColor: true }), ...s.sketch.code.map((l, i) => planLine(`${at}:sketch-${i}`, ` ${code(l)}`, 4))]
          : []
      return [
        ...fields.filter(([, text]) => text !== '').flatMap(([label, text]) => planField(`${at}:${label}`, label, text, 2)),
        ...s.files.map(f => planLine(`${at}:file:${f.path}`, [fileMark(f.path, v.files), f.path].filter(Boolean).join(' '), 2)),
        s.requirements.length > 0 ? planLine(`${at}:reqs`, `Reqs ${s.requirements.join(', ')}`, 2) : null,
        ...block,
        ...planStepFindings(v, s).flatMap((f, i) => planProse(`${at}:finding-${i}`, `${f.tag}${f.id ? ` ${f.id}` : ''}: ${f.title}`, 2)),
        canNote
          ? (
            <Box key={`planrow:${at}:note`} flexDirection="column" marginLeft={2}>
              {noteInput(at, `Note on step ${s.n}`)}
              {noteError(at, `note on step ${s.n}`, W - 2).map((l, j) => <Text key={`error-${j}`} color="error">{l}</Text>)}
            </Box>
          )
          : null,
      ]
    }
    // The plan box: the approach (each of its lines, so a sub-bullet or later paragraph starts a row), the build waves
    // under the row that says what a wave is, and a fold per step.
    const waves = waveRows(v)
    const planBox = (
      <Box key="plan:plan" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('plan:title', 'The plan', 0, { bold: true })}
        {v.plan.approach.split('\n').filter(l => l.trim() !== '').flatMap((l, i) => planProse(`plan:approach-${i}`, l, 0))}
        {waves.length > 0 ? planProse('plan:waves', 'steps in one wave share no files and wait on no step in it', 0, { dimColor: true }) : null}
        {waves.map((w, i) => planLine(`plan:wave-${i}`, w, 0))}
        {v.plan.steps.flatMap(s => {
          const open = isOpen(`step:${s.n}`)
          const marked = savedNote(`step:${s.n}`) !== '' ? { drawn: `${s.n}. ✎ ${s.title}`, labelTail: ', has a note' } : {}
          return [planFold(`${v.slug}:plan:step:${s.n}`, `${s.n}. ${s.title}`, open, marked), ...(open ? stepDetail(s) : [])]
        })}
      </Box>
    )
    // The Criteria table: a ticket's criteria with their requirements and steps, or a row per requirement.
    const crit = criteriaRows(v)
    const coverage = coverageOf(v)
    const reqLine = (r: string) => {
      const steps = coverage.find(c => c.n === /^\d+/.exec(r)?.[0])?.steps ?? []
      const waits = [...new Set(v.plan.steps.filter(s => steps.includes(s.n)).flatMap(s => s.dependsOn))].sort((a, b) => a - b)
      return `req ${r} · ${stepList(steps)}${waits.length > 0 ? ` · wait on ${stepList(waits)}` : ''}`
    }
    const criteriaBox = crit.length > 0 ? (
      <Box key="plan:criteria" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('crit:title', 'Criteria', 0, { bold: true })}
        {crit.flatMap((c, i) => {
          if (c.mark === '✓') {
            const open = isOpen(`crit:${c.id}`)
            return [
              planFold(`${v.slug}:plan:crit:${c.id}`, `✓ ${c.id}  req ${c.reqs.join(', ')} · ${stepList(c.steps)}`, open),
              ...(open ? [...(c.text ? planProse(`crit:${c.id}:text`, c.text, 2) : []), ...c.reqs.map(r => planLine(`crit:${c.id}:req:${r}`, reqLine(r), 2))] : []),
            ]
          }
          if (c.mark === '−') return planProse(`crit:${c.id}`, `− ${c.id}  left out: ${c.leftOut}`, 0)
          const n = c.reqs[0] ?? ''
          return planProse(`crit:req-${i}`, c.mark === '!' ? `! req ${n} · no step names it · ${c.text}` : `req ${n} · ${stepList(c.steps)} · ${c.text}`, 0)
        })}
      </Box>
    ) : null
    // Decide: each open question with its recommended answer, as prose.
    const decideBox = v.plan.decide.length > 0 ? (
      <Box key="plan:decide" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('decide:title', 'Decide', 0, { bold: true })}
        {v.plan.decide.flatMap((d, i) => planProse(`decide:${i}`, d.recommended ? `${d.question} (recommended: ${d.recommended})` : d.question, 0))}
      </Box>
    ) : null
    // Top risks: the first three, each with a dim row naming the steps its trailing `(step N)` names.
    const risks = riskRows(v)
    const risksBox = risks.length > 0 ? (
      <Box key="plan:risks" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('risks:title', 'Top risks', 0, { bold: true })}
        {risks.flatMap((r, i) => [...planProse(`risks:${i}`, r.text, 0), ...(r.steps.length > 0 ? [planLine(`risks:${i}:steps`, stepList(r.steps), 2, { dimColor: true })] : [])])}
      </Box>
    ) : null
    // More: a fold per section with content, each opening to its rows.
    const planned = plannedFiles(v)
    const bullets = (section: string, list: string[]) => () => list.flatMap((t, i) => planProse(`more:${section}-${i}`, `· ${t}`, 2))
    const history = historyRows(v)
    const moreFolds: [string, string, boolean, () => ReturnType<typeof planLine>[]][] = [
      ['files', `Files (${planned.length})`, planned.length > 0, () => planned.map(f => planLine(`more:file:${f.path}`, [fileMark(f.path, v.files), f.path].filter(Boolean).join(' '), 2))],
      ['docs', 'Docs', v.plan.docs.length > 0, bullets('docs', v.plan.docs)],
      ['accessibility', 'Accessibility', v.plan.accessibility.length > 0, bullets('accessibility', v.plan.accessibility)],
      ['security', 'Security', v.plan.security.length > 0, bullets('security', v.plan.security)],
      ['lessons', 'Lessons', v.plan.lessons.length > 0, bullets('lessons', v.plan.lessons)],
      ['history', 'History', history.length > 0, () => history.flatMap((h, i) => (h.kind === 'changes'
        ? [planLine(`more:history-${i}`, h.text, 2, { bold: true })]
        : planProse(`more:history-${i}`, h.kind === 'bullet' ? `· ${h.text}` : h.text, 2)))],
    ]
    const shownFolds = moreFolds.filter(([, , has]) => has)
    const moreBox = shownFolds.length > 0 ? (
      <Box key="plan:more" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('more:title', 'More', 0, { bold: true })}
        {shownFolds.flatMap(([section, title, , rows]) => {
          const open = isOpen(section)
          return [planFold(`${v.slug}:plan:${section}`, title, open), ...(open ? rows() : [])]
        })}
      </Box>
    ) : null
    // Notes: how many notes wait for the planner, and the note on the whole plan.
    const notesBox = canNote ? (
      <Box key="plan:notes" borderStyle="round" flexDirection="column" paddingX={1}>
        {planLine('notes:title', 'Notes', 0, { bold: true })}
        {planLine('notes:count', notes.length === 0 ? 'no notes yet' : `✎ ${plural(notes.length, 'note')} pending`, 0)}
        {noteInput('whole', 'Note on the whole plan')}
        {noteError('whole', 'note on the whole plan', W).map((l, j) => planLine(`notes:error-${j}`, l, 0, { color: 'error' }))}
      </Box>
    ) : null
    const items = head.items.map((item, i) => glue(i === 0 ? item : `· ${item}`)).join(' ')
    // plan.html's link while the page exists, with a copy button beside it, as the Ticket box's link has (a Link is no
    // focus stop); the label is the short fixed `plan.html`, so the button is never pushed out of the row.
    const html = v.html
    return (
      <Box flexDirection="column" gap={1}>
        <Box key="plan:header" borderStyle="round" flexDirection="column" paddingX={1}>
          {planLine('header:title', v.plan.title || v.slug, 0, { bold: true })}
          {planLine('header:line', head.line, 0)}
          {items ? wrap(items, W, W).map((l, j) => planLine(`header:items-${j}`, l, 0)) : null}
          {html !== null
            ? (
              <Box key="planrow:header:html" flexDirection="row" gap={1}>
                {/* The 5 is `copy` and the gap before it. */}
                <Link href={fileHref(html)} label={cutEnd('plan.html', W - 5)} />
                <Button key="plan-html-copy" plain dimColor label="copy plan.html path" onPress={press => void $.ui.copy({ text: html, surface: press.surface }).catch(() => undefined)}><Text>copy</Text></Button>
              </Box>
            )
            : null}
          {keysLine}
        </Box>
        {ticketBox}
        {planBox}
        {criteriaBox}
        {decideBox}
        {risksBox}
        {moreBox}
        {notesBox}
      </Box>
    )
  })

  // The Agents tab: one row per recorded agent, newest last. A row's head is a plain Button that folds its log, drawn
  // `▸` folded or `▾` unfolded as every fold row is; under it its model, time, tokens and call count, its current call
  // with the 2 calls before it dim, the time that call has run or, after QUIET_MS with no step and no chunk, how long
  // it has been quiet, and once ended its report's first line. Unfolded, its last LOG_CALLS calls and its latest answer
  // follow. Lines wrap to the body by cells, so nothing in them is cut; only a dim trail call is cut, in the middle,
  // since the unfolded log shows it whole.
  on('ui.render', { component: 'Pane', requestId: AGENTS_PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const crew = await read($, agents)
    const folds = await read($, sections)
    await read($, clock) // redraw on each tick
    const now = await $.clock.now()
    const W = e.props.bodyColumns ?? 50
    // `text` wrapped whole: its first line indented by `indent`, the rest by `hang`.
    const textLines = (key: string, text: string, indent: number, hang: number, look: { color?: string; dimColor?: boolean } = {}) =>
      wrapWhole(text, W - indent, W - hang).map((l, j) => (
        <Text key={j === 0 ? key : `${key}-${j}`} color={look.color} dimColor={look.dimColor}>{`${' '.repeat(j === 0 ? indent : hang)}${l}`}</Text>
      ))
    // The keys line (tabKeysHint), first.
    const keysLine = <Box key="tab-keys" flexDirection="column">{wrapWhole(tabKeysHint(AGENTS_PANE), W, W).map((l, i) => <Box key={`tab-keys-${i}`}><Text dimColor>{l}</Text></Box>)}</Box>
    if (crew.length === 0) {
      return (
        <Box flexDirection="column" gap={1}>
          {keysLine}
          <Box key="agents-none" flexDirection="column">
            {wrapWhole('No Quorum agent has run yet', W, W).map((l, i) => <Text key={`agents-none-${i}`}>{l}</Text>)}
            {wrapWhole('Agents appear here when a stage starts one.', W, W).map((l, i) => <Text key={`agents-hint-${i}`} dimColor>{l}</Text>)}
          </Box>
        </Box>
      )
    }
    // The latest answer under an unfolded log, wrapped and cut after 4 lines.
    const answerLines = (answer: string) => {
      const lines = wrap(`answer: ${answer}`, W - 4, W - 4)
      return lines.length <= 4 ? lines : [...lines.slice(0, 3), cutEnd(`${lines[3]}…`, W - 4)]
    }
    const heads = agentHeads(crew)
    const row = (a: QuorumAgent) => {
      const key = `agent:${a.id}`
      const isRunning = a.endedAt === null
      const isOpen = folds[key] === true
      const head = heads.get(a.id) ?? a.type
      const calls = plural(a.callCount, 'call')
      // The current call: the last one asked, while the agent runs and no step has started since.
      const current = isRunning && a.callSince !== null ? a.calls.at(-1) : undefined
      const trail = current ? a.calls.slice(-3, -1) : a.calls.slice(-2)
      // Quiet: running with no step and no streamed chunk for QUIET_MS.
      const lastSign = Math.max(a.stepAt, chunkAt.get(a.id) ?? 0)
      const isQuiet = isRunning && now - lastSign >= QUIET_MS
      const lastTool = a.calls.at(-1)?.tool
      const first = a.callCount - a.calls.length + 1
      const facts = [modelWord(a.model), seconds(a, now), `${tokenCount(a.tokensIn + a.tokensOut)} tok`, calls].filter(Boolean)
      return [
        <Button key={key} plain hover={{ color: 'claude' }} label={`${head}, ${calls}, ${isRunning ? 'running' : 'done'}, ${isOpen ? 'unfolded' : 'folded'}`} onPress={() => void update($, sections, f => ({ ...f, [key]: !isOpen }))}>
          <Text color={isRunning ? 'claude' : 'success'}>{isRunning ? '●' : '✓'}</Text>
          <Text dimColor>{isOpen ? ' ▾' : ' ▸'}</Text>
          <Text>{` ${cutEnd(head, W - 4)}`}</Text>
        </Button>,
        // Each fact glued whole, with its ` ·` after it, so a wrap breaks only between facts.
        ...textLines(`${key}:facts`, facts.map((f, i) => glue(i < facts.length - 1 ? `${f} ·` : f)).join(' '), 2, 2),
        ...(current ? textLines(`${key}:call`, `▸ ${current.words}`, 2, 4) : []),
        ...trail.map((c, i) => <Text key={`${key}:trail-${i}`} dimColor>{`    ${cutAround(c.words, '', W - 4)}`}</Text>),
        ...(isQuiet
          ? textLines(`${key}:quiet`, `quiet ${secs(now - lastSign)}${lastTool ? ` since ${lastTool}` : ''}`, 2, 2, { color: 'warning' })
          : current && a.callSince !== null ? textLines(`${key}:running`, `running ${secs(now - a.callSince)}`, 2, 2) : []),
        ...(isRunning ? [] : a.outcome !== null ? textLines(`${key}:outcome`, a.outcome, 2, 2) : textLines(`${key}:outcome`, 'no report', 2, 2, { dimColor: true })),
        ...(isOpen ? a.calls.flatMap((c, i) => textLines(`${key}:log-${i}`, `${first + i} ${c.words}`, 4, 5 + String(first + i).length)) : []),
        ...(isOpen && a.answer ? answerLines(a.answer).map((l, i) => <Text key={`${key}:answer-${i}`}>{`    ${l}`}</Text>) : []),
      ]
    }
    return (
      <Box flexDirection="column" gap={1}>
        {keysLine}
        {crew.map(a => <Box key={`agent-row:${a.id}`} flexDirection="column">{row(a)}</Box>)}
      </Box>
    )
  })

  // The Quorum pane and the Files pane share one render, so the Files tab draws the task's tree exactly as the Quorum
  // tab drew it. `pane` 'files' draws only the task on show's tree (stageTree), never a map session's cards; the
  // 'quorum' pane draws the cards, with a line naming the Agents and Files tabs under the Now card.
  for (const [requestId, pane] of [[PANE, 'quorum'], [FILES_PANE, 'files']] as const) on('ui.render', { component: 'Pane', requestId }, async ($, e) => {
    const { Box, Button, Code, Link, Text } = $.ui.resolve(e)
    const t = await read($, task)
    const all = await read($, reviews)
    const rv = liveReview(all)
    const past = all.filter(r => r !== rv)
    const crew = await read($, agents)
    // A running reviewer that hasn't replied yet is in its round's roster (nowWith, reviewWith).
    const running = runningRoles(crew)
    const folds = await read($, sections)
    const stored = await read($, filesShow)
    const opened = await read($, diffOpen)
    const m = await read($, map)
    const ms = await read($, mapStates)
    const tab = await read($, planTab)
    // The panes the engine lists, for the Plan button's open and the summary lines' (openTabs), and the ones of them
    // that are up (upOf), for the summary lines; the Files pane has no such button.
    const panes = pane === 'quorum' ? await $.ui.panes().catch(() => []) : []
    const listed = panes.map(p => p.id)
    const up = upOf(panes)
    await read($, clock) // redraw on each tick
    const clockNow = await $.clock.now()

    // A small filled label: the severity of a finding, or a check's result.
    const badge = (key: string, label: string, color: string) => (
      <Text key={key} backgroundColor={color} color="inverseText" bold> {label} </Text>
    )
    const copy = (key: string, text: string, label = 'copy') => (
      <Button key={key} plain dimColor label={label} onPress={press => void $.ui.copy({ text, surface: press.surface }).catch(() => undefined)} />
    )

    // The findings tree: its header and key, then a pressable row per folder, file, and finding, inside a card's
    // border and padding. A press folds or opens the row; an open finding adds the rest of its title, its
    // confidence, and a button that copies its `path:line`.
    const treeWidth = Math.max(24, (e.props.bodyColumns ?? 50) - 4)
    const partsOf = (key: string, parts: TreePart[]) => parts.map((p, i) => (
      <Text key={`${key}:${i}`} color={p.color} dimColor={p.dim} bold={p.bold} italic={p.italic}>{p.text}</Text>
    ))
    // With a recorded `change`, the tree holds its files too, and `header` (the Plan or Build one) replaces the
    // findings header. Past 15 files a line says the clean folders start folded (under `show all` only).
    // `selected`: the plan step whose files are highlighted, their folders held open. `edit`: the file being edited.
    // `show` (the Files pane only): the filter in force, what a filter Button's press does, and the list's base ('' for
    // none). With it, a filter line follows the key, the rows are the filter's, and a filter that keeps no row says so
    // in their place; and in the terminal a press on a changed file opens its diff under its findings (diffBlock).
    const findingsTree = (id: string, view: FindingsView | null, isHigh: boolean, width: number, change: TreeChange | null = null, header?: string, selected: number | null = null, edit: TreeEdit | null = null, show: { filter: ShowFilter; onShow: (f: ShowFilter) => void; base: string } | null = null) => {
      const head = treeHeader(view, width, change, edit)
      if (!head) return null
      const title = header ?? head.header
      const filter = show?.filter ?? 'all'
      const opts = { scope: id, width, icons: iconsOn(fileIcons, e.surface), isHigh, folds, change, selected, edit }
      const rows = treeRows(view, { ...opts, show: filter })
      const isEmpty = filter !== 'all' && rows.length === 0
      // A file's diff: in the Files pane on the terminal only. Elsewhere a file press folds or opens it, as any row's.
      const isDiffs = show !== null && e.surface === 'terminal'
      const base = show?.base ?? ''
      // A diff's key: the task and the list row's own path, which runJob finds the row by.
      const keyOf = (row: TreeRow & { file: ChangedFile }) => `${id}\t${row.file.path}`
      const isDiffRow = (row: TreeRow): row is TreeRow & { file: ChangedFile } => isDiffs && row.kind === 'file' && canDiff(row.file, base)
      // A file row that can show a diff says whether it's open, and once open, its status line.
      const labelOf = (row: TreeRow) => {
        if (!isDiffRow(row)) return row.label
        const k = keyOf(row)
        if (opened !== k) return `${row.label}, diff closed`
        const status = diffStatus(k, row.file)
        return `${row.label}, diff open${status ? `, ${status}` : ''}`
      }
      // Under a filter other than all every shown folder is held open, so a press on one changes nothing.
      const onRow = (row: TreeRow) => {
        if (filter !== 'all' && row.kind === 'folder') return
        if (isDiffRow(row)) void pressDiff($, keyOf(row), row.key, row.file).catch(() => undefined)
        else void update($, sections, all => ({ ...all, [row.key]: !row.isOpen }))
      }
      // The file row whose diff block goes after row `i`: the file itself, or its last finding row; none mid-findings.
      const ownerAt = (i: number) => {
        if (!isDiffs || rows[i + 1]?.kind === 'finding') return null
        let j = i
        while (j > 0 && rows[j]!.kind === 'finding') j--
        return rows[j]?.kind === 'file' ? rows[j]! : null
      }
      // Under a file's findings: `no diff yet` for an unfolded file that can't show a diff; for an open diff, its status
      // line, then its `Code` cut at hunk edges, with `Show all` or the too-long note. Each line is indented to the
      // findings' column and cut to the tree's width. Drawing a cached diff marks it the most recently shown.
      const diffBlock = (row: TreeRow) => {
        const pad = ' '.repeat(Math.min(row.indent, width))
        const line = (key: string, text: string, isDim: boolean) => (
          <Box key={key}><Text {...(isDim ? QUIET : {})}>{pad}{cutEnd(text, width - pad.length)}</Text></Box>
        )
        if (!isDiffRow(row)) return row.isOpen ? [line(`${row.key}:no-diff`, 'no diff yet', true)] : []
        const k = keyOf(row)
        if (opened !== k) return []
        const view = diffView(k, row.file)
        const status = diffStatus(k, row.file)
        const run = diffRun
        const out = status ? [line(`${row.key}:diff-status`, status, view === 'press' || (view === 'code' && run.stale.has(k)))] : []
        const outcome = run.outcomes.get(k)
        const entry = view === 'code' && outcome?.kind === 'diff' ? run.cache.get(outcome.cacheKey) : undefined
        if (!entry || outcome?.kind !== 'diff') return out
        run.cache.delete(outcome.cacheKey)
        run.cache.set(outcome.cacheKey, entry)
        if (entry.diff.hunks.length === 0) return out
        const isFull = run.full.has(k)
        const cut = cutDiff(entry.diff.hunks, isFull ? ALL_LINES : FIRST_LINES)
        // Lines are the only cut: Show all follows any cut of the first view, and the 400-line view, when it still
        // cuts, gets the too-long note. Each line is already cut at LINE_MAX characters (cleanDiff).
        const all = isFull ? cut : cutDiff(entry.diff.hunks, ALL_LINES)
        const long = isFull && cut.isCut ? `diff too long: ${cut.shown} of ${cut.total} lines shown` : ''
        const showAll = () => {
          diffRun.full.add(k)
          redraw($)
          void $.ui.focus({ requestId: FILES_PANE, key: row.key }).catch(() => undefined)
        }
        return [
          ...out,
          <Box key={`${row.key}:diff`} width={width}><Code source={cut.lines.join('\n')} format="diff" path={row.file.path} wrap="truncate-end" /></Box>,
          ...(!isFull && cut.isCut ? [
            <Box key={`${row.key}:show-all-line`} flexDirection="row">
              <Text>{' '.repeat(Math.min(row.indent, Math.max(0, width - 8)))}</Text>
              <Button key={`${row.key}:show-all`} plain hover={{ color: 'claude' }} label={`Show all, ${all.shown} lines of the diff`} onPress={showAll}>
                <Text>Show all</Text>
              </Button>
            </Box>,
          ] : []),
          ...(long ? [line(`${row.key}:diff-long`, long, true)] : []),
        ]
      }
      // Before filter `f` is set: the open diff of this tree closes, its row keeping its fold, when `f` hides its file.
      // The open diff is read at the press, not at the draw.
      const closeHidden = async (f: ShowFilter) => {
        const k = await read($, diffOpen)
        if (!k.startsWith(`${id}\t`)) return
        const path = k.slice(id.length + 1)
        if (treeRows(view, { ...opts, show: f }).some(r => r.kind === 'file' && r.file?.path === path)) return
        await closeDiff($, k)
      }
      // The current filter's result, for its Button's label: how many files it shows, or the empty line's words.
      const result = filter === 'all' || !isEmpty ? `${plural(rows.filter(r => r.kind === 'file').length, 'file')} shown` : SHOW_EMPTY[filter].replace(/^N/, 'n')
      const filterLine = show ? showLines(filter, width).map((items, i) => (
        <Box key={`${id}:show-${i}`} flexDirection="row">
          <Text {...QUIET}>{i === 0 ? 'show ' : '     '}</Text>
          {items.flatMap((item, j) => {
            const f = SHOW_FILTERS.find(x => x.filter === item.filter)
            const isCurrent = item.filter === filter
            const label = `show ${f?.word ?? item.filter}: ${f?.what ?? ''}${isCurrent ? `, current, ${result}` : ''}`
            return [
              ...(j > 0 ? [<Text key={`${id}:show-${i}-gap-${j}`}>  </Text>] : []),
              <Button key={`files-show:${item.filter}`} plain hotkey={item.hotkey} label={label} onPress={() => void closeHidden(item.filter).catch(() => undefined).then(() => show.onShow(item.filter))}>
                <Text {...(isCurrent ? {} : QUIET)}>{item.text}</Text>
              </Button>,
            ]
          })}
        </Box>
      )) : []
      return (
        <Box key={`${id}:tree`} flexDirection="column">
          {title ? <Box key={`${id}:tree-header`}><Text dimColor wrap="truncate-end">{title}</Text></Box> : null}
          {filter === 'all' && isBigTree(view, change) ? <Box key={`${id}:tree-big`}><Text dimColor wrap="truncate-end">clean folders folded (15+ files)</Text></Box> : null}
          {head.key.map((parts, i) => (
            <Box key={`${id}:tree-key-${i}`}><Text wrap="truncate-end">{partsOf(`${id}:tree-key-${i}`, parts)}</Text></Box>
          ))}
          {filterLine}
          {isEmpty ? [
            ...wrapWhole(SHOW_EMPTY[filter], width, width).map((l, i) => <Box key={`${id}:show-empty-${i}`}><Text>{l}</Text></Box>),
            ...wrapWhole('press a to show all', width, width).map((l, i) => <Box key={`${id}:show-hint-${i}`}><Text {...QUIET}>{l}</Text></Box>),
          ] : null}
          {rows.flatMap((row, i) => {
            // A finding dropped on dispute is drawn dim throughout.
            const isDim = row.kind === 'finding' && row.parts.every(p => p.dim)
            const confidence = row.kind === 'finding' && row.isOpen ? confidenceRow(row, width) : []
            const owner = ownerAt(i)
            return [
              <Button key={row.key} plain hover={{ color: 'claude' }} label={labelOf(row)} onPress={() => onRow(row)}>
                <Text wrap="truncate-end" dimColor={isDim}>{partsOf(row.key, row.parts)}</Text>
              </Button>,
              ...(row.kind === 'finding' && row.isOpen ? row.more.map((text, i) => (
                <Box key={`${row.key}:more-${i}`}><Text wrap="truncate-end" dimColor={isDim}>{text}</Text></Box>
              )) : []),
              confidence.length > 0 ? (
                <Box key={`${row.key}:detail`} flexDirection="row">
                  {/* The copy button's text is the row's last part. */}
                  <Text dimColor>{(row.copy === null ? confidence : confidence.slice(0, -1)).map(p => p.text).join('')}</Text>
                  {row.copy === null ? null : copy(`${row.key}:copy`, row.copy, 'copy path')}
                </Box>
              ) : null,
              ...(owner ? diffBlock(owner) : []),
            ]
          })}
        </Box>
      )
    }

    // One line per reviewer or report: ● running, ✓ or ✗ done, ○ waiting.
    const line = (key: string, state: 'running' | 'done' | 'waiting', label: string, detail: string, isBad = false) => (
      <Text key={key} wrap="truncate-end">
        <Text color={state === 'running' ? 'claude' : state === 'waiting' ? 'inactive' : isBad ? 'error' : 'success'}>
          {state === 'running' ? '●' : state === 'waiting' ? '○' : isBad ? '✗' : '✓'}{' '}
        </Text>
        <Text dimColor={state === 'waiting'}>{label.padEnd(22)}</Text>
        {detail ? <Text dimColor>{detail}</Text> : null}
      </Text>
    )
    const runningAs = (role: string) => crew.findLast(a => a.role === role && a.endedAt === null)
    // Counts in the tree's marks, each coloured as the tree colours it: `✗1 n1 p1`, or `none` when all are zero.
    // `awaiting` of the IMPORTANT ones are awaiting re-review, drawn `↻` after the rest's `✗`.
    const marks = (f: Findings, none: string, awaiting = 0) => {
      const items = [
        f.important - awaiting > 0 ? <Text key="important" color="error" bold>✗{f.important - awaiting}</Text> : null,
        awaiting > 0 ? <Text key="awaiting" color="warning">↻{awaiting}</Text> : null,
        f.nit > 0 ? <Text key="nit" dimColor>n{f.nit}</Text> : null,
        f.preExisting > 0 ? <Text key="pre" dimColor>p{f.preExisting}</Text> : null,
      ].filter(item => item !== null)
      return items.length === 0 ? <Text dimColor>{none}</Text> : <Text>{items.flatMap((item, i) => (i > 0 ? [' ', item] : [item]))}</Text>
    }
    // A reply's glyph: ✓ only when clean, ✗ with an IMPORTANT finding, • for nits or pre-existing only. During a
    // round's fix, a reply whose IMPORTANT findings are now awaiting re-review (`awaiting`) reads `• ↻1 found ✗1`.
    const findingsLine = (key: string, label: string, f: Findings, awaiting = 0) => {
      const [glyph, color] = awaiting > 0 ? ['•', undefined] : f.important > 0 ? ['✗', 'error'] : f.nit + f.preExisting > 0 ? ['•', undefined] : ['✓', 'success']
      return (
        <Text key={key} wrap="truncate-end">
          <Text color={color} dimColor={color === undefined}>{glyph} </Text>
          <Text>{label.padEnd(22)}</Text>
          {awaiting > 0 ? <Text><Text color="warning">↻{awaiting}</Text><Text dimColor> found </Text></Text> : null}
          {marks(f, 'clean')}
        </Text>
      )
    }
    const pending = (role: string, label: string) => {
      const agent = runningAs(role)
      return agent ? line(role, 'running', label, `running ${seconds(agent, clockNow)}`) : line(role, 'waiting', label, 'waiting')
    }
    const reviewerLine = (r: Reviewer, awaiting = 0) => {
      const label = ROLE_LABEL[r.role] ?? r.role
      return r.findings ? findingsLine(r.role, label, r.findings, awaiting) : pending(r.role, label)
    }
    // The voter row, once the round's survivors.md exists: what it kept (after the nit cap), what the round's own
    // disputes.md dropped, and the pipeline's next step, so the verdict sits on this row. `awaiting` of the kept
    // IMPORTANT findings are awaiting re-review: `↻`, and a fix round reads `→ re-review`. `prefix` names the round
    // when the verdict is an earlier round's (`round 1: `).
    const voterLine = (kind: 'plan' | 'review' | 'standalone' | 'breakdown', survivors: Findings | null, round: number, of: number, status: string, dropped: number, awaiting = 0, prefix = '') => {
      const label = ROLE_LABEL.voter ?? 'voter'
      if (!survivors) return pending('voter', label)
      const [glyph, color] = survivors.important > awaiting ? ['✗', 'error'] : awaiting > 0 ? ['↻', 'warning'] : ['✓', 'success']
      const next = voterNext(kind, survivors.important, round, of, status)
      return (
        <Text key="voter" wrap="truncate-end">
          <Text color={color}>{glyph} </Text>
          <Text>{label.padEnd(22)}</Text>
          <Text dimColor>{prefix}kept </Text>
          {marks(survivors, 'nothing', awaiting)}
          {dropped > 0 ? <Text dimColor> · {dropped} dropped on dispute</Text> : null}
          <Text dimColor> → {awaiting > 0 && next === 'fix round' ? 're-review' : next}</Text>
        </Text>
      )
    }
    // A report that only some runs write: shown once it exists or its agent runs.
    const reportLine = (role: string, important: number | null, detail: (k: number) => string) => {
      const agent = runningAs(role)
      if (important !== null) return line(role, 'done', ROLE_LABEL[role] ?? role, detail(important), important > 0)
      return agent ? line(role, 'running', ROLE_LABEL[role] ?? role, `running ${seconds(agent, clockNow)}`) : null
    }
    // A blind run's rows: the blind user, then the accessibility, security and triage reports. In the blind-test
    // stage a report not written yet shows while its agent runs. At the handoff nothing runs: the blind user and
    // triage rows always show, as `no report` when their file is missing, and the other two only when written.
    // `width`: the rows' columns. The triage's CAUSED-LOW note goes beside its detail when it fits after the line's
    // mark and padded label (24 columns), else on its own dim line under it, so the pane's width never cuts it away.
    const blindRows = (b: Blind, atHandoff: boolean, width: number) => {
      const blindLabel = ROLE_LABEL.blind ?? 'Blind user'
      const triageLabel = ROLE_LABEL.triage ?? 'triage'
      const running = atHandoff ? undefined : runningAs('blind')
      const report = (role: string, important: number | null, detail: (k: number) => string) => atHandoff
        ? important === null ? null : line(role, 'done', ROLE_LABEL[role] ?? role, detail(important), important > 0)
        : reportLine(role, important, detail)
      const caused = (k: number) => k ? `${plural(k, 'item')} caused by this change` : 'nothing caused by this change'
      const lowNote = b.low ? `${b.low} low, not blocking` : ''
      const isLowBeside = b.caused !== null && lowNote !== '' && cellWidth(`${caused(b.caused)} · ${lowNote}`) <= width - 24
      const triage = atHandoff && b.caused === null
        ? line('triage', 'waiting', triageLabel, 'no report')
        : report('triage', b.caused, k => caused(k) + (isLowBeside ? ` · ${lowNote}` : ''))
      return [
        b.result
          ? line('blind', 'done', blindLabel, `${b.result === 'REACHED' ? 'reached the goal' : 'did not reach the goal'} · ${plural(b.blockers, 'blocker')} · ${b.friction} friction`, b.result !== 'REACHED' || b.blockers > 0)
          : atHandoff
            ? line('blind', 'waiting', blindLabel, 'no report')
            : running
              ? line('blind', 'running', blindLabel, `running ${seconds(running, clockNow)}`)
              : line('blind', 'waiting', blindLabel, 'waiting'),
        report('a11y', b.a11y, k => k ? `${k} IMPORTANT` : 'clean'),
        report('security', b.security, k => k ? `${k} IMPORTANT` : 'clean'),
        triage,
        b.caused !== null && lowNote !== '' && !isLowBeside ? <Text key="triage-low" dimColor wrap="truncate-end">  {lowNote}</Text> : null,
      ]
    }

    // A section folds to one row; it opens by itself while it holds a problem, and a click overrides that. With no
    // task, only Reviews can show, and it opens by itself.
    // Spend opens while an agent ran on another model than the task chose.
    const mismatches = t ? modelMismatches(crew, t.reviewerModel, t.standardModel, t.helperModel) : []
    const defaults: Record<Section, boolean> = t ? { ...openByDefault(t), spend: mismatches.length > 0 }
      : { tasks: true, requirements: false, checks: false, rounds: false, reviews: true, spend: false }
    const scope = t?.slug ?? ''
    const isOpen = (id: Section) => folds[`${scope}:${id}`] ?? defaults[id]
    // `name`: the toggle's label, when its on-screen summary isn't in words or its note may be cut or moved under the
    // row; its state goes last. `layout`: the note as drawn, beside the summary or on its own line under the row; the
    // label keeps the whole `note`. The row is cut at the pane's edge, as the other folding rows are.
    const fold = (id: Section, label: string, summary: [string, string], note: string, body: () => unknown, name?: string, layout?: { beside: string; under: string }) => {
      const open = isOpen(id)
      const beside = layout ? layout.beside : note
      return (
        <Box key={`section-${id}`} flexDirection="column">
          <Button
            key={`toggle-${id}`}
            plain
            hover={{ color: 'claude' }}
            label={name === undefined ? undefined : `${name}${note ? `, ${note}` : ''}, ${open ? 'open' : 'folded'}`}
            onPress={() => void update($, sections, all => ({ ...all, [`${scope}:${id}`]: !open }))}
          >
            <Text wrap="truncate-end">
              <Text dimColor>{open ? '▾ ' : '▸ '}</Text>
              <Text bold>{label.padEnd(15)}</Text>
              <Text color={summary[1]}>{summary[0]}</Text>
              {beside ? <Text color={defaults[id] ? 'warning' : undefined} dimColor={!defaults[id]}>  {beside}</Text> : null}
            </Text>
          </Button>
          {layout?.under ? <Text key={`${id}-note`} color={defaults[id] ? 'warning' : undefined} dimColor={!defaults[id]} wrap="truncate-end">  {layout.under}</Text> : null}
          {open ? <Box flexDirection="column" marginLeft={2}>{body() as never}</Box> : null}
        </Box>
      )
    }

    // The reviews before the live one, newest first. A row opens to its range and what its latest run kept.
    // INTERRUPTED: quorum-reviews found it unfinished. Running, but not in this session: another session runs it, or
    // ran it and stopped, which only that session's next Quorum command can tell.
    const isElsewhere = (r: Review) => isReviewRunning(r.status) && !r.isOurs
    const reviewRow = (r: Review) => {
      const isRowOpen = folds[`review:${r.id}`] ?? false
      const [glyph, color, result]: [string, string, string] = r.status === 'INTERRUPTED' ? ['!', 'warning', 'interrupted']
        : isElsewhere(r) ? ['●', 'warning', 'running elsewhere or interrupted']
          : r.status !== 'REVIEWED' ? ['○', 'inactive', r.status || 'no status']
            : !r.survivors ? ['✓', 'subtle', 'no findings saved']
              : r.survivors.important > 0 ? ['✗', 'error', findingsText(r.survivors)] : ['✓', 'success', findingsText(r.survivors)]
      return (
        <Box key={`past-${r.id}`} flexDirection="column">
          <Button
            key={`past-toggle-${r.id}`}
            plain
            hover={{ color: 'claude' }}
            label={[r.id, r.status === 'REVIEWED' && r.survivors ? markWords(r.survivors) : result, r.risk || 'no tier', plural(r.run, 'run'), ago(clockNow, r.changedAt), isRowOpen ? 'open' : 'folded'].join(', ')}
            onPress={() => void update($, sections, all => ({ ...all, [`review:${r.id}`]: !isRowOpen }))}
          >
            <Text color={color}>{glyph} </Text>
            <Text>{r.id}  </Text>
            <Text color={color === 'warning' ? 'warning' : undefined} dimColor={color !== 'warning'}>{result}</Text>
            <Text dimColor> · {r.risk || 'no tier'} · {plural(r.run, 'run')} · {ago(clockNow, r.changedAt)}</Text>
          </Button>
          {isRowOpen ? (
            <Box flexDirection="column" marginLeft={2}>
              {r.range ? <Text dimColor wrap="truncate-end">{r.range}</Text> : null}
              {r.status === 'INTERRUPTED' ? <Text color="warning" wrap="truncate-end">Run {r.run} never finished; /quorum:review on the same target starts a new run</Text> : null}
              {isElsewhere(r) ? <Text color="warning" wrap="truncate-end">Another session runs it, or stopped mid-run; its next Quorum command marks it interrupted</Text> : null}
              {findingsTree(r.id, r.tree, r.risk === 'HIGH', treeWidth)}
            </Box>
          ) : null}
        </Box>
      )
    }
    // The repo's other unfinished tasks, one row each: where it is, and whether it has a worktree of its own.
    const rest = await read($, otherTasks)
    const inWorktrees = rest.filter(o => o.worktree).length
    const tasksFold = rest.length > 0 && fold('tasks', 'Other tasks',
      [`${plural(rest.length, 'unfinished task')}${inWorktrees ? ` · ${inWorktrees} in worktrees` : ''}`, 'text'], '',
      () => rest.map(o => (
        <Text key={`other-${o.slug}`} wrap="truncate-end">
          <Text>{o.slug}</Text>
          <Text dimColor>  {[o.status, o.risk, o.worktree ? 'own worktree' : '', ago(clockNow, o.changedAt)].filter(Boolean).join(' · ')}</Text>
        </Text>
      )))

    const stalled = past.filter(r => r.status === 'INTERRUPTED' || isElsewhere(r)).length
    const reviewsFold = past.length > 0 && fold('reviews', 'Reviews',
      [`${plural(past.length, 'review')} · newest ${ago(clockNow, past[0]?.changedAt ?? clockNow)}`, 'text'],
      stalled ? `${stalled} unfinished` : '',
      () => past.map(reviewRow))

    // A standalone review still running, as a card of its own: its reviewers, then the voter and what it kept, then
    // (FIXING) the builder. Beside a task it goes under the Now card, so it never hides the task.
    const reviewCard = rv && (() => {
      const builder = crew.findLast(a => a.role === 'builder')
      const important = rv.survivors?.important ?? 0
      const roster = reviewWith(rv, running).reviewers
      return (
        <Box key="review" borderStyle="round" borderColor="claude" flexDirection="column" paddingX={1}>
          <Text wrap="truncate-end">
            <Text bold>Review · </Text>
            <Text bold color="claude">{rv.id}</Text>
          </Text>
          <Text dimColor wrap="truncate-end">
            {[rv.status, rv.risk, rv.range, rv.run > 0 ? `run ${rv.run}` : ''].filter(Boolean).join(' · ')}
          </Text>
          {rv.run === 0 ? <Text dimColor>Picking the reviewers</Text> : (
            <Box flexDirection="column">
              <Text dimColor>reviewers {roster.filter(r => r.findings !== null).length}/{roster.length} replied</Text>
              {roster.map(r => reviewerLine(r))}
              {voterLine('standalone', rv.survivors, rv.run, 0, rv.status, 0)}
              {rv.status === 'FIXING'
                ? line('builder', builder?.endedAt === null ? 'running' : builder ? 'done' : 'waiting', 'Builder',
                  `fixes ✗${important}${builder ? ` · ${seconds(builder, clockNow)}` : ''}`)
                : null}
              {findingsTree(rv.id, rv.tree, rv.risk === 'HIGH', treeWidth)}
            </Box>
          )}
        </Box>
      )
    })()

    // The row the finished tickets or merged tasks fold under above the prompt: `▸ ✓ N finished tickets`, labelled with
    // what it holds, folded by default.
    const finishedRow = (key: string, text: string, ns: string[], isRowOpen: boolean) => (
      <Button key={key} plain hover={{ color: 'claude' }} label={[text, ...ns, isRowOpen ? 'open' : 'folded'].join(', ')} onPress={() => void update($, sections, f => ({ ...f, [key]: !isRowOpen }))}>
        <Text wrap="truncate-end">
          <Text dimColor>{isRowOpen ? '▾ ' : '▸ '}</Text>
          <Text color="success">✓</Text>
          <Text>{` ${text}`}</Text>
        </Text>
      </Button>
    )

    // A map's task list, kept open or folded under `<scope>:maptasks`: `▸ Tasks  M of N merged`, then the key line and
    // a row per tasks.md task with its second line. A row opens to its read-only file tree when its change is recorded
    // and it merged or finished, and it isn't the task on show outside a map session (whose tree the Files tab holds). With `foldMerged` (above the prompt in a map session),
    // the merged tasks fold under one `<scope>:merged` row after the key line, `▸ ✓ N merged tasks`. In a map session
    // (`mp.isSession`) no row gets the agent `●`, since the running agents are the map's and the agents atom records
    // no task.
    const mapTasks = (scope: string, mp: MapView, defaultOpen: boolean, foldMerged: boolean) => {
      const all = mp.tasks ?? []
      const key = `${scope}:maptasks`
      const merged = mergedCount(mp, ms)
      const isListOpen = folds[key] ?? defaultOpen
      const isRunning = crew.some(a => a.endedAt === null)
      const keyLines = wrap(`key: the dots are Spec, Plan, Build, Review, Blind test, PR ${glue('· – skipped')}`, treeWidth, treeWidth - 5)
      const isMergedTask = (task: MapTask) => statesOf(mp, ms)?.[String(task.n)] === 'merged'
      const mergedKey = `${scope}:merged`
      const mergedTasks = foldMerged ? all.filter(isMergedTask) : []
      const isMergedOpen = folds[mergedKey] ?? false
      const rows = all.flatMap(task => {
        const run = mp.runs.find(r => r.n === task.n) ?? null
        const isShown = run !== null && run.slug === t?.slug
        const state = taskState(task, mp, ms, !mp.isSession && isShown && isRunning)
        const isMerged = isMergedTask(task)
        if (isMerged && mergedTasks.length > 0 && !isMergedOpen) return []
        const rowKey = `${scope}:maptask:${task.n}`
        const isOpenable = (!isShown || mp.isSession) && run !== null && run.files !== null && (isMerged || isFinished(run.status))
        const isRowOpen = isOpenable && (folds[rowKey] ?? false)
        // Only the task on show knows its agent and its final proof at HEAD.
        const live = { isAgentRunning: !mp.isSession && isShown && isRunning, isFinalFailing: isShown && t !== null ? t.marks.isFinalFailing : false }
        const row = taskRow(task, run, state, taskDots(run, task.tier, isMerged, live), isShown, isOpenable, isRowOpen, treeWidth)
        const text = <Text wrap="truncate-end">{partsOf(rowKey, row.parts)}</Text>
        return [
          isOpenable
            ? <Button key={rowKey} plain hover={{ color: 'claude' }} label={row.label} onPress={() => void update($, sections, f => ({ ...f, [rowKey]: !isRowOpen }))}>{text}</Button>
            : <Box key={rowKey}>{text}</Box>,
          row.sub ? <Box key={`${rowKey}:sub`}><Text dimColor wrap="truncate-end">{row.sub}</Text></Box> : null,
          isRowOpen && run?.files ? (
            <Box key={`${rowKey}:tree`} flexDirection="column" marginLeft={2}>
              {findingsTree(run.slug, run.codeView, run.risk === 'HIGH', treeWidth - 2, { files: run.files.files, hasPlan: run.hasPlan, built: [], allBuilt: true, rereview: run.rereview })}
            </Box>
          ) : null,
        ]
      })
      return (
        <Box key={`${key}-list`} flexDirection="column">
          <Button
            key={key}
            plain
            hover={{ color: 'claude' }}
            label={`Tasks, ${merged} of ${all.length} merged, ${isListOpen ? 'open' : 'folded'}`}
            onPress={() => void update($, sections, f => ({ ...f, [key]: !isListOpen }))}
          >
            <Text wrap="truncate-end">
              <Text dimColor>{isListOpen ? '▾ ' : '▸ '}</Text>
              <Text bold>Tasks</Text>
              <Text>  </Text>
              <Text color={all.length > 0 && merged === all.length ? 'success' : undefined}>{String(merged)}</Text>
              <Text>{` of ${all.length} merged`}</Text>
            </Text>
          </Button>
          {isListOpen ? [
            ...keyLines.map((l, i) => (
              <Box key={i === 0 ? `${key}-key` : `${key}-key-${i}`}><Text dimColor>{i === 0 ? l : `     ${l}`}</Text></Box>
            )),
            mergedTasks.length > 0 ? finishedRow(mergedKey, plural(mergedTasks.length, 'merged task'), mergedTasks.map(x => String(x.n)), isMergedOpen) : null,
            ...rows,
          ] : null}
        </Box>
      )
    }

    // The Map card's head, in a map's task and in a map session: the title row, `Map · <title>` cut by cells before the
    // slug, then the phase stepper, wrapping between phases.
    const mapHead = (mp: MapView) => [
      <Box key="map-card:title" flexDirection="row" justifyContent="space-between" gap={1}>
        <Box flexShrink={1}>
          <Text wrap="truncate-end">
            <Text dimColor>Map · </Text>
            <Text bold>{cutEnd(mp.title, treeWidth - cellWidth('Map · ') - cellWidth(mp.slug) - 1)}</Text>
          </Text>
        </Box>
        <Text dimColor>{mp.slug}</Text>
      </Box>,
      <Box key="map-card:stepper" flexDirection="row" flexWrap="wrap">
        {mapStepper(mp, ms).map((parts, i) => (
          <Box key={`map-card:phase-${i}`}><Text>{i > 0 ? ' ' : ''}{partsOf(`map-card:phase-${i}`, parts)}</Text></Box>
        ))}
      </Box>,
    ]

    // The footprint of a task's recorded change (null before the build has a base), with the IMPORTANT findings
    // awaiting re-review read as the tree reads them.
    const footprintOf = (task: Snapshot) => (task.files ? footprint(task.files, task.rounds, task.head, awaitingOf(task.codeView, task.rereview)) : null)
    // Under the Now card, a line per tab that took a part of it: `Agents tab` with how many recorded agents run and
    // how many are done, and, with a task on show, `Files tab` with its change's files and open IMPORTANT findings.
    // The tab names are drawn bold. A tab that isn't up (upOf: a listed pane held undrawn has no tab) starts its
    // summary with `closed, press to reopen`, and its name is a plain button that opens it with focus (openTabs, before
    // any await) and forgets its hand close, as the Dashboard button does, so the way back is in the pane. A tab that
    // is up gets no button: the engine refuses the focus of an open pressed in a pane, so a press could not show it.
    // Each summary is cut by cells to the pane's body. Under them, the keys line (tabKeysHint): the Quorum tab draws it
    // there, or under its empty card with no task, and the Files tab draws it first.
    const bodyWidth = e.props.bodyColumns ?? 50
    const keysLine = <Box key="tab-keys" flexDirection="column">{wrapWhole(tabKeysHint(pane === 'files' ? FILES_PANE : PANE), bodyWidth, bodyWidth).map((l, i) => <Box key={`tab-keys-${i}`}><Text dimColor>{l}</Text></Box>)}</Box>
    const openTab = (id: string) => {
      const opening = openTabs($, [id], t?.slug ?? '', true, listed)
      void opening.then(() => forgetClosed($, [id], true))
    }
    const summaryLine = (key: string, id: string, text: string) => {
      const tab = `${TAB_TITLE[id] ?? id} tab`
      const isClosed = !up.includes(id)
      const summary = isClosed ? `closed, press to reopen · ${text}` : text
      return (
        <Box key={key} flexDirection="row">
          {isClosed ? (
            <Button key={`open-${id}`} plain hover={{ color: 'claude' }} label={`${tab}, closed, press to reopen`} onPress={() => openTab(id)}>
              <Text bold>{tab}</Text>
            </Button>
          ) : <Text bold>{tab}</Text>}
          <Text>  </Text>
          <Text>{cutEnd(summary, bodyWidth - cellWidth(tab) - 2)}</Text>
        </Box>
      )
    }
    const summaryLines = (task: Snapshot | null) => {
      const runs = crew.filter(a => a.endedAt === null).length
      const fp = task ? footprintOf(task) : null
      const changed = !fp || fp.files === 0 ? 'no file has changed yet'
        : fp.important === null ? `${plural(fp.files, 'file')} · not reviewed yet`
          : `${plural(fp.files, 'file')} · ${fp.important} important open${fp.awaiting > 0 ? ` · ${fp.awaiting} awaiting re-review` : ''}`
      return (
        <Box key="summary" flexDirection="column">
          {summaryLine('summary:agents', AGENTS_PANE, crew.length === 0 ? 'none has run yet' : `${runs} running · ${crew.length - runs} done`)}
          {task ? summaryLine('summary:files', FILES_PANE, changed) : null}
          {keysLine}
        </Box>
      )
    }

    // A map session takes the pane, even with a task on show: the Map card (with the Destination and the tickets'
    // summary, no task line), the map's Now card, Tickets, Tasks (once tasks.md exists), Decisions, then a running
    // review, past reviews and the other tasks (the task on show first). Above the prompt the Now card comes first,
    // and the finished tickets and merged tasks fold to one row each, so the open work stays in view.
    // The Files pane never draws the map's cards: with no task on show it says so here, and with one it draws the
    // task's tree below, in a map session or not.
    if (pane === 'files' && !t) {
      return (
        <Box flexDirection="column" gap={1}>
          {keysLine}
          <Box flexDirection="column">
            {wrapWhole('No active Quorum task', treeWidth, treeWidth).map((l, i) => <Text key={`files-empty-${i}`}>{l}</Text>)}
          </Box>
        </Box>
      )
    }
    if (pane === 'quorum' && m?.isSession) {
      const scopeOf = `map-${m.slug}`
      const isInline = e.props.placement === 'inline'
      const phase = mapPhase(m)
      const nowColor = mapWaits(m) ? 'warning' : 'claude'
      const isRunning = crew.some(a => a.endedAt === null)
      // A line of the Now card's body: text, cut to the card (dim unless `isPlain`), or a drawn row.
      type NowLine = { text: string; isPlain?: true } | { node: unknown }
      const nowCard = (): { title: string; body: NowLine[] } => {
        if (phase === 0) return { title: 'charting the map', body: [] }
        if (phase === 1) {
          const tk = nowTicket(m.tickets)
          if (!tk) return { title: 'between tickets', body: [{ text: `${m.tickets.filter(x => isFrontier(x, m.tickets)).length} ready` }] }
          const title = tk.type === 'grilling' ? `◆ waiting for you · answer ${glue(`ticket ${tk.n}`)}`
            : tk.type === 'prototype' ? `◆ waiting for you · pick a variant for ${glue(`ticket ${tk.n}`)}` : `${glue(`ticket ${tk.n}`)} · ${tk.type}`
          const heads = agentHeads(crew)
          const agentLines = crew.filter(a => a.endedAt === null).map(a => ({ node: line(a.id, 'running', heads.get(a.id) ?? a.role, `running ${seconds(a, clockNow)}`) }))
          return { title, body: [{ text: tk.title, isPlain: true as const }, { text: tk.question }, ...agentLines].filter(l => !('text' in l) || l.text !== '') }
        }
        const review = m.review
        if (phase === 2) {
          if (!review?.exists) return { title: 'hand off · writing the task breakdown', body: [] }
          return {
            title: 'hand off · reviewing the task breakdown',
            body: [...withRunning('breakdown', review.reviewers, running).map(r => ({ node: reviewerLine(r) })), { node: voterLine('breakdown', review.survivors, review.round, 0, '', 0) }],
          }
        }
        const ready = readyTasks(m, ms).map(x => ({ text: `ready: task ${x.n} ${x.request}` }))
        if (m.runs.length === 0) {
          const kept = review?.survivors ?? review?.voter.findings ?? null
          return { title: '◆ waiting for you · approve the task breakdown', body: [{ text: kept && kept.important > 0 ? `kept ✗${kept.important}` : 'clean' }, ...ready] }
        }
        // The first started task not merged, its word from its own state.md's status; else the last one, merged.
        const states = statesOf(m, ms)
        const started = [...m.runs].sort((a, b) => a.n - b.n)
        const live = started.find(r => states?.[String(r.n)] !== 'merged')
        const shownRun = live ?? started.at(-1)
        const shownTask = shownRun ? m.tasks?.find(x => x.n === shownRun.n) ?? { n: shownRun.n, request: '', tier: '', blockedBy: [] } : null
        const word = !shownRun || !shownTask ? ''
          : !live ? 'merged'
            : taskState(shownTask, m, { slug: m.slug, states: { ...(states ?? {}), [String(shownRun.n)]: shownRun.status }, triedAt: 0, ready: null, isHandoff: false }, false)?.word ?? ''
        return { title: [`task ${shownRun?.n ?? ''}`, word].filter(Boolean).join(' · '), body: ready }
      }
      const now = nowCard()

      const ticketsKey = `${scopeOf}:tickets`
      const isTicketsOpen = folds[ticketsKey] ?? true
      const summary = ticketSummary(m.tickets)
      // A ticket row opens to its detail line, hung at the `NN` column and wrapped whole: a resolved ticket's gist and
      // who decided, an out-of-scope ticket's reason, an open or claimed ticket's question.
      const finishedKey = `${scopeOf}:finished`
      const finished = isInline ? m.tickets.filter(isClosed).map(x => x.n) : []
      const isFinishedOpen = folds[finishedKey] ?? false
      const ticketRows = () => ticketOrder(m.tickets).flatMap(entry => {
        const tk = entry.ticket
        if (finished.length > 0 && !isFinishedOpen && isClosed(tk)) return []
        const key = `${scopeOf}:ticket:${tk.n}`
        const isRowOpen = folds[key] ?? isClosed(tk)
        const row = ticketRow(entry, m.tickets, isRunning, isRowOpen, treeWidth)
        // Who decided wraps whole, with its `·`, so no line ends on `decided by` or a bare `·`.
        const decider = `decided by ${tk.answeredBy === 'user' ? 'you' : 'the agent'}`
        const detail = tk.status === 'resolved' ? (tk.gist ? `${tk.gist} ${glue(`· ${decider}`)}` : glue(decider))
          : tk.status === 'out-of-scope' ? tk.gist : tk.question
        const indent = 4 + 2 * entry.depth
        return [
          <Button key={key} plain hover={{ color: 'claude' }} label={row.label} onPress={() => void update($, sections, f => ({ ...f, [key]: !isRowOpen }))}>
            <Text wrap="truncate-end">{partsOf(key, row.parts)}</Text>
          </Button>,
          ...(isRowOpen && detail ? wrapWhole(detail, treeWidth - indent, treeWidth - indent).map((l, i) => (
            <Box key={`${key}:more-${i}`} marginLeft={indent}><Text dimColor>{l}</Text></Box>
          )) : []),
        ]
      })
      const decisionsKey = `${scopeOf}:decisions`
      const isDecisionsOpen = folds[decisionsKey] ?? false
      const decided = m.decisions.length > 0 ? `${m.decisions.length} so far` : 'none yet'
      // `<title>: <gist> · you|agent`, the decider being the linked ticket's Answered by, wrapped whole and `· you` kept
      // together.
      const decisionRows = () => m.decisions.flatMap((dl, i) => {
        const tk = dl.ticket ? m.tickets.find(x => x.n === dl.ticket) : undefined
        const text = dl.ticket ? `${[dl.title, dl.gist].filter(Boolean).join(': ')}${tk ? ` ${glue(`· ${tk.answeredBy === 'user' ? 'you' : 'agent'}`)}` : ''}` : dl.text
        return wrapWhole(text, treeWidth - 2, treeWidth - 2).map((l, j) => (
          <Box key={`${scopeOf}:decision:${i}-${j}`} marginLeft={2}><Text dimColor>{l}</Text></Box>
        ))
      })
      // A section's row, as `fold` draws one: `▸`/`▾`, its name, and its summary, labelled in words.
      const sectionRow = (key: string, name: string, text: string, isRowOpen: boolean) => (
        <Button key={key} plain hover={{ color: 'claude' }} label={`${name}, ${text}, ${isRowOpen ? 'open' : 'folded'}`} onPress={() => void update($, sections, f => ({ ...f, [key]: !isRowOpen }))}>
          <Text wrap="truncate-end">
            <Text dimColor>{isRowOpen ? '▾ ' : '▸ '}</Text>
            <Text bold>{name}</Text>
            <Text>  </Text>
            <Text>{cutEnd(text, treeWidth - 4 - cellWidth(name))}</Text>
          </Text>
        </Button>
      )

      const mapCard = (
        <Box key="map-card" borderStyle="round" borderColor="subtle" flexDirection="column" paddingX={1}>
          {mapHead(m)}
          {m.destination ? <Box key="map-card:destination"><Text dimColor>{cutEnd(m.destination, treeWidth)}</Text></Box> : null}
          {m.tickets.length > 0 ? <Box key="map-card:summary"><Text dimColor>{cutEnd(summary, treeWidth)}</Text></Box> : null}
        </Box>
      )
      const nowBox = (
        <Box key="map-now" borderStyle="round" borderColor={nowColor} flexDirection="column" paddingX={1}>
          {wrapWhole(now.title, treeWidth - cellWidth('Now · '), treeWidth).map((l, i) => (
            <Box key={`map-now:title-${i}`}>
              <Text>{i === 0 ? <Text bold>Now · </Text> : null}<Text bold color={nowColor}>{l}</Text></Text>
            </Box>
          ))}
          {now.body.map((l, i) => (
            <Box key={`map-now:line-${i}`}>
              {'node' in l ? l.node as never : <Text dimColor={!l.isPlain}>{cutEnd(l.text, treeWidth)}</Text>}
            </Box>
          ))}
        </Box>
      )
      return (
        <Box flexDirection="column" gap={1}>
          {isInline ? [nowBox, summaryLines(t), mapCard] : [mapCard, nowBox, summaryLines(t)]}
          {m.tickets.length > 0 ? (
            <Box key={`${ticketsKey}-section`} flexDirection="column">
              {sectionRow(ticketsKey, 'Tickets', summary, isTicketsOpen)}
              {isTicketsOpen ? [
                finished.length > 0 ? finishedRow(finishedKey, plural(finished.length, 'finished ticket'), finished, isFinishedOpen) : null,
                ...ticketRows(),
              ] : null}
            </Box>
          ) : null}
          {m.tasks !== null ? mapTasks(scopeOf, m, true, isInline) : null}
          <Box key={`${decisionsKey}-section`} flexDirection="column">
            {sectionRow(decisionsKey, 'Decisions', decided, isDecisionsOpen)}
            {isDecisionsOpen ? decisionRows() : null}
          </Box>
          {reviewCard}
          {reviewsFold}
          {tasksFold}
        </Box>
      )
    }

    if (!t) {
      // With no task of its own, the tasks other sessions are working on.
      const note = sessionsNote(await read($, sessionTasks))
      const noteRows = note ? wrapWhole(note, treeWidth, treeWidth) : []
      return (
        <Box flexDirection="column" gap={1}>
          {reviewCard || (
            <Box key="empty" borderStyle="round" borderColor="subtle" flexDirection="column" paddingX={1}>
              <Text bold>No active Quorum task</Text>
              {noteRows.map((l, i) => (
                <Box key={`empty:sessions-${i}`}><Text>{l}</Text></Box>
              ))}
              <Text dimColor>/quorum:spec-and-eval or /quorum:run starts one; /quorum:review reviews any diff.</Text>
            </Box>
          )}
          {keysLine}
          {reviewsFold}
          {tasksFold}
        </Box>
      )
    }
    const known = prOf(t, await read($, pr))
    const { stages: rail, label: railLabel, isFailing } = railFor(t, known, crew.some(a => a.endedAt === null))
    // The Files pane's show filter for a tree over `view`: the one pressed for this task in the rail's current stage,
    // else the stage's default. A press stores it and moves the focus to its Button. The Quorum pane draws none.
    const stageName = currentStage(rail)?.name ?? ''
    const showFor = (view: FindingsView | null) => (pane === 'files' ? {
      filter: showOf(stored, t.slug, stageName, showDefault(t.status, view)),
      base: t.files?.base ?? '',
      onShow: (filter: ShowFilter) => void update($, filesShow, () => ({ slug: t.slug, stage: stageName, filter }))
        .then(() => $.ui.focus({ requestId: FILES_PANE, key: `files-show:${filter}` }))
        .catch(() => undefined),
    } : null)
    const n = nowWith(t.now, running)
    const spec = t.spec
    // The recorded change as the tree joins it: `rows` of it, against the plan's steps. Null without a list.
    const changeOf = (rows: ChangedFile[], rereview: string[]): TreeChange | null =>
      t.files ? { files: rows, hasPlan: t.planSteps > 0, ...stepProgress(t), rereview } : null
    // Plan, and a task halted at plan approval (which sits on Plan): the planned files. Build, Review, and HALTED after
    // the review loop or blind test: the whole change, with the Build header until a round votes.
    const planChange = changeOf((t.files?.files ?? []).filter(f => f.steps.length > 0), [])
    const codeChange = changeOf(t.files?.files ?? [], t.rereview)
    const buildHeader = codeChange ? changeHeader('build', codeChange, t.planSteps) : undefined
    // The steps fold, from Review on, kept open or folded per task like the Files row.
    const stepsKey = `${t.slug}:steps`
    const isStepsOpen = folds[stepsKey] ?? false
    // A step selection reaches the tree only while pressable step rows are drawn above it: in Plan (from round 1)
    // and Build, or with the steps fold open, over a files.tsv, for this task and a step its plan still has.
    const isStepsDrawn = !t.isFast && t.steps.length > 0 && (t.status === 'PLANNING' || t.status === 'BUILDING' || (FOLDED_STEPS.includes(t.status) && isStepsOpen))
    const isTreeUnder = n.kind !== 'spec' && !((n.kind === 'plan' || n.kind === 'review') && n.round === 0)
    const selectedStep = isStepsDrawn && isTreeUnder && t.files !== null && selected?.slug === t.slug && t.steps.some(s => s.n === selected?.n) ? selected.n : null
    // A step is being built while a builder runs for the task, not for this session's standalone review (FIXING).
    const progress = stepProgress(t)
    const isBuilding = t.status === 'BUILDING' && crew.some(a => a.role === 'builder' && a.endedAt === null) && rv?.status !== 'FIXING'
    const beingBuilt = isBuilding ? buildingStep(t.steps, progress) : null
    // The file being edited, in Build and review, while it flashes and after; in Build not on a file whose steps
    // are all built and none being built (isEditShown).
    const shownEdit: TreeEdit | null = edit && edit.slug === t.slug && EDIT_STATUSES.includes(t.status) && codeChange && isEditShown(edit.path, codeChange, t.status === 'BUILDING', beingBuilt)
      ? { path: edit.path, isFlash: clockNow - edit.at < FLASH_MS }
      : null
    const codeTree = (view: FindingsView | null) => findingsTree(t.slug, view, t.risk === 'HIGH', treeWidth, codeChange, view ? undefined : buildHeader, selectedStep, shownEdit, showFor(view))
    // The footprint: the change's files, lines, and latest verdict, once the build has a base. Each item is its own
    // Text after a ` · `, so a wrapped line breaks only between items.
    const fp = footprintOf(t)
    const fpItems = (key: string) => (fp?.parts ?? []).map((parts, i) => (
      <Text key={`${key}-${i}`}>{i > 0 ? <Text dimColor> · </Text> : null}{partsOf(`${key}-${i}`, parts)}</Text>
    ))
    // From Blind test on (HALTED aside), the tree folds to one Files row whose summary is the footprint; a press
    // opens the Review tree, and the choice is kept like a section's.
    const filesKey = `${t.slug}:files`
    const isFilesOpen = folds[filesKey] ?? false
    const filesRow = fp && t.stage >= STAGES.indexOf('Blind test') && t.status !== 'HALTED' ? (
      <Box key={`${filesKey}-row`} flexDirection="column">
        <Button
          key={filesKey}
          plain
          hover={{ color: 'claude' }}
          label={`Files, ${fp.words.join(', ')}, ${isFilesOpen ? 'open' : 'folded'}`}
          onPress={() => void update($, sections, all => ({ ...all, [filesKey]: !isFilesOpen }))}
        >
          <Text wrap="truncate-end">
            <Text dimColor>{isFilesOpen ? '▾ ' : '▸ '}</Text>
            <Text bold>Files</Text>
            <Text>  </Text>
            {fpItems('files')}
          </Text>
        </Button>
        {isFilesOpen ? codeTree(t.codeView) : null}
      </Box>
    ) : null
    // At the PR handoff, the last blind run folds to one row whose summary leads with what made it not clean; it
    // opens by itself while not clean, to the rows the blind-test stage showed, and the choice is kept per task.
    const blindKey = `${t.slug}:blind`
    // When the whole text doesn't fit, the row shows it without the CAUSED-LOW count, and folded, the count goes on
    // its own dim line under the row; open, the triage line under it carries the count.
    const blindRow = (b: Blind) => {
      const summary = blindSummary(b)
      const isOpen = folds[blindKey] ?? !summary.isClean
      const room = treeWidth - 14
      const isLowCut = summary.text !== summary.head && cellWidth(summary.text) > room
      return (
        <Box key={`${blindKey}-row`} flexDirection="column">
          <Button
            key={blindKey}
            plain
            hover={{ color: 'claude' }}
            label={`Blind test, ${summary.words}, ${isOpen ? 'open' : 'folded'}`}
            onPress={() => void update($, sections, all => ({ ...all, [blindKey]: !isOpen }))}
          >
            <Text wrap="truncate-end">
              <Text dimColor>{isOpen ? '▾ ' : '▸ '}</Text>
              <Text bold>Blind test</Text>
              <Text>  </Text>
              <Text color={summary.isClean ? 'success' : 'warning'}>{cutEnd(isLowCut ? summary.head : summary.text, room)}</Text>
            </Text>
          </Button>
          {isLowCut && !isOpen ? <Text key={`${blindKey}-low`} dimColor wrap="truncate-end">  {b.low} low, not blocking</Text> : null}
          {isOpen ? <Box flexDirection="column" marginLeft={2}>{blindRows(b, true, treeWidth - 2)}</Box> : null}
        </Box>
      )
    }
    // The code review's voter row. While round N+1 reviews with no vote yet, and round N's fix awaits re-review,
    // it keeps round N's verdict, labelled with its round.
    const roundVoter = (n: Extract<Now, { kind: 'plan' | 'review' }>) => {
      const of = n.of || t.maxRounds
      const awaiting = n.kind === 'review' ? awaitingOf(n.tree, t.rereview) : 0
      if (n.tree && n.tree.round === n.round) return voterLine(n.kind, n.survivors, n.round, of, t.status, n.tree.dropped, awaiting)
      const last = n.tree && awaiting > 0 ? t.rounds.find(r => r.n === n.tree?.round)?.findings ?? null : null
      if (n.tree && last && !n.survivors) return voterLine(n.kind, last, n.tree.round, of, t.status, n.tree.dropped, awaiting, `round ${n.tree.round}: `)
      return voterLine(n.kind, n.survivors, n.round, of, t.status, 0)
    }
    // The plan's steps, in Plan and Build; in Plan a step carries the plan review's open findings on its lines.
    const stepLines = (): StepLine[] => t.steps.map(s => ({
      n: s.n,
      title: s.title,
      requirements: s.requirements,
      mark: t.status === 'PLANNING' ? '○' : progress.allBuilt || progress.built.includes(s.n) ? '✓' : s.n === beingBuilt ? '●' : '○',
      files: t.files ? t.files.files.filter(f => f.steps.includes(s.n)).length : null,
      findings: t.status === 'PLANNING' && n.kind === 'plan' ? stepFindings(n.tree, `.tasks/${t.slug}/plan.md`, s, []) : null,
      isSelected: s.n === selectedStep,
    }))
    // A press on a step selects it, or clears it when it is already selected or names no file. A selection opens
    // a folded Files row (`filesKey`), stored as the person's own choice, so the lit files show.
    const pressStep = (step: number, files: number | null, filesKey?: string) => {
      selected = !files || step === selectedStep ? null : { slug: t.slug, n: step }
      if (selected && filesKey && folds[filesKey] !== true) void update($, sections, all => ({ ...all, [filesKey]: true }))
      $.ui.invalidate('ui.render')
    }
    // `isPressable`: the Files tab draws a file tree for the rows, so each row is a Button and the hint says what a
    // press does; without one they are plain rows. From Review on, the list folds to one row.
    const stepsPart = (opts: { isPressable: boolean; filesKey?: string }) => {
      if (t.isFast || t.steps.length === 0) return null
      const isFolding = FOLDED_STEPS.includes(t.status)
      if (!isFolding && t.status !== 'PLANNING' && t.status !== 'BUILDING') return null
      // The hint names the tab the lit files are on, wrapped whole.
      const hint = opts.isPressable
        ? wrapWhole(selectedStep === null ? 'press a step to light its files in the Files tab' : `step ${selectedStep}'s files are lit in the Files tab`, treeWidth, treeWidth)
          .map((l, j) => <Box key={`${t.slug}:steps-hint-${j}`}><Text dimColor>{l}</Text></Box>)
        : null
      const lines = stepLines()
      const rows = stepRows(lines, treeWidth).map(row => {
        const key = `${t.slug}:step:${row.n}`
        const text = <Text wrap="truncate-end">{partsOf(key, row.parts)}</Text>
        if (!opts.isPressable) return <Box key={key}>{text}</Box>
        const files = lines.find(l => l.n === row.n)?.files ?? null
        return <Button key={key} plain hover={{ color: 'claude' }} label={row.label} onPress={() => pressStep(row.n, files, opts.filesKey)}>{text}</Button>
      })
      if (!isFolding) {
        return (
          <Box key={`${t.slug}:steps-list`} flexDirection="column">
            <Box flexDirection="row" gap={2}>
              <Text bold>Plan steps</Text>
              <Button key="plan-open" label="Plan" onPress={() => void openTabs($, [PLAN_PANE], t.slug, true, listed)} />
            </Box>
            {tab?.isUp === true ? wrapWhole(PLAN_TAB_HINT, treeWidth, treeWidth).map((line, j) => <Box key={`plan-tab-hint-${j}`}><Text dimColor>{line}</Text></Box>) : null}
            {hint}
            {rows}
          </Box>
        )
      }
      const built = progress.allBuilt ? t.steps.length : t.steps.filter(s => progress.built.includes(s.n)).length
      const count = `${built} of ${t.steps.length} built`
      return (
        <Box key={`${t.slug}:steps-list`} flexDirection="column">
          <Button
            key={stepsKey}
            plain
            hover={{ color: 'claude' }}
            label={`Plan steps, ${built} of ${t.steps.length} steps built, ${isStepsOpen ? 'open' : 'folded'}`}
            onPress={() => void update($, sections, all => ({ ...all, [stepsKey]: !isStepsOpen }))}
          >
            <Text wrap="truncate-end">
              <Text dimColor>{isStepsOpen ? '▾ ' : '▸ '}</Text>
              <Text bold>Plan steps</Text>
              <Text>  </Text>
              <Text color={built === t.steps.length ? 'success' : undefined}>{count}</Text>
            </Text>
          </Button>
          {isStepsOpen ? hint : null}
          {isStepsOpen ? rows : null}
        </Box>
      )
    }
    const isPlanning = n.kind === 'plan' && t.status === 'PLANNING'
    // The stage's tree, as the Files pane draws it (the Quorum pane names the Files tab in its place): from
    // round 1, Plan's planned files with the plan review's findings, and Review's change (or, from Blind test on, the
    // Files row); Build's change; a blind run's Files row, or after a HALTED one the Review tree; done's Files row.
    // Null in any other stage, and while no change is recorded.
    const stageTree = () => {
      if ((n.kind === 'plan' || n.kind === 'review') && n.round > 0) {
        return n.kind === 'plan'
          ? findingsTree(t.slug, n.tree, t.risk === 'HIGH', treeWidth, planChange, planChange ? changeHeader('plan', planChange, t.planSteps) : undefined, selectedStep, null, showFor(n.tree))
          : filesRow ?? codeTree(n.tree)
      }
      if (n.kind === 'build') return codeTree(null)
      if (n.kind === 'blind') return t.status === 'HALTED' && codeChange ? codeTree(t.codeView) : filesRow
      if (n.kind === 'done') return filesRow
      return null
    }
    if (pane === 'files') {
      const tree = stageTree()
      // The tree scrolls under the keys line: an open diff can push rows past the pane, and the engine's scrolling
      // Box counts the rows below what shows.
      return (
        <Box flexDirection="column" gap={1}>
          {keysLine}
          <Box flexDirection="column" overflowY="scroll">
            {tree ?? [
              ...wrapWhole('No file has changed yet', treeWidth, treeWidth).map((l, i) => <Text key={`files-none-${i}`}>{l}</Text>),
              ...wrapWhole('The tree appears once the build records its first file.', treeWidth, treeWidth).map((l, i) => <Text key={`files-hint-${i}`} dimColor>{l}</Text>),
            ]}
          </Box>
        </Box>
      )
    }
    const { title, ticket } = splitTicket(spec?.title || t.slug)

    const spend = spendOf(crew)
    const taskChecks = t.checks.filter(c => c.id !== 'fast').length
    const passed = t.checks.filter(c => c.result === 'PASS').length
    // No proof file, but the round log says every check passed: mark them, muted, as reported rather than proven.
    const isReported = !t.proof && isReportedPass(t.checksNote)
    const REPORTED: readonly [string, string] = ['✓', 'subtle']
    const requirements = (spec?.requirements ?? []).map(r => ({ ...r, ...requirementState(r.n, t.checks, t.proof?.verdicts) }))
    const met = requirements.filter(r => r.state === 'pass').length

    // The Now card's border says whose move it is: green when the task is MERGED, amber when it waits on the person
    // (a main-session question open included), red when it's stuck.
    const isAsking = runTurn.asking > 0
    const nowColor = isAsking ? 'warning' : whoseMove(t.status)
    // While a proof fails, the Next line says to fix the checks, with no button.
    const next = isFailing ? FAILING_NEXT : nextFor(t, known)
    // During a run: the Run card's rows, and the color its state has on the band.
    const marker = await read($, run)
    const view = marker ? runView(marker, t.status, t.risk, runTurn, t.isFast, t.escalatedCause) : null
    const runRows = marker && view ? runCardRows(marker, view) : []
    const runColor = view?.state === 'waiting' || view?.reason === 'aborted' ? 'warning' : view?.state === 'stopped' ? 'error' : 'claude'
    // The Now card's last row. A run that goes or waits has no Next: lines say so in its place. Its Next is the
    // band's (nextOf), hidden while a main turn runs as the band's is while Claude works: a stopped run's ready stage
    // fills /quorum:run with its `--until`, and HALTED keeps its redesign, since /quorum:run doesn't continue a halted
    // task.
    const runLines = !view || view.state === 'stopped' ? null
      : view.state === 'waiting' ? runRows.slice(2)
        : ['the run goes on by itself', ...(view.stop ? [`next stop: ${view.stop.long}`] : [])]
    const shownBadge = await badgeNow($, t, known)
    const nowCommand = nextOf(shownBadge.badge, { view, until: marker?.until ?? '' }, runTurn.isRunning === true || shownBadge.agentType !== null || shownBadge.record === 'live')
    // Beside the button, the status's own words unless they are its command or name another one (a stopped run's
    // Next), else that it fills the prompt; with no button, those words alone.
    const named: string[] = next.match(/\/quorum:[a-z][a-z-]*/g) ?? []
    const nowNext = nowCommand !== null && next !== nowCommand && (named.length === 0 || named.includes(nowCommand.split(' ')[0] ?? '')) ? next : 'fills the prompt'
    // The button's label names the command it fills; a run's flags that don't fit the card beside it read as `…`
    // (the Run card's second row has them), and any other command is cut at the end.
    const nowFull = `▶ Next: ${nowCommand ?? ''}`
    const nowLabel = cellWidth(nowFull) + BUTTON_FRAME <= treeWidth ? nowFull
      : nowCommand?.startsWith('/quorum:run') ? '▶ Next: /quorum:run …' : cutEnd(nowFull, treeWidth - BUTTON_FRAME)


    const failedRequirements = requirements.filter(r => r.state === 'fail')
    const uncheckedRequirement = requirements.find(r => r.state === 'none')
    // With a proof, `M of N met`: red when a final proof's verdict leaves one unmet, amber while anything else is.
    const requirementsSummary: [string, string] = t.proof
      ? [`${met} of ${requirements.length} met`, met === requirements.length ? 'success' : failedRequirements.some(r => r.verdict) ? 'error' : 'warning']
      : isReported ? [`${requirements.length} reported passing`, 'subtle'] : [`${requirements.length} in rd.md`, 'inactive']
    // The first unmet requirement, beside the summary, or under the row when it doesn't fit within the pane.
    const columns = e.props.bodyColumns ?? 50
    const [firstFailed] = failedRequirements
    const requirementsLayout = firstFailed
      ? unmetNote(firstFailed, failedRequirements.length - 1, columns - 17 - cellWidth(requirementsSummary[0]) - 2, columns - 2)
      : undefined
    // The label reads the whole note: unmetNote with unlimited room keeps it beside, uncut.
    const requirementsNote = firstFailed ? unmetNote(firstFailed, failedRequirements.length - 1, Infinity, Infinity).beside
      : uncheckedRequirement ? `${uncheckedRequirement.n} has no check` : ''
    const unmet = unmetNow(t)
    // With a proof, `P/N pass @ <rev>`, and ` · stale` when it ran before HEAD: then never green, since its passes
    // may not hold now.
    const checksSummary: [string, string] = t.proof
      ? [`${passed}/${t.checks.length} pass`, passed < t.checks.length ? 'error' : t.isProofStale ? 'warning' : 'success']
      : t.expectedProof ? ['no proof saved', 'warning']
        : isReported ? [`${t.checks.length} reported passing`, 'subtle'] : [`${taskChecks} not run yet`, 'inactive']
    // The Stop hook's blocks and timeouts in a row, while its checks run on the task's status.
    const stopNote = isHookActive(t.status) ? stopHookNote(t.stopBlocks, t.stopTimeouts) : ''
    const checksNote = t.isProofStale ? 'proof older than HEAD'
      : !t.proof && t.expectedProof ? `${t.expectedProof} missing`
        : stopNote ? stopNote
          : t.pending > 0 ? `${plural(t.pending, 'finding')} pending`
            : (t.checks.find(c => c.result === 'FAIL') ? `✗ ${t.checks.find(c => c.result === 'FAIL')?.id} ${t.checks.find(c => c.result === 'FAIL')?.label}` : '')
    // The row as drawn, within the pane: the note gives way first, then the rev.
    const checksLayout = t.proof ? checksRow(checksSummary[0], t.proof.rev, t.isProofStale, checksNote, columns - 17) : null
    const rev7 = t.proof?.rev.slice(0, 7) ?? ''
    const checksName = t.proof ? `Checks, ${passed} of ${t.checks.length} pass${rev7 ? ` at ${rev7}` : ''}${t.isProofStale ? ', stale' : ''}` : undefined
    // Review rounds: the plan rounds, then the code rounds, each group left out when it has none.
    const roundGroups = ([['plan', t.planReviewRounds], ['code', t.rounds]] as const).filter(([, rs]) => rs.length > 0)
    const lastRound = roundGroups.at(-1)?.[1].at(-1)
    const roundsSummary = roundGroups.map(([g, rs]) => `${g} ${rs.map(roundText).join(' · ')}`).join('  ')
    const roundsName = `Review rounds, ${roundGroups.map(([g, rs]) => `${g} ${rs.map(roundWords).join(', ')}`).join('; ')}`

    // The Map card, above the Task card, when the task was started from a map whose files read (the map on show is
    // that map, not this session's own). Each line is its own keyed Box: the title cut by cells before the slug, the
    // phase stepper wrapping between phases, and `task k of n · <request>` with the next ready task and, before any
    // result, `task states unknown`, each item cut to the card and wrapping between items, as the footprint does.
    const shownMap = t.mapSlug !== '' && t.mapTask > 0 && m?.slug === t.mapSlug && !m.isSession ? m : null
    const mapCard = shownMap && (() => {
      const k = t.mapTask
      const all = shownMap.tasks ?? []
      const own = k <= all.length ? all.find(x => x.n === k) ?? null : null
      const ready = own ? readyTasks(shownMap, ms).find(x => x.n !== k) : undefined
      const head = `task ${k} of ${all.length} · `
      const items: TreePart[][] = own ? [
        [{ text: head }, { text: cutEnd(own.request, treeWidth - cellWidth(head)) }],
        ...(ready ? [[{ text: ' · ', dim: true }, { text: cutEnd(`next: ${ready.n} ${ready.request}`, treeWidth - 3) }]] : []),
        ...(statesOf(shownMap, ms) === null ? [[{ text: ' · ', dim: true }, { text: 'task states unknown', dim: true }]] : []),
      ] : [[{ text: `task ${k}` }]]
      return (
        <Box key="map-card" borderStyle="round" borderColor="subtle" flexDirection="column" paddingX={1}>
          {mapHead(shownMap)}
          <Box key="map-task-line" flexDirection="row" flexWrap="wrap">
            {items.map((parts, i) => <Box key={`map-task-line:${i}`}><Text>{partsOf(`map-task-line:${i}`, parts)}</Text></Box>)}
          </Box>
          {shownMap.tasks !== null ? mapTasks(t.slug, shownMap, isPrStage(t.status) || isHandoffOf(shownMap, ms), false) : null}
        </Box>
      )
    })()
    const header = (
      <Box key="header" borderStyle="round" borderColor="subtle" hover={{ borderColor: 'claude' }} flexDirection="column" paddingX={1}>
        <Box flexDirection="row" justifyContent="space-between" gap={1}>
          <Box flexShrink={1}><Text bold wrap="truncate-end">{title}</Text></Box>
          {ticket ? <Text dimColor>{ticket}</Text> : null}
        </Box>
        <Text wrap="truncate-end">
          <Text dimColor>{t.slug} · </Text>
          <Text color={whoseMove(t.status)} bold>{t.status || 'no status'}</Text>
          <Text dimColor> · {t.risk || 'no risk tier'}{spec?.isUi ? ' · UI change' : ''}</Text>
        </Text>
        {spec?.goal ? <Text dimColor wrap="truncate-end">{spec.goal}</Text> : null}
        {/* One Box per stage in a wrapping row, so a long label wraps between stages, never mid-word. */}
        <Box key="task-card:stepper" flexDirection="row" flexWrap="wrap">
          {rail.map((s, i) => {
            // From CONVERGED on, a requirement a current proof leaves unmet turns Review's tick into a `!`; a current
            // Review keeps its mark.
            const [glyph, color] = s.name === 'Review' && s.state === 'done' && unmet.length > 0 ? ['!', 'warning'] : GLYPH[s.state]
            const isCurrent = s.state === 'active' || s.state === 'next' || s.state === 'waiting' || s.state === 'stuck'
            const label = isCurrent && railLabel ? railLabel : s.name === 'Review' && t.round > 0 ? `${s.name} ${t.round}/${t.maxRounds}` : s.name
            return (
              <Box key={`task-card:stepper:${s.name}`}>
                <Text color={color} bold={s.state === 'active' || s.state === 'next' || s.state === 'stuck'} dimColor={s.state === 'todo' || s.state === 'skipped'}>
                  {i > 0 ? <Text dimColor> ─ </Text> : null}{glyph}{label}
                </Text>
              </Box>
            )
          })}
        </Box>
        {stageDetails(t, known) ? <Text dimColor wrap="truncate-end">{stageDetails(t, known)}</Text> : null}
        {fp ? <Box key="footprint" flexDirection="row" flexWrap="wrap">{fpItems('footprint')}</Box> : null}
        {known && known.number > 0 && known.url ? (
          <Box flexDirection="row" gap={1}>
            {/* The PR's number is the link; its state follows, as GitHub last reported it (none when unknown). */}
            <Link href={known.url} label={`PR #${known.number}`} />
            {prState(known) ? <Text color={known.state === 'MERGED' ? 'success' : known.state === 'CLOSED' ? 'error' : 'warning'}>{prState(known)}</Text> : null}
            {copy('copy-pr', known.url)}
          </Box>
        ) : null}
      </Box>
    )
    const now = (
      <Box key="now" borderStyle="round" borderColor={nowColor} flexDirection="column" paddingX={1}>
        <Text wrap="truncate-end">
          <Text bold>Now · </Text>
          {/* First, so the end-of-line cut never takes the words the amber border stands for. */}
          {isAsking ? <Text bold color={nowColor}>question open · </Text> : null}
          <Text bold color={nowColor}>{nowTitle(n, t.maxRounds)}</Text>
          {unmet.length > 0 ? <Text color="warning"> · {unmetWords(unmet).short}</Text> : null}
        </Text>
        {/* Before the first round, and in Plan throughout, the steps sit under the title, above the reviewer and
            voter rows. */}
        {(n.kind === 'plan' || n.kind === 'review') && (n.round === 0 || isPlanning) && stepsPart({ isPressable: n.round > 0 && t.files !== null })}
        {n.kind === 'spec' && <Text dimColor>{plural(n.requirements, 'requirement')} in rd.md · {plural(taskChecks, 'check')} in eval.md</Text>}
        {n.kind === 'spec' && n.reviewers.map(r => reviewerLine(r))}
        {(n.kind === 'plan' || n.kind === 'review') && n.round > 0 && (
          <Box flexDirection="column">
            <Text dimColor>{reviewerProgress(n)} replied</Text>
            {/* During round N's fix, a reviewer whose IMPORTANT finding is now awaiting re-review says so; once
                round N+1 starts, the rows are its own. */}
            {n.reviewers.map(r => reviewerLine(r, n.tree?.round === n.round ? n.rereviewBy[r.role] ?? 0 : 0))}
            {/* While round N+1 reviews, the tree shows round N, whose drops aren't this round's. */}
            {roundVoter(n)}
            {isPlanning ? null : stepsPart({ isPressable: t.files !== null, filesKey: n.kind === 'review' && filesRow ? filesKey : undefined })}
          </Box>
        )}
        {n.kind === 'build' && (
          <Box flexDirection="column">
            {(['builder', 'prover'] as const).map(role => {
              const agent = crew.findLast(a => a.role === role)
              const label = role === 'builder' ? 'Builder' : 'Prover'
              if (!agent) return line(role, 'waiting', label, role === 'builder' ? 'implements plan.md' : 'runs checks, not final-only')
              return line(role, agent.endedAt === null ? 'running' : 'done', label, `${agent.endedAt === null ? 'running' : 'took'} ${seconds(agent, clockNow)}`)
            })}
            {stepsPart({ isPressable: t.files !== null })}
          </Box>
        )}
        {n.kind === 'blind' && (
          <Box flexDirection="column">
            {blindRows(n.blind, false, treeWidth)}
            {stepsPart({ isPressable: t.files !== null, filesKey: t.status !== 'HALTED' && filesRow ? filesKey : undefined })}
          </Box>
        )}
        {n.kind === 'done' && !(known && known.number > 0) && (
          <Text dimColor>{t.prDrafted ? 'Every stage is done; pr.md is drafted.' : 'Every stage is done.'}</Text>
        )}
        {n.kind === 'done' && n.blind ? blindRow(n.blind) : null}
        {n.kind === 'done' && stepsPart({ isPressable: t.files !== null, filesKey })}
        {runLines ? (
          <Box key="now-run" flexDirection="column" marginTop={1}>
            {runLines.flatMap(row => wrap(row, treeWidth, treeWidth)).map((l, i) => (
              <Box key={`now-run:${i}`}>
                {view?.state === 'waiting' ? <Text color="warning" bold>{l}</Text> : <Text dimColor>{l}</Text>}
              </Box>
            ))}
          </Box>
        ) : (
          <Box flexDirection="row" gap={1} marginTop={1}>
            {nowCommand
              ? <Button key="next" variant="primary" label={nowLabel} onPress={() => void fillPrompt($, nowCommand)} />
              : <Text><Text dimColor>Next: </Text><Text>{next}</Text></Text>}
            {nowCommand ? <Text dimColor wrap="truncate-end">{nowNext}</Text> : null}
          </Box>
        )}
      </Box>
    )
    // The Run card: `Run · ` in bold with the run's state and start time, how it was started, dim, and what the state
    // says, in the color the band draws it in (bold while waiting). Each wrapped line is its own Box.
    const runCard = view ? (
      <Box key="run" borderStyle="round" borderColor={view.state === 'going' ? 'subtle' : runColor} flexDirection="column" paddingX={1}>
        {runRows.flatMap((row, n) => wrap(row, treeWidth, treeWidth).map((l, i) => (
          <Box key={`run:${n}-${i}`}>
            {n === 0 ? <Text>{i === 0 ? <Text bold>Run · </Text> : null}{i === 0 ? l.slice('Run · '.length) : l}</Text>
              : n === 1 ? <Text dimColor>{l}</Text>
                : <Text color={runColor} bold={view.state === 'waiting'}>{l}</Text>}
          </Box>
        )))}
      </Box>
    ) : null
    // During a run the Run card comes first, docked and above the prompt. Then: docked, the Map card sits above the
    // Task card; above the prompt, the Now card comes first and the Map card last. Without a Map card the order is
    // the Task card, then the Now card.
    const summary = summaryLines(t)
    const cards = mapCard ? (e.props.placement === 'inline' ? [now, summary, header, mapCard] : [mapCard, header, now, summary]) : [header, now, summary]

    return (
      <Box flexDirection="column" gap={1}>
        {runCard ? [runCard, ...cards] : cards}

        {reviewCard}

        <Box flexDirection="column" gap={1}>
          {requirements.length > 0 && fold('requirements', 'Requirements', requirementsSummary, requirementsNote,
            () => [
              isReported ? <Text key="reported" dimColor>From the round log, not a saved proof</Text> : null,
              ...requirements.map(r => {
                const [glyph, color] = isReported && r.state === 'open' ? REPORTED : REQUIREMENT_GLYPH[r.state]
                return (
                  <Text key={`req-${r.n}`} wrap="truncate-end">
                    <Text color={color}>{glyph} </Text>
                    <Text dimColor>{r.n}  </Text>
                    <Text>{r.title}</Text>
                    {r.verdict && r.verdict.verdict !== 'MET' ? <Text color="error">  {r.verdict.verdict}</Text> : null}
                    {r.verdict?.evidence ? <Text dimColor>  {r.verdict.evidence}</Text> : null}
                    {r.state === 'none' ? <Text color="warning">  no check in eval.md</Text> : null}
                  </Text>
                )
              }),
              ...(spec && spec.nonGoals.length > 0 ? [
                <Text key="non-head" dimColor bold>Not in scope</Text>,
                ...spec.nonGoals.slice(0, 4).map((g, i) => <Text key={`non-${i}`} dimColor wrap="truncate-end">- {g}</Text>),
                spec.nonGoals.length > 4 ? <Text key="non-more" dimColor>and {spec.nonGoals.length - 4} more in rd.md</Text> : null,
              ] : []),
            ], t.proof ? `Requirements, ${requirementsSummary[0]}` : undefined, requirementsLayout)}

          {fold('checks', 'Checks', checksLayout ? [checksLayout.summary, checksSummary[1]] : checksSummary, checksNote, () => [
            t.proof && !t.isProofStale ? <Text key="proof" dimColor>{t.proof.file}{t.proof.rev ? ` at ${t.proof.rev}` : ''}</Text> : null,
            t.proof && t.isProofStale ? (
              <Text key="stale" color="warning">
                {t.proof.file} ran at {t.proof.rev}, before HEAD ({t.head.slice(0, 7)}): these results may be out of date
              </Text>
            ) : null,
            !t.proof && t.expectedProof ? (
              <Text key="missing" color="warning">
                {t.expectedProof} is missing{t.expectedProof === 'proof-final.md' ? ', so /quorum:pr-draft will stop' : ''}
              </Text>
            ) : null,
            !t.proof && t.expectedProof && t.checksNote ? <Text key="note" dimColor>Round log: {t.checksNote}</Text> : null,
            ...t.checks.map(c => (
              <Box key={`check-${c.id}`} flexDirection="row" gap={1}>
                {c.result === 'PASS' ? badge(`b-${c.id}`, 'PASS', t.isProofStale ? 'inactive' : 'success')
                  : c.result === 'FAIL' ? badge(`b-${c.id}`, 'FAIL', 'error')
                    : c.result === 'SKIPPED' ? badge(`b-${c.id}`, 'SKIP', 'warning')
                      : <Text color={isReported ? 'subtle' : 'inactive'}>{isReported ? '  ✓   ' : '  ○   '}</Text>}
                <Text dimColor>{c.id.padEnd(4)}</Text>
                <Box flexShrink={1}><Text dimColor={c.result === null} wrap="truncate-end">{c.label}</Text></Box>
              </Box>
            )),
            stopNote ? <Text key="blocks" color="warning">{stopNote} in a row</Text> : null,
            t.pending > 0 ? <Text key="pending" color="warning">{plural(t.pending, 'finding')} pending for the builder</Text> : null,
          ], checksName, checksLayout ? { beside: checksLayout.note, under: '' } : undefined)}

          {roundGroups.length > 0 && fold('rounds', 'Review rounds',
            [roundsSummary, lastRound?.findings && lastRound.findings.important > 0 ? 'error' : 'text'],
            t.status === 'HALTED' ? 'HALTED: see the post-mortem' : '',
            () => roundGroups.flatMap(([g, rs]) => rs.map(r => (
              <Text key={`${g === 'plan' ? 'plan-' : ''}round-${r.n}`} wrap="truncate-end">
                <Text dimColor>{g} r{r.n}  </Text>
                {r.findings === null
                  ? <Text dimColor>{r.candidates === null ? 'reviewing…' : `${r.candidates} candidates, voting…`}</Text>
                  : marks(r.findings, 'clean')}
                {r.findings !== null && r.candidates !== null
                  ? <Text dimColor>  (voter kept {r.findings.important + r.findings.nit + r.findings.preExisting} of {r.candidates})</Text>
                  : null}
              </Text>
            ))),
            roundsName)}

          {reviewsFold}

          {tasksFold}

          {spend.agents > 0 && fold('spend', 'Spend',
            [`${plural(spend.agents, 'agent')} · ${tokenCount(spend.tokensIn)} in · ${tokenCount(spend.tokensOut)} out`, 'text'],
            mismatches.length > 0 ? 'model mismatch' : '',
            () => [
              <Text key="since" dimColor>Since the last command; {tokenCount(spend.tokensCached)} of the input was cached</Text>,
              <Text key="models" dimColor wrap="truncate-end">{spend.models.map(([m, k]) => `${m} ×${k}`).join(' · ')}</Text>,
              <Text key="chosen" dimColor wrap="truncate-end">
                Chosen: deciding {choiceLabel(t.reviewerModel)} · second opinion {choiceLabel(t.standardModel)} · worker {choiceLabel(t.workerModel)} · helpers {choiceLabel(t.helperModel)}
              </Text>,
              ...mismatches.map((m, i) => <Text key={`mismatch-${i}`} color="warning" wrap="truncate-end">⚠ {m}</Text>),
            ])}

        </Box>
      </Box>
    )
  })
}

