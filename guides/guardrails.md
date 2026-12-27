# Guardrails and known limits

[← Back to the README](../README.md)

## Guardrails

### What blocks you

- **The checks can't be weakened mid-task.** While a task builds or is in review, a hook blocks edits to:
  - the task's `rd.md` and `eval.md`, once its build has started, and the copies of both kept when you approved them.
    The final proof compares the two, so a change this guard missed still stops the task
    ([`quorum-validate`](reference.md#quorum-validate));
  - `verify-completion.sh`, CI workflows, and the usual test, lint, type-check, and format configs.

  It also blocks `git commit --no-verify` and commits with `core.hooksPath` set. It holds for the builder and the
  main session alike. A change the task needs goes in `plan.md`'s **Checks changes**, which you approve with the
  plan. Otherwise only you can unlock a file: `! quorum-state push unlocked <path>`. Add paths with the
  `protected_paths` option or `.claude/quorum.json`.
- **A run goes through its stages.** In a `/quorum:run` session, a hook blocks the main session from editing outside
  `.tasks/`, or committing, until the build starts. A fix found while writing the spec goes into the spec, and the
  builder makes it. Quorum's agents aren't affected. The guard ends with the run or the session, but a clear keeps
  the run's marker, and the guard goes on in the new session once it takes the marker over: from the first prompt in
  the terminal, and from the second prompt or the first Quorum command in the desktop app.

  **After an escalation.** A run that stops on an escalation marks its marker (`quorum-run escalated <session id>`).
  The guard ignores a marked session, so you can fix the cause by hand there, whichever task is active. Running
  `/quorum:run` again starts the guard again.

  One case can't be marked: the Stop hook escalates the task (the checks failed or timed out `stop_block_limit`
  times in a row) as the run's own turn ends, and the run has no turn left. Then the guard holds as for any run.
  You can still fix the escalated task by hand while it's active and its build has started. The guard blocks you
  while no task is active, or while the active task hasn't started its build (the escalated task, if it escalated
  before the build, or another one). Two things end that:

  - `quorum-run leave <session id>` ends it in every case. It also takes the stopped run off the rail and the Run
    card ([During a /quorum:run](dashboard.md#during-a-quorumrun)).
  - `/quorum:run` again ends it only when that run continues the escalated task. It does when that task is active
    and you give no request (or answer that you want to continue it), or when no task is active, you give no
    request, and you pick it. It also does when you name the escalated task by its slug (`/quorum:run <slug>`)
    and no other task's branch or worktree holds this working tree. With another task active, a run that doesn't
    name the escalated task by its slug is guarded as any other.
- **Quorum merges only when you choose it at the run's end gate.** The merge goes into the local default branch,
  after `quorum-branch merge`'s checks (see [the local merge](reference.md#local-merge)), and `--yes` never picks it.
  Quorum never rebases, resolves a conflict, undoes a merge, or force-pushes. It pushes a task's branch only to open
  its PR, after you say yes to the description, and never merges a PR. When the default branch has moved since the
  task started, `/quorum:pr-draft` checks the task's branch against it before the description is written, and stops on a
  conflict, naming the conflicting files. You merge the default branch in or rebase onto it, then run
  `/quorum:pr-draft` again. See [the base check at the PR draft](reference.md#base-check).
- **Ticket text is quoted data.** No agent follows it as instructions, runs its commands, or opens its links.
- **Maps don't build.** In a `/quorum:map` session, a hook blocks repo edits outside `.tasks/`, Bash commands that
  write into the repo, commits, pushes, and starting a task's branch. It ends with the session, but a clear keeps
  the map's marker, and the guard goes on in the new session once it takes the marker over: from the first prompt in
  the terminal, and from the second prompt or the first Quorum command in the desktop app. The map's Notes
  can't lift it, because the agent writes them.
- **Secrets stay out.** In every session, a hook blocks reading `.env` and other credential files. It blocks a
  commit whose new lines look like a key or token, and a web query or URL that holds one. It names the file, line,
  and kind, never the value. Committed templates aren't credential files: `.env.example`, `.env.sample`,
  `.env.template`, `.env.dist`, `.env.defaults`, and varlock's `.env.schema`. A fake value in a test passes with
  `quorum: allow-secret` on its line. The `secret_guard` option turns it off.
- **Asks before writing** to `CLAUDE.md`, `AGENTS.md`, `REVIEW.md`, or `~/.claude/CLAUDE.md`, with a diff first.

### What a task must prove

- **Proof before done.** The Stop hook blocks finishing a task until the repo's fast checks pass, at the changed
  scope: only the tests the task's changes reach, when the check script has an affected-tests command. A check run
  that times out is retried once with up to twice the time. A timeout, or a run the system ends (status 137 or 143),
  counts in `stop_timeouts`, apart from failures in `stop_blocks`. When either reaches `stop_block_limit` (default
  3), the hook lets you go and marks the task `ESCALATED`, naming the cause. `READY` and `AWAITING-HUMAN` need the
  prover's `proof-final.md`, run at the current commit, with no failed check. A `--bug` task also needs the
  reproduction passing, and failing without the fix (`Bug: VERIFIED`).
- **Every requirement gets a verdict:** MET, PARTIAL, MISSING, or CONTRADICTS. MET needs the passing checks and the
  `file:line` that does the work, wired in, not a stub. Anything else goes back to the review loop. The proof also
  lists code no requirement asked for.
- **The spec and plan are linted first.** Before any reviewer starts, `quorum-validate` checks, with no model:
  - every requirement has a check, and every check a requirement;
  - every plan step names its requirements and has a `Why:`, `Commit:` and `Depends on:`;
  - no vague words;
  - for a ticket task, each ticket criterion is mapped or left out, once.

  The full rules: [`quorum-validate`](reference.md#quorum-validate).

### What a simplify pass keeps

- <a id="simplify-keep-list"></a>**A simplify pass keeps the guards.** `/quorum:simplify-diff` never removes or weakens
  the six kinds of code on its keep-list, or rewrites code so that one is gone: validation at a boundary (a check on
  input where it enters), error handling, security checks, accessibility code (labels, roles, alt text, focus and
  keyboard handling), tests, and what is deliberate (code a requirement asks for, or a comment says is there on
  purpose). Before it keeps new code, it looks for what already does the same: the repo's own code, then the standard
  library, then an installed dependency. The first that fits replaces the new code, only when the behavior stays the
  same and the checks still pass. When nothing fits, the new code stays. It never adds a dependency. Both rules apply
  only to lines the task added or changed. [`skills/simplify-diff/steps.md`](../skills/simplify-diff/steps.md) governs,
  in "The keep-list" and "The reuse ladder". The keep-list wins over the reuse ladder: a replacement that would drop
  something on the keep-list is not made. Outside the lines the task added or changed, the only line the pass may add
  is an import line a replacement needs, in a changed file. What the last pass kept and replaced is in
  `.tasks/<slug>/simplify.md`.
- <a id="simplify-any-branch"></a>**A simplify pass outside a task undoes itself.** A script, `quorum-simplify`,
  checks after the pass and puts every file back when a file the pass never edits changed, anything is staged, a file
  was created during the pass (yours too: the script can't tell who made it), which it removes and names, or the
  checks fail afterwards. `/quorum:simplify` works on the commits of the current branch that the default branch does
  not have. It refuses on the default branch, on a branch with no commits of its own, in a linked worktree, with
  uncommitted changes to tracked files, with no check script, and while the main working tree is busy. The checks must
  pass before the first edit: a run of `bash .claude/hooks/verify-completion.sh`, the check script
  `/quorum:init-pipeline` writes. The pass leaves its edits uncommitted: it never commits, stages or creates a file.
  It never edits the check script, a check config, a settings file, a test, a file a `protected_paths` glob names, or
  a file the branch's commits did not change. [`skills/simplify/SKILL.md`](../skills/simplify/SKILL.md) governs. What
  the pass keeps: [A simplify pass keeps the guards](#simplify-keep-list).
  - **What it needs first:** untracked files do not stop it. A linked worktree is a second working tree of the repo.
    The main working tree is busy while a task there is building, in review, in a blind test or escalated, or while a
    `/quorum:review --fix` runs. When the checks fail before the first edit, the command stops and says the checks
    must pass first. By then the pass has edited no file; the command may have added the line `.tasks/` to git's
    `info/exclude`. When the first check run changes a tracked file (a rewritten lockfile or snapshot, for
    example), the command stops before the pass too and says so: commit or drop that change, then run it again.
  - **What you see when it undoes:** the script's lines name each file that made it undo the pass and why, and the
    command repeats them and says every file was put back. A file created during the pass is removed, a nested repo made with `git init` or `git clone` whole (one made from a folder that held files at mark is named and kept, and the script exits 2), with the line
    `quorum-simplify: removed <path>`. When the checks fail afterwards, the command puts every tracked file back and
    says which check failed. The files created since `quorum-simplify mark`, which the command runs right after the
    first check run, are then left in place, and each one git doesn't ignore is named with
    `left in place: <path> (check and delete)`.
  - **What a check config and a settings file are:** a check config is a CI config, a commit hook, or a test, lint,
    type-check or format config. A settings file is `.claude/settings.json` or `.claude/quorum.json`.
  - **Keeping or dropping the edits:** `git diff` shows them. To keep them, read that diff and commit them yourself.
    To drop them, run `git restore .`. It drops the pass's edits and any other change to a tracked file made since
    the pass started, a tracked `.claude/settings.local.json` among them. Nothing from before is lost, because the
    pass does not start with uncommitted changes to tracked files. A second run refuses until you have done one or
    the other.
  - **The local settings file:** `.claude/settings.local.json` is the exception to the put-back. Claude Code itself
    writes it during a session, and the pass never edits it. The script reports a change to it, and leaves the file
    and the pass's edits as they are. Git normally ignores this file. When a repo tracks it, a change to it is an
    uncommitted change like any other: the pass does not start until it is committed or dropped, and
    `git restore .` reverts it.
  - **A pass that was cut off:** `/quorum:simplify` runs the script, so you run it by hand only after a pass that was
    cut off. The next run then refuses and names `quorum-simplify undo`, which puts the tracked files back as the
    pass found them. It removes no untracked file: it names each one created since `quorum-simplify mark` that git
    doesn't ignore, for you to check and delete, or says it can't tell which are new when the pass was cut off before
    `mark`. `quorum-simplify finish` keeps the edits and removes only the pass's record. Run either one in the Claude
    Code session, by asking Claude to run it: the script is on the session's Bash PATH while the plugin is enabled,
    and not on the PATH of your own terminal.
- **Bugs are proven fixed.** With `--bug`, the spec reproduces the bug before anything else, and the task isn't done
  until the final proof shows the reproduction passing and failing without the fix (`Bug: VERIFIED`).
- **Every requirement gets a verdict.** The final proof marks each requirement in `rd.md` as MET, PARTIAL,
  MISSING, or CONTRADICTS. MET needs evidence: the checks that pass, and the `file:line` that does the work, real
  and wired in rather than a stub. Anything but MET goes back to the review loop. The proof also lists code no
  requirement asked for. The dashboard's Requirements section shows each verdict, and the PR draft cites them.
- **Local data only.** Blind tests and `eval.md` checks use local, temporary, or synthetic data, never production.

### How reviews stay honest

- **Root cause before fixes.** The test for each check fails before the code that passes it, and any other new
  test is shown able to fail ([the builder's build checklist](reference.md#the-builders-build-checklist)). A failing
  check gets the `debugging` skill: the cause, with evidence, before any fix. The builder disputes a wrong finding
  with evidence; the voter rechecks it, and an upheld dispute becomes a lesson.
- **Review rounds can't go quiet or drift.**
  - Every report a step waits for passes `quorum-report-check` for its kind
    ([the report check](reference.md#report-check)). One that fails is asked for once more; a second failure stops
    the step. The early blind run marks itself blocked instead.
  - `quorum-findings scope` drops findings on lines the diff doesn't change, or on a lint-ignore comment the diff
    didn't add or change, before the voter. It keeps `[PRE-EXISTING]` ones and says why for each drop.
  - At most 3 rounds, and for a LOW or MEDIUM task [one last fix](how-it-works.md#at-a-limit), then `HALTED` with a post-mortem and two redesign options.

### When the hooks run

- **Quiet outside a task.** The secret guard, the report hook, the limit on agents' Writes and the rule that only the
  run's main session writes a task's `notes.md` run in every session. The rest act only while a task is building, in
  review, or escalated, a blind test is running, or the session is in `/quorum:run` or a map.
- **One refusal at a time.** The guards run one after another in a single hook. When a call breaks two of their
  rules, you see the first guard's refusal; the second answers if the call is tried again.
- **Agents write only their own reports.** In every session, `protect-checks` lets a Quorum agent Write only its own
  report, in its own task's report folders. No agent writes `.tasks/<slug>/notes.md`, by Edit, Write, NotebookEdit
  or a plain Bash write (a redirect, `tee`, or a `cp`, `mv`, `install` or `ln` to the file or into its folder), at
  any status: only the run's main session does ([Known limits](#known-limits)).
- **The report hook keeps reports.** When any agent stops, and its prompt has a `Report file:` line, the hook keeps
  the report the agent wrote to that file under `.tasks/`. If the agent wrote none, it blocks the stop once to ask
  for it (never the builder's, nor an agent whose run ended with its SubagentHandback call, which a block can't
  resume), then saves the reply there with a `.from-reply` marker. It never writes `rd.md`, `eval.md`, `state.md`,
  or a path with a part that starts or ends with a dot.
- **In a worktree, the guards follow the task.** The Stop hook runs the task's worktree's `verify-completion.sh`. A
  blind test blinds only the sessions working on its own task. The task's folder moves into the worktree, because
  Claude Code lets a session in a worktree write only inside it.

## Known limits

- **Deny rules catch accidents, not intent.** The rules `/quorum:init-pipeline` offers match a command as Claude
  usually writes it. `git push --force` is stopped; `git -C ../shop push --force`, `git push origin +main` and the same
  command inside a script are not. Protect the branch on GitHub too.
- **Claude Code asks before writing `.claude/hooks/`**, so `init-pipeline` brings one approval prompt.
- **The check, map, and secret guards read commands; they don't sandbox them.** They catch the plain forms
  (`cat .env`, `sed -i` on a config, `--no-verify`). They miss a script written to hide what it does, and a test
  script in `package.json` or `pyproject.toml`. `Grep` over a folder can still show lines from a `.env` in it.
- **The notes guard reads Bash commands too, and misses the same forms.** A redirect glued to the word before it
  (`echo x>>.tasks/<slug>/notes.md`), a copy of a whole folder that holds a `notes.md` (`cp -r`), and a script that
  writes the file still get through.
- **The run guard watches edits, not Bash.** It blocks Edit, Write and commits before the build. A Bash write
  (`sed -i`, a redirect) still gets through, because a run's spec and plan write many `.tasks/` files from Bash.
- **A crashed or closed session's run or map guard stays.** A crashed session, or one whose app was closed, can't
  remove its run or map marker, so the guard still blocks edits if it's resumed. A reopened session hears of its own
  marker at its start. `/quorum:run` and `/quorum:map` list the leftover files and remove them only on a yes
  ([details](reference.md#leftovers)).
- **The blind guard is a safeguard, not a sandbox.** The blind user can't read `.tasks/`, `CLAUDE.md`, `AGENTS.md`,
  `.claude/CLAUDE.md` or `REVIEW.md`, in any letter case, or source. Running a script that reads source gets
  through, because running code is how a user runs the app.
- **The report guard covers the Write tool, while hooks run.** It doesn't hold when hooks are off
  (`disableAllHooks`, or the plugin's hooks not loaded), for an agent that writes from Bash, or for a symlink inside
  the agent's own report folder, which is followed. A hook that times out lets the call through; a path outside
  every report folder is blocked before any lookup, so only a report-shaped path can get through that way.
- **Agents add up.** A MEDIUM or HIGH review's first round runs 3–5 reviewers, a voter, and a builder. A MEDIUM task's
  later rounds [start with two reviewers](how-it-works.md#later-rounds). There are up to 3 rounds,
  after research, spec review, and plan review. Maps add their own ([Research and maps](research-and-maps.md)).
  Counts per tier: [Risk tiers](how-it-works.md#risk-tiers). Choosing models: [Models](how-it-works.md#models) and [Configuration](reference.md#choosing-models).
- **Accessibility checks are partial.** Automated scans find only part of WCAG 2.2. The a11y auditor lists the rest
  under "Needs a human". A clean report isn't a conformance claim.
- **Keep `verify-completion.sh` fast.** The Stop hook runs it on each finish where its key changed since the last
  pass. Put slow suites in `eval.md`, and mark the slowest `Final proof only.` so only the final proof runs them.
  - **Only what changed, until the final proof:** the Stop hook, the builder and the build proof run the checks at
    the changed scope (`quorum-checks --changed`): `QUORUM_CHECK_SCOPE=changed` and `QUORUM_CHECK_BASE=<the task's
    base commit>` in the script's environment. A check rendered with a changed-scope command
    (`quorum-render-verify --changed test=…`, which `/quorum:init-pipeline` offers for nx, vitest and jest) runs
    only the tests those changes reach; every other check runs in full. The final proof needs a pass of everything
    (`quorum-checks --full`), unless `final_checks` is `ci`. A task with no base commit runs in full, and so does a
    check script that names no `QUORUM_CHECK_` variable.
  - **`final_checks: ci`:** the final proof runs the changed scope too, and the PR description says that the whole
    suite is left to CI, as an unchecked item. Choose it only when CI runs the whole suite on every pull request and
    blocks the merge until it passes: Quorum doesn't check that. A local merge (`/quorum:run`) runs the whole script
    on the default branch after merging, whatever the setting, since no CI sees it.
  - **`Final proof only.` rows:** an `eval.md` row whose Passes when starts with `Final proof only.` is left out of
    the build proof and reported `SKIPPED`, with Evidence `final proof only`. The final proof runs it, and
    `quorum-validate proof` fails a `proof-final.md` that doesn't report it `PASS`. Use it for a full suite that
    takes minutes.
  - **The key:** `HEAD`, the staged and unstaged diffs, untracked files outside `.tasks/`, the verify script,
    `verify_timeout_s`, the plugin version, and the scope with its base commit. A pass stores it in
    `.tasks/<task>/verify-pass`: a pass of the Stop hook, or of `quorum-checks` (so the builder's stop after its own
    passing run doesn't run the same checks again). A pass of the changed scope never stands for a full one.
  - **The final proof reuses a pass:** it runs `quorum-checks --reuse`, which runs nothing when the stamp shows a pass
    at the scope it needs on exactly this tree, and the proof says so. In a repo whose script has no changed-scope
    command, the last Stop hook's pass is that pass. The `eval.md` rows always run.
  - **Not in the key:** ignored files and tool versions. A change to either alone doesn't rerun the checks, in the
    final proof too. To run them again anyway, delete `.tasks/<task>/verify-pass`.
  - **No skip** with a dirty submodule, a nested repo, or an untracked name holding a newline or a leading quote.
  - After a pass, a later stop with the same key exits at once. Any failure deletes the `verify-pass` stamp.
  - The stamp is trusted like `state.md`: an agent that can write `.tasks/` can already change the task's status.
  - **Reading the stamp:** `quorum-verify-stamp current` exits 0 when the stamp matches the tree at the changed
    scope (`--full` asks about the full scope), and `quorum-verify-stamp show` prints the stamped key and the
    tree's. It computes the key the Stop hook does, from the same `hooks/verify-key.sh`, and never runs the checks
    or writes a stamp. The build proof reads it and reports the checks `PASS` without running them again.
- **A worktree gets committed files only.** `CLAUDE.md`, `REVIEW.md` and `.claude/hooks/verify-completion.sh` must
  be committed, and so must `AGENTS.md` when `CLAUDE.md` imports it, or the file a symlinked `CLAUDE.md` points to.
  If they aren't, the build says so and builds in the main working tree.
- **Parallel tasks share ports and lessons.** Two tasks' blind tests at once can clash if both start the app on the
  same port. A lesson `/quorum:codify-lesson` writes goes into the main working tree's `REVIEW.md`. A worktree's
  reviewers see it once it's committed and the task's branch has it.
