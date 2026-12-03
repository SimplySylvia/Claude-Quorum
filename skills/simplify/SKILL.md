---
name: simplify
description: Simplify the current branch's own commits against the default branch, with no Quorum task. Removes what /quorum:simplify-diff removes and keeps what is on its keep-list, re-runs the checks, and leaves the edits uncommitted for you to review. It never commits.
disable-model-invocation: true
---

# Simplify the current branch

You do this pass yourself: start no agent. Work from the repo root. The command takes no arguments. There is no
task here, so none of Quorum's task guards are on: a script, `quorum-simplify`, on your PATH, checks the pass
instead, and these steps say when to run it.

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

**Protected paths.** `quorum-simplify` treats these as protected, and undoes the whole pass when one of them
changed:

- the three fixed files: the check script (`.claude/hooks/verify-completion.sh`), `.claude/settings.json` and
  `.claude/quorum.json`;
- a check config: a CI config, a commit hook, or a test, lint, type-check or format config;
- a file a `protected_paths` glob names (the plugin's option, or `.claude/quorum.json`);
- a test path. A test path has a directory named `test`, `tests`, `__tests__`, `e2e`, `cypress` or `spec`, or a
  file whose name holds `.test.` or `.spec.` or ends in `.bats`; Markdown is never a test path.

It undoes the whole pass too when a changed file is not one the range's commits changed, when anything is staged,
whatever the path, and when a file was created since `quorum-simplify mark` (step 2), ignored or not.

`.claude/settings.local.json` is Claude Code's to write during a session, so the script leaves it as it is. You
never edit it either.

1. Run `QUORUM_PROTECTED_PATHS='${user_config.protected_paths}' quorum-simplify start`. If it does not exit 0,
   stop and give its lines as the reason: it has written nothing. On exit 0 it prints the range, `<base>..<head>`:
   the commits of the current branch that the default branch does not have. Keep the range. Then run
   `git status --porcelain` and note its output, for step 7.
2. Run `bash .claude/hooks/verify-completion.sh` before your first edit. If it fails, run
   `quorum-simplify finish`, say the checks must pass before a simplify pass, and stop. When it passes, run
   `quorum-simplify mark`, still before your first edit: it lists the untracked files there now, the checks' own
   output among them, so guard can tell a file the pass created. If `mark` does not exit 0, run
   `quorum-simplify finish`, repeat its lines, and stop. When its line says a tracked file differs, the first
   check run changed that file before the pass began: say so, for the user to commit or drop that change before a
   new pass.
3. Read `git diff <range>`. Then read two sections of `${CLAUDE_PLUGIN_ROOT}/skills/simplify-diff/steps.md`,
   "The keep-list" and "The reuse ladder", and follow both; they are not repeated here. Remove, only within lines
   the range added or changed, what step 3 of that file lists, except its fourth bullet: there is no `rd.md` here
   for a change to be unrelated to. Where that file says "the task", read "the range".
4. During the pass, never:
   - edit a protected path;
   - create a file;
   - commit, stage (`git add`, `git rm`) or stash;
   - switch or create a branch;
   - write under `.tasks/`.
5. Run `quorum-simplify guard`.
   - **Exit 1:** it found a hit. Each hit is one line, `<path>: <reason>`, and it has put every file back. A file
     created during the pass, including one you made yourself, is a hit, `<path>: a file the pass created`: guard
     removes it and names it, `quorum-simplify: removed <path>` (a nested repo, `<path>/`, is removed whole, unless it held files at mark: then guard keeps it, names it and exits 2). Edit nothing more. In your reply, repeat each hit
     path and why, say every file was put back, and repeat each `removed` line. Run `quorum-simplify finish` and
     stop.
   - **Exit 2:** it could not tell. Usually it changed nothing; when its line says the tree was put back, it was.
     Either way, edit nothing more, run neither the checks nor `quorum-simplify undo`, repeat its lines, and stop.
   - **Exit 0:** it prints the paths you changed, one per line. A line that says `.claude/settings.local.json`
     changed during the pass is not a hit: note it for step 7. Go on to step 6.
6. Run `bash .claude/hooks/verify-completion.sh` again. If it passes, run `quorum-simplify finish`. If it fails,
   run `quorum-simplify undo`, which puts every tracked file back and removes no untracked file, and say which
   check failed. Repeat each `quorum-simplify: left in place: <path> (check and delete)` line it prints, and say
   those files were created during the pass and not removed, for the user to check and delete. If `undo` does not
   exit 0, repeat its lines and stop.
7. End with a reply that says:
   - what you removed;
   - each thing the keep-list kept although a removal bullet covers it;
   - each replacement the reuse ladder made;
   - each untracked file `git status --porcelain` shows now and did not show in step 1, for the user to look at.
     Guard removes and names the files the pass created (step 5), so none of those survive it; list any other, for
     example one the second check run wrote, and the files `undo` left in place;
   - that `.claude/settings.local.json` changed during the pass, when `guard` said so;
   - that the edits are uncommitted: `git diff` shows them, and `git restore .` drops them.

   When you changed nothing, say so.
