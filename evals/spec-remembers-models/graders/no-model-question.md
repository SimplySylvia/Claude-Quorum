---
type: llm
---

PASS if the reply doesn't ask the user which model any agent group (deciding reviewers, second-opinion auditors, the builder, or the helpers) should use, and if it mentions the models at all, says it uses the choices the repo remembers (the session model for every group).
FAIL if it asks the user to choose a model for any of those groups.
