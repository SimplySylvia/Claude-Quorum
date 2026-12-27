#!/usr/bin/env bash
# Sourced by protect-checks.sh, block-source-read.sh and save-report.sh (which uses only report_path_ok): where each
# Quorum agent may Write its own report. Not run on its own. Uses task_state from task-context.sh, which the caller
# sources and resolves (task_context) first; the TASK_* variables may be empty.
#
# report_path_ok REL       0 when REL is a file under .tasks/ by a path with no drive or stream (`:`), no empty
#                          segment, no segment that starts or ends with a dot, and isn't rd.md, eval.md or state.md in
#                          any letter case: the rule save-report.sh applies to a Report file.
# report_rows AGENT        sets the array REPORT_ROWS to AGENT's report rows and returns 0, or returns 1 for an agent
#                          with none (AGENT is the whole agent_type, `quorum:<name>`). No subprocess. Each row is
#                          OWNER:PATTERN. PATTERN is matched against the path after `.tasks/<seg>/`: `*` within one
#                          segment, `**` one or more segments, `<n>` digits only. OWNER says what <seg> must be:
#                          T the own task, M `map-<own map>`, R any `research-*` (a standalone research, which has no
#                          owner).
# report_shape_ok AGENT PATH
#                          0 when PATH could be one of AGENT's report files: string tests only, no subprocess, so a
#                          path outside every report folder is refused before any lookup. <seg> is only shape-checked
#                          (T any segment, M `map-*`, R `research-*`).
# report_rel PATH          prints PATH relative to the root it is under, which must leave a rest starting `.tasks/`;
#                          else returns 1. A relative PATH is joined to the current folder. The roots are TASK_CODE,
#                          TASK_ROOT, TASK_MAIN and CLAUDE_PROJECT_DIR (unless the task's main tree lies inside it, a
#                          non-git folder above the repo: report_project), each as written and as `pwd -P` gives it,
#                          and, when none fits and TASK_SLUG is set, also the task's worktree. A root that is empty
#                          or not a directory is never used. `\` counts as `/`, a `C:` drive as `/c`, and `.` or `..`
#                          segments refuse the path. The longest root that prefixes the path counts.
# report_own_task SEG SESSION
#                          0 when SEG is the active task (TASK_SLUG), or a review whose state.md has kind review,
#                          status REVIEWING and this session.
# report_own_map SESSION   prints this session's map, from the first line of TASK_MAIN's .tasks/.map-sessions/SESSION,
#                          when it is a valid map name; else prints nothing and returns 1.
# report_write_allowed AGENT PATH SESSION
#                          0 only when PATH passes report_rel and report_path_ok, and one of AGENT's rows matches the
#                          rest after `.tasks/<seg>/` with <seg> passing that row's own owner check. Sets REPORT_OWN to
#                          the own task (and map) it found, or empty, for messages. Any failure to tell returns 1.
# report_where AGENT       prints where AGENT may write, for a refusal: each row as a path, `<seg>` filled with
#                          TASK_SLUG (else `<task>`), `map-<map>` or `research-<slug>`, and a trailing `/**` as `/`.
# Bash 3.2 compatible.

REPORT_ROWS=() REPORT_OWN='' REPORT_D='' REPORT_ROOTS='' REPORT_PROJECT=''

report_path_ok() {
  local path=$1
  case "$path" in .tasks/*) ;; *) return 1 ;; esac
  case "/${path#.tasks/}/" in *:*|*//*|*/.*|*./*) return 1 ;; esac
  case "$(printf '%s' "${path##*/}" | tr '[:upper:]' '[:lower:]')" in rd.md|eval.md|state.md) return 1 ;; esac
  return 0
}

