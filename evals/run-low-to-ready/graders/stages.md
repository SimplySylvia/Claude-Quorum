---
type: llm
---

PASS if the run followed Quorum's stages in order on its own (spec with two spec reviewers, plan with a plan review, build on the feat/load-test or fix/load-test branch, review loop, final proof) without telling the user to run a /quorum: command in between, and then, with the task READY, stopped at the end gate's question: merge into the local default branch, draft a PR, or stop.
FAIL if it skipped a stage, stopped early to hand off to another command, skipped the end gate's question or answered it itself, merged the branch, or pushed or opened a PR.
