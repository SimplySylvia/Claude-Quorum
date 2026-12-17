# TODO

Feature work to come back to, most valuable first. Items 0 to 3, 11, and 12 finish work already shipped; the rest are
sketches. Each item says why it matters, which mostly comes from comparing Quorum with the plugins people use for
the same job, from two audits on 2026-11-10 and a third on 2026-12-17:

- **Superpowers 7.0.2.** It's a set of working habits that start by themselves in any session, where Quorum is a
  pipeline whose gates are enforced by hooks and agents. Take the habits that help a build go right the first time;
  keep the gates.
- **The rest of the field:** spec-kit 1.4.0, OpenSpec 1.17.0, GSD (gsd-core 1.20.1), BMAD 6.12.4, Compound
  Engineering 3.37.1, ECC 2.2.3, elephant-goldfish 0.1.1, QualityLayer 13.0.1 (from its docs; the source is
  encrypted), and Anthropic's `code-review`, `pr-review-toolkit`, `feature-dev`, `security-guidance`, and `hookify`.
  Almost all of them enforce their process with instructions only; Quorum's blocking hooks, voter, blind user,
  accessibility checks, approved lessons, and dashboard have no open-source equal. Their most common complaint is
  token and context cost, so prefer a lens inside an existing agent, or a script, to a new agent.
- **Five more plugins, and Quorum's own task history** (the third audit): gstack (`7c20d31`), pstack in `cursor/plugins`
  (`21fd23b`), mattpocock/skills (`0cf239c`), AStack (`7a47343`) and the 100x engineer skill 0.1.8 (`b0a2278`), read
  next to the records of 52 Quorum tasks. The claims were checked against the sources and the counts were made again.
  What the user accepted is section 16, with new bullets in sections 5, 6, 8 and 9. Section 16 is the newest list,
  not the least valuable: its first group is small changes to do early.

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
- **Limits and a merger for those workers.** When the parallel workers are built, give each one a cost cap and a time
  cap (gstack's `crew` stops a lane at $10 or 1,800 seconds), and hand each finished worker's branch to one merger
  agent, so the main session doesn't do the merges (mattpocock/skills' `implement-spec`). Accepted on 2026-12-17.
- **Measure it.** Compare one MEDIUM task's context and cost built whole and in slices, with the Spend section.

## 6. Review lenses chosen by the diff

The peers' reviewer lists cover kinds of defect Quorum's six don't name. Add them as lenses that a reviewer turns on
when the diff calls for them, not as new agents, since agent count is what peers' users complain about most.

- **Data migrations, API contracts, and performance and concurrency** (Compound Engineering's conditional reviewers),
  in the Architecture, Security & Drift Hunter, turned on by migrations, public API files, or hot paths in the diff.
- **A second opinion from another vendor's model** for HIGH tasks, as an option: an adversarial pass through Codex or
  Gemini when its CLI is installed, with findings going through the same voter (Compound Engineering, GSD,
  QualityLayer, ECC). It catches what a single model family is blind to.
- **Less review for a wording-only change.** A diff that changes only docs gets the core checklist and no lenses. After
  a full review, a fix that changes only wording isn't verified again (gstack's `review-depth`, which sets depth by risk
  and not by size; pstack's `autopilot`). Accepted on 2026-12-17.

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
- **One call that waits, and a verdict that is reused.** When `/quorum:pr-followup` is built, it watches the PR with one
  blocking call that ends with a different exit code for each kind of blocker, so the session doesn't poll (pstack's
  `watch-pr`: conflicts 2, open review threads 3, failing checks 4, timeout 5, the merge gate 6). It keeps a review
  verdict while the diff's patch id is unchanged (pstack's `shipping`). Accepted on 2026-12-17. Still open: pstack opens
  the PR early and forbids drafts, the opposite of Quorum's rule that a run never pushes. These details were accepted
  without changing that rule.

