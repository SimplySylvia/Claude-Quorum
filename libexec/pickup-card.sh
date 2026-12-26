#!/usr/bin/env bash
# shellcheck disable=SC2034  # the PC_* globals are read by the files that source this one
# Where a task is, in plain words, and the "where you left off" card. Functions only: sourcing it runs nothing, apart
# from setting every PC_* global to ''. Sourced by libexec/adopt.sh (after a clear) and hooks/session-laws.sh (after a
# compaction). It reads files and writes none. A script prints these words so that no model has to work them out.
#
# pc_read DIR
#     reads DIR/state.md with one awk, and DIR/plan.md with another, into PC_STATUS, PC_RISK, PC_ROUND, PC_FAST,
#     PC_STARTED (1 once state.md has a base_sha), PC_BUILT (the steps built_steps lists), PC_STEPS (plan.md's steps),
#     PC_NEXT_STEP (the first one not built), PC_LOGGED (1 when the round log has PC_ROUND's block, so that round has
#     voted) and PC_FOUND (the [IMPORTANT] findings that block counts). Returns 1 when state.md has no status it can
#     read. A number that isn't one reads as 0.
# pc_offered MARKER
#     succeeds when the run marker MARKER has the line `offered`: a /clear offer ended the run's last turn.
# pc_stage OFFERED
#     after pc_read, sets PC_STAGE to where the task is: the stage, then the step or the round when it has one, as
#     `Build, step 3` or `Review, round 2`. OFFERED is 1 when a /clear offer ended the last turn: the round that voted
#     is over then, so the next one is named. PC_AT is that round, 0 for none. PC_WHERE is ` at <stage>` for a line that
#     names the task, '' for a stopped task or a status it doesn't know.
# pc_card DIR SLUG REQUESTS MARKER BRANCH
#     prints the card as Markdown, or nothing (returns 1) when pc_read fails. REQUESTS is how many a clear removed, or
#     ''; MARKER is the session's run marker, or ''; BRANCH is the task's branch, or ''. A row it has nothing for is
#     left out. The title and labels are the ones the approved boards show.
#
# Bash 3.2 compatible, and every awk pass strips a CR first, so CRLF files read as LF ones.

PC_STATUS='' PC_RISK='' PC_ROUND='' PC_FAST='' PC_STARTED='' PC_BUILT='' PC_STEPS='' PC_NEXT_STEP='' PC_LOGGED=''
PC_FOUND='' PC_STAGE='' PC_WHERE='' PC_AT=''

# _pc_int NAME: sets the global NAME to 0 unless it holds a whole number of at most 4 digits.
_pc_int() {
  local v=${!1}
  case $v in ''|*[!0-9]*|?????*) v=0 ;; esac
  printf -v "$1" '%d' "$((10#$v))"
}

