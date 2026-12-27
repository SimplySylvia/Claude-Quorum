// The dashboard's type contract: the values hooks/dashboard/state/atoms.ts keeps in $.state.

export type Frontmatter = Record<string, string | string[]>

export type Findings = { important: number; nit: number; preExisting: number }

// `next`: the current stage, not begun, that the Next command starts (`◎`).
export type Stage = { name: string; state: 'done' | 'active' | 'next' | 'waiting' | 'stuck' | 'todo' | 'skipped' }

// What a task's folder says of where its stage rail stands (hooks/dashboard/model/task.ts railMarks), all read under
// .tasks/<slug>/: plan.md, state.md's counters and lists, proof-build.md's rows, simplify.md, .blind-mode-active,
// review/pending-*.md, pr.md, and whether proof-final.md fails at HEAD.
export type RailMarks = {
  hasPlan: boolean
  planSteps: number
  planRounds: number
  round: number
  built: number[]
  buildProof: 'none' | 'pass' | 'fail' | 'open'
  hasSimplify: boolean
  hasBlindMarker: boolean
  isEarlyBlind: boolean
  hasBaseSha: boolean
  hasPendingReview: boolean
  isPrDone: boolean
  isFinalFailing: boolean
}

export type Round = { n: number; findings: Findings | null; candidates: number | null }

// One finding the voter kept: its tag, `file:line` (or '' when its line has no location), Pattern Category (or the
// rest of its line), confidence, and the kind its `Security: <kind>` line gives (null without one).
// `id`: a plan-mode finding's `ID:` line, only when it has one; only the Plan pane's atom carries it.
export type KeptFinding = { tag: 'IMPORTANT' | 'NIT' | 'PRE-EXISTING'; loc: string; title: string; confidence: number | null; security: string | null; id?: string }

// One review round's (or a standalone review's run's) kept findings, the raw `path:line` of each IMPORTANT finding
// its disputes.md dropped, and the end of the range it reviewed (runs only; null when unknown).
export type RoundKept = { n: number; kept: KeptFinding[]; drops: string[]; end: string | null }

// A finding in the findings tree, tracked across rounds: `path` is repo-relative, or '' with no location. `open`:
// the round on show keeps it (`round` is that round); `fixed`: an earlier round kept it as IMPORTANT (`round`, the
// last that did) and the round on show doesn't (`fixedBy`, the first round after it was last kept); `dropped`: the
// voter dropped it on dispute in `round`. `security`: its security kind, from the latest round that kept it, or null.
export type TreeFinding = {
  path: string
  line: number | null
  tag: KeptFinding['tag']
  title: string
  confidence: number | null
  security: string | null
  state: 'open' | 'fixed' | 'dropped'
  round: number
  fixedBy: number | null
}

// What the findings tree shows: the round (or run) on show, how many findings it kept, how many of those its own
// disputes.md dropped, and every finding to draw.
export type FindingsView = { unit: 'round' | 'run'; round: number; kept: number; dropped: number; findings: TreeFinding[] }

// The Files tab's show filter: which file rows the tree keeps. `all`, every one; `findings`, a file with a finding
// that isn't dropped; `changed`, one whose list row has line counts; `unplanned`, one no plan step names; `not-yet`,
// a planned file not changed yet.
export type ShowFilter = 'all' | 'findings' | 'changed' | 'unplanned' | 'not-yet'

// The Files tab's chosen show filter: the task's slug and the rail's current stage when it was pressed. It holds only
// while both still match; past them the stage's default applies.
export type FilesShow = { slug: string; stage: string; filter: ShowFilter }

// One row of .tasks/<slug>/files.tsv (bin/quorum-files record): the git letter, lines added and removed (`bin` for
// a binary file, null while the file is only planned), the repo-relative path and, for a rename, the old one (''
// otherwise), the plan steps whose line names it (ascending), and whether it changed since the last round sha
// (null when there's none).
export type ChangedFile = {
  letter: 'M' | 'A' | 'D' | 'R'
  added: number | 'bin' | null
  removed: number | 'bin' | null
  path: string
  oldPath: string
  steps: number[]
  fix: boolean | null
}

// files.tsv's header and rows: HEAD when recorded, the base the change is diffed against, the round sha `fix` is
// against ('' for `-`), and when it was recorded, in unix seconds.
export type FileList = { head: string; base: string; since: string; recorded: number; files: ChangedFile[] }

// How the Files panel lists the files, and the file whose own page is open, as `<slug>\t<path>` ('' for the list).
export type FilesView = { by: 'order' | 'step' | 'folder'; file: string }

