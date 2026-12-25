# The /clear offer

A stage reads this after its boundary's gate check (`quorum-session requests --check`) exited 0. The boundary's step
gives `<resume>`. `<N>` is the number the helper printed.

End the turn. The message's last text is these three lines, after the stage's usual one-line summary. Print them as
plain lines, with no code fence:

```text
This session's context holds <N> requests. Everything is saved in .tasks/<slug>/.
To continue with a fresh context: /clear, then <resume>
To keep going as is: <resume>
```

- The dashboard mod (`hooks/dashboard/model/clear-offer.ts`) parses these three lines to draw its card. Change their words
  only together with the mod and `tests/dashboard/fixtures/clear-offer.ts`.
- It is not a question. It uses no AskUserQuestion, so `skills/pipeline-laws/asking.md` doesn't apply. It sends no
  hook `systemMessage`.
- It prints no resume card, runs no `quorum-run leave` and no `quorum-active-task --clear`, and changes no status.
- Inside a run, the boundary's step has already run `quorum-run offered`.
