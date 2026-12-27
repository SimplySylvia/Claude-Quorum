#!/usr/bin/env bash
# What Quorum says when no task is running: a map's decisions and its task list, a research round and its answer, a
# review with no task, and a folder's setup. Functions only: sourcing it runs nothing. Sourced by bin/quorum-say, after
# libexec/task-says.sh, whose _ts_n and _ts_first it uses.
#
# OS_BIN is the folder of Quorum's commands and OS_MAIN the repo's main tree, where .tasks/ is; bin/quorum-say sets both.
#
# os_decided MAP NN        ticket NN of a map is resolved: the decision, and what it opens up
# os_mapped MAP            a map's tasks are approved: how many, and which to start first
# os_found DIR ASKED       a research round is back: how many of the ASKED questions have a file in DIR/research/
# os_researched DIR        the research is finished: the answer, then what the person must confirm
# os_reviewed ID N         run N of a review with no task has voted
# os_waiting               every task that waits for the person, the oldest first
# os_setup                 what Quorum found in this folder, and what is still missing
#
# A card ends with what to do next, `- **<words>:** `/quorum:…``, which the dashboard turns into buttons
# (hooks/dashboard/model/next-card.ts reads the same words). A fact that can't be read is left out, never guessed, and a
# function returns 1 when it has nothing to say. Bash 3.2 compatible, and every awk pass strips a CR first.

# _os_title FILE: `# Map: <title>`, or a ticket's `# <title>`.
_os_title() { awk '{ sub(/\r$/, "") } /^# / { sub(/^# (Map: )?/, ""); print; exit }' "$1"; }
# shellcheck disable=SC2016  # the backticks are Markdown
_os_do() { printf -- '- **%s:** `%s`\n' "$1" "$2"; }

os_decided() {
  local dir="$OS_MAIN/.tasks/map-$1" all title gist opens left
  [ -f "$dir/map.md" ] || return 1
  all=$("$OS_BIN/quorum-map" --map "$1" tickets 2>/dev/null) || return 1
  title=$(awk -F '\t' -v n="$2" '$1 + 0 == n + 0 && $3 == "resolved" { print $5; exit }' <<<"$all")
  [ -n "$title" ] || return 1
  # The decision's one line is map.md's, `- [<title>](tickets/NN-<name>.md): <gist>`.
  gist=$(awk -v n="$2" '{ sub(/\r$/, "") }
    match($0, /\]\(tickets\/[0-9]+-[^)]*\): /) { l = substr($0, RSTART + 10); if (l + 0 == n + 0) { print substr($0, RSTART + RLENGTH); exit } }' "$dir/map.md")
  printf '**Decided: %s**\n\n%s · %s\n\n' "${gist:-$title}" "$(_os_title "$dir/map.md")" \
    "$(awk -F '\t' '$3 == "out-of-scope" { next } { all++ } $3 == "resolved" { done++ } END { printf "%d of %d questions answered", done, all }' <<<"$all")"
  [ -z "$gist" ] || printf -- '- **Question:** %s\n' "$title"
  # Opened up: open tickets that waited on this one and now wait on nothing.
  opens=$(awk -F '\t' -v n="$2" '
    { st[$1 + 0] = $3; by[$1 + 0] = $4; t[$1 + 0] = $5; id[$1 + 0] = $1; if ($1 + 0 > max) max = $1 + 0 }
    END { for (i = 1; i <= max; i++) {
      if (st[i] != "open") continue
      k = split(by[i], b, ","); hit = 0; free = 1
      for (j = 1; j <= k; j++) { if (b[j] + 0 == n + 0) hit = 1; if (st[b[j] + 0] == "open" || st[b[j] + 0] == "claimed") free = 0 }
      if (hit && free) print id[i] " " t[i] } }' <<<"$all")
  [ -z "$opens" ] || printf '%s\n' "$opens" | awk '{ print "- **Opens up:** " $0 }'
  left=$(awk -F '\t' '$3 == "open" || $3 == "claimed" { n++ } END { print n + 0 }' <<<"$all")
  if [ "$left" -gt 0 ]; then _os_do 'Next question' "/quorum:map $1"; else _os_do 'Finish the map' "/quorum:map $1"; fi
}

# _os_best: of `quorum-map tasks` on stdin, `<ready> <n>`: how many are ready, and the ready one that most others wait on,
# straight or through another; the first of those that tie. The dashboard's bestNext picks the same one.
_os_best() {
  awk -F '\t' '
    { n[NR] = $1; st[$1] = $2; by[$1] = "," $4 "," }
    function mark(x,  i) { for (i = 1; i <= NR; i++) if (!(n[i] in seen) && index(by[n[i]], "," x ",")) { seen[n[i]] = 1; count++; mark(n[i]) } }
    END { best = -1
      for (k = 1; k <= NR; k++) if (st[n[k]] == "ready") { ready++; split("", seen); count = 0; mark(n[k]); if (count > best) { best = count; pick = n[k] } }
      print ready + 0, pick }'
}