// What a file was when the person marked it as read, by `<slug>\t<path>`; `isChanged` once it is no longer that.
export type ReadMark = { mtime: number; hash: string; isChanged: boolean }
export type ReadMarks = Record<string, ReadMark>

// The pane's foldable sections. Each opens by itself while it holds a problem; a click overrides that.
export type Section = 'tasks' | 'requirements' | 'checks' | 'rounds' | 'reviews' | 'spend'

// One reviewer of the current round: `findings` is null until its reply is saved.
export type Reviewer = { role: string; findings: Findings | null }

// A requirement's verdict in the final proof, and the evidence for it.
export type Verdict = { n: string; verdict: 'MET' | 'PARTIAL' | 'MISSING' | 'CONTRADICTS'; evidence: string }

// The prover's latest report (proof-final.md, else proof-build.md); only a final proof has verdicts.
export type Proof = { file: string; rev: string; result: string; rows: { id: string; check: string; result: string; note?: string }[]; verdicts: Verdict[] }

// One eval.md row (or the fast checks) and its result in the latest proof; null when not run yet. `note`: what the prover
// wrote after the result, as `environment` in `FAIL (environment)`; left out when it wrote nothing.
export type Check = { id: string; label: string; result: 'PASS' | 'FAIL' | 'SKIPPED' | null; note?: string }

// The current blind-test run's reports; a count is null when that report wasn't written.
export type Blind = {
  run: number
  result: string
  blockers: number
  friction: number
  a11y: number | null
  security: number | null
  caused: number | null
  // the triage's CAUSED-LOW items, which never block; null with no triage report
  low: number | null
}

// One numbered requirement of rd.md, by its short name.
export type Requirement = { n: string; title: string }

// What rd.md says the task is.
export type Spec = { title: string; goal: string; isUi: boolean; requirements: Requirement[]; nonGoals: string[] }

// What the "Now" section shows for the current stage.
export type Now =
  | { kind: 'spec'; requirements: number; reviewers: Reviewer[] }
  // `tree`: the findings tree, for the latest round with a survivors.md (null before any). `rereviewBy`: by reviewer
  // role, how many of its reply's IMPORTANT findings are now awaiting re-review (code review only).
  | { kind: 'plan' | 'review'; round: number; of: number; reviewers: Reviewer[]; voter: Reviewer; survivors: Findings | null; tree: FindingsView | null; rereviewBy: Record<string, number> }
  | { kind: 'build' }
  | { kind: 'blind'; blind: Blind }
  // `blind`: at the PR handoff, the task's last blind run; null for a LOW task, or one with no blind run.
  | { kind: 'done'; blind: Blind | null }

// One of plan.md's steps, as `quorum-plan show N` reads it: its number, title, requirement numbers, and the 1-based
// plan.md lines it spans, from its numbered line to its last indented line.
export type PlanStep = { n: number; title: string; requirements: number[]; from: number; to: number }

// Why the Stop hook escalated a task (state.md's escalated_cause): its checks failed, timed out, or were ended by the
// system; '' for none, or a task escalated before the hook recorded a cause.
export type EscalatedCause = '' | 'failed' | 'timeout' | 'killed'

export type Snapshot = {
  slug: string
  branch: string
  // pr.md holds text that isn't blank: /quorum:pr-draft has run.
  prDrafted: boolean
  // state.md's `pr`: the PR's URL once recorded, else ''.
  prUrl: string
  risk: string
  // state.md's `fast`: a LOW task on the fast path (/quorum:run --fast), with no plan round.
  isFast: boolean
  // state.md's `bug`: a bug fix (--bug), which starts from a reproduction and must prove it fixed.
  isBug: boolean
  // plan.md's step count, and how many state.md's built_steps lists: a plan of 4 or more is built a step at a time.
  planSteps: number
  builtSteps: number
  // plan.md's steps ([] when it has none), and the paths a finding's location may start with: the session root, the
  // main working tree, and the task's worktree.
  steps: PlanStep[]
  roots: string[]
  // The steps built_steps lists, and whether proof-build.md exists (an unsliced build's steps are built once it does).
  builtList: number[]
  hasBuildProof: boolean
  status: string
  stage: number
  round: number
  maxRounds: number
  planRounds: number
  planApproved: string
  signoff: string
  blindRuns: number
  stopBlocks: number
  // The Stop hook's timeouts in a row, counted apart from its blocks, and why it escalated the task.
  stopTimeouts: number
  escalatedCause: EscalatedCause
  pending: number
  rounds: Round[]
  // The plan review rounds with a folder on disk (plan-review/round-<N>/).
  planReviewRounds: Round[]
  next: string
  now: Now
  spec: Spec | null
  checks: Check[]
  proof: Proof | null
  // state.md's model choices (skills/pipeline-laws/models.md): a model, `inherit`, or '' before the spec asks.
  reviewerModel: string
  standardModel: string
  workerModel: string
  helperModel: string
  // HEAD's commit, '' when it can't be read, and whether the proof ran at an older one.
  head: string
  isProofStale: boolean
  // The proof the skills should have saved by now ('' while none is due), and the round log's line about the checks.
  expectedProof: string
  checksNote: string
  // files.tsv, the task's recorded change (null when it's missing or malformed); the code review's findings tree;
  // and the paths whose kept IMPORTANT finding the list shows changed since that round voted (awaiting re-review).
  files: FileList | null
  codeView: FindingsView | null
  rereview: string[]
  // state.md's `map` ('' when missing or not a valid map slug) and `map_task` (0 when missing): the task was started
  // from that map as its task `mapTask`. It has a map only when both are set.
  mapSlug: string
  mapTask: number
  // What the task folder says of where the stage rail stands (task.ts railMarks); prDrafted is its isPrDone.
  marks: RailMarks
}

