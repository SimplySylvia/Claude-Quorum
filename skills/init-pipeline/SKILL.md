---
name: init-pipeline
description: Bootstrap the current repo for Quorum. Detects the stack and its fast checks, adds a Verification Commands section to CLAUDE.md or AGENTS.md (keeping CLAUDE.md importing AGENTS.md), writes REVIEW.md from the review template, generates .claude/hooks/verify-completion.sh, dry-runs it, and gitignores .tasks/. Then offers what's missing of a CI workflow, deny rules for commands that can't be undone, and a saved way to run the app. Run once per repo before /quorum:spec-and-eval.
disable-model-invocation: true
argument-hint: "[--yes]"
---

# Bootstrap this repo for Quorum

Set up the project files the rest of Quorum reads. The plugin never hardcodes a stack's commands; everything comes
from the files you write here. Work from the repo root (`quorum-active-task --root`). Never edit the repo's code or
its existing config other than the files listed below.

`$ARGUMENTS` may contain `--yes`: then accept the detected commands, skip null ones, and write without asking. Use
it only when the user typed it.

Templates live in `${CLAUDE_PLUGIN_ROOT}/skills/init-pipeline/templates/`. The `bin/` helpers
(`quorum-detect-stack`, `quorum-render-review`, `quorum-render-verify`, `quorum-active-task`,
`quorum-imports-agents`, `quorum-setup`) are on your PATH.

## 1. Check what's already here

- Note whether `CLAUDE.md`, `AGENTS.md`, `REVIEW.md`, and `.gitignore` exist at the repo root, and whether `CLAUDE.md`
  or `AGENTS.md` is a symlink and to what (`ls -l CLAUDE.md AGENTS.md`, `readlink`).
  - An `AGENTS.md` that is a symlink to `CLAUDE.md` counts as no `AGENTS.md`: the repo already has one file, so skip
    everything below that needs `AGENTS.md`. An `AGENTS.md` linked to any other file is never written: it isn't
    offered for Quorum's section, but the import question (step 3) still applies.
  - When `CLAUDE.md` is a symlink, record its target, and don't count the target's section as being in `CLAUDE.md`: a
    section in a target `AGENTS.md` is in `AGENTS.md`, and one in any other target is in that target.
- On a regular `CLAUDE.md`, run `quorum-imports-agents CLAUDE.md`: exit 0 means it imports `AGENTS.md`, and 1 means it
  doesn't. It's the same rule `quorum-branch` uses for worktrees, so don't judge it by reading the file. Exit 2 means
  the file couldn't be read: say so and stop. With no `CLAUDE.md`, don't run it: the `CLAUDE.md` this skill creates
  imports `AGENTS.md` when there is one. A symlinked `CLAUDE.md` goes through step 3's symlink question.
- Note the **title** for any `CLAUDE.md` this skill creates (steps 3 and 4): the repo root folder's name
  (`basename "$(git rev-parse --show-toplevel)"`). It's the same with or without `--yes`.
- If both `REVIEW.md` and `.claude/hooks/verify-completion.sh` exist, the repo is already bootstrapped. Say so, and
  offer to re-detect the commands and update the Verification Commands section and the check script
  (AskUserQuestion where it's offered, worded as `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says).
  Never rewrite an existing `REVIEW.md` (step 4) without the user asking.
- Note which files hold a `## Verification Commands` section, a heading line outside any ```` ``` ```` or `~~~` fence:
  a regular `CLAUDE.md`, `AGENTS.md`, or a symlinked `CLAUDE.md`'s target. A section in `AGENTS.md` is Quorum's when
  `CLAUDE.md` imports `AGENTS.md` or links to it, or when there is no `CLAUDE.md` (the one this skill creates imports
  it); step 3 settles which file holds it, after the import or symlink reply.

## 2. Detect the stack

Run `quorum-detect-stack` and show the user a short table: stack, package manager, monorepo tool, and for each of
setup, build, typecheck, lint, test, dev and test_changed: the command and where it came from (`sources`). Detection
only reads files.

## 3. Confirm the commands

- Show the detected commands as a list in the message, each with its source (`sources`). A free-text answer
  corrects one.
- Unless `--yes`, ask one question per command that needs a choice (AskUserQuestion where it's offered, worded as
  `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says; this holds for every question in this step, the
  import, symlink, which-file and section questions included). A **command that needs a choice** is a `null`
  command (nothing in the repo defines it: ask what to use). Offer "none" as an option where the command may not
  apply. With no command that needs a choice, ask nothing here; step 5 still asks before anything is written.
