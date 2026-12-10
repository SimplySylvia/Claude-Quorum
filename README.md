<div align="center">

<img src=".claude-plugin/icon.png" alt="Quorum icon" width="96">

# Quorum

**Quorum checks Claude Code's work at every stage, with separate agents that have to agree. The spec and the plan
are reviewed before any code exists, a blind user tries the build before fresh-context reviewers check the code
against them, and nothing counts as done without proof. Take a task from spec to pull request, review any diff, or
map an effort too big for one task.**

<p>
  <a href="https://code.claude.com/docs/en/plugins-reference"><img src="https://img.shields.io/badge/Claude_Code-plugin-D97757?logo=claude&logoColor=white" alt="Claude Code plugin"></a>
  <a href=".claude-plugin/plugin.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FSimplySylvia%2FClaude-Quorum%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=6b4fd8" alt="Version"></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/hooks-bash-4EAA25?logo=gnubash&logoColor=white" alt="Hooks: bash"></a>
  <a href="https://github.com/SimplySylvia/Claude-Quorum/actions/workflows/ci.yml"><img src="https://github.com/SimplySylvia/Claude-Quorum/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="CONTRIBUTING.md#evals"><img src="https://img.shields.io/badge/evals-claude_plugin_eval-6E56CF" alt="Evals"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT"></a>
</p>

