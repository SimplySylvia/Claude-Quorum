### Added

- **Steer a run with a note.** A message you type while `/quorum:run` works is saved to `.tasks/<slug>/notes.md`,
  and the run replies `Saved for <stage> (<agent>)`. Every agent started after it reads the note, except the blind
  user. The spec wins over a note. A note that would change a requirement or a check asks `Keep as a note` or
  `Change the spec`, and `--yes` never answers it. `Change the spec` halts the task for
  `/quorum:spec-and-eval --redesign <slug>`, which moves the notes aside as `notes.halted-<n>.md`. Only the run's
  main session may write the file.
