#!/usr/bin/env bash
# Sourced by the guard hooks: read a Bash tool call's command line well enough to see what it runs. Not a sandbox:
# a command can always hide what it does (a script, eval), so the hooks catch the plain forms an agent uses.
#
# Each function prints what it always printed, but the common case costs no process: a command with no `<<` has no
# heredoc to drop, one with no backslash has no continued line to join, and the splitting and quote emptying are
# done with bash's own pattern substitution, where they took an awk, a sed and a tr. Under Git Bash every process is
# tens of milliseconds, and these run on every Bash tool call. Bash 3.2 compatible.

# The command without its heredoc bodies: the lines after `<<EOF` (or `<<'EOF'`, `<<-EOF`) up to the terminator are
# data, such as a reviewer's notes quoting `> app.py`, not commands.
no_heredocs() {
  _sw_nh "$1"; printf '%s' "$SW_NH"
}

# _sw_nh CMD: sets SW_NH to what no_heredocs prints (always newline-ended): CMD and a newline when it holds no `<<`.
_sw_nh() {
  case "$1" in
    *'<<'*) SW_NH=$(_sw_no_heredocs "$1"; echo .); SW_NH=${SW_NH%.} ;;
    *) SW_NH="$1"$'\n' ;;
  esac
}

_sw_no_heredocs() {
  printf '%s\n' "$1" | awk '
    skip != "" { t = $0; if (dash) sub(/^\t+/, "", t); if (t == skip) skip = ""; next }
    { print
      if (match($0, /<<-?[ \t]*["\047]?[A-Za-z_][A-Za-z0-9_]*["\047]?/)) {
        d = substr($0, RSTART, RLENGTH); dash = (d ~ /^<<-/); sub(/^<<-?[ \t]*/, "", d); gsub(/["\047]/, "", d); skip = d
      } }'
}

# The command's stages (split at |, ||, &&, ;, &), one per line, with quote characters removed but quoted text kept:
# for finding the paths a stage names.
stages() {
  local t
  _sw_nh "$1"; _sw_split "$SW_NH"; t=${SW_SPLIT//\"/}; printf '%s' "${t//\'/}"
}

# _sw_split TEXT: sets SW_SPLIT to TEXT with each ||, &&, |, ; and & made a newline, as
# awk '{ gsub(/\|\||&&|[|;&]/, "\n"); print }' makes them: a run of n |'s (or &'s) is ceil(n/2) newlines either way.
_sw_split() {
  local nl=$'\n'
  SW_SPLIT=${1//"||"/$nl}; SW_SPLIT=${SW_SPLIT//"&&"/$nl}
  SW_SPLIT=${SW_SPLIT//"|"/$nl}; SW_SPLIT=${SW_SPLIT//";"/$nl}; SW_SPLIT=${SW_SPLIT//"&"/$nl}
}

# cd_dir COMMAND: the directory the command's first `cd` stage moves to, if it names a literal one; for resolving
# the relative paths the stages after it write. Prints nothing for no cd, a bare `cd`, `cd -`, or a variable.
cd_dir() {
  local line
  while IFS= read -r line; do
    set -f
    # shellcheck disable=SC2086  # word-splitting the stage is the point, as awk splits its fields
    set -- $line
    set +f
    # shellcheck disable=SC2016  # a literal $
    if [ "${1:-}" = cd ] && [ $# -ge 2 ] && [ "$2" != - ]; then
      case "$2" in *'$'*) ;; *) printf '%s\n' "$2"; return 0 ;; esac
    fi
  done <<EOF
$(stages "$1")
EOF
}

# The same with quoted text emptied: for reading a stage's flags, so `-m "skip -n"` holds no -n.
bare_stages() { _sw_nh "$1"; _sw_bare "$SW_NH"; printf '%s' "$SW_BARE"; }

# bare_split: stdin's lines with quoted text emptied, split into stages, to stdout.
bare_split() {
  sed -e 's/"[^"]*"/""/g' -e "s/'[^']*'/''/g" | awk '{ gsub(/\|\||&&|[|;&]/, "\n"); print }'
}

# _sw_bare TEXT: sets SW_BARE to what bare_split prints for TEXT, a newline-ended text, without a process. Line by
# line, as sed reads it: each "..." emptied to "", left to right, then each '...' to '', then split.
_sw_bare() {
  local text=$1 line out=''
  while [ -n "$text" ]; do
    case "$text" in
      *$'\n'*) line=${text%%$'\n'*}; text=${text#*$'\n'} ;;
      *) line=$text; text='' ;;
    esac
    _sw_empty "$line" '"'; _sw_empty "$SW_EMPTY" "'"
    _sw_split "$SW_EMPTY"
    out=$out$SW_SPLIT$'\n'
  done
  SW_BARE=$out
}

# _sw_empty LINE Q: sets SW_EMPTY to LINE with the text between each pair of Q's removed, as sed 's/Q[^Q]*Q/QQ/g'.
_sw_empty() {
  local s=$1 q=$2 out=''
  while :; do
    case "$s" in *"$q"*"$q"*) ;; *) break ;; esac
    out=$out${s%%"$q"*}$q$q
    s=${s#*"$q"}; s=${s#*"$q"}
  done
  SW_EMPTY=$out$s
}

# command_heads CMD: each stage's first two words, as `<first><TAB><second>`, one stage per line, after skipping
# leading VAR=value, sudo, env, command, time and nohup words. Unquoted whitespace ends a word and an unquoted |, ;,
# & or newline ends a stage; quote characters are dropped and their text kept, spaces included, so a quoted path
# stays one word and a quoted `a; b` stays inside its stage. A backslash outside quotes or inside double quotes
# escapes the next character, as bash reads it: `\'` opens no quote and `\;` ends no stage. Both are kept in the word,
# so a Windows path keeps its backslashes. A `\`+newline joins the lines first.
command_heads() {
  no_heredocs "$1" | join_continued | awk '
    function prefix(x) {
      return x ~ /^[A-Za-z_][A-Za-z0-9_]*=/ || x == "sudo" || x == "env" ||
        x == "command" || x == "time" || x == "nohup"
    }
    function end_word() {
      if (inword && !(nw == 0 && prefix(w))) { nw++; if (nw == 1) w1 = w; else if (nw == 2) w2 = w }
      w = ""; inword = 0
    }
    function end_stage() { end_word(); if (nw > 0) print w1 "\t" w2; nw = 0; w1 = ""; w2 = "" }
    BEGIN { q = "" }
    { n = length($0)
      for (i = 1; i <= n; i++) {
        c = substr($0, i, 1)
        if (c == "\\" && q != "\047" && i < n) { i++; w = w c substr($0, i, 1); inword = 1; continue }
        if (q != "") { if (c == q) q = ""; else { if (c == "\t") c = " "; w = w c }; continue }
        if (c == "\"" || c == "\047") { q = c; inword = 1; continue }
        if (c == " " || c == "\t") { end_word(); continue }
        if (c == "|" || c == ";" || c == "&") { end_stage(); continue }
        w = w c; inword = 1
      }
      if (q != "") w = w " "; else end_stage() }
    END { end_stage() }'
}

# join_continued: stdin to stdout with each `\`+newline removed, as bash reads a continued line. A line ending in an
# odd number of backslashes loses the last one and runs on into the next line; an even number is left alone.
join_continued() {
  awk '{ line = held $0; n = 0
         while (n < length(line) && substr(line, length(line) - n, 1) == "\\") n++
         if (n % 2 == 1) { held = substr(line, 1, length(line) - 1); next }
         held = ""; print line }
       END { if (held != "") print held }'
}

# unlock_stages CMD: CMD's stages for unlock_stage: heredoc bodies removed first (so a body line ending in `\` can't
# swallow its terminator), then continued lines joined, then quoted text emptied and split as bare_stages does.
unlock_stages() {
  _sw_nh "$1"
  case "$SW_NH" in *\\*) SW_NH=$(printf '%s' "$SW_NH" | join_continued; echo .); SW_NH=${SW_NH%.} ;; esac
  _sw_bare "$SW_NH"; printf '%s' "$SW_BARE"
}

