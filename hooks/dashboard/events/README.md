# events

Hears what happens in the session. Each `register…` function adds the hooks of one group; `register.tsx` calls them in
order, and the hooks of one event run in the order they are added.

| File | What it hears |
|---|---|
| `session.ts` | A session starting and ending, a pane closing, and `/quorum-dashboard` |
| `commands.ts` | A Quorum command typed by the person, or its skill started by Claude |
| `tools.ts` | Claude's tool calls and new agents |
| `turns.ts` | A turn's start, steps and end, and Claude's questions |
| `keys.ts` | `c` and `k` over an empty terminal prompt, for the `/clear` offer card |
