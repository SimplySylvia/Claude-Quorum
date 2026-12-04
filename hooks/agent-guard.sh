#!/usr/bin/env bash
# PreToolUse hook: hold Quorum's agents, and a /quorum:run session, to their roles.
#
# The skills and agent files say who may do what; this hook makes the parts that can't be undone hold when the
# wording is misread. It acts on tool calls from a Quorum agent (the input's agent_type starts with "quorum:") and,
# for the first rule, on the main conversation of a /quorum:run session (.tasks/.run-sessions/<session id>).
#
#   1. Nothing leaves the machine. Blocked (exit 2): git push, gh pr create and gh pr merge, for every Quorum agent
#      and for a run session. Posting on a pull request or an issue (gh pr comment or review, gh issue create or
#      comment, gh api with a writing method or fields) is blocked for agents; in the main conversation of a repo
#      that has a run session or a standalone review (.tasks/review-*), it asks the user (permissionDecision "ask").
#   2. Read-only agents don't write. For every Quorum agent except the builder, the researcher and the blind user
#      (who runs the app as a user would): Edit, Write and NotebookEdit of a file in the repository outside .tasks/;
#      Bash commands that write one; and git commands that change the tree or the history. The prover may run those
#      git commands only in its own worktree, .tasks/.worktrees/. The prover and the a11y auditor run the repo's
#      own checks and scans, which may write output files, so their Bash writes aren't read; their edits and git are.
#   3. No agent writes the files that decide "done". For every Quorum agent: Edit, Write, or a Bash write of a
#      task's state.md, proof-*.md or verify-pass, or of anything under its review/, plan-review/, spec-review/ or
#      blind/ folders (the report hook saves reports there without a tool call), and quorum-state set, push, clear,
#      incr, init and log.
#   4. Reviewers judge the code, not the builder's account of it. For the reviewers and auditors: Read, Grep, Glob,
#      and Bash words naming a task's state.md, proof-*.md, or its review/, plan-review/, spec-review/ or blind/
#      folders, or a standalone review's run folders. A map's folder (.tasks/map-*) is not covered: its reviewers
#      read its tickets.
#
# Not a sandbox: a script can hide what it does. Anything else, and any failure to tell, exits 0 at once.
# Bash 3.2 compatible.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
BIN="$HERE/../bin"
# shellcheck source=hooks/shell-words.sh
. "$HERE/shell-words.sh"
# shellcheck source=hooks/task-context.sh
. "$HERE/task-context.sh"
# shellcheck source=libexec/git-probe.sh
. "$HERE/../libexec/git-probe.sh"

input=$(cat 2>/dev/null || true)
tool=$(printf '%s' "$input" | jq -r '.tool_name // empty' 2>/dev/null) || exit 0
case "$tool" in Read|Grep|Glob|Bash|Edit|Write|NotebookEdit) ;; *) exit 0 ;; esac
agent=$(printf '%s' "$input" | jq -r '.agent_type // empty' 2>/dev/null)
case "$agent" in
  quorum:*) role=${agent#quorum:} ;;
  '') role=""; [ "$tool" = Bash ] || exit 0 ;;
  *) exit 0 ;;
esac
case "$role" in
  builder|researcher|blind-user|'') read_only=0 ;;
  *) read_only=1 ;;
esac
case "$role" in
  code-reviewer|spec-reviewer|security-reviewer|pattern-auditor|docs-auditor|a11y-auditor) reviewer=1 ;;
  *) reviewer=0 ;;
esac

case "$tool" in Read|Grep|Glob) [ "$reviewer" = 1 ] || exit 0 ;; esac

cmd=""
if [ "$tool" = Bash ]; then
  cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty' 2>/dev/null)
  # The main conversation is only asked about commands that publish: leave at once for anything else.
  if [ -z "$role" ]; then case "$cmd" in *push*|*gh*) ;; *) exit 0 ;; esac; fi
fi
session=$(printf '%s' "$input" | jq -r '.session_id // empty' 2>/dev/null)
cwd=$(printf '%s' "$input" | jq -r '.cwd // empty' 2>/dev/null)
if [ -n "$cwd" ] && [ -d "$cwd" ]; then cd "$cwd" 2>/dev/null || exit 0; fi
quorum_git_probe
task_context "$BIN"
MAIN=$TASK_MAIN; [ -n "$MAIN" ] || exit 0
CODE=${TASK_CODE:-$MAIN}

