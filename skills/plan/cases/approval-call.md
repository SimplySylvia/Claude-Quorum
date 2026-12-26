<!-- A case of skills/plan/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# Ask the user to approve the plan

This is part of step 6: the other paragraphs in bold it names are there. Ask every question here with AskUserQuestion, worded
as `<plugin root>/skills/pipeline-laws/asking.md` says.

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

**A split.** A Decide line that asks to split the task into linked PRs is a yes/no question, and its answer never goes
to the planner with a yes. Wherever it is asked (the approval call, or a grilling round here or in step 5), a yes ends
this stage: it counts as `Change the spec`, even beside `Approve`, with the split as the change, so ask nothing more.
Take the notes and write the state as **Change the spec** says, with one `Split: <n>. <part> (requirements <list>)`
line per part in the post-mortem, and these two redesign options, in the shape
`skills/review-loop/cases/round-cap.md` gives: the spec cut to the first part, with the later parts
as linked PRs (recommended), or the spec as it stands, as one PR. Say that each later part starts with
`/quorum:run <part>` once the part before it has merged. A no goes to the planner like any other answer. With `--yes`
the answer is no, whatever the line recommends, since a split halts the task: say that the plan suggested one, and
name its parts.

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
and offers two redesign options in the shape `skills/review-loop/cases/round-cap.md` gives, the spec changed as asked, or the spec as it stands with the plan revised instead.
Then run `quorum-state set status HALTED` and `quorum-active-task --clear`, and tell the user to run
`/quorum:spec-and-eval --redesign <slug>`. No planner runs and no other state is written.
