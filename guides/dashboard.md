# The dashboard

[← Back to the README](../README.md)

While a task is active, Quorum shows where it is without you asking:

<p align="center">
  <img src="../assets/dashboard-review.png" alt="Claude Code with the Quorum dashboard docked on the right, for the task csv-export mid-review. From the top: the Map card for the map it came from; the Task card at IN_REVIEW, Review round 2 of 3, with 2 findings awaiting re-review and 1 nit; the Now card with the round's reviewers (logic clean, architecture with a nit) and the verifier's round 1 vote, the folded Plan steps row and the file tree, where app/report.py holds a security finding; a Next button for /quorum:review-loop; and Requirements open at 3 of 4 met, with R1 unmet. Above the prompt, the band, with 1 check failing in red." width="880">
</p>
<p align="center">
  <img src="../assets/dashboard-done.png" alt="The same task finished, at AWAITING-HUMAN with PR #42. The Map card's Tasks list is open, with task 1 your move, task 2 after task 1, and task 3 ready. The Now card's border is amber because the task waits on you, with folded rows for the blind test (run 1, reached, 0 blockers, 0 caused), Plan steps and Files, and Next: get PR #42 reviewed and merged. Below it, the folded Requirements (4 of 4 met), Checks (6 of 6 pass), Review rounds and Other tasks rows, with nothing wrong. The band shows PR #42." width="880">
</p>

<sub>Both are the demo task from `assets/src/dashboard-demo.sh` (see [CONTRIBUTING.md](../CONTRIBUTING.md)): mid-review, and
finished with its PR open.</sub>

This guide says what each part shows. Every state, mark and edge case is in the
[dashboard reference](dashboard-reference.md). The dashboard shows tasks, reviews and maps, not research. It never
holds up a turn. `claude -p`, cloud sessions and the VS Code chat panel work as before, without it.

## The band and the pane

The **band** is one row above the prompt:

