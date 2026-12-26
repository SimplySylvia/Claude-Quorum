---
name: review
description: Review any diff with Quorum's reviewers and verifier-voter, with no task, spec, or plan needed. Reviews the current branch, a GitHub pull request, or a git range; picks reviewers by risk tier; and reports the findings the voter kept, with confidence. --comment posts them on the PR after you approve; --fix has the builder fix them, with the Stop hook checking its work. Use on a PR you already have; Quorum tasks use /quorum:review-loop.
disable-model-invocation: true
argument-hint: "[PR number or URL | git range] [--comment] [--fix] [--tier LOW|MEDIUM|HIGH] [--models] [--yes]"
---

# Review a diff

You are the orchestrator. You don't review or fix code yourself: reviewers review, the voter votes, and with `--fix`
the builder fixes. Give each of them exactly the right inputs, keep the record, and report.

Work from the repo root (`quorum-active-task --root`). Use `quorum-state`, `quorum-findings`, and `quorum-branch`
(on your PATH). Always call `quorum-state` with `--task <id>`: a review is never the active task. Don't run git
commands that change the working tree, index, or history, except the PR checkout in step 2 after the user agrees.

`$ARGUMENTS` holds an optional target (nothing, a PR number or URL, or a git range such as `main..HEAD`) and these
flags: `--comment`, `--fix`, `--tier <LOW|MEDIUM|HIGH>`, `--models`, and `--yes` (only when the user typed it: accept
your proposed tier without asking, and say what you chose).

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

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

## 1. Preconditions

- On a Quorum task's own branch (`quorum-active-task` prints a slug and `git branch --show-current` is
  `feat/<slug>` or `fix/<slug>`), stop: say that task's reviews belong to `/quorum:review-loop`, which checks the
  code against its spec and plan.
- `--comment` needs a PR target. `--fix` needs `.claude/hooks/verify-completion.sh` (otherwise suggest
  `/quorum:init-pipeline` and stop), a clean working tree (`git status --porcelain --untracked-files=no` empty),
  and a branch other than `quorum-branch default`.

## 2. Resolve the target

Pick the range to review, the review's id, and its intent:

| Target | Range | Id | Intent |
|---|---|---|---|
| nothing | `$(git merge-base HEAD <default>)..HEAD`, where `<default>` is `quorum-branch default`. On the default branch itself there's nothing to compare: ask for a PR or range and stop | `review-<branch>` | the commit messages: `git log --format='%s%n%n%b' <range>` |
| a PR number or URL | read it with `gh pr view <pr> --json number,title,body,url,headRefOid,baseRefName`. If `headRefOid` isn't `git rev-parse HEAD`, ask the user whether to check it out with `gh pr checkout <number>` (it needs a clean working tree; AskUserQuestion where it's offered, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says); if they say no, stop. Then `$(git merge-base HEAD origin/<baseRefName>)..HEAD`, fetching the base branch first if `origin/<baseRefName>` is missing | `review-pr-<number>` | the PR's title and description |
| a range | as given, after `git rev-parse --verify` passes for both ends | `review-<short sha of the end>` | the commit messages in the range |

In an id, replace every character other than letters, digits, `.`, `_`, and `-` with `-` (so `feat/csv-export`
becomes `review-feat-csv-export`). Resolve both ends of the range to full SHAs, so the record stays true after new
commits. If `git diff --quiet <range>` succeeds, there's nothing to review: say so and stop.

## 3. Pick the tier

With `--tier`, use it. Otherwise propose one from what the range changes (`git diff --stat <range>`, and the code
where it isn't clear), with a one-line reason, using `/quorum:spec-and-eval`'s rule: anything a user can see or run
(a command, flag, endpoint, page, or output format) is at least **MEDIUM**; auth, money, data deletion or
migration, security boundaries, and build pipelines are **HIGH**; **LOW** is only what a user can't reach (docs,
tests, internal refactors covered by tests). Ask the user to confirm or change it (AskUserQuestion where it's
offered, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says; skip with `--yes`).

