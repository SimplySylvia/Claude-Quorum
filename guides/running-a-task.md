# Running a task

[← Back to the README](../README.md)

## One command: `/quorum:run`

`/quorum:run` runs each stage's own steps, in order: the same agents, checks and caps as the separate commands. It
stops only where you must decide.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/run-dark.svg">
    <img src="../assets/run-light.svg" alt="/quorum:run: spec, plan, build, simplify, the early blind test (MEDIUM and HIGH tasks), review loop, blind test, and PR draft, in order, with arrows between them. The table below lists where it stops for you." width="880">
  </picture>
</p>

## Where it stops

| It stops for | When |
|---|---|
| Why the change is wanted | At the spec, only when the request doesn't say |
| One proposal: the slug, risk tier, research, docs for a new feature, and for LOW the fast path | At the spec, together with any open design questions. A follow-up round comes only if your answers open new questions |
| The reviewer and helper models | At the spec, the first time in a repo only. `--models` asks again. Why: [Models](how-it-works.md#models); settings: [Choosing models](reference.md#choosing-models) |
| The research sub-questions | With `--deep-research`, before the researchers start |
| Mockup sign-off | UI tasks, before planning, always |
| The requirements drawn from a ticket | With `--from-ticket`, or a `--redesign` of a ticket task, after the spec review. Also when saving the ticket fails |
| Plan approval, with the plan's Decide questions | After plan review |
| A halt | The review loop or blind test runs out of rounds, the Stop hook escalates, or you choose Change the spec |
| Your review | MEDIUM and HIGH tasks end at `AWAITING-HUMAN`, after the PR draft |

With `--yes`, it accepts the proposal, the research sub-questions, and a plan with no `[IMPORTANT]` finding left.
It still asks about a HIGH tier, a HIGH plan, a ticket's requirements, and a failed ticket save.

It never pushes, opens, or merges the PR. It ends with the draft and the commands to run.

`--until <stage>` (`spec`, `plan`, `build`, `review`, `blind`, or `pr`) stops it after that stage. `--until build`
stops after the simplify pass, before the early blind test. Run it again with no request to pick up from the
task's status, so you can mix it with the single-stage commands.

Between stages it prints one line per stage. Agents' full replies stay in `.tasks/<slug>/`.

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
prints one line, and the plan stage goes on. The [README](../README.md#you-approve-the-plan) gives a tour.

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
/quorum:pr-draft               # READY / AWAITING-HUMAN: PR description from the spec and proof
```

## More than one task at a time

With `--worktree` (on `/quorum:build` or `/quorum:run`), or the **A worktree per task** option, the build checks the
task's branch out in its own git worktree, at `.claude/worktrees/<slug>`. It runs the repo's **Setup** command there
(from `CLAUDE.md`'s Verification Commands, for example `pnpm install --frozen-lockfile`) and moves the session in.
Your main working tree stays as it was, so while one task is in review or a blind test, you can spec, plan, or
build another there or in another session.

- **One `.tasks/`.** The task's folder moves into its worktree, and the main working tree's `.tasks/<slug>` becomes
  a link to it. Every session and the dashboard find every task in one place. Git sees neither.
- **Each place has its own active task.** In a worktree, it's the worktree's branch. In the main working tree, it's
  the last task started there. `/quorum:run` with no request asks which unfinished task to continue.
- **It needs the bootstrap committed.** A worktree gets committed files only. If `CLAUDE.md`, `REVIEW.md`,
  `.claude/hooks/verify-completion.sh` and the files they rely on aren't committed, the build says so and builds in
  the main working tree.
- **Cleanup asks first.** A task's worktree stays until its PR merges. The next task Quorum starts then offers to
  remove it (the branch stays) and removes nothing without your yes. The task's folder moves back first, with its
  whole history.

See [Known limits](guardrails.md#known-limits) for running two tasks' blind tests at once.
