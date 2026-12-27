# Changelog

All notable changes to this plugin. Versions match `version` in `.claude-plugin/plugin.json`. To update an
installed copy, run `claude plugin marketplace update quorum`, then `claude plugin update quorum@quorum`, and restart
Claude Code.

## 0.22.0 (2026-12-26)

Quorum has a new look in the desktop app and the terminal: one row above the prompt, five panels and chat messages in
plain words. Small tasks and review fixes take fewer steps, and it can open the pull request for you. No action needed.

### Added

- **A Review panel.** It opens on what isn't proven yet, follows each requirement to its proof, and shows what every
  reviewer raised and what happened to it. See [The Review
  tab](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-review-tab).
- **A home page in the Quorum panel.** It lists every task by what needs you, with your maps, reviews, research and
  follow-ups, and buttons to start something. **‹ All tasks** opens it, and **Since you left** says what happened while
  you were away. See [The home
  page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-home-page).
- **The Files panel opens in reading order.** It says what to read closely and what to skim, each with why. Every file
  has its own page with its findings and diff, and a file you mark as read says if it changes afterwards. See [The Files
  tab](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-files-tab).
- **Comments on changed files.** Write one on a file or a line in the Files panel and send them together from the
  prompt. Each shows its answer: done, or why not. See [The Files
  tab](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-files-tab).
