# Dashboard reference

[← Back to the README](../README.md) · [The dashboard](dashboard.md)

The dashboard's states, marks and edge cases, in the order of [the dashboard guide](dashboard.md). Read that first
for what each part is.

## The rail and the Task card

- **Neither the rail nor the Task card shows the raw status.** Both name the stage in plain words.
- **The button** fills only the commands in the table below, plus `/quorum:run [--until <stage>]` for a stopped run. Any
  other command gives no button, and the rail opens or hides the panels instead.

| Situation | The rail | Button | Fills |
|---|---|---|---|
| A researcher or source verifier runs | `● Spec researching` | | |
| The spec is written, or its reviewer runs | `● Spec writing the spec`, `checking the spec` | | |
| The plan is written, or its reviewers or voter run | `● Plan writing the plan`, `round N of 2` | | |
| A builder builds step N of a plan of M steps | `● Build step N of M` | | |
| A plan not built a step at a time is built | `● Build writing the code` | | |
| simplify-diff runs | `● Build simplifying it` | | |
| The code's reviewers, its voter, or a builder fixing | `● Review round N of 3`, then `, voting` or `, fixing` | | |
| The prover runs | `proving it`, on its stage | | |
| A blind test runs | `● Try it run N`, or `● Review an early try` in `BUILDING` | | |
| The friction triager runs | `● Try it sorting what it found` | | |
| The PR is drafted | `● Hand off writing the PR` | | |
| The plan waits on approval | `◆ Plan approve it` | **Read the plan** | nothing: it shows the Plan tab |
| The mockups wait on you | `◆ Plan sign off the mockup` | **Continue** | `/quorum:plan` |
| The PR waits on your review | `◆ Hand off review the PR` | | |
| A `/clear` offer is on screen | `◆ Review start fresh?`, then `press Enter` once `/clear` is in the prompt | | the card has the choices |
| A stage stopped before it finished | `◆ <stage> paused` | | |
| Plan is next | `◆ Plan ready to start` | **Start the plan** | `/quorum:plan` |
| Build is next | `◆ Build ready to start` | **Start the build** | `/quorum:build` |
| Every step is built | `◆ Build ready to simplify` | **Simplify it** | `/quorum:simplify-diff` |
| Review is next | `◆ Review ready to start` | **Start review** | `/quorum:review-loop` |
| A blind test is next | `◆ Try it ready to start` | **Try it** | `/quorum:blind-test` |
| The PR is next | `◆ Hand off ready to draft` | **Draft the PR** | `/quorum:pr-draft` |
| The code changed after its last proof, from `CONVERGED` on | `◆ Try it checks out of date` | as the stage's | as the stage's |
| `HALTED` | `✗ <stage> stopped` | **Redesign it** | `/quorum:spec-and-eval --redesign <slug>` |
| `ESCALATED` | `✗ <stage> checks failed 3 times`, `checks timed out 2 times`, or `checks were cut off` | | |
| A failing proof | `✗ <stage> checks failing` | | |
| `MERGED`, or a PR GitHub reports merged | `✓ Hand off PR #42 merged` | **Look back** | `/quorum:retro` |

- **No button in the table** means **Hide panel** while Quorum is up, and **Open Quorum** while it isn't.
- **Colours:** working in the Claude color, your move in amber, stopped in red, done in green. The mark says the same.
- **Which words:** the running Quorum agent's role picks them. While a Quorum command runs with no agent, they are the
  stage's, such as `writing the code`.
- **The fact** is the first of these that applies: what's wrong, in red; the run's next stop; the round's reviewers;
  the plan's steps and files; the checks that pass and the files changed. An unmet requirement comes first in what's wrong.
- **A narrow rail** cuts the fact, then drops it, then uses the button's short label, then drops the dots, and last cuts
  what is happening. A docked panel narrows the rail.
- **A `/quorum:review`** beside a task shows on the panel, and neither changes the task's rail nor hides its button. With
  no task on show the rail is the review's: `● Review reviewers 1/3`.
- **A new session** on a task in mid-stage reads `◆ <stage> paused`.
- **The button never fills a command** while a Quorum agent or command runs, or while Claude is working.
- **A Quorum question** while a Quorum command runs draws `◆ your move · <ask>` above the dialog: `approve the plan`,
  `sign off the mockup`, or `answer below`. It holds no button, and the dialog keeps the keyboard.
- **An unmet requirement** shows on the rail, the stepper and the Now title only from a proof that isn't stale, since
  a stale proof's failures may already be fixed. The Requirements section shows it either way. With more than one:
  `converged with 2 requirements unmet` and ` · 2 unmet`.
- **The stepper:** with `--fast` the Plan stage shows as skipped. A plan built a step at a time shows the step the
  build is on, the first that `built_steps` doesn't hold, such as `Build 3/5` with steps 1 and 2 built. The blind test reads `Try it` and the PR `Hand off`, as on the rail. It is the
  step the rail names. After Change the spec, the task shows stopped at Plan.
- **In a worktree,** the dashboard shows the task of the worktree you're in, and Other tasks lists the repo's other
  unfinished tasks.
- **A file the plan marks `(delete)`** counts as changed, with its lines removed, from the start if it's a text file:
  the plan records it before the build deletes it. The folded Files row has the same summary.

## The tabs

The set's order is `Quorum │ Plan │ Agents │ Files`. Plan is due only while the task on show is PLANNING or
BUILDING; the other three are due always.

