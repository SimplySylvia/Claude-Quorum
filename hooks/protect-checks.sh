#!/usr/bin/env bash
# PreToolUse hook: while a task is BUILDING or IN_REVIEW, keep the checks that decide "done" as the task found them.
#
# The Stop hook won't let a task finish until .claude/hooks/verify-completion.sh passes, so a builder (or the main
# session, talked into it) could pass it by weakening what it runs. During a task this blocks (exit 2):
#   - Edit, Write, and NotebookEdit of a protected file;
#   - Bash commands that write one (a > or >> redirect, tee, cp, mv, rm, truncate, ln, install, sed -i, perl -i);
#   - git commit with --no-verify (or -n), or with core.hooksPath set, which skip the repo's commit hooks;
#   - quorum-state push, set, or clear of `unlocked`: only the user unlocks a file, with `! quorum-state ...`;
#   - Edit, Write, and NotebookEdit whose new text matches a pattern rule (`pattern_rules` in the main working
#     tree's .claude/quorum.json, which quorum-learned-rule pattern add writes) for that file: a lesson the repo
#     learned, enforced instead of remembered.
#
# Protected: the task's own spec and checks (.tasks/<slug>/rd.md and eval.md, which the prover holds it to) once its
# build has started (base_sha is set; a fast-path task is BUILDING while it still writes them), the copies of both kept
# at approval (.tasks/<slug>/approved/),
# verify-completion.sh, .claude/settings*.json and quorum.json, CI configs (.github/workflows/,
# .gitlab-ci.yml, .circleci/, .buildkite/), commit hooks (.husky/, .pre-commit-config.yaml, lefthook.yml), and the
# usual test, lint, type-check, and format configs at any depth (tsconfig*.json, eslint, prettier, biome, jest,
# vitest, playwright, pytest.ini, tox.ini, setup.cfg, mypy, ruff, .flake8, .golangci.*, clippy.toml, rustfmt.toml,
# ...). The protected_paths plugin option, and `protected_paths` in .claude/quorum.json, add comma-separated
# globs (an unfilled `${...}` option value counts as empty); a glob without a / matches a file name at any depth.
# A path in the task's `unlocked` list is allowed: the plan's Checks changes, which /quorum:plan unlocks when the
# user approves the plan, or one the user unlocked.
#
# In every session, it also keeps the researcher's Write inside the research folders: a researcher reads untrusted
# web pages, so it may write only .tasks/<slug>/research/, .tasks/research-<slug>/ and its task's
# .tasks/<slug>/research.md, never the rest of the repo.
#
# In every session, no agent (a call with an agent_type, Quorum's or any other plugin's) writes a task's
# .tasks/<slug>/notes.md, the user's notes for the task, by Edit, Write, NotebookEdit or a Bash write: only the run's
# main session writes it, since every later agent's prompt names it. The check uses string tests alone, before any
# lookup, at every status and with no task active. A report-writing agent's Write may be refused first by the report
# gate below.
#
# In every session, the 14 agents that write a report (quorum:code-reviewer, pattern-auditor, docs-auditor,
# verifier-voter, security-reviewer, a11y-auditor, a11y-tester, spec-reviewer, prover, blind-user, friction-triager,
# planner, pr-writer and source-verifier) may Write only their own report, in their own task's (or map's) report folders:
# the rows in report-scope.sh. A path outside every one of their folders is blocked before any lookup, by string
# tests alone; for them a failure to tell blocks too. A refusal names the folders they may write in (report_where).
# An allowed Write still meets the rules above.
#
# Anything else (but for the agents above), and any failure to tell, exits 0 at once. Bash 3.2 compatible.
#
# hooks.json runs this through pretool-guards.sh, which reads the input and resolves the task context once for the
# three guards that share this matcher. It still runs on its own, which is how the tests run it.
set -uo pipefail

