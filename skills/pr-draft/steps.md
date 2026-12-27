<!-- The steps of /quorum:pr-draft, which /quorum:run follows too. Values in angle brackets that the caller
     gives (the plugin root, the arguments, and the plugin's settings) are listed in SKILL.md and run's SKILL.md. -->

# Draft the PR

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

Use the slug in `<arguments>` (or with none, `quorum-active-task --adopt --by /quorum:pr-draft`).
With a slug, run `quorum-active-task --set <slug>` first, so this session's helpers find the task. When either
prints a line on stderr, say that line to the user. If neither gives one, use the newest task under `.tasks/` whose status is `READY`
or `AWAITING-HUMAN`, and say which. Work from the repo root.

Don't run git commands that change the working tree, index, or history here. Three steps are exceptions: the fetch in
step 2, which changes only `refs/remotes/origin/<def>`, the temporary worktree in step 5, and the push in step 8. Push
the branch and open the PR only after the user's yes in step 8.

**Worktree.** If `quorum-state --task <slug> get worktree` prints a path and `quorum-active-task --code` prints
another, the task's branch is checked out in its own git worktree: call `EnterWorktree` with that `path` first, so
the writer reads that branch and the push commands run from it. There, run one simple command per Bash call:
Claude Code refuses a command it can't show stays inside the worktree.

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

1. **Check the status.** `quorum-state --task <slug> get status` must be `READY` or `AWAITING-HUMAN`. Otherwise
   say which command comes next (`pipeline-laws` has the stage map) and stop.
2. **Find the base.** The default branch, `<def>` below, is what `quorum-branch default` prints. When `git remote`
   lists `origin`, fetch it with git's credential prompts off. Keep the ssh command git would run and only add
   batch mode to it, in git's own order: an exported `GIT_SSH_COMMAND`, else `git config core.sshCommand`, else
   `ssh`. Only when neither of the first two is set and `GIT_SSH` is, run the plain fetch: git runs that program,
   which takes no ssh options, so Quorum adds nothing and it can still prompt.

   ```bash
   ssh_cmd=${GIT_SSH_COMMAND:-$(git config core.sshCommand || true)}
   if [ -z "$ssh_cmd" ] && [ -n "${GIT_SSH:-}" ]; then
     GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never git fetch origin <def>
   else
     GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never GIT_SSH_COMMAND="${ssh_cmd:-ssh} -o BatchMode=yes" git fetch origin <def>
   fi
   ```

   **A task built on another one.** When `quorum-state --task <slug> get base_task` prints a slug and
   `quorum-branch is-merged <that slug>` exits non-zero, the base is that task's branch, not the default one: `<def>` below is
   what `quorum-branch branch-of <that slug>` prints, the base ref is `refs/heads/<def>`, and nothing is fetched. The PR then
   shows only this task's changes. When that task has no `pr`, stop: say that it goes first, since GitHub needs its branch.
   Otherwise tell the writer about it in step 6 as linked work that comes before this one.

   The base ref is `refs/remotes/origin/<def>` when that fetch succeeded and
   `git rev-parse --verify --quiet refs/remotes/origin/<def>` finds it; otherwise (no `origin`, or the fetch failed
   or would have prompted) it is `refs/heads/<def>`. Say in one line which base ref you use and why. Then compute the task's merge-base once, `git merge-base HEAD <the base ref>`: the re-proof and the writer
   both use it. If it fails, use `quorum-state --task <slug> get base_sha` in its place, and say so.
3. **Check the proof.** Run `quorum-state --task <slug> proof-check`. A PR shouldn't claim checks that didn't pass.
   - Exit 0: the proof holds; go on.
   - Exit 4: the proof is of an older commit (its stderr line names both). Start `quorum:prover` with Stage 8's
     final-proof prompt (`<plugin root>/skills/blind-test/steps.md`), with the task's merge-base as its base commit:

     > Final proof. Task `<slug>`. Base commit `<the task's merge-base>`. Run
     > `quorum-checks --task <slug> --reuse <--full or --changed>` and every row in `.tasks/<slug>/eval.md`, then give each
     > requirement in `.tasks/<slug>/rd.md` a verdict. Read `CLAUDE.md` first. Apply the shared writing rule,
     > `<plugin root>/skills/pipeline-laws/writing.md`.

     The checks run at the scope `<final_checks>` sets, as at Stage 8: `--full`, or `--changed` when it is `ci`.
     `--reuse` counts a pass at that scope on exactly this tree and runs nothing again.

     Report file: `.tasks/<slug>/proof-final.md`; check it with `quorum-report-check proof
     .tasks/<slug>/proof-final.md`, and show what `quorum-say --task <slug> proven` prints, as it is, not the file. Then run `proof-check`
     again and go on only at exit 0. Stage 8's text after its prompt (pending findings, the status) does not apply
     here.
   - Any other exit, a re-proof whose report fails the check a second time, or a re-proof after which `proof-check`
     does not exit 0: stop, and show why (its stderr line, the line the report check printed, or the proof's
     `| FAIL |` rows). Say the task's proof no longer holds, and give the two commands that fix it, for the user to
     run: `quorum-state --task <slug> set status IN_REVIEW`, then `/quorum:review-loop`. This step changes no
     status.

   With skipped checks (`Result: <n> SKIPPED`), tell the writer which ones and why (from the proof), so the PR
   names them as not run rather than passing.
   If the branch already has a PR (`gh pr view --json url --jq .url` prints one), record it with
   `quorum-state --task <slug> set pr <url>` and say you're drafting a new description for it.
4. **Check the base.** First `rm -f .tasks/<slug>/proof-merge.md`, so no report from an earlier run is read as this
   one's. Then run `quorum-overlap --task <slug> base <the base ref>`, and keep its stdout lines, its stderr line
   and its exit code:
   - Exit 1: a merge of the task's branch and the base ref conflicts. Stop here, before the writer: show the
     `conflict:` lines, and say the user merges the default branch into the task's branch or rebases onto it
     (Quorum never does), then runs `/quorum:pr-draft` again. Nothing else is changed.
   - Exit 0 and `base: not moved`: go on.
   - Exit 0, `base: moved` and no `shared:` line: go on; the writer is told the base moved.
   - Exit 0, `base: moved` and at least one `shared:` line: the default branch changed files the task changed too.
     Run the merged-base check below.
   - Exit 3: git is too old to try the merge. Go on; the writer is told the conflict check was skipped, with the
     stderr line that names the version.
   - Exit 2, or any other exit: go on; the writer is told the base could not be checked, with the stderr line.

   **The merged-base check.** First tell the user, in one line, that it runs the setup and the check script
   committed at the merge of the task's branch and the base ref, so code that came from the default branch runs.
   Then start `quorum:prover` with:

   > Merged-base check. Task `<slug>`. Branch `<the branch the branch: line names>`. Base ref `<the base ref>`.
   > Apply the shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.

   Report file: `.tasks/<slug>/proof-merge.md`. Check it with `quorum-report-check merged-base
   .tasks/<slug>/proof-merge.md`; when it passes, its first line, `Merged-base check: PASS`, `FAIL` or
   `NOT CHECKED (<reason>)`, is the result. On a failure, `rm -f .tasks/<slug>/proof-merge.md
   .tasks/<slug>/proof-merge.md.from-reply` and start the prover once more with the same prompt, as **Reports.**
   says. A second failure stops `/quorum:pr-draft` here, before the writer: say the merged-base report failed and
   show the line the helper printed.
   - `PASS`: go on; the writer is told the merged result was checked.
   - `FAIL`: stop here, before the writer. Show the failing output from the report, and give the two commands that
     fix it, for the user to run: `quorum-state --task <slug> set status IN_REVIEW`, then `/quorum:review-loop`.
   - `NOT CHECKED (<reason>)`: go on; the writer is told the merged result was not checked, and why.

   The blind test is not run again after a merge, and this step changes no status.
5. **Linked work and pictures.** Gather what the writer can't find in the diff:
   - **Linked work.** Read `rd.md`'s `## Linked PRs` section, if it has one. For a task that came from a map
     (`quorum-state --task <slug> get map` and `get map_task` print it), run `quorum-map --map <map> tasks` too, and take
     the tasks this one waits on and the ones that wait on it. Resolve each task's slug to its PR with
     `quorum-state --task <that slug> get pr`. Keep a part with no PR yet by its title. Skip a PR that is unrelated to
     this change, even when it is open.
   - **Pictures,** only when `rd.md`'s `UI change:` line says yes, or the diff changes what a user sees. First check that
     `gh pr create --help` lists `--attach`, and that you have a browser tool or the repo has a script that takes
     screenshots. Then run the app the way the blind test or the repo's docs start it, with sample data only, never a
     real user's, and save the changed screen as `.tasks/<slug>/pr-images/after.png`. Take `before.png` of the same
     screen, at the same size, from a temporary worktree of the task's merge-base:
     `git worktree add --detach .tasks/.worktrees/before-<slug> <the task's merge-base>`. Remove it afterwards with
     `git worktree remove --force .tasks/.worktrees/before-<slug>`, also when the picture failed. A new screen has no
     before. Look at each picture before you use it: it shows the change, and no private data. At most three pairs, the
     later ones named for what they show.

     A picture is worth a few minutes, not a blocked PR. When one can't be taken, go on without it, and say in one line
     which one and why. When only `--attach` is missing, take the pictures, tell the writer `none`, and in step 8 give
     the user the files to drag into the PR.
6. **Run the writer.** First run `quorum-overlap --task <slug> branch --card`, with the slug this stage works on,
   and show its stdout as printed (its stderr lines are not shown). The report only warns: the stage goes on
   whatever it prints, and nothing is asked. With nothing printed, say nothing about overlap. Then resolve the
   task's helper model as in
   `<plugin root>/skills/pipeline-laws/models.md` (configured defaults: `reviewer_model` = <reviewer_model>, `standard_model` = <standard_model>, `helper_model` = <helper_model>,
   `model_overrides` = <model_overrides>) (`--models` in
   `<arguments>` asks again), then start `quorum:pr-writer` with `helper_model` and:

   > Task `<slug>`. Base commit `<the task's merge-base>`. Draft the PR title and description, and list any
   > commits that must not ship. Read `CLAUDE.md`, `.tasks/<slug>/rd.md`, `state.md`, `proof-final.md`, and
   > `.tasks/<slug>/blind/` if it exists. Files named `blind/early-*` are from the early blind test, which ran
   > before review: its blockers were fixed before round 1, so cite it as an early check, not as a test of the final
   > code. If `state.md` logs `## Blind test skipped`, there is no blind-user report on the final code: say so.
   > Apply the shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.
   > Decided without the user: <what `quorum-state --task <slug> choices` prints, one line each; or `none`>.
   > <With skipped checks: "These checks were skipped, not passed: <ids and reasons>. List them as not run.">
   > PR layout: `<plugin root>/skills/pr-draft/templates/pr.md`, when the repo has no PR template of its own.
   > Linked work: <one item per PR or part, with its place (before, after, or also needed) and its link or title; or
   > `none`>.
   > Pictures: <each file as `pr-images/<name>.png`, and what it shows; or `none`>.
   > Base ref: `<the base ref>`, <why, as step 2 said>.
   > Base: <base>.
   > Conflict check: <conflict check>.
   > Merged result: <merged result>.
   > <When Base is `moved`: "The blind test ran before that merge.">

   When step 2 fell back to `base_sha`, the base commit reads
   "`<quorum-state get base_sha>` (the merge-base could not be computed)". The last three lines take their values
   from what step 4 found (exit 1, `FAIL` and a merged-base report that failed its check twice stopped before this
   step):
   - Exit 0, `base: not moved`: Base `not moved`; Conflict check `none`; Merged result
     `not needed, the base did not move`.
   - Exit 0, `base: moved`, no `shared:` line: Base `moved`; Conflict check `none`; Merged result
     `not needed, no shared files`.
   - Exit 0, `shared:` lines, `PASS`: Base `moved`; Conflict check `none`; Merged result
     `checked and passed, see .tasks/<slug>/proof-merge.md`.
   - Exit 0, `shared:` lines, `NOT CHECKED (<reason>)`: Base `moved`; Conflict check `none`; Merged result
     `not checked: <reason>`.
   - Exit 3, with or without `shared:` lines: Base `moved`; Conflict check `skipped: <the stderr version line>`;
     Merged result `not checked: the conflict check was skipped`.
   - Exit 2, or any other exit: Base `could not be checked: <stderr line>`; Conflict check
     `could not run: <stderr line>`; Merged result `not checked: the base could not be checked`.

7. **Save and show.** Report file: `.tasks/<slug>/pr.md`. Check it with `quorum-report-check pr .tasks/<slug>/pr.md`.
   Make the description alone (everything after the `---` line) from that saved file with a command, not from the
   reply: `sed '1,/^---$/d' .tasks/<slug>/pr.md > .tasks/<slug>/pr-body.md`.
   Check that both are there and not empty (`test -s .tasks/<slug>/pr.md`, then `test -s .tasks/<slug>/pr-body.md`)
   before going on. An empty `pr-body.md` means the saved reply has no line that is `---` alone (a trailing space or
   a carriage return, or no such line): don't go on with an empty description, since `gh pr create --body-file`
   would open a PR without one. A report that fails the check, or an empty `pr-body.md`, is a failed report: try
   once more as **Reports.** says (remove `pr.md` and `pr.md.from-reply`, start the PR writer anew with the same
   prompt, then check it and run the command again). A second failure stops `/quorum:pr-draft`: say which check
   failed and show the line the helper printed, or that `pr-body.md` is empty. Show the hand-back: the `Title:` line
   and the path. Then show the description from `pr-body.md` as it is, since step 8 asks about it.
8. **Open it, or hand it over.** Quorum opens the PR only when the user says yes to this description. It never merges
   one.

   **Hand it over** with the commands below, and ask nothing, when any of these holds: the run has `--yes`; commits are
   listed under "Drop before merging"; there is no `origin`, or it isn't on GitHub; or `gh auth status` fails. Say which
   one it was. Otherwise ask once (AskUserQuestion where it's offered, worded as
   `<plugin root>/skills/pipeline-laws/asking.md` says), with the header `Open PR` and these two choices. When the branch
   already has an open PR, the question and the first choice name its number and say update instead of open.
   - `Open it (Recommended)`: pushes `<branch>` and opens the PR on GitHub under the user's name.
   - `Keep the draft`: changes nothing on GitHub, and shows the commands.

   A free-text answer is a change to the description. Start the writer again with step 6's prompt and the answer as one
   more line, `The user asks for this change: <answer>.`, save and show it as step 7 says, and ask again. No answer (a
   dismissed dialog, a failed call, or a result with `afkTimeoutMs` or `followUp` set) is never a yes: hand it over.

   **On a yes,** run these one at a time, and stop at the first that fails, showing its error and the commands left:
   - `git push -u origin <branch>`. Never force it. When the remote refuses it, say why and let the user decide.
   - `gh pr create --base <def> --head <branch> --title '<title>' --body-file .tasks/<slug>/pr-body.md`, with
     `--attach .tasks/<slug>/pr-images/<name>.png` for each picture the description names. Write a `'` in the title as
     `'\''`. For a PR that is already open, use
     `gh pr edit <number> --title '<title>' --body-file .tasks/<slug>/pr-body.md`, with the same `--attach` flags. When
     `gh pr create` prints a PR's URL and still fails, the PR exists and a picture didn't upload: don't create it again.
     Add nothing to the description, an attribution line included.

   Then show what `quorum-say --task <slug> opened <number> <def>` prints, as it is, and the PR's link. Read the description GitHub saved (`gh pr view --json body --jq .body`). When something added
   a "Generated by" line to it, say so, and that an edit on GitHub removes it.

   **The commands and the rest,** as they apply:
   - If commits are listed under "Drop before merging" (take them from the file:
     `sed -n '/^Drop before merging:/,/^---$/p' .tasks/<slug>/pr.md`), give the exact command to remove them (for
     example `git rebase --onto <sha> <sha>^`, or an interactive rebase they run themselves), and say to rerun the
     fast checks afterwards.
   - When it was handed over, the push and create commands from **On a yes**, filled in. When `gh pr create` runs in this
     session, Quorum records the new PR's URL as the task's `pr`. If they open it another way, give
     `quorum-state --task <slug> set pr <url>` to record it.
   - If `rd.md`'s `## Linked PRs` section has an `After:` part that hasn't started, that `/quorum:run <part>` starts it
     once this PR has merged.
   - If the task has a worktree, that it stays until the PR merges; the next task Quorum starts offers to remove
     it then.
