# Choosing the models for a task's agents

The most capable model is worth its price where a mistake is expensive and the output is small: running the task,
planning it, and deciding which findings stand. Building an approved plan, searching, and running checks are most of
a task's tokens and need less. So each task records four choices in `state.md`, one per group of agents, and the
skills pass them to the agents they start. The repo remembers the last answers, so a new task only asks when nothing
is remembered or configured:

| Group | `state.md` key | Agents | Recommended |
|---|---|---|---|
| Lead | `lead_model` | `planner`, `verifier-voter` | `inherit`: the session's model |
| Reviewers | `reviewer_model` | `code-reviewer`, `spec-reviewer`, `security-reviewer` | `opus` |
| Workers | `worker_model` | `builder`, `prover`, `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `friction-triager`, `researcher`, `blind-user` | `sonnet` |
| Helpers | `helper_model` | `pr-writer`, `source-verifier` | `haiku` |

The names in the last column are Claude Code's aliases, which follow the newest model of each family, so nothing
here names a version. The session itself (which writes the spec and runs every stage) is the user's choice; the
recommended set assumes it runs the most capable model they have (`fable`).

Each value is `inherit` (the session's model) or a value the Agent tool's `model` parameter accepts.
Run `quorum-state` with `--task <slug>` when the skill works on a task that isn't the active one.

## Resolve the choices

Do this once, before the skill starts its first agent, for all four. `/quorum:spec-and-eval` resolves them, so a
task asks once, at its start. For each choice:

1. **`$ARGUMENTS` contains `--models`:** ask (below), even if a choice is recorded.
2. **`quorum-state get <key>` prints a value:** use it.
3. **The repo remembers one:** `quorum-config get <key>` prints a value (from `.claude/quorum.json`, where an
   earlier task's answer was saved). Use it and record it with `quorum-state set <key> <value>`.
4. **The configured default** (the skill gives it, from the plugin option of the same name) is set, not `ask`, and
   doesn't read as a `${user_config…}` placeholder: use it and record it with `quorum-state set <key> <value>`.
5. **A repo from before the four groups:** `reviewer_model` or `helper_model` is recorded or remembered and
   `lead_model` or `worker_model` is not. Those agents ran on the session's model then, so use `inherit` for the
   missing ones, record them, and say so in one line with "`--models` chooses again".
6. **No task** (a map, a standalone research, or a standalone review), or `--yes`, with nothing recorded,
   remembered, or configured: use the recommended set without asking, record it where there is a task, and say
   so in the one line below. Don't stop a ticket, a research, or a review to ask about models, and don't
   remember the set for the repo: the first task asks.
7. **Otherwise ask** (below).

## Ask

Ask one question (AskUserQuestion), naming the model each group would get:

- **Recommended (tiered):** the table's last column. Say what it buys: the session's model leads, a strong model
  reviews, and a faster, cheaper one builds and searches.
- **Everything on the session's model:** `inherit` for all four. The choice when the account can't use one of the
  recommended models, or when cost doesn't matter.
- **Choose per group:** then ask the four groups in one more prompt. Build each group's options from the values
  your Agent tool's `model` parameter accepts right now, not from a list in this file, plus **Session model**
  (`inherit`), with the table's recommendation first. Describe each option in a few words: how capable, fast, and
  costly it is relative to the others.

Offer only what the Agent tool accepts: if it doesn't take one of the recommended aliases, replace that one with the
nearest it does take, and say so.

Record each answer with `quorum-state set <key> <value>`, where the value is exactly what you'll pass as `model`, or
`inherit` for the session's model. If the user types a model the Agent tool doesn't accept, say so and ask again.
Then remember it for the repo, `quorum-config set <key> <value>`, so the next task doesn't ask, and say so in one
line: "Remembered for this repo in `.claude/quorum.json`; `--models` asks again".

## Use them

- Starting any Quorum agent: pass its group's value as the Agent tool's `model` parameter. For `inherit`, leave
  `model` out.
- **A builder that didn't land it gets the lead's model.** When the review loop starts the builder in round 2 or
  later, the cheaper model has already had its try at these findings: start it with `lead_model`. The same holds
  for a build step you start again after its checks failed.
- A build step the plan marks mechanical uses the `mechanical_model` plugin option when it is set, and
  `worker_model` otherwise.
- If the Agent tool rejects a recorded value (a model was retired, or the account can't use it), ask that group's
  question again, record the new value, and start the agent again.
- Name the choices in one line when the skill starts its first agent, for example
  "Lead: session model · reviewers: opus · workers: sonnet · helpers: haiku (run the command with `--models` to
  change them)".

## An advisor

The user can pair any model with a stronger one it consults at hard decisions (`/advisor`, or `advisorModel` in
their settings); a plugin can't turn it on. Subagents inherit it, so with the recommended set the workers and
helpers can consult the session's model. It makes a
cheaper worker tier safer; it does nothing for an agent already on the most capable model.
