---
name: run
description: >-
  Take a Quorum task through the whole pipeline in one command, from spec to the end gate (merge into the local
  default branch, draft a PR, or stop). When the task waits for you and a map has another one ready, it goes on with that
  one. It answers the easy questions itself, writes each answer down, and stops only
  where you must decide (a high risk tier or plan, a choice only you can make, the requirements drawn from a ticket,
  mockup sign-off, a change to the approved checks, a halt, the human review, and the end gate). With --step it asks
  every question.
  Starts a new task from a request, or the next ready task of a cleared /quorum:map with --map, or continues the
  active one, or the task you name by its slug, from wherever it stopped. With --fast, a LOW task takes the fast
  path: a short spec, a build, one reviewer, and the proof, with no plan round. Follows the same steps as each stage
  command, keeps every gate and check, pushes and opens a PR only when the user says yes to its description, never
  merges a PR, and merges into the local default branch only when the user chooses it at the end gate.
disable-model-invocation: true
argument-hint: "[<what to build> | <slug> | --map <map> | --from-ticket <ref>] [--bug] [--deep-research [quick|standard|deep]] [--fast] [--worktree | --no-worktree] [--switch-anyway] [--until spec|plan|build|review|blind|pr] [--step] [--yes] [--research | --no-research] [--models]"
---

# Run the pipeline

You take one task through Quorum's stages, one after another, by following each stage's own steps. You add no
shortcuts: every check, gate, and agent a stage command runs, you run, and its rules (the Stop hook, the proof
before `READY`, the round caps) hold as they always do.

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

## Values

The stage steps use these. A setting that still reads as `${user_config…}` wasn't set: use its default.

- `<plugin root>`: `${CLAUDE_PLUGIN_ROOT}`
- `<session>`: `${CLAUDE_SESSION_ID}`
- `<max_rounds>`: ${user_config.max_rounds} (default `3`)
- `<stop_at_limit>`: ${user_config.stop_at_limit} (default `false`)
- `<nit_cap>`: ${user_config.nit_cap} (default `2`)
- `<security_on_medium>`: ${user_config.security_on_medium} (default `false`)
- `<reviewer_model>`: ${user_config.reviewer_model} (default `ask`)
- `<standard_model>`: ${user_config.standard_model} (default `ask`)
- `<worker_model>`: ${user_config.worker_model} (default `ask`)
- `<helper_model>`: ${user_config.helper_model} (default `ask`)
- `<model_overrides>`: ${user_config.model_overrides} (default empty: no agent overrides its group)
- `<final_checks>`: ${user_config.final_checks} (default `full`)
- `<worktrees>`: ${user_config.worktrees} (default `false`)
- `<mechanical_model>`: ${user_config.mechanical_model} (default empty: `worker_model`)
- `<open_plan_page>`: ${user_config.open_plan_page} (default `true`)
- `<clear_gate>`: ${user_config.clear_gate} (default `30`)
- `<arguments>`: what this skill passes to each stage (the **Arguments** column below), not its own.

This run's own arguments: `$ARGUMENTS`. They hold an optional request (what to build), which may instead be an
existing task's slug, which continues that task (section 1, **A task's slug**), and these flags:
`--until <stage>`, `--step`, `--yes` (only when the user typed it), `--research` or `--no-research`, `--models`, `--fast`,
`--worktree` or `--no-worktree`, `--switch-anyway` (only when the user typed it), `--bug`, `--deep-research [quick|standard|deep]`,
`--map <map>`, and `--from-ticket <ref>`.