| What happens | Tabs afterwards | Shown, and where the keyboard is |
|---|---|---|
| A session starts on a task at PLANNING | `Quorum │ Plan │ Agents │ Files`. The start forgets every hand close first | The keyboard stays in the prompt |
| A `/quorum:*` command, after you closed Files by hand | `Quorum │ Plan │ Agents`: Files stays closed | The keyboard stays in the prompt |
| A `/quorum:*` command, after you closed Quorum by hand | None | The keyboard stays in the prompt |
| `/quorum-dashboard` with Quorum up and a due tab missing | The missing tabs open, and their hand closes are forgotten | The first tab it opened, with the keyboard |
| `/quorum-dashboard` with Quorum not up | Every due tab opens, and every hand close is forgotten | Quorum, with the keyboard |
| **Open Quorum** on the rail | Every due tab opens, and every hand close is forgotten | Files, the last tab it opened. The keyboard stays on the button |
| `/quorum-dashboard` with every due tab up | All close; Plan stays while the plan question is open. It answers `Quorum dashboard closed.` | The keyboard goes back to the prompt |
| **Hide panel** on the rail | All close, as when you close Quorum by hand; Plan stays while the plan question is open | The keyboard stays on the button |
| The task leaves BUILDING, or another task comes on show | Plan closes by [its own rule](#the-plan-tab) | Unchanged |

- **Its answer:** an open names what it opened, such as `Quorum dashboard opened for csv-export: Agents, Files.`
- **A hand close** is a close of a tab that the dashboard didn't make: its `✕`, ctrl+x x, or another plugin's close.
  Closing the Quorum tab by hand also closes Review, Agents and Files, and Plan unless the plan question is open.
- **The order holds:** a tab that opens while tabs to its right are up closes and reopens them behind it, so the row
  keeps the set's order. Those closes and reopens aren't hand closes.
- **To reach Quorum** after **Open Quorum**, press ctrl+x tab: from Files, twice.
- **Held tabs:** Claude Code draws a tab that opens by itself only at 144 columns or more, or at 110 once you've
  opened that tab yourself and not closed it by hand since. A held tab shows nothing, not even its title in the tab
  row: with every tab held, only the rail shows. `/quorum-dashboard` and **Open Quorum** open them as asked,
  so they draw at any width. A wider terminal draws them too.
- **Shift+Tab** in a tab's body goes to the `✕`, then to the other tabs from right to left, leaving out the shown one,
  then back into the body. From Quorum it's `✕`, Files, Agents, Plan; from Files it's `✕`, Agents, Plan, Quorum.
  Enter shows the tab. Enter on the `✕` closes the shown tab.
- **ctrl+x tab** from the rail goes into the shown tab. Each next press shows and goes into the next tab to the
  right, from Files back to Quorum, until each one is visited; the next goes to the prompt. From the prompt it goes
  to the rail first.
- **ctrl+x x** closes the tab the keyboard is in: on Quorum, the set, as above; on another tab, only that one.
- **The keys line:** each tab draws, dim and wrapped whole, `In this tab: Shift+Tab to the tab row, then Enter to show
  one · ctrl+x x to close this tab`. Agents and Files draw it first, and Plan and Review last (or Plan in its no-plan
  box). Quorum draws it under its Agents and Files lines, or under the empty card with no task, ending `ctrl+x x to
  close the dashboard`.
- **The tab row** fits Quorum, Plan, Agents and Files in a 38-column body, with no title cut. With Review up it needs a few more.

### The Agents tab

- **The outcome** comes from the agent's report: the path on its prompt's last `Report file:` line, kept only when
  `save-report.sh` would accept it (a relative path under `.tasks/`, not `rd.md`, `eval.md` or `state.md`). Once the
  agent ended, the dashboard reads the file's first line under the session's folder, then the project's, then the
  task's worktree, masks it, keeps its first 200 cells and wraps it to the width. Until it finds the file, the row
  reads `no report`, and each refresh reads again, so a report saved after the agent ended shows at the next refresh.
- **How it ended** comes from the agent's last turn: an answer is done, an error or a refusal is failed, and a turn that
  was stopped is stopped. When the dashboard missed that turn, it asks Claude Code for the agent's status; an agent no
  longer listed reads `end not seen`. In a review round, a reviewer that failed or was stopped with no reply says so
  in place of `waiting`, until another one starts.
- **The time** of a current call counts from the end of the step that asked for it. The call ends at the agent's next
  step, at the end of its turn, or when the dashboard marks it ended. An ended agent shows no `▸` line and no quiet.
- **A Bash call's words** leave out each leading `cd <folder>` segment that ends in `&&` or `;`, so the row shows
  what the command does and not the folder it runs in. A `cd` with nothing after it, or one followed by `||`, stays.
- **Running again:** an agent whose turn ended and that makes another request, as after `save-report.sh` blocks its
  stop, reads as running again, and its outcome is read again at its next end.
- **Stage and round** come from the report path: `spec-review/` reads `spec`, `plan-review/round-N/` `plan rN`,
  `review/round-N/` `code rN`, `tasks-review/round-N/` `tasks rN`, `run-N/` `run N`, `blind/early-N.md` and
  `blind/early-triage-N.md` `early blind N`, `blind/<kind>-N.md` `blind N`, and a map's `research/NN.md`,
  `research/NN-facts.md` and `review/NN-feasibility.md` `ticket NN`. Other paths, such as `plan.md`, give none.
- **Width:** no line is wider than the tab's body, at 38 columns too. The facts, the current call, the outcome and each
  call of an unfolded log wrap onto more lines by cells instead of being cut at the width. A dim trail call too wide
  for its line is cut in the middle, keeping its start and its end. A call's tool and argument, and the outcome, keep
  their first 200 cells.
- **The answer** under an unfolded log is wrapped and cut after 4 lines. A step with no text keeps the last answer.
- **Reviewers' reads:** for each reviewer, the dashboard also notes the files its calls tried to read, up to 200.
  Nothing shows them yet.

## The Blind test row

- **Where:** under the Now card's title (or under the "Every stage is done" line, shown until a PR is known), above
  the Plan steps.
- **Green** needs the goal reached, no blocker, nothing caused, and no accessibility or security IMPORTANT.
- **Amber** puts the reason first, in this order: security, a11y, caused, blockers, not reached, no report,
  triage: no report. For example `run 2 · security 1 · reached · 0 blockers · 0 caused`.
- **`no report`** replaces `reached` when `blind-R.md` is missing or has no `Result:`. **`triage: no report`**
  replaces `0 caused` when `triage-R.md` is missing.
- **`· 2 low`** never makes the row amber. Opened, the triage line adds `· 2 low, not blocking`. In a narrow pane
  (such as one docked in a 120-column terminal) the count gets its own dim line, so it's never cut.
- **Opened,** it shows the blind user and friction triage (each `no report` when missing), and the accessibility and
  security reports when written. An amber row opens by itself; a press's choice is kept per task.
- **No row** for a LOW task, a task with no blind run, the Blind test stage itself, or a task whose later blind user
  was skipped. The early blind test isn't counted as a run.
- **The early blind test** is the start of Review: the task is still `BUILDING`, and the stage reads
  `Review · early blind`. After it, the title reads `Code review, round 0 of 3` until round 1 starts.
- **simplify-diff** belongs to Build: once every step is built, the stage reads `Build · simplify next`.
- **A failing proof** reads `<stage> · checks failing`, marked `✗`, with no command on the rail or the Now card.

## Folding sections and toasts

- **Requirements** is green when all are met, and amber for a failing check, or a requirement still open or with no
  check. Its note sits beside
  the summary, or on its own line when that doesn't fit, and is left out when even `R3 unmet, and 1 more` won't fit.
- **Checks:** a stale proof's summary is amber (red when a check failed), its PASS badges are muted, and from
  `CONVERGED` on the rail reads `checks out of date`. A `MERGED` task's proof is never stale, because HEAD moves past
  it by design once the work is merged.
- **A check's result** is the word the proof's row starts with, so `FAIL (environment)` still counts as a failed check.
  What follows it is drawn after the check.
- **Spend** also names the models the task chose. **Other tasks** reads such as
  `1 stopped · 2 waiting for you · 2 more unfinished · 1 in worktrees`, or `2 unfinished tasks` when
  none needs you. Stopped is `HALTED` or `ESCALATED`; waiting for you is `DRAFT-AWAITING-VISUAL-SIGNOFF`, `READY` or `AWAITING-HUMAN`.
- **`/quorum:review`:** its card sits under a task's cards, or takes the rail and the top of the home page when there's no task. A
  finished review's row in **Reviews** opens to its findings tree.

| Status | Toast outside a run |
|---|---|
| `CONVERGED` | `csv-export: review done` |
| `HALTED` | `csv-export stopped: read the post-mortem` |
| `ESCALATED` | `csv-export stopped: the checks failed <n> times in a row`, or by the cause `… the checks timed out <n> times in a row · raise verify_timeout_s` or `… the system ended the checks <n> times in a row · raise verify_timeout_s`. With no cause recorded it reads `… the checks failed` |
| `READY` | `csv-export: ready to draft the PR` |
| `AWAITING-HUMAN` | `csv-export: ready for your review` |
| `MERGED` | `csv-export: merged` |

## The Plan tab

The Plan pane reads the task's `plan.md`, `rd.md`, `ticket.md`, `files.tsv` and plan-review rounds. A missing one
leaves out only what comes from it. With the dashboard open, Plan is its tab label. It writes `plan-notes.md` on a
note's submit.

- **At a question:** every question the plan skill asks opens it (approval and grilling alike, in
  `/quorum:run --map` too), while the task is PLANNING with at least one step.
- **Width:** Claude Code places a pane it wasn't asked for only at 144 columns or more, or at 110 once you've opened
  it yourself and not closed it by hand since. When it doesn't fit, nothing happens: no toast, no retry.
- **With the set:** a session's start and each `/quorum:*` command open it with the other tabs while the task is
  past its spec. `/quorum-dashboard` and the rail's **Open Quorum** open it when it's missing.
- **Closed by you,** it stays closed through the set's opens until `/quorum-dashboard`, the rail's **Open Quorum** or **Read the plan**, or the
  next plan question opens it. Closing the Quorum tab closes it too, except while the plan question is open. See
  [The tabs](#the-tabs).
- **The `Plan` button** (beside the **Plan steps** title, the Plan card) adds the tab without showing it. The
  keyboard stays on the button, and a second press never makes a second tab. A dim hint row reads
  `Plan tab open: Shift+Tab past ✕ and the tabs right of Plan, then Enter (or click it)`. The first Shift+Tab lands
  on the pane's `✕`, where Enter would close the dashboard; the next ones on Files and Agents when they're up, then
  Plan. The hint goes when the tab closes (ctrl+x x, or its `✕`).
- **`plan.html`:** the link shows once [`quorum-render-plan`](reference.md#quorum-render-plan) writes the page, and goes if a failed render removes it.

A page with nothing to show has no name in the row. The page you press stays until the plan is approved, or until you
press another. Then the pane starts from Progress.

| Page | Details |
|---|---|
| Summary: header | `3 of 4 requirements covered` (a step names it); `2 open questions` (Decide lines that aren't `none`); `checks change` (the plan lists Checks changes); the `plan.html` link (`file://` and its absolute path) and its `copy` button |
| Summary: To decide, The idea | The Decide lines, only when the plan has them, and the Approach |
| Summary: Can you trust this draft? | Each draft read, or not read to the end; whether every requirement has a step; requirements without a check; how many risks. Files the plan would unlock are listed above it |
| Summary: Ticket | Id, status, priority, title, link with a `copy` button (the whole URL), `snapshot <date>`, summary, and `▸ 3 acceptance criteria`. Text is plain, never Markdown, with control characters removed. Only an `https:` URL is a link; any other shows `no https link` |
| Order | The steps by wave, each with what it waits for and what waits for it, and the longest path. Quorum builds one step at a time all the same |
| Steps | A step's fold opens to what gets done; its Why, Depends on, Commit, Reuses, Convention, Trade-off and Kind; its files with their letters (`A`, `M`, `D −<lines>`, `?` for a path not in `files.tsv`); its requirements by name; its Sketch or Diff (`-` red, `+` green); its risks and tests; and this round's findings on its lines |
| Parts | The Flow and Contract sections |
| Requirements | `✓ AC1  req 1, 2 · steps 1, 2` opens to its text and the steps behind each requirement. `− AC3  left out: <why>`. Without ticket criteria: `req 1 · step 1 · A CSV route`, or `! req 5 · no step names it · Docs`. Then the test or check for each, and once there is a proof, whether each is met |
| Tests | The Tests table by file, with what each asserts and what would make it fail |
| Files | The planned files by folder, with the steps that touch each. **Open Files** shows what each holds now |
| Risks, Docs, Promises | Every risk with its steps, and lessons from earlier tasks; the Docs section; Accessibility, Security and Checks changes |
| Review | Each draft's kept findings, and each `## Changes in round <n>`. A finding is ticked once a later draft's changes name its ID |
| Progress | Each step with its commit and time from `record.tsv`, or `its checks are not confirmed` |
| Different | The Deviations section, files changed that the plan doesn't name, planned files not changed once the build is over, and what the builder couldn't check |

- **Copy buttons** are the keyboard's way to a link, since a link isn't a focus stop.
- **Folds** are remembered per task, through a refresh or reopening the pane.
- **Notes:** the boxes show only while the task is PLANNING; the Notes box reads `no notes yet` with none. A save
  reads the notes file again first. A step with a note has a fold label ending `, has a note`. A failed save's row
  stays until that box saves. Write in the tab the `Plan` button adds, or the one an earlier question opened once
  you've answered it. While the approval question waits, typing reaches no box, but a click still opens a fold.
- **Notes not sent:** a review round's revision, and the Decide answers run after Approve, don't send the notes.

## The approval summary

Above the `Approve plan` question, one row each: the title (`Quorum · plan for <slug>`, ticket id, risk tier, plan
round); the Approach (at most two rows); a `!` row per Checks file; a `?` row per open question with its recommended
answer; Scope (steps, files, new files, the review's important findings and nits, or `none yet` or
`round 2 not voted yet` while nobody has ruled on them); the top Risk; and `✎` Notes, such
as `2 pending: step 3, whole plan · details in the Plan tab`. Notes typed in the dialog aren't counted.

On a small terminal it's cut to 12 rows of 40 columns, or 11 when the `◆ your move` line sits above it. The title, Checks and Decide rows always stay. When even the
cut summary doesn't fit, or on another surface the whole one doesn't, the question shows without it.

## During a /quorum:run

- **Going** lasts until the run's last Quorum agent ends, even after its turn ends.
- **Waiting:** an open question reads as waiting, whether agents work or not.
- **An escalated run** stays on show until a new `/quorum:run` ends on anything but an escalation, the session ends
  (a clear keeps the marker, and the new session takes it over at its first prompt or its first Quorum command), or
  you run `quorum-run leave <session id>`. If you fix the cause by hand and the status leaves `ESCALATED` first,
  the rail reads the run as waiting on you until then. What the run guard allows meanwhile is in
  [Guardrails](guardrails.md).
- **A halted run** ends itself: once its turn is over, nothing of it shows.
- **With no task on show,** nothing of the run is drawn, but its stops are still announced. The run's words and the
  Run card appear once a task is on show.

### The rail during a run

| Next stop on the rail | On the Run card | When |
|---|---|---|
| `sign off the mockup` | `mockup sign-off` | The task's mockups wait for your sign-off |
| `approve the plan` | `plan approval` | Unless `--yes` skips it (never for a HIGH task) |
| `end of spec`, `end of plan`, `end of build`, `end of review`, `end of Try it` | the same, `end of blind test` for the last | The stage `--until` names, unless the task is past it |
| `the PR is drafted` | `PR drafted` | A LOW task's last stop |
| `your review` | `PR drafted, then your review` | Any other task's last stop |

- At a status with no next stop, a going run shows no stop.
- **With a problem,** the problem is the fact in place of the next stop. The mark still says whose move it is.
- No state is told by colour alone: each has its own mark or words.
- **A stopped run's button** adds `--until <stage>` and never `--yes`, so the continued run stops where the first would
  have. It shows only when the stage it stopped at was ready to start the next thing, and never on `ESCALATED` or while a
  proof fails.

### The Run card and the Now card

- The Run card sits above the Task card and the Map card, docked and above the prompt.
- Its time is when `/quorum:run` was last started in this session, and is left out when unreadable. Its flags row
  shows only the flags you gave, or reads `stops only where you must decide`. Its border is plain while going, amber
  while waiting and after an interrupt, and red for any other stop. Long rows wrap.
- Stopped, its state row reads `API error · /quorum:run continues it` (or `refused`, `interrupted`),
  `HALTED · see the post-mortem`, or on an escalation one row by the cause (`/quorum:run` stops again until the
  checks pass):
  - a failure, or no cause recorded: `ESCALATED · find why the checks fail, then /quorum:run`;
  - a timeout: `ESCALATED · checks timed out: raise verify_timeout_s, then /quorum:run`;
  - a run the system ended: `ESCALATED · the system ended the checks: raise verify_timeout_s, then /quorum:run`.
- The Now card has no Next button while the run goes or waits. While going it reads `the run goes on by itself` and `next stop: …`; while waiting, the Run card's
  waiting line, amber and bold. Stopped at a finished stage, its button reads `▶ Next: /quorum:run --until review`,
  or `▶ Next: /quorum:run …` where the flags don't fit; stopped at an unfinished stage or on `ESCALATED`, it has no
  button. The Task card doesn't change.
- While a failing proof reads `checks failing`, the Now card has no button, and its Next line reads
  `Fix the failing checks, then rerun the stage`.

## The /clear offer card

When a main-session answer ends with the three [/clear offer](running-a-task.md#clearing-the-context-during-a-run) lines, the dashboard draws them as a card above the prompt, in the terminal and in the desktop app. The card reads the offer lines (the request count, the task's slug and the resume command), the `clear_gate` setting, and which of `state.md`, `rd.md`, `request.md`, `research.md`, `plan.md` and `proof-final.md` exist under `.tasks/<slug>/`. The answer's own text still shows the offer.

The card reads:

- `A good moment to start fresh`, then `<slug> · nothing is lost`.
- A bar with `<N> requests in this chat`, and a mark at your `clear_gate` with `offers start at <G>`. The bar runs to 100 requests, or to the count when that is more.
- `Saved: request, plan, progress`: what the task's files hold, in words. After research it reads `request, research, your choice`, and before the pull request `request, plan, reviews, proof`.
- Two choices, **Start fresh** (`Clears this chat, then picks the task up where it is. Uses fewer tokens.`) and **Keep going** (`Stays in this chat. You'll be asked again at the next good moment.`). In the app their buttons read **Clear and continue** and **Keep going**.
- `Either one fills your prompt. You press Enter.`

| When | What the card says |
|---|---|
| **Clear and continue** put `/clear` in the prompt | `Press Enter to clear`, the two commands in order, and **Undo**, which takes `/clear` out again. The rail reads `press Enter`. The choices come back when the prompt holds anything else |
| The prompt holds other words | `Your prompt isn't empty`, `Send or remove what you typed, then press again`. Your words stay |
| No `clear_gate` above 0, or none of the files found | no mark on the bar with no `clear_gate`, and `Saved in .tasks/<slug>` |
| An older offer, where one is still drawn | `A fresh start was offered`, `<slug> · you kept going` |

**Keep going** puts the resume command in the prompt, before text you have typed, which stays as the command's arguments; a `/clear` already there gives way to it. **Nothing is sent**: you press Enter.

How to reach the choices:

- In the terminal, with the prompt empty, press `c` for Start fresh or `k` for Keep going. In a prompt that holds text the keys type as usual.
- The choices are also buttons you can click. With a prompt that holds text, the keys are off and the buttons are the way to **Keep going**. No keyboard route to the card's buttons has been tested.
- In the desktop app, click a button, click the chat input, then press Enter.

A card acts only while it is the live one: the offer of the latest turn that ended with one. The next turn, a `/clear`, or a session start or end takes it away. It is never drawn as a placed row in the conversation, since the terminal has no keyboard route to a placed row's buttons. On a surface that draws no card, the answer's plain text is the offer.

## The ready to continue card

Right after a `/clear`, before you type, the space above the prompt reads `<slug> is ready to continue` and where it is, for
example `Review, round 2 · nothing is running yet`. **Continue** puts the command that goes on in the prompt: the one
the offer named, else `/quorum:run` in a run, else the task's own next command. After a map session it names the map and
fills `/quorum:map <map>`. **Nothing is sent**: you press Enter.

The next turn takes the card away. There is none when no task was on show, when the task is stopped (`ESCALATED`,
`HALTED`) or merged, or when the session ended in another way than a clear. Claude Code reports the desktop app's clear
as `other`, so that counts as one. The card lives in memory, so a restart of Claude Code drops it; the task is still
[picked up at the first message or command](running-a-task.md#picking-a-task-up-again).

<a id="the-resume-card"></a>

## The stop card

When a main-session answer holds a stopped run's [stop card](running-a-task.md#where-it-stops), the dashboard also draws it
above the prompt, in the terminal and in the desktop app: the reason, the task and where it was, then Why, Safe, To do and,
for a rethink, the ways on.

| Colour | When |
|---|---|
| Red | Something is broken: the checks kept failing, took too long or were cut off, or the main branch fails after a merge |
| Amber | The choice is yours: a rethink, a refused merge, something missing, or a question |
| None | You asked it to stop, it paused, or Claude had an error |

**A run that ends without printing one** gets a card from the task's files: `Interrupted by an error` when Claude's service
fails or refuses the turn, and the red cards when the Stop hook stops the task.

Its one button names what to do next and puts it in the prompt. Text you have typed stays after it. **Nothing is sent**: you
press Enter. The next turn, a `/clear`, or a session start or end takes the card away; the answer keeps the same facts as
plain text, which is also what `claude -p` and a resumed session show. No card is drawn when what it would put in the prompt
isn't one of Quorum's own for that task.

## Announcements

- **The words** are the badge's: `approve the plan` and `sign off the mockup` read the same in both. A question asked
  before the plan is ready reads `waiting for you`.
- **A question** is announced when its dialog opens, once per dialog. A turn that ends with the run waiting (as on a
  question in plain text) is announced once the run reads as waiting, unless a new turn has started. While a Quorum
  agent works the run is going, so nothing is announced until the last one ends.
- **A halt or an escalation** is announced each time the task on show changes to `HALTED` or `ESCALATED`, in place of
  the status toast. Nothing else is announced while it stays so: no waiting message, dead turn, or run's end. A task
  that left `ESCALATED` before its run ended gets the run's-end message.
- **A dead turn** is announced when it ends, while the run is still there.
- **The run's end** is announced when the run is gone, whether it ended or you ran `quorum-run leave`. A turn that
  dies as the run ends gets no message of its own.

| The run's end reads | When |
|---|---|
| `run ended · PR drafted` | The task's `pr.md` holds text that isn't blank, whatever the status |
| `run ended · plan approved` | A `BUILDING` task whose build hasn't started (no `base_sha`), as after `--until plan` |
| `run ended · spec written` | The same on the fast path, as after `--fast … --until spec` |
| `run ended · <where>` | Otherwise, the status in words: `building`, `in review`, `review done`, `ready for your review` |

- **The slug** is the task on show's, or else the last task the run showed. A run with no task drops it:
  `the run is waiting for you`, `run ended`.
- **Notification or toast:** it goes through Claude Code's `preferredNotifChannel`; Quorum has no setting for it. When Claude Code can't send the notification, the text is
  a toast for 15 seconds instead, never both, except with `terminal_bell`, which only rings: there you get the bell and
  the toast. A notification your system drops raises no toast; the rail and Run card still show the stop.
- **Not announced:** the run's opening questions (until a Quorum agent starts, the task on show changes, or the next
  turn starts; not in a session that starts or resumes mid-run); an interrupt (Esc); a sub-agent's question or dead
  turn; a task already `HALTED` or `ESCALATED` when it comes on show; a session that starts, clears or resumes after
  its run went; anything outside a run. After the plugin reloads there's no quiet start.

**The quiet toasts** stay as long as any Claude Code toast:

| Status | The toast in a run | The status alone (`csv-export: READY`) when |
|---|---|---|
| `CONVERGED`, MEDIUM or HIGH | `csv-export: CONVERGED · blind test next` | the run was started with `--until review` |
| `CONVERGED`, LOW | `csv-export: CONVERGED · final proof next` | never: a LOW review goes on to the proof and `READY` |
| `READY` | `csv-export: READY · drafting the PR` | the run was started with `--until review` |
| `AWAITING-HUMAN` | `csv-export: AWAITING-HUMAN · drafting the PR` | the run was started with `--until blind` |

The status alone means the run stops there, and the run's-end message follows.

## The cleared divider

- **When:** after a clear that carried a task, run or map over (the adoption moved a file), in the desktop app only, once
  per clear. A session with no cleared record, and one whose record is older than the app's process, gets none.
- **Words:** `Chat cleared · <slug> carried over at Review, round 2`, the line the hook prints, drawn as one row: a rule, a
  "clear" glyph, the line, a rule. A task found late reads `<slug> picked up at your second message` or
  `<slug> found when you ran /quorum:build`. `Chat cleared` is bold, and a command is code in the task's colour. The line
  is cut to the row's width, never wrapped.
- **Where:** under the first prompt after the clear; for a late pickup, where the task was found. Where the desktop app
  really puts the row is not checked yet.
- **The terminal** shows no divider; it has the hook's line.
- **The hook's line in the app:** whether the app shows the hook's line beside the divider is not checked yet, so both
  rows may show.
- **Where it reads from:** the [cleared record](reference.md#cleared-record).

## Quorum's calls in the conversation

- **What folds:** a command that only reads or keeps Quorum's own files (`quorum-state`, `quorum-files record`,
  `quorum-active-task` and the like, and `rm -f`, `mkdir -p` or `test` under `.tasks/`). Joined commands fold when each
  part is one of these. Anything else stays as it is: a pipe, a variable, a file written with `>`, a git or test
  command, and `quorum-branch`, `quorum-verify` and `quorum-session leftovers --remove`.
- **The line:** `› Quorum saved the task · 3 calls`, or `checked` when none of them wrote. Calls count together until Claude
  says something or does other work.
- **To see them:** press the line, or open the full transcript (ctrl+o).
- **A call that failed** shows in full. So does every call from before the plugin was loaded or reloaded.
- **Held back:** when one of [Quorum's guards](guardrails.md#what-blocks-you) refuses a call, its error text is drawn as a
  card, such as `Held back: an edit to a file the checks use`, with the file. Claude still reads the guard's own text.

## The Map card

- **Placement:** on a task whose state.md records `map` and `map_task`. Above the prompt, the order is the Now card,
  Task card, then Map card; the Run card comes first in both places. A task whose map folder is missing has none.
- **The phase:** Chart while there are no tickets; Tickets while any is open or claimed; Tasks once `tasks.md` exists
  and its breakdown review has voted, or a task names the map; Hand off in between.
- **Counts:** `Tickets 4/4` is resolved of in-scope tickets, and reads `4/4 in scope` when any is out of scope.
  `Tasks 1/3` is merged of all tasks.
- **The task line** adds `· next: 3 <request>` when another task is ready. It reads `· task states unknown` until the first states arrive, and just `task 4` when `tasks.md`
  doesn't list the task.
- **The task list** opens by itself while the task waits at the PR handoff, and when a task turns `ready`. A press's
  choice is kept per task until the next task turns ready. Its key line reads
  `key: the dots are Spec, Plan, Build, Review, Blind test, PR · – skipped`. Each row has its mark, `<n> <request>`
  (bold for the task on show), six stage dots (`–` for a LOW task's blind test), the current stage, and a line such
  as `merged · PR #55 · MEDIUM · 1 file · +12 · 1 important`.
- **A merged or finished task** with a file list opens its file tree, read-only, on a press.

## The map session

- `/quorum:map` records the session in `.tasks/.map-sessions/<session id>`. The map takes the rail and pane even with
  a task on show, and gives them back once the session leaves the map. Another session's map, even a crashed one's,
  doesn't show. A `quorum-map` call refreshes the dashboard at once.
- **The rail** shows `Map`, the current phase with its count, a dot per phase, the map's name, and the button that opens
  or hides the panels.
- **Its mark** is `◆` while a claimed grilling or prototype ticket, or the task breakdown, waits on you.

| Now card, by phase | Reads |
|---|---|
| Chart | `charting the map` |
| Tickets, one claimed | `ticket 02 · research`, its title and question, and a row per running agent. Grilling: `◆ waiting for you · answer ticket 04`; prototype: `◆ waiting for you · pick a variant for ticket 04` |
| Tickets, none claimed | `between tickets` and `2 ready` |
| Hand off | `hand off · writing the task breakdown`, then `hand off · reviewing the task breakdown` with its reviewer and voter rows |
| Tasks | `◆ waiting for you · approve the task breakdown`, with `clean` or `kept ✗2`; then `task 1 · building`. Both list `ready: task 3 <request>` |

| Ticket status | Means |
|---|---|
| `by you` (green `✓`), `by agent` (muted `✓`) | Resolved, by who decided it |
| `your answer` (`◆` amber) | A claimed grilling or prototype ticket |
| `in progress` (`●`), `claimed` (`○` dim) | Claimed, with an agent running in this session, or not (a stale claim never looks busy) |
| `ready`, `after 04` (dim) | Open, with its blockers closed, or still open |
| `out of scope` | Out of scope |

- **Tickets** has a summary such as `5 tickets · 2 resolved · 1 out of scope`.
- Each ticket is indented under the first ticket it waits on, at most three levels deep. An open ticket shows its
  type (`grilling · ready`).
- A press opens a ticket's detail line: the gist with `· decided by you` or `· decided by the agent`, the reason it's
  out of scope, or the question. Resolved and out-of-scope tickets start open.
- **Tasks** shows once `tasks.md` exists. **Decisions** reads `▸ Decisions  2 so far` (or `none yet`); each ends
  `· you` or `· agent`. Below them come a running `/quorum:review`, past reviews, and Other tasks.
- Above the prompt, the Now card comes first, and finished work folds into `▸ ✓ 3 finished tickets` and
  `▸ ✓ 1 merged task`.

## The file tree

- **Plan:** `2 files` counts every file a step names, and shows once the plan records its list. A plan finding counts
  on the step whose lines hold it, and is listed under `.tasks/<slug>/plan.md`. It stays on that step when a revision
  moves, renames or renumbers it, and is on no step once the plan drops it. Steps can't be pressed before the first
  plan-review round.
- **Build:** the header reads such as `5 of 9 planned files changed · 1 unplanned`. `●` is the step being built. A text file the plan marks `(delete)` shows a bright `D`, `−N` and, once its
  step is built, `✓`, even before it's gone. A binary one shows a dim `D` and no count.
- **Review:** a task HALTED after review or blind test, or ESCALATED during review, shows this tree unfolded. One halted
  at plan approval shows the Plan tree.
- **Pressing a step** again clears it; pressing another switches.
- **The Files tab** draws the tree at its own width. It is the panel's Folders page. With no task on show it reads `No task is open, so there are no files to show.`
- **No tree** in Spec, or before a list is recorded: the Files tab reads `No file has changed yet` and
  `The tree appears once the build records its first file.` A fast-path task has no Plan steps list.
- **Progress:** a file several steps name is `✓` only when all are built. A build not sliced into steps counts every
  step built once its proof exists. A task with no plan shows only `●`.
- **Line counts:** `bin` also marks a new file you can't read. A planned file shows none.
- **Narrow pane:** the name is cut in the middle first; the progress, letter and marks always stay.
- **Big changes:** under `show all` only, past 15 files, a folder with no open or `↻` finding and no unplanned file
  starts folded, and the header adds `clean folders folded (15+ files)`. A folder holding the edited file or the
  selected step's files stays open. Any other filter draws every shown file's folders open, and under it a press on
  a folder changes nothing.
- **Filters:** the Files tab's filter line, `show all  findings  changed  unplanned  not yet`, sets which files the tree shows: `a` every file, `f` files with a finding that isn't dropped (fixed ones included), `h` files with changed lines, `u` files no plan step names, `n` files not changed yet. In Review, while a finding isn't dropped, the tree starts on `show findings`; otherwise on `show all`. A filter that shows no file reads `No file has findings`, `No file has changed`, `No file is unplanned` or `No file is waiting to change`, with `press a to show all` under it.
  Press the key with the Files tab focused, or Tab to the filter and press Enter; either way the focus then sits on
  that filter's Button, and the next Tab moves on from it. Each filter's label says what it
  shows; the current one's adds `current` and how many files it shows. A pressed filter holds for its task and stage,
  through a reload, and lapses when the stage changes.
- **Folder rollups:** with a recorded list, a folder's Lines column reads `(+N −M · K open)`: the lines its files add
  and remove, and its open findings, a zero part left out. In a narrow pane it drops `· K open`, then the whole rollup.
  A tree with no recorded list keeps `N files`, and so does a folder whose rollup is all zero.
- **A file's diff** (in the terminal and the desktop app): press a file that has line counts, once the list records a base, to open its
  diff under its findings; press again to close it and fold the row, which hides its findings too. One diff is open at
  a time: opening another file's diff closes it, and so does a filter that hides its file. It draws whole hunks to 20 lines; after any cut, **Show all** draws it to 400,
  then puts the focus back on the file's row. Each line is cut at 120 characters with `…`, and the pane's edge ends
  each row, with no wrap. The tree scrolls under the keys line, and a row under it counts the rows below the view.
  One diff runs at a time, for 10 s at most; the last 20 diffs shown stay cached. The lines
  a diff can read:
  - `loading diff…` while git runs. After a failed run: `diff failed: …` with git's first error line, `diff failed: exit N` when git printed none, `diff timed out after 10 s`, or `diff failed: git could not start`. Before a run: `press to load the diff` after a reload, or once the cache dropped it. A press on a failed or unloaded diff runs it.
  - `binary file: no diff`, `no changes against base`, `diff too long: K of T lines shown` when 400 lines still cut it, and `no diff yet` for an unfolded file that can't show one, such as a file only planned.
  - `diff refused: the path isn't inside the repo`: the list's path, or a renamed file's old path, is empty, absolute,
    holds `..` or a control character, or names `.git`. It also shows for a file inside the repo whose path holds a
    `:`, a name that ends in a dot or a space, a folder named `git~N`, or an invisible format character
    (U+200C–U+200F, U+202A–U+202E, U+206A–U+206F, U+FEFF), since those can name `.git` on Windows or HFS+. git
    never runs for it.
  - `diff refused: the path is ignored`: an added file git ignores, such as a `.env`. Under a drawn diff, `changed since this diff · press to refresh` means HEAD or the file moved since the diff, and its last run took more than 1 s, so the turn's end didn't run it again; a press runs it, and a faster one runs again on its own.
- **VS Code and mobile** get the filters and the rollups, and no diff: a press there folds or opens the file.
- **`file_icons`** needs a [Nerd Font](https://www.nerdfonts.com/) (v3), and shows in the terminal only.
- **The file being edited** is highlighted for a moment in Claude's accent colour. `● editing` moves to the next file
  edited, and also clears when the task leaves Build and review. In Build, a file whose steps are
  all built, none of them the one being built, keeps its own mark. A file not yet in the list gets a live row, `● editing unplanned`, which
  a recorded row replaces; it's never written to `files.tsv`.

**Findings:**

- **Paths** are read from the project root, so `./`, an absolute path, or the task's worktree land on the same file.
  One-child folder chains merge into one row (`app/frontend/src/components/`).
- **The header** reads `kept nothing in round 2` when the round kept none, and keeps the last voted round while the next one reviews. A `/quorum:review` tree holds only the files
  with findings, and says run where a task says round.
- **Security:** a row with a `!` count, and the key, say `security` in words. A fixed or dropped security finding
  keeps a muted `security` and no `!`. Plan-review findings show the same way.
- **Awaiting re-review:** the voter row reads `kept ↻1 n1 → re-review` in place of `→ fix round`, and keeps that
  verdict, labelled `round 1: …`, while the next round reviews. A round that keeps the finding again shows `✗`.
- **Fixed:** a finding is the same one when its file and category match, whatever its severity, so one whose line
  moved isn't shown as fixed. A fixed nit or pre-existing finding just leaves the tree. A file with only fixed
  findings starts folded, unless the task is HIGH. A `/quorum:review` finding is fixed only when a later run
  reviewed a different range end.
- **Dropped on dispute:** the voter row reads `kept ✗1 n1 · 1 dropped on dispute → fix round`, so the counts add up.
- **Folds** are remembered through later rounds. **copy path** copies `path:line`.
