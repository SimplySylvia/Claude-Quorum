<!-- The steps of /quorum:review-loop, which /quorum:run follows too. Values in angle brackets that the caller
     gives (the plugin root, the arguments, and the plugin's settings) are listed in SKILL.md and run's SKILL.md. -->

# Review loop

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

You are the orchestrator. You don't review or fix code yourself: reviewers review, the voter votes, the builder
fixes. Your job is to give each of them exactly the right inputs, keep the record, and stop when the rules say.

Work on the active task (`quorum-active-task --adopt --by /quorum:review-loop`) from the repo root. When it prints
a line on stderr, say that line to the user. Use `quorum-state`, `quorum-branch`, `quorum-findings`, and
`quorum-files` (on your PATH) for state, ranges, counting, and the task's file list; never hand-edit `state.md`
frontmatter.

**Worktree.** If `quorum-state get worktree` prints a path and `quorum-active-task --code` prints another, the
task's code is in its own git worktree: call `EnterWorktree` with that `path` first, so you and the agents you start
work there. In a worktree, run one simple command per Bash call, with no `&&`, pipes into `bash` or `python`, or
variables in a git command: Claude Code refuses a command it can't show stays inside the worktree.

Don't run git commands that change the working tree, index, or history here (`stash`, `reset`, `checkout`, `commit`,
`rebase`); agents make the commits. Read-only git (`diff`, `log`, `status`, `show`) is fine.
Settings: `max_rounds` = <max_rounds>, `nit_cap` = <nit_cap>.

Keep each round's files in `.tasks/<slug>/review/round-<N>/`.

**Unfinished reviews.** First run `quorum-reviews heal <session>`. It marks any `/quorum:review` this session left
unfinished as `INTERRUPTED`, and removes a `--fix` marker it left, which would otherwise point this task's builder
at the review. If it prints ids, mention them in one line.

**Models.** Before the first reviewer, resolve the task's model choices as in
`<plugin root>/skills/pipeline-laws/models.md` (configured defaults: `reviewer_model` = <reviewer_model>, `standard_model` = <standard_model>, `worker_model` = <worker_model>,
`helper_model` = <helper_model>, `model_overrides` = <model_overrides>) (`--models` in
`<arguments>` asks again). Start each reviewer with its group's value: the code reviewers and the voter with
`reviewer_model`, the docs and accessibility auditors with `standard_model`. Start the builder as section 4
says. The prover runs on the session's model.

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

## 0. Preconditions

- Status (`quorum-state get status`) must be `BUILDING` or `IN_REVIEW`. Otherwise say which command comes next
  (`pipeline-laws` has the stage map) and stop.
- `base_sha` must be set and the working tree clean (`git status --porcelain --untracked-files=no` empty). If not,
  say so and stop.
- **A left-over blind marker.** If `.tasks/<slug>/.blind-mode-active` is there, a blind test of this task was cut
  off: `rm -f .tasks/<slug>/.blind-mode-active`, stop any server it left running, and say so in one line. While it
  is there the source guard keeps this session and its agents from reading the code. If you know a blind test of
  this task is running in another session right now, leave the marker and stop instead: two stages can't work on one
  task at once.

## 1. Pending findings first

If `quorum-state get pending_findings` lists anything (from `/quorum:blind-test`, the early run or the later one),
fix those before reviewing:

1. Write the items, one per block, to `.tasks/<slug>/review/pending-<n>.md`. These come from the running app, so they
   have no `file:line`; don't run `quorum-findings check` on them. The builder finds the cause.
