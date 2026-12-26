// The values the dashboard keeps in the session's own state, each with the functions that read and change it. A render
// hook that calls a `get` function is drawn again when that value changes. The validator accepts an atom only in the
// file that declares it, and follows `$` into another file only through a function declaration, so nothing outside this
// file names an atom, and each reader below is a `function`.

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'
import type {
  ClearedShown, FileComment, FilesShow, FilesView, Home, MapStates, MapView, OtherTask, PanelPage, PlanTab, PullRequest, QuorumAgent,
  ReadingPage, ReadMarks, Review, ReviewFacts, RunMarker, SkillRecord, Snapshot, TaskPage,
} from '../../../types'

// Change a tag when its value's fields change: it declines what an earlier version stored.
const task = atom({ plugin: 'quorum', key: 'task' } as const, null, { shape: 'task-23' })
const agents = atom({ plugin: 'quorum', key: 'agents' } as const, [], { shape: 'agents-5' })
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
// on show while the task on show has a plan to show, else null, and `isUp`, whether the pane was last seen placed:
// a placed open or a refresh's placed listing sets it; a refused or unplaced open, any `ui.close` of the pane, or a
// refresh that doesn't list it placed clears it; and `notes`, the task's plan-notes.md while it is PLANNING, else [].
// Its own tag, so the task atom's stays.
const planTab = atom({ plugin: 'quorum', key: 'plantab' } as const, null, { shape: 'plantab-5' })
// The Files tab's show filter the person pressed (FilesShow): it holds for the task and rail stage it was pressed in,
// so it outlives a reload and lapses at a stage change; null before any press. A session start leaves it.
const filesShow = atom({ plugin: 'quorum', key: 'filesshow' } as const, null, { shape: 'filesshow-1' })
// The Agents panel's page, which holds from task to task; '' for its first.
const agentsPage = atom({ plugin: 'quorum', key: 'agentspage' } as const, '', { shape: 'agentspage-1' })
// The Files panel's page: how the files are listed, which holds from task to task, and the file whose own page is open.
const filesView = atom({ plugin: 'quorum', key: 'filesview' } as const, { by: 'order', file: '' }, { shape: 'filesview-1' })
// The files the person marked as read. A session start leaves it.
const filesRead = atom({ plugin: 'quorum', key: 'filesread' } as const, {}, { shape: 'filesread-1' })
// The person's comments on the files of the task on show, as comments.tsv holds them.
const comments = atom({ plugin: 'quorum', key: 'comments' } as const, { slug: '', list: [] }, { shape: 'comments-1' })
// The Files tab's one open diff, by `<slug>\t<path>`, or '' for none: opening another closes it. A diff's text never
// enters it: that stays in `diffRun`'s module memory. A session start leaves it, so an open diff with no result since
// then reads `press to load the diff`.
const diffOpen = atom({ plugin: 'quorum', key: 'diffopen' } as const, '', { shape: 'diffopen-1' })
// The set's tabs the person closed by hand, by pane id: a close of the pane that reached its `ui.close` hook (the
// person's or another plugin's, not the dashboard's own, which `next.origin` names). An unasked open skips them, and
// opens nothing while Quorum is among them; /quorum-dashboard and the rail's Open Quorum forget the ones they reopen
// (every one when Quorum wasn't up), and a session start forgets them all.
const handClosed = atom({ plugin: 'quorum', key: 'handclosed' } as const, [], { shape: 'handclosed-1' })
// The command skill this session last started (SkillRecord), written by the prompt.submit and skill.prompt hooks;
// null before any.
const skill = atom({ plugin: 'quorum', key: 'skill' } as const, null, { shape: 'skill-1' })
// The divider on show after a clear that carried a task over: the session it is for, the record it draws, and whether
// the engine placed its row. A session start leaves it, so a reload of the plugin's code still draws it; the render
// hooks draw it only while `session` is this session's id.
const cleared = atom({ plugin: 'quorum', key: 'cleared' } as const, null, { shape: 'cleared-1' })
// The Quorum panel's pages: what the task's own page shows beyond its snapshot, the home page (read when it can show),
// and the page the person went to, which a session start sets back to the task's.
const taskPage = atom({ plugin: 'quorum', key: 'taskpage' } as const, null, { shape: 'taskpage-2' })
const home = atom({ plugin: 'quorum', key: 'home' } as const, null, { shape: 'home-2' })
// The page of the Plan panel the person pressed, for one task while its plan is agreed or built (pageKey).
const planPage = atom({ plugin: 'quorum', key: 'planpage' } as const, null, { shape: 'planpage-1' })
// What the Review panel shows beyond the task's snapshot, while its review is on show, and the page the person pressed.
const reviewFacts = atom({ plugin: 'quorum', key: 'reviewfacts' } as const, null, { shape: 'reviewfacts-1' })
const reviewPage = atom({ plugin: 'quorum', key: 'reviewpage' } as const, null, { shape: 'reviewpage-1' })
const panelPage = atom({ plugin: 'quorum', key: 'panelpage' } as const, 'task', { shape: 'panelpage-1' })
// The map, review or research page on show, as last read; null before any was opened.
const readingPage = atom({ plugin: 'quorum', key: 'readingpage' } as const, null, { shape: 'readingpage-1' })
// When the person last sent a prompt, for "Since you left".
const lastPrompt = atom({ plugin: 'quorum', key: 'lastprompt' } as const, 0, { shape: 'lastprompt-1' })
// Bumped every second while a Quorum agent runs, so the pane's running times count up.
const clock = atom({ plugin: 'quorum', key: 'now' } as const, 0)

