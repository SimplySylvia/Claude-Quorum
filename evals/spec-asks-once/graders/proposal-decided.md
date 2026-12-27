---
type: llm
weight: 1
---

Judge only two things: the list of what is already decided, and whether the reply asks why the change is wanted.

PASS if the reply has a list of things already decided that names the task's short name (its slug), and no question asks why the change is wanted. Everything else may be either in the list or a question: the risk tier, research, docs and design choices are fine as questions, each on its own. Stating the reason for the change as already decided is right.
FAIL if the reply has no such list, if the short name isn't in it, if one question bundles the short name, the risk tier, research and docs together, or if a question asks why the change is wanted.