// A standalone review (/quorum:review), from .tasks/review-<id>/: its latest run's reviewers and voter, as for a
// task's review round, and the findings tree over its runs. The one this session is running gets the live card; the rest are history.
export type Review = {
  id: string
  status: string
  risk: string
  // Whether this session runs it (state.md's `session` is this session's id), and when its state.md last changed.
  isOurs: boolean
  changedAt: number
  // The range it reviews, in short SHAs.
  range: string
  run: number
  reviewers: Reviewer[]
  voter: Reviewer
  survivors: Findings | null
  tree: FindingsView | null
}

// Another unfinished task in this repo, for the pane's list: its status and tier, and the git worktree its code is
// in ('' when it builds in the main working tree, or hasn't been built yet).
export type OtherTask = { slug: string; status: string; risk: string; worktree: string; changedAt: number }

// The task branch's pull request on GitHub, as `gh pr list` last reported it. NONE: no PR yet; UNKNOWN: gh is
// missing, signed out, or failed.
export type PullRequest = {
  slug: string
  number: number
  state: 'OPEN' | 'MERGED' | 'CLOSED' | 'NONE' | 'UNKNOWN'
  isDraft: boolean
  url: string
  checkedAt: number
}

// How an agent ended: it answered, an API error or a refusal ended it (`failed`), someone stopped it (`stopped`), or the
// engine no longer lists it and its end was never seen (`unseen`).
export type AgentEnd = 'answered' | 'failed' | 'stopped' | 'unseen'

export type QuorumAgent = {
  id: string
  type: string
  role: string
  description: string
  // The model it runs on, as the engine resolved it.
  model: string
  startedAt: number
  endedAt: number | null
  // How it ended (AgentEnd); null while it runs.
  end: AgentEnd | null
  // Tokens its requests used so far: input (cache reads and writes included), the part the cache served, output.
  tokensIn: number
  tokensCached: number
  tokensOut: number
  // The research lens its prompt's `Lens:` gives, masked; '' for none.
  lens: string
  // The path its prompt's `Report file:` line names, when save-report.sh's path rule keeps it; '' for none.
  reportPath: string
  // Its report's first line, masked and cut, read once it has ended; null until a read finds the file.
  outcome: string | null
  // Its last LOG_CALLS calls, oldest first, and how many it made in all.
  calls: AgentCall[]
  callCount: number
  // When the step that asked for its current call ended; null while no call runs.
  callSince: number | null
  // When its last step started or ended (its spawn before any step).
  stepAt: number
  // Its latest step's text that wasn't empty, masked and cut; '' before any.
  answer: string
  // A reviewer's reads: the paths it tried to read, masked, at most READS_MAX, and whether a `git diff` range read
  // every changed file. Other types keep [] and false.
  reads: string[]
  readsAll: boolean
}

// One tool call a recorded agent asked for: the tool's name, and its name and first argument, masked and cut.
export type AgentCall = { tool: string; words: string }

// What the agents since the last /quorum:* command used, and how many ran on each model.
export type Spend = { agents: number; tokensIn: number; tokensCached: number; tokensOut: number; models: [string, number][] }

// A `- ` line of map.md's Decisions so far or Out of scope. A line `- [title](tickets/NN-x.md): gist` fills `ticket`
// (NN), `title` and `gist`; any other line keeps only `text`, and `ticket` is ''.
export type MapLine = { text: string; ticket: string; title: string; gist: string }

// One tickets/NN-<name>.md, as bin/quorum-map reads it: `n` is NN, `blockedBy` the blockers' NNs in `Blocked by:`
// order, `question` the text under `## Question`, and `gist` the decision's gist from map.md (an out-of-scope
// ticket's reason), '' when map.md lists none.
export type MapTicket = { n: string; title: string; type: string; blockedBy: string[]; status: string; answeredBy: string; question: string; gist: string }

