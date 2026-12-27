<!-- A case of skills/review-loop/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# The builder disputes a finding

This is part of section 4.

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
report and check it as section 4 says. The ones it dropped are disputes upheld: log how many with the round, and they count
toward lessons (step 7). The next round's reviewers still check the whole fix, so a wrong drop shows up again.

After the `quorum-report-check review ... disputes.md` check passes, run
`quorum-learned-rule cited <slug> --round <N> --disputes`. Log its rows with the round's dispute count, and show
them in the chat in the same row format and with the same nothing and non-zero rules as sub-step 6 of step 2, the
source of the format.
