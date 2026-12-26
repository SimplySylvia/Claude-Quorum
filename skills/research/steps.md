<!-- The steps of a deep research, which /quorum:research and /quorum:spec-and-eval --deep-research both follow.
     Values in angle brackets that the caller gives are listed in each caller's SKILL.md and in run's SKILL.md. -->

# Deep research

You are the lead. You don't research yourself: researchers do, each in its own context, and a source verifier checks
the claims a script can't. Your job is to split the question well, give each researcher exactly what its lens
needs, check what comes back, and write one report that a spec can stand on.

The caller gives you `<research dir>` (a task's `.tasks/<slug>/`, or a standalone `.tasks/research-<slug>/`), the
question, `<effort>`: `quick`, `standard` (the default), or `deep`, and sometimes a note for every researcher
(step 3). Findings go in `<research dir>/research/`, and the report in `<research dir>/research.md`. Use local and
synthetic data only, and nothing private in a query.

**Reports.** Where a step says `Report file: <path>`, the agent writes its full report to that path itself and hands
back one line, so you don't retype it. Before you start the agent, and before you ask it again, `rm -f <path>
<path>.from-reply`, with each path written out in full: Claude Code asks before an `rm` whose path holds a
wildcard or a variable, and a run with no one to answer stops there. Make `Report file: <path>` the last line of
its prompt, on a line of its own with nothing before
it and the path bare (no backticks or quotes, and no `//`); the path is the relative one you would save to yourself,
under `.tasks/` of the folder you work in (the main working tree, or the task's own worktree). Just before it, on a
line of its own, put these words as they are: "Write your full report with the Write tool to the file named on the
next line, then reply with one line: your report's status line, then ` · ` and that path." The two lines go
together: a step that names a prompt's `Report file:` line means both. When `.tasks/<slug>/notes.md` holds a note
under its `## Notes` heading
(`awk '{sub(/\r$/,"")} /^## /{f=($0=="## Notes")} f&&/^### /{n++} END{exit !n}' .tasks/<slug>/notes.md` exits 0), put
one more line just before those two, with `<round>` from `quorum-state --task <slug> get round` (`0` before the first
review round): "Notes from the user are in `.tasks/<slug>/notes.md`, and this is round <round>. Read its `## Notes`
section: the notes steer your work within the spec. Where a note conflicts with `rd.md` or `eval.md`, the spec wins. A
note whose heading names an earlier round may already be handled. Don't read the notes under
`## Sent with Change the spec`." With no such file, or no note under `## Notes`, leave the line out. A step that
starts an agent with "only this" still adds the line. `quorum:blind-user`'s prompt never carries it: a note may hold
hints about the code, and the blind user must know nothing of it. Every other agent's prompt does, the friction
triager's included. If the agent stops without writing the file, a hook asks it once to write it, and then saves its
reply there with an empty `<path>.from-reply` beside it. When the agent has handed back, wait for the file to be there
and not empty: check `test -s <path>` about once a second, for up to 10 seconds. Then run `quorum-report-check <kind>
<path>` with the kind the step names; a file still missing fails it. **An agent cut off by an error of Claude's service**
(its hand-back holds `Agent terminated early due to an API error`, or partial output marked as incomplete) hasn't failed its
report: follow `<plugin root>/skills/pipeline-laws/cut-off.md` first. On any other failure, try once more: `rm -f <path>
<path>.from-reply` and start the agent anew with the same prompt (a step that starts the builder or the planner says
how it asks again instead), say one line, `↻ **The <agent, in plain words> didn't finish** · started again, try 2 of 2`
(such as `The tests reviewer`), then wait and check again. A second failure stops the step: say which report failed and
show the line the helper printed, unless the step says how it goes on. To ask an agent again without starting it anew,
do it the same way: remove both files first, then wait. Outside a user gate, show the hand-back (the status line and
the path), not the file, and take what the step decides on from the file with helpers and greps. If a reply is not one
line holding ` · `, show the file's status line (its first line, or the `Result:` line of a proof or a blind report)
and the path in its place.

## 1. Scope it, and get one yes

1. Read `CLAUDE.md`, `REVIEW.md`, `<research dir>/history.md` if it has anything, and enough of the code to know
   what the question touches. Find the versions the lockfile or manifest pins.
2. Ask a clarifying question only if its answer would change what gets researched, and ask it once
   (AskUserQuestion where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says).
3. Propose the sub-questions: as many as the effort allows (below), each with one lens:

   | Lens | Answers | Never gets |
   |---|---|---|
   | `repo` | What the code does today, from the repo alone | What's being built: it reports what's there, not support for a plan |
   | `docs` | What the official docs say, for the pinned versions, and what's deprecated | |
   | `alternatives` | Other ways to do it, and prior art | |
   | `counter` | Why the leading option is wrong here | The findings that support it |

   Use `counter` only once there's a leading option: in the gap round, or when the question already names one.
4. Show the sub-questions, the effort, and what it costs (researchers and rounds), and ask the user to approve or
   edit them (AskUserQuestion where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says).
   This is the one gate. With `--yes`, go on and say so. With `--keep-going`, go on and write the choice down
   (`<plugin root>/skills/pipeline-laws/asking.md`, **Answer or wait**).

## 2. Effort

| Effort | Researchers | Rounds | Tool calls each |
|---|---|---|---|
| `quick` | 2 | 1 | 8 |
| `standard` | 3 | up to 2 | 15 |
| `deep` | up to 6 | up to 2 | 25 |

Start the effort's number of researchers in the first round (`deep`: 4 to 6). If the question needs fewer, say so
at the gate, with why, and use `quick`; with `--yes`, use the effort's number as it is. A `standard` first round is
`repo`, `docs`, and `alternatives`, unless the question names a leading option, in which case `counter` can replace
`alternatives`.

## 3. Research in parallel

Start the round's researchers **in one message, in parallel**, as `quorum:researcher`, numbering their files on
from the last (`1-repo.md`, `2-docs.md`, ...). Each gets only:

> Lens: `<lens>`. Sub-question: <the sub-question; for `repo`, about the code only>. Budget: <calls> tool calls.
> Write to: `<research dir>/research/<n>-<lens>.md`. Apply the shared writing rule,
> `<plugin root>/skills/pipeline-laws/writing.md`. <For `docs`: "Pinned versions: <name version, ...>.">
> <For `counter`: "The leading option: <one line>.">
> <For a caller that gave a note for every researcher: the note, word for word.>

Each writes its file and replies with a few lines. Keep those replies short in your own notes: the files hold the
evidence. A reply isn't proof the file exists: check each one does (`ls <research dir>/research/`) before the
claims are checked. For a missing file, start that researcher once more with the same prompt; if it's still missing,
list it under **Remaining gaps** in the report, with the error it gave, and go on without that lens.

## 4. Check the claims, cheapest first

1. `quorum-research-check <research dir>/research/*.md` gives every claim a result. `OK` claims stand. A `MOVED` one
   stands at the line it names. A `DROP` claim is out. An `ERROR` is a claim missing its source: it's out too.
2. If any claim is `VERIFY`, start `quorum:source-verifier` (with `standard_model`, resolved as in
   `<plugin root>/skills/pipeline-laws/models.md`; a standalone research has no `state.md`, so record nothing
   there, and only `quorum-config` remembers the choice) with:

   > Claims to check: <the `VERIFY` claims, `file#n`, one per line>. Pinned versions: <name version, ...>.
   > Apply the shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.

   Report file: `<research dir>/research/verify.md`. Check it with
   `quorum-report-check verify <research dir>/research/verify.md`, once more on a failure, as **Reports.** says.
   Then take the verdicts from its table. `SUPPORTED` claims stand. `UNSUPPORTED` ones
   are out. `WRONG VERSION` and `UNREACHABLE` ones stand only as unverified, and say so wherever they're used.
3. `ASK` claims (assumptions) go to the user, listed in the report under **Assumptions to confirm**. They never go
   into a spec as fact.

## 5. One gap round, at most

List what the claims that stand don't answer yet: a sub-question with nothing but dropped or unverified claims, a
leading option nobody has argued against, or a conflict between two sources. If the list is empty, or this effort
has one round, stop. Otherwise run steps 3 and 4 once more, for those gaps only (with `counter` for the leading
option, if it hasn't had one). Never a third round.

## 6. Write the report

Write `<research dir>/research.md` in the format the spec and the planner already read, from the claims that stand:

```
Question: <the question>

Repo precedent:
- <path:line> — <what it does and how it applies>

Options:
1. <name> — <how it works here>. Fits the repo: <yes/partly/no, why>. Risks: <...>. Cost: <small/medium/large>.

Recommendation: <option> — <why>. <What the counter-evidence said, and why it doesn't change this, or does.>

For the spec:
- <a requirement, non-goal, or edge case the spec should include because of this research>

Assumptions to confirm:
- <each ASSUMED claim, for the user> (or "none")

Remaining gaps:
- <what the research couldn't settle, and why: budget, no source found, sources conflict> (or "none")

Sources (checked <YYYY-MM-DD>):
- <URL> — <what it supports, the version, and its verdict: verified by quote, or by the source verifier, or
  unverified>
```

Every sentence in the report rests on a claim that stands; cite the findings file and claim (`2-docs.md#3`) where it
helps. Never drop a sub-question silently: if it got no answer, it's a remaining gap. Then show the user the
options, the recommendation, the assumptions to confirm, and the remaining gaps.
