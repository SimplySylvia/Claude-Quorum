---
name: spec-and-eval
description: Start a Quorum task. Classifies the risk tier, researches the approach (MEDIUM/HIGH), writes the requirements (rd.md) and runnable checks (eval.md), has two spec reviewers check them against the code, creates the task's state.md, and for UI work writes a mockup for sign-off. With --from-map <map> <n>, starts a task a cleared /quorum:map handed off, from the map's decisions. With --from-ticket <ref>, starts from a GitHub issue or a connected tracker's ticket, saved as quoted data in ticket.md. With --redesign <slug>, restarts a HALTED task from a redesign option. With <slug> alone, resumes a SPECCING task whose spec was cut off, asking nothing it already saved. Run before writing any code; /quorum:plan comes next.
disable-model-invocation: true
argument-hint: "<what to build> [--bug] [--research | --no-research | --deep-research [quick|standard|deep]] [--models] | --from-research <slug> [<candidate>] | --from-map <map> <n> | --from-ticket <ref> | --redesign <slug> | <slug>"
---

# Spec a task

Read `${CLAUDE_PLUGIN_ROOT}/skills/spec-and-eval/steps.md` and follow it. `/quorum:run` follows the same steps, so they live in
that one file.

The steps use these values. A setting that still reads as `${user_config…}` wasn't set: use its default.

- `<plugin root>`: `${CLAUDE_PLUGIN_ROOT}`
- `<session>`: `${CLAUDE_SESSION_ID}`
- `<arguments>`: `$ARGUMENTS`
- `<reviewer_model>`: ${user_config.reviewer_model} (default `ask`)
- `<standard_model>`: ${user_config.standard_model} (default `ask`)
- `<worker_model>`: ${user_config.worker_model} (default `ask`)
- `<helper_model>`: ${user_config.helper_model} (default `ask`)
- `<model_overrides>`: ${user_config.model_overrides} (default empty: no agent overrides its group)
- `<clear_gate>`: ${user_config.clear_gate} (default `30`)
