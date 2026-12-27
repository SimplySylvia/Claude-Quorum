#!/usr/bin/env bash
# What happened in a task, in order, for the panels to show later. Functions only: sourcing it runs nothing.
#
# task_record DIR KIND FIELD...
#     appends one row to DIR/record.tsv, `<epoch second><TAB>KIND<TAB>FIELD...`, the file opening with the line
#     `# quorum-record 1`. A tab, newline or other control character in a field becomes a space, and a field is cut at 400
#     characters. It prints nothing and always returns 0: a record that can't be written never stops the work.
#
# The kinds, and who writes each:
#     status   FROM TO                           quorum-state: the task's status changed ('-' for a new task)
#     decision HEADER QUESTION ANSWER            hooks/record-decision.sh: the person answered a question
#     agent    TYPE ID START END EFFORT PATH     hooks/save-report.sh: an agent stopped. END is `reported` (it wrote its
#                                                report), `reply` (its reply was saved in place of one) or `nothing`.
#                                                START is its first second; ID is one agent's across its stops, so the
#                                                last row of an ID is the one that holds
#     checks   RESULT COUNT                      hooks/stop-verify.sh: failed, timeout or killed, with how many in a row; or
#                                                passed, once, after any of them
#     step     K COMMIT FILES CHECKS SECONDS     quorum-say: step K was built. CHECKS is `pass` or `unconfirmed`
#     waiting  KIND QUESTION                     quorum-state wait: the task waits for the person's answer
#     resumed  KIND                              quorum-state resume: they answered it
#     choice   QUESTION ANSWER WHY               quorum-state took: a choice was taken without asking them
#     answer   N done|left WHY                   quorum-say: comment N of comments.tsv was answered
# A reader skips a kind it doesn't know. Bash 3.2 compatible.
task_record() {
  local file="$1/record.tsv" row f
  shift
  [ -d "${file%/*}" ] || return 0
  row=$(date +%s 2>/dev/null) || return 0
  for f in "$@"; do
    f=${f//[[:cntrl:]]/ }
    row="$row"$'\t'"${f:0:400}"
  done
  # One write for each line: the kernel doesn't split a short append.
  { [ -s "$file" ] || printf '# quorum-record 1\n' >> "$file"; printf '%s\n' "$row" >> "$file"; } 2>/dev/null || true
  return 0
}
