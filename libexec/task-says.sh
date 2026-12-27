#!/usr/bin/env bash
# What a task says between its start and its merge: the spec, the plan, each review round, the first-time user's try, the
# proof, the person's review and the merge. Functions only: sourcing it runs nothing. Sourced by bin/quorum-say, after
# libexec/pickup-card.sh.
#
# Each function prints one message, a line when there is nothing to read and a card (Markdown) when there is, from the
# files of the task TS_SLUG in TS_DIR. TS_BIN is the folder of Quorum's commands, and TS_ROOT the repo's main
# tree; bin/quorum-say sets all four.
#
# ts_start WHO UNTIL AUTO CARRIED OFFERS
#                                   the run starts or goes on. WHO is a slug, or '' for a new task. OFFERS is 1 when it
#                                   may offer a /clear
# ts_spec                           the requirements and their checks are written
# ts_plan                           the plan is ready to approve: its review, then the card
# ts_approved AUTO                  the plan is approved. AUTO is 1 when --yes approved it
# ts_changing N                     the plan is being changed, with N requests
# ts_round N                        review round N has voted
# ts_fixed N                        the builder is back with round N's fixes
# ts_answered N done|left WHY       comment N of comments.tsv was answered, which it also records
# ts_carried                        a limit was met and the task goes on past it (state.md's `## Default taken`)
# ts_choices                        what was decided without asking the person (choices.tsv)
# ts_tried early|last N             a first-time user tried it: blind/early-N.md or blind/blind-N.md
# ts_proven                         the final proof
# ts_review LOOK                    the person's review. LOOK holds `file: why` lines, or ''
# ts_merged BRANCH COMMIT           the merge is in, and the checks pass there
# ts_pr NUMBER BASE                 the pull request is open
#
# A fact that can't be read is left out, never guessed, and a function returns 1 when it has nothing to say. Bash 3.2
# compatible, and every awk pass strips a CR first, so CRLF files read as LF ones.

_ts_n() { if [ "$1" = 1 ]; then printf '1 %s' "$2"; else printf '%s %s' "$1" "$3"; fi; }
_ts_get() { "$TS_BIN/quorum-state" --task "$TS_SLUG" --root "$TS_ROOT" get "$1" 2>/dev/null || true; }
# _ts_num VALUE: VALUE when it is a whole number of at most 4 digits, else 0.
_ts_num() { case ${1:-} in ''|*[!0-9]*|?????*) echo 0 ;; *) echo "$((10#$1))" ;; esac; }
_ts_important() { if [ -f "$1" ]; then _ts_num "$("$TS_BIN/quorum-findings" count IMPORTANT "$1" 2>/dev/null)"; else echo 0; fi; }