| Part | Shows |
|---|---|
| Badge | What Quorum is doing, such as `building N/M`, or whose move it is, such as `approve the plan` or `ready to build`. The status is on the Task card |
| Dots | A dot per stage, with the current one by name. The current stage is marked `●` (working), `◎` (next: the stage **▶ Next** starts), `◆` (your move) or `✗` (stuck, or checks failing), and its name says more where it can, such as `Build · simplify next` or `Build · checks failing` |
| Tool words | While a Quorum command runs with no agent, the last tool call of this turn, masked, such as `Bash git status`. Dim; the first part to give way |
| Progress | Such as `Review 2/3` or `checks 24/24`; `checks stale` when the proof is stale (never for a `MERGED` task) |
| File count | `12 files`, once the band is 110 columns wide or more |
| What's wrong | In red. An unmet requirement comes first: `R3 unmet`, or `2 unmet` |
| Buttons | **▶ Next** and **Dashboard**. [During a `/quorum:run`](#during-a-quorumrun) the run's words replace Next |

The **pane** opens by itself during a task, as four tabs: `Quorum │ Plan │ Agents │ Files`. It docks beside the chat
in a wide fullscreen terminal, and sits above the prompt otherwise.

| Tab | Shows |
|---|---|
| Quorum | The Run, Map, Task and Now cards and the folds, with an Agents line and a Files line under the Now card |
| Plan | The whole plan, only while the task is PLANNING or BUILDING. See [The Plan tab](#the-plan-tab) |
| Agents | What each Quorum agent is doing, live. See [The Agents tab](#the-agents-tab) |
| Files | The task's file tree. See [The file tree](#the-file-tree) |

- **The tabs open by themselves** when a session starts and at each `/quorum:*` command, without taking the keyboard.
- **A tab you close by hand stays closed** until `/quorum-dashboard`, the **Dashboard** button or its line under the
  Now card reopens it, or a new session starts. Once you close the Quorum tab, no tab opens by itself until then.
- **`/quorum-dashboard`** opens the missing tabs, or closes every tab when all are up. The **Dashboard** button opens
  the missing tabs too, and never closes one.
- **Closing the Quorum tab** (its `✕` or ctrl+x x) closes the other three, but Plan stays while the plan question is
  open. Closing another tab closes only that tab.
- **To reach a tab,** press Shift+Tab in the shown tab. It goes to the `✕`, then to the other tabs from right to left:
  from Quorum, Files, then Agents, then Plan. Press Enter, or click the tab, to show it.
- **To close one tab,** show it, then press ctrl+x x while the keyboard is in it, or Shift+Tab to its `✕` and press
  Enter. ctrl+x tab moves the keyboard from the band into the shown tab.
- **Each tab names these keys** in a dim line: at the top of Agents and Files, at the end of Plan's header box, and
  under the Agents and Files lines on Quorum. It reads `In this tab: Shift+Tab to the tab row, then Enter to show one · ctrl+x x to close this
  tab`, and on Quorum it ends `to close the dashboard`.
- **Under 144 columns,** Claude Code may hold a tab that opens by itself and not draw it, not even its title. Run
  `/quorum-dashboard` or press **Dashboard** to show it. See the [reference](dashboard-reference.md#the-tabs).

### The badge

The badge's words fall in four groups, each with its colour:

- **Running**, in the Claude color: what Quorum is doing, such as `researching`, `plan review · round 2`,
  `building 2/4`, `reviewing · round 1`, `fixing · round 1`, `proving` or `blind test 1`.
- **Your move**, amber: `approve the plan`, `sign off the mockup`, `review the PR`, or `<stage> · paused` when a
  stage stopped before it finished.
- **Ready**, amber: `ready to plan`, `ready to build`, `ready to simplify`, `ready for review`,
  `ready for blind test` or `ready to draft PR`.
- **Stuck**, red: `halted · Review round 3`, `escalated · Build`, or `Build · checks failing`.
- A `MERGED` task reads `merged`, in green, and so does a task whose PR GitHub reports merged.
- Under 110 columns the badge has a short form, such as `build 2/4`, `approve`, `ready` or `failing`.

All the words are in the [reference](dashboard-reference.md#the-band-and-the-task-card).

### The Task card

Title, goal, status (green for `MERGED`), a stage stepper, and the PR once there is one. Once the build starts, a
footprint line sums up the change, such as `12 files · +268 −11 · 1 important · 1 nit · 1 pre`:

| Footprint text | Means |
|---|---|
| `1 important`, `1 nit`, `1 pre` | What the latest voted review round kept |
| `1 awaiting re-review` | An important finding whose file a fix changed |
| `no open findings`, `not reviewed yet` | The vote kept none; no round has voted yet |
| `as of a1b2c3d` | The list was recorded at an older commit |

From `CONVERGED` on, a requirement a current proof leaves unmet shows as `!` on the Review stage once it's finished, as
`converged with requirement 3 unmet` under the stepper, and as ` · R3 unmet` in the Now card's title.

### The Now card

What the current stage is doing: each reviewer's progress and findings, the voter's verdict, the next step, and the
plan's steps. A reviewer that runs only on some tasks (docs, tests, accessibility, security) joins the round's list
and its `reviewers 1/5` count as soon as it runs, before it replies. Its border is green once the task is `MERGED`, amber when it's your move, and red when the task is
stuck. While a question is open in the chat, it's amber, and its title starts `Now · question open`.

Under it, a line names each of the other tabs. A closed tab's line starts `closed, press to reopen`: press the tab's
name to reopen it. To show a tab that is open, press Shift+Tab to reach the tab row. A dim line under them names the
keys.

| Line | Reads |
|---|---|
| `Agents tab` | `3 running · 4 done`, plus `· 1 failed`, `· 1 stopped` or `· 1 end not seen` when there are any, or `none has run yet` |
| `Files tab` | `12 files · 1 important open`, `12 files · not reviewed yet`, or `no file has changed yet`. It adds `· 1 awaiting re-review` when a fix changed a finding's file. No task on show: no line |

**▸ Blind test** (MEDIUM and HIGH tasks, at `READY` and `AWAITING-HUMAN`) shows the last blind run, such as
`▸ Blind test  run 1 · reached · 0 blockers · 0 caused`. It's green when the run reached the goal and nothing blocks.
Otherwise it's amber, opens by itself, and puts the problem first. Press it to see each report.

| Extra text | Means |
|---|---|
| `· security 1`, `· a11y 1` | That report kept an IMPORTANT finding |
| `· 2 low` | CAUSED-LOW friction: a follow-up, never blocking |
| `no report`, `triage: no report` | The run's `blind-R.md` or `triage-R.md` is missing |

### Folding sections

A section with a problem opens by itself.

| Section | Summary |
|---|---|
| Requirements | `3 of 4 met`, and the first unmet one: `R3 Export honors DATA_FILE unmet, and 1 more`. Red when a final proof leaves one unmet |
| Checks | `24/24 pass @ eb6c1c1`, plus `· stale` when that commit isn't HEAD. A stale proof never reads as passing. A check's row ends with what the prover noted, such as `reused`; one that couldn't run on this machine reads `couldn't run here (environment)` |
| Review rounds | The plan's rounds and the code's, side by side |
| Spend | Tokens and models used; a warning when an agent ran on a model the task didn't choose (never for the builder, whose round-2 fixes run on the session's model by design) |
| Other tasks | Every other task of the repo that isn't merged: `2 stopped · 2 waiting for you · 3 more unfinished`. Open it for the stopped ones first, then the ones waiting for you, then the rest, each newest first |

### Next, toasts and reviews

- **▶ Next** puts the next command in your prompt to send or edit. It never sends it.
- **Next shows** at a ready badge, at `sign off the mockup`, on a halted task, and on a merged one.
- **Next hides** while a Quorum agent runs, while a Quorum command runs, and while Claude is working on a turn.
- **Next fills only the allowed commands:** a Quorum command, with no `--yes`, from a short list (see the
  [reference](dashboard-reference.md#the-band-and-the-task-card)). Any other command gives no Next.
- **Toasts** say when a task converges, halts, escalates, is ready for you, or is marked merged. During a run, see
  [Announcements](#announcements).
- **`/quorum:review`** gets its own card, with its reviewers, its findings tree, and the builder during `--fix`.
  Finished reviews stay in a **Reviews** section; an unfinished one is flagged as interrupted.
- **A session with no task of its own** shows the "No active Quorum task" card, with a line naming the tasks other
  sessions hold, such as `Another session is working on <slug>.` Those stay under Other tasks, and
  `quorum-active-task --set <slug>` makes one this session's. See
  [One session per task](running-a-task.md#parallel-work).

## The Plan tab

**In short:** notes save to `.tasks/<slug>/plan-notes.md`. Write them in the Plan tab before the approval question;
while the question waits, type a note as its free-text answer instead, which counts as Revise. See
[Running a task](running-a-task.md) for the rest.
- **Approve** starts the build, asking first before it drops pending notes or unlocks Checks-changes files.
- **Revise** moves your notes to `.tasks/<slug>/plan-review/round-<N>/notes.md` and sends them, with any free-text
  answer, to the planner for a revised plan.
- **Change the spec** halts the task for `/quorum:spec-and-eval --redesign <slug>`.

While a task's plan waits for you, a pane titled **Plan** shows the whole plan beside the dashboard. It writes only
`.tasks/<slug>/plan-notes.md`, while the task is PLANNING. A revised plan shows as soon as the planner saves it.

- **It opens** with the other tabs while the task is PLANNING or BUILDING, and at each question the plan skill asks,
  if the terminal is wide enough.
- **The `Plan` button** beside the **Plan steps** title adds it as a tab at any width, while the task is PLANNING or
  BUILDING. To show it, press Shift+Tab past the `✕` and the tabs to the right of Plan (Files and Agents when they're
  up), then Enter.
- **It closes** once the task leaves BUILDING (or PLANNING, for a halt), or another task or none is on show. Closing
  the Quorum tab closes it too, except while the plan question is open.

Its boxes are a header (requirements covered, open questions, and a link to `plan.html`), the ticket, the approach
and build waves with a fold per step, the criteria, Decide, top risks, and More. See the
[reference](dashboard-reference.md#the-plan-tab). With no plan steps, it reads `No plan to show yet.`

### Notes and the approval summary: details

| Item | Detail |
|---|---|
| The boxes | Each open step ends with a box labelled `Note on step <n>`; a **Notes** box after More holds `Note on the whole plan` and the count (`✎ 2 notes pending`) |
| Saving | Press Enter (`save note`). Saving a box empty removes its note. A step with a note shows `✎` |
| A failed save | A row under the box reads `note on step <n> not saved: …`, and the box keeps your text |

- **Which choices send the notes:** Revise, `Revise with them` (after Approve's `Notes` question) and `Unlock`'s
  `Revise`.
- **Notes at Approve:** with notes waiting, Approve first asks `Notes` (`Approve without your 2 notes?`).
  `Drop and approve` keeps them in the round's `notes.md` under `## Dropped at approval`. `--yes` answers neither
  `Notes` nor `Unlock`; when it approves a clean plan without asking, it keeps the notes under
  `## Not read: approved with --yes`.
- **Where notes go:** Revise and Change the spec move them to `.tasks/<slug>/plan-review/round-<N>/notes.md`, where
  N is the task's `plan_rounds`. With no answer, the task stays PLANNING and the notes stay where they are.
- **While the approval question waits,** the dialog keeps the keyboard. A click on the Plan tab or a note box does
  nothing, so write the note as the free-text answer.
- **Revise with no notes** asks in chat what to change.
- **The approval summary** above `Approve plan` shows the approach, Checks files, open questions, scope, the top risk
  and your notes. See the [reference](dashboard-reference.md#the-approval-summary).

## The Agents tab

One row per Quorum agent this session started, the last 30, newest last. With none, it reads
`No Quorum agent has run yet`.

| Line | Shows |
|---|---|
| Head | `●` running, `✓` done, `✗` failed (an error or a refusal), `!` stopped, or `•` when its end was not seen; `▸` with its log folded or `▾` unfolded, the agent's role (a reviewer's from its prompt's `Persona:`), and, after `·`, the lens a prompt's `Lens:` line gives and the stage and round its report belongs to, such as `plan r2`, `code r1`, `spec` or `blind 1`. A head that would still repeat ends `· #2` |
| Facts | Its model, time, tokens and calls, such as `sonnet · 42s · 18k tok · 7 calls`. One that didn't finish starts with why: `failed · sonnet · …` |
| Current call | While it runs, `▸ <tool> <argument>`, wrapped onto more lines when it's wide, with its 2 calls before that, dim, under it. A Bash command's leading `cd <folder> &&` (or `;`) is left out, so the command itself shows. A dim call too wide for one line keeps its start and its end, so a file name shows; the unfolded log shows its first 200 cells, wrapped |
| Time | `running 4s`, counted from the end of the step that asked for the call |
| Quiet | `quiet 95s since Bash`, amber, once a running agent has had no step and streamed nothing for 90 s. Its next step or streamed text ends it |
| Outcome | Once it ended, the first line of the report it saved, or `no report` while there is none |

- **Press a row** (click it, or Enter once it has the keyboard) to unfold its log: its last 20 calls, then its latest
  answer. Press it again to fold it.
- **Masked:** every call's argument and every answer pass the same mask as the band's tool words before the dashboard
  keeps them. Paths stay as they are.
- **Never saved:** the log lives in memory only. It's never written to a file, and it goes when its agent leaves the
  list: past the last 30, or, once the agent ended, at the next `/quorum:*` command.

See the [reference](dashboard-reference.md#the-agents-tab) for where the outcome comes from.

## During a /quorum:run

While this session is in a `/quorum:run`, the band and the pane say so, and the run's stops are
[announced](#announcements):

| State | Means |
|---|---|
| Going | The run is working, or its Quorum agents still are, and it starts the next stage itself |
| Waiting | The run asked you a question, or its turn ended and it's your move |
| Stopped | The task is `ESCALATED` or `HALTED`, or the last turn ended on an API error, a refusal or Esc. It clears when the next turn starts or the status changes |

Only this session's run shows, and nothing of it shows in a [map session](#the-map-session). An escalated run stays
on show, reading `run stopped`, until you run `/quorum:run` again, end the session, or run
`quorum-run leave <session id>`. To fix an escalated task by hand, see [Guardrails](guardrails.md): in one case the
run guard still holds.

### The band

While the run goes or waits, the run's words replace **▶ Next**. Going is in the Claude color; waiting is amber and
bold:

| Band width | Going | Waiting at a named gate | Waiting anywhere else |
|---|---|---|---|
| 110 columns or more | `autopilot · next stop: plan approval` | `autopilot · waiting for you: plan approval` | `autopilot · waiting for you` |
| 90 to 109 | `auto · next: plan approval` | `waiting: plan approval` | `waiting for you` |
| under 90 | `▸▸ plan approval` | `◆ plan approval` | `◆ waiting` |

On a narrow band the slug and stage dots go first, so you may see `◆ waiting` alone (the Task card still names the
task). A stopped run reads `run stopped`, in red (amber after Esc). Its **▶ Next** shows only at a finished stage, where
the badge reads ready, with `/quorum:run` and its `--until <stage>`; it never adds `--yes`. A `HALTED` task keeps its own Next, since
`/quorum:run` doesn't continue it.

### The Run card

A **Run card** heads the pane during a run. It says the state (`Run · autopilot · since 14:02`), the flags
(`started with --until review --yes`), and what's next or why it stopped, such as
`ESCALATED · find why the checks fail, then /quorum:run`. A timeout reads
`ESCALATED · checks timed out: raise verify_timeout_s, then /quorum:run`. Its border is amber while the run waits and
red when it stops.

### Announcements

A run you've looked away from tells you when it needs you, as a notification through Claude Code's own setting, or
a toast when Claude Code can't send one:

| The stop | The message |
|---|---|
| A question or your move, at a named gate | `csv-export: waiting for you · plan approval`, or `… · mockup sign-off` |
| The same with no gate open | `csv-export: the run is waiting for you` |
| The task halts, or escalates | `csv-export: run stopped · HALTED · see the post-mortem`, or `… · ESCALATED · find why the checks fail, then /quorum:run` (a timeout: `… · ESCALATED · checks timed out: raise verify_timeout_s, then /quorum:run`) |
| The turn dies on an API error, or is refused | `csv-export: run stopped · API error · /quorum:run continues it`, or `… · refused · …` |
| The run ends | `csv-export: run ended · AWAITING-HUMAN`, or where it stopped: `PR drafted`, `plan approved`, `spec written` |

Esc, the run's opening questions, and anything outside a run aren't announced. Stages that finish while the run goes
on are quiet toasts, such as `csv-export: CONVERGED · blind test next`.

## Maps

A [map](research-and-maps.md) shows as a **Map card** on a task started from it, and as the whole pane in a
`/quorum:map` session.

### The Map card

It sits above the Task card: the map's title, its four phases (`✓ Chart ● Tickets 2/4 in scope ○ Hand off ○ Tasks
1/3`, with `◆` amber where it waits on you), `task 1 of 3 · <request>`, and a folded `▸ Tasks  1 of 3 merged` list.
Task states refresh every couple of minutes:

| State | Word | Mark |
|---|---|---|
| merged, or stored `MERGED` | `merged` | `✓` green |
| ready | `ready` | `○` dim |
| blocked | `after task 1, 2` (the blockers not merged yet) | `○` dim |
| `DRAFT-AWAITING-VISUAL-SIGNOFF`, `READY`, `AWAITING-HUMAN` | `your move` | `◆` amber |
| `SPECCING`, `PLANNING`, `BUILDING`, `IN_REVIEW`, `CONVERGED`, `BLIND-TEST` | the status in words (`speccing`, `in review`) | `●` while an agent of the task on show runs, else `○` dim |
| `HALTED`, `ESCALATED` | `halted`, `escalated` | `✗` red |
| unknown, or no state yet | none | none |

A task row's stage dots use the band's marks. When its stage is next or its checks fail, the row's second line
names that in words, such as `Build next` or `Build, checks failing`.

### The map session

While this session works a map, the map takes the band (a ` MAP ` badge, amber when it waits on you) and the pane.
The pane shows the Map card, with the Destination and the tickets' summary; a Now card saying what the session does, such as
`◆ waiting for you · answer ticket 04`; the tickets, each with a status such as `ready` or `your answer`; then the
tasks and `▸ Decisions`. The [reference](dashboard-reference.md#the-map-session) lists every status.

## The file tree

The Files tab shows the change as one tree: what each plan step will touch, what the build has changed, and where the
review's findings land. It updates when a stage records `.tasks/<slug>/files.tsv` (see the
[reference](reference.md#filestsv)), and as [a file is edited](#the-file-being-edited). On the Quorum tab, a
**Plan steps** list (`○ 2 Export endpoint  ✗1  2 files · req 1, 2`) marks each step `✓` built, `●` being built, or
`○` not yet; press a step to light its files in the Files tab. From review on, the list folds to
`▸ Plan steps  3 of 3 built`, and after the review converges the Files tab's tree folds to
`▸ Files  7 files · +268 −11 · 1 nit · 1 pre`. Until a stage records the list, the Files tab reads
`No file has changed yet`.

A file row reads `✓ M report.py  +86 −3  s3  ✗1`:

| Column | Values |
|---|---|
| Progress | `✓` built and changed, `○` not yet, `●` being edited, `*` changed though no step names it (`unplanned`) |
| Letter | `M` modified, `A` added, `D` deleted, `R` renamed; dim while only planned |
| Lines | `+86 −3`, or `bin` for a binary file. A folder shows its rollup, `(+12 −3 · 1 open)`: the lines its files add and remove, and its open findings. A folder whose rollup is all zero keeps its `N files`. In a narrow pane it drops `· 1 open`, then the whole rollup |
| Step | `s3`, the lowest step that names the file, or its folder when no step names the file itself |

Under `show all`, past 15 files, clean folders start folded. Any other filter draws every shown file's folders open.
Set the `file_icons` [option](reference.md) to `nerd` for file icons.

### Filtering the tree

Under the key, a filter line reads `show all  findings  changed  unplanned  not yet`, keyed `a f h u n`, with the
current filter in brackets. Press a key with the Files tab focused, or Tab to a filter and press Enter:

| Filter | Key | Shows |
|---|---|---|
| `all` | `a` | every file |
| `findings` | `f` | files with a finding that isn't dropped, fixed ones (`✓`) included |
| `changed` | `h` | files with changed lines |
| `unplanned` | `u` | files no plan step names |
| `not yet` | `n` | files not changed yet |

After a key or an Enter, the focus is on that filter's Button, so the next Tab moves on from that filter, and Enter
presses whatever Tab reached.

In Review, while a finding isn't dropped, the tree starts on `show findings`; otherwise on `show all`. A filter you
press holds until the stage changes, through a reload. A filter that shows no file says so in place of the rows, such
as `No file has findings`, with `press a to show all` under it.

### A file's diff

In the terminal, press a changed file to open its diff under its findings, and press it again to close it. The
second press also folds the file's row, so its finding rows close with the diff. The diff is git's, against the
task's base, drawn with Claude Code's diff colours. git runs for one file at a time.
One diff is open at a time: opening another file's diff closes the one that was open, and a filter that hides the
open file closes its diff.
A press shows whole hunks up to 20 lines. When anything is cut, a **Show all** button follows, which draws the diff to
400 lines; when 400 lines still cut it, it ends with `diff too long: 396 of 600 lines shown`.
Each diff line is cut at 120 characters, ending with `…`, and a row ends at the pane's edge with no wrap, so a very
long line, such as a minified file's, takes one row.
After **Show all**, the focus goes back to the file's row.
The tree scrolls under the tab's keys line, so a long diff doesn't hide the rows after it: a row under the tree
counts the rows below the view, and the scroll keys, the wheel and Tab reach them.

An open diff can also read one line: `loading diff…` while git runs; `diff failed: …` with git's first error line; `diff timed out after 10 s`, since git stops after 10 seconds; `diff refused: the path isn't inside the repo`; `diff refused: the path is ignored`, for an added file git ignores, such as a `.env`; `binary file: no diff`; `no changes against base`; `no diff yet`, for a file that can't show a diff yet, such as one only planned; `press to load the diff`, after a reload; or `changed since this diff · press to refresh`.

A press on a diff that failed, reads `press to load the diff`, or reads `changed since this diff` runs it again. At a
turn's end, an open diff whose file or HEAD moved runs again on its own when its last run took at most a second; a
slower one reads `changed since this diff · press to refresh`. The desktop app, VS Code and mobile get the filters and
rollups, and no diff: there a press folds or opens the file.

### The file being edited

In Build and review, a file an agent changes with Write, Edit or NotebookEdit shows `● editing`, briefly
highlighted. It clears when that agent's turn ends. Edits made through Bash (`sed`, codemods, scripts) don't show,
since Claude Code doesn't report which files they touch. Neither do edits under `.tasks/` or outside the project.

### Findings in the tree

The findings the verifier kept sit under their files, and under **other** with no file. The header names the round
(`the verifier kept these in round 2`), and a key line names the marks shown:

| Mark | Means |
|---|---|
| `✗` | Important |
| `↻` | Awaiting re-review: a fix changed its file since the round kept it |
| `✓` | An important finding a later round no longer keeps (`round 1 → fixed by round 2`) |
| `n`, `p` | Nit, pre-existing |
| `security` (red), `!` after a count (`✗2!`) | Its body has a `Security: <kind>` line (see [`REVIEW.md`](../REVIEW.md), section 1) |
| dim, `dropped on dispute in round 1` | The voter dropped it after the builder disputed it |

Folders roll up their findings (`src/  (+12 · 1 open)  ✗1  n1`). A tree with no recorded list yet keeps the file
count (`src/  2 files  ✗1  n1`), and so does a folder whose rollup is all zero. Press a row to fold or open
it. Under any filter but `show all`, folders stay open, and a press on a folder changes nothing. Press a finding
for its full title, the verifier's confidence, and a **copy path** button. In the terminal, a press on a changed
file opens its diff ([above](#a-files-diff)).

The tree shows only the task's changed files and the files its findings name. For a whole-repo tree that animates
as Claude reads and writes, try [claude-code-filetree](https://github.com/data-goblin/claude-code-filetree), a
separate mod that runs beside this one.

## Guarded logins

- On a guarded login (Team or Enterprise, or managed settings), Claude Code skips a mod's `skill.prompt` hook
  ([the admin docs](https://code.claude.com/docs/en/plugins/mods/admin.md)).
- On a guarded login the dashboard also reads the typed command (`prompt.submit`), so it is expected to work the
  same. It was not run on such a login.
- On a guarded login with `allowManagedModsOnly`, the dashboard is off, and Quorum's shell hooks keep running.
