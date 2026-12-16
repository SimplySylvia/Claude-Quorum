### Changed

- **The builder and the prover carry only the tools they use.** Each now has a `tools:` list: file tools, Bash,
  TaskStop (to stop a background command), and for the builder Skill (it uses `quorum:debugging`). Before, they
  started with every tool in your setup, MCP servers and connectors included, and re-read those definitions on
  every call: about 56K and 52K tokens of starting context, against 8K to 11K for the reviewers, which already had
  lists. The builder no longer sees your MCP tools or web search while it builds; the researcher and the planner
  are the agents that look things up. The prover still never edits.
