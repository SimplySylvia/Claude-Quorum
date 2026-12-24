# {{TITLE}}

- **Slug:** `{{SLUG}}`
- **Risk tier:** {{RISK}}. {{RISK_REASON}}
<!-- With --from-ticket, a Ticket line goes here, for example:
     **Ticket:** octo/app#12 · https://github.com/octo/app/issues/12 · snapshot 2026-11-20 in ticket.md
     written as a list item like the lines around it, with "no https link" when ticket.md's URL is none. -->
- **UI change:** {{UI}}

## Goal
<!-- One or two sentences: what the user can do after this change that they couldn't before. -->

<!-- With --from-ticket, a `## Ticket criteria` section goes here, with one list item per criterion in ticket.md,
     in one of two forms:
       AC1 → 2, 4b
       AC2 → left out: <why>
     with a reason that isn't empty, or, when the ticket lists no criteria, the single item:
       none: the ticket lists no acceptance criteria; requirements come from its summary
     Requirement numbers are N or N plus one letter, comma-separated, with no ranges or words. -->

## Requirements
<!-- Numbered, testable statements. Each one should map to a check in eval.md. For a new feature, docs to create
     or update are requirements too, starting with **Docs:** and naming the file. -->
1.

## Non-goals
<!-- What this task deliberately does not do, so reviewers don't flag it as missing. -->
-

<!-- Only when this task's PR builds on others or others build on it (a split task, or a request that names such a
     PR), a `## Linked PRs` section goes here. One list item per PR, in merge order, each a task's slug, a PR link, or,
     for a part that hasn't started, its title and what it covers:
       Before: `export-api`
       After: Export button in the report page. It adds the button and its docs.
       Also needs: octo/other-repo#7 -->

## Rollback plan (one step)
<!-- The single action that undoes this change, e.g. "Revert the merge commit", "Turn off flag X". -->

## User goal for the blind test
<!-- MEDIUM and HIGH only: one sentence a first-time user would try, and where they start (URL or command). -->