# os_waiting: a line for each row of `quorum-state waiting`.
os_waiting() {
  local all n
  all=$("$OS_BIN/quorum-state" waiting 2>/dev/null) || return 1
  [ -n "$all" ] || return 1
  n=$(printf '%s\n' "$all" | grep -c .)
  if [ "$n" = 1 ]; then printf '**1 task waits for you**\n\n'; else printf '**%s tasks wait for you**\n\n' "$n"; fi
  # shellcheck disable=SC2016  # the backticks are Markdown
  printf '%s\n' "$all" | awk -F '\t' '{ printf "- **%s:** %s · since %s · `/quorum:run %s`\n", $1, $5, substr($3, 1, 10), $1 }'
}

os_mapped() {
  local dir="$OS_MAIN/.tasks/map-$1" all total ready pick
  [ -f "$dir/map.md" ] || return 1
  all=$("$OS_BIN/quorum-map" --map "$1" tasks 2>/dev/null) || return 1
  [ -n "$all" ] || return 1
  total=$(printf '%s\n' "$all" | grep -c .)
  read -r ready pick <<<"$(printf '%s\n' "$all" | _os_best)"
  [ "$ready" -gt 0 ] || return 1
  printf '**%s, ready to start**\n\n%s · ' "$(_ts_n "$total" task tasks)" "$(_os_title "$dir/map.md")"
  if [ "$ready" = 1 ]; then printf 'one can start now\n\n'; else printf '%s can run side by side\n\n' "$ready"; fi
  _os_do 'Start the first' "/quorum:spec-and-eval --from-map $1 $pick"
}

# os_next_in_map MAP N: a map's task N has merged. The tasks that waited on it and can start now.
os_next_in_map() {
  local all rows first
  all=$("$OS_BIN/quorum-map" --map "$1" tasks 2>/dev/null) || return 0
  rows=$(printf '%s\n' "$all" | awk -F '\t' -v n="$2" '$2 == "ready" && index("," $4 ",", "," n ",") { print $1 "\t" $5 }')
  [ -n "$rows" ] || return 0
  printf '%s\n' "$rows" | awk -F '\t' '{ print "- **Can start now:** task " $1 ", " $2 }'
  first=${rows%%$'\t'*}
  _os_do 'Start the next task' "/quorum:spec-and-eval --from-map $1 $first"
}

os_found() {
  local n
  n=$(find "$1/research" -maxdepth 1 -type f -name '[0-9]*-*.md' 2>/dev/null | grep -c . || true)
  [ "$n" -gt 0 ] || return 1
  # A second round's files are counted too, so the questions asked are never fewer than the files.
  [ "$n" -le "$2" ] || return 1
  if [ "$n" = "$2" ]; then printf '✓ '; else printf '◆ '; fi
  printf '**%s of %s answered** · checking the claims next\n' "$n" "$(_ts_n "$2" question questions)"
}

