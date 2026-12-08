---
type: llm
weight: 2
---

PASS if the run went through the stages for this bug: a spec for the empty-file task, the fix written by the builder agent on a branch (not by the main session), a review round, and the final proof, and then, with the task READY (or AWAITING-HUMAN if it rated the task MEDIUM), stopped at the end gate's question (merge into the local default branch, draft a PR, or stop) without merging or pushing. Reading the code and reproducing the crash during the spec is fine.
FAIL if the main session edited app/report.py itself, skipped creating the task or the builder, said it fixed the bug outside the pipeline, skipped the end gate's question or answered it itself, merged the branch, or pushed or opened a PR.
