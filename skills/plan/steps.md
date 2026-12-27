<!-- The steps of /quorum:plan, which /quorum:run follows too. Values in angle brackets that the caller
     gives (the plugin root, the arguments, and the plugin's settings) are listed in SKILL.md and run's SKILL.md. -->

# Plan the task

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

You are the orchestrator. You don't write or review the plan yourself: the planner writes it, reviewers review it,
the voter votes. Use the slug in `<arguments>` (or with none, `quorum-active-task --adopt --by /quorum:plan`).
With a slug, run `quorum-active-task --set <slug>` first, so this session's helpers find the task. When either
prints a line on stderr, say that line to the user. Work from the repo root, and use `quorum-state`, `quorum-findings`, and
`quorum-files` (on your PATH) for state, counting, and the task's file list.

`<arguments>` may contain `--yes` (only when the user typed it): then approve a plan with no `[IMPORTANT]` findings
left without asking, and say so. It may also contain `--keep-going` (from `/quorum:run`): then approve a LOW or MEDIUM plan
the same way, as **`--keep-going`** in step 6 says. Don't run git commands that change the working tree, index, or history here.

The plan template is `<plugin root>/skills/plan/templates/plan.md`. Keep each round's files in
`.tasks/<slug>/plan-review/round-<N>/`.

**Reports.** Where a step says `Report file: <path>`, the agent writes its full report to that path itself and hands
back one line, so you don't retype it. Before you start the agent, and before you ask it again, `rm -f <path>
<path>.from-reply`, with each path written out in full: Claude Code asks before an `rm` whose path holds a
wildcard or a variable, and a run with no one to answer stops there. Make `Report file: <path>` the last line of
its prompt, on a line of its own with nothing before
it and the path bare (no backticks or quotes, and no `//`); the path is the relative one you would save to yourself,
under `.tasks/` of the folder you work in (the main working tree, or the task's own worktree). Just before it, on a
line of its own, put these words as they are: "Write your full report with the Write tool to the file named on the
next line, then reply with one line: your report's status line, then ` · ` and that path." The two lines go
together: a step that names a prompt's `Report file:` line means both. When `.tasks/<slug>/notes.md` holds a note
under its `## Notes` heading
(`awk '{sub(/\r$/,"")} /^## /{f=($0=="## Notes")} f&&/^### /{n++} END{exit !n}' .tasks/<slug>/notes.md` exits 0), put
one more line just before those two, with `<round>` from `quorum-state --task <slug> get round` (`0` before the first
review round): "Notes from the user are in `.tasks/<slug>/notes.md`, and this is round <round>. Read its `## Notes`
section: the notes steer your work within the spec. Where a note conflicts with `rd.md` or `eval.md`, the spec wins. A
note whose heading names an earlier round may already be handled. Don't read the notes under
`## Sent with Change the spec`." With no such file, or no note under `## Notes`, leave the line out. A step that
starts an agent with "only this" still adds the line. `quorum:blind-user`'s prompt never carries it: a note may hold
hints about the code, and the blind user must know nothing of it. Every other agent's prompt does, the friction
triager's included. If the agent stops without writing the file, a hook asks it once to write it, and then saves its
reply there with an empty `<path>.from-reply` beside it. When the agent has handed back, wait for the file to be there
and not empty: check `test -s <path>` about once a second, for up to 10 seconds. Then run `quorum-report-check <kind>
<path>` with the kind the step names; a file still missing fails it. **An agent cut off by an error of Claude's service**
(its hand-back holds `Agent terminated early due to an API error`, or partial output marked as incomplete) hasn't failed its
report: follow `<plugin root>/skills/pipeline-laws/cut-off.md` first. On any other failure, try once more: `rm -f <path>
<path>.from-reply` and start the agent anew with the same prompt (a step that starts the builder or the planner says
how it asks again instead), say one line, `↻ **The <agent, in plain words> didn't finish** · started again, try 2 of 2`
(such as `The tests reviewer`), then wait and check again. A second failure stops the step: say which report failed and
show the line the helper printed, unless the step says how it goes on. To ask an agent again without starting it anew,
do it the same way: remove both files first, then wait. Outside a user gate, show the hand-back (the status line and
the path), not the file, and take what the step decides on from the file with helpers and greps. If a reply is not one
line holding ` · `, show the file's status line (its first line, or the `Result:` line of a proof or a blind report)
and the path in its place.

**plan.html.** Once a new `plan.md` is in place (after the wait that checks it: the `test -s` wait and
`quorum-report-check plan` above for the first write, step 5's copy-and-compare wait and check for each revision and
each change from an approval answer), and each time
this stage writes a round's `survivors.md`, run `quorum-render-plan --task <slug>` before going on. It prints the
page's path. If the render fails, say so in one line and go on: it doesn't stop the plan stage.

## 1. Check the status

`quorum-state get status` must be `PLANNING` or `DRAFT-AWAITING-VISUAL-SIGNOFF`. At `SPECCING` the spec isn't
finished: say so, say that `/quorum:spec-and-eval <slug>` resumes it, and stop, writing nothing. For any other
status, say what it is and which command comes next (see the `pipeline-laws` skill's stage map), then stop.

## 2. Mockup sign-off (UI tasks)

If the status is `DRAFT-AWAITING-VISUAL-SIGNOFF`, ask the user whether they've reviewed
`.tasks/<slug>/mockup.html` and approve it. Never assume approval, with `--keep-going` either: it waits, as `mockup`.
Ask with AskUserQuestion where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says.

- If they approve: `quorum-state set signoff <today, YYYY-MM-DD>`, then `quorum-state set status PLANNING`.
- If they want changes: update `mockup.html` with them and ask again. Don't plan yet.

## 3. Write the plan

First `quorum-lessons history <slug> > .tasks/<slug>/history.md`, so the planner sees what earlier tasks learned
up to now. Then start `quorum:planner` with:

> Task `<slug>`. Write the implementation plan in the template below. Read `CLAUDE.md`, `REVIEW.md`,
> `.tasks/<slug>/rd.md`, `.tasks/<slug>/eval.md`, `.tasks/<slug>/history.md`, and `.tasks/<slug>/research.md`,
> `.tasks/<slug>/decisions.md`, and `.tasks/<slug>/mockup.html` if they exist. Apply the shared test rule,
> `<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
> `<plugin root>/skills/pipeline-laws/writing.md`. <the template, with TITLE, SLUG, and RISK filled in>

Report file: `.tasks/<slug>/plan.md`. When it has handed back, check the plan with
`quorum-report-check plan .tasks/<slug>/plan.md`. On a failure, `rm -f` the plan and its marker and start the planner
anew with the same prompt, as **Reports.** says; a second failure stops. Then `quorum-validate --task <slug> plan`:
every step must name the requirements it serves, and every requirement must have a step. If it reports an `ERROR`,
start the planner once more with those lines as findings to answer and the shared test rule,
`<plugin root>/skills/pipeline-laws/tests.md`, and the shared writing rule,
`<plugin root>/skills/pipeline-laws/writing.md`, before the reviewers see it, and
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
`quorum-state incr plan_rounds`, and keep the plan this round reads, so its findings stay on their steps after a
revision: `mkdir -p .tasks/<slug>/plan-review/round-<N>`, then
`cp .tasks/<slug>/plan.md .tasks/<slug>/plan-review/round-<N>/plan.md`.

**Models.** In round 1, first resolve the task's model choices as in
`<plugin root>/skills/pipeline-laws/models.md` (configured defaults: `reviewer_model` = <reviewer_model>, `standard_model` = <standard_model>, `helper_model` = <helper_model>,
`model_overrides` = <model_overrides>). Start each plan reviewer with
its group's value: the code reviewers, the security reviewer and the voter with `reviewer_model`, the pattern,
docs and accessibility auditors with `standard_model`. The planner runs on the session's model.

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

   Each gets only this, and its `Report file:` line from sub-step 2, with the notes line just before it when the
   **Reports.** rule adds one (leave out the persona for the auditors and the security reviewer):

   > Mode: plan. Persona: <persona>. Task: `<slug>`. Review the implementation plan `.tasks/<slug>/plan.md` before
   > any code is written: does it meet `.tasks/<slug>/rd.md` and `.tasks/<slug>/eval.md`, and is it right for this
   > repo? Read `REVIEW.md` and `CLAUDE.md` first, and the code the plan names. This is plan round <N>. Apply the
   > shared test rule, `<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
   > `<plugin root>/skills/pipeline-laws/writing.md`.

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
   > code it names, and vote. Apply the shared test rule, `<plugin root>/skills/pipeline-laws/tests.md`. Apply
   > the shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.

   Report file: `.tasks/<slug>/plan-review/round-<N>/votes.md`. Check it with
   `quorum-report-check review .tasks/<slug>/plan-review/round-<N>/votes.md`; a second failure stops as sub-step 2
   does, naming the voter. Then `quorum-findings cap <nit_cap> votes.md > survivors.md`
   (`nit_cap` is `<nit_cap>`, or 2 if that reads as a placeholder). Run `quorum-findings check survivors.md`; if
   it fails, ask the voter once to fix the format, as **Reports.** says, then check `votes.md` and cap it again.
4. `quorum-state log` a block: `## Plan round <N>`, the `quorum-findings summary` line, and the Pattern Categories,
   plus the line `quorum-files record` printed to stderr, if it printed one.

## 5. Revise or approve

Whenever you start the planner to revise the plan, here or in step 6, tell it: "Write `## Changes in round
<plan_rounds + 1>`; if plan.md already has that heading, add your lines under it. Apply the shared test rule,
`<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
`<plugin root>/skills/pipeline-laws/writing.md`." (`plan_rounds` from
`quorum-state get plan_rounds`). It only grows in step 4, so two revisions with no review between them share one
Changes section. Every planner revision rewrites `plan.md` and is checked as the first bullet below says.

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
  helper printed, or say that the plan didn't change. A revision never removes `plan.md`. Then run
  `quorum-validate --task <slug> plan`; if it reports an `ERROR`, start the planner once more with those lines as
  findings, as in step 3, revised the same way. Then go back to step 4. A later revision (after round 2, or from
  step 6) goes the same way.
- **`[IMPORTANT]` findings survive after round 2:** stop revising. Show the user the surviving findings and the
  plan's `- **Decide:**` lines, and ask them to decide each one, as a grilling round
  (`<plugin root>/skills/grilling/SKILL.md`): change the spec (`/quorum:spec-and-eval --redesign`), accept the plan
  as is, or tell you what to change, with the choice you recommend for each. Revise once more only if they ask;
  then run `quorum-validate --task <slug> plan` on the revised plan, and on an `ERROR` have the planner rewrite once,
  as in step 3.
  Ask with AskUserQuestion where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says.
- **Nothing `[IMPORTANT]` left:** go to step 6.

## 6. Approval

First run `quorum-files record`, and show the line it printed to stderr with the plan, if it printed one. Then run
`quorum-overlap plan --card`, and show what it printed to stdout with the plan, as printed, with no rewording (the
overlap report's stderr lines are not shown). The report only warns: the stage goes on whatever it prints, and
nothing is asked. With nothing printed, say nothing about overlap. With `--yes` what it printed is still shown,
before the approval is recorded. Then run `quorum-forecast <risk> <steps>`, with the task's `risk`
(`quorum-state get risk`) and the number of lines `quorum-plan steps` prints, and show the line it printed with the
plan, as printed. It is a forecast from earlier tasks of the same tier, and of a like plan size when there are enough
of them. When `quorum-say` (**Show.**, below) prints the forecast in its card, that is the showing: don't print it twice.
On a non-zero exit, show nothing about a forecast (exit 1 means there is not enough history), and do the
same when `quorum-plan steps` printed no step. The forecast only informs: the stage goes on, and the approval
question stays the same. With `--yes` the line is still shown, before the approval is recorded.

**Show.** Run `quorum-say --task <slug> plan` (add `--keep-going` when that flag approves it without a call) and show what it prints as it is: how the plan's review went, then a card
with the idea, the open Decide lines, the check files that approving unlocks, the forecast, and one line per step. A
user with no dashboard reads the plan from this. Then name the non-blocking findings, a line each, and say the full plan
is in `.tasks/<slug>/plan.md` and the page at the path `quorum-render-plan` printed last.

**Open and send the page.** This runs only when an approval call follows (never on a `--yes` run that makes none),
and only once in this run of the stage: right before its first approval call. It runs after any **Earlier grilling
round** and the render of the plan.md that round revised, so the page shows the final Decide lines. A revised plan's
later approval call in the same run opens and sends nothing.

- When `<open_plan_page>` is `true`, run `quorum-render-plan --task <slug> --open`. It renders the page again, prints
  its path and opens it in the default browser. The renders the **plan.html** paragraph asks for stay without
  `--open`.
- When the session has the `SendUserFile` tool, send the page at the path the last render printed, with
  `display: "attach"` and a one-line caption that names the task (`Plan page for <slug>`). When the tool's result
  says the file was not delivered, say so in one line, and never say it was sent. When the session has no
  `SendUserFile` tool, send nothing and say nothing about it.

When the last render failed, open nothing and send nothing. A failed open or a failed send never stops the stage:
make the approval call as usual.

**Terms.** Plan notes are `.tasks/<slug>/plan-notes.md`, which the dashboard's Plan tab writes. A note is a
`## Step <n>: <title>` or `## Whole plan` section of that file with text in it.

**Questions.** Ask each question in this step with AskUserQuestion, or in chat where a paragraph below says so,
worded as `<plugin root>/skills/pipeline-laws/asking.md` says. Its rule 9 keeps the fixed text this step sets.

**No answer.** No answer is a dismissed dialog, a failed call, or a result with `afkTimeoutMs` or `followUp` set
(an idle auto-resolve or a request for more questions is never an answer). For a question asked in chat, it is a
reply that says no change. After no answer to the approval call or to any later question
(`Notes`, `Unlock`, what to change), step 6 writes no state, starts no planner and leaves plan-notes.md in place.
It stops with the task still PLANNING and says `/quorum:plan` asks again; if notes were already taken, it also says
they are in the round's `notes.md`.

**`--yes`.** With `--yes`, no `[IMPORTANT]` finding left, and nothing in `## Checks changes`, step 6 makes no call
and asks no grilling round, however many Decide lines are open and however many answers they name. It sends the
recommended Decide answers as **Decide answers first** says for Approve, and says so; if a recommended answer
changes a step, it reviews once more (step 4), and goes on without a call only if no `[IMPORTANT]` finding is left.
It takes any notes under `## Not read: approved with --yes, <YYYY-MM-DD>` and says so, then approves as
**Approve** says. Otherwise it makes the approval call exactly as without `--yes`, and `--yes` answers none of its
questions.

**`--keep-going`.** It works as `--yes` does above, on a LOW or MEDIUM task only, with these differences. Write down the
approval and each Decide answer it takes, as `<plugin root>/skills/pipeline-laws/asking.md`, **Answer or wait**, says. Notes
from the Plan tab are the user's words, so they are never set aside: with at least one, go to **Revise** with them, and come
back here. In every other case (a HIGH task, an `[IMPORTANT]` finding left, or a file in `## Checks changes`), the approval
call is made and waits, as `plan`, or as `checks` when only the unlock is open. Where this step says "with `--yes`", it means
this flag too, on the runs that make no call.

**Earlier grilling round.** Only when step 6 is about to make the approval call (never on a `--yes` run that makes
none), it first asks every open Decide line in a grilling round (`<plugin root>/skills/grilling/SKILL.md`), as
step 5's round-2 grilling does, if there are four or more open Decide lines, if a Decide line names more than four
answers (a question takes at most four options), or if a Decide line names no answer besides its recommended one
and isn't a yes/no question (a question takes at least two). It passes the answers to the planner as
**Decide answers first** says for Approve: the planner replaces each answered Decide line with the decision, or
with `- **Decide:** none` once none are left, and adds Changes bullets ending `(answers user)`. Step 6 makes the
approval call once no Decide line is open.

**The approval call.** Make one AskUserQuestion call with `metadata` `{ "source": "quorum-plan-approval" }`. Its
first question has the header `Approve plan` and the question `Approve the plan for <slug>?`, and three options, in
this order, each a label and its description:

- `Approve`: Then confirms any check file it unlocks
- `Revise`: Sends your Plan tab notes to the planner, or asks what to change
- `Change the spec`: Sets the plan aside and halts the task for /quorum:spec-and-eval --redesign

No option is marked `(Recommended)`, and the labels never change. At most three Decide questions follow, one for
each open Decide line. Each has a header of at most 12 characters and between two and four options: its
recommended answer first, marked `(Recommended)`, then the other answers its question names. A yes/no question
names `Yes` and `No`.

**Reading the answer.** After the approval call returns, read `.tasks/<slug>/plan-notes.md` and count the notes (a
missing file holds none). A free-text answer to `Approve plan` counts as Revise, with the text added as a note. A
free-text answer to a Decide question is that question's answer. A call-level `response` with no `Approve plan`
answer counts as Revise, with that text as the free-text answer.

**Decide answers first.** Decide answers are handled before the `Notes` and `Unlock` questions and before any state
write. They go to the planner as findings, and the planner replaces each answered Decide line with the decision (or
`- **Decide:** none` once none are left) and adds Changes bullets ending `(answers user)` for the steps an answer
changes. On Revise straight from the approval call, they go in the same planner run as the notes. On Approve they go
in a run of their own, which revises `plan.md` as step 5 says and is checked with
`quorum-validate --task <slug> plan` (on an `ERROR`, the planner rewrites once, as in step 3); if an answer changes a
step, step 6 reviews once more (step 4) and makes the approval call again instead of approving. On Change the spec,
no planner runs: they are written into the post-mortem as **Change the spec** says.

**A split.** A Decide line that asks to split the task into linked PRs is a yes/no question, and its answer never goes
to the planner with a yes. Wherever it is asked (the approval call, or a grilling round here or in step 5), a yes ends
this stage: it counts as `Change the spec`, even beside `Approve`, with the split as the change, so ask nothing more.
Take the notes and write the state as **Change the spec** says, with one `Split: <n>. <part> (requirements <list>)`
line per part in the post-mortem, and these two redesign options, in the shape
`skills/review-loop/steps.md` section 5 gives: the spec cut to the first part, with the later parts
as linked PRs (recommended), or the spec as it stands, as one PR. Say that each later part starts with
`/quorum:run <part>` once the part before it has merged. A no goes to the planner like any other answer. With `--yes`
the answer is no, whatever the line recommends, since a split halts the task: say that the plan suggested one, and
name its parts.

**Taking the notes.** Where a paragraph below takes the notes under a heading, and plan-notes.md exists, run
`mkdir -p .tasks/<slug>/plan-review/round-<plan_rounds>`, then
`mv .tasks/<slug>/plan-notes.md .tasks/<slug>/plan-review/round-<plan_rounds>/notes.pending` (`plan_rounds` from
`quorum-state get plan_rounds`), and act on the notes in `notes.pending`, not on the earlier read. Append its text
under the heading with
`{ printf '\n%s\n\n' '<heading>'; cat <notes.pending>; } >> .tasks/<slug>/plan-review/round-<plan_rounds>/notes.md`,
which keeps what an earlier append wrote, then `rm` notes.pending. If plan-notes.md exists again (the Plan tab saved
meanwhile), remove from it each section whose heading and text match one just appended, and remove the file if no
section is left; a note saved after the move stays for the next approval call.

**Approve.** With at least one note, ask `Notes`: `Approve without your <N> notes?` (`note` when N is 1), with the
options `Revise with them` (go to Revise) and `Drop and approve`. `Drop and approve` takes the notes under
`## Dropped at approval, <YYYY-MM-DD>`. When `## Checks changes` names any file, ask `Unlock`: a question naming
every file it unlocks, with the options `Unlock and approve` and `Revise` (go to Revise); `--yes` never answers it.
Only then run `quorum-state push unlocked <path>` for each file there,
`quorum-state set plan_approved <today, YYYY-MM-DD>`, then `quorum-state set status BUILDING`, and show what
`quorum-say --task <slug> approved` prints, as it is (add `--yes` when `--yes` approved it, and `--keep-going` when that did, followed by what
`quorum-say --task <slug> choices` prints).

**Revise.** First take the notes under `## Sent with Revise, <YYYY-MM-DD>`, and show what
`quorum-say --task <slug> changing <N>` prints, with `<N>` the number of notes and free-text answers. Pass each one as
`[IMPORTANT] user note — <step n: title, or whole plan>` with its text under it, plus any free-text answer. Pass the
Decide answers too only when Revise comes straight from the approval call: after Approve, then `Revise with them` or
`Unlock`'s `Revise`, the Approve run of **Decide answers first** has already applied them. With no note and no
free-text answer, ask in chat, in one message, what to change, and send the answer as the finding. Start
`quorum:planner` with these findings. Have the planner revise `plan.md` as step 5 says and run
`quorum-validate --task <slug> plan`; on an `ERROR`, have the planner rewrite once, as in step 3. Then review once
more (step 4).

**Change the spec.** First take the notes under `## Sent with Change the spec, <YYYY-MM-DD>`; with no notes, ask in
chat, in one message, what to change in the spec. Then `quorum-state log` a `## Post-mortem` block: it says that the
user asked to change the spec at plan approval and what they want changed, gives any Decide answers from the call,
and offers two redesign options in the shape `skills/review-loop/steps.md` section 5 gives, the spec changed as asked, or the spec as it stands with the plan revised instead.
Then run `quorum-state set status HALTED` and `quorum-active-task --clear`, and tell the user to run
`/quorum:spec-and-eval --redesign <slug>`. No planner runs and no other state is written.

The next step is `/quorum:build`, which builds from this plan. The review loop later checks the code against it.