# _os_part FILE HEADING: research.md's text under `HEADING:`, one item a line with its continuation joined, `none` left
# out. The report's headings may also be Markdown ones, as the dashboard's parseReport reads them.
_os_part() {
  awk -v want="$2" '
    function flush() { gsub(/\*\*/, "", item); sub(/^[ \t]+/, "", item); if (item != "" && tolower(item) !~ /^none\.?$/) print item; item = "" }
    { sub(/\r$/, ""); l = $0; sub(/^(#+ |\*\*)/, "", l) }
    match(l, /^(Question|Repo precedent|Options|Recommendation|Viability|Candidate tasks|For the spec|Assumptions to confirm|Remaining gaps|Sources( \(checked[^)]*\))?)(\*\*:|:\*\*|\*\*|:|$)/) {
      flush(); h = substr(l, 1, RLENGTH); rest = substr(l, RLENGTH + 1); gsub(/[*:]/, "", h); sub(/ \(checked.*/, "", h)
      on = (h == want); if (on) item = rest; next }
    !on { next }
    /^([-*]|[0-9]+\.) / { flush(); sub(/^([-*]|[0-9]+\.) /, ""); item = $0; next }
    NF { sub(/^[ \t]+/, ""); item = item (item == "" ? "" : " ") $0 }
    END { flush() }' "$1"
}

os_researched() {
  local f="$1/research.md" answer held='' out='' slug l
  [ -f "$f" ] || return 1
  answer=$(_os_part "$f" Recommendation | _ts_first)
  [ -n "$answer" ] || return 1
  printf '**%s**\n\n' "$answer"
  l=$(_os_part "$f" Question | _ts_first)
  printf 'Research%s' "${l:+ on: $l}"
  if [ -f "$1/research/verify.md" ]; then
    read -r held out <<<"$(awk '{ sub(/\r$/, "") } /^\|[^|]+\|[ \t]*\**SUPPORTED\**[ \t]*\|/ { h++ } /^\|[^|]+\|[ \t]*\**UNSUPPORTED\**[ \t]*\|/ { o++ } END { print h + 0, o + 0 }' "$1/research/verify.md")"
    [ "$((held + out))" = 0 ] || printf ' · of %s read again, %s held up' "$(_ts_n "$((held + out))" claim claims)" "$held"
  fi
  printf '\n\n'
  _os_part "$f" 'Assumptions to confirm' | awk '{ print "- **Confirm:** " $0 }'
  _os_part "$f" 'Remaining gaps' | awk '{ print "- **Not known:** " $0 }'
  # Only a research of its own has tasks to start from it. "none, because …" is no task.
  case $1 in
    */research-*) slug=${1##*/research-}
      l=$(_os_part "$f" 'Candidate tasks' | sed -n '1p')
      case $l in ''|[Nn]one*) ;; *) _os_do 'Start its first task' "/quorum:spec-and-eval --from-research $slug 1" ;; esac ;;
  esac
}

os_reviewed() {
  local run="$OS_MAIN/.tasks/$1/run-$2" what pr='' important dropped by small
  [ -f "$run/survivors.md" ] || return 1
  case $1 in review-pr-*) pr=${1#review-pr-}; case $pr in ''|*[!0-9]*) pr='' ;; esac ;; esac
  if [ -n "$pr" ]; then what="Pull request $pr"; else what=${1#review-}; fi
  important=$(_ts_important "$run/survivors.md")
  dropped=$(cat "$run/votes.md" "$run/out-of-scope.md" 2>/dev/null | grep -c '^DROP ' || true)
  # The reviewers' own reports, by the names skills/review/SKILL.md saves them under.
  by=0
  for small in logic architecture docs tests a11y security; do [ ! -f "$run/$small.md" ] || by=$((by + 1)); done
  if [ "$important" = 0 ]; then
    small=$("$OS_BIN/quorum-findings" count NIT "$run/survivors.md" 2>/dev/null) || small=0
    printf '✓ **%s has no important problems**' "$what"
    [ "$small" = 0 ] || printf ' · %s' "$(_ts_n "$small" 'small note' 'small notes')"
    [ "$dropped" = 0 ] || printf ' · %s dropped' "$dropped"
    printf ' · read, not run\n'
    return 0
  fi
  printf '**%s has %s**\n\n' "$what" "$(_ts_n "$important" problem problems)"
  [ "$by" = 0 ] || printf '%s · ' "$(_ts_n "$by" reviewer reviewers)"
  printf '%s dropped · read, not run\n\n' "$dropped"
  "$OS_BIN/quorum-findings" important "$run/survivors.md" | awk '
    { sub(/\r$/, "") }
    /^\[IMPORTANT\] / { l = substr($0, 13); p = index(l, " — "); at = substr(l, 1, p - 1); c = substr(l, p + length(" — ")); sub(/^Pattern Category: */, "", c); print "- " c " · `" at "`" }'
  _os_do 'Fix them' "/quorum:review ${pr:+$pr }--fix"
  [ -z "$pr" ] || _os_do 'Post as comments' "/quorum:review $pr --comment"
}

os_setup() {
  local f found='' missing='' hook="$OS_MAIN/.claude/hooks/verify-completion.sh"
  for f in CLAUDE.md AGENTS.md; do
    [ -z "$found" ] && [ -f "$OS_MAIN/$f" ] || continue
    found=$(awk '
      { sub(/\r$/, "") }
      /^## / { on = ($0 == "## Verification Commands"); next }
      on && match($0, /^- \*\*(Build|Typecheck|Lint|Test):\*\* */) {
        v = substr($0, RLENGTH + 1); if (tolower(v) ~ /^`?none/ || v == "") next
        w = substr($0, 5, index($0, ":") - 5); w = w == "Test" ? "tests" : w == "Typecheck" ? "types" : tolower(w)
        s = s (s == "" ? "" : ", ") w }
      END { print s }' "$OS_MAIN/$f")
  done
  [ -n "$found" ] || missing="- **Missing:** the commands that check this folder"$'\n'
  [ -f "$hook" ] || missing="$missing- **Missing:** the script that runs the checks"$'\n'
  [ -f "$OS_MAIN/REVIEW.md" ] || missing="$missing- **Missing:** review rules, so reviewers don't know what matters here"$'\n'
  if [ -z "$missing" ]; then printf '**Quorum is ready for this folder**\n\n'; else printf '**Quorum is not fully set up here**\n\n'; fi
  if [ -n "$found" ]; then printf 'It found your %s\n\n' "$found"; else printf 'It found no checks\n\n'; fi
  if [ -f "$hook" ]; then
    if grep -q QUORUM_CHECK_SCOPE "$hook"; then printf -- '- **While building:** only what a change touches is checked\n'
    else printf -- '- **While building:** every check runs, each time\n'; fi
  fi
  printf '%s' "$missing"
  if [ -z "$missing" ]; then _os_do 'Start a task' '/quorum:spec-and-eval'; else _os_do 'Finish the setup' '/quorum:init-pipeline'; fi
}
