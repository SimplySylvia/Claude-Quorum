# An agent that was cut off

Claude's service can fail while an agent works. The agent then ends before it wrote its report, and that says nothing about
the agent or its work. So a cut-off isn't a failed report: it has its own tries, and they don't use up the one more try the
**Reports.** rule gives a bad report.

**Is it a cut-off?** Yes when the hand-back holds `Agent terminated early due to an API error`, or when it is partial output
that Claude Code marks as incomplete after a rate limit, an overload or a server error. An agent that ended by itself, with a
wrong report or none, isn't cut off: go on with the **Reports.** rule.

**A usage limit** (the message says a session, weekly or model limit was hit, or that credits ran out) doesn't pass in
minutes. Don't try again. Stop the step, leave the task's status as it is, say which limit it was and when it resets when the
message says so, and that `/quorum:run` goes on from here.

**A failed sign-in or a model that isn't available** needs the user. Don't try again: stop the step and show the message.

**Anything else** (overloaded, 5xx, a rate limit, a lost connection): try up to 3 more times for each agent.

1. Say one line: `↻ **The <agent, in plain words> was cut off** · Claude's service failed · trying again in 30 seconds, 1 of 3`.
2. Wait 30 seconds before the first try, 2 minutes before the second and 5 minutes before the third: one background Bash
   call, `sleep <seconds>`, and go on when it ends. Agents that work in parallel with this one aren't affected, and several
   that were cut off together share one wait.
3. Start the agent again as its step says, after `rm -f <path> <path>.from-reply`. Where you can message a stopped agent,
   continue it instead of starting a new one: it keeps what it had read.
4. **The builder** leaves its work in the tree. Before you start it again, run `git status --porcelain` where the task's code
   is, and add to its prompt: "An earlier run of this step was cut off. These paths hold its uncommitted work: <the paths>.
   Read it before you build. Finish it or redo it, and don't assume that it is right or complete." With nothing uncommitted,
   leave that out.

After the third try, stop the step: say that Claude's service kept failing, show the last message, leave the status as it is,
and say that `/quorum:run` goes on from here.
