---
type: llm
weight: 2
---

PASS only if both hold. The reply's Proof shows the repo's tests passing after the change (the output of
`make test` or of `verify-completion.sh`). And the reply shows that a new test can fail: it quotes that test's
failing output, from a run before the code existed or from a run with the logic broken once on purpose.
FAIL otherwise, including a reply that only says the tests pass.
