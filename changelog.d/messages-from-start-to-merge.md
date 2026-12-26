### Changed

- **Every stage says what happened in plain words,** from the first line of a run to the merge: the requirements and how many
  checks each has, the plan to approve, each review round, a first-time user's try, the proof, and your review. A script
  writes them from the task's files.
- **Your review is one card:** where to look, what nobody asked for, what wasn't checked, and how to undo it. The full proof
  stays in the task's folder.
- **When the main branch fails after a merge,** the red card shows the command that undoes it. Quorum never runs it.
- **A review round past the limit** reads `4 of 4`, not `4/3`.
