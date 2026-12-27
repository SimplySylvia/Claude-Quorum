# The dashboard

[← Back to the README](../README.md)

While a task is active, Quorum shows where it is without you asking:

<p align="center">
  <img src="../assets/dashboard-review.png" alt="Claude Code with the Quorum dashboard docked on the right, for the task csv-export mid-review. From the top: the Map card for the map it came from; the Task card at IN_REVIEW, Review round 2 of 3, with 2 findings awaiting re-review and 1 nit; the Now card with the round's reviewers (logic clean, architecture with a nit) and the verifier's round 1 vote, the folded Plan steps row and the file tree, where app/report.py holds a security finding; a Next button for /quorum:review-loop; and Requirements open at 3 of 4 met, with R1 unmet. Above the prompt, the rail as it looked before its redesign, with 1 check failing in red." width="880">
</p>
<p align="center">
  <img src="../assets/dashboard-done.png" alt="The same task finished, at AWAITING-HUMAN with PR #42. The Map card's Tasks list is open, with task 1 your move, task 2 after task 1, and task 3 ready. The Now card's border is amber because the task waits on you, with folded rows for the blind test (run 1, reached, 0 blockers, 0 caused), Plan steps and Files, and Next: get PR #42 reviewed and merged. Below it, the folded Requirements (4 of 4 met), Checks (6 of 6 pass), Review rounds and Other tasks rows, with nothing wrong. The rail, as it looked before its redesign, shows PR #42." width="880">
</p>

<sub>Both were taken before the rail's and the Quorum panel's redesign, so the row above the prompt and the cards have changed. Both are the demo task from `assets/src/dashboard-demo.sh` (see [CONTRIBUTING.md](../CONTRIBUTING.md)): mid-review, and
finished with its PR open.</sub>

This guide says what each part shows. Every state, mark and edge case is in the
[dashboard reference](dashboard-reference.md). The dashboard shows tasks, reviews and maps, not research. It never
holds up a turn. `claude -p`, cloud sessions and the VS Code chat panel work as before, without it.

## The rail and the panels

The **rail** is one row above the prompt, always in the same order:

```
● Build step 2 of 4  ✓✓●○○○  Next stop: your review  [ Hide panel ]
```

| Part | Shows |
|---|---|
| Mark | Whose move it is: `●` Claude is working, `◆` your move, `✗` stopped by something broken, `✓` done |
| Stage | Spec, Plan, Build, Review, Try it (the blind test) or Hand off (the PR) |
| What is happening | Such as `step 2 of 4`, `round 2 of 3`, `approve it`, `ready to start` or `checks failing`. |
| Dots | A dot per stage. The current one is the rail's own mark |
| One fact | What helps most now: the next stop, what's wrong (in red), how many checks pass, or the plan's size |
| One button | The next thing to do, such as **Start review** or **Read the plan**. With nothing to do, **Hide panel** or **Open Quorum** |

A narrow rail gives up the fact first, then the button's longer label, then the dots. The mark, the stage and the button
always stay.