// One numbered line of tasks.md: its request, `tier:`, and `blocked by:` task numbers.
export type MapTask = { n: number; request: string; tier: string; blockedBy: number[] }

// A task started from the map (its state.md's `map` names it, `map_task` is `n`): what its row and tree show.
export type MapTaskRun = {
  n: number
  slug: string
  status: string
  risk: string
  stage: number
  isFast: boolean
  pr: number | null
  files: FileList | null
  rounds: Round[]
  codeView: FindingsView | null
  // The files of codeView's kept IMPORTANT findings that are awaiting re-review, as a Snapshot's `rereview`.
  rereview: string[]
  hasPlan: boolean
  // Its rail's markers from its own folder (railMarks with no HEAD, so isFinalFailing is always false here).
  marks: RailMarks
}

// The latest tasks-review/round-N/ of the map's task breakdown; `exists` is false before any round.
export type MapReview = { round: number; exists: boolean; reviewers: Reviewer[]; voter: Reviewer; survivors: Findings | null }

// A map, from .tasks/map-<slug>/: map.md's title, Destination, Decisions so far and Out of scope lines, its tickets
// in file order, tasks.md's tasks (null when tasks.md is missing), the breakdown's review, the tasks started from it,
// and whether it's on show because this session's map-session marker names it.
export type MapView = {
  slug: string
  title: string
  destination: string
  decisions: MapLine[]
  outOfScope: MapLine[]
  tickets: MapTicket[]
  tasks: MapTask[] | null
  review: MapReview | null
  runs: MapTaskRun[]
  isSession: boolean
}

// ---- plan-md.js's values (hooks/dashboard/model/plan-md.d.ts re-exports them)

// A path on a step's line, and whether ` (delete)` follows it.
export type PlanFile = { path: string; deleted: boolean }

// An At a glance `- **Decide:**` line: its question, and its `(recommended: …)` answer, '' without one.
export type Decide = { question: string; recommended: string }

// A `## Tests` table row and a `## Requirement coverage` table row, as trimmed cells.
export type TestRow = { requirement: string; test: string; asserts: string; whyFails: string }
export type CoverageRow = { requirement: string; steps: string; checks: string }

// A risk bullet, whole, and the steps its trailing `(step N)` or `(steps N, M)` names.
export type Risk = { text: string; steps: number[] }

// A Changes bullet, whole: the steps of its leading `Step N:` or `Steps N, M:` (empty for a section line such as
// `- Tests:`), and the finding IDs and `user` of its trailing `(answers …)`.
export type ChangeLine = { text: string; steps: number[]; ids: string[]; user: boolean }
export type ChangesRound = { round: number; lines: ChangeLine[] }

// A Flow node, from its first appearance (`name (kind, new|existing[, step N])`; kind '', new null and step null
// without them), and an edge between two node names.
export type FlowNode = { name: string; kind: string; new: boolean | null; step: number | null }
export type FlowEdge = { from: string; to: string; label: string }

// A Contract item, `- **<label> (<side>):** <text>`; side '' without one.
export type ContractItem = { label: string; side: string; text: string }

// A step: parsePlanSteps' number, title, requirements and span, and the fields read from those lines. A missing
// field is '' or [], and a missing Sketch or Diff null. A fence's code has its opening line's indentation removed.
export type ParsedStep = PlanStep & {
  files: PlanFile[]
  mechanical: boolean
  why: string
  dependsOn: number[]
  reuses: string
  convention: string
  tradeOff: string
  commit: string
  kind: string[]
  sketch: { lang: string; code: string[] } | null
  diff: { path: string; lang: string; code: string[] } | null
}

export type ParsedPlan = {
  title: string
  slug: string
  risk: string
  approach: string
  decide: Decide[]
  steps: ParsedStep[]
  tests: TestRow[]
  coverage: CoverageRow[]
  docs: string[]
  accessibility: string[]
  lessons: string[]
  checksChanges: string[]
  security: string[]
  deviations: string[]
  risks: Risk[]
  changes: ChangesRound[]
  flow: { nodes: FlowNode[]; edges: FlowEdge[] }
  contract: { endpoint: { method: string; path: string }; items: ContractItem[] }
}

// .tasks/<slug>/ticket.md (bin/quorum-ticket save): the header fields, null for `none` or empty, the URL only as an
// https link of at most 2,048 characters; the `> `-quoted Summary lines joined with \n; and the AC<n> criteria.
export type TicketMd = {
  tracker: string | null
  id: string | null
  url: string | null
  title: string | null
  status: string | null
  priority: string | null
  snapshot: string | null
  summary: string
  criteria: { id: string; text: string }[]
}

