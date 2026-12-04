# Guardrails and known limits

[← Back to the README](../README.md)

## Guardrails

- **Proof before done.** The Stop hook blocks finishing during a task until the repo's fast checks pass; after 3
  failures in a row it lets you go and marks the task `ESCALATED`. A stop with nothing changed since the checks
  last passed is skipped, without running them again. A task can't be marked `READY` or `AWAITING-HUMAN` without
  the prover's `proof-final.md`, run at the current commit, with no failed check.
- **Root cause before fixes.** The builder writes each new test first and shows it failing before the code that
  makes it pass. When a check fails, it follows the `debugging` skill: reproduce, read the whole error, check what
  changed, and name the cause with evidence before changing code. It also checks each review finding against the
  code, and disputes a wrong one with evidence; the voter rechecks disputes, and an upheld one becomes a lesson.
- **Bugs are proven fixed.** With `--bug`, the spec reproduces the bug before anything else, and the task isn't done
  until the final proof shows the reproduction passing and failing without the fix (`Bug: VERIFIED`).
- **Every requirement gets a verdict.** The final proof marks each requirement in `rd.md` as MET, PARTIAL,
  MISSING, or CONTRADICTS. MET needs evidence: the checks that pass, and the `file:line` that does the work, real
  and wired in rather than a stub. Anything but MET goes back to the review loop. The proof also lists code no
  requirement asked for. The dashboard's Requirements section shows each verdict, and the PR draft cites them.
- **The spec and plan are linted first.** `quorum-validate` checks, without a model, that every requirement has
  a check and every check a requirement, and that every plan step names the requirements it serves. It also
  flags vague words. The reviewers start only after that passes.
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
- **Agents stay in their roles.** A hook holds Quorum's agents to what their instructions say. None of them can
  `git push`, open or merge a pull request, or post to GitHub, and neither can the main conversation of a
  `/quorum:run` session; where a run or a `/quorum:review` has happened, posting a comment from the main
  conversation asks you first, in every permission mode. Every agent but the builder, the researcher and the blind
  user is read-only: no edits to the repository, no Bash writes into it (the prover and the accessibility auditor
  excepted, since the checks they run may write output), no git command that changes the tree. The
  prover's `reset` and `checkout` work only in its own worktree under `.tasks/.worktrees/`. No agent can write a
  task's `state.md`, proofs, `verify-pass`, or saved reports, or change state with `quorum-state`. Reviewers and
  auditors can't read the builder's report, the state log, the proofs, or earlier rounds' findings.
- **Secrets stay out.** In every session, a hook blocks reading `.env` and other credential files, overwriting or
  removing one that exists, and a
  commit whose new lines look like a key or token. It names the file, line, and kind, never the value. A fake value
  in a test passes with `quorum: allow-secret` on its line. The `secret_guard` option turns it off.
- **No silent reviewers.** A reviewer that returns nothing, or a reply without a summary, is rerun once. If it fails
  again, the round stops instead of converging without it.
- **Findings stay on the change.** Before the voter, `quorum-findings scope` drops findings on lines the diff
  doesn't change, or on a line with a lint-ignore comment. It keeps `[PRE-EXISTING]` ones, and says why for each
  drop.
- **Hard caps.** At most 3 review rounds, then `HALTED` with a post-mortem and two redesign options.
- **Quiet outside a task.** Apart from the secret guard, the agent guard (which acts only on Quorum's own agents,
  and on commands that publish) and the report hook, the hooks do nothing unless a task is
  building, in review, or escalated, a blind test is running, or the session is running `/quorum:run` or working on
  a map. The report hook runs when any agent stops, task or no task: if the agent's prompt has a `Report file:`
  line, it writes the agent's report to that one file under `.tasks/`, and does nothing else. It never writes
  `rd.md`, `eval.md`, `state.md`, or a path with a part that starts or ends with a dot, and it never blocks a stop.
- **Asks before writing** to `CLAUDE.md`, `AGENTS.md`, `REVIEW.md`, or your global `~/.claude/CLAUDE.md`, with a
  diff first.
