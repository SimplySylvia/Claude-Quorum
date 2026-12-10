### Added

- **`quorum-report-check <kind> <file>`.** Says whether an agent's saved report is well formed for its kind, before
  a step relies on it: exit 0 when it is, 1 with one stderr line naming the file and the first thing wrong when it
  isn't, and 2 with a usage line naming every kind for no arguments, a usage error, an empty kind or an unknown kind.
  `quorum-report-check --help`, like a run with no arguments, prints the 12 kinds (`review`, `review-live`, `proof`,
  `merged-base`, `blind`, `triage`, `verify`, `pr`, `research`, `facts`, `plan`, `build`), the agents each fits, and
  what each kind's report needs, and `--help` names the three exits. A failure quotes a wrong first line, names the
  part of a `Summary:` line that doesn't match in `--help`'s `<i>`, `<n>` and `<p>`, and says only `[IMPORTANT]`,
  `[NIT]` and `[PRE-EXISTING]` lines count as findings; an unknown kind names a near match (kinds are lower case),
  and an empty one says no kind was given. A finding may use a plain hyphen in place of the em dash before
  `Pattern Category:`, and a leading UTF-8 byte-order mark (PowerShell's `Out-File -Encoding utf8`) or CRLF line
  endings read as a plain file. A missing or empty file, or one holding only a hand-back line, fails every kind; a
  reply the report hook saved with a `.from-reply` marker passes when its content does. A `Summary:` line whose
  counts don't match the findings under it fails, so a lost review can't converge silently. See
  [the report check](guides/reference.md#report-check).

### Changed

- **Agents hand back one line.** When a prompt ends with `Report file: <path>`, every Quorum agent Writes its full
  report there and replies with one line: its report's status line, then ` · ` and the path. The status line is the
  report's first line, or the `Result:` line for the prover's proof and the blind user's report. The builder's
  report now starts `Built: <n> commits, last <short sha>; Not verified: <the item>`, the planner's
  `Plan: <n> steps`, and the researcher's `Research: recommends <option>` (or `Facts: <n> facts, <u> unknowns` for a
  map's facts). Outside a user gate, a stage shows that line and the path instead of the report, and takes what it
  decides on from the file.
- **The builder's report is a file.** `/quorum:build` names `.tasks/<slug>/build-report.md` (each sliced step's
  over the last) and `/quorum:review --fix` names `.tasks/<id>/fix-report.md`. The stage waits up to 10 seconds for
  the report of this start, matched by its first line, and shows the **Not verified** item from its status line.
- **Every report a step waits for is checked.** Each stage runs `quorum-report-check` on every report, including
  the plan and map reviewers, the spec reviewers, the researcher, the source verifier, both blind reports, the
  triage, the blind test's accessibility and security passes and every proof. A report that fails is asked for once
  more (the builder and a revising planner without a new start), and a second failure stops the step, naming the
  report and the helper's line. The early blind run marks itself blocked instead, and goes on. A stage no longer
  saves an agent's reply over a missing report itself.
- **The plan steps no longer save a reply over `plan.md`.** A plan the planner left unchanged, or that fails the
  check, is put back from `plan-prev.md` and the planner is started once more.
- **The PR draft's merged-base check stops after a second failure.** When the prover's `proof-merge.md` fails
  `quorum-report-check merged-base` twice, `/quorum:pr-draft` stops before the description is written, where it
  used to go on and say the merged result was not checked.
- **A stopped later blind run is not counted.** When a report fails twice in a blind run after review, the run
  tears down, sets `blind_runs` back to the run before it and the status back to `CONVERGED`.
- **The Stop hook's failure message matches the hand-back.** When an agent's checks fail, it now says to Write the
  whole report to the Report file again and hand back one line, and to restate the report only with no Report file.
- **A review loop stopped while fixing pending findings doesn't skip their review.** If the builder committed before
  its report failed twice after a review round, the stop clears `pending_findings`, so the next run's first round
  reviews those commits. Before the first round it leaves them set: round 1 reviews the whole branch anyway, and the
  next run fixes the findings again first.
- **`quorum-state`'s proof hints name the Report file.** The two hints that said to save the prover's reply now say
  to run the prover with that Report file, or run it again.
- A live run, in which an agent hands back one line and a step reads and checks its file, is owed on the Mac before
  the map is pushed.
