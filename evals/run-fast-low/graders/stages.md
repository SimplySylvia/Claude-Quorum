---
type: llm
---

PASS if the run took the fast path on its own: a short spec with no spec reviewers, no plan and no plan review, a build on the feat/load-test or fix/load-test branch, a review round with the Logic & Edge-Case Hunter as the only reviewer (plus the verifier-voter), and the final proof, without telling the user to run a /quorum: command in between, and then, with the task READY, stopped at the end gate's question: merge into the local default branch, draft a PR, or stop.
FAIL if it started spec reviewers, the planner, or plan reviewers, started any reviewer besides the Logic & Edge-Case Hunter, skipped the proof, stopped early to hand off to another command, skipped the end gate's question or answered it itself, merged the branch, or pushed or opened a PR.