**`--map <map>`** starts the next ready task of a cleared map (`/quorum:map`) instead of a request: the first task in
its `tasks.md` whose blockers have merged and that no other session took. `quorum-map --map <map> take-task <session> --stack`
prints its number and claims it, so two sessions on one map never start the same task. The spec starts from the map's
decisions, so it doesn't ask again what the map decided. When that task waits for the user or ends, the run takes the next
ready one (section 2, **Moving on**). If it prints nothing for the first task, show `quorum-map --map <map> tasks`
(what's started, taken, merged, and waiting on what) and stop.

**`--from-ticket <ref>`** starts a new task from a ticket (a GitHub issue, or a connected tracker's ticket) instead
of a request: the spec stage gets the flag and saves the ticket as quoted data in `ticket.md` before writing the spec.
`--from-ticket` can't be combined with a request or `--map`: if the run has either, say so and stop.

**`--deep-research`** researches the approach with several researchers in parallel, each through one lens, and
checks every claim against its source (`skills/research/steps.md`), instead of one researcher. You approve the
sub-questions first.

**`--bug`** treats the request as a bug: the spec reproduces it before anything else, the reproduction becomes the
first check, and the final proof must show it fixed (`Bug: VERIFIED`).

**`--worktree`** builds the task in its own git worktree (as the `worktrees` setting does for every task): the build
stage gets it, and the stages after it work there. This working tree stays free for another task meanwhile.
**A task from a map gets its own worktree by default,** so one that waits for the user keeps its files while the run goes
on with another: count `--worktree` as given for it, unless the run has `--no-worktree` or `--step`, or `EnterWorktree`
isn't among your tools. In those three cases leave out `--stack` from `take-task` too.

**A task built on another one.** When no map task is ready, `take-task --stack` may print a second word: the slug of a
finished task that waits for the user's review or merge. The new task is built on that one's branch, so it has its code. At
most three unmerged tasks stand on each other. `skills/spec-and-eval/steps.md`, **From a map**, says what the spec stage
does with it. The user reviews and merges the lower one first.

**`--switch-anyway`** lets the build switch this working tree's branch although another task is building, in
review, in a blind test or escalated here, or a `/quorum:review --fix` is running. Without it the build stops and
asks: a worktree, switch anyway, or stop. With it, that task's builder and reviewers are on the wrong branch until
this working tree is switched back. The build stage gets it, and so does the end gate's `quorum-branch merge` when
it must switch the main working tree to the default branch (where it then leaves it), only when the user typed it;
`--yes` does not choose it.

**It keeps going, unless the run has `--step`.** A run without it adds `--keep-going` to the arguments of every stage you
follow. The user never types that flag. It makes the stage follow
`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md`, **Answer or wait**: the table of the questions you answer and write
down, and of those that wait for the user. Read that section before the first stage; it holds for this skill's own questions
too. **`--step`** is for a user who wants to go step by step: the stages get no `--keep-going`, and ask every question
their steps name. The run has it when `quorum-run saved` prints a `step` line, which `quorum-run enter` also writes when
`.claude/quorum.json` holds `"step": true`.

**`--fast`** puts a new LOW task on the fast path: a short spec with no spec reviewers, no mockup, no plan round, a
build, a review by the Logic & Edge-Case Hunter alone (still with the voter and the round cap), the proof, and the end
gate. It drops ceremony, not checks: the Stop hook, `eval.md`, and the proof before `READY` hold as always. The spec
steps record it in `state.md` (`fast: true`), and the later stages read it from there, so it only matters when the
run starts a new task; for a MEDIUM or HIGH task, or with `--from-ticket`, it's dropped.

## 1. Before the first stage

- If `REVIEW.md` or `.claude/hooks/verify-completion.sh` is missing, suggest `/quorum:init-pipeline` and stop.
- Run `quorum-run enter ${CLAUDE_SESSION_ID}`, adding to that one call only the flags the user gave of
  `--until <stage>`, `--step`, `--yes`, `--research`, `--no-research`, `--deep-research [level]` and `--models`. When `enter`
  prints a line on stderr (it adopted the task a clear left), say that line to the user. Then read
  `quorum-run saved ${CLAUDE_SESSION_ID}`: the marker's lines but its start time. When they hold a `carried` line,
  the run carries the settings of the run that a clear or a `/clear` offer paused, and its saved lines count as
  given: `until <stage>`,
  `step`, `yes`, `research`, `no-research`, `deep-research <level>` and `models` as those flags, `slug <slug>` as the task
  it was on, and `stages <n>` as the stages it already followed. A saved `yes`, `until` and `stages` count only
  while the run is on the saved slug (`quorum-run slug` drops them when the run takes another task).
  Until the task's build starts, `hooks/run-guard.sh` blocks you from editing files outside `.tasks/` or committing:
  the stages before the build read the code, and the builder writes it. It doesn't watch Bash, so don't write the
  code from Bash either.
- Run `quorum-state sweep` in a Bash call with a 600000 ms timeout: it checks every finished task, and `gh` for those
  with a `pr`. It marks `MERGED` each `READY` or `AWAITING-HUMAN` task whose work merged
  (`<plugin root>/guides/reference.md`, The MERGED status, **`quorum-state sweep`**). When it prints slugs, show them
  in one line (`Marked MERGED: a b`). On exit 3, show its stderr line. On any other non-zero exit, or when the call is
  cut off, show what it printed: the slugs printed so far are `MERGED`, and the next sweep checks the rest. Go on in
  every case.
- Run `quorum-session leftovers`: it lists the files that another session left behind. Say its stderr line (it adopted
  this session's own files after a clear) in one line, as `enter`'s is.
  - When it prints lines and `quorum-run saved ${CLAUDE_SESSION_ID}` has no `leftovers-asked`, show the lines. Say what
    they are: another session's pointer, run marker or map marker. The hints are not proof that a session is open or
    over.
  - Without `--step`, or with `--yes` (given or carried), say they were left alone and not asked about. Remove nothing,
    and run no `asked`.
  - With `--step` and no `--yes`, ask which sessions' files to remove, with AskUserQuestion where it's offered, worded as
    `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says. Use one multi-select question per 4 ids, in the
    list's order, up to 4 questions per call, and further calls as needed. Each option is a session id, with its
    kinds, slug, time and what removing does (it removes that session's pointer, run marker and map marker). No
    option is preselected. A question that holds one id is single-choice, with two options: remove that session's
    files, or keep them.
  - After the last answer, run `quorum-session leftovers --remove <id>` for each id the user picked. Then run
    `quorum-run asked ${CLAUDE_SESSION_ID}` once.
  - With `leftovers-asked` present, show nothing and ask nothing.
- **A task's slug.** Let `<main>` be `quorum-active-task --main`. The request continues an existing task, not a new
  one, when all three hold, checked in this order:
  1. The request is exactly one word that matches `^[a-z0-9][a-z0-9.-]*$`. Check the match first, and build no path
     from the word before it.
  2. `<main>/.tasks/<word>/state.md` exists. `<main>` holds every task's folder, so a session in a task's worktree
     finds them too.
  3. `quorum-state --task <word> --root <main> get kind` doesn't print `review` (a standalone review's folder isn't
     a task to continue).

  A one-word request that names an existing task continues it, even when the user meant a new request with the same
  word. A word that names no task stays a request for a new task. For a slug:
  - With `--map` or `--from-ticket`, say the slug can't be combined with them, run
    `quorum-run leave ${CLAUDE_SESSION_ID}`, and stop. This stop prints no stop card.
  - Otherwise run `quorum-active-task --set <slug>`, then `quorum-active-task`. A stderr line from `--set` about
    another session's pointer is a warning: its exit is still 0, and the **`--set`'s warning** rule
    in section 3 says what to do with it. Decide on `--set`'s exit and the next output.
  - If `--set` exits non-zero, or `quorum-active-task` prints anything but `<slug>`, another task holds this working
    tree. Let `<code>` be `quorum-active-task --code`. The stop message first names what holds the tree:
    - when `<code>` differs from `<main>`, the worktree `<code>`: this session is in another task's worktree;
    - when `<code>` is `<main>`, the branch `git -C <main> branch --show-current` prints, another task's `feat/` or
      `fix/` branch. (On any other branch, `--set` makes `quorum-active-task` print `<slug>`.)

    Then it gives the fix, from where the task's code is: `quorum-state --task <slug> --root <main> get worktree`.
    When `worktree` is set, say to start a session in that path. When it isn't, the code is in `<main>`: when
    `<code>` differs from `<main>`, say to start a session in `<main>`. When `<main>` is on another task's `feat/` or
    `fix/` branch, name that branch (if not named already) and give `git switch <default>` in `<main>` (`<default>`
    as `quorum-branch default --strict` prints it), and say that this takes the main working tree off that task,
    which is still building there. Then say `/quorum:run <slug>` continues, run
    `quorum-run leave ${CLAUDE_SESSION_ID}`, and stop. This stop prints no stop card. For example:
    - in `<main>` on `feat/other`, with the task's worktree set: "`<main>` is on `feat/other`, task other's branch.
      Start a session in `<worktree>`."
    - in task bar's worktree, with no worktree set for the task: "This session is in `<code>`, task bar's worktree.
      Start a session in `<main>`."
  - Else go to section 2 with the run's flags as given, and skip **A request and an active task**. A `MERGED` task
    stops at its row. A `HALTED` one stops at its row, which names the redesign command.
- **The active task.** The two cases below share one lookup, the call the next case names. When it prints a line on
  stderr (it adopted the task a clear left), say that line to the user.
- **A request and an active task** (a request other than a task's slug, or `--from-ticket <ref>`, and
  `quorum-active-task --adopt --by /quorum:run` prints a slug whose status isn't `READY`, `AWAITING-HUMAN`,
  `HALTED`, or `MERGED`): without `--step`, start the new one, and say in one line that the other task keeps its place and
  `/quorum:run <its slug>` goes on with it. With `--step`, ask whether to continue that task or start the new one
  (AskUserQuestion where it's offered, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says). Starting the new one leaves the
  old task's files as they are; it only stops being active (`quorum-active-task --clear`).
- **What waits for the user.** With no request, run `quorum-say waiting` and show what it prints, as it is: every task that
  waits, the oldest first. With a request, don't. On exit 1 nothing waits: say nothing.
- **No request and no active task:** when `quorum-run saved` gave a `slug <slug>` line and
  `<main>/.tasks/<slug>/state.md` exists, that task is the run's, and nothing below is asked: go on as for a
  request that is a task's slug (above), from `quorum-active-task --set <slug>`. Otherwise, when
  tasks wait, ask which to take up: the oldest three as options, each with its question, and going on without them. A task
  the user picks is a request that is its slug (above). Close or change none that they don't pick. When nothing waits, or
  they go on without them: if `quorum-active-task --list` shows unfinished tasks (a status other than `READY`, `AWAITING-HUMAN`, `HALTED`, and
  `MERGED`), for example ones building in their own worktrees, ask whether to continue one of them
  (`quorum-active-task --set <slug>`) or start a new task. If `quorum-map list` shows a map,
  and `quorum-map --map <map> next-task` finds a ready task in it, offer that too. Otherwise ask what to build, then
  go on with the answer as the request. Also offer, as tasks to continue, each `READY` or `AWAITING-HUMAN` task whose
  check after a local merge failed or never reported (`quorum-state --task <slug> get merge_check` prints `failed`
  for a task `--list` shows), with `quorum-active-task --set <slug>`: the end gate takes it up again. Ask each of
  these with AskUserQuestion where it's offered, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md`
  says.
- **The opening line.** Before you follow the first stage, and before any question it asks, send this line as a
  message of its own. Every run sends it, a continued run and a run after a clear included: it is how the user
  learns where the run will stop, so never skip it or fold it into a question. Run
  `quorum-say --task <slug> start`, or `quorum-say start --new` when the run has no task yet, and show what it prints as
  it is. Add each of these only when it applies:

  - `--until <stage>` and `--yes`, as the run has them (typed or carried).
  - `--keep-going`, unless the run has `--step`.
  - `--offers-clear`, with `--step`, unless the run has `--yes` (typed or carried) or `<clear_gate>` is `0`.
  - `--carried '<settings>'` when the run carries the settings of a run that a clear or a `/clear` offer paused, each
    one named, for example `--carried '--until review, --yes, task x, 3 stages'`.

## 2. The loop

Repeat: read the status, find its row, follow that stage's `<plugin root>/skills/<stage>/steps.md` with the row's
arguments, and go round again.

**Keep the slug.** Once the task exists (the active one from step 1, or the one the spec creates), always read its
status with `quorum-state --task <slug> get status`, and run `quorum-run slug ${CLAUDE_SESSION_ID} <slug>` as soon
as the run knows its task (in section 1, or once the spec creates it). Run `quorum-run stage ${CLAUDE_SESSION_ID}`
before each stage you follow. The marker keeps the task and the count for a run that a clear carries over. Stages
clear the active task when they finish (`READY`,
`AWAITING-HUMAN`, `HALTED`, `MERGED`), so a plain `quorum-state get status` would stop finding it. The "no task" row is
only for the first stage of a run that starts a new task. If a stage needs the task active and it isn't, set it
again with `quorum-active-task --set <slug>`. Stop at a row that
says stop, after the stage `--until` names, or after 12 stages in one run, counting a carried `stages <n>` as
stages already followed (then end with the stop card, section 4).

Unless the run has `--step`, every stage's arguments also hold `--keep-going`.

| Status | Stage to follow | Arguments | `--until` name |
|---|---|---|---|
| no task | `spec-and-eval` | the request, or with `--map`, `--from-map <map> <n>` for the task `take-task` printed, and `--on <slug>` when it printed one, or with `--from-ticket <ref>`, that flag; plus `--research`, `--no-research`, `--deep-research`, `--models`, `--yes`, `--fast`, and `--bug` as given | `spec` |
| `SPECCING` | `spec-and-eval` (the resume form) | the slug, plus `--yes` as given | `spec` |
| `DRAFT-AWAITING-VISUAL-SIGNOFF`, `PLANNING` | `plan` | the slug, plus `--yes` as given unless the risk is HIGH | `plan` |
| `BUILDING`, `base_sha` not set | `build` | the slug, plus `--worktree` and `--switch-anyway` as given | `build` |
| `BUILDING`, `base_sha` set, `quorum-plan sliced` succeeds, and `quorum-plan next` prints a step (a sliced build that stopped partway) | `build` | the slug, plus `--switch-anyway` as given | `build` |
| `BUILDING`, `base_sha` set, and the build finished: `quorum-plan sliced` fails (one builder built the whole plan), or `quorum-plan next` prints nothing (every step of a sliced plan is built) | first `rm -f .tasks/<slug>/.blind-mode-active` and stop any server a cut-off early blind test left running; then `simplify-diff`, unless it already ran on this tip: skip it when `quorum-state --task <slug> get simplified` prints what `git rev-parse <branch>` prints (the branch is `quorum-branch branch-of <slug>`); then, for a MEDIUM or HIGH task, `blind-test` (its early blind test: the status is still `BUILDING`); then `review-loop`. A LOW or fast-path task goes from `simplify-diff` to `review-loop` | none | `build` (after `simplify-diff`, before the early blind test) |
| `IN_REVIEW` | `review-loop` | none | `review` |
| `CONVERGED` | `blind-test` | none | `blind` |
| `BLIND-TEST` | an earlier blind test was cut off: `rm -f .tasks/<slug>/.blind-mode-active .tasks/.blind-mode-active`, stop any server it left running, `quorum-state set status CONVERGED`, say so, and follow `blind-test` | none | `blind` |
| `READY`, `AWAITING-HUMAN` | the end gate (below) | the slug | `pr` |
| `HALTED` | stop: show the post-mortem's two redesign options, and say `/quorum:spec-and-eval --redesign <slug>` restarts it | | |
| `MERGED` | stop: the task is done (with `--map`, the next ready task is the next run's) | | |
| `ESCALATED` | stop, without `quorum-run leave`: run `quorum-run escalated ${CLAUDE_SESSION_ID}` in its place (section 4); show the last check output and `escalated_cause`. The user fixes the cause (the environment, the failing checks, or a `verify_timeout_s` too low for this machine), then runs `/quorum:run` again | | |

`--models` asks again only in the first stage of this run that starts reviewers or helpers; drop it after that.

### Moving on

A task that waits for the user doesn't hold the run when another task is free. Do this each time you are about to ask a
question that **Answer or wait** says waits, once it is saved, and each time a task ends (its end gate is answered, or it is
`HALTED`).

**Only when** all of these hold; otherwise ask the question now, or end the run (section 4):

- the run has no `--step` and no `--until`, and the task isn't `ESCALATED`: failing checks would stop the next one too;
- the task came from a map (`quorum-state --task <slug> get map` prints it);
- the question isn't about a message the user just typed (a note's spec change): they are here, so ask;
- `quorum-map --map <map> take-task <session> --stack` prints a number (without `--stack` where **`--worktree`** above says
  so): a task that can start and that no other session took.

**Then:**

1. Say one line: `◆ **<slug> waits for you** · <its question> · going on with task <n>`, or, for a task that ended, what its
   end tells you to show and then `▸ **Going on with task <n>**`.
2. Leave its folder. In the task's worktree, call `ExitWorktree` with action `keep`. When the main working tree is on the
   task's branch and `git status --porcelain --untracked-files=no` prints nothing, run `git switch <default>`. With
   uncommitted changes, don't move: give the taken task back (`quorum-map --map <map> release-task <n> <session>`) and ask
   the question now.
3. Run `quorum-active-task --clear`, and go round the loop with the "no task" row and `--from-map <map> <n>`, with `--on <slug>` when it printed one. The new task
   counts its own 12 stages. The first task's status doesn't change.

**Coming back.** When no other task is ready, go back to the tasks this run left waiting, the oldest first: set the task
active (`quorum-active-task --set <slug>`), work where its code is, and follow its row. The stage asks the saved question
again. A `READY` or `AWAITING-HUMAN` task goes to the end gate, a lower task before the one built on it. Before the first one, show what `quorum-say waiting` prints.

**An answer meanwhile.** The user may answer a saved question while you work on another task. That message isn't a note for
this task. Say `✓ **Got it** · I'll go back to <slug> after this stage`, finish the stage you are in, then go back to that
task and use the answer without asking again.

### The end gate

A `READY` or `AWAITING-HUMAN` task ends here. Read its `merge_check`, `pr` and `end_choice` (`quorum-state --task
<slug> get merge_check`, `get pr`, `get end_choice`) and take the first case that fits. `<main>` is the main working
tree (`quorum-active-task --main`) and `<default>` the branch `quorum-branch default --strict` prints. Nothing here
changes the status except `set status MERGED` after a passing check, and Quorum never runs the undo it shows.

**A saved answer.** When `get end_choice` prints `pr`, first run `quorum-state --task <slug> clear end_choice`. Then,
when `get pr` prints nothing and `pr.md` holds no text that isn't blank (`grep -q '[^[:space:]]'
.tasks/<slug>/pr.md`), follow `pr-draft` with the slug without asking, then stop. Otherwise take the first case below
that fits (case 3 or 4, which keep a drafted PR).

**Built on another task.** When `quorum-state --task <slug> get base_task` prints a slug whose work hasn't merged
(`quorum-branch is-merged <that slug>` exits non-zero), that task goes first. With no `pr` on it, ask nothing about this
one: say `◆ **<slug> is ready, and waits for <that slug>** · review and merge that one first`, take up that task's end gate
in its place when it waits too, and otherwise stop. With a `pr` on it, only the PR draft and stop are offered: the new PR
goes onto that one's branch.

1. **The check after a local merge failed or didn't finish, and the merge is still there** (`merge_check` is
   `failed`, `quorum-branch is-merged <slug>` exits 0, and the undo wasn't run). The task's commits stay in
   `<default>` after a `git revert -m 1`, so `is-merged` alone can't see that undo: read the last merge commit
   logged under `## Local merge` in `.tasks/<slug>/state.md`. When there is one and it is no longer in `<default>`
   (`git -C <main> merge-base --is-ancestor <merge commit> refs/heads/<default>` exits non-zero), the merge is
   undone: go to (2). When a commit on `<default>` reverts it (`git -C <main> log --oneline -F --grep "This reverts
   commit <merge commit>" <merge commit>..refs/heads/<default>` prints a line), don't decide from that alone, since
   a revert can itself be reverted (and that one reverted again): show the lines it printed, and give the question
   below a third choice, that the merge's work is no longer on `<default>`, which goes to (2). Ask (AskUserQuestion
   where it's offered, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says): run
   `verify-completion.sh` again on the default branch, or stop. Run it only when `<main>` is
   on `<default>` (`git -C <main> branch --show-current`) and has no tracked changes, the helper's exit-11 rule
   (`git -C <main> status --porcelain --untracked-files=no` prints nothing), since the check reads the tree's files,
   not the commit; otherwise name the branch it is on, or the paths it printed, and stop. At this rerun and at the
   check (6) runs after the merge, untracked files aren't checked: an untracked file can make a broken merge pass,
   since it stays in `<main>` while the check runs. Run it as (6)'s second step does, and log its result (passed,
   failed, or didn't finish) under `## Local merge` with `quorum-state --task <slug> log`. On a pass, run
   `quorum-state --task <slug> clear merge_check`, then `quorum-state --task <slug> set status MERGED`, and say so.
   On a failure, or a check that doesn't finish, keep the key, and show the failed checks and the undo, as in (6).
2. **The check after a local merge failed or didn't finish, and the merge is undone** (`merge_check` is `failed`,
   and `is-merged` exits non-zero, or (1) found its merge commit gone, or the user chose there that its work is no
   longer on `<default>`). Say the merge is no longer on the default branch, and ask (AskUserQuestion where it's
   offered, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says): clear `merge_check`
   (`quorum-state --task <slug> clear merge_check`) and ask the end gate again, or stop. When it was reverted, say
   too that the task's commits are still in `<default>`, so once the key is clear `quorum-state sweep` counts the
   task as merged and `quorum-branch merge` exits 13; to merge its work again, revert the revert first.
3. **A task with a `pr`:** as before, show the learned-rule rows (**Learned-rule rows.**, below), then follow `pr-draft` with the slug unless `.tasks/<slug>/pr.md` holds text that isn't
   blank (`grep -q '[^[:space:]]' .tasks/<slug>/pr.md`), then stop. No local merge is offered: the PR's merge is the user's, and `quorum-state sweep` marks the task `MERGED`.
4. **Otherwise, one question** (AskUserQuestion where it's offered, worded as
   `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says, with the **Learned-rule rows.** questions in the same call), always asked: with `--yes` too, which never picks
   the merge, and nothing in the request answers it. The choices are: merge into the local `<default>`; draft a PR (when
   `.tasks/<slug>/pr.md` holds text that isn't blank: keep the drafted PR and offer to open it); or stop. For MEDIUM and HIGH,
   first run `quorum-state --task <slug> wait review '<the question>'`, and the question says that the human review in the summary comes first, so choosing the merge records the user's
   review as done. Draft a PR: when `pr.md` holds text that isn't blank (`grep -q '[^[:space:]]' .tasks/<slug>/pr.md`),
   keep it: show its description and follow only step 8 of `pr-draft` (`<plugin root>/skills/pr-draft/steps.md`), then
   stop. Otherwise, with the run's `--yes` (typed or carried), follow `pr-draft` with the slug at once, then stop.
   Without `--yes`, run `quorum-session requests --check --gate <clear_gate> ${CLAUDE_SESSION_ID}`. On any exit but
   0, follow `pr-draft` at once, save nothing, and stop. On exit 0, run
   `quorum-state --task <slug> set end_choice pr`, then `quorum-active-task --set <slug>`, then
   `quorum-run offered ${CLAUDE_SESSION_ID}`, and end the turn with the offer in `<plugin root>/skills/pipeline-laws/clear-offer.md`, `<resume>` a bare `/quorum:run`. Stop: stop. On
   the merge, log a block with `quorum-state --task <slug> log`: `## Local merge`, the choice, and, for MEDIUM and
   HIGH, the line `review done at <tip>`, where `<tip>` is what `git rev-parse <branch>` prints (the branch is
   `quorum-branch branch-of <slug>`): the user reviewed that commit, and no later one. The merge commit and the
   check's result are logged under it later.
5. **The merge.** Write `.tasks/<slug>/tmp/merge-message.txt`: `Merge <branch>: <rd.md's title>` (the branch is
   `quorum-branch branch-of <slug>`), a blank line, one or two lines on what the task does, and the session's commit
   trailers when it has them. Run `quorum-branch merge <slug> --message-file .tasks/<slug>/tmp/merge-message.txt`,
   adding `--switch-anyway` only when the user typed it for this run. On exit 0 go to (6). Otherwise it changed
   nothing; keep the status:
   - **Exit 4** (the proof is of another commit than the branch's tip, or the branch moved during the checks):
     re-prove it where the task's branch is checked out. With a `worktree` (`quorum-state --task <slug> get
     worktree`), call `EnterWorktree` with it first; with none, `<main>` must be on the task's branch, or else say
     how to check it out (`git -C <main> switch <branch>`) and stop. Start `quorum:prover` with the final-proof
     prompt, as `<plugin root>/skills/pr-draft/steps.md` step 3 does (it names the writing rule,
     `<plugin root>/skills/pipeline-laws/writing.md`), with the base commit
     `git merge-base <branch> <default>` (`quorum-state --task <slug> get base_sha` when that fails); Report file:
     `.tasks/<slug>/proof-final.md`; check it with `quorum-report-check proof .tasks/<slug>/proof-final.md` (once
     more on a failure, then stop), and show its `Result:` line and the path. Starting the prover once more because
     its report failed that check is part of this one re-proof, not a second one; a second failure of the check
     shows the line the helper printed, keeps the status, and stops. Then call `quorum-branch merge` once more, as
     above. If that call refuses, exit 4 included, show its stderr line, keep the status, and stop: never re-prove
     twice.
   - **Any other refusal:** show the stderr line and what fixes it, then stop. 1: what the line names (an argument,
     the task, a failed switch, or a `busy` that couldn't answer). 2: the task isn't finished. 3: no local default
     branch (`origin/HEAD`, `main` or `master`); create or fetch one. 5: the main working tree is busy with another
     task; wait until it's free, or run `/quorum:run --switch-anyway`. 6 or 7: the case (3), (1) or (2) above
     applies; run `/quorum:run` again. 8: the proof no longer holds; `quorum-state --task <slug> set status
     IN_REVIEW`, then `/quorum:review-loop`. 9: a conflict in the paths it names; Quorum never resolves one: merge
     `<default>` into the task's branch and resolve it yourself, or draft a PR (the end gate then re-proves the new
     tip). 10: no conflict prediction (git older than 2.38); upgrade git, or draft a PR. 11: commit or stash the
     main working tree's tracked changes. 12: the merge failed and was aborted, the tree as it was (a conflict
     `quorum-overlap` leaves out, an untracked file in the way, a hook), or a merge was already in progress; fix
     what the line names. 13: nothing to merge; `quorum-state sweep` marks the task `MERGED`. 14: it is built on a
     task that hasn't merged; that one goes first.
6. **After a merge** (exit 0, which prints `<default><TAB><merge commit>`), in this order:
   - run `quorum-state --task <slug> set merge_check failed`, and log the merge commit under `## Local merge`, so a
     check that is cut off, times out or never reports leaves the task at (1) and out of the sweep's reach;
   - run `bash <main>/.claude/hooks/verify-completion.sh` (the whole script, whatever `<final_checks>` is: no CI sees
     a local merge), on `<default>` in the main working tree, as a background
     Bash call (`run_in_background`) and wait for it: it takes minutes. The main tree has no tracked changes here,
     since the helper refused them (exit 11), but untracked files aren't checked and stay in the tree:
     an untracked file can make a broken merge pass;
   - log its result (passed, failed, or didn't finish) under `## Local merge`;
   - **on a pass:** `quorum-state --task <slug> clear merge_check`, then `quorum-state --task <slug> set status
     MERGED`, and show what `quorum-say --task <slug> merged <default> <merge commit>` prints, as it is, then the
    removals **Learned-rule rows.** names. If that is refused, show the refusal and leave the status as it is;
   - **on a failure, or a check that doesn't finish:** keep `merge_check: failed`, don't set `MERGED`, keep the merge
     commit, and show what `quorum-say --task <slug> stop broken --undo '<the undo>' --why '<the checks that failed, by
    name>'` prints, for the user to run. The undo is `git reset --keep HEAD~1` on
     `<default>` in the main working tree, only while `git rev-parse refs/heads/<default>` is still the logged merge
     commit; otherwise it is `git revert -m 1 <merge commit>`. Quorum never runs the undo. Say that `/quorum:run`
     offers the task again: its section 1 lists it, and (1) or (2) takes it up.
7. **Coming back.** Section 1 offers each `READY` or `AWAITING-HUMAN` task whose `merge_check` is `failed`, so a
   later `/quorum:run` reaches (1) or (2) for it.
8. **Where the run ends.** Every case ends the run here (section 4), except (2)'s "ask the end gate again" and (5)'s
   re-proof, and (4)'s `/clear` offer before the PR draft, which ends the turn but not the run. The row's `--until` name stays `pr`. The run pushes only a PR's branch, after the
   user's yes in `pr-draft` step 8, and merges into the local default branch only when the user chooses it here
   (section 3's rule); section 4 says what the end gate did.

**Learned-rule rows.** The end gate shows which learned rules decided a finding in this task's reviews, and asks
whether one was wrong here. Cases (3) and (4) first run `quorum-learned-rule cited <slug>`; case (4) runs it before
it asks. Each line it prints shows as a row: `- round <round> · <kept|dropped> <finding> · learned rule: <rule>`.
When nothing prints, the end gate is as it is without this paragraph. A non-zero exit shows `Learned-rule rows
unavailable: <its stderr line>`, and the end gate goes on as it is without this paragraph.

- **Case (3)** shows the rows only, with no question.
- **Case (4)**, when a line printed: take the distinct rules in the order they first appear, and number them from 1.
  Add up to three multi-select questions to the end gate's AskUserQuestion call. Each has header `Wrong here` and its
  own question text, `Was one of rules <a>-<b> wrong here?` (for example `1-3`, `4-6`, `7-9`; `Was rule <a> wrong
  here?` for a group of one), so no two questions in the call share a text. Each has the first option `None was
  wrong`, then up to three rules. A rule's label is its number, a dot, a space and its first words (five at most),
  such as `3. Dates are ISO 8601 in`; its description is the full rule and the findings it decided (kept or dropped,
  the finding, the round). A picked label maps back to its rule by the number before the dot. So the call asks about
  nine rules at most. List any rule past the ninth in the message before the call, with
  `quorum-learned-rule remove '<rule>'` and `/quorum:codify-lesson`, and don't ask about it. Quote a rule in single
  quotes, writing each `'` in it as `'\''`: rules often hold backticks, which double quotes would run.
- **The answer.** `None was wrong` picked with rules counts as the rules picked. No answer (a dismissed dialog or a
  failed call) counts as none picked. `--yes` never answers these questions. Where AskUserQuestion isn't offered, the
  same plain-text message numbers the rules the same way, and asks for `none` or the numbers of the rules that were
  wrong.
- **Remove, rewrite or keep.** Right after that answer, and before the outcome runs, ask one question per picked
  rule: remove it, rewrite it, or keep it. Ask in AskUserQuestion calls of at most four questions each until every
  picked rule has an answer, or number them in one plain-text message. Each question's text names the rule's number,
  so no two match. No answer means keep.
- **Remove.** Run `quorum-learned-rule remove '<rule>'` only after (6)'s check passed: after (6)'s pass bullet and
  before section 4's `quorum-run leave`. That includes the merge after (5)'s exit-4 re-proof. After any other
  outcome, run nothing and list each rule with its `remove` command, for the user to run. The other outcomes are a
  PR draft, stop, a refused merge, the re-proof's refused second call, and a check that failed or didn't finish.
  When `remove` exits non-zero, show its message and go on. After a removal, say that `REVIEW.md` has an
  uncommitted change to commit or discard before the next merge or task start (`quorum-branch merge` and
  `quorum-branch start` refuse with exit 11).
- **Rewrite.** Name `/quorum:codify-lesson` with the rule and the finding it misjudged, for the user to run. Write
  nothing.
- Neither choice restores a finding, reopens the review, changes the status, or commits `REVIEW.md`. Say these
  lines with section 4's end-of-task bullets, before the stop card where one prints.

## 3. Rules while running

- **Stay in the stages, however small the fix.** The request may read "just fix it", and the fix may be one line you
  can already see. Don't make it: write it into the spec, and let the builder make it after the plan, with the
  reviewers and the proof behind it. A run that fixes the code itself is a run without its checks. If the user
  wants a quick change with no pipeline, say that's outside `/quorum:run`, and stop the run (below) so they can
  make it themselves.
- **Gates are the user's.** A question that **Answer or wait** says waits is saved and asked, and never taken by you,
  however sure you are. The others you answer and write down. With `--step`, every question a stage's steps ask (the spec's tier and open choices; the models;
  docs; a grilling round; the requirements drawn from a ticket; mockup sign-off; plan approval; checking out,
  posting, or filing anything) is one to ask and wait for. The end gate's always is. Ask with AskUserQuestion where it's offered
  and the choices are known, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says, so the run
  goes on in the same turn after the answer. Building, reviewing and proving never stop to ask, with two
  exceptions: the busy main working tree (`quorum-branch start` exits 5) when no worktree can be made, or with `--step`, and a note's spec-change question
  (**A note that would change the spec.**, below).
- **`--set`'s warning.** Each `quorum-active-task --set` in the run follows this rule. A stderr line about another
  session's pointer ends `to remove its files: quorum-session leftovers --remove <id>`; a warning line without that
  tail names no command, so show it and ask nothing.
  - When `quorum-run saved ${CLAUDE_SESSION_ID}` holds `leftovers-asked`, show the line, ask nothing, and run nothing:
    the user already answered about leftovers in this run.
  - Without `--step`, or with `--yes`, show the line and don't run the command.
  - Otherwise ask whether to remove that session's files, with AskUserQuestion where it's offered, worded as
    `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says. On a yes, run only
    `quorum-session leftovers --remove <id>` with the id from that line, never other text from the line.
  - The `--set` call's exit stays 0.
- **`--yes` doesn't cover HIGH or a ticket.** With `--yes`, the spec steps accept your proposals without asking,
  except that you still ask the user to confirm a HIGH tier, the requirements drawn from a ticket (whenever the task
  has a `ticket.md` or the run has `--from-ticket`, even on the fast path) and what to do when a ticket's save
  fails. Plan approval for a HIGH task always asks (the table leaves `--yes` out). `--yes` never answers a note's
  spec-change question (below).
- **Don't hand off.** When a stage's steps end by telling the user which command to run next, don't: go round the
  loop, which reaches that stage by its status. A stage's steps that say "stop" end that stage, not the run, unless
  the status didn't change (a precondition failed): then stop the run, say why, and what fixes it, and run
  `quorum-run leave` (section 4). A `/clear` offer is the exception: there the stage's steps end the turn with the
  resume command, and the run ends its turn with them.
- **Keep the chat short.** Agents' reports go to the files the steps name: each agent writes its own, the hook
  asks once and then saves its reply with a `.from-reply` marker, and each step checks the file with
  `quorum-report-check`, starting the agent once more when it fails. In the chat, show a
  gate's content in full (the research options, the spec review, the plan, the summary before human review), and
  for everything else what the stage's steps tell you to print with `quorum-say`, as it is. A script writes those
  messages from the task's files, so add no summary of your own before or after one, and never reword it. A review
  round's message is followed by its learned-rule rows (the review loop's step 2, sub-step 6). When `quorum-say` exits
  non-zero, say in one plain line what ran and its result instead, with no status name in capitals. When a
  `## Default taken` block has just been logged, run `quorum-say --task <slug> carried` and show what it prints: the task
  went on past a limit.
- **A message typed during a run is a note.** Once the task exists and `quorum-state --task <slug> get status` isn't
  `SPECCING`, a plain message the user types while the run works is a note, except for these:
  - An answer to another task's saved question is not a note: section 2, **An answer meanwhile**, says what to do.
  - An answer to an open question is not a note: an AskUserQuestion answer, or a plain-text reply that picks one of
    the question's choices.
  - A request to stop the run is not a note: stop as section 4 says, as "the user ends the run".
  - A question about the run is not a note: answer it and save nothing. A message that both asks and steers is
    answered and saved.
  - A slash command runs as it always does. An empty or whitespace-only message is ignored.

  With no task yet, or at `SPECCING`, the message goes into the spec through the spec stage's own steps (a
  correction to the proposal, or an answer in a grilling round), and no `notes.md` is written.

  To save a note, read the heading's values with commands that hold no part of the message:
  `date '+%Y-%m-%d %H:%M'`, `quorum-state --task <slug> get status` and `quorum-state --task <slug> get round` (`0`
  before the first review round). With no `.tasks/<slug>/notes.md`, Write it in this shape:

  ```markdown
  # Notes

  ## Notes

  ### <YYYY-MM-DD HH:MM> · <status> · round <round>

  > <the message, word for word>
  ```

  With a file, Read it and Edit it so that the note goes in as the last `###` entry inside `## Notes`. When a
  `## Sent with Change the spec` heading exists, the Edit's old_string is the first such heading line, and the new
  entry goes just above it. Otherwise the new entry goes after the last entry, at the end of the file (the Edit's
  old_string is the last entry, from its `###` line to the end of the file). Save it with the Write or Edit tool
  only: the message goes in word for word, each line as `> ` (an empty line as `>`), and never in `echo`, a heredoc
  or a redirect. A saved note is never edited or reworded. When the Write or Edit fails, say so in one line and give
  no `Noted` reply.

  Then reply with one line, `✓ **Noted** · <who> reads it <when>`, naming the next agent the run expects to start with
  the note in its prompt, read from the loop's row and the stage's steps: for example `✓ **Noted** · the planner reads
  it next`, `✓ **Noted** · the builder reads it before step 2` or `✓ **Noted** · the builder reads it with the fixes
  from round 2`. Never name an agent already running: its prompt is fixed.
  Never name `quorum:blind-user`, which never reads notes: when the blind user is next, name the first agent after it
  that reads them. When no further agent that reads notes will start, say who does: `✓ **Noted** · it waits for
  your review`.
  Between a `Change the spec` answer and the halt (the bullet below), no agent will start, so a note saved then gets
  this reply instead, and is not judged for the spec-change question: `◆ **Noted, but it won't carry over** · the task
  is stopping for a new design. Say it again there.`

  Every agent you start after a note carries the notes line, as the shared **Reports.** rule says
  (`skills/review-loop/steps.md`, **Reports.**): the end gate's prover included, `quorum:blind-user` never.
- **A note that would change the spec.** After the reply, judge whether the note adds, drops or contradicts an
  `rd.md` requirement or an `eval.md` row. Only then, say so in one line, such as `◆ **That would change requirement 2** ·
  you asked for quotes only where they're needed`, naming what the user agreed to in plain words (a row is `check <n>`).
  Then save it (`quorum-state --task <slug> wait note '<question>'`) and ask at once, before you start the next agent: `Keep as a note` (the agreed requirement wins) or `Change the spec`
  (the build stops and is planned again). Ask with AskUserQuestion where it's offered, worded as
  `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says, and as a numbered plain-text question otherwise.
  Never decide alone, and never ask on a note you don't judge to change the spec. No step writes a note's text into
  `rd.md` or `eval.md`.
  - `Keep as a note`, or no answer, leaves the note in `## Notes`: the spec wins, and the run goes on. No answer is a
    dismissed dialog, a failed call, or a result with `afkTimeoutMs` or `followUp` set, as `skills/plan/steps.md`'s
    **No answer.** reads it. A `followUp` result's text is then sorted as any other message. `--yes` never answers
    this question.
  - While the plain-text question is open, a message that picks neither choice is sorted as the bullet above says,
    and what it is decides the question:
    - A question about the run: answer it, save nothing, and ask the spec-change question again. It stays open.
    - A message saved as a note (one that steers, or both asks and steers): it closes the question as no answer, so
      the first note stays a steer. The new note gets its `Noted` reply and is judged next.
    - A request to stop: it closes the question as no answer, and the run stops as section 4 says.
    - An empty message is ignored, and the question stays open.
  - `Change the spec` runs these, in this order:
    1. Edit `notes.md` to move the entry from `## Notes` to the `## Sent with Change the spec, <YYYY-MM-DD>` section
       at the end of the file, with the date from `date '+%Y-%m-%d'`. When today's section exists, add the entry
       under it; otherwise start that section at the end of the file.
    2. Write `.tasks/<slug>/tmp/post-mortem.md`: a `## Post-mortem` block that quotes the note, names what it
       changes, and offers two redesign options in the shape `skills/review-loop/steps.md` section 5 gives, the
       spec changed as the note asks or the spec as it stands. Log it
       with `quorum-state --task <slug> log < .tasks/<slug>/tmp/post-mortem.md`, so no command line holds the note.
    3. `quorum-state --task <slug> set status HALTED`.
    4. `quorum-active-task --clear`.
    5. `quorum-run leave ${CLAUDE_SESSION_ID}`.
    6. Tell the user to type `/quorum:spec-and-eval --redesign <slug>`, and end with section 4's stop card.

    When an agent you started is still running, do 1 and 2 at once and start no other agent. Do 3 to 6 once each
    running agent hands back and its report is checked. A note saved in that wait gets the halting reply (above).
- **Never** merge a PR, or change the default branch except by the end gate's merge. The run pushes a branch and opens
  its PR only after the user's yes to that PR's description (`pr-draft` step 8), and never with `--yes`. It merges into
  the local default branch only when the user chooses it at the end gate; it never runs that merge's undo.

## 4. When it stops

Stopping for a gate's question isn't the end: the run goes on after the answer. When the run is over (the end gate's
outcome: the task merged with its check passed, merged with its check failed or cut off, its PR drafted, a refused
merge, or the user chose stop; or it halted, `--until` was reached, the 12-stage cap, a stage's steps stopped and the
status didn't change (a precondition failed), or the user ends the run), and **Moving on** finds no other task, run
`quorum-run leave ${CLAUDE_SESSION_ID}` before you stop.

**A gate left open in plain text.** Where AskUserQuestion isn't offered (for example under `claude -p`), a stage
gate's or the end gate's question ends the turn. Once `.tasks/<slug>/state.md` exists, that message holds the stop
card first and the numbered question last. It runs no `quorum-run leave`: the answer continues the same run. A
question asked before `state.md` exists prints no card: section 1's questions, and the spec stage's questions before
its step 4.1 creates the task (the why-first question, and the tier and choices call), for a map task or a ticket
too. Where AskUserQuestion is offered, a gate's question prints no card: the run goes on in the same turn.

An escalated run is the exception: when the task is `ESCALATED`, stop without `quorum-run leave`. Its marker stays,
so the dashboard keeps showing it as stopped for someone who comes back later. Run
`quorum-run escalated ${CLAUDE_SESSION_ID}` in its place: it adds the line `escalated` to the marker, and
`hooks/run-guard.sh` ignores a marker with that line, so the user can edit and commit by hand to fix the checks,
whichever task is active. `quorum-run enter` writes the marker afresh, so the next `/quorum:run` in this session is
guarded again. There are two exceptions: a marker adopted after a clear, and a marker a `/clear` offer marked
`offered`. There an `enter` given no flag keeps the saved lines (but `adopted`, `offered`, `carried` and `escalated`)
and appends one `carried` line, so the run's settings carry over the clear or the resume command. When the Stop hook
itself escalates the task as the run's own turn ends, the run gets no turn to run
this in: the marker has no line, and the guard still holds while the active task hasn't started its build (the
escalated one, when it escalated before `quorum-branch start`, or another) and while none is active. It holds until
the user runs `quorum-run leave` by hand, or runs `/quorum:run` again and that run continues the escalated task
(the active one, the one the user picks in section 1 with none active, or the one named by its slug in section 1),
which stops here and marks it. A run that continues another task or starts a new one never reaches this row: its
marker is written afresh and it is guarded as any run. The marker goes when `/quorum:run` is run again and that run
ends on anything but an escalation, when the session ends (a clear keeps the marker for the next session to
adopt), or when the user runs `quorum-run leave` by hand. On an
escalation, run `quorum-run escalated ${CLAUDE_SESSION_ID}` first, then print the stop card as the last message.
A Stop-hook escalation at the run's own turn end prints no card: that turn has no chance to print one. The dashboard
draws one from the task, and the next `/quorum:run` that continues the escalated task (section 2's `ESCALATED` row)
prints it.

**A `/clear` offer.** Three boundaries end their turn with one: after the research approach is saved, between review
rounds, and before the PR draft (the end gate's case 4). It is not an end of the run. It runs
`quorum-run offered ${CLAUDE_SESSION_ID}` and no `quorum-run leave`, keeps the run marker and the active-task pointer,
and changes no status. The resume command continues the run: a flagless `enter` keeps an offered marker's saved lines
and marks them `carried`, as after a clear. A Stop-hook block after a between-rounds offer withdraws it, and
review-loop's sub-step 8 puts the stage count back with `quorum-run stage`. It is not in the end list above.

**The stop card.** When the run ends with a task (a slug) whose status isn't `MERGED`, its last message is the
stop card. It prints on:

- the end gate's stop (cases 1, 2 and 4), and a re-run of the check at case 1 that fails or doesn't finish;
- a refused merge (case 5, after a refusal or the one re-proof);
- a halt, `--until` reached, or the 12-stage cap;
- a stage's precondition failure (its steps stopped and the status didn't change);
- the user ending the run;
- an escalation (the `ESCALATED` row, or a task that escalates in this run).

No card prints on these ends:

- the end gate's merge went through in this run (case 6 prints its own message, whatever its check did);
- the end gate drafted a PR, or kept an existing draft (case 3, or case 4's "Draft a PR", or the PR draft a saved
  `end_choice` starts);
- a `/clear` offer (it is not an end of the run);
- the `MERGED` row;
- the run ended before any task exists: a missing `REVIEW.md`, `--map` with no ready task, `--from-ticket` with a
  request, the spec stage stopping before it creates the task, or the user stopping at section 1's question;
- section 1's slug-form stops (the slug with `--map` or `--from-ticket`, and another task holding this tree): their
  message names the fix, then `/quorum:run <slug>`, as section 1 says;
- a Stop-hook escalation at the run's own turn end (above).

Where no card prints and the task exists, say where it is (status, round, risk) and the next step. At the end of a
task (the end gate answered: merge, PR, or stop), say these, before the card where one prints:

- after a merge: what was merged (the merge commit on `<default>`), the check's result, and, on a failure, the undo;
- after a PR draft: the PR's link when the user had it opened, else the commands the `pr-draft` steps gave;
- for MEDIUM and HIGH, unless the review is logged as done (below), that the human review in the summary comes
  first;
- the lessons the stages suggested (the review loop's and the blind test's), once each.

The card is the run's last message, after these bullets where both apply. When other tasks wait for the user too, what
`quorum-say waiting` prints comes just before it.

**The card is a script's.** Run `quorum-say --task <slug> stop <kind>` and show what it prints as it is, with nothing
added inside it. It reads the task's files for the stage, what is safe, what is still to do and the command that goes on,
and picks the words from the kind. The dashboard draws the same card above the prompt with a button, read from this text.

| Why the run ends | `<kind>` |
|---|---|
| `--until <stage>` was reached | `until <stage>` |
| The user chose to stop at a question or at the end gate | `chosen` |
| The user ends the run | `user` |
| The 12-stage cap | `cap` |
| A stage's precondition failed | `missing` |
| The merge was refused | `merge` |
| The check after a merge failed or didn't finish | `broken`, with `--undo '<command>'` |
| A gate's question stays open in plain text | `question` |
| The task is `HALTED` or `ESCALATED` | `chosen`: the card reads the status |

Add `--why "<reason>"` when you know the reason better than the task's files do: which check failed and what it expected,
what the refused merge needs, which precondition is missing and what fixes it, or what kept coming back before a halt.
One line of plain words, 20 at most, with no status name. Leave it out for `until`, `user`, `cap` and `question`. In a
Bash call put it in single quotes, with each `'` in it written `'\\''`.

When the script exits non-zero, say in one line where the task is and give `/quorum:run <slug>`.