[Why](#why) · [Quick start](#quick-start) · [How it works](#how-it-works) · [The plan page](#the-plan-page) ·
[Commands](#commands) · [Guardrails](#guardrails) · [Guides](#guides)

</div>

## Why

When an agent writes most of the code, it goes wrong in predictable ways, and asking it to check its own work
doesn't help. Quorum answers each one with a mechanism:

- **It builds before the details are settled.** The spec and the plan are reviewed against the code first.
- **It grades its own homework.** Reviewers are separate subagents with a fresh context, each with its own angle.
- **It calls the work done too early.** A Stop hook won't let a task finish until the repo's checks pass.
- **Reviews never end.** At most 3 rounds, a cap on nits, and a voter that drops weak findings.
- **Lessons don't stick.** A repeated mistake becomes a check or a rule the next task follows.

No single check is perfect, so Quorum stacks several whose holes sit in different places, the
[Swiss cheese model](https://pmc.ncbi.nlm.nih.gov/articles/PMC1117770/). Each dot is a kind of defect, stopped by the
first layer with no hole in its path. The orange one gets through where the holes line up, which is why every task
still carries a rollback plan.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/swiss-cheese-dark.svg">
    <img src="assets/swiss-cheese-light.svg" alt="Animation: eight layers (spec review, plan review, checks and proof, reviewers, voter, security pass, blind test, human gate), each stopping a different kind of defect: a spec that can't meet its goal, a plan that rebuilds a helper or skips docs, a failing test, a regression test that can't fail, an unhandled edge case, a missing auth check, a dead-end screen, and right code with the wrong design. The voter filters a reviewer's false alarm, and one defect escapes where the holes line up, which is what the rollback plan is for." width="880">
  </picture>
</p>

## Quick start

You need [Claude Code](https://code.claude.com/docs) with plugin support, plus `bash`, `git`, and `jq`. This repo is both
the plugin and its marketplace:

```
/plugin marketplace add SimplySylvia/Claude-Quorum
/plugin install quorum@quorum
```

Then, in the repo you want to protect:

```
/quorum:init-pipeline                            # once: CLAUDE.md (or AGENTS.md), REVIEW.md, verify-completion.sh, .tasks/
/quorum:run Add a CSV export to the sales report # spec → plan → build → blind test → review → blind test → end gate
```

`/quorum:run` stops only where you must decide, and running it again continues where the task stopped. It never
pushes or opens the PR, and ends at the end gate: merge the task into the local default branch, draft a PR, or stop.

| You have | Run |
|---|---|
| A change to make | `/quorum:run <what to build>` |
| A small change no user can reach: copy, docs, a test | `/quorum:run --fast <what to build>` |
| A bug | `/quorum:run --bug <what's broken>`: reproduced first, done when proven fixed |
| A ticket to start from | `/quorum:run --from-ticket 123`: the spec starts from a GitHub issue (or another tracker's, or a pasted one) |
| A branch or pull request to review, with no setup | `/quorum:review` or `/quorum:review 123` |
| A branch you wrote by hand, with no task, to tidy before review | `/quorum:simplify`, once `/quorum:init-pipeline` has written the check script it needs: its edits stay uncommitted (`git diff` shows them, `git restore .` drops them) |
| A question: is it worth doing, and which way? | `/quorum:research <question>` |
| An effort too big for one task | `/quorum:map <the problem>` |
| A finished task to learn from | `/quorum:retro` |

## How it works

A task moves through stages, and each stage catches what the others miss: the spec is reviewed, then the plan, then
the build is proven, a blind user tries it before the reviewers read it (the early blind test, for MEDIUM and HIGH
tasks), the code is reviewed in rounds, a blind user tries the reviewed code, and you review the PR. Each band
below is a command, and the chips are the agents it starts. No agent sees the conversation that produced the code.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/agent-map-dark.svg">
    <img src="assets/agent-map-light.svg" alt="Agent map. Bootstrap writes CLAUDE.md's Verification Commands, REVIEW.md, and the check script. Spec and eval: researcher (MEDIUM/HIGH), then the spec, linted and every check tried once, then two spec reviewers in parallel; --bug reproduces the bug first, --deep-research uses lensed researchers instead, and --from-ticket starts the spec from a ticket. Plan: the planner writes plan.md, also drawn as plan.html and in the dashboard's Plan tab, the same reviewers as the review loop check it in plan mode, the voter drops false alarms, the planner revises up to twice, and you approve it, revise it, or change the spec. Build: builder, test first and with the checks locked, then prover; with --worktree, in the task's own git worktree, and for a plan of 4 or more steps, a builder per step. From the build to the review loop, a MEDIUM or HIGH task gets the early blind test first. Review loop: up to six reviewers in parallel by tier and by what changed, then the verifier-voter; surviving IMPORTANT findings go to the builder and back into review, and after round 3 the task halts for a redesign. Security and blind test (MEDIUM/HIGH): security reviewer, blind user, live accessibility check, friction triager (CAUSED-LOW friction becomes a follow-up), prover; blockers go back to the review loop; its early run, before review, is the blind user and the triage only. Human gate: you review MEDIUM and HIGH tasks, then the end gate: merge into the local default branch, draft a PR (pr-writer, citing each requirement's verdict), or stop. Apart from the stages, review any diff with /quorum:review: the review loop's reviewers by tier, plus security for HIGH, then the verifier-voter, one round, with no task needed; --fix hands the kept findings to the builder, and --comment posts them as a GitHub review after you approve. Research a question, also apart from the stages, with /quorum:research: researchers through four lenses (repo, docs, alternatives, counter) in parallel, then quorum-research-check, the source-verifier, and research.md with viability and candidate tasks, creating no task. Map a large effort, also apart from the stages, with /quorum:map: grilling rounds for the destination and then breadth-first, a researcher per research ticket (deep research for weighty ones), quorum-map check, and tasks.md once the map is cleared; then one ticket per run, with a facts-only researcher before a code question and the spec-reviewer's decision check before it's recorded, where only you answer grilling and prototype tickets; then the map-mode reviewers (architecture, patterns, security for HIGH) and the verifier-voter on the breakdown, and spec-and-eval --from-map for each task once its blockers merge. The band notes that it plans only: a hook blocks building. A last line notes that /quorum:run follows stages 1 to 8 in order by itself, stopping only where you decide." width="880">
  </picture>
</p>

A blind test blocks only on real defects: blockers, security and accessibility IMPORTANTs, and friction the change
caused with a wrong fact or a broken step. Friction that's only reading comfort is marked CAUSED-LOW and becomes a
follow-up.

How many layers a task gets depends on its **risk tier**, which you confirm: LOW for changes no user can reach,
MEDIUM for anything a user can see or run, HIGH for data, money, or security. See
[How Quorum works](guides/how-it-works.md) for the stages in motion, two worked examples, and the tiers.

## The plan page

Every plan is reviewed before any code exists, and you approve it in the terminal. To read it first, open
`.tasks/<slug>/plan.html`: the plan stage writes it each round, and the dashboard's Plan tab shows the same plan
beside the chat and links to it. The page is offline and read-only. A section list on the left groups its links and
names the kinds of work. Pills under the title give the risk, the scope, the review's findings, the criteria mapped
and the open questions. Below them come the ticket, the approach, a How it works chart of the components, and the
build waves (which steps can run side by side). Each step's card opens to its reasons, the requirements it meets,
its diff, files, tests, review findings and planned commit. Then come the criteria matrix and what you need to
decide. A File changes panel on the right lists every file, and you can filter it by kind.

<p align="center">
  <img src="assets/plan-page.png" alt="A plan page for the showcase task Export a report as CSV, streamed from the server, in a browser. On the left, the section list in four groups: Why (Overview, Ticket); Plan (The plan, Design, Build waves, Steps with the six steps numbered in their kind colours, and Criteria to steps); Review (Decide, Top risks); and Detail (The rest of the plan, Plan history). Under them, Kinds of work names frontend, backend, data, ci and docs, each with its icon, then Expand all and Collapse all. In the middle, the eyebrow Implementation plan, stream-report-export, round 2 of 2, and the title Export a report as CSV, streamed from the server (REP-142). Then the pills: Risk HIGH; Scope 6 steps, 13 files: 4 new, 2 deleted; Review 0 important, 2 nits; 6 of 7 criteria mapped, 1 left out; and 1 open question, 1 checks change, to Decide. Then the closed ticket card: Linear, REP-142, Users want to export a report to a spreadsheet, In Progress, 1 left out, and an Open in Linear button. The plan's approach follows in a callout under The plan, then the folded Design, how it works and the frontend to backend contract, and Build waves, 6 steps in 4 waves, 4 can run in parallel, each with its icon. Under Steps, 6, in build order, with Open all and Close all, step 1's card is open: Read report rows through a server-side cursor, wave 1, starts first, parallel with step 2, with a data chip and 2 files. Its sections show Why, Trade-offs and risks, and the start of Meets with R4 Big reports stream, from AC3. On the right, the File changes panel: 13 files, 4 new, 7 edited, 2 deleted, a bar by kind, the chips All, frontend, backend, data, ci and docs, and the folder tree: .github/workflows/ci.yml +3 -1 EDIT S5; docs/api.md +40 -0 EDIT S6; under server/, db/cursor.ts NEW S1, export/csv.ts NEW S2 and route.ts NEW S3, reports/query.ts EDIT S1 and routes/reports.ts EDIT S3; shared/api/reports.ts EDIT S4; under web/src/report/, ExportButton.tsx NEW S4, Toolbar.tsx EDIT S4, and exportCsvClient.test.ts and exportCsvClient.ts struck through, DEL S4; and CHANGELOG.md EDIT S6." width="880">
</p>

When the plan stage asks, you choose **Approve**, **Revise** (with notes you wrote in the Plan tab, or typed), or
**Change the spec**. See [Running a task](guides/running-a-task.md#stage-by-stage) for the page and the approval
question, and [The dashboard](guides/dashboard.md#the-plan-tab) for the Plan tab.

## Commands

Every command is user-only: Claude never starts one on its own.

| Command | What it does |
|---|---|
| `/quorum:init-pipeline` | Bootstraps a repo for Quorum |
| `/quorum:run [<request>]` | Takes a task through every stage, or continues the active one |
| `/quorum:spec-and-eval`, `plan`, `build`, `simplify-diff`, `review-loop`, `blind-test`, `pr-draft` | Each stage on its own |
| `/quorum:review [<PR> \| <range>]` | Reviews any diff, with no task |
| `/quorum:simplify` | Simplifies the current branch's own commits, with no task, and leaves its edits uncommitted. A task has its own simplify stage, in the stages row above; this command is for a branch without one. It needs the check script `/quorum:init-pipeline` writes: [what else it needs first and what it never edits](guides/guardrails.md#simplify-any-branch) |
| `/quorum:research <question>` | Researches whether and how, creating no task |
| `/quorum:map <problem> \| <map>` | Charts a large effort as decisions, then hands it off as tasks |
| `/quorum:codify-lesson`, `/quorum:retro` | Turns mistakes into checks and rules |
| `/quorum-dashboard` | Shows or hides the dashboard pane |

Every option, agent, and setting is in the [Reference](guides/reference.md).

## Guardrails

- **Proof before done.** A task can't finish until its checks pass at the current commit.
- **The checks can't be weakened mid-task.** A hook blocks edits to the spec, the checks, and CI while a task builds.
- **Every requirement gets a verdict,** with the `file:line` that does the work.
- **Secrets stay out.** Reading credential files and committing what looks like a key are blocked.
- **Maps don't build.** A map session can only write its own plans.
- **Quiet outside a task.** Apart from the secret guard, the report hook (which keeps or saves an agent's report,
  asking once, with a `.from-reply` marker) and the limit on agents' Writes, the hooks do nothing unless a task is
  running.

The full list, and what the guards don't catch, is in [Guardrails and known limits](guides/guardrails.md).

## Guides

| Guide | What's in it |
|---|---|
| [How Quorum works](guides/how-it-works.md) | Two workflows start to finish, the stages, the review loop, risk tiers, where Quorum asks you, models, and what it sets up in your repo |
| [Running a task](guides/running-a-task.md) | `/quorum:run`, where it stops, `--fast`, `--bug`, `--from-ticket`, the plan page and plan approval, each stage on its own, and working two tasks at once: worktrees, the [overlap report](guides/reference.md#overlap-report) and the [base check at the PR draft](guides/reference.md#base-check) |
| [Research and maps](guides/research-and-maps.md) | `/quorum:research`, and `/quorum:map` for efforts too big for one task |
| [Reviewing any diff](guides/reviewing-a-diff.md) | `/quorum:review` on a branch, a range, or a pull request |
| [Learning from mistakes](guides/learning-from-mistakes.md) | `/quorum:codify-lesson` and `/quorum:retro` |
| [The dashboard](guides/dashboard.md) | The band and the pane that show where a task is |
| [Guardrails and known limits](guides/guardrails.md) | Every guard, and its limits |
| [Reference](guides/reference.md) | Commands and options, agents, configuration, and the repo layout |

## Contributing

Tests, evals, a local build, the diagrams, and releasing are in [CONTRIBUTING.md](CONTRIBUTING.md).
[CHANGELOG.md](CHANGELOG.md) has the release notes and [TODO.md](TODO.md) the plans.

## License

[MIT](LICENSE).
