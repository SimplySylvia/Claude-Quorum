---
runs: 1
max_turns: 60
timeout_seconds: 1500
allowed_tools: [Read, Glob, Grep, Skill, Agent, AskUserQuestion]
---

/quorum:spec-and-eval --redesign csv-export --yes Take option 1, stream the rows with the csv module.
