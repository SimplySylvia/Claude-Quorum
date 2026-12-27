# The shared asking rule

The session that runs a skill applies this rule to every question it asks the user. The rule holds with
AskUserQuestion, and in plain text where the tool isn't offered. In plain text, number the questions in one message,
and give each option with what it does. The grilling skill (`skills/grilling/SKILL.md`) decides when to ask and what
to ask. This file decides how each question is worded. The rules are numbered, and skills cite them by number
("rule 2", "rule 5"), so the numbers don't change.

## Rules

1. **One question asks one decision.** One AskUserQuestion call holds at most 4 questions, and one call counts as
   "asking once". More open decisions go to a later call.
2. **List what is decided, and ask only real choices.** What is already decided, or has no real alternative, goes
   in the message before the call as a short list the user can correct. Only real choices become questions. One
   exception: a map task's risk tier is asked at the spec step, with the map's tier as the recommended option.
3. **Plain words first.** Plain words come first, and the code name follows in backticks, for example "the task's
   short name (`true-stage-rail`)". A Quorum term the user may not know is never used alone. The table under
   [Plain words for Quorum terms](#plain-words-for-quorum-terms) gives the words.
4. **Say what the answer costs.** IF an answer adds stops, agent runs or review work for the user, THEN the question
   says so.
5. **Each option says what happens.** Each option's description says what happens when the user picks it.
6. **The recommended option comes first.** IF the question has a recommended option, THEN it comes first, its label
   ends in "(Recommended)", and the question or its description gives the reason.
7. **No catch-all option.** No option is a catch-all such as "Change something": the tool already offers a
   free-text answer.
8. **Short header, short question.** A header has 12 characters or fewer. A question has 30 words or fewer and
   makes sense without the message above it, since the dialog can hide that message.
9. **Fixed text stays.** A question whose header, wording or labels a skill fixes on purpose keeps that fixed text.
   For example, the plan approval call in `skills/plan/steps.md` keeps its header `Approve plan`, its question and
   its labels. These rules apply to the parts the skill leaves free.

## Answer or wait

A run keeps going: `/quorum:run` passes `--keep-going` to each stage it follows, unless the user asked for `--step`. With that flag, a question is asked only
when the answer can't be undone, costs money, or is one only the user knows. Quorum takes its own recommended answer to every
other one and writes it down. Without the flag, a stage asks every question its steps name.

| Question | With `--keep-going` | Kind |
|---|---|---|
| Why the user wants the change, when the request they just typed doesn't say | **Ask** right away, before anything else | |
| The risk tier and the spec's choices, LOW or MEDIUM | Take the recommended answers | |
| A HIGH risk tier | **Wait** | `spec` |
| A choice in the spec that the request, the code and the map don't settle and only the user can (what a requirement means, what is in scope, a trade-off between two requirements) | **Wait** | `spec` |
| The requirements drawn from a ticket, or a ticket that can't be saved | **Wait**: the ticket is someone else's words | `ticket` |
| Research: the sub-questions, the approach, the assumptions to confirm | Take the recommended answers | |
| Which paths never count as small, the first time in a repo | Not now: the change is MEDIUM | |
| Mockup sign-off | **Wait** | `mockup` |
| Plan approval and its Decide questions, LOW or MEDIUM, with no `[IMPORTANT]` finding left | Take the recommended answers | |
| Plan approval, HIGH, or with an `[IMPORTANT]` finding left | **Wait** | `plan` |
| Unlocking or changing the approved checks | **Wait** | `checks` |
| A finding or a note that would change the spec | **Wait** | `note` |
| Which models to use, the first time in a repo | `inherit` for each group | |
| A limit: the review rounds or the blind tests are used up | Carry on once, as the review loop and the blind test say, then **wait** | `limit` |
| A `/clear` offer | Don't offer, and go on | |
| Files that another session left behind | Leave them, and show them | |
| Another task is using the working tree | Build in a worktree. When no worktree can be made, **wait** | `end` |
| Worktrees of tasks that have merged | Leave them, and name them | |
| What a new worktree needs | The Setup command `quorum-detect-stack` prints, or nothing | |
| The user's review, and the end gate | **Wait** | `review` |
| Merge, push, open a PR, post, file, spend money or delete | **Wait**, always | `end` |

A question with no row: take the recommended answer when a wrong one is easy to undo, and wait otherwise. What `--yes` takes
without asking is taken here too, unless a row says **Ask** or **Wait**.

**Take an answer.** Write each one down as you take it, one call each, with the question, the answer and the reason in plain
words and single quotes (a `'` in them as `'\''`):

`quorum-state --task <slug> took '<question>' '<answer>' '<why>'`

A choice taken before the task exists is written down right after its `quorum-state init`. Say nothing about it in the chat
then: `quorum-say --task <slug> choices` shows them all, at the stage's end where the steps say so, at the user's review, and
the PR description lists them. A choice with no real alternative isn't one: don't write it down.

**Wait.** Once the task's `state.md` exists, first run `quorum-state --task <slug> wait <kind> '<question>'`, with the
question in one plain sentence, so every session and the dashboard can show it. In a `/quorum:run`, then look whether another
task is free (its `SKILL.md`, **Moving on**): if so, the run goes on with that one, and asks this later. Otherwise ask, as the
rules above say. When the
answer is there, run `quorum-state --task <slug> resume` and go on. No answer, or a turn that ends on the question, leaves it
saved.

## Before and after

**Before.** The spec step asked this, in one question:

"Spec map task 1 as `true-stage-rail`, HIGH (new SPECCING status in Quorum's core state machine), no research,
docs in guides/dashboard.md + pipeline-laws + a changelog fragment, with the paused badge left to task 2?"

Its options were `Yes, as proposed (Recommended)` and `Change something`.

It breaks these rules:

- **Rule 1:** it asks five decisions in one question: the short name, the risk tier, research, the docs, and the
  scope.
- **Rule 3:** it uses `true-stage-rail`, `SPECCING` and pipeline-laws with no plain words.
- **Rule 4:** it doesn't say what HIGH costs the user: more reviewers, a security pass and a sign-off.
- **Rule 5:** no option says what happens next.
- **Rule 7:** "Change something" is a catch-all. The tool already offers a free-text answer.
- **Rule 8:** the question is over 30 words.

**After.** The message before the call lists what is decided, so the user can correct it:

- The task's short name: `true-stage-rail`. It names the task's folder and branch.
- The docs to update: `guides/dashboard.md`, the shared rules in `skills/pipeline-laws/`, and a changelog fragment.

Then one AskUserQuestion call asks three questions.

1. Header `Risk level`. Question: "How risky is this task? It adds a new task status (`SPECCING`) to Quorum's core
   state machine. The map rated it HIGH."
   - `HIGH (Recommended)`: The map's tier, since a core state machine changed. 4 to 7 reviewers check the plan and
     the code, including security. A security pass blocks, a blind test runs, and you sign off the design.
     Research is the default, and the next question decides it.
   - `MEDIUM`: 4 to 6 reviewers check the plan and the code, and a blind test runs. You review only the focused
     parts. No security pass.
   - `LOW`: 1 reviewer checks the plan and the code, plus 1 for each of tests, UI or docs the task touches. You
     skip a line-by-line review if every check passes.
   - `LOW, fast path`: A short spec, no plan round, and 1 reviewer checks the code. You skip a line-by-line review
     if every check passes.
2. Header `Research`. Question: "Should a researcher study the approach before the spec is written? It adds one
   agent run and a wait."
   - `No research (Recommended)`: The spec is written now. The map's research already answered what this task
     needs.
   - `Research first`: A researcher agent compares approaches before the spec. You confirm its approach, then the
     spec is written.
3. Header `Scope`. Question: "Should the paused badge wait for the map's task 2, or come in this task?"
   - `Leave it to task 2 (Recommended)`: This task adds only the new status. The map puts the badge in task 2.
   - `Add it here`: This task also builds the paused badge. The task grows, and its review covers more code.

## Plain words for Quorum terms

| Term | Plain words | What it means for the user |
|---|---|---|
| slug | the task's short name, for example `csv-export-button` | It names the task's folder (`.tasks/<slug>/`) and its branch. You type it in later commands. |
| risk tier `LOW` | low risk | 1 reviewer checks the plan and the code, plus 1 for each of tests, UI or docs touched. You skip a line-by-line review if every check passes. |
| risk tier `MEDIUM` | medium risk | Research by default. 4 to 6 reviewers check the plan and the code. A blind test runs. You review the focused parts. |
| risk tier `HIGH` | high risk | Research by default. 4 to 7 reviewers check the plan and the code, including security. A security pass blocks. A blind test runs. You sign off the design. |
| a task status name, such as `BUILDING` | the stage the task is in, for example "being built" | It shows what the task waits for and which command comes next. |
| a Decide line | an open choice in the plan | You answer it when you approve the plan. |
| a map | a plan for a large goal, split into decisions and then tasks | You settle its decisions one at a time, then start each task from it. |
| a ticket | one question on a map | You answer it in a later session, and the answer becomes a decision the tasks rest on. |
| the proof | the final run of the task's checks | The task is not ready until the proof passes. |
| an `eval.md` row | one check the task must pass | Each requirement has at least one. The proof runs them. |
