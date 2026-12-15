# The writing rule: the long lists

This file carries the lists `skills/pipeline-laws/writing.md` points to. It adds no rule. Read it when you write a
required format you are unsure of, when a term you use may carry a second meaning, or when rule 5's exception for
the verifier-voter applies to a line you are about to write.

## Rule 3: every required format

A required format is any line, label, heading or value that a `bin/` helper, a hook or the dashboard reads. These
are them, and not as a complete list:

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

## Rule 5: the verifier-voter's own lines, worked through

Rule 1 binds the voter's own lines to what the voter checked in the code, not to the reviewer's wording or
confidence. So the voter's check can change a hedge in those lines. For example, a reviewer writes "may have
failed". The voter sees the failure in the code and writes "failed". A voter that cannot confirm the failure keeps
"may have failed".

## Rule 6: what Strict covers

Everything an agent writes is Strict, apart from the three kinds of text rule 6 lists as Plain and what rule 5
leaves untouched. Strict covers, for example:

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

## Rule 8: the whole glossary

The seven terms that carry a second meaning are in `writing.md`. These are the rest:

| Term | Means | Say instead, for the other meaning |
|---|---|---|
| task | One unit of work with its own `.tasks/<slug>/` folder and branch. | |
| stage | One Quorum command's part of a task, such as spec, plan, build, review or blind test. | |
| finding | One problem a reviewer reports, with a tag, a `file:line`, and for `[IMPORTANT]` a Pattern Category. | |
| requirement | A numbered requirement in `rd.md`. | |
| proof | The prover's run of the checks and the `eval.md` rows, with its report. | |
| report | The full text an agent writes for its caller, in its Report file. | |
| spec | A task's `rd.md` and `eval.md`. | |

## Sources

The rule is based on ASD-STE100 Simplified Technical English, Issue 9. Its approach also draws on two sources:

- `https://github.com/danyuchn/asd-ste100-skill`
- `https://github.com/tamdogood/builder-essential-skills/tree/main/skills/orwell-writing`

Neither `writing.md` nor this file copies text or a dictionary entry from ASD-STE100 or from either source. They
claim no conformance to STE.
