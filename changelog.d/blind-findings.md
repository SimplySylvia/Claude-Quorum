### Fixed

- **`/quorum:run` sends its opening line every time.** Before the first stage, as a message of its own, it says the
  stages ahead, where it stops to ask, what `--until` stops, that it may offer a `/clear`, and the settings it carried
  over after a clear. Hands-on runs had skipped it.
- **The desktop app's `/clear` offer is a card.** It has a header, a context bar with the gate marked and a legend
  for each mark, the saved files, and the two choices side by side with native buttons, the recommended one primary. Before, the app drew the
  terminal's text rows. The buttons still only fill the chat input.
- **No divider note in the terminal.** With no app attached, the dashboard says nothing after a clear: the hook's own
  line is the terminal's record. Its notes in the app no longer double the `quorum:` prefix.
