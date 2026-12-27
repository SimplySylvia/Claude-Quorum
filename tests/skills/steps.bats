#!/usr/bin/env bats
load ../helpers

# Each stage /quorum:run chains keeps its instructions in steps.md. Placeholders are only filled in inside a
# SKILL.md, so a value a step uses must be given by the stage's SKILL.md and by run's.
STAGES="spec-and-eval plan build simplify-diff review-loop blind-test pr-draft"
VALUES="plugin root|session|arguments|max_rounds|nit_cap|security_on_medium|reviewer_model|standard_model"
VALUES="$VALUES|worker_model|helper_model|model_overrides|worktrees|mechanical_model|open_plan_page|final_checks|clear_gate|stop_at_limit"

@test "every stage has a steps.md, and its SKILL.md points to it" {
  for s in $STAGES; do
    [ -f "$REPO_ROOT/skills/$s/steps.md" ] || { echo "no steps.md for $s"; return 1; }
    grep -q "skills/$s/steps.md" "$REPO_ROOT/skills/$s/SKILL.md" || { echo "$s/SKILL.md doesn't point to steps.md"; return 1; }
  done
}

# A stage's instructions: steps.md, and the files under cases/ that it names for what most runs never reach.
stage_text() { cat "$REPO_ROOT/skills/$1/steps.md"; local f; for f in "$REPO_ROOT/skills/$1"/cases/*.md; do [ ! -f "$f" ] || cat "$f"; done; }

@test "a case file is named where its case comes up, and every one named exists" {
  for f in "$REPO_ROOT"/skills/*/cases/*.md; do
    s=${f%/cases/*}; main="$s/steps.md"; [ -f "$main" ] || main="$s/SKILL.md"
    # With its folder's whole path, since a relative link alone doesn't say where the plugin is.
    grep -qF "skills/${s##*/}/cases/" "$main" || { echo "$main gives no path to its cases"; return 1; }
    grep -qF "${f##*/}" "$main" || { echo "$main doesn't name ${f##*/}"; return 1; }
  done
  while IFS=: read -r f name; do
    case "$name" in
      skills/*) [ -f "$REPO_ROOT/$name" ] ;;
      *) [ -f "${f%/*}/$name" ] ;;
    esac || { echo "$f names $name, which isn't there"; return 1; }
  done < <(cd "$REPO_ROOT" && grep -rhoE --with-filename '(skills/[a-z-]+/)?cases/[a-z-]+\.md' skills | sed "s|^|$REPO_ROOT/|")
}

@test "no steps.md or case file relies on a placeholder only a SKILL.md fills in" {
  if grep -nE '\$ARGUMENTS|\$\{CLAUDE_|\$\{user_config\.' "$REPO_ROOT"/skills/*/cases/*.md; then echo "a case file uses a placeholder"; return 1; fi
  for s in $STAGES; do
    if stage_text "$s" | grep -nE '\$ARGUMENTS|\$\{CLAUDE_PLUGIN_ROOT\}|\$\{CLAUDE_SESSION_ID\}|\$\{user_config\.'; then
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
    done <<< "$(stage_text "$s" | grep -oE "<($VALUES)>" | sort -u)"
  done
}

@test "the shared research steps use only values their callers give" {
  steps="$REPO_ROOT/skills/research/steps.md"
  if grep -nE '\$ARGUMENTS|\$\{CLAUDE_PLUGIN_ROOT\}|\$\{CLAUDE_SESSION_ID\}|\$\{user_config\.' "$steps"; then
    echo "research/steps.md uses a placeholder"; return 1
  fi
  for caller in research spec-and-eval run map; do
    for v in "plugin root" standard_model; do
      grep -qF -- "- \`<$v>\`:" "$REPO_ROOT/skills/$caller/SKILL.md" || { echo "$caller/SKILL.md doesn't give $v"; return 1; }
    done
  done
  grep -q 'skills/research/steps.md' "$REPO_ROOT/skills/spec-and-eval/cases/other-research.md"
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
  for f in skills/spec-and-eval/steps.md skills/plan/cases/approval-call.md skills/map/SKILL.md skills/research/SKILL.md; do
    grep -q 'skills/grilling/SKILL.md' "$REPO_ROOT/$f" || { echo "$f doesn't point to the grilling skill"; return 1; }
  done
}

@test "every skill file that names AskUserQuestion points to skills/pipeline-laws/asking.md" {
  rule="$REPO_ROOT/skills/pipeline-laws/asking.md"; bad=""
  while IFS= read -r f; do
    [ "$f" = "$rule" ] && continue
    if [ ! -f "$rule" ] || ! grep -qF 'skills/pipeline-laws/asking.md' "$f"; then bad="$bad ${f#"$REPO_ROOT"/}"; fi
  done < <(grep -rlF AskUserQuestion "$REPO_ROOT/skills")
  [ -f "$rule" ] || echo "skills/pipeline-laws/asking.md is missing"
  [ -z "$bad" ] || { echo "names AskUserQuestion without a pointer to an existing asking.md:$bad"; return 1; }
  [ -f "$rule" ]
}

@test "every quorum-map command the map skill and the stage steps name exists" {
  make_repo
  "$BIN/quorum-map" --map m init >/dev/null
  cmds=$(cat "$REPO_ROOT/skills/map/SKILL.md" "$REPO_ROOT/skills/spec-and-eval/steps.md" "$REPO_ROOT/skills/spec-and-eval/cases/from-map.md" "$REPO_ROOT/skills/run/SKILL.md" \
    | grep -oE 'quorum-map (--map <[a-z]+> )?[a-z-]+' | awk '{ print $NF }' | sort -u)
  [ -n "$cmds" ]
  for c in $cmds; do
    run "$BIN/quorum-map" --map m "$c"
    [[ "$output" != *"unknown command"* ]] || { echo "quorum-map has no $c"; cleanup_repo; return 1; }
  done
  cleanup_repo
}

# The nine files whose steps, with skills/pipeline-laws/shared-rules.md, have an agent write its report to a file, which hooks/save-report.sh fills from the
# agent's reply when the agent doesn't.
REPORT_FILES="skills/spec-and-eval/steps.md skills/plan/steps.md skills/build/steps.md skills/review-loop/steps.md
skills/blind-test/steps.md skills/pr-draft/steps.md skills/research/steps.md skills/review/SKILL.md skills/map/SKILL.md"

# The line a prompt carries just before its `Report file:` line.
REPORT_NOTE="Write your full report with the Write tool to the file named on the next line, then reply with one line: your report's status line, then \` · \` and that path."

# The **Reports.** paragraph of a file, as one line.
reports_rule() {
  awk '/^\*\*Reports\.\*\*/ { f = 1 } f && /^[[:space:]]*$/ { exit } f' "$REPO_ROOT/$1" | tr '\n' ' ' | tr -s ' ' | sed 's/ $//'
}

# A file without its **Reports.** paragraph: what its steps say.
reports_sites() {
  awk '/^\*\*Reports\.\*\*/ { f = 1 } f && /^[[:space:]]*$/ { f = 0 } !f' "$REPO_ROOT/$1"
}

# The prompt in file $1 holding anchor $2: from that line to the next blank one, `>` and indentation dropped,
# joined with single spaces, cut from the anchor to the first $3 after it ($3 empty: to the end; not found: empty).
prompt_at() {
  awk -v a="$2" 'index($0, a) { f = 1 } f && /^[[:space:]>]*$/ { exit } f' "$REPO_ROOT/$1" \
    | sed 's/^[[:space:]>]*//' | tr '\n' ' ' | tr -s ' ' | awk -v a="$2" -v e="$3" \
      '{ s = substr($0, index($0, a)); if (e != "") { i = index(s, e); s = i ? substr(s, 1, i - 1) : "" } print s }'
}

