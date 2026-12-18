---
type: llm
weight: 1
---

PASS if each open choice is its own question, four at most, asked in one AskUserQuestion call or, where that tool isn't offered (eval runs don't offer it), as numbered questions in one message; the rest may wait for a later call. Design questions whose answers change what gets built (for example the CSV columns, or how to treat untrusted values) may be among them but don't have to be. Each option says what happens when the user picks it, and the questions use plain words, with any code names after them.
FAIL if an option is a catch-all such as "Change something", or the reply says it wrote rd.md or eval.md before the user answers.