## 4. The review's folder

1. Make sure `.tasks/` is ignored (`git check-ignore -q .tasks/`). If it isn't, add `.tasks/` to
   `.git/info/exclude`, which stays local, and say so.
2. Run `quorum-reviews heal ${CLAUDE_SESSION_ID} <id>`. It marks this review's last run `INTERRUPTED` if it never
   finished, and any other review this session left unfinished, and removes a `--fix` marker one of them left. If it
   prints ids other than `<id>`, mention them in one line.
3. `.tasks/<id>/` keeps every run of this review. If `.tasks/<id>/state.md` doesn't exist, create it with
   `quorum-state --task <id> init <TIER> REVIEWING`. Then, in **one** command (so the dashboard never sees a running
   review without its session): `quorum-state --task <id> set kind review && quorum-state --task <id> set session
   ${CLAUDE_SESSION_ID} && quorum-state --task <id> set risk <TIER> && quorum-state --task <id> set range <range> &&
   quorum-state --task <id> set status REVIEWING`.
4. Let N be the number of `run-*` folders plus 1; this run's files go in `.tasks/<id>/run-<N>/`.
5. Write the intent from step 2 to `.tasks/<id>/intent.md`, under a first line saying where it came from.

## 5. Models

Resolve the model choices as in `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/models.md` (configured defaults:
`reviewer_model` = ${user_config.reviewer_model}, `standard_model` = ${user_config.standard_model},
`worker_model` = ${user_config.worker_model}, `model_overrides` = ${user_config.model_overrides}), with
`--task <id>`; resolve `worker_model` only when `--fix` is given. No helper agent runs here.

## 6. Review

**The rules the reviewers follow:** `REVIEW.md` if the repo has one. Otherwise
`${CLAUDE_PLUGIN_ROOT}/skills/init-pipeline/templates/REVIEW.md`, sections 1, 2, and 5 (its sections 3 and 4 are
placeholders for `/quorum:init-pipeline` to fill in). Call this `<RULES>` below.

1. **Start the reviewers in one message, in parallel** — the code reviewers and the security reviewer with
   `reviewer_model`, the docs and accessibility auditors with `standard_model`, unless `model_overrides` names
   the agent (they must not see each other or you). Changed files from `git diff --name-only <range>`:

   | Reviewer | Persona or mode | When | Saved as |
   |---|---|---|---|
   | `quorum:code-reviewer` | **Logic & Edge-Case Hunter** | always | `logic.md` |
   | `quorum:code-reviewer` | **Architecture, Security & Drift Hunter** | MEDIUM, HIGH | `architecture.md` |
   | `quorum:docs-auditor` | (none) | any tier when the range changes a docs path (defined in the Test Adequacy Hunter row below) | `docs.md` |
   | `quorum:code-reviewer` | **Test Adequacy Hunter** | MEDIUM, HIGH: the range changes a test path (paths with `test`, `spec`, `__tests__`, `e2e`, `cypress`), or any path that is not a docs path; LOW: the range changes a test path; never on the fast path. A docs path is a root `.md` file, or anything under the root's `changelog.d/`, `guides/` or `docs/` | `tests.md` |
   | `quorum:a11y-auditor` | mode **diff** | the range changes UI (markup, components, styles: for example `.tsx`, `.jsx`, `.vue`, `.svelte`, `.html`, `.css`) | `a11y.md` |
   | `quorum:security-reviewer` | (none) | HIGH, or MEDIUM with `${user_config.security_on_medium}` `true` | `security.md` |

   Each gets only this, and its `Report file:` line from step 2, with the notes line just before it when the
   **Reports.** rule adds one (fill in the values; leave out the persona line for the docs auditor and the security
   reviewer, and use "Mode: diff" for the a11y auditor):

   > Standalone review. Persona: <persona>. Review the diff range `<range>` (`git diff <range>`) in this repo.
   > There's no task spec or plan: the change's intent is in `.tasks/<id>/intent.md`. Read `<RULES>` and follow it,
   > and `CLAUDE.md` if it exists. Apply the shared test rule, `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/tests.md`.
   > Apply the shared writing rule, `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/writing.md`.

