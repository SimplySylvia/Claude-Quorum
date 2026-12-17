#!/usr/bin/env bash
# Sourced helper: read a Claude Code transcript and total the tokens it spent.
#
#   usage_scan FILE
#
# Prints one tab-separated line and exits 0:
#   STARTED<TAB>ENDED<TAB>MODELS<TAB>REQUESTS<TAB>INPUT<TAB>CACHE_WRITE<TAB>CACHE_READ<TAB>OUTPUT
# STARTED and ENDED are the lowest and highest `timestamp` in the file, as written (ISO-8601 UTC, so they sort as
# strings). MODELS is every distinct `message.model` seen, joined with `+`, or `-` when the file names none.
# Exits 1 with no output when the file is missing, unreadable, or holds no turn to count.
#
# Each counted turn is one API response. A response's content blocks arrive as SEVERAL assistant lines that each
# REPEAT the same `message.usage` object, so a sum per line double-counts: measured on a code-reviewer run, 16
# assistant lines carried 9 distinct `requestId`s, and the naive sum overstated cache reads by 1.7x. Lines are
# therefore deduplicated by `requestId`, the first of each kept, falling back to `uuid` for a line that has no
# request id so it still counts once.
#
# The scan streams: jq reads the file line by line and awk holds only the running totals, so a transcript of any
# length costs a constant amount of memory (0.8 s measured over a 33k-line, 3184-request session transcript).
# Every line is parsed with `fromjson?`, so a truncated or corrupt line is skipped instead of ending the scan, and
# every field is read through `strings` or `numbers`, so a field of an unexpected type reads as empty or zero.
# jq's own output is read with a trailing CR stripped, which is what jq writes on Windows without --binary.
#
#   usage_session_row MAIN ID TRANSCRIPT
#
# Writes a session's own usage to MAIN/.tasks/.usage/ID.tsv: the header line, then one row in the layout
# save-usage.sh writes, with `(session)` where an agent row names its agent. The file is rewritten, not appended.
# It writes nothing when TRANSCRIPT is empty or missing, MAIN has no .tasks folder, or the scan counts no turn. The
# caller checks ID first. hooks/session-end.sh calls it when a session ends.
#
# This file only defines two functions; sourcing it runs nothing and prints nothing.
# Bash 3.2 compatible.

# shellcheck disable=SC2034 # read by the function below, not at source time
_usage_scan_jq='
fromjson? // empty
| select(type == "object")
| [ ((.timestamp? | strings) // "")
  , (if ((.type? | strings) // "") == "assistant"
     then (((.requestId? | strings) // (.uuid? | strings)) // "") else "" end)
  , ((.message?.model? | strings) // "")
  , ((.message?.usage?.input_tokens? | numbers) // 0)
  , ((.message?.usage?.cache_creation_input_tokens? | numbers) // 0)
  , ((.message?.usage?.cache_read_input_tokens? | numbers) // 0)
  , ((.message?.usage?.output_tokens? | numbers) // 0)
  ] | @tsv'

# shellcheck disable=SC2016  # awk's $1..$7, for awk to expand, not the shell
_usage_scan_awk='
BEGIN { FS = "\t"; OFS = "\t"; n = 0; first = ""; last = "" }
{
  sub(/\r$/, "")
  if ($1 != "") {
    if (first == "" || $1 < first) first = $1
    if ($1 > last) last = $1
  }
  if ($2 == "" || ($2 in seen)) next
  seen[$2] = 1
  n += 1; tin += $4; tcw += $5; tcr += $6; tout += $7
  if ($3 != "" && !($3 in mseen)) { mseen[$3] = 1; models = (models == "" ? $3 : models "+" $3) }
}
END {
  if (n == 0) exit 1
  print first, last, (models == "" ? "-" : models), n, tin, tcw, tcr, tout
}'

usage_scan() {
  [ -f "$1" ] && [ -r "$1" ] || return 1
  command -v jq >/dev/null 2>&1 || return 1
  jq -rR "$_usage_scan_jq" "$1" 2>/dev/null | awk "$_usage_scan_awk"
}

usage_session_row() {
  local main=$1 id=$2 transcript=$3 row
  if [ -n "$transcript" ] && [ -f "$transcript" ] && [ -d "$main/.tasks" ]; then
    if row=$(usage_scan "$transcript" 2>/dev/null) && [ -n "$row" ] \
      && mkdir -p "$main/.tasks/.usage" 2>/dev/null; then
      { printf '# quorum-usage 1\n'; printf '(session)\t%s\n' "$row"; } \
        > "$main/.tasks/.usage/$id.tsv" 2>/dev/null || true
    fi
  fi
}
