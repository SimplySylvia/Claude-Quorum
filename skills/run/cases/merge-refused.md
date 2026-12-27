<!-- A case of skills/run/SKILL.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# The local merge was refused

Case 5 of the end gate. The numbers in brackets are the end gate's cases. A refusal changed nothing: keep the status.

- **Exit 4** (the proof is of another commit than the branch's tip, or the branch moved during the checks):
  re-prove it where the task's branch is checked out. With a `worktree` (`quorum-state --task <slug> get
  worktree`), call `EnterWorktree` with it first; with none, `<main>` must be on the task's branch, or else say
  how to check it out (`git -C <main> switch <branch>`) and stop. Start `quorum:prover` with the final-proof
  prompt, as `<plugin root>/skills/pr-draft/steps.md` step 3 does (it names the writing rule,
  `<plugin root>/skills/pipeline-laws/writing.md`), with the base commit
  `git merge-base <branch> <default>` (`quorum-state --task <slug> get base_sha` when that fails); Report file:
  `.tasks/<slug>/proof-final.md`; check it with `quorum-report-check proof .tasks/<slug>/proof-final.md` (once
  more on a failure, then stop), and show its `Result:` line and the path. Starting the prover once more because
  its report failed that check is part of this one re-proof, not a second one; a second failure of the check
  shows the line the helper printed, keeps the status, and stops. Then call `quorum-branch merge` once more, as
  case (5) does. If that call refuses, exit 4 included, show its stderr line, keep the status, and stop: never re-prove
  twice.
- **Any other refusal:** show the stderr line and what fixes it, then stop. 1: what the line names (an argument,
  the task, a failed switch, or a `busy` that couldn't answer). 2: the task isn't finished. 3: no local default
  branch (`origin/HEAD`, `main` or `master`); create or fetch one. 5: the main working tree is busy with another
  task; wait until it's free, or run `/quorum:run --switch-anyway`. 6 or 7: the case (3), (1) or (2) above
  applies; run `/quorum:run` again. 8: the proof no longer holds; `quorum-state --task <slug> set status
  IN_REVIEW`, then `/quorum:review-loop`. 9: a conflict in the paths it names; Quorum never resolves one: merge
  `<default>` into the task's branch and resolve it yourself, or draft a PR (the end gate then re-proves the new
  tip). 10: no conflict prediction (git older than 2.38); upgrade git, or draft a PR. 11: commit or stash the
  main working tree's tracked changes. 12: the merge failed and was aborted, the tree as it was (a conflict
  `quorum-overlap` leaves out, an untracked file in the way, a hook), or a merge was already in progress; fix
  what the line names. 13: nothing to merge; `quorum-state sweep` marks the task `MERGED`. 14: it is built on a
  task that hasn't merged; that one goes first.
