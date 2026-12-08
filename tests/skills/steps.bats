#!/usr/bin/env bats
load ../helpers

# Each stage /quorum:run chains keeps its instructions in steps.md. Placeholders are only filled in inside a
# SKILL.md, so a value a step uses must be given by the stage's SKILL.md and by run's.
STAGES="spec-and-eval plan build simplify-diff review-loop blind-test pr-draft"
VALUES="plugin root|session|arguments|max_rounds|nit_cap|security_on_medium|reviewer_model|helper_model|worktrees|mechanical_model"

@test "every stage has a steps.md, and its SKILL.md points to it" {
  for s in $STAGES; do
    [ -f "$REPO_ROOT/skills/$s/steps.md" ] || { echo "no steps.md for $s"; return 1; }
    grep -q "skills/$s/steps.md" "$REPO_ROOT/skills/$s/SKILL.md" || { echo "$s/SKILL.md doesn't point to steps.md"; return 1; }
  done
}

@test "no steps.md relies on a placeholder only a SKILL.md fills in" {
  for s in $STAGES; do
    if grep -nE '\$ARGUMENTS|\$\{CLAUDE_PLUGIN_ROOT\}|\$\{CLAUDE_SESSION_ID\}|\$\{user_config\.' "$REPO_ROOT/skills/$s/steps.md"; then
      echo "$s/steps.md uses a placeholder"; return 1
    fi
  done
}

@test "every value a step uses is given by its SKILL.md and by run's" {
  for s in $STAGES; do
    while IFS= read -r v; do
      [ -n "$v" ] || continue
      grep -qF -- "- \`$v\`:" "$REPO_ROOT/skills/$s/SKILL.md" || { echo "$s/SKILL.md doesn't give $v"; return 1; }
      grep -qF -- "- \`$v\`:" "$REPO_ROOT/skills/run/SKILL.md" || { echo "run/SKILL.md doesn't give $v"; return 1; }
    done <<< "$(grep -oE "<($VALUES)>" "$REPO_ROOT/skills/$s/steps.md" | sort -u)"
  done
}

@test "the shared research steps use only values their callers give" {
  steps="$REPO_ROOT/skills/research/steps.md"
  if grep -nE '\$ARGUMENTS|\$\{CLAUDE_PLUGIN_ROOT\}|\$\{CLAUDE_SESSION_ID\}|\$\{user_config\.' "$steps"; then
    echo "research/steps.md uses a placeholder"; return 1
  fi
  for caller in research spec-and-eval run map; do
    for v in "plugin root" reviewer_model; do
      grep -qF -- "- \`<$v>\`:" "$REPO_ROOT/skills/$caller/SKILL.md" || { echo "$caller/SKILL.md doesn't give $v"; return 1; }
    done
  done
  grep -q 'skills/research/steps.md' "$REPO_ROOT/skills/spec-and-eval/steps.md"
  grep -q 'skills/research/steps.md' "$REPO_ROOT/skills/research/SKILL.md"
  grep -q 'skills/research/steps.md' "$REPO_ROOT/skills/map/SKILL.md"
}

@test "every agent a map starts has a mode for it" {
  grep -q '^## Facts for a decision' "$REPO_ROOT/agents/researcher.md"
  grep -q '^## Decision mode' "$REPO_ROOT/agents/spec-reviewer.md"
  grep -q '^## Map mode' "$REPO_ROOT/agents/code-reviewer.md"
  grep -q '^## Map mode' "$REPO_ROOT/agents/pattern-auditor.md"
  grep -q 'In \*\*map mode\*\*' "$REPO_ROOT/agents/security-reviewer.md"
  grep -q "map's task breakdown" "$REPO_ROOT/agents/verifier-voter.md"
  for prompt in 'Facts for a decision' 'Mode: decision' 'Mode: map'; do
    grep -qF "$prompt" "$REPO_ROOT/skills/map/SKILL.md" || { echo "map/SKILL.md never sends '$prompt'"; return 1; }
  done
}

@test "the steps that ask the user point to the grilling skill" {
  [ -f "$REPO_ROOT/skills/grilling/SKILL.md" ]
  for f in skills/spec-and-eval/steps.md skills/plan/steps.md skills/map/SKILL.md skills/research/SKILL.md; do
    grep -q 'skills/grilling/SKILL.md' "$REPO_ROOT/$f" || { echo "$f doesn't point to the grilling skill"; return 1; }
  done
}

@test "every quorum-map command the map skill and the stage steps name exists" {
  make_repo
  "$BIN/quorum-map" --map m init >/dev/null
  cmds=$(cat "$REPO_ROOT/skills/map/SKILL.md" "$REPO_ROOT/skills/spec-and-eval/steps.md" "$REPO_ROOT/skills/run/SKILL.md" \
    | grep -oE 'quorum-map (--map <[a-z]+> )?[a-z-]+' | awk '{ print $NF }' | sort -u)
  [ -n "$cmds" ]
  for c in $cmds; do
    run "$BIN/quorum-map" --map m "$c"
    [[ "$output" != *"unknown command"* ]] || { echo "quorum-map has no $c"; cleanup_repo; return 1; }
  done
  cleanup_repo
}

# The nine files whose steps have an agent's report saved by hooks/save-report.sh.
REPORT_FILES="skills/spec-and-eval/steps.md skills/plan/steps.md skills/build/steps.md skills/review-loop/steps.md
skills/blind-test/steps.md skills/pr-draft/steps.md skills/research/steps.md skills/review/SKILL.md skills/map/SKILL.md"

# The line a prompt carries just before its `Report file:` line.
REPORT_NOTE="A hook saves your final reply to the file named on the next line. Don't write that file and don't mention it: reply with the report alone, with no note about saving it and no code fence around the whole report."

# The **Reports.** paragraph of a file, as one line.
reports_rule() {
  awk '/^\*\*Reports\.\*\*/ { f = 1 } f && /^[[:space:]]*$/ { exit } f' "$REPO_ROOT/$1" | tr '\n' ' ' | tr -s ' ' | sed 's/ $//'
}

# A file without its **Reports.** paragraph: what its steps say.
reports_sites() {
  awk '/^\*\*Reports\.\*\*/ { f = 1 } f && /^[[:space:]]*$/ { f = 0 } !f' "$REPO_ROOT/$1"
}

