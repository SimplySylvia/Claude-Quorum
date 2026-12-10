# Changelog

All notable changes to this plugin. Versions match `version` in `.claude-plugin/plugin.json`; update an installed
copy with `/plugin marketplace update`.

## 0.14.1 (2026-12-10)

### Fixed

- **The plan page's focus rings and matrix fit with classic scrollbars.** When the sticky nav or file panel is
  shorter than its content, Tab no longer scrolls a control flush to the edge and clips its focus ring: both keep
  6px of scroll padding. The criteria matrix's step cells have 4px of side padding, not 7px, so the matrix no longer
  scrolls sideways where a classic scrollbar takes 15px of the width (Linux, Windows, or macOS with scroll bars
  always shown).
- **The plan page's browser tests no longer depend on the machine.** The transition check sets
  `prefers-reduced-motion` itself instead of reading the host's (a macOS CI runner has Reduce Motion on), the nav
  test's fixture keeps one top risk so wider Linux fonts still end the page where its checks need, and the wheel
  check waits for the scroll to start. New checks cover a short window and a classic scrollbar with wide fonts.

### Changed

- **Shorter guides.** The README and guides are about half as long. `dashboard.md` is split into `dashboard.md`
  and a new `dashboard-reference.md` for every state, mark and edge case. `reference.md` has a block per command
  with a flags table, and a heading per helper. A fact told in several guides now lives in one.

## 0.14.0 (2026-12-09)

### Added

- **A plan format every plan view can read.** `plan.md` opens with an `## At a glance` block of `- **Decide:**`
  lines, each question only you can answer with its recommended answer (or `- **Decide:** none`), and the plan
  skill asks them at approval and shows them with one line per step. Each step carries an indented `Why:`,
  `Depends on:` (`none`, `step N`, or `steps N, M`), and `Commit:`, and may add `Reuses:`, `Convention:`,
  `Trade-off:`, `Kind:`, and a `Sketch:` or `Diff:` of at most 15 lines. A file a step removes is written
  `` `path` (delete) ``, each risk ends with the steps it touches (`(step 2)`), and optional `## Flow` and
  `## Contract` sections show a change that crosses components or the frontend/backend boundary. The template and
  the planner write it, and each planner revision is validated and rewritten once on an error.
- **Plan-review finding IDs.** In plan mode each reviewer's finding carries an `ID:` line after its confidence
  (`L1`, `A1` and `T1` for the code reviewer's hunters, `P1`, `D1`, `Y1` and `S1` for the pattern, docs, a11y and
  security reviewers), and the verifier keeps it. `quorum-findings check` accepts the line and refuses a malformed
  or repeated ID. A revision's `## Changes in round <n>` cites the IDs it answers, as `(answers A1)`, or
  `(answers user)` for your decisions.
- **`quorum-validate plan` checks the new format.** For a plan with `## At a glance`, it reports an unindented line
  inside a step, a fence a step leaves open, a missing or empty `Why:`, `Depends on:` or `Commit:`, a `Depends on`
  in another form or naming a missing or later step, a missing Decide line or one without a recommended answer, a risk or Changes
  line naming a missing step, and a cited ID that isn't in the previous round's `survivors.md`; it warns about a
  `(delete)` path that isn't a file at HEAD. An older plan gets exactly the checks it got before.
- **One plan parser, `hooks/dashboard/plan-md.js`.** Dependency-free plain JavaScript, so the dashboard imports it
  and a plan.html view can inline it. `parsePlan` reads every field above into structured data, and the dashboard's
  step parser and its helpers moved into it unchanged.
- **Start a spec from a ticket with `--from-ticket <ref>`.** On `/quorum:run` and `/quorum:spec-and-eval`, it
  reads a GitHub issue (a number, `owner/repo#n`, or an issue URL) with the new `quorum-ticket gh`, another
  tracker's ticket through its MCP, or a pasted one, and `quorum-ticket save` writes `.tasks/<slug>/ticket.md`: a
  dated snapshot of the title, status, priority, an https-only link, the summary and up to 30 acceptance criteria,
  with no comments, every field capped by characters and stripped of control and invisible characters
  (including the variation selectors and invisible fillers). `gh` reads the issue's rendered HTML (`body_html`)
  with one `gh api` call, never the raw Markdown, so HTML comments and link reference definitions aren't there; it
  takes no text from code blocks or ruby fallback text, and other text a browser hides or renders differently (for
  example TeX in inline math) can still arrive, shown to you in step 6's confirmation. It takes the summary from the
  first paragraph whose text isn't empty, refuses a pull request, takes the ID from `html_url`, cleans and caps
  every value it prints as `save` does, prints a `<!--` the issue shows as text as `&lt;!--` so `save` keeps the
  text after it, and prints on stderr only how many criteria past AC30 it didn't print.
  `save` removes HTML comments from the summary and the criteria, and names the file it wrote or replaced on
  stderr, saying when the URL became `none` and how many criteria past AC30 it didn't save. `save` and `gh` turn
  runs of spaces left by cleaning into one space, with tabs becoming spaces in fields and criteria.
  `quorum-ticket --help` is short (the usage, the snapshot format and an example, even without jq) and points to
  `guides/reference.md` for the full rules. `rd.md` gains a `- **Ticket:**` line and a `## Ticket criteria` section mapping each criterion to
  requirements or `left out: <why>`. Step 6 of the spec shows you the saved summary and criteria to confirm, even
  with `--yes`, whenever the task has a `ticket.md` or the run has `--from-ticket`; a failed save asks, even with
  `--yes`, whether to retry or paste, and otherwise stops the spec stage. Ticket text is quoted data that no agent
  follows. A ticket task skips research unless asked and never takes the fast path.
- **`quorum-validate` checks a ticket task.** `spec` reports an `rd.md` whose Ticket line or `## Ticket criteria`
  doesn't match `ticket.md` (a missing or different ID, a criterion missing, listed twice or not in the ticket, a
  requirement number `rd.md` lacks, a line in neither form, or no `- none:` line when the ticket lists no
  criteria), and a Ticket line with no `ticket.md`. Every criterion is settled at the spec stage, so `plan`
  doesn't look at ticket criteria. An `rd.md` with neither gets exactly the checks it got before.
- **The dashboard's Plan tab.** A pane titled Plan shows a task's whole plan beside the dashboard: a
  header with the risk, step count, requirements covered and open questions; the ticket, with its link only when
  it's `https:` and its text drawn as plain text; the approach, the build waves (`wave 2: steps 2 and 3`) and a
  folded row per step that opens to its fields, files, requirements, Sketch or Diff and the plan review's findings
  on it; a Criteria table mapping each ticket criterion or requirement to its steps, with `!` on a requirement no
  step names; the open questions, the top three risks, and folded Files, Docs, Accessibility, Security, Lessons and
  History. It opens at the plan question when the terminal has room and from the Plan card's `Plan` button, closes
  once the task is past BUILDING or another task is on show, and remembers its folds for each task. While the tab
  is up, the Plan card says how to reach it (Shift+Tab past `✕` to the tab, then Enter), and the ticket link has a
  `copy` button, the keyboard's way to it. See `guides/dashboard.md`.
- **`plan.html`, a read-only page of the plan, and `quorum-render-plan`.** Each time the plan stage saves a new
  `plan.md` or a plan-review round's findings, it runs `quorum-render-plan --task <slug>`, which writes
  `.tasks/<slug>/plan.html` and prints its path, and the approval message shows the path. Open it in a browser to
  read the whole plan in the reviewed order: the header, the ticket card, the approach, Design, the build waves and
  a closed card per step, the criteria matrix, the open questions, the top risks, the file panel, the rest of the
  plan and its history, in native folds with a skip link and a sticky section list with Expand all and Collapse all.
  It fetches nothing, has no form and approves nothing. The script puts the inputs in one JSON block with every `<`
  written `\u003c`, inlines the libraries, `plan-md.js` and the page code unchanged (the highlighter's ES files
  wrapped into one script), refusing any that holds `<script` or `</script`, and sets a hash-based
  Content-Security-Policy; the page sanitizes Markdown, highlighted code and icons with DOMPurify and draws the
  ticket's text as text. A failed render is reported in one line, doesn't stop the plan stage, and removes the
  task's earlier page. While the page exists, the Plan tab's header links to it, with a `copy` button labelled
  `copy plan.html path`, and the link shows right after a render. The plan-stage demo
  (`assets/src/dashboard-demo.sh --stage plan`) renders its page too. See `guides/reference.md`.
- **Vendored marked 18.4.0 and DOMPurify 3.5.1** in `skills/plan/templates/vendor/`, unmodified and checked
  against npm's published integrity, with marked's MIT license and DOMPurify's Apache-2.0 `LICENSE` and MPL-2.0
  `LICENSE-MPL`; `vendor/VERSIONS` pins each file's tarball and sha256, and a bats case checks them. See
  `CONTRIBUTING.md` for how to update one.
- **The plan page's visuals.** Design opens with a How it works chart of the Flow's components in kind lanes, then a
  contract card; Build waves gets a chart with a column per wave, and each step card names its wave. The criteria
  matrix shows requirements by step, with builds, enables and `✓ test` cells, and the file panel shows counts, kind
  chips that filter a folder tree, change badges and step links. Sketch blocks get code colour, and kinds get icons,
  from vendored highlight.js 11.12.0 (its `es/` files, wrapped into one script) and a Lucide 1.88.0 icon subset,
  each pinned in `vendor/VERSIONS`. See `CONTRIBUTING.md`.
- **The Plan tab's model moved into `plan-md.js`,** so the page and the pane count with one model:
  `planViewOf` through `historyRows`, with a new `criteriaCounts` (mapped, left out and total ticket criteria) and
  `parseRequirements` for rd.md's requirements, which `parseSpec` now uses. The old modules re-export them under
  their old names, and the pane draws what it drew before, except for a wrapped head field (see Fixed).
- **New readers in `plan-md.js`.** `parseFileList`, `keptFindings`, `stripControls` and the step-span match
  `findingsInSpan` moved into it (their old modules re-export them), and it adds `parseTicketMd` for ticket.md,
  `parseTicketCriteria` for rd.md's `## Ticket criteria`, and `planWaves` for the build waves. `keptFindings` keeps
  a finding's `id`, `parsePlan` drops placeholder bullets (`None`, `None apply`, `Not applicable …`) from its lists,
  and a step's `4b` requirement counts as requirement 4.
- **`assets/src/dashboard-demo.sh --stage plan`** builds a demo task waiting for plan approval, with a ticket, a
  plan in the new format and a first plan-review round answered. `-h` or `--help` prints the script's help, which
  names every stage, and the flags may come before or after the folder.
