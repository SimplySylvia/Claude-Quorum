### Fixed

- **A plan or spec no longer fails its check now and then for a requirement that is there.** `quorum-validate` could
  report a requirement, a ticket criterion or a review finding as missing when it wasn't. The same mistake could show a
  map's started task as ready again, miss a cycle between tickets, refuse a claim, or drop a true quote from the
  research.