- **Test, changed only** (`test_changed`) runs only the tests that the changes since a commit reach, for the builds
  and fixes in between: the Stop hook, the builder and the build proof run it, and the final proof runs the whole
  test command (unless the `final_checks` option is `ci`). It reads the commit from `$QUORUM_CHECK_BASE`, which
  Quorum sets, so keep that word in it as detected. Detection fills it for nx
  (`nx affected -t test --base="$QUORUM_CHECK_BASE"`) and for a test script that is one plain `vitest` or `jest`
  call. When it's `null`, offer one only if the repo's test tool selects tests by what changed since a git commit,
  uncommitted edits included, else "none": then every run runs the whole test command, as before. Never invent one
  that guesses tests from file names.
- **Setup** is what a fresh checkout needs before the checks can run, usually installing dependencies from the
  lockfile. A task built in its own git worktree (the `worktrees` option, or `--worktree`) runs it there first.
  "none" is fine when the checks need nothing installed.
- The fast checks are **typecheck, lint, and test**. At least one must be set, or the Stop hook has nothing to run;
  if all three are "none", stop and explain.
- With no `AGENTS.md` (or one linked to `CLAUDE.md`) and a regular `CLAUDE.md`, or none, ask nothing more: the section
  goes in `CLAUDE.md`, as before.
- **The import question.** When a regular `CLAUDE.md` doesn't import `AGENTS.md`, say that Claude Code isn't loading
  `AGENTS.md` by default while a `CLAUDE.md` exists, and offer to add `@AGENTS.md` as the first line after any leading
  `# ` title. Ask the import question first, in the same message as the commands, and wait for the reply. Add the
  import only on a yes. On a no, the section goes in `CLAUDE.md`, and step 9 repeats the warning.
- **The symlink question**, asked instead when `CLAUDE.md` is a symlink: never write through a symlinked `CLAUDE.md`.
  Say why: the Write tool refuses to, and clones on Windows without `core.symlinks` get a one-line file holding the
  target's path.
  - If the target is missing, or resolves outside the repo root, say so and stop: there's nothing to offer.
  - Otherwise offer to replace the link with a regular `CLAUDE.md`: a `# <title>` title (step 1), a
    `@<link target, relative to the repo root>` line, then Quorum's section, or, when the target is `AGENTS.md` and
    the section goes there, a `@REVIEW.md` line instead of the section.
  - For a target other than `AGENTS.md`, the section goes in `CLAUDE.md`. When `AGENTS.md` exists, also say that
    Claude Code isn't loading it, as the import question does. If step 1 found a Verification Commands section in the
    target, leave the target as it is and say that it holds an older section for the user to delete.
  - Replace the link only on a yes. On a no to replacing the link, or with `--yes`, write no file, say what to do by
    hand, and stop.
- **Where an existing section lives**, settled after that reply. No `CLAUDE.md` (the one this skill creates imports
  `AGENTS.md`), or a yes to the import, or to replacing a `CLAUDE.md -> AGENTS.md` link, makes `CLAUDE.md` import
  `AGENTS.md`, so a Verification Commands section step 1 found in `AGENTS.md` is then the one to update (a created
  or replacement `CLAUDE.md` then gets `@REVIEW.md` instead of a section).
  An existing section is one step 1 found; update it where it is, without asking where it goes.
  - If both files hold one, say so and ask which to keep updating (with `--yes`, `CLAUDE.md`). Leave the other
    unchanged.
  - If `AGENTS.md` holds one but `CLAUDE.md` doesn't import it, say so and leave that section unchanged: Claude Code
    isn't loading that file. The section then goes in `CLAUDE.md`, and step 5's diff shows it.
  - If the section is in an `AGENTS.md` that is a symlink, say so and leave it unchanged: a linked `AGENTS.md` is
    never written. The section then goes in `CLAUDE.md`. Tell the user that the link's target still holds an older
    section, which Claude Code also loads while `CLAUDE.md` imports `AGENTS.md`, and that they should delete it by
    hand.