- **Local data only.** Blind tests and `eval.md` checks use local, temporary, or synthetic data, never production.

## Permissions

A plugin can ship hooks but not permission rules, so Quorum's guards are hooks, and the rules below are yours to
add. A hook's block holds in every permission mode, including `bypassPermissions`; so does a `deny` rule.

**Rules worth adding** to `.claude/settings.json` (project) or `~/.claude/settings.json` (every project). They are
a second layer under the hooks: a rule is matched by Claude Code itself, and catches forms a hook's reading of the
command line can miss.

```json
{
  "permissions": {
    "deny": ["Read(./.env)", "Read(./.env.*)", "Edit(./.env)", "Edit(./.env.*)", "Read(./secrets/**)"],
    "ask": ["Bash(git push *)", "Bash(gh pr create *)", "Bash(gh pr merge *)", "Bash(gh api *)"],
    "allow": ["Bash(quorum-state *)", "Bash(quorum-findings *)", "Bash(quorum-files *)", "Bash(quorum-plan *)",
              "Bash(quorum-validate *)", "Bash(quorum-report *)", "Bash(quorum-branch range)",
              "Bash(quorum-active-task)", "Bash(quorum-config get *)", "Bash(git diff *)", "Bash(git log *)",
              "Bash(git status *)", "Bash(git show *)"]
  }
}
```

Rules are read deny first, then ask, then allow. A `Bash(git push *)` rule doesn't match a push written another
way (`git -C . push`); the agent guard reads the subcommand, so the two cover each other. The `allow` list is
Quorum's bookkeeping helpers and read-only git: without it, the default mode prompts for each of the dozens a task
runs. An allow rule matches one simple command, so a helper call joined to another with `&&`, or one with a
`$(...)` inside, still prompts.

**Which mode to run a task in.**

- **Default** (ask for each): works, with many prompts unless you add the allow rules.
- **Accept edits:** edits stop prompting; Bash still follows your rules.
- **Auto:** works. The gates that ask you a question still ask. The classifier may stop a command it judges risky
  (the prover's worktree cleanup, an accessibility scan that loads a script); after three blocks in a row Claude
  Code goes back to prompting, and the task goes on from there.
- **Bypass permissions:** everything Quorum's hooks and your `deny` rules don't block runs unasked, and `allow`
  and `ask` rules do nothing. The hooks still hold: no push from an agent or a run session, no writes from
  read-only agents, no weakened checks. This is the mode where the `deny` rules above matter most.
- **Don't ask** and headless runs (`-p`): the gates can't ask, so use `--yes`, which a HIGH task's gates still
  refuse.

**Runs unprompted:** `.claude/hooks/verify-completion.sh` runs from the Stop hook, outside the permission system,
each time Claude or the builder finishes during a task. It is your repo's own check script, and a task can't change
it once it builds; read it once after `/quorum:init-pipeline` writes it.

## Known limits

- **Claude Code asks before writing `.claude/hooks/`**, so `init-pipeline` brings one approval prompt.
- **The check, map, secret, and agent guards read commands, they don't sandbox them.** They catch the plain forms an agent
  uses (`cat .env`, `sed -i` on a config, `--no-verify`), not a script written to hide what it does. They also don't
  cover a test script inside `package.json` or `pyproject.toml`, which hold dependencies too. `Grep` over a whole
  folder can still show lines from a `.env` in it.
- **The run guard watches edits, not Bash.** It blocks the Edit and Write tools and commits before the build, but a
  Bash write (`sed -i`, a redirect) can still change the code: a run's spec and plan write many files under
  `.tasks/` from Bash, and reading those commands for their targets blocked real work.
- **The blind guard is a safeguard, not a sandbox.** The blind user can't read `.tasks/`, `CLAUDE.md`, `AGENTS.md`,
  `.claude/CLAUDE.md` or `REVIEW.md`, in any letter case. It blocks reading source, but running a script that reads
  source gets through, because running code is how a user runs the app.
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
  way `state.md` is: the agent guard keeps Quorum's agents from writing either, but the main session can.