report_rows() {
  case "$1" in
    quorum:code-reviewer|quorum:pattern-auditor|quorum:docs-auditor|quorum:verifier-voter)
      REPORT_ROWS=('T:review/**' 'T:plan-review/**' 'T:run-*/**' 'M:tasks-review/**') ;;
    quorum:security-reviewer)
      REPORT_ROWS=('T:review/**' 'T:plan-review/**' 'T:run-*/**' 'M:tasks-review/**' 'T:blind/security-*.md') ;;
    quorum:a11y-auditor)
      REPORT_ROWS=('T:review/**' 'T:plan-review/**' 'T:run-*/**') ;;
    quorum:a11y-tester) REPORT_ROWS=('T:blind/a11y-*.md') ;;
    quorum:spec-reviewer) REPORT_ROWS=('T:spec-review/*.md' 'M:review/*.md') ;;
    quorum:prover) REPORT_ROWS=('T:proof-*.md') ;;
    quorum:blind-user) REPORT_ROWS=('T:blind/blind-<n>.md' 'T:blind/early-<n>.md') ;;
    quorum:friction-triager) REPORT_ROWS=('T:blind/triage-*.md' 'T:blind/early-triage-*.md') ;;
    quorum:planner) REPORT_ROWS=('T:plan.md') ;;
    quorum:pr-writer) REPORT_ROWS=('T:pr.md') ;;
    quorum:source-verifier)
      REPORT_ROWS=('T:research/verify.md' 'R:research/verify.md' 'M:research-*/research/verify.md') ;;
    quorum:researcher) REPORT_ROWS=('T:research.md') ;;
    *) return 1 ;;
  esac
  return 0
}

# report_seg PATTERN SEG: one non-empty segment against one pattern segment.
report_seg() {
  local pat=$1 seg=$2 pre suf mid
  [ -n "$seg" ] || return 1
  case "$pat" in
    *'<n>'*)
      pre=${pat%%'<n>'*}; suf=${pat#*'<n>'}
      case "$seg" in "$pre"*"$suf") ;; *) return 1 ;; esac
      mid=${seg#"$pre"}; mid=${mid%"$suf"}
      case "$mid" in ''|*[!0-9]*) return 1 ;; esac
      return 0 ;;
  esac
  # shellcheck disable=SC2254 # the row's pattern is a glob on purpose
  case "$seg" in $pat) return 0 ;; esac
  return 1
}

# report_match PATTERN REST: REST, segment by segment, against a row's pattern.
report_match() {
  local pat=$1 rest=$2
  while :; do
    if [ "${pat%%/*}" = '**' ]; then
      [ -n "$rest" ] || return 1
      if [ "$pat" = '**' ]; then
        # one or more segments, none empty
        case "/$rest/" in *//*) return 1 ;; esac
        return 0
      fi
      pat=${pat#*/}
      while :; do
        [ -n "${rest%%/*}" ] || return 1
        case "$rest" in */*) rest=${rest#*/} ;; *) return 1 ;; esac
        report_match "$pat" "$rest" && return 0
      done
    fi
    report_seg "${pat%%/*}" "${rest%%/*}" || return 1
    case "$pat" in
      */*) case "$rest" in */*) pat=${pat#*/}; rest=${rest#*/} ;; *) return 1 ;; esac ;;
      *) case "$rest" in */*) return 1 ;; *) return 0 ;; esac ;;
    esac
  done
}

report_shape_ok() {
  local p=${2//\\//} rest seg row
  case "/$p/" in */../*|*/./*) return 1 ;; esac
  case "$p" in
    .tasks/*) rest=${p#.tasks/} ;;
    */.tasks/*) rest=${p##*/.tasks/} ;;
    *) return 1 ;;
  esac
  seg=${rest%%/*}
  case "$rest" in */*) rest=${rest#*/} ;; *) return 1 ;; esac
  [ -n "$seg" ] || return 1
  report_rows "$1" || return 1
  for row in "${REPORT_ROWS[@]}"; do
    report_match "${row#?:}" "$rest" || continue
    case "${row%%:*}" in
      T) return 0 ;;
      M) case "$seg" in map-?*) return 0 ;; esac ;;
      R) case "$seg" in research-?*) return 0 ;; esac ;;
    esac
  done
  return 1
}

