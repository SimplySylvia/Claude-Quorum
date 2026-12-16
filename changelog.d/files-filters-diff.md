### Added

- **A show filter in the Files tab.** A line under the key reads `show all  findings  changed  unplanned  not yet`;
  press `a`, `f`, `h`, `u` or `n` to show every file, files with findings, changed files, unplanned files, or files
  not changed yet. In Review, with a finding not dropped, the tree starts on `findings`. A pressed filter holds until
  the stage changes, and a filter that shows no file says so, with `press a to show all`.
- **Folder rollups.** A folder row sums its files' lines and open findings, such as `(+12 −3 · 1 open)`.
- **A file's diff on press.** In the terminal, press a changed file to see git's diff under its findings: whole hunks
  to 20 lines, then **Show all** to 400. One diff is open at a time, and each line is cut at 120 characters. It
  reads `loading diff…` while git runs, says why when it can't draw (a failure, a 10 s timeout, a path outside the
  repo or ignored), and runs again at a turn's end when the file or HEAD moved, or reads
  `changed since this diff · press to refresh`. The tree scrolls under the tab's keys line, and a row under it counts
  the rows a long diff pushes below the view.

### Changed

- **A folder row in the Files tab shows its rollup instead of `N files`.** A folder with nothing to roll up keeps
  `N files`.
- **Clean folders start folded only under `show all`.** Any other filter draws every shown file's folders open.
- **A review that kept nothing reads `no open findings`,** not `no findings`, on the Task card, the Files row and the
  map, since the `findings` filter still lists files whose findings are fixed.