# _ts_section FILE HEADING: the lines under `## HEADING`, comments and blank lines left out.
_ts_section() {
  [ -f "$1" ] || return 0
  awk -v want="$2" '
    { sub(/\r$/, "") }
    /^```/ { fence = !fence }
    !fence && /^##? / { on = (index($0, "## " want) == 1); next }
    !on { next }
    /<!--/ { comment = 1 }
    comment { if (/-->/) comment = 0; next }
    NF' "$1"
}

# _ts_first: the first sentence of the text on stdin, in one line, with no end stop.
_ts_first() {
  tr '\r\n' '  ' | awk '{
    gsub(/[ \t]+/, " "); sub(/^ /, ""); sub(/ $/, "")
    if (match($0, /[.!?] [A-Z]/)) $0 = substr($0, 1, RSTART)
    sub(/[.]$/, ""); print }'
}

# _ts_reqs: rd.md's requirements, `<number><TAB><name>`: the bold name, else the first sentence.
_ts_reqs() {
  _ts_section "$TS_DIR/rd.md" Requirements | awk '
    function flush() { if (n != "") { sub(/^[ \t]+/, "", s); if (match(s, /^\*\*[^*]+\*\*/) && s !~ /^\*\*Docs:\*\*/) { s = substr(s, 3, RLENGTH - 4) } else { gsub(/\*\*/, "", s); if (match(s, /[.] [A-Z]/)) s = substr(s, 1, RSTART) } sub(/[.]$/, "", s); print n "\t" s } n = "" }
    /^[0-9]+[.] / { flush(); n = $1; sub(/[.]$/, "", n); s = $0; sub(/^[0-9]+[.] +/, "", s); next }
    /^[ \t]+[^ \t]/ && n != "" { t = $0; sub(/^[ \t]+/, "", t); s = s " " t; next }
    { flush() }
    END { flush() }'
}

# _ts_proof FILE: `<checks passed> <checks run> <requirements met> <requirements>`.
_ts_proof() {
  awk '
    function trim(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); return s }
    { sub(/\r$/, ""); gsub(/\\\|/, " ") }
    !/^\|/ { next }
    { split($0, c, "|"); id = trim(c[2]); a = trim(c[3]); b = trim(c[4]) }
    id == "Req" { reqs = 1; next }
    id == "#" { reqs = 0; next }
    id ~ /^-+$/ { next }
    reqs { r++; if (a == "MET") m++; next }
    b == "PASS" { p++; n++ }
    b == "FAIL" || b == "SKIPPED" { n++ }
    END { print p + 0, n + 0, m + 0, r + 0 }' "$1"
}

ts_start() {
  local who=$1 until=$2 auto=$3 carried=$4 offers=$5 going=${6:-0} status=NEW risk='' stops='' line
  if [ -n "$who" ]; then status=$(_ts_get status); risk=$(_ts_get risk); fi
  # The places ahead where only the person can say yes, as skills/run/SKILL.md lists them. --yes answers the first two,
  # except on a HIGH task.
  if [ "$auto" != 1 ] || [ "$risk" = HIGH ]; then
    case $status in
      NEW|SPECCING) stops='the requirements, the plan' ;;
      DRAFT-AWAITING-VISUAL-SIGNOFF|PLANNING) stops='the plan' ;;
    esac
  fi
  # A run that keeps going stops there on a HIGH task's plan, and before it only for what the person alone can decide.
  if [ "$going" = 1 ]; then
    case $stops in
      *requirements*) if [ "$risk" = HIGH ]; then stops='what only you can decide, the plan'; else stops='what only you can decide'; fi ;;
      'the plan') [ "$risk" = HIGH ] || stops='' ;;
    esac
  fi
  case $until in ''|pr) stops="${stops:+$stops, }your review" ;; esac
  line="▸ **Quorum is running ${who:-a new task}**"
  if [ -n "$who" ] && [ "$(_ts_get fast)" = true ]; then line="$line · the short way, with no plan"; fi
  [ -z "$stops" ] || line="$line · it stops for you at: $stops"
  case $until in
    '') ;;
    spec) line="$line · it ends after the requirements" ;;
    plan) line="$line · it ends once you approve the plan" ;;
    build) line="$line · it ends after the build" ;;
    review) line="$line · it ends after the review" ;;
    blind) line="$line · it ends after a first-time user tries it" ;;
    pr) line="$line · it ends at the hand off" ;;
  esac
  [ "$going" != 1 ] || line="$line · it answers the rest and lists what it chose"
  [ "$offers" != 1 ] || line="$line · it may suggest clearing the chat between stages"
  [ -z "$carried" ] || line="$line · carried over: $carried"
  printf '%s\n' "$line"
}

ts_spec() {
  local reqs n checks rows
  reqs=$(_ts_reqs); [ -n "$reqs" ] || return 1
  n=$(printf '%s\n' "$reqs" | grep -c .)
  # eval.md's task checks, each with the requirement it names first: `<check id><TAB><requirement>`.
  rows=$(_ts_section "$TS_DIR/eval.md" 'Task checks' | awk '
    /^\|/ { gsub(/\\\|/, " "); split($0, c, "|"); id = c[2]; q = c[3]; gsub(/[ \t]/, "", id)
      if (id !~ /^[0-9]+[a-z]?$/) next
      sub(/^[ \t]+/, "", q); if (!match(q, /^[0-9]+/)) { match(id, /^[0-9]+/); q = id }
      print id "\t" substr(q, 1, RLENGTH) }')
  checks=$(printf '%s\n' "$rows" | grep -c . || true)
  printf '**%s, %s**\n\n' "$(_ts_n "$n" requirement requirements)" "$(_ts_n "$checks" check checks)"
  # The rows go through the environment: macOS's awk refuses a line break in a -v value.
  printf '%s\n' "$reqs" | TS_ROWS=$rows awk -F '\t' '
    BEGIN { m = split(ENVIRON["TS_ROWS"], r, "\n"); for (i = 1; i <= m; i++) { split(r[i], f, "\t"); if (f[2] != "") k[f[2]]++ } }
    { c = k[$1] + 0; printf "%s. %s · %s\n", $1, $2, (c == 0 ? "**no check**" : c == 1 ? "1 check" : c " checks") }'
}

ts_plan() {
  local rounds i found=0 left=0 steps n files approach decide unlocks likely risk
  rounds=$(_ts_num "$(_ts_get plan_rounds)")
  if [ "$rounds" -gt 0 ]; then
    i=1
    while [ "$i" -le "$rounds" ]; do
      left=$(_ts_important "$TS_DIR/plan-review/round-$i/survivors.md")
      found=$((found + left)); i=$((i + 1))
    done
    printf '✓ **Plan reviewed** · %s, ' "$(_ts_n "$rounds" round rounds)"
    if [ "$found" = 0 ]; then printf 'no problems found\n\n'
    elif [ "$left" = 0 ]; then printf '%s found and fixed\n\n' "$(_ts_n "$found" problem problems)"
    # A problem the last round still kept isn't fixed, whatever came before it.
    else printf '%s still open\n\n' "$(_ts_n "$left" problem problems)"; fi
  fi
  steps=$("$TS_BIN/quorum-plan" --task "$TS_SLUG" steps 2>/dev/null) || steps=''
  n=$(printf '%s\n' "$steps" | grep -c . || true)
  [ "$n" -gt 0 ] || return 1
  if [ "${1:-0}" = 1 ]; then printf '**The plan**\n\n%s' "$(_ts_n "$n" step steps)"; else printf '**Your move: approve the plan**\n\n%s' "$(_ts_n "$n" step steps)"; fi
  if [ -f "$TS_DIR/files.tsv" ]; then
    files=$(awk -F '\t' '!/^#/ && NF { n++ } END { print n + 0 }' "$TS_DIR/files.tsv")
    [ "$files" = 0 ] || printf ', %s' "$(_ts_n "$files" file files)"
  fi
  printf '\n\n'
  approach=$(awk '
    { sub(/\r$/, "") }
    /^- \*\*Approach:\*\*/ { on = 1; sub(/^- \*\*Approach:\*\* */, ""); print; next }
    on && /^[ \t]+[^ \t]/ { print; next }
    on { exit }' "$TS_DIR/plan.md" | _ts_first)
  [ -z "$approach" ] || printf -- '- **Idea:** %s\n' "$approach"
  decide=$(_ts_section "$TS_DIR/plan.md" 'At a glance' | awk '
    /^- \*\*Decide:\*\*/ { if (s != "") print s; s = $0; sub(/^- \*\*Decide:\*\* */, "", s); if (tolower(s) ~ /^none\.?$/) s = ""; next }
    /^[ \t]+[^ \t]/ && s != "" { t = $0; sub(/^[ \t]+/, "", t); s = s " " t; next }
    { if (s != "") print s; s = "" }
    END { if (s != "") print s }')
  [ -z "$decide" ] || printf '%s\n' "$decide" | awk '{ print "- **Decide:** " $0 }'
  unlocks=$(_ts_unlocks | awk '{ s = s (s == "" ? "" : ", ") "`" $0 "`" } END { print s }')
  [ -z "$unlocks" ] || printf -- '- **Unlocks:** %s. The build can change these checks only if you approve\n' "$unlocks"
  risk=$(_ts_get risk)
  likely=$("$TS_BIN/quorum-forecast" "$risk" "$n" 2>/dev/null) || likely=''
  [ -z "$likely" ] || printf -- '- **Likely:** %s\n' "${likely#Forecast: }"
  printf '\n'
  for i in $steps; do
    "$TS_BIN/quorum-plan" --task "$TS_SLUG" show "$i" 2>/dev/null | awk -v k="$i" '
      { sub(/\r$/, "") }
      NR == 1 { t = $0; sub(/^[0-9]+[.] */, "", t)
        if (match(t, /^\*\*[^*]+\*\*/)) t = substr(t, 3, RLENGTH - 4); else sub(/ (—|Files:).*/, "", t)
        sub(/[.]$/, "", t) }
      /^[ \t]+- Depends on:/ { d = $0; sub(/^[^:]*: */, "", d); sub(/[.]$/, "", d); if (tolower(d) == "none") d = "" }
      END { print k ". " t (d == "" ? "" : " · after " d) }'
  done
}

# _ts_unlocks: the files plan.md's "Checks changes" names, one a line.
_ts_unlocks() {
  _ts_section "$TS_DIR/plan.md" 'Checks changes' | awk '
    /^- / && tolower($0) !~ /^- none/ { if (match($0, /`[^`]+`/)) print substr($0, RSTART + 1, RLENGTH - 2) }'
}