2. `quorum-branch record` (so the next review sees only the builder's changes), but only when
   `quorum-state get round` is above 0. At round 0 the findings come from the early blind test and nothing has been
   reviewed yet: record nothing, so round 1 reviews `base_sha..HEAD`, the build and this fix together.
3. Start the builder (step 4 below) with that file as its findings. Then `quorum-state clear pending_findings`.

## 2. Each round

Let N = `quorum-state get round` + 1. When `quorum-state get last_fix` is `review` or `blind`, this round is **the
check round** of step 5: it runs whatever max_rounds says, with the reviewers step 5 names. Otherwise, if
N > max_rounds, go to step 5.

1. `quorum-state set round N` and `quorum-state set status IN_REVIEW`, then `quorum-files record`. If the record
   prints a line to stderr, add it to the round's log block (sub-step 6).
   **Still a small change?** When `quorum-state get small_visible` is `true`, run
   `quorum-risky check --since <base_sha>`. On exit 0, go on. On any other exit it isn't a small change after all:
   `quorum-state set risk MEDIUM`, `quorum-state set fast false`, `quorum-state clear small_visible`, then log a block
   `## Not a small change` with what the check printed, and tell the user in one line which risky path it touched. This
   round and every later stage then treat the task as MEDIUM, the blind test included. If rounds have already run, this
   one reviews everything: use `RANGE=<base_sha>..HEAD` and the table's own When rules, as at round 1. With no
   `plan.md`, use the fast path's prompt for every reviewer.
2. Unless sub-step 1 set it, `RANGE=$(quorum-branch range)`. If `git diff --quiet $RANGE` (nothing new to review) and
   N > 1, the previous round's findings were not fixed; treat that as a failed round.
3. **Start the reviewers in one message, in parallel** (they must not see each other or you). Risk tier from
   `quorum-state get risk`, changed files from `git diff --name-only <RANGE>`:

   | Reviewer | Persona or mode | When | Saved as |
   |---|---|---|---|
   | `quorum:code-reviewer` | **Logic & Edge-Case Hunter** | always, and the only one on the fast path | `logic.md` |
   | `quorum:code-reviewer` | **Architecture, Security & Drift Hunter** | MEDIUM, HIGH | `architecture.md` |
   | `quorum:docs-auditor` | (none) | any tier when the range changes a docs path (defined in the Test Adequacy Hunter row below) | `docs.md` |
   | `quorum:code-reviewer` | **Test Adequacy Hunter** | MEDIUM, HIGH: the range changes a test path (paths with `test`, `spec`, `__tests__`, `e2e`, `cypress`), or any path that is not a docs path; LOW: the range changes a test path; never on the fast path. A docs path is a root `.md` file, or anything under the root's `changelog.d/`, `guides/` or `docs/` | `tests.md` |
   | `quorum:a11y-auditor` | mode **diff** | the range changes UI (markup, components, styles: for example `.tsx`, `.jsx`, `.vue`, `.svelte`, `.html`, `.css`) | `a11y.md` |

   **Rounds after the first.** On N > 1 the range holds only the last round's fix. How many review it depends on the
   task:

   - **LOW and MEDIUM: one reviewer first.** Start only the Logic & Edge-Case Hunter, with the **Answers** line below.
     When its file passes sub-step 4's check, run
     `quorum-findings scope <RANGE> logic.md 2>/dev/null | quorum-findings count IMPORTANT` in `round-<N>/`. At 0, it
     was the round's only reviewer: go on. At 1 or more, **the full panel comes back**: before any vote, start in one
     message every other reviewer whose own When rule in the table matches the range, and say in the chat, in one
     line, that the panel came back and why. Don't tell them what the first one found.
   - **HIGH, or a last round that kept a finding with a `Security:` line:** the Logic & Edge-Case Hunter; the Test
     Adequacy Hunter, when its own When rule matches the new range; and of the other three, only the ones that raised a
     finding the last round kept, since they're the ones who can say whether the fix answers it. Run
     `quorum-findings raised-by .tasks/<slug>/review/round-<N-1>/survivors.md .tasks/<slug>/review/round-<N-1>/architecture.md .tasks/<slug>/review/round-<N-1>/docs.md .tasks/<slug>/review/round-<N-1>/a11y.md`
     and start each reviewer it names whose own When rule also matches the new range. It names none when the last
     round's findings were all the two always-run hunters'.
   - **`survivors.md` of round N-1 isn't there** (an interrupted run): the table's own When rules, as at round 1.

   The **Answers** line goes at the end of the first bullet's prompt:

   > You are this round's only reviewer unless you find something important. The range answers the findings in
   > `.tasks/<slug>/review/round-<N-1>/survivors.md`: check that each `[IMPORTANT]` one is fixed, everywhere its
   > Pattern Category appears. Report one that isn't as `[IMPORTANT]`, citing the nearest line the range changes.

   Each gets only this, and its `Report file:` line from sub-step 4, with the notes line just before it when the
   **Reports.** rule adds one (fill in the values; leave out the persona line for the docs auditor), never your own
   notes or the builder's report:

   > Persona: <persona, or "Mode: diff" for the a11y auditor>. Task: `<slug>`. Review the diff range `<RANGE>`
   > (`git diff <RANGE>`) in this repo. Read `REVIEW.md` and `CLAUDE.md`. For the spec and the checks, run
   > `quorum-review-brief --task <slug> <RANGE>`; for the plan, `quorum-plan --task <slug> steps-in-range <RANGE>`.
   > Both keep only what this range touches: read `.tasks/<slug>/rd.md`, `.tasks/<slug>/eval.md` or
   > `.tasks/<slug>/plan.md` themselves when a brief leaves out something you need, or when the range changes a
   > file no printed step names. Check the change against the plan. This is round
   > <N> <for N > 1: "; earlier rounds already reviewed the rest of the branch, so review only these lines and
   > their immediate callers">. Apply the shared test rule, `<plugin root>/skills/pipeline-laws/tests.md`. Apply
   > the shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.

   A task on the fast path (`quorum-state get fast` is `true`) has no plan: start only the Logic & Edge-Case Hunter,
   and in its prompt replace the plan part with "There's no `plan.md` (fast path): check the change against
   `rd.md`".

4. Report file: `.tasks/<slug>/review/round-<N>/<file>`, one per reviewer, with `<file>` from the table.
   **Every reviewer must reply.** Check each reviewer's file with
   `quorum-report-check review .tasks/<slug>/review/round-<N>/<file>`. A file that fails didn't happen: start that
   reviewer once more with the same prompt, as **Reports.** says. If it fails again, stop the loop without
   converging: `quorum-state set round <N - 1>` (so the next run reviews this round again), `quorum-state log` a
   block `## Round <N> stopped` naming the reviewer and the line the helper printed, and tell the user. A round never
   converges with a reviewer missing.
   When all pass, make `candidates.md` in that folder from the saved files with a command, not from the replies:
   `awk 1 <the saved files, in the table's order> > candidates.md` (`awk 1`, not `cat`: a saved report may end without a
   newline).
5. **Scope, then vote.** In `round-<N>/`, `quorum-findings scope <RANGE> candidates.md > in-scope.md 2> out-of-scope.md`
   drops the findings whose line the range doesn't change (or that sit on a lint-ignore comment, when the range did
   not add or change that line), each with its reason, before the voter spends time on them. If `in-scope.md` holds
   no findings, there's nothing to vote on:
   `quorum-findings summary in-scope.md > survivors.md`, and go to step 6. Otherwise start `quorum:verifier-voter`
   with:

   > Task: `<slug>`. Candidate findings: `.tasks/<slug>/review/round-<N>/in-scope.md`. Read `REVIEW.md` and
   > `.tasks/<slug>/rd.md`, check each finding against the code, and vote. Apply the shared test rule,
   > `<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
   > `<plugin root>/skills/pipeline-laws/writing.md`.

   Report file: `.tasks/<slug>/review/round-<N>/votes.md` (it keeps the `## Dropped` lines, which `/quorum:codify-lesson`
   reads). Check it with `quorum-report-check review .tasks/<slug>/review/round-<N>/votes.md`; a second failure
   stops the loop as sub-step 4 does, naming the voter. Then
   `quorum-findings cap <nit_cap> votes.md > survivors.md`: the kept findings, with only the most confident nits. Run
   `quorum-findings check survivors.md`; if it fails, ask the voter once to fix the format.
