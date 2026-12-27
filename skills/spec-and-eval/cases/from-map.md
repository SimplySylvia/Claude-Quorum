<!-- A case of skills/spec-and-eval/steps.md, read only when it comes up. "Step 4" here is a step of
     that file, and the values in angle brackets are the ones it uses. -->

# From a map

`--from-map <map> <n>` starts task `<n>` of `.tasks/map-<map>/tasks.md`, the tasks a cleared map (`/quorum:map`)
handed off. The map already made the decisions this task rests on, so these change:

1. **Before step 2,** take the task: `quorum-map --map <map> claim-task <n> <session>` (add `--stack` with
   `--on <slug>`: it prints that slug again). It holds the task for this
   session until step 4.1 creates it, so no other session starts it too. On exit 3 another session took it: say so, and
   stop. On exit 1 it isn't ready. Look at `quorum-map --map <map> tasks`: if it's `blocked`, say which tasks it waits on
   and that they must merge first (a branch made now wouldn't have their code); if a task already started from it, say
   which (its slug and status). Then stop. If you stop before step 4.1 for any reason, give it back with
   `quorum-map --map <map> release-task <n> <session>`.
2. **The request** is task `<n>`'s line, and the map's destination says why: don't ask it again. Ask its tier as
   step 3's tier question, with the map's tier as the recommended option (the usual tier rules still apply, and HIGH
   still needs the user's yes): `<plugin root>/skills/pipeline-laws/asking.md` rule 2 names this exception. Propose
   research as **no**, the research question's recommended option, unless `--research` or `--deep-research` is
   given: the map's research tickets already answered what it needed.
3. **Don't ask what the map decided.** Run `quorum-map --map <map> decisions <n>`: the destination, what's out of
   scope, and each decision the task cites. Read it before step 2, and cite it instead of asking again.
4. **In step 4.1,** save that output to `.tasks/<slug>/decisions.md` before the joined call, and the call also runs
   `quorum-state --task <slug> set map <map>` and `quorum-state --task <slug> set map_task <n>`.
   **With `--on <base>`,** this working tree doesn't have the code the task builds on. Until step 4.1, read that code in the
   base task's worktree (`quorum-state --task <base> get worktree`), or with `git show <its branch>:<path>`. The joined
   call also runs `quorum-state --task <slug> set base_task <base>`. Right after it, make the task's worktree and move there,
   as `<plugin root>/skills/build/steps.md` section 2, **In its own worktree**, items 1 to 3 say, then run
   `quorum-state --task <slug> clear base_sha`: nothing is built yet, and the build records it again. The rest of the spec,
   the plan and the build run in that worktree. When it can't be made, run `quorum-state --task <slug> clear base_task`, save
   the question `<base> has to merge before this task can start` as `end`, and stop: this task waits for that merge.
5. **In step 5,** each decision that constrains this task becomes a requirement or a non-goal, in its own words,
   and the map's out-of-scope items that touch this task become non-goals. If the code shows a decision can't be
   met as the map made it, say so and ask; don't plan around it. `/quorum:map <map> --revise` reopens it.