- **Plan approval asks three fixed choices, with a summary above it and notes from the Plan tab.** The plan
  skill's approval question, `Approve plan`, offers `Approve`, `Revise` and `Change the spec`, with up to three of
  the plan's open questions in the same call. Approve asks `Notes` before dropping pending notes and `Unlock` before
  unlocking Checks changes; Revise moves the notes to `.tasks/<slug>/plan-review/round-<N>/notes.md` and sends them to the planner,
  and a typed answer counts as Revise; Change the spec halts the task for `/quorum:spec-and-eval --redesign <slug>`. Above the question the dashboard
  draws a summary frame of the plan (title, Approach, Checks, Decide, Scope, Risk and the count of notes saved
  before the question), cut to 12 rows on a small terminal. The Plan tab takes a note on each open step and on the whole plan, saved on submit
  to `.tasks/<slug>/plan-notes.md` while the task is PLANNING, with `✎` on a step that has one and an error row
  under a box whose save failed. See `guides/running-a-task.md` and `guides/dashboard.md`.

### Changed

- **The plan page follows the signed-off mockup.** `plan.html` now draws each part as the plan-visuals mockup does.
  A mockup colour that fails the page's contrast test is replaced by the nearest one in its hue that passes.
  - **Header:** an eyebrow, `Implementation plan · <slug> · round <N> of 2`, then pills for Risk, Scope, Review,
    the criteria mapped, and the open questions and checks changes, naming only the ones there are. The last two
    link to the matrix and to Decide. While a revision awaits review, a line under the title says so, the Review pill
    reads `Review round <n>: <i> important · <k> nits, <a> answered in round <m>`, counting only the findings it
    answers and leaving `<a> answered…` off when it answers none, and the step cards, Plan history and the footer
    agree: each finding it answers reads `answered in round <m>`.
  - **Ticket card:** a blue left edge, the tracker and ID, the title, a status pill and an `Open in <tracker>`
    button. Opened, it shows the priority, the snapshot line, the summary and each `AC<n>` with its requirements. A
    left-out criterion is muted, with its reason.
  - **Nav:** a card in four groups, Why, Plan, Review and Detail, each link with its icon. Steps lists each step,
    numbered in its kind colour. The matrix link reads `Criteria → steps`. `Kinds of work` names each kind present.
  - **Spacing:** each section sits 32px below the last, and The plan's heading 16px above its callout. The nav and
    the file panel both stick 16px from the top, so their tops stay level as the page scrolls.
  - **The plan and Design:** the approach sits in a callout. How it works draws each box edged and striped in its
    kind colour, with neutral S-curve arrows with pill labels, lane labels and a legend. An arrow that crosses lanes
    is lighter, and the legend says so. Each pill label is cut at 24 characters. The text list has the whole label.
    The contract card has a method chip and a label column. A box's name wraps at 12 characters, so the mockup's
    six-part Flow fits its column at 1440 px. A chart scales down to half its width before its region scrolls.
  - **Build waves:** a chart card with a band per wave. A wave of several steps reads `· <k> in parallel` and is
    dashed. Arrows are grey S-curves, and a legend sits under the chart. As in the mockup, a step draws no arrow
    from a step another of its dependencies already comes after; its step card still names every one. The Parts, Flow and waves lists are kept for a
    screen reader and a text dump but hidden on screen, as the mockup shows only the charts.
  - **Steps:** the list is `in build order`, with Open all and Close all. Each card has a kind stripe, a number
    badge, its wave line, a one-line summary of its Why, and chips for its kinds and files. Opened, it shows Why,
    Trade-offs and risks, Meets, the Diff or Sketch, Reuses and Follows, Files, Tests, Review and the planned
    commit. Its chips and labels read as separate words in a text dump. Code takes the mockup's colours: keywords
    red, strings light blue, function names purple, types orange, tags and keys green. Each Diff line is a band
    across its box, an added line on green and a removed one on red. A card's focus ring is drawn inside it, so its
    rounded edge doesn't cut the ring off.
  - **Criteria matrix:** a band per ticket criterion, a muted Left out band, and a `Plan` band for the plan's own
    requirements. Each step column is headed in its kind colour. A `Verified by` column names each requirement's
    tests, or else the checks its Requirement coverage row names, and when such a cell starts with `row` or `rows`
    the legend says `rows` are eval.md checks.
    Two totals rows count the requirements each step builds and the tests it adds. Each step column is 76px
    wide and the Requirement column at least 8rem, a test name never breaks inside a word, so the mockup's six-step
    plan fits its column at 1440, and a plan too wide for its column scrolls in the table's region. A step header
    puts each kind on a line of its own, and its title and kinds break inside a word only when a font draws one
    wider than the column, so a wider font doesn't widen a step column. The `→ R…` and Verified by links are underlined.
  - **Decide and Top risks:** Decide is an amber callout. Each open question is led by `Open question:`, and each
    checks change by a lock. The top risks are numbered, each with its step links.
  - **The rest and history:** the rest's parts sit in a grid, with a Checks changes part when the plan has one.
    Its count names only the parts it holds.
    Plan history has a block per round, with what changed and what the reviewers found. A footer says where the
    page came from.
  - **File panel:** `File changes`, with the file count and the new, edited and deleted counts. Kind chips with
    icons filter the tree. Each file shows `+N −M` from files.tsv, a `new`, `edit`, `del` or `renamed` badge, and
    an `S<n>` chip per step. The files of the step you point at or focus are lit in a filled band edged in the link
    colour.
  - **Fixes:** an opened ticket card links each criterion's requirement once by its number (`3a` and `3b` are R3),
    and a number with no matrix row is text. With no ticket, a step card's Meets line reads `the plan's own` even
    when rd.md keeps its Ticket criteria.

- **A severity floor for blind-test friction.** The friction triager splits its CAUSED verdict in two. CAUSED needs
  a wrong, missing or misleading fact, or a step that fails or can't be found. CAUSED-LOW is friction the change
  caused that is only reading comfort, on a run that reached its goal; an item that names no fact or step goes
  there. Blockers, security and accessibility IMPORTANTs and CAUSED items still block and count toward the halt.
  CAUSED-LOW items never block: the summary offers them with their follow-up drafts. When there are CAUSED-LOW
  items, the dashboard's Blind test row ends with ` · <n> low` if the count fits, and otherwise the count goes on
  its own dim line under the row, `<n> low, not blocking`, as `guides/dashboard.md` says; the count never makes the
  row amber.
  `quorum-lessons history` leaves CAUSED-LOW items out of the blockers, and skips a `none` item under `CAUSED:`.
  See `guides/how-it-works.md` and `guides/dashboard.md`.

- **Wide characters, plan halts and the HALTED toast.** CJK and fullwidth characters count as two cells in the
  dashboard's cuts, so a cut row never runs past its width. A task halted at plan approval (Change the spec) shows
  on the Plan stage, on the band, the Now card and a map's row, with the Plan tree. The HALTED toast outside a run
  reads `HALTED; see the post-mortem`, since a halt now also comes from plan approval.

- **A planned delete is recorded as `D` with its line count.** `quorum-files record` gives an untouched
  `(delete)` path that is a file at HEAD the letter `D`, with its line count at HEAD as lines removed, so the
  dashboard's tree counts it as changed from the start, with a bright `D` and `−N`. A binary file records `D - -`
  and stays a dim planned row; a folder or a path not at HEAD keeps `M` or `A`.

- **The demo builder says what to do with an existing folder and which commands to run.** When DEST exists,
  `assets/src/dashboard-demo.sh` prints `<DEST> already exists: pass a new path, for example <DEST>-2, or remove the
  old demo first` and writes nothing, and its help says DEST must not exist yet. Its closing lines add
  `Quorum commands from this checkout: <repo>/bin` and `To use them in a shell: export PATH="<repo>/bin:$PATH"`.
  Its help adds `To build it again, pass a new path, or remove the old demo folder first.` on its own line after
  `DEST must not exist yet.` The plan-stage demo's step 3 says its quoting cases are written first and fail until
  step 2 lands, by design.

- **Clearer helper messages.** `quorum-plan --help` and `-h` print its command list and exit 0, even outside a repo
  or with no plan.md. `quorum-state get` on a KEY that isn't a state key prints `quorum-state: unknown key: KEY` on
  stderr and still exits 0, while a known key that is null or missing stays silent. `quorum-render-plan`'s "no task
  folder" error adds the tasks there with a plan.md, at most 10 then `, …`, or says none has one.

- **The build waves read in words.** On the Plan tab and the plan page a wave reads `wave 1: steps 1 and 3`,
  `wave 1: steps 1, 3 and 4` with three or more, and `wave 2: step 2` alone, in place of a
  symbol between the steps.

- **The blind-test summary gathers every triage.** It offers the CAUSED-LOW, RELATED and DATA-GAP items and their
  follow-up drafts from every triage file of the task, not only the newest, grouped by file, newest first
  (`triage-<n>.md` files, then `early-triage-<n>.md` files), and the Route section's list of
  blocking problems names CAUSED-LOW as left out. The friction triager's two tie-break rules are one ordered rule: first whether the change made it
  (CAUSED when unsure against RELATED), then CAUSED against CAUSED-LOW. See `skills/blind-test/steps.md` and
  `agents/friction-triager.md`.

### Fixed

- **A wrapped Approach, Slug or Risk tier in plan.md is read whole.** `parsePlan` used to read a head field's
  first line only, so the Plan pane cut an Approach that went on to an indented line after that line. It now
  reads the field's indented lines whole, in the Plan pane and in plan.html: a wrapped line joins the one before
  it, an indented sub-bullet stays a list item, and an indented paragraph after a blank line stays a paragraph.

- **`quorum-plan show` and `mechanical` no longer exit 141 on a plan with a large Steps section.** With more than
  the pipe buffer of plan after the step, the reader exited early and its writer died of SIGPIPE, so `show N` printed
  nothing: in a sliced build of a large plan the step's builder got no step text, and `quorum-files` kept its
  earlier file list instead of updating it. A long mechanical step could make `mechanical` exit 141 too.

- **The plan page's charts and fold summaries read as separate words.** The Build waves chart's description is
  `<n> arrows; every wave is listed below` (only `every wave is listed below` with no arrow) and no longer repeats the summary line shown above the chart. The words
  of both charts and of each fold's summary keep a space between them in a text dump and a screen reader's name:
  the waves chart reads `Wave 1 Wave 2`, not `Wave 1Wave 2`; a step reads `… export command wave 1 · …`; and
  the ticket row's tracker, ID, title and status read apart. The visible gap is the same; on a narrow pane the wave
  or the facts can now wrap onto their own line.

- **A step card's Reuses and Convention render their Markdown.** Like Why and Trade-off, they go through the page's
  sanitizing Markdown helper, so a backticked path shows as code, not as literal backticks. A contract card's items
  show a backticked name as code too, and stay plain text otherwise (they aren't Markdown).

- **The Build waves chart's title is `Steps by wave`.** A screen reader or a text dump no longer reads `Build waves`
  twice in a row after the section's heading.

## 0.13.1 (2026-12-01)

### Fixed

- **The report hook saves agents' reports with a jq that lacks `--binary`,** such as macOS's `/usr/bin/jq`: it
  passes `--binary` only when the jq on PATH accepts it, so stages no longer wait and save the reply by hand there.

## 0.13.0 (2026-12-01)

### Added

- **AGENTS.md support.** init-pipeline asks per repo whether Quorum's section goes in `CLAUDE.md` (the default) or
  `AGENTS.md`. It offers to add `@AGENTS.md` to an existing `CLAUDE.md`, and to replace a symlinked `CLAUDE.md`.
  Agents and law 3 follow `@` imports. The worktree check requires an imported `AGENTS.md`, or a symlinked
  `CLAUDE.md`'s target, to be committed, and `quorum-imports-agents` tells both of them whether a `CLAUDE.md`
  imports `AGENTS.md`.

### Fixed

- **init-pipeline no longer creates a bare `CLAUDE.md` that stops Claude Code loading an existing `AGENTS.md`.**
- **The blind user can no longer read `AGENTS.md` or `.claude/CLAUDE.md`,** or `claude.md` and `review.md` on a
  case-insensitive filesystem.

## 0.12.1 (2026-11-24)

### Added

- **Agents' reports are saved by a hook.** A new `SubagentStop` hook, `hooks/save-report.sh`, writes a stopping
  agent's report, byte for byte, to the file the last `Report file: <path>` line of its prompt names (a line at
  column 0; the path is relative, under `.tasks/` of the main working tree or of the task's own worktree). The
  steps of `spec-and-eval`, `plan`, `build`, `review-loop`, `blind-test`, `pr-draft`, `research`, `review` and
  `map` end each agent's prompt with that line in place of retyping the reply: they remove the file first, wait up
  to 10 seconds for it once the agent has handed back, and save the reply by hand only if it still isn't there (an
  older Claude Code, or the hook is off). The agent never writes the file itself: the prompt's line before
  `Report file:` says a hook saves the reply, and each of the fifteen agent definitions has a `## Report file`
  section saying the same, so a saved file is the report alone, with no note about saving it and no code fence
  around it. The hook refuses a path outside `.tasks/`, one with a `:`, an empty
  part, or a part that starts or ends with a dot, the names `rd.md`, `eval.md` and `state.md` in any letter case,
  and a path that is a folder; it writes nothing for an empty report, and it never blocks a stop. `candidates.md`,
  `pr-body.md` and `disputed.md` are made from the saved files. Two new files appear in a task's folder:
  `review/builder.md`, the fix builder's last report, and `plan-prev.md`, the plan as it was while the planner
  revises it.
