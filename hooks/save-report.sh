#!/usr/bin/env bash
# SubagentStop hook: make sure the stopping agent's report is in the file its prompt names.
#
# A stage's steps end an agent's prompt with a line `Report file: <path>`, and the agent Writes its report there.
# The prompt is the transcript's (the input's `agent_transcript_path`) first `user` entry; of its lines that start
# with `Report file: `, the last counts. At each stop this hook takes one of three branches:
#   - Keep a fresh file. The file is fresh when it was changed after the agent started (the `timestamp` of the
#     transcript's first line, to the second), after the `<path>.from-reply` marker if there is one, and, for
#     `quorum:builder`, after the `<path>.last-stop` stamp if there is one. The hook leaves it as written and removes
#     the marker.
#   - Ask once. A `quorum:` agent other than the builder whose stop isn't already a retry (`stop_hook_active` false)
#     is blocked once: `{"decision":"block","reason":…}` on stdout, exit 0, with a reason that names the path and
#     says to Write the full report there with the Write tool. Not when the transcript's last assistant `tool_use` is
#     SubagentHandback: that call ended the agent's run (a background agent in the desktop app ends this way), so a
#     block could not resume it and the second stop would never come. Such a stop goes straight to saving the reply.
#   - Save the reply. Otherwise the report is written to the path, byte for byte: the `message` of the agent's last
#     SubagentHandback call in its transcript, or the input's `last_assistant_message` when the transcript has no
#     such call. Then an empty `<path>.from-reply` marker is made after it, so the saved file isn't fresh at a later
#     stop. An empty report writes neither file. An agent without the `quorum:` prefix always comes here.
# The builder is never asked: stop-verify.sh blocks its stops, and this hook can't see that verdict. Every builder
# stop that gets this far ends by writing `<path>.last-stop`, so a builder Write counts as fresh at that stop only,
# and the file ends with whichever came last, the builder's own Write or its last stop's reply. One hand-back fires
# two SubagentStop events, though (one as the Write lands, one as the hand-back returns), and the agent writes
# nothing between them, so a stamp holding this run's mark (`quorum-kept <start> <transcript>`, written in place of
# the empty stamp whenever the file was kept) counts as fresh too: a file kept at one stop of a run stays kept at
# that run's later stops, instead of the second stop saving the one-line hand-back over the report. A stop that
# saved a reply writes the empty stamp, and a later run's stamp holds another run's mark, so neither is fresh.
#
# Each stop that isn't asked for its report also adds an `agent` row to the task's record.tsv (libexec/task-record.sh):
# how it ended, and the report's path.
#
# The path is relative to the task root (`quorum-active-task --root` from the input's `cwd`, for the input's session:
# the main working tree, or a task's own worktree) and must pass report_path_ok (report-scope.sh): a file under
# `.tasks/`, never `rd.md`, `eval.md` or `state.md` in any letter case, and no segment that starts or ends with a
# dot, since this hook writes with no tool call for protect-checks.sh to see. The path is checked as written, and
# links are followed: the main tree's `.tasks/<slug>` is a link into the worktree of a task that has one.
#
# Anything else exits 0 without a word, neither blocking nor writing: no jq, input or a transcript it can't read, an
# empty `agent_type` or a transcript that isn't there (Claude Code fires both beside an agent's own stop), no such
# line, a path the rule refuses, a root it can't find, a target that is a directory. A start it can't read leaves
# no file fresh.
# jq gets --binary, which keeps LF line ends on Windows, only when the jq on PATH accepts it (macOS's /usr/bin/jq
# doesn't).
# Bash 3.2 compatible.
set -uo pipefail
# Only the block JSON reaches stdout, through fd 3.
exec 3>&1 >/dev/null 2>&1

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
# shellcheck source=hooks/report-scope.sh
. "$HERE/report-scope.sh" || exit 0
# shellcheck source=hooks/task-context.sh
. "$HERE/task-context.sh" || exit 0
# shellcheck source=libexec/task-record.sh
. "$HERE/../libexec/task-record.sh" || exit 0

command -v jq || exit 0
# One probe: without --binary jq on Windows writes CRLF line ends, but some jqs reject the option.
binary=
jq --binary -n empty && binary=--binary
jqb() { jq ${binary:+"$binary"} "$@"; }
input=$(cat || true)

