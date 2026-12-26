### Changed

- **The final proof doesn't repeat checks that just passed.** When the repo's whole check script has already passed on
  exactly the same files, the final proof counts that pass and says so. The rows in `eval.md` always run. A repo whose
  check script has no "only what changed" command gains the most: its last build or fix has already run everything.
