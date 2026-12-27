# Leaving Quorum to work on its own

[← Back to the README](../README.md)

A task can run for an hour, and permission prompts are what usually stops it. This page says which Claude Code setting
removes them, what still protects your repo, and what changes when the task runs in the cloud. The settings are Claude
Code's own, checked against its documentation in December 2026; Quorum neither turns them on nor off.

| You want | Use |
|---|---|
| Fewer prompts on your own computer | [Auto mode](#auto-mode) |
| A limit on what commands can reach | [The sandbox](#the-sandbox), or a container |
| Certain commands never to run | [Deny rules](#deny-rules) |
| The task to go on with your computer off | [A cloud session](#in-the-cloud) |

## What still stops to ask you

None of these settings changes which questions Quorum asks. A run answers the easy ones itself in every mode and
[writes each answer down](running-a-task.md#what-it-decides-for-you). A choice of yours, a plan with something to settle
and the end gate wait for you ([Where it stops](running-a-task.md#where-it-stops)). A task that waits
[keeps its question](running-a-task.md#when-a-task-waits), the Quorum panel lists it, and a run from a map goes on with the
next task meanwhile. Quorum's hooks run in every mode on your computer too,
so the checks still have to pass before a task is done.

## Auto mode

In [auto mode](https://code.claude.com/docs/en/permission-modes#eliminate-prompts-with-auto-mode), a second model checks
each command in place of a prompt. Press **Shift+Tab** in the terminal until the mode reads auto, or start with
`claude --permission-mode auto`.

- **It blocks what can't be undone**, such as a force push, `git reset --hard`, or a production deploy, unless you asked
  for exactly that. "Clean up the branch" doesn't count as asking for a force push.
- **It lets Claude push to the repo you're in**, the default branch included. For a prompt before each push, add
  `Bash(git push *)` to `permissions.ask` in your settings.
- **After 3 blocks in a row, or 20 in a session, it goes back to asking you.** Approve the command it asks about, and auto
  mode goes on. If the same address is blocked again and again, tell auto mode about it with `/auto-mode-setup`.
- **Quorum's agents are checked by the same rules** as the main session.

## Deny rules

A deny rule stops a command before auto mode sees it, and no request overrides it, yours included.
`/quorum:init-pipeline` offers a set for commands that lose work for good
([what it offers](reference.md#quoruminit-pipeline)). They match the way Claude usually writes a command, so they catch
accidents. They aren't a wall ([Known limits](guardrails.md#known-limits)).

## The sandbox

The [sandbox](https://code.claude.com/docs/en/sandboxing) limits what a command can change and connect to while it runs. By
default that is the folder you started in and a temporary one, and no website you haven't allowed. Turn it on with
`/sandbox`. It works on macOS, Linux and WSL2, not on Windows itself.

- **It covers commands, not Claude's own file edits**, and not hooks. Quorum's Stop hook runs your checks outside it.
  The same checks can therefore fail when Claude runs them and pass in the hook, usually because a test needs the network
  or writes outside the folder. Allow that address or folder in `/sandbox`.
- **Database drivers often can't connect from inside it.** Claude Code's
  [troubleshooting page](https://code.claude.com/docs/en/sandbox-troubleshooting) shows what to do.
- **In auto mode, Claude can run a failed command again outside it** without asking you. For a firm limit, run Claude Code
  in a container or a virtual machine.

## In the cloud

A cloud session works on a fresh copy of your repo, on a machine that isn't yours. Three things change:

- **Quorum has to be turned on for your account.** Plugins installed only on your computer don't come along, and neither do
  the marketplaces your repo's settings name. Add it from the **Cloud session** tab that
  [Install a plugin](https://code.claude.com/docs/en/plugins/install#install-a-plugin) describes.
- **`.tasks/` isn't there.** It's never committed, so a task you started on your computer can't be picked up in the cloud,
  and a task's records are lost with the cloud machine. Push the branch before you leave it.
- **There are no panels.** Everything Quorum tells you is in the chat ([The dashboard](dashboard.md)).

Which of the repo's settings count depends on how the session was started:

| | Your computer | Cloud session, one repo | Cloud thread in a project |
|---|---|---|---|
| `CLAUDE.md` and the repo's own skills | Yes | Yes | Yes |
| The repo's deny rules | Yes | Yes | **No** |
| The repo's own hooks | Yes | Yes | **No** |

That table is about hooks in the repo's `.claude/settings.json`. Claude Code's documentation doesn't say whether a
plugin's hooks, such as Quorum's Stop hook, run in a project's cloud thread. Until you've seen it stop there, don't count on
it, and let your CI run the checks: `/quorum:init-pipeline` offers a workflow for that. Protect the default branch on GitHub
as well, because that holds wherever the push comes from.
