<!-- The steps of /quorum:build, which /quorum:run follows too. Values in angle brackets that the caller
     gives (the plugin root, the arguments, and the plugin's settings) are listed in SKILL.md and run's SKILL.md. -->

# Build the active task

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

Use the slug in `<arguments>` (or with none, `quorum-active-task --adopt --by /quorum:build`).
With a slug, run `quorum-active-task --set <slug>` first, so this session's helpers find the task. When either
prints a line on stderr, say that line to the user. Work from the repo root.

**Picking up a sliced build.** If `base_sha` is set and `quorum-state get built_steps` lists any step, an earlier
build stopped partway: do step 1's **A left-over blind marker.** check, then skip to step 3 and build from
`quorum-plan next`. The check comes first on this path too: the early blind test starts once every step is built, so
a cut-off one leaves its marker on a task this paragraph picks up.

**Worktree.** If `quorum-state get worktree` prints a path and `quorum-active-task --code` prints another, the
task's code is in its own git worktree: call `EnterWorktree` with that `path` first, so you and the agents you start
work there. In a worktree, run one simple command per Bash call, with no `&&`, pipes into `bash` or `python`, or
variables in a git command: Claude Code refuses a command it can't show stays inside the worktree.

**Unfinished reviews.** First run `quorum-reviews heal <session>`. It marks any `/quorum:review` this session left
unfinished as `INTERRUPTED`, and removes a `--fix` marker it left, which would otherwise point this task's builder
at the review. If it prints ids, mention them in one line.

**Models.** Before the first builder, resolve the task's worker model as in
`<plugin root>/skills/pipeline-laws/models.md` (configured default: `worker_model` = <worker_model>,
`model_overrides` = <model_overrides>) (`--models` in `<arguments>` asks again); the spec stage has usually
recorded it. Start every builder below with `worker_model`, unless `model_overrides` names `builder`. The prover
runs on the session's model.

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

## 1. Check the status

`quorum-state get status` must be `BUILDING`, and `quorum-state get plan_approved` must be set (`/quorum:plan`
records it when the user approves `plan.md`), unless `quorum-state get fast` is `true`: a fast-path task has no plan.
Otherwise say what the status is and which command comes next (see
the `pipeline-laws` skill's stage map), then stop.

**A left-over blind marker.** If `.tasks/<slug>/.blind-mode-active` is there, a blind test of this task was cut off:
`rm -f .tasks/<slug>/.blind-mode-active`, stop any server it left running, and say so in one line. While it is there
the source guard keeps this session and its agents from reading the code. If you know a blind test of this task is
running in another session right now, leave the marker and stop instead: two stages can't work on one task at once.

## 2. Branch

**In its own worktree** when `<worktrees>` is `true` or `<arguments>` contains `--worktree` (a setting that reads as
a placeholder is off). The task's branch gets its own git worktree, so this working tree stays free: you can spec or
build another task here meanwhile.

A task may already have its worktree and be in it (one built on another task gets it at the spec): `start` below then finds
it and records `base_sha`, and items 2 and 3 are done.

First look for an `EnterWorktree` tool (ToolSearch `select:EnterWorktree` when your tools are deferred). If you have
none (some hosts, such as plugin evals, don't offer it, and their sandbox may not let git write `.git/worktrees`), the
agents can't follow the task into a worktree: make none. Say why in one line, say the task builds in this working tree
instead, and go on below, as for exit 3.

1. Run `quorum-branch start <slug> --worktree` (add `--fix` when `quorum-state get bug` is `true`, or `rd.md`
   describes a bug fix). It prints the branch,
   then the worktree's path, and records both `base_sha` and `worktree`. Exit 3 means one of these is in this working
   tree but not committed on the branch the worktree starts from: `CLAUDE.md`, `REVIEW.md`, the check script, an
   `AGENTS.md` that `CLAUDE.md` imports, or a symlinked `CLAUDE.md`'s target (a worktree gets committed files only; a
   file the repo does not have does not block): show what it printed, say the task would build in this working tree
   instead, and go on below. Exit 4 means no link could be made for the task's folder, or git couldn't make the
   worktree: show what it printed, say the task would build in this working tree instead, and go on below. Any other non-zero exit is a
   refusal: show what it printed and stop.
2. **Set it up.** A new worktree has no installed dependencies. Run the **Setup** command from the Verification Commands
   in `CLAUDE.md`, or `AGENTS.md` when `CLAUDE.md` imports it, in the worktree: `cd <path> && <setup>`. If that
   section has no Setup line, then with `--keep-going` run `quorum-detect-stack`'s `setup`, or nothing when it names none,
   write that down and add no line to the file. Otherwise ask the user once what a fresh checkout needs (offer `quorum-detect-stack`'s `setup`,
   and "nothing"; AskUserQuestion where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md`
   says), run it, and offer to add the answer as `- **Setup:** <command>` to the Verification Commands in
   the main working tree, in whichever of the two files holds the section. If it
   fails, show the output and stop: the checks can't pass without it.
3. **Move in.** Call `EnterWorktree` with `path` set to the worktree, so this session and every agent after it
   work there, and run one simple command per Bash call from then on (see **Worktree** above). Say where the task
   is, in one line. If you have no `EnterWorktree` tool (some hosts, such as plugin
   evals, don't offer it), the agents can't follow the task into the worktree: run `quorum-branch remove <slug>`
   (the branch stays). A non-zero exit is a refusal: show what it printed, leave the worktree, and stop (the branch
   is still checked out there, so it can't be built in this working tree). `remove` clears only `worktree`, and a
   task with `base_sha` set and no worktree counts as started in this working tree and holds it against other
   tasks. So ask whether a build ever ran, on every run, whatever an earlier run left: run
   `quorum-state --task <slug> get base_sha`, then `git rev-list --count <base_sha>..<branch>` with the commit that
   printed and the branch `start --worktree` printed. If the first prints nothing, nothing is recorded: go on. If
   either fails, show it and stop: the next run of the build comes through this step again.
   - **`0`:** the branch has no commit of its own, so nothing was built. Run
     `quorum-state --task <slug> clear base_sha`, and stop if it fails: nothing of the worktree is recorded then,
     and `start` below records `base_sha` again.
   - **Any other number:** a build ran in that worktree. Leave `base_sha`: the task's worktree is gone, and the
     task now counts as in this working tree and holds it.

   Say why in one line, say the task would build in this working tree instead, and go on below.

**Otherwise,** run `quorum-branch start <slug>` (add `--fix` when `quorum-state get bug` is `true`, or `rd.md`
describes a bug fix). It creates or
switches to the branch and records `base_sha`. If it refuses because of uncommitted changes, show `git status` and
ask the user to commit or stash. Never discard their changes.

Add `--switch-anyway` to that command only when `<arguments>` contains `--switch-anyway`, or the user chose "switch
anyway" at the question below. Never pass it on your own judgment, and `--yes` does not choose it.

**Exit 5 means the main working tree is busy:** another task there is building, in review, in a blind test or
escalated, or a `/quorum:review --fix` is running, so `start` did not switch the branch and recorded nothing. Show
what it printed. With `--keep-going` in `<arguments>`, take **A worktree** without asking, and write it down
(`<plugin root>/skills/pipeline-laws/asking.md`, **Answer or wait**). Otherwise, or when no worktree can be made, ask the user
with AskUserQuestion which way to go, worded as `<plugin root>/skills/pipeline-laws/asking.md` says:

- **A worktree:** build this task in its own worktree. Follow "In its own worktree" above.
- **Switch anyway:** run `quorum-branch start` again with `--switch-anyway`. The other task's builder and reviewers
  are then on the wrong branch until this working tree is switched back. Once it has switched, `start` prints one
  line on stderr that names what holds the tree (or says it could not tell): show that line to the user. Stdout is
  still the branch alone.
- **Stop:** change nothing, say what holds the working tree, and stop. This `start` recorded nothing. If the
  worktree path's step 3 led to this exit 5 and left `base_sha` (a build had run in the worktree it removed), say
  that too: this task's worktree is gone, and the task now counts as in this working tree and holds it. Otherwise
  nothing of this task is recorded.

If you came to this paragraph from the worktree path (`start --worktree` exited 3 or 4, or you have no
`EnterWorktree` tool), a worktree was already tried: offer only switch anyway or stop, and say in the question why a
worktree is not offered (what `start --worktree` printed, or that this host has no `EnterWorktree`).

## 3. Run the builder

**The builder's report.** Each builder start below ends with ``Report file: `.tasks/<slug>/build-report.md` ``,
which is `<path>` here. Before each builder start, and before asking it again, run
`rm -f <path> <path>.from-reply <path>.last-stop`, then run `date +%s` and keep the second it prints, then start or
ask the builder. Its SubagentStop hook can send it back to work after a first report, so the file may hold an earlier
report for a moment. When the builder hands back, check about once a second, for up to 10 seconds, until both hold:
`<path>.last-stop` exists with a modification second (`stat -c %Y`, else `stat -f %m`) no older than the second the
builder was started or asked again, and the file's first line equals the hand-back's status line (the reply up to
its last ` · `, or its first line if it has none). Then run
`quorum-report-check build .tasks/<slug>/build-report.md`. A file that never matches, or one that fails the check,
is a failed report: ask the same builder again, without starting it anew, to Write its report only, then wait and
check the same way. A second failure stops the build: say which report failed and show the line the helper printed.
If `quorum-state get status` prints `ESCALATED` after the builder hands back, the Stop hook escalated the task (its
checks failed or timed out `stop_block_limit` times in a row): stop and say so (a sliced build says which step, as
below), without the wait or the check.

Start the `quorum:builder` agent with this prompt (fill in the slug):

> Build task `<slug>` from its approved plan. Read `CLAUDE.md`, `REVIEW.md`, `.tasks/<slug>/rd.md`,
> `.tasks/<slug>/eval.md`, and `.tasks/<slug>/plan.md`. Implement the plan's steps on the current branch, run the
> checks, and commit. Note any deviation from the plan under its `## Deviations`. This is the first build; there are
> no review findings yet. Apply the shared test rule, `<plugin root>/skills/pipeline-laws/tests.md`. Apply the
> shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.

Report file: `.tasks/<slug>/build-report.md`

On the fast path, use this prompt instead:

> Build task `<slug>` from its spec; it's on the fast path, so there's no `plan.md`. Read `CLAUDE.md`, `REVIEW.md`,
> `.tasks/<slug>/rd.md`, and `.tasks/<slug>/eval.md`. Make the smallest change that meets the requirements on the
> current branch, run the checks, and commit. This is the first build; there are no review findings yet. Apply the
> shared test rule, `<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
> `<plugin root>/skills/pipeline-laws/writing.md`.

Report file: `.tasks/<slug>/build-report.md`

The builder's SubagentStop hook keeps it working until `.claude/hooks/verify-completion.sh` passes. When it hands
back, run `quorum-files record`, then wait for its report and check it as **The builder's report** says.

**A large plan is built a step at a time.** If `quorum-plan sliced` exits 0 (`plan.md` has 4 or more steps, and
the task isn't on the fast path), don't start one builder for the whole plan. One agent's context would have to
hold all of it, and a cut-off build would start again from nothing. Instead, while `quorum-plan next` prints a
step K (N is the number of `quorum-plan steps`):

1. Start `quorum:builder`, with `<mechanical_model>` as its `model` when `quorum-plan mechanical K` exits 0 and
   that setting is set (empty, or reading as a placeholder, means `worker_model`), with:

   > Build step K of task `<slug>`'s approved plan, and only that step. Read `CLAUDE.md`, `REVIEW.md`,
   > `.tasks/<slug>/rd.md`, `.tasks/<slug>/eval.md`, and `.tasks/<slug>/plan.md`. Steps <`quorum-state get
   > built_steps`, or "none"> are built and committed; don't redo them, and don't start later steps. Step K:
   > <`quorum-plan show K`>. Leave the repo's checks passing, commit one commit for this step, and note any
   > deviation under the plan's `## Deviations`, on a line that starts `- Step K: `. There are no review findings
   > yet. Apply the shared test rule,
   > `<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
   > `<plugin root>/skills/pipeline-laws/writing.md`.

   Report file: `.tasks/<slug>/build-report.md`

2. When it hands back (its SubagentStop hook has made the checks pass), `quorum-state push built_steps K`, then
   `quorum-files record`, at once: the commit and the checks don't depend on the report, so a report that fails
   later never builds step K again. Then wait for its report and check it as **The builder's report** says, run
   `quorum-say step K --since <the second you kept>`, and show what it prints as it is, in place of the hand-back:
   it is one line, or a card when the step went off the plan, and it names what the builder didn't verify. When
   `quorum-files record` printed a line to stderr, show that line under it.

If a step can't be finished (the Stop hook escalates the task after failed or timed-out checks), stop and say which
step. The next `/quorum:build` or `/quorum:run` starts at that step, not at the beginning. When `quorum-plan next`
prints nothing, every step is built: go on to the proof.

## 4. Report

Nothing is said about the build until the prover is done: what it finds goes into the same line. For one builder,
show the line `quorum-files record` printed to stderr, if it printed one.

Before the prover, run `quorum-overlap branch --card` and show its stdout as printed (its stderr lines are not
shown). The report only warns: the stage goes on whatever it prints, and nothing is asked. With nothing printed,
say nothing about overlap.

Then start `quorum:prover`:

> Task `<slug>`. Run `quorum-verify-stamp --task <slug> current` first. If it exits 0, the builder's checks have
> already passed at the changed scope on exactly this tree, so don't run them again: report
> `quorum-checks --task <slug> --changed` with Result `PASS` and Evidence `passed on this tree; quorum-verify-stamp
> current`. If it exits non-zero, run `quorum-checks --task <slug> --changed` and report what it does. Either way, run
> every row in `.tasks/<slug>/eval.md` except those whose Passes when starts with `Final proof only.`: the final
> proof runs those, so report each with Result `SKIPPED` and Evidence `final proof only`. Read `CLAUDE.md` first.
> Apply the shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.

Report file: `.tasks/<slug>/proof-build.md`; check it with `quorum-report-check proof .tasks/<slug>/proof-build.md`.
Then run `quorum-say built` and show what it prints as it is, with nothing added, in a `/quorum:run` too: one line, or
a card that names what changed from the plan, what the builder didn't verify, and each check that fails or couldn't
run. It takes the place of the builder's status line and the proof's `Result:` line. If any row fails (its `| FAIL |`
rows), offer to start the builder again with the failures (AskUserQuestion where it's offered, worded as
`<plugin root>/skills/pipeline-laws/asking.md` says). Once that builder is done, start `quorum:prover` again with
the same prompt and Report file, check the new `.tasks/<slug>/proof-build.md` as before, and run `quorum-say built`
again, so the proof and the line show the retried build.

The next steps are `/quorum:simplify-diff`, then `/quorum:review-loop`; for a MEDIUM or HIGH task the early blind test (`/quorum:blind-test`) comes first, between the two.