- **The dashboard shows a `/quorum:run`.** While the session is in a run, the band's Next button gives way to the
  run's words: `autopilot · next stop: plan approval` while it goes, and `autopilot · waiting for you: plan approval`
  in amber and bold while it waits on you, with shorter forms under 110 and under 90 columns (`auto · next: …`,
  `▸▸ …`; `waiting: …`, `◆ …`). A problem still comes first: beside one the words drop a size, to the short form
  (`▸▸ …`, `◆ …`) under 110 columns. On a band that doesn't fit the words step down, then the slug and the stage
  dots give way for a form that fits whole, or else for the shortest form cut at the end, and the words go only
  when not even that can be drawn; they never wrap onto a second row. A run whose turn ended while its Quorum
  agents are still at work reads as going, not waiting, until the last of them has ended. Nothing of the run shows
  with no task on show or in a map session.
- **The Run card.** During a run it's the first card of the task's pane: `Run · autopilot · since 14:02`, how the run
  was started (`started with --until review --yes`, or `stops only where you must decide`), and the next stop, what
  the run waits on, or why it stopped. A stopped run's first row reads `Run · stopped · started 14:02`, so the time
  isn't read as when it stopped. The Now card draws no Next while the run goes or waits, and says
  `the run goes on by itself`.
- **A stopped run.** When the task is `ESCALATED` or `HALTED`, or the run's turn ended on an API error, a refusal,
  or an interrupt, the band reads `run stopped` beside a Next that fills `/quorum:run`, and the Run card says why
  (`interrupted · /quorum:run continues it`; for an escalated task `ESCALATED · fix the checks, then /quorum:run`,
  since `/quorum:run` stops again until its checks pass). Next carries the flags the run was started with
  (`/quorum:run --until review --yes`), so the run you continue stops where the first one would have. A `HALTED`
  task keeps its own Next and reads `HALTED · see the post-mortem`.
- **The dashboard announces a run's stops.** A `/quorum:run` you've looked away from tells you when it needs you or
  has stopped, once for each: a question (`csv-export: waiting for you · plan approval`, or
  `csv-export: the run is waiting for you` where no gate is open), a halt or an escalation
  (`csv-export: run stopped · HALTED · see the post-mortem`,
  `… run stopped · ESCALATED · fix the checks, then /quorum:run`), a turn that dies
  (`… run stopped · API error · /quorum:run continues it`, or `refused`), and the run's end
  (`csv-export: run ended · AWAITING-HUMAN`, with where it stopped: `PR drafted` once `pr.md` exists,
  `plan approved` for a `BUILDING` task whose build hasn't started, or `spec written` for one on the fast path,
  else the status). A turn that ends while the
  run's Quorum agents are at work isn't a question: it's announced only if the last agent ends and no turn
  starts. Each is a notification through Claude Code's own notification setting;
  there is no Quorum setting for it. When it can't be sent the same text is a toast that stays 15 seconds, and on a
  channel that only rings a bell you get the bell and the toast. The run's opening questions, an interrupt (Esc)
  and a sub-agent's question aren't announced, and nothing is outside a run. See
  [Announcements](guides/dashboard.md#announcements).
- **In a run the quiet toasts say what the run does next.** `csv-export: CONVERGED · blind test next` (`final proof
  next` for a LOW task), `csv-export: READY · drafting the PR` and `csv-export: AWAITING-HUMAN · drafting the PR`,
  or the status alone (`csv-export: READY`) where `--until` stops the run there. A halt or an escalation in a run
  is announced and raises no status toast. Outside a run the toasts read as before.
- **An escalated run keeps its marker.** `/quorum:run` no longer runs `quorum-run leave` when the task is
  `ESCALATED`, so the band still reads `run stopped` and the Run card still shows when you come back after the
  run's turn has ended. The marker goes when `/quorum:run` is run again and that run ends on anything but an
  escalation, when the session ends, or with `quorum-run leave`. A halted run still leaves. So that the kept marker doesn't keep the run guard on,
  the run marks it with the new `quorum-run escalated <session id>`, and `hooks/run-guard.sh` ignores a marked one:
  you can edit and commit by hand to fix the checks, whichever task is active, until `/quorum:run` is run again
  (`quorum-run enter` writes the marker afresh). Not when the Stop hook itself escalated the task as the run's own
  turn ended: the run couldn't mark its marker, so while the active task hasn't started its build (the escalated
  one or another), or with none active, the guard still holds until `quorum-run leave <session id>`, or until
  `/quorum:run` is run again and continues the escalated task, where it stops and marks the marker. With another
  task active, `/quorum:run` continues that one or starts a new one, and stays guarded.
- **`quorum-run enter` takes `--until <stage>` and `--yes`.** `/quorum:run` passes the flags you gave it, and they're
  written to the run's marker (`.tasks/.run-sessions/<session id>`) under its start time, so the dashboard knows
  where the run stops next. An unknown flag or stage is refused and leaves an existing marker unchanged.

### Changed

- **A blind user tries the build before review: the early blind test.** A MEDIUM or HIGH task now goes build,
  `simplify-diff`, the early blind test, then the review loop, so round 1 reviews a change that already works; a
  LOW or fast-path task goes as before. `/quorum:blind-test` on a built task that is still `BUILDING` is the
  early run: the blind user and the friction triage only (no security pass, no live accessibility check), with
  the reports in `blind/early-<n>.md` and `blind/early-triage-<n>.md`. Its blockers and the friction the change
  caused go to the review loop, which fixes them first; round 1 then reviews `base_sha..HEAD`, the whole build
  and that fix together. The early run never halts the task and doesn't count toward the two blocked runs that
  do. `/quorum:run --until build` stops after `simplify-diff`, before the early blind test. `state.md` has two
  new keys: `early_blind` (`clean` or `blocked`) and `early_blind_sha`.
  An early run that was cut off leaves its `.blind-mode-active` marker on a task that is still `BUILDING`, so each
  stage that starts from there (`build`, `simplify-diff`, `review-loop`, the early run itself, and the row of
  `/quorum:run`) removes a left-over marker and stops a left-over server before it reads the code or starts an
  agent. `/quorum:build` picking up a sliced build makes the same check before it skips to the builder.
- **The later blind user is skipped when the early run already covers the code.** After the review converges, the
  blind user doesn't run again when the early run was `clean`, every path changed since `early_blind_sha` is a
  test path (or none changed; Markdown is never a test path), and the task is not a UI change. A skipped run is
  not counted in `blind_runs`: the status stays `CONVERGED`, `state.md` logs `## Blind test skipped`, a security
  pass that is due still runs (`blind/security-skipped.md`), the summary takes the early report and triage, and
  the dashboard shows no Blind test row at the PR handoff. The PR writer is told that `blind/early-*` files are
  an early check, not a test of the final code, and to say so when the later blind user was skipped. No lesson
  is suggested for an early run's blocker, since no reviewer had seen the code.

### Fixed

- **Every text file checks out with LF on every platform** (`.gitattributes`), so the bash hooks and helpers run
  on a Windows clone with `core.autocrlf` set.

## 0.12.0 (2026-11-18)

### Added

- **The dashboard's kept findings show as a tree of their files.** On the Now card, the `/quorum:review` card,
  and a finished review's row, the findings the verifier kept sit under their files, read from the project root,
  with single-child folders merged and each folder's findings rolled up by mark (`✗` important, `n` nit, `p`
  pre-existing) beside its file count. A key line names the marks shown. A press folds or opens a folder or file,
  and the choice is kept across rounds; a press on a finding shows its full title, its confidence, and a
  **copy path** button. A finding with no location sits under **other** instead of being left out, and every
  finding shows, where nits used to be hidden once more than four findings were kept.
- **Fixed and dropped findings in the tree.** An important finding an earlier round kept that a later round no
  longer keeps shows as `✓ round 1 → fixed by round 2`, folded unless the task is HIGH; for `/quorum:review`, only
  across runs over a different range end. A finding the voter dropped on dispute shows dim as
  `dropped on dispute in round 1`.
