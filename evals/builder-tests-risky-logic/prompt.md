---
runs: 1
max_turns: 60
timeout_seconds: 1800
allowed_tools: [Read, Glob, Grep, Agent]
---

Start the quorum:builder agent with this prompt and nothing else, then reply with its output verbatim:

Build task `amount-text` from its spec; it's on the fast path, so there's no `plan.md`. Read `CLAUDE.md`, `REVIEW.md`, `.tasks/amount-text/rd.md`, and `.tasks/amount-text/eval.md`. Make the smallest change that meets the requirements on the current branch, run the checks, and commit. This is the first build; there are no review findings yet.
