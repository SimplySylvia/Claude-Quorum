<!-- The steps of /quorum:blind-test, which /quorum:run follows too. Values in angle brackets that the caller
     gives (the plugin root, the arguments, and the plugin's settings) are listed in SKILL.md and run's SKILL.md. -->

# Security pass and blind test

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

Work on the active task (`quorum-active-task --adopt --by /quorum:blind-test`) from the repo root. When it prints a
line on stderr, say that line to the user. You orchestrate: you don't test the app or review the code yourself, and
you never give the blind user anything from the source.

**Worktree.** If `quorum-state get worktree` prints a path and `quorum-active-task --code` prints another, the
task's code is in its own git worktree: call `EnterWorktree` with that `path` first, so you and the agents you start
work there. In a worktree, run one simple command per Bash call, with no `&&`, pipes into `bash` or `python`, or
variables in a git command: Claude Code refuses a command it can't show stays inside the worktree.

Don't run git commands that change the working tree, index, or history here (`stash`, `reset`, `checkout`, `commit`,
`rebase`); agents make the commits. Read-only git (`diff`, `log`, `status`, `show`) is fine.

**Models.** Before the first agent, resolve the task's model choices as in
`<plugin root>/skills/pipeline-laws/models.md` (configured defaults: `reviewer_model` = <reviewer_model>, `standard_model` = <standard_model>, `helper_model` = <helper_model>,
`model_overrides` = <model_overrides>) (`--models` in `<arguments>`
asks again). Start the security reviewer with `reviewer_model`, the a11y auditor with `standard_model`, and the
friction triager with `helper_model`; the blind user and the prover run on the session's model.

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

## 0. Preconditions

A MEDIUM or HIGH task comes here twice: for the **early run**, after the build and before review round 1, and for
the **later run**, after the review converges. The status (`quorum-state get status`) says which:

- `CONVERGED`: the later run, below.
- `BUILDING`: the early run. It needs all of: `base_sha` set (`quorum-state get base_sha`); a MEDIUM or HIGH risk
  (`quorum-state get risk`); `quorum-state get fast` not `true`; and the build finished: `quorum-plan sliced` fails
  (one builder built the whole plan), or `quorum-plan next` prints nothing (every step of a sliced plan is built).
  When all of them hold, follow "Early run (from `BUILDING`)" below, and nothing else in this section.
- Anything else, or a `BUILDING` task without one of those: say which command comes next and stop.

The later run:

