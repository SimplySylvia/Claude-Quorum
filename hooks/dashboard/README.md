# The dashboard

The rail above the prompt, the Quorum, Plan, Agents and Files tabs, and the cards drawn for a `/clear` offer and a
stopped run. It is a hooks module: TypeScript that runs inside Claude Code, with no Node or DOM. `hooks/hooks.json`
loads `register.tsx`, which only adds the hooks of the files below. A file imports from its own folder and from the
folders above it in this table, never from one below.

| Folder | Its job |
|---|---|
| [`model/`](model/README.md) | Works things out from text and values. Never touches the engine (`$`) |
| [`state/`](state/README.md) | What the dashboard remembers, in the session's state or in memory |
| [`read/`](read/README.md) | Reads `.tasks/` and git's own files into those values |
| [`act/`](act/README.md) | Does things: refreshes, opens tabs, runs git and `gh`, saves a note, announces |
| [`draw/`](draw/README.md) | Draws the rail, the panes and the cards |
| [`events/`](events/README.md) | Hears what happens in the session and says what to do about it |

Rules the validator (`claude plugin validate --strict .`) holds this code to:

- It follows `$` into another file only through a `function` declaration, never a `const` arrow function.
- An atom is read and changed only in the file that declares it, `state/atoms.ts`; other files call its functions.
- An `on(...)` call spells its event's name as text, and is given a function written there.
- `quorum-dashboard`, the command's name, is a `const` of the file that adds it, so the validator can list it.

The tests are in `tests/dashboard/`. How to try a change is in [`CONTRIBUTING.md`](../../CONTRIBUTING.md).
