# Reference

[← Back to the README](../README.md)

Jump to: [Commands](#commands) · [Shared flags](#flags-every-command-shares) · [Agents](#agents) ·
[Configuration](#configuration) · [Files](#files-each-agent-leaves) · [plan.md](#planmd-format) ·
[Plan page](#the-plan-page) · [Helpers](#helpers) · [Layout](#repository-layout) ·
[Merging](#merging-and-working-alongside-other-tasks) · [Shared test rule](#the-shared-test-rule) ·
[Shared writing rule](#the-shared-writing-rule) · [Questions to the user](#questions-to-the-user)

## Commands

Walkthroughs: [Running a task](running-a-task.md), [Reviewing a diff](reviewing-a-diff.md),
[Research and maps](research-and-maps.md), [Learning from mistakes](learning-from-mistakes.md).

### Flags every command shares

| Flag | Used by | What it does |
|---|---|---|
| `--yes` | `init-pipeline`, `run`, `plan`, `review`, `research`, `map` | Only when you type it. The command takes its own proposals and recommended answers without asking, and says what it chose. It never answers these: a HIGH tier, the requirements drawn from a ticket, unlocking a check file, the busy-tree question, a note's spec-change question in `run`, the run's end gate (it never picks the merge), or a write by `codify-lesson` or `retro`. In `run`, a HIGH task's plan approval always asks. |
| `--models` | `run`, `spec-and-eval`, `plan`, `build`, `review-loop`, `blind-test`, `pr-draft`, `review` | Asks again which model each agent group runs on, instead of using the task's recorded choice. In `run`, it asks only in the first stage that starts them. Why each model: [Models](how-it-works.md#models). |

### /quorum:init-pipeline

Bootstraps a repo, once: the Verification Commands in `CLAUDE.md` (or in `AGENTS.md` if you choose, with `CLAUDE.md`
importing it), `REVIEW.md`, `.claude/hooks/verify-completion.sh`, and a gitignored `.tasks/`. When the test tool can
select tests by what changed since a commit (nx, or a test script that is one `vitest` or `jest` call), it also offers
a changed-only test command, which builds and fixes run in place of the whole suite.

At the end it offers what the repo is missing, and writes each only on your yes:

- **A CI workflow**, `.github/workflows/quorum-checks.yml`, that runs the same check script on every pull request. It's
  offered only when the repo is on GitHub and has no CI of its own.
- **Deny rules** in `.claude/settings.json` for commands that lose work for good, such as a force push,
  `git reset --hard` and `gh repo delete` (`quorum-setup deny --list` prints them all). Claude then can't run them in
  this repo; you still can, in your own terminal. What they miss: [Known limits](guardrails.md#known-limits).
- **A saved way to run the app.** It points you to Claude Code's own `/run-skill-generator`, for an app that needs more
  than its dev command. The blind test follows what that saves.

    /quorum:init-pipeline [--yes]

| Flag | What it does |
|---|---|
| `--yes` | Accepts the detected commands, skips empty ones, and writes without asking. A new section goes in `CLAUDE.md`. It names the missing extras and writes none of them. |

### /quorum:run

Takes a task through every stage, or continues the active one or the task you name by its slug.

    /quorum:run [<request> | --map <map> | --from-ticket <ref>] [flags]
    /quorum:run <slug> [flags]

| Flag | Values | What it does |
|---|---|---|
| `--until` | `spec` `plan` `build` `review` `blind` `pr` | Stops after that stage. Run again with no request, or `/quorum:run <slug>`, to continue. `build` stops after the simplify pass, before the early blind test. |
| `--step` | | Asks every question, instead of [answering the easy ones itself](running-a-task.md#what-it-decides-for-you). `"step": true` in `.claude/quorum.json` does it for the whole repo. |
| `--fast` | | LOW only: a short spec with no spec reviewers, no plan round, and one reviewer. Dropped for MEDIUM, HIGH, or `--from-ticket`. |
| `--bug` | | Reproduces the bug first. Done only at `Bug: VERIFIED`. |
| `--worktree` / `--no-worktree` | | Builds the task in its own git worktree, `.claude/worktrees/<slug>`, or doesn't. Default: on for a task from a map, off for others. |
| `--switch-anyway` | | Switches a [busy main working tree](running-a-task.md#busy-tree)'s branch all the same. Only you choose it. |
| `--research` / `--no-research` | | Turns the researcher on or off. Default: on for MEDIUM and HIGH, off for LOW. |
| `--deep-research` | `quick` `standard` `deep` | Lensed researchers in parallel, every claim checked against its source. Default `standard`. |
| `--map` | `<map>` | Starts the next ready task of a cleared map, and goes on with the one after it when that one ends or [waits for you](running-a-task.md#when-a-task-waits). |
| `--from-ticket` | `<ref>` | Starts from a ticket. Can't be combined with a request or `--map`. See [`quorum-ticket`](#quorum-ticket). |
| `--yes`, `--models` | | See [Flags every command shares](#flags-every-command-shares). |

Notes: it pushes and opens a PR only when you say yes to its description. It ends at the end gate: merge into the local default branch
([the local merge](#local-merge)), draft a PR, or stop. Where it stops to ask: [Running a task](running-a-task.md).

### /quorum:spec-and-eval

Stage 1: the tier, research, `rd.md`, `eval.md`, and the spec review.

    /quorum:spec-and-eval <request> [flags]
    /quorum:spec-and-eval <slug> [--yes] [--models]

The task is `SPECCING` while its spec is being written; `/quorum:plan` refuses it. The `<slug>` form resumes a
`SPECCING` task whose spec was cut off, from its saved answers in `request.md`, asking nothing already saved. At
any other status it says which command comes next.

| Flag | Values | What it does |
|---|---|---|
| `--bug`, `--research`, `--no-research`, `--deep-research` | | As in [`run`](#quorumrun). |
| `--from-research` | `<slug> [<n>]` | Starts from an earlier `/quorum:research` report and its candidate `<n>`, without researching again. |
| `--from-map` | `<map> <n>` | Starts task `<n>` of a cleared map's `tasks.md`, from the map's decisions. `--on <slug>`, which a run adds, builds it on a finished task that hasn't merged. |
| `--from-ticket` | `<ref>` | Starts from a ticket, saved as quoted data in `ticket.md`. |
| `--redesign` | `<slug>` | Restarts a `HALTED` task from one of its redesign options, at `SPECCING`. The old state is kept as `state.halted-<n>.md`. `proof-build.md`, `proof-final.md`, `simplify.md`, `plan.md`, `notes.md` and `spec-review/` move aside with the same `<n>`, such as `plan.halted-<n>.md`. |
| `--models` | | See [shared flags](#flags-every-command-shares). |

### /quorum:plan

Stage 2: `plan.md`, reviewed and approved. It shows [the overlap report](#overlap-report) and a forecast line from `quorum-forecast` (review rounds and build time, nothing when there are fewer than 3 earlier tasks of the tier) before the approval.

    /quorum:plan [<slug>] [--yes] [--models]

| Flag | What it does |
|---|---|
| `--yes` | Approves a plan with no `[IMPORTANT]` findings left and nothing in `## Checks changes`, without asking. Any notes are recorded as not read ([Dashboard](dashboard.md#notes-and-the-approval-summary-details)). |
| `--models` | See [shared flags](#flags-every-command-shares). |

### /quorum:build

Stage 3: the build, on `feat/<slug>` or `fix/<slug>`. It records `base_sha`, runs the builder, and shows
[the overlap report](#overlap-report) when the build ends.

    /quorum:build [<slug>] [--worktree] [--switch-anyway] [--models]

| Flag | What it does |
|---|---|
| `--worktree` | As in `run`. The `worktrees` setting does this for every task. |
| `--switch-anyway` | As in `run`. |
| `--models` | See [shared flags](#flags-every-command-shares). |

### /quorum:simplify-diff

Strips debug code and needless abstractions, and reruns the checks. It keeps what is on its keep-list and reuses
existing code before it keeps new code: [A simplify pass keeps the guards](guardrails.md#simplify-keep-list). No
flags. A finished pass records the branch tip it ran on in `state.md`'s `simplified` key
(`quorum-state --task <slug> set simplified <sha>`, which takes only a commit SHA). `/quorum:run` skips the pass
while `simplified` still matches the branch tip, so a run picked up after a clear doesn't simplify the same code
twice.

### /quorum:review-loop

Stages 4–5: the reviewers, the voter, and the builder, up to `max_rounds` rounds (default 3), then at most [one last fix](how-it-works.md#at-a-limit).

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

Stage 8: the PR description from the spec and the proof, saved to `.tasks/<slug>/pr.md`. It shows you the description
and pushes and opens the PR only when you say yes. Before the description is written, it re-proves a stale proof, [checks the base](#base-check) (it stops on a
conflict, and when both branches changed the same files it runs the check script on a temporary merge), and shows
[the overlap report](#overlap-report).

    /quorum:pr-draft [<slug>] [--models]

<a id="pr-description"></a>
**The PR description.** It uses your repo's PR template. With none, it uses Quorum's
([`templates/pr.md`](../skills/pr-draft/templates/pr.md)), about 250 words that show:

| Part | What it holds |
|---|---|
| Links | The ticket or doc it is based on, the PRs before and after it, and PRs it needs in other repos |
| The callout | A TL;DR, then the one thing you need from the reviewer |
| What changed and why | The problem, then at most five points. A Mermaid diagram when logic, data flow or structure changed, and before and after screenshots when a screen did |
| Risk and how to undo it | What breaks if it's wrong, and whether a revert is enough |
| How it was tested | Folded: what ran, what it showed, and what wasn't run |

Screenshots need a browser tool or the repo's own screenshot script, and a `gh` whose `gh pr create` has `--attach`.
Without them the PR goes on with no pictures, and Quorum says so. It opens nothing, and gives you the commands, with
`--yes`, when a commit must be dropped first, or when `gh` isn't signed in.

**Splitting a large task.** When a plan would pass about 1,000 changed lines and has parts that can merge alone, plan
approval asks whether to split it into linked PRs. A yes sets the plan aside:
`/quorum:spec-and-eval --redesign <slug>` cuts the spec to the first part, and each later part is a task of its own that
starts once the part before it has merged. Each PR's description links the others.

### /quorum:review

Reviews any diff, with no task: the current branch, a PR number or URL, or a git range.

    /quorum:review [<PR> | <range>] [flags]

| Flag | Values | What it does |
|---|---|---|
| `--tier` | `LOW` `MEDIUM` `HIGH` | Sets the tier, which picks the reviewers. Without it, the tier is proposed for you to confirm. |
| `--comment` | | Posts the kept `[IMPORTANT]` findings on the PR after you approve. Needs a PR target. |
| `--fix` | | The builder fixes the kept `[IMPORTANT]` findings, with the Stop hook checking its work. Needs `verify-completion.sh`, a clean working tree, and a branch other than the default. |
| `--yes`, `--models` | | See [shared flags](#flags-every-command-shares). With `--yes`, it takes its proposed tier. |

### /quorum:simplify

Simplifies the current branch's own commits against the default branch, with no task, and leaves its edits
uncommitted. A task's own pass is `/quorum:simplify-diff`. It needs the check script `/quorum:init-pipeline` writes.
[Its guardrail](guardrails.md#simplify-any-branch) says what else it needs first, what it never edits, when it puts
every file back, and how to keep or drop its edits. No flags.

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

Opens the dashboard's missing tabs (Quorum, Plan once the task has a plan, Review once its review starts, Agents and Files), or closes
every tab when all are up. No flags. See [Dashboard](dashboard.md#the-rail-and-the-panels).

## Agents

| Agent | Sees | Job | Modes |
|---|---|---|---|
| `researcher` | the request, the repo, official docs online; for a ticket task, the ticket's title and summary as quoted data | Repo precedent and two or three approaches with sources; recommends one | Deep research: one sub-question through one lens, every claim's evidence in its findings file (it can write only its research folders and the task's `research.md`). Map decision: only the facts it rests on, no recommendation |
| `source-verifier` | the claims a script couldn't settle, and the pinned versions | Reopens each cited page: supported, unsupported (dropped), wrong version, or unreachable | |
| `spec-reviewer` | `rd.md`, `eval.md`, research, a map's decisions, `ticket.md`, the code | Feasibility Critic (does the spec match the code?) or Spec Improver (clear, testable, covered?) | Decision mode: checks a map's decision against the code and the map |
| `planner` | `rd.md`, `eval.md`, research, a map's decisions, mockup, the code, plan-review findings | Writes `plan.md` (files, reuse, tests, docs, a11y, security; expand–contract for wide refactors) and revises it | |
| `builder` | spec, plan, checks, `CLAUDE.md`, surviving findings | Builds from `plan.md` and fixes code; one commit per round; notes deviations from the plan. Works from [a build checklist](#the-builders-build-checklist) and says what it did not verify. Its tests follow [the shared test rule](#the-shared-test-rule) | |
| `prover` | `eval.md`, `CLAUDE.md` | Runs the `eval.md` checks its prompt names, fail-before-fix rows in a temporary worktree; reports PASS/FAIL with output; for the PR draft, the merged-base check on a temporary merge | The build proof leaves out `Final proof only.` rows; the final proof runs all |
| `code-reviewer` | diff · plan · map; spec, `CLAUDE.md`, `REVIEW.md` | Logic & edge cases; architecture, security & drift; or test adequacy. Flags code that drifts from the plan. Reads a diff through [five detail lenses and a lean lens](#the-reviewers-lenses), and judges tests by [the shared test rule](#the-shared-test-rule) | Map mode: tasks that aren't real slices or wait on the wrong things |
| `pattern-auditor` | plan · map; `CLAUDE.md`, `REVIEW.md`, repo rules, the rest of the repo | Reinvented helpers, broken conventions and repo rules; every finding cites the precedent | Plan and map modes |
| `docs-auditor` | diff (only when the range changes a docs path) · plan; the repo's docs, `CLAUDE.md`, `REVIEW.md` | Docs the change made wrong or left missing; lists linked docs outside the repo | Plan mode |
| `a11y-auditor` | the plan or the diff | WCAG 2.2 A and AA, with a list of what needs a human | Plan and diff modes |
| `a11y-tester` | the running app | WCAG 2.2 A and AA with axe and a keyboard, with a list of what needs a human | |
| `verifier-voter` | candidate findings on the plan, the code, or a map's tasks; spec or map, `REVIEW.md` | Opens each cited `file:line`; keeps or drops it | |
| `security-reviewer` | plan · branch diff · map (with a HIGH task); spec, `CLAUDE.md`, `REVIEW.md` | Exploitable vulnerabilities only; every finding blocks | Plan and map modes |
| `blind-user` | the user goal and the app's entry point | Uses the running app; blocked from reading source | |
| `friction-triager` | blind report, spec, branch diff | Sorts friction into CAUSED, CAUSED-LOW, RELATED, DATA-GAP, or UNRELATED ([meaning](how-it-works.md#what-a-blind-test-blocks-on)); drafts follow-ups | |
| `pr-writer` | spec, state log, proof, diff, the repo's PR template | Drafts [the PR description](#pr-description), with its risk and how to undo it, and lists commits that must not ship | |

### Hand-backs and the report check <a id="report-check"></a>

Each stage ends an agent's prompt with a line `Report file: <path>`. The agent Writes its full report to that path
and hands back one line: its report's status line, then ` · ` (a space, a middle dot, a space), then the path, for
example `Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING · .tasks/<slug>/review/round-1/logic.md`. The status line is
the report's first line, except for the prover's proof and the blind user's report, whose status line is their
`Result:` line. With no `Report file:` line, an agent replies with its full report. The rules are in each file in
[`agents/`](../agents/), under `## Report file`.

The stage then checks the file with `quorum-report-check <kind> <file>`
([`bin/quorum-report-check`](../bin/quorum-report-check)). It exits 0 when the file is a well-formed report of
that kind, and 1 with one line on stderr naming the file and the first thing wrong when it isn't: a wrong first
line is quoted, a wrongly worded `Summary:` line names the part that doesn't match, and a count that doesn't match
says only lines starting `[IMPORTANT]`, `[NIT]` or `[PRE-EXISTING]` count. It exits 2, with a usage line naming
every kind, for a usage error, an empty kind (`no kind given`) or an unknown kind; an unknown kind names a near match
when there is one (`reveiw` suggests `review`), and kinds are lower case. With no arguments it exits 2 and prints
the kinds and what each kind's report needs on stderr. `quorum-report-check --help` prints the same on stdout, as in
the table below, names the three exits, and exits 0. A finding's ` — Pattern Category:` may use a plain hyphen in
place of the em dash. CRLF line endings and a leading UTF-8 byte-order mark (what PowerShell's `Out-File -Encoding
utf8` writes) read the same as a plain file. Before any kind's own checks, a file that is missing,
empty, or a bare hand-back (only the one line an agent hands back, saved in place of its report) fails every kind. A
file the report hook saved from the agent's reply, with a `<file>.from-reply` marker beside it, passes when its
content does.

| Kind | Agents | Passes when |
|---|---|---|
| `review` | `code-reviewer`, `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `security-reviewer`, `spec-reviewer`, `verifier-voter` | The first line is `Summary: <i> IMPORTANT, <n> NIT, <p> PRE-EXISTING` with counts equal to the tagged findings, or `Summary: 0 issues found.` with no tagged finding; and `quorum-findings check` passes. A line that counts fewer of a tag than the file holds is only a miscount: the check rewrites it with the true counts and says so on stderr. One that counts more of a tag fails, since a finding may have lost its tag |
| `review-live` | `a11y-tester` (the blind test) | As `review`, without `quorum-findings check`: live findings cite a URL and a selector, not `file:line` |
| `proof` | `prover` | A first `Proof: <slug> at <sha>` line, a `Result:` line, a table row, and a `Working tree unchanged:` line |
| `merged-base` | `prover` (the merged-base check) | The first line is `Merged-base check: PASS`, `FAIL` or `NOT CHECKED (<reason>)`, and it is the only such line |
| `blind` | `blind-user` | `Goal:` first, then `Result: REACHED` or `Result: NOT REACHED`, and the `Blockers:`, `Friction:` and `Steps:` lines |
| `triage` | `friction-triager` | `Triage:` first, and the `CAUSED:`, `RELATED:`, `DATA-GAP:`, `UNRELATED:` and `Follow-up drafts:` lines |
| `verify` | `source-verifier` | `Checked: <n> claims` first, and the `\| Claim \| Verdict \|` table header |
| `pr` | `pr-writer` | `Title:` first, a `Drop before merging:` line, and a `---` line with text after it. The text holds no attribution line and no link to a Claude chat, session or project |
| `research` | `researcher` (report mode) | `Research: recommends` first, and the `Question:`, `Options:`, `Recommendation:` and `Sources` lines |
| `facts` | `researcher` (facts mode) | `Facts:` first, and the `Question:` and `What the code does today:` lines |
| `plan` | `planner` | `Plan: <n> steps` first, with `<n>` equal to the steps under `## Steps` |
| `build` | `builder` | `Built:` first, with its `Not verified:` part |

When a report fails, the stage tries once more. It starts an agent that changes nothing but its report anew, with
the same prompt, after removing the file. It asks the builder, whose commits are already made, to Write its report
only. A revising planner's `plan.md` is put back from `plan-prev.md` before the planner is started once more. A
second failure stops the step, naming the report and the helper's line, instead of going on without it. The one
exception is the early blind run, which marks itself blocked (`early_blind blocked`) and goes on, since it never
halts the task. Outside a user gate, a stage shows the hand-back's status line and path, not the file, and takes
what it decides on from the file with helpers and greps.

### The builder's build checklist

The `builder` follows four rules in every build and every fix round. This passage summarises them: the rules
themselves are in [`agents/builder.md`](../agents/builder.md) ("Build checklist" and "Your final reply"), and where
the build shows the Not verified item is in [`skills/build/steps.md`](../skills/build/steps.md). If this passage and
those files differ, the files govern.

- **Reach.** Before it changes a function, a command, a flag, a file or output format, or the wording of a rule, it
  finds the callers (by searching the repo for the name) and the sibling forms: other places that do the same thing
  in another form, such as a copy of the logic in another script or the same sentence in another file. It changes
  each one that needs it, or leaves it on purpose.
- **Reuse.** Before it writes new code the plan does not name, it uses what exists, in this order: what the repo
  has, then the language's standard library, then a dependency the repo already has installed. It never adds a
  dependency to avoid writing code.
- **Risky logic.** Risky logic is one of the five kinds [the shared test rule](#the-shared-test-rule) names. Each
  new piece leaves at least one test that fails when the logic is wrong, even when no `eval.md` row and no plan row
  names a test. The builder shows the test can fail: it saw it fail before
  the code existed, or it breaks the logic once, quotes the failure, and puts the line back.
- **Moved code keeps its guards.** When it moves, extracts, inlines or rewrites code, every check that ran before
  still runs after: input validation, error handling, permission and security checks, empty and missing-value
  guards, locks, and cleanup.

The builder's report has a **Not verified** item: what it did not check. It names each of these that applies:

- `eval.md` rows it did not run, and why;
- platforms, shells or modes the change runs on that it did not run;
- risky logic left with no test;
- callers and sibling forms it found and did not open.

When there is nothing to name, the item reads `Not verified: nothing`. The builder's full report is saved in
`.tasks/<slug>/build-report.md` (each sliced step's over the last), and its status line, the report's first line,
holds the item: `Built: <n> commits, last <short sha>; Not verified: <the item>`. You see it in the chat as **Not
checked**, in the words of [what a build says](#what-a-build-says). A report with no `Not verified:` part fails
[`quorum-report-check build`](#report-check), so the builder is asked once more to Write its report.

### What a build says <a id="what-a-build-says"></a>

`quorum-say` prints each message from the task's files, and Claude shows it as it is: one line when there is nothing to
read, a card when there is.

| When | With nothing to read | With something to read |
|---|---|---|
| A step is built (a plan built a step at a time) | `✓ **Step 1 of 4: Add the export command** · 3 files · checks pass · 4m`, with `· **not checked:** <what>` when the builder named something | `**Step 2 of 4 went off the plan: <title>**`, with **Changed** and **Not checked** rows |
| The whole build is finished | `✓ **Build → Review** · 4 of 4 steps, 5 files · 24 of 24 checks pass` | `**Built: 4 of 4 steps**`, or `**Built, but 1 of 24 checks fails**`, with only the rows that apply: **Failing**, **Changed from the plan**, **Not checked**, **Couldn't run** |

- **`checks pass`** on a step is said only when the fast checks passed on exactly this code. Otherwise it reads `checks not
  confirmed`.
- **The build's checks** are the rows of `eval.md`, from the prover's `proof-build.md`. With no proof it reads `checks not
  proven yet`. A row left for the final proof is counted apart.
- **Changed from the plan** is each line under `plan.md`'s `## Deviations`. The builder starts it with `Step <n>:`.
- **`.tasks/<slug>/not-checked.tsv`** keeps what each step didn't check, a row per step (`K<TAB>what`), since the next
  step's report replaces the one before.
- What can't be read is left out, never guessed.

### What a task says <a id="what-a-task-says"></a>

The same script prints the messages before and after the build. Each comes from the task's files, and one whose file isn't
there isn't printed.

| When | It says | From |
|---|---|---|
| A run starts or goes on | `▸ **Quorum is running csv-export** · it stops for you at: the plan, your review` | the status, the risk and the run's settings |
| The requirements are written | `**4 requirements, 10 checks**`, with each one's checks; one with none is named | `rd.md`, `eval.md` |
| The plan is ready | `✓ **Plan reviewed** · 2 rounds, 5 problems found and fixed`, then `**Your move: approve the plan**` with **Idea**, **Decide**, **Unlocks**, **Likely** and the steps | `plan.md`, `plan-review/` |
| You approve it, or ask for changes | `✓ **You approved the plan** · 1 check file unlocked · building next`, `↻ **The plan is being changed** · 3 requests from you` | `state.md`, your answer |
| A review round has voted | `**Review round 1 found 2 problems**`, each with its place, and how many were dropped; or `✓ **Review round 2 found nothing important**` | `review/round-<n>/` |
| The fixes are in | `✓ **Both fixed** · checks pass again · round 2 reads only the new lines` | the same, and the checks' stamp |
| It decided things without asking | `**Decided without asking you: 3**`, each with its answer and why | `choices.tsv` |
| It went on past a limit | `**Carrying on: one last fix, checked once**`, with **Fixing** and **Saved for your review** | `state.md`'s `## Default taken` |
| A first-time user tried it | `✓ **It works for someone new**`, or a card with **Tried to**, **Stuck on**, **To fix** and **Small** | `blind/` |
| Everything is proven | `✓ **All 4 requirements met** · 24 of 24 checks, at 3d2c1b0`, or a card naming each gap | `proof-final.md` |
| It's your review | `**Your move: look before it ships**`, with **Look at**, **Decided without you**, **Nobody asked for**, **Not checked by the builder**, **Undo** and **For later** | the proof, `rd.md`, `choices.tsv`, `not-checked.tsv`, `blind/` |
| It's merged | `**Merged into main**`, with the commit and whether the branch can go. When the checks fail there, the stop card has the undo | git |
| The pull request is open | `✓ **Pull request 42 is open** · into main` | GitHub |

Claude picks the **Look at** places, three at most. Everything else is the script's.

These come when no task is running. The dashboard draws the last line or two of each as buttons above your prompt; a
press puts the command there and you press Enter.

| When | It says | From |
|---|---|---|
| A map's question is settled | `**Decided: the team's owner is billed**`, with **Question**, **Opens up** and **Next question** | `map.md`, `tickets/` |
| A map's tasks are approved | `**18 tasks, ready to start**`, how many can run side by side, and **Start the first**: the one most others wait on | `tasks.md` |
| A map's task merged | On its merge card, **Can start now** for each task that waited on it, and **Start the next task** | `tasks.md`, git |
| A research round is back | `✓ **3 of 3 questions answered** · checking the claims next` | `research/` |
| The research is finished | `**Use Northmail**`, how many claims held up when read again, then **Confirm**, **Not known** and **Start its first task** | `research.md`, `research/verify.md` |
| A review with no task has voted | `**Pull request 51 has 2 problems**`, each with its place, then **Fix them** and, on a pull request, **Post as comments**; or `✓ **Pull request 51 has no important problems**` | `run-<n>/` |
| Something waits for you, in any task | `**2 tasks wait for you**`, each with its question, since when, and the command | every task's `state.md` |
| A folder is set up | `**Quorum is ready for this folder**`, or `**Quorum is not fully set up here**` with each thing **Missing** | `CLAUDE.md`, `REVIEW.md`, `.claude/hooks/` |

A first build's report is saved as `.tasks/<slug>/build-report.md`, a fix round's (in `/quorum:review-loop`) as
`.tasks/<slug>/review/builder.md`, each over the last, and a `/quorum:review --fix` builder's as
`.tasks/<id>/fix-report.md`. The review loop does not show a round's item, so read it there.

### The reviewers' lenses

The `code-reviewer` reads a diff through five detail lenses and a lean lens. This passage summarises them: the
lenses themselves are in [`agents/code-reviewer.md`](../agents/code-reviewer.md) ("Personas"). If this passage and
that file differ, the file governs.

Each `code-reviewer` is started with one of three personas: the Logic & Edge-Case Hunter, the Architecture,
Security & Drift Hunter, or the Test Adequacy Hunter. The Persona column says which one carries each lens.

| Lens | Persona | Runs on | Looks for |
|---|---|---|---|
| **Sibling call forms** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | When the diff changes what a function, command, flag or format does or takes: another form of the same thing (another caller, a copy of the logic, another flag or mode) that the change did not update and that now behaves wrongly |
| **Fix-introduced defects** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | When the range is a fix: a new defect the fix brings, such as a guard that now rejects valid input, a path that is no longer reached, or the old bug moved to another line |
| **Two readers of one input** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | Two pieces of code that read or parse the same input (a file, a field, a flag, an environment variable, a state key) and would disagree about it after the change |
| **Fail-open paths and silent failures** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | A failed command, an empty result or an exception treated as success or as "nothing to do": a swallowed error, an empty catch, a fallback that hides a failure |
| **A check weakened inline** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | A change that makes a check pass by loosening it, in the code or in its tests: a relaxed assertion, an added skip, a new lint-ignore comment, a widened tolerance or timeout, an error caught so a test passes |
| **Lean** | Architecture, Security & Drift Hunter | MEDIUM and HIGH reviews, in a task or a standalone `/quorum:review`; not LOW or the fast path | Over-built code on lines the diff changed: code that does more than the requirement needs, such as an option or parameter nothing uses, an abstraction with one user, handling for a case that cannot happen, or a setting nobody sets |

The Test Adequacy Hunter carries none of these six lenses. The paths the range changes decide when it runs: a test path
(one with `test`, `spec`, `__tests__`, `e2e` or `cypress` in it) starts it on LOW, MEDIUM and HIGH, even when it is also
a docs path (a root `.md` file, or anything under the root's `changelog.d/`, `guides/` or `docs/`), and on MEDIUM and
HIGH so does any other path that is not a docs path; it never runs on the fast path. It and the Logic & Edge-Case Hunter
both report new risky logic with no test (one of the five kinds [the shared test rule](#the-shared-test-rule) names)
as an `[IMPORTANT]` finding.

The range is the diff range of one review round (the whole branch in round 1, then only the lines added since) or, in a
standalone `/quorum:review`, the branch, the pull request or the range it was given. The rule is applied to each round's
range, so a later round whose range changes only docs paths, none of them a test path, does not start the Test Adequacy
Hunter, and on MEDIUM and HIGH one whose range changes code does. On LOW and MEDIUM it and the Logic & Edge-Case Hunter
are [the first to read a later round](how-it-works.md#later-rounds). A `.md` file in a subfolder outside `changelog.d/`,
`guides/` and `docs/`, such as `skills/review/SKILL.md`, is not a docs path. A test path is one that contains one of its
five words anywhere, inside a longer word too: `app/contest.py` is a test path, and so is `guides/testing.md`.

A finding's tag says whether it blocks: in a task, an `[IMPORTANT]` finding blocks the task and goes to the builder to
fix (a standalone `/quorum:review` only reports it, unless it was given `--fix`); a `[NIT]` never blocks. A finding of
risky logic with no test sits at the line of the new logic, not at a test file's line, and its Pattern Category, the
name a finding gives to its kind of problem, is `Risky logic without a test`. When both personas report the same logic,
the `verifier-voter` merges the two into one finding, so the builder gets one.

The rule for when it runs is the same in a task's review loop and in a standalone `/quorum:review`, which has no fast
path: the reviewer table in [`skills/review/SKILL.md`](../skills/review/SKILL.md) has the same row. Where the Test
Adequacy Hunter does not run (the fast path, and a LOW review that changes no test path), the Logic & Edge-Case Hunter,
which runs on every review, still reports untested risky logic. Prose is not risky logic: neither persona reports
Markdown instructions, such as a `steps.md` or an agent file, as logic with no test, whether or not the repo has tests
that read them. Such a file is not a docs path, though, so on a MEDIUM or HIGH review a change to one still starts the
Test Adequacy Hunter.

The tiers in "Runs on" (LOW, MEDIUM and HIGH) are explained under [Risk tiers](how-it-works.md#risk-tiers), and the fast
path under [Two workflows, start to finish](how-it-works.md#two-workflows-start-to-finish). The rule for when the Test
Adequacy Hunter runs is its row of the reviewer table in
[`skills/review-loop/steps.md`](../skills/review-loop/steps.md); if this passage and that row differ, the row governs.

A lean finding is always a `[NIT]`, never `[IMPORTANT]`: it never blocks, the builder is not asked to fix it, and it
counts toward the nit cap (`nit_cap`, 2 by default, in the Configuration table below), so it is listed only when it is
among the most confident nits kept. With more than `nit_cap` nits in one review round, a lean finding can be left out of
the review.

A finding on a lint-ignore line the change added or changed is kept for the vote: the `verifier-voter`'s check of
the findings that remain, each against the code, with a vote of KEEP or DROP. `quorum-findings scope`, the step
before the vote that drops findings on lines the change does not change, drops one on a lint-ignore line the
change did not touch.

A finding's `Mechanism:` line states the concrete failure: the input or state, and what goes wrong. A finding of risky
logic with no test has no failing input: its `Mechanism:` says where a test was looked for, and one change to the logic
that every test would still pass. The Logic & Edge-Case Hunter says in each finding's Mechanism how it confirmed it: by
a read-only command, or by tracing the input through the code by reading.

The lenses apply to a review of a diff, not to plan mode or map mode.

## Merging and working alongside other tasks

### The overlap report <a id="overlap-report"></a>

The overlap report lists the files a task shares with the other unmerged tasks, and whether merging them would
conflict, before a merge shows it.

When Quorum shows it, and what it compares. Each of the three stages shows it as one card (`quorum-overlap plan
--card`, `quorum-overlap branch --card`, `quorum-overlap --task <slug> branch --card`):

- **At plan approval** (`/quorum:plan`, before it shows you the plan): the files the plan's steps name, as
  `quorum-files record` wrote them to `files.tsv`, with each other unmerged task's changed files.
- **When the build ends** (`/quorum:build`, before the prover runs): the files this task's branch changes, with each
  other unmerged task's changed files.
- **At the PR draft** (`/quorum:pr-draft`, before the description is written): the same as at the end of the build,
  for the task the PR draft works on.
- **The base check at the PR draft** (`/quorum:pr-draft`, before the overlap report and the writer): the task's
  branch with the default branch. See [the base check at the PR draft](#base-check), below.

The commands:

- `quorum-overlap plan` and `quorum-overlap branch` print it, for the active task, or for another with
  `--task <slug>`. With `--card`, which may stand before or after `plan` or `branch` but not before `conflict` or
  `base`, stdout is one Markdown card in place of the `overlap:` lines. The helper is on the Bash PATH of the Claude Code session while the plugin is enabled, not on the
  PATH of your own terminal: to run it by hand, ask Claude to run it.
- `quorum-overlap --task <slug> base <ref>` compares the task's branch with `<ref>`, the commit the default branch is
  at. The PR draft runs it for the base check.
- `quorum-overlap --help` (or `-h`) prints the usage, what each mode prints and the exit codes: the header of
  `bin/quorum-overlap`.

Which files a branch changes:

- Those `git diff --no-renames` lists from the branch's merge-base with the default branch to its tip. A renamed file
  is listed under both names.

What another unmerged task is:

- A folder under the main working tree's `.tasks/` with a `state.md`, other than this task, that has a branch: when
  the task has a worktree, the branch checked out there (none on a detached `HEAD`); else `feat/<slug>`, else
  `fix/<slug>`. A branch that is no task's is never compared.
- A task with a shared file is left out when `quorum-branch is-merged` says it has merged.

What is never compared:

- Every path under `.tasks/`, always.
- `CHANGELOG.md`, `.claude-plugin/plugin.json` and every path under `changelog.d/`, only in a repo whose default
  branch has `changelog.d/`: one that keeps release notes as fragments, as Quorum's own does (its release keeps the
  folder). With no readable default branch, `plan` and `branch` warn and `base` and `conflict` can't check (exit 2).

The states each shared file gets:

- `shared`: in `plan` mode (plan approval), where no merge is tried.
- `conflict`: the merge of the two branches conflicts in the file, or only one of the two branches still has it (the
  other removed or renamed it). This holds also when the merge itself is clean.
- `clean`: neither of those.
- `unchecked`: on a git older than 2.38, which cannot try the merge, so it is not tried.

In `plan` and `branch`, a conflict is looked for in shared files only: a path the merge conflicts in that is not a
shared file is not listed.

What it prints:

- One line per other unmerged task with a shared file, then one line that names the file, for example:

  ```text
  overlap: other (feat/other) changes files this plan names: 2 shared
  overlap: other (feat/other) changes files this branch changes: 2 shared, 1 in conflict
  overlap: the files are listed in .tasks/<slug>/overlap.tsv
  ```

- With `--card`, one card per call, drawn from the `overlap.tsv` that call wrote (at most 10 files per task, the
  ones in conflict first; no merge order), for example:

  ```text
  **other changes 2 of the same files**

  1 would conflict. Its branch is `feat/other`.

  - `g.txt`: would conflict
  - `f.txt`: fine

  Only committed work on other tasks' branches is compared.
  ```

  Past 10 files a last row counts the rest and names `overlap.tsv`. At plan approval it says `Conflicts are checked when
  the build ends.` With no shared file it is one line: `✓ **No other task changes these files** · only committed work on
  other tasks' branches is compared`.

- On a git older than 2.38 the branch line ends `2 shared, conflict check skipped (git <version> is older than
  2.38)`, and the card says `Conflicts weren't checked, because git is older than 2.38.`

Where the full list is:

- `.tasks/<slug>/overlap.tsv`: a header line `# quorum-overlap 1 mode=<plan|branch> recorded=<unix seconds>`, then
  one tab-separated row per shared file, `SLUG BRANCH PATH STATE` (the other task, its branch, the file, the state),
  sorted by slug and then by path. With no shared file it holds the header alone.

What it changes:

- In `plan` and `branch`, nothing about the stage: the report warns, and never blocks, asks anything or changes a
  task's status. When it cannot run (for example with no `files.tsv`, or no branch yet), or cannot compare one
  other task, it says why in one line on stderr, which the stage does not show. So a stage that says nothing about
  overlap could not run the report: with no shared file, `--card` prints its one line.
- The conflict check tries the merge inside git's object store, so git keeps some unreachable objects there, which
  `git gc` prunes. No branch, index or working tree changes, and the only file written in the working tree or the
  task's folder is `overlap.tsv` (through a temporary file moved into place).

What it does not catch:

- Two tasks that are both planned and not yet built: the plan report compares a plan with branches, never with
  another plan, so they are not compared.
- A fast-path task has no plan, so it has no report at plan approval.
- A squash-merged task reads as merged through `gh`, from the PR recorded in its state, or once it is stored
  [`MERGED`](#merged-status). Without either, it is still compared.

### The base check at the PR draft <a id="base-check"></a>

Before the description is written, `/quorum:pr-draft` checks the task's branch against the default branch, which
may have moved since the task started. Quorum never merges the default branch into the task's branch or rebases
it: you do. It uses the default branch fetched from `origin` when the repo has that remote. When there is no
`origin`, or the fetch fails, it uses the local default branch. It says which. How it fetches is
[after the outcomes, below](#base-check-fetch).

When the proof is of an older commit (the re-proof):

- When the final proof has no failed check but was made on another commit than the one you are on, the prover runs
  the final proof again: this is the re-proof. It judges the task's changes since its merge-base with the default
  branch. The PR draft goes on only when the new proof holds.
- When the proof does not hold for any other reason, or still does not hold after the re-proof, the PR draft
  stops and says the task's proof no longer holds.

What the PR draft does, by what it finds:

- **A conflict:** merging the task's branch and the default branch conflicts, even in a file the task did not change.
  In a repo whose default branch has `changelog.d/`, a conflict only in `CHANGELOG.md`, `.claude-plugin/plugin.json`
  or a path under `changelog.d/` does not count; a conflict in `.tasks/` never counts. It stops before the description
  is written and lists the conflicting files. You merge the default branch into the task's branch, or rebase onto it,
  then run `/quorum:pr-draft` again.
- **The default branch has not moved:** it goes on.
- **The default branch moved, but changed none of the task's files:** it goes on, and the PR description says the
  default branch moved.
- **The default branch moved and changed files the task changed too, with no conflict:** it runs the check script
  again, on a temporary merge (the merged-base check, below).
- **Git is older than 2.38**, so the merge cannot be tried: it goes on, and the PR description says the conflict
  check was skipped.
- **The check could not run** (for example, the task has no branch): it goes on, and the PR description says the
  default branch could not be checked.

The merged-base check is the check script run on a temporary merge. First the PR draft tells you that it runs code
that came from the default branch. The prover makes a temporary worktree of the task's branch and merges the default
branch into it, with no commit. There it runs the setup that worktree's `CLAUDE.md` names, if any, then
`.claude/hooks/verify-completion.sh`, and no `eval.md` row. It removes the worktree afterwards, so the merge never
reaches your branch. What the PR draft does with its answer:

- **Pass:** it goes on, and the PR description says the merged result was checked.
- **Fail:** it stops before the description is written and shows the failing output.
- **Not checked**, for example when the merge cannot be made or `CLAUDE.md` is not committed: it goes on, and the
  PR description says the merged result was not checked, and why.
- **No single answer from the prover:** its report, `.tasks/<slug>/proof-merge.md`, fails
  [`quorum-report-check merged-base`](#report-check). The PR draft runs the prover once more; if the report fails
  again, it stops before the description is written.

The re-proof and the merged-base check are not the same. The re-proof runs the full final proof, `eval.md` rows
included, on your branch, when the proof is of an older commit. The merged-base check runs only the setup and
`verify-completion.sh`, on a temporary merge, when the default branch changed files the task changed too and there
is no conflict. On a git older than 2.38 it is skipped.

<a id="base-check-fetch"></a>How it fetches the default branch: the fetch turns off git's credential prompts, and it
keeps the ssh command git would run, in git's own order: an exported `GIT_SSH_COMMAND`, else `core.sshCommand`, else
`ssh`, with ssh's batch mode added so ssh can't ask for a passphrase either. When neither of those two is set and
only `GIT_SSH` is, Quorum adds nothing to that program, so it can still prompt: use an ssh agent, or
`GIT_SSH_COMMAND` in its place, to avoid it.

The task's status: Quorum never changes it at these checks. When it stops on a proof that does not hold, or on a
failed merged-base check, it gives you two commands to run yourself: `quorum-state --task <slug> set status
IN_REVIEW`, then `/quorum:review-loop`.

The blind test: it is not run again after you merge the default branch in. When the default branch moved, the PR
description says the blind test ran before the merge you make.

For reference, the helpers behind these checks:

- `quorum-state --task <slug> proof-check`: exit 0 the proof holds; 4 it is of an older commit, with no failed
  check; any other non-zero, it does not hold. When the task's merge-base cannot be computed, the re-proof uses its
  `base_sha` instead.
- `quorum-overlap --task <slug> base <ref>`, where `<ref>` is the commit the default branch is at, prints
  `branch: <the task's branch>`, then `base: not moved` and nothing more, or `base: moved`, a `shared: <path>` line
  per file both changed since their merge-base (byte order) and a `conflict: <path>` line per path their merge
  conflicts in, shared or not. Left-out paths are never printed; a path with a tab or newline is not printed either
  (one stderr line), though a conflicting one still counts. Exit 0 no conflict; 1 a conflict; 2 a usage error, an
  invalid slug or ref, no branch, no merge-base, no readable default branch or a git failure, never "clean"; 3 git
  older than 2.38, so no merge was tried after the `shared:` lines (stderr names the version). It writes no file,
  reads no `files.tsv` and never fetches.
  On exit 1 a last stderr line counts the conflicting paths (`<k> path(s) conflict between <branch> and <ref>`).
- The merged-base check's worktree is `.tasks/.worktrees/merge-<slug>`, and its answer (`Merged-base check: PASS`,
  `FAIL` or `NOT CHECKED (<reason>)`) is in `.tasks/<slug>/proof-merge.md`.

This section and the overlap report above summarise the header of [`bin/quorum-overlap`](../bin/quorum-overlap).
If they differ, the header governs. What the PR draft does with each answer is set by
[`skills/pr-draft/steps.md`](../skills/pr-draft/steps.md): if they differ, that file governs.

### The MERGED status <a id="merged-status"></a>

`MERGED` marks a task whose work is merged into the default branch. Quorum then treats the task as done.
`quorum-state --task <slug> set status MERGED` checks, in this order, and refuses with one stderr line naming the
first that fails, changing nothing:

- (a) the status is `READY` or `AWAITING-HUMAN`;
- (b) `merge_check` is not `failed`;
- (c) `quorum-branch default --strict` exits 0: a default branch is known (`origin/HEAD`, `main` or `master`), so
  the current-branch fallback can never make an unmerged branch look merged;
- (d) `quorum-branch is-merged <slug>` exits 0, and, when the task has a branch, the commit at its tip is what
  merged: it is in the default branch (`git merge-base --is-ancestor`), or it is the head commit of the task's
  `pr`, which GitHub reports merged into the default branch (`gh`: state, `baseRefName`, `headRefOid`). A squash
  merge counts only through such a PR. So commits added after a PR merged, or a PR merged into another branch, hold
  the task back: the refusal says the branch "has commits that aren't merged or is behind what merged". A task with
  no branch is left to (e), which refuses it;
- (e) `proof-check --tip` holds: the proof is of the branch tip (its reason is printed as it is).

Setting `MERGED` on a task already `MERGED` checks nothing and changes nothing. No PR is needed. `init` refuses
`MERGED`: a new task can't start merged. Moving a task out of `MERGED` is unchecked, as from any status.

`merge_check: failed` is set as soon as `/quorum:run`'s [local merge](#local-merge) is made, and cleared only when
the check on the default branch after it passes. So it means that check failed or never reported: a run cut off
during the check leaves it set. It takes no other value, and `quorum-state --task <slug> clear merge_check` sets it
to null.

`base_task` is the slug of the unmerged task this one is built on. `quorum-branch start` makes the branch from that task's
branch while it is unmerged, and `quorum-branch merge` exits 14 until it has merged.

`end_choice` takes only `pr`; any other value is refused. `/quorum:run` saves it when it offers a `/clear` before the
PR draft. The next end gate clears it and goes to `pr-draft` without asking. `quorum-state --task <slug> clear
end_choice` sets it to null.

`waiting_on` is the question a task waits for you to answer, as `<kind>: <question>`, and `waiting_since` when it was
asked. `quorum-state wait <kind> "<question>"` saves both, and `quorum-state resume` clears them once you've answered. So
does any change of status, since a task that moves on isn't waiting. `quorum-state waiting` lists every task that waits for
you, the oldest first, with its question. Finished tasks you haven't reviewed, halted tasks and escalated ones are in that
list too, whether or not they saved a question. `quorum-say waiting` shows it in the chat.

<a id="choices-tsv"></a>**`.tasks/<slug>/choices.tsv`** holds the choices a run took without asking you, a row each:
`<date><TAB><question><TAB><answer><TAB><why>`. `quorum-state took` writes one, and the same question again replaces its row.
`quorum-state choices` prints them, `quorum-say choices` shows them in the chat, and the PR description lists them. Which
questions these are: [What it decides for you](running-a-task.md#what-it-decides-for-you).

`quorum-state --task <slug> proof-check --tip` runs `proof-check`'s checks against the tip of the task's branch
(`quorum-branch branch-of`) instead of HEAD, so it works from any branch, the default one included: would the proof
let the task be set `MERGED`? Exit 0 it would, with nothing printed; 4 it is stale: no failed check, but of another
commit than the tip (one stderr line names both); 1 for anything else, with why on stderr. A task with no branch
exits 1. It writes nothing.

`quorum-branch default --strict` prints the default branch with no current-branch fallback: when none of
`origin/HEAD`, `main` and `master` exists, it prints nothing on stdout, one line on stderr, and exits 3.

<a id="merged-sweep"></a>**`quorum-state sweep`** marks `MERGED` every task of the main working tree whose work
merged. It checks each `.tasks/<slug>` whose status is `READY` or `AWAITING-HUMAN`, in the main tree and, through
its `.tasks/<slug>` link, a task built in its own worktree; review folders and every other status are skipped. Each
task goes through `set status MERGED`'s rules above, so the sweep adds none: a task that fails one is left as it is,
silently. It takes no arguments, `--task` or `--root`, and needs no active task. It prints the marked slugs on one
stdout line, in slug order, each written as it is marked, so a sweep cut off partway has printed what it marked.
Exit 0 (nothing printed when nothing was marked); 1 for a status it can't read (after the others; a `READY` or
`AWAITING-HUMAN` folder whose name isn't a valid slug counts as one, and any other such folder is skipped) or
another `default --strict` failure; 3 when no default branch is known (the current-branch fallback), with nothing
marked. With no task to check it doesn't ask `default --strict`. `/quorum:run` and `/quorum:spec-and-eval` run it
at their step 1.

<a id="state-index"></a>**`quorum-state index`** reads every task of the main working tree in one pass and prints
a line `SLUG<TAB>KIND<TAB>MAP<TAB>MAP_TASK<TAB>STATUS` for each `.tasks/<slug>/state.md`, a task built in its own
worktree included (reached through its link), in slug order (the C order, whatever the locale), with `-` for a key
that is unset or null. A folder whose name isn't a slug, or with no readable `state.md`, is left out. It takes no
arguments, `--task` or `--root`, needs no active task, and exits 0, with nothing printed when there is no task.
`quorum-map tasks` and `next-task` read it once per call, instead of a `quorum-state` call per key and task folder.

`quorum-branch is-merged`, and so `quorum-branch merged`, `quorum-map` and the [overlap report](#overlap-report)
(`quorum-overlap`), take a task stored `MERGED` as merged without asking `gh` or git. For any other task,
`is-merged` decides as before: GitHub says its `pr` merged, or else its branch has commits and all of them are on
the default branch.

`quorum-branch` answers for the repo of the current directory (or `CLAUDE_PROJECT_DIR`; see [the project
folder](#project-folder)) and reads each task from its main working tree, not from `quorum-state`'s `--root`: with a
`--root` that isn't that tree, `quorum-branch` finds no task and (d) refuses.

#### The local merge at the run's end gate <a id="local-merge"></a>

`quorum-branch merge <slug> [--message-file F] [--switch-anyway]` merges a finished task's branch into the local
default branch. `/quorum:run` calls it at its end gate when you choose the merge.

Its arguments are checked first. A missing or invalid slug, a task with no `state.md`, a task with no branch
(`quorum-branch branch-of` finds none), an unknown word, `--message-file` with no value, or an `F` that isn't a
readable, non-empty regular file exits 1 with one stderr line, before any other check, and changes nothing. A
relative `F` is resolved against the folder the helper was called from, before any check, and git is given that
absolute path. With `--message-file`, git takes the merge commit's message from `F` as written (`git merge -F`, with
`--no-log --cleanup=verbatim`, so your `merge.log` and `commit.cleanup` settings don't change it); without it, the
message is `Merge <branch>`.

Then come the checks, in this order. Each refusal is one stderr line naming what failed, with its own exit code, and
changes nothing: no switch, no merge, no write to any file.

1. The task's status is `READY` or `AWAITING-HUMAN`, else exit 2 (a `MERGED` task included; the line names the
   status).
2. The task has no `pr`, else exit 6: it is merged through its PR, and `quorum-state sweep` marks it `MERGED` once
   that merged.
3. `merge_check` is not `failed`, else exit 7.
4. A default branch is known (`origin/HEAD`, `main` or `master`) and has a local branch, else exit 3: the
   current-branch fallback is refused, and so is a default branch with no local copy.
5. The task's branch has at least one commit the default branch doesn't have, else exit 13: nothing to merge (the
   line points to `quorum-state sweep`).
6. `quorum-state --task <slug> proof-check --tip` exits 0. Its exit 4, a proof of another commit than the branch's
   tip, is exit 4, and any other failure is exit 8; the line is `proof-check`'s own. The tip is read once, before
   check 5, and read again after check 7: a branch that moved during the checks is exit 4 too.
7. `quorum-overlap --task <slug> base refs/heads/<default>` predicts no conflict. A predicted conflict is exit 9,
   naming each conflicting path; no prediction (git older than 2.38, for example) is exit 10, naming the reason.
   Quorum never resolves a conflict: both lines say to bring the default branch's change into the task's branch
   yourself (or fix the reason) and merge again, or draft a PR instead.
8. The main working tree has no tracked changes (`git status --porcelain --untracked-files=no` is empty), else exit
   11.
9. Only when the main working tree is not on the default branch (a detached HEAD included), so the helper must
   switch it: the busy-tree guard of `quorum-branch start` (`quorum-state busy --except <slug>`). A busy tree is exit
   5, naming what holds it, and a `busy` that can't answer is exit 1. `--switch-anyway` overrides only these two;
   then, after the merge, one stderr line says the tree was switched and names what holds it (or says `busy`
   couldn't answer), as `start` does.

When every check passes, the helper works on the main working tree (`quorum-active-task --main`), wherever it is
called from: the main tree, a task's linked worktree, or a folder inside either. It switches that tree to the default
branch if it isn't on it (a failed switch is exit 1, with nothing changed), then runs `git merge --no-ff` of the
commit it checked, so a merge commit is made even where a fast-forward was possible. On success it prints one stdout
line, `<default branch><TAB><merge commit sha>`, exits 0, and leaves the main tree on the default branch. That line
is all it says: the helper runs no check on the merge, and the run's check below comes next. When you call it by
hand, run `bash .claude/hooks/verify-completion.sh` on the default branch yourself before `quorum-state --task
<slug> set status MERGED`, and undo the merge, if you need to, with the commands the run's failure shows (below).

Exit 12 is a merge that couldn't be made. A merge already in progress in the main tree refuses before anything
changes, and is left as it is. When `git merge` fails after the checks passed (a conflict in a path `quorum-overlap`
leaves out, an untracked file in the way, a hook), the helper runs `git merge --abort` when its own merge is in
progress, and switches the main tree back to the branch it was on (or the commit, when it was detached) when it
switched it. The line names the conflicting paths, or git's reason when none conflict. The default branch's tip, the
index and the tracked files are then as they were before the call. This is not an undo: aborting a merge that never
completed undoes no merge, and the helper never undoes one that was made.

The helper never pushes, fetches, rebases, resets, makes any commit but the merge commit, or writes `state.md`: it
sets no status and no `merge_check`. Its git commands are read-only ones, `switch`, `merge --no-ff` and
`merge --abort`.

The run does the rest. After a merge, it first runs `quorum-state --task <slug> set merge_check failed` and logs the
merge commit in the task's `## Local merge` block, so a check that is cut off or never reports leaves the task out
of the sweep's reach. Then it runs `bash .claude/hooks/verify-completion.sh` in the main working tree, on the default
branch. On a pass it runs `clear merge_check`, then `set status MERGED`. On a failure it leaves
`merge_check: failed`, doesn't set `MERGED`, keeps the merge commit, and shows the failed checks and the undo for
you to run: `git reset --keep HEAD~1` on the default branch in the main tree while the default branch's tip is still
the logged merge commit, and otherwise `git revert -m 1 <merge commit>`. Quorum never runs the undo; `/quorum:run`
offers the task again. It then counts the merge as undone when the logged merge commit is no longer in the default
branch, and offers to clear `merge_check`. When a commit there reverts it (a revert leaves the task's commits in the
branch, so `is-merged` alone can't tell), it shows the reverts it found and asks you whether the merge's work is
still on the default branch, since a revert can itself be reverted; a reverted task's commits still read as merged
to the sweep and to exit 13, until you revert the revert. Otherwise it offers to run the check again, only while the
main tree is on the default branch and has no tracked changes (`git status --porcelain --untracked-files=no` empty,
the helper's exit-11 rule), and otherwise names the branch or the paths and stops: the check reads the tree's files,
so an uncommitted fix would pass it. Untracked files aren't checked, at the check the run makes after the merge or
at the rerun. They stay in the tree, so an untracked file can make a broken merge pass.
That check is `verify-completion.sh` alone, on the default branch with the merge in it, while the re-proof the run
starts when the helper exits 4 is the full final proof, on the task's branch, before any merge.

This section summarises the headers of [`bin/quorum-state`](../bin/quorum-state) and
[`bin/quorum-branch`](../bin/quorum-branch). If they differ, the headers govern.

## Configuration

Set through Claude Code's plugin options. Defaults are in `.claude-plugin/plugin.json`.

| Option | Default | What it does |
|---|---|---|
| `max_rounds` | `3` | Most review-loop rounds. After the last one, a LOW or MEDIUM task can get [one last fix](how-it-works.md#at-a-limit) |
| `stop_at_limit` | `false` | Halt a task as soon as the last review round, or the second blind test, still finds a problem, instead of [carrying on once](how-it-works.md#at-a-limit) |
| `nit_cap` | `2` | Most `[NIT]` findings per review pass |
| `stop_hook_enabled` | `true` | Turn the Stop-hook check off for a while |
| `verify_timeout_s` | `300` | Timeout for `verify-completion.sh`, in seconds. A value above 1700 reads as 1700. A run that times out is retried once with up to twice the time |
| `stop_block_limit` | `3` | How many failed or timed-out check runs in a row (each kind counted apart) the Stop hook blocks before it lets the stop through and marks the task `ESCALATED`, 1 to 10 |
| `final_checks` | `full` | What the final proof runs: `full`, or `ci` for only what the task's changes reach, leaving the whole suite to CI ([Known limits](guardrails.md#known-limits)) |
| `security_on_medium` | `false` | Also run the security pass for MEDIUM tasks |
| `reviewer_model` | `ask` | Model for the agents whose judgment decides what ships: the code, security and spec reviewers (as the Feasibility Critic) and the voter¹ |
| `standard_model` | `ask` | Model for the second-opinion agents: the pattern, docs and accessibility auditors, the source verifier, and the spec reviewer as the Spec Improver¹ |
| `worker_model` | `ask` | Model for the builder; from the second review round on, its fixes run on the session's model¹ |
| `helper_model` | `ask` | Model for the friction triager and the PR writer¹ |
| `model_overrides` | (none) | Per-agent overrides that beat the groups above, as comma-separated `<agent>=<model>` pairs (`docs-auditor=inherit`)¹ |
| `mechanical_model` | (none: `worker_model`) | Model for the steps of a large plan that the plan marks mechanical¹ |
| `secret_guard` | `true` | Block reading credential files and committing lines that look like secrets ([Guardrails](guardrails.md)) |
| `protected_paths` | (none) | More check files a task can't change while it builds or is in review, and that `/quorum:simplify` never edits, as comma-separated globs ([Guardrails](guardrails.md)) |
| `worktrees` | `false` | Build each task in its own git worktree ([More than one task at a time](running-a-task.md#more-than-one-task-at-a-time)) |
| `file_icons` | `off` | Icons in the dashboard's file tree: `off` or `nerd`; `nerd` needs a Nerd Font in the terminal |
| `open_plan_page` | `true` | Open [the plan page](#the-plan-page) in the default browser once, when a plan is ready for your approval. Turn it off on a remote or headless machine |
| `clear_gate` | `30` | How many API requests a session's context must hold, since its last compaction, before a stage offers a `/clear`, 0 to 1000. 0 turns the offers off |
| `blind_block_dirs` | `src,app,lib,packages,Source,Content` | Folders the blind user can't read² |
| `blind_block_exts` | `ts,tsx,js,jsx,py,rs,go,cpp,h,java,kt,rb` | File types the blind user can't read² |

¹ `reviewer_model`, `standard_model`, `worker_model` and `helper_model` take `ask`, `inherit`, or a model name;
`model_overrides` takes `inherit` or a model name per pair, and is never asked for. Why each:
[Models](how-it-works.md#models). ² A repo can override the two block lists in `.claude/quorum.json`, which helps in
monorepos.

### Choosing models

The first task in a repo asks for the deciding, second-opinion, worker and helper models. The choices are the models
Claude Code offers at that moment. The answers go in the task's `state.md`, and every later command on the task
uses them. `model_overrides` is never asked for: a pair in it beats the group for every task in the repo.

Each command that starts reviewers, the builder or helpers takes the first of these that is set:

1. `--models` on the command: it asks again.
2. The task's choice in `state.md`.
3. The repo's remembered choice in `.claude/quorum.json` (`quorum-config`). Each answer is saved there, so later
   tasks don't ask. Commit the file to share the choice with your team.
4. The `reviewer_model`, `standard_model`, `worker_model` and `helper_model` options, set to `inherit` or a model
   name, for every repo.
5. Otherwise it asks. With `--yes`, it uses `inherit` instead and says so.

If a recorded model is retired, Quorum asks again. Why each choice: [Models](how-it-works.md#models). Which agent
runs on which choice at each stage: [Which model runs at each stage](how-it-works.md#which-model-runs-at-each-stage).

**Effort.** Each agent's effort, how hard it thinks before it answers, follows its group and isn't asked for:

| Effort | Agents |
|---|---|
| High | the code reviewer, the security reviewer and the verifier-voter |
| Medium | the pattern, docs and accessibility auditors and the source verifier |
| Low | the friction triager and the PR writer |
| Your session's | every other agent |

An effort in an agent's file wins over your session's, so on a session set to `xhigh` or `max` the reviewers still
run at high. To set one effort for everything, use Claude Code's `CLAUDE_CODE_EFFORT_LEVEL`, which wins over both.

**Slow checks.** Mark a slow `eval.md` row `Final proof only.` so only the final proof runs it. The Stop hook skips
its checks when nothing changed since they last passed. Builds and fixes run only the tests the task's changes reach,
when `verify-completion.sh` has an affected-tests command; the final proof runs the whole script unless it has
already passed on exactly the same files, or leaves it to CI with `final_checks: ci`. All three: [Known limits](guardrails.md#known-limits).

## Files each agent leaves

Paths are under `.tasks/<slug>/` unless they say otherwise.

<details>
<summary>Files each agent leaves in <code>.tasks/</code></summary>

| Command | Agent | File |
|---|---|---|
| `spec-and-eval` | `researcher` | `research.md`; with `--deep-research`, also `research/<n>-<lens>.md` per researcher and `research/verify.md` |
| | `spec-reviewer` (both personas) | `spec-review/feasibility.md`, `spec-review/improver.md` |
| `plan` | `planner` | `plan.md` (while it revises, `plan-prev.md` is the plan as it was) |
| | plan reviewers and `verifier-voter`, per round | `plan-review/round-<n>/*.md`, `votes.md`, `survivors.md`, and `plan.md`, the plan as the round read it |
| `build` | `builder` | `build-report.md` |
| | `prover` | `proof-build.md` |
| `review-loop` | reviewers, per round | `review/round-<n>/logic.md`, `architecture.md`, `patterns.md`, `docs.md`, `tests.md`, `a11y.md`, all in `candidates.md` |
| | `verifier-voter` | `review/round-<n>/votes.md`, then `survivors.md` |
| | `builder` (fixing a round's findings) | `review/builder.md`, its last report; `review/round-<n>/disputed.md` is made from it |
| | `prover` (LOW) | `proof-final.md` |
| `blind-test`, the early blind test (before review round 1) | `blind-user`, `friction-triager` | `blind/early-<n>.md`, `blind/early-triage-<n>.md`; `blind/server-early-<n>.log` when the app is a server |
| `blind-test`, after review | `security-reviewer`, `blind-user`, `a11y-tester`, `friction-triager` | `blind/security-<n>.md`, `blind-<n>.md`, `a11y-<n>.md`, `triage-<n>.md`; when the blind user is skipped, only `blind/security-skipped.md`, where a security pass is due |
| | `prover` | `proof-final.md` |
| `pr-draft` | `pr-writer` | `pr.md`, `pr-body.md`; `pr-images/` when the change is visible |
| | `prover` (a stale proof, or the default branch changed the task's files) | `proof-final.md` (a re-proof), `proof-merge.md` (the merged-base check); see [the base check](#base-check) |
| `review --fix` (no task) | `builder` | `.tasks/<id>/fix-report.md` |
| `research` (no task) | `researcher` per lens, `source-verifier` | `.tasks/research-<slug>/`: `question.md`, `evidence.md`, `research/*.md`, `research.md` |
| `map` (no task) | `researcher`, `spec-reviewer` (decision mode) | `.tasks/map-<slug>/`: `research/<NN>.md`, `research/<NN>-facts.md`, `research-<NN>/` for deep research, `review/<NN>-feasibility.md` |
| | map-mode reviewers and `verifier-voter` | `.tasks/map-<slug>/tasks-review/round-<n>/*.md`, `votes.md`, `survivors.md` |

</details>

Each agent Writes its report to its file and hands back one line: the report's status line and the path. If it
stops without doing so, `hooks/save-report.sh` asks it once, then saves its reply there with a `.from-reply` marker.
An agent whose run ended with its SubagentHandback call isn't asked, since a block can't resume it: its hand-back is
saved at once.
The stage waits up to 10 seconds for the file and runs [the report check](#report-check) on it, in one call
(`quorum-report-check --wait`).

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
| Steps | The plan steps whose line names it after the step's title, as in `**Title** — ...` or `**Title.** Files: ...`. A changed file no step names gets the steps that name its folder (`evals/new/`) or a pattern it matches (`agents/*.md`; `**` also matches subfolders). A file a step names but the change doesn't touch yet gets a planned row |
| Fix | Whether it changed since the last review round |

Before the build starts, the list holds only the planned rows. It's recorded at these points:

| Stage | When |
|---|---|
| Plan | The start of each review round, and before the approval |
| Build | After each builder and each built step |
| Review loop | Each round's start, and after each fix |
| Blind test | Before the blind user, and before the final proof |

A failed record prints one line and never stops the stage.

### `record.tsv` <a id="record-tsv"></a>

What happened in a task, in order: one row each, `<epoch second><TAB><kind><TAB>…`, appended to `.tasks/<slug>/record.tsv`.
The panels read it to say when something happened and who decided it. Nothing in the pipeline depends on it, and a row that
can't be written is left out without a word. A task from before this file has none of its rows.

| Kind | Then | Written when |
|---|---|---|
| `status` | the status before (`-` for a new task), the new one | the task's status changes |
| `decision` | the question's header, the question, your answer | you answer one of Claude's questions in the question box. A question that timed out isn't an answer |
| `agent` | the agent, its id, its first second, `reported`, `reply` or `nothing`, its effort, its report's path | an agent stops. `reply` means its last message was saved in place of a report. Two rows can share an id: the last one holds |
| `checks` | `failed`, `timeout`, `killed` or `passed`, how many in a row | the Stop hook's checks don't pass, and once when they pass again |
| `choice` | the question, the answer, why | a run answers a question itself, with `quorum-state took` |
| `answer` | the comment's number, `done` or `left`, why | Claude answers a comment you sent from the Files tab, with `quorum-say answered` |
| `step` | the step, its last commit, how many files, `pass` or `unconfirmed`, the seconds it took | a step is built, in a plan built a step at a time |

Two files go with it. **`failed-checks.txt`** holds the last 50 lines of the checks' last run that didn't pass, and goes when
they pass. **`look.txt`** holds the places Claude picked for your review, a `<file:line>: <why>` line each.

**`comments.tsv`** holds your comments from the Files tab, below a `# quorum-comments 1` line. Each row is its number, when
it was sent (in milliseconds, or 0), the file, the line (or 0), that line's text, and the comment.

<a id="usage-tsv"></a>

### `usage.tsv`

When an agent stops, `hooks/save-usage.sh` reads the agent's own transcript and appends one row to
`.tasks/<slug>/usage.tsv`. Only counts are kept: the agent, when its run started and ended, the models it used,
how many API responses it took, and its input, cache write, cache read, and output tokens. No part of the
transcript's text is written. One response spans several transcript lines, each repeating that response's usage,
so the hook counts each response once; a line-by-line sum overstates a run by roughly 1.7x. The hook never
speaks and never fails a stop: anything it can't read, it skips.

When a session ends, `hooks/session-end.sh` records the session's own usage the same way, under
`.tasks/.usage/<session id>.tsv` with `(session)` in place of an agent. That file is rewritten, not appended: a
resumed session's transcript already holds the earlier run's turns. A cleared session's row is written by the next
session's `hooks/prompt-adopt.sh`, at that session's first prompt (or the next, in the desktop app), in the
background so the hook's line doesn't wait for the scan: `session-end.sh` writes nothing on a clear.

`quorum-usage` prints the active task's table, `--task <slug>` another task's, `--all` every task and session,
and `--raw` the rows themselves. Tokens are counted, never priced. The four token columns are separate meters,
so they're read apart and never added. The wall column sums each run's own first-to-last time, so agents that
ran at once exceed the clock; the span line under the table is the clock. Session rows are never folded into a
task's table.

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
links to it, with a button that copies its path. When `open_plan_page` is on, the plan stage opens the page in your
browser once, right before it asks you to approve.

The page uses the full window width and shows the whole plan in the order you review it, in folds:

| Part | What it shows |
|---|---|
| Section list (left) | Links grouped as Why, Plan, Review and Detail; the `Kinds of work`; Expand all and Collapse all |
| Pills under the title | The risk, the scope, the review's findings, the criteria mapped, and a last pill for the open questions and checks changes that links to Ready to approve |
| Revision line | While a revision awaits review, a line under the title says so. The Review pill names the round its findings are from and how many the revision answers (`Review round 1: 2 important · 0 nits, 2 answered in round 2`). Before the first round it reads `Review none yet`, and until a round's findings are voted on, `Review round 2: not voted yet`. Each finding it answers reads `answered in round <n>` |
| Ready to approve | Each open Decide line, the findings left (`Findings left: 1 important, 1 nit`, or `round 2 is not voted yet`), and each Checks changes file with the step whose approval unlocks it. With none of these, `Nothing open: the plan is ready to approve.` |
| Ticket card | The ticket's summary and criteria |
| Design | The How it works chart and the contract card |
| Build waves | The waves chart |
| Steps | `in build order`. Each card opens to its Why, Meets, Files, Tests, Review and planned commit |
| Criteria matrix | A `Verified by` column names each requirement's tests |
| Plan history | A block per review round |
| File changes | Every file the plan touches |

<details>
<summary>Chart rules</summary>

Each chart's content is also written out as text. From 60rem wide it's hidden on screen, but a screen reader reads
it and a text dump keeps it. Below 60rem the text lists show as cards in place of the charts. How it works lists its
parts, then its connections. Build waves lists each wave's steps.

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
  The `Verified by` column names each requirement's tests. Without tests, it names its cell from the plan's
  Requirement coverage: eval.md rows, which the legend explains when one starts with `row` or `rows`, or the
  `tests.md` rule that rules a test out, shown as written. Two totals rows count each
  step's requirements and tests. When the steps don't fit, the table scrolls sideways in its own region.
- **The file panel:** `File changes`, with the file counts, a bar, filter chips by kind, and a folder tree. Each file
  shows its `+N −M` lines changed so far, from `files.tsv` (for a planned delete, the lines it will remove), a change
  badge, and an `S<n>` chip per step. Pointing at or focusing a step card lights its files. The panel sits in a
  right column from 60rem wide. Below that it is the Files page, where each file shows its kind icons.

</details>

**On a phone.** Below 60rem wide, a bottom tab bar, `Plan pages`, splits the page into five pages and shows one at a
time: **Approve** (the title, pills, Ready to approve and the ticket card), **Plan** (The plan, Design and Build
waves), **Steps**, **Review** (Requirements → steps, Top risks, The rest and Plan history) and **Files** (the file
panel). The section list is not shown. A link to a part on another page shows that page first, and each change of
page adds a browser history entry, so Back returns to the page before. A page with nothing for this plan says
`Nothing on this page for this plan.` On the Steps page, in a window at least 30rem tall, an open step card's header
stays pinned at the top while you scroll its body. Each card's Diff, Sketch and Commit are folds of their own, and
it ends with links to the steps before and after. The criteria matrix is drawn as a card per requirement, with a
`Step <n>` line per step that builds or enables it. The charts are not drawn: their text lists show as coloured
cards. Each file in the tree takes two lines, and its step chips a line of their own below when three or more steps
name it. Links, buttons and fold headers are at least 44 px, and text at least 12 px.

**Without scripts.** The page shows `This page needs scripts to draw the plan. Here is plan.md as text.` and then
plan.md as plain text, wrapped to the window.

## Helpers

These are in `bin/`, on the Bash PATH while the plugin is enabled. From a terminal, run one by its path.

| Helper | What it does |
|---|---|
| `quorum-active-task` | Resolves, sets, or clears the active task: this session's, below |
| `quorum-branch` | The default branch; starts a task's branch or worktree; [merges it locally](#local-merge) |
| `quorum-checks` | Runs `verify-completion.sh` at a scope: `--changed` (what the task's changes reach) or `--full`. With `--reuse`, a pass on exactly this tree counts and nothing runs ([Known limits](guardrails.md#known-limits)) |
| `quorum-config` | Reads and writes `.claude/quorum.json` |
| `quorum-detect-stack` | Detects the stack, its fast checks, and an affected-tests command |
| [`quorum-files`](#quorum-files) | Records a task's changed files |
| `quorum-findings` | Parses review findings |
| `quorum-forecast` | Prints one line forecasting a plan's review rounds and elapsed build time, from earlier merged tasks of the same tier and plan step band (1-3, 4-6, 7-9, 10+), or the whole tier when the band has fewer than 3; `/quorum:plan` shows it at approval |
| `quorum-git` | Runs git where a sandbox hides it |
| `quorum-imports-agents` | Does `CLAUDE.md` import `AGENTS.md`? |
| `quorum-learned-rule` | Manages `REVIEW.md`'s Learned Rules, and shows which rules a task's reviews cited (`cited`) |
| `quorum-lessons` | Lessons worth codifying; what earlier work learned |
| `quorum-map` | Reads and updates a map |
| `quorum-overlap` | [The overlap report](#overlap-report) |
| `quorum-plan` | Reads `plan.md`'s steps, whole or only the ones a diff range touches |
| [`quorum-render-plan`](#quorum-render-plan) | Writes `plan.html` |
| `quorum-render-review` | Prints a new `REVIEW.md` |
| `quorum-render-verify` | Prints a repo's `verify-completion.sh`, with a changed-scope command per check (`--changed`) |
| `quorum-report-check` | [Checks a saved report](#report-check) for its kind |
| `quorum-research-check` | Checks research claims |
| `quorum-review-brief` | The part of `rd.md` and `eval.md` a diff range's reviewer needs |
| `quorum-reviews` | Tidies up unfinished `/quorum:review` runs |
| `quorum-risky` | The repo's risky paths: proposes a list, saves the one you approve, and says whether a change touches one ([Small visible changes](how-it-works.md#small-visible-changes)) |
| `quorum-round` | Opens, gathers and settles a round of plan or code reviewers, so the main session makes three calls a round |
| `quorum-say` | Prints [what a build says](#what-a-build-says), [what a task says](#what-a-task-says) and [the stop card](running-a-task.md#where-it-stops) in the chat |
| [`quorum-run`](#quorum-run-marker) | Marks a `/quorum:run` session, for the run guard, and saves the run's settings |
| `quorum-secrets` | Finds secrets before they're read or committed |
| `quorum-session` | Summarizes session logs, for `/quorum:retro`. `requests` counts the API requests a session's context holds since its last compaction. `leftovers` lists the files other sessions left behind, and `leftovers --remove <id>` removes one id's ([details](#leftovers)) |
| `quorum-setup` | What a repo's setup is missing (`status`); prints a CI workflow (`ci`) and the deny rules (`deny`) |
| `quorum-simplify` | `/quorum:simplify` runs it; by hand, only `undo` or `finish` after a cut-off pass ([guardrail](guardrails.md#simplify-any-branch)) |
| `quorum-state` | Reads and updates `state.md`; `sweep` [marks merged tasks](#merged-sweep); `index` [lists every task](#state-index) |
| `quorum-step` | Does the bookkeeping before and after each builder, so the main session makes two calls a build step |
| [`quorum-ticket`](#quorum-ticket) | Reads and saves a ticket's snapshot |
| [`quorum-usage`](#usage-tsv) | Prints what a task's agents spent: responses, tokens, and time |
| `quorum-verify-stamp` | Says whether `verify-completion.sh` has already passed on exactly this tree, at a scope |
| [`quorum-validate`](#quorum-validate) | Checks spec, plan, and final proof against each other |

<a id="quorum-run-marker"></a>**The run marker.** `quorum-run enter <session> [flags]` writes
`.tasks/.run-sessions/<session>` in the main working tree. Line 1 is the start time. Then come the run's flags, each
only when given and in this order: `until <stage>`, `step` (also when `.claude/quorum.json` holds `"step": true`), `yes`, `research`, `no-research`, `deep-research <level>`
(`standard` when `--deep-research` has no level) and `models`. Then come any of `slug <slug>`, `stages <n>`,
`leftovers-asked`, `adopted`, `offered` and `carried`, in the order they were written, and `escalated` once the run
stopped on an escalation. Besides `enter`, `escalated`, `leave` and `sessions`, it has five subcommands:

| Subcommand | What it does |
|---|---|
| `quorum-run slug <session> <slug>` | Writes or replaces the marker's `slug` line, once the run knows its task |
| `quorum-run stage <session>` | Adds one to the marker's `stages` line, or writes `stages 1`, before each stage the run follows |
| `quorum-run saved <session>` | Prints the marker's lines but the start time, one per line |
| `quorum-run asked <session>` | Adds the line `leftovers-asked` unless the marker has it: the run asked whether to remove other sessions' leftover files, so a no holds for the rest of the run. Exits 1 with no marker, 2 for an invalid id. A carrying `enter` keeps the line; a fresh `enter` drops it |
| `quorum-run offered <session>` | Adds the line `offered` unless the marker has it, and lowers `stages` by one, not below 0, when a `/clear` offer ends the turn |

Each exits 1 with no output and writes nothing when the session has no marker. A clear keeps the marker, and the
adoption that moves it to the new id appends `adopted`. An `enter` with no flag on a marker with `adopted` or `offered`
writes a new start time, keeps the saved lines (but `adopted`, `offered`, `carried` and `escalated`; `leftovers-asked` stays) and appends one
`carried` line, so the run's settings carry over the clear, or the resume command typed after an offer. `/quorum:run` reads them with `saved`: on a `carried` marker it treats them as given,
and `yes`, `until` and `stages` count only while the run is on the saved slug (`slug` drops them when the saved slug is missing or differs).
In every other case `enter` writes the marker afresh with only the flags given.

**The session's own task.** `quorum-active-task` takes `CLAUDE_CODE_SESSION_ID` as the session id. With an id, it
resolves the task's branch, then the session's pointer, `.tasks/.active-sessions/<id>`, and never `.tasks/.active`.
With no id (a terminal, CI), the branch, then `.tasks/.active`. In a task's worktree, only the branch. The guards,
`stop-verify.sh` and `record-pr.sh` export their stdin `session_id` as the variable when it isn't already a valid
id and that session's pointer exists in the `.tasks/` under the folder `quorum-active-task --root` prints when asked
with that id; with no pointer they resolve `.tasks/.active`, as a session's Bash with no id does. `session-end.sh`
removes the pointer when a session ends, and a clear keeps it for the next session:
[One session per task](running-a-task.md#parallel-work). <a id="adopt"></a>**After a clear.** The new session takes
the cleared session's pointer, run marker and map marker, all or none, in this order of chances:
`hooks/prompt-adopt.sh` at the first prompt, then `quorum-active-task --adopt` at the first Quorum command. Never at
SessionStart: the new transcript's `derived-from` record with `via: clear`, which names the old id, is written only
after it. The hook reads the transcript's first 10 lines without waiting. In the desktop app the file isn't there yet
at the first prompt, so the hook tries again at the second. It follows one hop, only the id the new transcript
names, and moves nothing when the new id already has a file. After a move it prints one line as a system message,
`Chat cleared · <slug> carried over at <stage>`, or `Chat cleared · <slug> picked up at your second message` when it took
two prompts. The model's context gets the same line, `Next: <command>`, and the card that says where the task was left
off, with the words that ask Claude to start its reply with it. `libexec/pickup-card.sh` writes the card from
`state.md`, `plan.md` and the run marker: [Picking a task up again](running-a-task.md#picking-a-task-up-again). `quorum-active-task --adopt [--by <command>]` does the
same adoption when the hook hasn't, for a session with an id and no pointer or marker, then prints the slug as plain
`quorum-active-task` does. After a move it prints that context on stderr, its line reading `found when you ran <command>`,
or `found by Quorum` for a `--by` that isn't a slash command. The stages run it with `--by /quorum:<stage>`, and `quorum-run enter` and
`quorum-map enter` make the same fallback, found by `/quorum:run` and `/quorum:map`. <a id="leftovers"></a>**Session files left behind.** A crash, a closed app or a resume leaves a session's pointer, run
marker and map marker in the main tree's `.tasks/`. `quorum-session leftovers` lists those of every session but the
calling one (`CLAUDE_CODE_SESSION_ID`), one tab-separated line per file, in id byte order:
`KIND<TAB>ID<TAB>SLUG<TAB>TIME<TAB>HINTS`. KIND is `pointer`, `run`, `stopped run` (a run marker holding `escalated`)
or `map`; for one id the pointer comes first, then the run marker, then the map marker. SLUG and TIME are `-` when
unreadable. HINTS is `hints: session file, transcript` or `hints: none`: a `sessions/*.json` under `CLAUDE_CONFIG_DIR`
(default `~/.claude`) names the id, or a transcript exists for it. They are hints, not proof that a session is alive
or gone. Before listing, it adopts the calling session's own pre-clear id's files (stderr, its line ending `found by
Quorum`), so they aren't listed as another session's. It exits 0 and prints nothing when there are
none. `quorum-session leftovers --remove <id>` removes that id's three files and prints `removed .tasks/<folder>/<id>`
for each. It exits 1 when it found none, 3 when a file is still there after the attempt (a stderr line names it; the others are still removed), and 2 for no id, an invalid id, the calling session's own id or another
argument, before it adopts or removes anything. It never removes anything else. `/quorum:run` and `/quorum:map` list
the leftovers. A run leaves them alone; with `--step` it asks before removing any, in batches of at most 4. Once the run has asked
(`quorum-run asked`), `quorum-active-task --set`'s warning asks nothing more. That warning ends with `; to remove its
files: quorum-session leftovers --remove <id>` when the other session's id is valid. At `resume` and `startup`,
`hooks/session-laws.sh` also adds one line to the session's context for each run or map marker held under its own id,
naming its time, its slug and `quorum-run leave <id>` or `quorum-map leave <id>`. It looks in `CLAUDE_PROJECT_DIR`,
else the input's `cwd`, else the current directory, and deletes nothing. <a id="cleared-record"></a>**The cleared record.** After each adoption that moved a file (the hook's and the fallback's), the adopting code writes `.tasks/.cleared-sessions/<new id>` in the main working tree, as `.<new id>.tmp` and a rename, so a reader never sees half a file. It is plain `key value` lines, a value being everything after the first space: `line` (the line as shown), `slug` and `stage` (left out when the line names no task), `requests` (left out when the count is unknown), `moved` (`active`, `run`, `map`), `by` (`first-prompt`, `second-prompt` or the fallback's command) and `at` (seconds since the epoch). A control character in a value becomes a space. If the write fails, the files stay moved and the line still prints. The next adoption removes the old id's record, and a session end on any reason but `clear` and `other` removes the session's own. The dashboard's [cleared divider](dashboard-reference.md#the-cleared-divider) reads it. <a id="project-folder"></a>**The
project folder.** `quorum-active-task --root` prints the root, the folder whose `.tasks/` Quorum uses. When
`CLAUDE_PROJECT_DIR` names a directory, that directory is the root, with one exception. When that directory is in no
git work tree, the current directory's repository has its top folder inside it (compared as physical paths, so
`C:\x`, `C:/x` and `/c/x` match, and `C:/a/bc` is not inside `C:/a/b`), and that repository's main working tree
holds this session's pointer (`.tasks/.active-sessions/<id>`), the root is that repository. This is for a session
opened on a folder that holds the repo, where Claude Code sets `CLAUDE_PROJECT_DIR` to that folder. The pointer is
the gate because a repository's author can't predict or commit it, so a repo cloned there only to be read never
becomes the root, and no hook runs its scripts. With no session id there is no exception. With no
`CLAUDE_PROJECT_DIR`, the root is the repository the current directory is in, else the current directory. For a
linked git worktree, the root is the main working tree.

### quorum-files

    quorum-files record [--task SLUG]

Writes [`files.tsv`](#filestsv). Without `--task`, the slug comes from `quorum-active-task`.

### quorum-render-plan

    quorum-render-plan [--task SLUG] [--out FILE] [--open]

Writes a task's `plan.html`, a read-only page of its plan for the browser, and prints its absolute path. The plan
skill runs it after it saves the plan or a review round's findings, and with `--open` right before its first
approval call when `open_plan_page` is on.

| Flag | What it does |
|---|---|
| `--task SLUG` | The task to render. Default: the active task |
| `--out FILE` | Writes to `FILE` instead of `.tasks/<slug>/plan.html`. The folder must already exist; it isn't created |
| `--open` | After the render, opens the page in the default browser: `open` on macOS, `cmd /c start <name>` from the page's folder on Git Bash for Windows, `xdg-open` on Linux. With `--out`, it opens `FILE` |
| `-h`, `--help` | Prints the usage |

**When `--open` opens nothing.** Over SSH (`SSH_CONNECTION` or `SSH_TTY` set), in CI (`CI` set), in a cloud session
(`CLAUDE_CODE_REMOTE_SESSION_ID` set), on Linux with neither `DISPLAY` nor `WAYLAND_DISPLAY` set, on Windows for a
file name with a character outside `A-Z a-z 0-9 . _ -`, or when the opener command is missing. Each prints one
stderr line saying why, and the render still exits 0 and prints the path. An opener that fails within 2 s prints
one line. One still running after 2 s is left to run and prints nothing, since `xdg-open` can wait on the browser
it starts. A failed render opens nothing.

**Inputs.** The task's `plan.md`, and when they exist: `rd.md`, `ticket.md`, `files.tsv`, and
`plan-review/round-<n>/survivors.md` for each round from 1 to state.md's `plan_rounds`. A missing one isn't an
error. The last round's findings are drawn on the step they were raised on, even after a revision moved it: the page
compares `plan.md` with the plan that round read, `plan-review/round-<n>/plan.md`, or `plan-prev.md` when there is none.

**Where to run it.** Inside the task's repo, even with `--out`: the task is found from the working directory (or
`CLAUDE_PROJECT_DIR`; see [the project folder](#project-folder)). Elsewhere, or with a mistyped slug,
`no task folder <path> for <slug>` names the folder it looked for, says to check the slug and `cd` into the repo, and
lists up to 10 tasks there with a `plan.md`.

**Output.** Written through a temporary file and `mv`, with a new file's mode (0644 under the usual umask 022), not
the temporary file's 0600, so it can be shared or served.

**Safety.** The page fetches nothing, has no form, and changes nothing. DOMPurify cleans its Markdown, code and
icons. jq's `@html` escapes the plain-text copy of plan.md in the `<noscript>` block. The ticket link is drawn as
the page loads, only for an `https://` URL of at most 2,048 characters. In the file, the URL sits only in the data
block's `ticketUrl`, never in an `href`.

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

    quorum-validate [--task SLUG] spec | plan | proof | approved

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
| No requirement and no `eval.md` row was added, removed or changed since you approved the plan (with no plan, since the build started). A file you unlocked gives a warning instead | `approved` |

`quorum-state` keeps the approved `rd.md` and `eval.md` in `.tasks/<slug>/approved/`, and refuses `READY` and
`AWAITING-HUMAN` while the `approved` check fails. A task that started before the copies were kept gets a warning.

Each ticket criterion is settled and confirmed at the spec stage, so the plan check doesn't look at them.

## Repository layout

| Path | What |
|---|---|
| `.claude-plugin/plugin.json` | Plugin manifest, including the `userConfig` options |
| `.claude-plugin/marketplace.json` | Marketplace manifest (lists this repo as its only plugin) |
| `skills/` | The 15 commands' skills, and the model-invocable `pipeline-laws`, `debugging`, and `grilling`. Each stage `run` chains keeps its instructions in `steps.md` |
| `agents/` | The 15 [agents](#agents) |
| `hooks/` | `hooks.json`; `session-laws.sh`, `pre-compact.sh` (the PreCompact hook), `pretool-guards.sh` (the one PreToolUse hook, which runs `block-source-read.sh`, `protect-checks.sh`, `map-guard.sh`, `run-guard.sh` and `secret-guard.sh`), `stop-verify.sh`, `save-report.sh`, `report-scope.sh`, `record-pr.sh`, `record-decision.sh`, `save-usage.sh`, `usage-scan.sh`, `session-end.sh`, `prompt-adopt.sh`, `task-context.sh`, `shell-words.sh`, `guard-prelude.sh`, `hook-input.sh`, `verify-key.sh`; and `dashboard/`, the dashboard's hooks module. What the guards do: [Guardrails](guardrails.md) |
| `types/` | The type contract for the values the dashboard keeps in the session |
| `bin/` | 34 [helpers](#helpers), on the Bash PATH while the plugin is enabled |
| `libexec/` | Git support for `quorum-git` and the helpers, `step-files.sh`, how a plan step's line lists its files, `adopt.sh`, the adoption after a clear that `prompt-adopt.sh` and the helpers share (`session-laws.sh` also uses its status-to-command choice), `pickup-card.sh`, where a task is in plain words and the card that says where it was left off, and `compact-note.sh`, the direct reads of the task, run and map that `pre-compact.sh` and `session-laws.sh` share |
| `guides/` | The guides the README links to |
| `tests/` | bats tests for every hook and helper, `claude plugin test` tests for the dashboard, fixture repos per stack, and `e2e/sales-app`, a small runnable app for live end-to-end runs |
| `evals/` | The `claude plugin eval` suite (listed in [CONTRIBUTING.md](../CONTRIBUTING.md#evals)) |
| `assets/` | The README's and guides' animations and diagrams, in light and dark versions, and the scripts in `assets/src/` |
| [`CONTRIBUTING.md`](../CONTRIBUTING.md) · [`CHANGELOG.md`](../CHANGELOG.md) · [`TODO.md`](../TODO.md) · [`LICENSE`](../LICENSE) | Development guide · release notes · planned features · MIT license |
## The shared test rule

Every Quorum stage that asks for a test, writes one, or judges one applies the same rule, kept in one file:
[`skills/pipeline-laws/tests.md`](../skills/pipeline-laws/tests.md). This section summarises it. If this section and
that file differ, the file governs. For the kinds of contract wording in this repo, see
[`CONTRIBUTING.md`](../CONTRIBUTING.md#tests).

**What the rule asks of a test.** Eight rules, numbered so the stages can cite them:

1. Every new test names the change that would make it fail, takes its expected value from the spec or from the
   defect it names (never from the code), asserts on behavior or on contract wording, and covers one behavior. A test
   that can't name the change that would fail it is not written.
2. Only contract wording is pinned: text another program parses, or a value two files must share. A paragraph
   copied on purpose into several files may get one test that the copies are identical.
3. Behavior written in prose instructions gets no text pin. Where a wrong reading would lose work or ship a defect,
   the spec adds a check graded on what the agent does (an eval).
4. A fix round adds a test only for a behavior defect; wording, style, docs and can't-happen cases get none. New
   risky logic still leaves a test.
5. A new case of a behavior that already has a table-driven test is a row in that table.
6. There is no cap, ratio or coverage target.
7. Every new test shows a failing run: before its code exists, or by one break-and-restore of the change it names,
   which is never committed. Whoever writes the test quotes the line of the failure that gives its reason.
8. The kind of test fits what could break: end to end through the real flow when a requirement crosses several
   parts, generated inputs when a parser, a conversion or arithmetic must hold for every input, and the old version
   against the new one when code is moved or rewritten. Otherwise an example test is right. No test library is added
   without your yes.

So a change that only rewords a sentence in an agent or skill file gets no new test, unless the sentence is
contract wording. Three such sentences already have tests in `tests/skills/steps.bats`, which fail if one copy is
reworded: the fallback paragraph the five agents that apply the rule hold word for word, the list of the five
kinds of risky logic below, which `tests.md` and this page must both hold word for word, and the
[writing rule's](#the-shared-writing-rule) fallback paragraph, which all 16 agents hold word for word. A test for a
new parser branch names the change that would make it fail, takes its expected value from the spec, and shows a
failing run, either before the branch's code exists or by breaking the branch once, quoting the failure and putting
the line back.

**Risky logic.** Risky logic is one of these five kinds; money means arithmetic on money, and security a security
check:

a branch, a loop, a parser, money, security

**Which stages apply it.**

- `/quorum:spec-and-eval`: the `eval.md` rows, and the Spec Improver, which flags a row that pins prose wording.
- `/quorum:plan`: the planner and the plan template. Each requirement names a test the rule calls for, an
  `eval.md` row, or the rule that rules a test out.
- `/quorum:build`: the builder, in its test-first rule, its **Risky logic** bullet and its fix rounds.
- `/quorum:review-loop` and `/quorum:review`: the code reviewer's Test Adequacy Hunter, its Logic & Edge-Case Hunter
  and its check of the code against the plan; and the verifier-voter, which drops a finding that asks for a test
  the rule rules out.

Every step prompt that starts one of these agents names `skills/pipeline-laws/tests.md`. Each of the five agent
files (`builder`, `planner`, `code-reviewer`, `verifier-voter`, `spec-reviewer`) also keeps one short fallback
paragraph, the same in all five, for an agent whose prompt names no rule or can't read the file.

**Findings.** A new test that breaks the rule (a pin of prose wording that isn't a contract, an expected value
taken from the code, or a new test where a table row would do) is a `[NIT]` with Pattern Category
`Test breaks the shared test rule`. New risky logic with no test is still `[IMPORTANT]`, with Pattern Category
`Risky logic without a test`.

**What stays.** A bug fix still needs its test that fails before the fix, and a simplify pass
([`skills/simplify-diff/steps.md`](../skills/simplify-diff/steps.md)) still keeps every test.

## The shared writing rule

Every Quorum agent applies one writing rule to the text it writes, kept in
[`skills/pipeline-laws/writing.md`](../skills/pipeline-laws/writing.md). Its rule 9 also binds the session that runs
a skill, for the questions it asks the user. This section summarises it. If this section and that file differ, the
file governs. The rule is based on ASD-STE100 Simplified Technical English, and its wording is Quorum's own.

The rules themselves are in `writing.md`, which every agent reads.
[`writing-extra.md`](../skills/pipeline-laws/writing-extra.md) holds the lists it points to: the catalogue of
required formats, the Strict examples, the rest of the glossary, rule 5's worked example, and the sources, which
name ASD-STE100 Issue 9 and the two open-source writing skills the rule draws on. An agent reads that second file
only when it writes a format it is unsure of or uses a term the first file's table does not settle, so the rule's
per-run cost is the rules alone, not the catalogues.

**What it protects first.** Rules 1 to 4 come before any style limit:

1. Keep the meaning: every fact, number, condition and hedge stays at the strength it had. "May have failed" stays
   "may have failed". Rule 5 names the one exception, the lines the verifier-voter writes itself.
2. Keep the words of what you quote: code, commands, paths, identifiers, error text and quoted output.
3. Required formats win over every other rule: any line, label, heading or value that a `bin/` helper, a hook or the
   dashboard reads keeps its words, order and punctuation.
4. Findings stay parseable: a finding's body is one block, and no one rewords a Pattern Category name, in any round.

**Two modes (rules 6 and 7).** **Strict** text applies all six style limits of rule 7:

- an instruction has 20 words or fewer, and a description 25 or fewer;
- a sentence gives one instruction;
- the active voice, with the actor named;
- no semicolons;
- a list for three or more steps or conditions;
- no stacked hedges, marketing adjectives, phrasal verbs, or nouns made from verbs.

**Plain** text applies three of them: the active voice with the actor named, a list for three or more steps or
conditions, and no stacked hedges or marketing adjectives. A list in the file decides the mode, not who reads the
text:

- Plain covers the plan's prose outside its steps, the single researcher's report, and the PR description. Where a
  repo has a PR template or a PR style, those win over Plain.
- Everything else is Strict. Review findings are Strict.

**What it never touches (rule 5).**

- Code and commit messages.
- Docs, help text and comments written into the user's repo. These follow that repo's own style.
- Text an agent copies: a kept finding stays in the reviewers' words, and the friction triager quotes friction as
  the blind user wrote it. The exception is the lines the verifier-voter writes itself: a rewritten Mechanism line,
  its own `Confidence:` line, a merged finding, and a changed tag. Those lines are Strict and keep rules 1 to 4.
  Rule 1 binds them to what the voter checked in the code, not to the reviewer's wording or confidence. So a
  reviewer's "may have failed" becomes "failed" when the voter sees the failure in the code, and stays "may have
  failed" when the voter cannot confirm it.
- Quorum's own prompts.

**Who applies it.** Every agent applies it, and every step that starts an agent names the file in its prompt. The
blind user is the exception: its prompt names no file from Quorum's source, so the blind test stays blind. It
applies the fallback paragraph in its agent file. Rule 9 binds the session that runs a skill too, for its questions
to the user: [Questions to the user](#questions-to-the-user) sums it up.

**The fallback paragraph.** Each of the 15 agent files keeps one short paragraph, the same in all 15, for an agent
whose prompt names no rule or can't read the file. The test "the 16 agents hold the same writing rule fallback
paragraph" in `tests/skills/steps.bats` fails if one copy differs.

### Questions to the user

Rule 9 points to a second file, [`skills/pipeline-laws/asking.md`](../skills/pipeline-laws/asking.md). The session
that runs a skill applies it to every question it asks you, with AskUserQuestion, or in plain text where the tool
isn't offered. The grilling skill decides when to ask and what to ask, and `asking.md` decides how each question is
worded. This part summarises it. If this part and that file differ, the file governs.

1. One question asks one decision. One call holds at most 4 questions and counts as asking once. More open decisions
   go to a later call.
2. What is already decided goes in the message before the call, as a short list you can correct. Only real choices
   become questions. A map task's risk tier is the one exception: the spec step asks it, with the map's tier as the
   recommended option.
3. Plain words come first, and the code name follows in backticks. A Quorum term you may not know is never used
   alone.
4. If an answer adds stops, agent runs or review work for you, the question says so.
5. Each option's description says what happens when you pick it.
6. A recommended option comes first, its label ends in "(Recommended)", and the question or its description gives
   the reason.
7. No option is a catch-all such as "Change something", since the tool already offers a free-text answer.
8. A header has 12 characters or fewer. A question has 30 words or fewer and makes sense without the message above
   it.
9. Text a skill fixes on purpose stays, such as the plan approval call's header `Approve plan`, its question and its
   labels.

The file also holds a before-and-after example, the spec step's old single question rewritten as a list and three
questions, and a table of plain words for the Quorum terms that reach you in questions.