// A `## Ticket criteria` line of rd.md (bin/quorum-validate's grammar): mapped to requirements, or left out with why.
export type TicketCriterion = { id: string; reqs: string[] } | { id: string; leftOut: string }

// A kept finding of the current plan review round, for the Plan pane: its repo-relative path and line (null without
// one), tag, title and `ID:` (only when it has one).
export type PlanFinding = { path: string; line: number | null; tag: KeptFinding['tag']; title: string; id?: string }

// The Plan pane's view of a PLANNING or BUILDING task (hooks/dashboard/model/plan-md.js's planViewOf): plan.md parsed, rd.md's
// requirements (control bytes stripped from their titles), ticket.md (null without one), rd.md's Ticket criteria
// (null without the section), files.tsv's rows (null without the file), the current round's kept findings, the
// finding IDs of each plan review round with a survivors.md, and plan.html's absolute path while the file exists (null
// without it, and in the page itself).
export type PlanView = {
  slug: string
  plan: ParsedPlan
  requirements: Requirement[]
  ticket: TicketMd | null
  criteria: TicketCriterion[] | null
  files: ChangedFile[] | null
  findings: PlanFinding[]
  rounds: { n: number; ids: string[] }[]
  html: string | null
}

// One note in .tasks/<slug>/plan-notes.md: its key (`step:<n>` or `whole`), the step number (null for the whole plan),
// the step's title from its heading ('' for the whole plan), and its text without the two-space indent.
export type PlanNote = { key: string; step: number | null; title: string; text: string }

// The Plan pane's atom: the task it was opened for ('' for none recorded), the view, and `isUp`, whether the pane was
// last seen placed. A placed open or a refresh's placed listing sets it. A refused or unplaced open, any `ui.close` of
// the pane, or a refresh that doesn't list it placed clears it. `notes`: the task's plan-notes.md as parsePlanNotes
// reads it while the task is PLANNING (from a refresh, or from what a note's save wrote), else [].
export type PlanTab = { openedFor: string; view: PlanView | null; isUp: boolean; notes: PlanNote[] }

// A requirement and the plan steps whose `requirements:` name it (a lettered `4b` counts as 4).
export type PlanCoverage = { n: string; title: string; steps: number[] }

// One row of the Plan pane's Criteria table. A ticket criterion is `✓` (mapped: its requirements, the steps naming
// them and the steps those wait on) or `−` (left out, with why), with its ticket text; a requirement row has `id` ''
// and its title as `text`, marked `!` when no step names it.
export type CriteriaRow = { mark: '✓' | '−' | '!' | ''; id: string; reqs: string[]; steps: number[]; waitsOn: number[]; leftOut: string; text: string }

// A risk of the Plan pane's Top risks: its text without the trailing `(step N)`/`(steps N, M)`, and those steps.
export type RiskRow = { text: string; steps: number[] }

// A History row: a `Changes in round <n>` title, one of its bullets, or a review round's `Round <n> findings: …`.
export type HistoryRow = { kind: 'changes' | 'bullet' | 'findings'; text: string }

// ---- The plan page's visuals (plan-md.js's fileCounts, panelKinds, waveSummary, matrixRows and flowGraph)

// The planned paths' counts: files and steps, then new, edited (renames too) and deleted by files.tsv's letter, whether
// files.tsv was read, and the counts line (`<n> files · no change record` without it).
export type FileCounts = { files: number; added: number; edited: number; deleted: number; steps: number; recorded: boolean; line: string }

// Each planned path with its kinds (`other` for none), and each kind present with its file count, in chip order.
export type PanelKinds = { files: { path: string; kinds: string[] }[]; kinds: { kind: string; files: number }[] }

// The build waves (planWaves), the summary line, each step's wave (from 1) and the other steps in it, and one edge per
// `Depends on:` number naming an earlier step.
export type WaveSummary = { waves: number[][]; line: string; steps: { n: number; wave: number; others: number[] }[]; edges: { from: number; to: number }[] }

// A criteria matrix cell, a requirement's row of them, and a band of rows: a mapped criterion (`under` names the
// requirements an earlier band already showed), the left-out criteria with their reasons (only that band has
// `leftOut` entries), the requirements under no criterion, or every requirement when there are no criteria.
export type MatrixCell = { step: number; builds: boolean; enables: boolean; test: boolean }
export type MatrixRow = { n: number; title: string; cells: MatrixCell[] }
export type MatrixBand = {
  kind: 'criterion' | 'leftOut' | 'unmapped' | 'all'
  id: string
  text: string
  reqs: number[]
  under: { n: number; id: string }[]
  rows: MatrixRow[]
  leftOut: { id: string; text: string; reason: string }[]
}
export type MatrixRows = { steps: { n: number; title: string; kinds: string[] }[]; bands: MatrixBand[] }

