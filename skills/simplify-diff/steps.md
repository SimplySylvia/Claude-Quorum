<!-- The steps of /quorum:simplify-diff, which /quorum:run follows too. Values in angle brackets that the caller
     gives (the plugin root, the arguments, and the plugin's settings) are listed in SKILL.md and run's SKILL.md. -->

# Simplify the diff

**Git:** if a `git` command fails with an `xcode-select` or `xcrun` error (a sandbox hiding the real git), run it
as `quorum-git`, on your PATH, with the same arguments. Quorum's own helpers already do.

Reviewers should see the smallest, clearest change that meets the spec.
Work on the active task (`quorum-active-task --adopt --by /quorum:simplify-diff`) from the repo root. When it prints
a line on stderr, say that line to the user.

**Worktree.** If `quorum-state get worktree` prints a path and `quorum-active-task --code` prints another, the
task's code is in its own git worktree: call `EnterWorktree` with that `path` first, so you and the agents you start
work there. In a worktree, run one simple command per Bash call, with no `&&`, pipes into `bash` or `python`, or
variables in a git command: Claude Code refuses a command it can't show stays inside the worktree.

1. Status must be `BUILDING` or `IN_REVIEW`, and `base_sha` must be set (`quorum-state get base_sha`). Otherwise
   say which command comes next and stop.
   **A left-over blind marker.** If `.tasks/<slug>/.blind-mode-active` is there, a blind test of this task was cut
   off: `rm -f .tasks/<slug>/.blind-mode-active`, stop any server it left running, and say so in one line. While it
   is there the source guard keeps this session and its agents from reading the code. If you know a blind test of
   this task is running in another session right now, leave the marker and stop instead: two stages can't work on
   one task at once.
2. Read `.tasks/<slug>/rd.md` and `eval.md`. Then read the whole change: `git diff <base_sha>` (committed and
   uncommitted) and `git diff --stat <base_sha>`.
3. Remove, only within lines this task added or changed:
   - debug output (`console.log`, `print`, `dbg!`, `fmt.Println` left from debugging) and commented-out code;
   - unused imports, variables, functions, and files;
   - abstractions with one caller that make the code harder to read, and options nobody uses;
   - changes unrelated to `rd.md` (reformatting, renames, drive-by edits). Mention any real bug you notice in
     untouched code instead of fixing it.
   Nothing on the keep-list ("The keep-list", below) is removed, weakened or rewritten away, whatever the four
   bullets above say. New code that repeats what the reuse ladder ("The reuse ladder", below) finds is replaced
   by it. The keep-list wins over the ladder: a replacement that would drop something on the keep-list is not
   made. An import line a reuse-ladder replacement needs, added to a file this task already changed, is the one
   exception to "don't touch lines this task didn't change" in the line below.
   Don't change behavior, and don't touch lines this task didn't change.
4. Run `bash .claude/hooks/verify-completion.sh` and the `eval.md` task checks. If anything fails, undo the
   simplification that broke it.
5. If you changed anything, commit it as one commit following the repo's commit message style (for example
   "Simplify <slug>"). Show `git diff --stat <base_sha>` before and after.
   Whether or not you commit, write `.tasks/<slug>/simplify.md`, this pass's record: it replaces the file an
   earlier pass left. It has one line for each thing you left in place because of the keep-list although one of
   step 3's four bullets covers it, and one line for each replacement the reuse ladder made. Each line starts with
   `kept:` or `replaced:`, with nothing before it:
   `kept: file:line · which of the six kinds · what it is`, or
   `replaced: file:line · what was used · the new code it replaced`. With neither, the file is the one line
   `Nothing kept by the keep-list, nothing replaced by the reuse ladder.` Then record the commit this pass ran on,
   after your commit if you made one: let `<branch>` be what `quorum-branch branch-of <slug>` prints, run
   `git rev-parse <branch>`, then run `quorum-state --task <slug> set simplified <the SHA it printed>` as its own
   call, so `/quorum:run` skips the pass while the branch's tip is unchanged. End your reply with one line that
   gives the two counts and names the file, for example
   `Kept by the keep-list: 1 · replaced by the reuse ladder: 0 · .tasks/<slug>/simplify.md`.

## The keep-list

A simplify pass never removes, weakens or rewrites away any of these six kinds of code:

- **Validation at a boundary**: a check on input where it enters (a command's arguments, a file, a request, an
  environment variable).
- **Error handling**: a caught failure, an error message, a non-zero exit, a retry or a timeout.
- **Security checks**: authentication, authorization, escaping, a secret kept out of output.
- **Accessibility**: labels, roles, alt text, focus and keyboard handling.
- **Tests**: a test, an assertion, a fixture a test reads.
- **What is deliberate**: code a requirement asks for, or code a comment says is there on purpose. Where there
  is no `rd.md` (the task's spec file), a comment is what marks code as deliberate.

An item on the list stays even when it looks unused, repeated or unrelated to what the change is for. When you
cannot tell whether code is on the list, keep it and say so in your reply.

## The reuse ladder

Before you keep new code the task added, look for something that already does the same, on these three rungs,
in this order:

- (1) code the repo already has (a helper, a constant, a component);
- (2) the language's standard library;
- (3) a dependency already installed in the repo.

The first rung that fits replaces the new code. Replace only when the behavior stays the same and the checks
still pass. Never add a dependency. Work only within lines the task added or changed; an import line the
replacement needs is the one line you may add elsewhere in a changed file. When nothing fits, the new code stays.

The next step is `/quorum:review-loop`; for a MEDIUM or HIGH task the early blind test (`/quorum:blind-test`) comes first.
