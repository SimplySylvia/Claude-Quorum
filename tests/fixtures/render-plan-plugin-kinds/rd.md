# Release notes for the plugin

- **Slug:** `plugin-kinds-demo`
- **Risk tier:** LOW

## Requirements
1. **The planner drafts release notes.** The planner agent and the plan skill draft a task's release notes.
2. **A stop hook.** A task can't finish while its release notes are missing.
3. **A release script.** One command gathers the release notes and tags the release.
4. **The changelog and readme.** The changelog and the readme say what changed.
5. **Translated messages.** The release script's messages read in each language.
6. **A release bucket.** The release uploads its notes to a bucket, and the package names its version.

## Non-goals
- No release to a package registry.
