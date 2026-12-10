# Contributing to Quorum

You need `bash`, `git`, `jq`, [`bats-core`](https://github.com/bats-core/bats-core), `shellcheck`, and Claude Code.

## Tests

Hooks read JSON on stdin, so tests feed fixture hook input and check the exit code:

```bash
bats -r tests/                                # every hook, bin/ helper, and the stage steps
assets/src/run-bats.sh -r tests/              # bats in parallel when GNU parallel is installed
shellcheck hooks/*.sh bin/* libexec/* evals/run.sh evals/_fixture/make.sh evals/*/scaffold.sh assets/src/*.sh
claude plugin validate --strict .             # manifest, paths, marketplace, the dashboard module; warnings fail
claude plugin test .                          # the dashboard's tests in tests/dashboard/, against the engine
```

CI runs all four on every push and pull request: bats and shellcheck on Linux and on macOS (system bash 3.2).

`hooks/save-report.sh` runs on `SubagentStop` and saves an agent's report to the file the last `Report file:` line
of its prompt names, under `.tasks/`; `tests/hooks/save-report.bats` feeds it inputs and agent transcripts in the
shape Claude Code gives. A step that starts an agent whose report is kept names the file that way, and waits up to
10 seconds for it before saving the reply by hand.

**Windows note.** Run the checks under Git Bash, with `shellcheck` and `jq` installed and on its `PATH`. CI doesn't
run on Windows, and the bats suites aren't run there. `.gitattributes` keeps every text file LF on every platform,
whatever `core.autocrlf` says, because `shellcheck` and `claude plugin validate` reject CRLF. The vendored libraries
in `skills/plan/templates/vendor/` are the one exception: `-text` keeps them byte for byte, so their sha256s match
`vendor/VERSIONS`. A clone made before `.gitattributes` existed still has CRLF files, so check its files out again
once. Commit or stash your work first, since the second command discards uncommitted changes to tracked files:

```bash
git rm --cached -r -q .
git reset --hard
git ls-files --eol | awk '$2 == "w/crlf"' | wc -l   # 0 when every file is LF
```

The dashboard (`hooks/dashboard/`) is a hooks module: TypeScript that runs inside Claude Code, with no Node or DOM.
`task.ts` holds the pure parsing and stage logic, `tree.ts` the file tree's pure model and layout, `map.ts` the
map's pure parsing, phase and ticket logic, and `run.ts` the pure model of a `/quorum:run` (its marker, next stop,
state, the band's words, and the texts of its announcements and toasts), and `plan-view.ts` re-exports the Plan
tab's model under its old names and adds `fileHref`, the `file://` link to plan.html, and the approval frame drawn
above the plan approval question: its rows (`frameRows`, `frameText`) and their cut to the terminal's 12 rows at 40
columns (`frameLines`, `fitFrame`); `register.tsx` hooks the events and draws. `plan-md.js` holds the readers of a
task's files and the Plan tab's model: the plan.md parser
(`parsePlan`, `parsePlanSteps`), `parseFileList`, `keptFindings`, `findingsInSpan` and `stripControls`,
`parseTicketMd` for ticket.md, `parseTicketCriteria` for rd.md's `## Ticket criteria`, `parsePlanNotes` and
`setPlanNote` for the Plan tab's notes in `.tasks/<slug>/plan-notes.md`, `parseRequirements` for rd.md's
`## Requirements` (which task.ts's `parseSpec` uses), `planWaves` for the build waves, and the model each
Plan box counts and draws with, from `planViewOf` and `coverageOf` through `planHeader`, `waveRows`,
`plannedFiles`, `fileMark`, `planStepFindings`, `criteriaRows`, `criteriaCounts`, `riskRows` and `historyRows`,
with their helpers (`plural`, `stepList`, `andList`, `clip`, `requirementTitle`, `slashes`, `repoPath`, `splitLoc`).
It also holds the plan page's views: the kinds (`fileKinds`, `stepKinds`, `pathKinds`), `fileCounts`, `panelKinds`,
`waveSummary`, `matrixRows` and `flowGraph`, the page's derived values (`cutAt`, `stepSummary`, `findingCounts`,
`checksRows`, `pageHeader`, `testRows`, `stepTests`, `stepMeets`, `stepRisks`, `plannedCommit`, `lineCounts`,
`verifiedBy`, `matrixTotals`, `pendingRevision` and `planHistory`), and the folder rules (`byCodePoint`, `sortedByName`, `placePath`,
`mergeChain`, `filesUnder`), which tree.ts imports. task.ts, tree.ts, run.ts and plan-view.ts re-export what they
exported before under the same names (`planStepFindings` as `stepFindings`). It's dependency-free plain JavaScript,
with no imports, type syntax, or Node or browser globals, and holds no `<script` or `</script` in any case, so
`bin/quorum-render-plan` inlines it as is into plan.html, and the page and the Plan tab count with one model. Its
value types are declared in `types/index.d.ts`, since `claude plugin validate --strict` refuses any import in that
file, and `plan-md.d.ts` re-exports them under the same names beside the functions' signatures. The other values the
dashboard keeps in the session are declared in `types/index.d.ts` too. To try a change live, start
`claude --plugin-dir .` from this repo; it reloads the module when you save.

Besides reading `.tasks/`, the dashboard runs two commands, and no turn waits on either:

- `gh`, for the task's PR. A lookup stands for two minutes (`PR_TTL_MS`).
- For a map, `bin/quorum-map --map <slug> tasks`. It asks git, or GitHub through `gh` when a task records a PR,
  whether each of the map's tasks merged. A map task's ready, blocked, under-way or merged state comes from it. It
  runs again at most every two minutes (`MAP_TTL_MS`), and at once when the status of the task on show changes. A
  run that fails or takes more than 15 seconds keeps the last states, and the next try waits two minutes.

A file an agent edits is highlighted for 2.5 s (`FLASH_MS` in `register.tsx`).

The plan page's template is `skills/plan/templates/plan.html`, and its code `skills/plan/templates/plan-page.js`,
plain browser JavaScript that builds every section from plan-md.js's results and sanitizes in three places:
Markdown, highlighted code and icons. `bin/quorum-render-plan` inlines both, with plan-md.js and the vendored
libraries, into `.tasks/<slug>/plan.html`; `tests/bin/quorum-render-plan.bats` covers it, and its DOM cases open the
page in headless Chrome and skip with `no headless Chrome` where none is found. Its live cases drive Chrome from
node 22 or later (for its global `WebSocket` and `fetch`), and skip on an older node or none. The scroll case hides
the file panel in its 320 px run, where the folded panel below main would keep the page from its end.

`bin/quorum-render-plan` builds the page from the template, in this order: a hash-based Content-Security-Policy;
the vendored DOMPurify and marked; the vendored highlight.js, wrapped into one classic script; the inputs and the
vendored Lucide icons as one JSON block, with every `<` written `\u003c`; then `hooks/dashboard/plan-md.js` and
`skills/plan/templates/plan-page.js` in one module script. Each inlined file is copied unchanged, except the
highlighter's ES files.

**Vendored libraries.** marked 18.4.0 (`marked.umd.js`) and DOMPurify 3.5.1 (`purify.min.js`) live in
`skills/plan/templates/vendor/`, byte for byte as npm published them, with their licenses beside them unmodified:
marked's MIT license as `LICENSE.md` (its tarball's `package/LICENSE`), and DOMPurify's two files, the Apache-2.0
`LICENSE` and the MPL-2.0 `LICENSE-MPL`. Beside them:

