#!/usr/bin/env bats
load ../helpers

setup() { make_repo; mkdir -p .claude/hooks; }
teardown() { cleanup_repo; }

render() { "$BIN/quorum-render-verify" "$@" > .claude/hooks/verify-completion.sh; chmod +x .claude/hooks/verify-completion.sh; }

@test "needs at least one check" {
  run "$BIN/quorum-render-verify"
  [ "$status" -eq 1 ]
}

@test "all checks pass: exit 0" {
  render --typecheck 'true' --lint 'echo lint-ok' --test 'true'
  grep -F "Keep it in sync" .claude/hooks/verify-completion.sh | grep -qF AGENTS.md
  run .claude/hooks/verify-completion.sh
  [ "$status" -eq 0 ]
  [[ "$output" == *"lint-ok"* ]]
  [[ "$output" == *"All checks passed."* ]]
}

@test "runs every check and names each failure" {
  render --typecheck 'false' --lint 'true' --test 'exit 3'
  run .claude/hooks/verify-completion.sh
  [ "$status" -eq 1 ]
  [[ "$output" == *"FAILED: typecheck test"* ]]
  [[ "$output" == *"== lint"* ]]
}

@test "runs from the repo root wherever it is called from" {
  echo marker > root-marker
  render --test 'test -f root-marker'
  mkdir -p deep/dir && cd deep/dir
  run "$WORK/.claude/hooks/verify-completion.sh"
  [ "$status" -eq 0 ]
}

@test "commands with quotes and pipes survive" {
  render --check "quotes=echo \"it's\" 'fine' | grep -q fine"
  run .claude/hooks/verify-completion.sh
  [ "$status" -eq 0 ]
}

@test "rejects bad check names and newlines" {
  run "$BIN/quorum-render-verify" --check 'Bad Name=true'
  [ "$status" -eq 1 ]
  run "$BIN/quorum-render-verify" --test "$(printf 'a\nb')"
  [ "$status" -eq 1 ]
}

@test "the generated script passes shellcheck" {
  command -v shellcheck >/dev/null || skip "shellcheck not installed"
  render --typecheck 'pnpm run type-check' --lint 'pnpm run lint' --test 'pnpm run test'
  run shellcheck .claude/hooks/verify-completion.sh
  [ "$status" -eq 0 ]
}

@test "--changed: the changed scope with a base runs the check's changed command, anything else its own" {
  render --lint 'echo lint-full' --test 'echo test-full' --changed 'test=echo "test-changed since $QUORUM_CHECK_BASE"'
  run .claude/hooks/verify-completion.sh
  [ "$status" -eq 0 ]
  [[ "$output" == *"test-full"* ]]; [[ "$output" != *"test-changed"* ]]
  QUORUM_CHECK_SCOPE=changed QUORUM_CHECK_BASE=abc123 run .claude/hooks/verify-completion.sh
  [ "$status" -eq 0 ]
  [[ "$output" == *"test-changed since abc123"* ]]; [[ "$output" != *"test-full"* ]]
  # A check with no changed command runs in full at both scopes.
  [[ "$output" == *"lint-full"* ]]
  # The changed scope with no base has nothing to compare against: everything runs.
  QUORUM_CHECK_SCOPE=changed QUORUM_CHECK_BASE= run .claude/hooks/verify-completion.sh
  [[ "$output" == *"test-full"* ]]; [[ "$output" != *"test-changed"* ]]
  QUORUM_CHECK_SCOPE=full QUORUM_CHECK_BASE=abc123 run .claude/hooks/verify-completion.sh
  [[ "$output" == *"test-full"* ]]; [[ "$output" != *"test-changed"* ]]
}

@test "--changed: a failing changed command fails the script" {
  render --test 'true' --changed 'test=exit 4'
  QUORUM_CHECK_SCOPE=changed QUORUM_CHECK_BASE=abc123 run .claude/hooks/verify-completion.sh
  [ "$status" -eq 1 ]
  [[ "$output" == *"FAILED: test"* ]]
}

@test "--changed refuses a check that isn't given, a second command for one check, and a missing =" {
  run "$BIN/quorum-render-verify" --test true --changed 'lint=true'
  [ "$status" -eq 1 ]; [[ "$output" == *"isn't given: lint"* ]]
  run "$BIN/quorum-render-verify" --test true --changed 'test=true' --changed 'test=false'
  [ "$status" -eq 1 ]; [[ "$output" == *"given twice"* ]]
  run "$BIN/quorum-render-verify" --test true --changed 'test'
  [ "$status" -eq 1 ]; [[ "$output" == *"needs NAME=CMD"* ]]
}

@test "the generated script with a changed command passes shellcheck" {
  command -v shellcheck >/dev/null || skip "shellcheck not installed"
  render --lint 'eslint .' --test 'pnpm run test' --changed 'test=pnpm exec vitest run --changed "$QUORUM_CHECK_BASE"' \
    --changed 'lint=eslint $(git diff --name-only "$QUORUM_CHECK_BASE")'
  run shellcheck .claude/hooks/verify-completion.sh
  [ "$status" -eq 0 ]
}
