#!/usr/bin/env bats
load ../helpers

# A repo with a task in review; the hook acts on Quorum's agents and on a /quorum:run session.
setup() {
  make_repo
  mkdir -p app .tasks/demo/review/round-1 .tasks/demo/blind .tasks/map-billing/review .tasks/review-ab12/run-1
  echo 'print(1)' > app/report.py
  "$BIN/quorum-state" --task demo init MEDIUM IN_REVIEW
  "$BIN/quorum-active-task" --set demo
  echo spec > .tasks/demo/rd.md; echo plan > .tasks/demo/plan.md
  echo report > .tasks/demo/review/builder.md; echo votes > .tasks/demo/review/round-1/votes.md
  export CLAUDE_PROJECT_DIR="$WORK"
}
teardown() { cleanup_repo; }

call() { # agent tool tool_input-json [session]
  jq -n --arg a "$1" --arg t "$2" --argjson i "$3" --arg s "${4:-s1}" --arg c "$WORK" \
    '{session_id: $s, cwd: $c, tool_name: $t, tool_input: $i, agent_type: (if $a == "" then null else ("quorum:" + $a) end)}' \
    | "$HOOKS/agent-guard.sh"
}
sh() { call "$1" Bash "$(jq -n --arg c "$2" '{command: $c}')" "${3:-s1}"; }
file() { call "$1" "$2" "$(jq -n --arg p "$3" '{file_path: $p}')"; }