# unlock_stage STAGE: exit 0 if STAGE runs `quorum-state ... push|set|clear unlocked`, the write that only the user
# may make. Backslash escapes are read first (`a\ b` is one word, `quorum-st\ate` is quorum-state), and a `sudo`,
# `env`, `command`, `time`, `nohup`, `exec`, `bash` or `sh` prefix is skipped. `bash -c` exits 1: its command is quoted
# text, which bare_split empties. A `--task` or `--root` value may be a `$(...)` or backtick substitution of several
# words.
unlock_stage() {
  local s=$1 after=""
  # Without a backslash there is nothing to read, and the awk would print the stage as it is.
  case "$1" in
    *\\*)
      s=$(printf '%s\n' "$1" | awk '{
        out = ""; n = length($0)
        for (i = 1; i <= n; i++) {
          c = substr($0, i, 1)
          if (c == "\\" && i < n) { i++; c = substr($0, i, 1); if (c == " " || c == "\t") c = "_" }
          out = out c
        }
        print out }') ;;
  esac
  set -f
  # shellcheck disable=SC2086  # word-splitting the stage is the point
  set -- $s
  set +f
  while [ $# -gt 0 ]; do
    case "$1" in
      *=*|sudo|env|command|time|nohup) after=""; shift; continue ;;
      exec) after="exec"; shift; continue ;;
      bash|sh) after="sh"; shift; continue ;;
    esac
    if [ "$after" = exec ]; then
      case "$1" in
        -a) shift; if [ $# -gt 0 ]; then shift; fi; continue ;;
        -*) shift; continue ;;
      esac
    elif [ "$after" = sh ]; then
      case "$1" in
        -c) return 1 ;;
        -o|+o) shift; if [ $# -gt 0 ]; then shift; fi; continue ;;
        -*|+*) shift; continue ;;
      esac
    fi
    break
  done
  if [ $# -eq 0 ] || [ "${1##*/}" != quorum-state ]; then return 1; fi
  shift
  while [ $# -gt 0 ]; do
    case "$1" in
      --task|--root)
        shift
        [ $# -gt 0 ] || return 1
        # shellcheck disable=SC2016  # matching the literal text $( is the point
        case "$1" in
          '$('*|'`'*)
            case "$1" in
              *')'|?*'`') ;;
              *) shift; while [ $# -gt 0 ]; do case "$1" in *')'|*'`') break ;; esac; shift; done ;;
            esac ;;
        esac
        [ $# -gt 0 ] || return 1
        shift ;;
      push|set|clear) [ "${2:-}" = unlocked ]; return ;;
      *) return 1 ;;
    esac
  done
  return 1
}

