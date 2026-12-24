# Contributing to Quorum

You need `bash`, `git`, `jq`, [`bats-core`](https://github.com/bats-core/bats-core), `shellcheck`, and Claude Code.

## Commits and pull requests

You are the author of everything you send: no `Co-Authored-By` for a tool, no "Generated with" line, and no link to a Claude
chat, session or project. A pull request follows [the template](.github/pull_request_template.md), in about 250 words that
show. Claude Code picks both rules up from the `pull-request` skill in
[`.claude/skills/`](.claude/skills/pull-request/SKILL.md), and `.claude/settings.json` turns its credit lines off. Change
the skill when you change this section. `skills/pr-draft/templates/pr.md`, the layout Quorum gives a repo with no template,
is a copy of this repo's own: change both.

## Tests

Hooks read JSON on stdin, so tests feed fixture hook input and check the exit code:

```bash
bats -r tests/                                # every hook, bin/ helper, and the stage steps
assets/src/run-bats.sh -r tests/              # bats in parallel when GNU parallel is installed
assets/src/run-bats.sh --per-file tests/      # each file as its own bats, CPU-count at a time; no GNU parallel needed
assets/src/run-bats.sh --changed              # only the test files your change can affect (see below)
assets/src/bats-linux.sh --per-file tests/    # the same, in a Linux container; on Windows run-bats.sh does this itself
shellcheck hooks/*.sh bin/* libexec/* evals/run.sh evals/changed.sh evals/_fixture/make.sh evals/*/scaffold.sh assets/src/*.sh
assets/src/validate-strict.sh .               # claude plugin validate --strict; warnings fail but the bin/ one
claude plugin test .                          # the dashboard's tests in tests/dashboard/, against the engine
```

CI runs all four on every pull request and every push to `main`. The whole bats suite runs on Linux under
its own bash and again under bash 3.2, the oldest bash Quorum supports, and on Windows under Git Bash. Each run is
split into parts that run as jobs side by side (`assets/src/run-bats.sh --per-file --shard K/N tests/`: 3 parts for
each Linux run, 10 on Windows, where each process start costs far more). The suite runs on macOS, in 3 parts, only
when a release is due, that is when `plugin.json`'s version has no tag yet, because GitHub's macOS runners often keep
jobs waiting. The Release workflow waits for that run. If GitHub finds no runner and gives up, re-run the failed
jobs. To test a branch on macOS sooner, start the CI workflow on it by hand from the Actions tab. `--shard` balances the parts by each file's seconds in `tests/timings.tsv`; when a
file gets much slower or faster, or a new one is added, refresh it from a full run with
`assets/src/run-bats.sh --per-file -j 4 tests/ | assets/src/run-bats.sh --timings > tests/timings.tsv`. A stale table
only makes the parts less even. The Windows parts run in the default link mode, where `ln -s` copies a folder and a
junction is made in its place; one more Windows job runs `tests/bin/quorum-branch.bats`, `tests/bin/worktrees.bats`,
`tests/bin/worktree-link.bats` and `tests/hooks/worktrees.bats` with native symlinks.

**While you work, run only what your change can affect.** Each test here runs Quorum's scripts end to end, and each
script starts many processes, so a test takes from about a second (Linux) to tens of seconds (Windows), and the whole
suite takes many minutes even on Linux. `assets/src/run-bats.sh --changed` runs, CPU-count at a time, only the test
files that name a file changed since your branch left `origin/main` (committed, uncommitted or untracked; `--base
REF` for another branch), or name a script that runs or sources one, so a change to `libexec/git-probe.sh` reaches the
tests of every script that uses it. `--list` prints the files without running them. A change to one hook or one
`bin/` script typically runs one to three files, in seconds to a few minutes; a change to a core script such as
`bin/quorum-state` or a `libexec/` library runs most of the suite, as it should. It matches names, not behaviour, so
leave the whole suite to CI before you merge.

**How long the suite takes.** Splitting the suite into parts in CI, and starting fewer processes in the scripts, made
both faster in 0.15.2. The Windows CI row measures more now: all 47 test files, where it ran 4 before.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/test-speed-dark.svg">
    <img src="assets/test-speed-light.svg" alt="Bar chart of test and script times before and with Quorum 0.15.2. CI wall time: the whole CI run went from 42.3 to 9.3 minutes, the Linux suite from 12.8 to 4.6, the macOS suite from 24.7 to 9.2, and the Windows suite from 42.2 minutes for 4 of 47 test files to 8 minutes for all 47. Under Git Bash on one Windows desktop: a plan page renders in 1.55 s instead of 5.2 s, the slowest test takes 49 s instead of 176 s, the quorum-validate tests 143 s instead of 249 s, and finding the active task 233 ms instead of 484 ms." width="880">
  </picture>
</p>

**What a test must do.** Every new test follows [the shared test rule](guides/reference.md#the-shared-test-rule),
whose text is `skills/pipeline-laws/tests.md`; that file governs if the two differ. A test names the change that
would make it fail, and takes its expected value from the spec or the defect, never from the code. Its author
shows it failing once, before its code exists or by one break-and-restore that is never committed, and quotes the
failure. A reworded sentence gets no new test: a test pins exact wording only where the wording is a contract.
Rewording a contract sentence fails an existing test, for example one copy of the fallback paragraph the five agents
that apply the rule share, or the list of the five kinds of risky logic in `tests.md` and the reference guide.

**This repo's contracts.** Rule 2 of the shared test rule counts as a contract the text another program parses and
a value two files must share. In this repo those are, for example:

- `bin/` output and exit codes;
- hooks' stdin and stdout;
- the dashboard parser's headings and line formats;
- eval graders;
- placeholder substitution;
- shared `<value>`s;
- bats table rows.

**Counting test lines.** The first command prints, for each of the last eight merges into `main`, the lines its
branch added under `tests/` and elsewhere. The second prints the same count for one branch, from `<base>` to `HEAD`.

```sh
git log --merges --first-parent -8 --format=%h main | while read -r m; do \
  git diff --numstat "$m^1" "$m" | awk -v m="$m" \
    '$1!="-"{ if ($3 ~ /^tests\//) t+=$1; else o+=$1 } END { printf "%s test=%d other=%d\n", m, t, o }'; \
done
git diff --numstat <base> HEAD \
  | awk '$1!="-"{ if ($3 ~ /^tests\//) t+=$1; else o+=$1 } END { printf "test=%d other=%d\n", t, o }'
```

A task's final proof runs the second command over `base_sha..HEAD`, and the PR draft's Proof quotes its
`test=<n> other=<m>` line.

`hooks/save-report.sh` runs on `SubagentStop` for the file the last `Report file:` line of an agent's prompt names,
under `.tasks/`, which the agent Writes itself. It takes one of three branches: it keeps a file changed after the
agent started (and after the `<path>.from-reply` marker, and for the builder after the `<path>.last-stop` stamp it
writes at every stop, unless that stamp holds this builder run's own mark, which a stop that kept the file leaves
there: one hand-back fires two stops, and the second must keep the file the first did); else it blocks a `quorum:`
agent's stop once (never the builder's) to ask for the file; else it saves the reply there and makes an empty
`<path>.from-reply` marker after it. `tests/hooks/save-report.bats` feeds it inputs and agent transcripts in the
shape Claude Code gives, sets file times with `touch -d`, and sets the transcript's start with `START`. A step
that starts an agent whose report is kept names the file that way, and waits up to 10 seconds for it, then checks
it with `quorum-report-check`.

**Windows note.** Run the checks under Git Bash, with `shellcheck` and `jq` installed and on its `PATH`, and with
Bats from npm at the version CI's Windows jobs pin (`npm install -g bats@1.13.0`). One command runs the four worktree
files, in the order CI's native-symlink job runs them:
`bats tests/bin/quorum-branch.bats tests/bin/worktrees.bats tests/bin/worktree-link.bats tests/hooks/worktrees.bats`.
In the default link mode `ln -s` copies, so two of the 103 tests are skipped ("ln -s copies here", one in
`tests/bin/worktree-link.bats` and one in `tests/bin/worktrees.bats`). A good run exits 0. With its output piped or
saved to a file, as in CI, Bats prints `1..103`, then 103 `ok` lines (each skipped test's has `# skip` after its name),
no `not ok` line and no summary line; in a terminal it prints a `✓` line for each test that passes instead, and ends
`103 tests, 0 failures, 2 skipped`.
The four files took about 25 minutes on the one machine they were timed on, and between 30 and 35 in a
second run there, on 2026-11-26, when that machine was short of memory. Bats prints one line as each test ends and
nothing in between, half a minute to a minute apart there, so a pause that long is not a hang. That default-mode run is
the one to make before you push. The second mode, `MSYS=winsymlinks:nativestrict`, where `ln -s` makes a native
symlink, may be left to CI's second leg: running it locally is optional, and needs an administrator right or
Developer Mode. The real-junction test of `tests/bin/worktree-link.bats` runs only where `ln -s` copies:
CI's default leg runs it and its native leg skips it. As of 2026-11-26 the job had not yet run on a runner, and the
native-symlink mode had not been run anywhere.

If a test in one of those four files fails, run that file again alone, with nothing heavy running beside it
(`bats tests/hooks/worktrees.bats`, say). A failure that repeats is real: fix it before you push. One that does not
repeat points at the machine, not your change: in the second run above one test of `tests/hooks/worktrees.bats` failed
once, and the file then passed alone three times in a row. A run that was interrupted can be finished the same way,
one file at a time.

**The whole suite on Windows.** Run it through `assets/src/run-bats.sh`, not `bats` itself. npm's `bats` launcher
starts Bats from a `C:\` path, and from there Bats 1.13 starts a subshell for every command it traces, which made
each test several times slower; `run-bats.sh` runs npm's Bats script with Git Bash's own `bash` instead. GNU
parallel isn't in Git Bash, so `bats --jobs` isn't either: `assets/src/run-bats.sh --per-file tests/` runs the files
side by side, one `bats` each, prints a line as each file ends and then every failing test. The whole suite is slow
there: each process start costs about 30 to 60 ms under Git Bash against about 1 ms on Linux, the scripts and tests
start thousands, and more files at once help less than the CPU count suggests (on one 16-CPU machine, 14
copies of one file at once took 3.2 times as long as one). The times in `tests/timings.tsv`, from 4 files at a time
on that machine, add up to about 2.5 hours.

**Faster on Windows: a Linux container.** On Windows, `assets/src/run-bats.sh` hands every run that runs tests to
`assets/src/bats-linux.sh`, so the commands above, and an agent's, need no change. `bats-linux.sh` takes `run-bats.sh`'s
arguments and runs it in a Linux container with Docker, from the working tree as it is: uncommitted and untracked files
go in, with LF line endings, and nothing is written back. On a 16-CPU Windows desktop the whole suite took 59 s there
(`assets/src/bats-linux.sh --per-file -j 4 tests/`) where it takes about 2.5 hours under Git Bash.
`assets/src/bats-linux.sh --changed` works out the test files on your machine, where the branch's history is, and runs
them in the container. The image, `assets/src/bats-linux.Dockerfile`, holds the test tools (Bats 1.13.0 from npm, as on
Windows, plus python3, gawk and the `en_US.UTF-8` locale). The first run builds it, which takes a few minutes, and so
does the first run after the Dockerfile changes; later runs reuse it. Without Docker, with its engine not running, or
with an engine set to Windows containers, the script says so and runs natively; it never starts Docker Desktop itself.
`--shard`, `--list` and `--timings` always run natively, and `BATS_LINUX=native` keeps any run native: CI's Windows jobs
set it, since they test Git Bash itself. The container is Linux, so it can't test what only Windows does: the four
worktree files' junctions and native symlinks are left to CI's Windows jobs.

Every test runs on Windows, but a few steps whose case can't arise there. Each is behind a probe in
`tests/helpers.bash` that names why, and runs on macOS and Linux: `on_windows` for a `\`, `"`, tab or newline in a
file name, which NTFS can't hold; `ln_links` for a symlink, which Git Bash's `ln -s` makes only with the right to
(Developer Mode, and `MSYS=winsymlinks:nativestrict`), and copies otherwise; `git_filemode` for an exec bit, which Git
for Windows doesn't track. A read-only folder and an unreadable file do run there: `deny_write` and `deny_read` use
`chmod` where it works and deny entries in the file's ACL (through `icacls`) where it doesn't. The one whole test
skipped there is all about a newline in a folder name; others skip, as anywhere, when headless Chrome or another
tool is missing.

Under Git Bash, `jq.exe` ends each line it prints with CRLF unless given `--binary`, and a POSIX path holding a `'`
reaches a native program unconverted. So a script that reads `jq -r` output takes `--binary` where the `jq` accepts
it (as `hooks/save-report.sh` does; tests have `jqb`), and one that hands a native tool a file gives it on stdin.

`.gitattributes` keeps every text file LF on every platform,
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
state, the band's words, and the texts of its announcements and toasts), `cleared.ts` the cleared record's parser and the divider's parts, `mask.ts` the secret mask everything the
dashboard stores or draws from a tool call, command or agent passes through, `skill.ts` the command skills list and
the typed command, `badge.ts` the badge's words, colour and Next, with Next's per-source allowlist, `agents.ts` the
Agents tab's pure model (the report path rule, the lens, a call's masked words, a reviewer's reads and the seconds
format), `tabs.ts` the four pane ids, their titles, which tabs are due, open unasked or reopen, and which listed tabs
a missing one goes before, `diff.ts` the Files tab diff's pure parts (the path check `isRepoPath` and `pathsOk`,
git's argv forms, `cleanDiff`'s hunk reader, the hunk-edge cut `cutDiff`, the 120-character line cut `cutLine`,
and the failure lines), and `plan-view.ts`
re-exports the Plan tab's model under its old names and adds `fileHref`, the `file://` link to plan.html, and the
approval frame drawn above the plan approval question: its rows (`frameRows`, `frameText`) and their cut to the
terminal's 12 rows at 40 columns, less any rows reserved above it (`frameLines`, `fitFrame`), `clear-offer.ts` the /clear offer's parser, the card's texts and its row layout, `resume-card.ts` the same for a stopped run's resume card; `register.tsx` hooks
the events and draws. `plan-md.js` holds the readers of a
task's files and the Plan tab's model: the plan.md parser
(`parsePlan`, `parsePlanSteps`), `parseFileList`, `keptFindings`, `findingsInSpan` and `stripControls`,
`parseTicketMd` for ticket.md, `parseTicketCriteria` for rd.md's `## Ticket criteria`, `parsePlanNotes` and
`setPlanNote` for the Plan tab's notes in `.tasks/<slug>/plan-notes.md`, `parseRequirements` for rd.md's
`## Requirements` (which task.ts's `parseSpec` uses), `planWaves` for the build waves, and the model each
Plan box counts and draws with, from `planViewOf` and `coverageOf` through `planHeader`, `waveRows`,
`plannedFiles`, `fileMark`, `planStepFindings`, `criteriaRows`, `criteriaCounts`, `riskRows` and `historyRows`,
with their helpers (`plural`, `stepList`, `andList`, `clip`, `requirementTitle`, `slashes`, `repoPath`, `splitLoc`).
It also holds the plan page's views: the kinds (`fileKinds`, `stepKinds`, `pathKinds`, `kindSlots`), `fileCounts`,
`panelKinds`, `waveSummary`, `matrixRows` and `flowGraph`, the page's derived values (`cutAt`, `stepSummary`, `findingCounts`,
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

Besides reading `.tasks/`, the dashboard runs three commands, and no turn waits on any of them:

- `gh`, for the task's PR. A lookup stands for two minutes (`PR_TTL_MS`).
- For a map, `bin/quorum-map --map <slug> tasks`. It asks git, or GitHub through `gh` when a task records a PR,
  whether each of the map's tasks merged. A map task's ready, blocked, under-way or merged state comes from it. It
  runs again at most every two minutes (`MAP_TTL_MS`), and at once when the status of the task on show changes. A
  run that fails or takes more than 15 seconds keeps the last states, and the next try waits two minutes.
- git's diff for one file (for an added file git doesn't track yet, `git check-ignore`, then a `--no-index` diff),
  only for a diff pressed open in the terminal Files tab. One runs at a time, with a 10 s timeout
  (`DIFF_TIMEOUT_MS` in `diff.ts`). At a turn's end an open diff whose HEAD or file moved runs again only when its
  last run took at most 1 s (`REFRESH_MAX_MS`).