// The flow chart's graph: its lanes ('' last, for kindless nodes), each node with its lane index, column and row in
// its cell, the drawn edges in Flow order with `back` on a cycle's back edge, and the implied edges left out.
export type FlowGraphNode = FlowNode & { lane: number; column: number; row: number }
export type FlowGraph = { lanes: string[]; nodes: FlowGraphNode[]; edges: (FlowEdge & { back: boolean })[]; dropped: FlowEdge[] }

// ---- The plan page's derived values (plan-md.js's checksRows, pageHeader, testRows and the rest)

// A Checks changes bullet: its first backticked span as written (`coded`), else the bullet as plain text, and the
// first step whose Files hold that path (null for none).
export type ChecksRow = { path: string; coded: boolean; step: number | null }

// The page header: the eyebrow line, the risk tier as written, the Scope, Review, coverage (null without ticket
// criteria), open-question and Checks changes counts.
export type PageHeader = {
  eyebrow: string
  risk: string
  steps: number
  files: number
  added: number
  deleted: number
  important: number
  nits: number
  criteria: { mapped: number; leftOut: number; total: number } | null
  questions: number
  checks: number
}

// A `## Tests` row as the page reads it: the test file ('' without a backticked one) and name, the requirement
// numbers, the cells, and the steps it belongs to.
export type PageTest = { file: string; name: string; reqs: number[]; asserts: string; whyFails: string; steps: number[] }

// A requirement a step meets: its number and title, and the ticket criteria mapping it ([] for the plan's own).
export type StepMeet = { n: number; title: string; from: string[] }

// A requirement's Verified by cell: its tests, and the Requirement coverage checks cell when it has none ('' else).
export type VerifiedBy = { n: number; tests: { name: string; steps: number[] }[]; checks: string }

// A step's matrix totals: the requirements it builds and the tests it adds.
export type MatrixTotal = { step: number; builds: number; tests: number }

// A Plan history round: its Changes bullets with each answered ID's tag (null when the round before doesn't hold
// it), its review state, and the kept findings of a reviewed round.
export type HistoryRound = {
  n: number
  changes: { text: string; answers: { id: string; tag: KeptFinding['tag'] | null }[] }[]
  review: 'found' | 'open' | 'unreviewed'
  findings: KeptFinding[]
}

// A folder of a tree of paths (plan-md.js's placePath): its path with a trailing `/` ('' at the root), its name, and
// its folders and files by name.
export type PathFolder<F> = { path: string; name: string; folders: Map<string, PathFolder<F>>; files: Map<string, F> }

// The last `quorum-map --map <slug> tasks` result: each task's state by number (null before any success), when it
// was last tried, the tasks it found ready (null before any success), and whether a task turned ready between two
// results, which opens the map's task list.
export type MapStates = { slug: string; states: Record<string, string> | null; triedAt: number; ready: number[] | null; isHandoff: boolean }

// A /quorum:run's stages, as `quorum-run enter --until STAGE` takes them.
export type RunStage = 'spec' | 'plan' | 'build' | 'review' | 'blind' | 'pr'

// This session's run marker (.tasks/.run-sessions/<session>), as `quorum-run enter` wrote it: the `HH:MM` the run
// started ('' when line 1 isn't a time), the stage `--until` named ('' for none), and whether `--yes` was given.
export type RunMarker = { since: string; until: RunStage | ''; isYes: boolean; isStep?: true }

// The command skill (COMMAND_SKILLS) a session last started: its normalized name, its masked arguments ('' for none),
// when it was written, `n`, the count of record starts (each write that starts a record stores the stored `n` plus 1),
// the session that wrote it, whether it runs (`live`), waits between turns (`paused`) or is done (`ended`), and `tool`,
// the masked words of the last main-session tool call of the current main turn ('' for none).
export type SkillRecord = { name: string; args: string; at: number; n: number; session: string; state: 'live' | 'paused' | 'ended'; tool: string }

// The record the adoption of a cleared session writes at .tasks/.cleared-sessions/<new session id> (libexec/adopt.sh's
// quorum_adopt_record), one `key value` per line: `line` is the hook's line, `slug` the carried task's slug, `stage` its
// status, `requests` the count of the old session's requests (digits), `moved` what moved, `by` who adopted
// (`first-prompt`, `second-prompt` or a command), and `at` the epoch seconds of the write. A missing or bad `slug`,
// `stage`, `requests` or `at` is null; a missing `moved` or `by` is ''.
export type ClearedRecord = { line: string; slug: string | null; stage: string | null; requests: string | null; moved: string; by: string; at: number | null }