@test "each of the nine files that save a report names its Report file" {
  # One line per save site: the file, then the line its step must hold.
  while IFS='|' read -r f want; do
    [ -n "$f" ] || continue
    reports_sites "$f" | grep -qF -- "$want" || { echo "$f has no: $want"; return 1; }
  done <<'SITES'
skills/spec-and-eval/steps.md|Report file: `.tasks/<slug>/research.md`
skills/spec-and-eval/steps.md|Report file: `.tasks/<slug>/spec-review/feasibility.md`
skills/spec-and-eval/steps.md|Report file: `.tasks/<slug>/spec-review/improver.md`
skills/plan/steps.md|Report file: `.tasks/<slug>/plan.md`. Then `quorum-validate
skills/plan/steps.md|Report file: `.tasks/<slug>/plan-review/round-<N>/<file>`
skills/plan/steps.md|Report file: `.tasks/<slug>/plan-review/round-<N>/votes.md`
skills/build/steps.md|Report file: `.tasks/<slug>/proof-build.md`
skills/review-loop/steps.md|Report file: `.tasks/<slug>/review/round-<N>/<file>`
skills/review-loop/steps.md|Report file: `.tasks/<slug>/review/round-<N>/votes.md`
skills/review-loop/steps.md|Report file: `.tasks/<slug>/review/builder.md`
skills/review-loop/steps.md|Report file: `.tasks/<slug>/review/round-<N>/disputes.md`
skills/review-loop/steps.md|Report file: `.tasks/<slug>/proof-final.md`
skills/blind-test/steps.md|Report file: `.tasks/<slug>/blind/security-<run>.md`
skills/blind-test/steps.md|Report file: `.tasks/<slug>/blind/blind-<run>.md`
skills/blind-test/steps.md|Report file: `.tasks/<slug>/blind/a11y-<run>.md`
skills/blind-test/steps.md|Report file: `.tasks/<slug>/blind/triage-<run>.md`
skills/blind-test/steps.md|Report file: `.tasks/<slug>/proof-final.md`
skills/blind-test/steps.md|Report file: `.tasks/<slug>/blind/early-<n>.md`
skills/blind-test/steps.md|Report file: `.tasks/<slug>/blind/early-triage-<n>.md`
skills/blind-test/steps.md|Report file: `.tasks/<slug>/blind/security-skipped.md`
skills/pr-draft/steps.md|Report file: `.tasks/<slug>/pr.md`
skills/research/steps.md|Report file: `<research dir>/research/verify.md`
skills/review/SKILL.md|Report file: `.tasks/<id>/run-<N>/<file>`
skills/review/SKILL.md|Report file: `.tasks/<id>/run-<N>/votes.md`
skills/map/SKILL.md|Report file: `.tasks/map-<slug>/research/<NN>.md`
skills/map/SKILL.md|Report file: `.tasks/map-<slug>/research/<NN>-facts.md`
skills/map/SKILL.md|Report file: `.tasks/map-<slug>/review/<NN>-feasibility.md`
skills/map/SKILL.md|Report file: `.tasks/map-<slug>/tasks-review/round-<N>/<file>`
skills/map/SKILL.md|Report file: `.tasks/map-<slug>/tasks-review/round-<N>/votes.md`
SITES
  # No step still has the orchestrator save a reply itself: outside the rule, nothing is saved "verbatim", and
  # every `Report file:` a step writes names a path (the rule's own `<path>` is not counted above or here).
  for f in $REPORT_FILES; do
    if reports_sites "$f" | grep -n -i 'verbatim'; then echo "$f still saves a reply by hand"; return 1; fi
    if reports_sites "$f" | grep -n -E 'Report file: `(rd|eval|state)\.md|Report file: `[^.<]'; then
      echo "$f names a report file the hook refuses"; return 1
    fi
  done
}

@test "the nine files give the same Reports rule: remove the file, name it last, wait up to 10 seconds, then save by hand" {
  first=$(reports_rule skills/spec-and-eval/steps.md)
  [ -n "$first" ]
  for want in 'Where a step says `Report file: <path>`' 'Before you start the agent, `rm -f <path>`' \
    'the last line of its prompt' 'no backticks or quotes' '`test -s <path>`' \
    'about once a second, for up to 10 seconds' 'save the reply verbatim to that path yourself'; do
    [[ "$first" == *"$want"* ]] || { echo "the rule doesn't say: $want"; return 1; }
  done
  # The agent is told the line is not its to act on: a line it puts just before, the same words in every prompt.
  for want in 'Just before it, on a line of its own, put these words as they are' "$REPORT_NOTE"     'a step that names a prompt'"'"'s `Report file:` line means both'; do
    [[ "$first" == *"$want"* ]] || { echo "the rule doesn't say: $want"; return 1; }
  done
  for f in $REPORT_FILES; do
    [ "$(reports_rule "$f")" = "$first" ] || { echo "$f words the Reports rule differently"; return 1; }
    # The rule comes before the first step that uses it.
    rule=$(grep -n -m1 '^\*\*Reports\.\*\*' "$REPO_ROOT/$f" | cut -d: -f1)
    site=$(grep -n 'Report file: `' "$REPO_ROOT/$f" | grep -v '<path>' | head -1 | cut -d: -f1)
    [ "$rule" -lt "$site" ] || { echo "$f gives the Reports rule after its first use"; return 1; }
  done
}