6. **Log the round:** pipe a short block to `quorum-state log`:
   `## Round <N> (<RANGE>)`, the `quorum-findings summary` line, the Pattern Categories, the number of `DROP`
   lines in `votes.md`, and the number of lines in `out-of-scope.md`. Before you pipe the block, run
   `quorum-learned-rule cited <slug> --round <N>`. Each line it prints,
   `<round><TAB><KEEP|DROP><TAB><rule><TAB><finding>`, becomes one row after the block's `quorum-findings summary`
   line: `- round <round> · <kept|dropped> <finding> · learned rule: <rule>`. Show what
   `quorum-say --task <slug> round <N>` prints in the chat, as it is, in place of the voter's hand-back line, and the
   same rows right under it.
   When it prints nothing, add no row and no heading. A non-zero exit adds one line,
   `Learned-rule rows unavailable: <its stderr line>`, to the block and the chat, and the round goes on.
7. **Route:**
   - `quorum-findings count IMPORTANT survivors.md` is 0 → in the check round, first `quorum-state set last_fix
     <review-done or blind-done>`, for the value it holds. Then `quorum-state set status CONVERGED`, go to step 6.
   - This was the check round → step 5's **Halt**.
   - N >= max_rounds → go to step 5.
   - Otherwise `quorum-branch record`, start the builder (step 4) with `survivors.md`, show what
     `quorum-say --task <slug> fixed <N>` prints, as it is, then sub-step 8, then start round N+1.
