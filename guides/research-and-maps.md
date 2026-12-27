# Research and maps: before a task

[← Back to the README](../README.md)

## Researching before you build

`/quorum:research <question>` decides what the task is: whether it's worth doing, and which way. For example, "is it
worth caching the parsed data, and how?" It writes only the research, in `.tasks/research-<slug>/`, never a task.

1. **One gate.** It proposes 2 to 6 sub-questions, each with a lens. You approve or edit them.

   | Lens | Looks at |
   |---|---|
   | repo precedent | What the code does today. This researcher isn't told what's being built. |
   | official docs | The versions the lockfile pins, with a deprecation check. |
   | alternatives and prior art | Other ways to do it. |
   | counter-evidence | The case against the leading option, without seeing what supports it. |

2. **Researchers in parallel:** 2, 3, or up to 6, by `--effort quick|standard|deep`, which also sets their
   tool-call budget. Each writes its findings to its own file. For runtime questions, it first asks which connected
   tools (an observability server, logs, a profiler) to gather evidence from.
3. **Every claim carries its evidence.**

   | Tag | Carries |
   |---|---|
   | `VERIFIED` | `path:line @ sha` and the line's text |
   | `CITED` | The quote, the URL, the date, and the version |
   | `ASSUMED` | Nothing: it comes to you, never into a spec as fact. It offers to settle these in one round. |

   `quorum-research-check` re-finds every repo quote and drops a claim whose quote is gone. The `source-verifier`
   reopens the pages a decision rests on, and claims with numbers or no quote. It drops what the page doesn't say,
   and flags docs for the wrong version.
4. **One gap round at most**, then the report: options and a recommendation, plus **Viability**, **Candidate
   tasks**, **Assumptions to confirm**, and **Remaining gaps**.
5. **Starting a task from it.** `/quorum:spec-and-eval --from-research <slug> <n>` starts a task from a candidate,
   research done. When the candidates are many and depend on each other, it suggests a map.

**Inside a task,** `--deep-research [quick|standard|deep]` on `/quorum:spec-and-eval` or `/quorum:run` researches
this way instead of the single researcher. It's opt-in. `state.md` records whether it changed a decision
(`research_decision`).

## Mapping a large effort

Some work is too big for one task, and the way to it isn't clear yet: a new subsystem, a migration, a product area.
A spec written that early rests on guesses. `/quorum:map` settles the decisions first, in `.tasks/map-<slug>/`, then
hands them off as tasks. The idea comes from Matt Pocock's
[wayfinder](https://github.com/mattpocock/skills/blob/main/skills/engineering/wayfinder/SKILL.md) skill.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/map-flow-dark.svg">
    <img src="../assets/map-flow-light.svg" alt="From a problem to merged code: five steps. Chart it with /quorum:map, decide one ticket per session, hand off tasks.md for review and your approval, build each task with /quorum:run --map, and learn with /quorum:retro. A map session plans only: a hook blocks it from changing the code." width="880">
  </picture>
</p>

```
/quorum:map Let regional managers run their own weekly reports, with trends and alerts   # chart it
/quorum:map regional-reporting            # resolve the next decision with you, one per session
/quorum:run --map regional-reporting      # once it's cleared: the next ready task, through every stage
```

1. **Chart it.** It grills you for the **destination** (one or two concrete lines) and what's out of scope, then
   breadth-first across everything the destination touches. It charts:
   - **Tickets**, at most 8 at first. Each is a question with a type, and lists the tickets it waits on.

     | Type | Resolved by |
     |---|---|
     | `grilling` | You, talking it through |
     | `research` | A `researcher`, started at once, in parallel |
     | `prototype` | You, reacting to a throwaway HTML file |
     | `task` | Work outside the repo that must come first, like getting access |

   - **Not yet specified:** questions it sees coming but can't phrase yet. They become tickets as answers clear the
     way, so the map doesn't go stale.
   - **Out of scope:** work beyond the destination. It never comes back as a ticket.

   If nothing is unclear, it says the effort fits one task and points you to `/quorum:spec-and-eval`.
2. **Work through it.** Each `/quorum:map <slug>` claims the first ticket on the **frontier** (open, and waiting on
   nothing still open) and resolves it with you. It adds one line to **Decisions so far**, turns the sharper
   questions into new tickets, and stops. One ticket per session keeps each decision in a clear context. `--revise`
   reopens a wrong decision and lists the decisions that rested on it.
3. **Hand it off.** With nothing left to decide, it writes `tasks.md`: vertical slices, each one pull request, with
   its tier, the tasks it waits on, and the decisions it rests on. It's reviewed (below), then you approve it.
4. **Build it.** `/quorum:run --map <slug>` takes the next task whose blockers have merged through every stage.
   With none left, it can build one on a finished task that only waits for your review. When that task ends or waits for you, the run goes on with the next ready one ([how](running-a-task.md#when-a-task-waits)).
   `/quorum:spec-and-eval --from-map <slug> <n>` starts one by number. The spec saves the map's decisions to
   `decisions.md` and writes them into the requirements and non-goals, without asking again. The spec reviewers and
   the planner read them too.

**Quorum's agents back up each decision, and none of them makes it:**

| When | Agent | What it does |
|---|---|---|
| Research ticket | `researcher`; a deep research for a weighty one (a new dependency, an architecture choice, something security rests on) | Finds the facts; deep research checks claims against sources |
| Grilling question about the code or a dependency | `researcher`, facts only | What the code does, what the pinned docs say, the constraints; no recommendation |
| Before a decision is recorded | `spec-reviewer`'s Feasibility Critic | Checks it against the code and earlier decisions. A problem comes back to you once; your answer stands. |
| Task breakdown, before you approve | Map-mode reviewers, then the voter | Architecture: real vertical slices, true blocking edges. Patterns: nothing rebuilds what the repo has. Security (HIGH): nothing exposed before the task that guards it merges. Kept findings come with a recommended fix. |

**A map plans and never builds.** Its tickets are questions, and a hook blocks a map session from changing the repo
(see [Guardrails](guardrails.md)). Also:

- Only you can answer a `grilling` or `prototype` ticket: `quorum-map resolve` refuses one the agent answered.
- A task starts only once the tasks it waits on have **merged**, since its branch starts from the default branch.
- Two sessions can build one map side by side. Each takes its task before it writes the spec, so they never start the
  same one. A task goes back when its session ends without starting it, or after a day.
- `quorum-map --map <slug> tasks` shows which tasks have started, merged, are taken, or are ready.
- `quorum-map check` finds a broken map: a cycle, a ticket with no question, or a decision missing from the index.