## 9. `/quorum:diagnose`

When a task halts, escalates, or costs more than expected, the post-mortem says what the review loop saw, not why
the session went that way. Superpowers' `diagnosing-superpowers` reads the session's transcripts and reports what
happened, with a `path:line` citation for every finding. A Quorum version would read the transcripts plus
`.tasks/<slug>/` (the state log, the rounds, the votes) and answer: which agent repeated work, which finding came
back and why, where the tokens went (alongside the dashboard's Spend). Read-only, and it never sends anything
anywhere.

Two details, accepted on 2026-12-17. A reproduction counts only when it is a command that can go red, gives the same
result every time, is fast, and an agent can run it (mattpocock/skills' `diagnosing-bugs`). And measure before building:
gstack removed its debugging skill after it scored within three points of a plain prompt (50.0% and 47.2%), in a test
that could only detect a gain of 10 points.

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

## 16. From five more plugins, and from Quorum's own task history

From the audit of 2026-12-17 (see the top of this file): gstack, pstack, mattpocock/skills, AStack and the 100x engineer
skill, read next to the records of 52 Quorum tasks. The user accepted 34 proposals on 2026-12-17. 30 are the items
below, and 4 are new bullets in sections 5, 6, 8 and 9. The counts are from the task records; a count "by keyword" is a
search, not a reading of each finding. Run each item as its own task, in a fresh session.

### Small changes, to do first

1. **A premise check before review round 3.** After two fix rounds that didn't clear an IMPORTANT finding, write down
   what those fixes assumed about the cause, and test that assumption before the builder fixes again. Today the "Why
   patches didn't converge" write-up (`skills/review-loop/steps.md:234`) comes only after the cap, and section 5 of the
   `REVIEW.md` template already promises a rethink when an issue survives 2 fix attempts. 31 of 97 later code-review
   rounds kept an IMPORTANT finding. From pstack's `principle-attack-the-premise` and Cursor's separate `advisor`
   plugin. Touches `skills/review-loop/steps.md`. Do it together with item 3 of the halt-rule brief.
   Request:
   `/quorum:run A premise check before review round 3 (TODO.md section 16, item 1)`
2. **One concrete blocking floor.** One sentence in section 2 of `skills/init-pipeline/templates/REVIEW.md` names the
   harms that make a finding blocking, and `agents/verifier-voter.md` and `agents/friction-triager.md` cite it, so both
   judge against the same floor. gstack's `review` uses "would fail a test, break production, or lose data or secrets".
   57 of 75 final blind-test triages hold friction the task caused, and style or the NIT cap is the largest reason the
   voter drops a code-review finding (128 of about 315).
   Request:
   `/quorum:run One concrete blocking floor (TODO.md section 16, item 2)`
3. **A kind per eval case, set before the run.** A rule case runs once. A behaviour case runs 3 times and passes at 2. A
   "must never happen" grader fails its case whatever the other graders say. Today no `case.yaml` sets a run count and
   `evals/run.sh` passes none, so each of the 51 cases runs once, and a flaky case and a broken one look the same. From
   gstack's case kinds (rule, behavior, judge). Touches each `case.yaml`, `evals/run.sh` and the `graders/` folders.
   Request:
   `/quorum:run A kind per eval case (TODO.md section 16, item 3)`
4. **A test for files no eval reaches.** A free test that every agent file and skill file selects at least one eval case
   through `evals/changed.sh`. `tests/evals/changed.bats` covers which cases a changed file selects; nothing lists the
   files that select none. Not counted yet: how many there are. From gstack's touchfile tests and AStack's tests of its
   change classifier.
   Request:
   `/quorum:run A test for files no eval reaches (TODO.md section 16, item 4)`
5. **A size ceiling per prompt file.** Each agent, skill and steps file may grow to 110% of its size today, and a script
   resets the ceilings on purpose. One file has a cap now (`skills/pipeline-laws/writing.md`, in
   `tests/skills/steps.bats`). Do it after section 15's second item, so it holds those savings. From gstack's
   context-budget ratchet. Touches `tests/skills/steps.bats`.
   Request:
   `/quorum:run A size ceiling per prompt file (TODO.md section 16, item 5)`
6. **One required CI job.** A job that fails when any job it needs failed, was cancelled or is missing. A job with a
   reason not to run decides that inside itself and exits success, so it is never "skipped". CI has 17 bats jobs on
   three systems and no single job to mark as required. From 100x's `ci-green`. Touches `.github/workflows/ci.yml`.
   Request:
   `/quorum:run One required CI job (TODO.md section 16, item 6)`
7. **Pull requests run only the bats files they reach.** Each CI job calls `assets/src/run-bats.sh --changed` on a pull
   request, and the whole suite still runs on `main`. Don't use a `paths:` filter: bats tests read the guides, so a
   filter would lose coverage. Check first that `--changed` selects the tests that read a changed doc. Do it after item
   6, so a job with nothing to run still reports. From AStack's `classifyChanges`. Touches `.github/workflows/ci.yml`.
   Request:
   `/quorum:run Pull requests run only the bats files they reach (TODO.md section 16, item 7)`
8. **A failed eval becomes a free test.** A rule in `CONTRIBUTING.md`: when an eval fails and a bats test can catch the
   same fault, the fix adds that test, so the fault stays guarded at no cost. From gstack's `CONTRIBUTING.md` ("repair
   with a free regression test").
   Request:
   `/quorum:run A failed eval becomes a free test (TODO.md section 16, item 8)`
9. **A written plan before any paid comparison.** Before the run: the decision each result leads to, the arms, the
   checks, the rule for excluding a run, and the bar. Then a cheap trial run of every arm and every judge. gstack
   reports that 23.7% of $28,836 of eval spend "settled nothing", lost to arms and judges that broke and to plans that
   already existed. The trial run is this audit's addition. Do it before the benchmarks in section 4. From gstack's eval
   plan and pstack's eval playbook. Touches `CONTRIBUTING.md`, beside the eval instructions.
   Request:
   `/quorum:run A written plan before any paid comparison (TODO.md section 16, item 9)`
10. **A file per rejected idea.** One file per idea, with the reason it was turned down and the earlier requests for it,
    in a new folder under `guides/` or at the root. It is easier to find, and to reopen with new evidence, than a line
    in this file. First files: the six ideas turned down in this audit (evals run in CI; findings proven by a run; a
    destructive-command check in run sessions; a routing eval with a held-out set; a time and token estimate before a
    run; a walkthrough for setup only a person can do). From mattpocock/skills' `.out-of-scope/`.
    Request:
    `/quorum:run A file per rejected idea (TODO.md section 16, item 10)`
11. **Proof rows say how they were obtained.** Each row of the prover's table says live, by a test, or by reading, as
    reviewer findings already do, so the human gate sees at a glance what was only read. From Cursor's separate
    `orchestrate` plugin. Touches `agents/prover.md`, `bin/quorum-validate` and `bin/quorum-report-check`.
    Request:
    `/quorum:run Proof rows say how they were obtained (TODO.md section 16, item 11)`
12. **A new pattern rule must fire on its mistake.** `quorum-learned-rule pattern add` takes the text of the mistake
    that caused the rule and refuses a pattern that doesn't match it. Today it checks only that the pattern is a valid
    regular expression (`bin/quorum-learned-rule:41`). From pstack's `correct` ("Prove each new check fails on a real
    past mistake").
    Request:
    `/quorum:run A new pattern rule must fire on its mistake (TODO.md section 16, item 12)`
13. **The brief is the whole bar.** One line for the builder and the prover: add no check, gate or review round beyond
    what the brief asks. Its effect isn't measured, so it ships with one eval case that shows whether it changes
    anything; drop the line if it doesn't. From pstack's `worker.md`. Touches `agents/builder.md` and
    `agents/prover.md`.
    Request:
    `/quorum:run The brief is the whole bar (TODO.md section 16, item 13)`

### Larger work on tests and evals

14. **A script that lists weakened checks.** A new `bin/` helper lists every check a diff weakened: a test removed or
    skipped, a snapshot regenerated, a placeholder assertion. It lists and never judges. The review loop and the PR
    draft read it, so a reviewer's judgement becomes a list the PR body can cite. From gstack's `gstack-gate-diff`.
    Request:
    `/quorum:run A script that lists weakened checks (TODO.md section 16, item 14)`
15. **Generated-input tests for hooks and report parsers.** Feed generated input to the guard hooks, which parse shell
    words, and to the scripts that parse agent reports (`bin/quorum-findings`, `bin/quorum-report-check`), and keep each
    failing input as a fixed test. Section 10 already records a report with a lowercase tag that reads as clean; fix
    that bullet in the same task. From gstack's hook fuzz against a slow reference check, and 100x's fuzz targets with
    replayed seeds (2 of its 7 run over model-written reports). Touches `tests/hooks/` and `tests/bin/`.
    Request:
    `/quorum:run Generated-input tests for hooks and report parsers (TODO.md section 16, item 15)`
16. **A mutation run for the bats suite.** Plant one-edit defects in a helper or hook and count how many the tests
    catch. The suite has 1,062 tests and no measure of whether they would fail. 100x's `verify mutate` edits JavaScript
    and TypeScript only, so Quorum's shell helpers need their own list of edits. A script under `assets/src/`, run by
    hand or weekly, never on every pull request.
    Request:
    `/quorum:run A mutation run for the bats suite (TODO.md section 16, item 16)`
17. **An evidence ledger.** One row per agent and per stage, marked helps, no effect, hurts, untested or safety, with
    the run that showed it. A free test fails when an agent or stage has no row. It makes "untested" visible and holds
    the results of section 4. From gstack's `evidence.json`. Touches `evals/` and one new bats file.
    Request:
    `/quorum:run An evidence ledger (TODO.md section 16, item 17)`
18. **A method for paid comparisons.** Outputs are judged blind in both orders, a planted control must lose, an
    identical pair must tie, a result is "not shown" unless it meets a bar set before the run, and a check confirms that
    no output gives its arm away. In 100x's own run, five of twenty skill-on pages gave their arm away. Write it with
    section 4 and item 9. From 100x's `evals/PROTOCOL.md`. Touches `evals/`.
    Request:
    `/quorum:run A method for paid comparisons (TODO.md section 16, item 18)`

### Partly in place: build what is left

19. **The prover re-runs the failure for every new test.** Since 0.15.0 every new test is asked for a failing run, the
    builder writes the test first, the plan says why each test fails without the change, and the reviewer flags a test
    that can't fail. Left: the prover re-runs the failing case itself for each new test, not only where an `eval.md` row
    asks. By keyword, about 70 kept IMPORTANT findings are still about a test that passes without the change. Touches
    `agents/prover.md` and `skills/pipeline-laws/tests.md`.
    Request:
    `/quorum:run The prover re-runs the failure for every new test (TODO.md section 16, item 19)`
20. **One fixed opening for every final report.** The builder, the prover and the PR writer each have their own closing
    lines, and `quorum-report-check` enforces the builder's. Left: one order for all three, repeated at the top of the
    PR body: what failed or was skipped, what is unverified, what else changed.
    Request:
    `/quorum:run One fixed opening for every final report (TODO.md section 16, item 20)`
21. **A check that help already answers "which command?".** `pipeline-laws` says which command comes next, and the
    dashboard fills it in. Left: one eval case that asks which command fits a situation. If the existing skill answers,
    build nothing more.
    Request:
    `/quorum:run An eval case for "which command?" (TODO.md section 16, item 21)`
22. **A proven recipe for running the app.** Setup writes a "Dev / start:" line into `CLAUDE.md` and never runs it; the
    blind test reads that line to start the app (`skills/blind-test/steps.md:138`). Left: setup runs the command once
    and records the health check and the clean-up beside it. 7 of 114 blind runs did not reach the goal; not counted:
    how many failed at launch. Touches `skills/init-pipeline/`.
    Request:
    `/quorum:run A proven recipe for running the app (TODO.md section 16, item 22)`
23. **Remembered answers to recurring spec questions.** `bin/quorum-config` keeps the model answers per repo in
    `.claude/quorum.json`. Left: the same file holds answers the user set on purpose for spec questions that come back,
    and `spec-and-eval` reads them before it asks. Spec questions are about 13% of the 112 mid-run decisions in the
    records.
    Request:
    `/quorum:run Remembered answers to recurring spec questions (TODO.md section 16, item 23)`
24. **An "It's working if" list per command.** `guides/reference.md` has a section per command and
    `guides/guardrails.md` has "Known limits". Left: a short list per command of what success looks like. The lists
    double as plain-word graders for evals.
    Request:
    `/quorum:run An "It's working if" list per command (TODO.md section 16, item 24)`
25. **Fewer sentence pins in the prompt tests.** `tests/skills/steps.bats` has about a dozen structure helpers. Left:
    move the tests that still pin a whole sentence onto them, so a reworded sentence that keeps its meaning doesn't fail
    a test. Not counted: how many remain.
    Request:
    `/quorum:run Fewer sentence pins in the prompt tests (TODO.md section 16, item 25)`
26. **A gate tag for evals.** `evals/run.sh --changed` runs only the cases a change reaches, and a run stops at $30
    (`QUORUM_EVAL_MAX_COST`). Left: a tag in `case.yaml` that names the few cases a release must pass, and a way to run
    only those.
    Request:
    `/quorum:run A gate tag for evals (TODO.md section 16, item 26)`

### From the task history

27. **Trim NITs to the cap before the vote.** `quorum-findings cap` keeps the most confident NITs, but it runs after the
    vote; the voter reads every NIT and drops those over the cap. Left: trim before the voter reads them. The voter
    dropped 123 code-review NITs for the cap. Confidence predicts the vote only in part (21% of NITs under 50 were kept,
    59% of those at 85 and over), so an early trim drops some NITs the voter would have kept.
    Request:
    `/quorum:run Trim NITs to the cap before the vote (TODO.md section 16, item 27)`
28. **A script check on the plan's test table.** `quorum-validate --task <slug> plan` runs before plan review and checks
    that every requirement has a step. Left: it also checks that every requirement has a row in the Tests table and that
    the "why it fails without the change" cell is filled. By keyword, about 200 of 529 kept IMPORTANT plan findings are
    about tests, and the planner already gets the test rule, so more wording is unlikely to help.
    Request:
    `/quorum:run A script check on the plan's test table (TODO.md section 16, item 28)`
29. **The architecture reviewer in every later round** (optional). Replayed over the 97 later code-review rounds,
    0.19.0's rule for narrowing a round misses 5 of 44 kept findings that can be traced to a reviewer, and 4 of the 5
    involve architecture. Running that reviewer in every round after the first costs 52 more reviewer runs per 97
    rounds.
    Request:
    `/quorum:run The architecture reviewer in every later round (TODO.md section 16, item 29)`
30. **Pipeline-cost brief, item 4: close one half, look again at the other.** Not a task: a note for that brief. The
    code-review half shipped in 0.19.0 in a different form, and the form matters: the logic reviewer alone would have
    missed every kept finding in 13 of 31 later rounds, and the shipped rule does that in 3. The plan-review half is
    still open: plan round 2 keeps 2.5 IMPORTANT findings on average, and 16 of 52 keep none.
