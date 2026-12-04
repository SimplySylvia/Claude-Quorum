# Quorum plugin: evaluation against five Claude Code practices

Reviewed at `e7f4515` (Release 0.13.1), 2026-12-04. Read-only review: nothing in the repo was changed except this file.

## Verdict

Quorum is well ahead of most plugins on the things that are hard to retrofit: every agent has an exact output format (about ten of the fifteen with a filled example), reviewers start from fixed prompts that carry only paths, done-gates are enforced by scripts (`quorum-state`, `quorum-validate`, the Stop hook) rather than by wording, and the instruction prose is mostly calm and gives reasons. It falls short in four places. First, a handful of gates can be passed without evidence: a proof with every row `SKIPPED`, a blind test that ends `NOT REACHED` with no `BLOCKER:` line, and a builder the Stop hook let through after three failures while the steps say its checks passed. Second, "read-only" and "never push" are wording, not guards: reviewers have unrestricted Bash, the builder has every tool the session has, and nothing blocks `git push`, a PR comment, or a write to `.env` or to the files that decide "done". Third, the review separation has soft leaks (the builder's saved report sits beside the spec the reviewer is told to read; the voter cannot run the commands the builder offers as dispute evidence). Fourth, the templates the plugin generates for users carry the all-caps style the plugin's own files avoid, and hardcode caps the plugin lets users change. None of this needs a redesign; most fixes are a hook rule or a sentence.

## Summary

| # | Practice | Rating | Reason |
|---|---|---|---|
| 1 | Over-steering | partial | The plugin's own files are calm; the generated `REVIEW.md` and `CLAUDE.md` section are not, one paragraph is repeated in nine files, and seven instructions contradict another file. |
| 2 | Permissions and irreversible actions | partial | Good hook guards for secrets-on-read, check files, and map sessions; no guard on push, PR posting, `.env` writes, or the prover's `reset --hard`; no permission guidance shipped or documented. |
| 3 | Definition of done | partial | Every agent has an output format and the final gate is scripted, but four gates accept a result with no evidence behind it. |
| 4 | Executor and reviewer separation | partial | Separate contexts and artifact-only prompts throughout; leaks through `.tasks/`, `## Deviations`, and a voter without Bash; the spec author judges its own review. |
| 5 | Model allocation | partial | Nothing is pinned to a named model (deliberate), but the voter is tied to the bulk reviewers' model and a blocking judgment runs on the "fastest" model. |

## What I checked in the docs

Fetched from code.claude.com/docs on 2026-12-04 (via the `llms.txt` index). Several pages were read in part; where that limits a claim it is listed under "Could not determine".

| Question | What the docs say | Page |
|---|---|---|
| Can a plugin ship permission rules or a `settings.json`? | Not documented. The manifest field table has no settings or permissions key. | `plugins/manifest-reference` |
| Can a plugin ship a guard another way? | Yes, a PreToolUse hook in `hooks/hooks.json`. "A call that a PreToolUse hook blocked stays blocked, whichever settings file the hook comes from." | `permissions`, `plugins/components` |
| Deny rules | "Rules are evaluated in order: deny, then ask, then allow." "Deny rules block in every mode, including `bypassPermissions`." `Bash(git push *)` is the documented example, with the caveat that "a push written another way, such as `git -C . push`, isn't matched." `Read(./.env)` and `Read(./.env.*)` are the documented examples and also cover recognized file commands such as `cat`, but "aren't a complete block". | `permissions`, `settings-reference` |
| Auto mode | "A separate classifier model reviews actions before they run and blocks the ones it judges risky." "If the classifier blocks an action 3 times in a row or 20 times total, auto mode pauses and Claude Code resumes prompting." A hook's `ask` "normally sends the tool call to the permission prompt". | `permission-modes`, `hooks` |
| Skill `allowed-tools` | "grants permission for the listed tools during the turn that invokes the skill ... It does not restrict which tools are available." | `skills` |
| Subagent frontmatter | Supports `tools`, `disallowedTools`, `model`, `effort`, `maxTurns`, `omitClaudeMd`, among others. "plugin subagents don't support the `hooks`, `mcpServers`, or `permissionMode` frontmatter fields." | `sub-agents` |
| Subagent model | `sonnet`, `opus`, `haiku`, `fable`, a full ID, or `inherit`. Resolution: the per-invocation `model` parameter, then the definition's `model`, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the main conversation's model. `effort` takes `low`, `medium`, `high`, `xhigh`, `max`. | `sub-agents` |
| Advisor | Enabled by `/advisor`, the `advisorModel` setting, or `--advisor`. "The advisor must be at least as capable as your main model." "Subagents inherit the configured advisor and apply the same pairing check against their own model." Not available on Bedrock, Google Cloud's Agent Platform, or Foundry. | `advisor`, `settings-reference` |
| Plugin `bin/` | "Files here are on the Bash tool's `PATH` while the plugin is enabled." | `plugins/components` |
| Thinking keywords | Only `ultrathink` is a keyword now; "think", "think hard" pass through as ordinary text. None appear in the plugin, so nothing to leave alone. | `model-config` |

## 1. Over-steering

Rating: **partial**. A search for `IMPORTANT|ALWAYS|NEVER|MANDATORY|CRITICAL|MUST|ONLY|STRICTLY` as emphasis across `skills/`, `agents/`, `hooks/`, and `bin/` finds hits only in the generated templates (and the root `REVIEW.md` rendered from them). The plugin's own instruction files use lowercase and usually give the reason. The findings below are the exceptions.

### Emphasis written for older models (generated files)

**1.1 `skills/init-pipeline/templates/CLAUDE.section.md:11` and `AGENTS.section.md:11`**

> All code reviews, subagent audits, and `/quorum:review-loop` passes MUST strictly follow the domain failure modes, severity tags, and learned rules defined in @REVIEW.md.

`AGENTS.section.md:11` is the same sentence ending "defined in REVIEW.md at the repo root: read it before reviewing." One of the two is written into every bootstrapped repo's `CLAUDE.md`, or into `AGENTS.md` when the user keeps the section there (`skills/init-pipeline/SKILL.md:103-117`), so it loads in every session, including ones that review nothing. It names one command although `/quorum:review`, `/quorum:plan`, and `/quorum:map` also review.

Proposed:

> Code reviews in this repo follow @REVIEW.md: it lists the failure modes this codebase is prone to, the severity tags the tooling parses, and rules learned from earlier reviews. Read it before reviewing.

**1.2 `skills/init-pipeline/templates/REVIEW.md:4`, `:11`, `:28`** (same text in root `REVIEW.md:4`, `:11`, `:45`)

> Every finding MUST cite an exact `file:line` reference and explain the concrete failure mechanism. Never guess based on variable or function names alone.

> ## 2. Severity Tags (Mandatory)

> In Round 2 and Round 3, inspect ONLY the lines changed since the previous round and their immediate callers. Do not re-scan untouched code to invent new findings.

Every reviewer and the voter read this file, so its tone sets theirs. `agents/code-reviewer.md:28` already says the same thing calmly ("Evidence or nothing."), which shows the caps are not needed.

Proposed:

> **Evidence:** each finding cites the `file:line` and says what input or state fails and how. A finding the voter can't check against a line gets dropped, so don't infer from names.

> ## 2. Severity tags

> **Later rounds review the new lines:** from round 2, look at the lines changed since the previous round and their immediate callers. Earlier rounds covered the rest, and findings there restart a loop that has a round cap.

**1.3 Template hardcodes values the plugin lets users change.** `templates/REVIEW.md:8`:

> Maximum of **2 `[NIT]` comments** per review pass.

and `:27`:

> **Max 3 Rounds:** If an `[IMPORTANT]` issue survives 2 fix attempts, halt line-patching and escalate for an architectural rethink.

`.claude-plugin/plugin.json:12-13` makes both configurable (`max_rounds` 1 to 10, `nit_cap` 0 to 10). `agents/code-reviewer.md:20` says "Read `REVIEW.md` first and follow it exactly" and `:30` says "At most `${user_config.nit_cap}` `[NIT]` findings". With `nit_cap` at 4 the reviewer has two instructions that disagree. Line 27 also addresses the orchestrator in a file written for reviewers, who cannot halt anything.

Proposed: drop both numbers from the template. "Keep nits few: the review command caps them (`nit_cap`) and keeps the most confident." Move the round-cap sentence out; `skills/review-loop/steps.md:174` already owns it.

**1.4 `templates/REVIEW.md:9`** says to flag drift in "`./CLAUDE.md`" only. Since 0.13.0 the Verification Commands may live in `AGENTS.md`. Proposed: "in `CLAUDE.md` or a file it imports with `@`".

### Repeated restatements

**1.5 The Reports paragraph, twelve lines, in nine files.** `skills/spec-and-eval/steps.md:16-27`, `plan/steps.md:19-30`, `build/steps.md:25-36`, `review-loop/steps.md:36-47`, `review/SKILL.md:24-35`, `blind-test/steps.md:25-36`, `pr-draft/steps.md:19-30`, `map/SKILL.md:38-49`, `research/steps.md:14-25`. It begins:

> **Reports.** Where a step says `Report file: <path>`, a hook saves that agent's report there, so you don't retype it.

and includes:

> check `test -s <path>` about once a second, for up to 10 seconds.

`tests/skills/steps.bats:144` keeps the nine copies identical, so the duplication is deliberate. The cost shows in `/quorum:run`, which reads up to seven `steps.md` files into one context (eight with `--deep-research`), six of them carrying this paragraph. The paragraph is also procedure (remove, append two exact lines, poll, fall back) that a script does more reliably than prose.

Proposed: a helper, for example `quorum-report prompt <path>` (removes the old file, prints the two lines to append) and `quorum-report wait <path>` (polls, exits non-zero if the file never appears). Each steps file then needs two sentences:

> Agents' reports are saved by a hook to the path each step names. Before starting one, append the output of `quorum-report prompt <path>` to its prompt; when it hands back, run `quorum-report wait <path>`, and save the reply yourself only if that fails.

**1.6 The Report file section in all fifteen agents** (for example `agents/builder.md:91-94`):

> Never write that file, whatever tools you have, and never mention it: reply with the report alone, with no note about the file or about saving it, no request to save it, and no code fence around the whole report.

Four prohibitions and no reason. The orchestrator is told to put a near-identical sentence in the prompt, so each agent reads it twice.

Proposed (once, in the agent file; drop the prompt copy):

> A hook saves your final reply, byte for byte, to the path on that line, and the next stage parses the file. So reply with the report and nothing else: a note about saving, or a code fence around it, ends up in the file.

**1.7 Two different workarounds for one git problem.** Eleven agents carry this (for example `agents/builder.md:15-18`):

> Find one that runs (`/opt/homebrew/bin/git --version`, then `/usr/local/bin/git`) and use that full path for every git command.

Twelve skill files say instead (nine in these words, for example `skills/build/steps.md:6-7`; `map/SKILL.md:25`, `research/SKILL.md:17`, and `retro/SKILL.md:20` in a shorter form):

> run it as `quorum-git`, on your PATH, with the same arguments.

The docs confirm plugin `bin/` is on the Bash tool's PATH, and `bin/quorum-git` does exactly the probing the agents are told to do by hand. Proposed for the agents: "If `git` fails with an `xcode-select` or `xcrun` error (a macOS sandbox hiding the real git), run `quorum-git` with the same arguments." One line instead of four, on every platform.

**1.8 Smaller repeats.** The "left-over blind marker" paragraph is in `build/steps.md:45-48`, `simplify-diff/steps.md:19-23`, `review-loop/steps.md:55-59`, and `blind-test/steps.md:76-80`; the Worktree paragraph in four steps files, with a reworded variant in `pr-draft/steps.md:14-17`; the tier table in `pipeline-laws/SKILL.md:65-69` and `spec-and-eval/steps.md:111-115`; the "Stage 8 summary" in `review-loop/steps.md:192-213` and `blind-test/steps.md:160-183`. A `quorum-active-task --clear-blind` style helper would remove the first; the rest are tolerable.

### Micromanagement where a goal would do

**1.9 `skills/run/SKILL.md:136-148`.** Thirteen lines on what the run-session marker does when the Stop hook escalates a task in each of several orders, ending "The marker goes when `/quorum:run` is run again and that run ends on anything but an escalation, when the session ends, or when the user runs `quorum-run leave` by hand." The model needs one instruction from it. Proposed:

> An escalated run is the exception: run `quorum-run escalated ${CLAUDE_SESSION_ID}` instead of `leave`, so the dashboard still shows the stopped run and the user can fix the checks by hand.

The rest belongs in `guides/guardrails.md`, where most of it already is (lines 30-35).

**1.10 `skills/init-pipeline/SKILL.md:60-97`.** Step 3 is a prose decision tree over symlinks, imports, and where a section lives. The "never write through a symlink" rule is stated at `:66` and `:139-140`, and again for a linked `AGENTS.md` at `:26-27` and `:87-88`. The file's own line 31 shows the better pattern: "It's the same rule `quorum-branch` uses for worktrees, so don't judge it by reading the file." Proposed: a `quorum-init-plan` helper that reads the repo and prints the placement decision and the questions still open, leaving the skill to ask them and write.

### Contradictions across files

**1.11 The fast path without `--fast`.** `skills/spec-and-eval/steps.md:43`:

> **Without `--fast` there is no fast path:**

and `:91-92`:

> **The fast path,** for a LOW task without `--fast`: offer it as an option ("or take the fast path: a short spec, no plan round, one reviewer"). Choosing it means the same as `--fast`.

and `:224` again limits it to "`--fast` in `<arguments>`, and a LOW tier". Proposed for line 43: "The fast path is taken only when the user asks for it, with `--fast` or by choosing it in step 3. `--yes` alone never selects it."

**1.12 Variables in git commands inside a worktree.** `skills/review-loop/steps.md:18-19`:

> In a worktree, run one simple command per Bash call, with no `&&`, pipes into `bash` or `python`, or variables in a git command

and the same file at `:79`:

> `RANGE=$(quorum-branch range)`. If `git diff --quiet $RANGE`

`agents/prover.md:22-26` likewise sets `W=...` and runs `git -C "$W" reset --hard -q HEAD`. Proposed: have the steps say "read the range with `quorum-branch range` and paste it into the next command", and give the prover a literal path (see 2.4, which is the more serious side of this).

**1.13 "The hook makes the checks pass" is not always true.** `skills/build/steps.md:94`:

> The builder's SubagentStop hook keeps it working until `.claude/hooks/verify-completion.sh` passes.

`:111` ("its SubagentStop hook has made the checks pass"), `skills/review-loop/steps.md:154`, and `agents/builder.md:26` say the same. `hooks/stop-verify.sh:24-25`:

> Loop guard: on the 3rd failure in a row, let the stop through, save the status in escalated_from, set ESCALATED, and warn the user.

See 3.3 for the consequence. Proposed wording: "The hook sends the builder back until the checks pass, or after three failures lets it stop and marks the task `ESCALATED`. When it hands back, check the status before going on."

**1.14 Which model the builder runs on.** `skills/pipeline-laws/models.md:12`:

> Every other agent (`researcher`, `planner`, `builder`, `prover`, `blind-user`) always runs on the session's model.

`skills/build/steps.md:102` starts the builder "with `<mechanical_model>` as its `model`" for mechanical steps. `guides/how-it-works.md:171-172` repeats the "always". Proposed: add "except a mechanical build step, which uses `mechanical_model` when set".

**1.15 "Stage 8" names two things.** `skills/review-loop/steps.md:192` and `blind-test/steps.md:160` call the pre-review summary "Stage 8 summary"; `guides/reference.md:17` says "Stage 8: the PR description". No skill, agent, or guide defines a stage 7, though `CHANGELOG.md:774` calls this same summary the "Stage 7 summary", so "Stage 8" looks like a misnumbering. Proposed: call it "Final summary".

**1.16 Security in the code review.** `skills/pipeline-laws/SKILL.md:69` promises HIGH tasks "plan and code review by 4–7 reviewers, including security". The review-loop table (`skills/review-loop/steps.md:84-91`) has no security reviewer; it runs later, in `blind-test`. Nit: say "plan review including security; a blocking security pass after the code review".

**1.17 The builder's dispute evidence versus the voter's tools.** Covered in 4.3.

### Stale paths

**1.18 This repo's own `.claude/hooks/verify-completion.sh:5`:**

> Keep it in sync with the "## Verification Commands" section of CLAUDE.md.

The repo has no `CLAUDE.md` or `AGENTS.md` (commit `56a7ddb` reverted it). Law 3 (`pipeline-laws/SKILL.md:14`) tells every agent to read `./CLAUDE.md`, and `bin/quorum-branch:89-104` refuses a worktree without it committed. So Quorum cannot build itself in a worktree, and its own "CLAUDE.md drift" check has nothing to check. Either restore a `CLAUDE.md` or regenerate the script.

**1.19 Dead commands: none found.** I compared every `quorum-*` subcommand the skills and agents name against the `case` labels in `bin/` (and `tests/skills/steps.bats:68` does this for `quorum-map`). All exist.

### An always-on instruction with a wide reach

**1.20 `hooks/session-laws.sh:13`**, injected into every session in every project while the plugin is enabled:

> 2. Branch hygiene: work on a feat/<slug> or fix/<slug> branch with small commits, so any change can be reverted in one step.

In a repo that never ran `/quorum:init-pipeline`, or in a session that is answering a question, this is an instruction to create branches nobody asked for. Laws 1, 3, and 4 are harmless generalities; this one prescribes an action. Proposed: inject the laws only where `REVIEW.md` exists, or soften law 2 to "During a Quorum task, work on its `feat/<slug>` or `fix/<slug>` branch".

## 2. Permissions and irreversible actions

Rating: **partial**. The plugin ships no `settings.json` and no skill uses `allowed-tools`; all its guards are PreToolUse hooks, which is the mechanism the docs confirm a plugin can ship. I found no plugin-shipped deny rules documented, so anything below marked "document" must be a snippet in the README for the user's `.claude/settings.json`.

Every guard hook exits 0 "on any failure to tell" (for example `hooks/secret-guard.sh:27`, `tool=$(... jq ...) || exit 0`). `jq` is a stated requirement (`README.md:51`), but if it is missing every guard is silently off. See 2.9.

### Inventory

| # | Action | Where | Guard today | Who can ship the guard |
|---|---|---|---|---|
| a | `git push`, `gh pr create`, `gh pr merge` | Never run by a step; `skills/run/SKILL.md:127` and `pr-draft/steps.md:12` forbid it in words. `agents/builder.md` never mentions push. | Wording only, except `hooks/map-guard.sh:87` (map sessions). | Plugin: add `push` to a hook for run sessions and `quorum:*` agents. Also document `Bash(git push *)` as an `ask` rule. |
| b | Posting a PR review (`gh api --method POST .../reviews`) | `skills/review/SKILL.md:165` | Wording: "Post nothing without a yes." (`:164`) | Plugin: a hook returning `ask` for `gh api --method POST` and `gh pr comment|review`. In auto mode a hook's `ask` reaches the prompt. |
| c | Filing follow-up tickets | `skills/blind-test/steps.md:181-182` ("file nothing without a yes") | Wording only; the tool is whatever MCP server the session has. | Document; a hook cannot enumerate MCP tools. |
| d | `git reset --hard`, `git checkout HEAD~1 -- <file>`, `git worktree remove --force`, `rm -rf "$W"` | `agents/prover.md:24-27` | Wording, plus a self-check (`:19-20`, "`git status --porcelain` at the start and at the end; they must match"). | Plugin: hook on `agent_type` `quorum:prover` (see 2.4). |
| e | `rm -rf "$path/.tasks"` then `git worktree remove` | `bin/quorum-branch:170-171` | Refuses with uncommitted changes (`:161-165`); the skill asks first (`spec-and-eval/steps.md:63-64`). `.tasks/` is git-excluded, so anything else under the worktree's `.tasks/` is deleted unchecked. | Plugin: list what is there before deleting. Low risk. |
| f | Deleting files and committing | `skills/simplify-diff/steps.md:28` ("unused imports, variables, functions, and files"), by the main session | Limited to lines the task added; checks rerun; reviewed in round 1. | Adequate. |
| g | Commits | Builder, simplify-diff | `hooks/secret-guard.sh:79-91` scans added lines; `hooks/protect-checks.sh:152-157` blocks `--no-verify`. | Shipped. |
| h | Reading `.env` and other credential files | Any session | `hooks/secret-guard.sh:47-78`: Read, Grep with a path, and reading commands in Bash. | Shipped. Also document `Read(./.env)` and `Read(./.env.*)` deny rules as a second layer; they cover what the hook's command parser misses. |
| i | **Writing or deleting `.env`** | Any agent with Write or Bash | **None.** The hook matcher is `Read|Grep|Bash|WebSearch|WebFetch` (`hooks/hooks.json:67`) and the Bash branch only looks at reading programs (`secret-guard.sh:57`). `Write` to `.env`, `rm .env`, and `> .env` pass. | Plugin: add `Edit|Write` to the matcher and reuse `write_targets` from `hooks/shell-words.sh:139`. Document `Edit(./.env)` deny. |
| j | Secrets leaving the machine | `agents/researcher.md` (WebSearch, WebFetch); `agents/a11y-auditor.md:62` (CDN fetch) | `secret-guard.sh:41-45` scans queries and URLs for key patterns; "nothing private" is wording. | Shipped for key patterns; internal names are wording only. |
| k | Arbitrary commands in `eval.md` | Written by the spec author, run by it (`spec-and-eval/steps.md:194`) and by the prover "exactly as written" (`prover.md:39`) | Spec reviewers and the user read them; `eval.md` is locked once the build starts. | Not hookable in general. Adequate with the user gate; weak under `--yes`. |
| l | `verify-completion.sh` run by the Stop hook | `hooks/stop-verify.sh:160` | Runs outside the permission system (a hook, not a tool call). The file is locked during a task (`protect-checks.sh:65`). | Document that this script runs unprompted on every stop. |
| m | Replacing a symlinked `CLAUDE.md` (`mv -f`) | `skills/init-pipeline/SKILL.md:141-142` | Diff and a yes; `--yes` writes nothing for a symlink (`:76-77`). | Adequate. |
| n | Appending to `~/.claude/CLAUDE.md` | `skills/codify-lesson/SKILL.md:95` | "only after a separate yes" | Adequate (wording, but a second explicit gate). |
| o | Writes to the files that decide "done": `state.md`, `proof-final.md`, `verify-pass` | Any agent with Bash or Write | Only the `unlocked` list is hook-guarded (`protect-checks.sh:144-151`). `guides/guardrails.md:86-87` concedes it: "an agent that can write `.tasks/` can already change the task's status." | Plugin: see 2.3. |
| p | `gh pr checkout` | `skills/review/SKILL.md:53` | Asks first; needs a clean tree. | Adequate. |

### Findings

**2.1 Nothing blocks a push outside a map session.** `skills/run/SKILL.md:127`:

> - **Never** push, open or merge a PR, or change the default branch.

`hooks/run-guard.sh:100` blocks "commit|merge|rebase|cherry-pick|revert|am|apply" before the build and nothing after it. The builder has no `tools:` line (`agents/builder.md:1-5`), so it has every tool the session has, and its instructions never mention pushing. Under `bypassPermissions`, or in auto mode if the classifier allows a plain push, the only thing between a builder and the remote is that nobody told it to.

Fix (plugin can ship): one hook that blocks `git push` and `gh pr create|merge` when `agent_type` starts with `quorum:` or the session has a run marker, using the existing `git_subcommand` helper. Add to `agents/builder.md`: "Commit, and stop there: the user pushes and opens the PR."

**2.2 "Read-only" agents have unrestricted Bash.** `agents/code-reviewer.md:14-15`:

> **Read-only.** Use Bash only for read-only commands: `git diff`, `git log`, `git show`, `ls`, `cat`, `rg`, and the like. Never edit, stage, commit, install, or run the app.

Same in the spec reviewer, security reviewer, pattern and docs auditors, friction triager, planner, and PR writer (`tools: Read, Grep, Glob, Bash`). The prover and a11y auditor use `disallowedTools`, a deny-list, so they also inherit every MCP tool. The repo's own `REVIEW.md:27` lists "An agent's tool list allowing more than its role" as a failure mode.

Fix (plugin can ship): `map-guard.sh` already blocks repo writes and mutating git for one kind of session using `write_targets` and `git_subcommand`. Apply the same check when `agent_type` is one of the read-only agents. Switch the prover and a11y auditor to an allow-list where possible.

**2.3 The done-gates are forgeable by the agents they gate.** Row (o). A builder that cannot make a check pass can write `.tasks/<slug>/proof-final.md` or run `quorum-state set status CONVERGED`. It is told not to (`agents/builder.md:19-20`), and nothing stops it.

Fix (plugin can ship): in `protect-checks.sh`, when `agent_type` is `quorum:*`, block Edit, Write, and Bash writes to `state.md`, `proof-*.md`, `verify-pass`, and `review/**`, and block `quorum-state set|push|clear|incr|init`. `save-report.sh` writes reports without a tool call, so the legitimate path is unaffected.

**2.4 The prover's cleanup can hit the main tree.** `agents/prover.md:22-27`:

> with `W=.tasks/.worktrees/prove-<slug>` ... `git worktree add --no-checkout --detach "$W" HEAD`, then `git -C "$W" reset --hard -q HEAD`.

Shell variables do not persist between Bash tool calls. If the model sets `W` in one call and uses it in the next, `"$W"` is empty, and `git -C "" reset --hard` runs in the current directory. The review loop requires a clean tree, so usually nothing is lost, but the build-stage proof has no such precondition, and `rm -rf "$W"` is the stated fallback. In auto mode the classifier may also block `reset --hard` or `rm -rf`, and three blocks in a row pause auto mode mid-proof.

Fix: write the literal path in each command ("`.tasks/.worktrees/prove-<slug>`, written out in every command: variables don't survive between Bash calls"). Better, a `quorum-prove-worktree add|remove <slug>` helper that validates the path, plus a hook that blocks `reset`, `checkout --`, `stash`, and `clean` for `quorum:prover` unless the command names `.tasks/.worktrees/`.

**2.5 `.env` can be overwritten or deleted.** Row (i). The guard protects secrets from being read, not from being destroyed. A `.env` is usually gitignored, so a lost one is unrecoverable.

**2.6 PR comments rest on one sentence.** Row (b). Posting notifies people and cannot be unsent. A hook returning `ask` costs one prompt and survives `--yes`, auto mode, and a model that misreads the step.

**2.7 Nothing tells the user how to run this under a permission mode.** A `/quorum:run` makes dozens of Bash calls (`quorum-state`, `quorum-findings`, `awk`, `rm -f`, `test -s`, `cp`), several with `&&`, `$(...)`, and redirects (`review/SKILL.md:77-79`, `review-loop/steps.md:115`). In default mode each prompts; the docs say an allow rule for `quorum-state *` does not cover `quorum-state ... && other`. No skill declares `allowed-tools`, and the README says nothing about modes. The practical result is that users run it under `bypassPermissions`, which is the mode where 2.1 to 2.5 matter most.

Fix: (1) give each stage skill `allowed-tools` for the `quorum-*` helpers and read-only git (the docs say this grants without prompting for that turn; whether the grant reaches steps read from `steps.md` in a `/quorum:run` session I could not determine); (2) rewrite compound helper calls as single commands so allow rules match; (3) add a "Permissions" section to `guides/guardrails.md` with a recommended allow list, the deny and ask rules from the table, and a note that deny rules hold in every mode including `bypassPermissions`.

**2.8 Auto mode.** Nothing in the plugin assumes bypassed permissions outright, and the AskUserQuestion gates still work in auto mode ("still asks when your prompt or a skill explicitly relies on it"). The exposures are 2.4 (classifier blocks on the prover's cleanup), the a11y auditor's CDN injection (`a11y-auditor.md:62`), and that every "Post nothing without a yes" gate is a chat question the classifier knows nothing about. `init-pipeline/SKILL.md:134-135` relies on Claude Code prompting for writes under `.claude/`; I could not confirm how that behaves per mode.

**2.9 Guards fail open and silent.** Proposed: `session-laws.sh` already runs at SessionStart; have it check `command -v jq` and say so in its context when the guards are off. Today it prints nothing at all without `jq` (`session-laws.sh:22`).

## 3. Definition of done

Rating: **partial**. The baseline is strong: all fifteen agents have an exact output format, about ten with a filled example (`blind-user`, `friction-triager`, `researcher`, and `planner` have placeholders only, and `pr-writer` mostly); `quorum-validate spec|plan|proof` and `quorum-findings check` verify shape without a model; and `quorum-state` refuses `READY` without a proof at HEAD (`bin/quorum-state:158-177`). The gaps are places where the shape is checked and the substance is not.

### Per stage and agent

| Stage or agent | Told what done looks like? | Verified by |
|---|---|---|
| `init-pipeline` | Steps; dry-run of the script (`SKILL.md:150-158`) | The dry-run output |
| `spec-and-eval` (main session writes) | Templates `rd.md`, `eval.md`; lint | `quorum-validate spec`; two reviewers. Gaps 3.5, 3.6 |
| `researcher` | Three report formats (`researcher.md:39-57`, `:67-83`, `:106-122`) | `quorum-research-check`; `source-verifier` in deep mode |
| `source-verifier` | Table with example (`:36-43`) | Quotes required |
| `spec-reviewer` | Example findings (`:74-85`) | Gap 3.4 |
| `planner` | Template (`skills/plan/templates/plan.md`) | `quorum-validate plan`; reviewers; voter; user approval |
| `builder` | Six-part final reply (`builder.md:72-85`) | SubagentStop hook; prover. Gap 3.3 |
| `prover` | Table and verdict examples (`prover.md:46-79`) | `quorum-validate proof`. Gap 3.1 |
| `simplify-diff` (main session) | Checks pass; diff stat before and after | Stop hook. No list of what was removed |
| `code-reviewer`, `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `security-reviewer` | Example findings in each | `quorum-findings check`; "Every reviewer must reply". Gap 3.4 |
| `verifier-voter` | Example with `## Dropped` (`:48-63`) | `quorum-findings check survivors.md` |
| `blind-user` | `Result: REACHED | NOT REACHED`, steps (`:26-38`) | Gap 3.2 |
| `friction-triager` | Format (`:37-55`) | Evidence required per verdict |
| `pr-writer` | Format (`:42-51`) | `test -s` on both files |
| `review` (standalone) | Same as the loop | `--fix` is not re-reviewed (`review/SKILL.md:186`: "Offer to review the fix ... Don't start it yourself") |
| `map`, `research`, `retro`, `codify-lesson`, `debugging`, `grilling`, `run` | Each has an ending or report section | `quorum-map check`, user confirmation |

### Findings

**3.1 A proof with every check skipped passes the gate.** `bin/quorum-state:164`:

> `case "$result" in *FAIL*) die ...`

Only `FAIL` stops it. `skills/pr-draft/steps.md:34-35` confirms the rule: "`Result: ALL PASS`, or only skipped checks (`Result: <n> SKIPPED`)". `bin/quorum-validate:161-175` requires `PASS` only for rows marked `Final proof only.`. The prover reports `SKIPPED` for any row with no runnable command, or when git is unavailable (`prover.md:34`, `:39`). So a task whose every ordinary row was skipped reaches `READY`, provided the Requirements table says MET with any non-empty evidence (`quorum-validate:156` checks only that the cell is not empty).

Draft criterion (enforce in `quorum-validate proof`): "A requirement is MET only if at least one `eval.md` row that names it is `PASS` in this proof. A row may be `SKIPPED` only with a reason, and a requirement whose every row is skipped is `MISSING`."

**3.2 A blind test that did not reach the goal can count as clean.** `skills/blind-test/steps.md:144-147`:

> Collect the blocking problems: every `[IMPORTANT]` from the security pass and the accessibility pass, every `BLOCKER:` line from the blind test, and every `CAUSED` item from the triage. ... **None:** go to the summary

`Result: NOT REACHED` is not in the list. The early run (`:90-93`) sets `early_blind clean` when "nothing was pushed and the blind user returned a report (... has a `Result:` line)", whatever the result says, and a clean early run lets the later blind user be skipped (`:53-57`). The later run also has no rule for a blind user that crashed and left no report; the early run does.

Draft criterion: "The run is clean only when the report exists and says `Result: REACHED`. `NOT REACHED` with no `BLOCKER:` line is itself a blocker: push `[IMPORTANT] blind test: goal not reached — Pattern Category: User-facing failure — <the last step>`. A missing or empty report is a failed run: stop and say so."

**3.3 A builder whose checks never passed is treated as done.** See 1.13. After three failures `stop-verify.sh:193-200` lets the builder stop and sets `ESCALATED`. `skills/build/steps.md:111` then says to run `quorum-state push built_steps K`, and `review-loop/steps.md:154-157` goes on to the next round. `review/SKILL.md:183` checks the status ("If the status is now `ESCALATED`"). The sliced build has a rule for the case (`build/steps.md:115-116`, "If a step can't be finished (the checks keep failing and the task escalates), stop and say which step") but does not say to read the status to find out, and it sits after the `:111` instruction to record the step. The unsliced build (`:94-95`) and the review loop's fix step have nothing. `/quorum:run` catches it one loop later through its status table; the stage commands run alone may not.

Draft criterion (in `build/steps.md` step 3 and `review-loop/steps.md` section 4): "When the builder hands back, read `quorum-state get status`. If it is `ESCALATED`, the checks did not pass: record nothing as built, show the last failure, and stop."

**3.4 A clean review needs no evidence of having looked.** `agents/security-reviewer.md:65`:

> With nothing exploitable, reply exactly: `Summary: 0 issues found. Ready to land.`

Same in `code-reviewer.md:116` and `pattern-auditor.md:96`; `spec-reviewer.md:93` has "Ready to build." One line passes `quorum-findings check`. On the fast path a single reviewer's one line makes the task `CONVERGED`. The highest-stakes check (the blocking security pass on a HIGH task) has the lowest bar for a pass.

Draft criterion (the a11y auditor's `## Needs a human` section shows that a trailing section is already tolerated; confirm `quorum-findings check` accepts it):

```
Summary: 0 issues found. Ready to land.

## Covered
- app/export.py:20-58 — input: `customer` from the request; reaches csv.writer at :41, which quotes it. No path to a shell or SQL.
- app/routes.py:112 — new route sits behind `require_login` (:108).
```

"With no findings, add `## Covered`: one line per changed file or input you traced, saying what you checked and why it holds. A clean summary with nothing under it is treated as a reviewer that didn't reply."

**3.5 The spec author closes its own review findings.** `skills/spec-and-eval/steps.md:216-220`:

> Fix every `[IMPORTANT]` in `rd.md` or `eval.md`, or ask the user about any you think is wrong. ... Run the reviewers once more only if you changed a requirement's meaning.

No record ties a finding to its fix, and the author decides whether its fix needs another look. The user sees it at sub-step 5, but `--yes` removes that for LOW and MEDIUM.

Draft criterion: "For each `[IMPORTANT]`, log one line: the finding's location, and either the `rd.md` or `eval.md` line that now answers it or 'asked the user'. Run `quorum-validate spec` again. If any `[IMPORTANT]` came from the Feasibility Critic, start it once more on the changed spec: a fix to a false claim about the code is itself a claim about the code."

**3.6 "Try each check once" leaves nothing behind.** `skills/spec-and-eval/steps.md:194-196` has the author run every row and fix those that do not run. Nothing is saved, and the Feasibility Critic is told never to "run the app or its tests" (`spec-reviewer.md:19-20`), so it judges runnability by reading.

Draft criterion: "Save the dry run to `.tasks/<slug>/spec-review/dry-run.md`: one line per row with the command, its exit code, and the first line of output. A row whose line shows `command not found`, a usage error, or a sandbox refusal is not done."

**3.7 A failed build proof has no route.** `skills/build/steps.md:128-129`:

> If any row fails, say which, and offer to start the builder again with the failures.

In `/quorum:run` the status is still `BUILDING` with every step built, so the loop moves on to `simplify-diff` and the review. The failures surface again only at the final proof, after every review round. Draft: "Push each failed row to `pending_findings` in the final proof's line format, so the review loop fixes it before round 1."

**3.8 Evidence in the proof is the prover's own text.** `prover.md:64-65` asks for "a short quote from the real output, never a summary". Nothing saves the output. Low priority given the prover is a separate agent; a `.tasks/<slug>/proof/<row>.log` per row would make the quote checkable and give the PR writer something to cite.

## 4. Executor and reviewer separation

Rating: **partial**, and the strongest of the five in design.

### How review happens

1. **Spec.** The main session writes `rd.md` and `eval.md`. Two `quorum:spec-reviewer` subagents start in parallel with a fixed prompt naming only paths (`spec-and-eval/steps.md:207-212`, "Each gets only this"). The main session applies the findings itself. No voter.
2. **Plan.** `quorum:planner` writes; up to seven reviewers start in parallel (`plan/steps.md:73-91`, "they must not see each other or you"); reports are concatenated by `awk`, "not from the replies" (`:94-95`); one `quorum:verifier-voter` votes; the planner revises.
3. **Code.** `quorum:builder` writes; reviewers get the range and paths, "never your own notes or the builder's report" (`review-loop/steps.md:93-94`); `quorum-findings scope` drops out-of-range findings mechanically; the voter votes; the builder sees "only the voter's survivors" (`:137-138`).
4. **Proof.** `quorum:prover` gets the slug and the base commit.
5. **Blind test.** `quorum:blind-user` gets the goal and a start point, with a hook blocking source reads.

Each of these is a subagent, so a separate context, and the prompts carry the artifact and the criteria. Agent definitions reinforce it (`code-reviewer.md:8-9`: "You have no access to the conversation that produced it, and you shouldn't want it"). Deep research goes further: the `repo` lens is not told what is being built and the `counter` lens is not given supporting findings (`research/steps.md:34-39`).

### Are quorum members independent?

Of each other, yes in context: one message, parallel, no shared input beyond the repo. Three qualifications:

- They share a model (`reviewer_model`) and the same `REVIEW.md`. Diversity comes from personas only.
- **There is no quorum in the voting sense.** A finding survives if one reviewer raised it and the single voter kept it; it dies if the single voter drops it. No finding needs two members to agree. The manifest's "separate agents that have to agree" (`.claude-plugin/plugin.json:4`) describes a propose-and-verify pipeline, not a vote. A wrong DROP in round 1 is not revisited, because later rounds are diff-only; only upheld disputes get the "next round's reviewers still check the whole fix" safety net (`review-loop/steps.md:170`).
- The voter sees every reviewer's findings and `Confidence:` together. That is needed to merge duplicates, and the voter is told to "open the code every time" (`verifier-voter.md:24-25`).

Suggested for HIGH tasks: a second voter in parallel, with a finding dropped only when both drop it. That is the one place a real quorum would cost little and matter most.

### Bias leaks

**4.1 The builder's report is one directory away from the spec.** `skills/review-loop/steps.md:152`:

> Report file: `.tasks/<slug>/review/builder.md`; each start of the builder saves over the last one's.

Round N+1's reviewers are told to read `.tasks/<slug>/rd.md`, `eval.md`, and `plan.md` and have `Read`, `Grep`, `Glob`, and Bash with no path limits. The same folder holds `review/builder.md` (the builder's changes, proof, and disputes), `state.md` (the round log), `proof-build.md`, and earlier rounds' `votes.md`. The rule at `:137` ("Reviewers never see the builder's report") is kept only by not mentioning the file. Nothing in `agents/code-reviewer.md` says to stay out.

Fix (plugin can ship): the plugin already blocks one agent type from one set of paths (`block-source-read.sh` for `quorum:blind-user`). Add the reverse for the reviewer and auditor agent types: block Read, Grep, and Bash readers under `.tasks/<slug>/` except `rd.md`, `eval.md`, `plan.md`, `research.md`, `decisions.md`, `mockup.html`, `history.md`, and the candidates file the voter is given. One sentence in each reviewer definition gives the reason: "Other files under `.tasks/` hold the builder's and earlier reviewers' accounts; a hook blocks them so your review rests on the code."

**4.2 `## Deviations` is the executor's reasoning, addressed to the reviewer.** `agents/code-reviewer.md:48`:

> Don't flag a deviation the builder explained unless the explanation is wrong.

`agents/builder.md:51-52` tells the builder to add "one line ... saying what you did differently and why; an unexplained difference is a review finding." This is self-assessment reaching the reviewer by design, with the default set to accept. It has a purpose (stopping plan-drift noise), but the builder can pre-empt a finding by explaining it.

Fix: keep the section, change the default. "A deviation the builder explained is still a difference from the approved plan. Judge the code as built against the requirement the planned step served, and flag it if the requirement is served worse. Don't weigh the builder's reason; the voter will." Likewise the planner's `## Changes in round <n>` list (`planner.md:65-66`) tells round-2 plan reviewers which finding each change "answers"; save it beside the plan (`plan-review/round-<N>/changes.md`) for the orchestrator's log, not inside the artifact under review.

**4.3 The voter cannot check the evidence it is asked to weigh.** `agents/builder.md:44-46`:

> **dispute** it in your report, with evidence a voter can check: the `file:line` that handles it, or a command and its output that shows the claimed failure doesn't happen.

`agents/verifier-voter.md:4`: `tools: Read, Grep, Glob`. No Bash. For a command-and-output dispute the voter has only the builder's word for the output. The same limit affects two of its own rules: retagging "a bug that predates the change" as `[PRE-EXISTING]` (`:39`) and dropping what is "not a bug the change introduces" (`:34`) both need `git diff` or `git blame`.

Fix: give the voter Bash under the read-only guard from 2.2 and say "run a disputed command yourself; evidence you can't reproduce doesn't count", or keep it tool-light and have the orchestrator start `quorum:prover` on each disputed command and hand the voter the prover's output.

**4.4 The spec stage has no separation at the decision point.** See 3.5. The reviewers are independent; the party that decides which findings are right, applies them, and decides whether to re-review is the author. Every later stage has a voter between reviewer and author. Routing spec findings through `quorum:verifier-voter` (one more agent, the pattern already exists three times) would close it.

**4.5 `/quorum:review --fix` output is unreviewed.** `skills/review/SKILL.md:186`. The builder's fix is checked by `verify-completion.sh` and nothing else unless the user runs the command again. Reasonable as a default; the final report should say it plainly ("these fixes passed the checks and have not been reviewed").

**4.6 The blind user may be handed the review rules at start-up.** The docs list an `omitClaudeMd` frontmatter field for subagents, which implies subagents load `CLAUDE.md` by default. The generated section imports `@REVIEW.md` (1.1). `hooks/block-source-read.sh:18-20` blocks the blind user from reading `CLAUDE.md` and `REVIEW.md` because "they hold review findings with file:line and notes about the code", but a hook on Read does nothing about memory files loaded into context. If the inference holds, `omitClaudeMd: true` in `agents/blind-user.md` fixes it. Not confirmed; see the last section. Separately, `blind-user.md:4` is a deny-list, so any MCP server that reads files (a GitHub or filesystem connector) gives the blind user the source through a tool the hook matcher (`hooks.json:27`) never sees.

### Does the generated `REVIEW.md` give concrete criteria?

Mostly. Section 3 is the valuable part: the stack profiles (`templates/stacks/*.md`) name specific failure mechanisms ("Unhandled promise rejections and missing `await`", "SQL built with `fmt.Sprintf`"), and this repo's own section 3 shows how specific it gets once tailored. Sections 1 and 2 define a checkable finding format. Section 6 accumulates repo-specific rules. Weaknesses: `generic.md` is four lines of generalities, and that is what an undetected stack gets; the file lists only failure modes, with no line on what an acceptable change looks like; section 5 holds orchestration rules a reviewer cannot act on (1.3); and the tone problems in 1.2. Suggested addition to the template: a short "What good looks like here" list that `init-pipeline` fills from the detected stack (for example "new behavior has a test that fails without it; errors reach the caller or the log, never neither").

## 5. Model allocation

Rating: **partial**.

### What runs where

All fifteen agents hardcode `model: inherit` in frontmatter. No skill sets `model` or `effort`; no agent sets `effort`. The orchestrator overrides per group through the Agent tool's `model` parameter, which the docs confirm takes precedence over the definition.

| Stage or agent | Model | Set by |
|---|---|---|
| Orchestrator (every skill; also writes the spec, runs `simplify-diff`, writes post-mortems, leads deep research) | Session | Not configurable |
| `researcher`, `planner`, `builder`, `prover`, `blind-user` | Session | Fixed in `pipeline-laws/models.md:12` |
| `builder` on a step marked `· mechanical` | `mechanical_model`, else session | `plugin.json:20`; `build/steps.md:102` |
| `spec-reviewer`, `code-reviewer`, `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `security-reviewer`, `verifier-voter`, `source-verifier` | `reviewer_model` | Asked once per repo; recommended answer is the session model (`models.md:38-39`) |
| `friction-triager`, `pr-writer` | `helper_model` | Asked once; recommended answer is "the fastest option" (`models.md:40`) |

With `--yes` and nothing configured, both groups fall back to `inherit` (`models.md:29-30`), so everything runs on the session model. "Models change often, so Quorum never names one" (`models.md:3`) is a sound choice and I would keep it. The issues are in the grouping.

### Findings

**5.1 The voter is tied to the bulk reviewers.** `skills/pipeline-laws/models.md:9` puts `verifier-voter` and `security-reviewer` in the same group as the six parallel reviewers. A MEDIUM round runs four to six reviewers, so that group is where a cost-conscious user will pick a cheaper model, and the choice silently downgrades the one agent whose single DROP removes a finding for good, and the security pass. The asymmetry runs the right way for splitting: reviewers can afford false alarms because the voter filters them; the voter cannot afford misses.

Fix: a third choice, `judge_model`, for `verifier-voter` and `security-reviewer`, default `inherit`, with the question worded "Reviewers propose; the voter and the security pass decide. A cheaper reviewer model costs false alarms the voter removes. A cheaper judge costs missed bugs."

**5.2 A blocking judgment on the fastest model.** `agents/friction-triager.md:30`:

> **CAUSED:** the change introduced it or made it worse. This blocks, like a blind-test blocker.

Telling CAUSED from RELATED means reading a diff against `git blame` and reasoning about causation. `models.md:40` describes helper work as "summarizing and sorting what other agents found" and recommends the fastest model. The agent's own tie-break ("pick CAUSED", `:26-27`) limits the damage to wasted rounds rather than shipped regressions, but each false CAUSED on a later run counts toward a halt (`blind-test/steps.md:152`). Fix: move `friction-triager` to the reviewer group. `pr-writer` is rightly a helper, though its "Merge danger" line (`pr-writer.md:31-35`) is a judgment worth a second look by the user.

**5.3 Routine work on the session model with no way to lower it.** If the session runs a top-tier model:

- `prover` runs commands and copies output into a table. The per-requirement verdict in the final proof is real judgment; the build proof (`build/steps.md:124-126`) is not.
- `source-verifier` fetches a URL and compares a quote. It is in the reviewer group, so it gets the session model by recommendation.
- `researcher` in deep mode fans out to six agents with 25 tool calls each (`research/steps.md:47-51`). The `repo` and `docs` lenses are retrieval.
- `docs-auditor` and `pattern-auditor` are search-heavy.
- `blind-user` plays a first-time user; a mid-tier model is arguably the more faithful one.

Fix: widen the helper group to cover the build-stage prover, `source-verifier`, and the `repo` and `docs` research lenses, or add `effort: low` to those definitions (the docs list `effort` as supported in subagent frontmatter and do not list it among the fields ignored for plugin agents). Setting `effort: high` on the voter, the security reviewer, and the planner is the cheap way to spend more where it counts without naming a model.

**5.4 Hard work on a weak session model.** Nothing sets a floor. A user whose session runs the smallest model gets it for the planner, the builder, the final proof's verdicts, and by default every reviewer. `plugin.json:20` warns about this for one setting only ("Use a mid-tier model at the least; the cheapest take far more turns"). Fix: when the models are resolved, say one line if the session model is the lowest-capability option the Agent tool offers.

**5.5 The orchestrator carries the most context and is not allocatable.** A `/quorum:run` orchestrator loads `run/SKILL.md` plus up to seven `steps.md` files (eight with `--deep-research`) and does mostly bookkeeping. It also does real judgment that no agent backs: writing the spec, classifying the tier, reading "Why patches didn't converge" in the post-mortem (`review-loop/steps.md:179-180`). The docs list `context: fork` with `agent` and `model` among skill frontmatter fields, which could move a stage's bookkeeping to a cheaper model; that would be a larger change, because the stage steps ask the user questions. I am noting it, not recommending it yet. Finding 1.5 reduces the cost with no design change.

### Would an advisor help?

Yes, with one condition. The pattern the advisor serves, a cheaper executor consulting a stronger model at decision points, matches where Quorum has cheaper executors making calls: a mechanical-model builder that meets something the plan did not foresee, a helper-model triager deciding CAUSED, and the whole pipeline when the session runs a mid-tier model for cost.

- **It only helps below the top tier.** "The advisor must be at least as capable as your main model", and subagents "apply the same pairing check against their own model". A session already on the most capable model gains nothing for itself; only its down-shifted subagents can consult upward.
- **Subagents inherit it**, so one setting covers the builder, the planner, the reviewers, and the voter. That makes a mid-tier `reviewer_model` much safer and softens 5.1, 5.2, and 5.4 without new plugin options.
- **It narrows independence a little.** Every member of the quorum, and the builder they review, would consult the same advisor. I could not determine what context the advisor receives from each caller. The effect is probably small next to the gain, but it is the same model's judgment on both sides of the review, and it should be stated beside the recommendation.
- **The plugin cannot turn it on.** It is a user setting (`/advisor`, `advisorModel`, `--advisor`), and plugin-shipped settings are not documented. It is unavailable on Bedrock, Google Cloud's Agent Platform, and Foundry, and it bills at the advisor's rates.

Recommendation: document it in `guides/how-it-works.md#models` as a supported cost profile ("a mid-tier session with a top-tier advisor: subagents inherit the advisor"), add a line to `models.md`'s Ask section so the model question mentions it when an advisor is configured, and add an instruction to the agents that make blocking calls on a possibly weaker model (`friction-triager`, a mechanical `builder`): "If an advisor is available, consult it before a verdict that blocks."

## Changes, ordered by impact against effort

| # | Change | Finding | Impact | Effort |
|---|---|---|---|---|
| 1 | `quorum-validate proof`: a requirement is MET only with at least one `PASS` row | 3.1 | Closes a path to `READY` with nothing run | Small (one script) |
| 2 | Blind test: clean requires `Result: REACHED`; handle a missing report in the later run | 3.2 | Closes a path to `AWAITING-HUMAN` with the goal unreached | Small (steps wording, one test) |
| 3 | Check for `ESCALATED` after every builder hand-back; fix the four "hook makes them pass" sentences | 3.3, 1.13 | Stops a failed build or fix from being carried forward as done | Small |
| 4 | Hook: block `git push` and `gh pr create|merge` for `quorum:*` agents and run sessions; `ask` on PR posting | 2.1, 2.6 | Turns the pipeline's main promise into a guard | Small (helpers exist) |
| 5 | Secret guard: cover Edit, Write, and Bash writes to credential files | 2.5 | Unrecoverable-loss case | Small |
| 6 | Prover: literal worktree path; hook-limit its mutating git to `.tasks/.worktrees/` | 2.4, 1.12 | Removes a `reset --hard` hazard | Small |
| 7 | Rewrite the two generated templates (tone, drop hardcoded 2 and 3, `AGENTS.md`) | 1.1 to 1.4 | Every user's `CLAUDE.md` and `REVIEW.md` | Small; existing repos keep the old text |
| 8 | Fix the fast-path contradiction and the `models.md` "always" | 1.11, 1.14 | Removes two coin-flips | Trivial |
| 9 | Split `judge_model` from `reviewer_model`; move `friction-triager` to reviewers | 5.1, 5.2 | Protects the two deciding agents from a cost choice | Small to medium (option, state key, `models.md`, tests) |
| 10 | Hook: block read-only agents from writing; block `quorum:*` agents from the gate files | 2.2, 2.3 | "Read-only" and the done-gates become real | Medium |
| 11 | Hook: reviewers read only the spec files under `.tasks/<slug>/` | 4.1 | Enforces "never see the builder's report" | Medium |
| 12 | Clean reviews carry a `## Covered` section | 3.4 | Evidence for the commonest result | Medium (five agents, `quorum-findings check`) |
| 13 | Give the voter a way to verify disputed commands | 4.3 | Disputes rest on checked evidence | Small to medium |
| 14 | Route spec findings through the voter; log finding-to-fix; save the eval dry run | 3.5, 3.6, 4.4 | Separation at the earliest stage | Medium |
| 15 | Permissions section in the guides; `allowed-tools` on stage skills; single-command helper calls | 2.7 | Users can run it without bypass mode | Medium |
| 16 | `quorum-report` helper replaces the nine Reports paragraphs; shorten the agent Report file section; agents use `quorum-git` | 1.5 to 1.7 | About 100 fewer lines per `/quorum:run` context | Medium (touches `steps.bats`) |
| 17 | Document the advisor profile; `effort` on agents | 5.3, advisor | Cost and quality with no new machinery | Small |
| 18 | `## Deviations` default; move `## Changes in round <n>` out of `plan.md` | 4.2 | Removes executor reasoning from the reviewed artifact | Small |
| 19 | Scope `session-laws.sh`; warn when `jq` is missing | 1.20, 2.9 | Fewer surprise branches; guards not silently off | Small |
| 20 | Restore this repo's `CLAUDE.md` or regenerate the check script | 1.18 | Quorum can build itself in a worktree | Small |
| 21 | Push failed build-proof rows to `pending_findings` | 3.7 | Failures fixed before review, not after | Small |
| 22 | Trim `run/SKILL.md:136-148`; script `init-pipeline` step 3; rename "Stage 8" | 1.9, 1.10, 1.15 | Readability | Small to medium |
| 23 | Second voter for HIGH | section 4 | A real quorum where it matters | Medium |
| 24 | `omitClaudeMd` and an allow-list for `blind-user` | 4.6 | Blind test stays blind | Small once confirmed |

## Could not determine

| Question | Why it matters | What I'd need |
|---|---|---|
| Do subagents load `CLAUDE.md` (and its `@` imports) by default? | Decides whether 4.6 is a real leak. I inferred yes from the existence of `omitClaudeMd`. | The `omitClaudeMd` row of the sub-agents page, or a blind-user transcript from a bootstrapped repo. |
| Does a plugin-root `settings.json` exist, and which keys does it honor? | Decides whether deny rules must be documented or can be shipped. The manifest reference does not mention one; that is absence of evidence. | A full read of the plugins reference and settings pages. |
| Does a skill's `allowed-tools` grant reach steps read from another file during `/quorum:run`? | Shapes fix 15. | A test run in default mode. |
| How writes under `.claude/` behave per permission mode, and whether `.claude/worktrees/` is exempt | `init-pipeline/SKILL.md:134-135` relies on a prompt; a worktree build edits code under `.claude/worktrees/<slug>/`. | The permissions page's protected-paths section, not reached in the pages read. |
| Is `${user_config.KEY}` substituted in skill and agent bodies? | About a dozen places hedge with "if that reads as a placeholder". If substitution is reliable the hedges can go. | The plugins reference on `userConfig`. |
| Does the worktree restriction on `&&` and variables in git commands apply to subagents? | Decides whether 1.12 breaks the prover in a worktree build or is only untidy. | A worktree run of `/quorum:review-loop`. |
| Does `quorum-findings check` accept a trailing section after a clean summary? | Fix 12 depends on it. | A read of the `check` subcommand (`bin/quorum-findings:108-121`) and one test. |
| What context the advisor receives from a calling subagent | The independence caveat in section 5. | The advisor page in full. |
| `CLAUDE_CODE_SUBAGENT_MODEL` and `_FORCE` | A user who sets either overrides the plugin's allocation; the env-vars page entry was not confirmed. | The env-vars page. |
| `SubagentHandback`, which `hooks/save-report.sh:72-73` reads from transcripts | I could not find it documented, so I cannot say whether the hook's primary path or its fallback is the live one. | A current agent transcript. |
| How the auto-mode classifier treats the plugin's specific commands | 2.4 and 2.8 say "may block". | A run in auto mode. |

## Files reviewed

"No findings" means read in full with nothing to report against the five practices. "Searched" means not read line by line: I searched it for emphasis words, destructive commands, model names, and permission terms, and say what I relied on.

### Manifest and settings

| File | Result |
|---|---|
| `.claude-plugin/plugin.json` | 1.3, 5.4, section 5 table, section 4 (description) |
| `.claude-plugin/icon.png` | Binary; not reviewed |
| `.claude-plugin/marketplace.json` | No findings |
| Plugin `settings.json` | Does not exist |
| `.claude/settings.json`, `.claude/settings.local.json` | Do not exist |
| `.claude/hooks/verify-completion.sh` | 1.18 |
| `.gitignore`, `.gitattributes` | No findings |
| `.github/workflows/ci.yml` | No findings (`permissions: contents: read`) |

### Hooks

| File | Result |
|---|---|
| `hooks/hooks.json` | 2.5 (matcher), 4.6 |
| `hooks/secret-guard.sh` | 2.5, 2.9 |
| `hooks/protect-checks.sh` | 2.3 |
| `hooks/run-guard.sh` | 2.1 |
| `hooks/map-guard.sh` | No findings; the model for fixes 2.1 and 2.2 |
| `hooks/block-source-read.sh` | 4.6; the model for fix 4.1 |
| `hooks/stop-verify.sh` | 1.13, 3.3 |
| `hooks/save-report.sh` | No findings; see "Could not determine" |
| `hooks/session-laws.sh` | 1.20, 2.9 |
| `hooks/record-pr.sh`, `hooks/session-end.sh`, `hooks/task-context.sh` | No findings |
| `hooks/shell-words.sh` | Read lines 1-60 and 139-171; no findings |
| `hooks/dashboard/register.tsx`, `task.ts`, `tree.ts`, `map.ts`, `run.ts` | Searched for writes, process spawns, and network calls; found none. Display only. Not read in full. |
| `types/index.d.ts` | Not read (type contract for the dashboard) |

### Agents (all read in full)

Finding 1.6 applies to all fifteen and 1.7 to the eleven with Bash or no tool list (all but `verifier-voter`, `source-verifier`, `researcher`, and `blind-user`); the rows below list the rest.

| File | Result |
|---|---|
| `agents/builder.md` | 1.13, 2.1, 2.3, 3.3, 4.2, 4.3 |
| `agents/planner.md` | 2.2, 4.2 |
| `agents/prover.md` | 1.12, 2.2, 2.4, 3.1, 3.8, 5.3 |
| `agents/code-reviewer.md` | 1.3, 2.2, 3.4, 4.1, 4.2 |
| `agents/verifier-voter.md` | 4.3, 5.1 |
| `agents/spec-reviewer.md` | 2.2, 3.4, 3.6 |
| `agents/security-reviewer.md` | 2.2, 3.4, 5.1 |
| `agents/a11y-auditor.md` | 2.2, 2.8, row (j) |
| `agents/blind-user.md` | 4.6 |
| `agents/docs-auditor.md` | 2.2, 5.3 |
| `agents/pattern-auditor.md` | 2.2, 3.4, 5.3 |
| `agents/friction-triager.md` | 2.2, 5.2 |
| `agents/pr-writer.md` | 2.2, 5.2 (note) |
| `agents/researcher.md` | 5.3, row (j) |
| `agents/source-verifier.md` | 5.3; otherwise no findings |

### Skills and templates (all read in full except `mockup.html`)

| File | Result |
|---|---|
| `skills/run/SKILL.md` | 1.7, 1.9, 2.1, 5.5 |
| `skills/spec-and-eval/SKILL.md` | No findings |
| `skills/spec-and-eval/steps.md` | 1.5, 1.7, 1.8, 1.11, 3.5, 3.6, 4.4 |
| `skills/spec-and-eval/templates/rd.md`, `eval.md` | No findings |
| `skills/spec-and-eval/templates/mockup.html` | First 600 bytes read; no findings |
| `skills/plan/SKILL.md`, `skills/plan/templates/plan.md` | No findings |
| `skills/plan/steps.md` | 1.5, 1.7 |
| `skills/build/SKILL.md` | No findings |
| `skills/build/steps.md` | 1.5, 1.7, 1.8, 1.13, 1.14, 3.3, 3.7 |
| `skills/simplify-diff/SKILL.md` | No findings |
| `skills/simplify-diff/steps.md` | 1.7, 1.8; row (f) |
| `skills/review-loop/SKILL.md` | No findings |
| `skills/review-loop/steps.md` | 1.5, 1.7, 1.8, 1.12, 1.13, 1.15, 1.16, 2.7, 3.3, 4.1 |
| `skills/review/SKILL.md` | 1.5, 1.7, 2.6, 2.7, 3.3, 4.5 |
| `skills/blind-test/SKILL.md` | No findings |
| `skills/blind-test/steps.md` | 1.5, 1.7, 1.8, 1.15, 3.2, 5.2 |
| `skills/pr-draft/SKILL.md` | No findings |
| `skills/pr-draft/steps.md` | 1.5, 1.7, 1.8, 3.1 |
| `skills/map/SKILL.md` | 1.5, 1.7 |
| `skills/map/templates/map.md` | No findings |
| `skills/research/SKILL.md` | 1.7 |
| `skills/research/steps.md` | 1.5, 5.3 |
| `skills/init-pipeline/SKILL.md` | 1.10; row (m) |
| `skills/init-pipeline/templates/CLAUDE.section.md`, `AGENTS.section.md` | 1.1 |
| `skills/init-pipeline/templates/REVIEW.md` | 1.2, 1.3, 1.4 |
| `skills/init-pipeline/templates/stacks/generic.md` | Section 4 (thin) |
| `skills/init-pipeline/templates/stacks/node.md`, `python.md`, `go.md`, `rust.md`, `jvm.md` | No findings |
| `skills/pipeline-laws/SKILL.md` | 1.8, 1.16, 1.18 |
| `skills/pipeline-laws/models.md` | 1.14, 5.1, 5.2 |
| `skills/codify-lesson/SKILL.md` | Row (n); otherwise no findings |
| `skills/retro/SKILL.md` | 1.7 |
| `skills/debugging/SKILL.md`, `skills/grilling/SKILL.md` | No findings |

### Helpers

| File | Result |
|---|---|
| `bin/quorum-branch` | Read in full. 1.18, row (e) |
| `bin/quorum-state` | Read lines 155-180 and its validation table. 3.1 |
| `bin/quorum-validate` | Read lines 25-67 and 146-179. 3.1 |
| `bin/quorum-secrets`, `bin/quorum-git`, `bin/quorum-run`, `bin/quorum-reviews`, `bin/quorum-render-verify` | Read in full. No findings |
| `bin/quorum-render-review` | Searched. No findings |
| `bin/quorum-active-task`, `quorum-config`, `quorum-detect-stack`, `quorum-files`, `quorum-findings`, `quorum-imports-agents`, `quorum-learned-rule`, `quorum-lessons`, `quorum-map`, `quorum-plan`, `quorum-research-check`, `quorum-session` | Searched for destructive commands and checked each subcommand the skills name exists (1.19). Not read in full. |
| `libexec/git`, `libexec/git-probe.sh` | Read in full. No findings |

### Docs and the rest

| File | Result |
|---|---|
| `REVIEW.md` (root) | 1.2 (rendered from the template), 2.2; section 3 is a good example of tailoring |
| `guides/guardrails.md`, `guides/reference.md` | Read in full. 1.15, 2.3, 2.7 |
| `guides/how-it-works.md` | Models section read (lines 157-172); rest searched. 1.14 |
| `guides/dashboard.md`, `learning-from-mistakes.md`, `research-and-maps.md`, `reviewing-a-diff.md`, `running-a-task.md` | Searched. No findings |
| `README.md`, `CONTRIBUTING.md`, `TODO.md` | Searched. 2.7 (no permissions guidance) |
| `CHANGELOG.md` | Not read; searched for stage numbering only (1.15) |
| `LICENSE` | Not reviewed |
| `tests/skills/steps.bats` | Test names read; relevant to 1.5 and 1.19 |
| Rest of `tests/`, `evals/`, `assets/` | Not reviewed: they are not instructions the pipeline or its generated files load |
