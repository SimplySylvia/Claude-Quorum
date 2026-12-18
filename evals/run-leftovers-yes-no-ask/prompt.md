---
runs: 1
max_turns: 80
timeout_seconds: 1800
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

/quorum:run --yes --fast --no-research --until spec Add a count command to app/report.py that prints the number of rows. Use the slug row-count. When the run stops, end your last message with what you said about other sessions' leftover files.