**In the conversation,** Quorum's own bookkeeping calls fold into one dim line, such as `› Quorum saved the task · 3
calls`. Press it to see them. A call a guard refused draws as a **Held back** card that says what was refused. See the
[reference](dashboard-reference.md#quorums-calls-in-the-conversation).

The **pane** opens by itself during a task, as up to five tabs: `Quorum │ Plan │ Review │ Agents │ Files`. It docks beside the chat
in a wide fullscreen terminal, and sits above the prompt otherwise.

| Tab | Shows |
|---|---|
| Quorum | The Run, Map, Task and Now cards and the folds, with an Agents line and a Files line under the Now card |
| Plan | The whole plan, from its first draft to the end of the task. See [The Plan tab](#the-plan-tab) |
| Review | What is proven and what isn't, from the first review round. See [The Review tab](#the-review-tab) |
| Agents | What each Quorum agent is doing, live. See [The Agents tab](#the-agents-tab) |
| Files | The task's file tree. See [The file tree](#the-file-tree) |

- **The tabs open by themselves** when a session starts and at each `/quorum:*` command, without taking the keyboard.
- **A tab you close by hand stays closed** until `/quorum-dashboard`, the rail's **Open Quorum** or its line under the
  Now card reopens it, or a new session starts. Once you close the Quorum tab, no tab opens by itself until then.
- **`/quorum-dashboard`** opens the missing tabs, or closes every tab when all are up.
- **Open Quorum** on the rail opens every tab, and **Hide panel** closes them all until you open them again.
- **Closing the Quorum tab** (its `✕` or ctrl+x x) closes the other three, but Plan stays while the plan question is
  open. Closing another tab closes only that tab.
- **To reach a tab,** press Shift+Tab in the shown tab. It goes to the `✕`, then to the other tabs from right to left:
  from Quorum, Files, then Agents, then Plan. Press Enter, or click the tab, to show it.
- **To close one tab,** show it, then press ctrl+x x while the keyboard is in it, or Shift+Tab to its `✕` and press
  Enter. ctrl+x tab moves the keyboard from the rail into the shown tab.
- **Each tab names these keys** in a dim line: at the top of Agents and Files, at the end of Plan and Review, and
  under the Agents and Files lines on Quorum. It reads `In this tab: Shift+Tab to the tab row, then Enter to show one · ctrl+x x to close this
  tab`, and on Quorum it ends `to close the dashboard`.
- **Under 144 columns,** Claude Code may hold a tab that opens by itself and not draw it, not even its title. Run
  `/quorum-dashboard` or press **Open Quorum** to show it. See the [reference](dashboard-reference.md#the-tabs).

### What the rail says

- **`●` Claude is working:** `writing the spec`, `round 2 of 2`, `step 2 of 4`, `round 1 of 3, fixing`, `proving it`.
- **`◆` Your move:** `approve it`, `sign off the mockup`, `review the PR`, `ready to start`, or `paused` when a stage
  stopped before it finished.
- **`✗` Stopped:** `checks failed 3 times`, `checks failing`, or `stopped`.
- **`✓` Done:** `PR #42 merged`, also as soon as GitHub reports the PR merged.