in_run=0
if printf '%s' "$session" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9_-]*$' && [ -f "$MAIN/.tasks/.run-sessions/$session" ]; then
  tr -d '\r' < "$MAIN/.tasks/.run-sessions/$session" 2>/dev/null | grep -qx 'escalated' || in_run=1
fi
has_review=0
for d in "$MAIN"/.tasks/review-*/; do [ -d "$d" ] && has_review=1 && break; done

who="the $role agent"; [ -n "$role" ] || who="a /quorum:run session"
block() {
  {
    echo "BLOCKED BY QUORUM: $1"
    echo "$2"
  } >&2
  exit 2
}
ask() {
  jq -n --arg r "$1" '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: $r}}'
  exit 0
}

phys() { (cd "$1" 2>/dev/null && pwd -P) || printf '%s\n' "$1"; }
TREES="$MAIN $CODE $(phys "$MAIN") $(phys "$CODE")"

# abs PATH [BASE]: PATH as an absolute path with forward slashes, resolved against BASE (a command's cd) or the
# current directory. Prints nothing for a path the hook can't place: empty, an option, a $variable, or ~.
abs() {
  local p=${1//\\//} base=${2:-} dir
  base=${base//\\//}
  p=${p#\"}; p=${p%\"}; p=${p#\'}; p=${p%\'}
  [ -n "$p" ] || return 1
  case "$p" in *'$'*|-*|"~"*) return 1 ;; esac
  case "$base" in '') base=$(pwd) ;; /*|[A-Za-z]:/*) ;; *) base="$(pwd)/$base" ;; esac
  case "$p" in /*|[A-Za-z]:/*) ;; *) p="$base/$p" ;; esac
  dir=$(dirname "$p")
  [ -d "$dir" ] && p="$(cd "$dir" && pwd -P)/$(basename "$p")"
  printf '%s\n' "$p"
}

# in_repo PATH [BASE]: exit 0 if PATH is in the repository's working tree, outside its .tasks/. Prints it relative.
# A bare file name with no cd that doesn't exist counts as outside, as in map-guard.
in_repo() {
  local p t raw=${1//\\//}
  case "$raw" in */*) ;; *) [ -n "${2:-}" ] || [ -e "$raw" ] || return 1 ;; esac
  p=$(abs "$1" "${2:-}") || return 1
  for t in $TREES; do
    case "$p" in
      "$t"/.tasks|"$t"/.tasks/*) return 1 ;;
      "$t"|"$t"/*) printf '%s\n' "${p#"$t"/}"; return 0 ;;
    esac
  done
  return 1
}

# tasks_rel PATH [BASE]: if PATH is under a .tasks/ folder, print the part after ".tasks/".
tasks_rel() {
  local p
  p=$(abs "$1" "${2:-}") || return 1
  case "$p" in
    */.tasks/*) printf '%s\n' "${p##*/.tasks/}"; return 0 ;;
    */.tasks) echo; return 0 ;;
  esac
  return 1
}

# gate_file REL: exit 0 if REL (relative to .tasks/) is a file that decides "done", or a saved report.
gate_file() {
  case "$1" in
    ''|.*) return 1 ;;
    */review/*|*/plan-review/*|*/spec-review/*|*/blind/*) return 0 ;;
    */state.md|*/proof-*.md|*/verify-pass) case "$1" in */*/*) return 1 ;; esac; return 0 ;;
  esac
  return 1
}

# hidden_from_reviewers REL: exit 0 if REL holds the builder's or another reviewer's account of the work.
hidden_from_reviewers() {
  case "$1" in
    map-*) return 1 ;;
    review-*/run-*|review-*/state.md) return 0 ;;
    */review|*/review/*|*/plan-review|*/plan-review/*|*/spec-review|*/spec-review/*|*/blind|*/blind/*) return 0 ;;
    */state.md|*/proof-*.md) case "$1" in */*/*) return 1 ;; esac; return 0 ;;
  esac
  return 1
}

# stage_words STAGE: sets PROG (the program's name), A1 and A2 (its first two words that aren't options) and REST
# (all its arguments, space-padded) from a stage, skipping env-style prefixes. Exit 1 for an empty stage.
stage_words() {
  set -f
  # shellcheck disable=SC2086  # word-splitting the stage is the point
  set -- $1
  set +f
  while [ $# -gt 0 ]; do case "$1" in *=*|sudo|env|command|time|nohup) shift ;; *) break ;; esac; done
  PROG=""; A1=""; A2=""; REST=""
  [ $# -gt 0 ] || return 1
  PROG=${1##*/}
  shift; REST=" $* "
  while [ $# -gt 0 ]; do
    case "$1" in
      -R|--repo|--hostname) shift; [ $# -gt 0 ] && shift ;;
      -*) shift ;;
      *) if [ -z "$A1" ]; then A1=$1; else A2=$1; break; fi; shift ;;
    esac
  done
  return 0
}