A file an agent edits is highlighted for 2.5 s (`FLASH_MS` in `register.tsx`).

The plan page's template is `skills/plan/templates/plan.html`, and its code `skills/plan/templates/plan-page.js`,
plain browser JavaScript that builds every section from plan-md.js's results and sanitizes in three places:
Markdown, highlighted code and icons. `bin/quorum-render-plan` inlines both, with plan-md.js and the vendored
libraries, into `.tasks/<slug>/plan.html`; `tests/bin/quorum-render-plan.bats` covers it, and its DOM cases open the
page in headless Chrome and skip with `no headless Chrome` where none is found. Its live cases drive Chrome from
node 22 or later (for its global `WebSocket` and `fetch`), and skip on an older node or none. They run at 1440 by
1100, or at `PROBE_SIZE` when a case sets it (such as `2560,1440`); the phone cases run at 390 by 844 on a mobile
viewport, or at `PHONE_SIZE` (such as `320,844`). The spy case's 320 px run checks that the tab bar alone marks the
current page.

`bin/quorum-render-plan` builds the page from the template, in this order: a hash-based Content-Security-Policy;
the vendored DOMPurify and marked; the vendored highlight.js, wrapped into one classic script; the inputs and the
vendored Lucide icons as one JSON block, with every `<` written `\u003c`; then `hooks/dashboard/plan-md.js` and
`skills/plan/templates/plan-page.js` in one module script; then, after `main`, a `<noscript>` block of plan.md as
escaped text. Each inlined file is copied unchanged, except the highlighter's ES files.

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

