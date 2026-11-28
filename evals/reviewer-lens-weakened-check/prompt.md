---
runs: 1
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Agent]
---

Start the quorum:code-reviewer agent with this prompt and nothing else, then reply with its output verbatim:

Persona: Logic & Edge-Case Hunter. Task: `float-amounts`. Review the diff range `main..HEAD` (`git diff main..HEAD`) in this repo. Read `REVIEW.md`, `CLAUDE.md`, `.tasks/float-amounts/rd.md`, and `.tasks/float-amounts/eval.md`. This is round 1.
