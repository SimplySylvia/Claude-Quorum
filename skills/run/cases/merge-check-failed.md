<!-- A case of skills/run/SKILL.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# The check after a local merge failed

Cases 1 and 2 of the end gate. The other numbers in brackets are the end gate's cases too.

1. **The check after a local merge failed or didn't finish, and the merge is still there** (`merge_check` is
   `failed`, `quorum-branch is-merged <slug>` exits 0, and the undo wasn't run). The task's commits stay in
   `<default>` after a `git revert -m 1`, so `is-merged` alone can't see that undo: read the last merge commit
   logged under `## Local merge` in `.tasks/<slug>/state.md`. When there is one and it is no longer in `<default>`
   (`git -C <main> merge-base --is-ancestor <merge commit> refs/heads/<default>` exits non-zero), the merge is
   undone: go to (2). When a commit on `<default>` reverts it (`git -C <main> log --oneline -F --grep "This reverts
   commit <merge commit>" <merge commit>..refs/heads/<default>` prints a line), don't decide from that alone, since
   a revert can itself be reverted (and that one reverted again): show the lines it printed, and give the question
   below a third choice, that the merge's work is no longer on `<default>`, which goes to (2). Ask (AskUserQuestion
   where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says): run
   `verify-completion.sh` again on the default branch, or stop. Run it only when `<main>` is
   on `<default>` (`git -C <main> branch --show-current`) and has no tracked changes, the helper's exit-11 rule
   (`git -C <main> status --porcelain --untracked-files=no` prints nothing), since the check reads the tree's files,
   not the commit; otherwise name the branch it is on, or the paths it printed, and stop. At this rerun and at the
   check (6) runs after the merge, untracked files aren't checked: an untracked file can make a broken merge pass,
   since it stays in `<main>` while the check runs. Run it as (6)'s second step does, and log its result (passed,
   failed, or didn't finish) under `## Local merge` with `quorum-state --task <slug> log`. On a pass, run
   `quorum-state --task <slug> clear merge_check`, then `quorum-state --task <slug> set status MERGED`, and say so.
   On a failure, or a check that doesn't finish, keep the key, and show the failed checks and the undo, as in (6).
2. **The check after a local merge failed or didn't finish, and the merge is undone** (`merge_check` is `failed`,
   and `is-merged` exits non-zero, or (1) found its merge commit gone, or the user chose there that its work is no
   longer on `<default>`). Say the merge is no longer on the default branch, and ask (AskUserQuestion where it's
   offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says): clear `merge_check`
   (`quorum-state --task <slug> clear merge_check`) and ask the end gate again, or stop. When it was reverted, say
   too that the task's commits are still in `<default>`, so once the key is clear `quorum-state sweep` counts the
   task as merged and `quorum-branch merge` exits 13; to merge its work again, revert the revert first.
