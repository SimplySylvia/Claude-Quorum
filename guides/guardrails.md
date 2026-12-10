# Guardrails and known limits

[← Back to the README](../README.md)

## Guardrails

- **Proof before done.** The Stop hook blocks finishing during a task until the repo's fast checks pass; after 3
  failures in a row it lets you go and marks the task `ESCALATED`. A stop with nothing changed since the checks
  last passed is skipped, without running them again. A task can't be marked `READY` or `AWAITING-HUMAN` without
  the prover's `proof-final.md`, run at the current commit, with no failed check.
- **Root cause before fixes.** The builder writes the test for each check first and shows it failing before the
  code that makes it pass, and shows that any other test it adds can fail (seen failing before the code, or with
  the logic broken once; see [The builder's build checklist](reference.md#the-builders-build-checklist)). When a
  check fails, it follows the `debugging` skill: reproduce, read the whole error, check what
  changed, and name the cause with evidence before changing code. It also checks each review finding against the
  code, and disputes a wrong one with evidence; the voter rechecks disputes, and an upheld one becomes a lesson.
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
- **Quorum merges only when you choose it at the run's end gate.** The merge goes into the local default branch,
  after `quorum-branch merge`'s checks (see [the local merge](reference.md#local-merge)), and `--yes` never picks it.
  Quorum never rebases, resolves a conflict, undoes a merge, or pushes. When the default branch has moved since the
  task started, `/quorum:pr-draft` checks the task's branch against it before the description is written, and stops on a
  conflict, naming the conflicting files. You merge the default branch in or rebase onto it, then run
  `/quorum:pr-draft` again. See [the base check at the PR draft](reference.md#base-check).
- **The spec and plan are linted first.** `quorum-validate` checks, without a model, that every requirement has
  a check and every check a requirement, and that every plan step names the requirements it serves. It also
  flags vague words. In a plan with an `## At a glance` block, it also checks that every line of a step is
  indented and every fence closed, that each step has a `Why:`, a `Commit:`, and a `Depends on:` naming earlier
  steps, that the Decide lines carry recommended answers, and that the steps a risk or `## Changes` line names
  exist and the finding IDs a Changes round cites are in the previous review round's survivors. When the task
  started from a ticket and `ticket.md` exists, `quorum-validate spec` checks `rd.md`'s Ticket line and
  `## Ticket criteria` against it: the same ticket ID, every criterion listed once, either mapped
  (`- AC<n> → <requirements>`) or left out (`- AC<n> → left out: <why>`), no id `ticket.md` lacks, and only
  requirement numbers `rd.md` has (or the single `- none:` line when the ticket lists no criteria). Each criterion
  is settled and confirmed at the spec stage, so the plan check doesn't look at ticket criteria. The reviewers
  start only after that passes.
- **The checks can't be weakened mid-task.** While a task builds or is in review, a hook blocks edits to the
  task's own `rd.md` and `eval.md` (once its build has started), `verify-completion.sh`, CI workflows, and the
  usual test, lint, type-check, and format configs. It also blocks `git commit --no-verify` and commits with
  `core.hooksPath` set. It applies to the builder and the main session alike. A change the task really needs goes
  in `plan.md`'s **Checks changes**, which you approve with the plan. Otherwise only you can unlock a file, with
  `! quorum-state push unlocked <path>`. Add your own with the `protected_paths` option or `.claude/quorum.json`.
- **A run goes through its stages.** In a `/quorum:run` session, a hook blocks the main session from editing files
  outside `.tasks/` or committing until the task's build starts, so a fix it finds while writing the spec goes into
  the spec, and the builder makes it. Quorum's agents aren't affected, and it ends with the run or the session.
  A run that stops on an escalation lifts it at once, so you can fix the checks by hand. If the Stop hook itself
  escalated the task as the run's turn ended, it holds until `quorum-run leave <session id>`, or until `/quorum:run`
  continues the escalated task (see [the dashboard guide](dashboard.md#during-a-quorumrun)).
- **Maps don't build.** In a `/quorum:map` session, a hook blocks edits to the repo outside `.tasks/`, Bash commands
  that write into it, commits and pushes, and starting a task's branch. It applies only to that session, and ends
  when the session does.
- **Secrets stay out.** In every session, a hook blocks reading `.env` and other credential files, and blocks a
  commit whose new lines look like a key or token. It names the file, line, and kind, never the value. A fake value
  in a test passes with `quorum: allow-secret` on its line. The `secret_guard` option turns it off.
- **No unchecked reports.** Every report a step waits for is checked with `quorum-report-check`, for the format its
  kind needs ([the report check](reference.md#report-check)). A report that fails is asked for once more: the agent
  is started anew, while the builder and a revising planner are asked again without a new start. A second failure
  stops the step instead of going on without it. The early blind run marks itself blocked instead.
- **Findings stay on the change.** Before the voter, `quorum-findings scope` drops findings on lines the diff
  doesn't change, or on a line with a lint-ignore comment that the diff did not add or change. It keeps
  `[PRE-EXISTING]` ones, and says why for each drop.
- **Hard caps.** At most 3 review rounds, then `HALTED` with a post-mortem and two redesign options.
- **Quiet outside a task.** Apart from the secret guard, the report hook and the limit on agents' Writes, the hooks do
  nothing unless a task is building, in review, or escalated, a blind test is running, or the session is running
  `/quorum:run` or working on a map. In every session, `protect-checks` lets a Quorum agent Write only its own report,
  in its own task's report folders. The report hook runs when any agent stops, task or no task: if the agent's prompt
  has a `Report file:` line, it keeps the report the agent wrote to that file under `.tasks/`. If the agent didn't write
  one, the hook blocks its stop once to ask for it (never the builder's), then saves the reply there with a
  `.from-reply` marker. It never writes `rd.md`, `eval.md` or `state.md`, or a path with a part that starts or ends with
  a dot.
- **Asks before writing** to `CLAUDE.md`, `AGENTS.md`, `REVIEW.md`, or your global `~/.claude/CLAUDE.md`, with a
  diff first.
- **Local data only.** Blind tests and `eval.md` checks use local, temporary, or synthetic data, never production.

## Known limits

- **Claude Code asks before writing `.claude/hooks/`**, so `init-pipeline` brings one approval prompt.
- **The check, map, and secret guards read commands, they don't sandbox them.** They catch the plain forms an agent
  uses (`cat .env`, `sed -i` on a config, `--no-verify`), not a script written to hide what it does. They also don't
  cover a test script inside `package.json` or `pyproject.toml`, which hold dependencies too. `Grep` over a whole
  folder can still show lines from a `.env` in it.
- **The run guard watches edits, not Bash.** It blocks the Edit and Write tools and commits before the build, but a
  Bash write (`sed -i`, a redirect) can still change the code: a run's spec and plan write many files under
  `.tasks/` from Bash, and reading those commands for their targets blocked real work.
- **The blind guard is a safeguard, not a sandbox.** The blind user can't read `.tasks/`, `CLAUDE.md`, `AGENTS.md`,
  `.claude/CLAUDE.md` or `REVIEW.md`, in any letter case. It blocks reading source, but running a script that reads
  source gets through, because running code is how a user runs the app.
- **The report guard covers the Write tool, while hooks run.** It doesn't hold when hooks are off
  (`disableAllHooks`, or the plugin's hooks not loaded), for an agent that writes from Bash, or for a symlink inside
  the agent's own report folder, which is followed. A hook that times out lets the call through; a path outside
  every report folder is blocked before any lookup, so only a report-shaped path can get through that way.
- **Agents add up.** A MEDIUM or HIGH round runs 4–6 reviewers, a voter, and a builder, for up to 3 rounds, after
  research, two spec reviewers, and up to 2 plan-review rounds. On a map, a code question adds a facts researcher
  and a decision check, and the hand-off adds 2 to 3 reviewers and the voter. See [Models](how-it-works.md#models) for choosing
  what they run on.
- **A crashed map session stays guarded.** A session that ends removes its map-session marker, but one that crashes
  can't, so the guard keeps blocking edits if it's resumed. `/quorum:map` with no arguments lists leftover sessions
  and offers to end them.
- **Accessibility checks are partial.** Automated scans find only part of WCAG 2.2; the a11y auditor lists the
  rest under "Needs a human". A clean report isn't a conformance claim.
- **`verify-completion.sh` should stay fast.** The Stop hook runs it on each finish where something it depends on
  changed since it last passed; put slow suites in `eval.md`, and mark the slowest `Final proof only.` so only the
  final proof runs them.
- **The stop check is skipped when nothing in its key changed.** The key covers `HEAD`, the staged and unstaged
  diffs, the untracked files outside `.tasks/`, the verify script, `verify_timeout_s` and the plugin version, and a
  pass stores it in `.tasks/<task>/verify-pass`. It doesn't cover ignored files or tool versions, so a change to
  either alone doesn't rerun the checks. A dirty submodule, a nested repo or an odd untracked name (a newline or a
  leading quote in it) turns the skip off, and the checks run every time. The `verify-pass` stamp is trusted the
  way `state.md` is: an agent that can write `.tasks/` can already change the task's status.
