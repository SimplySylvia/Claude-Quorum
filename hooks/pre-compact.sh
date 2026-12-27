#!/usr/bin/env bash
# PreCompact hook: tell the compactor which Quorum task, run and map this session is on, so the summary keeps them.
# Claude Code joins a PreCompact hook's stdout to the compaction instructions, for a typed /compact and an automatic
# one alike (no matcher). The output is a few "Also keep: …" lines: the task, its status and that status's row of the
# pipeline laws, where its state lives, the run's saved settings, the map and its claimed tickets, and a last line
# asking to keep any pending question word for word.
# A subagent's own compaction fires this hook too, with the main session's id. The builder's (its autoCompactWindow, in
# agents/builder.md) gets lines on what its report needs; any other agent gets none, as the lines above are for the
# main session.
# It reads only (libexec/compact-note.sh: one jq, one git, plain shell; no bin/quorum-* helper), prints no JSON, and
# never blocks. It prints nothing, and exits 0, when the session has no pointer, run marker or map marker, and on any
# failure: no jq, input that isn't JSON, a bad session id, a failing git call, an unreadable file. Its stdout stays
# under 10,000 characters (Claude Code's limit for compaction instructions). Bash 3.2 compatible.
set -uo pipefail
exec 2>/dev/null
trap 'exit 0' EXIT

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
# shellcheck source=libexec/compact-note.sh
. "$HERE/../libexec/compact-note.sh" || exit 0

input=$(cat 2>/dev/null || true)
agent=$(printf '%s' "$input" | jq -r 'select((.agent_id // "") != "") | .agent_type // "-"') || agent=''
agent=${agent%$'\r'}
if [ -n "$agent" ]; then
  if [ "$agent" = quorum:builder ]; then
    echo "Also keep, word for word: the prompt you were started with, with its task slug, step or findings, and Report file line."
    echo "Also keep: which steps or findings are done, which commit holds each, and what is changed but not committed."
    echo "Also keep, word for word: for each new test, the line of its failing run that gives the reason, and its passing run; each eval.md check you ran and its result."
    echo "Also keep: each deviation from the plan, each finding you dispute with its evidence, and what you have not verified."
  fi
  exit 0
fi
# The whole output is built in one subshell: a failure part-way prints nothing.
out=$(
  cn_input "$input" || exit 1
  cn_find || exit 1
  if [ -n "$CN_SLUG" ]; then
    echo "Also keep: the Quorum task is $CN_SLUG, at status ${CN_STATUS:-unknown}."
    if [ -n "$CN_STATUS" ]; then
      row=$(cn_row "$HERE/.." "$CN_STATUS") || row=''
      if [ -n "$row" ]; then echo "Also keep: Quorum's next step at $CN_STATUS, from the pipeline laws: $row"; fi
    fi
    echo "Also keep: the task's state lives in .tasks/$CN_SLUG/ (state.md, rd.md, eval.md, plan.md)."
  fi
  if [ -n "$CN_RUN" ]; then
    cn_settings "$CN_RUN" || true
    if [ -n "$CN_SETTINGS" ]; then echo "Also keep: a /quorum:run is in progress; its saved settings: $CN_SETTINGS."
    else echo "Also keep: a /quorum:run is in progress; it has no saved settings."
    fi
    if [ -n "$CN_ESCALATED" ]; then echo "Also keep: the run stopped on an escalated task."; fi
  fi
  if [ -n "$CN_MAP" ]; then
    echo "Also keep: this session works on the Quorum map $CN_MAP; its files live in .tasks/map-$CN_MAP/."
    cn_claimed "$CN_MAIN/.tasks/map-$CN_MAP" || true
    if [ -n "$CN_TICKETS" ]; then
      more=''
      if [ "${CN_MORE:-0}" -gt 0 ]; then more=" and $CN_MORE more"; fi
      echo "Also keep: the map's claimed tickets: $CN_TICKETS$more."
    fi
  fi
  if [ -n "$CN_SLUG$CN_RUN$CN_MAP" ]; then echo "Also keep, word for word, any question still awaiting the user's answer."; fi
  exit 0
) || out=''

if [ -n "$out" ] && [ "${#out}" -lt 9999 ]; then printf '%s\n' "$out"; fi
exit 0
