# How Quorum works

[← Back to the README](../README.md)

## Why each mechanism

When an agent writes most of the code, it goes wrong in a few predictable ways. Asking it to check its own work
doesn't help. Quorum has one mechanism for each:

- **It builds before the details are settled.** A spec that can't work, or a plan that rebuilds a helper the repo
  already has, is cheap to fix on paper and expensive after review. So two spec reviewers check the spec against the
  code. Then the reviewers who will later check the code review the plan. The build starts from something already
  checked.
- **It specs big work on guesses.** An effort too big for one task has decisions nobody has made yet. A map charts
  them first and has you make each one, with the facts behind it. Only then does it hand the work off as tasks.
- **It grades its own homework.** The agent that wrote the code shares every assumption behind it. Quorum's
  reviewers are separate subagents with a fresh context. They see the diff, the spec and the plan, never the
  builder's reasoning, and each looks from its own angle.
- **It calls the work done too early.** A Stop hook won't let a task finish until the repo's checks pass. Then a
  separate prover runs the spec's checks and shows their output, including that each new test fails without the fix.
- **Reviews never end.** Builder and reviewer can argue for dozens of rounds over the same nits. Quorum caps the
  loop at 3 rounds and nits at 2, and a voter drops weak findings.
- **It loses its place when the context is cleared.** A `/clear` starts a new session id, and the task, the run and
  the map belonged to the old one. So a clear keeps the old session's pointer and markers. At the new session's first
  prompt, the `prompt-adopt.sh` hook moves them to the new id, says which task carried over and at which stage, and
  gives Claude a card to show that says where it was left off. In the desktop app the transcript isn't written yet at the first prompt, so the hook tries
  again at the second. Otherwise the first Quorum command finds the task: `/quorum:run`, `/quorum:map`, or a stage.
  Nothing is picked up when the session starts: the transcript line that names the old session is written only
  after that.