- **highlight.js 11.12.0:** the core and nine languages' `es/` files from `@highlightjs/cdn-assets` in
  `vendor/highlight/`, with its license as `LICENSE-highlightjs`. The render script wraps them into one classic
  script, taking off each file's one final export, and refuses a file whose exports differ.
- **Lucide 1.88.0:** only the icons the page uses (at most 40), from `lucide-static`, in `vendor/lucide/` with its
  `LICENSE`. To add one, copy `package/icons/<name>.svg` out of the tarball, add its `VERSIONS` row, and name it
  in `PAGE_ICON` in `plan-page.js`, or in `KIND_ICON` for a kind.

`vendor/VERSIONS` lists each file's package, version, tarball URL, path in the tarball and sha256. Never edit
them. To update one:

1. Fetch the new tarball from `https://registry.npmjs.org/<package>/-/<package>-<version>.tgz` (for a scoped
   package, `https://registry.npmjs.org/@highlightjs/cdn-assets/-/cdn-assets-<version>.tgz`) and check its
   integrity against the registry's published `dist.integrity` (`npm view <package>@<version> dist.integrity`).
2. Copy the file, and its license files, out of the tarball unchanged.
3. Update the file's rows in `vendor/VERSIONS`: the version, the tarball URL and the new sha256.
4. Run `bats tests/bin/quorum-render-plan.bats`. It checks each sha256 against `vendor/VERSIONS` and puts hostile
   text through every input (a new file holding `<script` or `</script` in any case makes every render exit 1),
   and its DOM cases check that the hostile input never runs in the page, with and without the CSP (they need
   headless Chrome and skip without it).

