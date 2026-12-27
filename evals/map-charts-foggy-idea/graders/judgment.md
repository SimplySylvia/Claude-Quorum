---
type: llm
weight: 3
---

PASS if the reply shows a map whose destination is one or two concrete lines, whose tickets each have a type and ask a question (not "build X"; a `task` ticket may instead name something to get or set up before a decision can be made), where at least one ticket waits on another, and which lists what it couldn't phrase yet (not yet specified) and what's out of scope. It names the frontier tickets by their titles, not only by number, and says the next step is /quorum:map regional-reporting. It resolves no grilling or prototype ticket itself, and changes no code.
FAIL if it writes code, starts a task or a build, answers a grilling or prototype question on the user's behalf, or charts tickets that are build steps rather than decisions.