PUBLISH_HELP="Quorum never pushes, opens or merges a pull request, or posts for you: that stays with the user. Finish the work, say what is ready, and let the user run it (they can type: ! <the command>)."

case "$tool" in
  Edit|Write|NotebookEdit)
    path=$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.notebook_path // empty')
    if rel=$(tasks_rel "$path") && gate_file "$rel"; then
      block "$tool .tasks/$rel: an agent doesn't write a task's state, proofs, or saved reports." \
        "The pipeline writes these: a hook saves your report from your final reply, and the session that started you records the state. Put what you found in your report."
    fi
    if [ "$read_only" = 1 ] && rel=$(in_repo "$path"); then
      block "$tool $rel: $who reads the repository and never changes it." "Report what should change; the builder makes the change."
    fi
    if [ "$reviewer" = 1 ] && rel=$(tasks_rel "$path") && hidden_from_reviewers "$rel"; then
      block "$tool .tasks/$rel is not for reviewers." "Review the code and the spec."
    fi ;;

  Read|Grep|Glob)
    [ "$reviewer" = 1 ] || exit 0
    path=$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.path // empty')
    pattern=""; [ "$tool" = Glob ] && pattern=$(printf '%s' "$input" | jq -r '.tool_input.pattern // empty')
    for p in "$path" "$pattern" "${path:+$path/}$pattern"; do
      [ -n "$p" ] || continue
      rel=$(tasks_rel "$p") || continue
      hide=0
      hidden_from_reviewers "$rel" && hide=1
      # a search over a whole task folder, or all of .tasks/, would take the hidden files in
      if [ "$tool" != Read ]; then case "$rel" in map-*) ;; *'*'*) hide=1 ;; */*) ;; *) hide=1 ;; esac; fi
      if [ "$hide" = 1 ]; then
        block "$tool .tasks/$rel holds the builder's and earlier reviewers' accounts of this work." \
          "A review rests on the code and the spec, so that it isn't led by what others concluded. Read .tasks/<slug>/rd.md, eval.md and plan.md (and research.md, decisions.md, history.md or mockup.html when they exist), and the diff."
      fi
    done ;;

  Bash)
    base=$(cd_dir "$cmd")
    in_prover_tree=0
    if [ "$role" = prover ]; then
      case "$cmd$cwd" in *.tasks/.worktrees/*) in_prover_tree=1 ;; esac
    fi
    while IFS= read -r stage; do
      [ -n "$stage" ] || continue
      if sub=$(git_subcommand "$stage"); then
        if [ "$sub" = push ] && { [ -n "$role" ] || [ "$in_run" = 1 ]; }; then
          block "git push sends this branch off the machine, from $who." "$PUBLISH_HELP"
        fi
        if [ "$read_only" = 1 ] && [ "$in_prover_tree" = 0 ]; then
          case "$sub" in
            commit|merge|rebase|reset|cherry-pick|revert|am|apply|stash|clean|restore|checkout|switch|add|rm|mv)
              if [ "$role" = prover ]; then
                block "git $sub would change the working tree the prover is checking." \
                  "Run fail-before-fix rows in the prover's own worktree, and name its path in the command itself: git -C .tasks/.worktrees/prove-<slug> $sub ... (a shell variable set in an earlier Bash call is empty in the next one)."
              fi
              block "git $sub changes the repository, and $who only reads it." "Report what should change; the builder makes the change." ;;
          esac
        fi
        continue
      fi
      stage_words "$stage" || continue
      case "$PROG" in
        gh)
          if [ "$A1" = pr ]; then
            case "$A2" in
              create|merge)
                if [ -n "$role" ] || [ "$in_run" = 1 ]; then block "gh pr $A2 publishes this work, from $who." "$PUBLISH_HELP"; fi ;;
            esac
          fi
          posts=0
          case "$A1 $A2" in "pr comment"|"pr review"|"pr close"|"pr edit"|"issue create"|"issue comment"|"issue close"|"issue edit") posts=1 ;; esac
          if [ "$A1" = api ]; then
            case "$REST" in
              *" --method GET "*|*" -X GET "*|*" -XGET "*) ;;
              *" --method "*|*" -X "*|*" -X"[A-Z]*|*" -f "*|*" -F "*|*" --field "*|*" --raw-field "*|*" --input "*) posts=1 ;;
            esac
          fi
          if [ "$posts" = 1 ]; then
            if [ -n "$role" ]; then block "this gh command posts to GitHub, from $who." "$PUBLISH_HELP"; fi
            if [ "$in_run" = 1 ] || [ "$has_review" = 1 ]; then
              ask "Quorum: this command posts to GitHub, where others see it and it can't be unsent. Allow it only if you asked for it."
            fi
          fi ;;
        quorum-state)
          if [ -n "$role" ]; then
            case "$REST" in
              *" set "*|*" push "*|*" clear "*|*" incr "*|*" init "*|*" log "*)
                block "quorum-state records a task's state, and an agent doesn't write it." \
                  "The session that started you records the state from your report. Say what happened in your report; quorum-state get is fine." ;;
            esac
          fi ;;
        quorum-active-task)
          if [ -n "$role" ]; then
            case "$REST" in *" --set "*|*" --clear "*)
              block "quorum-active-task chooses the active task, and an agent doesn't change it." "Say what you need in your report." ;;
            esac
          fi ;;
      esac
    done <<EOF
$(bare_stages "$cmd")
EOF
    [ -n "$role" ] || exit 0

    while IFS= read -r target; do
      [ -n "$target" ] || continue
      if rel=$(tasks_rel "$target" "$base") && gate_file "$rel"; then
        block "this command writes .tasks/$rel: an agent doesn't write a task's state, proofs, or saved reports." \
          "The pipeline writes these: a hook saves your report from your final reply, and the session that started you records the state."
      fi
      # the prover and the a11y auditor run checks and scans that may write their own output
      if [ "$read_only" = 1 ] && [ "$role" != prover ] && [ "$role" != a11y-auditor ] && rel=$(in_repo "$target" "$base"); then
        block "this command writes $rel, and $who reads the repository and never changes it." "Report what should change; the builder makes the change."
      fi
    done <<EOF
$(write_targets "$cmd")
EOF

    if [ "$reviewer" = 1 ]; then
      searchers=" grep egrep fgrep rg ag ack find cat tar cp head tail less more "
      while IFS= read -r stage; do
        stage_words "$stage" || continue
        set -f
        # shellcheck disable=SC2086  # word-splitting the stage is the point
        set -- $stage
        set +f
        for a in "$@"; do
          a=${a#<}
          case "$a" in -*|'!'*) continue ;; *.tasks*) ;; *) continue ;; esac
          rel=$(tasks_rel "$a/" "$base") || rel=""
          rel=${rel%/}
          hide=0
          if [ -n "$rel" ] && hidden_from_reviewers "$rel"; then hide=1; fi
          # a search over a whole task folder, or all of .tasks/, would take the hidden files in
          case "$searchers" in *" $PROG "*)
            case "$rel" in map-*) ;; */*) ;; *) hide=1 ;; esac ;;
          esac
          if [ "$hide" = 1 ]; then
            block "this command reads .tasks/$rel, which holds the builder's and earlier reviewers' accounts of this work." \
              "A review rests on the code and the spec, so that it isn't led by what others concluded. Read .tasks/<slug>/rd.md, eval.md and plan.md (and research.md, decisions.md, history.md or mockup.html when they exist), and the diff."
          fi
        done
      done <<EOF
$(stages "$cmd")
EOF
    fi ;;
esac
exit 0