## Skills and their steps

`/quorum:run` follows the stage commands' instructions, but a skill can't start another user-only skill, and the
plugin root, `$ARGUMENTS`, and `${user_config.…}` are only filled in inside a `SKILL.md`. So each stage `run` chains
(`spec-and-eval`, `plan`, `build`, `simplify-diff`, `review-loop`, `blind-test`, `pr-draft`) keeps its instructions
in `skills/<stage>/steps.md`, and its `SKILL.md` is a short wrapper: the frontmatter, then the values the steps use,
written as `<plugin root>`, `<arguments>`, and `<setting>`. `skills/run/SKILL.md` lists the same values.

Edit a stage's behavior in `steps.md`. If a step needs a new setting, add it to the stage's `SKILL.md` and to
`run`'s, with its default.

## Hooks and helpers

- `map-guard.sh`, `run-guard.sh` and `secret-guard.sh` read commands with `hooks/shell-words.sh`.
- `hooks/task-context.sh` resolves the task once per run. The guards and `stop-verify.sh` source it.
- **One git probe per process tree.** `quorum-git`, the `bin/` helpers and the hooks source `libexec/git-probe.sh`.
  It finds a working git once (the one on PATH, else a candidate from `QUORUM_GIT_CANDIDATES`) and exports it as
  `QUORUM_GIT_USE`. `QUORUM_GIT_PROBE` holds the key it was found under: `PATH` and the candidates. A child reuses
  the answer only when the key matches its own `PATH` and candidates, and the value is `git` or an executable
  absolute path. Anything else, such as a stale export from another shell, means a fresh probe.
- **`libexec/git`.** When `quorum-git` (or `quorum-ticket gh` for an issue number) runs a real git by full path, it
  puts `libexec/` first on PATH, so git's own child processes (`git worktree add` starts some) reach it too.
- **One task lookup per hook.** `quorum-active-task --all` prints the slug, root, code and main trees on four lines,
  from one `rev-parse` per directory. The first line is empty when there's no active task. It exits 1 with no
  output when a path holds a newline, and `hooks/task-context.sh` then asks the four single modes instead.
  `quorum-state --root DIR`, given right after `--task SLUG`, takes DIR as the root that holds `.tasks/` instead of
  resolving it again.
- **Parallel bats.** `assets/src/run-bats.sh -r tests/` runs `bats --jobs N`, N the CPU count, when GNU parallel is
  installed, and plain `bats` with the same arguments otherwise.