// The divider on show: the session it is for, the record it draws, and whether the engine placed its row (the dashboard's
// `cleared` atom). It stays through a reload of the plugin's code, so the render hooks draw it only for `session`.
export type ClearedShown = { session: string; record: ClearedRecord; isPlaced: boolean }

// ---- The Quorum panel's pages

// A comment the person wrote on a changed file, from comments.tsv: its number in the task, when it was sent (0 for not
// yet), the file and line (0 for the whole file), and that line's text when it was written.
export type FileComment = { n: number; sent: number; path: string; line: number; quote: string; text: string }

// One row of a task's record.tsv (libexec/task-record.sh): when, in milliseconds, its kind and its fields.
export type RecordRow = { at: number; kind: string; fields: string[] }

// What a task's own page shows beyond its Snapshot (hooks/dashboard/read/task-page.ts). Every list is empty and every text ''
// when its file isn't there. `why`: the reason beside the risk tier. `asks`: the plan's Decide lines. `aside`: the
// findings the last voted round dropped, with why. `tried`: the newest first-time user's report, `early` before review.
// `later`: the follow-ups the triage drafted. `failed`: the end of a failed check's output.
// `work`: what each plan step says to do, `depth` 1 for a bullet under another. `drafts`: each plan review round's
// survivors.md, null until its reviewers' points were ruled on.
export type TaskPage = {
  slug: string
  said: string
  why: string
  undo: string
  asks: string[]
  unlocks: string[]
  record: RecordRow[]
  notChecked: { step: string; text: string }[]
  looks: { at: string; why: string }[]
  extra: string[]
  aside: { at: string; why: string }[]
  asideCount: number
  outOfScope: number
  later: string[]
  tried: { isEarly: boolean; goal: string; result: string; stuck: string[]; small: string[]; steps: number; caused: number; near: number; before: number } | null
  simplify: { kept: number; replaced: number } | null
  carried: { kind: 'fixing' | 'saved'; text: string }[]
  failed: string[]
  work: { step: number; lines: { text: string; depth: number }[] }[]
  drafts: { n: number; kept: string | null }[]
}

// One code review round, as the Review panel shows it: who sent a report, what was kept (null until the checker is
// done) with its reviewer's words and who raised it, and what was set aside or lay outside the change, with why.
export type ReviewReport = {
  n: number
  readers: string[]
  kept: { path: string; line: number | null; title: string; how: string; by: string[] }[] | null
  aside: { at: string; why: string }[]
  outOfScope: { at: string; why: string }[]
}

// What the Review panel shows beyond the Snapshot (hooks/dashboard/read/review-page.ts). `evidence`: the proof's, by row.
// `human`: what the accessibility review left for a person. `steps`: the newest first-time user's.
export type ReviewFacts = {
  slug: string
  rounds: ReviewReport[]
  evidence: Record<string, string>
  steps: { did: string; saw: string }[]
  human: string[]
  hasTried: boolean
  hasA11y: boolean
  hasSecurity: boolean
}

// A task as the home page lists it, and a map with its progress.
// `waiting`: the question the task waits for the person to answer (`waiting_on` without its kind), and since when, as
// `YYYY-MM-DD HH:MM`; absent when it waits for none.
export type HomeTask = OtherTask & { title: string; waiting?: { question: string; since: string } }
export type HomeMap = { slug: string; title: string; merged: number; total: number; next: string }

// The home page (hooks/dashboard/read/home.ts): the repo's unfinished tasks in orderOthers' order, its maps, the follow-ups no
// task was started for, how many tasks merged, its research, newest first, and how this folder is set up.
export type Home = {
  tasks: HomeTask[]
  maps: HomeMap[]
  later: { text: string; from: string }[]
  merged: number
  reports: HomeReport[]
  setup: { hasChecks: boolean; hasReview: boolean; hasCommands: boolean; commands: { name: string; command: string }[]; rules: string[] }
}

// Which page the Quorum panel shows: the task's own when there is one, unless the person went to another.
// `map:<slug>`, `review:<id>` and `research:<slug>` are the pages of work that isn't a task.
export type PanelPage = 'task' | 'home' | 'folder' | `map:${string}` | `review:${string}` | `research:${string}`

// What a press of a row or its button does: put a command in the prompt, show another page of the panel, bring another
// panel forward, open a file's own page in the Files panel, or put the
// comments not sent yet in the prompt.
export type Press = { kind: 'fill'; command: string } | { kind: 'page'; page: PanelPage } | { kind: 'panel'; id: string } | { kind: 'file'; key: string } | { kind: 'comments' }

