#!/usr/bin/env bash
# The card for a run that stopped: why, what is safe, what is still to do, and the one thing to do next. Functions only:
# sourcing it runs nothing. Sourced by bin/quorum-say, after libexec/pickup-card.sh, whose pc_* functions name the stage.
# The dashboard reads the card back to draw it (hooks/dashboard/model/resume-card.ts), so its shape changes only with
# that file and tests/dashboard/fixtures/resume-card.ts.
#
# stop_card BIN DIR ROOT CODE SLUG KIND ARG WHY [UNDO]
#     prints the card. KIND is why the run stopped: chosen, until, user, cap, missing, merge, broken or question. A task
#     that is HALTED or ESCALATED is told by its status instead. ARG is the stage for `until`. WHY replaces the reason
#     the script would give, in one line. UNDO is the command that undoes a merge. Returns 1 when state.md can't be read.
#
# Bash 3.2 compatible, and every awk pass strips a CR first, so CRLF files read as LF ones.

# _sc_get KEY: one value of the task's state.md, or nothing.
_sc_get() { "$SC_BIN/quorum-state" --task "$SC_SLUG" --root "$SC_ROOT" get "$1" 2>/dev/null || true; }
_sc_times() { if [ "${1:-0}" = 1 ]; then echo once; else echo "$1 times"; fi; }

# _sc_safe: what is saved, in one line. The branch's commits are what is safe in the code; a changed file isn't.
_sc_safe() {
  local what='' branch n
  branch=$("$SC_BIN/quorum-branch" branch-of "$SC_SLUG" 2>/dev/null) || branch=''
  if [ -z "$branch" ] || [ "$PC_STARTED" != 1 ]; then
    case $PC_STATUS in
      SPECCING) if [ -f "$SC_DIR/rd.md" ]; then echo 'The spec so far'; else echo 'Your request'; fi ;;
      DRAFT-AWAITING-VISUAL-SIGNOFF|PLANNING) if [ -f "$SC_DIR/plan.md" ]; then echo 'The spec and the plan so far'; else echo 'The spec'; fi ;;
      *) echo 'The approved plan' ;;
    esac
    return 0
  fi
  if [ "$PC_STATUS" = BUILDING ] && [ "$PC_STEPS" -ge 4 ] && [ "$PC_FAST" != true ]; then
    if [ "$PC_BUILT" = 0 ]; then what='The approved plan'
    elif [ "$PC_BUILT" = 1 ]; then what="1 of $PC_STEPS steps, committed on \`$branch\`"
    else what="$PC_BUILT of $PC_STEPS steps, committed on \`$branch\`"; fi
  else what="Everything committed on \`$branch\`"; fi
  # Changed files count only where the task's branch is checked out: elsewhere they are another task's.
  if [ "$(git -C "$SC_CODE" branch --show-current 2>/dev/null)" = "$branch" ]; then
    n=$(git -C "$SC_CODE" status --porcelain 2>/dev/null | awk 'substr($0, 4) !~ /^"?\.tasks\// { n++ } END { print n + 0 }') || n=0
    case $n in
      0) ;;
      1) what="$what. 1 changed file isn't committed" ;;
      *) what="$what. $n changed files aren't committed" ;;
    esac
  fi
  printf '%s\n' "$what"
}