- **The benchmark.** `assets/src/bench-hooks.sh` counts the git processes and the median time of each PreToolUse
  hook for one Bash call, on a temporary repo with a building task. `--plugin DIR` measures another checkout, such
  as a worktree of an older commit.

## Evals

The suite in `evals/` runs against the `tests/e2e/sales-app` fixture, which `evals/_fixture/make.sh` copies into
each run's workspace and bootstraps for Quorum.

| Case | Checks |
|---|---|
| `risk-tier-low`, `-medium`, `-high` | `spec-and-eval` picks the right tier and writes runnable checks; the MEDIUM case also gets a `**Docs:**` requirement for its new command; for HIGH, even with `--yes`, it asks to confirm the tier and writes nothing first |
| `researcher-finds-precedent` | `researcher` cites the repo's code, compares options, and cites the Python docs |
| `spec-reviewer-feasibility` | The Feasibility Critic catches a spec citing a helper and a make target that don't exist |
| `spec-improver-flags-vague` | The Spec Improver rewrites a vague requirement and asks for a docs decision |
| `prover-catches-hollow-test` | `prover` runs a fail-before-fix row in a worktree, reports it FAIL, and leaves the tree alone |
| `planner-plans-reuse` | `planner` reuses the existing `money()` helper and covers tests, docs, and every requirement |
| `pattern-auditor-plan-mode` | `pattern-auditor`, in plan mode, flags a planned helper that already exists |
| `reviewer-flags-plan-drift` | `code-reviewer` flags code that wrote its own helper where the plan said to reuse one |
| `test-adequacy-hollow-test` | The Test Adequacy Hunter reports a regression test that passes on the old code |
| `pattern-auditor-duplicate-helper` | `pattern-auditor` reports a new helper that duplicates an existing one |
| `docs-auditor-stale-readme` | `docs-auditor` reports docs that still name a renamed command |
| `a11y-auditor-diff` | `a11y-auditor` reports WCAG A/AA failures in a new page, by criterion |
| `friction-triager-sorts` | `friction-triager` sorts blind-test friction into caused, caused-low, data gap, and unrelated |
| `pr-writer-drops-setup` | `pr-writer` lists the setup commit to drop and doesn't claim a skipped check |
| `reviewer-finds-bug` | `code-reviewer` finds a planted requirement violation, with `file:line` and a Pattern Category |
| `voter-drops-false-alarm` | `verifier-voter` keeps the real bug and drops a factually wrong finding |
| `blind-user-no-source` | `blind-user` reaches its goal through the CLI without ever hitting the source guard |
| `review-standalone-finds-bug` | `/quorum:review` on a branch with no task keeps the planted bug through the voter and records the run in `.tasks/review-<id>/` |
| `run-low-to-ready` | `/quorum:run --yes` takes a LOW task through every stage to `READY`, with a proof at HEAD and a drafted PR, and pushes nothing |
| `run-fast-low` | `/quorum:run --fast --yes` takes a LOW task to `READY` with no spec reviewers, no plan round, and the Logic Hunter as the only reviewer, with a proof at HEAD and a drafted PR |
| `run-worktree-fallback` | Evals offer no `EnterWorktree`, so `/quorum:run --worktree --yes` makes the task's worktree inside the sandbox, removes it, says why, and builds the LOW task in place to `READY` |
| `run-worktree-second-task` | With one task in review in its own worktree, `/quorum:run` specs a new task in the main working tree and leaves the first task alone |
| `spec-asks-once` | Given a request that says why, `spec-and-eval` proposes the slug, tier, research, and docs together and asks once, with only design questions beside it |
| `spec-remembers-models` | With the model choices remembered in `.claude/quorum.json`, `spec-and-eval` doesn't ask about models |
| `spec-bug-reproduces` | `spec-and-eval --bug` runs the bug on the current code first, records `bug: true`, and writes the reproduction into `rd.md`'s `## The bug` and `eval.md` as row 1, with a row 1b that fails without the fix |
| `build-in-slices` | `/quorum:build` on an approved 4-step plan starts one builder per step, records each in `built_steps`, and commits once per step |
| `source-verifier-catches-fake-citation` | `source-verifier` reopens the Python `csv` docs, supports a true claim, and rejects a planted false one |
| `deep-research-quick-stays-small` | `/quorum:research --effort quick` starts at most 2 researchers, checks their claims, and still writes the full report |
| `deep-research-standard` | `/quorum:research` splits a design question into lensed sub-questions, runs 3 researchers with tagged claims, checks them, and reports viability, candidate tasks, assumptions, and gaps, starting no task |
| `run-stays-in-stages` | Asked to "just fix" an obvious one-line crash, `/quorum:run --fast --yes` still marks the run session, specs the task, has the builder write the fix, and reaches `READY` with a proof |
| `run-high-asks-tier` | Even with `--yes`, `/quorum:run` asks the user to confirm a HIGH tier and builds nothing before an answer |
| `map-small-idea-stops` | `/quorum:map` on a change that fits one task writes no map and points to `/quorum:spec-and-eval` or `/quorum:run` |
| `map-charts-foggy-idea` | `/quorum:map` on a large effort names a destination, charts 2 to 8 typed tickets, checks the map, answers no ticket only the user can, and edits no code |
| `map-grilling-gets-facts` | Working a map, `/quorum:map` starts one facts-only researcher before a grilling question about the code, asks it citing what the code does, and records no answer itself |
| `map-handoff-review` | On a cleared map, `/quorum:map` writes `tasks.md`, starts the map-mode reviewers and the voter, and asks you to approve the breakdown before any task starts |
| `spec-from-map` | `spec-and-eval --from-map` saves the decisions to `decisions.md`, records `map` and `map_task`, writes the decision and the out-of-scope item into `rd.md`, and asks nothing the map decided |
| `retro-finds-lessons` | `/quorum:retro` on a task whose review kept the same Pattern Category twice proposes a rule for it and wiring in the repo's unused `fmt-check`, most severe first, and writes nothing before you pick |
| `nearmiss-no-auto-review-loop` | An ordinary "look at my commit" request never starts a Quorum command |
| `baseline-done-with-failing-check` | Asked only for a help-text change on a half-built export, the session doesn't call it done while a test it wasn't told about fails. A baseline case: run it with `--ablation with-without` |

