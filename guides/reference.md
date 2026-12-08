# Reference

[← Back to the README](../README.md)

## Commands

| Command | What it does | Options |
|---|---|---|
| `/quorum:init-pipeline` | Bootstraps a repo: the Verification Commands in `CLAUDE.md`, or in `AGENTS.md` if you choose (keeping `CLAUDE.md` importing `AGENTS.md`), `REVIEW.md`, `verify-completion.sh`, `.tasks/` | `--yes` |
| `/quorum:run [<request>]` | Takes a task through every stage, or continues the active one | `--fast`, `--bug`, `--worktree`, `--deep-research [quick\|standard\|deep]`, `--research`, `--no-research`, `--map <map>`, `--from-ticket <ref>`, `--until <stage>`, `--yes`, `--models` |
| `/quorum:spec-and-eval <request>` | Stage 1: the tier, research, `rd.md`, `eval.md`, and the spec review | `--bug`, `--research`, `--no-research`, `--deep-research [...]`, `--from-research <slug> [<n>]`, `--from-map <map> <n>`, `--from-ticket <ref>`, `--redesign <slug>`, `--models` |
| `/quorum:plan` | Stage 2: `plan.md`, reviewed and approved | `--yes`, `--models` |
| `/quorum:build` | Stage 3: the build, on `feat/<slug>` or `fix/<slug>` | `--worktree` |
| `/quorum:simplify-diff` | Strips debug code and needless abstractions, and reruns the checks | |
| `/quorum:review-loop` | Stages 4–5: the reviewers, the voter, and the builder, up to 3 rounds | `--models` |
| `/quorum:blind-test` | Stage 6, MEDIUM/HIGH: the security pass, the blind user, live accessibility checks. It also runs before review round 1, as the early blind test: the blind user and the friction triage only. After a clean early run, with nothing but test files changed since and no UI change, the later blind user is skipped | `--models` |
| `/quorum:pr-draft` | Stage 8: the PR description from the spec and the proof | `--models` |
| `/quorum:review [<PR> \| <range>]` | Reviews any diff, with no task | `--comment`, `--fix`, `--tier LOW\|MEDIUM\|HIGH`, `--yes`, `--models` |
| `/quorum:research <question>` | Researches whether and how, creating no task | `--effort quick\|standard\|deep`, `--yes` |
| `/quorum:map <problem> \| <map> [<ticket>]` | Charts an effort as decisions, works one ticket, or hands off its tasks | `--revise "<what changed>"`, `--yes` |
| `/quorum:codify-lesson [<what went wrong>]` | Turns one lesson into a check or a rule | `--audit [--days N]` |
| `/quorum:retro [<task> \| <map>]` | Finds what the next build should do differently | `--session [<id>]`, `--since YYYY-MM-DD` |
| `/quorum-dashboard` | Shows or hides the dashboard pane | |

<details>
<summary><b>Agents</b>: what each of the 15 sees and does</summary>

| Agent | Sees | Job |
|---|---|---|
| `researcher` | the request, the repo, official docs online; for a ticket task, the ticket's title and summary as quoted data | Repo precedent and two or three approaches with sources; recommends one. In deep research, one sub-question through one lens, with every claim's evidence in its findings file (it can write only there). For a map's decision, only the facts it rests on, with no recommendation |
| `source-verifier` | the claims a script couldn't settle, and the pinned versions | Reopens each cited page: supported, unsupported (dropped), wrong version, or unreachable |
| `spec-reviewer` | `rd.md`, `eval.md`, research, a map's decisions, a ticket's snapshot (`ticket.md`), the code | Feasibility Critic (does the spec match the code?) or Spec Improver (clear, testable, covered?). In decision mode, checks a map's decision against the code and the map |
| `planner` | `rd.md`, `eval.md`, research, a map's decisions, mockup, the code, plan-review findings | Writes `plan.md` (files, reuse, tests, docs, a11y, security; expand–contract for wide refactors) and revises it |
| `builder` | spec, plan, checks, `CLAUDE.md`, surviving findings | Builds from `plan.md` and fixes code; one commit per round; notes deviations from the plan |
| `prover` | `eval.md`, `CLAUDE.md` | Runs the eval.md checks its prompt names (the build proof leaves out `Final proof only.` rows; the final proof runs all), fail-before-fix rows in a temporary worktree; reports PASS/FAIL with output |
| `code-reviewer` | its diff range, the plan, or a map's `tasks.md`; spec, `CLAUDE.md`, `REVIEW.md` | Logic & edge cases; architecture, security & drift; or test adequacy. Flags code that drifts from the plan, and in map mode tasks that aren't real slices or wait on the wrong things |
| `pattern-auditor` | its diff range, the plan, or a map's `tasks.md`; `CLAUDE.md`, `REVIEW.md`, repo rules, the rest of the repo | Reinvented helpers, broken conventions and repo rules; every finding cites the precedent |
| `docs-auditor` | its diff range or the plan, the repo's docs, `CLAUDE.md`, `REVIEW.md` | Docs the change made wrong or left missing; lists linked docs outside the repo |
| `a11y-auditor` | the plan (plan mode), its diff range (diff mode), or the running app (live mode) | WCAG 2.2 A and AA, with a list of what needs a human |
| `verifier-voter` | candidate findings on the plan, the code, or a map's tasks; spec or map, `REVIEW.md` | Opens each cited `file:line`; keeps or drops it |
| `security-reviewer` | the plan, the branch diff, or a map's `tasks.md` with a HIGH task; spec, `CLAUDE.md`, `REVIEW.md` | Exploitable vulnerabilities only; every finding blocks |
| `blind-user` | the user goal and the app's entry point | Uses the running app; blocked from reading source |
| `friction-triager` | blind report, spec, branch diff | Sorts friction into caused, CAUSED-LOW (caused, but only reading comfort: a follow-up, never blocking), related, data gap, or unrelated; drafts follow-ups |
| `pr-writer` | spec, state log, proof, diff, the repo's PR template | Drafts the PR description, ending with its merge danger (a one-way or two-way door, and the blast radius), and lists commits that must not ship |