ts_approved() {
  local n
  if [ "$1" = 1 ]; then printf '✓ **Plan approved** · by --yes, with nothing left to decide'
  elif [ "${2:-0}" = 1 ]; then printf '✓ **Plan taken** · nothing in it needed you'; else printf '✓ **You approved the plan**'; fi
  n=$(_ts_get unlocked | grep -c . || true)
  [ "$n" = 0 ] || printf ' · %s unlocked' "$(_ts_n "$n" 'check file' 'check files')"
  printf ' · building next\n'
}

ts_changing() { printf '↻ **The plan is being changed** · %s from you\n' "$(_ts_n "$1" request requests)"; }

# _ts_findings FILE: a row for each [IMPORTANT] finding: its kind, what goes wrong and where.
_ts_findings() {
  "$TS_BIN/quorum-findings" important "$1" 2>/dev/null | awk '
    function flush(  s) {
      if (head == "") return
      s = "- **" cat ":** " (mech == "" ? "see the file" : mech)
      print s (at == "" ? "" : " (`" at "`)") (sec == "" ? "" : " · security")
      head = cat = mech = at = sec = ""; m = 0
    }
    { sub(/\r$/, "") }
    /^\[IMPORTANT\]/ {
      flush(); head = $0; at = $2; if (at !~ /:[0-9]+$/) at = ""
      cat = head; if (sub(/.*Pattern Category: */, "", cat)) sub(/ — .*/, "", cat); else cat = "Problem"
      next
    }
    /^Security:/ { sec = 1; m = 0; next }
    /^(Confidence|ID):/ { m = 0; next }
    /^(Mechanism|Failure|Why):/ && mech == "" { mech = $0; sub(/^[^:]*: */, "", mech); m = 1; next }
    /^[A-Z][A-Za-z ]*:/ { m = 0; next }
    m && NF { t = $0; sub(/^[ \t]+/, "", t); mech = mech " " t; next }
    !NF { m = 0 }
    END { flush() }' | awk '{ if (match($0, /[.] [A-Z][^`]*/) && match($0, / \(`[^`]*`\).*$/)) { tail = substr($0, RSTART); s = substr($0, 1, RSTART - 1); if (match(s, /[.] [A-Z]/)) s = substr(s, 1, RSTART - 1); print s tail } else { sub(/[.] \(/, " ("); print } }'
}

ts_round() {
  local d="$TS_DIR/review/round-$1" n nits dropped=0 k
  [ -f "$d/survivors.md" ] || return 1
  n=$(_ts_important "$d/survivors.md")
  nits=$(_ts_num "$("$TS_BIN/quorum-findings" count NIT "$d/survivors.md" 2>/dev/null)")
  if [ "$n" = 0 ]; then
    printf '✓ **Review round %s found nothing important**' "$1"
    [ "$nits" = 0 ] || printf ' · %s' "$(_ts_n "$nits" 'small note' 'small notes')"
    printf '\n'; return 0
  fi
  if [ -f "$d/votes.md" ]; then dropped=$(grep -c '^DROP ' "$d/votes.md" || true); fi
  if [ -f "$d/out-of-scope.md" ]; then k=$(grep -c '^DROP ' "$d/out-of-scope.md" || true); dropped=$((dropped + k)); fi
  printf '**Review round %s found %s**\n\n' "$1" "$(_ts_n "$n" problem problems)"
  _ts_findings "$d/survivors.md"
  if [ "$dropped" -gt 0 ]; then
    # shellcheck disable=SC2016  # the backticks are Markdown
    printf '\n%s raised and dropped, with the reasons in `.tasks/%s/review/round-%s/`\n' \
      "$(_ts_n "$dropped" 'more was' 'more were')" "$TS_SLUG" "$1"
  fi
}

ts_fixed() {
  local d="$TS_DIR/review/round-$1" n dropped=0 left
  n=$(_ts_important "$d/survivors.md"); [ "$n" -gt 0 ] || return 1
  if [ -f "$d/disputes.md" ]; then dropped=$(grep -c '^DROP \[IMPORTANT\]' "$d/disputes.md" || true); fi
  left=$((n - dropped)); [ "$left" -ge 0 ] || left=0
  if [ "$left" = 0 ]; then printf '✓ **Nothing to fix**'
  elif [ "$left" = 1 ]; then printf '✓ **The problem is fixed**'
  elif [ "$left" = 2 ]; then printf '✓ **Both fixed**'
  else printf '✓ **All %s fixed**' "$left"; fi
  if "$TS_BIN/quorum-verify-stamp" --task "$TS_SLUG" current >/dev/null 2>&1; then printf ' · checks pass again'
  else printf ' · checks not confirmed'; fi
  [ "$dropped" = 0 ] || printf ' · the builder argued against %s, and a second look agreed' "$dropped"
  printf ' · round %s reads only the new lines\n' "$(($1 + 1))"
}

# _ts_carried: the last `## Default taken` block of state.md: `from<TAB><review or blind>`, then `<fixing or saved><TAB><item>`.
_ts_carried() {
  awk '
    { sub(/\r$/, "") }
    /^## / { on = ($0 ~ /^## Default taken/); if (on) { n = 0; from = "" } next }
    !on { next }
    /^- default: / { if (match($0, /from: [a-z]+/)) from = substr($0, RSTART + 6, RLENGTH - 6); next }
    /^[ \t]*[-*] / {
      s = $0; sub(/^[ \t]*[-*] +/, "", s); kind = "fixing"
      if (match(s, /^\**(fixing|saved)\**:?\**[ \t]*(—|-|·)?[ \t]*/)) { if (s ~ /^\**saved/) kind = "saved"; s = substr(s, RLENGTH + 1) }
      if (s != "") row[++n] = kind "\t" s
    }
    END { if (from != "") { print "from\t" from; for (i = 1; i <= n; i++) print row[i] } }' "$TS_DIR/state.md"
}

# ts_answered N done|left WHY: the comment as it was written, and what came of it. It is recorded for the Files panel.
ts_answered() {
  local text why
  [ -f "$TS_DIR/comments.tsv" ] || return 1
  text=$(awk -F '\t' -v n="$1" '{ sub(/\r$/, "") } $1 == n && NF >= 6 { print $6; exit }' "$TS_DIR/comments.tsv")
  [ -n "$text" ] || return 1
  why=$(printf '%s' "$3" | tr '\r\n\t' '   ')
  task_record "$TS_DIR" answer "$1" "$2" "$why"
  if [ "$2" = "done" ]; then printf '✓ **Comment %s: done** · %s%s\n' "$1" "$text" "${why:+ · $why}"
  else printf '◆ **Comment %s: not done** · %s\n\n- **Why:** %s\n' "$1" "$text" "$why"; fi
}

ts_choices() {
  local all
  all=$("$TS_BIN/quorum-state" --task "$TS_SLUG" --root "$TS_ROOT" choices 2>/dev/null) || return 1
  [ -n "$all" ] || return 1
  printf '**Decided without asking you: %s**\n\n%s\n\nTo change one, say so in the chat\n' "$(printf '%s\n' "$all" | grep -c .)" "$all"
}

ts_carried() {
  local all from fixing saved
  all=$(_ts_carried); [ -n "$all" ] || return 1
  from=$(printf '%s\n' "$all" | awk -F '\t' '$1 == "from" { print $2 }')
  fixing=$(printf '%s\n' "$all" | awk -F '\t' '$1 == "fixing" { print "- **Fixing:** " $2 }')
  saved=$(printf '%s\n' "$all" | awk -F '\t' '$1 == "saved" { print "- **Saved for your review:** " $2 }')
  if [ -n "$fixing" ]; then printf '**Carrying on: one last fix, checked once**\n\n'; else printf '**Carrying on: the rest waits for your review**\n\n'; fi
  if [ "$from" = blind ]; then printf 'A first-time user reached the goal twice, and some of it was still confusing\n\n'
  else printf 'The review rounds are used up, and this was still open\n\n'; fi
  printf '%s\n' "$fixing" "$saved" | awk NF
}

ts_tried() {
  local f="$TS_DIR/blind/$1-$2.md" t="$TS_DIR/blind/triage-$2.md" goal result blockers n
  if [ "$1" = early ]; then t="$TS_DIR/blind/early-triage-$2.md"; else f="$TS_DIR/blind/blind-$2.md"; fi
  [ -f "$f" ] || return 1
  goal=$(awk '{ sub(/\r$/, "") } sub(/^Goal: */, "") { sub(/[.]$/, ""); print; exit }' "$f")
  result=$(awk '{ sub(/\r$/, "") } sub(/^Result: */, "") { print; exit }' "$f")
  blockers=$(awk '{ sub(/\r$/, "") } sub(/^- BLOCKER: */, "")' "$f")
  n=$(printf '%s\n' "$blockers" | grep -c . || true)
  local caused
  # What the task itself made confusing goes back too, as skills/blind-test/steps.md section 4 routes it.
  caused=$([ ! -f "$t" ] || awk '{ sub(/\r$/, "") } /^[A-Z][A-Za-z-]*( drafts)?:/ { on = ($1 == "CAUSED:"); next } on && sub(/^- /, "")' "$t")
  local small
  small=$(awk '{ sub(/\r$/, "") } sub(/^- FRICTION: */, "")' "$f")
  if [ "$n" = 0 ] && [ "$result" = REACHED ] && [ -z "$caused" ]; then
    if [ -z "$small" ]; then printf '✓ **It works for someone new**%s\n' "${goal:+ · $goal}"; return 0; fi
    printf '**It works for someone new**\n\n'
  elif [ "$result" != REACHED ]; then printf "**A first-time user couldn't finish**\n\n"
  elif [ "$n" = 0 ]; then printf '**A first-time user got there, but was confused by this change**\n\n'
  else printf '**A first-time user got stuck %s**\n\n' "$(if [ "$n" = 1 ]; then echo once; else echo "$n times"; fi)"; fi
  if [ "$1" = early ] && [ -n "$blockers$caused" ]; then printf "Before review, so it's fixed first\n\n"; fi
  [ -z "$goal" ] || printf -- '- **Tried to:** %s\n' "$goal"
  [ -z "$blockers" ] || printf '%s\n' "$blockers" | awk '{ print "- **Stuck on:** " $0 }'
  [ -z "$caused" ] || printf '%s\n' "$caused" | awk '{ print "- **To fix:** " $0 }'
  if [ -z "$caused" ] && [ -n "$small" ]; then printf '%s\n' "$small" | awk '{ print "- **Small:** " $0 }'; fi
}

ts_proven() {
  local f="$TS_DIR/proof-final.md" pass ran met reqs at
  [ -f "$f" ] || return 1
  read -r pass ran met reqs <<EOF_PR
$(_ts_proof "$f")
EOF_PR
  [ "$ran" -gt 0 ] || return 1
  at=$(awk '{ sub(/\r$/, "") } /^Proof: / && $3 == "at" && $4 ~ /^[0-9a-f]+$/ { print $4; exit }' "$f")
  if [ "$pass" = "$ran" ] && [ "$met" = "$reqs" ] && [ "$reqs" -gt 0 ]; then
    if [ "$reqs" = 1 ]; then printf '✓ **The requirement is met**'; else printf '✓ **All %s requirements met**' "$reqs"; fi
    printf ' · %s of %s checks%s\n' "$pass" "$ran" "${at:+, at $at}"; return 0
  fi
  printf '**Not proven yet: %s of %s requirements met, %s of %s checks pass**\n\n' "$met" "$reqs" "$pass" "$ran"
  awk '
    function trim(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); gsub(/\001/, "|", s); return s }
    { sub(/\r$/, ""); gsub(/\\\|/, "\001") }
    !/^\|/ { next }
    { split($0, c, "|"); id = trim(c[2]); a = trim(c[3]); b = trim(c[4]) }
    id == "Req" { reqs = 1; next }
    id == "#" { reqs = 0; next }
    id ~ /^-+$/ { next }
    reqs && a != "MET" { print "- **Requirement " id ":** " (a == "PARTIAL" ? "partly met" : a == "MISSING" ? "not there" : "the code does something else") ". " b }
    !reqs && b == "FAIL" { print "- **Check " id " fails:** " a }
    !reqs && b == "SKIPPED" { d = trim(c[5]); print "- **Check " id " didn\047t run:** " (d == "" ? a : d) }' "$f"
}

# _ts_drafts: how many follow-ups the task's triage reports drafted.
_ts_drafts() {
  local f n=0 k
  for f in "$TS_DIR"/blind/triage-[0-9]*.md "$TS_DIR"/blind/early-triage-[0-9]*.md; do
    [ -f "$f" ] || continue
    k=$(awk '{ sub(/\r$/, "") } /^Follow-up drafts:/ { on = 1; next } on && /^### / { n++ } END { print n + 0 }' "$f"); n=$((n + k))
  done
  echo "$n"
}

ts_review() {
  local f="$TS_DIR/proof-final.md" pass=0 ran=0 met=0 reqs=0 facts='' rounds not extra undo n
  if [ -f "$f" ]; then
    read -r pass ran met reqs <<EOF_PR
$(_ts_proof "$f")
EOF_PR
  fi
  [ "$reqs" = 0 ] || facts="$met of $reqs requirements met"
  [ "$ran" = 0 ] || facts="${facts:+$facts · }$pass of $ran checks"
  rounds=$(_ts_num "$(_ts_get round)")
  [ "$rounds" = 0 ] || facts="${facts:+$facts · }$(_ts_n "$rounds" 'review round' 'review rounds')"
  printf '**Your move: look before it ships**\n\n'
  [ -z "$facts" ] || printf '%s\n\n' "$facts"
  [ -z "$1" ] || printf '%s\n' "$1" | awk 'NF { i = index($0, ": "); if (i) print "- **Look at:** `" substr($0, 1, i - 1) "` " substr($0, i + 2); else print "- **Look at:** " $0 }'
  _ts_carried | awk -F '\t' '$1 == "fixing" { print "- **Fixed past the limit:** " $2 } $1 == "saved" { print "- **Left for you to judge:** " $2 }'
  [ ! -f "$TS_DIR/choices.tsv" ] || awk -F '\t' '{ sub(/\r$/, "") } NF >= 3 { print "- **Decided without you:** " $2 " → " $3 ($4 == "" ? "" : " · " $4) }' "$TS_DIR/choices.tsv"
  extra=''
  [ ! -f "$f" ] || extra=$(awk '{ sub(/\r$/, "") } sub(/^Unrequested: */, "") { on = 1; print; next } on && /^[ \t]*- / { sub(/^[ \t]*- /, ""); print; next } on { exit }' "$f" | awk 'NF && tolower($0) !~ /^none\.?$/')
  [ -z "$extra" ] || printf '%s\n' "$extra" | awk '{ print "- **Nobody asked for:** " $0 }'
  not=''
  [ ! -f "$TS_DIR/not-checked.tsv" ] || not=$(awk -F '\t' 'NF > 1 { print $2 }' "$TS_DIR/not-checked.tsv")
  [ -z "$not" ] || printf '%s\n' "$not" | awk '{ print "- **Not checked by the builder:** " $0 }'
  undo=$(_ts_section "$TS_DIR/rd.md" 'Rollback plan' | _ts_first)
  [ -z "$undo" ] || printf -- '- **Undo:** %s\n' "$undo"
  n=$(_ts_drafts)
  [ "$n" = 0 ] || printf -- '- **For later:** %s written down. None of them block this\n' "$(_ts_n "$n" follow-up follow-ups)"
}

ts_merged() {
  local rounds branch map n
  printf '**Merged into %s**\n\nThe checks still pass there. Nothing was pushed.\n\n' "$1"
  # shellcheck disable=SC2016  # the backticks are Markdown
  printf -- '- **Commit:** `%s`\n' "$(printf '%.8s' "$2")"
  rounds=$(_ts_num "$(_ts_get round)")
  [ "$rounds" = 0 ] || printf -- '- **Review rounds:** %s\n' "$rounds"
  branch=$("$TS_BIN/quorum-branch" branch-of "$TS_SLUG" 2>/dev/null) || branch=''
  if [ -n "$branch" ] && git -C "$TS_ROOT" merge-base --is-ancestor "refs/heads/$branch" "$2" 2>/dev/null; then
    # shellcheck disable=SC2016  # the backticks are Markdown
    printf -- '- **Branch:** `%s` is safe to delete\n' "$branch"
  fi
  map=$(_ts_get map); n=$(_ts_num "$(_ts_get map_task)")
  # libexec/other-says.sh: what this task's merge lets start in its map.
  if [ -n "$map" ] && [ "$n" != 0 ]; then os_next_in_map "$map" "$n"; fi
}

ts_pr() { printf '✓ **Pull request %s is open** · into %s\n' "$1" "$2"; }