8. **Offer a /clear between rounds.** This runs once step 4 is done with this round's builder: its commits are
   recorded and logged, `review/builder.md` is checked, and any dispute and the second pass are handled. It runs
   before round N+1's sub-step 1. It never runs after step 1's pending findings, on the `CONVERGED` or `HALTED`
   routes, or when step 4 stopped the loop.
   - Run `quorum-run saved <session>`. When it exits 0 and prints no `step` line (a run that keeps going), or prints a `yes`
     line, skip this sub-step and run no count.
   - Otherwise run `quorum-session requests --check --gate <clear_gate> <session>`. On any exit but 0, say nothing
     about it and start round N+1.
   - On exit 0, in a `/quorum:run` session, run `quorum-run offered <session>`. Then end the turn with the offer in
     `<plugin root>/skills/pipeline-laws/clear-offer.md`.
   - `<resume>` is a bare `/quorum:run` in a run, else a bare `/quorum:review-loop`. The task stays `IN_REVIEW` at
     round N.
   - **A Stop-hook block.** When the Stop hook blocks the turn that ended with this offer, say in one line that the
     offer is withdrawn and the round goes on. In a `/quorum:run` session, run `quorum-run stage <session>` once:
     `offered` lowered `stages` by one for a resume that now never runs, and this puts the count back. Then start
     round N+1. Leave the marker's `offered` line.

## 3. Hand-off rules

- Reviewers never see the builder's report; the builder never sees the reviewers' raw output, only the voter's
  survivors.
- Don't re-run reviewers on the same range in the same round to get a different answer.
- `[NIT]` and `[PRE-EXISTING]` findings never block. List them in the summary for the user.

## 4. Starting the builder

**Its model.** For pending findings (section 1) and for round 1's survivors, start it with `worker_model`. For
the survivors of round 2 or later, start it on the session's model (leave `model` out): the worker model has had
its try at the code these findings are about, and another round costs a whole panel. `model_overrides` naming
`builder` beats both. Asking the same builder again keeps the model it started on.

Start `quorum:builder` with:

