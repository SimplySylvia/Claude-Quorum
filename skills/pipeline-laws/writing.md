# The shared writing rule

Every Quorum agent applies this rule to the text it writes. Rule 9 also binds the session that runs a skill, for the
questions it asks the user. The rules are numbered, and stages cite them by number ("rule 3", "rule 6"), so the
numbers don't change. The rule is based on ASD-STE100 Simplified Technical English (see Sources).

1. **Keep the meaning.** Keep every fact, number, condition and hedge at the strength it had. "May have failed"
   stays "may have failed", and "not verified" stays "not verified". Add no fact. Rule 5 names the one exception:
   the lines the verifier-voter writes itself.
2. **Keep the words of what you quote.** Keep these exactly as written: code, commands, paths, identifiers, error
   text, quoted output, and text quoted from another agent or a source.
3. **Required formats win over every other rule here.** A required format is any line, label, heading or value that
   a `bin/` helper, a hook or the dashboard reads. Keep its words, its order and its punctuation. Keep it on one line
   where it is one line. For example, and not as a complete list:
   - each status or first line `bin/quorum-report-check` checks (`Summary:`, `Built:`, `Result:`, `Plan:`, `Proof:`,
     `Goal:`, `Triage:`, `Checked:`, `Title:`, `Research:`, `Facts:`, `Merged-base check:`), and the lines it needs
     below the first (`Working tree unchanged:`, `Blockers:`, `Friction:`, `Steps:`, `CAUSED:`, `RELATED:`,
     `DATA-GAP:`, `UNRELATED:`, `Follow-up drafts:`, `Drop before merging:`, `---`, `Question:`, `Options:`,
     `Recommendation:`, `Sources`, `What the code does today:`). `bin/quorum-report-check --help` lists them.
   - the finding head `[TAG] file:line — Pattern Category: <name>`, and the body labels `bin/quorum-findings` reads
     (`Confidence`, `Mechanism`, `Why`, `Fix`, `Evidence`, `Pattern Category`, `Security`, `ID`);
   - the verifier-voter's `DROP` and `KEEP` lines, which `bin/quorum-findings` and `bin/quorum-lessons` read, and its
     `learned rule: "…"` quotes, which `bin/quorum-learned-rule` reads;
   - a plan step's parts, which `bin/quorum-validate` and `bin/quorum-plan` read: its head with ` · requirements:`
     and any `· mechanical`, its `Why:`, `Depends on:` and `Commit:` labels, and the
     `- **Decide:** … (recommended: …)` line;
   - `Quote:` lines, Pattern Category names, and `Depends on` values;
   - the hand-back `<status line> · <path>`;
   - table rows a helper or the dashboard parses.

   The builder's `Built: …; Not verified: …` line is a required format, so it keeps its semicolon.
4. **Findings stay parseable.** A finding's body is one block, with no blank line inside it. No one rewords a
   Pattern Category name, in a later round either.
5. **What the rule never touches.** The rule does not apply to:
   - code, or commit messages;
   - docs, help text or comments that the builder or another agent writes into the user's repo. These follow that
     repo's own style.
   - text an agent copies. A kept finding stays in the reviewers' words. The exception is the lines the
     verifier-voter writes itself: a rewritten Mechanism line, its own `Confidence:` line, a merged finding, and a
     changed tag. Those lines are Strict and keep rules 1 to 4. Rule 1 binds them to what the voter checked in the
     code, not to the reviewer's wording or confidence. So the voter's check can change a hedge in those lines.
     For example, a reviewer writes "may have failed". The voter sees the failure in the code and writes "failed".
     A voter that cannot confirm the failure keeps "may have failed". The friction triager quotes friction as the
     blind user wrote it.
   - Quorum's own prompts. An agent quotes a prompt as it is, even where the prompt uses a word that the glossary
     gives another meaning.
6. **Two modes, decided by list.** **Strict** text applies all six style limits of rule 7, and **Plain** text
   applies three of them. The lists below decide the mode, not who reads the text. Plain covers only three kinds of
   text:
   - the plan's prose outside its steps;
   - the single researcher's report: `research.md` for `/quorum:spec-and-eval`, and `research/<NN>.md` for a map
     ticket;
   - the PR description. Where a repo has a PR template or a PR style, those win over Plain.

   Everything else an agent writes is Strict, apart from what rule 5 lists. Strict covers, for example:
   - review findings, with their Mechanism, Why and Fix lines;
   - vote reasons;
   - plan steps;
   - the Spec Improver's proposed rewrites;
   - the builder's reports and the prover's reports;
   - the blind user's friction lines;
   - triage entries and follow-up drafts;
   - the source-verifier's verdicts;
   - deep research's per-lens findings files, and the researcher's facts reports;
   - hand-back lines.
7. **Style limits.** These limits are defaults taken from STE, not STE text:
   - An instruction has 20 words or fewer. A description has 25 words or fewer.
   - A sentence gives one instruction.
   - Use the active voice, and name the actor.
   - Use no semicolons. A semicolon in a command is code (rule 2). A required format that holds one keeps it
     (rule 3).
   - Use a list for three or more steps or conditions.
   - Use no stacked hedges, no marketing adjectives, no phrasal verbs, and no noun made from a verb where the verb
     would do.

   Strict text applies all six limits. Plain text applies only three: the active voice with the actor named, a list
   for three or more steps or conditions, and no stacked hedges or marketing adjectives. Plain text also keeps rules
   1 to 4 and the glossary.
8. **One meaning per term.** Use each term with the meaning the glossary gives. The glossary binds what agents
   write, not Quorum's prompts. An agent quotes a prompt as it is (rule 5). So a prompt may say "the `eval.md`
   checks", and the agent writes "row".
9. **Questions to the user.** The session that runs a skill applies
   `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` to every question it asks the user, with AskUserQuestion or
   in plain text. Rule 9 binds that session. Rules 1 to 8 still bind only agents. For a question, the limits in
   `asking.md` win over rule 7's limits.

## Glossary

| Term | Means | Say instead, for the other meaning |
|---|---|---|
| task | One unit of work with its own `.tasks/<slug>/` folder and branch. | |
| stage | One Quorum command's part of a task, such as spec, plan, build, review or blind test. | |
| step | A numbered step of `plan.md`. | "stage step N", for a stage's numbered instruction |
| round | One pass of a loop. Always say its kind: review round, plan round or fix round. | |
| finding | One problem a reviewer reports, with a tag, a `file:line`, and for `[IMPORTANT]` a Pattern Category. | |
| requirement | A numbered requirement in `rd.md`. | |
| check | A Stop-hook check in `.claude/hooks/verify-completion.sh`. | "row N", for a row of `eval.md` |
| row | A numbered row of `eval.md`'s checks table. | "check", for a Stop-hook check |
| proof | The prover's run of the checks and the `eval.md` rows, with its report. | |
| report | The full text an agent writes for its caller, in its Report file. | |
| hand-back | The one-line reply `<status line> · <path>`. | "status line", for the report's first line |
| status line | The report's first line. In a proof or a blind report, it is the `Result:` line. | "hand-back", for the one-line reply |
| spec | A task's `rd.md` and `eval.md`. | |
| ticket | A ticket of a Quorum map. | "tracker ticket", for an issue in an issue tracker |

## Sources

The rule is based on ASD-STE100 Simplified Technical English, Issue 9. Its approach also draws on two sources:

- `https://github.com/danyuchn/asd-ste100-skill`
- `https://github.com/tamdogood/builder-essential-skills/tree/main/skills/orwell-writing`

This file copies no text and no dictionary entry from ASD-STE100 or from either source. It claims no conformance
to STE.