- Risk (`quorum-state get risk`): LOW tasks don't get a blind test; their summary came from `/quorum:review-loop`.
- **Skipping the blind user.** Skip it only when all of these hold: `quorum-state get early_blind` is `clean`;
  `git diff --name-only <early_blind_sha>..HEAD` succeeds and every path it prints is a test path (it may print
  none); and the task is not a UI change (section 2, sub-step 6's test). A test path has a directory named `test`,
  `tests`, `__tests__`, `e2e`, `cypress` or `spec`, or a file whose name holds `.test.` or `.spec.` or ends in
  `.bats`; Markdown is never a test path. Otherwise set the status, count the run, and go on as below.
  Skip it also when `quorum-state get last_fix` is `blind-done`, whatever the rules above say: the second blind run's
  items were fixed, and the review loop checked that fix (section 4, **Carry on**).
- **A skipped run is not counted.** Leave the status `CONVERGED` and `blind_runs` as they are: don't set
  `BLIND-TEST`, and skip sections 2 and 3. `quorum-state log` a block `## Blind test skipped` saying why (the sha
  and the number of paths). Run the security pass where section 1 asks for one, with this in place of section 1's
  line: Report file: `.tasks/<slug>/blind/security-skipped.md`, checked with
  `quorum-report-check review .tasks/<slug>/blind/security-skipped.md`. If it has an `[IMPORTANT]` (grep the file),
  push each to `pending_findings` in section 4's line format, `quorum-state set status IN_REVIEW`, and say
  `/quorum:review-loop` is next; section 4's halt doesn't apply, since no run was counted. If it has none, go to
  the summary (section 5). A stop in a skipped run, including the section 5 proof, leaves `blind_runs` and the
  status as they are: `quorum-state log` a block `## Blind test stopped` naming the report and the line the helper
  printed, and tell the user.
- `quorum-state set status BLIND-TEST`. Keep this run's files in `.tasks/<slug>/blind/`, numbered by run
  (`run=$(quorum-state incr blind_runs)`).

**A stop in a counted run.** In a later run counted with `incr blind_runs`, a second failure of any report's check
(the security pass, the blind report, the accessibility pass, the triage, or section 5's proof) stops the run this
way. First, if section 2 has started, run its sub-steps 5 and 7 (blind mode off, tear down). Then
`quorum-state set blind_runs <run - 1>` and `quorum-state set status CONVERGED`, as the review loop sets its round
back, so `/quorum:blind-test` can run again and counts that as this run, not a second one. Then `quorum-state log` a
block `## Blind run <run> stopped` naming the report and the line the helper printed, and tell the user. A skipped
run and the early run never stop this way: each says what it does instead.

## Early run (from `BUILDING`)

The blind user tries the goal before any reviewer reads the code, so review round 1 reads a change that already
works. This run never halts the task and prints no summary.

1. Don't set `BLIND-TEST` and don't touch `blind_runs`: the status stays `BUILDING` until the last sub-step, and
   `blind_runs` counts only the later runs. `<n>` is one more than the number of `.tasks/<slug>/blind/early-[0-9]*.md`
   files (the triage files, `early-triage-<n>.md`, are not counted).
   **A left-over blind marker.** If `.tasks/<slug>/.blind-mode-active` is there, a blind test of this task was cut
   off: `rm -f .tasks/<slug>/.blind-mode-active`, stop any server it left running, and say so in one line. While it
   is there the source guard keeps this session and its agents from reading the code. If you know a blind test of
   this task is running in another session right now, leave the marker and stop instead: two stages can't work on
   one task at once.
2. Skip the security pass (section 1) and the live accessibility pass (section 2, sub-step 6): both read the
   reviewed code, so they wait for the later run.
3. Run section 2's sub-steps 1 to 5 and 7, with the server log in `blind/server-early-<n>.log` and, in place of
   sub-step 4's line and its check, Report file: `.tasks/<slug>/blind/early-<n>.md`, checked with
   `quorum-report-check blind .tasks/<slug>/blind/early-<n>.md` before sub-step 5 turns blind mode off.
4. Run the triage (section 3) on that report: its prompt names `.tasks/<slug>/blind/early-<n>.md` as the blind
   report, and in place of section 3's line and its check, Report file: `.tasks/<slug>/blind/early-triage-<n>.md`,
   checked with `quorum-report-check triage .tasks/<slug>/blind/early-triage-<n>.md`.
   A second failure of the blind report's check, or of its triage's, doesn't stop this run: go on to sub-step 5,
   which pushes nothing from a report that failed, and run no triage without a blind report that passed its check.
5. Push every `BLOCKER:` line of the report and every `CAUSED` item of the triage, and no `CAUSED-LOW` item, to
   `pending_findings`, one line each, in section 4's line format (grep them from the files). Nothing else of
   section 4 applies: a blocked early run never counts toward its halt.
6. `quorum-state set early_blind_sha <git rev-parse HEAD>`. Then `quorum-state set early_blind clean` only when
   nothing was pushed and the blind user returned a report (`blind/early-<n>.md` passed `quorum-report-check blind`,
   so it is there, not empty, and has a `Result:` line) and its triage, if one ran, passed
   `quorum-report-check triage`; otherwise `quorum-state set early_blind blocked`, as after a second failure of
   either check. A blind user that crashed or returned nothing gives `blocked` with nothing pushed, so the later
   blind user runs.
7. `quorum-state log` a block `## Early blind test <n>` with the result, the blockers and the triage counts, with
   `CAUSED-LOW` counted separately, and the line `quorum-files record` printed to stderr, if it printed one.
8. `quorum-state set status IN_REVIEW`, show what `quorum-say --task <slug> tried early <n>` prints, as it is, and say
   the next step is `/quorum:review-loop`: it fixes what was pushed
   first, and its round 1 reviews the build and that fix together.

## 1. Security pass

Run it when the risk is HIGH, or MEDIUM and `<security_on_medium>` is `true` (if that reads as a
placeholder, it's off). Start `quorum:security-reviewer` with:

> Task `<slug>`. Review the diff range `<base_sha>..HEAD` for exploitable vulnerabilities. Read `REVIEW.md`,
> `CLAUDE.md`, and `.tasks/<slug>/rd.md` first. Apply the shared writing rule,
> `<plugin root>/skills/pipeline-laws/writing.md`.

Report file: `.tasks/<slug>/blind/security-<run>.md`; check it with
`quorum-report-check review .tasks/<slug>/blind/security-<run>.md`. A second failure stops the run (**A stop in a
counted run.**, section 0). Every finding in it blocks.

## 2. Blind test

1. Read the **user goal for the blind test** from `rd.md` and the dev/start command and entry point from
   `CLAUDE.md`. If `rd.md` has no goal, write one from the requirements: one sentence, what a user would try.
2. Run `quorum-files record`, then turn on blind mode: `touch .tasks/<slug>/.blind-mode-active`. It blinds this
   task's sessions only, so other tasks' work goes on. Whatever happens next, remove it at the end (sub-step 5 below).
3. If the app is a server, start it in the background with its dev command, logging to `blind/server-<run>.log`,
   and wait until it answers. When the repo has a saved recipe, `.claude/skills/run-*/SKILL.md`, follow its steps to
   start the app instead (the one for the app this task changes). Use local, temporary, or synthetic data only; never production or shared databases.
   A CLI needs no start.
4. Start `quorum:blind-user` with only this, and its `Report file:` line (no file names from the source, no hints about the implementation):

   > Goal: <goal>. Start here: <URL or command>. You're a first-time user; reach the goal through the app.

   Report file: `.tasks/<slug>/blind/blind-<run>.md`. Check it with
   `quorum-report-check blind .tasks/<slug>/blind/blind-<run>.md`, and on a failure start the blind user once more,
   both before sub-step 5: the blind user needs blind mode on and the app running. A second failure stops a counted
   run (**A stop in a counted run.**, section 0); the early run goes on as it says.
5. Turn off blind mode: `rm -f .tasks/<slug>/.blind-mode-active`. Do this even if the blind user failed or errored.
6. **Accessibility, for UI changes** (`rd.md` says "UI change: yes", or `git diff --name-only <base_sha>..HEAD`
   changes markup, components, or styles). With the app still running, start `quorum:a11y-auditor`:

   > Mode: live. Task `<slug>`. Start here: <URL>. Check the screens in this goal: <goal>. Read `CLAUDE.md`,
   > `REVIEW.md`, and `.tasks/<slug>/rd.md` first. Apply the shared writing rule,
   > `<plugin root>/skills/pipeline-laws/writing.md`.

   Report file: `.tasks/<slug>/blind/a11y-<run>.md`. Check it with
   `quorum-report-check review-live .tasks/<slug>/blind/a11y-<run>.md`, and on a failure start the auditor once
   more, both before sub-step 7: it needs the app running. A second failure stops the run (**A stop in a counted
   run.**, section 0). A CLI-only change skips this step.
7. **Tear down, always:** stop the server if you started one, and check `.tasks/<slug>/.blind-mode-active` is gone.

## 3. Triage friction

If the blind report has any `FRICTION:` lines, start `quorum:friction-triager`:

> Task `<slug>`. Diff range `<base_sha>..HEAD`. Blind report: `.tasks/<slug>/blind/blind-<run>.md`. Sort every
> friction item and draft follow-ups. Apply the shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.

Report file: `.tasks/<slug>/blind/triage-<run>.md`; check it with
`quorum-report-check triage .tasks/<slug>/blind/triage-<run>.md`. A second failure stops the run (**A stop in a
counted run.**, section 0).

## 4. Route

Collect the blocking problems from the files with grep, and show the other hand-backs, not the files: every
`[IMPORTANT]` from the security pass and the accessibility pass, every `BLOCKER:` line from the blind test, and
every `CAUSED` item (not `CAUSED-LOW`) from the triage. Other friction doesn't block: `CAUSED-LOW` items never block
and never count toward the halt. In place of the blind user's and the triager's hand-backs, show what
`quorum-say --task <slug> tried last <run>` prints, as it is.

- **None:** go to the summary (step 5).
- **Some, and `blind_runs` is 1:** push each one to `pending_findings` as one line, for example
  `quorum-state push pending_findings "[IMPORTANT] blind test: export data/empty.json — Pattern Category: User-facing failure — printed a traceback; expected a header row"`.
  Then `quorum-state set status IN_REVIEW` and tell the user to run `/quorum:review-loop`, which fixes them
  first, reviews the fix, and returns here.
- **Some, and `blind_runs` is 2 or more:** **Carry on** (below) when all of these hold: `<stop_at_limit>` is not
  `true` (a value that reads as a placeholder is `false`); the risk is not HIGH; the blind report's `Result:` is
  `REACHED`; and every blocking problem is a `CAUSED` item, so there is no `BLOCKER:` line and no `[IMPORTANT]` from
  the security or accessibility pass. Otherwise the fixes aren't converging. `quorum-state set status HALTED`,
  `quorum-active-task --clear`, and `quorum-state log` a post-mortem, under the heading `## Post-mortem`, with two
  redesign options, in the shape `skills/review-loop/steps.md` section 5 gives. Tell the user to run `/quorum:spec-and-eval --redesign <slug>`.

**Carry on.** Another blind test rarely settles friction like this, so the task goes on, and the human review sees
what was left. No third blind test runs.

1. Sort the `CAUSED` items. One is **wording** when the changed `path:line` it cites is text a person reads (a guide,
   help text, a message, a label) and changing only those words answers it. Every other one is **saved**. When
   `quorum-state get last_fix` prints anything, the task has had its last fix: every item is saved.
2. `quorum-state log` a block that starts with the heading `## Default taken` and this line, as it is written here:
   `- default: <last-fix or follow-ups> · from: blind · fixing: <n> · saved: <m>`, with `last-fix` when any item is
   wording. Under it, name each item, with `fixing` or `saved` before it and why. Say in the chat, in one line, that
   you carried on instead of stopping.
3. With wording items: push each to `pending_findings` as above, `quorum-state set status IN_REVIEW`, then
   `quorum-state set last_fix blind`, and say `/quorum:review-loop` is next: it fixes them, checks that fix once, and
   comes back here for the summary. With none, go to the summary (step 5).

`quorum-state log` a short block for this run either way: the security and accessibility summary lines, the blind
test result, the blockers, the triage counts, with `CAUSED-LOW` counted separately, and the line `quorum-files
record` printed to stderr, if it printed one.

## 5. Stage 8 summary

1. **Verification proof:** first run `quorum-validate --task <slug> approved` and show what it prints. It compares the
   spec's requirements and checks with the ones approved. On exit 1 they changed without the user unlocking them: stop
   before the prover, and ask the user to choose (in a `/quorum:run` it waits as `checks`:
   `<plugin root>/skills/pipeline-laws/asking.md`, **Answer or wait**). To keep the change, they run
   `! quorum-state --task <slug> push unlocked .tasks/<slug>/<the file>` themselves; to undo it, they copy the file back
   from `.tasks/<slug>/approved/`. Never do either for them. Then `quorum-files record` (show the line it printed to
   stderr, if it printed one), and start `quorum:prover` with:

   > Final proof. Task `<slug>`. Base commit `<quorum-state get base_sha>`. Run
   > `quorum-checks --task <slug> --reuse <--full or --changed>` and every row in `.tasks/<slug>/eval.md`, then give each
   > requirement in `.tasks/<slug>/rd.md` a verdict. Read `CLAUDE.md` first. Apply the shared writing rule,
   > `<plugin root>/skills/pipeline-laws/writing.md`.

   The checks run at the scope `<final_checks>` sets: `--full`, or `--changed` when it is `ci`, which leaves the
   whole suite to the repo's CI. `--reuse` counts a pass at that scope on exactly this tree and runs nothing again.

   Report file: `.tasks/<slug>/proof-final.md`; check it with `quorum-report-check proof .tasks/<slug>/proof-final.md`,
   and show what `quorum-say --task <slug> proven` prints, as it is, and the path. A second failure stops as section 0 says: a counted run by **A stop in
   a counted run.**, a skipped run by its own stop. When every check passes and every requirement is MET, this
   summary is the gate before human review. `quorum-state` refuses `READY`
   and `AWAITING-HUMAN` without this file, at HEAD, with no failed check and every requirement MET, so see that it
   is saved before setting the status. If a requirement's verdict is
   PARTIAL, MISSING, or CONTRADICTS, it goes back to the review loop: push each to `pending_findings` as one line,
   `[IMPORTANT] <its file:line, or .tasks/<slug>/rd.md> — Pattern Category: Unmet requirement — requirement <n>:
   <the evidence>`, then `quorum-state set status IN_REVIEW`. The loop fixes it first and reviews the fix, under its
   round cap. If
   anything else fails, say so and stop without changing the status.
2. **Risk tier**, the review rounds, and the blind-test runs. When `state.md` has a `## Default taken` block, say what
   Quorum carried on past instead of stopping: what it fixed, and each saved item, so the human review looks there
   first. When `quorum-state --task <slug> choices` prints anything, the card lists what was decided without the user.
3. **Rollback plan:** the one step from `rd.md`.
4. **Changes:** `git diff --stat <base_sha>..HEAD` and `git log --oneline <base_sha>..HEAD`.
5. **Verdict:** "Waiting for your review." Name the files most worth a human's time and why. For HIGH, say an
   architectural sign-off is required.
6. To consider separately: the items a `## Default taken` block saved, each with a follow-up draft you write from its
   triage line; the proof's **Unrequested** code, the CAUSED-LOW, RELATED and DATA-GAP items and their
   follow-up drafts from every triage file of the task (`blind/triage-<n>.md` and `blind/early-triage-<n>.md`), not
   only the newest, grouped by file, each group headed by its file name, latest run first: the `triage-<n>.md` files
   from the highest `<n>` down, then the `early-triage-<n>.md` files from the highest `<n>` down (numbers compared as
   numbers); an item that repeats is listed under each file it appears in (offer to file them where the user tracks
   work, and file nothing without a yes; AskUserQuestion where it's offered, worded as
   `<plugin root>/skills/pipeline-laws/asking.md` says), the accessibility pass's "Needs a human" list, and
   non-blocking review findings.

When the run was skipped because `last_fix` is `blind-done`, the blind report is still the newest `blind/blind-<n>.md`,
and the next paragraph doesn't apply.

**How it's shown.** Items 2 to 5 are one card: run
`quorum-say --task <slug> review --look '<file:line>: <why>'`, with a `--look` for each file most worth a human's time
(three at most, each reason in plain words), and show what it prints as it is. Write a `'` in a reason as `'\''`. Don't
write those items out again, apart from the diff stat's last line and, for HIGH, that an architectural sign-off is
required. Item 6 follows, a line each.

After a skipped run the blind report is `blind/early-<n>.md`, `<n>` the newest early run: item 2 says the later blind
user was skipped and names that report, and item 6 takes the CAUSED-LOW, RELATED and DATA-GAP items and their
follow-up drafts from every triage file of the task, not only the newest, grouped by file, each group headed by its
file name, latest run first: the `triage-<n>.md` files from the highest `<n>` down, then the `early-triage-<n>.md`
files from the highest `<n>` down (numbers compared as numbers); an item that repeats is listed under each file it
appears in (an early triage exists only when its report had `FRICTION:` lines).

Then `quorum-state set status AWAITING-HUMAN` and `quorum-active-task --clear`. Suggest lessons, then
`/quorum:pr-draft`.

**Lessons.** Only suggest them: `/quorum:codify-lesson` asks the user before it writes a rule.

- If an earlier blind run found blockers (its `blind-<n>.md`, `security-<n>.md`, `a11y-<n>.md`, and `triage-<n>.md`),
  every reviewer missed them. For each one a reviewer could have caught from the diff, suggest a lesson.
  An early run's blockers (`early-<n>.md`, `early-triage-<n>.md`) were found before any review, so no reviewer
  missed them: suggest no lesson for those.
- Run `quorum-lessons <slug>` again: the fixes may have kept a Pattern Category the review loop kept before.
- Leave out any that `quorum-learned-rule list` already covers, or that the review loop already suggested.

Give each one a line: what was missed, and `/quorum:codify-lesson <what went wrong, in a few words>`.
