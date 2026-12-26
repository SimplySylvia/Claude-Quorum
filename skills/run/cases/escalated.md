<!-- A case of skills/run/SKILL.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# An escalated run

An escalated run is the exception: when the task is `ESCALATED`, stop without `quorum-run leave`. Its marker stays,
so the dashboard keeps showing it as stopped for someone who comes back later. Run
`quorum-run escalated <session>` in its place: it adds the line `escalated` to the marker, and
`hooks/run-guard.sh` ignores a marker with that line, so the user can edit and commit by hand to fix the checks,
whichever task is active. `quorum-run enter` writes the marker afresh, so the next `/quorum:run` in this session is
guarded again. There are two exceptions: a marker adopted after a clear, and a marker a `/clear` offer marked
`offered`. There an `enter` given no flag keeps the saved lines (but `adopted`, `offered`, `carried` and `escalated`)
and appends one `carried` line, so the run's settings carry over the clear or the resume command. When the Stop hook
itself escalates the task as the run's own turn ends, the run gets no turn to run
this in: the marker has no line, and the guard still holds while the active task hasn't started its build (the
escalated one, when it escalated before `quorum-branch start`, or another) and while none is active. It holds until
the user runs `quorum-run leave` by hand, or runs `/quorum:run` again and that run continues the escalated task
(the active one, the one the user picks in section 1 with none active, or the one named by its slug in section 1),
which stops here and marks it. A run that continues another task or starts a new one never reaches this row: its
marker is written afresh and it is guarded as any run. The marker goes when `/quorum:run` is run again and that run
ends on anything but an escalation, when the session ends (a clear keeps the marker for the next session to
adopt), or when the user runs `quorum-run leave` by hand. On an
escalation, run `quorum-run escalated <session>` first, then print the stop card as the last message.
A Stop-hook escalation at the run's own turn end prints no card: that turn has no chance to print one. The dashboard
draws one from the task, and the next `/quorum:run` that continues the escalated task (section 2's `ESCALATED` row)
prints it.