case $0 in */*) HERE=$(cd "${0%/*}" && pwd) ;; *) HERE=$(pwd) ;; esac  # dirname "$0", without a dirname process
BIN="$HERE/../bin"
if [ -z "${QUORUM_GUARD_DISPATCH:-}" ]; then
  # Running alone: read the input and the helpers itself, as pretool-guards.sh does when it runs the three together.
  # shellcheck source=hooks/guard-prelude.sh
  . "$HERE/guard-prelude.sh"
fi

# report_block LINE2: a report-writing agent's Write that isn't its own report.
report_block() {
  local not="not $path"
  [ -n "$path" ] || not="but this Write gave no file_path"
  if [ "$agent" = quorum:researcher ]; then
    echo "BLOCKED BY QUORUM: quorum:researcher writes only its findings, under .tasks/<slug>/research/ or" \
      ".tasks/research-<slug>/, or its task's .tasks/<slug>/research.md, $not." >&2
  else
    echo "BLOCKED BY QUORUM: $agent writes only its own report, in its own task's report folders, $not." >&2
    echo "It may write under: $(report_where "$agent")." >&2
  fi
  echo "$1" >&2
  exit 2
}

report=0
if [ "$tool" = Write ] && report_rows "$agent"; then
  report=1
  path=$tfile
  path=${path//\\//}  # on Windows the tool gives an absolute path with backslashes
  if [ "$agent" = quorum:researcher ]; then
    case "$path" in
      *..*) ;;
      .tasks/research-*/*|*/.tasks/research-*/*|.tasks/*/research/*|*/.tasks/*/research/*) exit 0 ;;
    esac
  fi
  if ! report_shape_ok "$agent" "$path"; then
    [ -n "$path" ] || report_block "Write it again with file_path set to the report's path."
    report_block "That path is outside every report folder of $agent."
  fi
fi

# task_notes PATH [BASE]: 0 when PATH, read from BASE (default $PWD), is a task's .tasks/<slug>/notes.md (the file name
# in either letter case) or may reach it through `..`. A notes.md below a task folder's top level is not one.
task_notes() {
  local p=${1//\\//} b=${2:-} rest
  b=${b//\\//}; case "$b" in '') b=$PWD ;; /*|[A-Za-z]:/*) ;; *) b="$PWD/$b" ;; esac
  case "$p" in /*|[A-Za-z]:/*) ;; *) p="$b/$p" ;; esac
  while :; do case "$p" in *//*) p=${p//\/\//\/} ;; */./*) p=${p//\/.\//\/} ;; *) break ;; esac; done
  case "$p" in */.tasks/*) rest=${p##*/.tasks/} ;; *) return 1 ;; esac
  case "${rest##*/}" in [Nn][Oo][Tt][Ee][Ss].[Mm][Dd]) ;; *) return 1 ;; esac
  case "/$rest" in */../*) return 0 ;; esac
  case "$rest" in */*/*) return 1 ;; ?*/*) return 0 ;; esac
  return 1
}