</details>

<details>
<summary><b>Configuration</b>: plugin options and their defaults</summary>

Set through Claude Code's plugin options; defaults are in `.claude-plugin/plugin.json`. A repo can override the
blind-test block lists in `.claude/quorum.json`, which helps in monorepos.

| Option | Default | What it does |
|---|---|---|
| `max_rounds` | `3` | Hard cap on review-loop rounds |
| `nit_cap` | `2` | Most `[NIT]` findings per review pass |
| `stop_hook_enabled` | `true` | Turn the Stop-hook check off for a while |
| `verify_timeout_s` | `300` | Timeout for `verify-completion.sh` |
| `security_on_medium` | `false` | Also run the security pass for MEDIUM tasks |
| `reviewer_model` | `ask` | Model for the spec, plan, code, and security reviewers and the voter: `ask`, `inherit`, or a model name |
| `helper_model` | `ask` | Model for the PR writer and the friction triager: `ask`, `inherit`, or a model name |
| `secret_guard` | `true` | Block reading credential files and committing lines that look like secrets |
| `protected_paths` | (none) | More check files a task can't change while it builds or is in review, as comma-separated globs |
| `mechanical_model` | (none: the session's model) | Model for the steps of a large plan that the plan marks mechanical; a mid-tier model at the least |
| `worktrees` | `false` | Build each task in its own git worktree (see [More than one task at a time](running-a-task.md#more-than-one-task-at-a-time)) |
| `file_icons` | `off` | Icons in the dashboard's file tree: `off` or `nerd`; `nerd` needs a Nerd Font in the terminal |
| `blind_block_dirs` | `src,app,lib,packages,Source,Content` | Folders the blind user can't read |
| `blind_block_exts` | `ts,tsx,js,jsx,py,rs,go,cpp,h,java,kt,rb` | File types the blind user can't read |

</details>

<details>
<summary><b>Repository layout</b>: where the plugin's parts live</summary>

| Path | What |
|---|---|
| `.claude-plugin/plugin.json` | Plugin manifest, including the `userConfig` options |
| `.claude-plugin/marketplace.json` | Marketplace manifest (lists this repo as its only plugin) |
| `skills/` | `init-pipeline`, `spec-and-eval`, `plan`, `build`, `simplify-diff`, `review-loop`, `blind-test`, `pr-draft`, `codify-lesson`, `retro`, `review`, `research`, `map`, `run`, and the model-invocable `pipeline-laws`, `debugging`, and `grilling`. Each stage `run` chains keeps its instructions in `steps.md`, which its `SKILL.md` and `run` both follow |
| `agents/` | `researcher`, `spec-reviewer`, `planner`, `builder`, `prover`, `code-reviewer`, `pattern-auditor`, `docs-auditor`, `a11y-auditor`, `verifier-voter`, `security-reviewer`, `blind-user`, `friction-triager`, `pr-writer`, `source-verifier` |
| `hooks/` | `hooks.json` plus `session-laws.sh`, `block-source-read.sh`, `protect-checks.sh`, `map-guard.sh`, `run-guard.sh`, `secret-guard.sh` (all three read commands with `shell-words.sh`), `stop-verify.sh`, `save-report.sh` (when an agent stops, it writes the agent's report to the file the last `Report file:` line of its prompt names, under `.tasks/`), `record-pr.sh`, `session-end.sh`, `task-context.sh` (the guards and `stop-verify.sh` source it to resolve the task once per run), and `dashboard/`, the dashboard's hooks module |
| `types/` | The type contract for the values the dashboard keeps in the session |
| `bin/` | `quorum-branch`, `quorum-detect-stack`, `quorum-findings`, `quorum-learned-rule`, `quorum-render-review`, `quorum-render-verify`, `quorum-render-plan`, `quorum-active-task`, `quorum-state`, `quorum-reviews`, `quorum-lessons`, `quorum-secrets`, `quorum-validate`, `quorum-config`, `quorum-plan`, `quorum-map`, `quorum-run`, `quorum-session`, `quorum-research-check`, `quorum-files`, `quorum-git`, `quorum-imports-agents`, `quorum-ticket` (on the Bash PATH while the plugin is enabled) |
| `libexec/` | `git`, which `quorum-git` (and `quorum-ticket gh` for an issue number) puts first on PATH when it runs a real git by full path, so git's own child processes (`git worktree add` starts some) reach it too; `git-probe.sh`, which the helpers and hooks source to find a working git once and export the answer |
| `guides/` | The guides the README links to: how it works, running a task, research and maps, reviewing, learning, the dashboard, guardrails, and this reference |
| `tests/` | bats tests for every hook and helper, `claude plugin test` tests for the dashboard, fixture repos per stack, and `e2e/sales-app`, a small runnable app for live end-to-end runs |
| `evals/` | `claude plugin eval` suite: risk tiering, one case per agent, the spec, plan, build, and run paths, research, maps, the retro, voter false-alarm drops, blind-mode source reads, and a near-miss (listed in [CONTRIBUTING.md](../CONTRIBUTING.md#evals)) |
| `assets/` | The animations and diagrams in the README and the guides, in light and dark versions; `assets/src/diagrams.py` draws the diagrams, `assets/src/dashboard-demo.sh` builds a demo task for the dashboard, `assets/src/run-bats.sh` runs bats in parallel when it can, and `assets/src/bench-hooks.sh` counts the hooks' git processes |
| [`CONTRIBUTING.md`](../CONTRIBUTING.md) · [`CHANGELOG.md`](../CHANGELOG.md) · [`TODO.md`](../TODO.md) · [`LICENSE`](../LICENSE) | Development guide · release notes · planned features · MIT license |

`quorum-files record` writes the task's changed files to `.tasks/<slug>/files.tsv`, the list the dashboard's file
tree reads. Each row holds a file's git letter, the lines it adds and removes against the merge-base with the
default branch, the plan steps whose line names it (a file a step names but the change doesn't touch yet gets a
planned row), and whether it changed since the last review round. Before the build starts, the list holds only the
planned rows. The plan records it at the start of each review round, the build after each builder and each built
step, the review loop at each round's start and after each fix, and the blind test before the blind user and before
the final proof. A failed record prints one line and never stops the stage.

`quorum-render-plan [--task SLUG] [--out FILE]` writes a task's `plan.html`, a read-only page of its plan to open in
a browser while the plan is reviewed. Without `--task`, the slug comes from `quorum-active-task`. It reads the
task's `plan.md`, and its `rd.md`, `ticket.md`, `files.tsv` and `plan-review/round-<n>/survivors.md` for each round
from 1 to state.md's `plan_rounds` when they exist (a missing one isn't an error), and builds the page from the
template `skills/plan/templates/plan.html`: a hash-based Content-Security-Policy, the vendored DOMPurify and marked,
the vendored highlight.js wrapped into one classic script, the inputs and the vendored Lucide icons as one JSON
block with every `<` written `\u003c`, then `hooks/dashboard/plan-md.js` and `skills/plan/templates/plan-page.js` in
one module script, each inlined file copied unchanged, except the highlighter's ES files, wrapped into one script.
The page fetches nothing, has no form and changes nothing; its Markdown, highlighted code and icons go through
DOMPurify, and the ticket's link is drawn only for an `https://` URL of at most 2,048 characters, by the page as it
loads, from the data block's `ticketUrl` (so in the page file the URL is only in that JSON, not in an `href`). It
writes `.tasks/<slug>/plan.html`, or `FILE` with `--out` (whose folder must already exist; it isn't created),
through a temporary file beside it and `mv`, and prints the page's absolute path. The page gets the mode a new file
gets, 0666 less the umask (0644 under the usual 022), not the temporary file's 0600, so it can be shared or served
like any other file. Run it inside the repo that holds the task, with or without `--out`: the task is found from the
working directory (or `CLAUDE_PROJECT_DIR`), wherever `FILE` is. Elsewhere, or with a mistyped slug,
`no task folder <path> for <slug>` names the folder it looked for and says to check the slug and to `cd` into the
repo first, and lists the tasks under that `.tasks/` that have a `plan.md` (up to 10). It exits 0 once the page is
written; 1 for no task folder, no or empty `plan.md`, a missing template or
vendored file, a template without its marker lines, an inlined file holding `<script` or `</script` in any case, a
highlighter file whose exports differ, no sha256 tool (openssl, shasum or sha256sum), or a page it couldn't write;
and 2 for an unknown argument (with the usage on stderr), an invalid slug or no active task. Each error is one
`quorum-render-plan: <why>` line on stderr. A render that fails once the slug is known, without `--out`, removes the
task's earlier `plan.html`, so no stale page stays linked. `-h` or `--help` prints the usage. The plan skill runs it
each time it saves the plan or a review round's findings.

`quorum-ticket` reads and saves a ticket's snapshot for `--from-ticket`. `quorum-ticket --help` prints a short help
(the usage, the snapshot format, an example and its two stderr lines) and works without jq; this paragraph is the
full rules it points to. Without jq, every other subcommand exits 2 with `needs jq`. `quorum-ticket gh <ref>` takes
an issue number (in the current repo), `owner/repo#n` or a `https://github.com/owner/repo/issues/n` URL; any other
ref exits 2 and runs nothing. For an issue number, where gh runs git to find the current repo, a working git goes
first on PATH as `quorum-git` puts it, so a sandbox's broken git launcher doesn't fail the call. It makes one
`gh api -H 'Accept: application/vnd.github.full+json'` call and reads only
`title`, `state`, `labels[].name`, `html_url`, `body_html` and whether a `pull_request` key is there: never the raw
Markdown body, `body_text` or the comment thread. A pull request exits 2 with nothing on stdout, and gh exits 1 with
nothing on stdout when gh is missing or fails. Because gh reads the issue's rendered HTML, what GitHub's HTML leaves
out (HTML comments, link reference definitions) isn't there, and gh takes no text from inside `<pre>` or `<rp>`.
Other text a browser renders as hidden or as something else (for example TeX in inline math) can still arrive: the
step 6 confirmation shows it to you in the saved summary and criteria. The Priority is the first label that is
`p0`–`p4`, `urgent`, `high`, `medium` or `low` in any case, optionally after `priority` and any run of `:`, space,
`/` or `-`, kept as written (`Priority: P1` stays `Priority: P1`), else `none`; the Status is the issue's state in
lower case. The summary is the first paragraph whose text isn't empty, outside lists, quotes, tables and `<details>`
and before the criteria heading. The criteria are the list items, nested ones included, under the first heading
whose text holds "acceptance criteria" in any case, up to the next heading; an empty item is dropped. Tags are
removed (a `>` inside a quoted attribute doesn't end one), each run of whitespace in the text becomes one space, and
the entities `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`, `&apos;`, `&nbsp;`, `&#N;` and `&#xH;` are decoded once, in
`body_html` text only, before cleaning; any other entity, such as `&copy;`, stays as written. A `<!--` that the
decoding and cleaning leave in that text (GitHub showed it as text) is printed as `&lt;!--`, so `save` doesn't
read it as a comment opener and cut the text after it. gh caps what it prints
as `save` does: the Title, Status and Priority at 200 characters, the summary at 600 (cut at a word, ending in `…`),
and at most 30 criteria of at most 300 characters each. It keeps the URL only when it is https with no whitespace
and 200 characters or fewer, else prints `none`, and takes the ID `owner/repo#n` from the printed URL, so a URL
printed as `none` gives ID `none`. A summary starting `## ` is printed after one space, so `save` doesn't read it as
a heading, and an issue that lists no criteria gets an empty `## Acceptance criteria` heading, because `save`'s input
format needs that heading last. A URL set to none shows only on gh's stdout, as `- **URL:** none`, and only `save`
reports it: gh's one stderr line is `quorum-ticket: <N> criteria past AC30 not printed`, when the issue lists more
than 30. `quorum-ticket --task <slug> save` reads a snapshot on stdin and writes `.tasks/<slug>/ticket.md` in the
repo root, with the data comment and today's UTC date as its `Snapshot:` line. It reads the header fields only from
the lines before the first `## ` line, the first line of each field winning and a missing field becoming `none`; the
summary from `## Summary` to the last criteria heading or another `## ` heading; and the criteria, one per `- `
line, from the last `## Acceptance criteria` heading to the next `## ` heading, writing `- none: the ticket lists no
acceptance criteria` when there are none. It prints one line on stderr, `quorum-ticket: wrote .tasks/<slug>/ticket.md in the
repo root` (`replaced` when one existed), adding ` (URL set to none: the snapshot has no https link)` and ` (<N>
criteria past AC30 not saved)` when they apply. It removes HTML comments (`<!--` to the next `-->`, across lines, and
an unclosed `<!--` to the end) from the summary and the criteria, never from the header fields. It exits 2 on a
missing or bad slug, a missing task folder, empty or blank stdin (`save read no snapshot on stdin`) or a snapshot with
no Title, and exits 1 when jq can't read the snapshot or the file can't be written. Every value, in gh and in
`save`, loses its control characters (C0 but tab and newline, DEL, C1) and the invisible ones a model still reads:
the tag characters U+E0000–U+E007F, the zero-width characters U+200B–U+200F, U+2060–U+2064 and U+FEFF,
the bidi controls U+202A–U+202E and U+2066–U+2069, the variation selectors U+FE00–U+FE0F and U+E0100–U+E01EF, and the
fillers U+034F, U+115F, U+1160, U+180E, U+3164 and U+FFA0.
Then two or more spaces become one, a tab becomes a space in the fields and criteria while a summary's tabs
stay, and the ends of each value and of each summary line are trimmed. Nothing else is removed, so what's left of a
terminal escape sequence, such as `[31m` after its ESC is dropped, stays visible in the text.

</details>

<details>
<summary><b>Speed: what the helpers share</b>: how the hooks and helpers avoid repeating work</summary>

- **One git probe per process tree.** `quorum-git`, the `bin/` helpers and the hooks source `libexec/git-probe.sh`,
  which finds a working git once (the one on PATH, else a candidate from `QUORUM_GIT_CANDIDATES`) and exports it as
  `QUORUM_GIT_USE`, with `QUORUM_GIT_PROBE` holding the key it was found under: `PATH` and the candidates. A child
  reuses the answer only when the key matches its own `PATH` and candidates and the value is `git` or an executable
  absolute path; anything else, such as a stale export from another shell, means a fresh probe.
- **One task lookup per hook.** `quorum-active-task --all` prints the slug, root, code and main trees on four lines,
  with an empty first line when there's no active task, from one `rev-parse` per directory. It exits 1 with no
  output when a path holds a newline, and `hooks/task-context.sh` then asks the four single modes instead.
  `quorum-state --root DIR`, given right after `--task SLUG`, takes DIR as the root that holds `.tasks/` instead of
  resolving it again.
- **The stop check skips an unchanged tree.** After a pass, `stop-verify.sh` writes a key for the tree to
  `.tasks/<task>/verify-pass`, and a later stop with the same key exits at once without running the checks. Any
  failure deletes the stamp. What the key covers, and what turns the skip off, is in
  [Guardrails](guardrails.md#known-limits).
- **`Final proof only.` rows.** An `eval.md` row whose Passes when starts with `Final proof only.` is left out of the
  build proof and reported `SKIPPED` with Evidence `final proof only`; the final proof runs it, and
  `quorum-validate proof` fails a `proof-final.md` that doesn't report it `PASS`. Use it for a full suite that takes
  minutes.
- **Parallel bats.** `assets/src/run-bats.sh -r tests/` runs `bats --jobs N`, N the CPU count, when GNU parallel is
  installed, and plain `bats` with the same arguments otherwise.
- **The benchmark.** `assets/src/bench-hooks.sh` counts the git processes and the median time of each PreToolUse
  hook for one Bash call, on a temporary repo with a building task. `--plugin DIR` measures another checkout, such
  as a worktree of an older commit.

**Upgrading from 0.11.** Nothing in an existing repo has to change: its `eval.md`, `verify-completion.sh` and tasks
keep working, and the stop skip and the shared probe need no setup. To opt in to the rest, mark slow `eval.md` rows
`Final proof only.` and run bats with `assets/src/run-bats.sh`.

</details>
