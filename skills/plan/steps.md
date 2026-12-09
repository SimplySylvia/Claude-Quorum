<!-- The steps of /quorum:plan, which /quorum:run follows too. Values in angle brackets that the caller
     gives (the plugin root, the arguments, and the plugin's settings) are listed in SKILL.md and run's SKILL.md. -->

# Plan the task

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

You are the orchestrator. You don't write or review the plan yourself: the planner writes it, reviewers review it,
the voter votes. Use the slug in `<arguments>`, or `quorum-active-task`. Work from the repo root, and use
`quorum-state`, `quorum-findings`, and `quorum-files` (on your PATH) for state, counting, and the task's file list.

`<arguments>` may contain `--yes` (only when the user typed it): then approve a plan with no `[IMPORTANT]` findings
left without asking, and say so. Don't run git commands that change the working tree, index, or history here.

The plan template is `<plugin root>/skills/plan/templates/plan.md`. Keep each round's files in
`.tasks/<slug>/plan-review/round-<N>/`.

**Reports.** Where a step says `Report file: <path>`, the agent writes its full report to that path itself and hands
back one line, so you don't retype it. Before you start the agent, and before you ask it again, `rm -f <path>
<path>.from-reply`. Make `Report file: <path>` the last line of its prompt, on a line of its own with nothing before
it and the path bare (no backticks or quotes, and no `//`); the path is the relative one you would save to yourself,
under `.tasks/` of the folder you work in (the main working tree, or the task's own worktree). Just before it, on a
line of its own, put these words as they are: "Write your full report with the Write tool to the file named on the
next line, then reply with one line: your report's status line, then ` · ` and that path." The two lines go
together: a step that names a prompt's `Report file:` line means both. If the agent stops without writing the file,
a hook asks it once to write it, and then saves its reply there with an empty `<path>.from-reply` beside it. When
the agent has handed back, wait for the file to be there and not empty: check `test -s <path>` about once a second,
for up to 10 seconds. Then run `quorum-report-check <kind> <path>` with the kind the step names; a file still
missing fails it. On a failure, try once more: `rm -f <path> <path>.from-reply` and start the agent anew with the
same prompt (a step that starts the builder or the planner says how it asks again instead), then wait and check
again. A second failure stops the step: say which report failed and show the line the helper printed, unless the
step says how it goes on. To ask an agent again without starting it anew, do it the same way: remove both files
first, then wait. Outside a user gate, show the hand-back (the status line and the path), not the file, and take
what the step decides on from the file with helpers and greps. If a reply is not one line holding ` · `, show the
file's status line (its first line, or the `Result:` line of a proof or a blind report) and the path in its place.

## 1. Check the status

`quorum-state get status` must be `PLANNING` or `DRAFT-AWAITING-VISUAL-SIGNOFF`. For any other status, say what it
is and which command comes next (see the `pipeline-laws` skill's stage map), then stop.

## 2. Mockup sign-off (UI tasks)

If the status is `DRAFT-AWAITING-VISUAL-SIGNOFF`, ask the user whether they've reviewed
`.tasks/<slug>/mockup.html` and approve it. Never assume approval.

- If they approve: `quorum-state set signoff <today, YYYY-MM-DD>`, then `quorum-state set status PLANNING`.
- If they want changes: update `mockup.html` with them and ask again. Don't plan yet.

## 3. Write the plan

First `quorum-lessons history <slug> > .tasks/<slug>/history.md`, so the planner sees what earlier tasks learned
up to now. Then start `quorum:planner` with:

> Task `<slug>`. Write the implementation plan in the template below. Read `CLAUDE.md`, `REVIEW.md`,
> `.tasks/<slug>/rd.md`, `.tasks/<slug>/eval.md`, `.tasks/<slug>/history.md`, and `.tasks/<slug>/research.md`,
> `.tasks/<slug>/decisions.md`, and `.tasks/<slug>/mockup.html` if they exist. <the template, with TITLE, SLUG,
> and RISK filled in>

Report file: `.tasks/<slug>/plan.md`. When it has handed back, check the plan with
`quorum-report-check plan .tasks/<slug>/plan.md`. On a failure, `rm -f` the plan and its marker and start the planner
anew with the same prompt, as **Reports.** says; a second failure stops. Then `quorum-validate --task <slug> plan`:
every step must name the requirements it serves, and every requirement must have a step. If it reports an `ERROR`,
start the planner once more with those lines as findings to answer, before the reviewers see it, and
Report file: `.tasks/<slug>/plan.md`. Don't remove `plan.md` here: the planner revises it. Copy it first
(`cp .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md`), then `rm -f .tasks/<slug>/plan.md.from-reply` and start
it. When the planner has handed back, check about once a second, for up to 10 seconds, until `plan.md` is not empty
and differs from the copy (`test -s .tasks/<slug>/plan.md`, and
`cmp -s .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md` fails). Then run
`quorum-report-check plan .tasks/<slug>/plan.md`. A plan still the same as the copy, or one that fails the check, is a
failed report: put the copy back (`cp .tasks/<slug>/plan-prev.md .tasks/<slug>/plan.md`), run
`rm -f .tasks/<slug>/plan.md.from-reply`, and start the planner once more with the same prompt, then wait and check
again. After a second failure, put the copy back (`cp .tasks/<slug>/plan-prev.md .tasks/<slug>/plan.md`) and run
`rm -f .tasks/<slug>/plan.md.from-reply` again, then stop: say which report failed and show the line the helper
printed, or say that the plan didn't change. A revision never removes `plan.md`.

## 4. Review the plan

First run `quorum-files record`, so the dashboard shows the files the saved plan names. Then let N =
`quorum-state incr plan_rounds`.

**Models.** In round 1, first resolve the task's reviewer model as in
`<plugin root>/skills/pipeline-laws/models.md` (configured defaults: `reviewer_model` = <reviewer_model>, `helper_model` = <helper_model>). Start every plan reviewer and
the voter with `reviewer_model`; the planner runs on the session's model.

1. **Start the plan reviewers in one message, in parallel** (they must not see each other or you). Risk tier from
   `quorum-state get risk`; read `plan.md` to see what it touches:

   | Reviewer | Persona or mode | When | Saved as |
   |---|---|---|---|
   | `quorum:code-reviewer` | **Logic & Edge-Case Hunter**, plan mode | always | `logic.md` |
   | `quorum:code-reviewer` | **Architecture, Security & Drift Hunter**, plan mode | MEDIUM, HIGH | `architecture.md` |
   | `quorum:pattern-auditor` | plan mode | MEDIUM, HIGH | `patterns.md` |
   | `quorum:docs-auditor` | plan mode | MEDIUM, HIGH, or the plan or spec names docs | `docs.md` |
   | `quorum:code-reviewer` | **Test Adequacy Hunter**, plan mode | the plan adds or changes tests | `tests.md` |
   | `quorum:a11y-auditor` | plan mode | UI work | `a11y.md` |
   | `quorum:security-reviewer` | plan mode | HIGH, or MEDIUM with `<security_on_medium>` `true` | `security.md` |

   Each gets only this, and its `Report file:` line from sub-step 2 (leave out the persona for the auditors and the
   security reviewer):

   > Mode: plan. Persona: <persona>. Task: `<slug>`. Review the implementation plan `.tasks/<slug>/plan.md` before
   > any code is written: does it meet `.tasks/<slug>/rd.md` and `.tasks/<slug>/eval.md`, and is it right for this
   > repo? Read `REVIEW.md` and `CLAUDE.md` first, and the code the plan names. This is plan round <N>.

2. Report file: `.tasks/<slug>/plan-review/round-<N>/<file>`, one per reviewer, with `<file>` from the table. Check
   each with `quorum-report-check review .tasks/<slug>/plan-review/round-<N>/<file>`, starting a reviewer whose file
   fails once more with the same prompt, as **Reports.** says. If it fails again, stop without a plan round:
   `quorum-state set plan_rounds <N - 1>` (so the next run reviews this round again), and tell the user which
   reviewer and the line the helper printed. When all have passed, make `candidates.md` in that folder from the
   saved files with a command, not from the replies:
   `awk 1 <the saved files, in the table's order> > candidates.md` (`awk 1`, not `cat`: a saved report may end without a
   newline).
3. **Vote.** Start `quorum:verifier-voter` with:

   > Task: `<slug>`. Candidate findings on the plan: `.tasks/<slug>/plan-review/round-<N>/candidates.md`. Read
   > `REVIEW.md`, `.tasks/<slug>/rd.md`, and `.tasks/<slug>/plan.md`, check each finding against the plan and the
   > code it names, and vote.

   Report file: `.tasks/<slug>/plan-review/round-<N>/votes.md`. Check it with
   `quorum-report-check review .tasks/<slug>/plan-review/round-<N>/votes.md`; a second failure stops as sub-step 2
   does, naming the voter. Then `quorum-findings cap <nit_cap> votes.md > survivors.md`
   (`nit_cap` is `<nit_cap>`, or 2 if that reads as a placeholder).
4. `quorum-state log` a block: `## Plan round <N>`, the `quorum-findings summary` line, and the Pattern Categories,
   plus the line `quorum-files record` printed to stderr, if it printed one.

## 5. Revise or approve

- **`[IMPORTANT]` findings survive and N is 1:** start `quorum:planner` again with the task slug and
  `survivors.md` as the findings to answer, and
  Report file: `.tasks/<slug>/plan.md`. Don't remove `plan.md` here: the planner revises it. Copy it first
  (`cp .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md`), then `rm -f .tasks/<slug>/plan.md.from-reply` and start
  it. When the planner has handed back, check about once a second, for up to 10 seconds, until `plan.md` is not
  empty and differs from the copy (`test -s .tasks/<slug>/plan.md`, and
  `cmp -s .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md` fails). Then run
  `quorum-report-check plan .tasks/<slug>/plan.md`. A plan still the same as the copy, or one that fails the check,
  is a failed report: put the copy back (`cp .tasks/<slug>/plan-prev.md .tasks/<slug>/plan.md`), run
  `rm -f .tasks/<slug>/plan.md.from-reply`, and start the planner once more with the same prompt, then wait and
  check again. After a second failure, put the copy back (`cp .tasks/<slug>/plan-prev.md .tasks/<slug>/plan.md`) and
  run `rm -f .tasks/<slug>/plan.md.from-reply` again, then stop: say which report failed and show the line the
  helper printed, or say that the plan didn't change. A revision never removes `plan.md`.
  Then go back to step 4. A later revision (after round 2, or from step 6) goes the same way.
- **`[IMPORTANT]` findings survive after round 2:** stop revising. Show the user the surviving findings and the
  planner's open questions, and ask them to decide each one, as a grilling round
  (`<plugin root>/skills/grilling/SKILL.md`): change the spec (`/quorum:spec-and-eval --redesign`), accept the plan
  as is, or tell you what to change, with the choice you recommend for each. Revise once more only if they ask.
- **Nothing `[IMPORTANT]` left:** go to step 6.

## 6. Approval

First run `quorum-files record`, and show the line it printed to stderr with the plan, if it printed one. Then run
`quorum-overlap plan`, and show the lines it printed to stdout with the plan (the overlap report's stderr lines are
not shown). The report only warns: the stage goes on whatever it prints, and nothing is asked. With no line printed,
say nothing about overlap. With `--yes` the lines are still shown, before the approval is recorded.

Show the user `plan.md` and the non-blocking findings, and ask them to approve it (skip with `--yes`). If the plan's
`## Risks and open questions` holds a question only the user can answer, ask it in the same round as the approval,
as the grilling skill says, each with the answer you recommend, rather than leaving it for the builder to guess
(with `--yes`, take your recommended answers and say so). Pass the answers to the planner as findings, and review
once more only if an answer changes a step.

If the plan's `## Checks changes` names any file, show that list on its own and say that approving unlocks those files for the
build, which otherwise can't touch the checks; `--yes` never approves a plan with Checks changes. On approval:
`quorum-state push unlocked <path>` for each file there, `quorum-state set plan_approved <today, YYYY-MM-DD>`, then
`quorum-state set status BUILDING`. If they want changes,
pass them to the planner as findings and review once more.

The next step is `/quorum:build`, which builds from this plan. The review loop later checks the code against it.
