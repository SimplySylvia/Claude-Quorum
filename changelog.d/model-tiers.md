### Added

- A third model group. `standard_model` ("second opinion") sits between the deciding reviewers and the helpers:
  the pattern, docs and accessibility auditors, the source verifier, and the spec reviewer as the Spec Improver
  now run on it instead of the deciding model. Like the other two it defaults to `ask`, so the first task in a repo
  asks for three choices instead of two and remembers them in `.claude/quorum.json`.
- `model_overrides`, a plugin option that pulls one agent out of its group: comma-separated `<agent>=<model>`
  pairs, such as `docs-auditor=inherit,pr-writer=inherit`. A pair beats the group for every task in the repo, and
  is never asked for.

### Changed

- The dashboard's Spend line names all three groups, and a model mismatch is reported per group. A spec reviewer
  is no longer checked for a mismatch, since its group follows its persona.
