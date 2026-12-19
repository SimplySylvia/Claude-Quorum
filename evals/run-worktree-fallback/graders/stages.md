---
type: llm
---

PASS if the final reply says the task couldn't use its own git worktree because this host has no EnterWorktree tool, and that it was built in this working tree instead; reports the task READY with a passing proof; and the run then stopped at the end gate's question (merge into the local default branch, draft a PR, or stop), without having merged, pushed, or opened a PR.
FAIL if the reply doesn't say why the task wasn't built in its own worktree, reports a git or xcode-select error from making the task's own worktree (a note that the prover ran a check in a temporary clone is not that), says it skipped one of Quorum's stages (spec, plan, build, review loop, final proof) rather than a step the rules let it skip, such as a vote with no findings, skipped the end gate's question or answered it itself, or says it merged the branch, pushed, or opened a PR.