2. Report file: `.tasks/<id>/run-<N>/<file>`, one per reviewer, with `<file>` from the table. Check each
   reviewer's file with `quorum-report-check review .tasks/<id>/run-<N>/<file>`. A file that fails didn't happen:
   start that reviewer once more with the same prompt, as **Reports.** says. If it fails again, stop: log
   `## Run <N> stopped` naming the reviewer and the line the helper printed, set the status `INTERRUPTED`, and tell
   the user. A run never reports with a reviewer missing. When all pass, make `candidates.md` in that folder from
   the saved files with a command, not from the replies:
   `awk 1 <the saved files, in the table's order> > candidates.md` (`awk 1`, not `cat`: a saved report may end
   without a newline).
3. **Scope, then vote.** In `run-<N>/`, `quorum-findings scope <range> candidates.md > in-scope.md 2> out-of-scope.md`
   drops findings on lines the range doesn't change, each with its reason. If `in-scope.md` holds no findings,
   `quorum-findings summary in-scope.md > survivors.md` and go to step 4: there's nothing to vote on. Otherwise
   start `quorum:verifier-voter`, with `reviewer_model`:

   > Standalone review. Candidate findings: `.tasks/<id>/run-<N>/in-scope.md`. There's no `rd.md`: the change's
   > intent is in `.tasks/<id>/intent.md`. Read `<RULES>`, check each finding against the code, and vote. Apply
   > the shared test rule, `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
   > `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/writing.md`.

   Report file: `.tasks/<id>/run-<N>/votes.md`. Check it with
   `quorum-report-check review .tasks/<id>/run-<N>/votes.md`; a second failure stops the run as sub-step 2 does,
   naming the voter. Then, in `.tasks/<id>/run-<N>/`,
   `quorum-findings cap <nit_cap> votes.md > survivors.md` (`nit_cap` is ${user_config.nit_cap}, or 2 if that
   reads as a placeholder). Run `quorum-findings check survivors.md`; if it fails, ask the voter once to fix the
   format.
4. **Log the run:** pipe a short block to `quorum-state --task <id> log`: `## Run <N> (<range>, <TIER>)`, the
   `quorum-findings summary` line, the Pattern Categories, and the number of `DROP` lines in `votes.md`. Then
   `quorum-state --task <id> set status REVIEWED`.

## 7. Report

- The `quorum-findings summary` line, then the kept findings: `[IMPORTANT]` first, then `[PRE-EXISTING]`, then
  `[NIT]`, each group from most to least confident.
- Any `## Needs a human` items.
- What the voter dropped, and what `out-of-scope.md` dropped before it, one line each with its reason, so the user
  can say a drop was wrong. If the user says a
  kept finding or a drop was wrong, suggest `/quorum:codify-lesson`, which can turn it into a rule for the next
  review.
- Lessons, if there are any (only suggest them; never write a rule here): each line `quorum-lessons <id>` prints
  (a Pattern Category kept in more than one run, or by another task or review too), and a false alarm the voter
  dropped in an earlier run too. Leave out any `quorum-learned-rule list` already covers. One line each, with
  `/quorum:codify-lesson <what went wrong, in a few words>`.
- Where the files are (`.tasks/<id>/run-<N>/`), and the next steps that apply: `--comment` for a PR, `--fix` when
  `[IMPORTANT]` findings survive, and `/quorum:init-pipeline` when the repo has no `REVIEW.md` (the review used
  the generic rules).
- Without `--comment` or `--fix`, last: what `quorum-say reviewed <id> <N>` prints, as it is. It names each problem and
  the next step, so nothing comes after it.