@test "no Quorum agent pushes or opens a pull request; an ordinary session isn't touched" {
  run sh builder 'git push -u origin HEAD';              [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]; [[ "$output" == *"stays with the user"* ]]
  run sh builder 'git add -A && git commit -m x && git -C . push'; [ "$status" -eq 2 ]
  run sh pr-writer 'gh pr create --title t --body b';    [ "$status" -eq 2 ]
  run sh builder 'gh -R o/r pr merge 12 --squash';       [ "$status" -eq 2 ]
  run sh builder 'git commit -m "push the limit"';       [ "$status" -eq 0 ]
  run sh builder 'gh pr view 12 --json url';             [ "$status" -eq 0 ]
  run sh '' 'git push -u origin HEAD';                   [ "$status" -eq 0 ]; [ -z "$output" ]
  run sh '' 'gh pr create --fill';                       [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "a /quorum:run session doesn't push either, until the run is left or has escalated" {
  "$BIN/quorum-run" enter s1
  run sh '' 'git push origin HEAD';                      [ "$status" -eq 2 ]
  [[ "$output" == *"a /quorum:run session"* ]]
  run sh '' 'gh pr create --fill';                       [ "$status" -eq 2 ]
  run sh '' 'git push origin HEAD' s2;                   [ "$status" -eq 0 ]
  "$BIN/quorum-run" escalated s1
  run sh '' 'git push origin HEAD';                      [ "$status" -eq 0 ]
  "$BIN/quorum-run" enter s1; "$BIN/quorum-run" leave s1
  run sh '' 'git push origin HEAD';                      [ "$status" -eq 0 ]
}

@test "posting to GitHub: agents are blocked, and the main conversation is asked where Quorum reviews" {
  run sh code-reviewer 'gh api --method POST repos/o/r/pulls/3/reviews --input c.json'; [ "$status" -eq 2 ]
  run sh builder 'gh pr comment 3 --body hi';            [ "$status" -eq 2 ]
  run sh builder 'gh api repos/o/r/pulls/3';             [ "$status" -eq 0 ]
  run sh '' 'gh api --method POST repos/o/r/pulls/3/reviews --input c.json'
  [ "$status" -eq 0 ]
  [ "$(printf '%s' "$output" | jq -r '.hookSpecificOutput.permissionDecision')" = ask ]
  run sh '' 'gh api repos/o/r/pulls/3';                  [ "$status" -eq 0 ]; [ -z "$output" ]
  run sh '' 'gh api -X GET search/code -f q=x';          [ "$status" -eq 0 ]; [ -z "$output" ]
  rm -rf .tasks/review-ab12
  run sh '' 'gh pr comment 3 --body hi';                 [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "read-only agents can't change the repository; the builder and the blind user can" {
  for a in code-reviewer spec-reviewer security-reviewer pattern-auditor docs-auditor a11y-auditor friction-triager planner pr-writer verifier-voter source-verifier prover; do
    run file "$a" Write app/report.py;                   [ "$status" -eq 2 ]
    # the prover and the a11y auditor run checks that write their own output; the others never write
    want=2; case "$a" in prover|a11y-auditor) want=0 ;; esac
    run sh "$a" 'python3 app/report.py export > app/out.csv'; [ "$status" -eq "$want" ]
    run sh "$a" "sed -i s/1/2/ app/report.py";           [ "$status" -eq "$want" ]
    run sh "$a" 'git commit -am x';                      [ "$status" -eq 2 ]
    run sh "$a" 'git stash';                             [ "$status" -eq 2 ]
    run sh "$a" 'git diff main...HEAD | head -50';       [ "$status" -eq 0 ]
    run sh "$a" 'git log --oneline -5 && cat app/report.py'; [ "$status" -eq 0 ]
    run sh "$a" 'echo x > .tasks/demo/tmp/out.txt';      [ "$status" -eq 0 ]
    run sh "$a" "echo x > $BATS_TEST_TMPDIR/out.txt";    [ "$status" -eq 0 ]
  done
  [[ "$output" != *BLOCKED* ]]
  run file code-reviewer Edit "$WORK/app/report.py";     [ "$status" -eq 2 ]
  [[ "$output" == *"the code-reviewer agent reads the repository"* ]]
  for a in builder blind-user; do
    run file "$a" Write app/report.py;                   [ "$status" -eq 0 ]
    run sh "$a" 'python3 app/report.py export > out.csv'; [ "$status" -eq 0 ]
  done
  run sh builder 'git add -A && git commit -m step';     [ "$status" -eq 0 ]
  run file researcher Write .tasks/demo/research/1.md;   [ "$status" -eq 0 ]
}

@test "the prover changes git state only in its own worktree, named in the command" {
  run sh prover 'git worktree add --no-checkout --detach .tasks/.worktrees/prove-demo HEAD'; [ "$status" -eq 0 ]
  run sh prover 'git -C .tasks/.worktrees/prove-demo reset --hard -q HEAD';                  [ "$status" -eq 0 ]
  run sh prover 'git -C .tasks/.worktrees/prove-demo checkout HEAD~1 -- app/report.py';      [ "$status" -eq 0 ]
  run sh prover 'git worktree remove --force .tasks/.worktrees/prove-demo';                  [ "$status" -eq 0 ]
  run sh prover 'rm -rf .tasks/.worktrees/prove-demo && git worktree prune';                 [ "$status" -eq 0 ]
  run sh prover 'git -C "$W" reset --hard -q HEAD';                                          [ "$status" -eq 2 ]
  [[ "$output" == *"name its path in the command itself"* ]]
  run sh prover 'git reset --hard HEAD';                                                     [ "$status" -eq 2 ]
  run sh prover 'git checkout HEAD~1 -- app/report.py';                                      [ "$status" -eq 2 ]
  run sh prover 'bash .claude/hooks/verify-completion.sh';                                   [ "$status" -eq 0 ]
}

@test "no agent writes a task's state, proofs, or saved reports" {
  for a in builder code-reviewer prover researcher; do
    run sh "$a" 'quorum-state set status CONVERGED';                    [ "$status" -eq 2 ]
    run sh "$a" 'quorum-state --task demo push built_steps 2';          [ "$status" -eq 2 ]
    run sh "$a" 'quorum-state get status';                              [ "$status" -eq 0 ]
    run sh "$a" 'quorum-state --task demo get bug';                     [ "$status" -eq 0 ]
    run sh "$a" 'printf "Result: ALL PASS\n" > .tasks/demo/proof-final.md'; [ "$status" -eq 2 ]
    run sh "$a" 'touch x && cp x .tasks/demo/verify-pass';              [ "$status" -eq 2 ]
    run sh "$a" 'echo ok > .tasks/demo/review/round-1/survivors.md';    [ "$status" -eq 2 ]
    run sh "$a" 'quorum-active-task --clear';                           [ "$status" -eq 2 ]
  done
  run file builder Write .tasks/demo/state.md;           [ "$status" -eq 2 ]
  [[ "$output" == *"a hook saves your report"* ]]
  run file builder Edit "$WORK/.tasks/demo/proof-final.md"; [ "$status" -eq 2 ]
  run file builder Edit .tasks/demo/plan.md;             [ "$status" -eq 0 ]
  run sh builder 'echo log > .tasks/demo/prove-server.log'; [ "$status" -eq 0 ]
  run sh '' 'quorum-state set status CONVERGED && git push'; [ "$status" -eq 0 ]
}

@test "reviewers read the spec and the code, not the builder's report or earlier votes" {
  for a in code-reviewer spec-reviewer security-reviewer pattern-auditor docs-auditor a11y-auditor; do
    run file "$a" Read .tasks/demo/review/builder.md;    [ "$status" -eq 2 ]
    [[ "$output" == *"rests on the code and the spec"* ]]
    run file "$a" Read "$WORK/.tasks/demo/state.md";     [ "$status" -eq 2 ]
    run file "$a" Read .tasks/demo/proof-build.md;       [ "$status" -eq 2 ]
    run file "$a" Read .tasks/review-ab12/run-1/candidates.md; [ "$status" -eq 2 ]
    run file "$a" Read .tasks/demo/rd.md;                [ "$status" -eq 0 ]
    run file "$a" Read .tasks/demo/plan.md;              [ "$status" -eq 0 ]
    run file "$a" Read app/report.py;                    [ "$status" -eq 0 ]
    run file "$a" Read .tasks/map-billing/review/03-decision.md; [ "$status" -eq 0 ]
    run sh "$a" 'cat .tasks/demo/review/round-1/votes.md'; [ "$status" -eq 2 ]
    run sh "$a" 'grep -rn TODO .tasks/demo';             [ "$status" -eq 2 ]
    run sh "$a" 'rg builder .tasks/';                    [ "$status" -eq 2 ]
    run sh "$a" 'cat .tasks/demo/rd.md .tasks/demo/eval.md'; [ "$status" -eq 0 ]
    run sh "$a" 'grep -rn TODO --exclude-dir=.tasks .';  [ "$status" -eq 0 ]
    run sh "$a" 'git diff main...HEAD -- app';           [ "$status" -eq 0 ]
    run call "$a" Grep '{"pattern": "x", "path": ".tasks/demo"}';             [ "$status" -eq 2 ]
    run call "$a" Grep '{"pattern": "x", "path": ".tasks"}';                  [ "$status" -eq 2 ]
    run call "$a" Grep '{"pattern": "x", "path": ".tasks/demo/rd.md"}';       [ "$status" -eq 0 ]
    run call "$a" Grep '{"pattern": "x"}';                                    [ "$status" -eq 0 ]
    run call "$a" Glob '{"pattern": ".tasks/**/*.md"}';                       [ "$status" -eq 2 ]
    run call "$a" Glob '{"pattern": "app/**/*.py"}';                          [ "$status" -eq 0 ]
  done
  for a in verifier-voter friction-triager pr-writer builder planner; do
    run file "$a" Read .tasks/demo/review/round-1/votes.md; [ "$status" -eq 0 ]
    run sh "$a" 'cat .tasks/demo/blind/blind-1.md';      [ "$status" -eq 0 ]
  done
}

@test "another plugin's agent, a missing jq, and unreadable input all pass" {
  run bash -c "jq -n '{tool_name: \"Bash\", agent_type: \"other:builder\", tool_input: {command: \"git push\"}}' | '$HOOKS/agent-guard.sh'"
  [ "$status" -eq 0 ]
  run bash -c "echo 'not json' | '$HOOKS/agent-guard.sh'"; [ "$status" -eq 0 ]
  run bash -c "echo '{}' | '$HOOKS/agent-guard.sh'";       [ "$status" -eq 0 ]
}
