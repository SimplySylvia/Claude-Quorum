### Changed

- **A simplify pass keeps the guards, and reuses before it keeps new code.** `skills/simplify-diff/steps.md` gains a
  keep-list of six kinds of code a simplify pass never removes, weakens or rewrites away: validation at a boundary,
  error handling, security checks, accessibility, tests, and what is deliberate (code a requirement asks for, or a
  comment says is there on purpose). It also gains a reuse ladder of three rungs the pass tries before it keeps new
  code the task added: code the repo already has, the language's standard library, a dependency already installed
  (it never adds one). Both apply within lines the task changed, and the keep-list wins over the ladder. The pass
  writes what it kept and what it replaced to `.tasks/<slug>/simplify.md`, and ends its reply with the two counts.
