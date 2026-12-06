### Changed

- **Each Claude Code session has its own active task.** `quorum-active-task` takes `CLAUDE_CODE_SESSION_ID` as the
  session id. With an id, `--set` also writes the session's pointer, `.tasks/.active-sessions/<id>`, and a lookup
  reads the task's branch, then that pointer, and never `.tasks/.active`, so a second session in the same working
  tree no longer picks up the first one's task. `--set` prints one stderr line for each other session whose pointer
  already names the task, with the pointer's time, and still exits 0, with no lock. `--clear` removes only the
  session's own pointer, and `.tasks/.active` only when it names the same task. A session with no task is told
  which task another session has and the `--set` command that makes it its own. `/clear` and resume start a new id,
  so the task is set again there. Terminals, CI and tests, with no id, use `.tasks/.active` as before, and a task's
  worktree still resolves by its branch alone.
- **Hooks resolve the task for their own session.** The guards, `stop-verify.sh` and `record-pr.sh` export their
  stdin `session_id` as `CLAUDE_CODE_SESSION_ID` when the variable isn't already a valid id and that session
  has a pointer, so they act on the same task as the session's Bash. With no pointer they use `.tasks/.active`.
  SessionEnd removes the ended session's pointer, and the variable's when it is a different valid id.
- **The dashboard follows the session's pointer.** A session with no task of its own shows the "No active Quorum
  task" card with a line naming the tasks other sessions are working on, such as `Another session is working on
  <slug>.`
