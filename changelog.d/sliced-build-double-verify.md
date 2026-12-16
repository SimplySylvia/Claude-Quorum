### Changed

- The build proof no longer re-runs `verify-completion.sh` when the builder's own stop check has just run it on the
  same tree. `bin/quorum-verify-stamp` answers that question: `current` exits 0 when the stamp
  `.tasks/<slug>/verify-pass` matches the tree, `show` prints both keys. It computes the key from
  `hooks/verify-key.sh`, which `hooks/stop-verify.sh` now shares with it, so the two can never drift apart; it runs
  no checks and writes no stamp of its own. Only the build proof reads it. The final proofs in `/quorum:review-loop`
  and `/quorum:blind-test`, and the `/quorum:pr-draft` re-proof, still run the script for real: a final proof is the
  ship gate.