agent_type=$(printf '%s' "$input" | jqb -r '.agent_type // empty') || exit 0
[ -n "$agent_type" ] || exit 0
transcript=$(printf '%s' "$input" | jqb -r '.agent_transcript_path // empty') || exit 0
transcript=${transcript//\\//}  # on Windows a path has backslashes
[ -f "$transcript" ] || exit 0
cwd=$(printf '%s' "$input" | jqb -r '.cwd // empty') || exit 0
cwd=${cwd//\\//}
[ -d "$cwd" ] || exit 0

# What follows `Report file: ` on the last line of the prompt that starts with it.
path=$(jqb -rs '
  [.[] | select(.type == "user")][0].message.content
  | if type == "string" then . else (map(select(.type == "text").text) | join("")) end
  | [split("\n")[] | select(startswith("Report file: "))] | last // empty | .[13:]' "$transcript") || exit 0
path=${path//\\//}
while :; do
  case "$path" in *' '|*$'\t'|*$'\r') path=${path%?} ;; *) break ;; esac
done
report_path_ok "$path" || exit 0

cd "$cwd" || exit 0
task_session "$input" "$BIN"
root=$("$BIN/quorum-active-task" --root) || exit 0
[ -n "$root" ] || exit 0
target="$root/$path"
[ ! -d "$target" ] || exit 0

# mtime FILE: its modification time in seconds. GNU stat first: there `-f` means the file system.
mtime() { stat -c %Y "$1" || stat -f %m "$1"; }

# The agent's start: the first line's timestamp, `YYYY-MM-DDThh:mm:ss[.frac]Z`, in seconds; empty when unreadable.
# Parsed by date, not jq's fromdateiso8601, which Windows jq builds have lacked.
start=
stamp=$(head -n 1 "$transcript" | jqb -r '.timestamp | strings') || stamp=
if [[ $stamp =~ ^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})(\.[0-9]+)?Z$ ]]; then
  stamp=${BASH_REMATCH[1]}
  start=$(date -u -d "${stamp}Z" +%s || date -u -j -f '%Y-%m-%dT%H:%M:%S' "$stamp" +%s) || start=
  case "$start" in ''|*[!0-9]*) start= ;; esac
fi

# newer FILE THAN: 0 when THAN is missing, or FILE's mtime is greater than THAN's.
newer() {
  local a b
  [ -e "$2" ] || return 0
  a=$(mtime "$1") && b=$(mtime "$2") || return 1
  case "$a$b" in ''|*[!0-9]*) return 1 ;; esac
  [ "$a" -gt "$b" ]
}

# This builder run's mark for its stamp, and whether the stamp already holds it: a file this run kept at an earlier
# stop. The start is in it because one agent id can come again in a later session with the same transcript name.
mark="quorum-kept $start $transcript"
kept_here() { [ -f "$target.last-stop" ] && [ "$(cat "$target.last-stop")" = "$mark" ]; }

fresh=
if [ -n "$start" ] && [ -f "$target" ]; then
  m=$(mtime "$target") || m=
  case "$m" in ''|*[!0-9]*) ;; *)
    if [ "$m" -gt "$start" ] && newer "$target" "$target.from-reply" \
      && { [ "$agent_type" != quorum:builder ] || newer "$target" "$target.last-stop" || kept_here; }; then
      fresh=1
    fi ;;
  esac
fi

ended=nothing
if [ -n "$fresh" ]; then
  rm -f "$target.from-reply"
  ended=reported
else
  case "$agent_type" in
    quorum:builder) ;;
    quorum:*)
      # Whether the run ended with a hand-back: the name of the last tool_use in an assistant entry.
      handed_back=$(jqb -rs '[.[] | select(.type == "assistant") | .message.content[]?
        | select(.type == "tool_use") | .name] | last == "SubagentHandback"' "$transcript") || handed_back=
      if [ "$handed_back" != true ] \
        && [ "$(printf '%s' "$input" | jqb -r '.stop_hook_active == true')" != true ]; then
        # shellcheck disable=SC2016 # $p is a jq variable, not the shell's
        jqb -cn --arg p "$path" '{decision: "block", reason: ("Your report is not in its file yet. Write your full "
          + "report to " + $p + " with the Write tool, then reply with one line: your report'\''s status line, then "
          + "` \u00b7 ` and that path.")}' >&3
        exit 0
      fi ;;
  esac
  # Straight from jq into a file beside the target: a shell variable would drop the newlines a report ends with.
  if mkdir -p "${target%/*}" && tmp=$(mktemp "$target.XXXXXX"); then
    # shellcheck disable=SC2016 # $input is a jq variable, not the shell's
    { printf '%s\n' "$input"; cat "$transcript"; } | jqb -js '
      .[0] as $input
      | [.[1:][] | select(.type == "assistant") | .message.content[]?
         | select(.type == "tool_use" and .name == "SubagentHandback") | .input.message | strings]
      | if length > 0 then last else ($input.last_assistant_message | strings) end' > "$tmp"
    if [ -s "$tmp" ]; then
      if mv -f "$tmp" "$target"; then : > "$target.from-reply"; ended=reply; else rm -f "$tmp"; fi
    else
      rm -f "$tmp"
    fi
  fi
fi

# The builder's stamp closes every stop that got this far, whether the file was kept or saved. A kept file's stamp
# holds this run's mark, so the same run's next stop keeps the file again rather than saving its reply over it.
if [ "$agent_type" = quorum:builder ]; then
  if [ -n "$fresh" ]; then printf '%s\n' "$mark" > "$target.last-stop"; else : > "$target.last-stop"; fi
fi

# How the agent ended, in the record of the task whose folder the report is in.
slug=${path#.tasks/}; slug=${slug%%/*}
if [ "$slug" != "$path" ] && [ -f "$root/.tasks/$slug/state.md" ]; then
  { IFS= read -r id; IFS= read -r effort; } < <(printf '%s' "$input" | jqb -r '(.agent_id // "-"), (.effort.level? // "-")')
  task_record "$root/.tasks/$slug" agent "$agent_type" "${id:--}" "${start:--}" "$ended" "${effort:--}" "$path"
fi
exit 0
