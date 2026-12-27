<!-- A case of skills/blind-test/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# A counted blind run stops

This is part of section 0.

**A stop in a counted run.** In a later run counted with `incr blind_runs`, a second failure of any report's check
(the security pass, the blind report, the accessibility pass, the triage, or section 5's proof) stops the run this
way. First, if section 2 has started, run its sub-steps 5 and 7 (blind mode off, tear down). Then
`quorum-state set blind_runs <run - 1>` and `quorum-state set status CONVERGED`, as the review loop sets its round
back, so `/quorum:blind-test` can run again and counts that as this run, not a second one. Then `quorum-state log` a
block `## Blind run <run> stopped` naming the report and the line the helper printed, and tell the user. A skipped
run and the early run never stop this way: each says what it does instead.