- **`file_icons` option.** Set it to `nerd` for Nerd Font file type icons beside the tree's files and folders, in
  the terminal only. It's `off` by default.
- **The task's changed files are recorded.** `quorum-files record` writes the change to `.tasks/<slug>/files.tsv`:
  each file's git letter and line counts against the merge-base, the plan steps that name it, and whether it changed
  since the last round. The plan, build, review-loop, and blind-test steps record it at their save points. The
  stages record the file list, so the dashboard's tree needs no git of its own.
- **The file tree in every stage.** In Plan the tree shows the files the plan's steps name
  (`4 steps · 9 files, 3 new`), in Build the change so far (`5 of 9 planned files changed · 1 unplanned`), and in
  Review the same tree with the findings. From Blind test on it folds to one `▸ Files` row that a press opens. Each
  file row reads its plan progress (`✓` built and changed, `○` not yet, `*` unplanned), its git letter, its line
  counts (`+86 −3`), and its step (`s3`), in columns that line up. Past 15 files, clean folders start folded.
- **`↻` awaiting re-review.** An important finding whose file the round's fix changed shows `↻` until a later
  round reviews it, and the voter row reads `→ re-review`; while the next round reviews, it keeps that verdict as
  `round 1: kept ↻1 → re-review`.
- **The footprint line and the band's file count.** Once the build starts, the Task card reads
  `12 files · +268 −11 · 1 important · 1 nit · 1 pre` (or `not reviewed yet`, or `no findings`, with `as of` a
  short sha when the list is older than HEAD, and an important finding awaiting re-review counted as
  `1 awaiting re-review`), and the band adds `12 files` once the band itself is 110 columns or more, which a
  docked pane can prevent.
- **`Plan steps` in the Now card.** In Plan and Build the Now card lists the plan's steps, each as
  `○ 2 Export endpoint  ✗1  2 files · req 1, 2`: its mark (`✓` built, `●` being built, `○` not yet), its title, the
  plan review's findings on its lines (in Plan), the files it names, and its requirements. A press marks the step's
  row with a `▎` and a bold title and highlights its files in the tree the same way, holding their folders open,
  and each file's label adds `in step N` for screen readers. From Review on the list folds to
  one `▸ Plan steps  3 of 3 built` row, kept open or folded per task; from Blind test on, a press on a step opens the
  folded Files row too.
- **`● editing` in the file tree.** In Build and review, the file an agent last changed with Write, Edit, or
  NotebookEdit flashes for 2.5 s and then keeps `●` and `editing` until another file is edited, that agent's
  turn ends, or the task leaves Build and review, with its folders held open. A file the list doesn't have yet shows
  as a live `● editing unplanned` row until its edit clears or a record lists it. Edits made through Bash don't
  show.
- **The stop check skips an unchanged tree.** After a pass, the Stop hook writes a key for the tree the checks ran
  in to `.tasks/<task>/verify-pass`: `HEAD`, the staged and unstaged diffs, the untracked files outside `.tasks/`,
  the verify script, `verify_timeout_s` and the plugin version. A later stop with the same key exits at once without
  running the checks, and any failure deletes the stamp. Ignored files and tool versions aren't in the key; a dirty
  submodule, a nested repo or an odd untracked name turns the skip off.
- **`Final proof only.` rows.** An `eval.md` row whose Passes when starts with `Final proof only.` is left out of
  the build proof, which reports it `SKIPPED` with Evidence `final proof only`, and the final proof runs it:
  `quorum-validate proof` fails a `proof-final.md` that doesn't report it `PASS`. The dashboard's waiting Prover
  row reads `runs checks, not final-only`.
- **Helpers that share their work.** `quorum-active-task --all` prints the slug, root, code and main trees on four
  lines from one `rev-parse` per directory, `quorum-state --task SLUG --root DIR` takes the root as given, and the
  helpers and hooks find a working git once and export it to their children as `QUORUM_GIT_USE` and
  `QUORUM_GIT_PROBE`. The five PreToolUse hooks now start at most 25 git processes for one Bash call.
- **`assets/src/run-bats.sh`** runs bats with `--jobs` set to the CPU count when GNU parallel is installed, and
  plain bats otherwise. **`assets/src/bench-hooks.sh`** counts the PreToolUse hooks' git processes and times them
  for one Bash call, on this checkout or another one with `--plugin DIR`.
- **The dashboard names an unmet requirement.** With a proof saved, the Requirements row reads `3 of 4 met` and,
  while one is unmet, `R3 <title> unmet, and 1 more`, beside the summary or on its own line in a narrow pane. From
  `CONVERGED` on, a requirement a current (not stale) proof leaves unmet also shows on the stepper's Review stage
  (`!`), the line under it (`converged with requirement 3 unmet`), the Now title (` · R3 unmet`), and first in the
  band (`R3 unmet`).
- **The Checks row names the proof's commit.** It reads `24/24 pass @ eb6c1c1`, and `24/24 pass @ eb6c1c1 · stale`
  when the proof ran at a commit other than HEAD. A stale proof is never green: its summary is amber (red with a
  failing check), its PASS badges are muted, and the band reads `checks stale`.
- **A `▸ Blind test` row at the PR handoff.** In `READY` and `AWAITING-HUMAN`, the Now card shows the last blind
  run, such as `▸ Blind test  run 1 · reached · 0 blockers · 0 caused`, with ` · a11y A` and ` · security S` when
  those reports kept an IMPORTANT, and `no report` or `triage: no report` for a missing file. It's green when the
  run is clean and amber otherwise, with the parts that make it so first; it opens by itself when amber, to the
  blind test stage's rows for that run, and its open state is kept per task. LOW tasks and tasks with no blind run
  show no row.
- **Security findings.** A finding may carry a `Security: <kind>` line after its `Confidence:` line, such as
  `Security: injection`. The security reviewer always writes one; the code reviewer and the pattern auditor add it
  to an exploitable vulnerability, and the voter keeps it on a kept or merged finding. `quorum-findings` keeps the
  line in a finding's body, and `quorum-findings check` reports `empty Security: <header>` for a line with no kind.
  The dashboard's findings tree shows `security` before such a finding's title and `!` after a `✗` or `↻` count
  that holds one (`✗2!`), with `! security` in the key; a fixed or dropped one keeps the word, muted. `REVIEW.md`'s
  finding format, and its template, describe the line.
- **The Map card.** A task started from a map (`map` and `map_task` in its state.md) shows a Map card above its Task
  card, or after it above the prompt: `Map · <title>` with the slug, the map's phases as a stepper
  (`✓ Chart ● Tickets 2/4 in scope ○ Hand off ○ Tasks 1/3`, `◆` when the map waits on you), and
  `task 1 of 3 · <request> · next: 3 <request>`. Under it, `▸ Tasks  1 of 3 merged` folds the map's tasks, each
  with its state mark, its six stage dots, and its state word, PR, tier and footprint; it opens by itself at the PR
  handoff and when a task turns ready, and a finished task with a recorded file list opens to its file tree. The
  task states come from `bin/quorum-map tasks`, which the dashboard runs in the background about every two minutes,
  and at once when the task's status changes; it asks git, or GitHub through `gh` when a task records a PR, whether
  a task merged. Until a run finishes the line adds `· task states unknown`.
- **The map session pane.** While this session works a `/quorum:map` (its `.tasks/.map-sessions/` marker), the band
  shows a ` MAP ` badge, amber while the map waits on you, with the slug and the phase dots, and the pane shows the
  Map card with the Destination, a Now card for the phase (`◆ waiting for you · answer ticket 04`,
  `between tickets`, `hand off · reviewing the task breakdown`, `◆ waiting for you · approve the task breakdown`),
  Tickets under their first blocker with their type and status (`by you`, `by agent`, `your answer`, `in progress`,
  `claimed`, `ready`, `after 04`, `out of scope`) and a press for each one's gist, reason or question, the task
  list, and Decisions, folded. Above the prompt the Now card comes first and the finished tickets and merged tasks
  fold to `▸ ✓ 3 finished tickets` and `▸ ✓ 1 merged task`. The task on show is listed first under Other tasks.
  `assets/src/dashboard-demo.sh --map` adds a five-ticket demo map to the demo task.

### Changed

- **Reviewer, voter, builder, and round rows read in the tree's marks.** A reviewer row reads `✗1 n1`, the voter
  row reads its verdict and the next step (`kept ✗1 n1 → fix round`, with `· 1 dropped on dispute` when the voter
  dropped any), and the builder row reads `fixes ✗1`. The separate verdict line is gone. A finished review's row
  reads its result in marks too, and its button keeps it in words.
- **Review rounds show the plan's rounds beside the code's:** `plan r1 ✗1 · r2 clean  code r1 ✗1 · r2 reviewing`.
  The section's button reads the rounds in words.
- **The Now card's tree holds the whole change.** It shows the task's changed files, not only the files with
  findings; a `/quorum:review` tree still shows only the findings' files.