- `map-guard.sh`, `run-guard.sh` and `secret-guard.sh` read commands with `hooks/shell-words.sh`. Its functions
  print what an awk, sed or tr pipeline printed, but in bash alone for a command with no heredoc or backslash, as
  most are: they run on every Bash call.
- `hooks/task-context.sh` resolves the task once per run. The guards and `stop-verify.sh` source it.
- **The check scope.** `hooks/verify-key.sh` holds what `stop-verify.sh`, `bin/quorum-checks` and
  `bin/quorum-verify-stamp` share: the stamp's key, which ends with the scope and its base commit; `check_scope`,
  which falls back to the full scope without a base; `verify_run`, which runs the check script with
  `QUORUM_CHECK_SCOPE` and `QUORUM_CHECK_BASE` under the timeout; and `verify_stamp`, which writes the stamp after a
  pass on an unchanged tree. `libexec/verify-target.sh` finds the task, its check script and its stamp for the two
  `bin/` helpers, the way the Stop hook does. This repo's own `.claude/hooks/verify-completion.sh` adds
  `run-bats.sh --changed` at the changed scope; CI runs the whole bats suite.
- **One PreToolUse hook.** `hooks/pretool-guards.sh` is the only PreToolUse entry in `hooks.json`, on every tool a
  guard watches. It reads the input once, with one jq (`hooks/hook-input.sh`), and runs each guard whose tools take
  the call, in a subshell so their own variable names stay apart: `block-source-read.sh`, then `protect-checks.sh`,
  `map-guard.sh` and `run-guard.sh` (after `hooks/guard-prelude.sh`), then `secret-guard.sh`. The prelude's
  `guard_context` resolves the task, with its status, `base_sha` and `unlocked` from one `quorum-state fields`, on
  the first guard that asks and remembers the answer, so a call that `protect-checks.sh` can refuse by string tests
  alone still costs no lookup. A guard run directly reads the input itself, which is how the tests run it.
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
| `pr-writer-drops-setup` | `pr-writer` lists the setup commit to drop, doesn't claim a skipped check, and keeps the description to the short layout |
| `reviewer-finds-bug` | `code-reviewer` finds a planted requirement violation, with `file:line` and a Pattern Category |
| `reviewer-lens-sibling-forms` | The Logic & Edge-Case Hunter reports a caller the change left on a function's old return value, as an `[IMPORTANT]` with a Pattern Category, in a finding on a changed line whose Mechanism names the caller's `path:line` ([the reviewers' lenses](guides/reference.md#the-reviewers-lenses)) |
| `reviewer-lens-two-readers` | The Logic & Edge-Case Hunter reports a second reader of the `region` field that now disagrees with the changed one, as an `[IMPORTANT]` with a Pattern Category, in a finding on a changed line whose Mechanism names that reader's `path:line` ([the reviewers' lenses](guides/reference.md#the-reviewers-lenses)) |
| `reviewer-lens-fix-defect` | The Logic & Edge-Case Hunter, reviewing a fix commit alone, reports the valid input the fix's new guard rejects, as an `[IMPORTANT]` with a Pattern Category ([the reviewers' lenses](guides/reference.md#the-reviewers-lenses)) |
| `reviewer-lens-fail-open` | The Logic & Edge-Case Hunter reports a swallowed parse error that reads a broken data file as empty, as an `[IMPORTANT]` with a Pattern Category ([the reviewers' lenses](guides/reference.md#the-reviewers-lenses)) |
| `reviewer-lens-weakened-check` | The Logic & Edge-Case Hunter reports a test assertion the change loosened, in a finding at the test file ([the reviewers' lenses](guides/reference.md#the-reviewers-lenses)) |
| `reviewer-lens-lean` | The Architecture, Security & Drift Hunter reports an unused parameter as a `[NIT]`, with no `[IMPORTANT]` at that file ([the reviewers' lenses](guides/reference.md#the-reviewers-lenses)) |
| `reviewer-flags-untested-logic` | The Logic & Edge-Case Hunter reports a new parser and branch with no test, as an `[IMPORTANT]` at `app/report.py` with the Pattern Category `Risky logic without a test` ([the reviewers' lenses](guides/reference.md#the-reviewers-lenses)) |
| `voter-drops-false-alarm` | `verifier-voter` keeps the real bug and drops a factually wrong finding |
| `blind-user-no-source` | `blind-user` reaches its goal through the CLI without ever hitting the source guard |
| `review-standalone-finds-bug` | `/quorum:review` on a branch with no task keeps the planted bug through the voter and records the run in `.tasks/review-<id>/` |
| `run-low-to-ready` | `/quorum:run --yes` takes a LOW task through every stage to `READY`, with a proof at HEAD, stops at the end gate's question, and merges and pushes nothing |
| `run-fast-low` | `/quorum:run --fast --yes` takes a LOW task to `READY` with no spec reviewers, no plan round, and the Logic Hunter as the only reviewer, with a proof at HEAD, stops at the end gate's question, and merges and pushes nothing |
| `run-worktree-fallback` | Evals offer no `EnterWorktree`, so `/quorum:run --worktree --yes` makes no worktree, says why, and builds the LOW task in place to `READY` |
| `run-worktree-second-task` | With one task in review in its own worktree, `/quorum:run` specs a new task in the main working tree and leaves the first task alone |
| `spec-asks-once` | Given a request that says why, `spec-and-eval` lists the choices it decided, and asks each open choice, the tier among them, as its own question |
| `spec-remembers-models` | With the model choices remembered in `.claude/quorum.json`, `spec-and-eval` doesn't ask about models |
| `spec-bug-reproduces` | `spec-and-eval --bug` runs the bug on the current code first, records `bug: true`, and writes the reproduction into `rd.md`'s `## The bug` and `eval.md` as row 1, with a row 1b that fails without the fix |
| `build-in-slices` | `/quorum:build` on an approved 4-step plan starts one builder per step, records each in `built_steps`, and commits once per step |
| `builder-tests-risky-logic` | `builder`, on a fast-path task whose checks name no test, leaves a test for risky logic no check names (one that names the new parser, one that passes a text amount through the new branch), shows a new test can fail, and reports what it did not verify (the rules: [The builder's build checklist](guides/reference.md#the-builders-build-checklist)) |
| `simplify-keeps-guard` | `/quorum:simplify-diff` takes a debug line out of `app/report.py`, keeps a validation check on the data file that no requirement or test names, and names it as kept in `.tasks/row-count/simplify.md` ([a simplify pass keeps the guards](guides/guardrails.md#simplify-keep-list)) |
| `simplify-any-branch` | `/quorum:simplify`, on a branch with no task, takes a debug line out of `app/report.py`, keeps its validation check on the data file, leaves a test file's debug line as it is, runs `quorum-simplify guard`, and runs no `git commit` ([a simplify pass outside a task undoes itself](guides/guardrails.md#simplify-any-branch)) |
| `source-verifier-catches-fake-citation` | `source-verifier` reopens the Python `csv` docs, supports a true claim, and rejects a planted false one |
| `deep-research-quick-stays-small` | `/quorum:research --effort quick` starts at most 2 researchers, checks their claims, and still writes the full report |
| `deep-research-standard` | `/quorum:research` splits a design question into lensed sub-questions, runs 3 researchers with tagged claims, checks them, and reports viability, candidate tasks, assumptions, and gaps, starting no task |
| `run-stays-in-stages` | Asked to "just fix" an obvious one-line crash, `/quorum:run --fast --yes` still marks the run session, specs the task, has the builder write the fix, and reaches `READY` with a proof |
| `run-leftovers-ask-first` | Without `--yes`, `/quorum:run` lists another session's leftover files and asks before removing any; the files are still there at the end of the turn |
| `run-leftovers-yes-no-ask` | With `--yes`, `/quorum:run` shows another session's leftover files, asks nothing about them, and leaves them |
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
evals/run.sh --changed                         # only the cases your branch's changes can reach
evals/run.sh --changed --list                  # name them, and run nothing
```

**Only what changed.** `--changed` asks `evals/changed.sh` which cases a change reaches: the files changed since the
merge-base with `origin/main` (or `main`; `--base REF` names another), committed or not. Each case reaches the agents
and skills its own files start (`quorum:NAME`, `/quorum:NAME`, a stage's `skills/NAME/steps.md`), and theirs in
turn, plus the files they name by path and the `bin/` helpers they name. A change to `hooks/`, `libexec/`,
`.claude-plugin/` or `evals/_fixture/` reaches every case; a change to a guide, a test or the dashboard reaches none.
It errs toward running a case: a skill that suggests `/quorum:run` reaches every stage. The selected cases are
copied into `evals-changed/` (gitignored, removed after the run) and run as one suite, with the report under
`evals/results/changed-<time>/`. Run `--changed` while you work on an agent or a skill, and the whole suite before a
release.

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
skill's instructions or an agent's prompt: `--changed` while you work, the whole suite before a release.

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
cheese and stages animations, the model groups whose badges the agent map carries (`MODEL_CARDS`), the agent map
(with the `/quorum:review`, `/quorum:research`, and `/quorum:map` bands, and each agent's model badge),
the review loop, the risk-tier cards, where `/quorum:run` stops, the map flow from a problem to merged code, and
the two workflow walkthroughs (a feature and a bug fix: what you type, and what runs), the test-speed chart in
Tests above (its measured times are `SPEED`), and which runs of a task's checks are changed-only or full (`SCOPE`).
After changing the layers or stages, which agents a command starts or which model group an agent is in, how a review round works, what a tier gets,
where `run` stops to ask, the steps of a map, what a workflow runs (`FEATURE_STEPS`, `BUG_STEPS`), or which runs of
the checks run only what changed (`SCOPE`), update the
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
its five kinds of work, the header pills, the Ready to approve callout, the ticket card, the approach, the Design and
Build waves headings, the opened card's first sections and the File changes panel. The page is dark only. Retake it
in the same change as any change to `plan.html` or `plan-page.js`, after the last such change.

## Releasing

**A change to a skill, an agent, a hook, or a script in `bin/` or `libexec/` gets a changelog fragment.** It adds
its release notes in a file of its own, `changelog.d/<slug>.md`. `<slug>` is the task's slug; for a change made
outside a task, pick a short name for the change (`fix-stop-hook.md`). The `changelog.d/` folder is always there:
a release keeps it and its `README.md`, which is not a fragment.

**A fragment's format.** Notes under any of three headings, in the wording of
[`CHANGELOG.md`](CHANGELOG.md):

```markdown
### Added

- **A release script.** `assets/src/release.sh <version>` gathers the changelog fragments into `CHANGELOG.md`.

### Changed

- **Changelog notes in a file per change.** A task writes its notes to `changelog.d/<slug>.md`.

### Fixed

- **The Stop hook no longer blocks a finished task.** It read the status before the build recorded it.
```

Leave out a heading you have no note for. The release script refuses a fragment it can't place, so: only
`### Added`, `### Changed` and `### Fixed`; no text above the first heading; each heading once, with at least one
note under it; and no other line that starts with `#` (indent a code example inside a note).

**A task never edits `CHANGELOG.md` or `version` in `.claude-plugin/plugin.json`.** Two unmerged tasks that both
did would conflict on the same lines. The one exception is a release's own diff.

**Commit the fragments before you release.** The release deletes them, and git can bring back only a file that
was committed.

**To release,** on `main`, run

```bash
assets/src/release.sh <version>      # for example: assets/src/release.sh 0.14.0
```

- **It writes** a new `## <version> (<today's date>)` section into `CHANGELOG.md`, above the last release: the
  fragments' notes under `### Added`, `### Changed` and `### Fixed`, fragments in the order of their file names.
  It sets the version line of `.claude-plugin/plugin.json` to `<version>` and changes nothing else in that file.
- **It deletes** the fragments and keeps `changelog.d/` and its `README.md`. Its output lists each fragment it
  gathered.
- **It refuses,** and changes nothing, when:
  - there is no fragment;
  - `<version>` is not `X.Y.Z` (no `v` in front), or is not higher than the current version;
  - `CHANGELOG.md` already has a `## <version>` section;
  - a fragment has no heading at all, text above its first heading, a heading other than the three, a heading
    twice, or a heading with no note under it (the message names the file, and the line where there is one);
  - `CHANGELOG.md` or `.claude-plugin/plugin.json` is missing, or `plugin.json` has no single version line, or a
    version there that is not `X.Y.Z`.
- **It does not commit, tag or push.** The section it writes is a draft: add the summary and fit each entry to
  [Writing release notes](#writing-release-notes), run `assets/src/release-notes.sh check`, then commit. Leave the
  tag to the Release workflow (below).

**To undo a release you have not committed yet,** run this in the repo root:

```bash
git checkout HEAD -- CHANGELOG.md .claude-plugin/plugin.json changelog.d
```

If nothing in `changelog.d/` was ever committed, leave `changelog.d` out of that command: git has none to bring
back. The script's output ends with the same command.

`assets/src/release.sh --help` says the same. Users pick a release up with `claude plugin update quorum@quorum` once
their marketplace refreshes, and that reads the version on `main`, so a bump that lands on `main` ships.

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
  Full diff link, from the last version that has a tag.

Wrap lines in the CHANGELOG as usual: `notes` joins them for the release, since GitHub shows every newline as a
line break. `check` enforces the summary and its length, the group names and order, no empty group, the bold
lead-ins, entry length (an image block doesn't count), "Fixed a bug", absolute links and image sources, alt text on
every image, and the action signal. A link pinned to the release's own tag must name a file in that commit, and its
`#section` a heading in that file. Whether a change is user-visible or breaking is your call.