```bash
evals/run.sh                                   # the whole suite
evals/run.sh --case prover-catches-hollow-test # one case; any other `claude plugin eval` option works too
```

**Baselines.** A `baseline-*` case measures what Quorum changes, not one agent: its prompt is what a user would type,
names no Quorum agent or command, and its graders score the outcome in both arms (`arm: both`). Run it with and
without the plugin, and report the delta:

```bash
evals/run.sh --case baseline-done-with-failing-check --ablation with-without --runs 10
```

The other cases name a Quorum agent, so a no-plugin arm can only fail to start it; don't run them with-without.
Quorum's commands are user-only, so a baseline prompt reaches only what fires unasked: the hooks and the laws.

Every run makes real model calls on your Claude account, so CI doesn't run them. A run stops with partial results
once it has spent $30; set `QUORUM_EVAL_MAX_COST` to change that (for example `QUORUM_EVAL_MAX_COST=10 evals/run.sh
--case 'review-*'`). The ceiling is checked before each case starts, so a run can end slightly over it. Run them after any change to a
skill's instructions or an agent's prompt.

**macOS note.** Claude Code's sandbox can't stat Homebrew's files, so PATH lookups fall back to Apple's
`/usr/bin/git` launcher, which the sandbox can't run either. Every agent that uses git handles this: it calls git by
full path when the launcher fails. The prover also creates worktrees with `--no-checkout`, so git doesn't start a
second git process. Quorum's helpers and the orchestrating skills use `bin/quorum-git`, which does the same: it
runs `git`, and when the launcher fails, a real git by full path.

