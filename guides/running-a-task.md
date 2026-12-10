# Running a task

[← Back to the README](../README.md)

## One command: `/quorum:run`

`/quorum:run` follows each stage's own steps, in order, so a task gets exactly what the separate commands give it:
the same agents, the same checks, the same caps. It goes on by itself between stages and stops where only you can
decide:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/run-dark.svg">
    <img src="../assets/run-light.svg" alt="/quorum:run: spec, plan, build, simplify, the early blind test (MEDIUM and HIGH tasks), review loop, blind test, and PR draft, in order, with arrows between them. It stops to ask at the spec (one proposal of slug, tier, research, and docs, plus the models the first time in a repo; --yes accepts all but a HIGH tier; then a follow-up round only if your answers open new questions) and at the plan (mockup sign-off for UI work, then plan approval with the plan's open questions; --yes approves a clean plan except for HIGH), and, for a task from a ticket, after the spec review, to confirm the requirements drawn from it and the criteria left out, even with --yes, and after the PR draft for your review of MEDIUM and HIGH tasks; it never pushes or opens the PR. It stops if you choose Change the spec at plan approval, the review loop halts after the round cap, or the blind test's fixes don't converge. The early blind test's blockers go to the review loop, to be fixed before review round 1, and the later blind test's blockers go back to it. LOW tasks skip both blind tests and end READY. --until stops after a stage, and running it again continues from the task's status. --fast takes a LOW task through with no spec reviewers, no plan stage, and one reviewer; --worktree builds the task in its own git worktree; --bug reproduces the bug first and is done only when the proof shows it fixed; --deep-research runs lensed researchers in parallel and checks every claim against its source; --map starts the next ready task of a cleared map." width="880">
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
| Your review | MEDIUM and HIGH tasks end at `AWAITING-HUMAN`, after drafting the PR |

It never pushes, opens, or merges the PR: it ends with the draft and the commands to run. `--until <stage>`
(`spec`, `plan`, `build`, `review`, `blind`, or `pr`) stops it earlier, and running it again without a request
picks up from the task's status, so you can mix it with the single-stage commands. `--until build` stops after the
simplify pass, before the early blind test. Between stages it prints one line per stage; agents' full replies stay
in `.tasks/<slug>/`.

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

**Agents' reports are saved by a hook.** Each stage ends an agent's prompt with a line `Report file: <path>`, and
when the agent stops, a hook writes its report to that file under `.tasks/`. The stage waits up to 10 seconds for
the file, and saves the reply itself if it doesn't appear (an older Claude Code, or the hook is off). The agent never
writes the file: the line before it in the prompt, and every agent's own rules, say the reply is saved for it and
must be the report alone.

- **`--fast`** is for LOW tasks: a short spec with no spec reviewers or mockup, no plan round, the build, a review by
  the Logic & Edge-Case Hunter alone (still with the voter and the round cap), the proof, and the PR draft. It drops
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
  A `Verified by` column names each requirement's tests, or else its eval.md rows from the plan's Requirement
  coverage, which the legend explains when one starts with `row` or `rows`, and two totals rows count each step's requirements and
  tests. On a plan with more steps than fit, the table scrolls sideways in its own region.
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
- **Each place has its own active task.** In a worktree, it's the worktree's branch. In the main working tree, it's
  the last task started there. `/quorum:run` with no request asks which unfinished task to continue.
- **The Stop hook checks the right tree.** It runs the task's worktree's `verify-completion.sh`, and a blind test
  only blinds the sessions working on its own task.
- **It needs the bootstrap committed.** A worktree gets committed files only, so `CLAUDE.md`, and `AGENTS.md` when
  `CLAUDE.md` imports it (or the file a symlinked `CLAUDE.md` points to), `REVIEW.md`, and
  `.claude/hooks/verify-completion.sh` must be committed. If they aren't, the build says so and builds in the
  main working tree.
- **Cleanup asks first.** A task's worktree stays until its PR merges. The next task Quorum starts then offers to
  remove it (`git worktree remove`; the branch stays), and removes nothing without your yes. The task's folder moves
  back into the main working tree first, with its whole history.

Two tasks' blind tests at once can clash if both start the app on the same port. A lesson
`/quorum:codify-lesson` writes goes into the main working tree's `REVIEW.md`; a worktree's reviewers see it once
it's committed and the task's branch has it.
