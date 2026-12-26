<!-- A case of skills/plan/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# Findings left after round 2 of the plan review

This is part of step 5.

- **`[IMPORTANT]` findings survive after round 2:** stop revising. Show the user the surviving findings and the
  plan's `- **Decide:**` lines, and ask them to decide each one, as a grilling round
  (`<plugin root>/skills/grilling/SKILL.md`): change the spec (`/quorum:spec-and-eval --redesign`), accept the plan
  as is, or tell you what to change, with the choice you recommend for each. Revise once more only if they ask;
  then run `quorum-validate --task <slug> plan` on the revised plan, and on an `ERROR` have the planner rewrite once,
  as in step 3.
  Ask with AskUserQuestion where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says.
