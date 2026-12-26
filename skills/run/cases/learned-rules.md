<!-- A case of skills/run/SKILL.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# Learned rules that decided a finding

The end gate's case (4), when `quorum-learned-rule cited <slug>` printed a line. The numbers in brackets are the end gate's
cases.

- **Case (4)**, when a line printed: take the distinct rules in the order they first appear, and number them from 1.
  Add up to three multi-select questions to the end gate's AskUserQuestion call
  (`<plugin root>/skills/pipeline-laws/asking.md` says how questions are worded). Each has header `Wrong here` and its
  own question text, `Was one of rules <a>-<b> wrong here?` (for example `1-3`, `4-6`, `7-9`; `Was rule <a> wrong
  here?` for a group of one), so no two questions in the call share a text. Each has the first option `None was
  wrong`, then up to three rules. A rule's label is its number, a dot, a space and its first words (five at most),
  such as `3. Dates are ISO 8601 in`; its description is the full rule and the findings it decided (kept or dropped,
  the finding, the round). A picked label maps back to its rule by the number before the dot. So the call asks about
  nine rules at most. List any rule past the ninth in the message before the call, with
  `quorum-learned-rule remove '<rule>'` and `/quorum:codify-lesson`, and don't ask about it. Quote a rule in single
  quotes, writing each `'` in it as `'\''`: rules often hold backticks, which double quotes would run.
- **The answer.** `None was wrong` picked with rules counts as the rules picked. No answer (a dismissed dialog or a
  failed call) counts as none picked. `--yes` never answers these questions. Where AskUserQuestion isn't offered, the
  same plain-text message numbers the rules the same way, and asks for `none` or the numbers of the rules that were
  wrong.
- **Remove, rewrite or keep.** Right after that answer, and before the outcome runs, ask one question per picked
  rule: remove it, rewrite it, or keep it. Ask in AskUserQuestion calls of at most four questions each until every
  picked rule has an answer, or number them in one plain-text message. Each question's text names the rule's number,
  so no two match. No answer means keep.
- **Remove.** Run `quorum-learned-rule remove '<rule>'` only after (6)'s check passed: after (6)'s pass bullet and
  before section 4's `quorum-run leave`. That includes the merge after (5)'s exit-4 re-proof. After any other
  outcome, run nothing and list each rule with its `remove` command, for the user to run. The other outcomes are a
  PR draft, stop, a refused merge, the re-proof's refused second call, and a check that failed or didn't finish.
  When `remove` exits non-zero, show its message and go on. After a removal, say that `REVIEW.md` has an
  uncommitted change to commit or discard before the next merge or task start (`quorum-branch merge` and
  `quorum-branch start` refuse with exit 11).
- **Rewrite.** Name `/quorum:codify-lesson` with the rule and the finding it misjudged, for the user to run. Write
  nothing.
- Neither choice restores a finding, reopens the review, changes the status, or commits `REVIEW.md`. Say these
  lines with section 4's end-of-task bullets, before the stop card where one prints.
