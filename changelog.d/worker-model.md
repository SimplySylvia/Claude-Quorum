### Added

- **A worker model for the builder.** `worker_model` is a fourth model group, holding only the builder, which writes
  the code an approved plan or a review's findings already describe. Like the other groups it defaults to `ask`, so
  the first task in a repo asks for four choices instead of three and remembers them in `.claude/quorum.json`. The
  question recommends the strongest model below your session's, not the fastest: the cheapest models take far more
  turns on multi-step work. With `--yes` and nothing chosen, the builder stays on your session's model, as before.
- `/quorum:build` takes `--models`.

### Changed

- From the second review round on, the builder's fixes run on your session's model, whatever `worker_model` says:
  the worker model has had its try at that code, and another round costs a whole review panel. `model_overrides`
  naming `builder` still beats both.
- `mechanical_model`, when empty, now means the worker model instead of your session's model.
- The dashboard's Spend line names the worker choice. The builder is left out of the model mismatch warning, since
  its later fixes run on your session's model by design.
