# Choosing the models for a task's agents

Models change often, so Quorum never names one. Agents are grouped by what their answer decides, each group has
its own choice recorded in `state.md`, and the skills pass it to the agents they start. The repo remembers the last
answers, so a new task only asks when nothing is remembered or configured:

| Group | What its agents do | `state.md` key | Agents |
|---|---|---|---|
| Deciding | Judge what ships. A weaker model here misses bugs. | `reviewer_model` | `code-reviewer`, `security-reviewer`, `verifier-voter`, `spec-reviewer` as the **Feasibility Critic** |
| Second opinion | Answer one narrow question against a named rule, a path list or a cited page, for a decider to weigh. | `standard_model` | `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `a11y-tester`, `source-verifier`, `spec-reviewer` as the **Spec Improver** |
| Worker | Write the code an approved plan or a review's findings describe. Reviewers and the prover check it. | `worker_model` | `builder` |
| Helper | Summarize and sort what other agents found. | `helper_model` | `friction-triager`, `pr-writer` |

Every other agent (`researcher`, `planner`, `prover`, `blind-user`) always runs on the session's model.

**Effort.** How hard an agent thinks is fixed in its own file, `agents/<agent>.md`, by its group. Don't pass an
effort when you start one:

| Effort | Agents |
|---|---|
| `high` | `code-reviewer`, `security-reviewer`, `verifier-voter` |
| `medium` | `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `a11y-tester`, `source-verifier` |
| `low` | `friction-triager`, `pr-writer` |
| the session's | `builder`, `spec-reviewer`, `researcher`, `planner`, `prover`, `blind-user` |

`spec-reviewer` has two personas in two groups, so its file names no effort.

Two builder starts leave the worker group:

- **A step the plan marks mechanical**, in a build done a step at a time, runs on `mechanical_model` when that
  setting is set.
- **A fix from the second review round on** runs on the session's model: the worker model has had its try at
  these findings, and another round costs a whole review panel.

Each value is `inherit` (the session's model) or a value the Agent tool's `model` parameter accepts.
Run `quorum-state` with `--task <slug>` when the skill works on a task that isn't the active one.

## Overrides for one agent

`model_overrides` (a plugin option, which a skill passes in as a value) holds comma-separated `<agent>=<model>`
pairs, where `<agent>` is the agent's name without the `quorum:` prefix and `<model>` is `inherit` or a model the
Agent tool accepts: `docs-auditor=inherit,pr-writer=inherit`. A pair beats the agent's group for every task in the
repo, nothing is asked for it, and nothing is recorded. Ignore a pair whose name is not an agent above, and say so
in one line the first time you start an agent. One agent may appear once; if it appears twice, the last pair wins.

## Resolve the choices

Do this once, before the skill starts its first agent from any group, for the choices the skill names.
`/quorum:spec-and-eval` resolves them all, so a task asks once, at its start. For each choice:

1. **`$ARGUMENTS` contains `--models`:** ask (below), even if a choice is recorded.
2. **`quorum-state get <key>` prints a value:** use it.
3. **The repo remembers one:** `quorum-config get <key>` prints a value (from `.claude/quorum.json`, where an
   earlier task's answer was saved). Use it and record it with `quorum-state set <key> <value>`.
4. **The configured default** (the skill gives it, from `reviewer_model`, `standard_model`, `worker_model` or
   `helper_model` in the plugin options) is
   set, not `ask`, and doesn't read as a `${user_config…}` placeholder: use it and record it with
   `quorum-state set <key> <value>`.
5. **Otherwise ask** (below). With `--yes` and nothing recorded, remembered, or configured, use `inherit` without
   asking, record it for the task, and say so. `--keep-going` does the same, and writes the choice down
   (`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md`, **Answer or wait**). Neither is remembered for the repo.

## Ask

Ask the questions in one prompt (AskUserQuestion where it's offered, worded as
`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says), and only the ones still unresolved. Build the options
from the values your Agent tool's `model` parameter accepts right now, not from a list in this file, plus **Session
model** (`inherit`). Describe each option in a few words: how capable, fast, and costly it is relative to the others.

- **Deciding:** recommend **Session model**. These agents decide what gets fixed and what ships, so a weaker model
  here misses bugs.
- **Second opinion:** recommend the strongest option below the session's model. Each of these reads the diff
  against one named rule or path list, and a decider weighs what it says.
- **Worker:** recommend the strongest option below the session's model, never the fastest. The plan already says
  what to build, and reviewers and the prover check the result; the cheapest models take far more turns on
  multi-step work, and a build that needs another review round costs more than it saved.
- **Helpers:** recommend the fastest option. Their work is summarizing and sorting what other agents found.

Record each answer with `quorum-state set <key> <value>`, where the value is exactly what you'll pass as `model`, or
`inherit` for the session's model. If the user types a model the Agent tool doesn't accept, say so and ask again.
Then remember it for the repo, `quorum-config set <key> <value>`, so the next task doesn't ask, and say so in one
line: "Remembered for this repo in `.claude/quorum.json`; `--models` asks again".

## Use them

- Starting an agent in a group: pass the group's value as the Agent tool's `model` parameter, unless
  `model_overrides` names that agent, in which case pass the override's value instead. For `inherit`, leave
  `model` out.
- If the Agent tool rejects a recorded value (a model was retired), ask that question again, record the new value,
  and start the agent again.
- Name the choices in one line when the skill starts its first agent, for example
  "Deciding: Session model · second opinion: <value> · worker: <value> · helpers: <value> (run the
  command with `--models` to change them)", and name any override that applied.