- **It loses its place when the context is compacted.** A compaction, typed or automatic, runs the PreCompact hook
  (`pre-compact.sh`). It asks the summary to keep the task (found from the branch, then the session's
  pointer outside a worktree, then the run marker's slug), its status and that status's next step, where its state
  lives, the run's settings, the map's claimed tickets, and, word for word, any question awaiting an answer. It never blocks, and it
  says nothing outside a Quorum session. The session start after the compaction tells Claude the task, stage and next
  command again in a `Context compacted · …` line, and shows you `Chat shortened · <task> goes on at <stage>`.
- **A long build gets slow and expensive.** Every call carries the whole context, so a builder near 200,000 tokens is
  summarized by Claude Code and goes on from the summary (`autoCompactWindow` in `agents/builder.md`; Claude Code
  2.1.296 or later). The PreCompact hook asks that summary to keep its prompt, what is committed, and the test runs its
  report must quote.
- **Lessons don't stick.** A bug fixed today comes back next week. Quorum turns it into the cheapest thing that
  stops it, a check before a sentence, and each new plan reads what earlier tasks learned. See
  [Learning from mistakes](learning-from-mistakes.md).

## Two workflows, start to finish

What you type, and what runs. Amber is where Quorum stops for you; everything else goes on by itself.

**A feature: chart it, research it, build it.** `/quorum:map` charts an idea too big for one task, and
`/quorum:map <slug>` settles one decision per session. Then `/quorum:run --map <slug>` takes each task through
every stage.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/workflow-feature-dark.svg">
    <img src="../assets/workflow-feature-light.svg" alt="Animation: a feature from a map to a merged task. /quorum:map charts 6 decision tickets and starts research; one ticket per session, you decide each, and tasks.md is written and approved. /quorum:run --map then takes task 1 through the plan, the build, the early blind test, two review rounds, the blind test and the proof, to a drafted PR." width="880">
  </picture>
</p>

```
/quorum:map Let regional managers run their own weekly reports   # destination, tickets, research
/quorum:map regional-reporting                                   # one decision per session, then tasks.md
/quorum:run --map regional-reporting                             # the next ready task, through every stage
```

**A bug fix: reproduce it, fix it, prove it.** One command. A LOW bug takes the fast path, with no plan round, but
keeps every check: the reproduction becomes the first one, and the task isn't done until the proof shows it fixed.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/workflow-bug-dark.svg">
    <img src="../assets/workflow-bug-light.svg" alt="Animation: a bug fix with /quorum:run --bug --fast. The reproduction becomes check 1, failing without the fix. The builder writes the regression test first, then the fix; review sends back the same crash elsewhere, and round 2 converges. The proof shows Bug: VERIFIED, the PR is drafted, and /quorum:retro turns the lesson into a rule." width="880">
  </picture>
</p>

```
/quorum:run --bug --fast summary crashes on an empty data file
```

## A task, stage by stage

A task moves through stages 0 to 8, and each stage catches defects the others miss. Here a task on the repo's
fixture app carries two planted bugs; a red stage is one sending the work back:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/stages-dark.svg">
    <img src="../assets/stages-light.svg" alt="Animation: one task with two planted bugs moving through the stages. Plan review catches a duplicated loader, review round 1 catches an export that ignores DATA_FILE, and the blind test catches a CSV row split by a comma; each goes back and is fixed, and the task waits at the human gate." width="880">
  </picture>
</p>

Each agent runs on one of five models, and every agent in the diagrams below carries that model's badge. Why
each group gets the model it does, and how to change it: [Models](#models).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/model-groups-dark.svg">
    <img src="../assets/model-groups-light.svg" alt="The model each agent runs on, the badge on each agent in Quorum's diagrams. D, Deciding: the agents judge what ships, which findings get fixed and whether the work is done; a weaker model here misses bugs, so your session's model is recommended; the code reviewer, security reviewer, verifier-voter, and spec reviewer as the Feasibility Critic; setting reviewer_model. 2, Second opinion: each answers one narrow question against a named rule, path list or cited page, and a decider weighs each answer, so the strongest model below your session's is recommended; the pattern, docs and accessibility auditors, the source verifier, and the spec reviewer as the Spec Improver; setting standard_model. H, Helper: they summarize and sort what the other agents found and judge nothing new, so the fastest model is recommended; the friction triager and PR writer; setting helper_model. W, Worker: the builder writes the code an approved plan or a review's findings describe, and reviewers and the prover check it, so the strongest model below your session's is recommended; from the second review round on, its fixes run on your session's model; setting worker_model, and mechanical_model can take a large plan's mechanical steps. S, Session: they research, plan, prove, and try the build as a new user, and always run on your session's model without being asked; the researcher, planner, prover and blind user; no setting. The first task in a repo asks for D, 2, W and H once, and .claude/quorum.json remembers them; --models asks again; model_overrides moves one agent out of its group." width="880">
  </picture>
</p>

Each band below is a command, and the chips are the agents it starts, with when each one runs underneath. No agent
sees the conversation that produced the code. The [Agents](reference.md#agents) table lists each one, and
[Files each agent leaves](reference.md#files-each-agent-leaves) what it writes in `.tasks/`.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/agent-map-dark.svg">
    <img src="../assets/agent-map-light.svg" alt="Agent map. Bootstrap writes CLAUDE.md's Verification Commands, REVIEW.md, and the check script. Spec and eval: researcher (MEDIUM/HIGH, or on any tier when you pick it), then the spec, linted and every check tried once, then two spec reviewers in parallel; --bug reproduces the bug first, --deep-research uses lensed researchers instead, and --from-ticket starts the spec from a ticket. Plan: the planner writes plan.md, also drawn as plan.html and in the dashboard's Plan tab, the same reviewers as the review loop check it in plan mode, the voter drops false alarms, the planner revises up to twice, and you approve it, revise it, or change the spec. Build: builder, test first and with the checks locked, then prover; with --worktree, in the task's own git worktree, and for a plan of 4 or more steps, a builder per step. From the build to the review loop, a MEDIUM or HIGH task gets the early blind test first. Review loop: up to five reviewers in parallel by tier and by what changed, then the verifier-voter; surviving IMPORTANT findings go to the builder and back into review, and after round 3 the task halts for a redesign. Security and blind test (MEDIUM/HIGH): security reviewer, blind user, live accessibility check, friction triager (CAUSED-LOW friction becomes a follow-up), prover; blockers go back to the review loop; its early run, before review, is the blind user and the triage only. Human gate: you review MEDIUM and HIGH tasks, then the end gate: merge into the local default branch, draft a PR (pr-writer, citing each requirement's verdict), or stop. Apart from the stages, review any diff with /quorum:review: the review loop's reviewers by tier, plus security for HIGH (and MEDIUM with security_on_medium), then the verifier-voter, one round, with no task needed; --fix hands the kept findings to the builder, and --comment posts them as a GitHub review after you approve. Research a question, also apart from the stages, with /quorum:research: researchers through four lenses (repo, docs, alternatives, counter) in parallel, then quorum-research-check, the source-verifier, and research.md with viability and candidate tasks, creating no task. Map a large effort, also apart from the stages, with /quorum:map: grilling rounds for the destination and then breadth-first, a researcher per research ticket (deep research for weighty ones), quorum-map check, and tasks.md once the map is cleared; then one ticket per run, with a facts-only researcher before a code question and the spec-reviewer's decision check before it's recorded, where only you answer grilling and prototype tickets; then the map-mode reviewers (architecture, patterns, security for HIGH) and the verifier-voter on the breakdown, and spec-and-eval --from-map for each task once its blockers merge. The band notes that it plans only: a hook blocks building. Each agent carries a badge for the model it runs on: D for the deciding model (the code, security and spec reviewers as the Feasibility Critic, the voter), 2 for the second-opinion model (the pattern, docs and accessibility auditors, the source verifier, the Spec Improver), H for the helper model (the friction triager and the PR writer), W for the worker model (the builder; the review loop's builder carries W and S, the worker model in round 1 and your session's from round 2), and S for your session's model (the researchers, planner, prover and blind user); the review-any-diff and map-mode reviewer chips carry both D and 2. A legend line names the four, and notes that model_overrides can move one agent. A last line notes that /quorum:run follows stages 1 to 8 in order by itself, stopping only where you decide." width="880">
  </picture>
</p>

**How a task ends.** A finished MEDIUM or HIGH task waits for your review. `/quorum:run` then asks the
end gate: merge the task into the local default branch, draft a PR, or stop. It is always asked, and `--yes` never
picks the merge. When a review cited a learned rule, the end gate also shows it and asks whether it was wrong here; see [Learning from mistakes](learning-from-mistakes.md). A merge passes `quorum-branch merge`'s checks and `verify-completion.sh` on the default branch before
the task is `MERGED`; a drafted PR is opened only when you say yes to its description, and is yours to merge.
`quorum-state sweep` marks it `MERGED` once it lands. See [the local merge](reference.md#local-merge).

**The checks run on what changed, until the end.** Rerunning a whole suite after every edit costs time and proves
little, so each run before the final proof runs only the tests the task's changes reach, when the repo's check
script has an affected-tests command (`/quorum:init-pipeline` offers one for nx, vitest and jest). The final proof
needs one pass of everything, and counts one already made on exactly the same files. With the `final_checks` option set to `ci`, it leaves that to the repo's CI instead.
[Known limits](guardrails.md#known-limits) says what each needs.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/check-scope-dark.svg">
    <img src="../assets/check-scope-light.svg" alt="Which runs of a task's checks run only what its changes reach, and which run everything. The builder while it works, the Stop hook when the builder or the session finishes (skipped when the tree already passed), the build proof (which reports the builder's pass without running it again) and each review round's fixes run only the tests the changes since the task's base commit reach, when the check script has a changed-scope command, and every other check in full. The final proof runs everything, unless everything already passed on exactly the same files, or final_checks is ci: then only what changed, and the pull request waits on CI. A local merge runs the whole script on the default branch, whatever the setting." width="880">
  </picture>
</p>

One round of the review loop: the reviewers check the code against the spec and the plan, and the voter drops false
alarms. The builder fixes each surviving bug class everywhere it appears. The next round looks at just its new lines.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/review-loop-dark.svg">
    <img src="../assets/review-loop-light.svg" alt="One round of the review loop: pick the diff range, run the reviewers in parallel by tier and by what changed, then the verifier-voter. With nothing IMPORTANT left, the task converges; otherwise the builder fixes each Pattern Category, until round 3 halts it for a redesign. Blind-test blockers enter at the builder." width="640">
  </picture>
</p>

### Later rounds

On a LOW or MEDIUM task, two reviewers check the fix first: the Logic & Edge-Case Hunter and, when the fix changes
something it covers, the Test Adequacy Hunter. Is each finding really answered, and did the fix break anything? When
they find nothing important, the round ends there. When they do, the other reviewers come back in the same round, so
one fix answers them all. A HIGH task, and a fix for a security finding, always get every reviewer who
raised a finding as well.

A plan's second round is smaller too. The logic, tests and security reviewers read the revised plan again, and the others
only when they raised a finding the first round kept. When the revision holds a change you asked for, every reviewer reads
it.

### What a blind test blocks on

CAUSED means the change made a fact wrong, missing or misleading, or made a step fail or impossible to find.

| Found | Sends the task back to review? | Can halt it? |
|---|---|---|
| Blockers, security and accessibility IMPORTANTs, CAUSED friction | Yes | Yes |
| CAUSED-LOW friction: caused by the change, but only reading comfort, and the goal was reached | No: it becomes a follow-up draft | No |
| RELATED, DATA-GAP and UNRELATED friction | No | No |

- The early blind test, after the build and before review round 1, never halts a task and isn't counted. The review
  loop fixes what it sends back, and round 1 then reviews the build and that fix together.
- `blind_runs` in the task's `state.md` counts the blind runs after review (the first is 1). The task halts when a
  run with `blind_runs` 2 or more still finds a blocking problem, unless all it finds is CAUSED friction on a MEDIUM
  task: then it [carries on once](#at-a-limit).
- When a blind run didn't reach its goal, nothing is CAUSED-LOW: such friction is CAUSED.

### At a limit

A task meets a limit at its last review round, and at its second blind test after review. A LOW or MEDIUM task then
carries on once, and the final summary says what it carried on past.

| Limit | What is left | What Quorum does |
|---|---|---|
| Last review round | Important findings | One more fix, checked once by the reviewers who raised them and the Logic & Edge-Case Hunter |
| Second blind test, goal reached | CAUSED friction that is only wording | One fix, checked once by the docs auditor and the Logic & Edge-Case Hunter. No third blind test |
| Second blind test, goal reached | Other CAUSED friction | Saved for later, with a follow-up draft, and named first in the summary |

It still halts, with a post-mortem and two redesign options, when that check finds something important, and at once for:

- a HIGH task;
- a blocker, a goal not reached, or a security or accessibility finding;
- a review limit reached a second time in one task;
- any task, with `stop_at_limit` on ([Configuration](reference.md#configuration)).

The final proof runs either way, and your review still comes before a merge.

## Risk tiers

`/quorum:spec-and-eval` asks "what happens to the user or system if this breaks?" and picks a tier, which you
confirm. The tier decides how many layers the task gets. When in doubt between two tiers, Quorum picks the higher one.

| Tier | For | What it adds |
|---|---|---|
| LOW | Changes a user can't reach: docs and copy, tests, internal refactors covered by existing tests, code behind an off-by-default flag. Also a [small visible change](#small-visible-changes) or a [small crash fix](#small-crash-fixes) | Two spec reviewers. One plan reviewer and one code reviewer, plus one for each of tests, UI or docs it touches. Research only with `--research`, or when you pick it at the spec. No security pass, no blind test, and no human line review if green |
| MEDIUM | Anything else a user can see or run: a new or changed command, flag, endpoint, page or output format | Research. Four to six plan reviewers, and three to five code reviewers. A blind test with live accessibility checks and friction triage. A focused human review. A security pass only with `security_on_medium` |
| HIGH | Data, money or security: auth, money, deleting, overwriting or migrating data, security boundaries, core state machines, build pipelines | Everything MEDIUM gets, plus the security reviewer on the plan, a blocking security pass, and a human architectural sign-off |

`/quorum:run --fast` is for LOW tasks only. It drops the spec reviewers and the plan round, and keeps the checks, a
code review and the proof.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/risk-tiers-dark.svg">
    <img src="../assets/risk-tiers-light.svg" alt="Risk tiers: what LOW, MEDIUM and HIGH tasks each get, and the fast path for LOW. The table above lists the same facts." width="880">
  </picture>
</p>

### Small visible changes

A new label or one more line of output doesn't need a blind test and five reviewers. A visible change counts as LOW when
it only changes how something existing looks or reads, touches at most three files besides tests and docs, and touches
no **risky path**.

You decide which paths are risky, once per repo. The first time it matters, Quorum shows you a list to start from
(sign-in, permissions, payments, prices, stored data, deployment) and saves what you approve as `risky_paths` in
`.claude/quorum.json`. Until you approve one, no visible change counts as small.

The list decides twice: on the files Quorum expects to change, and in every review round on the files that really
changed. If a risky one turns up, the task becomes MEDIUM and gets everything a MEDIUM task gets from there on.

### Small crash fixes

A bug fix that only turns a crash into the result you expected is LOW too, when it touches at most three files besides
tests and docs. It doesn't need an approved list of risky paths. If you have one and the fix touches a path on it, the
fix is MEDIUM, and a crash in sign-in, payments or stored data is still HIGH.

## Where Quorum asks you

Quorum asks you only for decisions, and asks them in **grilling rounds**. A round holds every question it can ask
now, in one message, each asking one decision in plain words, with the recommended answer first and what each option
does, as [`asking.md`](../skills/pipeline-laws/asking.md) says. It looks facts up rather than asking, never asks
again what you or a map already decided, and holds a question that depends on an open one for the next round.

[It stops for](running-a-task.md#one-command-quorumrun) lists when each round comes. Rounds also come after
research, to confirm each assumption before it goes into a spec as fact; on a spec-review finding only you can
settle; when choosing a redesign for a halted task; and throughout a map.

Building, reviewing and proving never stop to ask, with two exceptions, and `--yes` never answers either: the build
finds the main working tree busy (`quorum-branch start` exits 5) and asks whether to use a worktree, switch anyway,
or stop; and during `/quorum:run`, a [note](running-a-task.md#steering-a-run-with-a-note) that would change the spec
asks Keep as a note or Change the spec. `--yes` takes the recommended answers and lists them, but a HIGH tier, a ticket's requirements, a map's
grilling and prototype tickets, the busy-tree question, a note's spec-change question and the run's end gate still
need you, and `--yes` never picks the merge. The
`grilling` skill also works on its own: ask Claude to grill you on a plan.

## Models

Models change often, so Quorum names none. The first task in a repo asks for four choices, from the models Claude
Code offers at that moment:

- **Deciding** (the code, security and spec reviewers as the Feasibility Critic, and the voter) judge what ships,
  so your session's model is recommended.
- **Second opinion** (the pattern, docs and accessibility auditors, the source verifier, and the spec reviewer as
  the Spec Improver) each answer one narrow question against a named rule, path list or cited page, for a decider
  to weigh, so the strongest model below your session's is recommended.
- **Worker** (the builder) writes the code that an approved plan or a review's findings already describe, and
  reviewers and the prover check what it writes, so the strongest model below your session's is recommended. Not
  the fastest: the cheapest models take far more turns on multi-step work, and a build that needs another review
  round costs more than it saved. From the second review round on, the builder's fixes run on your session's
  model, since the worker model has had its try at that code. When a plan of 4 or more steps is built a step at a
  time, a step the plan marks mechanical runs on `mechanical_model` if you set it.
- **Helpers** (the friction triager and the PR writer) only summarize and sort, so the fastest model is recommended.

The researcher, planner, prover and blind user always use your session's model. One agent can be pulled out of its group
with the `model_overrides` setting, which is never asked for. Where the choices are stored and how to change them:
[Choosing models](reference.md#choosing-models).

### Which model runs at each stage

**Deciding**, **Second opinion**, **Worker** and **Helper** are the four choices above. **Session** is your session's
model, whatever you chose. A `model_overrides` pair beats the group shown for that agent.

| Stage of `/quorum:run` | Agent | Model |
|---|---|---|
| Spec | `researcher` (MEDIUM and HIGH, or when you pick research) | Session |
| | `source-verifier` (with `--deep-research`) | Second opinion |
| | `spec-reviewer` as the Feasibility Critic | Deciding |
| | `spec-reviewer` as the Spec Improver | Second opinion |
| Plan | `planner` | Session |
| | `code-reviewer`: logic, architecture, tests | Deciding |
| | `pattern-auditor`, `docs-auditor`, `a11y-auditor` | Second opinion |
| | `security-reviewer` (HIGH) | Deciding |
| | `verifier-voter` | Deciding |
| Build | `builder` | Worker; a mechanical step of a large plan, `mechanical_model` when set |
| | `prover` | Session |
| Simplify | none: the session does it | Session |
| Early blind test (MEDIUM and HIGH) | `blind-user` | Session |
| | `friction-triager` | Helper |
| Review loop | `code-reviewer`: logic, architecture, tests | Deciding |
| | `docs-auditor` (when the range changes docs), `a11y-auditor` (UI changes) | Second opinion |
| | `verifier-voter` | Deciding |
| | `builder` fixing pending findings or round 1's kept findings | Worker |
| | `builder` fixing round 2's kept findings or later | Session |
| | `prover` for a LOW task's proof | Session |
| Blind test (MEDIUM and HIGH) | `security-reviewer` (HIGH, or MEDIUM with `security_on_medium`) | Deciding |
| | `blind-user` | Session |
| | `a11y-tester` (UI changes) | Second opinion |
| | `friction-triager` | Helper |
| | `prover` | Session |
| End gate | `pr-writer` (when you choose a PR) | Helper |
| | `prover` (a re-proof, or the check on a merged base) | Session |

The commands outside a run use the same groups:

| Command | Deciding | Second opinion | Worker | Helper | Session |
|---|---|---|---|---|---|
| `/quorum:review` | code reviewers, security reviewer, voter | docs and accessibility auditors | `builder` with `--fix` | none | none |
| `/quorum:research` | none | `source-verifier` | none | none | the researchers |
| `/quorum:map` | `spec-reviewer` checking a decision, the code and security reviewers on the breakdown, the voter | `pattern-auditor` on the breakdown | none | none | the researchers |

`/quorum:research` asks only for the second-opinion model, and `/quorum:map` only for the deciding and
second-opinion models. A map has no `state.md`, so its answers are kept only in `.claude/quorum.json`.

**To see what actually ran,** open the dashboard's Spend section: it names the four choices and warns, per group,
when an agent ran on a model the task didn't choose. The builder is left out of that warning, because its fixes
from round 2 on run on your session's model by design. `quorum-usage` lists each agent's models and tokens from
[`usage.tsv`](reference.md#usagetsv).

## What it sets up in your repo

The plugin never hardcodes a test command; it reads them from these files.

```
your-repo/
├── CLAUDE.md                      # + "## Verification Commands" and a link to REVIEW.md
├── REVIEW.md                      # review rules, failure modes for your stack, paths to skip, learned rules
├── .claude/
│   ├── hooks/verify-completion.sh # your fast checks: typecheck, lint, unit tests (only what changed, mid-task)
│   └── quorum.json                # remembered model choices, pattern rules, per-repo overrides
└── .tasks/                        # always gitignored
    ├── <slug>/                    # a task
    │   ├── rd.md                  # requirements, non-goals, risk tier, rollback plan
    │   ├── eval.md                # runnable pass/fail checks
    │   ├── plan.md                # approved before building
    │   ├── research.md            # when the task has research
    │   ├── decisions.md           # a task from a map: the decisions it rests on
    │   ├── ticket.md              # with --from-ticket: a snapshot of the ticket, as quoted data
    │   ├── mockup.html            # UI tasks only
    │   └── state.md               # status, round, SHAs, pending findings, models, the PR once opened
    ├── map-<slug>/                # a map: map.md, tickets/, research/, review/, tasks.md
    ├── research-<slug>/           # a standalone research
    ├── review-<id>/               # a standalone review
    └── retro-<date>/              # a retro
```