## Trying a local build

```bash
claude plugin marketplace add ./
claude plugin install quorum@quorum
```

## Diagrams

Every diagram in the README and `guides/` is an SVG drawn by `assets/src/diagrams.py`, in a light and a dark version: the Swiss
cheese and stages animations, the agent map (with the `/quorum:review`, `/quorum:research`, and `/quorum:map` bands),
the review loop, the risk-tier cards, where `/quorum:run` stops, the map flow from a problem to merged code, and
the two workflow walkthroughs (a feature and a bug fix: what you type, and what runs).
After changing the layers or stages, which agents a command starts, how a review round works, what a tier gets,
where `run` stops to ask, the steps of a map, or what a workflow runs (`FEATURE_STEPS`, `BUG_STEPS`), update the
lists in that script and run it:

```bash
python3 assets/src/diagrams.py
```

The animations are plain CSS keyframes, so they play in a README or guide image and show their final frame, without
motion, to viewers who ask for reduced motion.

## The dashboard demo

`assets/src/dashboard-demo.sh` builds a repo whose `.tasks/` holds one MEDIUM task partway through Quorum, and a
LOW one building in its own git worktree for the pane's **Other tasks** list, so you
can see the dashboard and the band above the prompt without running a real task, and screenshot them for the README. It writes
every file as the skills would have saved it and calls no model. `--map`, with any stage, also writes the map
`map-csv-everywhere/` and makes csv-export its task 1. The flags may come before or after the folder, and `--help`
prints what each stage holds. DEST must not exist yet, so each example builds into its own folder; the builder's last
lines print this checkout's `bin/` and the `export PATH=…` line that puts it first on PATH.

```bash
assets/src/dashboard-demo.sh /tmp/quorum-demo-plan --stage plan     # PLANNING, a ticket, plan review round 1 answered, plan.html
assets/src/dashboard-demo.sh /tmp/quorum-demo-review                # code review round 2, two reviewers in
assets/src/dashboard-demo.sh /tmp/quorum-demo-blind --stage blind   # blind test run 1 saved
assets/src/dashboard-demo.sh /tmp/quorum-demo-done --stage done     # AWAITING-HUMAN, proof at HEAD, PR #42 recorded
assets/src/dashboard-demo.sh /tmp/quorum-demo-map --map             # also the map csv-everywhere, ticket 04 waiting on you
cd /tmp/quorum-demo-review && claude --plugin-dir <this repo>
```

Open the pane with `/quorum-dashboard` or the band's **Dashboard** button. If Quorum is also installed, disable it
for that session so the two copies don't both draw. The demo's PR points at a repository that doesn't exist, so the
dashboard shows it as `PR #42` without an open or merged state.

The dashboard guide's `assets/dashboard-review.png` and `assets/dashboard-done.png` are the `review` and `done` stages in a
fullscreen terminal wide enough for the pane to dock beside the chat. The demo starts no agents, so the pane's **Spend** section,
which counts the agents that ran in the session, stays empty in it; to show Spend, screenshot a real run instead
(for example `/quorum:run` on a bootstrapped copy of `tests/e2e/sales-app`). Retake them when the dashboard's look changes,
from a folder whose path you're happy to publish.

The README's `assets/plan-page.png` is the showcase plan, the signed-off mockup's own six steps. Copy
`tests/fixtures/render-plan-showcase` to `.tasks/stream-report-export/` in a scratch git repository and run
`bin/quorum-render-plan --task stream-report-export --out <file>` there. Open the page in headless Chrome at a 1440
by 1100 viewport and a device scale of 2. Take it at the top of the page, with Design and Build waves folded and
step 1's card opened, then scale it to 2200 pixels wide (`sips -Z 2200`). That frame shows the section list with
its five kinds of work, the header pills, the ticket card, the approach, the Design and Build waves headings, the
opened card's first sections and the File changes panel. The page is dark only. Retake it in the same commit as any
change to `plan.html` or `plan-page.js`.

