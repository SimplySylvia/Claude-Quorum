# Running a task

[← Back to the README](../README.md)

## One command: `/quorum:run`

`/quorum:run` follows each stage's own steps, in order, so a task gets exactly what the separate commands give it:
the same agents, the same checks, the same caps. It goes on by itself between stages and stops where only you can
decide:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/run-dark.svg">
    <img src="../assets/run-light.svg" alt="/quorum:run: spec, plan, build, simplify, the early blind test (MEDIUM and
      HIGH tasks), review loop, blind test, and the end gate, in order, with arrows between them. It stops to ask at the
      spec (one proposal of slug, tier, research, and docs, plus the models the first time in a repo; --yes accepts all
      but a HIGH tier; then a follow-up round only if your answers open new questions) and at the plan (mockup sign-off
      for UI work, then plan approval with the plan's open questions; --yes approves a clean plan except for HIGH), and,
      for a task from a ticket, after the spec review, to confirm the requirements drawn from it and the criteria left
      out, even with --yes, and at the end gate, after your review of MEDIUM and HIGH tasks: merge into the local
      default branch, draft a PR, or stop; it never pushes. It stops if you choose Change the spec at plan approval, the
      review loop halts after the round cap, or the blind test's fixes don't converge. The early blind test's blockers
      go to the review loop, to be fixed before review round 1, and the later blind test's blockers go back to it. LOW
      tasks skip both blind tests and end READY. --until stops after a stage, and running it again continues from the
      task's status. --fast takes a LOW task through with no spec reviewers, no plan stage, and one reviewer; --worktree
      builds the task in its own git worktree; --bug reproduces the bug first and is done only when the proof shows it
      fixed; --deep-research runs lensed researchers in parallel and checks every claim against its source; --map starts
      the next ready task of a cleared map." width="880">
  </picture>
</p>

| It stops for | When |
|---|---|
| Why the change is wanted | the spec, only when the request doesn't say |
| One proposal: the slug, risk tier, research, docs for a new feature, and for LOW the fast path | the spec, asked once together with any open design questions (with `--yes`, it accepts the proposal, but still asks about a HIGH tier); a follow-up round only if your answers open new questions |
| The reviewer and helper models | the spec, in that same question, only the first time: the answers are remembered for the repo in `.claude/quorum.json` (`--models` asks again), unless the plugin options set them |
| The research sub-questions | with `--deep-research`, before the researchers start (with `--yes`, it goes on) |
| Mockup sign-off | UI tasks, before planning, always |
| The requirements drawn from a ticket | with `--from-ticket`, or a `--redesign` of a ticket task, after the spec review (and when a ticket's save fails), even with `--yes` |
| Plan approval, with the plan's Decide questions | after plan review (with `--yes`, approved when nothing `[IMPORTANT]` survives, except for HIGH) |
| A halt | the review loop or blind test runs out of rounds, the Stop hook escalates, or you choose Change the spec at plan approval |
| Your review | MEDIUM and HIGH tasks stop at `AWAITING-HUMAN`, and your review comes before the end gate's choice |
| The end gate: merge locally, draft a PR, or stop | at the end of a task with no PR; always asked, also with `--yes` |

It never pushes or opens a PR. It ends at the end gate, one question: merge the task into the local default branch,
draft a PR (it ends with the draft and the commands to run), or stop. `--yes` never picks the merge. The merge goes
through `quorum-branch merge`'s checks, then the checks run again on the default branch; see
[the local merge](reference.md#local-merge). `--until <stage>` (`spec`, `plan`, `build`, `review`, `blind`, or
`pr`) stops it earlier, and running it again without a request picks up from the task's status, so you can mix it
with the single-stage commands. `--until build` stops after the simplify pass, before the early blind test. Between
stages it prints one line per stage; agents' full reports stay in `.tasks/<slug>/`.

Once its work is merged into the default branch, a task ends at `MERGED`
(`quorum-state --task <slug> set status MERGED`, allowed only when the merge and the proof hold; see
[the MERGED status](reference.md#merged-status)), and Quorum then treats it as done. The run's and the spec's
first step mark merged tasks `MERGED` with `quorum-state sweep` ([how](reference.md#merged-sweep)), so a task
merged another way (a PR merged on GitHub, a merge by hand) is marked by the next Quorum command.

**A blind user tries the build before review.** For a MEDIUM or HIGH task, the early blind test runs after the
build and the simplify pass, before review round 1, so the reviewers read a change that already works. It runs the
blind user and the friction triage only: the security pass and the live accessibility check wait for the blind test
after review. Its files are `blind/early-<n>.md` and `blind/early-triage-<n>.md` (and `blind/server-early-<n>.log`
when the app is a server). The review loop first fixes its blockers and the CAUSED friction (CAUSED-LOW items
become follow-ups), and round 1 then reviews the build and that fix together. The early blind test never halts
the task. After the review
converges, the blind user runs again, unless all of these hold: the early run was clean (the blind user reported a
result, and nothing was sent to the review loop), every file changed since then is a test file (or none changed; a
Markdown file never counts as a test file), and the task is not a UI change. The later blind user is then skipped,
and `state.md` logs `## Blind test skipped`; a security pass that is due still runs, and reports to
`blind/security-skipped.md`.

**Agents write their own reports.** Each stage ends an agent's prompt with a line `Report file: <path>`, and the
agent Writes its full report to that file under `.tasks/` with the Write tool, then hands back one line: its report's
status line, then ` · ` and the path. If it stops without doing so, `hooks/save-report.sh` asks it once, then saves
its reply there with a `.from-reply` marker (the builder isn't asked: its last report wins). The stage waits up to
10 seconds for the file, then checks it with `quorum-report-check`. It starts the agent once more when the file is
missing or fails the check (the builder is asked again instead), and stops on a second failure. Outside the points
where it asks you something, the stage shows only the one line, not the report. See
[the report check](reference.md#report-check).

- **`--fast`** is for LOW tasks: a short spec with no spec reviewers or mockup, no plan round, the build, a review by
  the Logic & Edge-Case Hunter alone (still with the voter and the round cap), the proof, and the end gate. It drops
  ceremony, not checks: the Stop hook and the proof before `READY` hold as always. A task the spec puts at MEDIUM or
  HIGH, or one started with `--from-ticket`, takes the full pipeline instead. The dashboard shows the Plan stage as
  skipped.
- **`--bug`** reproduces the bug before anything else. That reproduction becomes the first check, alongside one that
  shows it failing without the fix, and the task isn't done until the final proof says `Bug: VERIFIED`.
- **Large plans are built a step at a time.** A plan with 4 or more steps gets a fresh builder for each step. Each
  one starts from the last step's commit and leaves the checks passing, and `state.md` records each step as it's
  built (`built_steps`). A cut-off build, or a new session, picks up at the next step instead of starting over. The
  dashboard's stage rail shows "Build 2/5". Steps the planner marks mechanical can run on a cheaper model with the
  `mechanical_model` option. The review loop still reviews the whole branch.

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
/quorum:pr-draft               # READY / AWAITING-HUMAN: PR description from the spec and proof
```

`/quorum:plan`, the end of `/quorum:build` and `/quorum:pr-draft` print
[the overlap report](reference.md#overlap-report): the files another unmerged task changed too. `/quorum:pr-draft`
also checks the task against the default branch before the description is written:
[the base check](reference.md#base-check). For working two tasks at once, see
[Working two tasks at once](#parallel-work).

**What a plan holds.** `plan.md` opens with an `## At a glance` block of `- **Decide:**` lines: each question only
you can answer, with its recommended answer, or `- **Decide:** none`. Each step lists its files, with a file it
removes written `` `path` (delete) ``, and under it, indented, a `Why:`, a `Depends on:` (`none`, `step N`, or
`steps N, M`), and a `Commit:` subject, plus an optional `Sketch:` or `Diff:` of at most 15 lines. Optional `## Flow`
and `## Contract` sections show a change that crosses components or the frontend/backend boundary. Plan reviewers
number their findings with an `ID:` line (`ID: A1`), and each revision's `## Changes in round <n>` cites the ones it
answers, as `(answers A1)`.

**The plan page.** Each time the plan stage saves a new `plan.md` (the first plan, each revision, and each change
from your approval answers) or a plan-review round's findings, it runs `quorum-render-plan`, which writes
`.tasks/<slug>/plan.html`, and the approval message gives the path it printed last. Open that file in a browser.
It shows the whole plan in the order you review it, in folds. A section list on the left groups its links as Why,
Plan, Review and Detail, names the `Kinds of work`, and has Expand all and Collapse all. Pills under the title give
the risk, the scope, the review's findings, the criteria mapped, and the open questions and checks changes there
are. While a revision awaits review, a line under the title says so, the Review pill names the round its findings
are from and how many of them the revision answers (`Review round 1: 2 important · 0 nits, 2 answered in round 2`),
and each finding it answers reads `answered in round <n>`. The ticket card opens to the ticket's summary and criteria. Design holds the How it works chart and the contract card.
Build waves holds the waves chart. The steps list is `in build order`. Each step card opens to its Why, Meets,
Files, Tests, Review and planned commit. The criteria matrix has a `Verified by` column naming each requirement's
tests. Decide lists what you need to decide. Plan history has a block per review round. The File changes panel lists
every file the plan touches. The page fetches nothing and changes nothing, so you still approve in the terminal.
While the page exists, the dashboard's Plan tab links to it, with a button that copies its path. A failed render is
reported in one line and doesn't stop the plan stage. See `quorum-render-plan` under
[Repository layout](reference.md) in the reference.

Each chart's content is also written out as text, hidden on screen but read by a screen reader and kept in a text
dump (How it works lists its parts, then its connections, and Build waves each wave's steps), and the page draws:

- **How it works:** a box per component in frontend, backend and data lanes, in kind-coloured boxes. Grey S-curve
  arrows join them, lighter where they cross lanes. Each label sits in a pill on its arrow, cut at 24 characters.
  The text list has the whole label. A legend names each kind and, when an arrow crosses lanes, says what a lighter
  arrow means. Then a contract card shows the Contract's endpoint and each side.
- **Build waves:** a band per wave, with `· <k> in parallel` on a wave of several steps. Grey S-curve arrows join
  each step to the steps that depend on it, leaving out an arrow another of the step's dependencies already implies:
  a step on steps 3 and 4, where step 4 comes after step 3, gets only the arrow from step 4. Each step card names its
  wave and every step it comes after.
- **The criteria matrix:** a row per requirement and a column per step, with builds, enables and `✓ test` cells. A
  band per criterion comes first, then the left-out criteria, then a `Plan` band for the plan's own requirements.
  A `Verified by` column names each requirement's tests, or else its cell from the plan's Requirement coverage:
  eval.md rows, which the legend explains when one starts with `row` or `rows`, or the `tests.md` rule that rules a
  test out, shown as written. Two totals rows count each step's requirements and tests. On a plan with more steps
  than fit, the table scrolls sideways in its own region.
- **The file panel:** `File changes`, with the file counts, a bar and filter chips by kind, and a folder tree. Each
  file shows its `+N −M` lines changed so far, from `files.tsv` (a planned delete, the lines it will remove), a
  change badge, and an `S<n>` chip per step. Pointing at or focusing a step card lights its files. The panel sits
  in a right column from 900 px wide.

**Plan approval.** After plan review, the plan stage asks `Approve plan` with three choices, and the dashboard
draws the [approval summary](dashboard.md#notes-and-the-approval-summary-details) above the question. Notes you
write in the Plan tab before the question wait in `.tasks/<slug>/plan-notes.md`, and the plan skill reads them once
you answer. While the question is up, its dialog keeps the keyboard, and clicks on the Plan tab and its note boxes
do nothing, so a note then goes in as the free-text answer, which counts as Revise:

- **Approve** starts the build.
  - **Notes:** with notes waiting, it first asks `Notes` (`Approve without your 2 notes?`): `Revise with them` goes
    to Revise, and `Drop and approve` keeps them in the round's `notes.md` under `## Dropped at approval`.
  - **Unlock:** when the plan lists Checks changes, it then asks `Unlock`, naming every file, before it unlocks
    them: `Unlock and approve`, or `Revise`.
  - **`--yes`** answers neither; when it approves a clean plan without asking, it keeps any notes in `notes.md`
    under `## Not read: approved with --yes`.
- **Revise** moves the notes to `.tasks/<slug>/plan-review/round-<N>/notes.md` (N is the task's `plan_rounds`) and
  sends each to the planner as a finding. A typed answer counts as Revise, and its text goes too. With no notes
  and no text, it asks in chat what to change. The revised plan is reviewed once more, then asked again.
- **Change the spec** moves the notes the same way, logs a post-mortem saying what you want changed, and halts the
  task for `/quorum:spec-and-eval --redesign <slug>`; no planner runs. The dashboard shows the task stopped at Plan.

With no answer, the task stays PLANNING, and the notes stay where they are.

**Starting from a ticket.** `--from-ticket <ref>` (on `/quorum:run` or `/quorum:spec-and-eval`) starts the spec from
a ticket. Ticket text is quoted data: no agent follows it as instructions, runs its commands, or opens its links.
An issue number, `owner/repo#n` or a GitHub issue URL is read through gh from the issue's rendered HTML, never as
raw Markdown, so HTML comments and link reference definitions aren't there and no text from a code block or ruby
fallback is taken; other text a browser hides or renders as something else, such as TeX in inline math, can still
arrive, and you see it in the confirmation. A pull request is refused. Another tracker's id or URL is read through
its MCP, or you paste the ticket. The task's `ticket.md` is a dated snapshot of the title,
status, priority, an https-only link, the summary and up to 30 acceptance criteria, with none of the ticket's
comments and with HTML comments removed. `rd.md` gains a `- **Ticket:**` line and a `## Ticket criteria` section
mapping each criterion to requirements or `left out: <why>`. You confirm that after the spec review, shown with the
saved summary and criteria, even with `--yes`, whenever the task has a `ticket.md` or the run has `--from-ticket`.
If saving the ticket fails, you're asked, even with `--yes`, to retry or paste it, and otherwise the spec stage
stops. Research is off unless you give `--research` or `--deep-research`, and `--fast` is dropped.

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
- **The overlap report.** It lists the files another unmerged task changed too. It prints at three stages, and only
  warns: it never blocks, and nothing is asked. See [the overlap report](reference.md#overlap-report).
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
  neither builds nor manages them.
- **One session per task.** Keep one Claude Code session per task. Two sessions in one working tree no longer share
  the active task through `.tasks/.active`: each session that runs `quorum-active-task --set` (through
  `/quorum:spec-and-eval` or `/quorum:run`) gets its own pointer, `.tasks/.active-sessions/<session id>`, and
  resolves the task's branch, then that pointer, never `.tasks/.active`. A session with no task of its own is told
  which task another session has and the `--set` command that makes it its own. `/clear` and resume start a new
  session id, so set the task again there. When both sessions take the same task, they still clash on:
  - **The Stop hook's `stop_blocks` count.** It is one counter in the task's `state.md`, and every failed check
    run of either session, or of their agents, adds to it. The third failure in a row across both lets the stop
    through and marks the task `ESCALATED`, though neither session failed three times. A pass in either session
    resets it to 0 and restores the status from before, which clears an escalation the other session hit. The
    count is read and then set with no lock, so two failures at the same moment can count as one.
  - **The check-file guard (`hooks/protect-checks.sh`).** It reads the task's status on each call and blocks edits
    to check files only while the task is `BUILDING` or `IN_REVIEW` (`rd.md` and `eval.md` once the build has
    started). So it follows the task, not the session: while either session has the task building or in review,
    the other is blocked too. When either session moves the task out of those statuses (for example the Stop hook
    marks it `ESCALATED`), the guard lifts for both, even for a session still mid-build. A path on the task's
    `unlocked` list is unlocked for both sessions.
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
  task (the pointer may be left over from a session that crashed), and [`TODO.md`](../TODO.md) records it as a
  known limit.
