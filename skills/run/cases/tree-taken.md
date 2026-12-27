<!-- A case of skills/run/SKILL.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# Another task holds this working tree

Section 1, **A task's slug**, found it.

If `--set` exits non-zero, or `quorum-active-task` prints anything but `<slug>`, another task holds this working
tree. Let `<code>` be `quorum-active-task --code`. The stop message first names what holds the tree:
- when `<code>` differs from `<main>`, the worktree `<code>`: this session is in another task's worktree;
- when `<code>` is `<main>`, the branch `git -C <main> branch --show-current` prints, another task's `feat/` or
  `fix/` branch. (On any other branch, `--set` makes `quorum-active-task` print `<slug>`.)

Then it gives the fix, from where the task's code is: `quorum-state --task <slug> --root <main> get worktree`.
When `worktree` is set, say to start a session in that path. When it isn't, the code is in `<main>`: when
`<code>` differs from `<main>`, say to start a session in `<main>`. When `<main>` is on another task's `feat/` or
`fix/` branch, name that branch (if not named already) and give `git switch <default>` in `<main>` (`<default>`
as `quorum-branch default --strict` prints it), and say that this takes the main working tree off that task,
which is still building there. Then say `/quorum:run <slug>` continues, run
`quorum-run leave <session>`, and stop. This stop prints no stop card. For example:
- in `<main>` on `feat/other`, with the task's worktree set: "`<main>` is on `feat/other`, task other's branch.
  Start a session in `<worktree>`."
- in task bar's worktree, with no worktree set for the task: "This session is in `<code>`, task bar's worktree.
  Start a session in `<main>`."
