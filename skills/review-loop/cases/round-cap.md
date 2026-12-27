<!-- A case of skills/review-loop/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# At the round cap

This is section 5.

You come here when IMPORTANT findings survive round max_rounds, or when pending findings were just fixed and no round
is left to review that fix. A task gets one more fix, checked once, before it halts.

**When the task gets it.** All of these hold; otherwise go to **Halt**:

- `<stop_at_limit>` is not `true` (a value that reads as a placeholder is `false`), and the risk is not HIGH;
- `quorum-state get last_fix` prints nothing: a task gets this fix once;
- coming from a round, no IMPORTANT finding in its `survivors.md` has a `Security:` line, and
  `quorum-findings raised-by <survivors.md> <the round's a11y.md>`, when that file is there, prints nothing.

**The last fix.**

1. Coming from a round, `quorum-branch record`. Then `quorum-state set last_fix review`.
2. `quorum-state log` a block that starts with the heading `## Default taken` and this line, as it is written here:
   `- default: last-fix · from: review · fixing: <n> · saved: 0`, with `<n>` the number of IMPORTANT findings, or of
   pending findings. Under it, name each finding. Say in the chat, in one line, that you carried on instead of stopping.
3. Coming from a round, start the builder (step 4) with its `survivors.md`. Pending findings are already fixed.
4. Go to step 2 for the check round.

**The check round.** It reviews only that fix, in place of the reviewer table and its later-round rule: the Logic &
Edge-Case Hunter, with the **Answers** line when `last_fix` is `review`; and the docs auditor too when it is `blind`. The
full panel doesn't come back: an important finding here goes to **Halt**.

If the range is empty because the run was cut off before the builder committed, start the builder first: with round
N-1's `survivors.md` for `review`, or the newest `review/pending-<n>.md` for `blind`. An empty range after that goes
to **Halt**.

**Halt.** Line patching has failed. Set `quorum-state set status HALTED`,
then `quorum-active-task --clear`, and `quorum-state log` a post-mortem, a block starting with the heading
`## Post-mortem` (later tasks' plans read it, through `quorum-lessons history`):

- **What kept failing:** the Pattern Categories that survived, and the rounds they appeared in.
- **Why patches didn't converge:** your reading of the root cause (for example a design that can't satisfy two
  requirements at once).
- **Two redesign options**, each in this shape, so the stop card and the dashboard can list them:

  ```markdown
  ### Option 1: <the idea in at most 8 plain words>
  <what changes, in a sentence or two>
  - **Risk:** <low, medium or high>
  - **Adds:** <what it costs, such as `1 step` or `a new plan`>
  - **Keeps:** <what stays, such as `everything built` or `2 of 4 steps`>
  ```

Tell the user to pick one and run `/quorum:spec-and-eval --redesign <slug>`. Then suggest lessons (step 7).
