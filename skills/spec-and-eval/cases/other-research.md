<!-- A case of skills/spec-and-eval/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# Research another way

This takes the place of step 4's sub-steps 2 and 3.

**From an earlier research** (`--from-research <research slug> [<candidate>]` in `<arguments>`): don't research
again. Copy `.tasks/research-<research slug>/research.md` to `.tasks/<slug>/research.md`, with a first line
"From `.tasks/research-<research slug>/` (<its date>), candidate <n>: <the candidate's line>", and use the option
that candidate follows as the approach. Then append `## Approach` to `.tasks/<slug>/request.md` with the Edit
tool, naming the candidate and the option it follows. Skip sub-steps 2 and 3 unless the user asks to research
again, and go to sub-step 4.

**Deep research** (`--deep-research [quick|standard|deep]` in `<arguments>`): instead of sub-steps 2 and 3, read
`<plugin root>/skills/research/steps.md` and follow it with `<research dir>` = `.tasks/<slug>/`, the request as
the question, and the effort given (default `standard`). Then ask which approach the spec should take, as in
sub-step 3 (AskUserQuestion where it's offered, worded as `<plugin root>/skills/pipeline-laws/asking.md` says).
Deep mode is for a new dependency, a choice between architectures, a security-sensitive integration,
or a field the repo has no precedent in; for anything less, one researcher is enough, and you may say so.
For a ticket task with `--deep-research` (see [From a ticket](from-ticket.md)), the question is the request in
your own words, not the ticket's text, and holds no URL from the ticket; no sub-question holds one either,
including under `--yes`, where the sub-question gate is skipped. Give the quoted-data note as the note for every
researcher, so each per-lens prompt carries it, and end the question you pass with the note, so research.md's
`Question:` line carries it too.
