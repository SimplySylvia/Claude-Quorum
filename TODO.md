# TODO

Feature work to come back to, most valuable first. Items 0 to 3, 11, and 12 finish work already shipped; the rest are
sketches. Each item says why it matters, which mostly comes from comparing Quorum with the plugins people use for
the same job, from two audits on 2026-11-10:

- **Superpowers 7.0.2.** It's a set of working habits that start by themselves in any session, where Quorum is a
  pipeline whose gates are enforced by hooks and agents. Take the habits that help a build go right the first time;
  keep the gates.
- **The rest of the field:** spec-kit 1.4.0, OpenSpec 1.17.0, GSD (gsd-core 1.20.1), BMAD 6.12.4, Compound
  Engineering 3.37.1, ECC 2.2.3, elephant-goldfish 0.1.1, QualityLayer 13.0.1 (from its docs; the source is
  encrypted), and Anthropic's `code-review`, `pr-review-toolkit`, `feature-dev`, `security-guidance`, and `hookify`.
  Almost all of them enforce their process with instructions only; Quorum's blocking hooks, voter, blind user,
  accessibility checks, approved lessons, and dashboard have no open-source equal. Their most common complaint is
  token and context cost, so prefer a lens inside an existing agent, or a script, to a new agent.

A third audit, on 2026-12-17, read gstack 1.112.1.0, pstack 0.15.51, mattpocock/skills 1.3.2 and AStack. Section 16
has what it found and the items it adds, most valuable first. Some of them add to sections 4, 5, 6 and 15.

## Up next: two handed-off maps

Two maps are cleared and handed off, and their tasks are waiting. Work them in this order, one at a time:

1. **Done:** `plan-page-mockup-fidelity` and `plan-chart-arrows` brought the plan page to the signed-off mockup, and
   both are merged. Their follow-ups are in section 10.
2. **Map `dashboard-live`** (18 tasks): the dashboard's stage rail, badge, Next and live agents, then Desktop.
   Tasks 1-12 are the terminal work and ship as their own release before task 13, the first Desktop task, starts.
   Start with `/quorum:run --map dashboard-live`.
3. **Map `decision-surface`** (8 tasks): the decision record in the plan, the Plan tab and plan.html. Start with
   `/quorum:run --map decision-surface` once `dashboard-live` is done.

`quorum-map --map <slug> tasks` shows which tasks are ready.

## 0. A dashboard screenshot that shows Spend

The 0.5.0 screenshots come from `assets/src/dashboard-demo.sh`, which starts no agents, so they don't show the
pane's **Spend** section (it counts agents that really ran in the session). Next time the screenshots are retaken,
take the review one during a real `/quorum:run` on a bootstrapped copy of `tests/e2e/sales-app`, and add Spend to
its alt text. Open it with `--plugin-dir` and the installed Quorum disabled, so the round cap is the default 3.

## 1. `/quorum:review`: what's left

The command itself shipped in 0.5.0. Still to do:

- **Reviews still running in another session.** The dashboard can't tell a live session from a dead one, so such a
  review shows as "running elsewhere or interrupted" until that session runs another Quorum command. If Claude Code
  ever lists live sessions, check against that.
- **The dashboard screenshots:** see item 0; add one of a review.
- **A `--comment` eval** against a fake `gh` (`review-standalone-finds-bug` passed on 2026-11-10).

## 2. `/quorum:run`: what's left

The command shipped in 0.5.0, with each stage's instructions moved to `steps.md` so `run`
and the stage commands share them. Still to do:

- **A doubled notification at a question.** The dashboard announces a run's stops, a question dialog among them.
  In the real run of map `release-0-13` (its task 11), check whether Claude Code also notifies at a question
  dialog; if it does, the dashboard's message there drops to a toast.
- **Context length.** A whole MEDIUM task is long for one conversation. Measure one with the Spend section and the
  transcript size, and see whether the chat rule (one line per stage) is enough. If it isn't, item 5 is the fix.

## 3. Worktrees: what's left

A worktree per task shipped in 0.9.0. A real headless `/quorum:run --worktree` on `tests/e2e/sales-app` reached
`READY` inside the worktree with the main working tree untouched, and the `run-worktree-fallback` and
`run-worktree-second-task` evals pass (2026-11-10). Still to do:

- **Fewer refused commands.** In the real run, Claude Code refused 11 compound Bash commands in the worktree that it
  couldn't show stay inside it; the model split them and went on, at the cost of turns. The stages now ask for one
  simple command per call. Count the refusals again on the next real run.
- **An eval that enters the worktree.** Evals never offer `EnterWorktree`, so only the fallback has an eval; the
  path through the worktree was checked by hand.
- **Blind tests side by side** can clash on the dev server's port. Pass a free port through the start command, or
  note it in `CLAUDE.md`.
