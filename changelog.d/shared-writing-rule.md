### Added

- **One shared writing rule for the text every agent writes.** `skills/pipeline-laws/writing.md` keeps meaning and
  formats first: every fact, number and hedge keeps its strength, quoted code, paths and identifiers keep their
  words, any line a `bin/` helper, a hook or the dashboard reads keeps its form, and findings stay parseable, with
  Pattern Category names never reworded. Then it sets two modes. Strict text, such as review findings and reports,
  applies six style limits. Plain text, which is the plan's prose outside its steps, the single researcher's report
  and the PR description, applies three, and a repo's PR template or PR style wins over Plain. A glossary gives each
  pipeline term one meaning. It never touches code, commit messages, docs written into the user's repo, text an
  agent copies, or Quorum's own prompts. Every agent applies it, and every prompt that starts an agent names the
  file, apart from the blind user's. The 15 agent files share one fallback paragraph, and a test fails if one copy
  differs. The rule is based on ASD-STE100 Simplified Technical English, and it copies no STE text.
