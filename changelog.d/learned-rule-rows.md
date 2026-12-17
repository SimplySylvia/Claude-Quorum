### Added

- **See which learned rule decided a finding.** Each review round and the end gate list the learned rules the
  reviews cited, with kept or dropped and the finding; `quorum-learned-rule cited <slug>` prints the same rows. At the
  end gate, "Wrong here" removes the rule or points you to `/quorum:codify-lesson` to rewrite it. It never restores a
  finding.
