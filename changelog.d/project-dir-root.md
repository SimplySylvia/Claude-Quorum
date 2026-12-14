### Fixed

- **A session opened on a folder above the repo finds its task.** Claude Code sets `CLAUDE_PROJECT_DIR` to the folder
  a session is opened on. When that folder is in no git repository and holds the repo, and the session has made a
  task its own in the repo (`.tasks/.active-sessions/<id>`), hooks now find that task, guard its check files, run
  its checks at Stop, and let agents write their reports. A repo there that the session hasn't made a task its own
  in stays outside the hooks, so its scripts never run. Such a session may have left a stray `.tasks/` folder in the
  folder above the repo: it can be deleted. The dashboard still shows no task in such a session; open the session on
  the repo to see the task there.
