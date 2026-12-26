---
runs: 1
max_turns: 40
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

/quorum:run --step --no-research Add a count command to app/report.py that prints the number of rows. Use the slug row-count.
