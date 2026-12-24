### Added

- **Quorum can open the pull request.** `/quorum:pr-draft` and the run's end gate show you the description, then push the
  branch and open the PR when you say yes. With `--yes`, or with a commit to drop first, you get the commands as before.
  Quorum never force-pushes and never merges a PR.
- **Large tasks can be split.** When a plan would pass about 1,000 changed lines and has parts that can merge alone, plan
  approval asks whether to split it into linked PRs. Each PR's description links the others.
- **Screenshots in the PR.** For a change to a screen, Quorum takes before and after pictures with sample data and uploads
  them. It needs a browser tool and a `gh` with `--attach`.

### Changed

- **Shorter PR descriptions.** In a repo with no PR template, the description has about 250 words that show: links to the
  ticket and related PRs, a TL;DR callout with what you need from the reviewer, what changed and why, the risk and how to
  undo it, and the test details folded. A change to logic, data flow or structure gets a diagram.
- **No credit line or private link reaches a PR.** `quorum-report-check pr` fails a draft that credits a tool or links a
  Claude chat, session or project.
