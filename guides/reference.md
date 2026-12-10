# Reference

[← Back to the README](../README.md)

Jump to: [Commands](#commands) · [Shared flags](#flags-every-command-shares) · [Agents](#agents) ·
[Configuration](#configuration) · [Files](#files-each-agent-leaves) · [plan.md](#planmd-format) ·
[Plan page](#the-plan-page) · [Helpers](#helpers) · [Layout](#repository-layout)

## Commands

Walkthroughs: [Running a task](running-a-task.md), [Reviewing a diff](reviewing-a-diff.md),
[Research and maps](research-and-maps.md), [Learning from mistakes](learning-from-mistakes.md).

### Flags every command shares

| Flag | Used by | What it does |
|---|---|---|
| `--yes` | `init-pipeline`, `run`, `plan`, `review`, `research`, `map` | Only when you type it. The command takes its own proposals and recommended answers without asking, and says what it chose. It never answers these: a HIGH tier, the requirements drawn from a ticket, unlocking a check file, or a write by `codify-lesson` or `retro`. In `run`, a HIGH task's plan approval always asks. |
| `--models` | `run`, `spec-and-eval`, `plan`, `review-loop`, `blind-test`, `pr-draft`, `review` | Asks again which model the reviewers and helpers run on, instead of using the task's recorded choice. In `run`, it asks only in the first stage that starts them. Why each model: [Models](how-it-works.md#models). |

### /quorum:init-pipeline

Bootstraps a repo, once: the Verification Commands in `CLAUDE.md` (or in `AGENTS.md` if you choose, with `CLAUDE.md`
importing it), `REVIEW.md`, `.claude/hooks/verify-completion.sh`, and a gitignored `.tasks/`.

    /quorum:init-pipeline [--yes]

| Flag | What it does |
|---|---|
| `--yes` | Accepts the detected commands, skips empty ones, and writes without asking. A new section goes in `CLAUDE.md`. |

### /quorum:run

Takes a task through every stage, or continues the active one.

    /quorum:run [<request> | --map <map> | --from-ticket <ref>] [flags]

| Flag | Values | What it does |
|---|---|---|
| `--until` | `spec` `plan` `build` `review` `blind` `pr` | Stops after that stage. Run again with no request to continue. `build` stops after the simplify pass, before the early blind test. |
| `--fast` | | LOW only: a short spec with no spec reviewers, no plan round, and one reviewer. Dropped for MEDIUM, HIGH, or `--from-ticket`. |
| `--bug` | | Reproduces the bug first. Done only at `Bug: VERIFIED`. |
| `--worktree` | | Builds the task in its own git worktree, `.claude/worktrees/<slug>`. |
| `--research` / `--no-research` | | Turns the researcher on or off. Default: on for MEDIUM and HIGH, off for LOW. |
| `--deep-research` | `quick` `standard` `deep` | Lensed researchers in parallel, every claim checked against its source. Default `standard`. |
| `--map` | `<map>` | Starts the next ready task of a cleared map. |
| `--from-ticket` | `<ref>` | Starts from a ticket. Can't be combined with a request or `--map`. See [`quorum-ticket`](#quorum-ticket). |
| `--yes`, `--models` | | See [Flags every command shares](#flags-every-command-shares). |

Notes: it never pushes, opens, or merges the PR. Where it stops to ask: [Running a task](running-a-task.md).

### /quorum:spec-and-eval

Stage 1: the tier, research, `rd.md`, `eval.md`, and the spec review.

    /quorum:spec-and-eval <request> [flags]

| Flag | Values | What it does |
|---|---|---|
| `--bug`, `--research`, `--no-research`, `--deep-research` | | As in [`run`](#quorumrun). |
| `--from-research` | `<slug> [<n>]` | Starts from an earlier `/quorum:research` report and its candidate `<n>`, without researching again. |
| `--from-map` | `<map> <n>` | Starts task `<n>` of a cleared map's `tasks.md`, from the map's decisions. |
| `--from-ticket` | `<ref>` | Starts from a ticket, saved as quoted data in `ticket.md`. |
| `--redesign` | `<slug>` | Restarts a `HALTED` task from one of its redesign options. The old state is kept as `state.halted-<n>.md`. |
| `--models` | | See [shared flags](#flags-every-command-shares). |

### /quorum:plan

Stage 2: `plan.md`, reviewed and approved.

    /quorum:plan [<slug>] [--yes] [--models]

| Flag | What it does |
|---|---|
| `--yes` | Approves a plan with no `[IMPORTANT]` findings left and nothing in `## Checks changes`, without asking. Any notes are recorded as not read ([Dashboard](dashboard.md#notes-and-the-approval-summary-details)). |
| `--models` | See [shared flags](#flags-every-command-shares). |

### /quorum:build

Stage 3: the build, on `feat/<slug>` or `fix/<slug>`. It records `base_sha` and runs the builder.

    /quorum:build [<slug>] [--worktree]

| Flag | What it does |
|---|---|
| `--worktree` | As in `run`. The `worktrees` setting does this for every task. |

### /quorum:simplify-diff

Strips debug code and needless abstractions, and reruns the checks. No flags.

### /quorum:review-loop

Stages 4–5: the reviewers, the voter, and the builder, up to `max_rounds` rounds (default 3).

    /quorum:review-loop [--models]

### /quorum:blind-test

Stage 6, MEDIUM and HIGH only: the security pass, the blind user, and live accessibility checks.

    /quorum:blind-test [--models]

Notes: it also runs before review round 1 as the early blind test: the blind user and the triage only. What blocks
and when: [What a blind test blocks on](how-it-works.md#what-a-blind-test-blocks-on).

The later blind user is skipped only when all of these hold:

- the early run was clean: the blind user reported a result, and nothing went to the review loop;
- every file changed since is a test file, or none changed (a Markdown file never counts as a test file);
- the task isn't a UI change.

Then `state.md` logs `## Blind test skipped`. A security pass that is due still runs.

### /quorum:pr-draft

Stage 8: the PR description from the spec and the proof, saved to `.tasks/<slug>/pr.md`. It never pushes or opens
the PR.

    /quorum:pr-draft [<slug>] [--models]

### /quorum:review

Reviews any diff, with no task: the current branch, a PR number or URL, or a git range.

    /quorum:review [<PR> | <range>] [flags]

| Flag | Values | What it does |
|---|---|---|
| `--tier` | `LOW` `MEDIUM` `HIGH` | Sets the tier, which picks the reviewers. Without it, the tier is proposed for you to confirm. |
| `--comment` | | Posts the kept `[IMPORTANT]` findings on the PR after you approve. Needs a PR target. |
| `--fix` | | The builder fixes the kept `[IMPORTANT]` findings, with the Stop hook checking its work. Needs `verify-completion.sh`, a clean working tree, and a branch other than the default. |
| `--yes`, `--models` | | See [shared flags](#flags-every-command-shares). With `--yes`, it takes its proposed tier. |

### /quorum:research

Researches whether and how, creating no task.

    /quorum:research <question> [--effort quick|standard|deep] [--yes]

| Flag | Values | What it does |
|---|---|---|
| `--effort` | `quick` `standard` `deep` | Default `standard`. `quick`: 2 researchers, 1 round. `standard`: 3, up to 2 rounds. `deep`: up to 6, up to 2 rounds. |
| `--yes` | | Skips the one gate, approving the sub-questions. |

### /quorum:map

Charts an effort as decision tickets, works one ticket, or hands off its tasks once nothing is left to decide.

    /quorum:map <problem> [--yes]
    /quorum:map <map> [<ticket>]
    /quorum:map <map> --revise "<what changed>"

| Form | What it does |
|---|---|
| no arguments | Lists the maps; asks which to work on, or what to chart |
| `<problem>` | Charts a new map. `--yes` takes its recommended answers, never answering a `grilling` or `prototype` ticket |
| `<map> [<ticket>]` | Works that ticket, else the first on the frontier; hands off the tasks once the map is cleared |
| `--revise` | Reopens a decision, keeping the old answer as `## Earlier answer` |

### /quorum:codify-lesson

Turns one lesson into a check or a rule. It writes only after you confirm.

    /quorum:codify-lesson [<what went wrong>]
    /quorum:codify-lesson --audit [--days N]

| Flag | What it does |
|---|---|
| `--audit` | Proposes retiring learned rules no review has cited in `N` days (default 90), and steering lines that do nothing. |

### /quorum:retro

Finds what the next build should do differently. It writes only after you say yes.

    /quorum:retro [<task> | <map>] [--session [<id>]] [--since YYYY-MM-DD]

| Flag | What it covers |
|---|---|
| `<task>` or `<map>` | It, and the sessions that worked on it |
| `--session [<id>]` | That session (default: this one), and the tasks and maps it worked on |
| `--since` | Every task, review, map and session since that date |

### /quorum-dashboard

Shows or hides the dashboard pane. No flags. See [Dashboard](dashboard.md).

## Agents

| Agent | Sees | Job | Modes |
|---|---|---|---|
| `researcher` | the request, the repo, official docs online; for a ticket task, the ticket's title and summary as quoted data | Repo precedent and two or three approaches with sources; recommends one | Deep research: one sub-question through one lens, every claim's evidence in its findings file (the only place it can write). Map decision: only the facts it rests on, no recommendation |
| `source-verifier` | the claims a script couldn't settle, and the pinned versions | Reopens each cited page: supported, unsupported (dropped), wrong version, or unreachable | |
| `spec-reviewer` | `rd.md`, `eval.md`, research, a map's decisions, `ticket.md`, the code | Feasibility Critic (does the spec match the code?) or Spec Improver (clear, testable, covered?) | Decision mode: checks a map's decision against the code and the map |
| `planner` | `rd.md`, `eval.md`, research, a map's decisions, mockup, the code, plan-review findings | Writes `plan.md` (files, reuse, tests, docs, a11y, security; expand–contract for wide refactors) and revises it | |
| `builder` | spec, plan, checks, `CLAUDE.md`, surviving findings | Builds from `plan.md` and fixes code; one commit per round; notes deviations from the plan | |
| `prover` | `eval.md`, `CLAUDE.md` | Runs the `eval.md` checks its prompt names, fail-before-fix rows in a temporary worktree; reports PASS/FAIL with output | The build proof leaves out `Final proof only.` rows; the final proof runs all |
| `code-reviewer` | diff · plan · map; spec, `CLAUDE.md`, `REVIEW.md` | Logic & edge cases; architecture, security & drift; or test adequacy. Flags code that drifts from the plan | Map mode: tasks that aren't real slices or wait on the wrong things |
| `pattern-auditor` | diff · plan · map; `CLAUDE.md`, `REVIEW.md`, repo rules, the rest of the repo | Reinvented helpers, broken conventions and repo rules; every finding cites the precedent | Plan and map modes |
| `docs-auditor` | diff · plan; the repo's docs, `CLAUDE.md`, `REVIEW.md` | Docs the change made wrong or left missing; lists linked docs outside the repo | Plan mode |
| `a11y-auditor` | the plan, the diff, or the running app | WCAG 2.2 A and AA, with a list of what needs a human | Plan, diff, and live modes |
| `verifier-voter` | candidate findings on the plan, the code, or a map's tasks; spec or map, `REVIEW.md` | Opens each cited `file:line`; keeps or drops it | |
| `security-reviewer` | plan · branch diff · map (with a HIGH task); spec, `CLAUDE.md`, `REVIEW.md` | Exploitable vulnerabilities only; every finding blocks | Plan and map modes |
| `blind-user` | the user goal and the app's entry point | Uses the running app; blocked from reading source | |
| `friction-triager` | blind report, spec, branch diff | Sorts friction into CAUSED, CAUSED-LOW, RELATED, DATA-GAP, or UNRELATED ([meaning](how-it-works.md#what-a-blind-test-blocks-on)); drafts follow-ups | |
| `pr-writer` | spec, state log, proof, diff, the repo's PR template | Drafts the PR description, ending with its merge danger (a one-way or two-way door, and the blast radius), and lists commits that must not ship | |

## Configuration

Set through Claude Code's plugin options. Defaults are in `.claude-plugin/plugin.json`.

| Option | Default | What it does |
|---|---|---|
| `max_rounds` | `3` | Hard cap on review-loop rounds |
| `nit_cap` | `2` | Most `[NIT]` findings per review pass |
| `stop_hook_enabled` | `true` | Turn the Stop-hook check off for a while |
| `verify_timeout_s` | `300` | Timeout for `verify-completion.sh` |
| `security_on_medium` | `false` | Also run the security pass for MEDIUM tasks |
| `reviewer_model` | `ask` | Model for the reviewers: spec, plan, code and security reviewers, the pattern, docs and accessibility auditors, the voter and the source verifier¹ |
| `helper_model` | `ask` | Model for the PR writer and the friction triager¹ |
| `mechanical_model` | (none: the session's model) | Model for the steps of a large plan that the plan marks mechanical; a mid-tier model at the least¹ |
| `secret_guard` | `true` | Block reading credential files and committing lines that look like secrets ([Guardrails](guardrails.md)) |
| `protected_paths` | (none) | More check files a task can't change while it builds or is in review, as comma-separated globs ([Guardrails](guardrails.md)) |
| `worktrees` | `false` | Build each task in its own git worktree ([More than one task at a time](running-a-task.md#more-than-one-task-at-a-time)) |
| `file_icons` | `off` | Icons in the dashboard's file tree: `off` or `nerd`; `nerd` needs a Nerd Font in the terminal |
| `blind_block_dirs` | `src,app,lib,packages,Source,Content` | Folders the blind user can't read² |
| `blind_block_exts` | `ts,tsx,js,jsx,py,rs,go,cpp,h,java,kt,rb` | File types the blind user can't read² |

¹ `reviewer_model` and `helper_model` take `ask`, `inherit`, or a model name. Why each:
[Models](how-it-works.md#models).
² A repo can override the two block lists in `.claude/quorum.json`, which helps in monorepos.

### Choosing models

The first task in a repo asks for the reviewer and helper models. The choices are the models Claude Code offers at
that moment. The answers go in the task's `state.md`, and every later command on the task uses them.

Each command that starts reviewers or helpers takes the first of these that is set:

1. `--models` on the command: it asks again.
2. The task's choice in `state.md`.
3. The repo's remembered choice in `.claude/quorum.json` (`quorum-config`). Each answer is saved there, so later
   tasks don't ask. Commit the file to share the choice with your team.
4. The `reviewer_model` and `helper_model` options, set to `inherit` or a model name, for every repo.
5. Otherwise it asks. With `--yes`, it uses `inherit` instead and says so.

If a recorded model is retired, Quorum asks again. Why each choice: [Models](how-it-works.md#models).

**Slow checks.** Mark a slow `eval.md` row `Final proof only.` so only the final proof runs it. The Stop hook skips
its checks when nothing changed since they last passed. Both: [Known limits](guardrails.md#known-limits).

## Files each agent leaves

Paths are under `.tasks/<slug>/` unless they say otherwise.

<details>
<summary>Files each agent leaves in <code>.tasks/</code></summary>

| Command | Agent | File |
|---|---|---|
| `spec-and-eval` | `researcher` | `research.md`; with `--deep-research`, also `research/<n>-<lens>.md` per researcher and `research/verify.md` |
| | `spec-reviewer` (both personas) | `spec-review/feasibility.md`, `spec-review/improver.md` |
| `plan` | `planner` | `plan.md` (while it revises, `plan-prev.md` is the plan as it was) |
| | plan reviewers and `verifier-voter`, per round | `plan-review/round-<n>/*.md`, `votes.md`, `survivors.md` |
| `build` | `prover` | `proof-build.md` |
| `review-loop` | reviewers, per round | `review/round-<n>/logic.md`, `architecture.md`, `patterns.md`, `docs.md`, `tests.md`, `a11y.md`, all in `candidates.md` |
| | `verifier-voter` | `review/round-<n>/votes.md`, then `survivors.md` |
| | `builder` (fixing a round's findings) | `review/builder.md`, its last report; `review/round-<n>/disputed.md` is made from it |
| | `prover` (LOW) | `proof-final.md` |
| `blind-test`, the early blind test (before review round 1) | `blind-user`, `friction-triager` | `blind/early-<n>.md`, `blind/early-triage-<n>.md`; `blind/server-early-<n>.log` when the app is a server |
| `blind-test`, after review | `security-reviewer`, `blind-user`, `a11y-auditor`, `friction-triager` | `blind/security-<n>.md`, `blind-<n>.md`, `a11y-<n>.md`, `triage-<n>.md`; when the blind user is skipped, only `blind/security-skipped.md`, where a security pass is due |
| | `prover` | `proof-final.md` |
| `pr-draft` | `pr-writer` | `pr.md`, `pr-body.md` |
| `research` (no task) | `researcher` per lens, `source-verifier` | `.tasks/research-<slug>/`: `question.md`, `evidence.md`, `research/*.md`, `research.md` |
| `map` (no task) | `researcher`, `spec-reviewer` (decision mode) | `.tasks/map-<slug>/`: `research/<NN>.md`, `research/<NN>-facts.md`, `research-<NN>/` for deep research, `review/<NN>-feasibility.md` |
| | map-mode reviewers and `verifier-voter` | `.tasks/map-<slug>/tasks-review/round-<n>/*.md`, `votes.md`, `survivors.md` |

</details>

With a ticket, `rd.md` gains a `- **Ticket:**` line and a `## Ticket criteria` section. It maps each criterion to
requirements or to `left out: <why>`.

A plan with 4 or more steps is built a step at a time. `state.md` records each built step in `built_steps`, so a
cut-off build or a new session picks up at the next step.

### `files.tsv`

`quorum-files record` writes the task's changed files to `.tasks/<slug>/files.tsv`. The dashboard's file tree reads
it. Each row holds:

| Field | What it holds |
|---|---|
| Letter | The file's git letter |
| Lines | The lines it adds and removes against the merge-base with the default branch |
| Steps | The plan steps whose line names it. A file a step names but the change doesn't touch yet gets a planned row |
| Fix | Whether it changed since the last review round |

Before the build starts, the list holds only the planned rows. It's recorded at these points:

| Stage | When |
|---|---|
| Plan | The start of each review round |
| Build | After each builder and each built step |
| Review loop | Each round's start, and after each fix |
| Blind test | Before the blind user, and before the final proof |

A failed record prints one line and never stops the stage.

## plan.md format

| Part | What it holds |
|---|---|
| `## At a glance` | `- **Decide:**` lines: each question only you can answer, with its recommended answer. Or `- **Decide:** none` |
| Each step | Its files. A file it removes is written `` `path` (delete) `` |
| Under each step, indented | `Why:`, `Depends on:` (`none`, `step N`, or `steps N, M`), and a `Commit:` subject. Optionally a `Sketch:` or `Diff:` of at most 15 lines |
| `## Flow`, `## Contract` (optional) | A change that crosses components, or the frontend/backend boundary |
| `## Changes in round <n>` | What a revision changed. Each line cites the findings it answers, as `(answers A1)` |

Plan reviewers number their findings with an `ID:` line, such as `ID: A1`. [`quorum-validate`](#quorum-validate)
checks the format before any reviewer starts.

## The plan page

`plan.html` is written by [`quorum-render-plan`](#quorum-render-plan). The plan stage renders it each time it saves
a new `plan.md` (the first plan, each revision, and each change from your approval answers) or a plan-review round's
findings. The approval message gives the path it printed last. While the page exists, the dashboard's Plan tab
links to it, with a button that copies its path.

The page shows the whole plan in the order you review it, in folds:

| Part | What it shows |
|---|---|
| Section list (left) | Links grouped as Why, Plan, Review and Detail; the `Kinds of work`; Expand all and Collapse all |
| Pills under the title | The risk, the scope, the review's findings, the criteria mapped, and the open questions and checks changes |
| Revision line | While a revision awaits review, a line under the title says so. The Review pill names the round its findings are from and how many the revision answers (`Review round 1: 2 important · 0 nits, 2 answered in round 2`). Each finding it answers reads `answered in round <n>` |
| Ticket card | The ticket's summary and criteria |
| Design | The How it works chart and the contract card |
| Build waves | The waves chart |
| Steps | `in build order`. Each card opens to its Why, Meets, Files, Tests, Review and planned commit |
| Criteria matrix | A `Verified by` column names each requirement's tests |
| Decide | What you need to decide |
| Plan history | A block per review round |
| File changes | Every file the plan touches |

<details>
<summary>Chart rules</summary>

Each chart's content is also written out as text. It's hidden on screen, but a screen reader reads it and a text
dump keeps it. How it works lists its parts, then its connections. Build waves lists each wave's steps.

- **How it works:** a box per component in frontend, backend and data lanes, coloured by kind. Grey S-curve arrows
  join them, lighter where they cross lanes. Each label sits in a pill on its arrow, cut at 24 characters; the text
  list has the whole label. A legend names each kind. When an arrow crosses lanes, the legend says what a lighter
  arrow means. Then a contract card shows the Contract's endpoint and each side.
- **Build waves:** a band per wave, with `· <k> in parallel` on a wave of several steps. Grey S-curve arrows join
  each step to the steps that depend on it. An arrow another dependency already implies is left out: a step on
  steps 3 and 4, where step 4 comes after step 3, gets only the arrow from step 4. Each step card names its wave and
  every step it comes after.
- **The criteria matrix:** a row per requirement and a column per step, with builds, enables and `✓ test` cells. A
  band per criterion comes first, then the left-out criteria, then a `Plan` band for the plan's own requirements.
  The `Verified by` column names each requirement's tests. Without tests, it names its eval.md rows from the plan's
  Requirement coverage, and the legend explains a cell that starts with `row` or `rows`. Two totals rows count each
  step's requirements and tests. When the steps don't fit, the table scrolls sideways in its own region.
- **The file panel:** `File changes`, with the file counts, a bar, filter chips by kind, and a folder tree. Each file
  shows its `+N −M` lines changed so far, from `files.tsv` (for a planned delete, the lines it will remove), a change
  badge, and an `S<n>` chip per step. Pointing at or focusing a step card lights its files. The panel sits in a
  right column from 900 px wide.

</details>

## Helpers

These are in `bin/`, on the Bash PATH while the plugin is enabled. From a terminal, run one by its path.

| Helper | What it does |
|---|---|
| `quorum-active-task` | Resolves, sets, or clears the active task |
| `quorum-branch` | The default branch; starts a task's branch or worktree |
| `quorum-config` | Reads and writes `.claude/quorum.json` |
| `quorum-detect-stack` | Detects the stack and its fast checks |
| [`quorum-files`](#quorum-files) | Records a task's changed files |
| `quorum-findings` | Parses review findings |
| `quorum-git` | Runs git where a sandbox hides it |
| `quorum-imports-agents` | Does `CLAUDE.md` import `AGENTS.md`? |
| `quorum-learned-rule` | Manages `REVIEW.md`'s Learned Rules |
| `quorum-lessons` | Lessons worth codifying; what earlier work learned |
| `quorum-map` | Reads and updates a map |
| `quorum-plan` | Reads `plan.md`'s steps |
| [`quorum-render-plan`](#quorum-render-plan) | Writes `plan.html` |
| `quorum-render-review` | Prints a new `REVIEW.md` |
| `quorum-render-verify` | Prints a repo's `verify-completion.sh` |
| `quorum-research-check` | Checks research claims |
| `quorum-reviews` | Tidies up unfinished `/quorum:review` runs |
| `quorum-run` | Marks a `/quorum:run` session, for the run guard |
| `quorum-secrets` | Finds secrets before they're read or committed |
| `quorum-session` | Summarizes session logs, for `/quorum:retro` |
| `quorum-state` | Reads and updates `state.md` |
| [`quorum-ticket`](#quorum-ticket) | Reads and saves a ticket's snapshot |
| [`quorum-validate`](#quorum-validate) | Checks spec, plan, and final proof against each other |

### quorum-files

    quorum-files record [--task SLUG]

Writes [`files.tsv`](#filestsv). Without `--task`, the slug comes from `quorum-active-task`.

### quorum-render-plan

    quorum-render-plan [--task SLUG] [--out FILE]

Writes a task's `plan.html`, a read-only page of its plan for the browser, and prints its absolute path. The plan
skill runs it after it saves the plan or a review round's findings.

| Flag | What it does |
|---|---|
| `--task SLUG` | The task to render. Default: the active task |
| `--out FILE` | Writes to `FILE` instead of `.tasks/<slug>/plan.html`. The folder must already exist; it isn't created |
| `-h`, `--help` | Prints the usage |

**Inputs.** The task's `plan.md`, and when they exist: `rd.md`, `ticket.md`, `files.tsv`, and
`plan-review/round-<n>/survivors.md` for each round from 1 to state.md's `plan_rounds`. A missing one isn't an
error.

**Where to run it.** Inside the task's repo, even with `--out`: the task is found from the working directory (or
`CLAUDE_PROJECT_DIR`). Elsewhere, or with a mistyped slug, `no task folder <path> for <slug>` names the folder it
looked for, says to check the slug and `cd` into the repo, and lists up to 10 tasks there with a `plan.md`.

**Output.** Written through a temporary file and `mv`, with a new file's mode (0644 under the usual umask 022), not
the temporary file's 0600, so it can be shared or served.

**Safety.** The page fetches nothing, has no form, and changes nothing. DOMPurify cleans its Markdown, code and
icons. The ticket link is drawn as the page loads, only for an `https://` URL of at most 2,048 characters. In the
file, the URL sits only in the data block's `ticketUrl`, never in an `href`.

| Exit | When |
|---|---|
| 0 | The page is written |
| 1 | No task folder; no or empty `plan.md`; a missing template or vendored file; a template without its marker lines; an inlined file holding `<script` or `</script` in any case; a highlighter file whose exports differ; no sha256 tool (openssl, shasum or sha256sum); a page it couldn't write |
| 2 | An unknown argument (with the usage on stderr); an invalid slug; no active task |

Each error is one `quorum-render-plan: <why>` line on stderr. A failed render without `--out`, once the slug is
known, removes the earlier `plan.html`, so no stale page stays linked. How it's built:
[CONTRIBUTING.md](../CONTRIBUTING.md).

### quorum-ticket

Reads and saves a ticket's snapshot for `--from-ticket`. This section is the full rules `--help` points to. `--help`
prints the usage, the snapshot format, an example and the two stderr lines, and works without jq. Without jq, every
other subcommand exits 2 with `needs jq`.

    quorum-ticket gh <ref>
    quorum-ticket --task <slug> save < snapshot
    quorum-ticket -h | --help

#### `gh`: read a GitHub issue

| Ref | Example |
|---|---|
| An issue number, in the current repo | `12` |
| `owner/repo#n` | `octo/app#12` |
| An issue URL | `https://github.com/owner/repo/issues/n` |

Any other ref exits 2 and runs nothing. For an issue number, a working git goes first on PATH (as `quorum-git` puts
it), so a sandbox's broken git launcher doesn't fail gh's repo lookup.

It makes one `gh api -H 'Accept: application/vnd.github.full+json'` call, reading only `title`, `state`,
`labels[].name`, `html_url`, `body_html`, and whether a `pull_request` key is there. Never the raw Markdown body,
`body_text`, or the comment thread.

**What the HTML hides.** gh reads the rendered HTML, so what GitHub leaves out of it (HTML comments, link reference
definitions) isn't there. gh takes no text from inside `<pre>` or `<rp>`. Other text a browser hides or renders as
something else (such as TeX in inline math) can still arrive; the step 6 confirmation shows it in the saved summary
and criteria.

| Field | Rule |
|---|---|
| Priority | The first label that is `p0`–`p4`, `urgent`, `high`, `medium` or `low` in any case, optionally after `priority` and any run of `:`, space, `/` or `-`. Kept as written (`Priority: P1` stays `Priority: P1`), else `none` |
| Status | The issue's state, in lower case |
| Summary | The first paragraph whose text isn't empty, outside lists, quotes, tables and `<details>`, and before the criteria heading |
| Criteria | The list items, nested ones included, under the first heading whose text holds "acceptance criteria" in any case, up to the next heading. An empty item is dropped |
| URL | Kept only when it is https with no whitespace and 200 characters or fewer, else `none` |
| ID | `owner/repo#n`, taken from the printed URL. A URL printed as `none` gives ID `none` |

**HTML to text.** Tags are removed (a `>` inside a quoted attribute doesn't end one), and each run of whitespace
becomes one space. The entities `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`, `&apos;`, `&nbsp;`, `&#N;` and `&#xH;` are
decoded once, in `body_html` text only, before cleaning. Any other entity, such as `&copy;`, stays as written. A
`<!--` that decoding and cleaning leave in the text (GitHub showed it as text) is printed as `&lt;!--`, so `save`
doesn't read it as a comment opener.

**Caps**, the same as `save`'s:

| Field | Limit |
|---|---|
| Title, Status, Priority | 200 characters |
| Summary | 600 characters, cut at a word, ending in `…` |
| Criteria | At most 30, of at most 300 characters each |

**Output shape.** A summary starting `## ` gets one leading space, so `save` doesn't read it as a heading. An issue
with no criteria gets an empty `## Acceptance criteria` heading, which `save`'s input needs last. A URL set to none
shows only on stdout, as `- **URL:** none`; only `save` reports it.

| gh exits | When |
|---|---|
| 2, nothing on stdout | The issue is a pull request; a bad ref |
| 1, nothing on stdout | gh is missing or fails |

Its one stderr line is `quorum-ticket: <N> criteria past AC30 not printed`, when the issue lists more than 30.

#### `save`: write `ticket.md`

Reads a snapshot on stdin and writes `.tasks/<slug>/ticket.md` in the repo root, with the data comment and today's
UTC date as its `Snapshot:` line.

| Part | Where `save` reads it |
|---|---|
| Header fields | Only the lines before the first `## ` line. The first line of each field wins; a missing field becomes `none` |
| Summary | From `## Summary` to the last criteria heading or another `## ` heading |
| Criteria | One per `- ` line, from the last `## Acceptance criteria` heading to the next `## ` heading. With none, it writes `- none: the ticket lists no acceptance criteria` |

It removes HTML comments (`<!--` to the next `-->`, across lines, and an unclosed `<!--` to the end) from the summary
and the criteria, never from the header fields.

Its one stderr line is `quorum-ticket: wrote .tasks/<slug>/ticket.md in the repo root` (`replaced` when one
existed). It adds ` (URL set to none: the snapshot has no https link)` and ` (<N> criteria past AC30 not saved)`
when they apply.

| save exits | When |
|---|---|
| 2 | A missing or bad slug; a missing task folder; empty or blank stdin (`save read no snapshot on stdin`); a snapshot with no Title |
| 1 | jq can't read the snapshot; the file can't be written |

#### Characters stripped, in `gh` and `save`

Every value loses these:

| Kind | Code points |
|---|---|
| Control characters | C0 except tab and newline, DEL, C1 |
| Tag characters | U+E0000–U+E007F |
| Zero-width | U+200B–U+200F, U+2060–U+2064, U+FEFF |
| Bidi controls | U+202A–U+202E, U+2066–U+2069 |
| Variation selectors | U+FE00–U+FE0F, U+E0100–U+E01EF |
| Fillers | U+034F, U+115F, U+1160, U+180E, U+3164, U+FFA0 |

Then two or more spaces become one. A tab becomes a space in the fields and criteria, while a summary's tabs stay.
The ends of each value and of each summary line are trimmed. Nothing else is removed, so what's left of a terminal
escape sequence, such as `[31m` after its ESC is dropped, stays visible in the text.

### quorum-validate

    quorum-validate [--task SLUG] spec | plan | proof

Checks the spec, the plan and the final proof against each other, with no model. The reviewers start only after
it passes. It prints one `ERROR:` or `WARN:` line per problem, and exits 1 on any `ERROR`.

| Check | Applies to |
|---|---|
| Every requirement has a check, and every check a requirement | `spec` |
| Vague words in a requirement (a warning) | `spec` |
| With a ticket: the Ticket line names `ticket.md`'s ID. `## Ticket criteria` lists each criterion once, mapped (`- AC<n> → <requirements>`) or left out (`- AC<n> → left out: <why>`), with no id `ticket.md` lacks and only requirement numbers `rd.md` has. Or the single `- none:` line when the ticket lists no criteria | `spec` |
| Every step names the requirements it serves, and every requirement has a step | `plan` |
| Every line of a step is indented, and every fence closed | `plan` with `## At a glance` |
| Each step has a `Why:`, a `Commit:`, and a `Depends on:` naming earlier steps | `plan` with `## At a glance` |
| Each Decide line carries a recommended answer | `plan` with `## At a glance` |
| The steps a risk or `## Changes` line names exist. The finding IDs a Changes round cites are in the previous round's survivors | `plan` with `## At a glance` |
| A verdict for every requirement, each MET with its evidence; `Bug: VERIFIED` for a bug fix; every `Final proof only.` row reported PASS | `proof` |

Each ticket criterion is settled and confirmed at the spec stage, so the plan check doesn't look at them.

## Repository layout

| Path | What |
|---|---|
| `.claude-plugin/plugin.json` | Plugin manifest, including the `userConfig` options |
| `.claude-plugin/marketplace.json` | Marketplace manifest (lists this repo as its only plugin) |
| `skills/` | The 14 commands' skills, and the model-invocable `pipeline-laws`, `debugging`, and `grilling`. Each stage `run` chains keeps its instructions in `steps.md` |
| `agents/` | The 15 [agents](#agents) |
| `hooks/` | `hooks.json`; `session-laws.sh`, `block-source-read.sh`, `protect-checks.sh`, `map-guard.sh`, `run-guard.sh`, `secret-guard.sh`, `stop-verify.sh`, `save-report.sh`, `record-pr.sh`, `session-end.sh`, `task-context.sh`, `shell-words.sh`; and `dashboard/`, the dashboard's hooks module. What the guards do: [Guardrails](guardrails.md) |
| `types/` | The type contract for the values the dashboard keeps in the session |
| `bin/` | 23 [helpers](#helpers), on the Bash PATH while the plugin is enabled |
| `libexec/` | Git support for `quorum-git` and the helpers |
| `guides/` | The guides the README links to |
| `tests/` | bats tests for every hook and helper, `claude plugin test` tests for the dashboard, fixture repos per stack, and `e2e/sales-app`, a small runnable app for live end-to-end runs |
| `evals/` | The `claude plugin eval` suite (listed in [CONTRIBUTING.md](../CONTRIBUTING.md#evals)) |
| `assets/` | The README's and guides' animations and diagrams, in light and dark versions, and the scripts in `assets/src/` |
| [`CONTRIBUTING.md`](../CONTRIBUTING.md) · [`CHANGELOG.md`](../CHANGELOG.md) · [`TODO.md`](../TODO.md) · [`LICENSE`](../LICENSE) | Development guide · release notes · planned features · MIT license |