# _sc_owed: what nobody has done or checked yet, joined with `; `, or nothing.
_sc_owed() {
  local out='' n proof tip done_at branch
  n=$(_sc_get pending_findings | grep -c . || true)
  case $n in 0) ;; 1) out='1 problem to fix' ;; *) out="$n problems to fix" ;; esac
  # The newer of the two proofs is the one that holds.
  proof="$SC_DIR/proof-final.md"
  if [ ! -f "$proof" ] || [ "$SC_DIR/proof-build.md" -nt "$proof" ]; then proof="$SC_DIR/proof-build.md"; fi
  if [ -f "$proof" ]; then
    n=$(awk '
      function trim(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); gsub(/\001/, "|", s); return s }
      function add(s) { out = out (out == "" ? "" : "; ") s }
      { sub(/\r$/, ""); gsub(/\\\|/, "\001") }
      !/^\|/ { next }
      {
        split($0, c, "|"); id = trim(c[2]); a = trim(c[3]); b = trim(c[4])
        if (id == "Req") { reqs = 1; next }
        if (id == "#") { reqs = 0; next }
        if (id !~ /^[0-9]+[a-z]?$/) next
        if (reqs) { if (a != "MET") add("requirement " id " not proven") }
        else if (b != "PASS") add("check " id (b == "FAIL" ? " fails" : " not run"))
      }
      END { print out }' "$proof")
    [ -z "$n" ] || out="${out:+$out; }$n"
  fi
  case $PC_STATUS:$PC_RISK in
    READY:MEDIUM|READY:HIGH|AWAITING-HUMAN:MEDIUM|AWAITING-HUMAN:HIGH)
      # A review counts only at the commit it was done at: a later commit is one the person didn't see.
      branch=$("$SC_BIN/quorum-branch" branch-of "$SC_SLUG" 2>/dev/null) || branch=''
      tip=$(git -C "$SC_CODE" rev-parse --verify --quiet "refs/heads/$branch" 2>/dev/null) || tip=''
      done_at=$(awk '{ sub(/\r$/, "") } /^review done at / { a = $4 } END { print a }' "$SC_DIR/state.md")
      if [ -z "$tip" ] || [ "$tip" != "$done_at" ]; then out="${out:+$out; }your review"; fi ;;
  esac
  printf '%s\n' "$out"
}

# _sc_ways: the redesign options of the last post-mortem, a line each: `- <name> (<risk> risk, <what it adds>)`.
_sc_ways() {
  awk '
    function flush() {
      if (name != "") { tail = risk (risk != "" && adds != "" ? ", " : "") adds; ways[++n] = "- " name (tail == "" ? "" : " (" tail ")") }
      name = risk = adds = ""
    }
    function rest(s) { sub(/^[^:]*:\**[ \t]*/, "", s); sub(/[ \t.]+$/, "", s); return s }
    { sub(/\r$/, "") }
    /^## / { flush(); if (/^## Post-mortem/) { sec = 1; n = 0 } else sec = 0; next }
    !sec { next }
    /^### Option [0-9]+: / { flush(); name = $0; sub(/^### Option [0-9]+: */, "", name); next }
    /^### / { flush(); next }
    name != "" && /^- \*\*Risk:\*\*/ { risk = tolower(rest($0)) " risk" }
    name != "" && /^- \*\*Adds:\*\*/ { adds = tolower(rest($0)) }
    END { flush(); for (i = 1; i <= n; i++) print ways[i] }' "$SC_DIR/state.md"
}