- **The section question.** With no existing section, after that reply ask in a second message where Quorum's
  section goes: `CLAUDE.md` (recommended, the default, because it loads in every Claude session) or `AGENTS.md`. Offer
  `AGENTS.md` only when it exists and isn't a symlink, and `CLAUDE.md` imports it or will: this skill creates
  `CLAUDE.md`, the import was accepted, or a `CLAUDE.md -> AGENTS.md` link is being replaced. Otherwise the section
  goes in `CLAUDE.md`, and when `AGENTS.md` exists, say in one line why it wasn't offered.
- With `--yes`, ask none of these: never add the import, only warn; a new section goes in `CLAUDE.md`, and an
  existing one is updated where it is, as above.

## 4. Draft the files (don't write yet)

Write drafts to a temporary folder first.

1. **The instructions files.** Render `templates/CLAUDE.section.md` for a section in `CLAUDE.md`, or
   `templates/AGENTS.section.md` for one in `AGENTS.md`, replacing each `{{…}}` with the confirmed command in
   backticks, or `none`. In the file that gets the section:
   - If step 1 found a `## Verification Commands` section in it, replace that section, from that heading line, and
     the `## Code Review & Verification Standards` section that follows it. Keep everything else byte for byte,
     including any such heading inside a fence.
   - Otherwise append the rendered section to the end.
   - **Section in `CLAUDE.md`.** With no `CLAUDE.md`, create one: a `# <title>` title (step 1), a `## Tech Stack`
     section of 2–4 lines from the detection and the top-level folders (`ls`), then the rendered section. Don't invent
     architecture you haven't read. When `AGENTS.md` exists, leave out `## Tech Stack` since `AGENTS.md` describes it:
     the new file is the title, a `@AGENTS.md` line, then the rendered section. An accepted import adds `@AGENTS.md`
     as the first line after a leading `# ` title.
   - **Section in `AGENTS.md`.** With no `CLAUDE.md`, create one holding a `# <title>` title (step 1), a
     `@AGENTS.md` line and a `@REVIEW.md` line, and nothing else. Otherwise add a `@REVIEW.md` line right after the
     `@AGENTS.md` line, unless `CLAUDE.md` already has a `@REVIEW.md` line, and change nothing else in it.
   - **A replaced symlink.** Draft the new `CLAUDE.md` as step 3 offered it.
   - Keep a new file under 100 lines. If an existing file goes over 100, say so but don't trim the user's content.
