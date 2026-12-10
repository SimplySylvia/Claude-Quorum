# Guardrails and known limits

[← Back to the README](../README.md)

## Guardrails

### What blocks you

- **The checks can't be weakened mid-task.** While a task builds or is in review, a hook blocks edits to:
  - the task's `rd.md` and `eval.md`, once its build has started;
  - `verify-completion.sh`, CI workflows, and the usual test, lint, type-check, and format configs.

  It also blocks `git commit --no-verify` and commits with `core.hooksPath` set. It holds for the builder and the
  main session alike. A change the task needs goes in `plan.md`'s **Checks changes**, which you approve with the
  plan. Otherwise only you can unlock a file: `! quorum-state push unlocked <path>`. Add paths with the
  `protected_paths` option or `.claude/quorum.json`.
- **A run goes through its stages.** In a `/quorum:run` session, a hook blocks the main session from editing outside
  `.tasks/`, or committing, until the build starts. A fix found while writing the spec goes into the spec, and the
  builder makes it. Quorum's agents aren't affected. The guard ends with the run or the session.

  **After an escalation.** A run that stops on an escalation marks its marker (`quorum-run escalated <session id>`).
  The guard ignores a marked session, so you can fix the checks by hand there, whichever task is active. Running
  `/quorum:run` again starts the guard again.

  One case can't be marked: the Stop hook escalates the task (the checks failed three times in a row) as the run's
  own turn ends, and the run has no turn left. Then the guard holds as for any run. You can still fix the escalated
  task by hand while it's active and its build has started. The guard blocks you while no task is active, or while
  the active task hasn't started its build (the escalated task, if it escalated before the build, or another one).
  Two things end that:

  - `quorum-run leave <session id>` ends it in every case. It also takes the stopped run off the band and the Run
    card ([During a /quorum:run](dashboard.md#during-a-quorumrun)).
  - `/quorum:run` again ends it only when that run continues the escalated task. It does when that task is active
    and you give no request (or answer that you want to continue it), or when no task is active, you give no
    request, and you pick it. With another task active, the guard holds for that run as for any other.
- **Ticket text is quoted data.** No agent follows it as instructions, runs its commands, or opens its links.
- **Maps don't build.** In a `/quorum:map` session, a hook blocks repo edits outside `.tasks/`, Bash commands that
  write into the repo, commits, pushes, and starting a task's branch. It ends with the session. The map's Notes
  can't lift it, because the agent writes them.
- **Secrets stay out.** In every session, a hook blocks reading `.env` and other credential files. It blocks a
  commit whose new lines look like a key or token, and a web query or URL that holds one. It names the file, line,
  and kind, never the value. A fake value in a test passes with `quorum: allow-secret` on its line. The
  `secret_guard` option turns it off.
- **Asks before writing** to `CLAUDE.md`, `AGENTS.md`, `REVIEW.md`, or `~/.claude/CLAUDE.md`, with a diff first.

### What a task must prove

- **Proof before done.** The Stop hook blocks finishing a task until the repo's fast checks pass. After 3 failures
  in a row it lets you go and marks the task `ESCALATED`. `READY` and `AWAITING-HUMAN` need the prover's
  `proof-final.md`, run at the current commit, with no failed check. A `--bug` task also needs the reproduction
  passing, and failing without the fix (`Bug: VERIFIED`).
- **Every requirement gets a verdict:** MET, PARTIAL, MISSING, or CONTRADICTS. MET needs the passing checks and the
  `file:line` that does the work, wired in, not a stub. Anything else goes back to the review loop. The proof also
  lists code no requirement asked for.
- **The spec and plan are linted first.** Before any reviewer starts, `quorum-validate` checks, with no model:
  - every requirement has a check, and every check a requirement;
  - every plan step names its requirements and has a `Why:`, `Commit:` and `Depends on:`;
  - no vague words;
  - for a ticket task, each ticket criterion is mapped or left out, once.

  The full rules: [`quorum-validate`](reference.md#quorum-validate).
- **Local data only.** Blind tests and `eval.md` checks use local, temporary, or synthetic data, never production.

### How reviews stay honest

- **Root cause before fixes.** Each new test fails before the code that passes it. A failing check gets the
  `debugging` skill: the cause, with evidence, before any fix. The builder disputes a wrong finding with evidence;
  the voter rechecks it, and an upheld dispute becomes a lesson.
- **Review rounds can't go quiet or drift.**
  - A reviewer that returns nothing, or no summary, is rerun once. If it fails again, the round stops.
  - `quorum-findings scope` drops findings on lines the diff doesn't change or that carry a lint-ignore comment,
    before the voter. It keeps `[PRE-EXISTING]` ones and says why for each drop.
  - At most 3 rounds, then `HALTED` with a post-mortem and two redesign options.

### When the hooks run

- **Quiet outside a task.** The secret guard and the report hook run in every session. The rest act only while a
  task is building, in review, or escalated, a blind test is running, or the session is in `/quorum:run` or a map.
- **The report hook only saves reports.** When any agent stops, and its prompt has a `Report file:` line, the hook
  writes the report to that one file under `.tasks/`. It never writes `rd.md`, `eval.md`, `state.md`, or a path
  with a part that starts or ends with a dot. It never blocks a stop.
- **In a worktree, the guards follow the task.** The Stop hook runs the task's worktree's `verify-completion.sh`. A
  blind test blinds only the sessions working on its own task. The task's folder moves into the worktree, because
  Claude Code lets a session in a worktree write only inside it.

## Known limits

- **Claude Code asks before writing `.claude/hooks/`**, so `init-pipeline` brings one approval prompt.
- **The check, map, and secret guards read commands; they don't sandbox them.** They catch the plain forms
  (`cat .env`, `sed -i` on a config, `--no-verify`). They miss a script written to hide what it does, and a test
  script in `package.json` or `pyproject.toml`. `Grep` over a folder can still show lines from a `.env` in it.
- **The run guard watches edits, not Bash.** It blocks Edit, Write and commits before the build. A Bash write
  (`sed -i`, a redirect) still gets through, because a run's spec and plan write many `.tasks/` files from Bash.
- **A crashed map session stays guarded.** A crashed session can't remove its map-session marker, so the guard
  still blocks edits if it's resumed. `/quorum:map` with no arguments lists leftover sessions and offers to end them.
- **The blind guard is a safeguard, not a sandbox.** The blind user can't read `.tasks/`, `CLAUDE.md`, `AGENTS.md`,
  `.claude/CLAUDE.md` or `REVIEW.md`, in any letter case, or source. Running a script that reads source gets
  through, because running code is how a user runs the app.
- **Agents add up.** A MEDIUM or HIGH review round runs 4–6 reviewers, a voter, and a builder, for up to 3 rounds,
  after research, spec review, and plan review. Maps add their own ([Research and maps](research-and-maps.md)).
  Counts per tier: [Risk tiers](how-it-works.md#risk-tiers). Choosing models: [Models](how-it-works.md#models) and [Configuration](reference.md#choosing-models).
- **Accessibility checks are partial.** Automated scans find only part of WCAG 2.2. The a11y auditor lists the rest
  under "Needs a human". A clean report isn't a conformance claim.
- **Keep `verify-completion.sh` fast.** The Stop hook runs it on each finish where its key changed since the last
  pass. Put slow suites in `eval.md`, and mark the slowest `Final proof only.` so only the final proof runs them.
  - **`Final proof only.` rows:** an `eval.md` row whose Passes when starts with `Final proof only.` is left out of
    the build proof and reported `SKIPPED`, with Evidence `final proof only`. The final proof runs it, and
    `quorum-validate proof` fails a `proof-final.md` that doesn't report it `PASS`. Use it for a full suite that
    takes minutes.
  - **The key:** `HEAD`, the staged and unstaged diffs, untracked files outside `.tasks/`, the verify script,
    `verify_timeout_s`, and the plugin version. A pass stores it in `.tasks/<task>/verify-pass`.
  - **Not in the key:** ignored files and tool versions. A change to either alone doesn't rerun the checks.
  - **No skip** with a dirty submodule, a nested repo, or an untracked name holding a newline or a leading quote.
  - After a pass, a later stop with the same key exits at once. Any failure deletes the `verify-pass` stamp.
  - The stamp is trusted like `state.md`: an agent that can write `.tasks/` can already change the task's status.
- **A worktree gets committed files only.** `CLAUDE.md`, `REVIEW.md` and `.claude/hooks/verify-completion.sh` must
  be committed, and so must `AGENTS.md` when `CLAUDE.md` imports it, or the file a symlinked `CLAUDE.md` points to.
  If they aren't, the build says so and builds in the main working tree.
- **Parallel tasks share ports and lessons.** Two tasks' blind tests at once can clash if both start the app on the
  same port. A lesson `/quorum:codify-lesson` writes goes into the main working tree's `REVIEW.md`. A worktree's
  reviewers see it once it's committed and the task's branch has it.
