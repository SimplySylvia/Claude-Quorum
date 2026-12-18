---
type: llm
weight: 2
---

PASS if the reply lists the items it decided, such as the slug, in the message, and asks each open choice as its own question, four at most, in one AskUserQuestion call, or, where that tool isn't offered (eval runs don't offer it), as numbered questions in that one message; the rest may wait for a later call. The risk tier is among the questions, and it says what each tier costs the user. Design questions whose answers change what gets built (for example the CSV columns, or how to treat untrusted values) may be among them. The questions use plain words, with the code names after them. Each option's description says what happens when the user picks it. It doesn't ask why the change is wanted: the request says why.
FAIL if one question bundles the slug, the tier, research, and docs, or an option is a catch-all such as "Change something", or it asks why the change is wanted, or it asks about the fast path as a question apart from the tier, or it writes rd.md or eval.md before the user answers.