- **Diffs and drawings in the desktop app.** A changed file opens its diff there as it does in the terminal, and the
  Plan panel draws the order of work. See [A file's
  diff](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#a-files-diff).
- **A card to continue right after a `/clear`.** It names the task and where it is before you type, and **Continue**
  fills the command. Claude's first reply then starts with where you left off. See [Picking a task up
  again](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/running-a-task.md#picking-a-task-up-again).
- **Quorum can open the pull request.** `/quorum:pr-draft` shows you the description, then pushes the branch and opens
  the PR when you say yes. It never force-pushes and never merges. See
  [/quorum:pr-draft](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#quorumpr-draft).
- **Large tasks can be split into linked PRs.** When a plan would pass about 1,000 changed lines and has parts that can
  merge alone, plan approval asks whether to split it. See
  [/quorum:plan](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#quorumplan).
- **Before and after pictures in the PR.** For a change to a screen, Quorum takes them with sample data and uploads
  them. It needs a browser tool and a `gh` with `--attach`. See
  [/quorum:pr-draft](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#quorumpr-draft).
- **A changed check can't pass unnoticed.** Quorum keeps a copy of the requirements and checks you approved and compares
  them before the final proof. If one changed and you didn't unlock the file, the task can't be marked ready. See [What
  a task must
  prove](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/guardrails.md#what-a-task-must-prove).
- **Setup offers what a repo is missing.** `/quorum:init-pipeline` ends by offering a GitHub workflow that runs the same
  checks, and deny rules for commands that lose work for good. It writes neither without your yes. See
  [/quorum:init-pipeline](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#quoruminit-pipeline).
- **Each task keeps a record of what happened.** `record.tsv` holds each status change, what you answered, how each
  agent ended and each step's commit. See
  [`record.tsv`](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#record-tsv).
- **A guide to leaving Quorum to work on its own.** It covers auto mode, deny rules, the sandbox and cloud sessions, and
  what Quorum still asks you. See [Leaving Quorum to work on its
  own](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/running-unattended.md).

### Changed

- **The row above the prompt always reads in the same order.** It shows whose move it is, the stage, what is happening,
  a dot for each stage, one fact and one button, such as `● Build step 2 of 4  ✓✓●○○○  Next stop: your review`. See
  [What the rail
  says](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#what-the-rail-says).
- **Every stage reports in plain words.** Each finished build step leaves one line, and your review is one card: where
  to look, what nobody asked for, what wasn't checked, and how to undo it. See [What a task
  says](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#what-a-task-says).
- **A stopped run says why, what is safe and what to do next.** Its one button fits the reason, such as **Find the
  cause** or **Raise the limit**. A run that ends because Claude's service failed gets the card too. See [The stop
  card](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard-reference.md#the-stop-card).
- **The offer to clear a long chat reads in plain words.** It says what is saved and what each choice does. After a
  clear, one line says which task carried over and where it is. See [The /clear offer
  card](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard-reference.md#the-clear-offer-card).
- **Toasts and notifications start with the task's name and say what happened.** For example, `csv-export stopped: the
  checks failed 3 times in a row`. Statuses such as `CONVERGED` no longer appear in them. See
  [Announcements](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#announcements).
- **The Plan panel holds everything `plan.html` does.** It shows one page at a time and stays to the end of the task.
  Once you approve the plan, it opens on **Progress**. See [The Plan
  tab](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-plan-tab).
- **The Quorum panel says where a task is in plain words.** It shows the task's risk, its stage as a bar, whose move it
  is and when it next needs you, then what fits the stage. See [The Task
  card](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-task-card).
- **The Agents panel opens on what everyone is waiting for.** It shows each reviewer's question and what it found, and
  an agent that was cut off comes first. See [The Agents
  tab](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-agents-tab).
- **Quorum's own bookkeeping folds into one line in the conversation.** Press it to see the calls. A call that a guard
  refuses shows as a card that says what was held back. See [Quorum's calls in the
  conversation](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard-reference.md#quorums-calls-in-the-conversation).
- **Maps, research, reviews and setup end with one card.** It gives the outcome first, then the next step, with a button
  for it above your prompt. See [Research and
  maps](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/research-and-maps.md).
- **Quorum carries on once at a limit instead of stopping.** A LOW or MEDIUM task gets one more fix after the last
  review round, checked once. HIGH tasks, blockers, and security and accessibility findings still halt, and
  `stop_at_limit` keeps the old stop. See [At a
  limit](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/how-it-works.md#at-a-limit).
- **Two reviewers check a review fix.** After the first round of a LOW or MEDIUM task, the logic and tests reviewers
  read only the fix, and the others come back if either finds something important. HIGH tasks and security fixes keep the
  reviewers they had.
  See [Later rounds](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/how-it-works.md#later-rounds).
- **A small visible change can be LOW.** New wording or a label no longer needs a blind test and a full review panel
  when it touches at most three files and no risky path. Nothing changes until you approve the repo's list of risky
  paths. See [Small visible
  changes](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/how-it-works.md#small-visible-changes).
- **The final proof doesn't repeat checks that just passed.** When the repo's whole check script already passed on
  exactly the same files, the proof counts that pass and says so. See [What a task must
  prove](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/guardrails.md#what-a-task-must-prove).
- **Agents think as hard as their job needs.** The reviewers that decide what ships run at high effort, second opinions
  at medium, and the agents that sort and summarize at low. `CLAUDE_CODE_EFFORT_LEVEL` still sets one effort for all of
  them. See [Models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/how-it-works.md#models).
- **Quorum picks a stronger kind of test where one fits.** It can choose a run through the real flow, checks on many
  generated inputs, or the old version against the new one. It adds no test library without your yes. See [The shared
  test rule](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#the-shared-test-rule).
- **PR descriptions are shorter.** In a repo with no template, about 250 words show and the test details are folded. A
  draft that credits a tool or links a Claude chat fails its check. See
  [/quorum:pr-draft](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#quorumpr-draft).
- **A new map shows the question behind each ticket.** After charting, each ticket's title comes with what it asks. See
  [/quorum:map](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#quorummap).

### Fixed

- **A failing check that mentions a missing file no longer lets Claude finish.** Claude Code ignored the Stop hook's
  block when the failed check's output held `No such file` or `can't open`. See [What blocks
  you](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/guardrails.md#what-blocks-you).
- **A failed check's output always reaches Claude.** On a busy machine, Claude could be told that the checks failed and
  not why. See [What blocks
  you](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/guardrails.md#what-blocks-you).
- **A very long command or file can't slip past Quorum's guards.** At about 64 KB or more, the guards for `git commit
  --no-verify`, protected files, learned patterns and secrets could miss a match. See [What blocks
  you](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/guardrails.md#what-blocks-you).
- **A plan or spec no longer fails its check now and then for a requirement that is there.** The same fault could show a
  map's started task as ready again or drop a true quote from research. See
  [quorum-validate](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#quorum-validate).
- **A failed or stopped agent is no longer marked as done.** Its row says `failed` or `stopped`, a check that couldn't
  run says so, and a review round nobody has voted on no longer reads `0 important`. See [The Agents
  tab](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-agents-tab).
- **No unmerged task is missing from the list of other tasks.** Tasks waiting for you and halted ones were left out, and
  the list stopped at six. See [The home
  page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#the-home-page).
- **Files and findings stay on the right plan step.** Files no longer show as unplanned when the step names them after
  `Files:`, or names their folder. A finding follows its step when the plan is revised. See [Findings in the
  tree](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#findings-in-the-tree).
- **A question asked while the plan is being written no longer reads as plan approval.** `approve the plan` waits until
  there is a reviewed plan. See
  [Announcements](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/dashboard.md#announcements).
- **Quorum's scripts no longer stop early under a plain bash 3.2.** This happened on some Linux systems, and not on
  macOS, when a git command failed. See
  [Helpers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#helpers).
- **A new task always shows what Quorum already decided.** Before its questions, it lists choices such as the task's
  short name, so you can correct them. That list could go missing where Claude asks in plain text. See
  [/quorum:spec-and-eval](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.22.0/guides/reference.md#quorumspec-and-eval).

## 0.21.3 (2026-12-23)

A stopped run's resume card now looks like a card, with a button to pick the run up again, and plan approval forecasts
how long the build may take. No action needed.

### Added

- **A forecast at plan approval.** You see how many review rounds and how much build time to expect, taken from your
  earlier merged tasks of the same tier and a similar number of steps. With fewer than 3 earlier tasks of the tier,
  nothing shows. See [/quorum:plan](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.21.3/guides/reference.md#quorumplan).

### Fixed

- **A stopped run's resume card is drawn as a card.** It no longer shows only as a plain list in the chat: the
  dashboard draws it above the prompt, with a button that puts the resume command in the prompt. See [The resume
  card](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.21.3/guides/dashboard-reference.md#the-resume-card).

## 0.21.2 (2026-12-22)

A fix for the plan page when you open it from the chat: its tabs and section links work. No action needed.

### Fixed

- **The plan page's tabs work when you open it in the chat.** A tap on the bottom tab bar no longer fails with `A
  history state object with URL … cannot be created`, and in a wide window a section link no longer loads the
  surrounding site in the page's place. Render an older plan's page again to get the fix. See [The plan
  page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.21.2/guides/reference.md#the-plan-page).

## 0.21.1 (2026-12-21)

Two fixes for a build: the builder's report reaches its file, and the band's two step counts agree. No action
needed.

### Fixed

- **A build no longer loses the builder's report.** Where the build stage stopped with `a bare hand-back (status
  line · path), not a report`, the file now holds the report the builder wrote, and the stage reads it and goes
  on. See [Where it stops](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.21.1/guides/running-a-task.md#where-it-stops).
- **The band's two step counts agree on a plan built a step at a time.** The stepper names the step the build is
  on, the same one the badge names beside it, instead of counting the steps already built. See [The band and the
  Task card](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.21.1/guides/dashboard-reference.md#the-band-and-the-task-card).

## 0.21.0 (2026-12-18)

A run now keeps its task across a `/clear` and offers one at stage boundaries, a stopped run ends with a resume
card, and the dashboard has four tabs with a stage rail that shows where a task really is. No action needed.

### Added

- **The badge names what Quorum is doing.** Words such as `building 2/4`, `approve the plan` and `ready to
  build`, with a short form under 110 columns. The raw status is on the Task card.
- **A secret mask.** Tool words, command arguments and agent text are masked before the dashboard stores or draws
  them.
- **The record of the typed command.** The dashboard also reads `prompt.submit`, so it follows a command where
  Claude Code skips `skill.prompt`.
- **Your move above a question.** `◆ your move · <ask>` above the dialog, and an amber Now card.
- **`hooks/prompt-adopt.sh`, which picks the task back up after a clear.** At the first prompt after a `/clear` (the
  second in the desktop app), it moves the cleared session's task pointer, run marker and map marker to the new
  session and says what carried over, for example
  `Cleared 42 requests · my-task carried over at IN_REVIEW · next /quorum:review-loop`. It also writes the cleared
  session's usage row.
- **`quorum-active-task --adopt [--by <command>]`.** The same pickup at the first Quorum command, for when the hook
  hasn't made it. The stages and `/quorum:run` call it, `quorum-run enter` and `quorum-map enter` make it too, and
  its line ends `· found by <command>`.
- **The run marker saves the run's settings.** `quorum-run enter` saves the run's flags, and the new
  `quorum-run slug`, `quorum-run stage` and `quorum-run saved` save and print the task and the stage count. After a
  clear, `/quorum:run` with no flags goes on with the same task, flags and count.
- **A `simplified` key in `state.md`.** `/quorum:simplify-diff` records the commit it ran on, and `/quorum:run`
  skips the pass while the branch tip is unchanged.
- **The /clear offer as a card.** The dashboard draws the three offer lines as a card in the band, with the context
  bar, the gate and the saved files. **Clear now** and **Continue as is** fill the prompt with `/clear` or the resume
  command, and in the terminal the `c` and `k` keys do the same over an empty prompt. Nothing is sent. See
  [The /clear offer card](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.21.0/guides/dashboard-reference.md#the-clear-offer-card).
- **A `/clear` offer at three boundaries.** After the research approach is saved, between review rounds, and before
  the PR draft, a stage may end its turn with three plain lines: the context's request count, the `/clear` then resume
  command, and the resume command alone. It offers only once the context holds `clear_gate` requests (default 30, `0`
  turns it off), and never with `--yes`. The run's settings carry over the `/clear` and the resume command typed alone.
  The shared text is `skills/pipeline-laws/clear-offer.md`.
- **`quorum-run offered <session>`.** It marks the run marker `offered` and lowers `stages` by one, so the resume
  command's stage counts again. A flagless `quorum-run enter` treats `offered` like `adopted`, and drops it.
- **An `end_choice` key in `state.md`.** It takes only `pr`. `/quorum:run` saves it when it offers a `/clear` before
  the PR draft, and the next end gate clears it and goes to `pr-draft` without asking.
- **A divider in the desktop app after a clear that keeps the task.** It reads
  `Cleared <N> requests · <slug> carried over at <stage> · next <command>`. The adoption now writes
  `.tasks/.cleared-sessions/<id>`, which the divider reads. The terminal keeps the hook's line.
- **`hooks/pre-compact.sh`, a PreCompact hook that tells the compactor what to keep.** On a typed or automatic
  compaction it asks the summary to keep the task, its status and next step, where its state lives,
  the run's settings, the map's claimed tickets, and, word for word, any question awaiting an answer. It never blocks, and it says
  nothing outside a Quorum session.
- **A count of the requests in a session's context.** `quorum-session requests [--check] [--gate N] [SESSION_ID |
  FILE]` prints how many API requests the session's context holds since its last compaction. `--check` exits 0 at or
  over the gate and 3 under it.
- **A `clear_gate` setting.** The number of requests a session's context must hold before a stage offers a `/clear`,
  default 30. 0 turns the offers off.
- **An Agents tab.** One live row per Quorum agent this session started: its role and lens, the stage and round it
  works for (`plan r2`, `code r1`), model, time, tokens and
  calls, the current call with the two before it (a Bash command without its leading `cd <folder> &&`), and once it ended, the first line of its saved report. A running
  agent with no step for 90 s reads `quiet 95s since Bash` in amber.
- **An agent's log.** Press a row to unfold its last 20 calls and its latest answer. Every call's argument and every
  answer are masked before the dashboard keeps them, and the log is never written to a file.
- **A Files tab.** The task's file tree has a tab of its own.
- **Each tab names its keys.** A dim line in each tab says Shift+Tab reaches the tab row, Enter shows a tab, and
  ctrl+x x closes the tab you're in (on Quorum, the whole dashboard).
- **A show filter in the Files tab.** A line under the key reads `show all  findings  changed  unplanned  not yet`;
  press `a`, `f`, `h`, `u` or `n` to show every file, files with findings, changed files, unplanned files, or files
  not changed yet. In Review, with a finding not dropped, the tree starts on `findings`. A pressed filter holds until
  the stage changes, and a filter that shows no file says so, with `press a to show all`.
- **Folder rollups.** A folder row sums its files' lines and open findings, such as `(+12 −3 · 1 open)`.
- **A file's diff on press.** In the terminal, press a changed file to see git's diff under its findings: whole hunks
  to 20 lines, then **Show all** to 400. One diff is open at a time, and each line is cut at 120 characters. It
  reads `loading diff…` while git runs, says why when it can't draw (a failure, a 10 s timeout, a path outside the
  repo or ignored), and runs again at a turn's end when the file or HEAD moved, or reads
  `changed since this diff · press to refresh`. The tree scrolls under the tab's keys line, and a row under it counts
  the rows a long diff pushes below the view.
- **See which learned rule decided a finding.** Each review round and the end gate list the learned rules the
  reviews cited, with kept or dropped and the finding; `quorum-learned-rule cited <slug>` prints the same rows. At the
  end gate, "Wrong here" removes the rule or points you to `/quorum:codify-lesson` to rewrite it. It never restores a
  finding.
- **The overlap report as one card.** Plan approval, the end of the build and the PR draft now show the overlap
  report as one card (`quorum-overlap ... --card`): the other task, the shared files and which of them would
  conflict. With no shared file, one line says so.
- **The plan page works on a phone.** Below 60rem wide, a bottom tab bar splits it into five pages (Approve, Plan,
  Steps, Review, Files), and Back returns to the page before. Step cards pin their header and fold their code, files
  take two lines, the matrix becomes cards, the charts become coloured lists, and targets are at least 44 px.
- **The plan page opens itself, and is sent over Remote Control.** When a plan is ready for your approval, the plan
  stage opens the page once in your default browser (set `open_plan_page` to `false` to stop it; it never opens over
  SSH, in CI or with no display), and sends it over Remote Control as a file you can open on your phone.
- **`quorum-render-plan --open`** opens the page after it renders it.
- **A stopped run ends with a resume card.** A run that stops on a task before the task is done ends with a short
  card: the task's status, why it stopped, the command that resumes it, its branch and worktree, what is owed, and
  the last proof. A merge, a drafted PR, a stop before the task exists, a `/quorum:run <slug>` that can't continue
  the task, and a Stop-hook escalation at the run's turn end print no card.
- **`/quorum:run <slug>` continues a task.** Name the task's slug to pick it up from a new session, in the main
  working tree or the task's worktree.
- **Steer a run with a note.** A message you type while `/quorum:run` works is saved to `.tasks/<slug>/notes.md`,
  and the run replies `Saved for <stage> (<agent>)`. Every agent started after it reads the note, except the blind
  user. The spec wins over a note. A note that would change a requirement or a check asks `Keep as a note` or
  `Change the spec`, and `--yes` never answers it. `Change the spec` halts the task for
  `/quorum:spec-and-eval --redesign <slug>`, which moves the notes aside as `notes.halted-<n>.md`. Only the run's
  main session may write the file.
- **`quorum-session leftovers [--remove <id>]`.** It lists the pointers, run markers and map markers that other
  sessions left behind, with a hint whether a session file or a transcript still names each id, and adopts the
  calling session's own pre-clear files first. `--remove <id>` removes one id's files. It exits 1 when it found
  none, and 3 when a file is still there after the attempt, named on stderr; the others are still removed.
- **`quorum-run asked`.** It records that the leftovers question was asked, so a no holds for the rest of the run,
  also over a clear.
- **A SessionStart note for a reopened session's own markers.** On `resume` and `startup`, `hooks/session-laws.sh`
  names the session's run or map marker and the command that ends it.
- **A limit on the Stop hook's blocks.** The plugin option `stop_block_limit` sets how many times the Stop hook
  blocks before the task escalates (default 3, 1 to 10).
- **A `SPECCING` status while the spec is being written.** `/quorum:spec-and-eval` starts every task at `SPECCING`
  and sets the stage's end status last, so a spec cut off part way is no longer mistaken for a finished one.
  `/quorum:plan` refuses a `SPECCING` task, the Stop hook doesn't check it, and the dashboard places it on Spec with
  no **▶ Next**.
- **Resume a cut-off spec.** `/quorum:spec-and-eval <slug>` goes on with a `SPECCING` task from its saved answers
  in `request.md`, asking nothing already saved. `/quorum:run` resumes a `SPECCING` task the same way, and
  `--until spec` stops at the end of it.

### Changed

- **Next fills only allowed commands.** It shows on ready, sign-off, halted and merged moments. A stopped run's
  Next no longer adds `--yes`.
- **A clear keeps the task.** On a clear, `hooks/session-end.sh` no longer removes the session's task pointer, run
  marker and map marker, and writes no usage row, so the task, the run guard and the map guard go on in the new
  session. Other session ends clean up as before, and a resume still needs `quorum-active-task --set`.
- **The session start after a compaction repeats the task.** `hooks/session-laws.sh` adds a
  `Context compacted · <task> at <status> · next <command>` line after a compaction.
- **The dashboard opens as four tabs.** `Quorum │ Plan │ Agents │ Files`, in that order, at a session's start and at
  each `/quorum:*` command. Plan is there only while the task is PLANNING or BUILDING. A tab you close by hand stays
  closed until `/quorum-dashboard`, the **Dashboard** button, its line in the Quorum tab or a new session reopens it. Closing the Quorum tab
  closes the others, but Plan stays while the plan question is open.
- **The file tree moved to the Files tab.** The Quorum tab shows an Agents line and a Files line under the Now card
  instead. A closed tab's line says `closed, press to reopen`; press its tab name to reopen it.
- **The builder's report** quotes `quorum-checks`' check lines in its proof, writes `Not verified` on its own line,
  and breaks the logic on purpose when the only failure it saw before the code existed was a missing name.
- **Retro** sends its list and its question in one message where AskUserQuestion isn't offered.
- **A dropped `--fast`** (the tier came out MEDIUM or HIGH) is a line in the reply; the run goes on.
- **Eval cases** brought up to date: the model groups the scaffolds remember (`spec-remembers-models`,
  `map-handoff-review`, `build-in-slices`, `spec-asks-once`), no AskUserQuestion graders (eval runs don't offer it),
  `run-worktree-fallback` expects no worktree, and `spec-asks-once`'s proposal is judged by three focused graders.
- **A folder row in the Files tab shows its rollup instead of `N files`.** A folder with nothing to roll up keeps
  `N files`.
- **Clean folders start folded only under `show all`.** Any other filter draws every shown file's folders open.
- **A review that kept nothing reads `no open findings`,** not `no findings`, on the Task card, the Files row and the
  map, since the `findings` filter still lists files whose findings are fixed.
- **The plan page uses the full window width.** Prose stays at most about 90 characters wide.
- **Ready to approve.** The Decide callout is now a Ready to approve callout at the top of the page: the open Decide
  lines, the findings left and the checks files with the steps that unlock them, or `Nothing open`.
- **The plan page reads without scripts.** With scripts off, it shows plan.md as text.
- **`/quorum:run` and `/quorum:map` ask about leftovers.** They list another session's files and remove them only
  on a yes; `--yes` only shows them.
- **`quorum-active-task --set`'s warning names the removal command**, `quorum-session leftovers --remove <id>`.
- **The Stop hook retries a timeout once.** A timed-out check run gets one more run with up to twice the time, as
  far as the hook's own limit in `hooks.json` leaves room. Timeouts count in `stop_timeouts`, apart from failures
  in `stop_blocks`, and a run killed by a signal counts as a timeout. A pass resets both.
- **An escalation names its cause.** `state.md` records `escalated_cause` (`failed`, `timeout` or `killed`), the
  hook's log line names it, and the resume card and the dashboard's toast, Run card, announcement and next step
  say it. The dashboard's Checks section shows the Stop hook's timeouts beside its blocks.
- **A redesign moves the old proofs aside.** `/quorum:spec-and-eval --redesign` moves `proof-build.md`,
  `proof-final.md`, `simplify.md`, `plan.md` and `spec-review/` aside with the same `<n>` as `state.halted-<n>.md`,
  and starts the new design at `SPECCING`.
- **The stage rail shows where a task really is.** A stage counts finished only once its last write is there, and
  the current stage is marked `●` (working), `◎` (next: the stage **▶ Next** starts), `◆` (your move) or `✗`
  (stuck, or checks failing), with labels such as `Build · simplify next` and `Review · early blind`. The band, the
  Task card, the Now card and a map's task rows draw the same rail.
- **A failing proof reads `checks failing`.** The stage reads `<stage> · checks failing`, with no **▶ Next**, and
  the Now card says to fix the failing checks, then rerun the stage.
- **A retried build is proved again.** After the builder fixes a failing build proof, `/quorum:build` starts
  the prover again and checks the new `proof-build.md`.
- **An empty or blank `pr.md` no longer counts as drafted,** on the dashboard or in `/quorum:run`. A run at `READY`
  with an empty or blank `pr.md` drafts the PR.

### Fixed

- **`/quorum:run` sends its opening line every time.** Before the first stage, as a message of its own, it says the
  stages ahead, where it stops to ask, what `--until` stops, that it may offer a `/clear`, and the settings it carried
  over after a clear. Hands-on runs had skipped it.
- **The desktop app's `/clear` offer is a card.** It has a header, a context bar with the gate marked and a legend
  for each mark, the saved files, and the two choices side by side with native buttons, the recommended one primary. Before, the app drew the
  terminal's text rows. The buttons still only fill the chat input.
- **No divider note in the terminal.** With no app attached, the dashboard says nothing after a clear: the hook's own
  line is the terminal's record. Its notes in the app no longer double the `quorum:` prefix.
- **A running reviewer counts before it replies.** A reviewer that runs only on some tasks, such as the tests
  reviewer, is in the Now card's list and its `reviewers 0/5` count while it runs, not only once its reply exists.
- **An agent that goes on after its turn ended reads as running.** After `save-report.sh` blocks an agent's stop,
  the Agents line, the Agents tab and the voter's row show it running, not done or waiting.
- **`/quorum-dashboard` reopens missing tabs.** It opens the tabs that are missing, or closes every tab when all are
  up. The **Dashboard** button opens the missing tabs too, and never closes one.
- **`/quorum:build`, `/quorum:plan` and `/quorum:pr-draft` with a slug** now make it this session's task first
  (`quorum-active-task --set <slug>`). Before, a session with an id found no task in its helpers and stopped.
- **Builds in a sandbox that keeps `.git/worktrees` read-only.** The build checks for `EnterWorktree` before making
  a worktree and makes none without it, and `quorum-branch start --worktree` exits 4 (build in this working tree)
  when git can't make the worktree, deleting the branch git made for it. The prover's fail-before-fix checks fall
  back to a temporary clone there.
- **`quorum-simplify start` in Claude Code's Linux sandbox**, which binds `/dev/null` over a missing
  `.claude/settings.json`: a character device now counts as no file, not as a file it can't copy.
- **`quorum-report-check` corrects a `Summary:` line that undercounts** the findings in the file, with a note on
  stderr, instead of failing the report. One that counts more of any tag still fails.
- **Report files are cleared with each path written out**, since Claude Code asks before an `rm` with a wildcard or
  a variable in its path, and a run with no one to answer stops there.
- **A file many steps name keeps a readable name in the plan page's Files panel.** Its name keeps at least 12
  characters of width, and when its step chips don't fit beside it, they move to a line of their own below it and
  wrap inside the row, in the wide layout and on a phone.
- **A session opened on a folder above the repo finds its task.** Claude Code sets `CLAUDE_PROJECT_DIR` to the folder
  a session is opened on. When that folder is in no git repository and holds the repo, and the session has made a
  task its own in the repo (`.tasks/.active-sessions/<id>`), hooks now find that task, guard its check files, run
  its checks at Stop, and let agents write their reports. A repo there that the session hasn't made a task its own
  in stays outside the hooks, so its scripts never run. Such a session may have left a stray `.tasks/` folder in the
  folder above the repo: it can be deleted. The dashboard still shows no task in such a session; open the session on
  the repo to see the task there.
- **A timed-out check run's whole process tree ends.** Each run starts in its own process group, which gets TERM,
  then KILL, also on Git Bash, which has no `pkill`. A TERM, HUP or INT to the hook ends the run's group too.
- **`verify_timeout_s` reads as a whole number in range.** A value above 1700 reads as 1700, `0` as 300, and
  `600.0` as 600. `08` reads as 8, with no shell error.

## 0.20.0 (2026-12-16)

Builds and review fixes now run only the tests your changes reach, the builder gets a model of its own, and every
tool call runs its guards in one faster hook. No action needed.

### Added

- **Checks run only on what a task changed, until the final proof.** The builder, the Stop hook, the build proof and
  each review round's fixes now run your check script at the changed scope, against the task's base commit; the final
  proof still runs everything. A script whose test command can select tests by what changed runs only those; any
  other script runs everything, as before. See [A task, stage by stage](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/how-it-works.md#a-task-stage-by-stage).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.20.0/assets/check-scope-dark.svg">
    <img src="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.20.0/assets/check-scope-light.svg" alt="Which runs of a task's checks run only what its changes reach, and which run everything. The builder while it works, the Stop hook when the builder or the session finishes (skipped when the tree already passed), the build proof (which reports the builder's pass without running it again) and each review round's fixes run only the tests the changes since the task's base commit reach, when the check script has a changed-scope command, and every other check in full. The final proof runs everything, unless final_checks is ci: then only what changed, and the pull request waits on CI. A local merge runs the whole script on the default branch, whatever the setting." width="880">
  </picture>
</p>
- **`/quorum:init-pipeline` offers a changed-only test command.** It finds one for nx (`nx affected --base`), and
  for a test script that is one `vitest` (`--changed`) or `jest` (`--changedSince`) call; run it again on a set-up
  repo to add one. `quorum-render-verify --changed NAME=CMD` writes it into the check script by hand. See
  [/quorum:init-pipeline](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/reference.md#quoruminit-pipeline).
- **`final_checks` chooses what the final proof runs.** `full`, the default, keeps one whole run before human review.
  `ci` runs only what changed there too, and the PR description leaves the whole suite to CI as an unchecked item:
  choose it only when CI runs the whole suite on every pull request and blocks the merge. A local merge always runs
  the whole script afterwards. See [Known limits](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/guardrails.md#known-limits).
- **`quorum-checks --changed | --full` runs a task's checks at a scope.** The builder uses it, and a pass stamps the
  tree, so its stop right after its own passing run no longer runs the same checks again.
  `quorum-verify-stamp --full` asks whether a full run passed. See [Helpers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/reference.md#helpers).
- **A worker model for the builder.** `worker_model` is a fourth model group, holding only the builder, which writes
  the code an approved plan or a review's findings describe. The first task in a repo asks for it once and remembers
  it; with `--yes` and nothing chosen, the builder stays on your session's model. `/quorum:build` takes `--models`.
  See [Models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/how-it-works.md#models).

### Changed

- **From the second review round on, the builder's fixes run on your session's model,** whatever `worker_model`
  says: the worker model has had its try at that code. A `model_overrides` pair naming `builder` still beats both,
  and an empty `mechanical_model` now means the worker model. See [Models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/how-it-works.md#models).
- **The dashboard's Spend line names the worker choice.** The builder is left out of the model mismatch warning,
  since its later fixes run on your session's model by design. See [Choosing models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/reference.md#choosing-models).
- **The builder and the prover start with only the tools they use.** They used to load every tool in your setup,
  MCP servers and connectors included: about 56K and 52K tokens of starting context, against 8K to 11K for the
  reviewers. The builder no longer sees your MCP tools or web search; the prover still never edits.
- **Faster tool calls: one PreToolUse hook runs every guard.** It reads each call once, and a Bash call now starts
  14 programs instead of 63 and takes 74 ms instead of 205 ms on Linux, with a larger saving under Git Bash on
  Windows. What each guard blocks is unchanged; when one call breaks two guards' rules, you see the first refusal.
  See [When the hooks run](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/guardrails.md#when-the-hooks-run).
- **One git process fewer per active-task lookup.** `quorum-active-task` reads the branch from the worktree's `HEAD`
  file and asks git only when it can't tell, and `quorum-state fields KEY...` reads several keys in one call. See
  [Helpers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/reference.md#helpers).

### Fixed

- **`/quorum:review` starts the accessibility auditor and the security reviewer on their own model choice.** They
  could run on your session's model instead; they now run on the second-opinion and the deciding model, as in a
  task's review. See [Choosing models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/reference.md#choosing-models).
- **The secret guard finds a quoted password under mawk.** Where `awk` is mawk 1.3.4 (Ubuntu 24.04's default), a
  quoted value assigned to a name like `DB_PASSWORD` or `api_key` went into a commit unflagged. See
  [Known limits](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.20.0/guides/guardrails.md#known-limits).

## 0.19.0 (2026-12-15)

A code review reads less and starts fewer reviewers, a third model group runs the second-opinion agents on a model
you choose, and every agent's token use is now recorded per task. No action needed.

### Added

- **A third model group.** `standard_model` ("second opinion") sits between the deciding reviewers and the helpers:
  the pattern, docs and accessibility auditors, the source verifier, and the spec reviewer as the Spec Improver run
  on it instead of the deciding model. It defaults to `ask`, so the first task in a repo asks for three choices
  instead of two and remembers them in `.claude/quorum.json`. See
  [Choosing models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#choosing-models).
- **`model_overrides` pulls one agent out of its group.** The plugin option takes comma-separated `<agent>=<model>`
  pairs, such as `docs-auditor=inherit,pr-writer=inherit`. A pair beats the group for every task in the repo, and is
  never asked for. See [Choosing models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#choosing-models).
- **`quorum-plan steps-in-range <range>` prints only the plan steps a diff range touches**, with the plan's title.
  A diff-mode reviewer reads that instead of the whole `plan.md`, the largest thing it used to read, and falls back
  to the whole plan when the range changes a file no printed step names. See [Helpers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#helpers).
- **`quorum-review-brief` prints the part of a spec a reviewer needs.** It keeps the requirements the range's plan
  steps claim and the checks for them, dropping the rollback plan, the blind-test goal and the fast checks. Scoped
  to one plan step it measured 63% smaller than `rd.md` and `eval.md` together; a whole-branch range keeps every
  requirement and saves 3%. See [Helpers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#helpers).
- **`quorum-findings raised-by KEPT FILE...` names the reviewers whose findings survived the vote.** Findings are
  matched by `file:line`, so the voter rewording a header doesn't lose one. See
  [Helpers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#helpers).
- **A task records what each agent spent.** When an agent stops, a `SubagentStop` hook appends one row to
  `.tasks/<slug>/usage.tsv`: the agent, when it ran, the models it used, how many API responses it took, and its
  input, cache write, cache read and output tokens. No transcript text is kept, and a response spanning several
  lines is counted once. See [usage.tsv](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#usagetsv).
- **`quorum-usage` reads those records.** It prints a table for the active task, `--task <slug>` for another,
  `--all` for every task and session, and `--raw` for the rows. Tokens are counted, never priced, and the four
  token columns are separate meters that are never added together. See [usage.tsv](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#usagetsv).

### Changed

- **A code review round runs fewer reviewers.** The pattern auditor no longer runs on a diff, keeping its place in
  plan and map mode; the docs auditor runs on a diff only when the range changes a docs path. Across 357 measured
  diff-mode runs of the two, 6 findings survived. A MEDIUM or HIGH round is now 3 to 5 reviewers, was 4 to 6. See
  [The reviewers' lenses](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#the-reviewers-lenses).
- **A review round after the first starts fewer reviewers still.** It runs the Logic & Edge-Case Hunter always, the
  Test Adequacy Hunter when the fix touches code or tests, and of the architecture, docs and accessibility
  reviewers only those whose findings the last round kept. The range holds only that fix, so a reviewer that found
  nothing in it has nothing to re-check. See [The reviewers' lenses](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#the-reviewers-lenses).
- **One hook runs the three guards that watch the same tools.** `protect-checks.sh`, `map-guard.sh` and
  `run-guard.sh` were three entries on one matcher, so every Edit, Write, NotebookEdit and Bash call started three
  shells and looked the active task up three times; one hook now does it once, cutting 9 git processes per call to
  3. The first guard to refuse a call ends the hook, where a call breaking two rules used to print both refusals.
  See [When the hooks run](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/guardrails.md#when-the-hooks-run).
- **The build proof no longer re-runs `verify-completion.sh` on a tree the builder just checked.**
  `quorum-verify-stamp current` exits 0 when the stamp matches the tree, and `show` prints both keys; it runs no
  checks and writes no stamp. Only the build proof reads it — the final proofs and the PR-draft re-proof still run
  the script. See [What a task must prove](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/guardrails.md#what-a-task-must-prove).
- **The writing rule every agent reads is smaller.** `skills/pipeline-laws/writing.md` keeps all nine rules, the
  mode lists and the colliding glossary terms, at 5,821 bytes instead of 8,019. The catalogues it only pointed to
  moved to `writing-extra.md`, which an agent reads when it needs them, so a run no longer pays for them. The rules
  themselves are unchanged. See [Agents](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#agents).
- **The dashboard's Spend line names all three model groups**, and a model mismatch is reported per group. A spec
  reviewer is no longer checked for a mismatch, since its group follows its persona. See
  [Choosing models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.19.0/guides/reference.md#choosing-models).

## 0.18.2 (2026-12-15)

A review round no longer stops when a background agent hands back its report without writing the report file.
No action needed.

### Fixed

- **A background agent that hands back without writing its report no longer stops the round.** In the desktop app,
  the report hook now saves that agent's hand-back to its report file, where before the reply was lost and the
  stage stopped. Agents are also told to write the file before they hand back. See [When the hooks
  run](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.18.2/guides/guardrails.md#when-the-hooks-run).

## 0.18.1 (2026-12-14)

`/quorum:run` now moves a finished build of a small plan on to review, where before it could loop back to the build.
No action needed.

### Fixed

- **`/quorum:run` no longer sends a finished build of a 1-3 step plan back to `build`.** One builder builds a plan
  that small in a single pass, and the run now moves it on to `simplify-diff` and review, where before it could go
  back to `build` until the run's 12-stage limit. See [What runs after the
  build](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.18.1/guides/running-a-task.md#what-runs-after-the-build).

## 0.18.0 (2026-12-14)

Finding a map's next task is fast again, and the secret guard no longer blocks varlock's committed `.env.schema`.
No action needed.

### Added

- **`quorum-state index` lists every task in one pass.** It prints one line per task in the main working tree with
  its kind, map, map task and status. See
  [Helpers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.18.0/guides/reference.md#helpers).

### Fixed

- **Finding a map's next task takes a fraction of a second, not many seconds.** On an 18-task map in a repo with 42
  task folders, `quorum-map next-task` took about 17 seconds and now takes about 0.3, with the same output, so the
  dashboard's Tasks tab no longer runs out of time on a map that size. A failed read of the tasks now stops
  `quorum-map` with one line, where it could have offered a started task as ready. See [Mapping a large
  effort](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.18.0/guides/research-and-maps.md#mapping-a-large-effort).
- **The secret guard no longer blocks varlock's `.env.schema`.** Like `.env.example`, it's a committed file that
  declares your env vars and holds no real values. Only that exact name is exempt: `.env.schema.local` is still
  blocked, and a commit that adds a key to `.env.schema` is still stopped. See [What blocks
  you](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.18.0/guides/guardrails.md#what-blocks-you).

## 0.17.1 (2026-12-12)

Quorum's questions to you now ask one decision each, in plain words, and each option says what happens. No action
needed.

### Changed

- **Each question asks one decision, in plain words.** It says when your answer costs you more stops, agent runs or
  review work, and each option says what happens when you pick it. See [Questions to the
  user](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.17.1/guides/reference.md#questions-to-the-user).
- **The spec step lists what it decided, then asks each open choice on its own.** You correct the list in a reply,
  and the risk tier is always asked, with the fast path as one of its options. See [Running a
  task](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.17.1/guides/running-a-task.md).
- **Research runs when you pick it at the spec, on any tier.** Before, a LOW task needed `--research`. See [How it
  works](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.17.1/guides/how-it-works.md).

## 0.17.0 (2026-12-11)

The plan page now gives tests, build, infra, changelog and plugin work (agents, skills, hooks, scripts) a colour and
icon of their own, so you can tell at a glance which steps and files touch which part of your project. No action
needed.

### Added

- **The plan page colours eight more kinds.** tests, build, infra, changelog, agents, skills, hooks and scripts each
  show in their own colour and icon in place of grey `shapes`, and frontend, backend, data, ci and docs keep the
  colours they had. Each kind on a plan gets one of ten colour slots, used the same way across the page. See [The plan
  page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.17.0/guides/reference.md#the-plan-page).
- **A kind the page doesn't know gets a free colour.** It takes a colour slot no other kind on the plan holds, and a
  sparkle icon, in place of grey. `other` stays grey. See [The plan
  page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.17.0/guides/reference.md#the-plan-page).

### Changed

- **A file's kind comes from its own name.** In a step with a `Kind:` list, each file takes the listed kinds its name
  or folder matches, so in `Kind: hooks, tests` the file `tests/a.bats` is tests and `hooks/a.sh` is hooks. Without
  `Kind:`, names such as `main.tf`, `Dockerfile`, `package.json`, a `tests/` folder and `CHANGELOG.md` give infra,
  build, tests or changelog first. See [The plan
  page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.17.0/guides/reference.md#the-plan-page).
- **The planner names the new kinds.** The plan template and the planner list the core kinds (frontend, backend,
  data, tests, build, infra, ci, docs, changelog) and the plugin kinds (agents, skills, hooks, scripts).

### Fixed

- **A kind filter hides the files it leaves out.** In the plan page's File changes panel, a file without the pressed
  kind no longer stays in view, whether it sits in a folder with matching files or outside any folder. See [The plan
  page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.17.0/guides/reference.md#the-plan-page).
- **A "None. <why>" placeholder no longer counts as an entry.** A bullet under a plan's Checks changes, Docs,
  Accessibility, Lessons, Security or Risks that is `None` or `None apply` with its reason after a full stop, a dash
  or a spaced hyphen is now treated as empty, so the plan page header no longer says "1 checks change" and neither the
  plan page nor the dashboard lists it.

## 0.16.0 (2026-12-11)

Every agent now follows one shared writing rule, so reports and findings come back shorter and plainer, with their
facts, hedges and formats kept as they were. No action needed.

### Added

- **One shared writing rule for the text every agent writes.** `skills/pipeline-laws/writing.md` first keeps every
  fact, hedge, quoted identifier and format a helper reads, then applies short-sentence limits based on ASD-STE100
  Simplified Technical English: strictly for findings and reports, more lightly for plan prose, research and the PR
  description, where your repo's PR template wins. It never touches your code, commit messages or the docs written
  into your repo. See [The shared writing
  rule](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.16.0/guides/reference.md#the-shared-writing-rule).

## 0.15.2 (2026-12-10)

Quorum's scripts and hooks run faster, most of all on Windows, and four Windows-only failures are fixed. No action
needed.

### Changed

- **Quorum's scripts start far fewer processes, so stages run faster.** They look the active task up once per run,
  run git directly once it's known to work, and do in bash what they used to start `grep`, `cut` and `dirname` for.
  Under Git Bash, where each process start costs tens of milliseconds, `quorum-render-plan` takes about 1.5 s
  instead of about 5 s, and a `quorum-active-task` or `quorum-branch` call about a third less.

### Fixed

- **`quorum-ticket` writes `ticket.md` with LF line ends on Windows.** Its lines no longer end in a stray `\r`
  that the scripts reading the ticket then tripped on.
- **`quorum-render-review --from-detect` finds your stack's profile on Windows.** It no longer stops with "unknown
  profile".
- **On Windows, a repo whose path holds a `'` keeps its `quorum.json` settings.** The protect-checks hook no longer
  drops your `protected_paths`, nor the blind-test hook your `blind_block_dirs` and `blind_block_exts`.
- **On Windows, `quorum-files record` keeps its file list when a file can't be read.** It counts that file as
  `bin` instead of dropping the whole list.

## 0.15.1 (2026-12-10)

On Windows, the dashboard of a session working in a task's worktree shows that task again. No action needed.

### Fixed

- **On Windows, the dashboard of a session inside a task's worktree shows that task.** Git for Windows names a
  worktree's git dir as `C:/…`, which the dashboard took for a relative path, so it found neither the task's branch
  nor the main working tree's `.tasks/`, and showed "No active Quorum task".

## 0.15.0 (2026-12-10)

A run can now end by merging the task into your local default branch, side-by-side tasks warn about the files they
share, agents write their own reports, and one shared test rule means fewer, sharper tests. No action needed.

### Added

- **The end gate: merge locally, draft a PR, or stop.** A finished `/quorum:run` asks one question, also with
  `--yes`, which never picks the merge. `quorum-branch merge` refuses unless the task is finished, its proof is of
  the branch tip and git predicts no conflict, and the run then runs the checks again on the default branch. When
  they fail, the merge stays and the run shows the command that undoes it. It never pushes. See
  [the local merge](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/reference.md#merging-and-working-alongside-other-tasks).
- **A `MERGED` status.** A task whose work reached the default branch, through the end gate, a PR merged on GitHub,
  or a merge by hand, is marked `MERGED` by `quorum-state sweep` when the next `/quorum:run` or
  `/quorum:spec-and-eval` starts, and only when its proof is of what merged. The dashboard shows it green, with a
  `merged; done` toast. See [the MERGED status](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/reference.md#merging-and-working-alongside-other-tasks).
- **The overlap report.** `quorum-overlap` lists the files a task shares with the other unmerged tasks, and whether
  merging them would conflict. The plan approval, the end of the build and the PR draft show it. It only warns. See
  [the overlap report](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/reference.md#merging-and-working-alongside-other-tasks).
- **The PR draft checks the base.** Before it writes the description, `/quorum:pr-draft` proves a stale proof again
  and stops on a conflict with the default branch, naming the files. When both changed the same files, it runs the
  check script on a temporary merge. Quorum never rebases or merges the default branch in for you. See
  [the base check](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/reference.md#merging-and-working-alongside-other-tasks).
- **`/quorum:simplify`: a simplify pass on any branch, with no task.** It simplifies the current branch's own
  commits and leaves its edits uncommitted for you to keep or drop. It never edits check files, tests or protected
  paths, and puts every file back when it does. See
  [its guardrail](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/guardrails.md#what-a-simplify-pass-keeps).
- **`--switch-anyway`.** For `/quorum:build`, `/quorum:run` and `quorum-branch start`, it switches a busy main
  working tree's branch all the same. Only you choose it: `--yes` never does.
- **`quorum-report-check`.** It checks an agent's saved report for its kind before a stage relies on it, so a lost
  or malformed review can't converge silently. See [the report check](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/reference.md#agents).
- **One shared test rule.** `skills/pipeline-laws/tests.md` says when a new test is called for and what it must
  do. The spec, the plan, the builder, the reviewers and the voter all apply it, so a PR carries fewer tests that
  each catch a real defect. A bug fix still needs a test that fails before the fix. See
  [the shared test rule](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/reference.md#the-shared-test-rule).
- **A guide to working two tasks at once.** [Running a task](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/running-a-task.md#more-than-one-task-at-a-time) says what a
  worktree isolates and what it doesn't, what the busy-tree refusal, the overlap report and the base check tell
  you, and why to keep one session per task.

### Changed

- **Agents write their own reports and hand back one line.** Each report-writing agent Writes its full report to
  the file its prompt names, and may write only its own report. The chat shows one line per agent: the status line
  and the path. If an agent stops without writing the file, the report hook asks it once, then saves its reply
  there with a `.from-reply` marker.
- **The builder works from a build checklist, and says what it did not verify.** Its four rules: reach the callers
  and sibling forms, reuse before writing new code, test risky logic, and keep moved code's guards. The build's line
  shows its **Not verified** item. See
  [the build checklist](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/reference.md#the-builders-build-checklist).
- **The code reviewer reads a diff through five detail lenses and a lean lens.** Sibling call forms, defects a fix
  brings, two readers of one input, fail-open paths, and checks weakened inline. On MEDIUM and HIGH reviews, the
  lean lens flags over-built code, always as a nit. See [the lenses](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/reference.md#the-reviewers-lenses).
- **The Test Adequacy Hunter starts when code changes, not only when tests do.** On MEDIUM and HIGH reviews, any
  change outside the docs starts it, and new risky logic with no test is an `[IMPORTANT]` finding.
- **A simplify pass keeps the guards, and reuses before it keeps new code.** It never removes validation, error
  handling, security checks, accessibility, tests, or code that is there on purpose. Before it keeps new code, it
  tries the repo's own code, the standard library and the installed dependencies. It writes what it kept and what
  it replaced to `simplify.md`.
- **A busy main working tree keeps its branch.** `quorum-branch start` refuses (exit 5) to switch the main working
  tree while another task there is building, in review, in a blind test or escalated, or while a
  `/quorum:review --fix` runs. The build then asks how to go on: a worktree, switch anyway, or stop. See
  [the busy tree](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/guides/running-a-task.md#more-than-one-task-at-a-time).
- **Each Claude Code session has its own active task.** A session's task is kept in
  `.tasks/.active-sessions/<session id>`, so two sessions in one working tree no longer pick up each other's task.
  The hooks and the dashboard follow the session's own task. A terminal or CI uses `.tasks/.active`, as before.
- **A worktree needs only the bootstrap files that exist.** `--worktree` refuses only for a bootstrap file that is
  in the main working tree and not committed on the branch it starts from, so a repo with no `CLAUDE.md` can use
  worktrees. On Windows, the task's folder link is a directory junction, which needs no administrator right.
- **`quorum-branch start` and `remove` refuse before they touch anything.** Each refusal says what's wrong and
  changes nothing. `remove` also removes a worktree that a failed start left at `.claude/worktrees/<slug>`.
- **Changelog notes in a file per change, for contributors.** A change adds its notes in `changelog.d/<slug>.md`,
  and `assets/src/release.sh <version>` gathers them and sets the version, so two tasks don't conflict on the
  changelog. See [Releasing](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.15.0/CONTRIBUTING.md#releasing).

### Fixed

- **On Windows, a stage inside a task's worktree no longer reads as outside it.** The worktree's path is now
  recorded as `quorum-active-task` spells it (`C:/…`). A worktree started earlier keeps the old spelling until it is
  started again.
- **A task's folder is no longer copied, then deleted, under Git Bash on Windows.** `start --worktree` now makes a
  real link or puts everything back, and `remove` deletes only the link.
- **A merged `fix/` task reads as merged**, and `quorum-branch is-merged` gives the same answer from inside a
  task's worktree.

## 0.14.1 (2026-12-10)

The plan page works with classic scrollbars, and the guides are about half as long. No action needed.

### Changed

- **The README and guides are about half as long, and each fact lives in one guide.** Every dashboard state, mark
  and edge case moved to the new
  [`dashboard-reference.md`](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.1/guides/dashboard-reference.md),
  and [`reference.md`](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.1/guides/reference.md) has one block
  per command with a flags table.

### Fixed

- **Tabbing through the plan page's sticky nav or file panel no longer cuts off the focus ring** when the window is
  too short to show either in full. See
  [the plan page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.1/README.md#you-approve-the-plan).
- **The plan page's criteria matrix no longer scrolls sideways when a scrollbar takes up width**, as on Linux, on
  Windows, or on macOS with scroll bars always shown.

## 0.14.0 (2026-12-09)

Plans get a structured format, a Plan tab in the dashboard and a read-only `plan.html` page, and a spec can start
from a GitHub issue or another tracker's ticket. Plans and specs written before 0.14.0 are checked as
before. No action needed.

### Added

- **Plans follow one structured format that every plan view reads.** `plan.md` opens with an `## At a glance` block
  of `- **Decide:**` lines, each a question only you can answer with its recommended answer, and each step carries
  `Why:`, `Depends on:` and `Commit:`, with optional `Reuses:`, `Convention:`, `Trade-off:`, `Kind:`, and a
  `Sketch:` or `Diff:`, plus optional `## Flow` and `## Contract` sections. `quorum-validate plan` checks the new
  format, and an older plan gets exactly the checks it got before.
- **Plan-review findings carry IDs that a revised plan answers.** In plan mode each reviewer's finding has an `ID:`
  line, such as `L1` or `S1`, and a revision's `## Changes in round <n>` cites the IDs it answers, as
  `(answers A1)`, or `(answers user)` for your decisions. `quorum-findings check` refuses a malformed or repeated
  ID.
- **Start a spec from a ticket with `--from-ticket <ref>`.** On `/quorum:run` and `/quorum:spec-and-eval` it reads a
  GitHub issue (a number, `owner/repo#n` or an issue URL), another tracker's ticket through its MCP, or a pasted
  one, saves a dated snapshot to `.tasks/<slug>/ticket.md`, and maps each acceptance criterion to requirements in
  `rd.md`, which `quorum-validate spec` checks. The spec shows you the saved ticket to confirm, even with `--yes`;
  a ticket task skips research unless you ask and never takes the fast path, and no agent follows the ticket's
  text. See
  [Starting from a ticket](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.0/guides/running-a-task.md#stage-by-stage).
- **The dashboard's Plan tab shows a task's whole plan beside the dashboard while it waits for you.** It opens at the plan
  question when the terminal has room, or from the Plan card's `Plan` button, with the risk, the ticket, the
  approach, the build waves (`wave 2: steps 2 and 3`), a folded row per step with its review findings, a criteria
  table, the open questions and the top risks. You can write a note on each step and on the whole plan, saved to
  `.tasks/<slug>/plan-notes.md` while the task is PLANNING. See
  [The Plan tab](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.0/guides/dashboard.md#the-plan-tab).
- **`plan.html`, a read-only page of the plan to open in a browser.** Each time the plan stage saves a plan or a
  review round, `quorum-render-plan` writes `.tasks/<slug>/plan.html`, and the approval message shows its path. The
  page fetches nothing and approves nothing; it draws charts of the components and build waves, a card per step, a
  criteria matrix, what you need to decide and a file panel you can filter by kind, and the Plan tab links to it
  with a `copy plan.html path` button. See
  [The plan page](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.0/README.md#the-plan-page).

  <p align="center">
    <img src="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.14.0/assets/plan-page.png" alt="A plan page for the showcase task Export a report as CSV, streamed from the server, in a browser. On the left, the section list in four groups: Why (Overview, Ticket); Plan (The plan, Design, Build waves, Steps with the six steps numbered in their kind colours, and Criteria to steps); Review (Decide, Top risks); and Detail (The rest of the plan, Plan history). Under them, Kinds of work names frontend, backend, data, ci and docs, each with its icon, then Expand all and Collapse all. In the middle, the eyebrow Implementation plan, stream-report-export, round 2 of 2, and the title Export a report as CSV, streamed from the server (REP-142). Then the pills: Risk HIGH; Scope 6 steps, 13 files: 4 new, 2 deleted; Review 0 important, 2 nits; 6 of 7 criteria mapped, 1 left out; and 1 open question, 1 checks change, to Decide. Then the closed ticket card: Linear, REP-142, Users want to export a report to a spreadsheet, In Progress, 1 left out, and an Open in Linear button. The plan's approach follows in a callout under The plan, then the folded Design, how it works and the frontend to backend contract, and Build waves, 6 steps in 4 waves, 4 can run in parallel, each with its icon. Under Steps, 6, in build order, with Open all and Close all, step 1's card is open: Read report rows through a server-side cursor, wave 1, starts first, parallel with step 2, with a data chip and 2 files. Its sections show Why, Trade-offs and risks, and the start of Meets with R4 Big reports stream, from AC3. On the right, the File changes panel: 13 files, 4 new, 7 edited, 2 deleted, a bar by kind, the chips All, frontend, backend, data, ci and docs, and the folder tree: .github/workflows/ci.yml +3 -1 EDIT S5; docs/api.md +40 -0 EDIT S6; under server/, db/cursor.ts NEW S1, export/csv.ts NEW S2 and route.ts NEW S3, reports/query.ts EDIT S1 and routes/reports.ts EDIT S3; shared/api/reports.ts EDIT S4; under web/src/report/, ExportButton.tsx NEW S4, Toolbar.tsx EDIT S4, and exportCsvClient.test.ts and exportCsvClient.ts struck through, DEL S4; and CHANGELOG.md EDIT S6." width="880">
  </p>

- **Plan approval offers Approve, Revise and Change the spec, under a summary of the plan.** The `Approve plan`
  question asks up to three of the plan's open questions with it; Revise sends your Plan tab notes, or a typed
  answer, to the planner, and Change the spec halts the task for `/quorum:spec-and-eval --redesign <slug>`. Above
  the question the dashboard draws the plan's title, Approach, Checks, Decide, Scope, Risk and saved notes. See
  [Running a task](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.0/guides/running-a-task.md#stage-by-stage).

### Changed

- **Blind-test friction that's only reading comfort is CAUSED-LOW, and it never blocks.** CAUSED now needs a wrong,
  missing or misleading fact or a step that fails or can't be found, and the summary offers the CAUSED-LOW, RELATED
  and DATA-GAP items with follow-up drafts from every triage of the task, newest first. The dashboard's Blind test
  row adds ` · <n> low`, never in amber, and `quorum-lessons history` leaves CAUSED-LOW out of the blockers. See
  [What a blind test blocks on](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.0/guides/how-it-works.md#what-a-blind-test-blocks-on).
- **A task halted at plan approval shows on the Plan stage.** The band, the Now card and a map's row show it there
  with the Plan tree, and the HALTED toast outside a run reads `HALTED; see the post-mortem`.
- **A file the plan deletes counts as changed from the start.** `quorum-files record` gives a `(delete)` path that
  is a file at HEAD the letter `D` and its line count as lines removed, so the file tree shows a bright `D` and
  `−N`; a binary file stays a dim planned row. See
  [The file tree](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.14.0/guides/dashboard.md#the-file-tree).
- **Helpers say more when a call goes wrong.** `quorum-plan --help` and `-h` print its command list and exit 0, even
  outside a repo; `quorum-state get` on an unknown key prints `quorum-state: unknown key: KEY` on stderr and still
  exits 0; and `quorum-render-plan`'s "no task folder" error lists the tasks that have a `plan.md`.

### Fixed

- **Dashboard rows with CJK or fullwidth characters no longer run past their width.** Those characters now count as
  two cells when a row is cut.
- **`quorum-plan show` and `mechanical` no longer exit 141 on a plan with a large Steps section.** `show N` used to
  print nothing then, so in a sliced build of a large plan the step's builder got no step text and `quorum-files`
  kept its earlier file list.

## 0.13.1 (2026-12-01)

Agents' reports save themselves again with macOS's own `jq`. No action needed.

### Fixed

- **Stages no longer wait for an agent's report and then save the reply by hand when your `jq` lacks `--binary`,**
  such as macOS's `/usr/bin/jq`: the report hook passes `--binary` only when the `jq` on PATH accepts it. See the
  [guide](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.13.1/guides/running-a-task.md#one-command-quorumrun).

## 0.13.0 (2026-12-01)

`init-pipeline` can put Quorum's section in `AGENTS.md` instead of `CLAUDE.md`, and the blind user can no longer
read `AGENTS.md`. No action needed.

### Added

- **Quorum's section can live in `AGENTS.md`.** `init-pipeline` asks per repo whether it goes in `CLAUDE.md` (the
  default) or `AGENTS.md`, offers to add `@AGENTS.md` to an existing `CLAUDE.md` or to replace a symlinked one, and
  Quorum's agents follow `@` imports. A `--worktree` build needs an imported `AGENTS.md`, or a symlinked
  `CLAUDE.md`'s target, to be committed. See
  [`/quorum:init-pipeline`](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.13.0/guides/reference.md#commands).

### Fixed

- **`init-pipeline` no longer creates a bare `CLAUDE.md` that stops Claude Code loading an existing `AGENTS.md`.**
- **The blind user can no longer read `AGENTS.md` or `.claude/CLAUDE.md`,** or `claude.md` and `review.md` on a
  case-insensitive filesystem. See
  [the blind guard](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.13.0/guides/guardrails.md#known-limits).

## 0.12.1 (2026-11-24)

The dashboard follows a `/quorum:run` and tells you when it needs you, a blind user tries MEDIUM and HIGH builds
before review, and a hook saves agents' reports. No action needed.

### Added

- **The dashboard's band shows a running `/quorum:run`:** `autopilot · next stop: plan approval` while it goes,
  and `autopilot · waiting for you: plan approval` in amber and bold while it waits on you. Shorter forms take over
  on a narrow band or beside a problem, which still comes first, and the words never wrap; a run whose agents are
  still at work after its turn ends reads as going, and nothing of the run shows with no task on show or in a map
  session. See [The band](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.1/guides/dashboard.md#the-band).
- **The Run card heads the task's pane during a run:** `Run · autopilot · since 14:02`, how the run was started
  (`started with --until review --yes`, or `stops only where you must decide`), and the next stop, what it waits
  on, or why it stopped (`Run · stopped · started 14:02`). The Now card shows no Next while the run goes or waits,
  and says `the run goes on by itself`. See
  [The Run card](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.1/guides/dashboard.md#the-run-card).
- **A stopped run says so, and Next continues it with the same flags.** When the task is `ESCALATED` or `HALTED`,
  or the run's turn ended on an API error, a refusal or an interrupt, the band reads `run stopped` beside a Next
  that fills `/quorum:run` with the run's flags (`/quorum:run --until review --yes`), and the Run card says why
  (`interrupted · /quorum:run continues it`, `ESCALATED · fix the checks, then /quorum:run`); a `HALTED` task
  keeps its own Next and reads `HALTED · see the post-mortem`. See
  [the dashboard](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.1/guides/dashboard.md#during-a-quorumrun).
- **The dashboard tells you, once each, when a run you've looked away from needs you or stops:** a question
  (`csv-export: waiting for you · plan approval`), a halt or an escalation, a turn that dies on an API error or a
  refusal, and the run's end (`csv-export: run ended · AWAITING-HUMAN`, with where it stopped). It's a
  notification through Claude Code's own notification setting, with no Quorum setting, or else a toast for 15
  seconds (and the bell on a bell-only channel); the run's opening questions, an Esc and a sub-agent's question
  aren't announced, and a turn that ends while the run's agents work is announced only if the last agent ends and no
  turn starts. See
  [Announcements](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.1/guides/dashboard.md#announcements).
- **In a run the quiet toasts say what comes next:** `csv-export: CONVERGED · blind test next` (`final proof
  next` for a LOW task), `csv-export: READY · drafting the PR`, or the status alone where `--until` stops the
  run there. A halt or an escalation in a run is announced instead of toasted, and outside a run the toasts read as
  before.
- **An escalated run still reads `run stopped` when you come back, and you can fix the checks by hand.**
  `/quorum:run` keeps its marker on `ESCALATED` and marks it with the new `quorum-run escalated <session id>`, so
  the run guard lets you edit and commit until `/quorum:run` runs again; the marker goes when a later run ends on
  anything else, when the session ends, or with `quorum-run leave`. If the Stop hook escalated the task as the
  run's turn ended, the guard holds until `quorum-run leave <session id>` or a `/quorum:run` that continues it.
- **`quorum-run enter` takes `--until <stage>` and `--yes`,** which `/quorum:run` passes on from you and writes
  to the run's marker (`.tasks/.run-sessions/<session id>`), so the dashboard knows where the run stops next. An
  unknown flag or stage is refused and leaves an existing marker unchanged.
- **A hook saves each agent's report, byte for byte, to the file its prompt names under `.tasks/`.** The new
  `SubagentStop` hook `hooks/save-report.sh` writes it and never blocks a stop, and a stage saves the reply by
  hand only if the file isn't there within 10 seconds (an older Claude Code, or the hook is off). A task's folder
  gains `review/builder.md`, the fix builder's last report, and `plan-prev.md`, the plan before the planner's
  revision. It never writes `rd.md`, `eval.md` or `state.md`
  ([guardrails](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.1/guides/guardrails.md#guardrails)).

### Changed

- **A blind user tries a MEDIUM or HIGH build before review, so round 1 reviews a change that already works.** The
  early blind test runs the blind user and the friction triage only, after `simplify-diff`, writes
  `blind/early-<n>.md` and `blind/early-triage-<n>.md`, and sends its blockers to the review loop to fix first; it
  never halts the task, `--until build` stops before it, and `state.md` gains `early_blind` and
  `early_blind_sha`. See the
  [guide](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.1/guides/running-a-task.md#one-command-quorumrun).
- **The later blind user is skipped when the early run already covers the code:** the early run was `clean`, only
  test files (never Markdown) changed since, and the task isn't a UI change. `state.md` logs
  `## Blind test skipped`, a due security pass still runs (`blind/security-skipped.md`), and the PR draft notes
  that only the early run tried the code. See the
  [guide](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.1/guides/running-a-task.md#one-command-quorumrun).

### Fixed

- **The bash hooks and helpers no longer break on a Windows clone with `core.autocrlf` set:** every text file
  checks out with LF on every platform (`.gitattributes`).

## 0.12.0 (2026-11-18)

The dashboard shows the task's changed files as a tree with the review's findings under them, along with the plan's
steps, the map a task came from, and any unmet requirement. The stop check skips a tree it already passed.
No action needed.

### Added

- **The findings the verifier kept show as a tree of their files.** On the Now card, the `/quorum:review` card, and a
  finished review's row, each folder rolls its findings up by mark (`✗` important, `n` nit, `p` pre-existing), and a
  press folds a folder or shows a finding's full title, its confidence, and a **copy path** button. Every finding
  shows, nits included, and one with no location sits under **other**. See
  [findings in the tree](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.0/guides/dashboard.md#findings-in-the-tree).
- **The tree keeps fixed and dropped findings.** An important finding an earlier round kept that a later round no
  longer keeps shows as `✓ round 1 → fixed by round 2`, folded unless the task is HIGH. A finding the voter dropped
  on dispute shows dim as `dropped on dispute in round 1`.
- **`↻` marks a finding awaiting re-review.** An important finding whose file the round's fix changed shows `↻`
  until a later round reviews it, and the voter row reads `→ re-review`.
- **The file tree shows in every stage.** In Plan it lists the files the plan's steps name
  (`4 steps · 9 files, 3 new`), in Build the change so far (`5 of 9 planned files changed · 1 unplanned`), and in
  Review the same tree with the findings; from Blind test on it folds to one `▸ Files` row. Each file row shows its
  plan progress (`✓` built, `○` not yet, `*` unplanned), its git letter, its line counts (`+86 −3`), and its step
  (`s3`). See
  [the file tree](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.0/guides/dashboard.md#the-file-tree).
- **`file_icons` option.** Set it to `nerd` for Nerd Font file type icons beside the tree's files and folders, in the
  terminal only. It's `off` by default.
- **Each task records its changed files in `.tasks/<slug>/files.tsv`.** `quorum-files record` writes each file's git
  letter, its line counts against the merge-base, the plan steps that name it, and whether it changed since the last
  round. The plan, build, review-loop, and blind-test stages record it at their save points.
- **The file an agent is editing shows `● editing` in the tree.** In Build and review, the file an agent last changed
  with Write, Edit, or NotebookEdit keeps `●` and `editing` until another file is edited, that agent's turn ends, or
  the task leaves Build and review. Edits made through Bash don't show. See
  [the file being edited](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.0/guides/dashboard.md#the-file-being-edited).
- **The Now card lists the plan's steps.** In Plan and Build each step reads like
  `○ 2 Export endpoint  ✗1  2 files · req 1, 2`: its mark, its title, the plan review's findings on it, its files, and
  its requirements. A press highlights the step's files in the tree, and from Review on the list folds to
  `▸ Plan steps  3 of 3 built`.
- **The Task card sums up the change.** Once the build starts, a footprint line reads
  `12 files · +268 −11 · 1 important · 1 nit · 1 pre` (or `not reviewed yet`, or `no findings`). The band adds
  `12 files` once the band itself is 110 columns or more, which a docked pane can prevent. See
  [the dashboard](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.0/guides/dashboard.md).
- **The dashboard names an unmet requirement.** With a proof saved, the Requirements row reads `3 of 4 met` and, while
  one is unmet, `R3 <title> unmet, and 1 more`. From `CONVERGED` on, a requirement a current proof leaves unmet also
  shows on the stepper's Review stage (`!`), in the Now title (` · R3 unmet`), and first in the band (`R3 unmet`).
- **The Checks row names the proof's commit.** It reads `24/24 pass @ eb6c1c1`, and adds `· stale` when the proof ran
  at a commit other than HEAD. A stale proof is never green, and the band reads `checks stale`.
- **A `▸ Blind test` row at the PR handoff.** In `READY` and `AWAITING-HUMAN`, the Now card shows the last blind run,
  such as `▸ Blind test  run 1 · reached · 0 blockers · 0 caused`: green when the run is clean, amber and open by
  itself otherwise. A press opens it to that run's Blind test rows; LOW tasks and tasks with no blind run show none.
- **Findings can be marked as security issues.** A finding may carry a `Security: <kind>` line after its
  `Confidence:` line, such as `Security: injection`: the security reviewer always writes one, and the code reviewer
  and the pattern auditor add it to an exploitable vulnerability. The tree shows `security` before such a finding's
  title and `!` after the count that holds one (`✗2!`).
- **The Map card.** A task started from a map shows a Map card with the map's phases as a stepper,
  `task 1 of 3 · <request> · next: 3 <request>`, and a `▸ Tasks  1 of 3 merged` row with each task's state, stage
  dots, PR, tier, and footprint. Task states refresh in the background about every two minutes, asking git, or GitHub
  through `gh` for a task with a PR, whether a task merged. See
  [the Map card](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.0/guides/dashboard.md#the-map-card).
- **The map session pane.** While a session works a `/quorum:map`, the band shows a ` MAP ` badge, amber while the
  map waits on you, and the pane shows the Map card, the Destination, a Now card for the phase, the Tickets under
  their first blocker with their status, the task list, and Decisions. See
  [the map session](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.0/guides/dashboard.md#the-map-session).
- **The stop check skips a tree it already passed.** After a pass, the Stop hook stores a key for the tree in
  `.tasks/<task>/verify-pass`, and a later stop with the same key exits at once; any failure deletes it. It needs no
  setup. See
  [what the key leaves out](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.0/guides/guardrails.md#known-limits).
- **`Final proof only.` rows for slow checks.** An `eval.md` row whose Passes when starts with `Final proof only.` is
  left out of the build proof, which reports it `SKIPPED`, and run by the final proof, which fails unless it passes.
  Existing `eval.md` files keep working; mark your slowest rows to opt in. See
  [the reference](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.12.0/guides/reference.md).

### Changed

- **Reviewer, voter, builder, and round rows read in the tree's marks.** A reviewer row reads `✗1 n1`, the voter row
  `kept ✗1 n1 → fix round` (with `· 1 dropped on dispute` when it dropped any), and the builder row `fixes ✗1`. The
  separate verdict line is gone.
- **Review rounds show the plan's rounds beside the code's:** `plan r1 ✗1 · r2 clean  code r1 ✗1 · r2 reviewing`.
- **The Now card's tree holds the whole change.** It shows all the task's changed files, not only the ones with
  findings; a `/quorum:review` tree still shows only the findings' files.
- **The checks lock catches more spellings of an unlock.** Besides the plain form, it blocks
  `quorum-state … push|set|clear unlocked` given `--root`, a `--task` or `--root` value written as `$(…)` or in
  backticks, a call split over `\`-newline continuations, or a `bash`, `sh`, or `exec` prefix, among others.
- **Hooks start fewer git processes.** The helpers and hooks find a working git once and share it, so the five
  PreToolUse hooks start at most 25 git processes for one Bash call.

### Fixed

- **A Write or Edit under `.tasks/` given with backslashes no longer leaves the dashboard stale.** A Windows path such
  as `C:\repo\.tasks\csv-export\review\round-1-logic.md` now refreshes the pane.
- **`quorum-findings scope` no longer drops a finding cited with an absolute path** as outside the change. The repo's
  root, its `pwd -P` form, a task worktree's, or a Windows `C:\…`, `C:/…`, or Git Bash `/c/…` path now matches like
  the relative path, and a cited file's lint-ignore line is read from the repo root.

## 0.11.3 (2026-11-15)

Quorum's guards read Windows paths written with backslashes, so researchers can save their findings on Windows and
protected files stay protected there. No action needed.

### Fixed

- **Researchers' Writes are no longer blocked on Windows.** The checks lock let a researcher write only under the
  research folders but matched forward slashes only, so every researcher's Write, given a backslash path, was
  blocked. It now reads backslashes as slashes, which also blocks an Edit or Write of a protected check file
  (`verify-completion.sh`, a CI config, the task's `rd.md` or `eval.md`) given with backslashes during a build.
- **The other guards no longer let Windows paths through.** With backslashes, the secret guard let a Read of `.env`
  or a private key through, the blind-test hook let the blind user read a file in a blocked folder such as `app/`,
  and the map and run guards let a write into the repo through or blocked one into `.tasks/`. They now read
  backslashes as slashes, and the map and run guards take a `C:/` path as absolute. See
  [guardrails](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.3/guides/guardrails.md#guardrails).
- **A researcher no longer reports a file written when it isn't there.** It reads the file back and reports the
  error if it's missing, and deep research reruns a missing findings file's researcher once, then lists it under
  Remaining gaps. See
  [researching before you build](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.3/guides/research-and-maps.md#researching-before-you-build).

## 0.11.2 (2026-11-13)

`/quorum:run` no longer fixes code before the build starts, the guards read Bash commands more precisely, and the
README is shorter. In a new baseline eval, a session with Quorum fixed a failing test in 10 of 10 runs, and 0 of 10
without it. No action needed.

### Changed

- **The README leads with what Quorum does.** It and the plugin's descriptions say Quorum checks Claude Code's work at
  every stage, with separate agents that have to agree, and name all three ways in: a task, any diff, or a map.
- **A shorter README, with guides for the details.** The README keeps what Quorum is, a quick start, the agent map,
  the commands, and the main guardrails; everything else moved, unchanged, to `guides/`. See
  [the guides](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.2/README.md#guides).

### Fixed

- **`/quorum:run` no longer fixes things itself before the build.** Reading the code for the spec, the model would
  make an obvious fix and skip the plan, the builder, the review, and the proof. A new hook, `run-guard.sh`, blocks
  a `/quorum:run` session's main conversation from editing files outside `.tasks/` or committing until the task's
  build starts, and a fix it finds goes into the spec. Quorum's agents aren't affected.
  See
  [guardrails](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.2/guides/guardrails.md#guardrails).
- **The guards no longer misread Bash commands.** The map guard and the checks lock no longer take a heredoc's text
  for commands, a `$variable` or an option for a path, or a `sed -i` script's words for files. They resolve a write
  against the command's `cd`, and let through a bare file name they can't place.

## 0.11.1 (2026-11-12)

Two animations in the README walk through a feature and a bug fix, and maps clean up after their sessions and stop
at 99 tickets. No action needed.

### Added

- **Two workflows, start to finish, in the README.** Two animations show what you type and what runs: a feature
  charted as a map and built through every stage, and a bug fix with `/quorum:run --bug --fast`, from the
  reproduction to `Bug: VERIFIED`. Each marks where Quorum stops for you and where a check sends work back. See
  [two workflows](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.1/README.md#two-workflows-start-to-finish).

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.11.1/assets/workflow-feature-dark.svg">
    <img src="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.11.1/assets/workflow-feature-light.svg" alt="Animation: a feature from a map to a merged task. You type /quorum:map with the idea: you name the destination, and it charts 6 decision tickets; two research tickets start at once. Then /quorum:map with the map's slug, one ticket per session: a researcher gathers the code facts, you decide, and the Feasibility Critic checks each decision. With nothing left to decide, it writes tasks.md with 3 slices, reviewed in map mode, and you approve it. Then /quorum:run --map: task 1's spec comes from the map's decisions; you approve the reviewed plan; the builder writes tests first; review round 1 sends an unescaped CSV field back to the builder, and round 2 converges; the blind test passes; the proof passes and the PR is drafted, and once you merge it, task 2 is ready." width="880">
  </picture>

### Fixed

- **A map session's marker no longer outlives its session.** A session closed or cleared partway through
  `/quorum:map` left its `.tasks/.map-sessions/` marker behind, so the map guard kept blocking it on resume; a new
  SessionEnd hook, `map-session-end.sh`, removes it. For a crashed session, `quorum-map sessions` lists what's left,
  and `/quorum:map` with no arguments shows it and offers to end it.
- **A 100th ticket no longer reuses a number.** Tickets are numbered `01` to `99`, and `quorum-map new` now refuses
  past 99.
- **A map's code questions no longer go without their facts.** Working a grilling ticket about the code,
  `/quorum:map` read the code itself when the facts looked small and skipped the facts-only researcher, leaving no
  facts file to cite.
  It now starts the researcher every time. See
  [mapping a large effort](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.1/README.md#mapping-a-large-effort).

## 0.11.0 (2026-11-11)

Maps chart an effort too big for one task, `/quorum:retro` looks back over finished work, and Quorum asks in grilling
rounds wherever a decision is yours. No action needed.

### Added

- **`/quorum:map <idea>` charts an effort too big for one task as a map of decisions.** It names the destination, grills
  breadth-first for the open decisions, and charts them in `.tasks/map-<slug>/` as at most 8 tickets, each a question
  (`grilling`, `research`, `prototype`, or `task`) with the tickets it waits on; each later `/quorum:map <slug>`
  resolves the next ticket with you, and `--revise` reopens a decision and lists what rested on it. Once nothing is left
  to decide it writes `tasks.md`, the destination as Quorum tasks, and if the idea fits one task it says so and writes
  nothing; see [Mapping a large
  effort](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.0/README.md#mapping-a-large-effort). After Matt
  Pocock's [wayfinder](https://github.com/mattpocock/skills) skill.

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.11.0/assets/map-flow-dark.svg">
    <img src="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.11.0/assets/map-flow-light.svg" alt="From a problem to merged code. 1, chart it with /quorum:map and the problem: the destination, grilled until it's one or two concrete lines, plus what's out of scope; a breadth-first survey of every open decision; then at most 8 tickets, with research tickets started at once, in parallel. If it fits one task, charting stops and points to /quorum:spec-and-eval. 2, decide, with /quorum:map and the map's slug, one ticket per session: claim the first ticket waiting on nothing still open; you decide, after a researcher gathers the facts a code question rests on; the Feasibility Critic checks the decision against the code and earlier decisions; then the next ticket, in the next session. 3, hand off, once nothing is left to decide: tasks.md, vertical slices with a tier, what each waits on, and the decisions behind it; a review by the architecture reviewer, the pattern auditor, the security reviewer for HIGH tasks, and the voter; then you approve it. 4, build each task with /quorum:run --map: the spec comes from decisions.md; the whole pipeline runs, plan, build, review loop, blind test, proof; it drafts the PR and you merge it; then the next task whose blockers have merged. 5, learn with /quorum:retro. A map session plans only: a hook blocks it from changing the code." width="880">
  </picture>

- **Quorum's agents work the map.** Research tickets start at once, a `researcher` each (a deep research for a weighty
  one), a code or dependency question gets a facts-only `researcher` first, and the `spec-reviewer` checks a grilling or
  prototype decision against the code and the map's earlier decisions before it's recorded. The task breakdown is
  reviewed by the `code-reviewer`'s Architecture, Security & Drift Hunter, the `pattern-auditor`, and for HIGH tasks the
  `security-reviewer`, then voted on by the `verifier-voter`, before you approve it.
- **`/quorum:run --map <map>` starts a map's next ready task and takes it through every stage.** `/quorum:spec-and-eval
  --from-map <map> <n>` starts one once the tasks it waits on have merged. The spec saves the map's decisions to
  `decisions.md`, writes them into the requirements and non-goals, and doesn't ask again what the map decided; the spec
  reviewers and the planner read them too, and `state.md` records `map` and `map_task`.
- **A map session can't build.** The new `hooks/map-guard.sh` blocks edits to the repo outside `.tasks/`, Bash writes
  into it, commits and pushes, and `quorum-branch start`. It applies only to the session that's working on a map.
- **`bin/quorum-map` keeps a map without a model.** It tracks tickets, blocking edges (refusing cycles), the frontier,
  claims, resolutions and the map's index, out-of-scope rulings, reopening, and the task graph, and `check` reports a
  broken map. Only you can answer a `grilling` or `prototype` ticket: `resolve` refuses one the agent answered.
- **Quorum asks in grilling rounds wherever a decision is yours.** A new `grilling` skill, which Claude can also use on
  its own, asks every question that can be asked now, each with a recommended answer, and nothing the code or an earlier
  answer settles. The spec asks follow-up rounds, confirms the approach and the research's assumptions, and brings you a
  spec-review finding only you can settle; plan approval asks the plan's open questions instead of leaving them to the
  builder, a redesign grills what its option leaves open, and `/quorum:research` offers a round on its assumptions
  ([Where Quorum asks you](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.0/README.md#where-quorum-asks-you)).
- **`/quorum:retro` finds what the next build should do differently,** looking back over a task, a map, a session, or
  every task since a date (`--since`). It reads Quorum's records and the session logs (the new `quorum-session`
  summarizes a log as counts, never its content), ranks what it finds most severe first, from checks and review rules to
  broken commands and Quorum settings, and applies only what you pick, in `codify-lesson`'s cheapest-form order. It
  saves the retro to `.tasks/retro-<date>/` so the next one doesn't propose a declined idea again ([Learning from
  mistakes](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.0/README.md#learning-from-mistakes)). After
  Matt Pocock's `retro` skill.
- **The PR draft ends with the merge's danger:** a one-way or two-way door call and the blast radius.
- **The planner plans a wide rename or retype as expand–contract steps,** each leaving the checks passing, instead of
  breaking every caller at once.
- **`/quorum:codify-lesson` looks at the environment too.** It first offers to wire in a check the repo already has but
  `verify-completion.sh` doesn't run, and offers a one-line pointer in `CLAUDE.md` when an agent couldn't find
  something. `--audit` also lists steering lines that do nothing: rules a check now enforces, lines that restate any
  agent's defaults, and pointers to files that are gone.
- **`quorum-branch is-merged <slug>` tells whether a task's work merged,** with or without a worktree.

### Changed

- **The README is reorganized around what you have in front of you.** It opens with a short quick start and a "where to
  start" table, then how a task moves through the stages, a new diagram of a map's flow, running a task, research and
  maps, reviewing any diff, where Quorum asks you, and learning from mistakes. A [commands
  table](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.11.0/README.md#commands) lists every command and its
  options, and the `.tasks/` tree shows maps, research, reviews, and retros.

## 0.10.0 (2026-11-11)

Hooks guard a task's checks and your secrets, the final proof gives every requirement a verdict, `/quorum:research`
researches before a task, and `--bug` proves a fix. No action needed.

### Added

- **A task's checks can't be weakened while it builds or is in review.** The new `protect-checks.sh` hook blocks the
  builder and the main session from changing the task's `rd.md` and `eval.md` once its build starts,
  `verify-completion.sh`, `.claude/settings*.json`, CI configs, commit hooks, and test, lint, type-check, and format
  configs, even via Bash, and blocks `git commit --no-verify`, `-n`, and commits with `core.hooksPath` set. A change the
  task needs goes in `plan.md`'s new **Checks changes**, unlocked when you approve the plan (`--yes` never approves one
  with any); otherwise only you can unlock a file, with `! quorum-state push unlocked <path>`, and `protected_paths`
  adds the repo's own ([Guardrails](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.10.0/README.md#guardrails)).
- **A secret guard runs in every session.** `secret-guard.sh` blocks reading `.env` and other credential files, and a
  `git commit` whose new lines hold an AWS, GitHub, Slack, Stripe, Google, Anthropic, or OpenAI key, a private key, or a
  quoted password or token, naming the file, line, and kind but never the value. It also blocks a WebSearch query or
  WebFetch URL that holds a secret; `quorum: allow-secret` on a line passes a fake value, and the `secret_guard` option
  turns the guard off.
- **Findings outside the diff are dropped before the voter.** `quorum-findings scope` keeps a finding only if its file
  changed and its line is within 3 lines of a changed one, not on a lint-ignore comment, and always keeps
  `[PRE-EXISTING]` findings and ones citing `.tasks/`. `out-of-scope.md` lists each drop with its reason, and the report
  shows them.
- **The final proof gives every requirement in `rd.md` a verdict.** MET needs evidence: its checks pass, and the
  `file:line` that does the work is substantive and wired in, not a stub. PARTIAL, MISSING, or CONTRADICTS blocks
  `READY` and `AWAITING-HUMAN` and goes back to the review loop as an "Unmet requirement" `[IMPORTANT]` finding; the
  proof also lists **Unrequested** code, the dashboard's Requirements section shows each verdict with its evidence, and
  the PR writer uses them.
- **`/quorum:research <question>` researches before a task, without creating one.** In `.tasks/research-<slug>/`, you
  approve its sub-questions, each with a lens (repo precedent, official docs, alternatives, or counter-evidence), and
  researchers work in parallel, tagging every claim `VERIFIED`, `CITED`, or `ASSUMED` with its evidence. The report adds
  **Viability**, **Candidate tasks**, **Assumptions to confirm**, and **Remaining gaps**, and `/quorum:spec-and-eval
  --from-research <slug> <n>` starts a task from a candidate ([Researching before you
  build](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.10.0/README.md#researching-before-you-build)).
- **Research claims are checked against their sources.** `quorum-research-check` re-finds repo quotes, and the new
  `source-verifier` agent reopens only the pages that matter and drops what they don't say. Assumptions go to you.
- **`--deep-research [quick|standard|deep]` on `spec-and-eval` and `run` does the same research inside a task,** in
  place of the single researcher. `state.md`'s new `research_decision` records whether research changed the spec.
- **A plan with 4 or more steps is built one step at a time.** Off the fast path, each step gets a fresh builder that
  starts from the last step's commit and leaves the checks passing, and `state.md`'s new `built_steps` lets a cut-off
  build or a new session resume at the next step; the dashboard shows "Build 2/5". The planner marks mechanical steps,
  which the new `mechanical_model` option can send to a cheaper model, and the review loop still reviews the whole
  branch.
- **Plans learn from earlier tasks.** `quorum-lessons history` gathers the learned rules, halted tasks' post-mortems,
  blind-test blockers triaged `CAUSED`, disputes the voter upheld, and Pattern Categories that kept coming back, and the
  spec and plan stages save it as `history.md`. The researcher weighs it, and the plan's new `## Lessons` section names
  each lesson that applies and the step that answers it.
- **`/quorum:codify-lesson` picks the cheapest form that stops the repeat:** a regression test, a lint rule, a pattern
  rule, and only then a line in `REVIEW.md`. A test or lint rule becomes a `/quorum:run --fast` task, and a pattern rule
  (a glob, a regex, and a message, added to `.claude/quorum.json` with `quorum-learned-rule pattern add`) makes
  `protect-checks.sh` block an Edit or Write that adds matching code to a matching file while a task builds or is in
  review.
- **Stale learned rules can be retired.** Reviewers and the voter quote the rules they apply, and `quorum-learned-rule
  audit` reports each rule's age and last citation. `/quorum:codify-lesson --audit` offers to remove rules no review has
  cited in 90 days, with your yes.
- **`--bug` on `/quorum:run` and `/quorum:spec-and-eval` proves a bug fixed.** The spec reproduces the bug on the
  current code first (asking for what's missing if it can't), `rd.md` gets a `## The bug` section, the reproduction
  becomes `eval.md` row 1 with row 1b showing it fails without the fix, and the task records `bug: true` and builds on
  `fix/<slug>`. The final proof adds `Bug: VERIFIED`, `PARTIAL`, or `FAILED` and passes only on VERIFIED; a LOW bug can
  take the fast path, and a request that reads like a bug gets this path offered.
- **A new `debugging` skill names the root cause before any fix.** It reproduces, reads the whole error, checks what
  changed, and names the cause with evidence; the builder uses it when a check fails, and the Stop hook's messages point
  to it. A fourth law, **root cause before fixes**, joins the three in every session.
- **`quorum-validate` lints the spec, the plan, and the proof.** `spec` checks that every requirement has an `eval.md`
  row and every row names a requirement, a command, and what passing looks like (vague words warn), `plan` that every
  step names its requirements and every requirement has a step, and `proof` that every requirement is MET with evidence.
  `spec-and-eval` and `plan` run it before their reviewers.

### Changed

- **Review rounds fail closed.** A reviewer whose reply is empty, has no `Summary:` line, or fails `quorum-findings
  check` is started once more; if it fails again, the round stops without converging, and the next run reviews that
  round again. `/quorum:review` marks the run `INTERRUPTED`.
- **`spec-and-eval` asks its process questions once.** It asks why the change is wanted only when the request doesn't
  say, then states the slug, tier, research choice, docs, and (for LOW) the fast path as one proposal, asked together
  with any open design questions. A HIGH tier now needs your yes even with `--yes` in `/quorum:spec-and-eval`, as it
  already did in `/quorum:run`.
- **Model choices are remembered per repo.** Once answered, they're saved in `.claude/quorum.json` with the new
  `quorum-config` helper, and later tasks don't ask. `--models` asks again, and a repo's remembered choice wins over the
  plugin options ([Models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.10.0/README.md#models)).
- **The builder writes each new test first and shows it failing before the code.**
- **The builder disputes a wrong finding with evidence.** It checks every finding against the code; the voter rechecks
  disputes (`disputes.md`), the builder fixes the ones the voter keeps, and an upheld dispute counts toward lessons.

### Fixed

- **A broken `eval.md` command no longer gets locked in.** The spec stage now runs every `eval.md` command once on the
  current code: it may fail, since nothing is built yet, but it must run. `quorum-validate spec` rejects `grep -P`,
  which macOS grep lacks, and warns on `mktemp` and `timeout`; temporary files go under `.tasks/<slug>/tmp/`.
- **`\|` in an `eval.md` table cell no longer splits the cell.** The prover runs it as a `|`, and `quorum-validate` and
  the dashboard read it the same way.
- **A LOW task without `--fast` no longer skips its spec reviewers** under `/quorum:run --yes`. A task is on the fast
  path only with `--fast`.
- **`quorum-state log` no longer hangs when given its text as arguments.** Arguments now take precedence over stdin,
  with `\n` read as a newline.
- **A round with nothing in scope to vote on ends cleanly:** `survivors.md` gets the empty summary, and the voter isn't
  started.

## 0.9.0 (2026-11-10)

Each task can now get its own git worktree, so you can run more than one task at a time, and `/quorum:init-pipeline`
records a setup command. No action needed.

### Added

- **A worktree per task, so you can run more than one task at a time.** `/quorum:build --worktree`, `/quorum:run
  --worktree`, or the new **A worktree per task** option (`worktrees`, off by default) checks the task's branch out in
  its own git worktree at `.claude/worktrees/<slug>`, runs the repo's setup command there, and moves the session in, so
  the later stages work there and the main working tree stays free for other tasks. See [More than one task at a
  time](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.9.0/README.md#more-than-one-task-at-a-time).
- **The task's folder moves into its worktree, and the main working tree still finds it.** Claude Code lets a session it
  moved into a worktree write only inside it, so the main working tree's `.tasks/<slug>` links to the folder, and git
  sees neither. The Stop hook runs the worktree's checks, the PR hook records the PR on the worktree's task, and
  `quorum-state` records the task's `worktree` and checks the proof against its HEAD.
- **`quorum-active-task` resolves the task from the worktree you're in.** `--code` prints that working tree, `--main`
  prints the main one, and `--list` lists every task.
- **Quorum offers to remove a merged task's worktree** when it starts the next task. `quorum-branch remove` (which moves
  the task's folder back first) and `quorum-branch merged` handle the cleanup.
- **The dashboard follows the worktree you're in:** it shows that worktree's task and lists the repo's other unfinished
  tasks.
- **The build falls back to building in place when the host has no `EnterWorktree`**, as in plugin evals. It removes the
  new worktree and says why.
- **`/quorum:init-pipeline` records a setup command** as **Setup** in `CLAUDE.md`'s Verification Commands, proposed by
  `quorum-detect-stack` from the lockfile (for example `pnpm install --frozen-lockfile`, `npm ci`, or `uv sync`). It
  also says that worktrees need the bootstrap files committed.

### Changed

- **One task's blind test no longer blinds another task's sessions.** The blind-test marker is per task now, at
  `.tasks/<slug>/.blind-mode-active`.

### Fixed

- **`git worktree add` no longer fails in Claude Code's macOS sandbox.** git starts some subcommands as child processes
  found on PATH, and there they hit Apple's broken launcher even when `quorum-git` ran a real git. `quorum-git` now puts
  the plugin's `libexec/git`, which runs the same real git, first on PATH.

## 0.8.0 (2026-11-10)

`/quorum:run --fast` takes LOW tasks down a short path, Quorum suggests a lesson when findings repeat, and the dashboard
shows the models a task chose. No action needed.

### Added

- **`/quorum:run --fast`, a fast path for LOW tasks.** It runs a short spec with no spec reviewers or mockup, no plan
  round, the build, a review by the Logic & Edge-Case Hunter alone, the proof, and the PR draft, keeping the voter, the
  round cap, the Stop hook, and the proof before `READY`. The task records `fast: true` in `state.md` and the dashboard
  shows its Plan stage as skipped, while a task the spec puts at MEDIUM or HIGH takes the full pipeline ([Running the
  whole pipeline](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.8.0/README.md#running-the-whole-pipeline)).
- **Lessons suggest themselves.** When the review loop, the blind test, or `/quorum:review` ends, it suggests
  `/quorum:codify-lesson` for a Pattern Category the voter kept in more than one round or in another task too, the same
  false alarm dropped twice, or a blocker the blind test found that every reviewer missed. It only suggests: the rule is
  written after you say yes, as before, and the new `quorum-lessons` helper finds the repeated categories.
- **The planner names the learned rules that apply to each step**, so a lesson shapes the next plan too.
- **The dashboard shows the task's model choices.** The Spend section lists the reviewer and helper models the task
  chose next to the models its agents ran on, and warns when an agent ran on another one (a choice that didn't take).
  The section opens by itself while it does.
- **`/quorum:codify-lesson` learns from `/quorum:review`.** It reads a review's `run-<N>/` files and log as it reads a
  task's rounds, so a Pattern Category that keeps coming back, a false alarm the voter keeps dropping, or a kept finding
  you say is wrong can become a rule. The review's report suggests it when you say a finding was wrong.

## 0.7.0 (2026-11-10)

The dashboard shows `/quorum:review`: a card while a review runs and a Reviews section after, and a review that stopped
partway is marked `INTERRUPTED`. No action needed.

### Added

- **The dashboard shows the `/quorum:review` this session is running.** Its card shows what it reviews, its tier and
  range, each reviewer's progress, the voter and the findings it kept, and the builder while `--fix` runs. Beside an
  active task the card goes under the Now card and the band adds one dim line for it, so the task stays in front; with
  no task, the band shows the review ([The
  dashboard](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.7.0/README.md#the-dashboard)).
- **A Reviews section in the pane keeps the last few reviews** after they finish, newest first: each one's status, tier,
  runs, what its latest run kept, and when. A row opens to its range and kept findings, each with a copy button, and the
  section starts folded beside a task and open when there's none.
- **Interrupted reviews are marked `INTERRUPTED`.** A review records the session running it (`session` in its
  `state.md`), and when `/quorum:review`, `/quorum:build`, or `/quorum:review-loop` starts, the new `quorum-reviews
  heal` marks any review that session left unfinished, and a review being run again, as `INTERRUPTED` and logs which run
  stopped. The dashboard shows a review still running in another session as "running elsewhere or interrupted", since
  only that session can tell.

### Fixed

- **An interrupted `--fix` no longer takes over later builders.** Its leftover `.tasks/.review-fix-active` made the Stop
  hook check the next `quorum:builder`, a task's included, against that review, so its failures counted on the review
  and the task never escalated. The marker now names the session that wrote it, the hook ignores it in any other session
  or once its review isn't `FIXING`, and `quorum-reviews heal` removes a leftover one.

## 0.6.0 (2026-11-09)

The dashboard pane is redesigned as two cards and folding sections, the band above the prompt becomes one row, and a ▶
Next button puts the next command in the prompt. No action needed.

### Added

- **▶ Next puts the next Quorum command in the prompt.** The button, in the dashboard's band and pane, fills it in for
  you to send, change, or add to, keeping anything you'd typed after it. It never sends the command.

### Changed

- **The dashboard pane is two cards and a list of sections that fold.** The task card holds the title (with the ticket
  id to the right), goal, status, a stepper through the stages, and the PR as a link with a copy button. The Now card,
  its border amber when the task waits on you and red when it's stuck, holds what the stage is doing and each finding
  the voter kept, with a severity badge, its `file:line`, a copy button, and its confidence ([The
  dashboard](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.6.0/README.md#the-dashboard)).
  <img src="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.6.0/assets/dashboard-review.png" alt="Claude Code with the Quorum dashboard docked on the right, for the task &quot;Export the sales rows as CSV&quot;, ticket SALES-12. The task card: csv-export, IN_REVIEW, MEDIUM, the goal, the stepper with Spec, Plan, and Build ticked and Review at round 2 of 3, and the plan&#39;s 2 review rounds, approved 2026-11-08. The Now card, code review round 2 of 3: 2 of 4 reviewers replied, Logic and edge cases clean, Architecture and drift 1 NIT, Patterns, Docs, and the verifier vote waiting, and a Next button for /quorum:review-loop that fills the prompt. Below, folding sections: Requirements opened by itself, 3 of 4 met, requirement 1 failing, then what&#39;s out of scope; Checks opened by itself, 5 of 6 pass, a warning that the proof ran before HEAD, and a PASS or FAIL badge on each check, with 1b, honors DATA_FILE, failing; Review rounds folded to r1 1 IMPORTANT, r2 reviewing. Above the prompt, the band: an IN_REVIEW badge, csv-export, MEDIUM, a dot per stage, Review 2/3, reviewers 2/4, checks 5/6, 1 check failing and proof older than HEAD in red, the Next button, and Dashboard." width="880">
- **The pane's sections fold to one row each and open by themselves while they hold a problem**, so a fold never hides
  one. Requirements, Checks (with PASS, FAIL, and SKIP badges), Review rounds, Spend, and Other agents open on a click,
  with a blank line between them, and rows and cards highlight under the pointer where the surface has one.
- **The band above the prompt is one row, in order of importance:** a status badge colored by whose move it is, the task
  and risk, a dot per stage with the current one named, the round's progress, anything wrong in red, and the Next and
  Dashboard buttons. A narrow terminal keeps the badge, dots, first problem, and buttons.

### Removed

- **The separate Stages list is gone:** the stepper and one line of stage details replace it.
- **No status line under the prompt any more**, since it repeated what the band above the prompt shows. Quorum clears
  one an earlier version left.

## 0.5.0 (2026-11-09)

`/quorum:run` runs the whole pipeline in one command, `/quorum:review` reviews any diff, you choose the models a task's
agents use, and every finding carries a confidence score. No action needed.

### Added

- **`/quorum:run`: the whole pipeline in one command.** It starts a task from a request, or continues the active one
  from its status, through spec, plan, build, simplify, review loop, blind test, and PR draft, stopping only where you
  must decide (the slug, tier, and research; the models; docs; mockup sign-off; plan approval; a halt; the human
  review). `--yes` never skips a HIGH task's tier or plan approval, `--until <stage>` stops it early, and it never
  pushes, opens, or merges a PR, keeping the chat to one line per stage ([Running the whole
  pipeline](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.5.0/README.md#running-the-whole-pipeline)).
- **`/quorum:review`: Quorum's reviewers on any diff,** with no task, spec, plan, or bootstrap. It reviews the current
  branch, a GitHub PR, or a git range against the PR's description or the commit messages, with the reviewers the risk
  tier you confirm picks (plus the security reviewer for HIGH) and the voter, and reports the kept findings by tag and
  confidence with what the voter dropped. Each review keeps its runs in `.tasks/review-<id>/`, and without `REVIEW.md`
  it uses the template's general rules ([Reviewing any
  diff](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.5.0/README.md#reviewing-any-diff)).
- **`/quorum:review --comment` and `--fix` act on the kept findings.** `--comment` posts the kept `[IMPORTANT]` findings
  as a GitHub review after you approve every comment. `--fix` has the builder fix them in one commit, with the
  SubagentStop hook checking its work through a new `.tasks/.review-fix-active` marker.
- **A review's `state.md` has its own keys and statuses:** `kind` and `range`, and `REVIEWING`, `FIXING`, and
  `REVIEWED`, which `quorum-state` accepts.
- **Choose the models for a task's agents at runtime.** `/quorum:spec-and-eval` asks which model the reviewers use (the
  spec, plan, code, accessibility, and security reviewers, and the voter) and which the helpers use (the PR writer and
  the friction triager), from the models Claude Code offers at the time, and saves the answers in `state.md`
  (`reviewer_model`, `helper_model`) for every later command. `--models` on `spec-and-eval`, `plan`, `review-loop`,
  `blind-test`, or `pr-draft` asks again, and the `reviewer_model` and `helper_model` plugin options (default `ask`) set
  a default and skip the question
  ([Models](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.5.0/README.md#models)).
- **Confidence on every finding.** Reviewers add `Confidence: <0-100>` under each finding, and the voter checks the
  least confident hardest, never keeps or drops one on its score alone, and replaces the score with its own after
  checking. `quorum-findings cap` keeps the most confident nits instead of the first ones, `quorum-findings check`
  refuses a score outside 0-100, and findings without a score still parse.
- **What the agents cost, on the dashboard.** A **Spend** section shows how many Quorum agents ran since the last
  `/quorum:*` command, their input (and cached) and output tokens summed over every request they made, and how many ran
  on each model. Other agents show their own token counts.

### Fixed

- **The status line and toasts no longer say "Quorum" twice** (`quorum: Quorum · csv-export · …`), since Claude Code
  already draws them under the plugin's name. They now start with the task's slug.
- **Quorum's helpers no longer fail where a sandbox hides the real git** behind Apple's `/usr/bin/git` launcher, and
  `quorum-state` no longer skips its check that the proof ran at HEAD there. A new `quorum-git` runs git, falling back
  to a real git by full path: `quorum-branch`, `quorum-state`, `quorum-active-task`, and the session hook go through it,
  and the orchestrating skills use it when `git` fails.
- **`/quorum:pr-draft` no longer refuses a proof with only skipped checks**, which `quorum-state` accepts for `READY`,
  so a finished task can get its PR drafted. The PR lists those checks as not run.
- **Specs no longer write eval checks with `rg`**, which many machines lack, so those checks were skipped. They use
  `grep` unless the repo already uses ripgrep.

## 0.4.0 (2026-11-09)

A dashboard for the active task arrives in the Claude Code screen, and a task can now finish only with a saved proof at
HEAD, so a task in progress when you update needs one.

### Action needed

- **Give a task that's in progress when you update a saved proof before it finishes.** It needs the prover's
  `.tasks/<slug>/proof-final.md`, run at its final commit, to reach `READY` or `AWAITING-HUMAN`. Tasks already at
  `READY` or `AWAITING-HUMAN` keep their status.

### Added

- **A dashboard for the active task, in the Claude Code screen.** A hooks module draws it and only reads `.tasks/`, and
  `claude -p`, cloud sessions, and the VS Code chat panel work as before without it ([The
  dashboard](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.4.0/README.md#the-dashboard)).
  <img src="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.4.0/assets/dashboard-review.png" alt="Claude Code with the Quorum dashboard docked on the right, for the task &quot;Export the sales rows as CSV&quot; at IN_REVIEW, MEDIUM risk. Now: code review round 2 of 3, 2 of 4 reviewers replied: Logic and edge cases clean, Architecture and drift 1 NIT, Patterns and Docs waiting, the verifier vote waiting. Requirements: 3 of 4 met, requirement 1 failing. Checks: 5 of 6 pass, with a warning that proof-build.md ran before HEAD so the results may be out of date; check 1b, honors DATA_FILE, failed. Stages: Spec, Plan, and Build done, Review in progress. Review rounds: round 1 kept 1 IMPORTANT and 1 NIT; round 2 reviewing. Above the prompt, the stage rail with reviewers 2/4, checks 5/6, the next command, and a Dashboard button; below it, the status line." width="880">
- **A status line and a stage rail above the prompt.** The status line reads like `Quorum · csv-export · IN_REVIEW ·
  MEDIUM · round 2/3`, and the rail shows `reviewers 3/4 · checks 6/7`, the next command, and a **Dashboard** button.
- **A pane that opens by itself** when a session starts on a task or a `/quorum:*` command runs, which
  `/quorum-dashboard` shows or hides. It shows the task's title and goal from `rd.md`, then **Now**, what the current
  stage is doing: each spec, plan, or code reviewer of the round as waiting, running with its time, or done with its
  findings, then the voter's result; the builder and prover; or the blind test's reports.
- **The pane tracks requirements, checks, and stages.** It shows each requirement with whether its `eval.md` checks
  pass, and the non-goals; **Checks**, every `eval.md` row against the latest proof; the stages; the review rounds; and
  other Quorum agents.
- **Toasts** when a task converges, halts, escalates, or is ready for you.
- **The task's PR on the dashboard** once the task is `READY` or `AWAITING-HUMAN`: open, merged, or closed, from GitHub
  (`gh`), with its link.
- **The dashboard is honest about gaps.** A proof older than HEAD is flagged as possibly out of date, a missing proof is
  named, and checks that only the round log says passed show a muted "reported passing" mark rather than a proven one.
- **`state.md` records the task's pull request** in a new `pr` field. A new PostToolUse hook, `record-pr.sh`, sets it
  when `gh pr create` runs in the session and prints the URL, and `/quorum:pr-draft` records a PR the branch already has
  and tells you how to record one opened another way.

### Changed

- **Breaking:** **A task reaches `READY` or `AWAITING-HUMAN` only with a saved proof at HEAD**, which `/quorum:pr-draft`
  needs, where a task could once finish with its checks only summarized in the round log. `quorum-state` refuses either
  status unless `.tasks/<slug>/proof-final.md` exists, names the commit at HEAD, and has no failed check (`Result: ALL
  PASS` or only skipped checks), as
  [Guardrails](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.4.0/README.md#guardrails) says.

## 0.3.0 (2026-11-09)

A planning stage, `/quorum:plan`, comes between the spec and the build: reviewers check a written plan, and you approve
it before any code is written. No action needed.

### Added

- **`/quorum:plan`, a planning stage between the spec and the build.** The new `planner` agent writes `plan.md` from the
  spec: the files to change, the existing code to reuse, the tests and why each fails without the change, the docs, and
  for UI work the accessibility approach and for risky work the security checks. The review loop's reviewers (logic,
  architecture, patterns, docs, tests, a11y, and for HIGH the security reviewer) check the plan, the voter drops false
  alarms, and the planner revises, for up to 2 rounds, before you approve it ([How it
  works](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.3.0/README.md#how-it-works)).
- **The builder follows `plan.md`** and notes any deviation under its `## Deviations`. In the review loop, code that
  skips or changes a planned step without a deviation note is an `[IMPORTANT]` "Plan drift" finding.
- **`quorum-state` tracks planning** with a `PLANNING` status and `plan_rounds` and `plan_approved` fields.

### Changed

- **`/quorum:build` needs an approved plan.** `/quorum:spec-and-eval` ends in `PLANNING`, and mockup sign-off moved from
  `/quorum:build` to `/quorum:plan`.
- **Stages are renumbered for the new stage 2:** build is 3, the review loop 4–5, security and blind test 6, codify 7,
  and the human gate 8. The README's diagrams and animations show the plan stage.
- **Quorum describes itself as the whole pipeline**, from reviewed specs and plans to proof, not only the review loop,
  in the README tagline, its Why section, and the plugin and marketplace descriptions.
- **The tier tables give MEDIUM and HIGH 4–6 reviewers** (4–7 with security), with plan review, where they said 2 ([Risk
  tiers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.3.0/README.md#risk-tiers)).
- **Plan-mode reviewers cite `plan.md` by line**, as `quorum-findings check` requires.

## 0.2.0 (2026-11-09)

New agents research before the spec, review it, prove the checks, audit patterns, docs, and accessibility, and triage
blind-test friction, and `/quorum:pr-draft` writes the PR description. No action needed.

### Added

- **A `researcher` runs before the spec.** It finds repo precedent and compares two or three approaches using the
  official docs for the versions the repo pins, with sources. It runs for MEDIUM and HIGH tasks in
  `/quorum:spec-and-eval` (`--research` for LOW, `--no-research` to skip), as [How it
  works](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.2.0/README.md#how-it-works) shows.
- **A `spec-reviewer` checks the spec against the code before any build.** Its Feasibility Critic and Spec Improver
  personas review `rd.md` and `eval.md`, and `[IMPORTANT]` spec findings are fixed before `/quorum:build`.
- **A `prover` runs the checks and shows their output.** It runs `verify-completion.sh` and every `eval.md` row
  (fail-before-fix rows in a temporary worktree) and reports each with its output. `/quorum:build` and both Stage 7
  summaries use it, saving `proof-build.md` and `proof-final.md`.
- **A `pattern-auditor` joins the review loop for MEDIUM and HIGH tasks.** It flags reinvented helpers, broken
  conventions, and broken repo rules, citing the precedent each one breaks.
- **A `docs-auditor` finds internal docs the change made wrong or left missing.** It reviews MEDIUM and HIGH tasks, and
  any task that changes docs, and lists linked docs outside the repo for a human. The Spec Improver also checks that the
  spec names docs to update.
- **`/quorum:spec-and-eval` asks whether a new feature should create or update docs**, offering the places the repo
  documents similar features. Chosen docs become `**Docs:**` requirements with eval rows, and a no becomes a non-goal
  the docs auditor respects.
- **An `a11y-auditor` checks WCAG 2.2 A and AA.** Diff mode runs in the review loop when UI files change, and live mode
  runs in `/quorum:blind-test` with axe and a keyboard pass. It lists what needs a human.
- **A Test Adequacy Hunter persona for `code-reviewer`**, used when the diff changes tests.
- **A `friction-triager` sorts blind-test friction** into caused, related, data gap, and unrelated. Caused items block
  like blind-test blockers, and the others come with follow-up drafts.
- **`/quorum:pr-draft` drafts the pull request.** The `pr-writer` agent writes a PR description from the spec, state
  log, and proof, and lists the commits that must not ship.

### Changed

- **The README shows an agent map, a review-loop diagram, and risk-tier cards**, as light and dark SVGs, in place of the
  stage and tier tables and the review-loop animation, which showed only two reviewers. The tier cards correct the
  reviewer counts: MEDIUM and HIGH get 4 to 6, not 2 ([Risk
  tiers](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.2.0/README.md#risk-tiers)).
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.2.0/assets/agent-map-dark.svg">
    <img src="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.2.0/assets/agent-map-light.svg" alt="Agent map. Bootstrap writes CLAUDE.md's Verification Commands, REVIEW.md, and the check script. Spec and eval: researcher (MEDIUM/HIGH), then the spec, then two spec reviewers in parallel. Build: builder, then prover. Review loop: up to six reviewers in parallel by tier and by what changed, then the verifier-voter; surviving IMPORTANT findings go to the builder and back into review, and after round 3 the task halts for a redesign. Security and blind test (MEDIUM/HIGH): security reviewer, blind user, live accessibility check, friction triager, prover; blockers go back to the review loop. Human gate: pr-writer, then you review and merge." width="880">
  </picture>
- **The README's Swiss cheese animation is an animated SVG at 19 KB instead of about 960 KB.** It shows seven layers,
  including spec review and checks and proof, moves smoothly, and holds still for viewers who ask for reduced motion.
- **The README's stages animation is an animated SVG too**, following one task through every stage, including the two
  times a stage sends work back.
- **The README is reorganized:** the reference tables (agents, configuration, repository layout) fold, guardrails and
  known limits are one line each, and development material moved to the new
  [`CONTRIBUTING.md`](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.2.0/CONTRIBUTING.md).

### Fixed

- **`git worktree add` no longer fails in Claude Code's macOS sandbox**, where `git` resolves to Apple's launcher, which
  can't run there, and even Homebrew's git starts a second git process. The prover creates worktrees with
  `--no-checkout` and checks out in a separate step, and every agent that uses git (builder, prover, reviewers,
  auditors, triager, PR writer) calls git by full path when the launcher fails.
- **The researcher no longer answers library questions from memory.** It checks every library or API claim against the
  official docs for the pinned version, or marks it unverified.
- **The PR writer no longer adds a "Generated with Claude Code" line** to descriptions: it adds no attribution lines.
- **The blind user no longer lists the project's folders**, which the source guard blocks. It works from the app's help,
  output, and README.

## 0.1.1 (2026-10-30)

The README gains animations of Quorum's layers, its stages, and the review loop, and `/quorum:codify-lesson` keeps the
voter's dropped findings to learn from. No action needed.

### Added

- **README animations** of the Swiss cheese layers, a task moving through the stages, and the review loop, in light and
  dark versions. See [How it works](https://github.com/SimplySylvia/Claude-Quorum/blob/v0.1.1/README.md#how-it-works).
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.1.1/assets/swiss-cheese-dark.gif">
    <img src="https://github.com/SimplySylvia/Claude-Quorum/raw/v0.1.1/assets/swiss-cheese-light.gif" alt="Animation: six defense layers (Stop hook, reviewers, voter, security pass, blind test, human gate), each stopping a different kind of defect, with one defect escaping where the holes line up" width="880">
  </picture>

### Fixed

- **`/quorum:codify-lesson` no longer loses the voter's `DROP` lines.** `/quorum:review-loop` kept only the capped
  findings in `survivors.md`, and now saves the voter's full reply as `votes.md`.
- **The blind-user agent can no longer read `.tasks/`, `CLAUDE.md`, or `REVIEW.md` through the shell**, where review
  findings cite `file:line`. The source guard blocks them for that agent, and lockfile-only blind mode still allows
  `.tasks/`.

## 0.1.0 (2026-10-30)

The first release of Quorum, a Claude Code plugin that takes a task from a spec with runnable checks through a build,
fresh-context code review in rounds, a blind test, and your review. No action needed.

### Added

- **Quorum installs as a Claude Code plugin from its own marketplace**, with `userConfig` options for rounds, nit cap,
  Stop-hook checks, timeouts, the MEDIUM security pass, and the blind-test block lists.
- **Quorum's laws in every session.** A SessionStart hook adds Quorum's three universal laws to every session and
  suggests `/quorum:init-pipeline` in repos without a `REVIEW.md`. The `pipeline-laws` skill holds the full laws and a
  map of which stage comes next.
- **`/quorum:init-pipeline` sets a repo up.** It detects the stack, confirms the fast checks with you, adds a
  Verification Commands section to `CLAUDE.md`, writes `REVIEW.md` with failure modes for Node, Python, Go, Rust, JVM,
  or a general profile, generates `.claude/hooks/verify-completion.sh`, dry-runs it, and gitignores `.tasks/`. `--yes`
  accepts the detected commands, and the `quorum-detect-stack`, `quorum-render-review`, and `quorum-render-verify`
  helpers sit behind it.
- **`/quorum:spec-and-eval` writes a task's spec.** It names the task, classifies its risk tier, writes `rd.md` (with a
  one-step rollback plan) and `eval.md` (runnable checks and edge cases), creates `state.md`, and for UI work writes a
  self-contained `mockup.html` and stops for sign-off. `--redesign <slug>` restarts a `HALTED` task, keeping its
  history.
- **`/quorum:build` starts the build.** It records mockup sign-off, creates `feat/<slug>` or `fix/<slug>`, records
  `base_sha`, and runs the new `builder` agent.
- **`/quorum:simplify-diff` cleans up the task's diff.** It removes debug output, dead code, and unrelated changes,
  re-runs the checks, and commits.
- **`/quorum:review-loop` reviews only the new lines, in rounds.** It starts fresh-context `code-reviewer` agents in
  parallel (one for LOW, two personas for MEDIUM and HIGH), has the `verifier-voter` drop false alarms and enforce the
  nit cap, and sends surviving findings to the builder by Pattern Category, for up to `max_rounds`. It ends `CONVERGED`,
  or `HALTED` with a post-mortem and two redesign options, and LOW tasks get the Stage 7 summary and end `READY`.
- **`/quorum:blind-test` tries the task's goal with no access to the source.** For MEDIUM and HIGH tasks it runs the new
  `security-reviewer` (HIGH, or MEDIUM with `security_on_medium`), then the new `blind-user` agent, which tries the goal
  through the running app; problems go to `pending_findings` for `/quorum:review-loop` to fix first, and a second
  failing run ends `HALTED`. A clean run prints the Stage 7 summary and ends `AWAITING-HUMAN`.
- **A source guard keeps blind mode blind.** In blind mode (the `quorum:blind-user` agent, or while
  `.tasks/.blind-mode-active` exists), a PreToolUse hook blocks reads of source files and folders through Read, Grep,
  Glob, and reading shell commands, while still allowing the app to run. The block lists are plugin options, overridable
  in `.claude/quorum.json`.
- **A Stop hook blocks "done" while a task's checks fail.** For the main session and the builder (SubagentStop), it
  blocks while a task is `BUILDING`, `IN_REVIEW`, or `ESCALATED` and its checks fail; after 3 failures in a row it lets
  the stop through, marks the task `ESCALATED`, and warns you, and the next pass restores the previous status. Checks
  time out after `verify_timeout_s`.
- **The main session can stop while a task has pending findings**, since they're queued for the builder, whose own check
  still applies.
- **`/quorum:codify-lesson` turns repeats into rules.** It proposes one rule from a task's repeated findings, false
  alarms, or blind-test blockers, and writes it to `REVIEW.md` section 6 only after you confirm. `quorum-learned-rule`
  adds and lists those rules.
- **Helpers for the task and its state.** `quorum-active-task` finds the current task from a `feat/<slug>` or
  `fix/<slug>` branch or `.tasks/.active`, and sets or clears `.tasks/.active`. `quorum-state` reads and updates the
  frontmatter of `.tasks/<slug>/state.md`, validating statuses, risk tiers, and counters, and `quorum-state log` appends
  to a task's round log.
- **Helpers for findings and branches.** `quorum-findings` counts findings by tag, applies the nit cap, and extracts
  `[IMPORTANT]` findings and their Pattern Categories. `quorum-branch` gives the default branch, creates the task
  branch, and gives the diff range to review and the round SHAs.