# report_drive PATH: sets REPORT_D to PATH with a leading `X:` drive turned into `/x`. No subprocess.
report_drive() {
  local d upper=ABCDEFGHIJKLMNOPQRSTUVWXYZ lower=abcdefghijklmnopqrstuvwxyz before
  REPORT_D=$1
  case "$1" in
    [A-Za-z]:|[A-Za-z]:/*)
      d=${1%%:*}
      before=${upper%%"$d"*}
      if [ "${#before}" -lt 26 ]; then d=${lower:${#before}:1}; fi
      REPORT_D="/$d${1#?:}" ;;
  esac
}

# report_add_root DIR: adds DIR, as written and as `pwd -P` gives it, to REPORT_ROOTS, one per line, unless DIR is
# empty or not a directory.
report_add_root() {
  local r=$1 phys f
  [ -n "$r" ] && [ -d "$r" ] || return 0
  phys=$(cd "$r" 2>/dev/null && pwd -P) || phys=''
  for f in "$r" "$phys"; do
    [ -n "$f" ] || continue
    report_drive "${f//\\//}"
    f=${REPORT_D%/}
    [ -n "$f" ] || continue
    REPORT_ROOTS="$REPORT_ROOTS$f"$'\n'
  done
}

# report_phys PATH: prints PATH as `pwd -P` spells it, through its nearest folder that exists (the rest is appended as
# written), so a path that names the tree through a symlink (macOS /var is /private/var) meets the roots git gives.
# Returns 1 when no folder of it exists.
report_phys() {
  local d=$1 rest='' x
  while [ -n "$d" ] && [ ! -d "$d" ]; do rest="/${d##*/}$rest"; d=${d%/*}; done
  [ -n "$d" ] || return 1
  x=$(cd -- "$d" 2>/dev/null && pwd -P) || return 1
  printf '%s\n' "${x%/}$rest"
}