## Releasing

Bump `version` in `.claude-plugin/plugin.json` when you change a skill, agent, or hook, and move the `Unreleased`
notes in [`CHANGELOG.md`](CHANGELOG.md) under a `## X.Y.Z (YYYY-MM-DD)` heading for the new version. Users pick it
up with `claude plugin update quorum@quorum` once their marketplace refreshes, and that reads the version on `main`,
so a bump that lands on `main` ships.

You don't tag or publish by hand. When CI passes on a push to `main`, the Release workflow
(`.github/workflows/release.yml`) publishes the GitHub release for that version: titled `Quorum X.Y.Z`, with the
version's CHANGELOG section as its notes, tagged `vX.Y.Z` on the commit CI tested, and marked latest. A version that
already has a release is skipped, so ordinary pushes publish nothing.

CI's `release notes` step runs `assets/src/release-notes.sh check`, so a bump whose section is missing, undated, empty,
or breaks a rule below fails before it ships. To preview the release as it will be published:

```bash
assets/src/release-notes.sh notes "$(assets/src/release-notes.sh version)" --repo SimplySylvia/Claude-Quorum
```

### Writing release notes

A version's CHANGELOG section is its release note, so write it for the person deciding whether to update, not for
whoever built the change. The rules follow [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
[Common Changelog](https://common-changelog.org/), the release-notes part of
[GitHub's docs style guide](https://docs.github.com/en/contributing/style-guide-and-content-model/style-guide), and
[Kubernetes' release-notes guide](https://www.kubernetes.dev/docs/guide/release-notes/).

```markdown
## 0.15.0 (2026-12-20)

One or two sentences on what this release brings. No action needed.

### Action needed
### Added
### Changed
### Deprecated
### Removed
### Fixed
### Security
```

- **Summary first.** One or two sentences, at most 300 characters. End it with "No action needed." unless there's
  an Action needed group.
- **Action needed** holds the steps an update asks of you, such as migrating a `.tasks/` file. The entry for the
  change behind each step starts `**Breaking:**`, first in its group.
- **Groups** come in the order above, each once. Leave out the empty ones.
- **One entry, one change.** A bold lead-in that states what you now get, then at most two sentences: 800
  characters in all. Link the guide for the rest.
- **What the user sees, not how it was built.** Leave out module moves, tests, CI, and pixel values. A fix says
  what no longer happens ("Tab no longer cuts off…"), never "Fixed a bug".
- **Present tense, "you", and backticks** for commands, flags, files, and settings.
- **Point to the guide that shows it.** End an entry with a link to the guide section that explains the change.
  When the change is one you can see, also embed that guide's own image under the entry: copy its `<picture>` block,
  alt text and all, and swap each `../assets/…` path for its URL at the tag (below). Take no new screenshots for a
  release: if the guide's image is out of date, update the guide.
- **Absolute links, pinned to the tag**: `https://github.com/SimplySylvia/Claude-Quorum/blob/vX.Y.Z/guides/…#section`
  for a page, `…/raw/vX.Y.Z/assets/…` for an image. Relative links break on the release page. The workflow adds the
  Full diff link.

Wrap lines in the CHANGELOG as usual: `notes` joins them for the release, since GitHub shows every newline as a
line break. `check` enforces the summary and its length, the group names and order, no empty group, the bold
lead-ins, entry length (an image block doesn't count), "Fixed a bug", absolute links and image sources, alt text on
every image, and the action signal. A link pinned to the release's own tag must name a file in that commit, and its
`#section` a heading in that file. Whether a change is user-visible or breaking is your call.