pc_read() {
  local out built
  PC_STATUS='' PC_RISK='' PC_ROUND='' PC_FAST='' PC_STARTED='' PC_BUILT='' PC_STEPS=0 PC_NEXT_STEP='' PC_LOGGED=''
  PC_FOUND='' PC_STAGE='' PC_WHERE='' PC_AT=0
  # A `-` closes each line, so an empty value never shifts the next one.
  out=$(awk -v q="'" '
    function val(s) { gsub("^[ \t\"" q "]+|[ \t\"" q "]+$", "", s); return s == "null" ? "" : s }
    { sub(/\r$/, "") }
    NR == 1 { if ($0 != "---") exit; next }
    !body && $0 == "---" { body = 1; next }
    !body && /^[a-z_]+:/ {
      key = $0; sub(/:.*/, "", key)
      v = $0; sub(/^[a-z_]+:/, "", v)
      if (key == "built_steps") { gsub(/[^0-9]+/, " ", v); built = built " " v } else f[key] = val(v)
      next
    }
    !body && key == "built_steps" && /^[ \t]*-/ { v = $0; gsub(/[^0-9]+/, " ", v); built = built " " v; next }
    /^## / {
      n = 0
      if ($0 ~ /^## Round [0-9]+ \(/) { split($0, w, " "); n = w[3]; logged[n] = 1; found[n] = 0 }
      next
    }
    n && /^Summary: [0-9]+ IMPORTANT/ { split($0, w, " "); found[n] = w[2] }
    END {
      if (f["status"] == "") exit
      print f["status"] "-"; print f["risk"] "-"; print f["round"] "-"; print f["fast"] "-"
      print (f["base_sha"] != "") "-"; print built "-"; print logged[f["round"]] + 0 "-"; print found[f["round"]] + 0 "-"
    }' "$1/state.md" 2>/dev/null) || return 1
  { IFS= read -r PC_STATUS; IFS= read -r PC_RISK; IFS= read -r PC_ROUND; IFS= read -r PC_FAST; IFS= read -r PC_STARTED
    IFS= read -r built; IFS= read -r PC_LOGGED; IFS= read -r PC_FOUND; } <<EOF_PC
$out
EOF_PC
  PC_STATUS=${PC_STATUS%-} PC_RISK=${PC_RISK%-} PC_ROUND=${PC_ROUND%-} PC_FAST=${PC_FAST%-}
  PC_STARTED=${PC_STARTED%-} built=" ${built%-} " PC_LOGGED=${PC_LOGGED%-} PC_FOUND=${PC_FOUND%-}
  case $PC_STATUS in ''|*[!A-Za-z_-]*) PC_STATUS=''; return 1 ;; esac
  _pc_int PC_ROUND; _pc_int PC_FOUND; _pc_int PC_STARTED; _pc_int PC_LOGGED
  # The steps as bin/quorum-plan reads them: the numbered lines under "## Steps", up to the next heading.
  out=$(awk -v built="$built" '
    BEGIN { m = split(built, b, " "); for (i = 1; i <= m; i++) if (!(b[i] in done)) { done[b[i]] = 1; k++ } }
    { sub(/\r$/, "") }
    $0 == "## Steps" { sec = 1; next }
    !sec { next }
    /^##?[ \t]/ { exit }
    /^[0-9]+\.[ \t]/ { s = $0; sub(/\..*/, "", s); n++; if (!(s in done) && next_step == "") next_step = s }
    END { print n + 0, k + 0, next_step }' "$1/plan.md" 2>/dev/null) || out=''
  read -r PC_STEPS PC_BUILT PC_NEXT_STEP <<EOF_PC || true
$out
EOF_PC
  _pc_int PC_STEPS; _pc_int PC_BUILT
  return 0
}

pc_offered() { awk '{ sub(/\r$/, "") } $0 == "offered" { f = 1 } END { exit !f }' "$1" 2>/dev/null; }

pc_stage() {
  local round=$PC_ROUND
  PC_AT=0
  case $PC_STATUS in
    SPECCING|DRAFT-AWAITING-VISUAL-SIGNOFF) PC_STAGE=Spec ;;
    PLANNING) PC_STAGE=Plan ;;
    BUILDING)
      PC_STAGE=Build
      # Only a plan of 4 or more steps is built a step at a time (bin/quorum-plan), so only that one has a step to name.
      if [ "$PC_STEPS" -ge 4 ] && [ "$PC_FAST" != true ] && [ -n "$PC_NEXT_STEP" ]; then
        PC_STAGE="Build, step $PC_NEXT_STEP"
      fi ;;
    IN_REVIEW)
      if [ "$1" = 1 ] && [ "$PC_LOGGED" = 1 ]; then round=$((round + 1)); fi
      [ "$round" -gt 0 ] || round=1
      PC_AT=$round PC_STAGE="Review, round $round" ;;
    CONVERGED|BLIND-TEST) if [ "$PC_RISK" = LOW ]; then PC_STAGE='Hand off'; else PC_STAGE='Try it'; fi ;;
    READY|AWAITING-HUMAN|MERGED) PC_STAGE='Hand off' ;;
    ESCALATED|HALTED) PC_STAGE=Stopped ;;
    *) PC_STAGE='' ;;
  esac
  case $PC_STAGE in ''|Stopped) PC_WHERE='' ;; *) PC_WHERE=" at $PC_STAGE" ;; esac
}

