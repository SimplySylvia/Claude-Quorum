<!-- Three rules every stage follows. The stages' steps point here, so one copy is read once in a session. Values in angle
     brackets are the ones the steps use. -->

# Rules the stages share

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

**One call for helpers in a row.** Each Bash call carries the whole conversation, so make few. When a step has you run
several `quorum-` helpers one after another, and you don't need to read one's output before you write the next, run
them in one Bash call, joined with `&&`: for example every `quorum-state push pending_findings`, then the
`quorum-state set status` after them. Keep a call of its own for a helper whose exit code decides what you do next. In
a task's own worktree, run one command per call, as **Worktree.** says.

**Reports.** Where a step says `Report file: <path>`, the agent writes its full report to that path itself and hands
back one line, so you don't retype it. Before you start the agent, and before you ask it again, run
`quorum-report-check --clear <path>`: it removes the file and what the hooks left beside it. Make `Report file:
<path>` the last line of its prompt, on a line of its own with nothing before it and the path bare (no backticks or
quotes, and no `//`); the path is the relative one you would save to yourself, under `.tasks/` of the folder you work
in (the main working tree, or the task's own worktree). Just before it, on a line of its own, put these words as they
are: "Write your full report with the Write tool to the file named on the next line, then reply with one line: your
report's status line, then ` · ` and that path." The two lines go together: a step that names a prompt's `Report
file:` line means both. When `.tasks/<slug>/notes.md` holds a note under its `## Notes` heading (`awk '{sub(/\r$/,"")}
/^## /{f=($0=="## Notes")} f&&/^### /{n++} END{exit !n}' .tasks/<slug>/notes.md` exits 0), put one more line just
before those two, with `<round>` from `quorum-state --task <slug> get round` (`0` before the first review round):
"Notes from the user are in `.tasks/<slug>/notes.md`, and this is round <round>. Read its `## Notes` section: the
notes steer your work within the spec. Where a note conflicts with `rd.md` or `eval.md`, the spec wins. A note whose
heading names an earlier round may already be handled. Don't read the notes under `## Sent with Change the spec`."
With no such file, or no note under `## Notes`, leave the line out. A step that starts an agent with "only this" still
adds the line. `quorum:blind-user`'s prompt never carries it: a note may hold hints about the code, and the blind user
must know nothing of it. Every other agent's prompt does, the friction triager's included. If the agent stops without
writing the file, a hook asks it once to write it, and then saves its reply there with an empty `<path>.from-reply`
beside it. When the agent has handed back, run `quorum-report-check --wait <kind> <path>`: it waits up to 10 seconds
for the file, then checks it, with the kind the step names; a file still missing fails it. **An agent cut off by an
error of Claude's service** (its hand-back holds `Agent terminated early due to an API error`, or partial output
marked as incomplete) hasn't failed its report: follow `<plugin root>/skills/pipeline-laws/cut-off.md` first. On any
other failure, try once more: clear the file and start the agent anew with the same prompt (a step that starts the
builder or the planner says how it asks again instead), say one line, `↻ **The <agent, in plain words> didn't finish**
· started again, try 2 of 2` (such as `The tests reviewer`), then wait and check again. A second failure stops the
step: say which report failed and show the line the helper printed, unless the step says how it goes on. To ask an
agent again without starting it anew, do it the same way: clear the file first, then wait. Outside a user gate, show
the hand-back (the status line and the path), not the file, and take what the step decides on from the file with
helpers and greps. If a reply is not one line holding ` · `, show the file's status line (its first line, or the
`Result:` line of a proof or a blind report) and the path in its place.