- **Lessons reach a worktree late.** `/quorum:codify-lesson` writes the main working tree's `REVIEW.md`; a task's
  worktree reads its own committed copy.
- **One session per task, a known limit.** Each Claude Code session now has its own active-task pointer, so the
  limit applies only when two sessions take the same task in one working tree: they share the Stop hook's
  `stop_blocks` count, the check-file guard, the blind-test marker and agents' `Report file:` paths. Locks and
  claims were ruled out, so the guide says to keep one session per task:
  [Working two tasks at once](guides/running-a-task.md#parallel-work).

## 4. Proof that Quorum helps: a baseline and a public benchmark

Superpowers tests each skill by first running an agent without it, and its release notes give the numbers ("found
the conflict 8 of 8 times"). `evals/run.sh` passes `--ablation none`, so a case runs only with the plugin unless it's
given `--ablation with-without`, which adds a no-plugin arm and reports the score delta. Of the peers, only
Superpowers and Compound Engineering measure against a baseline, so this is an edge worth having.

- **More baseline cases.** `baseline-done-with-failing-check` measures the Stop hook with `--ablation with-without`
  (see CONTRIBUTING). The agent cases can't be baselines: they name a Quorum agent, which the no-plugin arm doesn't
  have, and Quorum's commands are user-only, so a shared prompt never reaches the reviewers or the voter. More
  baselines fit what fires unasked: the check lock (a session that weakens a test to pass), the secret guard, the
  map guard. Rerun the baseline for each release that changes a hook, and put the delta in the CHANGELOG.
- **SWE-bench Verified.** Plain Claude Code, `/quorum:run --yes --fast`, and `/quorum:run --yes` on the same model
  and the same random subset (a 10-task pilot, then 50), scored by the hidden tests. Report the false-done rate
  (success claimed while hidden tests fail) beside resolve rate, regressions (PASS_TO_PASS), and cost per solved task.
- **The public benchmark.** Run Quorum's review and Anthropic's `code-review` on real bugs: bug-fix commits from
  open-source repos, reverted, so the right answer is known (planted bugs are ours, so they're easy to argue with).
  Publish how many real bugs each finds, how many false alarms it raises, and what it costs in tokens (the
  dashboard's Spend section now counts them). It's Quorum's own "proof before done" applied to its claims, and the
  strongest argument a README can make.

## 5. Large plans: what's left

A plan of 4 or more steps is built a step at a time, with a checkpoint per step, and mechanical steps can use a
cheaper model. Still to do:

- **Independent steps in parallel.** GSD and Compound Engineering both run independent units as waves of fresh
  workers, each in its own worktree, after checking the units don't touch the same files. Worth it once the
  slices have had a real run on a large task.
- **Measure it.** Compare one MEDIUM task's context and cost built whole and in slices, with the Spend section.

## 6. Review lenses chosen by the diff

The peers' reviewer lists cover kinds of defect Quorum's six don't name. Add them as lenses that a reviewer turns on
when the diff calls for them, not as new agents, since agent count is what peers' users complain about most.

- **Data migrations, API contracts, and performance and concurrency** (Compound Engineering's conditional reviewers),
  in the Architecture, Security & Drift Hunter, turned on by migrations, public API files, or hot paths in the diff.
- **A second opinion from another vendor's model** for HIGH tasks, as an option: an adversarial pass through Codex or
  Gemini when its CLI is installed, with findings going through the same voter (Compound Engineering, GSD,
  QualityLayer, ECC). It catches what a single model family is blind to.

## 7. CI mode

A GitHub Action that runs `/quorum:review` headless (`claude -p`) on each PR and posts the kept findings, with the
repo's `REVIEW.md`. Pairs with item 1: the same reviewers and voter, on every PR, with no one remembering to run
them. Superpowers' gates are instructions to the model, so it can't do this; Quorum's are agents and scripts. Needs
the `github-actions` hardening rules (pinned actions, least-privilege token, no script injection from PR titles).

## 8. After the PR, and changing a spec

Quorum ends at the drafted PR, or at a local merge you choose at the run's end gate. Peers follow it further, and
let a spec change without starting over.

- **Answer review comments and watch CI.** `/quorum:pr-followup` reads the PR's new comments and CI failures, sorts
  them like review findings (the voter decides which are real), has the builder fix the kept ones under the Stop
  hook, and shows the user the commits; it pushes only after a yes, and stops after 3 CI attempts (Compound
  Engineering's `resolve-pr-feedback` and `babysit-pr`, QualityLayer's `pr watch`).
- **Revise a spec in place.** `spec-and-eval --revise <slug>` changes `rd.md` and `eval.md` for a task that isn't
  halted, reruns the spec reviewers on the change, and marks the plan for review again. `--redesign` only starts
  over after a halt. Hard-to-update specs are spec-kit's most upvoted issue (#1191).

## 9. `/quorum:diagnose`

When a task halts, escalates, or costs more than expected, the post-mortem says what the review loop saw, not why
the session went that way. Superpowers' `diagnosing-superpowers` reads the session's transcripts and reports what
happened, with a `path:line` citation for every finding. A Quorum version would read the transcripts plus
`.tasks/<slug>/` (the state log, the rounds, the votes) and answer: which agent repeated work, which finding came
back and why, where the tokens went (alongside the dashboard's Spend). Read-only, and it never sends anything
anywhere.

## 10. Smaller follow-ups from this release

- **Spend per round, kept.** The Spend section only covers agents since the last command, in this session. Keeping
  per-round totals in `state.md` would need the dashboard to write `.tasks/`, which it deliberately never does;
  find another way (a skill step that asks the dashboard for its totals?) or leave it.
- **Context warnings.** GSD, ECC, and QualityLayer warn when the session's context runs low, and show cost per stage.
  The dashboard could show both, and warn in the band before a long stage starts.
- **Evals for this release.** A case where `spec-and-eval` asks the model questions with options from the Agent
  tool and records both in `state.md`; a case where a configured `reviewer_model` skips the question; a case where
  the voter rescores a low-confidence finding after checking it. These make real model calls, so they weren't run
  as part of the change.
- **Agents writing their own reports: a live run is owed on the Mac.** A live run, in which a Quorum agent Writes
  its own Report file (and the report hook asks once, then saves a reply with a `.from-reply` marker), is owed on the
  Mac before the `release-fixes` map is pushed. This machine can't run `claude plugin eval`, so only synthetic hook
  inputs have tested it.
- **One-line hand-backs: a live run is owed on the Mac.** A live run, in which a Quorum agent Writes its report and
  gives a one-line hand-back (its status line, ` · ` and the path) and a step reads the file and checks it with
  `quorum-report-check`, is owed on the Mac before the `release-fixes` map is pushed. It should also show that the
  builder wait's `.last-stop` check passes on the first try. This machine can't run `claude plugin eval`, so only
  the helper's tests and the steps' text checks have tested it.
- **The researcher's research-folder rule is unanchored.** `hooks/protect-checks.sh` allows the researcher's Write
  to any path matching `*/.tasks/*/research/*`, and a case-glob `*` matches across `/`, so an absolute path with a
  `.tasks/<x>/research/` in it is allowed inside or outside the repo. Match the root-relative path from `report_rel`
  instead.
- **`quorum-report-check` reports one problem per run.** `bad()` (`bin/quorum-report-check:133`) exits on the first
  failure, as requirement 4 of `one-line-handbacks` asks, so a report with several problems takes several runs to
  fix. Consider listing every problem found, still one per line.
- **A bulleted finding isn't named.** A finding written as `- [IMPORTANT] ...` fails the Summary count check
  (`bin/quorum-report-check:215-217`) with "the file holds 0 IMPORTANT", without pointing at the bulleted line. Name
  the first line that holds a tag but doesn't start with it.
- **A bare hand-back with another file name isn't called one.** A `Summary: ... · /x/report.md` line in a file of
  another name reaches the Summary check (`bin/quorum-report-check:196`) and is rejected for what follows the
  PRE-EXISTING count. Say it looks like a bare hand-back.
- **`quorum-report-check --help` is dense.** One block covers all 12 kinds (`bin/quorum-report-check:21-67`); split
  it by kind, or let `--help <kind>` show one.
- **Lowercase or otherwise malformed finding tags are dropped silently.** `bin/quorum-findings:49` takes only the
  uppercase `[IMPORTANT]`, `[NIT]` and `[PRE-EXISTING]` at the start of a line, so `[important] lib/a.js:1 x` under
  `Summary: 0 issues found.` passes (`bin/quorum-report-check:208-210`) and the review reads as clean. Older than
  `one-line-handbacks`. Name a line that holds a tag in another case or form, and say only uppercase tags count.
- **protect-checks' refusal doesn't say where "its own task" comes from.** "Its own task here: alpha" is resolved
  from the branch (`feat/<slug>`) through `quorum-active-task`; on a branch with no task it says only "no task of
  its own resolves here". Say the task comes from the branch, and how to set it.
- **protect-checks passes unreadable input in silence.** `hooks/protect-checks.sh:51` exits 0 with no output when
  the input isn't JSON, which a hand tester reads as "allowed". Claude Code always sends valid JSON, so it isn't a
  bypass; print one stderr line when the input doesn't parse.
- **protect-checks' header overstates the report rule.** `hooks/protect-checks.sh:32-33` should say that unreadable
  input, and a Write from the main session (no `agent_type`, which exits 0 silently by design, `:73`), are outside
  it, so a hand tester doesn't read silence as a passed check.
- **Plan page charts: show a cut label in full.** A chart arrow's label is cut at 24 code points, and its whole text
  is only in the pill's tooltip and in the chart's screen-reader lists. Add a visible "Show as text" toggle beside
  each chart that reveals those lists (no `style` attribute), and give a cut pill a keyboard focus stop that reaches
  its whole label. Both were raised by the plan-chart-arrows blind tests; the cut itself was the user's choice.
- **Plan page charts: a pill that covers its own short arrow.** On the demo, the "quotes every field" pill hides most
  of its arrow, which then reads as a bridge between two boxes. Pills are centred on their curve (requirement 7 of
  plan-chart-arrows), so a fix changes that rule: for example, widen the gap when the pill would cover most of it.
- **Plan page charts: Build waves text for implied arrows.** Build waves leaves out an arrow another dependency
  already implies, as the mockup does. Its text alternative and legend don't say so, and the waves list names no
  dependencies; only the step cards list them all. Say it in the legend or the description.
- **Plan page charts: width at 1440 px.** Each labelled arrow's gap reserves its whole pill, so the demo's How it
  works chart is 897 px wide and drawn at 0.82 scale, and its 11 px labels show at about 9 px. Measure the chart at
  the commit before plan-chart-arrows first; then weigh a shorter cut or less room beside each pill.
- **Plan page charts: a finer search for a pill's spot.** A pill tries seven spots on its curve (t = .2 to .8) before
  it settles across another arrow. A finer search, or sliding along the curve, may find a clear spot the seven miss.
- **Plan page: step links below the target size.** The step cards' "meets" requirement links are about 35 by 22 px,
  under WCAG 2.5.8's 24 px minimum, with too little spacing for its exception. Older than the chart work.
- **A faster bats suite.** The whole suite takes about 19 minutes in a row, mostly from about 130 cold starts of
  headless Chrome in `tests/bin/quorum-render-plan.bats`. Reuse one Chrome per file; `assets/src/run-bats.sh`
  already runs the suite in parallel where GNU parallel is installed.
- **claude.ai and the bin/ folder.** Claude Code 2.1.337's `plugin validate` warns that claude.ai refuses a plugin
  with files in `bin/`, though Claude Code loads it. CI's validate step lets that one warning through. To publish on
  claude.ai, move the helpers out of `bin/` and call them by path from every skill, agent and hook.
- **Evals for the shared writing rule.** `skills/pipeline-laws/writing.md` has no graded eval yet. The cases make real
  model calls, so they run on the Mac with `evals/run.sh --case <name> --runs 3`. Add three cases, each graded on
  what the agent writes, never on pinned wording:
  - a kept hedge: the pr-writer keeps "may have failed" or "not verified" at its strength;
  - a verbatim identifier with the finding format intact: the code-reviewer keeps a path or name as written, and its
    finding head and body labels still parse;
  - one meaning per term: the friction-triager or the prover uses "check" and "row" with the glossary's meanings.

## 11. Deep research: what's left

Deep research and `/quorum:research` shipped in 0.10.0. Still to do:

- **Measure it.** After a few tasks, compare `research_decision` against the cost: does deep research change
  decisions often enough to make it the default for HIGH?
- **Cost on the fixture app:** a `standard` run against today's single researcher.
- **Saved page copies.** hyperresearch checks each sentence against a copy saved at fetch time; Quorum's source
  verifier reopens the live page, which may have changed since.

## 12. Maps, grilling, and retro: what's left

`/quorum:map`, grilling, and `/quorum:retro` shipped in 0.11.0, from a comparison with Matt Pocock's skills
(mattpocock/skills, 2026-10-31): wayfinder, grilling, and retro. Still to do, after a few real maps:

- **The first chart's size.** Charting stops at 8 tickets so later ones don't go stale before early answers change
  them. Check whether real maps hit 8 and whether the fog graduated well, then keep it, make it a setting, or tie it
  to which questions are already sharp.
- **What the map's agents cost.** A code question's facts researcher and the decision check add two agents per
  ticket, and the hand-off review two to four. Measure how often each changes a decision; drop the ones that don't.
- **A tracker.** Wayfinder keeps its map on GitHub or Linear issues, so the frontier shows in the tracker's UI. Quorum
  keeps it in `.tasks/`; mirroring tickets to a tracker would let a team see and claim them.

## 13. Git is required: say so

Quorum stays on git (decided 2026-11-24, after `/quorum:research` on working without git or with a replacement:
`.tasks/research-agents-without-git/research.md`). Nothing installable replaces it, and Claude Code's checkpoints
miss most of what Quorum's agents change. But only `bin/quorum-branch` says a repository is needed; the setup stage
and the docs don't. Two small follow-ups, the second after the first:

- **One check at the door.** A shared "is this a git repository with a commit" check with one message that says
  what to do (`git init` and a first commit), run by `/quorum:init-pipeline` and at the start of each stage that
  needs git, and the requirement stated in README and the guides. Tell "no git on PATH" from "not a repository"
  from "no commit yet". `quorum-active-task` already works without a repository; keep that for stages with no
  branch, such as `/quorum:research`.
- **No silent degrading when git fails mid-task.** The proof gate in `bin/quorum-state` skips its HEAD comparison,
  `hooks/secret-guard.sh` lets the command through unscanned, `quorum-files record` keeps the earlier list, and
  the dashboard shows a folder with no `.git` as a normal tree. Each should say so. The Stop hook's "a git error
  only turns the skip off" is the safe direction: leave it.
- **Read from the code, not run.** Before either, start a stage in a folder with no repository and with git off
  PATH, and note what really happens.

## 14. Later

- **The official marketplace.** `/quorum:review` exists now, so the first thing a new user tries works in any repo;
  submit once the worktrees release is out.
- **Specs that outlive the task.** OpenSpec merges each change's requirements into lasting per-capability specs,
  and each later change edits them with a delta. `pr-draft` could merge `rd.md` into a `specs/` folder, and
  `spec-and-eval` could read it first. Valuable, but a different shape of product; now that each requirement gets
  a verdict with evidence, those verdicts are what such a spec would record.
- **Other harnesses.** Superpowers runs in 15, spec-kit in 43, OpenSpec in 35, Compound Engineering in 14. Quorum's
  hooks and the dashboard are Claude Code features, so this means a reduced Quorum elsewhere (the laws,
  `/quorum:review`, and the voter): worth it only once the core is settled.

## 15. Context size

From a context audit on 2026-12-11. Across Nov 11–Dec 10, this repo's sessions used about 7.0B input tokens, and
68% of their requests were over 200K. The largest session ran 12 `/quorum:run` tasks one after another and used 2.5B
tokens, compacting only near 966K. Quorum's own fixed cost is small (about 2.4K tokens a request: the agents'
descriptions, three skills and the session-start laws). The cost is long sessions, and Quorum can help end them. Run
each item as its own task, in a fresh session.

- **A map run goes on to the next task in a fresh session.** Today `/quorum:run --map <map>` takes one task, and
  its end gate ends the run, so between tasks the user answers the end gate, then types `/clear` and the run again.
  A task's state is all in `.tasks/`, so a new session loses nothing. Decided with the user on 2026-12-11:
  1. **The opt-in is a choice at the end gate.** In a map run, when another task of the map would be ready once
     this one merges (`quorum-map --map <map> next-task`), the end gate adds "Merge, then start the next task in a
     fresh session" to its choices. The merge stays the user's choice, and for MEDIUM and HIGH the question still
     says the human review comes first. No setting.
  2. **The run leaves a `next` line.** Only after the merge check passes and the task is `MERGED`, the run writes
     `next: /quorum:run --map <map>` and the flags the user typed (`--worktree`, `--research` and the others, never
     `--switch-anyway`) to its run marker (`bin/quorum-run`), then ends its turn.
  3. **The dashboard goes on.** At the turn's end it reads that line, shows "Next task of map <map> in a fresh
     session · Cancel" for about 5 seconds, then runs `$.command.run({ command: 'clear' })` and the next
     `/quorum:run` the same way. `$.command.run` runs a built-in command as if typed, once the session is idle, and
     the mod keeps running across a `/clear` (the session goes on under a new id with no `session.start`).
  4. **It never goes on** after a halt, an escalation, a failed or unfinished merge check, a PR draft, a stop, or
     when no task is ready: then the usual summary.
  5. **Fallback.** Where `$.command.run` refuses (an older Claude Code, a surface that doesn't allow it), Next fills
     `/clear` instead; after the clear, Next shows the real command.
  6. **Also:** outside a map, when a task has ended and the context is over about 150K (`$.session.usage()`, which
     costs nothing), Next fills `/clear`. Between stages with a large context, a Compact button calls
     `$.session.compact({ instructions })` with the slug, the status, the open findings and the next stage (it
     rejects while a turn runs).

  Check first, live in the terminal and in Desktop's Code tab, that `$.command.run` runs `clear` and then a plugin
  command, and that the mod keeps its state across the clear. Use the autopilot words of map `dashboard-live` task
  7 (decision 13) for the countdown, not new ones. Touches `skills/run/SKILL.md` (the end gate and section 4),
  `bin/quorum-run`, `hooks/dashboard/register.tsx` and `run.ts`, the dashboard's tests and the pane width check,
  and a changelog fragment.
  Request:
  `/quorum:run A map run goes on to the next task in a fresh session (TODO.md section 15, first item)`
- **Read less of the stage steps.** A full run reads about 40K tokens of instructions into the main session
  (`skills/run/SKILL.md` and each stage's `steps.md`), and they are sent again on every later request. Two cuts,
  about 6-7K a run: the "Reports" paragraph (2,051 characters, the same in the steps of spec-and-eval, plan, build,
  review-loop, blind-test, pr-draft and research, and in `skills/map/SKILL.md` and `skills/review/SKILL.md`) moves to
  one shared file each stage reads once; and the sections that only sometimes apply move to their own files, read
  when they do: spec-and-eval's "From a ticket" (about 1.7K tokens), "From a map", "A bug fix" and "Redesign", and
  blind-test's "Early run". Keep the links that point at them (`#from-a-ticket` and the others in
  `skills/spec-and-eval/steps.md`) working, and check `tests/skills/steps.bats`, `bin/quorum-state`,
  `bin/quorum-simplify` and `hooks/dashboard/register.tsx`, which read the steps files.
  Request:
  `/quorum:run Read less of the stage steps (TODO.md section 15, second item)`

## 16. From gstack, pstack, skills and AStack

From an audit on 2026-12-17. Each repo was read at the commit named.

- **gstack** (garrytan/gstack 1.112.1.0, `7c20d31`): more than 60 role skills, generated from templates for more
  than a dozen hosts, with a large toolchain behind them. Its destructive-command guard is on by default; its
  routing and contract hooks are off by default, and the contract hook fails open. It tests its own parts against
  the plain model and publishes the results, the bad ones too.
- **pstack** (cursor/plugins 0.15.51, `21fd23b`): 60 short skills and 2 agents for Cursor: one router, 22 playbooks
  and 24 one-rule principles. It has no hooks, no state and no plan stage, on purpose.
- **skills** (mattpocock/skills 1.3.2, `0cf239c`): read before, for section 12. New since then: `diagnosing-bugs`,
  `writing-for-agents` and `implement-spec`.
- **AStack** (astack-tech/astack, `7a47343`): a TypeScript framework for AI apps, not a skill pack. Only its repo
  practices apply here: a real-model test run on a schedule, and generated docs that fail CI when they drift.

**What Quorum keeps.** None of the four blocks "done" on a failing check. pstack's `correct` and skills' `retro`
reach the same ladder as `/quorum:codify-lesson` (a check before a sentence), with nothing that makes an agent
follow it. skills' own docs say of its build skill that when nobody agrees where the tests go, the run becomes
"just write the code" and "nothing warns you". Quorum's hooks, voter, blind user, proof and requirement verdicts
stay as they are.

**What gstack measured, and what it means here.** The numbers are gstack's own, from its README and
`docs/inventory.md`:

- Its review panel caught 71 of 90 planted bugs against 38 of 90 for one plain review prompt, on Claude Opus 5.5,
  at about 2.4 times the cost. Several reviewers find more than one.
- The same panel was not shown to beat two plain reads plus a reviewer on another vendor's model, at the same cost.
  That is the arm a review benchmark has to beat, not "no plugin".
- A second vendor's reviewer, added to two plain reads, found 14.4 points more. It supports section 6's second item.
- On 12 tasks the plain model already solved, the whole shipping workflow matched it 12 of 12 at 7.4 to 11 times
  the cost. Ceremony on easy tasks buys nothing: it supports the risk tiers and `--fast`.
- Its ledger of parts: 1 helps, 1 has no effect, 69 are untested. Quorum has no such ledger at all.

The three things these repos do better than Quorum: they measure their own parts and cut them, they hold prompt
size under a test, and they hand a script the claims a model would otherwise judge. The items follow from those.
Run each as its own task.

1. **A script lists the checks a diff weakens.** `protect-checks` locks the check script, CI and the configs, but a
   test file must stay editable. So the Logic & Edge-Case Hunter's "A check weakened inline" lens is the only guard
   there, and it works from reading the whole diff. Give it a list. A helper (`quorum-findings gates <range>`, or
   its own script) prints one line for each hunk that adds a skip or focus marker (`.skip`, `.only`, `xit`,
   `@pytest.mark.skip`, `#[ignore]`, `t.Skip(`, `@Disabled`), removes a test function, adds a lint-ignore comment,
   or changes a snapshot whose test file has no hunk in the range. It judges nothing. `quorum-review-brief` puts
   the list in the reviewer's prompt, and the lens answers one question for each line: does this hide the failure
   the check was there for? The PR draft lists the ones kept, with the reason, under "Check edits". It runs on every
   tier and the fast path. From gstack's `review/gate-integrity.md` and `gstack-gate-diff`. Add a row to the
   `reviewer-lens-weakened-check` eval for an added `.skip`.
   Request:
   `/quorum:run A script lists the checks a diff weakens (TODO.md section 16, item 1)`
2. **An evidence ledger for Quorum's own parts** (adds to section 4). One row for each agent, each reviewer persona
   and lens, each guard and each stage: what it reads per run, its status (helps, no effect, hurts, untested with a
   dated plan, or safety), and the eval or run that shows it. A script fails when a part has no row, the way
   `evals/changed.sh` already maps cases to parts. A part that stays "no effect" is cut, and the cut is recorded.
   From gstack's `docs/inventory.md` and `docs/cut-skills.md`. Two parts:
   - **A hit rate per reviewer, from data Quorum keeps.** `quorum-findings raised-by` already names the reviewers
     behind each kept finding, and `usage.tsv` what each agent spent. Report, for each agent or persona and tier:
     runs, kept findings, tokens. `/quorum:retro` reads it for its "a reviewer that never finds anything at this
     tier" row, which today rests on the model's reading. Report only: gstack skips a specialist after 10 runs with
     no finding, never the security one; Quorum shows the number and leaves the setting to the user.
   - **A harder baseline.** Section 4's public benchmark gets a third arm: two plain review prompts at about the
     cost of Quorum's review, so the result says what the voter and the lenses add over reading twice.
3. **Evals on a schedule, in CI** (adds to section 4). Every run costs money, so CI runs none, and section 10 has
   live runs "owed on the Mac". A workflow of its own (`.github/workflows/evals.yml`) runs `evals/run.sh` weekly and
   on demand, with a case glob and a cost ceiling as inputs (`QUORUM_EVAL_MAX_COST`), the key in a repository
   secret, and the report uploaded. It never runs for a pull request from a fork. From AStack's
   `.github/workflows/e2e.yml`. Check first that `claude plugin eval` runs on a Linux runner: CI already installs
   Claude Code there for `plugin validate`. It needs the hardening rules section 7 names.
4. **Prompt size under a test** (adds to section 15). Three cuts, in this order:
   - **One-sentence agent descriptions.** The 15 agents' descriptions hold 6,370 characters, about 1.6K of the 2.4K
     tokens Quorum adds to every request of every session (section 15). A step starts each agent by name, so the
     description does no routing. Cut each to one sentence and its "Started by". Then run
     `nearmiss-no-auto-review-loop` and one agent case.
   - **A ceiling per file.** `tests/skills/steps.bats` already caps `writing.md` at 6,600 bytes. Do the same from a
     table (`tests/skills/budget.tsv`: a file and its ceiling in bytes) for each `SKILL.md`, `steps.md`, agent file
     and the session-start laws, with the descriptions' total as one row. Growing a file past its ceiling fails;
     raising a ceiling is an edit a reviewer sees. From gstack's `test/context-budget-ratchet.test.ts` and
     `docs/context-bill.md`.
   - **Prune by ablation,** after section 15's second item. For a paragraph that may change nothing, run the cases
     `evals/changed.sh` says reach it, with and without it, and remove it when the scores hold. First candidates,
     to test and not to cut on sight: the Report file paragraph (1,207 characters in each of 15 agents, while the
     step's prompt already carries the same order) and the `xcode-select` paragraph (11 agents). From pstack's
     `skills/no-prose` and the no-op test in skills' `writing-for-agents`.
   Request:
   `/quorum:run --fast One-sentence agent descriptions, under a size test (TODO.md section 16, item 4)`
5. **A quote on each blocking finding, checked by a script.** Measure first: count the voter's (a) drops
   ("factually wrong about the code") in `.tasks/*/review/round-*/votes.md`. If they are rare, skip this. If not:
   a reviewer adds a `Quote:` line with the cited line as it is on disk, and `quorum-findings scope`, which already
   opens the cited file, drops an `[IMPORTANT]` whose quote is not within 3 lines of its `file:line`, with its
   usual "out of scope" line. The voter then reads fewer findings, and none with an invented anchor. From gstack's
   `review/references/blocker-gate.md`, requirement 2.
6. **A premise check before round 3.** The `REVIEW.md` template says a finding that survives 2 fix attempts gets a
   rethink (section 5, rule 1), but the review loop's Route only counts rounds. At round 2's Route, when
   `quorum-lessons <slug>` prints a `repeat` category, the round 3 builder's prompt adds: write the one sentence
   both fixes assumed, test it (the `debugging` skill, step 4), then fix. pstack (`principle-attack-the-premise`)
   and gstack (`ETHOS.md`) each reached this rule. gstack also ends its loop early when the count of root causes
   stops falling; Quorum's cap of 3 is simpler and stays. Add an eval where round 2 keeps round 1's category.
7. **A bug's reproduction is a loop that can go red.** Step 1 of the `debugging` skill and the spec's "A bug fix"
   assume a command that shows the bug exists, and ask the user when none does. skills' `diagnosing-bugs` treats
   building that command as the work: a ranked list of ways to make one (a failing test, a curl script, a CLI call
   on a fixture, a headless browser script, a replayed trace, a small harness, a fuzz loop, `git bisect run`), and
   a rule for when it is done (one command, already run once, red on the user's exact symptom, the same result
   each run, seconds long). A flaky bug raises its rate until it can be worked on, and row 1 states it ("N of M
   runs"; the prover already counts repeat runs). Put the list in a file beside the skill, read only when step 1
   has no command, so the skill stays short. Add an eval for a bug with no ready command.
8. **A proven way to run the app, for the blind test.** The blind test reads "the dev/start command and entry
   point" from `CLAUDE.md` and waits "until it answers". It has no ready signal, no port variable (section 3's
   clash), no seed data, no stop command, and no word on what the blind user can drive. `/quorum:init-pipeline`
   adds a "Run the app" block to the Verification Commands and proves it once: start, wait for the ready signal,
   stop. pstack's `create-verification-skill` has the parts (Launch, Doctor, Drive, Evidence, Cleanup) and the
   rule: "A generated skill that was never executed is a draft". Also: when a task changes a web UI and the
   session has no browser tool, the spec says so before the build, and the blind report says the UI was not
   driven. Missing coverage is reported as missing, never as a pass (gstack's review prints "outside coverage
   unavailable" when its second-model pass cannot run). Not taken from pstack: a map of each feature with its
   selectors, which would tell the blind user what the source holds.
9. **How each requirement was proven.** The final proof's Requirements table gets a "Proven by" cell: `live` (the
   command or app a user runs), `test`, or `static` (read, not run). The summary before human review and the PR
   draft name the `static` ones first, as the files most worth reading. `quorum-validate proof` checks the cell.
   From the graded verdicts in Cursor's `orchestrate` plugin (`live-ui-verified`, `unit-test-verified`,
   `type-check-only`) and gstack's "proof-class inflation" entry.
10. **A pattern rule shows it fires.** `quorum-learned-rule pattern add` checks only that the regex is valid.
    Before the yes, `/quorum:codify-lesson` shows two runs: the regex matches the line the finding cited, at the
    commit before the fix, and how many lines it matches in the glob's files at HEAD. It is test rule 7 applied to
    a rule. Also, `quorum-learned-rule audit` marks a rule `stale (path gone)` when a path it names in backticks no
    longer exists, by script, where today the model checks it. From pstack's `correct` ("Prove each check fails on
    a real past mistake") and gstack's `/learn`.
11. **Run-proven findings from another vendor's model** (adds to section 6's second item). Another model's findings
    come in no format the voter can trust. Use the brief of pstack's `interrogate`: each finding carries the exact
    command and the output it printed, and anything not run is left out. The prover reruns each command in its
    temporary worktree, and only a finding that fails again goes to the voter. With no second CLI installed, the
    summary says the pass did not run.
12. **Independent steps in parallel: one more design** (adds to section 5). skills' `implement-spec` starts a fresh
    implementer for each ticket in its own worktree, and a separate merger agent puts each onto one integration
    branch, with one review at the end. gstack's `crew` merges only through a queue, with a spend cap and a
    timeout. skills' docs record what happens when sessions share one checkout: an amend landed on another
    session's commit and a stash vanished. They add that the stash list is shared across worktrees too.

**Not taken, and why:**

- **Skills that start by themselves, or a hook that routes prompts to them.** When gstack scored every skill's
  triggers, 17 of 32 prompts that fit no skill were sent to one; it now routes four. Quorum's commands stay
  user-only.
- **No plan, and never ask the user** (pstack). Both are the opposite of Quorum's gates.
- **Plan reviews by role** (gstack's CEO, design and developer-experience reviews). Its README says they "have not
  shown a measured gain yet".
- **State outside the repo, telemetry and an update check** (gstack's `~/.gstack`). `.tasks/` stays in the repo and
  nothing is sent anywhere.
- **A template generator for many hosts** (gstack, pstack). Section 14 leaves other harnesses for later, and the
  tests that hold copied paragraphs identical do the generator's job here.
- **Telegraphic prompts** (gstack's skeletons). They cut tokens by breaking the writing rule, and nothing shows
  that a model follows them as well.
- **A docs-drift checker** (pstack's `check-pstack-docs.mjs`, AStack's `check:docs`). A check on 2026-12-17 found
  every setting, agent, helper, skill and eval case named in its guide, and no broken relative link. The docs
  auditor and `tests/skills/steps.bats` hold that. Come back to it if drift shows.