# Only the run's main session (a call with no agent_type) writes a task's notes.md, at every status.
if [ -n "$agent" ]; then
  targets='' base=''
  case "$tool" in
    Edit|Write|NotebookEdit)
      targets=$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' 2>/dev/null) ||
        targets='' ;;
    Bash)
      cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty' 2>/dev/null) || cmd=''
      targets=$(write_targets "$cmd"); base=$(cd_dir "$cmd") ;;
  esac
  # A cp, mv, install or ln of a notes.md into a folder writes <folder>/notes.md: a target that is a folder (ends in /
  # or is one) is also read as that path, when another target is named notes.md.
  name=''
  while IFS= read -r target; do
    target=${target//\\//}
    case "${target##*/}" in [Nn][Oo][Tt][Ee][Ss].[Mm][Dd]) name=${target##*/} ;; esac
  done <<EOF
$targets
EOF
  while IFS= read -r target; do
    dir=''
    if [ -n "$name" ] && [ -n "$target" ]; then
      case "${target//\\//}" in
        */) dir=$target ;;
        /*|[A-Za-z]:[/\\]*) [ ! -d "$target" ] || dir=$target ;;
        *) [ ! -d "${base:-.}/$target" ] || dir=$target ;;
      esac
    fi
    if [ -n "$target" ] && { task_notes "$target" "$base" || { [ -n "$dir" ] && task_notes "${dir%/}/$name" "$base"; }; }; then
      echo "BLOCKED BY QUORUM: only the run's main session writes .tasks/<slug>/notes.md, the user's notes for a task;" \
        "$agent can't change $target." >&2
      echo "Read it when your prompt names it, and say in your report what you would change." >&2
      exit 2
    fi
  done <<EOF
$targets
EOF
fi

guard_context
if [ "$report" = 1 ]; then
  if ! report_write_allowed "$agent" "$path" "$session"; then
    if [ -n "$REPORT_OWN" ]; then report_block "Its own task here: $REPORT_OWN."
    else report_block "It has no own task: no task of its own resolves here."
    fi
  fi
fi
task=$TASK_SLUG; [ -n "$task" ] || exit 0
task_fields "$task" || exit 0  # guard_context read them, once for all three guards
status=$TASK_STATUS
case "$status" in BUILDING|IN_REVIEW) ;; *) exit 0 ;; esac
CODE=$TASK_CODE; [ -n "$CODE" ] || exit 0

SPEC=".tasks/$task/approved/*"
[ -z "$TASK_BASE_SHA" ] || SPEC="$SPEC .tasks/$task/rd.md .tasks/$task/eval.md"
# The protected globs, glob_match, and protected_extras (the one reader of the protected_paths extras) are in
# libexec/protected-globs.sh, which bin/quorum-simplify reads too. A file that can't be read is a failure to tell, so
# the hook exits 0, as its header says.
# shellcheck source=libexec/protected-globs.sh
. "$HERE/../libexec/protected-globs.sh" || exit 0
PROTECTED="$SPEC ${QUORUM_PROTECTED_GLOBS:-}"
# When jq can't read quorum.json, its globs are lost, but the option's globs are still printed and the ones above stay.
extra=$(protected_extras "${CLAUDE_PLUGIN_OPTION_PROTECTED_PATHS:-}" "$CODE/.claude/quorum.json") || true
PROTECTED="$PROTECTED $extra"
unlocked=$TASK_UNLOCKED

# protected PATH: prints PATH relative to the code if it's protected and not unlocked.
protected() {
  local p=${1//\\//} g q project=${REPORT_PROJECT:-${TASK_MAIN:-/nonexistent}}
  # an absolute path may name the working tree through a symlink (macOS /var is /private/var): when no root prefixes
  # it as written, its physical spelling is stripped too, and the task's main tree with it (git gives that physical).
  p=${p#"$CODE"/}; p=${p#"$(pwd -P)"/}; p=${p#"$(pwd)"/}; p=${p#"${project//\\//}"/}
  case "$p" in
    /*|[A-Za-z]:/*)
      if q=$(report_phys "$p"); then
        q=${q#"$CODE"/}; q=${q#"$(pwd -P)"/}; [ -z "${TASK_MAIN:-}" ] || q=${q#"${TASK_MAIN//\\//}"/}
        case "$q" in /*|[A-Za-z]:/*) ;; *) p=$q ;; esac
      fi ;;
  esac
  while [ "${p#./}" != "$p" ]; do p=${p#./}; done
  [ -n "$p" ] || return 1
  set -f
  for g in $unlocked; do glob_match "$p" "$g" && { set +f; return 1; }; done
  for g in $PROTECTED; do
    [ -n "$g" ] || continue
    if glob_match "$p" "$g"; then set +f; printf '%s\n' "$p"; return 0; fi
  done
  set +f
  return 1
}

block() {
  {
    echo "BLOCKED BY QUORUM: $1"
    echo "Task '$task' is $status, and the checks that decide when it's done can't change while it is: the Stop hook runs them."
    echo "If the task needs this change, say why and ask the user. A change to the check script or a config belongs in plan.md's \"## Checks changes\" section, which the user approves with the plan."
    echo "Or ask the user; if they agree, they run it themselves: ! quorum-state --task $task push unlocked <path>"
  } >&2
  exit 2
}

# The project folder strips its prefix in protected(). A non-git folder above the repo is dropped (report_project),
# and the task's main tree strips in its place, so a check file named through the main tree from a worktree still
# counts.
report_project
case "$tool" in
  Edit|Write|NotebookEdit)
    path=${tpath//\\//}
    if rel=$(protected "$path"); then block "$tool $rel is a protected check file."; fi
    MAIN=${TASK_MAIN:-$CODE}
    if [ -f "$MAIN/.claude/quorum.json" ] && jq -e '.pattern_rules | length > 0' "$MAIN/.claude/quorum.json" >/dev/null 2>&1; then
      rel=$path; rel=${rel#"$CODE"/}; rel=${rel#"$(pwd -P)"/}; rel=${rel#"$(pwd)"/}; rel=${rel#"$MAIN"/}
      text=$(printf '%s' "$input" | jq -r '.tool_input.new_string // .tool_input.content // .tool_input.new_source // empty')
      rules=$(jq -r '.pattern_rules[] | "\(.glob)\t\(.pattern)\t\(.message)"' "$MAIN/.claude/quorum.json" 2>/dev/null)
      while IFS="$(printf '\t')" read -r glob regex msg; do
        [ -n "$glob" ] && [ -n "$regex" ] || continue
        set -f; matched=1; glob_match "$rel" "$glob" && matched=0; set +f
        [ "$matched" = 0 ] || continue
        # cat reads what grep -q leaves: under pipefail, printf's broken pipe would turn a match into a miss.
        if printf '%s' "$text" | { grep -Eq -- "$regex" 2>/dev/null; hit=$?; cat >/dev/null; [ "$hit" = 0 ]; }; then
          {
            echo "BLOCKED BY QUORUM: this change to $rel matches a rule the repo learned: $msg"
            echo "(pattern rule: $regex, for $glob, in .claude/quorum.json)"
          } >&2
          exit 2
        fi
      done <<< "$rules"
    fi ;;

  Bash)
    cmd=$tcmd
    # The regex below needs both words, so a command without them skips the grep (and, with no backslash, the join).
    joined=$cmd
    case "$cmd" in *\\*) joined=$(printf '%s\n' "$cmd" | join_continued) ;; esac
    if case "$joined" in *quorum-state*unlocked*) true ;; *) false ;; esac &&
      grep -Eq 'quorum-state([[:space:]]+--task[[:space:]]+[^[:space:]]+)?([[:space:]]+--root[[:space:]]+("[^"]*"|'\''[^'\'']*'\''|(\\.|[^[:space:]])+))?[[:space:]]+(push|set|clear)[[:space:]]+unlocked' <<<"$joined"; then
      block "only the user unlocks a protected check file."
    fi
    while IFS= read -r stage; do
      if unlock_stage "$stage"; then block "only the user unlocks a protected check file."; fi
    done <<EOF
$(unlock_stages "$cmd")
EOF
    while IFS= read -r stage; do
      flags=$(commit_flags "$stage") || continue
      if grep -Eq '^(--no-verify|-[A-Za-z]*n[A-Za-z]*)$' <<<"$flags"; then
        block "git commit --no-verify skips the repo's commit hooks."
      fi
      if grep -qi 'core\.hooksPath' <<<"$flags"; then block "git commit with core.hooksPath set skips the repo's commit hooks."; fi
    done <<EOF
$(bare_stages "$cmd")
EOF
    while IFS= read -r target; do
      if [ -n "$target" ] && rel=$(protected "$target"); then block "this command writes $rel, a protected check file."; fi
    done <<EOF
$(write_targets "$cmd")
EOF
    ;;
esac
exit 0
