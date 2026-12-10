# Reference

[← Back to the README](../README.md)

## Commands

| Command | What it does | Options |
|---|---|---|
| `/quorum:init-pipeline` | Bootstraps a repo: the Verification Commands in `CLAUDE.md`, or in `AGENTS.md` if you choose (keeping `CLAUDE.md` importing `AGENTS.md`), `REVIEW.md`, `verify-completion.sh`, `.tasks/` | `--yes` |
| `/quorum:run [<request>]` | Takes a task through every stage, or continues the active one | `--fast`, `--bug`, `--worktree`, `--switch-anyway`, `--deep-research [quick\|standard\|deep]`, `--research`, `--no-research`, `--map <map>`, `--from-ticket <ref>`, `--until <stage>`, `--yes`, `--models` |
| `/quorum:spec-and-eval <request>` | Stage 1: the tier, research, `rd.md`, `eval.md`, and the spec review | `--bug`, `--research`, `--no-research`, `--deep-research [...]`, `--from-research <slug> [<n>]`, `--from-map <map> <n>`, `--from-ticket <ref>`, `--redesign <slug>`, `--models` |
| `/quorum:plan` | Stage 2: `plan.md`, reviewed and approved. It shows [the overlap report](#overlap-report) before the approval | `--yes`, `--models` |
| `/quorum:build` | Stage 3: the build, on `feat/<slug>` or `fix/<slug>`. It shows [the overlap report](#overlap-report) when the build ends | `--worktree`, `--switch-anyway` |
| `/quorum:simplify-diff` | Strips debug code and needless abstractions, and reruns the checks. It keeps what is on its keep-list and reuses existing code before it keeps new code: [A simplify pass keeps the guards](guardrails.md#simplify-keep-list) names the six kinds of code it never removes | |
| `/quorum:review-loop` | Stages 4–5: the reviewers, the voter, and the builder, up to 3 rounds | `--models` |
| `/quorum:blind-test` | Stage 6, MEDIUM/HIGH: the security pass, the blind user, live accessibility checks. It also runs before review round 1, as the early blind test: the blind user and the friction triage only. After a clean early run, with nothing but test files changed since and no UI change, the later blind user is skipped | `--models` |
| `/quorum:pr-draft` | Stage 8: the PR description from the spec and the proof. Before the description is written, it re-proves a stale proof, [checks the base](#base-check) (the default branch: it stops on a conflict, and when both changed the same files it runs the check script on a temporary merge), and shows [the overlap report](#overlap-report) | `--models` |
| `/quorum:review [<PR> \| <range>]` | Reviews any diff, with no task | `--comment`, `--fix`, `--tier LOW\|MEDIUM\|HIGH`, `--yes`, `--models` |
| `/quorum:simplify` | Simplifies the current branch's own commits against the default branch, with no task, and leaves its edits uncommitted. A task's own pass is `/quorum:simplify-diff`. It needs the check script `/quorum:init-pipeline` writes: [its guardrail](guardrails.md#simplify-any-branch) says what else it needs first, what it never edits, when it puts every file back, and how to keep or drop its edits | |
| `/quorum:research <question>` | Researches whether and how, creating no task | `--effort quick\|standard\|deep`, `--yes` |
| `/quorum:map <problem> \| <map> [<ticket>]` | Charts an effort as decisions, works one ticket, or hands off its tasks | `--revise "<what changed>"`, `--yes` |
| `/quorum:codify-lesson [<what went wrong>]` | Turns one lesson into a check or a rule | `--audit [--days N]` |
| `/quorum:retro [<task> \| <map>]` | Finds what the next build should do differently | `--session [<id>]`, `--since YYYY-MM-DD` |
| `/quorum-dashboard` | Shows or hides the dashboard pane | |

### The overlap report <a id="overlap-report"></a>

The overlap report lists the files a task shares with the other unmerged tasks, and whether merging them would
conflict, before a merge shows it.

When Quorum shows it, and what it compares:

- **At plan approval** (`/quorum:plan`, before it shows you the plan): the files the plan's steps name, as
  `quorum-files record` wrote them to `files.tsv`, with each other unmerged task's changed files.
- **When the build ends** (`/quorum:build`, before the prover runs): the files this task's branch changes, with each
  other unmerged task's changed files.
- **At the PR draft** (`/quorum:pr-draft`, before the description is written): the same as at the end of the build,
  for the task the PR draft works on.
- **The base check at the PR draft** (`/quorum:pr-draft`, before the overlap report and the writer): the task's
  branch with the default branch. See [the base check at the PR draft](#base-check), below.

The commands:

- `quorum-overlap plan` and `quorum-overlap branch` print it, for the active task, or for another with
  `--task <slug>`. The helper is on the Bash PATH of the Claude Code session while the plugin is enabled, not on the
  PATH of your own terminal: to run it by hand, ask Claude to run it.
- `quorum-overlap --task <slug> base <ref>` compares the task's branch with `<ref>`, the commit the default branch is
  at. The PR draft runs it for the base check.
- `quorum-overlap --help` (or `-h`) prints the usage, what each mode prints and the exit codes: the header of
  `bin/quorum-overlap`.

Which files a branch changes:

- Those `git diff --no-renames` lists from the branch's merge-base with the default branch to its tip. A renamed file
  is listed under both names.

What another unmerged task is:

- A folder under the main working tree's `.tasks/` with a `state.md`, other than this task, that has a branch: when
  the task has a worktree, the branch checked out there (none on a detached `HEAD`); else `feat/<slug>`, else
  `fix/<slug>`. A branch that is no task's is never compared.
- A task with a shared file is left out when `quorum-branch is-merged` says it has merged.

What is never compared:

- Every path under `.tasks/`, always.
- `CHANGELOG.md`, `.claude-plugin/plugin.json` and every path under `changelog.d/`, only in a repo whose default
  branch has `changelog.d/`: one that keeps release notes as fragments, as Quorum's own does (its release keeps the
  folder). With no readable default branch, `plan` and `branch` warn and `base` and `conflict` can't check (exit 2).

The states each shared file gets:

- `shared`: in `plan` mode (plan approval), where no merge is tried.
- `conflict`: the merge of the two branches conflicts in the file, or only one of the two branches still has it (the
  other removed or renamed it). This holds also when the merge itself is clean.
- `clean`: neither of those.
- `unchecked`: on a git older than 2.38, which cannot try the merge, so it is not tried.

In `plan` and `branch`, a conflict is looked for in shared files only: a path the merge conflicts in that is not a
shared file is not listed.

What it prints:

- One line per other unmerged task with a shared file, then one line that names the file, for example:

  ```text
  overlap: other (feat/other) changes files this plan names: 2 shared
  overlap: other (feat/other) changes files this branch changes: 2 shared, 1 in conflict
  overlap: the files are listed in .tasks/<slug>/overlap.tsv
  ```

- On a git older than 2.38 the branch line ends `2 shared, conflict check skipped (git <version> is older than
  2.38)`.

Where the full list is:

- `.tasks/<slug>/overlap.tsv`: a header line `# quorum-overlap 1 mode=<plan|branch> recorded=<unix seconds>`, then
  one tab-separated row per shared file, `SLUG BRANCH PATH STATE` (the other task, its branch, the file, the state),
  sorted by slug and then by path. With no shared file it holds the header alone.

What it changes:

- In `plan` and `branch`, nothing about the stage: the report warns, and never blocks, asks anything or changes a
  task's status. When it cannot run (for example with no `files.tsv`, or no branch yet), or cannot compare one
  other task, it says why in one line on stderr, which the stage does not show. So a stage that says nothing about
  overlap found no shared file, or could not run the report.
- The conflict check tries the merge inside git's object store, so git keeps some unreachable objects there, which
  `git gc` prunes. No branch, index or working tree changes, and the only file written in the working tree or the
  task's folder is `overlap.tsv` (through a temporary file moved into place).

What it does not catch:

- Two tasks that are both planned and not yet built: the plan report compares a plan with branches, never with
  another plan, so they are not compared.
- A fast-path task has no plan, so it has no report at plan approval.
- A squash-merged task reads as merged through `gh`, from the PR recorded in its state, or once it is stored
  [`MERGED`](#merged-status). Without either, it is still compared.

### The base check at the PR draft <a id="base-check"></a>

Before the description is written, `/quorum:pr-draft` checks the task's branch against the default branch, which
may have moved since the task started. Quorum never merges the default branch into the task's branch or rebases
it: you do. It uses the default branch fetched from `origin` when the repo has that remote. When there is no
`origin`, or the fetch fails, it uses the local default branch. It says which. How it fetches is
[after the outcomes, below](#base-check-fetch).

When the proof is of an older commit (the re-proof):

- When the final proof has no failed check but was made on another commit than the one you are on, the prover runs
  the final proof again: this is the re-proof. It judges the task's changes since its merge-base with the default
  branch. The PR draft goes on only when the new proof holds.
- When the proof does not hold for any other reason, or still does not hold after the re-proof, the PR draft
  stops and says the task's proof no longer holds.

What the PR draft does, by what it finds:

- **A conflict:** merging the task's branch and the default branch conflicts, even in a file the task did not change.
  In a repo whose default branch has `changelog.d/`, a conflict only in `CHANGELOG.md`, `.claude-plugin/plugin.json`
  or a path under `changelog.d/` does not count; a conflict in `.tasks/` never counts. It stops before the description
  is written and lists the conflicting files. You merge the default branch into the task's branch, or rebase onto it,
  then run `/quorum:pr-draft` again.
- **The default branch has not moved:** it goes on.
- **The default branch moved, but changed none of the task's files:** it goes on, and the PR description says the
  default branch moved.
- **The default branch moved and changed files the task changed too, with no conflict:** it runs the check script
  again, on a temporary merge (the merged-base check, below).
- **Git is older than 2.38**, so the merge cannot be tried: it goes on, and the PR description says the conflict
  check was skipped.
- **The check could not run** (for example, the task has no branch): it goes on, and the PR description says the
  default branch could not be checked.

The merged-base check is the check script run on a temporary merge. First the PR draft tells you that it runs code
that came from the default branch. The prover makes a temporary worktree of the task's branch and merges the default
branch into it, with no commit. There it runs the setup that worktree's `CLAUDE.md` names, if any, then
`.claude/hooks/verify-completion.sh`, and no `eval.md` row. It removes the worktree afterwards, so the merge never
reaches your branch. What the PR draft does with its answer:

- **Pass:** it goes on, and the PR description says the merged result was checked.
- **Fail:** it stops before the description is written and shows the failing output.
- **Not checked**, for example when the merge cannot be made or `CLAUDE.md` is not committed: it goes on, and the
  PR description says the merged result was not checked, and why.
- **No single answer from the prover:** its report, `.tasks/<slug>/proof-merge.md`, fails
  [`quorum-report-check merged-base`](#report-check). The PR draft runs the prover once more; if the report fails
  again, it stops before the description is written.

The re-proof and the merged-base check are not the same. The re-proof runs the full final proof, `eval.md` rows
included, on your branch, when the proof is of an older commit. The merged-base check runs only the setup and
`verify-completion.sh`, on a temporary merge, when the default branch changed files the task changed too and there
is no conflict. On a git older than 2.38 it is skipped.

<a id="base-check-fetch"></a>How it fetches the default branch: the fetch turns off git's credential prompts, and it
keeps the ssh command git would run, in git's own order: an exported `GIT_SSH_COMMAND`, else `core.sshCommand`, else
`ssh`, with ssh's batch mode added so ssh can't ask for a passphrase either. When neither of those two is set and
only `GIT_SSH` is, Quorum adds nothing to that program, so it can still prompt: use an ssh agent, or
`GIT_SSH_COMMAND` in its place, to avoid it.

The task's status: Quorum never changes it at these checks. When it stops on a proof that does not hold, or on a
failed merged-base check, it gives you two commands to run yourself: `quorum-state --task <slug> set status
IN_REVIEW`, then `/quorum:review-loop`.

The blind test: it is not run again after you merge the default branch in. When the default branch moved, the PR
description says the blind test ran before the merge you make.

For reference, the helpers behind these checks:

- `quorum-state --task <slug> proof-check`: exit 0 the proof holds; 4 it is of an older commit, with no failed
  check; any other non-zero, it does not hold. When the task's merge-base cannot be computed, the re-proof uses its
  `base_sha` instead.
- `quorum-overlap --task <slug> base <ref>`, where `<ref>` is the commit the default branch is at, prints
  `branch: <the task's branch>`, then `base: not moved` and nothing more, or `base: moved`, a `shared: <path>` line
  per file both changed since their merge-base (byte order) and a `conflict: <path>` line per path their merge
  conflicts in, shared or not. Left-out paths are never printed; a path with a tab or newline is not printed either
  (one stderr line), though a conflicting one still counts. Exit 0 no conflict; 1 a conflict; 2 a usage error, an
  invalid slug or ref, no branch, no merge-base, no readable default branch or a git failure, never "clean"; 3 git
  older than 2.38, so no merge was tried after the `shared:` lines (stderr names the version). It writes no file,
  reads no `files.tsv` and never fetches.
  On exit 1 a last stderr line counts the conflicting paths (`<k> path(s) conflict between <branch> and <ref>`).
- The merged-base check's worktree is `.tasks/.worktrees/merge-<slug>`, and its answer (`Merged-base check: PASS`,
  `FAIL` or `NOT CHECKED (<reason>)`) is in `.tasks/<slug>/proof-merge.md`.

This section and the overlap report above summarise the header of [`bin/quorum-overlap`](../bin/quorum-overlap).
If they differ, the header governs. What the PR draft does with each answer is set by
[`skills/pr-draft/steps.md`](../skills/pr-draft/steps.md): if they differ, that file governs.

### The MERGED status <a id="merged-status"></a>

`MERGED` marks a task whose work is merged into the default branch. Quorum then treats the task as done.
`quorum-state --task <slug> set status MERGED` checks, in this order, and refuses with one stderr line naming the
first that fails, changing nothing:

- (a) the status is `READY` or `AWAITING-HUMAN`;
- (b) `merge_check` is not `failed`;
- (c) `quorum-branch default --strict` exits 0: a default branch is known (`origin/HEAD`, `main` or `master`), so
  the current-branch fallback can never make an unmerged branch look merged;
- (d) `quorum-branch is-merged <slug>` exits 0, and, when the task has a branch, the commit at its tip is what
  merged: it is in the default branch (`git merge-base --is-ancestor`), or it is the head commit of the task's
  `pr`, which GitHub reports merged into the default branch (`gh`: state, `baseRefName`, `headRefOid`). A squash
  merge counts only through such a PR. So commits added after a PR merged, or a PR merged into another branch, hold
  the task back: the refusal says the branch "has commits that aren't merged or is behind what merged". A task with
  no branch is left to (e), which refuses it;
- (e) `proof-check --tip` holds: the proof is of the branch tip (its reason is printed as it is).

Setting `MERGED` on a task already `MERGED` checks nothing and changes nothing. No PR is needed. `init` refuses
`MERGED`: a new task can't start merged. Moving a task out of `MERGED` is unchecked, as from any status.

`merge_check: failed` is set as soon as `/quorum:run`'s [local merge](#local-merge) is made, and cleared only when
the check on the default branch after it passes. So it means that check failed or never reported: a run cut off
during the check leaves it set. It takes no other value, and `quorum-state --task <slug> clear merge_check` sets it
to null.

`quorum-state --task <slug> proof-check --tip` runs `proof-check`'s checks against the tip of the task's branch
(`quorum-branch branch-of`) instead of HEAD, so it works from any branch, the default one included: would the proof
let the task be set `MERGED`? Exit 0 it would, with nothing printed; 4 it is stale: no failed check, but of another
commit than the tip (one stderr line names both); 1 for anything else, with why on stderr. A task with no branch
exits 1. It writes nothing.

`quorum-branch default --strict` prints the default branch with no current-branch fallback: when none of
`origin/HEAD`, `main` and `master` exists, it prints nothing on stdout, one line on stderr, and exits 3.

<a id="merged-sweep"></a>**`quorum-state sweep`** marks `MERGED` every task of the main working tree whose work
merged. It checks each `.tasks/<slug>` whose status is `READY` or `AWAITING-HUMAN`, in the main tree and, through
its `.tasks/<slug>` link, a task built in its own worktree; review folders and every other status are skipped. Each
task goes through `set status MERGED`'s rules above, so the sweep adds none: a task that fails one is left as it is,
silently. It takes no arguments, `--task` or `--root`, and needs no active task. It prints the marked slugs on one
stdout line, in slug order, each written as it is marked, so a sweep cut off partway has printed what it marked.
Exit 0 (nothing printed when nothing was marked); 1 for a status it can't read (after the others; a `READY` or
`AWAITING-HUMAN` folder whose name isn't a valid slug counts as one, and any other such folder is skipped) or
another `default --strict` failure; 3 when no default branch is known (the current-branch fallback), with nothing
marked. With no task to check it doesn't ask `default --strict`. `/quorum:run` and `/quorum:spec-and-eval` run it
at their step 1.

`quorum-branch is-merged`, and so `quorum-branch merged`, `quorum-map` and the [overlap report](#overlap-report)
(`quorum-overlap`), take a task stored `MERGED` as merged without asking `gh` or git. For any other task,
`is-merged` decides as before: GitHub says its `pr` merged, or else its branch has commits and all of them are on
the default branch.

`quorum-branch` answers for the repo of the current directory (or `CLAUDE_PROJECT_DIR`) and reads each task from
its main working tree, not from `quorum-state`'s `--root`: with a `--root` that isn't that tree, `quorum-branch`
finds no task and (d) refuses.

#### The local merge at the run's end gate <a id="local-merge"></a>

`quorum-branch merge <slug> [--message-file F] [--switch-anyway]` merges a finished task's branch into the local
default branch. `/quorum:run` calls it at its end gate when you choose the merge.

Its arguments are checked first. A missing or invalid slug, a task with no `state.md`, a task with no branch
(`quorum-branch branch-of` finds none), an unknown word, `--message-file` with no value, or an `F` that isn't a
readable, non-empty regular file exits 1 with one stderr line, before any other check, and changes nothing. A
relative `F` is resolved against the folder the helper was called from, before any check, and git is given that
absolute path. With `--message-file`, git takes the merge commit's message from `F` as written (`git merge -F`, with
`--no-log --cleanup=verbatim`, so your `merge.log` and `commit.cleanup` settings don't change it); without it, the
message is `Merge <branch>`.

Then come the checks, in this order. Each refusal is one stderr line naming what failed, with its own exit code, and
changes nothing: no switch, no merge, no write to any file.

1. The task's status is `READY` or `AWAITING-HUMAN`, else exit 2 (a `MERGED` task included; the line names the
   status).
2. The task has no `pr`, else exit 6: it is merged through its PR, and `quorum-state sweep` marks it `MERGED` once
   that merged.
3. `merge_check` is not `failed`, else exit 7.
4. A default branch is known (`origin/HEAD`, `main` or `master`) and has a local branch, else exit 3: the
   current-branch fallback is refused, and so is a default branch with no local copy.
5. The task's branch has at least one commit the default branch doesn't have, else exit 13: nothing to merge (the
   line points to `quorum-state sweep`).
6. `quorum-state --task <slug> proof-check --tip` exits 0. Its exit 4, a proof of another commit than the branch's
   tip, is exit 4, and any other failure is exit 8; the line is `proof-check`'s own. The tip is read once, before
   check 5, and read again after check 7: a branch that moved during the checks is exit 4 too.
7. `quorum-overlap --task <slug> base refs/heads/<default>` predicts no conflict. A predicted conflict is exit 9,
   naming each conflicting path; no prediction (git older than 2.38, for example) is exit 10, naming the reason.
   Quorum never resolves a conflict: both lines say to bring the default branch's change into the task's branch
   yourself (or fix the reason) and merge again, or draft a PR instead.
8. The main working tree has no tracked changes (`git status --porcelain --untracked-files=no` is empty), else exit
   11.
9. Only when the main working tree is not on the default branch (a detached HEAD included), so the helper must
   switch it: the busy-tree guard of `quorum-branch start` (`quorum-state busy --except <slug>`). A busy tree is exit
   5, naming what holds it, and a `busy` that can't answer is exit 1. `--switch-anyway` overrides only these two;
   then, after the merge, one stderr line says the tree was switched and names what holds it (or says `busy`
   couldn't answer), as `start` does.

When every check passes, the helper works on the main working tree (`quorum-active-task --main`), wherever it is
called from: the main tree, a task's linked worktree, or a folder inside either. It switches that tree to the default
branch if it isn't on it (a failed switch is exit 1, with nothing changed), then runs `git merge --no-ff` of the
commit it checked, so a merge commit is made even where a fast-forward was possible. On success it prints one stdout
line, `<default branch><TAB><merge commit sha>`, exits 0, and leaves the main tree on the default branch. That line
is all it says: the helper runs no check on the merge, and the run's check below comes next. When you call it by
hand, run `bash .claude/hooks/verify-completion.sh` on the default branch yourself before `quorum-state --task
<slug> set status MERGED`, and undo the merge, if you need to, with the commands the run's failure shows (below).

Exit 12 is a merge that couldn't be made. A merge already in progress in the main tree refuses before anything
changes, and is left as it is. When `git merge` fails after the checks passed (a conflict in a path `quorum-overlap`
leaves out, an untracked file in the way, a hook), the helper runs `git merge --abort` when its own merge is in
progress, and switches the main tree back to the branch it was on (or the commit, when it was detached) when it
switched it. The line names the conflicting paths, or git's reason when none conflict. The default branch's tip, the
index and the tracked files are then as they were before the call. This is not an undo: aborting a merge that never
completed undoes no merge, and the helper never undoes one that was made.

The helper never pushes, fetches, rebases, resets, makes any commit but the merge commit, or writes `state.md`: it
sets no status and no `merge_check`. Its git commands are read-only ones, `switch`, `merge --no-ff` and
`merge --abort`.

The run does the rest. After a merge, it first runs `quorum-state --task <slug> set merge_check failed` and logs the
merge commit in the task's `## Local merge` block, so a check that is cut off or never reports leaves the task out
of the sweep's reach. Then it runs `bash .claude/hooks/verify-completion.sh` in the main working tree, on the default
branch. On a pass it runs `clear merge_check`, then `set status MERGED`. On a failure it leaves
`merge_check: failed`, doesn't set `MERGED`, keeps the merge commit, and shows the failed checks and the undo for
you to run: `git reset --keep HEAD~1` on the default branch in the main tree while the default branch's tip is still
the logged merge commit, and otherwise `git revert -m 1 <merge commit>`. Quorum never runs the undo; `/quorum:run`
offers the task again. It then counts the merge as undone when the logged merge commit is no longer in the default
branch, and offers to clear `merge_check`. When a commit there reverts it (a revert leaves the task's commits in the
branch, so `is-merged` alone can't tell), it shows the reverts it found and asks you whether the merge's work is
still on the default branch, since a revert can itself be reverted; a reverted task's commits still read as merged
to the sweep and to exit 13, until you revert the revert. Otherwise it offers to run the check again, only while the
main tree is on the default branch and has no tracked changes (`git status --porcelain --untracked-files=no` empty,
the helper's exit-11 rule), and otherwise names the branch or the paths and stops: the check reads the tree's files,
so an uncommitted fix would pass it. Untracked files aren't checked, at the check the run makes after the merge or
at the rerun. They stay in the tree, so an untracked file can make a broken merge pass.
That check is `verify-completion.sh` alone, on the default branch with the merge in it, while the re-proof the run
starts when the helper exits 4 is the full final proof, on the task's branch, before any merge.

This section summarises the headers of [`bin/quorum-state`](../bin/quorum-state) and
[`bin/quorum-branch`](../bin/quorum-branch). If they differ, the headers govern.

<details>
<summary><b>Agents</b>: what each of the 15 sees and does, the hand-back and the report check, the builder's build
checklist, and the reviewers' lenses</summary>

| Agent | Sees | Job |
|---|---|---|
| `researcher` | the request, the repo, official docs online; for a ticket task, the ticket's title and summary as quoted data | Repo precedent and two or three approaches with sources; recommends one. In deep research, one sub-question through one lens, with every claim's evidence in its findings file (it can write only its research folders and the task's `research.md`). For a map's decision, only the facts it rests on, with no recommendation |
| `source-verifier` | the claims a script couldn't settle, and the pinned versions | Reopens each cited page: supported, unsupported (dropped), wrong version, or unreachable |
| `spec-reviewer` | `rd.md`, `eval.md`, research, a map's decisions, a ticket's snapshot (`ticket.md`), the code | Feasibility Critic (does the spec match the code?) or Spec Improver (clear, testable, covered?). In decision mode, checks a map's decision against the code and the map |
| `planner` | `rd.md`, `eval.md`, research, a map's decisions, mockup, the code, plan-review findings | Writes `plan.md` (files, reuse, tests, docs, a11y, security; expand–contract for wide refactors) and revises it |
| `builder` | spec, plan, checks, `CLAUDE.md`, surviving findings | Builds from `plan.md` and fixes code; one commit per round; notes deviations from the plan. It works from a build checklist of four rules (reach, reuse, a test for risky logic, moved code keeps its guards) and reports what it did not verify; the build stage shows that **Not verified** item from its report's status line. See [The builder's build checklist](#the-builders-build-checklist), under this table. Its tests follow [the shared test rule](#the-shared-test-rule) |
| `prover` | `eval.md`, `CLAUDE.md` | Runs the eval.md checks its prompt names (the build proof leaves out `Final proof only.` rows; the final proof runs all), fail-before-fix rows in a temporary worktree; reports PASS/FAIL with output; and, for the PR draft, the merged-base check on a temporary merge |
| `code-reviewer` | its diff range, the plan, or a map's `tasks.md`; spec, `CLAUDE.md`, `REVIEW.md` | Logic & edge cases; architecture, security & drift; or test adequacy. Flags code that drifts from the plan, and in map mode tasks that aren't real slices or wait on the wrong things. It also reads a diff through five detail lenses and a lean lens: see [The reviewers' lenses](#the-reviewers-lenses), under this table. It judges tests by [the shared test rule](#the-shared-test-rule) |
| `pattern-auditor` | its diff range, the plan, or a map's `tasks.md`; `CLAUDE.md`, `REVIEW.md`, repo rules, the rest of the repo | Reinvented helpers, broken conventions and repo rules; every finding cites the precedent |
| `docs-auditor` | its diff range or the plan, the repo's docs, `CLAUDE.md`, `REVIEW.md` | Docs the change made wrong or left missing; lists linked docs outside the repo |
| `a11y-auditor` | the plan (plan mode), its diff range (diff mode), or the running app (live mode) | WCAG 2.2 A and AA, with a list of what needs a human |
| `verifier-voter` | candidate findings on the plan, the code, or a map's tasks; spec or map, `REVIEW.md` | Opens each cited `file:line`; keeps or drops it |
| `security-reviewer` | the plan, the branch diff, or a map's `tasks.md` with a HIGH task; spec, `CLAUDE.md`, `REVIEW.md` | Exploitable vulnerabilities only; every finding blocks |
| `blind-user` | the user goal and the app's entry point | Uses the running app; blocked from reading source |
| `friction-triager` | blind report, spec, branch diff | Sorts friction into caused, CAUSED-LOW (caused, but only reading comfort: a follow-up, never blocking), related, data gap, or unrelated; drafts follow-ups |
| `pr-writer` | spec, state log, proof, diff, the repo's PR template | Drafts the PR description, ending with its merge danger (a one-way or two-way door, and the blast radius), and lists commits that must not ship |

### Hand-backs and the report check <a id="report-check"></a>

Each stage ends an agent's prompt with a line `Report file: <path>`. The agent Writes its full report to that path
and hands back one line: its report's status line, then ` · ` (a space, a middle dot, a space), then the path, for
example `Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING · .tasks/<slug>/review/round-1/logic.md`. The status line is
the report's first line, except for the prover's proof and the blind user's report, whose status line is their
`Result:` line. With no `Report file:` line, an agent replies with its full report. The rules are in each file in
[`agents/`](../agents/), under `## Report file`.

The stage then checks the file with `quorum-report-check <kind> <file>`
([`bin/quorum-report-check`](../bin/quorum-report-check)). It exits 0 when the file is a well-formed report of
that kind, and 1 with one line on stderr naming the file and the first thing wrong when it isn't: a wrong first
line is quoted, a wrongly worded `Summary:` line names the part that doesn't match, and a count that doesn't match
says only lines starting `[IMPORTANT]`, `[NIT]` or `[PRE-EXISTING]` count. It exits 2, with a usage line naming
every kind, for a usage error, an empty kind (`no kind given`) or an unknown kind; an unknown kind names a near match
when there is one (`reveiw` suggests `review`), and kinds are lower case. With no arguments it exits 2 and prints
the kinds and what each kind's report needs on stderr. `quorum-report-check --help` prints the same on stdout, as in
the table below, names the three exits, and exits 0. A finding's ` — Pattern Category:` may use a plain hyphen in
place of the em dash. CRLF line endings and a leading UTF-8 byte-order mark (what PowerShell's `Out-File -Encoding
utf8` writes) read the same as a plain file. Before any kind's own checks, a file that is missing,
empty, or a bare hand-back (only the one line an agent hands back, saved in place of its report) fails every kind. A
file the report hook saved from the agent's reply, with a `<file>.from-reply` marker beside it, passes when its
content does.

| Kind | Agents | Passes when |
|---|---|---|
| `review` | `code-reviewer`, `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `security-reviewer`, `spec-reviewer`, `verifier-voter` | The first line is `Summary: <i> IMPORTANT, <n> NIT, <p> PRE-EXISTING` with counts equal to the tagged findings, or `Summary: 0 issues found.` with no tagged finding; and `quorum-findings check` passes |
| `review-live` | `a11y-auditor` in live mode (the blind test) | As `review`, without `quorum-findings check`: live findings cite a URL and a selector, not `file:line` |
| `proof` | `prover` | A first `Proof: <slug> at <sha>` line, a `Result:` line, a table row, and a `Working tree unchanged:` line |
| `merged-base` | `prover` (the merged-base check) | The first line is `Merged-base check: PASS`, `FAIL` or `NOT CHECKED (<reason>)`, and it is the only such line |
| `blind` | `blind-user` | `Goal:` first, then `Result: REACHED` or `Result: NOT REACHED`, and the `Blockers:`, `Friction:` and `Steps:` lines |
| `triage` | `friction-triager` | `Triage:` first, and the `CAUSED:`, `RELATED:`, `DATA-GAP:`, `UNRELATED:` and `Follow-up drafts:` lines |
| `verify` | `source-verifier` | `Checked: <n> claims` first, and the `\| Claim \| Verdict \|` table header |
| `pr` | `pr-writer` | `Title:` first, a `Drop before merging:` line, and a `---` line with text after it |
| `research` | `researcher` (report mode) | `Research: recommends` first, and the `Question:`, `Options:`, `Recommendation:` and `Sources` lines |
| `facts` | `researcher` (facts mode) | `Facts:` first, and the `Question:` and `What the code does today:` lines |
| `plan` | `planner` | `Plan: <n> steps` first, with `<n>` equal to the steps under `## Steps` |
| `build` | `builder` | `Built:` first, with its `Not verified:` part |

When a report fails, the stage tries once more. It starts an agent that changes nothing but its report anew, with
the same prompt, after removing the file. It asks the builder, whose commits are already made, to Write its report
only. A revising planner's `plan.md` is put back from `plan-prev.md` before the planner is started once more. A
second failure stops the step, naming the report and the helper's line, instead of going on without it. The one
exception is the early blind run, which marks itself blocked (`early_blind blocked`) and goes on, since it never
halts the task. Outside a user gate, a stage shows the hand-back's status line and path, not the file, and takes
what it decides on from the file with helpers and greps.

### The builder's build checklist

The `builder` follows four rules in every build and every fix round. This passage summarises them: the rules
themselves are in [`agents/builder.md`](../agents/builder.md) ("Build checklist" and "Your final reply"), and where
the build shows the Not verified item is in [`skills/build/steps.md`](../skills/build/steps.md). If this passage and
those files differ, the files govern.

- **Reach.** Before it changes a function, a command, a flag, a file or output format, or the wording of a rule, it
  finds the callers (by searching the repo for the name) and the sibling forms: other places that do the same thing
  in another form, such as a copy of the logic in another script or the same sentence in another file. It changes
  each one that needs it, or leaves it on purpose.
- **Reuse.** Before it writes new code the plan does not name, it uses what exists, in this order: what the repo
  has, then the language's standard library, then a dependency the repo already has installed. It never adds a
  dependency to avoid writing code.
- **Risky logic.** Risky logic is one of the five kinds [the shared test rule](#the-shared-test-rule) names. Each
  new piece leaves at least one test that fails when the logic is wrong, even when no `eval.md` row and no plan row
  names a test. The builder shows the test can fail: it saw it fail before
  the code existed, or it breaks the logic once, quotes the failure, and puts the line back.
- **Moved code keeps its guards.** When it moves, extracts, inlines or rewrites code, every check that ran before
  still runs after: input validation, error handling, permission and security checks, empty and missing-value
  guards, locks, and cleanup.

The builder's report has a **Not verified** item: what it did not check. It names each of these that applies:

- `eval.md` rows it did not run, and why;
- platforms, shells or modes the change runs on that it did not run;
- risky logic left with no test;
- callers and sibling forms it found and did not open.

When there is nothing to name, the item reads `Not verified: nothing`. The builder's full report is saved in
`.tasks/<slug>/build-report.md` (each sliced step's over the last), and its status line, the report's first line,
holds the item: `Built: <n> commits, last <short sha>; Not verified: <the item>`. `/quorum:build` shows the item in
one of three places, each of them on screen, in the chat. On the two one-line forms (the line a `/quorum:run` keeps,
and a sliced build's step line) an item that is `nothing` is left out, so a line with no `not verified` note means
the builder named nothing unverified. A report with no `Not verified:` part fails
[`quorum-report-check build`](#report-check), so the builder is asked once more to Write its report.

| Build | Where the item is shown | When the item is `nothing` |
|---|---|---|
| One builder (a whole plan, or the fast path) | In the `/quorum:build` reply on screen, by name, with the builder's status line and the path `.tasks/<slug>/build-report.md` | Shown as it is |
| The same build inside a `/quorum:run`, which keeps one line per stage | On that line, as `; not verified: <the item>` | Left out |
| A sliced build (one builder per step) | On each step's line, as `; not verified: <the item>` after the commit | Left out |

A first build's report is saved as `.tasks/<slug>/build-report.md`, a fix round's (in `/quorum:review-loop`) as
`.tasks/<slug>/review/builder.md`, each over the last, and a `/quorum:review --fix` builder's as
`.tasks/<id>/fix-report.md`. The review loop does not show a round's item, so read it there.

### The reviewers' lenses

The `code-reviewer` reads a diff through five detail lenses and a lean lens. This passage summarises them: the
lenses themselves are in [`agents/code-reviewer.md`](../agents/code-reviewer.md) ("Personas"). If this passage and
that file differ, the file governs.

Each `code-reviewer` is started with one of three personas: the Logic & Edge-Case Hunter, the Architecture,
Security & Drift Hunter, or the Test Adequacy Hunter. The Persona column says which one carries each lens.

| Lens | Persona | Runs on | Looks for |
|---|---|---|---|
| **Sibling call forms** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | When the diff changes what a function, command, flag or format does or takes: another form of the same thing (another caller, a copy of the logic, another flag or mode) that the change did not update and that now behaves wrongly |
| **Fix-introduced defects** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | When the range is a fix: a new defect the fix brings, such as a guard that now rejects valid input, a path that is no longer reached, or the old bug moved to another line |
| **Two readers of one input** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | Two pieces of code that read or parse the same input (a file, a field, a flag, an environment variable, a state key) and would disagree about it after the change |
| **Fail-open paths and silent failures** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | A failed command, an empty result or an exception treated as success or as "nothing to do": a swallowed error, an empty catch, a fallback that hides a failure |
| **A check weakened inline** | Logic & Edge-Case Hunter | every tier, the fast path and a standalone `/quorum:review` | A change that makes a check pass by loosening it, in the code or in its tests: a relaxed assertion, an added skip, a new lint-ignore comment, a widened tolerance or timeout, an error caught so a test passes |
| **Lean** | Architecture, Security & Drift Hunter | MEDIUM and HIGH reviews, in a task or a standalone `/quorum:review`; not LOW or the fast path | Over-built code on lines the diff changed: code that does more than the requirement needs, such as an option or parameter nothing uses, an abstraction with one user, handling for a case that cannot happen, or a setting nobody sets |

The Test Adequacy Hunter carries none of these six lenses. The paths the range changes decide when it runs: a test path
(one with `test`, `spec`, `__tests__`, `e2e` or `cypress` in it) starts it on LOW, MEDIUM and HIGH, even when it is also
a docs path (a root `.md` file, or anything under the root's `changelog.d/`, `guides/` or `docs/`), and on MEDIUM and
HIGH so does any other path that is not a docs path; it never runs on the fast path. It and the Logic & Edge-Case Hunter
both report new risky logic with no test (one of the five kinds [the shared test rule](#the-shared-test-rule) names)
as an `[IMPORTANT]` finding.

The range is the diff range of one review round (the whole branch in round 1, then only the lines added since) or, in a
standalone `/quorum:review`, the branch, the pull request or the range it was given. The rule is applied to each round's
range, so a later round whose range changes only docs paths, none of them a test path, does not start the Test Adequacy
Hunter, and on MEDIUM and HIGH one whose range changes code does. A `.md` file in a subfolder outside `changelog.d/`,
`guides/` and `docs/`, such as `skills/review/SKILL.md`, is not a docs path. A test path is one that contains one of its
five words anywhere, inside a longer word too: `app/contest.py` is a test path, and so is `guides/testing.md`.

A finding's tag says whether it blocks: in a task, an `[IMPORTANT]` finding blocks the task and goes to the builder to
fix (a standalone `/quorum:review` only reports it, unless it was given `--fix`); a `[NIT]` never blocks. A finding of
risky logic with no test sits at the line of the new logic, not at a test file's line, and its Pattern Category, the
name a finding gives to its kind of problem, is `Risky logic without a test`. When both personas report the same logic,
the `verifier-voter` merges the two into one finding, so the builder gets one.

The rule for when it runs is the same in a task's review loop and in a standalone `/quorum:review`, which has no fast
path: the reviewer table in [`skills/review/SKILL.md`](../skills/review/SKILL.md) has the same row. Where the Test
Adequacy Hunter does not run (the fast path, and a LOW review that changes no test path), the Logic & Edge-Case Hunter,
which runs on every review, still reports untested risky logic. Prose is not risky logic: neither persona reports
Markdown instructions, such as a `steps.md` or an agent file, as logic with no test, whether or not the repo has tests
that read them. Such a file is not a docs path, though, so on a MEDIUM or HIGH review a change to one still starts the
Test Adequacy Hunter.

The tiers in "Runs on" (LOW, MEDIUM and HIGH) are explained under [Risk tiers](how-it-works.md#risk-tiers), and the fast
path under [Two workflows, start to finish](how-it-works.md#two-workflows-start-to-finish). The rule for when the Test
Adequacy Hunter runs is its row of the reviewer table in
[`skills/review-loop/steps.md`](../skills/review-loop/steps.md); if this passage and that row differ, the row governs.

A lean finding is always a `[NIT]`, never `[IMPORTANT]`: it never blocks, the builder is not asked to fix it, and it
counts toward the nit cap (`nit_cap`, 2 by default, in the Configuration table below), so it is listed only when it is
among the most confident nits kept. With more than `nit_cap` nits in one review round, a lean finding can be left out of
the review.

A finding on a lint-ignore line the change added or changed is kept for the vote: the `verifier-voter`'s check of
the findings that remain, each against the code, with a vote of KEEP or DROP. `quorum-findings scope`, the step
before the vote that drops findings on lines the change does not change, drops one on a lint-ignore line the
change did not touch.

A finding's `Mechanism:` line states the concrete failure: the input or state, and what goes wrong. A finding of risky
logic with no test has no failing input: its `Mechanism:` says where a test was looked for, and one change to the logic
that every test would still pass. The Logic & Edge-Case Hunter says in each finding's Mechanism how it confirmed it: by
a read-only command, or by tracing the input through the code by reading.

The lenses apply to a review of a diff, not to plan mode or map mode.

</details>

<details>
<summary><b>Configuration</b>: plugin options and their defaults</summary>

Set through Claude Code's plugin options; defaults are in `.claude-plugin/plugin.json`. A repo can override the
blind-test block lists in `.claude/quorum.json`, which helps in monorepos.

| Option | Default | What it does |
|---|---|---|
| `max_rounds` | `3` | Hard cap on review-loop rounds |
| `nit_cap` | `2` | Most `[NIT]` findings per review pass |
| `stop_hook_enabled` | `true` | Turn the Stop-hook check off for a while |
| `verify_timeout_s` | `300` | Timeout for `verify-completion.sh` |
| `security_on_medium` | `false` | Also run the security pass for MEDIUM tasks |
| `reviewer_model` | `ask` | Model for the spec, plan, code, and security reviewers and the voter: `ask`, `inherit`, or a model name |
| `helper_model` | `ask` | Model for the PR writer and the friction triager: `ask`, `inherit`, or a model name |
| `secret_guard` | `true` | Block reading credential files and committing lines that look like secrets |
| `protected_paths` | (none) | More check files a task can't change while it builds or is in review, and that `/quorum:simplify` never edits, as comma-separated globs |
| `mechanical_model` | (none: the session's model) | Model for the steps of a large plan that the plan marks mechanical; a mid-tier model at the least |
| `worktrees` | `false` | Build each task in its own git worktree (see [More than one task at a time](running-a-task.md#more-than-one-task-at-a-time)) |
| `file_icons` | `off` | Icons in the dashboard's file tree: `off` or `nerd`; `nerd` needs a Nerd Font in the terminal |
| `blind_block_dirs` | `src,app,lib,packages,Source,Content` | Folders the blind user can't read |
| `blind_block_exts` | `ts,tsx,js,jsx,py,rs,go,cpp,h,java,kt,rb` | File types the blind user can't read |

</details>

<details>
<summary><b>Repository layout</b>: where the plugin's parts live</summary>

| Path | What |
|---|---|
| `.claude-plugin/plugin.json` | Plugin manifest, including the `userConfig` options |
| `.claude-plugin/marketplace.json` | Marketplace manifest (lists this repo as its only plugin) |
| `skills/` | `init-pipeline`, `spec-and-eval`, `plan`, `build`, `simplify-diff`, `review-loop`, `blind-test`, `pr-draft`, `codify-lesson`, `retro`, `review`, `simplify`, `research`, `map`, `run`, and the model-invocable `pipeline-laws`, `debugging`, and `grilling`. Each stage `run` chains keeps its instructions in `steps.md`, which its `SKILL.md` and `run` both follow |
| `agents/` | `researcher`, `spec-reviewer`, `planner`, `builder`, `prover`, `code-reviewer`, `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `verifier-voter`, `security-reviewer`, `blind-user`, `friction-triager`, `pr-writer`, `source-verifier` |
| `hooks/` | `hooks.json` plus `session-laws.sh`, `block-source-read.sh`, `protect-checks.sh`, `map-guard.sh`, `run-guard.sh`, `secret-guard.sh` (all three read commands with `shell-words.sh`), `stop-verify.sh`, `save-report.sh` (an agent Writes its own report to the file the last `Report file:` line of its prompt names, under `.tasks/`; when it stops, the hook keeps a file written after the agent started, or else asks a Quorum agent once, never the builder, then saves its reply there with an empty `.from-reply` marker), `report-scope.sh` (the report path rule and each agent's report folders, sourced by `protect-checks.sh`, `block-source-read.sh` and `save-report.sh`), `record-pr.sh`, `session-end.sh`, `task-context.sh` (the guards and `stop-verify.sh` source it to resolve the task once per run), and `dashboard/`, the dashboard's hooks module |
| `types/` | The type contract for the values the dashboard keeps in the session |
| `bin/` | `quorum-branch`, `quorum-detect-stack`, `quorum-findings`, `quorum-learned-rule`, `quorum-render-review`, `quorum-render-verify`, `quorum-render-plan`, `quorum-active-task`, `quorum-state`, `quorum-reviews`, `quorum-lessons`, `quorum-secrets`, `quorum-validate`, `quorum-config`, `quorum-plan`, `quorum-map`, `quorum-run`, `quorum-session`, `quorum-research-check`, `quorum-report-check` ([the report check](#report-check)), `quorum-files`, `quorum-overlap` ([the overlap report](#overlap-report)), `quorum-simplify` (`/quorum:simplify` runs it; by hand, only `quorum-simplify undo` or `quorum-simplify finish` after a pass that was cut off), `quorum-git`, `quorum-imports-agents`, `quorum-ticket`. Each is on the Bash PATH of the Claude Code session while the plugin is enabled, not on the PATH of your own terminal: to run one by hand, ask Claude to run it |
| `libexec/` | `git`, which `quorum-git` (and `quorum-ticket gh` for an issue number) puts first on PATH when it runs a real git by full path, so git's own child processes (`git worktree add` starts some) reach it too; `git-probe.sh`, which the helpers and hooks source to find a working git once and export the answer; `protected-globs.sh`, the protected check files `hooks/protect-checks.sh` and `quorum-simplify` both read, and the one reader of the `protected_paths` extras they both use |
| `guides/` | The guides the README links to: how it works, running a task, research and maps, reviewing, learning, the dashboard, guardrails, and this reference |
| `tests/` | bats tests for every hook and helper, `claude plugin test` tests for the dashboard, fixture repos per stack, and `e2e/sales-app`, a small runnable app for live end-to-end runs |
| `evals/` | `claude plugin eval` suite: risk tiering, one case per agent and per reviewer lens, the spec, plan, build, and run paths, research, maps, the retro, voter false-alarm drops, blind-mode source reads, and a near-miss (listed in [CONTRIBUTING.md](../CONTRIBUTING.md#evals)) |
| `assets/` | The animations and diagrams in the README and the guides, in light and dark versions; `assets/src/diagrams.py` draws the diagrams, `assets/src/dashboard-demo.sh` builds a demo task for the dashboard, `assets/src/run-bats.sh` runs bats in parallel when it can, `assets/src/bench-hooks.sh` counts the hooks' git processes, and `assets/src/release.sh` gathers the changelog fragments in `changelog.d/` into `CHANGELOG.md` and sets the version for a release |
| [`CONTRIBUTING.md`](../CONTRIBUTING.md) · [`CHANGELOG.md`](../CHANGELOG.md) · [`TODO.md`](../TODO.md) · [`LICENSE`](../LICENSE) | Development guide · release notes · planned features · MIT license |

`quorum-files record` writes the task's changed files to `.tasks/<slug>/files.tsv`, the list the dashboard's file
tree reads. Each row holds a file's git letter, the lines it adds and removes against the merge-base with the
default branch, the plan steps whose line names it (a file a step names but the change doesn't touch yet gets a
planned row), and whether it changed since the last review round. Before the build starts, the list holds only the
planned rows. The plan records it at the start of each review round and before the approval, the build after each
builder and each built step, the review loop at each round's start and after each fix, and the blind test before
the blind user and before the final proof. A failed record prints one line and never stops the stage.

`quorum-render-plan [--task SLUG] [--out FILE]` writes a task's `plan.html`, a read-only page of its plan to open in
a browser while the plan is reviewed. Without `--task`, the slug comes from `quorum-active-task`. It reads the
task's `plan.md`, and its `rd.md`, `ticket.md`, `files.tsv` and `plan-review/round-<n>/survivors.md` for each round
from 1 to state.md's `plan_rounds` when they exist (a missing one isn't an error), and builds the page from the
template `skills/plan/templates/plan.html`: a hash-based Content-Security-Policy, the vendored DOMPurify and marked,
the vendored highlight.js wrapped into one classic script, the inputs and the vendored Lucide icons as one JSON
block with every `<` written `\u003c`, then `hooks/dashboard/plan-md.js` and `skills/plan/templates/plan-page.js` in
one module script, each inlined file copied unchanged, except the highlighter's ES files, wrapped into one script.
The page fetches nothing, has no form and changes nothing; its Markdown, highlighted code and icons go through
DOMPurify, and the ticket's link is drawn only for an `https://` URL of at most 2,048 characters, by the page as it
loads, from the data block's `ticketUrl` (so in the page file the URL is only in that JSON, not in an `href`). It
writes `.tasks/<slug>/plan.html`, or `FILE` with `--out` (whose folder must already exist; it isn't created),
through a temporary file beside it and `mv`, and prints the page's absolute path. The page gets the mode a new file
gets, 0666 less the umask (0644 under the usual 022), not the temporary file's 0600, so it can be shared or served
like any other file. Run it inside the repo that holds the task, with or without `--out`: the task is found from the
working directory (or `CLAUDE_PROJECT_DIR`), wherever `FILE` is. Elsewhere, or with a mistyped slug,
`no task folder <path> for <slug>` names the folder it looked for and says to check the slug and to `cd` into the
repo first, and lists the tasks under that `.tasks/` that have a `plan.md` (up to 10). It exits 0 once the page is
written; 1 for no task folder, no or empty `plan.md`, a missing template or
vendored file, a template without its marker lines, an inlined file holding `<script` or `</script` in any case, a
highlighter file whose exports differ, no sha256 tool (openssl, shasum or sha256sum), or a page it couldn't write;
and 2 for an unknown argument (with the usage on stderr), an invalid slug or no active task. Each error is one
`quorum-render-plan: <why>` line on stderr. A render that fails once the slug is known, without `--out`, removes the
task's earlier `plan.html`, so no stale page stays linked. `-h` or `--help` prints the usage. The plan skill runs it
each time it saves the plan or a review round's findings.

`quorum-ticket` reads and saves a ticket's snapshot for `--from-ticket`. `quorum-ticket --help` prints a short help
(the usage, the snapshot format, an example and its two stderr lines) and works without jq; this paragraph is the
full rules it points to. Without jq, every other subcommand exits 2 with `needs jq`. `quorum-ticket gh <ref>` takes
an issue number (in the current repo), `owner/repo#n` or a `https://github.com/owner/repo/issues/n` URL; any other
ref exits 2 and runs nothing. For an issue number, where gh runs git to find the current repo, a working git goes
first on PATH as `quorum-git` puts it, so a sandbox's broken git launcher doesn't fail the call. It makes one
`gh api -H 'Accept: application/vnd.github.full+json'` call and reads only
`title`, `state`, `labels[].name`, `html_url`, `body_html` and whether a `pull_request` key is there: never the raw
Markdown body, `body_text` or the comment thread. A pull request exits 2 with nothing on stdout, and gh exits 1 with
nothing on stdout when gh is missing or fails. Because gh reads the issue's rendered HTML, what GitHub's HTML leaves
out (HTML comments, link reference definitions) isn't there, and gh takes no text from inside `<pre>` or `<rp>`.
Other text a browser renders as hidden or as something else (for example TeX in inline math) can still arrive: the
step 6 confirmation shows it to you in the saved summary and criteria. The Priority is the first label that is
`p0`–`p4`, `urgent`, `high`, `medium` or `low` in any case, optionally after `priority` and any run of `:`, space,
`/` or `-`, kept as written (`Priority: P1` stays `Priority: P1`), else `none`; the Status is the issue's state in
lower case. The summary is the first paragraph whose text isn't empty, outside lists, quotes, tables and `<details>`
and before the criteria heading. The criteria are the list items, nested ones included, under the first heading
whose text holds "acceptance criteria" in any case, up to the next heading; an empty item is dropped. Tags are
removed (a `>` inside a quoted attribute doesn't end one), each run of whitespace in the text becomes one space, and
the entities `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`, `&apos;`, `&nbsp;`, `&#N;` and `&#xH;` are decoded once, in
`body_html` text only, before cleaning; any other entity, such as `&copy;`, stays as written. A `<!--` that the
decoding and cleaning leave in that text (GitHub showed it as text) is printed as `&lt;!--`, so `save` doesn't
read it as a comment opener and cut the text after it. gh caps what it prints
as `save` does: the Title, Status and Priority at 200 characters, the summary at 600 (cut at a word, ending in `…`),
and at most 30 criteria of at most 300 characters each. It keeps the URL only when it is https with no whitespace
and 200 characters or fewer, else prints `none`, and takes the ID `owner/repo#n` from the printed URL, so a URL
printed as `none` gives ID `none`. A summary starting `## ` is printed after one space, so `save` doesn't read it as
a heading, and an issue that lists no criteria gets an empty `## Acceptance criteria` heading, because `save`'s input
format needs that heading last. A URL set to none shows only on gh's stdout, as `- **URL:** none`, and only `save`
reports it: gh's one stderr line is `quorum-ticket: <N> criteria past AC30 not printed`, when the issue lists more
than 30. `quorum-ticket --task <slug> save` reads a snapshot on stdin and writes `.tasks/<slug>/ticket.md` in the
repo root, with the data comment and today's UTC date as its `Snapshot:` line. It reads the header fields only from
the lines before the first `## ` line, the first line of each field winning and a missing field becoming `none`; the
summary from `## Summary` to the last criteria heading or another `## ` heading; and the criteria, one per `- `
line, from the last `## Acceptance criteria` heading to the next `## ` heading, writing `- none: the ticket lists no
acceptance criteria` when there are none. It prints one line on stderr, `quorum-ticket: wrote .tasks/<slug>/ticket.md in the
repo root` (`replaced` when one existed), adding ` (URL set to none: the snapshot has no https link)` and ` (<N>
criteria past AC30 not saved)` when they apply. It removes HTML comments (`<!--` to the next `-->`, across lines, and
an unclosed `<!--` to the end) from the summary and the criteria, never from the header fields. It exits 2 on a
missing or bad slug, a missing task folder, empty or blank stdin (`save read no snapshot on stdin`) or a snapshot with
no Title, and exits 1 when jq can't read the snapshot or the file can't be written. Every value, in gh and in
`save`, loses its control characters (C0 but tab and newline, DEL, C1) and the invisible ones a model still reads:
the tag characters U+E0000–U+E007F, the zero-width characters U+200B–U+200F, U+2060–U+2064 and U+FEFF,
the bidi controls U+202A–U+202E and U+2066–U+2069, the variation selectors U+FE00–U+FE0F and U+E0100–U+E01EF, and the
fillers U+034F, U+115F, U+1160, U+180E, U+3164 and U+FFA0.
Then two or more spaces become one, a tab becomes a space in the fields and criteria while a summary's tabs
stay, and the ends of each value and of each summary line are trimmed. Nothing else is removed, so what's left of a
terminal escape sequence, such as `[31m` after its ESC is dropped, stays visible in the text.

</details>

<details>
<summary><b>Speed: what the helpers share</b>: how the hooks and helpers avoid repeating work</summary>

- **One git probe per process tree.** `quorum-git`, the `bin/` helpers and the hooks source `libexec/git-probe.sh`,
  which finds a working git once (the one on PATH, else a candidate from `QUORUM_GIT_CANDIDATES`) and exports it as
  `QUORUM_GIT_USE`, with `QUORUM_GIT_PROBE` holding the key it was found under: `PATH` and the candidates. A child
  reuses the answer only when the key matches its own `PATH` and candidates and the value is `git` or an executable
  absolute path; anything else, such as a stale export from another shell, means a fresh probe.
- **One task lookup per hook.** `quorum-active-task --all` prints the slug, root, code and main trees on four lines,
  with an empty first line when there's no active task, from one `rev-parse` per directory. It exits 1 with no
  output when a path holds a newline, and `hooks/task-context.sh` then asks the four single modes instead.
  `quorum-state --root DIR`, given right after `--task SLUG`, takes DIR as the root that holds `.tasks/` instead of
  resolving it again.
- **The session's own task.** `quorum-active-task` takes `CLAUDE_CODE_SESSION_ID` as the session id. With an id, it
  resolves the task's branch, then the session's pointer, `.tasks/.active-sessions/<id>`, and never `.tasks/.active`.
  With no id (a terminal, CI), the branch, then `.tasks/.active`. In a task's worktree, only the branch. The guards,
  `stop-verify.sh` and `record-pr.sh` export their stdin `session_id` as the variable when it isn't already a valid
  id and that session's pointer exists in the `.tasks/` under the folder `quorum-active-task --root` prints; with no
  pointer they resolve `.tasks/.active`, as a session's Bash with no id does. `session-end.sh` removes the pointer:
  [One session per task](running-a-task.md#parallel-work).
- **The stop check skips an unchanged tree.** After a pass, `stop-verify.sh` writes a key for the tree to
  `.tasks/<task>/verify-pass`, and a later stop with the same key exits at once without running the checks. Any
  failure deletes the stamp. What the key covers, and what turns the skip off, is in
  [Guardrails](guardrails.md#known-limits).
- **`Final proof only.` rows.** An `eval.md` row whose Passes when starts with `Final proof only.` is left out of the
  build proof and reported `SKIPPED` with Evidence `final proof only`; the final proof runs it, and
  `quorum-validate proof` fails a `proof-final.md` that doesn't report it `PASS`. Use it for a full suite that takes
  minutes.
- **Parallel bats.** `assets/src/run-bats.sh -r tests/` runs `bats --jobs N`, N the CPU count, when GNU parallel is
  installed, and plain `bats` with the same arguments otherwise.
- **The benchmark.** `assets/src/bench-hooks.sh` counts the git processes and the median time of each PreToolUse
  hook for one Bash call, on a temporary repo with a building task. `--plugin DIR` measures another checkout, such
  as a worktree of an older commit.

**Upgrading from 0.11.** Nothing in an existing repo has to change: its `eval.md`, `verify-completion.sh` and tasks
keep working, and the stop skip and the shared probe need no setup. To opt in to the rest, mark slow `eval.md` rows
`Final proof only.` and run bats with `assets/src/run-bats.sh`.

</details>

## The shared test rule

Every Quorum stage that asks for a test, writes one, or judges one applies the same rule, kept in one file:
[`skills/pipeline-laws/tests.md`](../skills/pipeline-laws/tests.md). This section summarises it. If this section and
that file differ, the file governs. For the kinds of contract wording in this repo, see
[`CONTRIBUTING.md`](../CONTRIBUTING.md#tests).

**What the rule asks of a test.** Seven rules, numbered so the stages can cite them:

1. Every new test names the change that would make it fail, takes its expected value from the spec or from the
   defect it names (never from the code), asserts on behavior or on contract wording, and covers one behavior. A test
   that can't name the change that would fail it is not written.
2. Only contract wording is pinned: text another program parses, or a value two files must share. A paragraph
   copied on purpose into several files may get one test that the copies are identical.
3. Behavior written in prose instructions gets no text pin. Where a wrong reading would lose work or ship a defect,
   the spec adds a check graded on what the agent does (an eval).
4. A fix round adds a test only for a behavior defect; wording, style, docs and can't-happen cases get none. New
   risky logic still leaves a test.
5. A new case of a behavior that already has a table-driven test is a row in that table.
6. There is no cap, ratio or coverage target.
7. Every new test shows a failing run: before its code exists, or by one break-and-restore of the change it names,
   which is never committed. Whoever writes the test quotes the line of the failure that gives its reason.

So a change that only rewords a sentence in an agent or skill file gets no new test, unless the sentence is
contract wording. Two such sentences already have tests in `tests/skills/steps.bats`, which fail if one copy is
reworded: the fallback paragraph the five agents that apply the rule hold word for word, and the list of the five
kinds of risky logic below, which `tests.md` and this page must both hold word for word. A test for a new parser
branch names the change that would make it fail, takes its expected value from the spec, and shows a failing run,
either before the branch's code exists or by breaking the branch once, quoting the failure and putting the line
back.

**Risky logic.** Risky logic is one of these five kinds; money means arithmetic on money, and security a security
check:

a branch, a loop, a parser, money, security

**Which stages apply it.**

- `/quorum:spec-and-eval`: the `eval.md` rows, and the Spec Improver, which flags a row that pins prose wording.
- `/quorum:plan`: the planner and the plan template. Each requirement names a test the rule calls for, an
  `eval.md` row, or the rule that rules a test out.
- `/quorum:build`: the builder, in its test-first rule, its **Risky logic** bullet and its fix rounds.
- `/quorum:review-loop` and `/quorum:review`: the code reviewer's Test Adequacy Hunter, its Logic & Edge-Case Hunter
  and its check of the code against the plan; and the verifier-voter, which drops a finding that asks for a test
  the rule rules out.

Every step prompt that starts one of these agents names `skills/pipeline-laws/tests.md`. Each of the five agent
files (`builder`, `planner`, `code-reviewer`, `verifier-voter`, `spec-reviewer`) also keeps one short fallback
paragraph, the same in all five, for an agent whose prompt names no rule or can't read the file.

**Findings.** A new test that breaks the rule (a pin of prose wording that isn't a contract, an expected value
taken from the code, or a new test where a table row would do) is a `[NIT]` with Pattern Category
`Test breaks the shared test rule`. New risky logic with no test is still `[IMPORTANT]`, with Pattern Category
`Risky logic without a test`.

**What stays.** A bug fix still needs its test that fails before the fix, and a simplify pass
([`skills/simplify-diff/steps.md`](../skills/simplify-diff/steps.md)) still keeps every test.
