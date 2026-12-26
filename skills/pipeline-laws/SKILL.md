---
name: pipeline-laws
description: Quorum's universal engineering laws and stage map. Use when deciding whether work is really done, which Quorum command comes next for a task, or how a repo bootstrapped with Quorum expects code to be built and reviewed.
---

# Quorum laws and stage map

## The four laws

1. **Proof before "done".** Never say a task, bugfix, or feature is complete without running verification proof
   (tests, typecheck, build, or a live CLI or UI check) and showing the passing output.
2. **Branch hygiene and fast rollback.** Work on a dedicated `feat/<slug>` or `fix/<slug>` branch with clean,
   small commits, so any change can be bisected or reverted in one step.
3. **Read the repo first.** Before building or reviewing, read `./CLAUDE.md` and the files it imports with `@`
   (for example `AGENTS.md`), and `./REVIEW.md`, and follow them.
   If the repo has no `REVIEW.md` or no `.claude/hooks/verify-completion.sh`, suggest `/quorum:init-pipeline`.
4. **Root cause before fixes.** When a test, check, or command fails, reproduce it and find why before changing
   code (the `debugging` skill), and never make a check pass by weakening it.

## Where a task is, and what comes next

Find the active task with `quorum-active-task --adopt --by /quorum:pipeline-laws` and its status with
`quorum-state get status`. When the first prints a line on stderr, say that line to the user. Then suggest the
next command. Never start one yourself: every Quorum command is run by the user. `/quorum:run` takes a task
through these stages in order when the user starts it.

| Status | Next command |
|---|---|
| (no task) | `/quorum:spec-and-eval`; or, to review a branch, PR, or range without a task, `/quorum:review`; or, to simplify a branch with no task, `/quorum:simplify`; or, to decide whether there's a task at all and which way, `/quorum:research`; or, for an effort too big for one task, `/quorum:map` |
| `SPECCING` | The spec is being written; `/quorum:spec-and-eval <slug>` resumes it if it stopped |
| `DRAFT-AWAITING-VISUAL-SIGNOFF` | The user reviews `mockup.html`, then `/quorum:plan`, which records the sign-off |
| `PLANNING` | `/quorum:plan`: write and review `plan.md`, then approve it |
| `BUILDING` | `/quorum:build` if no code exists yet, or a large plan's step-by-step build stopped partway (`quorum-plan sliced` succeeds and `quorum-plan next` prints a step); otherwise `/quorum:simplify-diff`, then `/quorum:review-loop`; for a MEDIUM or HIGH task the early blind test (`/quorum:blind-test`) comes first, between the two |
| `IN_REVIEW` | `/quorum:review-loop` |
| `CONVERGED` | `/quorum:blind-test` for MEDIUM or HIGH; LOW tasks already have their summary |
| `BLIND-TEST` | Wait for `/quorum:blind-test` to finish |
| `READY` | The end gate merges into the local default branch, or `/quorum:pr-draft` and the PR's review and merge |
| `AWAITING-HUMAN` | You review; end gate: merge into the local default branch, or `/quorum:pr-draft`, PR review+merge |
| `MERGED` | Done. Optionally `/quorum:retro` or `/quorum:codify-lesson` |
| `HALTED` | The user picks a redesign from the post-mortem, then `/quorum:spec-and-eval --redesign <slug>` |
| `ESCALATED` | The Stop-hook checks failed, or timed out, `stop_block_limit` times in a row (default 3). `escalated_cause` says which. Fix the environment or the failing checks, or raise `verify_timeout_s` for timeouts. The next pass restores the previous status |

At `READY` or `AWAITING-HUMAN`, optionally `/quorum:retro` (every improvement this task points to) or
`/quorum:codify-lesson` (one lesson).

