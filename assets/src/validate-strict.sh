#!/usr/bin/env bash
# Run `claude plugin validate --strict DIR`, allowing one known warning.
#
#   assets/src/validate-strict.sh [DIR]    DIR defaults to .
#
# Claude Code 2.1.336 and later warn that claude.ai refuses a plugin with files in its bin/ folder, and --strict
# fails on that warning. Quorum is a Claude Code plugin and its helpers live in bin/ by design, so that warning is
# allowed when it is the only one: --strict output whose one finding is that warning, with no error, passes. Any
# other warning or error still fails, as does a failed run of `claude` itself. Bash 3.2 compatible.
set -u

dir=${1:-.}
out=$(claude plugin validate --strict "$dir" 2>&1)
s=$?
printf '%s\n' "$out"
[ "$s" -eq 0 ] && exit 0

# It validates the marketplace and the plugin, each with its own "Found N warning(s)" line, and also prints listing
# lines with the same ❯ mark a finding has, so a pass needs those counts to add up to one, the bin/ warning's line,
# and no "Found N error(s)" line.
warns=$(printf '%s\n' "$out" | grep -oE 'Found [0-9]+ warnings?' | awk '{ n += $2 } END { print n + 0 }')
if [ "$warns" -eq 1 ] &&
  printf '%s\n' "$out" | grep -q "❯ bin: claude.ai refuses a plugin with files in its bin/ folder" &&
  ! printf '%s\n' "$out" | grep -qiE 'found [0-9]+ errors?'; then
  echo "validate-strict: the only warning is the bin/ one, which Quorum allows (see assets/src/validate-strict.sh)"
  exit 0
fi
exit "$s"