@test "every agent definition says a hook saves its reply: it never writes the Report file or mentions it" {
  # One section, the same words in each: an agent with no Write tool said it had not written the file, one with a
  # shell could write it and race the hook.
  section_of() { awk '/^## Report file$/ { f = 1; next } f && /^## / { exit } f' "$1" | tr '
' ' ' | tr -s ' ' | sed 's/^ //; s/ $//'; }
  first=$(section_of "$REPO_ROOT/agents/builder.md")
  for want in 'When your prompt ends with a line `Report file: <path>`, a hook saves your final reply to that path'     'It is not an instruction to you' 'Never write that file, whatever tools you have' 'never mention it'     'reply with the report alone' 'no note about the file or about saving it' 'no request to save it'     'no code fence around the whole report'; do
    [[ "$first" == *"$want"* ]] || { echo "agents/builder.md doesn't say: $want"; return 1; }
  done
  n=0
  for f in "$REPO_ROOT"/agents/*.md; do
    n=$((n + 1))
    [ "$(grep -c '^## Report file$' "$f")" -eq 1 ] || { echo "$f has no Report file section"; return 1; }
    [ "$(section_of "$f")" = "$first" ] || { echo "$f words the Report file section differently"; return 1; }
    # Nothing else in a definition has the agent write its report to a file, bar the researcher's lens file.
    if grep -n -i -E 'write (your|the) (report|reply|votes|findings) to|save (your|the) (report|reply) to' "$f" | grep -v 'to the path given'; then
      echo "$f tells the agent to write its report"; return 1
    fi
  done
  [ "$n" -eq 15 ]
  # The prompt's line and the definitions agree.
  [[ "$REPORT_NOTE" == *"Don't write that file and don't mention it: reply with the report alone"* ]]
}

@test "a planner revising plan.md has it copied aside and compared, not removed" {
  steps="$REPO_ROOT/skills/plan/steps.md"
  # Both revise sites: after a quorum-validate ERROR, and after a review round.
  [ "$(grep -c "Don't remove \`plan.md\` here" "$steps")" -eq 2 ]
  [ "$(grep -c 'cp .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md' "$steps")" -eq 2 ]
  [ "$(grep -c 'cmp -s .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md' "$steps")" -eq 2 ]
  [ "$(grep -c 'Report file: `.tasks/<slug>/plan.md`' "$steps")" -eq 3 ]
}

@test "the plan stage renders plan.html after each save of plan.md or survivors.md" {
  steps="$REPO_ROOT/skills/plan/steps.md"
  # One standing rule names the render, so the save points are named in one place.
  [ "$(grep -c 'quorum-render-plan --task' "$steps")" -eq 1 ]
  rule=$(awk '/^\*\*plan\.html\.\*\*/ { on = 1 } on && /^$/ { exit } on' "$steps" | tr '\n' ' ' | tr -s ' ')
  for want in 'quorum-render-plan --task' 'Once a new `plan.md` is in place' 'after the wait' 'survivors.md'; do
    [[ "$rule" == *"$want"* ]] || { echo "the plan.html rule doesn't say: $want"; return 1; }
  done
  grep -qiE 'render.*(fail|doesn.t stop)' "$steps"
  [ "$(grep -c 'the page at the path `quorum-render-plan` printed last' "$steps")" -eq 1 ]
  # The two copy-and-compare passages stay as they are.
  [ "$(grep -c 'cmp -s .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md' "$steps")" -eq 2 ]
}

# Step 6 of the plan steps joined into one line, as the case above joins the plan.html rule; and the part of it from
# one bold-led paragraph's lead to the next one's (empty when the lead isn't there).
plan_step6() {
  awk '/^## 6\. Approval/{on=1} on' "$REPO_ROOT/skills/plan/steps.md" | tr '\n' ' ' | tr -s ' '
}
step6_part() {
  local rest="${step6#*"$1"}"
  [ "$rest" != "$step6" ] || return 0
  printf '%s' "${rest%%"$2"*}"
}

@test "step 6 asks approval with a fixed header, source and three labels" {
  steps="$REPO_ROOT/skills/plan/steps.md"
  step6=$(plan_step6)
  for want in '`{ "source": "quorum-plan-approval" }`' 'the header `Approve plan`' \
    'the question `Approve the plan for <slug>?`' 'No option is marked `(Recommended)`, and the labels never change'; do
    [[ "$step6" == *"$want"* ]] || { echo "step 6 doesn't say: $want"; return 1; }
  done
  # The three option lines, in order and next to each other, so none of them carries a (Recommended) mark.
  [[ "$step6" == *"- \`Approve\`: Then confirms any check file it unlocks - \`Revise\`: Sends your Plan tab notes to the planner, or asks what to change - \`Change the spec\`: Sets the plan aside and halts the task for /quorum:spec-and-eval --redesign "* ]] || {
    echo "step 6 doesn't list the three options in order"; return 1; }
  if grep -nE '^- `(Approve|Revise|Change the spec)`:.*Recommended' "$steps"; then echo "an approval option is marked"; return 1; fi
  # The old asking clauses are gone.
  for gone in 'in the same round as the approval' 'skip with `--yes`' 'take the recommended answers and say so' \
    'ask them to approve it'; do
    [[ "$step6" != *"$gone"* ]] || { echo "step 6 still says: $gone"; return 1; }
  done
}

@test "more than three Decide questions are asked before the approval call" {
  step6=$(plan_step6)
  for want in 'At most three Decide questions follow' 'a header of at most 12 characters' 'between two and four options' \
    'its recommended answer first, marked `(Recommended)`, then the other answers its question names' \
    'A yes/no question names `Yes` and `No`'; do
    [[ "$step6" == *"$want"* ]] || { echo "step 6 doesn't say: $want"; return 1; }
  done
  early=$(step6_part '**Earlier grilling round.**' '**The approval call.**')
  for want in 'skills/grilling/SKILL.md' 'four or more open Decide lines' 'names more than four answers' \
    'replaces each answered Decide line with the decision' '`- **Decide:** none`' \
    'makes the approval call once no Decide line is open'; do
    [[ "$early" == *"$want"* ]] || { echo "the earlier grilling round doesn't say: $want"; return 1; }
  done
  [[ "$early" == *"Only when step 6 is about to make the approval call"*"names no answer besides its recommended one"* ]] || {
    echo "the earlier grilling round doesn't run only before an approval call"; return 1; }
}

@test "step 6 reads plan-notes.md after the answer and asks once before dropping notes" {
  step6=$(plan_step6)
  [[ "$step6" == *"**The approval call.**"*"After the approval call returns, read"* ]] || {
    echo "the notes aren't read after the call"; return 1; }
  [ "$(grep -o 'read `.tasks/<slug>/plan-notes.md`' <<< "$step6" | wc -l | tr -d ' ')" -eq 1 ] || {
    echo "plan-notes.md isn't read exactly once"; return 1; }
  for want in 'A note is a `## Step <n>: <title>` or `## Whole plan` section' \
    'a result with `afkTimeoutMs` or `followUp` set' 'writes no state, starts no planner and leaves plan-notes.md in place' \
    '(`Notes`, `Unlock`, what to change)' 'still PLANNING' "they are in the round's \`notes.md\`" \
    'A free-text answer to `Approve plan` counts as Revise' "A free-text answer to a Decide question is that question's answer" \
    'A call-level `response` with no `Approve plan` answer counts as Revise' \
    'ask `Notes`: `Approve without your <N> notes?`' '`Revise with them`' '`Drop and approve`' \
    '## Dropped at approval, <YYYY-MM-DD>' 'ending `(answers user)`' 'makes the approval call again instead of approving' \
    'remove from it each section whose heading and text match one just appended'; do
    [[ "$step6" == *"$want"* ]] || { echo "step 6 doesn't say: $want"; return 1; }
  done
  # The Decide answers come first, said in the paragraph that handles them.
  first=$(step6_part '**Decide answers first.**' '**Taking the notes.**')
  [[ "$first" == *'handled before the `Notes` and `Unlock` questions and before any state write'* ]] || {
    echo "Decide answers first doesn't put them before Notes, Unlock and the state writes"; return 1; }
  # And Approve sends nothing to the planner after its last state write.
  approve=$(step6_part '**Approve.**' '**Revise.**')
  [[ "$approve" == *'quorum-state set status BUILDING'* ]] || { echo "Approve doesn't set BUILDING"; return 1; }
  after="${approve#*quorum-state set status BUILDING}"
  [[ "$after" != *Decide* && "$after" != *planner* ]] || { echo "Approve goes on to the planner after BUILDING"; return 1; }
  # The notes are moved aside before they are appended.
  take=$(step6_part '**Taking the notes.**' '**Approve.**')
  [[ "$take" == *'`mv .tasks/<slug>/plan-notes.md '*'cat <notes.pending>; } >>'* ]] || {
    echo "the notes aren't moved before the append"; return 1; }
}

@test "approving a plan with Checks changes asks Unlock and --yes never answers it" {
  step6=$(plan_step6)
  approve=$(step6_part '**Approve.**' '**Revise.**')
  for want in 'ask `Unlock`: a question naming every file' '`Revise` (go to Revise)' '`--yes` never answers it'; do
    [[ "$approve" == *"$want"* ]] || { echo "Approve doesn't say: $want"; return 1; }
  done
  [[ "$approve" == *'Unlock and approve'*'Only then'*'push unlocked <path>'*'quorum-state set plan_approved'*'quorum-state set status BUILDING'* ]] || {
    echo "the state writes don't follow Unlock"; return 1; }
  yes=$(step6_part '**`--yes`.**' '**Earlier grilling round.**')
  for want in 'no `[IMPORTANT]` finding left, and nothing in `## Checks changes`' 'makes no call and asks no grilling round' \
    'however many Decide lines are open' 'reviews once more (step 4)' 'only if no `[IMPORTANT]` finding is left' \
    '## Not read: approved with --yes, <YYYY-MM-DD>' 'exactly as without `--yes`' '`--yes` answers none of its questions'; do
    [[ "$yes" == *"$want"* ]] || { echo "the --yes paragraph doesn't say: $want"; return 1; }
  done
}

@test "Revise moves the notes to the round folder and sends them as findings" {
  step6=$(plan_step6)
  for want in '.tasks/<slug>/plan-review/round-<plan_rounds>/notes.pending' \
    '>> .tasks/<slug>/plan-review/round-<plan_rounds>/notes.md' 'then `rm` notes.pending'; do
    [[ "$step6" == *"$want"* ]] || { echo "step 6 doesn't say: $want"; return 1; }
  done
  revise=$(step6_part '**Revise.**' '**Change the spec.**')
  [[ "$revise" == *'## Sent with Revise, <YYYY-MM-DD>'*'Pass each one as `[IMPORTANT] user note'*'Have the reply saved over'* ]] || {
    echo "Revise doesn't take the notes, then pass them, then save the reply"; return 1; }
  for want in 'only when Revise comes straight from the approval call' 'in one message, what to change' 'as step 5 says' \
    'review once more (step 4)'; do
    [[ "$revise" == *"$want"* ]] || { echo "Revise doesn't say: $want"; return 1; }
  done
}

@test "Change the spec logs a post-mortem and halts for a redesign" {
  step6=$(plan_step6)
  change=$(step6_part '**Change the spec.**' 'The next step is')
  [[ "$change" == *'## Sent with Change the spec, <YYYY-MM-DD>'*'`quorum-state log` a `## Post-mortem`'*'quorum-state set status HALTED'* ]] || {
    echo "Change the spec doesn't take the notes, then log, then halt"; return 1; }
  for want in 'gives any Decide answers from the call' 'two redesign options' 'the spec changed as asked' \
    'the spec as it stands with the plan revised instead' '`quorum-active-task --clear`' \
    '`/quorum:spec-and-eval --redesign <slug>`' 'No planner runs and no other state is written'; do
    [[ "$change" == *"$want"* ]] || { echo "Change the spec doesn't say: $want"; return 1; }
  done
  grep -qF 'halts for a redesign' "$REPO_ROOT/skills/plan/SKILL.md"
}

@test "files derived from a report are made from the saved file, and a bare prompt keeps its Report file line" {
  for f in skills/review-loop/steps.md skills/plan/steps.md skills/review/SKILL.md skills/map/SKILL.md; do
    grep -E 'candidates\.md' "$REPO_ROOT/$f" | grep -q '`awk 1 ' || { echo "$f doesn't make candidates.md with a command"; return 1; }
  done
  grep -F 'pr-body.md' "$REPO_ROOT/skills/pr-draft/steps.md" | grep -qF "sed '1,/^---\$/d' .tasks/<slug>/pr.md > .tasks/<slug>/pr-body.md"
  # An empty pr-body.md (a reply with no `---` line) fails the check, and the step says what to do then.
  save=$(grep -n -m1 -F '**Save and show.**' "$REPO_ROOT/skills/pr-draft/steps.md" | cut -d: -f1)
  save=$(awk -v n="$save" 'NR > n && /^5\. / { exit } NR >= n' "$REPO_ROOT/skills/pr-draft/steps.md" | tr '\n' ' ' | tr -s ' ')
  for want in '`test -s .tasks/<slug>/pr.md`' '`test -s .tasks/<slug>/pr-body.md`' \
    'An empty `pr-body.md` means the saved reply has no line that is `---` alone' "don't go on with an empty description"; do
    [[ "$save" == *"$want"* ]] || { echo "the PR draft's save step doesn't say: $want"; return 1; }
  done
  grep -F 'disputed.md' "$REPO_ROOT/skills/review-loop/steps.md" | grep -qF '**Disputed** section of `.tasks/<slug>/review/builder.md`'
  for f in skills/review-loop/steps.md skills/blind-test/steps.md; do
    grep -qF 'only this, and its `Report file:` line' "$REPO_ROOT/$f" || { echo "$f: a bare prompt loses its Report file line"; return 1; }
  done
  grep -qF "Agents' reports go to the files the steps name: the hook saves them" "$REPO_ROOT/skills/run/SKILL.md"
}

# One section of a file: from the line that starts with $2 to the line before the next "## " heading.
section() {
  awk -v h="$2" 'index($0, h) == 1 { f = 1; print; next } f && /^## / { exit } f' "$REPO_ROOT/$1"
}

# The same, as one line with single spaces, so a pinned sentence may wrap anywhere.
section_line() { section "$1" "$2" | tr '\n' ' ' | tr -s ' '; }

# One subsection of a file: from the line that is exactly $2 to the line before the next "## " or "### " heading.
subsection() {
  awk -v h="$2" '$0 == h { f = 1; print; next } f && (/^## / || /^### /) { exit } f' "$REPO_ROOT/$1"
}

@test "a built MEDIUM or HIGH task goes to simplify-diff, the early blind test, then review-loop" {
  row=$(grep -F '| `BUILDING`, `base_sha` set, every step built |' "$REPO_ROOT/skills/run/SKILL.md")
  [ "$(printf '%s\n' "$row" | wc -l | tr -d ' ')" -eq 1 ]
  stage=$(printf '%s' "$row" | awk -F '|' '{ print $3 }')
  until=$(printf '%s' "$row" | awk -F '|' '{ print $5 }')
  # The left-over marker goes first, then the three stages in this order.
  [[ "$stage" == *'rm -f .tasks/<slug>/.blind-mode-active'*'stop any server'*'`simplify-diff`'*'MEDIUM or HIGH'*'`blind-test`'*'early blind test'*'`review-loop`'* ]]
  [[ "$stage" == *'A LOW or fast-path task goes from `simplify-diff` to `review-loop`'* ]]
  [[ "$until" == *'`build` (after `simplify-diff`, before the early blind test)'* ]]
  # The other rows keep their stage and their --until name.
  grep -qF '| `IN_REVIEW` | `review-loop` | none | `review` |' "$REPO_ROOT/skills/run/SKILL.md"
  grep -qF '| `CONVERGED` | `blind-test` | none | `blind` |' "$REPO_ROOT/skills/run/SKILL.md"
  # The stage commands' own next-step lines say the same.
  for f in skills/build/steps.md skills/simplify-diff/steps.md skills/pipeline-laws/SKILL.md; do
    grep -qF '`/quorum:review-loop`; for a MEDIUM or HIGH task the early blind test (`/quorum:blind-test`) comes first' "$REPO_ROOT/$f" \
      || { echo "$f doesn't put the early blind test before the review loop"; return 1; }
  done
  grep -F '| `BUILDING` |' "$REPO_ROOT/skills/pipeline-laws/SKILL.md" | grep -qF 'early blind test'
  for s in blind-test review-loop; do
    grep '^description:' "$REPO_ROOT/skills/$s/SKILL.md" | grep -qi 'early' || { echo "$s/SKILL.md's description doesn't name the early run"; return 1; }
  done
}

@test "every stage that starts from BUILDING removes a blind marker a cut-off blind test left" {
  # A cut-off early run leaves the marker with the status still BUILDING, which four stages accept by hand. The
  # run table's row (pinned above) covers /quorum:run only, so each of them says the same words, before it reads
  # the code or starts an agent.
  marker='**A left-over blind marker.** If `.tasks/<slug>/.blind-mode-active` is there, a blind test of this task was cut off: `rm -f .tasks/<slug>/.blind-mode-active`, stop any server it left running, and say so in one line. While it is there the source guard keeps this session and its agents from reading the code. If you know a blind test of this task is running in another session right now, leave the marker and stop instead: two stages can'"'"'t work on one task at once.'
  [[ "$(section_line skills/build/steps.md '## 1. Check the status')" == *"$marker"* ]] || { echo "build's status check doesn't remove a left-over marker"; return 1; }
  [[ "$(section_line skills/review-loop/steps.md '## 0. Preconditions')" == *"$marker"* ]] || { echo "review-loop's preconditions don't remove a left-over marker"; return 1; }
  # simplify-diff has no sections: the words sit in step 1, before the step that reads the change.
  simplify=$(awk '/^1\. / { f = 1 } /^2\. / { f = 0 } f' "$REPO_ROOT/skills/simplify-diff/steps.md" | tr '\n' ' ' | tr -s ' ')
  [[ "$simplify" == *"$marker"* ]] || { echo "simplify-diff's step 1 doesn't remove a left-over marker"; return 1; }
  # The early run removes it before it turns blind mode on again (section 2), in its first sub-step.
  early=$(section skills/blind-test/steps.md '## Early run (from `BUILDING`)' | awk '/^1\. / { f = 1 } /^2\. / { f = 0 } f' | tr '\n' ' ' | tr -s ' ')
  [[ "$early" == *"$marker"* ]] || { echo "the early run's first sub-step doesn't remove a left-over marker"; return 1; }
  # A status no stage starts from by hand is still the run table's to recover.
  grep -F '| `BLIND-TEST` |' "$REPO_ROOT/skills/run/SKILL.md" | grep -qF 'rm -f .tasks/<slug>/.blind-mode-active .tasks/.blind-mode-active'
}

@test "no sentence sends a stage that starts from BUILDING past the left-over marker check" {
  # The paragraph only helps on a path that reads it. Each jump that lands after it is pinned here.
  build="$REPO_ROOT/skills/build/steps.md"
  # build: a sliced build picked up partway skips sections 1 and 2, and a cut-off early blind test leaves exactly
  # that state (every step built), so the paragraph that skips names the check, before the skip.
  pick=$(awk '/^\*\*Picking up a sliced build\.\*\*/ { f = 1 } f && /^$/ { exit } f' "$build" | tr '\n' ' ' | tr -s ' ')
  [[ "$pick" == *"do step 1's **A left-over blind marker.** check, then skip to step 3"* ]] \
    || { echo "a sliced build picked up partway skips to the builder without the left-over marker check"; return 1; }
  # It is the only jump above the paragraph in build, and the other two stages have none above theirs.
  for f in skills/build/steps.md skills/simplify-diff/steps.md skills/review-loop/steps.md; do
    at=$(grep -n -m1 -F '**A left-over blind marker.**' "$REPO_ROOT/$f" | cut -d: -f1)
    jumps=$(head -n "$at" "$REPO_ROOT/$f" | grep -ciE 'skip to|go to (step|section)|start(s)? at|go on to' || true)
    want=0; [ "$f" = skills/build/steps.md ] && want=1
    [ "$jumps" -eq "$want" ] || { echo "$f: $jumps jumps above the left-over marker check, expected $want"; return 1; }
    # No agent is started above it either.
    if head -n "$at" "$REPO_ROOT/$f" | grep -nE '[Ss]tart (the )?`quorum:'; then
      echo "$f starts an agent above the left-over marker check"; return 1
    fi
  done
  # blind-test: a BUILDING task is sent to the early run and nothing else of section 0, and the early run has the
  # check (in its first sub-step, pinned above) before it skips or runs any other section.
  pre=$(section_line skills/blind-test/steps.md '## 0. Preconditions')
  [[ "$pre" == *'follow "Early run (from `BUILDING`)" below, and nothing else in this section'* ]]
  early=$(section skills/blind-test/steps.md '## Early run (from `BUILDING`)')
  at=$(printf '%s\n' "$early" | grep -n -m1 -F '**A left-over blind marker.**' | cut -d: -f1)
  first=$(printf '%s\n' "$early" | grep -n -m1 -E 'section [0-9]' | cut -d: -f1)
  [ -n "$at" ] && [ -n "$first" ] && [ "$at" -lt "$first" ]
}

@test "the blind-test steps have the early run" {
  steps=skills/blind-test/steps.md
  early=$(section_line "$steps" '## Early run (from `BUILDING`)')
  [ -n "$early" ]
  for want in 'quorum-state set early_blind_sha' 'quorum-state set early_blind clean' 'quorum-state set early_blind blocked' \
    'blind/early-<n>.md' 'blind/early-triage-<n>.md' 'blind/server-early-<n>.log' 'blind/early-[0-9]*.md' \
    "Don't set \`BLIND-TEST\` and don't touch \`blind_runs\`" 'to `pending_findings`' 'has a `Result:` line' \
    'every `CAUSED` item of the triage' 'only when nothing was pushed and the blind user returned a report' \
    '## Early blind test <n>' 'quorum-state set status IN_REVIEW' '/quorum:review-loop'; do
    [[ "$early" == *"$want"* ]] || { echo "the early run doesn't say: $want"; return 1; }
  done
  # It runs the blind user and the triage only: no security pass, no live accessibility pass, no counted run.
  [[ "$early" == *'Skip the security pass (section 1) and the live accessibility pass'* ]]
  if printf '%s\n' "$early" | grep -E 'incr blind_runs|set status (BLIND-TEST|HALTED|AWAITING-HUMAN)'; then
    echo "the early run counts a run, or sets a status other than IN_REVIEW"; return 1
  fi
  # The readers of blind/ are told what an early file is.
  grep -qF 'Files named `blind/early-*` are from the early blind test' "$REPO_ROOT/skills/pr-draft/steps.md"
  grep -qF 'If `state.md` logs `## Blind test skipped`' "$REPO_ROOT/skills/pr-draft/steps.md"
  grep -qF 'suggest no lesson for those' "$REPO_ROOT/$steps"
  grep -F '.tasks/<slug>/blind/' "$REPO_ROOT/skills/codify-lesson/SKILL.md" | grep -qF 'not one in an `early-*` file'
}

@test "the blind-test steps block on CAUSED and never on CAUSED-LOW" {
  steps=skills/blind-test/steps.md
  # The early run pushes CAUSED items only, and its log block counts CAUSED-LOW apart.
  early=$(section_line "$steps" '## Early run (from `BUILDING`)')
  for want in 'and no `CAUSED-LOW` item' 'with `CAUSED-LOW` counted separately'; do
    [[ "$early" == *"$want"* ]] || { echo "the early run doesn't say: $want"; return 1; }
  done
  # The later run's routing blocks on CAUSED items, never on CAUSED-LOW, and its log block counts them apart.
  route=$(section_line "$steps" '## 4. Route')
  for want in 'every `CAUSED` item (not `CAUSED-LOW`) from the triage' \
    '`CAUSED-LOW` items never block and never count toward the halt' 'with `CAUSED-LOW` counted separately'; do
    [[ "$route" == *"$want"* ]] || { echo "section 4 doesn't say: $want"; return 1; }
  done
  # The summary offers CAUSED-LOW items as follow-ups, after a later run and after a skipped one.
  summary=$(section_line "$steps" '## 5. Stage 8 summary')
  for want in 'the CAUSED-LOW, RELATED and DATA-GAP items and their follow-up drafts from every triage file' \
    'takes the CAUSED-LOW, RELATED and DATA-GAP items'; do
    [[ "$summary" == *"$want"* ]] || { echo "the summary doesn't say: $want"; return 1; }
  done
}

@test "the blind-test Route names CAUSED-LOW as excluded in its first sentence" {
  # Section 4's lines after its heading (so the heading's "4." isn't read), cut at the first full stop.
  body=$(section skills/blind-test/steps.md '## 4. Route' | sed 1d | tr '\n' ' ' | tr -s ' ')
  first=${body%%. *}
  [ "$first" != "$body" ] || { echo "section 4 has no full stop"; return 1; }
  for want in 'every `CAUSED` item' 'CAUSED-LOW'; do
    [[ "$first" == *"$want"* ]] || { echo "section 4's first sentence doesn't say: $want"; return 1; }
  done
}

@test "the blind-test summary gathers follow-ups from every triage file grouped by file newest first" {
  summary=$(section skills/blind-test/steps.md '## 5. Stage 8 summary')
  # Item 6 ends where the skipped-run paragraph starts; that paragraph ends at the status line.
  item6=$(printf '%s\n' "$summary" | awk '/^6\. To consider separately/ { f = 1 } /^After a skipped run/ { exit } f' \
    | tr '\n' ' ' | tr -s ' ')
  skipped=$(printf '%s\n' "$summary" | awk '/^After a skipped run/ { f = 1 } /^Then `quorum-state set status/ { exit } f' \
    | tr '\n' ' ' | tr -s ' ')
  [ -n "$item6" ] && [ -n "$skipped" ] || { echo "item 6 or the skipped-run paragraph is missing"; return 1; }
  latest='the `triage-<n>.md` files from the highest `<n>` down'
  early='then the `early-triage-<n>.md` files from the highest `<n>` down'
  for name in item6 skipped; do
    text=${!name}
    for want in 'early-triage-' 'triage-<n>.md' 'every triage file' 'not only the newest' 'grouped by file' \
      'each group headed by its file name' 'numbers compared as numbers' 'listed under each file it appears in'; do
      [[ "$text" == *"$want"* ]] || { echo "$name doesn't say: $want"; return 1; }
    done
    # The later runs' triages come first, then the early ones.
    [[ "$text" == *"$latest"*"$early"* ]] || { echo "$name doesn't put the triage files before the early ones"; return 1; }
  done
  # The skipped-run paragraph repeats item 6's grouping word for word, and names no single triage.
  group=${item6#*grouped by file}
  group="grouped by file${group%%it appears in*}it appears in"
  [[ "$skipped" == *"$group"* ]] || { echo "the skipped-run paragraph doesn't repeat: $group"; return 1; }
  [[ "$skipped" != *'the triage is'* ]] || { echo "the skipped-run paragraph still names one triage"; return 1; }
  [[ "$skipped" == *'an early triage exists only when its report had `FRICTION:` lines'* ]] \
    || { echo "the skipped-run paragraph lost the FRICTION note"; return 1; }
}

# One bullet of a file, as one line with single spaces: from the line that starts with $2 to the line before the
# next line that starts with "- **" or "## ", so a check on one verdict never reads its neighbour's text.
bullet() {
  awk -v b="$2" 'index($0, b) == 1 { f = 1; print; next } f && (/^- \*\*/ || /^## /) { exit } f' "$REPO_ROOT/$1" \
    | tr '\n' ' ' | tr -s ' '
}

@test "the how-it-works guide gives the blocking rules a heading with the early run the halt count and the not-reached rule" {
  f=guides/how-it-works.md
  h='### What a blind test blocks on'
  [ "$(grep -c -x "$h" "$REPO_ROOT/$f")" -eq 1 ] || { echo "$f doesn't have the heading exactly once"; return 1; }
  at=$(grep -n -x "$h" "$REPO_ROOT/$f" | cut -d: -f1)
  top=$(grep -n -x '## A task, stage by stage' "$REPO_ROOT/$f" | cut -d: -f1)
  end=$(grep -n -x '## Risk tiers' "$REPO_ROOT/$f" | cut -d: -f1)
  [ -n "$top" ] && [ -n "$end" ] && [ "$at" -gt "$top" ] && [ "$at" -lt "$end" ] \
    || { echo "the heading isn't under ## A task, stage by stage"; return 1; }
  sub=$(subsection "$f" "$h" | tr '\n' ' ' | tr -s ' ')
  for want in 'The early blind test' 'never halts a task' "isn't counted" '`blind_runs`' \
    'counts the blind runs after review' 'the first is 1' 'The task halts when a run with `blind_runs` 2 or more still finds a blocking problem' \
    "didn't reach its goal" 'nothing is CAUSED-LOW'; do
    [[ "$sub" == *"$want"* ]] || { echo "the blocking rules don't say: $want"; return 1; }
  done
  for not in 'One round of the review loop' 'review-loop-light.svg'; do
    [[ "$sub" != *"$not"* ]] || { echo "the blocking rules run into the review loop: $not"; return 1; }
  done
  ! grep -qx 'What a blind test blocks on:' "$REPO_ROOT/$f"
}

@test "the friction triager splits CAUSED from CAUSED-LOW" {
  f=agents/friction-triager.md
  # CAUSED-LOW comes right after CAUSED and before RELATED in the verdicts.
  verdicts=$(section "$f" '## Verdicts')
  caused_at=$(printf '%s\n' "$verdicts" | grep -n -m1 -F -- '- **CAUSED:**' | cut -d: -f1)
  low_at=$(printf '%s\n' "$verdicts" | grep -n -m1 -F -- '- **CAUSED-LOW:**' | cut -d: -f1)
  related_at=$(printf '%s\n' "$verdicts" | grep -n -m1 -F -- '- **RELATED:**' | cut -d: -f1)
  [ -n "$caused_at" ]
  [ -n "$low_at" ]
  [ -n "$related_at" ]
  [ "$caused_at" -lt "$low_at" ]
  [ "$low_at" -lt "$related_at" ]
  # CAUSED needs a named fact or step; CAUSED-LOW is reading comfort on a reached goal, and doesn't block.
  caused=$(bullet "$f" '- **CAUSED:**')
  for want in 'wrong, missing or misleading fact' 'a step that fails' "can't find"; do
    [[ "$caused" == *"$want"* ]] || { echo "CAUSED doesn't say: $want"; return 1; }
  done
  low=$(bullet "$f" '- **CAUSED-LOW:**')
  for want in 'reading comfort' '`Result:` is `REACHED`' "doesn't block"; do
    [[ "$low" == *"$want"* ]] || { echo "CAUSED-LOW doesn't say: $want"; return 1; }
  done
  # The tie-break and the CAUSED-or-RELATED rule, both in the one ordered bullet.
  tie=$(bullet "$f" '- **Deciding CAUSED, in this order.**')
  for want in "can't tie to a named wrong, missing or misleading fact" 'isn'"'"'t `REACHED`, nothing is CAUSED-LOW'; do
    [[ "$tie" == *"$want"* ]] || { echo "the tie-break doesn't say: $want"; return 1; }
  done
  rule=$(bullet "$f" '- **Deciding CAUSED, in this order.**')
  [[ "$rule" == *'say so and pick CAUSED'* ]] || { echo "the CAUSED-or-RELATED rule no longer picks CAUSED"; return 1; }
  [[ "$(section_line "$f" '## Rules')" == *'pick CAUSED'* ]]
  # The output lists CAUSED-LOW between CAUSED and RELATED, with follow-up drafts.
  out=$(section "$f" '## Output')
  o_caused=$(printf '%s\n' "$out" | grep -n -m1 -x 'CAUSED:' | cut -d: -f1)
  o_low=$(printf '%s\n' "$out" | grep -n -m1 -x 'CAUSED-LOW:' | cut -d: -f1)
  o_related=$(printf '%s\n' "$out" | grep -n -m1 -x 'RELATED:' | cut -d: -f1)
  [ -n "$o_caused" ]
  [ -n "$o_low" ]
  [ -n "$o_related" ]
  [ "$o_caused" -lt "$o_low" ]
  [ "$o_low" -lt "$o_related" ]
  [[ "$(section_line "$f" '## Output')" == *'follow-up draft for each CAUSED-LOW item'* ]]
  # The description names both.
  desc=$(sed -n 3p "$REPO_ROOT/$f")
  [[ "$desc" == *'CAUSED-LOW'* ]]
  [[ "$desc" == *'failing or unfindable step'* ]]
}

@test "the friction triager decides whether the change made it then CAUSED against CAUSED-LOW and gives CAUSED-LOW kinds as examples" {
  f=agents/friction-triager.md
  # One bullet gives the order: whether the change made it first, then CAUSED against CAUSED-LOW.
  rules=$(section_line "$f" '## Rules')
  [[ "$rules" == *'- **Deciding CAUSED, in this order.**'* ]] || { echo "Rules has no ordered bullet"; return 1; }
  order=$(bullet "$f" '- **Deciding CAUSED, in this order.**')
  for want in 'First, whether the change made it' 'pick CAUSED' 'Then CAUSED against CAUSED-LOW'; do
    [[ "$order" == *"$want"* ]] || { echo "the ordered bullet doesn't say: $want"; return 1; }
  done
  first=${order%%'First, whether the change made it'*}
  then=${order%%'Then CAUSED against CAUSED-LOW'*}
  [ "${#first}" -lt "${#then}" ] || { echo "Then comes before First"; return 1; }
  # The two old bullets are gone.
  ! grep -q "^- If you can't tell CAUSED from RELATED" "$REPO_ROOT/$f" || { echo "the old CAUSED-or-RELATED bullet is still there"; return 1; }
  ! grep -qF -- '- **CAUSED or CAUSED-LOW.**' "$REPO_ROOT/$f" || { echo "the old CAUSED or CAUSED-LOW bullet is still there"; return 1; }
  # The CAUSED-LOW kinds read as examples, not a closed list.
  low=$(bullet "$f" '- **CAUSED-LOW:**')
  [[ "$low" == *'for example'* || "$low" == *'such as'* ]] || { echo "CAUSED-LOW gives its kinds as a closed list"; return 1; }
}

@test "the early run starts when the build is done, sliced or not" {
  pre=$(section_line skills/blind-test/steps.md '## 0. Preconditions')
  [[ "$pre" == *'`quorum-plan sliced` fails (one builder built the whole plan), or `quorum-plan next` prints nothing (every step of a sliced plan is built)'* ]]
  for want in '`BUILDING`' '`base_sha` set' 'a MEDIUM or HIGH risk' '`quorum-state get fast` not `true`' '`CONVERGED`' \
    'say which command comes next and stop'; do
    [[ "$pre" == *"$want"* ]] || { echo "section 0 doesn't say: $want"; return 1; }
  done
}

@test "the later run skips the blind user only after a clean early run with nothing but test paths changed, and doesn't count it" {
  steps="$REPO_ROOT/skills/blind-test/steps.md"
  pre=$(section_line skills/blind-test/steps.md '## 0. Preconditions')
  skip=${pre#*'**Skipping the blind user.**'}
  [ "$skip" != "$pre" ]
  for want in '`quorum-state get early_blind` is `clean`' '`git diff --name-only <early_blind_sha>..HEAD` succeeds' \
    'every path it prints is a test path' 'the task is not a UI change' 'Markdown is never a test path' \
    '`test`, `tests`, `__tests__`, `e2e`, `cypress` or `spec`' '`.test.` or `.spec.` or ends in `.bats`' \
    '**A skipped run is not counted.**' 'Leave the status `CONVERGED` and `blind_runs` as they are' \
    '## Blind test skipped' "section 4's halt doesn't apply"; do
    [[ "$skip" == *"$want"* ]] || { echo "the skip rule doesn't say: $want"; return 1; }
  done
  # The skip is decided before the run is counted or the status set.
  at=$(grep -n -m1 -F '**Skipping the blind user.**' "$steps" | cut -d: -f1)
  set_at=$(grep -n -m1 -F 'quorum-state set status BLIND-TEST' "$steps" | cut -d: -f1)
  incr_at=$(grep -n -m1 -F 'quorum-state incr blind_runs' "$steps" | cut -d: -f1)
  [ "$at" -lt "$set_at" ]
  [ "$at" -lt "$incr_at" ]
  # The summary after a skip takes the early run's report, and its follow-ups from every triage file.
  [[ "$(section_line skills/blind-test/steps.md '## 5. Stage 8 summary')" == *'After a skipped run the blind report is `blind/early-<n>.md`, `<n>` the newest early run'* ]]
}

@test "pending findings record no round while round is 0" {
  one=$(section skills/review-loop/steps.md '## 1. Pending findings first')
  # One record in the section, and its step carries the condition.
  [ "$(printf '%s\n' "$one" | grep -c 'quorum-branch record')" -eq 1 ]
  step=$(printf '%s\n' "$one" | awk '/^2\. / { f = 1 } /^3\. / { f = 0 } f' | tr '\n' ' ' | tr -s ' ')
  [[ "$step" == *'`quorum-branch record`'*'but only when `quorum-state get round` is above 0'* ]]
  [[ "$step" == *'At round 0'*'record nothing, so round 1 reviews `base_sha..HEAD`'* ]]
  [[ "$one" == *'the early run or the later one'* ]]
}
