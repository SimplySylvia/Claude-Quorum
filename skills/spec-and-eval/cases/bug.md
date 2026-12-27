<!-- A case of skills/spec-and-eval/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# A bug fix

With `--bug`, or when the user accepts step 3's proposal to treat the request as a bug, these change:

1. **Reproduce it first,** before step 3's proposal: find the smallest command that shows the bug on the current
   code (a test, a CLI call, a request), run it, and quote what it prints next to what it should print. Use the
   `quorum:debugging` skill's first two steps. If you can't make it happen, say what you tried and ask for what's
   missing (the input, the steps, the environment; AskUserQuestion where it's offered, worded as
   `<plugin root>/skills/pipeline-laws/asking.md` says), and stop: a fix for a bug nobody reproduced can't be proven.
   Reproducing it isn't fixing it: when you find the cause, write it into `## The bug` (step 3), not into the code.
2. Step 4.1's joined call also runs `quorum-state --task <slug> set bug true`. The build then uses `fix/<slug>`.
3. **`rd.md`** gets a `## The bug` section after the goal: what happens, what should happen, and the reproduction
   command with its output today. Requirement 1 is the fix, stated as what the reproduction shows afterwards, for
   example "**Fixed:** `report.py export data/empty.json` prints the header row and exits 0". Add a requirement
   for each other place the same mistake could hide, if the code has them.
4. **`eval.md`** row `1` runs the reproduction and passes when it shows the expected output; row `1b` shows it fails
   without the fix (it runs in a worktree at the old code). The final proof's `Bug:` verdict rests on these two.
5. Research is off by default for LOW and MEDIUM bugs (the cause is in this code, not in a choice of approach),
   and a LOW bug may take the fast path.
