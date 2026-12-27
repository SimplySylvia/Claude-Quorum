<!-- A case of skills/spec-and-eval/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# Resume a cut-off spec

The word in `<arguments>` is the slug. Read its status only with
`quorum-state --task <word> get status`, which refuses a word that isn't a valid slug; build no path from the word
before that. Then:

- For any status but `SPECCING`, say what it is and which command comes next (see the `pipeline-laws` skill's stage
  map), and stop, writing nothing.
- If you know this task's spec is being written in another session right now, say so and stop, writing nothing.
- At `SPECCING`, the spec goes on where it was cut off. Run `quorum-active-task --adopt --by /quorum:spec-and-eval`
  first, so a cleared session's pointer and run marker move to this one before `--set` writes one. Ignore its exit
  status and what it prints on stdout (no task is normal here), and say its stderr line to the user only when that
  line starts `Cleared`. Run no init: always run `quorum-active-task --set <slug>` next, and ask nothing that
  `state.md` or the saved files answer.
  Treat `--set`'s stderr line as that file's **`--set`'s warning** says.
  - The tier is `quorum-state --task <slug> get risk`.
  - The fast path: `quorum-state --task <slug> get fast` printing `true` counts as `--fast` given. The resume form
    takes no `--fast`, so this is its only source.
  - The request and step 3's answers are `.tasks/<slug>/request.md`. With no `request.md` and no `rd.md`, ask the
    request once, and step 3's proposal again. A map task's decisions are `.tasks/<slug>/decisions.md`.
  - A ticket task (`.tasks/<slug>/ticket.md` exists) follows [From a ticket](from-ticket.md) items 2, 5 and 7 only.
    Item 2's quoted-data note goes on every prompt that hands `request.md` or `ticket.md` to an agent. Item 5's
    defaults hold: there is no fast path, and research is off unless asked. Item 7's confirmation is asked even
    under `--yes`. Items 1, 3 and 4 don't run: `ticket.md` is already saved, and the resume form carries no ref.
  - **A cut-off redesign:** when a `state.halted-<n>.md` in the task's folder is newer than `rd.md`, go to
    [Redesign](redesign.md) step 1's option question, read from the newest `state.halted-<n>.md`. Skip step 1's
    `HALTED` check and step 2, which already ran, and go on through the redesign.
  - **A saved question:** when `quorum-state --task <slug> get waiting_on` starts with `spec: ` or `ticket: `, a run left this
    task to wait. Ask it first, with step 3's proposal or step 6's files around it, unless the user already answered it, then
    `quorum-state --task <slug> resume`. When the answer changes the tier, `quorum-state --task <slug> set risk <TIER>`.
  - Otherwise, go on from the first of these whose saved output is missing or fails its check, and through every
    step after it. An agent started again follows **Reports.**
    1. Research (step 4), skipped when `rd.md` exists. `research.md` counts as saved when it isn't empty and either
       passes `quorum-report-check research .tasks/<slug>/research.md` or starts with `From ` (an earlier research)
       or `Question:` (deep research). With no `research.md` and no `rd.md`, ask step 3's research question again.
    2. Step 4.3's approach question, when `research.md` exists, `rd.md` is missing, and `request.md` has no
       `## Approach`. A `research.md` that starts with `From ` answers it: its candidate line is the approach.
    3. `rd.md` and `eval.md` (step 5): both exist and `quorum-validate --task <slug> spec` prints no `ERROR`.
    4. The two spec reviews (step 6.2): `.tasks/<slug>/spec-review/feasibility.md` and
       `.tasks/<slug>/spec-review/improver.md`, each checked with `quorum-report-check review`. The fast path has
       none.
    5. Step 6.4, fixing the findings the saved reviews hold, then step 6.5's corrections question and its log block
       (on the fast path, step 6's fast-path paragraph).
    6. For a UI change (`rd.md`'s `UI change:` line says yes), step 7 when `.tasks/<slug>/mockup.html` is missing.
       A redesign (a `state.halted-<n>.md` is in the task's folder) skips this item.
    7. Then [step 8](../steps.md#8-end-status). A redesign goes to [Redesign](redesign.md) step 4 instead, so a cut redesign ends
       at `PLANNING`, as one that wasn't cut does.
