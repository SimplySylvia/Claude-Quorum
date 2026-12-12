# Plan: Release notes for the plugin

- **Slug:** `plugin-kinds-demo`
- **Risk tier:** LOW
- **Approach:** Six steps: the planner agent and its skill, a stop hook, a release script, the changelog and readme, the messages file, and the infrastructure and package files. Each step changes one part of the plugin.

## Steps
1. **Teach the planner to draft release notes** — `agents/planner.md`, `skills/plan/SKILL.md` · requirements: 1
   - Why: the planner drafts the release notes from the plan.
   - Depends on: none
   - Commit: Teach the planner to draft release notes
   - Kind: agents, skills
2. **Stop a finish without release notes** — `hooks/stop-guard.sh`, `tests/hooks/stop-guard.bats` · requirements: 2
   - Why: a task can't finish while its release notes are missing.
   - Depends on: step 1
   - Commit: Stop a finish without release notes
   - Kind: hooks, tests
3. **Script the release** — `bin/quorum-release`, `libexec/release-notes.sh`, `tests/bin/quorum-release.bats` · requirements: 3
   - Why: one command gathers the notes and tags the release.
   - Depends on: step 1
   - Commit: Script the release
   - Kind: scripts, tests
4. **Say what changed** — `changelog.d/plugin-kinds-demo.md`, `README.md` · requirements: 4
   - Why: users read what changed in the changelog and the readme.
   - Depends on: steps 2, 3
   - Commit: Say what changed
   - Kind: changelog, docs
5. **Translate the release messages** — `i18n/messages.json` · requirements: 5
   - Why: the release script's messages read in each language.
   - Depends on: step 3
   - Commit: Translate the release messages
   - Kind: i18n
6. **Host the release bucket** — `main.tf`, `package.json` · requirements: 6
   - Why: the release uploads its notes to a bucket, and the package names its version.
   - Depends on: none
   - Commit: Host the release bucket

## Tests
| Requirement | Test (file and name) | What it asserts | Why it fails without the change |
|---|---|---|---|
| 2 | `tests/hooks/stop-guard.bats`: a finish without release notes is stopped | The hook blocks the finish. | There is no hook. |
| 3 | `tests/bin/quorum-release.bats`: the release gathers the notes | The script prints the notes. | There is no script. |
