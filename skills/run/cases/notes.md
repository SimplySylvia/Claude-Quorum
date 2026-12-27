<!-- A case of skills/run/SKILL.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# A note typed during a run

Section 3, **A message typed during a run is a note**, says which messages are notes.

To save a note, read the heading's values with commands that hold no part of the message:
`date '+%Y-%m-%d %H:%M'`, `quorum-state --task <slug> get status` and `quorum-state --task <slug> get round` (`0`
before the first review round). With no `.tasks/<slug>/notes.md`, Write it in this shape:

```markdown
# Notes

## Notes

### <YYYY-MM-DD HH:MM> · <status> · round <round>

> <the message, word for word>
```

With a file, Read it and Edit it so that the note goes in as the last `###` entry inside `## Notes`. When a
`## Sent with Change the spec` heading exists, the Edit's old_string is the first such heading line, and the new
entry goes just above it. Otherwise the new entry goes after the last entry, at the end of the file (the Edit's
old_string is the last entry, from its `###` line to the end of the file). Save it with the Write or Edit tool
only: the message goes in word for word, each line as `> ` (an empty line as `>`), and never in `echo`, a heredoc
or a redirect. A saved note is never edited or reworded. When the Write or Edit fails, say so in one line and give
no `Noted` reply.

Then reply with one line, `✓ **Noted** · <who> reads it <when>`, naming the next agent the run expects to start with
the note in its prompt, read from the loop's row and the stage's steps: for example `✓ **Noted** · the planner reads
it next`, `✓ **Noted** · the builder reads it before step 2` or `✓ **Noted** · the builder reads it with the fixes
from round 2`. Never name an agent already running: its prompt is fixed.
Never name `quorum:blind-user`, which never reads notes: when the blind user is next, name the first agent after it
that reads them. When no further agent that reads notes will start, say who does: `✓ **Noted** · it waits for
your review`.
Between a `Change the spec` answer and the halt (below), no agent will start, so a note saved then gets
this reply instead, and is not judged for the spec-change question: `◆ **Noted, but it won't carry over** · the task
is stopping for a new design. Say it again there.`

**A note that would change the spec.** After the reply, judge whether the note adds, drops or contradicts an
`rd.md` requirement or an `eval.md` row. Only then, say so in one line, such as `◆ **That would change requirement 2** ·
you asked for quotes only where they're needed`, naming what the user agreed to in plain words (a row is `check <n>`).
Then save it (`quorum-state --task <slug> wait note '<question>'`) and ask at once, before you start the next agent: `Keep as a note` (the agreed requirement wins) or `Change the spec`
(the build stops and is planned again). Ask with AskUserQuestion where it's offered, worded as
`<plugin root>/skills/pipeline-laws/asking.md` says, and as a numbered plain-text question otherwise.
Never decide alone, and never ask on a note you don't judge to change the spec. No step writes a note's text into
`rd.md` or `eval.md`.
- `Keep as a note`, or no answer, leaves the note in `## Notes`: the spec wins, and the run goes on. No answer is a
  dismissed dialog, a failed call, or a result with `afkTimeoutMs` or `followUp` set, as `skills/plan/steps.md`'s
  **No answer.** reads it. A `followUp` result's text is then sorted as any other message. `--yes` never answers
  this question.
- While the plain-text question is open, a message that picks neither choice is sorted as section 3 says,
  and what it is decides the question:
  - A question about the run: answer it, save nothing, and ask the spec-change question again. It stays open.
  - A message saved as a note (one that steers, or both asks and steers): it closes the question as no answer, so
    the first note stays a steer. The new note gets its `Noted` reply and is judged next.
  - A request to stop: it closes the question as no answer, and the run stops as section 4 says.
  - An empty message is ignored, and the question stays open.
- `Change the spec` runs these, in this order:
  1. Edit `notes.md` to move the entry from `## Notes` to the `## Sent with Change the spec, <YYYY-MM-DD>` section
     at the end of the file, with the date from `date '+%Y-%m-%d'`. When today's section exists, add the entry
     under it; otherwise start that section at the end of the file.
  2. Write `.tasks/<slug>/tmp/post-mortem.md`: a `## Post-mortem` block that quotes the note, names what it
     changes, and offers two redesign options in the shape `skills/review-loop/steps.md` section 5 gives, the
     spec changed as the note asks or the spec as it stands. Log it
     with `quorum-state --task <slug> log < .tasks/<slug>/tmp/post-mortem.md`, so no command line holds the note.
  3. `quorum-state --task <slug> set status HALTED`.
  4. `quorum-active-task --clear`.
  5. `quorum-run leave <session>`.
  6. Tell the user to type `/quorum:spec-and-eval --redesign <slug>`, and end with section 4's stop card.

  When an agent you started is still running, do 1 and 2 at once and start no other agent. Do 3 to 6 once each
  running agent hands back and its report is checked. A note saved in that wait gets the halting reply (above).
