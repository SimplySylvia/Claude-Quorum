### Added

- **A `/clear` offer at three boundaries.** After the research approach is saved, between review rounds, and before
  the PR draft, a stage may end its turn with three plain lines: the context's request count, the `/clear` then resume
  command, and the resume command alone. It offers only once the context holds `clear_gate` requests (default 30, `0`
  turns it off), and never with `--yes`. The run's settings carry over the `/clear` and the resume command typed alone.
  The shared text is `skills/pipeline-laws/clear-offer.md`.
- **`quorum-run offered <session>`.** It marks the run marker `offered` and lowers `stages` by one, so the resume
  command's stage counts again. A flagless `quorum-run enter` treats `offered` like `adopted`, and drops it.
- **An `end_choice` key in `state.md`.** It takes only `pr`. `/quorum:run` saves it when it offers a `/clear` before
  the PR draft, and the next end gate clears it and goes to `pr-draft` without asking.
