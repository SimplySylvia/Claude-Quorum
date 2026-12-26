<!-- A case of skills/blind-test/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# The second blind run still finds a problem

This is part of section 4.

- **Some, and `blind_runs` is 2 or more:** **Carry on** (below) when all of these hold: `<stop_at_limit>` is not
  `true` (a value that reads as a placeholder is `false`); the risk is not HIGH; the blind report's `Result:` is
  `REACHED`; and every blocking problem is a `CAUSED` item, so there is no `BLOCKER:` line and no `[IMPORTANT]` from
  the security or accessibility pass. Otherwise the fixes aren't converging. `quorum-state set status HALTED`,
  `quorum-active-task --clear`, and `quorum-state log` a post-mortem, under the heading `## Post-mortem`, with two
  redesign options, in the shape `skills/review-loop/cases/round-cap.md` gives. Tell the user to run `/quorum:spec-and-eval --redesign <slug>`.

**Carry on.** Another blind test rarely settles friction like this, so the task goes on, and the human review sees
what was left. No third blind test runs.

1. Sort the `CAUSED` items. One is **wording** when the changed `path:line` it cites is text a person reads (a guide,
   help text, a message, a label) and changing only those words answers it. Every other one is **saved**. When
   `quorum-state get last_fix` prints anything, the task has had its last fix: every item is saved.
2. `quorum-state log` a block that starts with the heading `## Default taken` and this line, as it is written here:
   `- default: <last-fix or follow-ups> · from: blind · fixing: <n> · saved: <m>`, with `last-fix` when any item is
   wording. Under it, name each item, with `fixing` or `saved` before it and why. Say in the chat, in one line, that
   you carried on instead of stopping.
3. With wording items: push each to `pending_findings` in section 4's line format, `quorum-state set status IN_REVIEW`, then
   `quorum-state set last_fix blind`, and say `/quorum:review-loop` is next: it fixes them, checks that fix once, and
   comes back here for the summary. With none, go to the summary (step 5).