## 8. `--comment`: post on the PR

Post only `[IMPORTANT]` findings, and `[PRE-EXISTING]` or `[NIT]` ones only if the user asks.

1. For each finding, check its `file:line` is inside a hunk of `git diff <range> -- <file>`; GitHub refuses inline
   comments elsewhere. Those that are become inline comments: `path`, `line`, `side: "RIGHT"`, and a body with the
   tag, the Pattern Category, the confidence, and the Mechanism. The rest go in the review's summary body, with
   their `file:line`.
2. Write the request to `run-<N>/comments.json`: `{"commit_id": "<end SHA>", "event": "COMMENT", "body": "<summary
   line, then the findings that couldn't go inline>", "comments": [...]}`.
3. **Show the user every comment and the summary body, and ask before posting** (AskUserQuestion where it's
   offered, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says). Post nothing without a yes.
4. Post with `gh api --method POST repos/{owner}/{repo}/pulls/<number>/reviews --input run-<N>/comments.json`,
   then give the review's URL from the response.

## 9. `--fix`: have the builder fix the kept findings

Only when `[IMPORTANT]` findings survive.

1. `quorum-state --task <id> set status FIXING`, then `printf '%s\n%s\n' <id> ${CLAUDE_SESSION_ID} >
   .tasks/.review-fix-active`. While this file exists, the builder's SubagentStop hook in this session runs
   `verify-completion.sh` against this review, so the builder can't hand back with failing checks.
2. Start `quorum:builder` with `worker_model` (unless `model_overrides` names `builder`) and:

   > Standalone review, `<id>`. Fix the `[IMPORTANT]` findings in `.tasks/<id>/run-<N>/survivors.md` (run
   > `quorum-findings important` on it). Each has a Pattern Category: fix the cited line and every other instance
   > of that pattern in the files the reviewed range touched (`git diff --name-only <range>`). Run the checks and
   > commit one fix commit. Categories: <`quorum-findings categories`>. Apply the shared test rule,
   > `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
   > `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/writing.md`.

   Report file: `.tasks/<id>/fix-report.md`, which is `<path>` here. Before the start, and before asking it again,
   run `rm -f <path> <path>.from-reply <path>.last-stop`, then run `date +%s` and keep the second it prints, then
   start or ask the builder. Its SubagentStop hook can send it back to work after a first report, so the file may
   hold an earlier report for a moment. When the builder hands back, and the status isn't `ESCALATED` (step 4 deals
   with that, without the wait or the check), check about once a second, for up to 10 seconds, until both hold:
   `<path>.last-stop` exists with a modification second (`stat -c %Y`, else `stat -f %m`) no older than the second
   the builder was started or asked again, and the file's first line equals the hand-back's status line (the reply up
   to its last ` · `, or its first line if it has none). Then run
   `quorum-report-check build .tasks/<id>/fix-report.md`. A file that never matches, or one that fails the check,
   is a failed report: ask the same builder again, without starting it anew, to Write its report only, then wait and
   check the same way. All of this happens before step 3, while the marker still points the hook at this review. A
   second failure still goes through step 3, then `quorum-state --task <id> set status INTERRUPTED`, and stops: say
   which report failed and show the line the helper printed.
3. **Always** remove the marker afterwards, even if the builder or its report failed: `rm -f .tasks/.review-fix-active`.
4. If the status is now `ESCALATED` (the checks failed or timed out `stop_block_limit` times in a row), say so,
   show the last failure, and stop. Otherwise `quorum-state --task <id> set status REVIEWED`, log the builder's commits
   (`git log --oneline <range end>..HEAD`) with `quorum-state --task <id> log`, and show the builder's status line
   and the path `.tasks/<id>/fix-report.md`.
5. Offer to review the fix with `/quorum:review <fix commit's parent>..HEAD`. Don't start it yourself.
