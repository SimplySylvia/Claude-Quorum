#!/usr/bin/env bash
# Sourced by bin/quorum-files, bin/quorum-plan and bin/quorum-validate: where a plan step's own line lists its files,
# so the three read every plan alike. hooks/dashboard/model/plan-md.js's stepFiles is the same rule in JavaScript. Not
# run on its own. Bash 3.2 compatible.
#
# STEP_FILES_AWK defines one awk function, for a script to put before its own program:
#   step_list(line)  the part of the line that lists files: after the step's bold title (`1. **Title** — ...`,
#                    `1. **Title.** Files: ...` and `1. **Title.** ...` alike), or after the first " — " when the
#                    title isn't bold, up to " · requirements:"; "" when there is neither
# shellcheck disable=SC2034  # read by the scripts that source this file
STEP_FILES_AWK='
function step_list(line,   i, j) {
  j = 0
  if (match(line, /^[0-9]+\.[ \t]+\*\*/)) { i = RLENGTH; j = index(substr(line, i + 1), "** "); if (j) j += i + 2 }
  if (!j) { j = index(line, " — "); if (!j) return ""; j += length(" — ") }
  line = substr(line, j)
  i = index(line, " · requirements:")
  return i ? substr(line, 1, i - 1) : line
}
'
