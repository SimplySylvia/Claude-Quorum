#!/usr/bin/env bash
# shellcheck disable=SC2034  # the variables are set for the hooks that source this file
# Sourced by the PreToolUse hooks: read the hook's stdin JSON once, with one jq, into the variables every guard reads.
# Not run on its own.
#
# hook_input   reads stdin into `input` and sets, each empty when the input lacks it:
#                tool     .tool_name                 cwd      .cwd
#                agent    .agent_type                session  .session_id
#                tpath    .tool_input.file_path, else .tool_input.notebook_path
#                tfile    .tool_input.file_path      tcmd     .tool_input.command
#                tsearch  .tool_input.path           tquery   .tool_input.query, else .tool_input.url
#              and QUORUM_HOOK_INPUT=1, so a guard sourced after it doesn't read stdin again. Each value is what
#              `jq -r 'EXPR // empty'` gave in a command substitution, trailing newlines dropped. Input jq can't
#              read sets them all empty and returns 1.
#
# It evals jq's @sh output, and only that: @sh single-quotes each value, so the shell sees nothing but assignments
# of quoted strings (NUL bytes, which no shell variable holds, are dropped first). The assignments are on one line,
# so a jq that writes CRLF line ends (some Windows builds) can't add a carriage return to the last value; every
# printed value was already exposed to that, as `jq -r` is. Bash 3.2 compatible.

hook_input() {
  local assign
  input=$(cat 2>/dev/null || true)
  tool='' cwd='' agent='' session='' tpath='' tfile='' tcmd='' tsearch='' tquery=''
  QUORUM_HOOK_INPUT=1
  # shellcheck disable=SC2016  # the $ signs are jq's
  assign=$(jq -j '
    def v: if . == null or . == false then "" elif type == "string" then . else tojson end
      | split("\u0000") | join("") | sub("\n+\\z"; "");
    @sh "tool=\(.tool_name | v) cwd=\(.cwd | v) agent=\(.agent_type | v) session=\(.session_id | v) ",
    (.tool_input // {} | if type == "object" then . else {} end
      | @sh "tpath=\(.file_path // .notebook_path | v) tfile=\(.file_path | v) tcmd=\(.command | v) ",
        @sh "tsearch=\(.path | v) tquery=\(.query // .url | v)")' 2>/dev/null <<<"$input") || return 1
  eval "$assign"
}