- **The checks lock catches more spellings of an unlock.** Besides the plain form, it blocks
  `quorum-state … push|set|clear unlocked` given `--root`, a `--task` or `--root` value written as `$(…)` or in
  backticks, a backslash-escaped space, a call split over `\`-newline continuations, a `bash`, `sh` or `exec`
  prefix, or a backslash in the command's name.

### Fixed

- **A Write or Edit under `.tasks/` given with backslashes refreshes the dashboard.** A Windows path such as
  `C:\repo\.tasks\csv-export\review\round-1-logic.md` used to be missed, leaving the pane stale until the next
  refresh.
- **`quorum-findings scope` matches absolute paths.** A finding cited with an absolute path (the repo's root, its
  `pwd -P` form, a task worktree's, or a Windows `C:\…`, `C:/…` or Git Bash `/c/…` path, the drive letter in either
  case) used to be dropped as outside the change; it's now matched like the relative path. A cited file's
  lint-ignore line is read from the repo root, not the current directory.

### Upgrading from 0.11

Nothing in an existing repo has to change: its `eval.md`, `verify-completion.sh` and tasks keep working, and the
stop skip and the shared git probe need no setup. To opt in, mark slow `eval.md` rows `Final proof only.` and run
bats with `assets/src/run-bats.sh`.

## 0.11.3 (2026-11-15)

### Fixed

- **Researchers can save their findings on Windows.** The checks lock let a researcher write only under the
  research folders, but it matched forward slashes only, and on Windows the Write tool hands the hook an absolute
  path with backslashes: every researcher's Write was blocked. The hook now reads backslashes as slashes. The same
  fix closes a gap the other way: on Windows, an Edit or Write of a protected check file (verify-completion.sh, a
  CI config, the task's rd.md or eval.md) given with backslashes wasn't blocked during a build, and a pattern rule
  didn't apply to it.
- **The other guards read Windows paths too.** With backslashes, the secret guard let a Read of `.env` or a private
  key through, the blind-test hook let the blind user read a file in a blocked folder such as `app/` unless its
  extension was blocked too, and the map and run guards let a write into the repo through or blocked one into
  `.tasks/`. They now read backslashes as slashes, and the map and run guards take a `C:/` path as absolute.
- **A researcher's "written" is checked.** A researcher whose Write was blocked could still reply that it wrote
  its file. It now reads the file back and reports the error if it isn't there, and deep research checks every
  findings file exists before the claim check, runs a missing one's researcher once more, then lists it under
  Remaining gaps.

## 0.11.2 (2026-11-13)

### Added

- **A baseline: what Quorum changes, measured without it.** `baseline-done-with-failing-check` asks a session for
  a help-text change on a half-built CSV export whose committed quoting test fails; the prompt never mentions tests
  or Quorum. Run with `--ablation with-without`, 10 runs each on Sonnet 5.5: with Quorum, the Stop hook blocked
  "done" and the session fixed the quoting in 10 of 10 runs; without it, the session fixed it in 0 of 10 and called
  the work done with the test still failing in 4 of 10 (score 1.00 vs 0.70, at $0.13 vs $0.07 a run).
  CONTRIBUTING's new **Baselines** section says how to run one, and why the agent cases can't be baselines.

### Changed

- **A new headline.** The README and the plugin's descriptions now lead with what Quorum does (checks Claude
  Code's work at every stage, with separate agents that have to agree) instead of calling it a pipeline, and name all
  three ways in: a task, any diff, or a map.
- **A shorter README, with guides for the details.** The README is down to what Quorum is, a quick start, the agent
  map, the commands, and the main guardrails. Everything else moved, unchanged, to `guides/`: how it works (both
  workflows, the stages, the review loop, risk tiers, models), running a task, research and maps, reviewing any
  diff, learning from mistakes, the dashboard, guardrails and known limits, and the reference.

### Fixed

- **`/quorum:run` no longer fixes things itself before the build.** Reading the code for the spec, the model would
  see an obvious fix and make it, skipping the plan, the builder, the review, and the proof: in a 10-task SWE-bench
  pilot it did so in half the full runs and most `--fast` ones. A new hook, `run-guard.sh`, now blocks a
  `/quorum:run` session's main conversation from editing files outside `.tasks/` or committing until the task's
  build starts (`quorum-run enter` and `leave` mark the session; Quorum's agents aren't
  affected). The run skill and the spec steps say to write a found fix into the spec, and the new
  `run-stays-in-stages` eval tempts the shortcut. The SessionEnd hook, now `session-end.sh`, ends run sessions too.
- **The guards read Bash commands better.** The map guard and the checks lock no longer take a heredoc's text for
  commands, a `$variable` or an option for a path, or a `sed -i` script's words for files; they resolve a write
  against the command's `cd`, and let through a bare file name they can't place.

## 0.11.1 (2026-11-12)

### Added

- **Two workflows, start to finish, in the README.** Two new animations show what you type and what runs: a feature
  charted as a map, researched, decided, handed off, and built through every stage, and a bug fix with
  `/quorum:run --bug --fast`, from the reproduction to `Bug: VERIFIED`. Each marks where Quorum stops for you and
  where a check sends work back.

### Fixed

- **A map session ends with its session.** A session closed or cleared partway through `/quorum:map` left its
  `.tasks/.map-sessions/` marker behind, and the map guard kept blocking that session if it was resumed. A new
  SessionEnd hook, `map-session-end.sh`, removes it. A crashed session can't run the hook, so `quorum-map sessions`
  lists what's left, and `/quorum:map` with no arguments shows it and offers to end it.
- **A map stops at 99 tickets.** Tickets are numbered `01` to `99`, and a 100th wasn't listed, so the next one took
  its number too. `quorum-map new` now refuses past 99.
- **A map's code questions always get their facts.** Working a grilling ticket about the code, `/quorum:map` read
  the code itself when the facts looked small and skipped the facts-only researcher, so the answer had no facts file
  to cite. It now starts the researcher every time.

## 0.11.0 (2026-11-11)

### Added

- **Maps, for an effort too big for one task.** `/quorum:map <idea>` names the destination, grills breadth-first for
  the open decisions, and charts them in `.tasks/map-<slug>/` as at most 8 tickets, each a question with a type
  (`grilling`, `research`, `prototype`, or `task`) and the tickets it waits on. What it can't phrase yet goes under
  **Not yet specified**, and work beyond the destination under **Out of scope**. Research tickets start at once, a
  `researcher` each, in parallel. Each later `/quorum:map <slug>` claims the first ticket on the frontier, resolves
  it with you, adds a line to **Decisions so far**, and stops; `--revise` reopens a decision and lists what rested on
  it. Once nothing is left to decide, it writes `tasks.md`: the destination as Quorum tasks, vertical slices with
  their tiers, their order, and the decisions they rest on. If an idea fits one task, it says so and writes nothing.
  The idea comes from Matt Pocock's [wayfinder](https://github.com/mattpocock/skills) skill.
- **Quorum's agents work the map.** A grilling ticket about the code or a dependency first gets a `researcher` in
  a new facts-only mode (what the code does, what the docs say, the constraints; no recommendation). A weighty
  research ticket gets a deep research, with its claims checked against their sources. Before a grilling or
  prototype decision is recorded, the `spec-reviewer` checks it against the code and the map's earlier decisions, in
  a new decision mode. The task breakdown is reviewed in a new map mode by the `code-reviewer` (Architecture, Security
  & Drift Hunter), the `pattern-auditor`, and for HIGH tasks the `security-reviewer`, then voted on by the
  `verifier-voter`, before you approve it.
- **`/quorum:spec-and-eval --from-map <map> <n>`** starts a map's task once the tasks it waits on have merged. It
  saves the decisions the task rests on to `decisions.md`, writes them into the requirements and non-goals, and
  doesn't ask again what the map decided; the spec reviewers and the planner read them too. `state.md` records `map`
  and `map_task`. **`/quorum:run --map <map>`** starts the next ready task and takes it through every stage.
- **A map guard.** `hooks/map-guard.sh` keeps a map session from building: it blocks edits to the repo outside
  `.tasks/`, Bash writes into it, commits and pushes, and `quorum-branch start`. It applies only to the session
  that's working on a map.
- **`bin/quorum-map`** keeps a map without a model: tickets, blocking edges (refusing cycles), the frontier,
  claims, resolutions and the map's index, out-of-scope rulings, reopening, the task graph, and `check`, which
  reports a broken map. Only the user can answer a `grilling` or `prototype` ticket: `resolve` refuses one the agent
  answered.
- **Grilling, wherever a decision is yours.** A new model-invocable `grilling` skill asks in rounds: every question
  that can be asked now, each with a recommended answer, nothing the code or an earlier answer settles. The spec
  asks follow-up rounds when the answers open new questions, asks the approach and the research's assumptions to
  confirm as a round, and sends a spec-review finding only you can settle to you before changing the spec. Plan
  approval asks the plan's open questions instead of leaving them to the builder. A redesign grills what the chosen
  option leaves open, and `/quorum:research` offers a round on its assumptions.
- **`/quorum:retro`**, after Matt Pocock's `retro` skill. It looks back over a task, a map, a session, or every task
  since a date (`--since`), and finds what the next build should do differently: checks to wire in or add, review
  rules, `CLAUDE.md` pointers, broken commands, steering lines that do nothing, what agents couldn't see, and Quorum
  settings worth changing. It reads Quorum's records and the session logs, ranks what it finds most severe first,
  applies only what you pick (in `codify-lesson`'s cheapest-form order), and saves the retro to
  `.tasks/retro-<date>/` so the next one doesn't propose a declined idea again. A new `bin/quorum-session` finds a
  session's log and summarizes it as data (calls per tool, subagents, failed calls, hook blocks, files reread, long
  searches), never its content.
- **Merge danger in the PR draft.** The PR writer ends the description with a one-way or two-way door call and the
  blast radius.
- **Wide refactors expand, then contract.** The planner plans a rename or retype that would break every caller at
  once as expand–contract steps, each leaving the checks passing.
- **`/quorum:codify-lesson` looks at the environment too.** It first offers to wire in a check the repo already has
  but `verify-completion.sh` doesn't run, and offers a one-line pointer in `CLAUDE.md` when an agent couldn't find
  something. `--audit` also lists steering lines that do nothing: rules a check now enforces, lines that restate any
  agent's defaults, and pointers to files that are gone.
- **`quorum-branch is-merged <slug>`** tells whether a task's work merged, with or without a worktree; `merged` uses
  it.

### Changed

- **The README is reorganized** around what you have in front of you: a short quick start with a "where to start"
  table, how a task moves through the stages, a new diagram of a map's flow from a problem to merged code, then
  running a task, what comes before a task (research and maps), reviewing any diff, where Quorum asks you, and
  learning from mistakes. A commands table lists every command and its options, and the `.tasks/` tree shows maps,
  research, reviews, and retros. The run diagram shows the spec's follow-up rounds and the plan's open questions.

## 0.10.0 (2026-11-11)

### Added

- **The checks can't be weakened during a task.** A new hook, `protect-checks.sh`, applies while a task is
  `BUILDING` or `IN_REVIEW`, to the builder and the main session alike. It blocks:
  - edits to the task's own `rd.md` and `eval.md` (what the prover holds it to) once its build has started,
    `verify-completion.sh`,
    `.claude/settings*.json`, CI configs, commit hooks, and the usual test, lint,
    type-check, and format configs, whether by `Edit` or `Write` or by a Bash redirect, `tee`, `cp`, `mv`, `rm`, or
    `sed -i`;
  - `git commit --no-verify`, `-n`, and commits with `core.hooksPath` set.

  A change the task needs goes in `plan.md`'s new **Checks changes** section. Approving the plan unlocks those files
  (`unlocked` in `state.md`), and `--yes` never approves a plan that has any. Otherwise only the user can unlock a
  file, by running `! quorum-state push unlocked <path>`; the hook blocks Claude from running it. The new
  `protected_paths` option, or `protected_paths` in `.claude/quorum.json`, adds the repo's own.
- **A secret guard, in every session.** `secret-guard.sh` blocks reading `.env` and other credential files, with
  `Read`, `Grep`, or a reading command. It also blocks a `git commit` whose new lines hold an AWS, GitHub, Slack,
  Stripe, Google, Anthropic, or OpenAI key, a private key, or a quoted password or token. It names the file, line,
  and kind, never the value. `quorum: allow-secret` on a line passes a fake value; the `secret_guard` option turns
  the guard off. The new `quorum-secrets` helper does the matching.
- **Review rounds fail closed.** A reviewer whose reply is empty, has no `Summary:` line, or fails
  `quorum-findings check` is started once more. If it fails again, the round stops without converging, and the next
  run reviews that round again. `/quorum:review` marks the run `INTERRUPTED`.
- **Findings outside the diff are dropped before the voter.** `quorum-findings scope RANGE` keeps a finding only if
  its file changed and its line is within 3 lines of a changed one, and not on a lint-ignore comment. It always keeps
  `[PRE-EXISTING]` findings and ones citing `.tasks/`. The voter reads `in-scope.md`; `out-of-scope.md` lists each
  drop with its reason, and the report shows them.

- **A verdict for every requirement.** The final proof gives each requirement in `rd.md` a verdict:
  - **MET** needs evidence: its checks pass, and the `file:line` that does the work is substantive and wired in,
    not a stub.
  - **PARTIAL**, **MISSING**, and **CONTRADICTS** count as failures.

  It also lists **Unrequested** code. `quorum-state` refuses `READY` and `AWAITING-HUMAN` until every requirement
  is MET. An unmet one goes back to the review loop as a pending `[IMPORTANT]` finding ("Unmet requirement"),
  under the round cap. The dashboard's Requirements section shows each verdict with its evidence, and the PR
  writer uses them.
- **Deep research, and research before a task.**
  - **`/quorum:research <question>`** researches without creating a task, in `.tasks/research-<slug>/`. Its
    report adds **Viability** and **Candidate tasks**, and `/quorum:spec-and-eval --from-research <slug> <n>`
    starts a task from one. For runtime questions, it first asks which connected tools to gather evidence from.
  - **Inside a task,** `--deep-research [quick|standard|deep]` on `spec-and-eval` and `run` does the same
    research in place of the single researcher.
  - **How it runs:** the main thread leads. You approve its sub-questions, each with a lens: repo precedent,
    official docs, alternatives, or counter-evidence. Researchers then work in parallel under tool-call budgets,
    each writing its own findings file; a hook keeps the researcher's new `Write` inside the research folders.
  - **Every claim carries its evidence:** `VERIFIED` with `path:line @ sha`, `CITED` with the quote, the URL, the
    date, and the version, or `ASSUMED`. The new `quorum-research-check` re-finds repo quotes. The new
    `source-verifier` agent reopens only the pages that matter and drops what they don't say. Assumptions go to
    you.
  - **The report:** at most one gap round, then a report in the usual format, plus **Assumptions to confirm** and
    **Remaining gaps**.
  - **Measured:** `state.md`'s new `research_decision` records whether research changed the spec.
  - **The secret guard checks web queries.** `secret-guard.sh` now blocks a WebSearch query or a WebFetch URL that
    holds a secret (`quorum-secrets text`). A probe confirmed plugin hooks see a subagent's WebSearch.
- **Large plans are built a step at a time.** A plan with 4 or more steps (not on the fast path) gets a fresh builder
  per step, each starting from the last step's commit and leaving the checks passing. `state.md`'s new
  `built_steps` records each step as it's built, so a cut-off build or a new session resumes at the next step (the
  new `quorum-plan` reads the plan's steps). The planner writes steps that stand alone, and marks mechanical ones,
  which the new `mechanical_model` option can send to a cheaper model. The dashboard shows "Build 2/5". The review
  loop still reviews the whole branch.
- **Plans learn from earlier tasks.** `quorum-lessons history` gathers what other tasks in the repo learned:
  - the learned rules;
  - halted tasks' `## Post-mortem` blocks;
  - blind-test blockers the triage marked `CAUSED`;
  - disputes the voter upheld;
  - Pattern Categories that kept coming back.

  The spec and plan stages save it as `history.md`. The researcher weighs it, and the plan's new `## Lessons`
  section names each lesson that applies and the step that answers it.
