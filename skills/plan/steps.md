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

**Reports.** Where a step says `Report file: <path>`, a hook saves that agent's report there, so you don't retype
it. Before you start the agent, `rm -f <path>`. Make `Report file: <path>` the last line of its prompt, on a line of
its own with nothing before it and the path bare (no backticks or quotes, and no `//`); the path is the relative one
you would save to yourself, under `.tasks/` of the folder you work in (the main working tree, or the task's own
worktree). Just before it, on a line of its own, put these words as they are: "A hook saves your final reply to the
file named on the next line. Don't write that file and don't mention it: reply with the report alone, with no note
about saving it and no code fence around the whole report." The two lines go together: a step that names a prompt's
`Report file:` line means both. The hook runs a second or two after the report reaches you, so when the agent has
handed back, wait for the file to be there and not empty: check `test -s <path>` about once a second, for up to 10
seconds. If it still isn't (an older Claude Code, or the hook is off), save the reply verbatim to that path
yourself. An agent you ask again without starting it anew saves over the same file: remove the file before you ask,
and wait the same way.

**plan.html.** Once a new `plan.md` is in place (after the wait that saves it: the `test -s` check above for the
first write, the copy-and-compare check for each revision and each change from an approval answer), and each time
this stage writes a round's `survivors.md`, run `quorum-render-plan --task <slug>` before going on. It prints the
page's path. If the render fails, say so in one line and go on: it doesn't stop the plan stage.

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

Report file: `.tasks/<slug>/plan.md`. Then `quorum-validate --task <slug> plan`: every step must name
the requirements it serves, and every requirement must have a step. If it reports an `ERROR`, start the planner
once more with those lines as findings to answer, before the reviewers see it, and
Report file: `.tasks/<slug>/plan.md`. Don't remove `plan.md` here: the planner revises it. Copy it first
(`cp .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md`). When the planner has handed back, the hook has saved the new
plan if `plan.md` is not empty and differs from the copy (`test -s .tasks/<slug>/plan.md`, and
`cmp -s .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md` fails); check about once a second, for up to 10 seconds.
If the two are still the same, save the reply over `plan.md` yourself.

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

2. Report file: `.tasks/<slug>/plan-review/round-<N>/<file>`, one per reviewer, with `<file>` from the table. When
   all are saved, make `candidates.md` in that folder from the saved files with a command, not from the replies:
   `awk 1 <the saved files, in the table's order> > candidates.md` (`awk 1`, not `cat`: a saved report may end without a
   newline).
3. **Vote.** Start `quorum:verifier-voter` with:

   > Task: `<slug>`. Candidate findings on the plan: `.tasks/<slug>/plan-review/round-<N>/candidates.md`. Read
   > `REVIEW.md`, `.tasks/<slug>/rd.md`, and `.tasks/<slug>/plan.md`, check each finding against the plan and the
   > code it names, and vote.

   Report file: `.tasks/<slug>/plan-review/round-<N>/votes.md`, then `quorum-findings cap <nit_cap> votes.md > survivors.md`
   (`nit_cap` is `<nit_cap>`, or 2 if that reads as a placeholder). Run `quorum-findings check survivors.md`; if
   it fails, ask the voter once to fix the format.
4. `quorum-state log` a block: `## Plan round <N>`, the `quorum-findings summary` line, and the Pattern Categories,
   plus the line `quorum-files record` printed to stderr, if it printed one.

## 5. Revise or approve

Whenever you start the planner to revise the plan, here or in step 6, tell it: "Write `## Changes in round
<plan_rounds + 1>`; if plan.md already has that heading, add your lines under it" (`plan_rounds` from
`quorum-state get plan_rounds`). It only grows in step 4, so two revisions with no review between them share one
Changes section. Every planner reply is saved over `plan.md` as the first bullet below says.

- **`[IMPORTANT]` findings survive and N is 1:** start `quorum:planner` again with the task slug and
  `survivors.md` as the findings to answer, and
  Report file: `.tasks/<slug>/plan.md`. Don't remove `plan.md` here: the planner revises it. Copy it first
  (`cp .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md`). When the planner has handed back, the hook has saved the new
  plan if `plan.md` is not empty and differs from the copy (`test -s .tasks/<slug>/plan.md`, and
  `cmp -s .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md` fails); check about once a second, for up to 10 seconds.
  If the two are still the same, save the reply over `plan.md` yourself. Then run
  `quorum-validate --task <slug> plan`; if it reports an `ERROR`, start the planner once more with those lines as
  findings, as in step 3, saved the same way. Then go back to step 4. A later revision (after round 2, or from
  step 6) is saved the same way.
- **`[IMPORTANT]` findings survive after round 2:** stop revising. Show the user the surviving findings and the
  plan's `- **Decide:**` lines, and ask them to decide each one, as a grilling round
  (`<plugin root>/skills/grilling/SKILL.md`): change the spec (`/quorum:spec-and-eval --redesign`), accept the plan
  as is, or tell you what to change, with the choice you recommend for each. Revise once more only if they ask;
  then run `quorum-validate --task <slug> plan` on the saved reply, and on an `ERROR` have the planner rewrite once,
  as in step 3.
- **Nothing `[IMPORTANT]` left:** go to step 6.

## 6. Approval

Show the user the plan's `## At a glance` Decide lines, one line per step (`N. <title> — depends on <Depends on>`),
`## Checks changes`, and the non-blocking findings, say the full plan is in `.tasks/<slug>/plan.md`
and the page at the path `quorum-render-plan` printed last, and ask them to approve it (skip with `--yes`). Ask each Decide question that isn't `none`, with its recommended answer, in the same
round as the approval, as the grilling skill says, rather than leaving it for the builder to guess. With `--yes`,
take the recommended answers and say so.

Pass the answers to the planner as findings. It replaces each answered Decide line with the decision (or with
`- **Decide:** none` when none are left), and adds Changes bullets ending `(answers user)` for the steps an answer
changes. Its reply is saved over `plan.md` as step 5 says; then run `quorum-validate --task <slug> plan`; on an `ERROR`, the planner
rewrites once, as in step 3. Review once more only if an answer changes a step.

If the plan's `## Checks changes` names any file, show that list on its own and say that approving unlocks those files for the
build, which otherwise can't touch the checks; `--yes` never approves a plan with Checks changes. On approval:
`quorum-state push unlocked <path>` for each file there, `quorum-state set plan_approved <today, YYYY-MM-DD>`, then
`quorum-state set status BUILDING`. If they want changes,
pass them to the planner as findings, with its reply saved over `plan.md` as step 5 says, run `quorum-validate --task <slug> plan` and
have the planner rewrite once on an `ERROR`, as in step 3, then review once more.

The next step is `/quorum:build`, which builds from this plan. The review loop later checks the code against it.