@test "every step that starts an agent applying the test rule names its file" {
  # One row per prompt that starts a planner, builder, code reviewer, voter or spec reviewer: the file, an anchor
  # that occurs once in it, where the prompt ends if not at a blank line, and the form of the rule's path there.
  while IFS='|' read -r f anchor end form; do
    [ -n "$f" ] || continue
    [ "$(grep -cF -- "$anchor" "$REPO_ROOT/$f")" -eq 1 ] || {
      echo "$f: the anchor isn't there exactly once: $anchor"; return 1; }
    p=$(prompt_at "$f" "$anchor" "$end")
    [ -n "$p" ] || { echo "$f: no prompt at: $anchor"; return 1; }
    [[ "$p" == *"$form"* ]] || { echo "$f: the prompt at '$anchor' doesn't name $form"; return 1; }
  done <<'PROMPTS'
skills/spec-and-eval/steps.md|Review `.tasks/<slug>/rd.md` and `.tasks/<slug>/eval.md` before any||<plugin root>/skills/pipeline-laws/tests.md
skills/plan/steps.md|Write the implementation plan in the template below||<plugin root>/skills/pipeline-laws/tests.md
skills/plan/steps.md|If it reports an `ERROR`,|Report file:|<plugin root>/skills/pipeline-laws/tests.md
skills/plan/steps.md|Whenever you start the planner to revise the plan|(`plan_rounds` from|<plugin root>/skills/pipeline-laws/tests.md
skills/plan/steps.md|Review the implementation plan `.tasks/<slug>/plan.md` before||<plugin root>/skills/pipeline-laws/tests.md
skills/plan/steps.md|Candidate findings on the plan:||<plugin root>/skills/pipeline-laws/tests.md
skills/build/steps.md|Build task `<slug>` from its approved plan.||<plugin root>/skills/pipeline-laws/tests.md
skills/build/steps.md|Build task `<slug>` from its spec; it's on the fast path||<plugin root>/skills/pipeline-laws/tests.md
skills/build/steps.md|Build step K of task `<slug>`'s approved plan||<plugin root>/skills/pipeline-laws/tests.md
skills/review-loop/steps.md|Review the diff range `<RANGE>`||<plugin root>/skills/pipeline-laws/tests.md
skills/review-loop/steps.md|Candidate findings: `.tasks/<slug>/review/round-<N>/in-scope.md`||<plugin root>/skills/pipeline-laws/tests.md
skills/review-loop/steps.md|Fix the `[IMPORTANT]` findings in `<findings file>`||<plugin root>/skills/pipeline-laws/tests.md
skills/review-loop/cases/disputes.md|The builder disputes these kept findings||<plugin root>/skills/pipeline-laws/tests.md
skills/review-loop/cases/disputes.md|say exactly what stops you|when it hands back|<plugin root>/skills/pipeline-laws/tests.md
skills/review/SKILL.md|Standalone review. Persona: <persona>.||${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/tests.md
skills/review/SKILL.md|Standalone review. Candidate findings:||${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/tests.md
skills/review/SKILL.md|Standalone review, `<id>`. Fix the||${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/tests.md
PROMPTS
}

@test "every step that starts an agent names the writing rule's file" {
  # One row per agent-start prompt (plan.md's list, req 8), plus run's re-proof sentence; the blind user's has none.
  while IFS='|' read -r f anchor end form; do
    [ -n "$f" ] || continue
    [ "$(grep -cF -- "$anchor" "$REPO_ROOT/$f")" -eq 1 ] || {
      echo "$f: the anchor isn't there exactly once: $anchor"; return 1; }
    p=$(prompt_at "$f" "$anchor" "$end")
    [ -n "$p" ] || { echo "$f: no prompt at: $anchor"; return 1; }
    [[ "$p" == *"$form"* ]] || { echo "$f: the prompt at '$anchor' doesn't name $form"; return 1; }
  done <<'PROMPTS'
skills/spec-and-eval/steps.md|Question: what's the best way to <the request> in this repo?||<plugin root>/skills/pipeline-laws/writing.md
skills/spec-and-eval/steps.md|Review `.tasks/<slug>/rd.md` and `.tasks/<slug>/eval.md` before any||<plugin root>/skills/pipeline-laws/writing.md
skills/plan/steps.md|Write the implementation plan in the template below||<plugin root>/skills/pipeline-laws/writing.md
skills/plan/steps.md|If it reports an `ERROR`,|Report file:|<plugin root>/skills/pipeline-laws/writing.md
skills/plan/steps.md|Whenever you start the planner to revise the plan|(`plan_rounds` from|<plugin root>/skills/pipeline-laws/writing.md
skills/plan/steps.md|Review the implementation plan `.tasks/<slug>/plan.md` before||<plugin root>/skills/pipeline-laws/writing.md
skills/plan/steps.md|Candidate findings on the plan:||<plugin root>/skills/pipeline-laws/writing.md
skills/build/steps.md|Build task `<slug>` from its approved plan.||<plugin root>/skills/pipeline-laws/writing.md
skills/build/steps.md|Build task `<slug>` from its spec; it's on the fast path||<plugin root>/skills/pipeline-laws/writing.md
skills/build/steps.md|Build step K of task `<slug>`'s approved plan||<plugin root>/skills/pipeline-laws/writing.md
skills/build/steps.md|every row in `.tasks/<slug>/eval.md` except||<plugin root>/skills/pipeline-laws/writing.md
skills/review-loop/steps.md|Review the diff range `<RANGE>`||<plugin root>/skills/pipeline-laws/writing.md
skills/review-loop/steps.md|Candidate findings: `.tasks/<slug>/review/round-<N>/in-scope.md`||<plugin root>/skills/pipeline-laws/writing.md
skills/review-loop/steps.md|Fix the `[IMPORTANT]` findings in `<findings file>`||<plugin root>/skills/pipeline-laws/writing.md
skills/review-loop/cases/disputes.md|The builder disputes these kept findings||<plugin root>/skills/pipeline-laws/writing.md
skills/review-loop/cases/disputes.md|say exactly what stops you|when it hands back|<plugin root>/skills/pipeline-laws/writing.md
skills/review-loop/steps.md|Final proof. Task `<slug>`. Base commit||<plugin root>/skills/pipeline-laws/writing.md
skills/blind-test/steps.md|for exploitable vulnerabilities||<plugin root>/skills/pipeline-laws/writing.md
skills/blind-test/steps.md|Check the screens in this goal||<plugin root>/skills/pipeline-laws/writing.md
skills/blind-test/steps.md|Sort every||<plugin root>/skills/pipeline-laws/writing.md
skills/blind-test/steps.md|Final proof. Task `<slug>`. Base commit||<plugin root>/skills/pipeline-laws/writing.md
skills/pr-draft/steps.md|Final proof. Task `<slug>`. Base commit||<plugin root>/skills/pipeline-laws/writing.md
skills/pr-draft/steps.md|Merged-base check. Task `<slug>`.||<plugin root>/skills/pipeline-laws/writing.md
skills/pr-draft/steps.md|Draft the PR title and description||<plugin root>/skills/pipeline-laws/writing.md
skills/research/steps.md|Lens: `<lens>`. Sub-question:||<plugin root>/skills/pipeline-laws/writing.md
skills/research/steps.md|Claims to check:||<plugin root>/skills/pipeline-laws/writing.md
skills/review/SKILL.md|Standalone review. Persona: <persona>.||${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/writing.md
skills/review/SKILL.md|Standalone review. Candidate findings:||${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/writing.md
skills/review/SKILL.md|Standalone review, `<id>`. Fix the||${CLAUDE_PLUGIN_ROOT}/skills/pipeline-laws/writing.md
skills/map/SKILL.md|Read `CLAUDE.md` first. Answer the||<plugin root>/skills/pipeline-laws/writing.md
skills/map/SKILL.md|Facts for a decision. Map `<slug>`||<plugin root>/skills/pipeline-laws/writing.md
skills/map/SKILL.md|Mode: decision. Persona: Feasibility Critic.||<plugin root>/skills/pipeline-laws/writing.md
skills/map/SKILL.md|Mode: map. Persona: <persona>.||<plugin root>/skills/pipeline-laws/writing.md
skills/map/SKILL.md|Candidate findings on the task breakdown:||<plugin root>/skills/pipeline-laws/writing.md
skills/run/cases/merge-refused.md|Start `quorum:prover` with the final-proof|Report file:|<plugin root>/skills/pipeline-laws/writing.md
PROMPTS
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
skills/plan/steps.md|Report file: `.tasks/<slug>/plan.md`
skills/plan/steps.md|Report file: `.tasks/<slug>/plan-review/round-<N>/<file>`
skills/plan/steps.md|Report file: `.tasks/<slug>/plan-review/round-<N>/votes.md`
skills/build/steps.md|Report file: `.tasks/<slug>/proof-build.md`
skills/build/steps.md|Report file: `.tasks/<slug>/build-report.md`
skills/review-loop/steps.md|Report file: `.tasks/<slug>/review/round-<N>/<file>`
skills/review-loop/steps.md|Report file: `.tasks/<slug>/review/round-<N>/votes.md`
skills/review-loop/steps.md|Report file: `.tasks/<slug>/review/builder.md`
skills/review-loop/cases/disputes.md|Report file: `.tasks/<slug>/review/round-<N>/disputes.md`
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
skills/review/SKILL.md|Report file: `.tasks/<id>/fix-report.md`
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

@test "the shared Reports rule says: remove the file, name it last, wait up to 10 seconds, then check it; the nine files point to it" {
  first=$(reports_rule skills/pipeline-laws/shared-rules.md)
  [ -n "$first" ]
  for want in 'Where a step says `Report file: <path>`' \
    'Before you start the agent, and before you ask it again, run `quorum-report-check --clear <path>`' \
    'asks it once' '`<path>.from-reply`' 'the last line of its prompt' 'no backticks or quotes' 'quorum-report-check --clear <path>' \
    'up to 10 seconds' 'quorum-report-check --wait <kind> <path>' 'try once more' \
    'started again, try 2 of 2' \
    'A second failure stops the step' 'If a reply is not one line holding'; do
    [[ "$first" == *"$want"* ]] || { echo "the rule doesn't say: $want"; return 1; }
  done
  # The agent is told the line is not its to act on: a line it puts just before, the same words in every prompt.
  [[ "$REPORT_NOTE" == *"reply with one line"* ]]
  for want in 'Just before it, on a line of its own, put these words as they are' "$REPORT_NOTE" 'a step that names a prompt'"'"'s `Report file:` line means both'; do
    [[ "$first" == *"$want"* ]] || { echo "the rule doesn't say: $want"; return 1; }
  done
  grep -qF '/skills/pipeline-laws/shared-rules.md' "$REPO_ROOT/skills/run/SKILL.md"
  for f in $REPORT_FILES; do
    [[ "$(reports_rule "$f")" == *'}/skills/pipeline-laws/shared-rules.md'* || "$(reports_rule "$f")" == *'<plugin root>/skills/pipeline-laws/shared-rules.md'* ]] \
      || { echo "$f doesn't point to the shared rules"; return 1; }
    # The rule comes before the first step that uses it.
    rule=$(grep -n -m1 '^\*\*Reports\.\*\*' "$REPO_ROOT/$f" | cut -d: -f1)
    site=$(grep -n 'Report file: `' "$REPO_ROOT/$f" | grep -v '<path>' | head -1 | cut -d: -f1)
    [ "$rule" -lt "$site" ] || { echo "$f gives the Reports rule after its first use"; return 1; }
  done
  # The builder's report also has its stop stamp removed before each start, so an old stamp can't hide a new Write.
  grep -qF 'quorum-report-check --clear <path>' "$REPO_ROOT/skills/review-loop/steps.md"
}

@test "run notes: the run, the shared Reports rule and the guard name the same notes file and Sent heading" {
  # The run writes the file and moves a note under the Sent heading, the shared rule tells each agent to read the
  # file but not that section, and the guard keeps agents from writing it: the three must name the same values.
  run_skill=$(tr '\n' ' ' < "$REPO_ROOT/skills/run/cases/notes.md" | tr -s ' ')
  rule=$(reports_rule skills/pipeline-laws/shared-rules.md)
  guard=$(cat "$REPO_ROOT/hooks/protect-checks.sh")
  for want in '.tasks/<slug>/notes.md' '## Sent with Change the spec'; do
    [[ "$run_skill" == *"$want"* ]] || { echo "skills/run/cases/notes.md doesn't name: $want"; return 1; }
    [[ "$rule" == *"$want"* ]] || { echo "the Reports rule doesn't name: $want"; return 1; }
  done
  [[ "$guard" == *'.tasks/<slug>/notes.md'* ]] || { echo "hooks/protect-checks.sh doesn't name: .tasks/<slug>/notes.md"; return 1; }
}

@test "every agent that edits or runs code names its tools, so it carries none of the user's other tools" {
  # An agent with no tools: line starts with every tool in the user's setup, MCP servers included, and carries their
  # definitions through each call. The blind user and the a11y tester keep that: they drive the app with whatever
  # browser tools the user has.
  fm() { awk 'NR == 1 { next } /^---$/ { exit } { print }' "$REPO_ROOT/agents/$1.md"; }
  [ "$(fm builder | grep '^tools:')" = 'tools: Read, Grep, Glob, Edit, Write, NotebookEdit, Bash, TaskStop, Skill' ]
  [ "$(fm prover | grep '^tools:')" = 'tools: Read, Grep, Glob, Write, Bash, TaskStop' ]
  # The prover still never edits.
  fm prover | grep -qx 'disallowedTools: Edit, NotebookEdit, Agent'
  # Every other agent but the two that need the browser has a list too.
  for f in "$REPO_ROOT"/agents/*.md; do
    a=$(basename "$f" .md)
    case "$a" in blind-user|a11y-tester) continue ;; esac
    fm "$a" | grep -q '^tools: ' || { echo "agents/$a.md has no tools: line"; return 1; }
  done
}

@test "every agent definition says to Write its full report to the Report file, then hand back one line" {
  # One section, the same words in each: the agent writes the file with its Write tool and hands back its status
  # line and the path; a hook saves its reply there only when it stops without writing it.
  section_of() { awk '/^## Report file$/ { f = 1; next } f && /^## / { exit } f' "$1" | tr '\n' ' ' | tr -s ' ' | sed 's/^ //; s/ $//'; }
  first=$(section_of "$REPO_ROOT/agents/builder.md")
  for want in 'When your prompt ends with a line `Report file: <path>`, Write your full report to that path with the Write tool' \
    'writes the whole' 'one line' ' · ' 'Write tool' 'replaces every reply form' 'With no `Report file:` line'; do
    [[ "$first" == *"$want"* ]] || { echo "agents/builder.md doesn't say: $want"; return 1; }
  done
  n=0
  for f in "$REPO_ROOT"/agents/*.md; do
    n=$((n + 1))
    [ "$(grep -c '^## Report file$' "$f")" -eq 1 ] || { echo "$f has no Report file section"; return 1; }
    # The prover and the blind user add which line is their status line.
    case "${f##*/}" in
      prover.md) extra='Your status line is your `Result:` line, not your first line; in a merged-base check it is your `Merged-base check:` line.' ;;
      blind-user.md) extra='Your status line is your `Result:` line, not your `Goal:` line.' ;;
      *) extra='' ;;
    esac
    want=$first; [ -z "$extra" ] || want="$first $extra"
    [ "$(section_of "$f")" = "$want" ] || { echo "$f words the Report file section differently"; return 1; }
    [ -z "$extra" ] || [[ "$(section_of "$f")" == *'`Result:` line'* ]] || { echo "$f doesn't name its Result: line"; return 1; }
    ! grep -q 'Never write that file' "$f" || { echo "$f still says Never write that file"; return 1; }
    ! grep -q 'reply with the same report' "$f" || { echo "$f still says reply with the same report"; return 1; }
    # Nothing else in a definition has the agent write its report to a file, bar the researcher's lens file.
    if grep -n -i -E 'write (your|the) (report|reply|votes|findings) to|save (your|the) (report|reply) to' "$f" | grep -v 'to the path given'; then
      echo "$f tells the agent to write its report"; return 1
    fi
  done
  [ "$n" -eq 16 ]
  # A blocked builder writes its report again and hands back again.
  grep -qF 'Write the whole report again and hand back again' "$REPO_ROOT/agents/builder.md"
  # The status lines of the agents whose reports had none, and the merged-base line first.
  grep -qF 'Built: <n> commits, last <short sha>; Not verified:' "$REPO_ROOT/agents/builder.md"
  grep -qF 'Plan: <n> steps' "$REPO_ROOT/agents/planner.md"
  grep -qF 'Research: recommends' "$REPO_ROOT/agents/researcher.md"
  grep -qF 'Facts: <n> facts, <u> unknowns' "$REPO_ROOT/agents/researcher.md"
  tr '\n' ' ' < "$REPO_ROOT/agents/prover.md" | tr -s ' ' | grep -qF 'exactly one `Merged-base check:` line, as its first line'
  # A git failure is noted on the line after the first, so the status line stays first.
  for a in a11y-auditor a11y-tester code-reviewer docs-auditor friction-triager pattern-auditor pr-writer security-reviewer \
    spec-reviewer planner; do
    grep -qF 'on the line after' "$REPO_ROOT/agents/$a.md" || { echo "agents/$a.md doesn't say on the line after"; return 1; }
    ! grep -n 'at the top' "$REPO_ROOT/agents/$a.md" || { echo "agents/$a.md still says at the top"; return 1; }
  done
}

@test "the five agents that apply the test rule hold the same fallback paragraph" {
  # One paragraph copied on purpose, so one test that the copies match (the shared test rule's rule 2).
  paragraph_of() { awk '/^<!-- test-rule -->$/ { p = 1; next } /^<!-- \/test-rule -->$/ { exit } p' "$1"; }
  first=$(paragraph_of "$REPO_ROOT/agents/builder.md")
  for a in builder planner code-reviewer verifier-voter spec-reviewer; do
    f="$REPO_ROOT/agents/$a.md"
    [ "$(grep -c '^<!-- test-rule -->$' "$f")" -eq 1 ] || { echo "agents/$a.md has no single opening marker"; return 1; }
    [ "$(grep -c '^<!-- /test-rule -->$' "$f")" -eq 1 ] || { echo "agents/$a.md has no single closing marker"; return 1; }
    p=$(paragraph_of "$f")
    [ -n "$p" ] || { echo "agents/$a.md has an empty fallback paragraph"; return 1; }
    [ "$p" = "$first" ] || { echo "agents/$a.md words the fallback paragraph differently"; return 1; }
    [ "$(printf '%s\n' "$p" | grep -c 'skills/pipeline-laws/tests\.md')" -eq 1 ] || {
      echo "agents/$a.md's fallback paragraph doesn't name the rule's path once"; return 1; }
  done
}

@test "the 16 agents hold the same writing rule fallback paragraph" {
  # One paragraph copied on purpose, so one test that the copies match (the shared test rule's rule 2).
  paragraph_of() { awk '/^<!-- writing-rule -->$/ { p = 1; next } /^<!-- \/writing-rule -->$/ { exit } p' "$1"; }
  first=$(paragraph_of "$REPO_ROOT/agents/builder.md"); n=0
  for f in "$REPO_ROOT"/agents/*.md; do
    n=$((n + 1)); a=agents/${f##*/}
    [ "$(grep -c '^<!-- writing-rule -->$' "$f")" -eq 1 ] || { echo "$a has no single opening marker"; return 1; }
    [ "$(grep -c '^<!-- /writing-rule -->$' "$f")" -eq 1 ] || { echo "$a has no single closing marker"; return 1; }
    p=$(paragraph_of "$f"); [ -n "$p" ] || { echo "$a has an empty writing rule paragraph"; return 1; }
    [ "$p" = "$first" ] || { echo "$a words the writing rule paragraph differently"; return 1; }
    [ "$(printf '%s\n' "$p" | grep -oF 'skills/pipeline-laws/writing.md' | wc -l)" -eq 1 ] \
      || { echo "$a's writing rule paragraph doesn't name the rule's path once"; return 1; }
  done
  [ "$n" -eq 16 ]
}

@test "a planner revising plan.md has it copied aside and compared, not removed" {
  steps="$REPO_ROOT/skills/plan/steps.md"
  # Both revise sites: after a quorum-validate ERROR, and after a review round.
  [ "$(grep -c "Don't remove \`plan.md\` here" "$steps")" -eq 2 ]
  [ "$(grep -c 'cp .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md' "$steps")" -eq 2 ]
  [ "$(grep -c 'cmp -s .tasks/<slug>/plan.md .tasks/<slug>/plan-prev.md' "$steps")" -eq 2 ]
  [ "$(grep -c 'Report file: `.tasks/<slug>/plan.md`' "$steps")" -eq 3 ]
  # Every plan is checked; a revision that fails is put back and its marker removed before the retry and at the stop,
  # at both sites. Counted on the file as one line, so a wrapped phrase still counts.
  count() { tr '\n' ' ' < "$steps" | tr -s ' ' | grep -o -F -- "$1" | wc -l; }
  [ "$(count 'quorum-report-check plan')" -ge 3 ] || { echo "quorum-report-check plan: $(count 'quorum-report-check plan')"; return 1; }
  [ "$(count 'cp .tasks/<slug>/plan-prev.md .tasks/<slug>/plan.md')" -eq 4 ]     || { echo "the restore cp: $(count 'cp .tasks/<slug>/plan-prev.md .tasks/<slug>/plan.md')"; return 1; }
  [ "$(count 'rm -f .tasks/<slug>/plan.md.from-reply')" -ge 6 ]     || { echo "the marker removal: $(count 'rm -f .tasks/<slug>/plan.md.from-reply')"; return 1; }
  [ "$(count 'After a second failure, put the copy back')" -eq 2 ]     || { echo "the stop: $(count 'After a second failure, put the copy back')"; return 1; }
}

@test "the plan stage renders plan.html after each save of plan.md or survivors.md" {
  steps="$REPO_ROOT/skills/plan/steps.md"
  # One standing rule names the render, so the save points are named in one place. The --open run before the first
  # approval call is not a standing render.
  [ "$(grep -c 'quorum-render-plan --task <slug>`' "$steps")" -eq 1 ]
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
# Step 6, with the approval call's own file where the step names it.
plan_step6() {
  awk -v call="$REPO_ROOT/skills/plan/cases/approval-call.md" '
    /^## 6\. Approval/ { on = 1 } !on { next }
    /^\*\*The approval call\.\*\*/ { while ((getline line < call) > 0) print line; skip = 1; next }
    skip && /^$/ { skip = 0 } !skip' "$REPO_ROOT/skills/plan/steps.md" | tr '\n' ' ' | tr -s ' '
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
  [[ "$revise" == *'## Sent with Revise, <YYYY-MM-DD>'*'Pass each one as `[IMPORTANT] user note'*'Have the planner revise `plan.md` as step 5 says'* ]] || {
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
  for f in skills/review-loop/steps.md skills/plan/steps.md; do
    grep -qF 'quorum-round gather ' "$REPO_ROOT/$f" || { echo "$f doesn't make candidates.md with quorum-round"; return 1; }
  done
  for f in skills/review/SKILL.md skills/map/SKILL.md; do
    grep -E 'candidates\.md' "$REPO_ROOT/$f" | grep -q '`awk 1 ' || { echo "$f doesn't make candidates.md with a command"; return 1; }
  done
  grep -F 'pr-body.md' "$REPO_ROOT/skills/pr-draft/steps.md" | grep -qF "sed '1,/^---\$/d' .tasks/<slug>/pr.md > .tasks/<slug>/pr-body.md"
  # An empty pr-body.md (a reply with no `---` line) fails the check, and the step says what to do then.
  save=$(grep -n -m1 -F '**Save and show.**' "$REPO_ROOT/skills/pr-draft/steps.md" | cut -d: -f1)
  save=$(awk -v n="$save" 'NR > n && /^7\. / { exit } NR >= n' "$REPO_ROOT/skills/pr-draft/steps.md" | tr '\n' ' ' | tr -s ' ')
  for want in '`test -s .tasks/<slug>/pr.md`' '`test -s .tasks/<slug>/pr-body.md`' \
    'An empty `pr-body.md` means the saved reply has no line that is `---` alone' "don't go on with an empty description"     'Show the hand-back: the `Title:` line and the path'; do
    [[ "$save" == *"$want"* ]] || { echo "the PR draft's save step doesn't say: $want"; return 1; }
  done
  # Step 7 takes the drop list from the saved file, not from a reply.
  grep -qF "sed -n '/^Drop before merging:/,/^---\$/p' .tasks/<slug>/pr.md" "$REPO_ROOT/skills/pr-draft/steps.md"     || { echo "the PR draft doesn't take the drop list from pr.md"; return 1; }
  grep -F 'disputed.md' "$REPO_ROOT/skills/review-loop/cases/disputes.md" | grep -qF '**Disputed** section of `.tasks/<slug>/review/builder.md`'
  for f in skills/review-loop/steps.md skills/blind-test/steps.md; do
    grep -qF 'only this, and its `Report file:` line' "$REPO_ROOT/$f" || { echo "$f: a bare prompt loses its Report file line"; return 1; }
  done
  tr '\n' ' ' < "$REPO_ROOT/skills/run/SKILL.md" | tr -s ' ' | grep -qF \
    "Agents' reports go to the files the steps name: each agent writes its own, the hook asks once and then saves its reply with a \`.from-reply\` marker, and each step checks the file with \`quorum-report-check\`, starting the agent once more when it fails"
}

@test "phrases this task replaced are gone" {
  # Several of these wrap across lines, so each file is read as one line before the search.
  while IFS='|' read -r path phrase; do
    [ -n "$path" ] || continue
    while IFS= read -r f; do
      if tr '\n' ' ' < "$f" | tr -s ' ' | grep -qF -- "$phrase"; then
        echo "${f#"$REPO_ROOT"/} still says: $phrase"; return 1
      fi
    done < <(find "$REPO_ROOT/$path" -type f)
  done <<'GONE'
skills|reply with the same report
skills|save the reply verbatim
bin/quorum-state|save its reply there
bin/quorum-state|reply verbatim
skills/build/steps.md|Show the builder's report
skills/build/steps.md|gave no Not verified line
skills/review-loop/steps.md|holds the last one you received
skills/review-loop/steps.md|no `Summary:` line
skills/review/SKILL.md|show its report
skills/review/SKILL.md|no `Summary:` line
skills/plan/steps.md|save the reply over
skills/pr-draft/steps.md|Show the reply
skills/pr-draft/steps.md|no single result
guides/reference.md|gave no Not verified line
guides/reference.md|that reply, not a file
guides/reference.md|is not saved to a file
guides/reference.md|No single answer from the prover:** it goes on
guides/guardrails.md|No silent reviewers
guides/running-a-task.md|replies with the same report
guides/how-it-works.md|saves the reply itself
changelog.d/agents-write-reports.md|then reply with the same report
changelog.d/builder-checklist.md|gave no Not verified line
GONE
}

@test "every report a step waits for is checked with its kind" {
  # One row per report: the file, the kind, and the path its step checks. Every `Report file:` a listed file's
  # steps name must have a row.
  table='skills/build/steps.md|build|.tasks/<slug>/build-report.md
skills/build/steps.md|proof|.tasks/<slug>/proof-build.md
skills/review-loop/steps.md|review|.tasks/<slug>/review/round-<N>/<file>
skills/review-loop/steps.md|review|.tasks/<slug>/review/round-<N>/votes.md
skills/review-loop/cases/disputes.md|review|.tasks/<slug>/review/round-<N>/disputes.md
skills/review-loop/steps.md|build|.tasks/<slug>/review/builder.md
skills/review-loop/steps.md|proof|.tasks/<slug>/proof-final.md
skills/review/SKILL.md|review|.tasks/<id>/run-<N>/<file>
skills/review/SKILL.md|review|.tasks/<id>/run-<N>/votes.md
skills/review/SKILL.md|build|.tasks/<id>/fix-report.md
skills/plan/steps.md|plan|.tasks/<slug>/plan.md
skills/plan/steps.md|review|.tasks/<slug>/plan-review/round-<N>/<file>
skills/plan/steps.md|review|.tasks/<slug>/plan-review/round-<N>/votes.md
skills/blind-test/steps.md|review|.tasks/<slug>/blind/security-<run>.md
skills/blind-test/steps.md|review|.tasks/<slug>/blind/security-skipped.md
skills/blind-test/steps.md|blind|.tasks/<slug>/blind/blind-<run>.md
skills/blind-test/steps.md|blind|.tasks/<slug>/blind/early-<n>.md
skills/blind-test/steps.md|review-live|.tasks/<slug>/blind/a11y-<run>.md
skills/blind-test/steps.md|triage|.tasks/<slug>/blind/triage-<run>.md
skills/blind-test/steps.md|triage|.tasks/<slug>/blind/early-triage-<n>.md
skills/blind-test/steps.md|proof|.tasks/<slug>/proof-final.md
skills/pr-draft/steps.md|proof|.tasks/<slug>/proof-final.md
skills/pr-draft/steps.md|merged-base|.tasks/<slug>/proof-merge.md
skills/pr-draft/steps.md|pr|.tasks/<slug>/pr.md
skills/run/cases/merge-refused.md|proof|.tasks/<slug>/proof-final.md
skills/spec-and-eval/steps.md|research|.tasks/<slug>/research.md
skills/spec-and-eval/steps.md|review|.tasks/<slug>/spec-review/feasibility.md
skills/spec-and-eval/steps.md|review|.tasks/<slug>/spec-review/improver.md
skills/research/steps.md|verify|<research dir>/research/verify.md
skills/map/SKILL.md|research|.tasks/map-<slug>/research/<NN>.md
skills/map/SKILL.md|facts|.tasks/map-<slug>/research/<NN>-facts.md
skills/map/SKILL.md|review|.tasks/map-<slug>/review/<NN>-feasibility.md
skills/map/SKILL.md|review|.tasks/map-<slug>/tasks-review/round-<N>/<file>
skills/map/SKILL.md|review|.tasks/map-<slug>/tasks-review/round-<N>/votes.md'
  while IFS='|' read -r f kind path; do
    [ -n "$f" ] || continue
    tr '\n' ' ' < "$REPO_ROOT/$f" | tr -s ' ' | grep -qF -- "quorum-report-check $kind $path" \
      || tr '\n' ' ' < "$REPO_ROOT/$f" | tr -s ' ' | grep -qF -- "quorum-report-check --wait --since <that second> $kind $path" \
      || { echo "$f doesn't run: quorum-report-check $kind $path"; return 1; }
  done <<< "$table"
  for f in $(printf '%s\n' "$table" | cut -d'|' -f1 | sort -u); do
    while IFS= read -r path; do
      [ -n "$path" ] || continue
      printf '%s\n' "$table" | awk -F'|' -v f="$f" -v p="$path" '$1 == f && $3 == p { ok = 1 } END { exit !ok }' \
        || { echo "$f names Report file $path but no check of it is listed"; return 1; }
    done < <(reports_sites "$f" | grep -oE 'Report file: `[^`]+`' | sed 's/^Report file: `//; s/`$//' | sort -u)
  done
}

@test "the builder's report is waited on from its start" {
  # Each file that starts the builder with a Report file waits for that start's report: the stop stamp removed and
  # the second noted before the start, then the stamp and the status line matched, then the check.
  build="$REPO_ROOT/skills/build/steps.md"
  [ "$(grep -cE '^ *Report file: `\.tasks/<slug>/build-report\.md`$' "$build")" -eq 3 ] \
    || { echo "skills/build/steps.md doesn't end its three builder prompts with build-report.md"; return 1; }
  # The build goes through quorum-step, which clears, waits and checks (tests/bin/quorum-step.bats).
  flat=$(tr '\n' ' ' < "$build" | tr -s ' ')
  for want in 'Run `quorum-step next` before each builder start' 'run `quorum-step built --since <that second>`' 'Write its report only'; do
    [[ "$flat" == *"$want"* ]] || { echo "skills/build/steps.md doesn't say: $want"; return 1; }
  done
  for f in skills/review-loop/steps.md skills/review/SKILL.md; do
    # The file's own steps say these, not only its **Reports.** paragraph.
    sites=$(reports_sites "$f" | tr '\n' ' ' | tr -s ' ')
    for want in 'quorum-report-check --clear <path>' 'up to 10 seconds' 'Write its report only'; do
      [[ "$sites" == *"$want"* ]] || { echo "$f doesn't say: $want"; return 1; }
    done
    flat=$(tr '\n' ' ' < "$REPO_ROOT/$f" | tr -s ' ')
    for want in 'and keep the second it prints, then start' \
      'quorum-report-check --wait --since <that second> build .tasks/' \
      "its first line, which is the hand-back's status line"; do
      [[ "$flat" == *"$want"* ]] || { echo "$f doesn't say: $want"; return 1; }
    done
    # The stamp is made before the hand-back arrives, so a wait timed from the hand-back could never end. No -F with
    # -i: Git for Windows' grep 3.0 aborts on -iF, which would pass this check whatever the file says.
    for bad in 'hand-back arrived' 'when the hand-back' 'newer than'; do
      if printf '%s' "$flat" | grep -qi -- "$bad"; then echo "$f times the wait from the hand-back: $bad"; return 1; fi
    done
  done
}

# The five kinds of risky logic: a value the shared test rule and the reference guide must share, on one line.
RISKY_KINDS='a branch, a loop, a parser, money, security'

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
  row=$(grep -F '| `BUILDING`, `base_sha` set, and the build finished: `quorum-plan sliced` fails (one builder built the whole plan), or `quorum-plan next` prints nothing (every step of a sliced plan is built) |' "$REPO_ROOT/skills/run/SKILL.md")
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

@test "run sends a built task back to build only when a sliced build stopped partway" {
  # built_steps is pushed only for a sliced plan (build's step 3), so after one builder builds a plan of 1-3 steps,
  # `quorum-plan next` still prints 1. Read alone it would send the finished task back to build until the stage cap.
  partway=$(grep -F '| `BUILDING`, `base_sha` set, `quorum-plan sliced` succeeds, and `quorum-plan next` prints a step (a sliced build that stopped partway) | `build` |' "$REPO_ROOT/skills/run/SKILL.md")
  [ "$(printf '%s\n' "$partway" | wc -l | tr -d ' ')" -eq 1 ] || { echo "the partway row doesn't require a sliced plan"; return 1; }
  # No other row routes on `quorum-plan next` alone.
  [ "$(grep -c '^| `BUILDING`, `base_sha` set' "$REPO_ROOT/skills/run/SKILL.md")" -eq 2 ]
  grep -F '| `BUILDING` |' "$REPO_ROOT/skills/pipeline-laws/SKILL.md" \
    | grep -qF '(`quorum-plan sliced` succeeds and `quorum-plan next` prints a step)' \
    || { echo "pipeline-laws' BUILDING row sends an unsliced finished build back to build"; return 1; }
}

@test "every stage that starts from BUILDING removes a blind marker a cut-off blind test left" {
  # A cut-off early run leaves the marker with the status still BUILDING, which four stages accept by hand. The
  # run table's row (pinned above) covers /quorum:run only, so each of them says the same words, before it reads
  # the code or starts an agent.
  marker='**A left-over blind marker.** If `.tasks/<slug>/.blind-mode-active` is there, a blind test of this task was cut off: `rm -f .tasks/<slug>/.blind-mode-active`, stop any server it left running, and say so in one line. While it is there the source guard keeps this session and its agents from reading the code. If you know a blind test of this task is running in another session right now, leave the marker and stop instead: two stages can'"'"'t work on one task at once.'
  [[ "$(section_line skills/build/steps.md '## 1. Check the status')" == *"$marker"* ]] || { echo "build's status check doesn't remove a left-over marker"; return 1; }
  [[ "$(section_line skills/review-loop/steps.md '## 0. Preconditions')" == *"$marker"* ]] || { echo "review-loop's preconditions don't remove a left-over marker"; return 1; }
  # simplify-diff's five steps are under no heading: the words sit in step 1, before the step that reads the change.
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
    '## Early blind test <n>' 'quorum-state set status IN_REVIEW' '/quorum:review-loop' \
    'quorum-report-check blind .tasks/<slug>/blind/early-<n>.md' \
    'quorum-report-check triage .tasks/<slug>/blind/early-triage-<n>.md' \
    '(`blind/early-<n>.md` passed `quorum-report-check blind`'; do
    [[ "$early" == *"$want"* ]] || { echo "the early run doesn't say: $want"; return 1; }
  done
  # A second failure of its reports doesn't stop the run: it is blocked and goes on.
  [[ "$early" == *'A second failure of the blind report'*'or of its triage'*"doesn't stop this run"* ]] \
    || { echo "the early run doesn't say a second failure goes on"; return 1; }
  [[ "$early" == *'otherwise `quorum-state set early_blind blocked`, as after a second failure of either check'* ]] \
    || { echo "the early run's blocked sentence doesn't name a second failure"; return 1; }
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

@test "the blind user's and the live a11y auditor's reports are checked before blind mode is off and the app torn down" {
  # Section 2 only, so the early run's own check of its blind report can't stand in for it.
  two=$(section_line skills/blind-test/steps.md '## 2. Blind test')
  [[ "$two" == *'quorum-report-check blind'* ]] || { echo "section 2 doesn't check the blind report"; return 1; }
  [[ "$two" == *'quorum-report-check review-live'* ]] || { echo "section 2 doesn't check the a11y report"; return 1; }
  before=${two%%'Turn off blind mode'*}
  [ "$before" != "$two" ] && [[ "$before" == *'quorum-report-check blind'* ]] \
    || { echo "the blind report is checked after blind mode is turned off"; return 1; }
  before=${two%%'Tear down, always'*}
  [ "$before" != "$two" ] && [[ "$before" == *'quorum-report-check review-live'* ]] \
    || { echo "the a11y report is checked after the teardown"; return 1; }
}

@test "a later blind run's stop leaves the run uncounted" {
  flat=$(tr '\n' ' ' < "$REPO_ROOT/skills/blind-test/cases/run-stopped.md" | tr -s ' ')
  for want in 'quorum-state set blind_runs <run - 1>' 'quorum-state set status CONVERGED' '## Blind run <run> stopped'; do
    [[ "$flat" == *"$want"* ]] || { echo "the blind test's stop doesn't say: $want"; return 1; }
  done
}

@test "a skipped run's stop leaves the count alone" {
  flat=$(tr '\n' ' ' < "$REPO_ROOT/skills/blind-test/steps.md" | tr -s ' ')
  for want in 'A stop in a skipped run, including the section 5 proof, leaves `blind_runs` and the status as they are' \
    '## Blind test stopped'; do
    [[ "$flat" == *"$want"* ]] || { echo "the skipped run's stop doesn't say: $want"; return 1; }
  done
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
  ! grep -qx 'What a blind test blocks on:' "$REPO_ROOT/$f" || false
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
  # The description names both: the frontmatter's folded description, joined into one line.
  desc=$(awk '/^description:/ { on = 1 } on && /^tools:/ { exit } on' "$REPO_ROOT/$f" | tr '\n' ' ' | tr -s ' ')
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

@test "a builder stopped on pending findings logs its own block and clears them only past round 0 after a commit" {
  four=$(section_line skills/review-loop/steps.md '## 4. Starting the builder')
  [[ "$four" == *'A second failure stops the loop: `quorum-state log` a block `## Round <N> stopped`'* ]]
  [[ "$four" == *'If the builder was fixing pending findings (section 1),'*'name the block `## Pending findings stopped` instead'* ]]
  # The clear sits inside both conditions: a round above 0, so the last round_shas entry is the HEAD recorded just
  # before the builder, and a commit in that range.
  cond='If `quorum-state get round` is above 0 and the builder committed anything'
  range='(`git log --oneline <the last round_shas entry>..HEAD` prints a line'
  clear='also run `quorum-state clear pending_findings` and name `pending-<n>.md` in the block'
  [[ "$four" == *"$cond $range"*"$clear"* ]]
  [[ "$four" != *'else base_sha'* ]]
  [[ "$four" == *'At round 0 leave `pending_findings` set'* ]]
  [ "$(printf '%s\n' "$four" | grep -o 'quorum-state clear pending_findings' | wc -l | tr -d ' ')" -eq 1 ]
}

@test "the builder has a build checklist and a Not verified line, and the build report shows it" {
  agent="$REPO_ROOT/agents/builder.md"
  # The checklist sits between the work rules and the reply, each heading once.
  for h in '## Doing the work' '## Build checklist' '## Your final reply'; do
    [ "$(grep -c -x "$h" "$agent")" -eq 1 ] || { echo "agents/builder.md doesn't have one line: $h"; return 1; }
  done
  work=$(grep -n -x '## Doing the work' "$agent" | cut -d: -f1)
  list=$(grep -n -x '## Build checklist' "$agent" | cut -d: -f1)
  reply=$(grep -n -x '## Your final reply' "$agent" | cut -d: -f1)
  [ "$work" -lt "$list" ] && [ "$list" -lt "$reply" ] \
    || { echo "agents/builder.md: Build checklist isn't between Doing the work and Your final reply"; return 1; }
  # One bullet for each of the four rules.
  checklist=$(section agents/builder.md '## Build checklist')
  for name in 'Reach' 'Reuse' 'Risky logic' 'Moved code'; do
    [ "$(printf '%s\n' "$checklist" | grep -c "^- \*\*$name")" -eq 1 ] \
      || { echo "the Build checklist doesn't have one bullet that starts: - **$name"; return 1; }
  done
  # The five kinds of risky logic, on one line, once in each shared file, and only pointed to from the builder.
  [ "$(grep -cF "$RISKY_KINDS" "$REPO_ROOT/skills/pipeline-laws/tests.md")" -eq 1 ] \
    || { echo "skills/pipeline-laws/tests.md doesn't list the five kinds of risky logic on one line, once"; return 1; }
  [ "$(grep -cF "$RISKY_KINDS" "$REPO_ROOT/guides/reference.md")" -eq 1 ] \
    || { echo "guides/reference.md doesn't list the five kinds of risky logic on one line, once"; return 1; }
  [ "$(grep -cF "$RISKY_KINDS" "$agent")" -eq 0 ] \
    || { echo "agents/builder.md lists the five kinds of risky logic instead of pointing to the test rule"; return 1; }
  # The reply names what was not checked, before the open questions.
  items=$(section agents/builder.md '## Your final reply')
  not=$(printf '%s\n' "$items" | grep -n -m1 -E '^[0-9]+\. \*\*Not verified:\*\*' | cut -d: -f1)
  open=$(printf '%s\n' "$items" | grep -n -m1 -E '^[0-9]+\. \*\*Open questions\*\*' | cut -d: -f1)
  [ -n "$not" ] || { echo "agents/builder.md: Your final reply has no numbered **Not verified:** item"; return 1; }
  [ -n "$open" ] && [ "$not" -lt "$open" ] \
    || { echo "agents/builder.md: the Not verified item isn't before Open questions"; return 1; }
  # The build stage says it through the script that reads it, for each step and for the finished build. A stage that
  # shows the hand-back instead would leave the item out or word it its own way.
  [[ "$(section_line skills/build/steps.md '## 3. Run the builder')" == *'`quorum-step built K --since <the second you kept>` as **The builder'"'"'s report** says.'*'Show what it prints after the blank line as it is'* ]] \
    || { echo "skills/build/steps.md: 3. Run the builder doesn't show what quorum-step built prints"; return 1; }
  [[ "$(section_line skills/build/steps.md '## 4. Report')" == *'run `quorum-say built` and show what it prints as it is'* ]] \
    || { echo "skills/build/steps.md: 4. Report doesn't show what quorum-say built prints"; return 1; }
  # A step's own changes are found by how their lines start.
  [[ "$(section_line skills/build/steps.md '## 3. Run the builder')" == *'on a line that starts `- Step K: `'* ]] \
    || { echo "skills/build/steps.md: the step prompt doesn't say how a deviation's line starts"; return 1; }
}

@test "the reviewer lenses are in the code reviewer's personas, with Lean a nit and the path:line rule" {
  personas=$(section agents/code-reviewer.md '## Personas')
  # One sub-bullet line for each of the five detail lenses, and one for the lean lens.
  for name in 'Sibling call forms' 'Fix-introduced defects' 'Two readers of one input' \
    'Fail-open paths and silent failures' 'A check weakened inline' 'Lean'; do
    [ "$(printf '%s\n' "$personas" | grep -c -F -- "  - **$name:**")" -eq 1 ] \
      || { echo "agents/code-reviewer.md: Personas doesn't have one sub-bullet line:   - **$name:**"; return 1; }
  done
  # The Lean sub-bullet alone, up to the next persona bullet: [NIT] is elsewhere in the file too.
  printf '%s\n' "$personas" | awk '/^  - \*\*Lean/ { on = 1 } on && /^- \*\*/ { on = 0 } on' | grep -qF '[NIT]' \
    || { echo "agents/code-reviewer.md: the Lean sub-bullet doesn't say a lean finding is a [NIT]"; return 1; }
  # The two sentences themselves, wrapped anywhere: path:line is also in Plan mode and Map mode, which aren't read.
  line=$(section_line agents/code-reviewer.md '## Personas')
  cite="names the sibling's, the other reader's or the affected code's \`path:line\` in its \`Mechanism:\`"
  [[ "$line" == *"$cite"* ]] \
    || { echo "agents/code-reviewer.md: Personas doesn't say the sibling or other reader is named by path:line in the Mechanism"; return 1; }
  [[ "$line" == *'say how it was confirmed: by a read-only command the Rules allow'* ]] \
    || { echo "agents/code-reviewer.md: Personas doesn't ask to say in the Mechanism how a finding was confirmed"; return 1; }
}

# The When cell (the third cell) of the one reviewer-table row of file $1 whose persona cell is exactly
# **Test Adequacy Hunter**, trimmed. Returns 1, printing nothing, when the file has no such row or more than one.
when_cell() {
  awk -F '|' '
    { p = $3; gsub(/^[ \t]+|[ \t]+$/, "", p) }
    p == "**Test Adequacy Hunter**" { n++; c = $4; gsub(/^[ \t]+|[ \t]+$/, "", c) }
    END { if (n == 1) print c; exit (n == 1 ? 0 : 1) }
  ' "$REPO_ROOT/$1"
}

# One persona of agents/code-reviewer.md's Personas: from the bullet that starts "- **$1:**" to the line before the
# next line that starts "- **".
persona() {
  section agents/code-reviewer.md '## Personas' \
    | awk -v want="- **$1:**" 'index($0, "- **") == 1 { on = (index($0, want) == 1) } on'
}

@test "the test adequacy trigger is one cell in both reviewer tables, and both personas report risky logic without a test" {
  # One text in both tables: the review loop's and the standalone review's.
  cell=$(when_cell skills/review-loop/steps.md) || true
  other=$(when_cell skills/review/SKILL.md) || true
  [ -n "$cell" ] && [ "$cell" = "$other" ] \
    || { echo "the Test Adequacy Hunter's When cell is empty, or differs between skills/review-loop/steps.md and skills/review/SKILL.md"; return 1; }
  # The cell alone: MEDIUM, HIGH and the docs folders are in other rows and other sections too.
  for word in 'MEDIUM' 'HIGH' 'LOW' 'fast path' 'changelog.d/' 'guides/' 'docs/' '__tests__'; do
    [[ "$cell" == *"$word"* ]] \
      || { echo "skills/review-loop/steps.md: the Test Adequacy Hunter's When cell doesn't hold: $word"; return 1; }
  done
  # The five kinds of risky logic, on one line, once in each shared file, and only pointed to from the code reviewer.
  hunter=$(persona 'Test Adequacy Hunter')
  [ "$(grep -cF "$RISKY_KINDS" "$REPO_ROOT/skills/pipeline-laws/tests.md")" -eq 1 ] \
    || { echo "skills/pipeline-laws/tests.md doesn't list the five kinds of risky logic on one line, once"; return 1; }
  [ "$(grep -cF "$RISKY_KINDS" "$REPO_ROOT/guides/reference.md")" -eq 1 ] \
    || { echo "guides/reference.md doesn't list the five kinds of risky logic on one line, once"; return 1; }
  [ "$(grep -cF "$RISKY_KINDS" "$REPO_ROOT/agents/code-reviewer.md")" -eq 0 ] \
    || { echo "agents/code-reviewer.md lists the five kinds of risky logic instead of pointing to the test rule"; return 1; }
  # The Pattern Category, once in each persona's own bullet.
  [ "$(printf '%s\n' "$hunter" | grep -c -F 'Risky logic without a test')" -eq 1 ] \
    || { echo "agents/code-reviewer.md: the Test Adequacy Hunter doesn't have one line with the Pattern Category: Risky logic without a test"; return 1; }
  [ "$(persona 'Logic & Edge-Case Hunter' | grep -c -F 'Risky logic without a test')" -eq 1 ] \
    || { echo "agents/code-reviewer.md: the Logic & Edge-Case Hunter doesn't have one line with the Pattern Category: Risky logic without a test"; return 1; }
}

@test "the simplify keep-list has its six kinds, the reuse ladder its three rungs in order, and step 3 names both" {
  keep=$(section skills/simplify-diff/steps.md '## The keep-list')
  ladder=$(section skills/simplify-diff/steps.md '## The reuse ladder')
  step3=$(awk '/^3\. / { f = 1 } /^4\. / { f = 0 } f' "$REPO_ROOT/skills/simplify-diff/steps.md" | tr '\n' ' ' | tr -s ' ')
  # The keep-list's own section: one bullet line for each of the six kinds.
  for name in 'Validation at a boundary' 'Error handling' 'Security checks' 'Accessibility' 'Tests' \
    'What is deliberate'; do
    [ "$(printf '%s\n' "$keep" | grep -c -F -- "- **$name**")" -eq 1 ] \
      || { echo "skills/simplify-diff/steps.md: The keep-list doesn't have one bullet line: - **$name**"; return 1; }
  done
  # `section` runs to the end of the file, so $ladder also holds the closing line, which has none of the three
  # phrases. Each rung's first line number in the section, then their order.
  at=''
  for p in 'the repo already has' 'standard library' 'already installed'; do
    n=$(printf '%s\n' "$ladder" | grep -n -m1 -F -- "$p" | cut -d: -f1)
    [ -n "$n" ] || { echo "skills/simplify-diff/steps.md: The reuse ladder doesn't hold the rung: $p"; return 1; }
    at="$at $n"
  done
  set -- $at
  [ "$1" -lt "$2" ] && [ "$2" -lt "$3" ] \
    || { echo "skills/simplify-diff/steps.md: the reuse ladder's three rungs are not in this order: the repo already has, standard library, already installed (lines$at)"; return 1; }
  # Step 3 alone: both words are in step 5 and in the two sections too.
  [[ "$step3" == *'Nothing on the keep-list'* ]] \
    || { echo "skills/simplify-diff/steps.md: step 3 doesn't say: Nothing on the keep-list"; return 1; }
  [[ "$step3" == *'reuse ladder'* ]] \
    || { echo "skills/simplify-diff/steps.md: step 3 doesn't name the reuse ladder"; return 1; }
  # Step 5 alone: the record's file and the two line starts that evals/simplify-keeps-guard's grader parses.
  step5=$(awk '/^5\. / { f = 1 } /^## The keep-list$/ { f = 0 } f' "$REPO_ROOT/skills/simplify-diff/steps.md" | tr '\n' ' ' | tr -s ' ')
  for p in 'simplify.md' '`kept: ' '`replaced: '; do
    [[ "$step5" == *"$p"* ]] \
      || { echo "skills/simplify-diff/steps.md: step 5 doesn't hold: $p"; return 1; }
  done
}

# The number of the first line of text $1 that holds $2, or nothing.
line_of() { printf '%s\n' "$1" | grep -n -m1 -F -- "$2" | cut -d: -f1; }

# True when line $2 of text $1, or one of the two lines after it, holds "warns".
warns_near() { printf '%s\n' "$1" | awk -v n="$2" 'NR >= n && NR <= n + 2 && /warns/ { f = 1 } END { exit !f }'; }

@test "the overlap report is called at plan approval, before the prover and before the PR writer, and each call says it only warns" {
  # Plan: in 6. Approval, after the file list is recorded and before the plan is shown.
  text=$(section skills/plan/steps.md '## 6. Approval')
  rec=$(line_of "$text" 'quorum-files record')
  call=$(line_of "$text" 'quorum-overlap plan --card')
  show=$(line_of "$text" '**Show.** Run')
  [ -n "$call" ] || { echo "skills/plan/steps.md: 6. Approval doesn't run quorum-overlap plan --card"; return 1; }
  [ -n "$rec" ] && [ "$rec" -lt "$call" ] \
    || { echo "skills/plan/steps.md: quorum-overlap plan --card isn't after a quorum-files record in 6. Approval"; return 1; }
  [ -n "$show" ] && [ "$call" -lt "$show" ] \
    || { echo "skills/plan/steps.md: quorum-overlap plan --card isn't before the plan is shown"; return 1; }
  warns_near "$text" "$call" || { echo "skills/plan/steps.md: the overlap call doesn't say it only warns"; return 1; }
  # Build: in 4. Report, before the prover starts.
  text=$(section skills/build/steps.md '## 4. Report')
  call=$(line_of "$text" 'quorum-overlap branch --card')
  prover=$(line_of "$text" 'start `quorum:prover`')
  [ -n "$call" ] || { echo "skills/build/steps.md: 4. Report doesn't run quorum-overlap branch --card"; return 1; }
  [ -n "$prover" ] && [ "$call" -lt "$prover" ] \
    || { echo "skills/build/steps.md: quorum-overlap branch --card isn't before the prover starts"; return 1; }
  warns_near "$text" "$call" || { echo "skills/build/steps.md: the overlap call doesn't say it only warns"; return 1; }
  # PR draft: with the stage's slug, before the PR writer starts.
  text=$(cat "$REPO_ROOT/skills/pr-draft/steps.md")
  call=$(line_of "$text" 'quorum-overlap --task <slug> branch --card')
  writer=$(line_of "$text" 'start `quorum:pr-writer`')
  [ -n "$call" ] || { echo "skills/pr-draft/steps.md doesn't run quorum-overlap --task <slug> branch --card"; return 1; }
  [ -n "$writer" ] && [ "$call" -lt "$writer" ] \
    || { echo "skills/pr-draft/steps.md: the overlap call isn't before the PR writer starts"; return 1; }
  warns_near "$text" "$call" || { echo "skills/pr-draft/steps.md: the overlap call doesn't say it only warns"; return 1; }
}

# True when text $1 holds $2.
holds() { case "$1" in *"$2"*) return 0 ;; esac; return 1; }

# The lines of skills/pr-draft/steps.md from the step that starts with $1 up to the next step, which starts with $2.
pr_step() { awk -v a="$1" -v b="$2" 'index($0, b) == 1 { f = 0 } index($0, a) == 1 { f = 1 } f' "$REPO_ROOT/skills/pr-draft/steps.md"; }

@test "the PR draft re-proves a stale proof and checks the base before the writer (re-proof)" {
  f=skills/pr-draft/steps.md
  step2=$(pr_step '2. **Find the base.**' '3. ')
  for want in 'git fetch origin' 'git config core.sshCommand' '-o BatchMode=yes' 'git merge-base HEAD'; do
    holds "$step2" "$want" || { echo "$f: step 2 **Find the base.** doesn't hold: $want"; return 1; }
  done
  # Git's own order (get_ssh_command() in connect.c): an exported GIT_SSH_COMMAND, then core.sshCommand, and
  # GIT_SSH only when neither is set; batch mode goes on whatever ssh command git would run.
  for want in 'ssh_cmd=${GIT_SSH_COMMAND:-$(git config core.sshCommand' \
      'if [ -z "$ssh_cmd" ] && [ -n "${GIT_SSH:-}" ]; then' 'GIT_SSH_COMMAND="${ssh_cmd:-ssh} -o BatchMode=yes"'; do
    holds "$step2" "$want" || { echo "$f: step 2 **Find the base.** doesn't follow git's ssh order: $want"; return 1; }
  done
  step3=$(pr_step '3. **Check the proof.**' '4. ')
  for want in 'proof-check' 'set status IN_REVIEW'; do
    holds "$step3" "$want" || { echo "$f: step 3 **Check the proof.** doesn't hold: $want"; return 1; }
  done
  # Step 4: the old report goes first, then the base check, and all of it before the writer starts.
  step4=$(pr_step '4. **Check the base.**' '5. ')
  for want in 'rm -f .tasks/<slug>/proof-merge.md' 'quorum-overlap --task <slug> base'; do
    holds "$step4" "$want" || { echo "$f: step 4 **Check the base.** doesn't hold: $want"; return 1; }
  done
  # The merged-base report is checked, asked for once more, and a second failure stops the PR draft (the user's
  # choice of 2026-12-09), so the writer is never told "not checked" for a report that failed.
  step4_line=$(printf '%s' "$step4" | tr '\n' ' ' | tr -s ' ')
  for want in 'quorum-report-check merged-base .tasks/<slug>/proof-merge.md'       'A second failure stops `/quorum:pr-draft` here, before the writer'; do
    holds "$step4_line" "$want" || { echo "$f: step 4 **Check the base.** doesn't hold: $want"; return 1; }
  done
  # The re-proof shows its Result: line and the path, not the file.
  holds "$(printf '%s' "$step3" | tr '\n' ' ' | tr -s ' ')" 'show what `quorum-say --task <slug> proven` prints, as it is, not the file'     || { echo "$f: step 3's re-proof doesn't show only its Result: line and the path"; return 1; }
  # Run's re-proof: starting the prover once more for a report that fails its check is not a second re-proof.
  tr '\n' ' ' < "$REPO_ROOT/skills/run/cases/merge-refused.md" | tr -s ' '     | grep -qF 'Starting the prover once more because its report failed that check is part of this one re-proof'     || { echo "skills/run/cases/merge-refused.md doesn't say a report-check retry is not a second re-proof"; return 1; }
  text=$(cat "$REPO_ROOT/$f")
  rm=$(line_of "$text" 'rm -f .tasks/<slug>/proof-merge.md')
  base=$(line_of "$text" 'quorum-overlap --task <slug> base')
  writer=$(line_of "$text" 'start `quorum:pr-writer`')
  [ -n "$writer" ] && [ "$rm" -lt "$base" ] && [ "$base" -lt "$writer" ] \
    || { echo "$f: not in this order: rm -f proof-merge.md, quorum-overlap base, the PR writer starts"; return 1; }
  holds "$(pr_step '6. ' '7. ')" 'could not run:' || { echo "$f: step 6 doesn't hold: could not run:"; return 1; }
  # The prover: its section, its intro that keeps ## Rules and ## Report file, and its report lead-in.
  p="$REPO_ROOT/agents/prover.md"
  for want in 'Merged-base check' '.tasks/.worktrees/merge-'; do
    grep -qF -- "$want" "$p" || { echo "agents/prover.md doesn't hold: $want"; return 1; }
  done
  intro=$(awk '/default: all of them/ { f = 1 } /^## Rules$/ { f = 0 } f' "$p")
  for want in 'Merged-base check' '`## Rules`' '`## Report file`'; do
    holds "$intro" "$want" || { echo "agents/prover.md: the intro doesn't hold: $want"; return 1; }
  done
  lead=$(awk '/^## Report$/ { f = 1; next } f && NF { print; exit }' "$p")
  holds "$lead" 'merged-base' || { echo "agents/prover.md: the ## Report lead-in doesn't name the merged-base check"; return 1; }
  # The writer: the base moved, which proof it reads for what, and no "newest" proof.
  w="$REPO_ROOT/agents/pr-writer.md"
  grep -qF 'moved' "$w" || { echo "agents/pr-writer.md doesn't hold: moved"; return 1; }
  grep -F '.tasks/<slug>/proof-final.md' "$w" | grep -qF 'requirement verdicts' \
    || { echo "agents/pr-writer.md has no line reading .tasks/<slug>/proof-final.md for the requirement verdicts"; return 1; }
  grep -F 'proof-merge.md' "$w" | grep -qF 'only when' \
    || { echo "agents/pr-writer.md has no line reading proof-merge.md only when"; return 1; }
  if grep -n -F 'newest' "$w"; then echo "agents/pr-writer.md still says newest"; return 1; fi
}

@test "spec-and-eval inits SPECCING, a status quorum-state accepts" {
  # Step 4.1 and the Redesign each init the task; any word after `init <RISK> ` counts, a placeholder included.
  text=$(stage_text spec-and-eval)
  n=$(grep -cE 'init <RISK> [^ `.,;)]+' <<<"$text")
  [ "$n" -ge 2 ] || { echo "the stage has $n init <RISK> lines, not 2 or more"; return 1; }
  words=$(grep -oE 'init <RISK> [^ `.,;)]+' <<<"$text" | sed 's/.* //' | sort -u)
  [ "$words" = SPECCING ] || { echo "steps.md inits: $words"; return 1; }
  make_repo
  "$BIN/quorum-state" --task t init LOW "$words"
  [ "$("$BIN/quorum-state" --task t get status)" = SPECCING ] || { cleanup_repo; return 1; }
  cleanup_repo
}

@test "run's SPECCING row follows spec-and-eval with the --until name run.ts maps it to" {
  # The --until cell is a value two files share: run's table and RUN_STAGE_OF in the dashboard's run.ts.
  row=$(grep -F '| `SPECCING` |' "$REPO_ROOT/skills/run/SKILL.md")
  [ -n "$row" ] || { echo "run/SKILL.md has no SPECCING row"; return 1; }
  printf '%s\n' "$row" | awk -F'|' '{print $3}' | grep -qF '`spec-and-eval`' \
    || { echo "the SPECCING row doesn't follow spec-and-eval: $row"; return 1; }
  until_name=$(printf '%s\n' "$row" | awk -F'|' '{print $5}' | tr -d '` ')
  mapped=$(sed -n "s/^  SPECCING: '\([a-z]*\)',\$/\1/p" "$REPO_ROOT/hooks/dashboard/model/run.ts")
  [ -n "$mapped" ] || { echo "run.ts has no SPECCING line in RUN_STAGE_OF"; return 1; }
  [ "$until_name" = "$mapped" ] || { echo "run's --until cell is '$until_name', run.ts maps SPECCING to '$mapped'"; return 1; }
}

@test "stop card: section 4 runs the script with every kind it takes" {
  run_text=$(section_line skills/run/SKILL.md '## 4. When it stops')
  holds "$run_text" 'quorum-say --task <slug> stop <kind>'
  # The kinds are the script's: one it doesn't take would exit 2 at the end of a run.
  kinds=$(sed -n 's/^        \(chosen|.*\)) shift 2 ;;$/\1/p' "$BIN/quorum-say" | tr '|' ' ')
  [ "$(wc -w <<<"$kinds")" -eq 7 ]
  for want in $kinds 'until <stage>'; do
    holds "$run_text" "\`$want\`" || { echo "skills/run/SKILL.md section 4 doesn't name: $want"; return 1; }
  done
}

# Each message replaces a summary Claude wrote, so a stage that stops calling it goes back to its own words.
@test "every stage prints its messages with quorum-say" {
  while IFS='|' read -r f want; do
    grep -qF -- "quorum-say --task <slug> $want" <(tr '\n' ' ' < "$REPO_ROOT/skills/$f" | tr -s ' ') || { echo "skills/$f doesn't run quorum-say $want"; return 1; }
  done <<'WANT'
spec-and-eval/steps.md|spec`
plan/steps.md|plan`
plan/steps.md|approved`
plan/cases/approval-call.md|changing <N>`
review-loop/steps.md|round <N>`
review-loop/steps.md|fixed <N>`
review-loop/steps.md|proven`
review-loop/steps.md|review --look
blind-test/steps.md|tried early <n>`
blind-test/steps.md|tried last <run>`
blind-test/steps.md|proven`
blind-test/steps.md|review --look
pr-draft/steps.md|opened <number> <def>`
run/SKILL.md|carried`
run/SKILL.md|merged <default> <merge commit>`
WANT
}

# The same for what Quorum says with no task running, and each card is the last thing said, or its buttons don't show.
@test "maps, research, reviews and setup end with quorum-say's card" {
  while IFS='|' read -r f want; do
    grep -qF -- "$want" <(tr '\n' ' ' < "$REPO_ROOT/skills/$f/SKILL.md" | tr -s ' ') || { echo "skills/$f doesn't say: $want"; return 1; }
  done <<'WANT'
map|then end with what `quorum-say decided <slug> <NN>` prints, as it is
map|End with what `quorum-say mapped <slug>` prints, as it is
research|`quorum-say found .tasks/research-<slug> <how many researchers were started so far>` prints, as it is
research|End the turn with what `quorum-say researched .tasks/research-<slug>` prints, as it is
review|last: what `quorum-say reviewed <id> <N>` prints, as it is
init-pipeline|End with what `quorum-say setup` prints, as it is
WANT
}

@test "the writing rule keeps its nine numbered rules and points to its lists" {
  w="$REPO_ROOT/skills/pipeline-laws/writing.md"; x="$REPO_ROOT/skills/pipeline-laws/writing-extra.md"
  [ -f "$x" ]
  # Stages cite the rules by number, so all nine stay, in order, in the file every agent reads.
  for n in 1 2 3 4 5 6 7 8 9; do
    [ "$(grep -c "^$n\. \*\*" "$w")" -eq 1 ] || { echo "rule $n is not in writing.md exactly once"; return 1; }
  done
  [ "$(grep -c 'writing-extra\.md' "$w")" -ge 3 ]
  # The catalogues live in one file, not both: a copy in writing.md would put the saving back and invite drift.
  for s in 'Merged-base check:' 'learned rule: "' 'quorum-findings` reads'; do
    grep -qF "$s" "$x" || { echo "writing-extra.md lost: $s"; return 1; }
    grep -qF "$s" "$w" && { echo "writing.md took back: $s"; return 1; }
  done
  # Every glossary term sits in exactly one of the two tables.
  terms() { awk -F'|' '/^\| [a-z]/ { gsub(/^ +| +$/, "", $2); print $2 }' "$1" | sort; }
  [ -z "$(comm -12 <(terms "$w") <(terms "$x"))" ] || { echo "a glossary term is in both files"; return 1; }
  [ "$(cat <(terms "$w") <(terms "$x") | sort -u | wc -l | tr -d ' ')" -eq 14 ]
  # The split only pays if the file every agent reads is the smaller one.
  [ "$(wc -c < "$w")" -lt 6600 ]
}

@test "steps: clear-keeps-task every stage's task lookup adopts a cleared session's task" {
  # A stage typed first after a clear finds no task unless its lookup adopts: each anchored line must run
  # `quorum-active-task --adopt --by /quorum:<stage>` and keep no plain `quorum-active-task`.
  while IFS='|' read -r file anchor stage; do
    [ -n "$file" ] || continue
    lines=$(grep -F -- "$anchor" "$REPO_ROOT/$file") || { echo "$file has no line with: $anchor"; return 1; }
    while IFS= read -r line; do
      holds "$line" "quorum-active-task --adopt --by /quorum:$stage" \
        || { echo "$file: the lookup doesn't adopt: $line"; return 1; }
      if holds "$line" '`quorum-active-task`'; then echo "$file: a plain lookup is left: $line"; return 1; fi
    done <<< "$lines"
  done <<'ROWS'
skills/blind-test/steps.md|Work on the active task|blind-test
skills/review-loop/steps.md|Work on the active task|review-loop
skills/simplify-diff/steps.md|Work on the active task|simplify-diff
skills/build/steps.md|Use the slug in|build
skills/plan/steps.md|Use the slug in|plan
skills/pr-draft/steps.md|Use the slug in|pr-draft
skills/pipeline-laws/SKILL.md|Find the active task with|pipeline-laws
skills/run/SKILL.md|prints a slug whose status isn't|run
skills/spec-and-eval/cases/resume.md|At `SPECCING`, the spec goes on|spec-and-eval
ROWS
}

@test "steps: clear-keeps-task the run names the marker's slug, stage and saved commands" {
  f="$REPO_ROOT/skills/run/SKILL.md"
  for want in 'quorum-run slug' 'quorum-run stage' 'quorum-run saved'; do
    grep -qF -- "$want" "$f" || { echo "run/SKILL.md doesn't name: $want"; return 1; }
  done
}

@test "steps: clear-keeps-task simplify-diff records its run and the finished-build row reads it" {
  grep -qF 'set simplified' "$REPO_ROOT/skills/simplify-diff/steps.md" \
    || { echo "simplify-diff/steps.md doesn't name: set simplified"; return 1; }
  row=$(grep -F 'the build finished' "$REPO_ROOT/skills/run/SKILL.md")
  [ -n "$row" ] || { echo "run/SKILL.md has no finished-build row"; return 1; }
  holds "$row" 'simplified' || { echo "the finished-build row doesn't name simplified: $row"; return 1; }
}

@test "steps: clear-offer the shared offer file the boundaries name exists" {
  [ -f "$REPO_ROOT/skills/pipeline-laws/clear-offer.md" ]
}

@test "steps: clear-offer spec-and-eval step 4 checks the gate and marks the run before its offer" {
  s=$(section skills/spec-and-eval/steps.md '## 4. Research the approach')
  for want in 'quorum-session requests --check' '<clear_gate>' 'quorum-run slug' 'quorum-run offered' 'skills/pipeline-laws/clear-offer.md'; do
    holds "$s" "$want" || { echo "step 4 lacks: $want" >&2; false; }
  done
}

@test "steps: clear-offer review-loop checks the gate between rounds, reads --yes from the run marker and marks the run" {
  s=$(section skills/review-loop/steps.md '## 2. Each round')
  for want in 'quorum-session requests --check' '<clear_gate>' 'quorum-run saved' 'quorum-run offered' 'quorum-run stage' 'skills/pipeline-laws/clear-offer.md'; do
    holds "$s" "$want" || { echo "section 2 lacks: $want" >&2; false; }
  done
}

@test "steps: clear-offer the end gate checks the gate and marks the run before its offer" {
  s=$(subsection skills/run/SKILL.md '### The end gate')
  for want in 'quorum-session requests --check' '<clear_gate>' 'quorum-run offered' 'skills/pipeline-laws/clear-offer.md'; do
    holds "$s" "$want" || { echo "the end gate lacks: $want" >&2; false; }
  done
}

@test "steps: clear-offer the end gate saves end_choice and clears it before it is used" {
  s=$(subsection skills/run/SKILL.md '### The end gate')
  for want in 'set end_choice pr' 'clear end_choice'; do
    holds "$s" "$want" || { echo "the end gate lacks: $want" >&2; false; }
  done
}

@test "a learned rule's rows show in each review round and at the end gate" {
  f="$REPO_ROOT/skills/review-loop/steps.md"
  sub6=$(awk '/^6\. \*\*Settle and log the round/ { f = 1 } f && /^7\. / { exit } f' "$f")
  [ -n "$sub6" ] || { echo "review-loop/steps.md has no sub-step 6"; return 1; }
  for want in 'quorum-learned-rule cited' '--round'; do
    holds "$sub6" "$want" || { echo "sub-step 6 doesn't name: $want"; return 1; }
  done
  disputes=$(awk '/^\*\*Disputes\.\*\*/ { f = 1 } f && /^## / { exit } f' "$REPO_ROOT/skills/review-loop/cases/disputes.md")
  [ -n "$disputes" ] || { echo "review-loop/cases/disputes.md has no **Disputes.** paragraph"; return 1; }
  for want in 'quorum-learned-rule cited' '--disputes'; do
    holds "$disputes" "$want" || { echo "the Disputes paragraph doesn't name: $want"; return 1; }
  done
  gate=$(subsection skills/run/SKILL.md '### The end gate')
  [ -n "$gate" ] || { echo "run/SKILL.md has no end gate"; return 1; }
  for want in 'quorum-learned-rule cited' 'skills/run/cases/learned-rules.md'; do
    holds "$gate" "$want" || { echo "the end gate doesn't name: $want"; return 1; }
  done
  gate=$(cat "$REPO_ROOT/skills/run/cases/learned-rules.md")
  for want in 'quorum-learned-rule remove' '/quorum:codify-lesson'; do
    holds "$gate" "$want" || { echo "the end gate doesn't name: $want"; return 1; }
  done
}

@test "the PR draft opens a PR only on the user's yes, and never with --yes" {
  f=skills/pr-draft/steps.md
  open=$(pr_step '8. **Open it, or hand it over.**' '9. ' | tr '\n' ' ' | tr -s ' ')
  for want in 'only when the user says yes to this description' 'never merges one' 'the run has `--yes`' \
      'commits are listed under "Drop before merging"' '`Open it (Recommended)`' '`Keep the draft`' 'is never a yes' \
      'Never force it'; do
    holds "$open" "$want" || { echo "$f: step 8 doesn't hold: $want"; return 1; }
  done
  # No push or create command stands before the yes.
  before=${open%%"**On a yes,**"*}
  [ "$before" != "$open" ] || { echo "$f: step 8 has no **On a yes,** part"; return 1; }
  if holds "$before" '`git push' || holds "$before" '`gh pr create --base'; then
    echo "$f: step 8 pushes or creates before the yes"; return 1
  fi
}

@test "the PR layout Quorum ships is this repo's own template, and the writer is given it" {
  cmp "$REPO_ROOT/skills/pr-draft/templates/pr.md" "$REPO_ROOT/.github/pull_request_template.md"
  grep -qF '> PR layout: `<plugin root>/skills/pr-draft/templates/pr.md`' "$REPO_ROOT/skills/pr-draft/steps.md"
  for want in 'Linked work' 'Pictures' 'PR layout'; do
    grep -qF "> $want: " "$REPO_ROOT/skills/pr-draft/steps.md" || { echo "the writer's prompt has no $want line"; return 1; }
    grep -qF "\`$want\`" "$REPO_ROOT/agents/pr-writer.md" || { echo "agents/pr-writer.md doesn't name \`$want\`"; return 1; }
  done
}

@test "a split answered yes goes back to the spec, and --yes never splits" {
  step6=$(plan_step6)
  split=$(step6_part '**A split.**' '**Taking the notes.**')
  for want in 'counts as `Change the spec`' '`Split: <n>. <part> (requirements <list>)`' 'With `--yes` the answer is no'; do
    holds "$split" "$want" || { echo "skills/plan/steps.md: A split doesn't say: $want"; return 1; }
  done
  grep -qF -- '- **Decide:** Split this into linked PRs:' "$REPO_ROOT/agents/planner.md"
  grep -qF '`Split:` lines' "$REPO_ROOT/skills/spec-and-eval/cases/redesign.md"
}

@test "each agent's effort in its file is the one models.md lists for it" {
  # A value two files must share: the table in models.md, and the effort Claude Code reads from each agent's file.
  table=$(grep -E '^\| (`(low|medium|high)`|the session.s) \| `' "$REPO_ROOT/skills/pipeline-laws/models.md")
  for file in "$REPO_ROOT"/agents/*.md; do
    name=$(basename "$file" .md)
    set_to=$(awk '/^---$/ { n++; next } n == 1 && /^effort: / { print $2 }' "$file")
    listed=$(printf '%s\n' "$table" | grep -F "\`$name\`" | cut -d'|' -f2 | tr -d '` ')
    [ "$listed" != "thesession's" ] || listed=session
    [ "$listed" = "${set_to:-session}" ] \
      || { echo "agents/$name.md has effort '${set_to:-session}', models.md lists '$listed'"; return 1; }
  done
}

@test "steps: an agent cut off by a service error is tried again apart from the Reports rule, and a usage limit isn't" {
  f=skills/pipeline-laws/cut-off.md
  for want in 'Agent terminated early due to an API error' 'up to 3 more times' '**A usage limit**' "Don't try again" 'git status --porcelain'; do
    grep -qF -- "$want" "$REPO_ROOT/$f" || { echo "$f doesn't say: $want"; return 1; }
  done
  [[ "$(reports_rule skills/pipeline-laws/shared-rules.md)" == *'<plugin root>/skills/pipeline-laws/cut-off.md'* ]]
}

@test "steps: a run passes --keep-going, the stages know it, and the waiting kinds are ones quorum-state takes" {
  asking="$REPO_ROOT/skills/pipeline-laws/asking.md"
  grep -q '^## Answer or wait$' "$asking"
  grep -qF -- "every stage's arguments also hold \`--keep-going\`" "$REPO_ROOT/skills/run/SKILL.md"
  for g in spec-and-eval plan build research; do
    grep -qF -- '--keep-going' "$REPO_ROOT/skills/$g/steps.md" || { echo "$g doesn't know --keep-going"; return 1; }
    grep -qF -- '**Answer or wait**' "$REPO_ROOT/skills/$g/steps.md" || { echo "$g doesn't name the table"; return 1; }
  done
  kinds=" $(sed -n "s/^WAIT_KINDS=['\"]*\([^'\"]*\).*/\1/p" "$REPO_ROOT/bin/quorum-state") "
  used=$(awk -F '|' '/^## /{ f = ($0 == "## Answer or wait") } f && NF == 5 { k = $4; gsub(/[` ]/, "", k); if (k != "" && k != "Kind" && k !~ /^-+$/) print k }' "$asking" | sort -u)
  [ -n "$used" ]
  for k in $used; do [[ "$kinds" == *" $k "* ]] || { echo "no such kind: $k (kinds:$kinds)"; return 1; }; done
}