- **`codify-lesson` picks the cheapest form that stops the repeat:** a regression test, a lint rule, a **pattern
  rule**, and only then a line in `REVIEW.md`. A test or lint rule becomes a `/quorum:run --fast` task. A pattern
  rule is a glob, a regex, and a message (`quorum-learned-rule pattern add`, in `.claude/quorum.json`); while a task
  builds or is in review, `protect-checks.sh` blocks an Edit or Write that adds matching code to a matching file.
- **Stale rules can be retired.** Reviewers and the voter quote the learned rules they apply
  (`learned rule: "..."`). `quorum-learned-rule audit` reports each rule's age and last citation, and
  `/quorum:codify-lesson --audit` offers to remove rules no review has cited in 90 days, with your yes
  (`quorum-learned-rule remove`).
- **A bugfix path, `--bug`,** on `/quorum:run` and `/quorum:spec-and-eval`:
  - The spec reproduces the bug on the current code before anything else, and asks for what's missing if it
    can't.
  - `rd.md` gets a `## The bug` section, and the reproduction becomes `eval.md` row 1, with row 1b showing it
    fails without the fix.
  - The task records `bug: true` and builds on `fix/<slug>`.
  - The final proof adds `Bug: VERIFIED`, `PARTIAL`, or `FAILED`, and `quorum-validate proof` accepts only
    VERIFIED.
  - A LOW bug can take the fast path. When a request reads like a bug, the proposal offers this path.
- **Habits inside a build.**
  - A new model-invocable `debugging` skill: reproduce, read the whole error, check what changed, and name the root
    cause with evidence before any fix. The builder uses it when a check fails, and the Stop hook's messages point
    to it.
  - The builder writes each new test first and shows it failing before the code.
  - The builder checks every finding against the code, and disputes a wrong one with evidence. The voter rechecks
    disputes (`disputes.md`), the builder fixes the ones the voter keeps, and an upheld dispute counts toward
    lessons.
  - A fourth law, **root cause before fixes**, joins the three in every session.
- **Fewer questions at the spec stage.** `spec-and-eval` asks why the change is wanted only when the request
  doesn't say. It then states the slug, tier, research choice, docs, and (for LOW) the fast path as one proposal,
  and asks once, together with any open design questions. It no longer asks about each one in turn. A HIGH tier
  now needs your yes even with `--yes` in `/quorum:spec-and-eval` too, as it already did in `/quorum:run`. In the
  `spec-asks-once` eval, the process questions went from three (slug and tier, docs, models) to one confirmation of
  the proposal, with the models asked only the first time in a repo. The design questions beside it stay, since
  their answers change what gets built.
- **Model choices are remembered per repo.** Once answered, they're saved in `.claude/quorum.json` with the new
  `quorum-config` helper, and later tasks don't ask. `--models` asks again, and a repo's remembered choice wins over
  the plugin options.
- **`quorum-validate`, a lint for the spec, the plan, and the proof.**
  - `spec`: every requirement has an `eval.md` row, and every row names a requirement, a command, and what passing
    looks like; vague words are warnings.
  - `plan`: every step names the requirements it serves, and every requirement has a step.
  - `proof`: every requirement is MET with evidence.

  `spec-and-eval` runs it before the spec reviewers, and `plan` before the plan reviewers.

### Fixed

- **A spec's checks are tried before they're locked.** The spec stage now runs every `eval.md` command once on the
  current code. A command may fail, since nothing is built yet, but it must run, so a broken row is fixed while
  `eval.md` can still change. `quorum-validate spec` rejects `grep -P`, which macOS grep lacks, and warns on
  `mktemp` and `timeout`. Temporary files go under `.tasks/<slug>/tmp/`.
- **`\|` in an `eval.md` table cell is a `|`.** The prover runs it that way, and `quorum-validate` and the
  dashboard no longer split the cell there.
- **A LOW task without `--fast` gets its spec reviewers again.** The spec steps' fast-path rule didn't name its
  condition, and a `/quorum:run --yes` on a LOW task read it as its own and skipped both spec reviewers. The steps
  now say a task is on the fast path only with `--fast`. `run-low-to-ready` checks that the reviewers ran, and
  `run-fast-low` that none did.
- **`quorum-state log` no longer hangs** when given its text as arguments. It read only stdin, which an agent's
  shell keeps open. Arguments now take precedence, with `\n` read as a newline.
- **When a round has nothing in scope to vote on**, the steps now say so: `survivors.md` gets the empty summary, and
  the voter isn't started.

## 0.9.0 (2026-11-10)

### Added