stop_card() {
  local kind=$6 arg=$7 why=$8 undo=${9:-} title='' where='' go='Continue' cmd='' after='' reason='' ways='' cause count limit owed was=''
  SC_BIN=$1 SC_DIR=$2 SC_ROOT=$3 SC_CODE=$4 SC_SLUG=$5
  pc_read "$SC_DIR" || return 1
  cmd="/quorum:run $SC_SLUG"
  case $PC_STATUS in
    HALTED)
      kind=rethink title='Stopped for a rethink' go='See the ways on' cmd="/quorum:spec-and-eval --redesign $SC_SLUG"
      if [ "$PC_ROUND" -gt 0 ]; then where="after $PC_ROUND review round"; [ "$PC_ROUND" = 1 ] || where="${where}s"
      else where='before the review'; fi
      reason="Fixing it line by line isn't working"
      ways=$(_sc_ways) ;;
    ESCALATED)
      kind=checks cause=$(_sc_get escalated_cause); was=$(_sc_get escalated_from)
      case $cause in timeout|killed) count=$(_sc_get stop_timeouts) ;; *) count=$(_sc_get stop_blocks) ;; esac
      count=$(_sc_times "${count:-0}"); after=$cmd
      case $cause in
        timeout)
          title='Stopped: the checks took too long' go='Raise the limit' cmd="Raise Quorum's time limit for the checks (verify_timeout_s), then run the checks of $SC_SLUG again"
          limit=$(awk '{ sub(/\r$/, "") } /^Stop hook: ESCALATED/ && match($0, /verify_timeout_s [0-9]+s/) { s = substr($0, RSTART + 17, RLENGTH - 18) } END { print s }' "$SC_DIR/state.md")
          case $limit in ''|0|*[!0-9]*|?????*) limit='their' ;; *) if [ $((limit % 60)) = 0 ]; then limit="the $((limit / 60)) minute"; else limit="the $limit second"; fi ;; esac
          reason="They passed $limit limit $count in a row. That isn't a failed check" ;;
        killed)
          title='Stopped: the checks were cut off' go='Try again' cmd="Run the checks of $SC_SLUG again"
          reason="Your computer ended them $count in a row, often because memory ran out" ;;
        *)
          title="Stopped: the checks failed $count" go='Find the cause' cmd="Find out why the checks of $SC_SLUG fail, and fix the cause"
          reason='Each fix left at least one check failing' ;;
      esac
      PC_STATUS=${was:-IN_REVIEW} ;;
    *)
      case $kind in
        until)
          title='Stopped where you asked' reason="You set it to stop after this stage"
          case $arg in
            spec) where='after the spec' ;; plan) where='after the plan' ;; build) where='after the build' ;;
            review) where='after the review' ;; blind) where='after Try it' ;; pr) where='at the hand off' ;;
          esac ;;
        user) title='You stopped the run' reason='You asked it to stop' ;;
        cap) title='Paused after 12 stages' reason="A run stops here so it can't go round forever" ;;
        missing)
          title="Can't start yet" reason='Something the next stage needs is missing'
          if [ ! -f "$SC_CODE/REVIEW.md" ] || { [ ! -f "$SC_CODE/.claude/hooks/verify-completion.sh" ] && [ ! -f "$SC_ROOT/.claude/hooks/verify-completion.sh" ]; }; then
            go='Set up the folder' cmd=/quorum:init-pipeline after="/quorum:run $SC_SLUG"
            if [ ! -f "$SC_CODE/REVIEW.md" ]; then reason="This folder has no \`REVIEW.md\`"; else reason='This folder has no script that runs its checks'; fi
          fi ;;
        merge) title='Not merged' go='Check again' reason='The merge was refused' ;;
        broken) title='The main branch fails after the merge' go='Check again' reason="The checks don't pass there. Nothing was pushed" ;;
        question) title='Waiting for your answer' reason='The question is below' ;;
        *) title='Stopped where you asked' reason='You chose to stop here' ;;
      esac ;;
  esac
  pc_stage 0
  if [ -z "$where" ]; then
    case $PC_STAGE in
      'Build, step '*) where="$PC_STAGE of $PC_STEPS" ;;
      '') ;;
      *) where=$PC_STAGE ;;
    esac
  fi
  [ -z "$why" ] || reason=$why
  owed=$(_sc_owed)

  printf '**%s**\n\n%s%s\n\n' "$title" "$SC_SLUG" "${where:+ · $where}"
  printf -- '- **Why:** %s\n' "$reason"
  printf -- '- **Safe:** %s\n' "$(_sc_safe)"
  [ -z "$owed" ] || printf -- '- **Still to do:** %s\n' "$owed"
  if [ -n "$ways" ]; then
    printf -- '- **Ways on:**\n'
    printf '%s\n' "$ways" | awk '{ print "  " $0 }'
  fi
  # shellcheck disable=SC2016  # the backticks are Markdown
  [ -z "$undo" ] || printf -- '- **Undo the merge:** `%s`\n' "$undo"
  # shellcheck disable=SC2016
  printf -- '- **%s:** `%s`' "$go" "$cmd"
  # shellcheck disable=SC2016
  [ -z "$after" ] || printf ', then `%s`' "$after"
  printf '\n'
}