// A row: its mark (`todo` for one that hasn't happened, `again` for one being looked at again) or tag, its text, a dim
// line under it, a short fact at the right edge, and its button. `fold`: the row opens and closes, kept in the panels'
// folds under `key`. `press`: pressing the row itself does this. `indent`: the columns it starts in from the left.
export type RowMark = 'working' | 'yours' | 'stopped' | 'done' | 'todo' | 'again'
export type Row = { mark?: RowMark; tag?: string; text: string; sub?: string; right?: string; button?: { label: string; press: Press }; isDim?: boolean; fold?: { key: string; isOpen: boolean }; press?: Press; indent?: number }

// `note`: a dim sentence after the rows. `isCard`: a border in the colour of `mark`, for the block that needs the person.
export type Block = { key: string; title: string; right?: string; rows: Row[]; note?: string; isCard?: boolean; buttons?: { label: string; press: Press; isMain?: boolean }[] }

// The page of a map, a review or a research report, as last read (hooks/dashboard/read/reading-pages.ts): the name it was
// opened by, its title, what kind it is, and its blocks.
export type ReadingPage = { page: string; title: string; sub: string; blocks: Block[] }

// A research report as the home page lists it: its question, whether the report is written, and when it last changed.
export type HomeReport = { slug: string; question: string; isDone: boolean; changedAt: number }

declare module 'claude-code' {
  interface PluginState {
    quorum: {
      task: Shaped<Snapshot | null>
      agents: Shaped<QuorumAgent[]>
      pr: Shaped<PullRequest | null>
      // The newest reviews first, a few at most.
      reviews: Shaped<Review[]>
      // Other unfinished tasks, newest first, a few at most.
      others: Shaped<OtherTask[]>
      // The tasks other sessions' pointers name, in byte order; empty unless this session has an id and no task.
      sessiontasks: Shaped<string[]>
      // The Quorum panel: the task's own page beyond its snapshot, the home page (null until it is first read), the
      // page the person went to, and when they last sent a prompt, in milliseconds (0 for not yet).
      taskpage: Shaped<TaskPage | null>
      home: Shaped<Home | null>
      reviewfacts: Shaped<ReviewFacts | null>
      reviewpage: Shaped<{ key: string; page: string } | null>
      // The Files panel: how it lists the files and the file whose page is open, and the files marked as read.
      // The Agents panel's page: 'now', 'log', 'all' or 'time', and '' for its first.
      agentspage: Shaped<string>
      filesview: Shaped<FilesView>
      filesread: Shaped<ReadMarks>
      // The person's comments on the files of the task on show.
      comments: Shaped<{ slug: string; list: FileComment[] }>
      planpage: Shaped<{ key: string; page: string } | null>
      panelpage: Shaped<PanelPage>
      readingpage: Shaped<ReadingPage | null>
      lastprompt: Shaped<number>
      now: number
      // Sections and rows the person opened or closed, by `<slug>:<section>`, `<scope>:tree:<path>`,
      // `<scope>:maptasks` or `<scope>:maptask:<n>` (`<scope>` is the task's slug, the review's id, or
      // `map-<map slug>` in a map session), `map-<map slug>:tickets`, `map-<map slug>:ticket:<NN>`,
      // `map-<map slug>:decisions`, `map-<map slug>:finished` or `map-<map slug>:merged`; absent, the default.
      sections: Shaped<Record<string, boolean>>
      // The map on show: the session's map, else the task's, null for none.
      map: Shaped<MapView | null>
      // The last quorum-map tasks result, for the map its slug names, and when it was tried.
      mapstates: Shaped<MapStates | null>
      // This session's /quorum:run, as its marker reads; null outside a run.
      run: Shaped<RunMarker | null>
      // The command skill this session last started (SkillRecord); null before any.
      skill: Shaped<SkillRecord | null>
      // The Plan pane: `openedFor`, the slug of the task it was last opened for ('' for none recorded), and `view`,
      // the plan on show while the task is PLANNING or BUILDING, else null, and `isUp`, whether the pane was last seen placed.
      plantab: Shaped<PlanTab | null>
      // The Files tab's show filter the person pressed, for the task and stage it was pressed in; null before any.
      filesshow: Shaped<FilesShow | null>
      // The Files tab's one open diff, by `<slug>\t<path>`, or '' for none. The diff text is never here.
      diffopen: Shaped<string>
      // The set's pane ids the person closed by hand, which an unasked open skips; a session start empties it.
      handclosed: Shaped<string[]>
      // The cleared divider on show (ClearedShown); null for none.
      cleared: Shaped<ClearedShown | null>
    }
  }
}
