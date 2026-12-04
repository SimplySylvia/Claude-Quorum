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
<!-- Tailored by /quorum:init-pipeline to this repo: a Claude Code plugin of bash hooks and helpers, Markdown skills and agents, and a TypeScript dashboard module. Edit freely. -->
- **Hooks and `bin/` (bash):**
  - Breaking bash 3.2, the macOS system bash CI tests on: `declare -A`, `mapfile`, `${var,,}`, `|&`.
  - Unquoted paths.
  - Paths matched with forward slashes only. On Windows a hook gets backslash paths.
  - A hook that misreads its stdin JSON (a missing field, no `jq` guard) or exits non-zero by accident, which blocks the user's tool call or Stop.
  - Plain `git` where the sandbox needs `quorum-git`.
- **Skills and agents (Markdown):**
  - A stage's `steps.md` and its `SKILL.md` values drifting apart, or a new setting missing from `skills/run/SKILL.md`'s value list.
  - An agent's tool list allowing more than its role.
  - Instructions that contradict another stage's steps, or the files the dashboard and `bin/` scripts parse (a changed heading or line format).
- **Dashboard (`hooks/dashboard/`):**
  - A hook that awaits slow work on the turn path, or throws and is silently skipped.
  - An atom whose fields changed without its `shape` tag being bumped.
  - Reading outside `.tasks/` or git's own files.
  - A render that doesn't fit the tested pane width.
- **Docs and release:**
  - A changed skill, agent, or hook without a `version` bump in `.claude-plugin/plugin.json` and a `CHANGELOG.md` `Unreleased` note (`CONTRIBUTING.md`).
  - README, `guides/`, or the diagrams in `assets/src/diagrams.py` left describing old stages, agents, or commands.

## 4. Paths to Skip
Do not spend review tokens auditing:
- Generated files and build output (none detected yet; add paths here)
- Snapshot files unless a snapshot deletion removes critical test coverage

## 5. Convergence & Loop Rules
1. **Rounds are capped:** the review loop stops after a set number of rounds (the `max_rounds` option) and asks for a redesign instead of another patch, so a finding should name the cause, not only the symptom.
2. **Later rounds review the new lines:** from round 2, look at the lines changed since the previous round and their immediate callers. Earlier rounds covered the rest, and new findings there restart a loop that has a cap.
3. **Name the pattern:** each `[IMPORTANT]` finding carries a `Pattern Category:` label (e.g., `Pattern Category: Missing Async Error Boundary`), so the builder fixes every instance of that pattern in the diff at once, not only the cited line.

## 6. Learned Rules (Self-Updating Project Memory)
<!-- Append 1-line declarative rules below via /quorum:codify-lesson when repeated bugs or false positives occur in this repo -->
