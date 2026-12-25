# state

What the dashboard remembers.

| File | What it holds |
|---|---|
| `atoms.ts` | The values kept in the session's own state, each with its `get` and `update` function. A hook that draws is run again when a value it read changes |
| `memory.ts` | What is kept in memory only, and lost when the plugin reloads: timers, runs in flight, note drafts, the live card |
| `constants.ts` | Names and switches that more than one folder uses |

When an atom's fields change, change its `shape` tag too.