# _pc_done, _pc_last, _pc_next, _pc_stops: each prints one row's words, or nothing.
_pc_done() {
  local plan='Spec' steps=build
  [ "$PC_FAST" = true ] || plan='Spec, plan'
  if [ "$PC_STEPS" -ge 4 ] && [ "$PC_FAST" != true ]; then steps="$PC_BUILT of $PC_STEPS steps"; fi
  case $PC_STATUS in
    PLANNING) echo Spec ;;
    BUILDING)
      if [ "$PC_BUILT" -gt 0 ] && [ "$steps" != build ]; then echo "$plan and $steps"
      elif [ "$PC_FAST" = true ]; then echo Spec
      else echo 'Spec and plan'; fi ;;
    IN_REVIEW) echo "$plan and $steps" ;;
    CONVERGED|BLIND-TEST) echo "$plan, $steps and review" ;;
    READY|AWAITING-HUMAN)
      if [ "$PC_RISK" = LOW ]; then echo "$plan, $steps and review"; else echo "$plan, $steps, review and Try it"; fi ;;
  esac
}
_pc_last() {
  local dir=$1 offered=$2
  case $PC_STATUS in
    SPECCING) [ ! -f "$dir/research.md" ] || echo 'The research is saved' ;;
    IN_REVIEW)
      [ "$PC_LOGGED" = 1 ] && [ "$PC_FOUND" -gt 0 ] || return 0
      # Between rounds the offer comes only once the builder's fixes are in, so only then are they called fixed.
      if [ "$offered" = 1 ]; then
        case $PC_FOUND in
          1) echo "The problem from round $PC_ROUND is fixed" ;;
          2) echo "Both problems from round $PC_ROUND are fixed" ;;
          *) echo "All $PC_FOUND problems from round $PC_ROUND are fixed" ;;
        esac
      elif [ "$PC_FOUND" = 1 ]; then echo "Round $PC_ROUND found 1 problem"
      else echo "Round $PC_ROUND found $PC_FOUND problems"; fi ;;
    CONVERGED|BLIND-TEST) echo 'The review found nothing left to fix' ;;
    READY|AWAITING-HUMAN) echo 'The checks passed' ;;
  esac
}
_pc_next() {
  case $PC_STATUS in
    SPECCING) echo 'Finish the spec' ;;
    DRAFT-AWAITING-VISUAL-SIGNOFF) echo 'You sign off the mockup' ;;
    PLANNING) echo 'Finish the plan, then you approve it' ;;
    BUILDING)
      if [ "$PC_STARTED" != 1 ]; then echo 'Start the build'
      elif [ "$PC_STAGE" != Build ]; then echo "Build step $PC_NEXT_STEP"
      elif [ "$PC_STEPS" -ge 4 ] && [ "$PC_FAST" != true ]; then echo 'Tidy the code, then review it'
      else echo 'Finish the build, then review it'; fi ;;
    IN_REVIEW) if [ "$PC_AT" -gt 1 ]; then echo 'Reviewers read only the new lines'; else echo 'Reviewers read the whole change'; fi ;;
    CONVERGED|BLIND-TEST) if [ "$PC_RISK" = LOW ]; then echo 'Run the final checks'; else echo 'Try it without looking at the code'; fi ;;
    READY|AWAITING-HUMAN) echo 'Draft the pull request' ;;
    ESCALATED) echo 'Find out why the checks stopped it' ;;
    HALTED) echo 'Choose a new design' ;;
  esac
}
# Where a run stops for the person, as hooks/dashboard/model/run.ts's nextStop has it: the marker's `until` and `yes`.
_pc_stops() {
  local marker=$1 until='' yes='' line
  [ -n "$marker" ] && [ -f "$marker" ] || return 0
  case $PC_STATUS in ESCALATED|HALTED|MERGED) return 0 ;; esac
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    case $line in 'until '*) until=${line#until } ;; yes) yes=1 ;; esac
  done 2>/dev/null < "$marker" || return 0
  if [ "$PC_STATUS" = DRAFT-AWAITING-VISUAL-SIGNOFF ]; then echo 'The mockup, for you to sign off'; return 0; fi
  case $until in
    spec) case $PC_STATUS in SPECCING|PLANNING) echo 'The end of the spec, as you set before'; return 0 ;; esac ;;
  esac
  case $PC_STATUS in
    SPECCING|PLANNING)
      if [ "$PC_FAST" != true ] && { [ -z "$yes" ] || [ "$PC_RISK" = HIGH ]; }; then echo 'The plan, for you to approve'; return 0; fi ;;
  esac
  case $until:$PC_STATUS in
    plan:SPECCING|plan:PLANNING) echo 'The end of the plan, as you set before' ;;
    build:SPECCING|build:PLANNING|build:BUILDING) echo 'The end of the build, as you set before' ;;
    review:SPECCING|review:PLANNING|review:BUILDING|review:IN_REVIEW) echo 'The end of the review, as you set before' ;;
    blind:SPECCING|blind:PLANNING|blind:BUILDING|blind:IN_REVIEW|blind:CONVERGED|blind:BLIND-TEST)
      if [ "$PC_RISK" = LOW ]; then echo 'The drafted pull request'; else echo 'The end of Try it, as you set before'; fi ;;
    *) if [ "$PC_RISK" = LOW ]; then echo 'The drafted pull request'; else echo 'Your review'; fi ;;
  esac
}

pc_card() {
  local dir=$1 slug=$2 requests=$3 marker=$4 branch=$5 offered=0 max=${CLAUDE_PLUGIN_OPTION_MAX_ROUNDS:-} where text key
  pc_read "$dir" || return 1
  if [ -n "$marker" ] && pc_offered "$marker"; then offered=1; fi
  pc_stage "$offered"
  printf '**Picked up %s**' "$slug"
  case $requests in
    ''|*[!0-9]*) ;;
    1) printf ' · 1 request cleared' ;;
    *) printf ' · %s requests cleared' "$requests" ;;
  esac
  printf '\n\n'
  where=$PC_STAGE
  case $max in ''|*[!0-9]*) ;; *) if [ "$PC_AT" -gt 0 ] && [ "$PC_AT" -le "$max" ]; then where="$where of $max"; fi ;; esac
  if [ -n "$branch" ]; then where="${where:+$where · }on \`$branch\`"; fi
  [ -z "$where" ] || printf '%s\n' "$where"
  printf '\n'
  for key in Done Last Next 'Stops at'; do
    case $key in
      Done) text=$(_pc_done) ;;
      Last) text=$(_pc_last "$dir" "$offered") ;;
      Next) text=$(_pc_next) ;;
      *) text=$(_pc_stops "$marker") ;;
    esac
    [ -z "$text" ] || printf -- '- **%s:** %s\n' "$key" "$text"
  done
}
