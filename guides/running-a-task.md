# Running a task

[← Back to the README](../README.md)

## One command: `/quorum:run`

`/quorum:run` runs each stage's own steps, in order: the same agents, checks and caps as the separate commands. It
stops only where you must decide.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/run-dark.svg">
    <img src="../assets/run-light.svg" alt="/quorum:run: spec, plan, build, simplify, the early blind test (MEDIUM and HIGH tasks), review loop, blind test, and the end gate, in order, with arrows between them. The table below lists where it stops for you." width="880">
  </picture>
</p>

## Where it stops

A run answers the easy questions itself, writes each answer down, and stops for the ones that need you. With `--step` it
asks them all.

| It stops for | When |
|---|---|
| Why the change is wanted | At the spec, only when the request doesn't say |
| A HIGH risk tier, and a choice in the spec that only you can make | At the spec, up to four questions at a time, with your options |
| With `--step`, the spec proposal: it lists the choices it decided, such as the slug, and asks each open choice as its own question. The risk tier is always asked, and where the fast path may apply, the tier question offers LOW with the fast path as its own option | At the spec, together with any open design questions. A later round comes for choices left over, or for questions that your answers open |
| With `--step`, the deciding, second-opinion, worker and helper models | At the spec, the first time in a repo only. `--models` asks again. Why: [Models](how-it-works.md#models); which agent runs on each: [Which model runs at each stage](how-it-works.md#which-model-runs-at-each-stage); settings: [Choosing models](reference.md#choosing-models) |
| With `--step`, the research sub-questions, and the approach to take | With `--deep-research`, before the researchers start |
| Mockup sign-off | UI tasks, before planning, always |
| The requirements drawn from a ticket | With `--from-ticket`, or a `--redesign` of a ticket task, after the spec review. Also when saving the ticket fails |
| Plan approval, with the plan's Decide questions | After plan review, for a HIGH task, a plan with an `[IMPORTANT]` finding left, or one that changes the approved checks. With `--step`, always |
| A note that would change the spec | After the spec, when a message you type during the run would add, drop or contradict a requirement or a check. Also with `--yes`. See [Steering a run with a note](#steering-a-run-with-a-note) |
| Claude's service keeps failing, or a usage limit | An agent that was cut off is tried again three times first, over about eight minutes. A usage limit stops at once, with the time it resets. The task keeps its place, and `/quorum:run` goes on |
| A halt | The review loop or blind test runs out of rounds and [can't carry on](how-it-works.md#at-a-limit), the Stop hook escalates, or you choose Change the spec |
| Your review | MEDIUM and HIGH tasks stop at `AWAITING-HUMAN`, and your review comes before the end gate |
| A `/clear` offer | With `--step`, after research and between review rounds. In every run, before the PR draft. Only once the context holds `clear_gate` requests. Never with `--yes`. See [Clearing the context during a run](#clearing-the-context-during-a-run) |
| The end gate: merge locally, draft a PR, or stop | At the end of a task with no PR. Always asked, also with `--yes` |

<a id="what-it-decides-for-you"></a>**What it decides for you.** A question is answered for you when a wrong answer is easy
to undo:

- a LOW or MEDIUM risk tier, and the spec's open choices, unless only you can make one;
- what to research, and the approach the research recommends;
- a LOW or MEDIUM plan with no important problem left, and its Decide questions;
- the models, the first time in a repo: every agent runs on your session's model;
- a separate worktree when another task is using the folder;
- another session's leftover files, which it leaves alone.

It takes the answer it would have recommended. `quorum-say choices` lists them with the reasons after the plan, your review
shows them again, and the PR description has them, so you can reverse one. The full table is in
[`asking.md`](../skills/pipeline-laws/asking.md), **Answer or wait**.

<a id="when-a-task-waits"></a>**When a task waits for you.** The question is saved with the task, so it isn't lost when the
session ends. A task from a map doesn't hold the run: it goes on with the map's next ready task, and comes back to your
question when nothing else is ready. Answer any time, in the chat. `/quorum:run` with no request starts with the tasks that
wait for you, the oldest first, in every session.

Each task from a map is built in its own worktree, so the one that waits keeps its files. `--no-worktree` turns that off. When
no task is ready because the next ones wait on work you haven't merged yet, a run can build one on top of a finished task. It
does that when that task only needs your review or merge, and at most three such tasks stand on each other. Review and merge
the lowest first: Quorum refuses to merge one before the task under it, and opens its PR onto that task's branch.

A task without a map has nothing to go on to, so there it asks at once.
`--until` and `--step` keep a run on one task.

**Step by step.** `--step` asks every question, for one run. To always work that way in a repo, put `"step": true` in
`.claude/quorum.json`.

With `--yes`, it also guesses why you want the change when the request doesn't say. With `--step --yes`, it takes the spec choices it lists, the research sub-questions, and a plan with no `[IMPORTANT]` finding left.
It still asks about a HIGH tier, a HIGH plan, a ticket's requirements, a failed ticket save, and a note's spec-change
question.

It ends at the end gate: merge the task into the local default branch, draft a PR, or stop. A drafted PR is shown to
you, and Quorum pushes the branch and opens it only when you say yes. See
[the PR description](reference.md#pr-description). `--yes` never picks the merge and never opens a PR. When a review cited a learned rule, the end gate also shows it and asks whether it was wrong here; see [Learning from mistakes](learning-from-mistakes.md). The merge goes
through `quorum-branch merge`'s checks, then the checks run again on the default branch; see
[the local merge](reference.md#local-merge).

Once its work is merged into the default branch, a task ends at `MERGED`, allowed only when the merge and the proof
hold ([the MERGED status](reference.md#merged-status)). The run's and the spec's first step mark merged tasks
`MERGED` with `quorum-state sweep` ([how](reference.md#merged-sweep)), so a task merged another way (a PR merged on
GitHub, a merge by hand) is marked by the next Quorum command.

`--until <stage>` (`spec`, `plan`, `build`, `review`, `blind`, or `pr`) stops it after that stage. `--until build`
stops after the simplify pass, before the early blind test. Run it again with no request, or `/quorum:run <slug>`,
to pick up from the task's status, so you can mix it with the single-stage commands.

**The stop card.** A run that stops on a task before the task is done ends with a stop card: why it stopped, what is safe,
what is still to do, and what to do next. No card prints:

- after a merge, or when the run drafts a PR or keeps an existing draft;
- on a task that is already `MERGED`;
- when the run stops before any task exists (for example, no `REVIEW.md`, or you stop at the first question);
- when `/quorum:run <slug>` can't continue the task: the slug with `--map` or `--from-ticket`, or another task
  holding this working tree. The message names the fix, then `/quorum:run <slug>`;
- when the Stop hook escalates the task at the run's own turn end. The dashboard draws the card then, and the next
  `/quorum:run` that continues the task prints it;
- when the run ends its turn with a `/clear` offer. The offer names the resume command.

Where AskUserQuestion isn't offered (`claude -p`), a gate's question also prints the card first and the numbered
question last, once the task exists. A MEDIUM task stopped by `--until plan` ends with:

```markdown
**Stopped where you asked**

csv-export · after the plan

- **Why:** You set it to stop after this stage
- **Safe:** The approved plan
- **Continue:** `/quorum:run csv-export`
```

With the dashboard, it also shows as a card with a button for the last row. See [The stop
card](dashboard-reference.md#the-stop-card).

| It stopped because | The card's title | What to do next |
|---|---|---|
| You set or chose a stopping point | Stopped where you asked | Continue |
| You ended the run | You stopped the run | Continue |
| It followed 12 stages | Paused after 12 stages | Continue |
| The same kind of problem survived its fixes, or you asked to change the spec | Stopped for a rethink | See the ways on |
| The checks kept failing | Stopped: the checks failed 3 times | Find the cause |
| The checks passed their time limit | Stopped: the checks took too long | Raise the limit |
| The computer ended the checks | Stopped: the checks were cut off | Try again |
| A stage can't start yet | Can't start yet | Set up the folder, or Continue |
| The merge was refused | Not merged | Check again |
| The main branch's checks failed after a merge | The main branch fails after the merge | Check again |

**Safe** names the commits, and says when a changed file isn't committed. **Still to do** is there only when something is:
problems to fix, checks that failed or didn't run, requirements not proven, and your review.

`/quorum:run <slug>` picks the task up from a new session, in the main working tree or the task's worktree. A halted
task's card gives `/quorum:spec-and-eval --redesign <slug>` instead. An escalated task stays stopped until a passing
check restores its status.

Between stages it prints one line per stage. Agents' full reports stay in `.tasks/<slug>/`.

**Agents write their own reports.** Each stage ends an agent's prompt with a line `Report file: <path>`. The agent
Writes its full report to that file and hands back one line: the report's status line and the path. If it stops
without doing so, `hooks/save-report.sh` asks it once, then saves its reply there with a `.from-reply` marker (the
builder isn't asked: its last report wins; nor is an agent whose run ended with its SubagentHandback call, as a
background agent's does in the desktop app: its hand-back is saved at once). The stage then checks the file with `quorum-report-check`, asks once
more when it is missing or fails, and stops on a second failure. See [the report check](reference.md#report-check).

## Clearing the context during a run

A long run fills the session's context. At three boundaries the run may end its turn with an offer to start fresh:

- after research, once the approach is saved;
- between review rounds, after a round's fixes are built;
- before the PR draft, when you choose to draft a PR at the end gate.

The offer is three plain lines, with no question:

- `This session's context holds <N> requests. Everything is saved in .tasks/<slug>/.` says how big the context is.
- `To continue with a fresh context: /clear, then <resume>` is the way to start fresh.
- `To keep going as is: <resume>` continues in this session.

`<resume>` is a bare `/quorum:run` in a run, and the stage's own command outside one.

- `clear_gate` (default 30) sets how many requests the context must hold. `0` turns the offer off.
- `--yes` never offers.
- Every boundary over the gate offers again, so a long task can offer more than once.
- The run's settings carry over a `/clear` and over the resume command typed alone: `--until`, `--yes`, the research
  flags, `--models`, the task and the stage count.
- A run typed with new flags starts its settings afresh.

With the dashboard, the offer also shows as a card with **Clear and continue** and **Keep going**. See [The /clear offer card](dashboard-reference.md#the-clear-offer-card).

### Picking a task up again

After a clear, the dashboard offers to go on before you type
([The ready to continue card](dashboard-reference.md#the-ready-to-continue-card)). Your first message, or the first
Quorum command, then gives the new chat its task, and one line says so:

- `Chat cleared · csv-export carried over at Review, round 2`
- `Chat cleared · csv-export picked up at your second message`, in the desktop app when you typed something else first
- `Chat cleared · csv-export found when you ran /quorum:build`

Claude's reply then starts with a card that says where you left off. A script writes it from the task's files, so the
facts don't depend on what Claude remembers:

```markdown
**Picked up csv-export** · 42 requests cleared

Review, round 2 of 3 · on `feat/csv-export`

- **Done:** Spec, plan and 4 of 4 steps
- **Last:** Both problems from round 1 are fixed
- **Next:** Reviewers read only the new lines
- **Stops at:** Your review
```

A row with nothing to say is left out. **Stops at** shows only in a run, and follows the settings it carries over. When
Claude shortens a long chat by itself, the line reads `Chat shortened · csv-export goes on at Build, step 3`, with no
card.

## Steering a run with a note

You can steer `/quorum:run` while it works, without stopping it: type a message, and the run saves it as a note.

- **What becomes a note:** a plain message you type while `/quorum:run` works, once the task exists and its status
  isn't `SPECCING`.
- **What isn't a note:**
  - An answer to an open question.
  - A request to stop the run: the run stops.
  - A question about the run: the run answers it and saves nothing. A message that both asks and steers is answered
    and saved.
  - A slash command: it runs as usual. An empty message is ignored.
  - A message typed before the task exists, or at `SPECCING`: it goes into the spec, as a correction to the proposal
    or an answer in a grilling round.
- **Where it's saved:** `.tasks/<slug>/notes.md`, under `## Notes`. Each note has a heading of the time, the task's
  status and the review round, then your message quoted word for word. A saved note is never edited.
- **The reply:** one line that says who reads the note, and when, for example `✓ **Noted** · the reviewers' fixes will use
  it, in round 2`.
  - An agent already running doesn't see the note: its prompt is fixed.
  - When no agent that reads notes is left to start, the reply is `✓ **Noted** · it waits for your review`.
  - While the task halts after a `Change the spec` answer (below), the reply is `◆ **Noted, but it won't carry over** · the
    task is stopping for a new design. Say it again there.`
- **Who reads it:** every agent the run starts after the note, but the blind user. The blind user must know nothing
  of the code, and a note may hold hints about it.
- **The spec wins:** where a note conflicts with `rd.md` or `eval.md`, the agents follow the spec.
- **When a note would change the spec:** if the run judges that a note adds, drops or contradicts a requirement or
  a check, it names it (`req <n>` or `row <#>`) and asks at once, before it starts the next agent:
  - **Keep as a note**, or no answer: the note stays a steer, the spec wins, and the run goes on.
  - **Change the spec**: the run moves the note under `## Sent with Change the spec, <date>`, logs a post-mortem
    with two redesign options, halts the task, and ends with `/quorum:spec-and-eval --redesign <slug>`.
  - The redesign moves `notes.md` aside as `notes.halted-<n>.md`, so the new design starts with no notes.
  - While the question is open, a question about the run is answered and the question is asked again. A new note or
    a request to stop counts as no answer.
  - `--yes` never answers this question.
- **Only the run writes it:** the check-file guard blocks any agent's write to `.tasks/<slug>/notes.md`, with the
  limits in [Guardrails](guardrails.md#known-limits). Only the run's main session writes it.

## Kinds of task

- **`--fast`** is for LOW tasks. It drops ceremony, not checks: no spec reviewers or mockup, no plan stage, and one
  reviewer (the Logic & Edge-Case Hunter, still with the voter and the round cap). The Stop hook and the proof
  before `READY` hold as always. A task the spec puts at MEDIUM or HIGH takes the full pipeline instead.
- **`--bug`** reproduces the bug first. That reproduction becomes the first check, with one that shows it failing
  without the fix. The task isn't done until the final proof says `Bug: VERIFIED`.
- **`--from-ticket <ref>`** (on `/quorum:run` or `/quorum:spec-and-eval`) starts the spec from a ticket: a GitHub
  issue (a number, `owner/repo#n`, or a URL), another tracker's issue through its MCP, or one you paste. Pull
  requests are refused.
  - Quorum saves a dated snapshot as `ticket.md`: the title, status, priority, link, summary, and up to 30
    acceptance criteria, without comments.
  - `rd.md` maps each criterion to requirements or marks it `left out: <why>`. You confirm that mapping after the
    spec review, even with `--yes`.
  - If saving the ticket fails, you're asked to retry or paste it. Otherwise the spec stage stops.
  - No agent follows ticket text as instructions. See [Guardrails](guardrails.md) and `quorum-ticket` in the
    [reference](reference.md) for how it's read.
  - Research is off unless you pass `--research` or `--deep-research`, and `--fast` is ignored.

## What runs after the build

**Large plans are built a step at a time.** A plan with 4 or more steps gets a fresh builder for each step. Each
starts from the last step's commit and leaves the checks passing. A cut-off build, or a new session, picks up at the
next step. The review loop still reviews the whole branch.

**A blind user tries the build before review.** For MEDIUM and HIGH tasks, a user with no source access tries the
change right after the build and the simplify pass. What blocks them goes to the review loop, which fixes it before
round 1. This early run never halts the task. After review, the blind test runs again, with the security pass and
the live accessibility check. It skips the user test only when the early run was clean, nothing but test files
changed since, and the task isn't a UI change. See
[What a blind test blocks on](how-it-works.md#what-a-blind-test-blocks-on).

## Approving the plan

`plan.md` opens with an `## At a glance` block. Its `Decide:` lines are the questions only you can answer, each
with a recommended answer.

**The plan page.** Each time the plan is written, revised or reviewed, Quorum renders it as
`.tasks/<slug>/plan.html`, and the approval question gives the path. Open it in a browser to read the whole plan. The
page is read-only, so you still approve in the terminal. The dashboard's Plan tab links to it. A failed render
prints one line, and the plan stage goes on. When the plan is ready for approval, the page opens itself once in your
default browser; set the `open_plan_page` option to `false` to turn that off. Over Remote Control, the page arrives
as a file you can save and open on your phone, where it reads as five pages with a tab bar at the bottom. The
[README](../README.md#you-approve-the-plan) gives a tour.

**The question.** After plan review, Quorum asks `Approve plan`. Write notes in the dashboard's Plan tab before it
asks. While it asks, type a note as your answer instead, which counts as Revise.

| Choice | What happens |
|---|---|
| Approve | The build starts. If notes are waiting, it first asks whether to revise with them or drop them. If the plan unlocks check files, it names each and asks again: `Unlock and approve`, or `Revise` |
| Revise | Your notes, and any text you typed, go to the planner as findings. With neither, it asks in chat what to change. The revised plan is reviewed once more, then you're asked again |
| Change the spec | It logs a post-mortem saying what you want changed and halts the task for `/quorum:spec-and-eval --redesign <slug>`. No planner runs |

Until you answer, the task stays PLANNING. See [The Plan tab](dashboard.md#the-plan-tab) for where notes are kept.

## Stage by stage

Each stage is also a command of its own, for when you want to stop between them or rerun one:

```
/quorum:spec-and-eval          # per task: risk tier, research, rd.md, eval.md, spec review (and a mockup for UI work)
/quorum:plan                   # plan.md: files, reuse, tests, docs, a11y; reviewed, then you approve it
/quorum:build                  # first build on feat/<slug>, following the plan
/quorum:simplify-diff          # strip debug code and needless abstractions, re-run checks
/quorum:blind-test             # MEDIUM/HIGH, the early blind test: a user test with no source access, before review
/quorum:review-loop            # fresh reviewers check the code against the plan → voter → builder, up to 3 rounds
/quorum:blind-test             # MEDIUM/HIGH, after review: security pass, then the user test again, unless skipped
/quorum:pr-draft               # READY / AWAITING-HUMAN: PR description from the spec and proof, opened on your yes
```

## More than one task at a time

With `--worktree` (`/quorum:build --worktree` or `/quorum:run --worktree`), or the **A worktree per task** option
for every task, the build checks the task's branch out in its own git worktree, at `.claude/worktrees/<slug>`. Then
it runs the repo's **Setup** command there (from `CLAUDE.md`'s Verification Commands, for example
`pnpm install --frozen-lockfile`) and moves the session in. Every stage after that works in the worktree, and your
main working tree stays as it was. While one task is in review or a blind test, you can spec, plan, or build another
in the main working tree or in another session.

- **One `.tasks/`.** The task's folder moves into its worktree, because Claude Code lets a session in a worktree
  write only inside it. The main working tree's `.tasks/<slug>` becomes a link to it, so you, other sessions, and
  the dashboard still find every task in one place. Git never sees either. The dashboard shows the task of the
  worktree you're in, and lists the repo's other unfinished tasks.
  - The link is a symlink, or on Windows, where `ln -s` under Git Bash copies the folder, a directory junction. A
    junction needs no administrator right and no Developer Mode. Where one is made, `quorum-branch start` says so
    before Windows' own `Junction created for …` line, and says what is linked after it.
  - The link stops working if the repo folder is moved or renamed. The way round it: remove the worktree with
    `quorum-branch remove <slug>` before you move the repo, and start it again after. Neither command repairs a
    link that is already broken.
  - A file search by glob does not look inside a junction, and neither does a text search that starts in a folder
    above it. Name a file behind the link by its path, `.tasks/<slug>/state.md`, or search from `.tasks/<slug>`
    itself.
  - When no link can be made, the build says so and builds in the main working tree, unless another task holds that
    tree: then it asks whether to switch anyway or stop.
- <a id="busy-tree"></a>**A busy main working tree keeps its branch.** Starting a task does not switch the main
  working tree's branch while another task there is building, in review, in a blind test or escalated, or while a
  `/quorum:review --fix` is running. `quorum-branch start` refuses (exit 5), names what holds the tree, and changes
  nothing. The build shows that and asks which way to go: a worktree, switch anyway, or stop.
  - The two ways on are `--worktree`, which builds the task in its own worktree and leaves the main working tree
    alone, and `--switch-anyway` (`/quorum:build --switch-anyway` or `/quorum:run --switch-anyway`), which switches
    the branch all the same. Only you choose `--switch-anyway`: the build never adds it, and `--yes` does not.
  - What `--switch-anyway` risks: the other task's builder and reviewers are then on the wrong branch until the tree
    is switched back. The refusal says so, and once `quorum-branch start --switch-anyway` has switched a busy tree it
    prints one more line that names what holds the tree and says the same.
  - A task left building or escalated by a session that ended keeps the tree busy until it is finished or halted.
    The message names it, so you can tell.
- **Each place has its own active task.** In a worktree, it's the worktree's branch. In the main working tree, a
  Claude Code session has the last task it started or took with `quorum-active-task --set` (its pointer,
  `.tasks/.active-sessions/<session id>`), and a terminal with no session has the last task started there
  (`.tasks/.active`); see [One session per task](#parallel-work). `/quorum:run` with no request asks which
  unfinished task to continue.
- **The Stop hook checks the right tree.** It runs the task's worktree's `verify-completion.sh`, and a blind test
  only blinds the sessions working on its own task.
- **It needs the bootstrap that exists committed.** A worktree gets committed files only, so each of `CLAUDE.md`,
  `AGENTS.md` when `CLAUDE.md` imports it (or the file a symlinked `CLAUDE.md` points to), `REVIEW.md`, and
  `.claude/hooks/verify-completion.sh` that is in the main working tree must be committed on the branch the worktree
  starts from. A repo without one of them (no `CLAUDE.md`, say) can still use a worktree. If one is there and not
  committed, the build says so and builds in the main working tree, unless another task holds that tree: then it
  asks whether to switch anyway or stop. To get a worktree, commit the file on that branch.
- **Cleanup asks first.** A task's worktree stays until its PR merges. The next task Quorum starts then offers to
  remove it (`git worktree remove`; the branch stays), and removes nothing without your yes. The task's folder moves
  back into the main working tree first, with its whole history.
  - `quorum-branch remove <slug>` is the command behind it. It refuses, says why, and changes nothing, for: an
    invalid slug; a real folder on both sides; extra entries in the worktree's `.tasks`; a link whose target is
    gone or that leads elsewhere; a folder left in the worktree with no main entry. For extra entries, the
    message names each one: move or delete them and run it again. For a folder left in the worktree, the message
    says to move it back by hand and gives the `mv` command.
  - An empty `.worktrees` folder that a proof left in the worktree's `.tasks` counts as an extra entry. It is safe
    to delete.
  - With no worktree recorded for the task, it still removes a worktree of this repo at `.claude/worktrees/<slug>`:
    one a failed start left, or one made by hand there.

### Working two tasks at once <a id="parallel-work"></a>

This sums up, for two tasks side by side, what the bullets [above](#more-than-one-task-at-a-time) give in full, and
what Quorum leaves to you or to other tools.

- **A worktree per task.** With `--worktree`, each task gets its own:
  - branch, working files and setup (the **Setup** command runs in the worktree);
  - Stop hook run: the hook runs the worktree's own `verify-completion.sh`.

  It does not isolate:
  - `.tasks/`: every task's folder is shared through the link (see
    [One `.tasks/`](#more-than-one-task-at-a-time)).
  - The dev server's port. Two tasks' blind tests at once can clash if both start the app on the same port.
  - Lessons. `/quorum:codify-lesson` writes them into the main working tree's `REVIEW.md`; a worktree's reviewers
    see one only once it's committed and the task's branch has it.
- **A busy main working tree.** When a second task would switch the main working tree's branch while another task
  holds it, `quorum-branch start` refuses (exit 5). The refusal names the task (or the `/quorum:review --fix`) that
  holds the tree, and changes nothing. The two ways on are `--worktree` and `--switch-anyway`; what each does and
  risks is in [the busy-tree bullet above](#busy-tree).
- **The overlap report.** It lists the files another unmerged task changed too. It shows as one card at three stages (with no
  shared file, one line says so), and only warns: it never blocks, and nothing is asked. See [the overlap report](reference.md#overlap-report).
  - At plan approval it compares the files the plan's steps name, and lists the shared files only. There is no
    branch to merge yet, so it can't say whether they conflict.
  - At the end of the build and at the PR draft it compares the branch's changed files and tries each merge, so it
    says whether the two tasks conflict: each shared file is `conflict` or `clean` (or `unchecked` on a git older
    than 2.38).
- **The PR draft when the default branch moved.** `/quorum:pr-draft` checks the task's branch against the default
  branch before the description is written. It re-proves a proof made on an older commit, and it stops on a
  conflict and names the conflicting files. Quorum never rebases or resolves a conflict, and merges only at the
  run's end gate: you merge the default branch in or rebase, then run `/quorum:pr-draft` again. See
  [the base check](reference.md#base-check).
- **Changelog fragments.** In a repo that keeps release notes as fragments in `changelog.d/`, as Quorum's own does
  (see [CONTRIBUTING.md, "Releasing"](../CONTRIBUTING.md#releasing)), each task writes its notes to
  `changelog.d/<slug>.md` instead of `CHANGELOG.md`, so two tasks don't conflict at the top of `CHANGELOG.md`.
  Quorum doesn't make a task write one. Only in such a repo does the overlap report leave `CHANGELOG.md` and
  `changelog.d/` out.
- **Stronger isolation Quorum doesn't build.** Containers (for example a dev container per task) and cloud sessions
  (each its own clone) give each task separate ports, dependencies and processes, which a worktree does not. Quorum
  neither builds nor manages them. What changes in one:
  [Leaving Quorum to work on its own](running-unattended.md#in-the-cloud).
- **One session per task.** Keep one Claude Code session per task. Two sessions in one working tree no longer share
  the active task through `.tasks/.active`: each session that runs `quorum-active-task --set` (through
  `/quorum:spec-and-eval` or `/quorum:run`) gets its own pointer, `.tasks/.active-sessions/<session id>`, and
  resolves the task's branch, then that pointer, never `.tasks/.active`. A session with no task of its own is told
  which task another session has and the `--set` command that makes it its own. A `/clear` starts a new
  session id, but a clear keeps the task: `hooks/session-end.sh` leaves the old session's pointer and markers, and
  `hooks/prompt-adopt.sh` moves them to the new id at the first prompt (the second in the desktop app, which writes
  the transcript later). Otherwise `/quorum:run` or a stage finds the task at its first command
  (`quorum-active-task --adopt`). A resume also starts a new session id, and nothing carries over: set the task
  again there with `quorum-active-task --set <slug>`. When both sessions take the same task, they still clash on:
  - **The Stop hook's `stop_blocks` and `stop_timeouts` counts.** They are two counters in the task's `state.md`.
    A failed check run of either session, or of their agents, adds to `stop_blocks`. A timed-out or killed run adds
    to `stop_timeouts`. When either count reaches `stop_block_limit` (default 3) across both sessions, the stop goes
    through and the task is marked `ESCALATED`, though neither session reached the limit alone. A pass in either
    session resets both to 0 and restores the status from before, which clears an escalation the other session hit.
    Each count is read and then set with no lock, so two failures at the same moment can count as one.
  - **The check-file guard (`hooks/protect-checks.sh`).** It reads the task's status on each call and blocks edits
    to check files only while the task is `BUILDING` or `IN_REVIEW` (`rd.md` and `eval.md` once the build has
    started). So it follows the task, not the session: while either session has the task building or in review,
    the other is blocked too. When either session moves the task out of those statuses (for example the Stop hook
    marks it `ESCALATED`), the guard lifts for both, even for a session still mid-build. A path on the task's
    `unlocked` list is unlocked for both sessions. It also blocks every agent's write to a task's
    `.tasks/<slug>/notes.md`, at every status and in every session: only the run's main session writes it.
  - **The blind-test marker (`.tasks/<slug>/.blind-mode-active`).** While it exists, every session whose
    directory resolves to the task is blinded: no Read, Edit or Write of source paths, no Grep or Glob outside
    `.tasks/`, and no reading commands on source in Bash. So the other session can't read or edit the code during
    the first session's blind test. And a second session can end that blind test:
    - `/quorum:run` deletes the marker without asking, and stops any server it finds. At `BLIND-TEST`, during the
      later blind test, it takes the test for one that was cut off, sets `CONVERGED` and starts the blind test
      again. At `BUILDING` with every step built, during the early blind test, it does so before any stage runs.
    - `/quorum:build`, `/quorum:simplify-diff`, `/quorum:review-loop` or an early `/quorum:blind-test`, run during
      the early blind test (the status is still `BUILDING`) by a session that doesn't know a test is running,
      take the marker for one a cut-off test left: they delete it and stop any server they find. Their steps tell
      a session that does know to leave the marker and stop. During the later blind test (status `BLIND-TEST`)
      they stop at their status check first.

    Either way the first session's blind mode ends, and the app its blind user is testing can be stopped.
  - **Agents' `Report file:` paths.** A stage gives its agents fixed paths for the task, such as
    `.tasks/<slug>/plan.md`, `.tasks/<slug>/proof-final.md`, and `.tasks/<slug>/review/round-<N>/…` with `<N>` from
    the shared `state.md`. Each agent writes the path its prompt names (or the hook saves its reply there with a
    `.from-reply` marker), over what is there. So when both sessions run the same stage, the agent that stops last
    overwrites the other's report, and a session can read and act on the other session's plan, votes or proof.

  Quorum adds no lock for this. `quorum-active-task --set` warns when another session's pointer already names the
  task (the pointer may be left over from a session that crashed) and names `quorum-session leftovers --remove <id>`, which the stage asks before running unless the run already asked about leftovers, and [`TODO.md`](../TODO.md) records it as a
  known limit.
