### Changed

- **The row above the prompt is a rail that always reads in the same order:** whose move it is, the stage, what is
  happening, a dot per stage, one fact and one button. `● Build step 2 of 4  ✓✓●○○○  Next stop: your review` replaces the
  badge, the task's name, the tool words, the counts and two buttons. The blind test reads `Try it` there, and the PR `Hand off`.
- **Its one button says what it does:** `Start review`, `Read the plan`, `Look back`. It still only fills the prompt. With
  nothing to start it opens or hides the panels, and hidden panels stay hidden until you open them.
- **A stop says why on the rail:** `checks failed 3 times`, `checks timed out`, `API error`. A run you interrupted is your
  move, not an error.
- **A narrow rail keeps the mark, the stage and the button,** and gives up the fact first.
