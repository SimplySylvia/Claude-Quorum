#!/usr/bin/env bash
# Sourced by hooks/protect-checks.sh and bin/quorum-simplify: the one list of check files a task may not change while
# it builds or is in review, and that a simplify pass never edits, with the function that matches a path against one
# of its globs. Not run on its own.
#
# It defines exactly three things, and runs nothing:
#   QUORUM_PROTECTED_GLOBS  the protected globs, separated by spaces and newlines. A glob with a / matches the whole
#                           relative path; one without matches a file name at any depth. Split it with `set -f` on, so
#                           no glob is expanded against the folder the caller is in.
#   glob_match PATH GLOB    succeeds when PATH matches GLOB by that rule
#   protected_extras VALUE JSON  the one reader of the repo's extra globs, printed one per line (see below)
# Bash 3.2 compatible.

# shellcheck disable=SC2034  # read by the files that source this one
QUORUM_PROTECTED_GLOBS=".claude/hooks/verify-completion.sh .claude/settings.json .claude/settings.local.json .claude/quorum.json
.github/workflows/* .gitlab-ci.yml .circleci/* .buildkite/* .husky/* .pre-commit-config.yaml lefthook.yml .lefthook.yml
tsconfig*.json jsconfig.json .eslintrc .eslintrc.* eslint.config.* .eslintignore .prettierrc .prettierrc.* prettier.config.*
.prettierignore biome.json biome.jsonc .stylelintrc .stylelintrc.* stylelint.config.* jest.config.* vitest.config.*
vitest.workspace.* playwright.config.* cypress.config.* karma.conf.* .mocharc .mocharc.* pytest.ini tox.ini setup.cfg
mypy.ini .mypy.ini ruff.toml .ruff.toml .flake8 .pylintrc pylintrc pyrightconfig.json noxfile.py .golangci.yml
.golangci.yaml .golangci.toml .golangci.json clippy.toml .clippy.toml rustfmt.toml .rustfmt.toml deny.toml
checkstyle*.xml detekt.yml .swiftlint.yml .rubocop.yml phpunit.xml phpunit.xml.dist phpstan.neon"

# glob_match PATH GLOB: a glob with a / matches the whole relative path; one without matches the file name.
# shellcheck disable=SC2254  # the glob is meant to match as a glob
glob_match() {
  case "$2" in
    */*) case "$1" in $2) return 0 ;; esac ;;
    *) case "${1##*/}" in $2) return 0 ;; esac ;;
  esac
  return 1
}

# protected_extras VALUE JSON: print the extra protected globs, one per line. VALUE is the caller's protected_paths
# option value (one starting `${` is an unfilled placeholder and counts as empty); JSON is the path to quorum.json,
# whose `protected_paths` is read when the file is there. Globs are split on commas, spaces, tabs, CR and LF with
# `set -f` on, and blanks are dropped. Returns 2 when jq can't read JSON; VALUE's globs are still printed.
protected_extras() {
  local raw=$1 more="" all g rc=0 old_ifs=$IFS
  case "$raw" in \$\{*) raw="" ;; esac
  if [ -f "$2" ]; then
    # On stdin, not as an argument: under Git Bash a path holding a ' reaches jq.exe unconverted, as /c/..., which it
    # can't open.
    if ! more=$(jq -r '.protected_paths // empty' < "$2" 2>/dev/null); then more=""; rc=2; fi
  fi
  all="$raw,$more"
  set -f; IFS=$', \t\n\r'
  for g in $all; do
    if [ -n "$g" ]; then printf '%s\n' "$g"; fi
  done
  IFS=$old_ifs; set +f
  return "$rc"
}
