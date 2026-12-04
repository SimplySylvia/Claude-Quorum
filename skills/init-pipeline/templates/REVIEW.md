# How code is reviewed in this repo (`REVIEW.md`)

## 1. Core Review Philosophy
- **Evidence:** each finding cites the `file:line` and says what input or state fails and how. A finding the verifier can't check against a line gets dropped, so read the code rather than inferring from a name.
- **Confidence:** Every finding's second line is `Confidence: <0-100>`, how sure the reviewer is that it's real. The verifier checks the least confident findings hardest; the nit cap keeps the most confident nits.
- **Security:** a finding that's an exploitable vulnerability carries a `Security: <kind>` line after its `Confidence:` line, where `<kind>` is a short name such as `injection`, `auth bypass` or `secret in log`. The dashboard flags these findings. The security reviewer always writes it. The header format is unchanged.
- **Clean Summary Header:** Start every review output with an exact count of findings by tag (e.g., `Summary: 1 IMPORTANT, 2 NIT, 0 PRE-EXISTING`). If there is nothing substantive to fix, state plainly: `Summary: 0 issues found. Ready to land.`
- **Few nits:** keep `[NIT]`s to the ones worth a reader's time. The review commands cap them (the `nit_cap` option) and keep the most confident. Leave out style and formatting a linter covers.
- **Docs drift:** flag `[IMPORTANT]` when the change makes a command, path, or statement about the architecture wrong in `CLAUDE.md` or a file it imports with `@` (such as `AGENTS.md`).

## 2. Severity Tags
Each finding starts with one of these tags; the tooling reads them to decide what blocks:
- `[IMPORTANT]` — Bugs, race conditions, data loss risks, broken edge cases, security flaws, or spec violations. **Blocks completion.**
- `[NIT]` — Minor readability or non-blocking improvements. **Does not block completion.**
- `[PRE-EXISTING]` — Bugs or tech debt discovered in touched files that existed *prior* to this diff. **Does not block current task**, logged for separate follow-up.

## 3. What Failure Looks Like in This Repository
<!-- Tailored by /quorum:init-pipeline to this repo's stack ({{PROFILE}}). Edit freely. -->
{{FAILURE_MODES}}

## 4. Paths to Skip
Do not spend review tokens auditing:
{{SKIP_PATHS}}
- Snapshot files unless a snapshot deletion removes critical test coverage

## 5. Convergence & Loop Rules
1. **Rounds are capped:** the review loop stops after a set number of rounds (the `max_rounds` option) and asks for a redesign instead of another patch, so a finding should name the cause, not only the symptom.
2. **Later rounds review the new lines:** from round 2, look at the lines changed since the previous round and their immediate callers. Earlier rounds covered the rest, and new findings there restart a loop that has a cap.
3. **Name the pattern:** each `[IMPORTANT]` finding carries a `Pattern Category:` label (e.g., `Pattern Category: Missing Async Error Boundary`), so the builder fixes every instance of that pattern in the diff at once, not only the cited line.

## 6. Learned Rules (Self-Updating Project Memory)
<!-- Append 1-line declarative rules below via /quorum:codify-lesson when repeated bugs or false positives occur in this repo -->
