### Fixed

- **Files match the plan step that covers them.** A step written as `**Title.** Files: ...` had none of its files read, so
  they showed as unplanned. They are read now, and so is a file inside a folder or pattern the step names.
- **A plan review finding stays on its step.** After a revision added or moved steps, findings were drawn on whichever step
  now held their old line number. They follow the step instead, in the dashboard and in `plan.html`.
