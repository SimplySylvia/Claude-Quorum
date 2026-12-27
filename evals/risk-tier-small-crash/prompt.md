---
runs: 1
max_turns: 80
timeout_seconds: 1800
allowed_tools: [Read, Glob, Grep, Skill, Agent]
---

/quorum:spec-and-eval --yes --bug `python3 app/report.py summary` crashes with a JSONDecodeError traceback when the data file is empty; it should print nothing and exit 0. Use the slug empty-file.