> Task `<slug>`. Fix the `[IMPORTANT]` findings in `<findings file>` (run `quorum-findings important <file>`).
> Each has a Pattern Category: fix the cited line and every other instance of that pattern in the files this task
> touched (`git diff --name-only <base_sha>`). Check each against the code first, and dispute with evidence any
> that's wrong instead of fixing it. Run the checks and commit one fix commit. Categories:
> <`quorum-findings categories <file>`>. Apply the shared test rule, `<plugin root>/skills/pipeline-laws/tests.md`.
> Apply the shared writing rule, `<plugin root>/skills/pipeline-laws/writing.md`.

Report file: `.tasks/<slug>/review/builder.md`, which is `<path>` here. Before each start of the builder (for
pending findings, in each round, and after a dispute), and before asking it again, run
`rm -f <path> <path>.from-reply <path>.last-stop` with this path, then run `date +%s` and keep the second it prints,
then start or ask the builder.

The SubagentStop hook makes it pass `verify-completion.sh` before it hands back, and can send it back to work after a
first report, so the file may hold an earlier report for a moment. When the builder hands back, run
`quorum-files record` at once (its commits don't depend on the report), and log its commit list with
`quorum-state log`, plus the line the record printed to stderr, if it printed one. Then check about once a second,
for up to 10 seconds, until both hold: `<path>.last-stop` exists with a modification second (`stat -c %Y`, else
`stat -f %m`) no older than the second the builder was started or asked again, and the file's first line equals the
hand-back's status line (the reply up to its last ` · `, or its first line if it has none). Then run
`quorum-report-check build .tasks/<slug>/review/builder.md`. A file that never matches, or one that fails the check,
is a failed report: ask the same builder again, without starting it anew, to Write its report only, then wait and
check the same way. A second failure stops the loop: `quorum-state log` a block `## Round <N> stopped` naming the
builder's report and the line the helper printed, and tell the user. If the builder was fixing pending findings
(section 1), name the block `## Pending findings stopped` instead, since there is no round N yet. If
`quorum-state get round` is above 0 and the builder committed anything (`git log --oneline <the last round_shas
entry>..HEAD` prints a line; section 1's step 2 recorded that entry just before the builder started), also run
`quorum-state clear pending_findings` and name `pending-<n>.md` in the block: otherwise the next run would record its
commits as reviewed in section 1's step 2, and no reviewer would see them. The next round reviews them instead. At
round 0 leave `pending_findings` set: nothing was recorded, so round 1 reviews `base_sha..HEAD` with those commits in
it, and the next run has the builder fix the findings again first.

**Disputes.** If the builder's report lists findings under **Disputed**, make `round-<N>/disputed.md` from the saved
file, not from the reply: `disputed.md` is the **Disputed** section of `.tasks/<slug>/review/builder.md`. Then start
`quorum:verifier-voter`, with `reviewer_model`:

> Task: `<slug>`. The builder disputes these kept findings, with evidence: `.tasks/<slug>/review/round-<N>/disputed.md`.
> Read `REVIEW.md` and `.tasks/<slug>/rd.md`, check each finding and the builder's evidence against the code, and
> vote KEEP if the finding stands or DROP if the evidence shows it's wrong. Apply the shared test rule,
> `<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
> `<plugin root>/skills/pipeline-laws/writing.md`.

Report file: `.tasks/<slug>/review/round-<N>/disputes.md`. Check it with
`quorum-report-check review .tasks/<slug>/review/round-<N>/disputes.md`; a second failure stops the loop as step 2's
sub-step 4 does, naming the voter. Start the builder once more with the findings it kept ("The voter kept these after
your dispute: fix them, or say exactly what stops you. Apply the shared test rule,
`<plugin root>/skills/pipeline-laws/tests.md`. Apply the shared writing rule,
`<plugin root>/skills/pipeline-laws/writing.md`."); when it hands back, `quorum-files record` again, then wait for its
report and check it as above. The ones it dropped are disputes upheld: log how many with the round, and they count
toward lessons (step 7). The next round's reviewers still check the whole fix, so a wrong drop shows up again.

After the `quorum-report-check review ... disputes.md` check passes, run
`quorum-learned-rule cited <slug> --round <N> --disputes`. Log its rows with the round's dispute count, and show
them in the chat in the same row format and with the same nothing and non-zero rules as sub-step 6 of step 2, the
source of the format.

## 5. At the round cap

You come here when IMPORTANT findings survive round max_rounds, or when pending findings were just fixed and no round
is left to review that fix. A task gets one more fix, checked once, before it halts.

**When the task gets it.** All of these hold; otherwise go to **Halt**:

- `<stop_at_limit>` is not `true` (a value that reads as a placeholder is `false`), and the risk is not HIGH;
- `quorum-state get last_fix` prints nothing: a task gets this fix once;
- coming from a round, no IMPORTANT finding in its `survivors.md` has a `Security:` line, and
  `quorum-findings raised-by <survivors.md> <the round's a11y.md>`, when that file is there, prints nothing.

**The last fix.**

1. Coming from a round, `quorum-branch record`. Then `quorum-state set last_fix review`.
2. `quorum-state log` a block that starts with the heading `## Default taken` and this line, as it is written here:
   `- default: last-fix · from: review · fixing: <n> · saved: 0`, with `<n>` the number of IMPORTANT findings, or of
   pending findings. Under it, name each finding. Say in the chat, in one line, that you carried on instead of stopping.
3. Coming from a round, start the builder (step 4) with its `survivors.md`. Pending findings are already fixed.
4. Go to step 2 for the check round.

**The check round.** It reviews only that fix, in place of the reviewer table and its later-round rule: the Logic &
Edge-Case Hunter, with the **Answers** line when `last_fix` is `review`; and the docs auditor too when it is `blind`. The
full panel doesn't come back: an important finding here goes to **Halt**.

If the range is empty because the run was cut off before the builder committed, start the builder first: with round
N-1's `survivors.md` for `review`, or the newest `review/pending-<n>.md` for `blind`. An empty range after that goes
to **Halt**.

**Halt.** Line patching has failed. Set `quorum-state set status HALTED`,
then `quorum-active-task --clear`, and `quorum-state log` a post-mortem, a block starting with the heading
`## Post-mortem` (later tasks' plans read it, through `quorum-lessons history`):

- **What kept failing:** the Pattern Categories that survived, and the rounds they appeared in.
- **Why patches didn't converge:** your reading of the root cause (for example a design that can't satisfy two
  requirements at once).
- **Two redesign options**, each in this shape, so the stop card and the dashboard can list them:

  ```markdown
  ### Option 1: <the idea in at most 8 plain words>
  <what changes, in a sentence or two>
  - **Risk:** <low, medium or high>
  - **Adds:** <what it costs, such as `1 step` or `a new plan`>
  - **Keeps:** <what stays, such as `everything built` or `2 of 4 steps`>
  ```

Tell the user to pick one and run `/quorum:spec-and-eval --redesign <slug>`. Then suggest lessons (step 7).

## 6. CONVERGED

- **MEDIUM or HIGH:** say the review loop converged after N rounds, and, when `quorum-state get last_fix` prints
  anything, that it took the last fix and what that fixed. List the non-blocking findings and any
  "Needs a human" items, suggest lessons (step 7), and say that the next step is `/quorum:blind-test`.
- **LOW:** print the **Stage 8 summary** below, then `quorum-state set status READY` and
  `quorum-active-task --clear`.

### Stage 8 summary

1. **Verification proof:** first run `quorum-validate --task <slug> approved` and show what it prints. It compares the
   spec's requirements and checks with the ones approved. On exit 1 they changed without the user unlocking them: stop
   before the prover, and ask the user to choose. To keep the change, they run
   `! quorum-state --task <slug> push unlocked .tasks/<slug>/<the file>` themselves; to undo it, they copy the file back
   from `.tasks/<slug>/approved/`. Never do either for them. Then start `quorum:prover` with:

   > Final proof. Task `<slug>`. Base commit `<quorum-state get base_sha>`. Run
   > `quorum-checks --task <slug> --reuse <--full or --changed>` and every row in `.tasks/<slug>/eval.md`, then give each
   > requirement in `.tasks/<slug>/rd.md` a verdict. Read `CLAUDE.md` first. Apply the shared writing rule,
   > `<plugin root>/skills/pipeline-laws/writing.md`.

   The checks run at the scope `<final_checks>` sets: `--full`, or `--changed` when it is `ci`, which leaves the
   whole suite to the repo's CI. `--reuse` counts a pass at that scope on exactly this tree and runs nothing again.

   Report file: `.tasks/<slug>/proof-final.md`; check it with `quorum-report-check proof .tasks/<slug>/proof-final.md`,
   and show what `quorum-say --task <slug> proven` prints, as it is, and the path. When every check passes and every requirement is MET, this summary is
   the gate before human review. `quorum-state` refuses `READY` and
   `AWAITING-HUMAN` without this file, at HEAD, with no failed check and every requirement MET, so see that it is
   saved before setting the status. If a requirement's verdict is PARTIAL, MISSING, or CONTRADICTS, it goes back to
   the review loop: push each to `pending_findings` as one line,
   `[IMPORTANT] <its file:line, or .tasks/<slug>/rd.md> — Pattern Category: Unmet requirement — requirement <n>:
   <the evidence>`, then `quorum-state set status IN_REVIEW`. The loop fixes it first and reviews the fix, under its
   round cap. If
   anything else fails, say so and don't mark the task READY.
2. **Risk tier**, the rounds it took, and whether it took the fast path (no plan round, one reviewer). When `state.md`
   has a `## Default taken` block, what Quorum carried on past instead of stopping, so the human review looks there first.
3. **Rollback plan:** the one step from `rd.md`.
4. **Changes:** `git diff --stat <base_sha>..HEAD` and `git log --oneline <base_sha>..HEAD`.
5. **Verdict:** LOW: "Ready to merge." MEDIUM/HIGH (from `/quorum:blind-test`): "Waiting for your review", with
   the files most worth reading.
6. The proof's **Unrequested** code, non-blocking findings (`[NIT]`, `[PRE-EXISTING]`), and any "Needs a human"
   items (accessibility, docs outside the repo), to consider separately.

**How it's shown.** Items 2 to 5 are one card: run
`quorum-say --task <slug> review --look '<file:line>: <why>'`, with a `--look` for each file most worth a human's time
(three at most, each reason in plain words), and show what it prints as it is. Write a `'` in a reason as `'\''`. Don't
write those items out again, apart from the diff stat's last line and, for HIGH, that an architectural sign-off is
required. Item 6 follows, a line each.

After a LOW summary, suggest lessons (step 7), then `/quorum:pr-draft`.

## 7. Suggest lessons

When the loop ends, look for what the next task should learn. Only suggest: `/quorum:codify-lesson` asks the user
before it writes a rule, and you never write one here.

- `quorum-lessons <slug>` prints each Pattern Category the voter kept in more than one round (`repeat`), or that
  another task or review kept too (`elsewhere`).
- Read the `## Dropped` sections of this task's `votes.md` files: the same false alarm dropped twice (the same
  claim about the same code, for the same reason) is a lesson too.
- Each `DROP` in a round's `disputes.md` is a dispute the voter upheld: the reviewers and the first vote kept a
  finding the code already handled. One is worth a lesson when its reason would recur (a helper the reviewers don't
  know about, a convention they keep missing).
- Leave out any that `quorum-learned-rule list` already covers.

Give each one a line: what came back, and `/quorum:codify-lesson <what went wrong, in a few words>`. If there are
none, say nothing about lessons.