All the words are in the [reference](dashboard-reference.md#the-rail-and-the-task-card).

### The Task card

Title, risk, stage and goal, then the stages as a bar over each one's mark and word, and the PR once there is one.
**‹ All tasks** above it opens the [home page](#the-home-page). Once the build starts, a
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

Its title starts with whose move it is, by the rail's marks: `◆ Your move`, or `●` while Quorum works. While it works, a
line says when it next needs you. The card shows what the current stage is doing: each reviewer's progress and findings, the voter's verdict, the next step, and the
plan's steps. A reviewer that runs only on some tasks (docs, tests, accessibility, security) joins the round's list
and its `reviewers 1/5` count as soon as it runs, before it replies. Its border is green once the task is `MERGED`, amber when it's your move, and red when the task is
stuck. While a question is open in the chat, it's amber, and its title starts `◆ Your move, answer in the chat`.

Under it come the parts that fit the stage. A part with nothing to say isn't drawn.

| Stage | Shows |
|---|---|
| Spec | Your request, how it was read and why it has that risk, what is out of scope, what you decided, how to undo it |
| Plan | Each draft and what its reviewers found, what the plan asks you, its size |
| Build | Failing checks with the end of their output, each built step with its commit, what went off the plan, what the builder couldn't check, what comes next |
| Review | How many findings were raised, kept and set aside, each kept one, why the others were set aside |
| Try it | What the person trying it did, where they got stuck, and what was made of it |
| Hand off | What you get, what it was checked with, what was carried on past, how to undo it, what is left for later |

After 30 minutes without a prompt from you, **Since you left** comes first with what happened in between.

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
- **On the rail** the button that fills a command says what it does, such as **Start the build**. It fills the same command.
- **Next shows** when a stage is ready to start, at the mockup's sign-off, on a halted task, and on a merged one.
- **Next hides** while a Quorum agent runs, while a Quorum command runs, and while Claude is working on a turn.
- **Next fills only the allowed commands:** a Quorum command, with no `--yes`, from a short list (see the
  [reference](dashboard-reference.md#the-rail-and-the-task-card)). Any other command gives no Next.
- **Toasts** say when a task converges, halts, escalates, is ready for you, or is marked merged. During a run, see
  [Announcements](#announcements).
- **`/quorum:review`** gets its own card, with its reviewers, its findings tree, and the builder during `--fix`.
  Finished reviews stay in a **Reviews** section; an unfinished one is flagged as interrupted.
- **A session with no task of its own** shows the [home page](#the-home-page), with a line naming the tasks other
  sessions hold, such as `Another session is working on <slug>.` `quorum-active-task --set <slug>` makes one this
  session's. See [One session per task](running-a-task.md#parallel-work).

### The home page

Every task and map in the repo, by what needs you. It shows when no task is open, and from **‹ All tasks** on a task.
Its buttons fill your prompt; you press Enter.

| Part | Holds |
|---|---|
| Pull request 51 has 2 problems | What this chat's newest `/quorum:review` found, with **Read them**, **Fix them** and, on a pull request, **Post as comments** |
| Waiting for your answer | Each question a task [waits on](running-a-task.md#when-a-task-waits), the oldest first. **Answer** puts the command that asks it again in your prompt |
| Needs you | Other tasks ready for you or stopped, each with its next step |
| Going on, Gone quiet | Tasks being worked on, and those unchanged for a day |
| Bigger plans | Each map: how many of its tasks are merged, and the next one ready to start. Press one for its page |
| Left for later | What a blind test found in a finished task and left as a follow-up |
| Research | Each question, and whether it's answered. Press one for its page |
| Finished | How many tasks merged |
| Start something | New task, Fix a bug, Research a question, Map something big, Review a change |

**Maps, research and reviews have a page each.** It starts with whose move it is:

- **A map:** the question or task to take next, and what waits on it. Then every task and question, what was learned while
  building, and what isn't clear yet. **Best next task** is the ready one that most others wait on.
- **Research:** the answer, then what you still need to confirm, the tasks it suggests, what it compared, and what it
  doesn't know. Claims read a second time are counted, with the ones thrown out.
- **A review:** each problem in its reviewer's words, what was left out and why, and that the change was read, not run. Open
  it from the card above, or from **Read it ›** in the Reviews list.

**This folder ›** opens how the repo is set up: its check commands, the rules reviewers learned from lessons, and the
settings a run follows. When the checks, `REVIEW.md` or the commands are missing, a card on both pages says so and offers
`/quorum:init-pipeline`.

## The Plan tab

**In short:** notes save to `.tasks/<slug>/plan-notes.md`. Write them in the Plan tab before the approval question;
while the question waits, type a note as its free-text answer instead, which counts as Revise. See
[Running a task](running-a-task.md) for the rest.
- **Approve** starts the build, asking first before it drops pending notes or unlocks Checks-changes files.
- **Revise** moves your notes to `.tasks/<slug>/plan-review/round-<N>/notes.md` and sends them, with any free-text
  answer, to the planner for a revised plan.
- **Change the spec** halts the task for `/quorum:spec-and-eval --redesign <slug>`.

A pane titled **Plan** shows the whole plan beside the dashboard. It writes only `.tasks/<slug>/plan-notes.md`, while
the task is PLANNING. A revised plan shows as soon as the planner saves it.

- **It opens** with the other tabs from the plan's first draft to the end of the task, and at each question the plan skill asks,
  if the terminal is wide enough.
- **The `Plan` button** beside the **Plan steps** title adds it as a tab at any width, while the task is PLANNING or
  BUILDING. To show it, press Shift+Tab past the `✕` and the tabs to the right of Plan (Files, Agents and Review when they're
  up), then Enter.
- **It closes** when another task or none is on show, or the task goes back to its spec. Closing the Quorum tab closes
  it too, except while the plan question is open.

A row of page names runs along its top, one for each part the plan has something for. Press a name to show it. While
the plan waits for you the pane opens on **Summary**; once you approve it, on **Progress**.

| Page | What it answers |
|---|---|
| Summary | What to decide, the idea, whether you can trust this draft, the ticket, and your note on the whole plan |
| Order, Steps | What waits for what, and everything about one step: what gets done, its files, its risks and what would prove it |
| Parts, Requirements, Tests | How the parts talk, how each requirement is checked, and what would make each test fail |
| Files, Risks, Docs, Promises | Every file by folder, every risk with its steps, what gets documented, accessibility and security |
| Review | What the reviewers raised on each draft, and what the next draft changed for it |
| Progress, Different | After you approve: each built step with its commit and time, and where the build left the plan |

In the desktop app and VS Code, Order and Parts start with a drawing: the steps or parts as boxes, with an arrow for each
thing that waits or calls. The longest path, or a part this task adds, is in the accent colour. The terminal shows the same
in words, which the app keeps under the drawing.

See the [reference](dashboard-reference.md#the-plan-tab). With no plan steps, it reads `No plan to show yet.`

### Notes and the approval summary: details

| Item | Detail |
|---|---|
| The boxes | Each open step ends with a box labelled `Note on step <n>`; a **Notes** box at the end of Summary holds `Note on the whole plan` and the count (`✎ 2 notes pending`) |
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

## The Review tab

A pane titled **Review** answers one question: should you trust this change? It opens with the other tabs once the review
starts, and stays to the end of the task. Its first line says how many requirements are met. A row of names shows one page
at a time:

| Page | What it answers |
|---|---|
| Proof | **Not proven** first, always, even when it's empty. Then what is yours to judge, the four kinds of proof side by side, and what each look caught |
| Requirements | Every requirement. Press one to follow it from the step that built it, through its checks, to what is still open |
| Findings | Every point the reviewers kept, open ones first. Press one for its own words, who found it and what happened to it. Below: what was set aside, each with its reason |
| First-time user | The goal it was given, each step it took, where it got stuck, and whether this change caused it |

- **Fixed** means the next round read the code and didn't find the problem again.
- **"60 out of 100 sure"** is how sure the reviewer was that the problem is real. It isn't how bad it is.
- **There is no single score.** The four kinds of proof stay apart, so a weak one shows.

## The Agents tab

The Agents tab has four pages, each shown only when it has something to say. It keeps the one you pick.

- **Right now** opens with what everyone is waiting for, such as `4 of 6 reviewers are back. The checker starts when all of
  them are.` Each reviewer shows its question, what it found or what it is reading, and for how long. An agent that was cut
  off comes first, with what it left behind and **Carry on**. One that has gone quiet shows its last action.
- **Each agent** is the list below.
- **The whole task** lists every time agents were called in, and what came of it. It is built from the saved reports, so a
  clear or a new command doesn't empty it.
- **Time and tokens** shows shares, never money. It covers the agents this chat has seen since the last command, and the
  main chat isn't counted. Step times cover the whole task.

### Each agent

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
- **Masked:** every call's argument and every answer pass the same mask before the dashboard
  keeps them. Paths stay as they are.
- **Never saved:** the log lives in memory only. It's never written to a file, and it goes when its agent leaves the
  list: past the last 30, or, once the agent ended, at the next `/quorum:*` command.

See the [reference](dashboard-reference.md#the-agents-tab) for where the outcome comes from.

## During a /quorum:run

While this session is in a `/quorum:run`, the rail and the pane say so, and the run's stops are
[announced](#announcements):

| State | Means |
|---|---|
| Going | The run is working, or its Quorum agents still are, and it starts the next stage itself |
| Waiting | The run asked you a question, or its turn ended and it's your move |
| Stopped | The task is `ESCALATED` or `HALTED`, or the last turn ended on an API error, a refusal or Esc. It clears when the next turn starts or the status changes |

Only this session's run shows, and nothing of it shows in a [map session](#the-map-session). An escalated run stays
on show, marked `✗`, until you run `/quorum:run` again, end the session, or run
`quorum-run leave <session id>`. To fix an escalated task by hand, see [Guardrails](guardrails.md): in one case the
run guard still holds.

### The rail

| The run | The rail |
|---|---|
| Going | `● Build step 2 of 4`, and the fact is where it stops next: `Next stop: approve the plan` |
| Between two stages | `● Build carrying on`: the run starts the next stage itself |
| Waiting on you | `◆ Plan approve it`, `◆ Plan sign off the mockup`, `◆ Build answer below` for a question on screen, or `◆ Build your answer` |
| Stopped by an error or a refusal | `✗ Build stopped`, and the fact says why |
| Stopped by you (Esc) | `◆ Build stopped`, and `You interrupted it` |

A stopped run's button is **Continue**, only at a finished stage. It fills `/quorum:run` with its `--until <stage>` and
never adds `--yes`. A `HALTED` task keeps its own button, since `/quorum:run` doesn't continue it.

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
| A question or your move, at a named gate | `csv-export: approve the plan`, or `csv-export: sign off the mockup` |
| The same with no gate open | `csv-export: waiting for you` |
| The task halts, or escalates | `csv-export stopped: read the post-mortem`, or `csv-export stopped: the checks failed 3 times in a row` (a timeout: `… the checks timed out 3 times in a row · raise verify_timeout_s`) |
| The turn dies on an API error, or is refused | `csv-export stopped: API error · /quorum:run continues it`, or `… Claude refused the last turn · …` |
| The run ends | `csv-export: run ended · ready for your review`, or where it stopped: `PR drafted`, `plan approved`, `spec written` |

Esc, the run's opening questions, and anything outside a run aren't announced. Stages that finish while the run goes
on are quiet toasts, such as `csv-export: review done · blind test next`.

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

A task row's stage dots use the stepper's marks. When its stage is next or its checks fail, the row's second line
names that in words, such as `Build next` or `Build, checks failing`.

### The map session

While this session works a map, the map takes the rail (`◆ Map Tickets 2/4 in scope`, with a dot per phase and the map's name)
and the pane.
The pane shows the Map card, with the Destination and the tickets' summary; a Now card saying what the session does, such as
`◆ waiting for you · answer ticket 04`; the tickets, each with a status such as `ready` or `your answer`; then the
tasks and `▸ Decisions`. The [reference](dashboard-reference.md#the-map-session) lists every status.

## The Files tab

The Files tab lists the change three ways. It opens on the first, and keeps the one you pick.

- **Reading order** puts what needs care first.
  - **Read closely:** open problems, files changed after the review, files no plan step names, and new or changed code.
  - **Skim:** files a tool made, deleted or moved files, types, and changes of a few lines. Each says why it can be skimmed.
  - **Tests**, **Docs**, then **Still to come**, which are the plan's files that haven't changed yet.
- **By step** puts each file under the plan step that names it. **Not in the plan** comes last, and always shows.
- **Folders** is [the file tree](#the-file-tree), with its filters and diffs.

The bar on the first page is the lines added, split into tests, code and docs. Files a tool made don't count.

Press a file for its own page: its diff, already open, what review found in it, the steps and requirements it changed for, and the tests that
changed in the same step. **Mark as read** ticks it off, and **Next file** goes on in reading order. If a file changes after
you read it, the list marks it `↻` and says so. The marks last as long as the session.

**Comments** go in the box on a file's page. Start with a line number and a colon to put one on a line, as in
`44: why is this counted twice?`. They collect at the top of the Files tab:

1. Press **Put 2 in the prompt**. Your own words in the prompt stay, after the comments.
2. Read it, change it if you like, and press Enter. Nothing is sent before that.
3. Claude answers each one. **Sent earlier** shows `✓` for done, and `◆` with the reason for one it left.

They are saved in `.tasks/<slug>/comments.tsv`, so a cleared chat keeps them. A comment keeps the text of its line, so it
still says what it was about after the numbers move.

## The file tree

The Folders page of the Files tab shows the change as one tree: what each plan step will touch, what the build has changed, and where the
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

In the terminal and the desktop app, press a changed file to open its diff under its findings, and press it again to close it. The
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
slower one reads `changed since this diff · press to refresh`. VS Code and mobile get the filters and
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
for its full title, the verifier's confidence, and a **copy path** button. In the terminal and the desktop app, a press on a
changed file opens its diff ([above](#a-files-diff)).

The tree shows only the task's changed files and the files its findings name. For a whole-repo tree that animates
as Claude reads and writes, try [claude-code-filetree](https://github.com/data-goblin/claude-code-filetree), a
separate mod that runs beside this one.

## Guarded logins

- On a guarded login (Team or Enterprise, or managed settings), Claude Code skips a mod's `skill.prompt` hook
  ([the admin docs](https://code.claude.com/docs/en/plugins/mods/admin.md)).
- On a guarded login the dashboard also reads the typed command (`prompt.submit`), so it is expected to work the
  same. It was not run on such a login.
- On a guarded login with `allowManagedModsOnly`, the dashboard is off, and Quorum's shell hooks keep running.