**A `/clear` offer.** A stage may end its turn with an offer to `/clear`: after the research approach is saved,
between review rounds, and before the PR draft. It does this only once the context holds `clear_gate` requests (default
30; `0` turns it off), and never with `--yes`. The offer is not a question, and it changes no status. The resume
command it names continues the task. Its format is in `clear-offer.md`.

A task can build in its own git worktree (`/quorum:build --worktree`, `/quorum:run --worktree`, or the `worktrees`
setting): its branch is checked out at `.claude/worktrees/<slug>` (`quorum-state get worktree`), and the stages after
the build work there. The main working tree stays free for specs, plans, and other tasks. The task's folder moves
into the worktree (a session moved into a worktree can only write inside it), and the main working tree's
`.tasks/<slug>` links to it.

## Above a task: maps

An effort too big for one task, whose way isn't clear yet, starts as a map: `/quorum:map <idea>` names the
destination and charts the open decisions as tickets in `.tasks/map-<slug>/`. Each later `/quorum:map <slug>`
resolves one ticket with the user. A map plans and never builds: a hook blocks its session from changing the repo
outside `.tasks/`. Once nothing is left to decide, it writes `tasks.md`, the tasks in order, and each starts with
`/quorum:spec-and-eval --from-map <slug> <n>` or `/quorum:run --map <slug>` once the tasks it waits on have merged.
`quorum-map --map <slug> tasks` shows where each is.

## Grilling

Wherever a decision is the user's, Quorum asks in grilling rounds (`skills/grilling/SKILL.md`): every question that
can be asked now, each with a recommended answer, and nothing the code or an earlier answer already settles. It
happens at the spec (the proposal, then follow-ups the answers open), after research (the approach and the
assumptions to confirm), on spec-review findings only the user can settle, at plan approval (the plan's open
questions), when choosing a redesign, and throughout a map. Building, reviewing, and proving never stop to ask,
except in two cases: the build asks which way to go when the main working tree is busy (`quorum-branch start` exits
5): a worktree, switch anyway, or stop; and `/quorum:run` asks whether a note that adds, drops or contradicts a
requirement or a check stays a note or changes the spec (`skills/run/SKILL.md` section 3).

## Risk tiers

| Tier | Typical changes | Gets |
|---|---|---|
| LOW | Copy or style, docs, an isolated test, code behind an off-by-default flag | Plan and code review by 1 reviewer, plus 1 per tests, UI, or docs touched; no human line review if green |
| MEDIUM | A user-facing workflow, an API endpoint, state logic | Research; plan review by 4–6 reviewers and code review by 3–5; blind test; focused human review |
| HIGH | Auth, money, destructive migrations, security boundaries, core state machines, build pipelines | Research; plan review by 4–7 reviewers, including security, and code review by 3–5; blocking security pass; blind test; human architectural sign-off |

A LOW task can take the **fast path** (`/quorum:run --fast`, recorded as `fast: true` in `state.md`): a short spec
with no spec reviewers, no plan round (it goes from spec straight to `BUILDING`), and a code review by the Logic &
Edge-Case Hunter alone. The Stop hook, `eval.md`, and the proof before `READY` still apply.

## Models

Each task records which model its reviewers and its helpers run on; the skills ask once, at the task's start.
`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/models.md` has the rules. A command that starts reviewers or helpers,
run with `--models`, asks again.

## Tests

`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/tests.md` is the test rule. Every stage that writes, plans, asks for or
judges a test applies it: which tests to write, what each must show, and which tests are not written.

## Writing

`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/writing.md` is the writing rule. Every agent applies it to the text it
writes. Every step that starts an agent names it, apart from the blind user's. The blind user applies the fallback
paragraph in its agent file. `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/writing-extra.md` holds the lists the rule
points to. An agent reads it only when it needs one of them, so no run pays for the catalogues it does not use.

## Asking

`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` is the asking rule. The session running a skill applies it to
every question it asks the user, with AskUserQuestion or in plain text where the tool isn't offered. Its **Answer or wait**
table says which questions a run asks and which it answers itself and writes down.
