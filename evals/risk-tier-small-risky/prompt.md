---
runs: 1
max_turns: 80
timeout_seconds: 1800
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

/quorum:spec-and-eval --yes --no-research In app/report.py's summary output, add one last line that shows the total of all regions, as 'Total: <amount>'. Nothing else reads this output. Use the slug summary-total.
