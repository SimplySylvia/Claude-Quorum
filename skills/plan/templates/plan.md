# Plan: {{TITLE}}

- **Slug:** `{{SLUG}}`
- **Risk tier:** {{RISK}}
- **Approach:** <!-- One or two sentences, and the research option it follows, if there was research. -->

## At a glance
<!-- Every question only the user can answer goes here, one Decide line each with your recommended answer, and
     nowhere else (not under Risks and open questions). Write "- **Decide:** none" when there are none, never beside
     another Decide line. The step list, checks changes and top risks are read from their own sections, so don't
     repeat them here. -->
- **Decide:** <question> (recommended: <answer>)

## Steps
<!-- In the order the builder should do them. One step per change; each names its files and requirements. A plan of
     4 or more steps is built a step at a time, so each step must leave the checks passing and stand on its own.
     End a step's line with "· mechanical" when it copies a named pattern or changes one fully specified file.
     Write a file the step deletes as `path` (delete), the marker outside the backticks and before "· requirements:".
     Every line of a step, its fences and the lines inside them included, is indented under its numbered line: the
     step ends at its first unindented line. Why, Depends on and Commit are required; the other fields are optional
     and are left out when they say nothing. -->
1. **<what changes>** — `path/to/file`, `path/to/old` (delete) · requirements: 1, 2
   - Why: <the constraint behind this step> <!-- required: one sentence -->
   - Depends on: none <!-- required: exactly "none", "step N" or "steps N, M", naming earlier steps -->
   - Reuses: `path:line` <!-- the existing helper, component, or pattern; or "new: <why nothing existing fits>" -->
   - Convention: <!-- the rule or precedent this follows, if a choice depends on one -->
   - Trade-off: <!-- optional: what this choice gives up, and why that's acceptable -->
   - Commit: <the step's commit subject> <!-- required -->
     <!-- A build of four or more steps commits each step under this subject. An unsliced build makes a single
          commit, and that isn't a deviation. -->
   - Kind: backend <!-- optional: one or more kinds, comma-separated -->
     <!-- Core kinds: frontend, backend, data, tests, build, infra, ci, docs, changelog. Plugin kinds: agents,
          skills, hooks, scripts. Name another kind when none of these fits. In a step with a Kind: list, a file's
          own name or folder picks among the listed kinds. -->
   - Sketch: <!-- optional: a fenced block with a language, at most 15 lines, where it makes the step clearer -->
     ```ts
     export function exportRows(rows: Row[]): string
     ```
   - Diff: `path/to/file` <!-- optional: a fenced diff block, at most 15 lines -->
     ```diff
      unchanged context line
     -old line
     +new line
     ```

## Tests
<!-- One row per test the test rule calls for that eval.md doesn't already check; its last cell names the change that
     would fail it. -->
| Requirement | Test (file and name) | What it asserts | Why it fails without the change, and the change that would fail it |
|---|---|---|---|
| 1 | | | |

## Docs
<!-- Each **Docs:** requirement, and each doc this change will make wrong. "None" with the reason if there are none. -->
- `path/to/doc.md` (section): <!-- what it will say -->

## Accessibility
<!-- UI work only; otherwise "Not applicable (no UI change)". One line per new or changed element. -->
- <!-- element: native element or role · label · keyboard · focus · how changes are announced -->

## Lessons
<!-- From history.md and REVIEW.md section 6: each earlier failure or learned rule that this change could repeat,
     and the step that keeps it from happening. "None apply" if none do. -->
- None apply

## Checks changes
<!-- Files the Stop hook's checks depend on that this change must edit: .claude/hooks/verify-completion.sh, CI
     workflows, and test, lint, type-check, or format configs. While the task builds and is in review they're
     locked; approving this plan unlocks the ones listed here. "None" if there are none (the usual case). -->
- None

## Security
<!-- MEDIUM/HIGH work that takes input, crosses a trust boundary, or touches auth or data; otherwise "Not applicable". -->
- <!-- input or actor · what they may do · where the check happens -->

## Flow
<!-- Optional: delete this section when the change doesn't cross components. One edge per line,
     "- <node> -> <node>: <label>". The first time a node appears, its name is followed by "(<kind>, new|existing)"
     or "(<kind>, new|existing, step N)"; after that, by its name alone. -->
- web (frontend, new, step 1) -> api (backend, existing): POST /export

## Contract
<!-- Optional: delete this section when the change doesn't cross the frontend/backend boundary. The first line is
     "- **Endpoint:** <method> <path>", then one "- **<label> (frontend|backend|shared):** <text>" line per item. -->
- **Endpoint:** POST /export
- **Request (shared):** <!-- the fields and types both sides agree on --> …

## Requirement coverage
| Requirement | Steps | Tests, eval.md rows, or the rule that rules a test out |
|---|---|---|
| 1 | | |

## Risks and open questions
<!-- Risks only; questions for the user are Decide lines. Each bullet ends with the step it affects, "(step 1)", or
     the steps, "(steps 2, 3)". -->
- <risk> (step 1)

## Deviations
<!-- The builder adds a line here, with the reason, for anything it builds differently from this plan. -->

<!-- A revised plan adds a "## Changes in round <n>" section here, where n (2 or more) is the review round it goes
     to, given in the prompt; a later revision before that review adds to the same section. Each entry is a one-line
     bullet that starts with the step or steps it changed, or the section name for a change outside the steps, and
     ends with what it answers: the finding IDs, "user" for the user's decision or answer, or both. For example:
     - Step 3: reads the rows in one pass (answers A1, S1)
     - Tests: adds the empty-file case (answers user)
     - Steps 3, 4: share the parser (answers A1, user) -->