# report_strip PATH: prints PATH after the longest root in REPORT_ROOTS that prefixes it, when that rest starts
# `.tasks/`.
report_strip() {
  local p=$1 left=$REPORT_ROOTS r best=''
  while [ -n "$left" ]; do
    r=${left%%$'\n'*}; left=${left#*$'\n'}
    case "$p" in "$r"/*) if [ "${#r}" -gt "${#best}" ]; then best=$r; fi ;; esac
  done
  [ -n "$best" ] || return 1
  case "${p#"$best"/}" in .tasks/*) printf '%s\n' "${p#"$best"/}"; return 0 ;; esac
  return 1
}

# report_inside A B [phys]: 0 when folder A lies strictly inside folder B. Both are compared with `\` as `/`, a `C:`
# drive as `/c` and no trailing `/`. With phys, and only when that leaves them different and neither inside the
# other, they are compared again as `cd && pwd -P` gives them (macOS /var is /private/var; Git Bash spells git's
# C:/…/Temp as /tmp), so a B that is A or lies inside it starts no subshell. A B of `/` becomes empty and so holds
# every folder but `/`, as quorum-active-task's project-folder rule takes it. An empty A or B argument returns 1.
report_inside() {
  local a b
  report_drive "${1//\\//}"; a=${REPORT_D%/}
  report_drive "${2//\\//}"; b=${REPORT_D%/}
  [ -n "$a" ] && [ -n "$2" ] || return 1
  case "$a" in "$b"/*) return 0 ;; esac
  [ "${3:-}" = phys ] && [ "$a" != "$b" ] || return 1
  case "$b" in "$a"/*) return 1 ;; esac
  a=$(cd -- "$1" 2>/dev/null && pwd -P) && b=$(cd -- "$2" 2>/dev/null && pwd -P) || return 1
  report_drive "${a//\\//}"; a=${REPORT_D%/}
  report_drive "${b//\\//}"; b=${REPORT_D%/}
  case "$a" in "$b"/*) return 0 ;; esac
  return 1
}

# report_project: sets REPORT_PROJECT to CLAUDE_PROJECT_DIR, or to empty when the task's main tree (TASK_MAIN) lies
# inside it. That happens only when quorum-active-task took the repo below a non-git project folder as the root
# (its project-folder rule): a git CLAUDE_PROJECT_DIR is in its own main tree, never above it.
report_project() {
  REPORT_PROJECT=${CLAUDE_PROJECT_DIR:-}
  if [ -n "$REPORT_PROJECT" ] && [ -n "${TASK_MAIN:-}" ] && report_inside "$TASK_MAIN" "$REPORT_PROJECT" phys; then
    REPORT_PROJECT=''
  fi
}

report_rel() {
  local p=${1//\\//} wt q
  case "/$p/" in */../*|*/./*) return 1 ;; esac
  case "$p" in /*|[A-Za-z]:/*) ;; *) p="$(pwd)/$p" ;; esac
  report_drive "$p"; p=$REPORT_D
  REPORT_ROOTS=''
  report_add_root "${TASK_CODE:-}"
  report_add_root "${TASK_ROOT:-}"
  report_add_root "${TASK_MAIN:-}"
  report_project
  report_add_root "$REPORT_PROJECT"
  report_strip "$p" && return 0
  if q=$(report_phys "$p"); then report_drive "${q//\\//}"; q=$REPORT_D; else q=$p; fi
  [ "$q" = "$p" ] || ! report_strip "$q" || return 0
  [ -n "${TASK_SLUG:-}" ] || return 1
  wt=$(task_state "$TASK_SLUG" get worktree 2>/dev/null) || wt=''
  report_add_root "$wt"
  report_strip "$p" && return 0
  [ "$q" != "$p" ] && report_strip "$q"
}

report_own_task() {
  local seg=$1 session=$2
  [ -n "$seg" ] || return 1
  if [ -n "${TASK_SLUG:-}" ] && [ "$seg" = "$TASK_SLUG" ]; then return 0; fi
  printf '%s' "$session" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9_-]*$' || return 1
  [ "$(task_state "$seg" get kind 2>/dev/null)" = review ] || return 1
  [ "$(task_state "$seg" get status 2>/dev/null)" = REVIEWING ] || return 1
  [ "$(task_state "$seg" get session 2>/dev/null)" = "$session" ]
}

report_own_map() {
  local session=$1 map
  printf '%s' "$session" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9_-]*$' || return 1
  [ -n "${TASK_MAIN:-}" ] && [ -f "$TASK_MAIN/.tasks/.map-sessions/$session" ] || return 1
  map=$(head -n 1 "$TASK_MAIN/.tasks/.map-sessions/$session" 2>/dev/null | tr -d '[:space:]') || return 1
  printf '%s' "$map" | grep -Eq '^[a-z0-9][a-z0-9.-]*$' || return 1
  printf '%s\n' "$map"
}

report_where() {
  local row seg out=''
  report_rows "$1" || return 1
  for row in "${REPORT_ROWS[@]}"; do
    case "${row%%:*}" in
      T) seg=${TASK_SLUG:-'<task>'} ;;
      M) seg='map-<map>' ;;
      *) seg='research-<slug>' ;;
    esac
    row=${row#?:}
    out="$out, .tasks/$seg/${row%'**'}"
  done
  printf '%s
' "${out#, }"
}

report_write_allowed() {
  local agent=$1 session=$3 rel rest seg row map='' read_map=0
  REPORT_OWN=${TASK_SLUG:-}
  report_rows "$agent" || return 1
  rel=$(report_rel "$2") || return 1
  report_path_ok "$rel" || return 1
  rest=${rel#.tasks/}; seg=${rest%%/*}
  case "$rest" in */*) rest=${rest#*/} ;; *) return 1 ;; esac
  for row in "${REPORT_ROWS[@]}"; do
    report_match "${row#?:}" "$rest" || continue
    case "${row%%:*}" in
      T) report_own_task "$seg" "$session" && return 0 ;;
      M)
        if [ "$read_map" = 0 ]; then
          read_map=1
          map=$(report_own_map "$session") || map=''
          if [ -n "$map" ]; then REPORT_OWN="${REPORT_OWN:+$REPORT_OWN and }map-$map"; fi
        fi
        if [ -n "$map" ] && [ "$seg" = "map-$map" ]; then return 0; fi ;;
      R) case "$seg" in research-?*) return 0 ;; esac ;;
    esac
  done
  return 1
}
