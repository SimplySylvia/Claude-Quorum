<!-- The steps of /quorum:build, which /quorum:run follows too. Values in angle brackets that the caller
     gives (the plugin root, the arguments, and the plugin's settings) are listed in SKILL.md and run's SKILL.md. -->

# Build the active task

Use the slug in `<arguments>` (or with none, `quorum-active-task --adopt --by /quorum:build`).
With a slug, run `quorum-active-task --set <slug>` first, so this session's helpers find the task. When either
prints a line on stderr, say that line to the user. Work from the repo root.

**Picking up a sliced build.** If `base_sha` is set and `quorum-state get built_steps` lists any step, an earlier
build stopped partway: do step 1's **A left-over blind marker.** check, then skip to step 3 and build from
`quorum-step next`. The check comes first on this path too: the early blind test starts once every step is built, so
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

**Reports.** What a `Report file: <path>` line in a step means (what goes in the agent's prompt, how you wait for the file
and check it, and what a failure does) is in `<plugin root>/skills/pipeline-laws/shared-rules.md`, with what to do when
`git` fails. Read that file now, before the first agent starts, unless its text is already in this conversation.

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

1. Only when you found an `EnterWorktree` tool, run `quorum-branch start <slug> --worktree` (add `--fix` when
   `quorum-state get bug` is `true`, or `rd.md` describes a bug fix). It prints the branch, then the worktree's path, and records both `base_sha` and `worktree`. Exit 3 means one of these is in this working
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

**The builder's report.** Each builder start below ends with ``Report file: `.tasks/<slug>/build-report.md` ``. Run
`quorum-step next` before each builder start and keep the second its `since` line prints, then start the builder. It
makes room for the report. To ask the same builder again, or to start one again after a failed proof, run
`quorum-report-check --clear .tasks/<slug>/build-report.md` instead, and keep the second it prints, then start or ask
the builder.

When the builder hands back (one cut off by an error of Claude's service hasn't: **Reports.** says what to do then),
run `quorum-step built --since <that second>`, with the step's number after `built` when it built one step. It records
the changed files and the built step, waits up to 10 seconds for the report of the builder's last stop (its
SubagentStop hook can send it back to work after a first report), checks it as `quorum-report-check build
.tasks/<slug>/build-report.md` does, and prints:

- a `report` line with the file's first line, which is the hand-back's status line (the reply up to its last ` · `, or
  its first line if it has none). If it isn't, run it once more. A file that never matches is a failed report.
- a `failed` line: the report failed. Ask the same builder again, without starting it anew, to Write its report only,
  then run `quorum-step built` again with the new second. A second failure stops the build: say which report failed
  and show the line the helper printed.
- `escalated yes`: the Stop hook escalated the task (its checks failed or timed out `stop_block_limit` times in a
  row). Stop and say so (a sliced build says which step, as below).
- after a blank line, what to show the person, if anything.

`quorum-step next` says how to build: `whole yes` is one builder for everything, with the prompt just below; a `step`
line is **A large plan is built a step at a time.**, further down; `done yes` means every step is built, so go on to
the proof.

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
back, run `quorum-step built` as **The builder's report** says.

**A large plan is built a step at a time.** When `quorum-step next` prints a `step` line (`plan.md` has 4 or more
steps, and the task isn't on the fast path), don't start one builder for the whole plan. One agent's context would
have to hold all of it, and a cut-off build would start again from nothing. Instead, for each step K of N that it
prints (the `step` and `of` lines):

1. Start `quorum:builder`, with `<mechanical_model>` as its `model` when it printed `mechanical yes` and that setting
   is set (empty, or reading as a placeholder, means `worker_model`), with:

   > Build step K of task `<slug>`'s approved plan, and only that step. Read `CLAUDE.md`, `REVIEW.md`,
   > `.tasks/<slug>/rd.md`, `.tasks/<slug>/eval.md`, and `.tasks/<slug>/plan.md`. Steps <its `built` line> are built
   > and committed; don't redo them, and don't start later steps. Step K: <the text it printed after the blank line>.
   > Leave the repo's checks passing, commit one commit for this step, and note any deviation under the plan's `##
   > Deviations`, on a line that starts `- Step K: `. There are no review findings yet. Apply the shared test rule,
   > `<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule, `<plugin
   > root>/skills/pipeline-laws/writing.md`.

   Report file: `.tasks/<slug>/build-report.md`

2. When it hands back (its SubagentStop hook has made the checks pass), run `quorum-step built K --since <the second
   you kept>` as **The builder's report** says. It records step K as built before it looks at the report, so a report
   that fails never builds step K again. Show what it prints after the blank line as it is, in place of the hand-back:
   it is one line, or a card when the step went off the plan, and it names what the builder didn't verify. Then run
   `quorum-step next`.

If a step can't be finished (the Stop hook escalates the task after failed or timed-out checks), stop and say which
step. The next `/quorum:build` or `/quorum:run` starts at that step, not at the beginning. When `quorum-step next`
prints `done yes`, every step is built: go on to the proof.

## 4. Report

Nothing is said about the build until the prover is done: what it finds goes into the same line. For one builder,
show what `quorum-step built` printed after its blank line, if anything.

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