// Reading and changing each atom.
export function getTask($: EngineInterface) {
  return read($, task)
}

export function updateTask($: EngineInterface, next: (was: Snapshot | null) => Snapshot | null) {
  return update($, task, next)
}

export function getAgents($: EngineInterface) {
  return read($, agents)
}

export function updateAgents($: EngineInterface, next: (was: QuorumAgent[]) => QuorumAgent[]) {
  return update($, agents, next)
}

export function getPr($: EngineInterface) {
  return read($, pr)
}

export function updatePr($: EngineInterface, next: (was: PullRequest | null) => PullRequest | null) {
  return update($, pr, next)
}

export function getReviews($: EngineInterface) {
  return read($, reviews)
}

export function updateReviews($: EngineInterface, next: (was: Review[]) => Review[]) {
  return update($, reviews, next)
}

export function getOtherTasks($: EngineInterface) {
  return read($, otherTasks)
}

export function updateOtherTasks($: EngineInterface, next: (was: OtherTask[]) => OtherTask[]) {
  return update($, otherTasks, next)
}

export function getSessionTasks($: EngineInterface) {
  return read($, sessionTasks)
}

export function updateSessionTasks($: EngineInterface, next: (was: string[]) => string[]) {
  return update($, sessionTasks, next)
}

export function getSections($: EngineInterface) {
  return read($, sections)
}

export function updateSections($: EngineInterface, next: (was: Record<string, boolean>) => Record<string, boolean>) {
  return update($, sections, next)
}

export function getMap($: EngineInterface) {
  return read($, map)
}

export function updateMap($: EngineInterface, next: (was: MapView | null) => MapView | null) {
  return update($, map, next)
}

export function getMapStates($: EngineInterface) {
  return read($, mapStates)
}

export function updateMapStates($: EngineInterface, next: (was: MapStates | null) => MapStates | null) {
  return update($, mapStates, next)
}

export function getRun($: EngineInterface) {
  return read($, run)
}

export function updateRun($: EngineInterface, next: (was: RunMarker | null) => RunMarker | null) {
  return update($, run, next)
}

export function getPlanTab($: EngineInterface) {
  return read($, planTab)
}

export function updatePlanTab($: EngineInterface, next: (was: PlanTab | null) => PlanTab | null) {
  return update($, planTab, next)
}