2. **`REVIEW.md`** (only if it doesn't exist): `quorum-detect-stack | quorum-render-review --from-detect`.
   If it exists, leave it unchanged, and never touch its section 6 (Learned Rules).
3. **`.claude/hooks/verify-completion.sh`**: `quorum-render-verify` with `--typecheck`, `--lint`, and `--test` for
   each confirmed command that isn't "none", and `--changed 'test=<test_changed>'` when both test commands are set.
4. **`.gitignore`**: add a `.tasks/` line if no line already ignores `.tasks` (create the file if needed).

## 5. Show the diff and confirm

Show `diff -u` of each existing file against its draft, `AGENTS.md` and an edited `CLAUDE.md` included, and the full
text of each new file. For a replaced symlinked `CLAUDE.md`, show the link's target, then the new file's full text.
Ask the user to confirm before writing (AskUserQuestion where it's offered, worded as
`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says; skip with `--yes`).

## 6. Write

Write `.claude/hooks/verify-completion.sh` first, and `chmod +x` it. Claude Code treats `.claude/` as a protected
folder and asks before writing there; tell the user to expect that prompt. If the write is refused, don't write the
other files either: a half-set-up repo is worse than none, and a symlinked `CLAUDE.md` stays in place. Say what's left
to do.

Then write the other files and `mkdir -p .tasks`. Just before each write, check the file with `[ -L ]`: never write
through a symlink, and if one has appeared, stop and say so. Replace a symlinked `CLAUDE.md` last, after every other
write has succeeded: Write the new text to `.CLAUDE.md.quorum-new` at the repo root, then run
`mv -f .CLAUDE.md.quorum-new CLAUDE.md`. Both are in one folder, so `mv` is one rename, which replaces the link itself
and not its target. If the Write is refused, the link is untouched. If `mv` fails, say so and remove
`.CLAUDE.md.quorum-new`. Never remove the link first.

Don't commit; the user decides. Say that a task can only get its own git worktree once `CLAUDE.md`, `REVIEW.md`, and
`.claude/hooks/verify-completion.sh` are committed, and `AGENTS.md` too when it was written or `CLAUDE.md` imports
it: a worktree gets committed files only.

## 7. Dry-run the checks

Run `bash .claude/hooks/verify-completion.sh` from the repo root and show the result.

- If it passes, say so.
- If it fails, show which checks failed and the last lines of output. Explain that during a task the Stop hook
  will block "done" until these pass. Offer to change the commands (AskUserQuestion where it's offered, worded as
  `${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says). Don't fix the repo's code here.
- If a tool is missing (for example `command not found`), say which one and how the repo expects it to be installed
  if its README says. Otherwise ask, worded the same way.

## 8. Offer the extras

Quorum works without these three, so nothing here is written without a yes. With `--yes`, write none: name the missing ones in
the wrap-up. Run `quorum-setup status`, and skip a part whose `state` is `ready`. If nothing is left, go to step 9.

Ask about CI and the deny rules in one go, one question each (AskUserQuestion where it's offered, worded as
`${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/asking.md` says). Show what would be written above the questions: the
workflow's full text, and the rules as a list.

- **CI** (`ci`). `missing`, with `github` true: offer `.github/workflows/quorum-checks.yml`, the output of
  `quorum-setup ci --setup '<setup command>'` (no `--setup` when it's "none"). It runs the check script from step 6 on
  every pull request, so CI and Quorum can't drift apart. Show each line the command prints on stderr too: a version
  it had to guess. Say when a check needs a tool that neither the language nor the setup command installs, or a service
  such as a database: the workflow doesn't have it, so its first run will fail there until the user adds it.
  - `other`: the repo has its own CI, so write nothing. Name the files and say that none of them runs
    `.claude/hooks/verify-completion.sh`, and that `final_checks: ci` is safe only if they run the same checks.
  - `github` false: say that Quorum only writes GitHub workflows.
- **Deny rules** (`deny`). `missing` or `partial`: offer to add the rules in `missing` to `.claude/settings.json`. Say
  that Claude then can't run those commands in this repo, even when asked, and the user can still run them in their own
  terminal; that they match the command as Claude usually writes it, so they catch an accident and aren't a wall
  (`git -C <folder> push --force` gets past them); and that everyone who clones the repo gets them. A user who wants
  only some says which. `unreadable`: say that the file isn't plain JSON settings, and leave it alone.
  - On a yes, write what `quorum-setup deny` prints, less any rule the user left out, and show `diff -u` first: it
    keeps every other setting, though it may re-indent the file. Never write through a symlink (`[ -L ]`).
- **Running the app** (`run`). `missing`, and the repo has a dev command: tell the user that they can type
  `/run-skill-generator`, Claude Code's own command. It gets the app running from a clean start and saves the steps in
  `.claude/skills/run-<name>/`, which the blind test then follows. It's worth it when the app needs more than its dev
  command, such as a database or an env file. Don't run it, and don't write that file or a `verify` skill yourself:
  with a `verify` skill in the repo, Claude is told to run the app before every commit, and a build commits after
  every step.

## 9. Wrap up

List the files written, and suggest committing `CLAUDE.md`, `REVIEW.md`, `.claude/hooks/verify-completion.sh`, and
`.gitignore`, and `AGENTS.md` when it was written or `CLAUDE.md` imports it. When `AGENTS.md` is unchanged, say so,
and why it's named: a task's worktree gets committed files only and needs the file `CLAUDE.md` imports, so it must be
committed (if it already is, there's nothing to do for it).
- Suggest committing the workflow and `.claude/settings.json` too when step 8 wrote them.
- When the workflow was written, say that it starts working once it's pushed, that GitHub doesn't block a merge on it
  until the user makes `checks` a required check (the repo's Settings, Rules), and that `final_checks` can be set to
  `ci` once it has passed there.
- Repeat the warning that Claude Code isn't loading `AGENTS.md` when the import was declined or `--yes` skipped it, or
  when a replaced symlinked `CLAUDE.md` imports a target other than `AGENTS.md` while `AGENTS.md` exists.
- Repeat the note about an older section left in a symlinked `AGENTS.md`'s target, or in a replaced link's target,
  for the user to delete by hand.

End with what `quorum-say setup` prints, as it is: what this folder has, what is still missing, and the next step.
