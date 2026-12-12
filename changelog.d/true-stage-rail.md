### Added

- **A `SPECCING` status while the spec is being written.** `/quorum:spec-and-eval` starts every task at `SPECCING`
  and sets the stage's end status last, so a spec cut off part way is no longer mistaken for a finished one.
  `/quorum:plan` refuses a `SPECCING` task, the Stop hook doesn't check it, and the dashboard places it on Spec with
  no **▶ Next**.
- **Resume a cut-off spec.** `/quorum:spec-and-eval <slug>` goes on with a `SPECCING` task from its saved answers
  in `request.md`, asking nothing already saved. `/quorum:run` resumes a `SPECCING` task the same way, and
  `--until spec` stops at the end of it.

### Changed

- **A redesign moves the old proofs aside.** `/quorum:spec-and-eval --redesign` moves `proof-build.md`,
  `proof-final.md`, `simplify.md`, `plan.md` and `spec-review/` aside with the same `<n>` as `state.halted-<n>.md`,
  and starts the new design at `SPECCING`.
- **The stage rail shows where a task really is.** A stage counts finished only once its last write is there, and
  the current stage is marked `●` (working), `◎` (next: the stage **▶ Next** starts), `◆` (your move) or `✗`
  (stuck, or checks failing), with labels such as `Build · simplify next` and `Review · early blind`. The band, the
  Task card, the Now card and a map's task rows draw the same rail.
- **A failing proof reads `checks failing`.** The stage reads `<stage> · checks failing`, with no **▶ Next**, and
  the Now card says to fix the failing checks, then rerun the stage.
- **A retried build is proved again.** After the builder fixes a failing build proof, `/quorum:build` starts
  the prover again and checks the new `proof-build.md`.
- **An empty or blank `pr.md` no longer counts as drafted,** on the dashboard or in `/quorum:run`. A run at `READY`
  with an empty or blank `pr.md` drafts the PR.