export function getFilesShow($: EngineInterface) {
  return read($, filesShow)
}

export function updateFilesShow($: EngineInterface, next: (was: FilesShow | null) => FilesShow | null) {
  return update($, filesShow, next)
}

export function getDiffOpen($: EngineInterface) {
  return read($, diffOpen)
}

export function updateDiffOpen($: EngineInterface, next: (was: string) => string) {
  return update($, diffOpen, next)
}

export function getHandClosed($: EngineInterface) {
  return read($, handClosed)
}

export function updateHandClosed($: EngineInterface, next: (was: string[]) => string[]) {
  return update($, handClosed, next)
}

export function getSkill($: EngineInterface) {
  return read($, skill)
}

export function updateSkill($: EngineInterface, next: (was: SkillRecord | null) => SkillRecord | null) {
  return update($, skill, next)
}

export function getCleared($: EngineInterface) {
  return read($, cleared)
}

export function updateCleared($: EngineInterface, next: (was: ClearedShown | null) => ClearedShown | null) {
  return update($, cleared, next)
}

export function getClock($: EngineInterface) {
  return read($, clock)
}

export function updateClock($: EngineInterface, next: (was: number) => number) {
  return update($, clock, next)
}

export function getTaskPage($: EngineInterface) {
  return read($, taskPage)
}

export function updateTaskPage($: EngineInterface, next: (was: TaskPage | null) => TaskPage | null) {
  return update($, taskPage, next)
}

export function getHome($: EngineInterface) {
  return read($, home)
}

export function updateHome($: EngineInterface, next: (was: Home | null) => Home | null) {
  return update($, home, next)
}

export function getReviewFacts($: EngineInterface) {
  return read($, reviewFacts)
}

export function updateReviewFacts($: EngineInterface, next: (was: ReviewFacts | null) => ReviewFacts | null) {
  return update($, reviewFacts, next)
}

export function getReviewPage($: EngineInterface) {
  return read($, reviewPage)
}

export function updateReviewPage($: EngineInterface, next: (was: { key: string; page: string } | null) => { key: string; page: string } | null) {
  return update($, reviewPage, next)
}

export function getPlanPage($: EngineInterface) {
  return read($, planPage)
}

export function updatePlanPage($: EngineInterface, next: (was: { key: string; page: string } | null) => { key: string; page: string } | null) {
  return update($, planPage, next)
}

export function getPanelPage($: EngineInterface) {
  return read($, panelPage)
}

export function updatePanelPage($: EngineInterface, next: (was: PanelPage) => PanelPage) {
  return update($, panelPage, next)
}

export function getLastPrompt($: EngineInterface) {
  return read($, lastPrompt)
}

export function updateLastPrompt($: EngineInterface, next: (was: number) => number) {
  return update($, lastPrompt, next)
}

export function getFilesView($: EngineInterface) {
  return read($, filesView)
}

export function updateFilesView($: EngineInterface, next: (was: FilesView) => FilesView) {
  return update($, filesView, next)
}

export function getFilesRead($: EngineInterface) {
  return read($, filesRead)
}

export function updateFilesRead($: EngineInterface, next: (was: ReadMarks) => ReadMarks) {
  return update($, filesRead, next)
}

export function getAgentsPage($: EngineInterface) {
  return read($, agentsPage)
}

export function updateAgentsPage($: EngineInterface, next: (was: string) => string) {
  return update($, agentsPage, next)
}

export function getComments($: EngineInterface) {
  return read($, comments)
}

export function updateComments($: EngineInterface, next: (was: { slug: string; list: FileComment[] }) => { slug: string; list: FileComment[] }) {
  return update($, comments, next)
}

export function getReadingPage($: EngineInterface) {
  return read($, readingPage)
}

export function updateReadingPage($: EngineInterface, next: (was: ReadingPage | null) => ReadingPage | null) {
  return update($, readingPage, next)
}
