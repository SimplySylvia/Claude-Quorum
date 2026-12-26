<div align="center">

<img src=".claude-plugin/icon.png" alt="Quorum icon" width="96">

# Quorum

**Quorum checks Claude Code's work at every stage, with separate agents that have to agree.**

Reviewers check the spec and the plan before any code exists. A blind user tries the build. Nothing counts as done
until the checks pass. Use it to take a task to a pull request, review any diff, or map an effort too big for one
task.

<p>
  <a href="https://code.claude.com/docs/en/plugins-reference"><img src="https://img.shields.io/badge/Claude_Code-plugin-D97757?logo=claude&logoColor=white" alt="Claude Code plugin"></a>
  <a href=".claude-plugin/plugin.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FSimplySylvia%2FClaude-Quorum%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=6b4fd8" alt="Version"></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/hooks-bash-4EAA25?logo=gnubash&logoColor=white" alt="Hooks: bash"></a>
  <a href="https://github.com/SimplySylvia/Claude-Quorum/actions/workflows/ci.yml"><img src="https://github.com/SimplySylvia/Claude-Quorum/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="CONTRIBUTING.md#evals"><img src="https://img.shields.io/badge/evals-claude_plugin_eval-6E56CF" alt="Evals"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT"></a>
</p>

[Why](#why) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Guardrails](#guardrails) ·
[Guides](#guides)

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
[Swiss cheese model](https://pmc.ncbi.nlm.nih.gov/articles/PMC1117770/). A defect can still get through where the
holes line up. That's why every task still carries a rollback plan.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/swiss-cheese-dark.svg">
    <img src="assets/swiss-cheese-light.svg" alt="Animation: eight layers (spec review, plan review, checks and proof, reviewers, voter, security pass, blind test, human gate), each stopping a different kind of defect. The voter filters a reviewer's false alarm, and one defect escapes where the holes line up." width="880">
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

`/quorum:run` stops only where you must decide, and running it again, or `/quorum:run <slug>` from a new session,
continues where the task stopped. It ends at the end gate: merge the task into the local default
branch, draft a PR, or stop. It opens the PR only when you say yes to its description, and never merges one.

| You have | Run |
|---|---|
| A change to make | `/quorum:run <what to build>` |
| A small change no user can reach: copy, docs, a test | `/quorum:run --fast <what to build>` |
| A bug | `/quorum:run --bug <what's broken>`: reproduced first, done when proven fixed |
| A ticket to start from | `/quorum:run --from-ticket 123` (a GitHub issue, another tracker's, or a pasted one) |
| One stage to run on its own | `/quorum:spec-and-eval`, `plan`, `build`, `simplify-diff`, `review-loop`, `blind-test`, `pr-draft` |
| A branch or pull request to review, with no setup | `/quorum:review` or `/quorum:review 123` |
| A branch you wrote by hand, with no task, to tidy before review | `/quorum:simplify`, once `/quorum:init-pipeline` has written the check script it needs: its edits stay uncommitted (`git diff` shows them, `git restore .` drops them) |
| A question: is it worth doing, and which way? | `/quorum:research <question>` |
| An effort too big for one task | `/quorum:map <the problem>` |
| A mistake to turn into a check or a rule | `/quorum:codify-lesson`, or `/quorum:retro` for a finished task |
| The dashboard's tabs to open or close | `/quorum-dashboard` |

Every command is user-only: Claude never starts one on its own. Every option, agent, and setting is in the
[Reference](guides/reference.md).

## How it works

Each stage catches what the others miss:

1. Two reviewers check the spec. Then reviewers check the plan.
2. The builder writes the code and the prover runs the checks.
3. A blind user tries the build.
4. Reviewers check the code, in up to 3 rounds.
5. A blind user tries the reviewed code.
6. You review the pull request.

No agent sees the conversation that wrote the code. You confirm each task's **risk tier**, which sets how many of
these layers it gets:

| Tier | For | Blind tests (3, 5) | Security pass |
|---|---|---|---|
| LOW | changes no user can reach | no | no |
| MEDIUM | anything a user can see or run | yes | only if `security_on_medium` is on |
| HIGH | data, money, or security | yes | yes, and it blocks |

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/stages-dark.svg">
    <img src="assets/stages-light.svg" alt="Animation: one task moving through the stages to the human gate. Plan review, review round 1 and the blind test each find a problem and send it back." width="880">
  </picture>
</p>

A blind test blocks only on [real defects](guides/how-it-works.md#what-a-blind-test-blocks-on); reading-comfort
friction becomes a follow-up. [How Quorum works](guides/how-it-works.md) has both workflows and the full agent map.

Every agent writes its reports to [the shared writing rule](skills/pipeline-laws/writing.md), based on ASD-STE100
(its longer lists sit in [`writing-extra.md`](skills/pipeline-laws/writing-extra.md), read only when needed).
Questions to the user follow [`asking.md`](skills/pipeline-laws/asking.md): one decision each, in plain words, with
what each option does.

### You approve the plan

Before any code is written, the plan stage writes `.tasks/<slug>/plan.html`. It's an offline, read-only page with
the approach, the build steps and their files, the review's findings, and what you need to decide. The dashboard's
Plan tab shows the same plan. You answer in the terminal: **Approve**, **Revise** (with notes from the Plan tab, or
typed), or **Change the spec**.

<p align="center">
  <img src="assets/plan-page.png" alt="The plan page for a 6-step CSV export task: a section list on the left, risk and review pills under the title, a Ready to approve callout with the open question, the findings left and the checks change, step 1's card open, and a File changes panel listing 13 files on the right." width="880">
</p>

See [Running a task](guides/running-a-task.md#approving-the-plan) and [the Plan tab](guides/dashboard.md#the-plan-tab).

## Guardrails

- **Proof before done.** A task can't finish until its checks pass at the current commit.
- **The checks can't be weakened mid-task.** A hook blocks edits to the spec, the checks, and CI while a task builds.
- **Every requirement gets a verdict,** with the `file:line` that does the work.
- **Secrets stay out.** Reading credential files and committing what looks like a key are blocked.
- **Maps don't build.** A map session can only write its own plans.
- **Quiet outside a task.** Only the secret guard, the report hook, the limit on agents' Writes and the rule that only
  the run's main session writes a task's `notes.md` run when no task is active.

The full list, and what the guards don't catch, is in [Guardrails and known limits](guides/guardrails.md).

## Guides

| Guide | What's in it |
|---|---|
| [How Quorum works](guides/how-it-works.md) | The stages, why each exists, risk tiers, and two worked examples |
| [Running a task](guides/running-a-task.md) | `/quorum:run`, its flags, plan approval, and working two tasks at once |
| [Leaving Quorum to work on its own](guides/running-unattended.md) | Auto mode, the sandbox, deny rules and cloud sessions: what each changes |
| [Research and maps](guides/research-and-maps.md) | `/quorum:research`, and `/quorum:map` for efforts too big for one task |
| [Reviewing any diff](guides/reviewing-a-diff.md) | `/quorum:review` on a branch, a range, or a pull request |
| [Learning from mistakes](guides/learning-from-mistakes.md) | `/quorum:codify-lesson` and `/quorum:retro` |
| [The dashboard](guides/dashboard.md) | The rail and the panels that show where a task is |
| [Dashboard reference](guides/dashboard-reference.md) | Every dashboard state, mark and edge case |
| [Guardrails and known limits](guides/guardrails.md) | Every guard, and its limits |
| [Reference](guides/reference.md) | Commands, flags, settings, files and formats |

## Contributing

Tests, evals, a local build, the diagrams, and releasing are in [CONTRIBUTING.md](CONTRIBUTING.md).
[CHANGELOG.md](CHANGELOG.md) has the release notes and [TODO.md](TODO.md) the plans.

## License

[MIT](LICENSE).
