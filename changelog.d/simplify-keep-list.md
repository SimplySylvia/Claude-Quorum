### Changed

- **A simplify pass keeps the guards, and reuses before it keeps new code.** `skills/simplify-diff/steps.md` gains a
  keep-list of six kinds of code a simplify pass never removes or weakens, and never rewrites so that one is gone:
  validation at a boundary, error handling, security checks, accessibility, tests, and what is deliberate (code a
  requirement asks for, or a comment says is there on purpose). It also gains a reuse ladder of three rungs the
  pass tries before it keeps new code the task added: code the repo already has, the language's standard library, a
  dependency already installed. The first rung that fits replaces the new code, only when the behavior stays the
  same and the checks still pass; when nothing fits, the new code stays, and the pass never adds a dependency. Both
  apply within lines the task added or changed (an import line a replacement needs is the one line the pass may add
  elsewhere in a changed file), and the keep-list wins over the ladder. The pass writes what it kept and what it
  replaced to `.tasks/<slug>/simplify.md`, and ends its reply with the two counts.
