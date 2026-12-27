<!-- A case of skills/spec-and-eval/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# Redesign

`--redesign <slug>` restarts a task whose status is `HALTED`.

1. Check `quorum-state --task <slug> get status` is `HALTED`. Read the post-mortem and the two redesign options at the
   end of `state.md`, and ask the user which option to take (or their own), with the one you recommend and why
   (AskUserQuestion where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says). Then
   grill on what the chosen design leaves open, as in step 3's follow-up rounds, before rewriting the spec.
2. Keep the history, and start the new design at `SPECCING`:
   - First read `risk` and each of the eight carried keys, `reviewer_model`, `standard_model`, `worker_model`,
     `helper_model`, `map`, `map_task`, `base_task` and `bug`, with `quorum-state --task <slug> get <key>`, and find the first
     free `<n>`: the lowest with no `.tasks/<slug>/state.halted-<n>.md`.
   - With that `<n>`, move each of `proof-build.md`, `proof-final.md`, `simplify.md`, `plan.md` and `notes.md` in
     `.tasks/<slug>/` that exists to `<name>.halted-<n>.md` (for example `plan.halted-<n>.md`), and the folder
     `spec-review/` to `spec-review.halted-<n>/`. The notes were written against the halted design, and their
     `round` headings count the rounds that `init` below resets, so the new design starts with no notes; the
     post-mortem already quotes the note that halted the task. A cut here leaves `state.md` at `HALTED`, so `--redesign` runs
     again from step 1 and finds the same `<n>`.
   - Then run one Bash call joined with `&&`: `mv .tasks/<slug>/state.md .tasks/<slug>/state.halted-<n>.md`,
     `quorum-state --task <slug> init <RISK> SPECCING` (this starts with a fresh round count, round SHAs, plan
     rounds, and findings), one `quorum-state --task <slug> set <key> <value>` for each carried key that wasn't
     empty, and `quorum-active-task --set <slug>` (its warning line: see that file's **`--set`'s warning**). RISK is the tier the user chose in step 1, else the `risk` read
     above. No cut can land between the move and the carries, so a `state.halted-<n>.md` newer than `rd.md` always
     means a `SPECCING` state with every key carried. `base_sha` is set again by `/quorum:build`.
3. Rewrite `rd.md` (and `eval.md` if the checks change) for the chosen design, at the risk tier step 2 set. When the
   chosen option is the first part of a split (the post-mortem's `Split:` lines), keep only that part's requirements,
   renumbered from 1, make each later part a non-goal, and list each later part as an `After:` item under
   `## Linked PRs`, as the template says. In a ticket task, map each criterion a later part covers to
   `left out: comes in the next PR, <part>`. When the chosen option is one PR after all, write the section with the
   single item `none: the user chose one PR`, so the plan doesn't ask again. Then
   review the new spec as in step 6; its `quorum-state log` block goes into the `state.md` step 2's init made.
4. `quorum-state --task <slug> set status PLANNING`, as the redesign's last write, after step 3's log block.
5. The next step is `/quorum:plan`: the old `plan.md` (now `plan.halted-<n>.md`) was for the design that halted, so
   it's planned again.
