### Fixed

- **The secret guard finds a quoted password under mawk.** On systems whose `awk` is mawk 1.3.4 (Ubuntu 24.04's
  default), `quorum-secrets` missed its "possible secret" rule: a quoted value assigned to a name like `DB_PASSWORD`
  or `api_key` went into a commit unflagged. mawk misreads an "at least N" repeat when more of the pattern follows
  it; each one is now written as exactly N and then any more, which every awk reads the same way.