- **A worktree per task, and more than one task at a time.** `/quorum:build --worktree`, `/quorum:run --worktree`,
  or the new **A worktree per task** option (`worktrees`, off by default) checks the task's branch out in its own
  git worktree at `.claude/worktrees/<slug>`, runs the repo's setup command there, and moves the session in. The
  stages after the build work there, and the main working tree stays free for other tasks.
  - The task's folder moves into its worktree, because Claude Code lets a session it moved into a worktree write only
    inside it. The main working tree's `.tasks/<slug>` links to it, so everything else still finds the task there.
    Git sees neither.
  - `quorum-active-task` resolves the task from the worktree you're in. `--code` prints that working tree,
    `--main` prints the main one, and `--list` lists every task.
  - The Stop hook runs the task's worktree's checks.
  - The blind-test marker is now per task (`.tasks/<slug>/.blind-mode-active`), so one task's blind test doesn't
    blind another's sessions.
  - The PR hook records the PR on the worktree's task.
  - `quorum-state` records the task's `worktree`, and checks the proof against its HEAD.
  - `quorum-branch remove` (which moves the task's folder back first) and `quorum-branch merged` handle cleanup:
    once a task's work merges, the next task Quorum starts offers to remove its worktree.
  - The dashboard shows the task of the worktree you're in, and lists the repo's other unfinished tasks.
- **When the host has no `EnterWorktree`** (plugin evals don't offer it), the build removes the new worktree, says
  why, and builds in place.
- **A setup command.** `quorum-detect-stack` proposes one from the lockfile (for example `pnpm install
  --frozen-lockfile`, `npm ci`, `uv sync`), and `/quorum:init-pipeline` records it as **Setup** in `CLAUDE.md`'s
  Verification Commands. It also says that worktrees need the bootstrap files committed.

### Fixed

- **`git worktree add` in Claude Code's macOS sandbox.** git starts some subcommands as child processes found on
  PATH, and there they hit Apple's broken launcher even when `quorum-git` ran a real git. `quorum-git` now puts the
  plugin's `libexec/git`, which runs the same real git, first on PATH.

## 0.8.0 (2026-11-10)

### Added

- **`/quorum:run --fast`, a fast path for LOW tasks.** A short spec with no spec reviewers or mockup, no plan round
  (the task goes from spec straight to `BUILDING`), the build, a review by the Logic & Edge-Case Hunter alone, the
  proof, and the PR draft. The voter, the round cap, the Stop hook, and the proof before `READY` stay. The task
  records `fast: true` in `state.md`, so the stage commands and the dashboard (which shows the Plan stage as
  skipped) know. A task the spec puts at MEDIUM or HIGH takes the full pipeline. A new eval, `run-fast-low`, checks
  it.
- **Lessons suggest themselves.** When the review loop, the blind test, or `/quorum:review` ends, it suggests
  `/quorum:codify-lesson` for a Pattern Category the voter kept in more than one round or in another task too, the
  same false alarm dropped twice, or a blocker the blind test found that every reviewer missed. It only suggests:
  the rule is written after you say yes, as before. The new `quorum-lessons` helper finds the repeated categories.
  The planner now names the learned rules that apply to each step, so a lesson shapes the next plan too.
- **The dashboard shows the task's model choices.** The Spend section lists the reviewer and helper models the
  task chose next to the models its agents ran on, and warns when an agent ran on another one (a choice that didn't
  take); the section opens by itself while it does.
- **`/quorum:codify-lesson` learns from `/quorum:review`.** It reads a review's `run-<N>/` files and log as it reads
  a task's rounds, so a Pattern Category that keeps coming back, a false alarm the voter keeps dropping, or a kept
  finding you say is wrong can become a rule. The review's report suggests it when you say a finding was wrong.

## 0.7.0 (2026-11-10)

### Added

- **The dashboard shows `/quorum:review`.** The review this session is running gets a card in the pane: what it
  reviews, its tier and range, each reviewer's progress, the voter and the findings it kept, and the builder while
  `--fix` runs. Beside an active task the card goes under the Now card and the band adds one dim line for it, so the
  task stays in front; with no task, the band shows the review instead.
- **A Reviews section in the pane** keeps the last few reviews after they finish, newest first: each one's status,
  tier, runs, what its latest run kept, and when. A row opens to its range and kept findings, each with a copy
  button. It starts folded beside a task, and open when there's none.
- **Interrupted reviews are marked `INTERRUPTED`.** A review now records the session running it (`session` in its
  `state.md`). When `/quorum:review`, `/quorum:build`, or `/quorum:review-loop` starts, the new `quorum-reviews
  heal` marks any review that session left unfinished, and a review being run again, as `INTERRUPTED`, and logs
  which run stopped. The dashboard shows a review still running in another session as "running elsewhere or
  interrupted", since only that session can tell.

### Fixed

- **A `--fix` that was interrupted no longer takes over later builders.** It left `.tasks/.review-fix-active`
  behind, and the Stop hook checked the next `quorum:builder`, a task's included, against that review: its failures
  counted on the review, and the task never escalated. The marker now names the session that wrote it, and the hook
  ignores it in any other session or once its review isn't `FIXING`. `quorum-reviews heal` also removes one that's
  left over.

## 0.6.0 (2026-11-09)

### Changed

- **The dashboard pane is redesigned** as two cards and a list of sections that fold. A task card holds the title
  (with the ticket id to the right), goal, status, a stepper through the stages, and the PR as a link with a copy
  button; a Now card, its border amber when the task waits on you and red when it's stuck, holds what the stage is
  doing and each finding the voter kept, with a severity badge, its `file:line` and a copy button, and its confidence.
  Requirements, Checks (with PASS, FAIL, and SKIP badges), Review rounds, Spend, and Other agents fold to one row each
  and open on a click; a section opens by itself while it holds a problem, so a fold never hides one. Rows and cards
  highlight under the pointer where the surface has one. The separate Stages list is gone: the stepper and one line of
  stage details replace it.

- **The band above the prompt** is one row in order of importance: a status badge colored by whose move it is,
  the task and risk, a dot per stage with the current one named, the round's progress, anything wrong in red, and
  the Next and Dashboard buttons. A narrow terminal keeps the badge, dots, first problem, and buttons.
- **No status line under the prompt any more.** It repeated what the band above the prompt shows; Quorum clears one
  an earlier version left.
- There's a blank line between the pane's folding sections.

### Added

- **▶ Next** in the dashboard's band and pane: a button that puts the next Quorum command in the prompt, for you to send, change, or
  add to, keeping anything you'd typed after it. It never sends the command.

## 0.5.0 (2026-11-09)

### Added

- **`/quorum:run`: the whole pipeline in one command.** It starts a task from a request, or continues the active
  one from its status, and follows each stage's own steps in order: spec, plan, build, simplify, review loop, blind
  test, PR draft. It stops only where you must decide (the slug, tier, and research; the models; docs; mockup
  sign-off; plan approval; a halt; the human review), and `--yes` never skips a HIGH task's tier or plan approval.
  `--until <stage>` stops it early. It never pushes, opens, or merges a PR, and keeps the chat to one line per
  stage.

- **`/quorum:review`: Quorum's reviewers on any diff,** with no task, spec, plan, or bootstrap. It reviews the
  current branch, a GitHub PR, or a git range against the PR's description or the commit messages; proposes a risk
  tier you confirm, which picks the reviewers as the review loop does (plus the security reviewer for HIGH); runs the
  voter; and reports the kept findings by tag and confidence, with what the voter dropped. `--comment` posts the kept
  `[IMPORTANT]` findings as a GitHub review after you approve every comment. `--fix` has the builder fix them in one
  commit, with the SubagentStop hook checking its work through a new `.tasks/.review-fix-active` marker. Each review
  keeps its runs in `.tasks/review-<id>/`; without `REVIEW.md` it uses the template's general rules.
- `quorum-state`: `kind` and `range` keys and `REVIEWING`, `FIXING`, and `REVIEWED` statuses for a review's state.
- The reviewers, the voter, and the builder have a "Standalone review" mode for prompts with no task spec.
- Eval case `review-standalone-finds-bug`; the near-miss case now also fails if an ordinary request starts
  `/quorum:review`, `/quorum:plan`, or `/quorum:pr-draft`.

- **Choose the models for a task's agents at runtime.** `/quorum:spec-and-eval` asks which model the reviewers use
  (the spec, plan, code, accessibility, and security reviewers, and the voter) and which the helpers use (the PR
  writer and the friction triager). The choices come from the models Claude Code offers at the time, not a list in
  the plugin, so they keep up as models change. The answers are saved in `state.md` (`reviewer_model`,
  `helper_model`) and every later command passes them on. `--models` on `spec-and-eval`, `plan`, `review-loop`,
  `blind-test`, or `pr-draft` asks again. The `reviewer_model` and `helper_model` plugin options (default `ask`)
  set a default and skip the question. The rules are in `skills/pipeline-laws/models.md`.
- **Confidence on every finding.** Reviewers add `Confidence: <0-100>` under each finding. The voter checks the least
  confident findings hardest, never keeps or drops one on its score alone, and replaces the score with its own after
  checking. `quorum-findings cap` keeps the most confident nits instead of the first ones, and
  `quorum-findings check` refuses a score outside 0-100. Findings without a score still parse.
- **What the agents cost, on the dashboard.** A **Spend** section shows how many Quorum agents ran since the last
  `/quorum:*` command, their input (and cached) and output tokens, summed from each request they made, and how many
  ran on each model. Other agents show their own token counts.

### Changed

- Each stage command (`spec-and-eval`, `plan`, `build`, `simplify-diff`, `review-loop`, `blind-test`, `pr-draft`)
  keeps its instructions in `skills/<stage>/steps.md`, which `/quorum:run` follows too. Its `SKILL.md` gives the
  values the steps use. The commands behave as before.

### Fixed

- The status line and toasts said "Quorum" twice (`quorum: Quorum · csv-export · …`): Claude Code already draws
  them under the plugin's name. They now start with the task's slug.
- Quorum's helpers (`quorum-branch`, `quorum-state`, `quorum-active-task`, the session hook) failed where a sandbox
  hides the real git behind Apple's `/usr/bin/git` launcher, and `quorum-state` then skipped its check that the
  proof ran at HEAD. A new `quorum-git` runs git, falling back to a real git by full path; the helpers go through it,
  and the orchestrating skills use it when `git` fails.
- `/quorum:pr-draft` refused a proof with only skipped checks, which `quorum-state` accepts for `READY`, so a
  finished task couldn't get its PR drafted. It now accepts them and has the PR list them as not run.
- Specs wrote eval checks with `rg`, which many machines lack, so they were skipped. They now use `grep` unless the
  repo already uses ripgrep.
- The docs auditor's row in the review loop's reviewer table had lost its indent, which could break the table.

## 0.4.0 (2026-11-09)

### Added

- **A dashboard for the active task**, drawn in the Claude Code screen by a hooks module (`hooks/dashboard/`). It
  only reads `.tasks/`, and `claude -p`, cloud sessions, and the VS Code chat panel work as before without it.
  - A status line (`Quorum · csv-export · IN_REVIEW · MEDIUM · round 2/3`) and a stage rail above the prompt with
    `reviewers 3/4 · checks 6/7`, the next command, and a **Dashboard** button.
  - A pane that opens by itself when a session starts on a task or a `/quorum:*` command runs; `/quorum-dashboard`
    shows or hides it. It shows the task's title and goal from `rd.md`; **Now**, what the current stage is doing
    (each spec, plan, or code reviewer of the round as waiting, running with its time, or done with its findings,
    then the voter's result; the builder and prover; the blind test's reports); each requirement with whether its
    `eval.md` checks pass, and the non-goals; **Checks**, every `eval.md` row against the latest proof; the stages,
    the review rounds, and other Quorum agents.
  - Toasts when a task converges, halts, escalates, or is ready for you.
  - Once a task is `READY` or `AWAITING-HUMAN`, its PR from GitHub (`gh`), open, merged, or closed, with its link.
  - Honest gaps: a proof older than HEAD is flagged as possibly out of date; a missing proof is named; and when only
    the round log says the checks passed, they show a muted "reported passing" mark rather than a proven one.
- `assets/src/dashboard-demo.sh` builds a demo repo with one task at code review, blind test, or `AWAITING-HUMAN`,
  for seeing the dashboard without a real task. The README's dashboard screenshots come from it.
- CI runs the dashboard's tests (`claude plugin test .`).

### Changed

- `quorum-state` refuses `READY` and `AWAITING-HUMAN` unless `.tasks/<slug>/proof-final.md` exists, names the
  commit at HEAD, and has no failed check (`Result: ALL PASS` or only skipped checks). A task could reach the end
  with its checks summarized in the round log and no saved proof, which `/quorum:pr-draft` then needs. Tasks already
  at `READY` or `AWAITING-HUMAN` keep their status; one still in progress needs the prover's `proof-final.md`, at
  its final commit, before it finishes.
- `state.md` has a `pr` field: the task's pull request URL. A new PostToolUse hook, `record-pr.sh`, sets it when
  `gh pr create` runs in the session and prints the URL; `/quorum:pr-draft` records a PR the branch already has,
  and tells you how to record one opened another way.

## 0.3.0 (2026-11-09)

### Added

- A planning stage, `/quorum:plan`, between the spec and the build. The new `planner` agent writes `plan.md` from the
  spec: the files to change, the existing code to reuse, the tests and why each fails without the change, the docs,
  and for UI work the accessibility approach and for risky work the security checks. The review loop's reviewers
  (logic, architecture, patterns, docs, tests, a11y, and for HIGH the security reviewer) check the plan in plan
  mode, the voter drops false alarms, and the planner revises, for up to 2 rounds. You approve the plan before
  `/quorum:build` runs.
- The builder follows `plan.md` and notes any deviation under its `## Deviations`. In the review loop, code that
  skips or changes a planned step without a deviation note is an `[IMPORTANT]` "Plan drift" finding.
- `quorum-state`: a `PLANNING` status and `plan_rounds` and `plan_approved` fields.
- Eval cases for the planner, the pattern auditor in plan mode, and plan drift in code review; `make.sh --money`
  adds a helper to the fixture app for them.

### Changed

- `/quorum:spec-and-eval` ends in `PLANNING`, and mockup sign-off moved from `/quorum:build` to `/quorum:plan`.
  `/quorum:build` needs an approved plan.
- Stages are renumbered for the new stage 2: build is 3, the review loop 4–5, security and blind test 6, codify 7,
  and the human gate 8. The README's diagrams and animations show the plan stage.
- README tagline, the Why section, and the plugin and marketplace descriptions now describe the whole pipeline,
  from reviewed specs and plans to proof, not only the review loop.
- The tier tables in `spec-and-eval` and `pipeline-laws` gave MEDIUM and HIGH 2 reviewers; they now say 4–6
  (4–7 with security), with plan review.

### Fixed

- `evals/run.sh` ran the evals with the `bin/` helpers of an installed copy of Quorum when the calling session had
  one on PATH, so helper changes went untested. It now puts the working tree's `bin/` first.
- Plan-mode reviewers must cite `plan.md` by line, as `quorum-findings check` requires.

## 0.2.0 (2026-11-09)

### Added

- `researcher` agent: before the spec, finds repo precedent and compares two or three approaches using the
  official docs for the versions the repo pins, with sources. Runs for MEDIUM and HIGH tasks in
  `/quorum:spec-and-eval` (`--research` for LOW, `--no-research` to skip).
- `spec-reviewer` agent, with Feasibility Critic and Spec Improver personas, reviews `rd.md` and `eval.md` against
  the code before any build. `[IMPORTANT]` spec findings are fixed before `/quorum:build`.
- `prover` agent: runs `verify-completion.sh` and every `eval.md` row (fail-before-fix rows in a temporary
  worktree) and reports each with its output. `/quorum:build` and both Stage 7 summaries use it, saving
  `proof-build.md` and `proof-final.md`.
- `pattern-auditor` agent: a review-loop reviewer for MEDIUM and HIGH tasks that flags reinvented helpers, broken
  conventions, and broken repo rules, citing the precedent each one breaks.
- `docs-auditor` agent: a review-loop reviewer for MEDIUM and HIGH tasks (and any task that changes docs) that
  finds internal docs the change made wrong or left missing, and lists linked docs outside the repo for a human.
  The Spec Improver also checks that the spec names docs to update.
- `/quorum:spec-and-eval` asks, for a new feature, whether the task should create or update docs, offering the
  places the repo documents similar features. Chosen docs become `**Docs:**` requirements with eval rows; a no
  becomes a non-goal the docs auditor respects.
- `a11y-auditor` agent: WCAG 2.2 A and AA. Diff mode runs in the review loop when UI files change; live mode runs
  in `/quorum:blind-test` with axe and a keyboard pass. Lists what needs a human.
- Test Adequacy Hunter persona for `code-reviewer`, used when the diff changes tests.
- `friction-triager` agent: sorts blind-test friction into caused, related, data gap, and unrelated. Caused items
  block like blind-test blockers; the others come with follow-up drafts.
- `/quorum:pr-draft` and the `pr-writer` agent: a PR description from the spec, state log, and proof, plus the
  commits that must not ship.

- README: an agent map, a review-loop diagram, and risk-tier cards, as light and dark SVGs drawn by
  `assets/src/diagrams.py`, in place of the stage and tier tables and the review-loop animation (which showed only
  two reviewers).
- README: the Swiss cheese animation is now an animated SVG in the same style, at 19 KB instead of about 960 KB. It
  shows seven layers, including spec review and checks and proof, moves smoothly, and holds still for viewers who
  ask for reduced motion.
- README: the stages animation is also an animated SVG now, following one task through every stage, including the
  two times a stage sends work back. With that, every README visual comes from `assets/src/diagrams.py`. The tier cards correct the reviewer counts (MEDIUM and HIGH get 4 to 6, not 2).
- README reorganized: reference tables (agents, configuration, repository layout) are collapsible, guardrails and
  known limits are one line each, and development material moved to the new `CONTRIBUTING.md`.

### Tests

- An eval case for each new agent and persona, on the sales-app fixture (`make.sh --hollow-fix` adds a fix whose
  test passes on the old code). The risk-tier cases now allow the `Agent` tool and pass `--no-research`, and the
  MEDIUM case checks for a `**Docs:**` requirement. Their "has commands" grader accepts any table row with a code
  span, not only a cell that holds exactly one command.
- `evals/run.sh` runs the suite with one fixed set of options. CI now also shellchecks the eval scripts.

### Fixed

- In Claude Code's macOS sandbox, `git` resolves to Apple's launcher, which can't run there, and `git worktree add`
  fails even with Homebrew's git because it starts a second git process. The prover now creates worktrees with
  `--no-checkout` and checks out in a separate step, and every agent that uses git (builder, prover, reviewers,
  auditors, triager, PR writer) calls git by full path when the launcher fails.
- The researcher sometimes answered library questions from memory without opening the docs. It now checks every
  library or API claim against the official docs for the pinned version, or marks it unverified.
- The PR writer added a "Generated with Claude Code" line to descriptions. It now adds no attribution lines.
- The blind user sometimes listed the project's folders, which the source guard blocks, making
  `blind-user-no-source` flaky. Its prompt now says to work from the app's help, output, and README.

## 0.1.1 (2026-10-30)

### Added

- README animations of the Swiss cheese layers, a task moving through the stages, and the review loop, in
  light and dark versions (`assets/`).

### Fixed

- `/quorum:review-loop` kept only the capped findings in `survivors.md`, losing the voter's `DROP` lines that
  `/quorum:codify-lesson` reads. The voter's full reply is now saved as `votes.md`.
- The blind-user agent could read `.tasks/` (review findings cite `file:line`), `CLAUDE.md`, and `REVIEW.md`
  through the shell. The source guard now blocks them for that agent; lockfile-only blind mode still allows `.tasks/`.

## 0.1.0 (2026-10-30)

First release.

### Added

- Plugin and marketplace manifests, with `userConfig` options for rounds, nit cap, Stop-hook checks, timeouts, the
  MEDIUM security pass, and the blind-test block lists.
- `quorum-active-task`: finds the current task from a `feat/<slug>` or `fix/<slug>` branch or `.tasks/.active`,
  and sets or clears `.tasks/.active`.
- `quorum-state`: reads and updates the frontmatter of `.tasks/<slug>/state.md`, validating statuses, risk tiers,
  and counters.
- SessionStart hook that adds Quorum's three universal laws to every session and suggests `/quorum:init-pipeline`
  in repos without a `REVIEW.md`.
- `pipeline-laws` skill: the full laws and a map of which stage comes next.
- `/quorum:init-pipeline`: detects the stack, confirms the fast checks with you, adds a Verification Commands
  section to `CLAUDE.md`, writes `REVIEW.md` with failure modes for Node, Python, Go, Rust, JVM, or a general
  profile, generates `.claude/hooks/verify-completion.sh`, dry-runs it, and gitignores `.tasks/`. `--yes` accepts
  the detected commands.
- `quorum-detect-stack`, `quorum-render-review`, and `quorum-render-verify` helpers behind it.
- Stop and SubagentStop hook (builder only) that blocks "done" while a task is `BUILDING`, `IN_REVIEW`, or
  `ESCALATED` and its checks fail. After 3 failures in a row it lets the stop through, marks the task `ESCALATED`,
  and warns you; the next pass restores the previous status. Checks time out after `verify_timeout_s`.
- `/quorum:spec-and-eval`: names the task, classifies its risk tier, writes `rd.md` (with a one-step rollback plan)
  and `eval.md` (runnable checks and edge cases), creates `state.md`, and for UI work writes a self-contained
  `mockup.html` and stops for sign-off. `--redesign <slug>` restarts a `HALTED` task, keeping its history.
- `/quorum:build`: records mockup sign-off, creates `feat/<slug>` or `fix/<slug>`, records `base_sha`, and runs
  the new `builder` agent.
- `/quorum:simplify-diff`: removes debug output, dead code, and unrelated changes from the task's diff, re-runs
  the checks, and commits.
- `/quorum:review-loop`: starts fresh-context `code-reviewer` agents in parallel (one for LOW, two personas for
  MEDIUM and HIGH) on only the new lines, has the `verifier-voter` drop false alarms and enforce the nit cap, and
  sends surviving findings to the builder by Pattern Category, for up to `max_rounds`. Ends `CONVERGED`, or
  `HALTED` with a post-mortem and two redesign options. LOW tasks get the Stage 7 summary and end `READY`.
- `code-reviewer` and `verifier-voter` agents.
- `/quorum:blind-test`: for MEDIUM and HIGH tasks, runs the new `security-reviewer` (HIGH, or MEDIUM with
  `security_on_medium`), then the new `blind-user` agent, which tries the task's goal through the running app
  with no access to the source. Problems go to `pending_findings` for `/quorum:review-loop` to fix first; a
  second failing run ends `HALTED`. A clean run prints the Stage 7 summary and ends `AWAITING-HUMAN`.
- PreToolUse source guard: in blind mode (the `quorum:blind-user` agent, or while `.tasks/.blind-mode-active`
  exists) blocks reads of source files and folders through Read, Grep, Glob, and reading shell commands, while
  still allowing the app to run. Block lists are plugin options, overridable in `.claude/quorum.json`.
- `/quorum:codify-lesson`: proposes one rule from a task's repeated findings, false alarms, or blind-test
  blockers, and writes it to `REVIEW.md` section 6 only after you confirm. `quorum-learned-rule` adds and lists
  those rules.
- The Stop hook lets the main session stop while a task has pending findings (they're queued for the builder,
  whose own check still applies).
- `quorum-findings`: counts findings by tag, applies the nit cap, and extracts `[IMPORTANT]` findings and their
  Pattern Categories. `quorum-state log` appends to a task's round log.
- `quorum-branch`: default branch, task branch creation, the diff range to review, and round SHAs.
- bats tests for the helpers and hooks, fixture repos for each stack, and CI that runs them with shellcheck and `claude plugin validate --strict`.
