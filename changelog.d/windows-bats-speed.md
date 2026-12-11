### Changed

- **`quorum-render-plan` starts far fewer processes.** It gets the active task, the root and the code from one
  `quorum-active-task --all` (the separate calls stay for a path holding a newline), reads the page template in one
  pass instead of six, wraps the ten highlighter files in one pass instead of ten, checks the inlined files for a
  script tag with one `grep` (the per-file check runs only when that finds one, so the message still names the file),
  names the icons without `basename`, hashes the five inline parts in one run of the sha256 tool (from a temporary
  folder, so no path reaches it) instead of two processes each, and probes git once for the scripts it runs. The
  page is byte for byte the same. Under Git Bash, where each process costs tens of milliseconds, a render went from
  about 5.2 s to 1.55 s on the machine it was timed on.
- **`quorum-state path` and `get` make no scratch file.** They only read, so they no longer run `mkdir`, `mktemp`
  and `rm` in `.tasks/`.
- **The scripts run git without starting `quorum-git` first, when the git on `PATH` works.** Every script that
  reaches git through `bin/quorum-git` (so a sandbox that hides the real git behind Apple's launcher doesn't break
  it) now runs the `PATH` git itself once the git probe under this `PATH` has chosen it, through the new
  `quorum_git_via` in `libexec/git-probe.sh`; `quorum-git` still runs whenever a candidate is needed or the probe's
  answer is from another `PATH`. Under Git Bash this took about a third off a `quorum-active-task` or `quorum-branch`
  call.
- **Fewer `quorum-active-task` runs.** `quorum-branch`, `quorum-files`, `quorum-overlap`, `quorum-plan`,
  `quorum-state` and `quorum-validate` take the task, root, code and main tree from one `quorum-active-task --all`
  instead of two or three separate calls (the separate calls stay for a path holding a newline, and for the
  messages when there is no active task), and `quorum-files`, `quorum-plan`, `quorum-reviews` and `quorum-validate`
  pass the root they found to `quorum-state --root` instead of having it look the root up again. `quorum-active-task`
  itself looks a folder up once per run and checks slugs without starting `grep`.
- **`quorum-validate spec` checks the eval.md table without a process per row.** It split each row's fields and
  looked for `grep -P`, `mktemp` and `timeout` with `printf | cut | tr` and `grep` for every row and every id; it now
  does that in bash, with the same results. On the slowest test of the suite this took the run from about 176 s to
  49 s under Git Bash.
- **Each script finds its own folder without starting `dirname`.** The 34 scripts in `bin/`, `hooks/`, `libexec/`
  and `assets/src/` that set `HERE=$(cd "$(dirname "$0")" && pwd)` now take the folder from `$0` in bash; `HERE` is
  the same path as before.

### Fixed

- **`quorum-ticket` writes LF line ends on Windows.** `jq.exe` ends each line with CRLF unless given `--binary`, so
  `save` wrote a `ticket.md` with CRLF line ends and `gh` printed them; the scripts that read `ticket.md` then saw a
  stray `\r`. It now passes `--binary` when the `jq` on `PATH` accepts it, as `hooks/save-report.sh` does (macOS's
  `/usr/bin/jq` doesn't).
- **`quorum-render-review --from-detect` finds the stack's profile on Windows.** It read the stack names with
  `jq -r`, which under Windows ended each with `\r`, so no profile matched and the script stopped with "unknown
  profile". It passes `--binary` to that `jq` the same way.
- **A `quorum.json` or `plugin.json` under a path holding a `'` is read on Windows.** Under Git Bash such a path
  reached `jq.exe` unconverted, as `/c/...`, which it can't open, so the protect-checks hook silently dropped the
  `protected_paths` from `quorum.json`, the blind-test block hook its `blind_block_dirs` and `blind_block_exts`,
  and the stop hook couldn't read the plugin's version. They now give jq the file on stdin.
- **`quorum-files record` counts a file Windows won't let it read as `bin`.** It asked `[ -r ]`, which under Git Bash
  reads the mode bits and not the ACL, so git then failed on the file and the whole list was dropped. It now opens
  the file to find out.
