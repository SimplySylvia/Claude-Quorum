### Changed

- **Faster tool calls: one PreToolUse hook instead of three.** `hooks/pretool-guards.sh` now runs every guard
  (the blind-test guard, the check, map and run guards, and the secret guard) in one process that reads the call
  once, with one jq. The guards also read the task's state with one `quorum-state` instead of four, test credential
  paths without a process per word, and split commands in bash alone. A Bash call now starts 14 programs and 54
  forks instead of 63 and 179, and takes 74 ms instead of 205 ms on Linux (`assets/src/bench-hooks.sh`). The saving
  is larger under Git Bash on Windows, where each process costs tens of milliseconds. What each guard blocks is
  unchanged; when one call breaks two guards' rules, the first guard's refusal is the one shown.
- **One git process fewer per lookup of the active task.** `quorum-active-task` reads the checked-out branch from the
  worktree's `HEAD` file, where it ran `git branch --show-current`, and asks git only when it can't tell that way.
  The hook's Bash and Edit calls start 2 git processes instead of 3.
- **`quorum-state fields KEY...`** reads several keys in one call, one `KEY<TAB>VALUE` line per scalar and per list
  item.

### Fixed

- **For contributors: 12 test assertions that could never fail now count.** In bats, a line such as
  `! grep -q x file` doesn't fail a test (bash's `set -e` ignores a command negated with `!`). Each now ends in
  `|| false`; all of them still hold.
