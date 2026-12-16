#!/usr/bin/env bash
# Print the eval cases that a change can affect, one name a line, for `evals/run.sh --changed`.
#
#   evals/changed.sh [--root DIR] [--base REF] [FILE...]
#
# The changed files are the FILEs given, relative to the root, or else every file that differs from REF (default: the
# merge-base of HEAD and origin/main, else main), committed, staged, unstaged or untracked. A case is a folder under
# evals/ with a case.yaml or prompt.md. Each case reaches the agents and skills its own files start, followed
# transitively: `quorum:NAME` or `/quorum:NAME` names agents/NAME.md, or every .md file under skills/NAME/, and so
# does a stage's path, skills/NAME/steps.md. In an agent's file only a bare `quorum:NAME` counts: `/quorum:NAME`
# there names a skill that starts the agent. Any other path, skills/<skill>/<file>.md, is read too but not followed,
# since a file that lists agents doesn't start them. A case is printed when a changed file is one of its own (evals/<case>/...), one it reaches (an agent's file,
# any file under a skill it starts, a file named by its path), or is named in the text it reaches: a bin/ helper by
# its name (`quorum-state`), any other file below skills/ by its path there (`build/templates/report.md`). A change to what every case runs prints every
# case: hooks/, libexec/, .claude-plugin/, evals/_fixture/, evals/run.sh and this script. Anything else (guides,
# tests, assets, the dashboard) prints nothing. Bash 3.2 compatible.
set -euo pipefail

die() { echo "changed.sh: $*" >&2; exit 2; }
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
base=""
while [ $# -gt 0 ]; do
  case "$1" in
    --root) [ $# -ge 2 ] || die "--root needs a folder"; root=$(cd "$2" && pwd) || die "no folder: $2"; shift 2 ;;
    --base) [ $# -ge 2 ] || die "--base needs a ref"; base=$2; shift 2 ;;
    -h|--help) sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    --) shift; break ;;
    -*) die "unknown option: $1" ;;
    *) break ;;
  esac
done
cd "$root"

tmp=$(mktemp -d) || die "no temporary folder"
trap 'rm -rf "$tmp"' EXIT

if [ $# -gt 0 ]; then
  printf '%s\n' "$@" > "$tmp/changed"
else
  if [ -z "$base" ]; then
    base=$(git merge-base HEAD origin/main 2>/dev/null || git merge-base HEAD main 2>/dev/null) \
      || die "no merge-base with origin/main or main: give --base REF"
  fi
  { git diff --name-only "$base" -- && git ls-files --others --exclude-standard; } > "$tmp/changed" \
    || die "git diff against $base failed"
fi

# A change to what every case runs.
if grep -Eq '^(hooks/|libexec/|\.claude-plugin/|evals/_fixture/|evals/run\.sh$|evals/changed\.sh$)' "$tmp/changed"; then
  all=1
else
  all=0
fi

# The files NAME stands for: an agent's file, or a skill's .md files.
files_for() {
  if [ -f "agents/$1.md" ]; then printf '%s\n' "agents/$1.md"; fi
  if [ -d "skills/$1" ]; then find "skills/$1" -type f -name '*.md' | LC_ALL=C sort; fi
}

for dir in evals/*/; do
  c=${dir%/}; c=${c#evals/}
  case "$c" in _*|results) continue ;; esac
  [ -f "evals/$c/case.yaml" ] || [ -f "evals/$c/prompt.md" ] || continue
  if [ "$all" = 1 ]; then printf '%s\n' "$c"; continue; fi

  # The closure: the case's own files, then the agents and skills they start (quorum:NAME), until nothing new is
  # named. A file named by its path (skills/<skill>/<file>.md) is read but not followed: a law or a template that
  # lists agents doesn't start them.
  find "evals/$c" -type f | LC_ALL=C sort > "$tmp/reach"
  : > "$tmp/seen"
  while :; do
    # Word splitting is safe: the plugin's file names hold no spaces.
    grep -v '^agents/' "$tmp/reach" > "$tmp/others" || :
    grep '^agents/' "$tmp/reach" > "$tmp/agents" || :
    {
      # shellcheck disable=SC2046
      if [ -s "$tmp/others" ]; then
        grep -ohE '/?quorum:[a-z0-9-]+' $(cat "$tmp/others") 2>/dev/null | sed 's|^/||; s|^quorum:||' || :
        grep -ohE 'skills/[a-z0-9-]+/steps\.md' $(cat "$tmp/others") 2>/dev/null | sed 's|^skills/||; s|/steps\.md$||' || :
      fi
      # An agent names the skills that start it as /quorum:NAME: only a bare quorum:NAME is one it uses.
      # shellcheck disable=SC2046
      if [ -s "$tmp/agents" ]; then
        grep -ohE '(^|[^/a-z])quorum:[a-z0-9-]+' $(cat "$tmp/agents") 2>/dev/null | sed 's|.*quorum:||' || :
      fi
    } | LC_ALL=C sort -u > "$tmp/names"
    LC_ALL=C comm -23 "$tmp/names" "$tmp/seen" > "$tmp/new"
    [ -s "$tmp/new" ] || break
    cat "$tmp/new" >> "$tmp/seen"; LC_ALL=C sort -u -o "$tmp/seen" "$tmp/seen"
    while IFS= read -r n; do files_for "$n"; done < "$tmp/new" >> "$tmp/reach"
    LC_ALL=C sort -u -o "$tmp/reach" "$tmp/reach"
  done
  # shellcheck disable=SC2046
  { grep -ohE 'skills/[a-z0-9-]+/[A-Za-z0-9._/-]+\.md' $(cat "$tmp/reach") 2>/dev/null || :; } | LC_ALL=C sort -u \
    | while IFS= read -r f; do [ ! -f "$f" ] || printf '%s\n' "$f"; done > "$tmp/leaves"

  # The text the case reaches, in one file to search.
  # shellcheck disable=SC2046
  cat $(cat "$tmp/reach" "$tmp/leaves") > "$tmp/text" 2>/dev/null || :
  hit=0
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    case "$f" in
      "evals/$c/"*) hit=1 ;;
      agents/*.md) n=${f#agents/}; n=${n%.md}; if grep -qxF "$n" "$tmp/seen"; then hit=1; fi ;;
      skills/*/*) n=${f#skills/}; s=${n%%/*}
        if grep -qxF "$s" "$tmp/seen" || grep -qxF "$f" "$tmp/leaves" || grep -qF -- "$n" "$tmp/text"; then hit=1; fi ;;
      bin/*) n=${f#bin/}; if grep -qwF -- "$n" "$tmp/text"; then hit=1; fi ;;
    esac
    [ "$hit" = 0 ] || break
  done < "$tmp/changed"
  [ "$hit" = 0 ] || printf '%s\n' "$c"
done