# commit_flags STAGE: if STAGE runs `git commit` (git, quorum-git, or a path to git, with any global options before
# the subcommand), print the git global options and the commit's arguments, one per line; else exit 1.
commit_flags() {
  local w seen_git=0 globals="" want_arg=0
  set -f
  # shellcheck disable=SC2086  # word-splitting the stage is the point
  set -- $1
  set +f
  while [ $# -gt 0 ]; do
    case "$1" in *=*|sudo|env|command|time|nohup) [ "$seen_git" = 0 ] && { shift; continue; } ;; esac
    if [ "$seen_git" = 0 ]; then
      case "${1##*/}" in git|quorum-git) seen_git=1 ;; esac
      shift; continue
    fi
    if [ "$want_arg" = 1 ]; then globals="$globals$1"$'\n'; want_arg=0; shift; continue; fi
    case "$1" in
      -C|-c|--git-dir|--work-tree|--namespace|--exec-path) globals="$globals$1"$'\n'; want_arg=1; shift ;;
      -*) globals="$globals$1"$'\n'; shift ;;
      commit) shift; printf '%s' "$globals"; for w in "$@"; do printf '%s\n' "$w"; done; return 0 ;;
      *) return 1 ;;
    esac
  done
  return 1
}

# write_targets CMD: the paths CMD writes, one per line: a > or >> redirect's target, the arguments of tee, cp, mv,
# rm, truncate, ln, and install, and the files of sed -i and perl -i.
write_targets() {
  local stage prog inplace prev a target writers=" tee cp mv rm truncate ln install " base
  base=$(cd_dir "$1")
  while IFS= read -r stage; do
    set -f
    # shellcheck disable=SC2086  # word-splitting the stage is the point
    set -- $stage
    set +f
    while [ $# -gt 0 ]; do case "$1" in *=*|sudo|env|command|time|nohup) shift ;; *) break ;; esac; done
    [ $# -gt 0 ] || continue
    prog=${1##*/}; shift
    inplace=0; case "$prog" in sed|perl) for a in "$@"; do case "$a" in -i|-i*|--in-place*|-pi*) inplace=1 ;; esac; done ;; esac
    prev=""
    for a in "$@"; do
      target=""
      case "$a" in
        '>'|'>>'|'>|'|'1>'|'2>'|'&>') ;;
        '>>'?*) target=${a#>>} ;;
        '>'?*) target=${a#>} ;;
        *) case "$prev" in '>'|'>>'|'>|'|'1>'|'2>'|'&>') target=$a ;; esac
           if [ -z "$target" ] && case "$writers" in *" $prog "*) true ;; *) false ;; esac; then target=$a; fi
           # sed -i and perl -i edit files that exist: their other words are the script and its options.
           if [ -z "$target" ] && [ "$inplace" = 1 ] && { [ -f "$a" ] || { [ -n "$base" ] && [ -f "$base/$a" ]; }; }; then
             target=$a
           fi ;;
      esac
      [ -z "$target" ] || printf '%s\n' "$target"
      prev=$a
    done
  done <<EOF
$(stages "$1")
EOF
}

# git_subcommand STAGE: if STAGE runs git (git, quorum-git, or a path to git), print its subcommand; else exit 1.
git_subcommand() {
  local seen_git=0 want_arg=0
  set -f
  # shellcheck disable=SC2086  # word-splitting the stage is the point
  set -- $1
  set +f
  while [ $# -gt 0 ]; do
    if [ "$seen_git" = 0 ]; then
      case "$1" in *=*|sudo|env|command|time|nohup) shift; continue ;; esac
      case "${1##*/}" in git|quorum-git) seen_git=1; shift; continue ;; *) return 1 ;; esac
    fi
    if [ "$want_arg" = 1 ]; then want_arg=0; shift; continue; fi
    case "$1" in
      -C|-c|--git-dir|--work-tree|--namespace|--exec-path) want_arg=1; shift ;;
      -*) shift ;;
      *) printf '%s\n' "$1"; return 0 ;;
    esac
  done
  return 1
}
