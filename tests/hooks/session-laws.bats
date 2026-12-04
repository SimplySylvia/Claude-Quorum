#!/usr/bin/env bats
load ../helpers

setup() { make_repo; }
teardown() { cleanup_repo; }

ctx() { echo '{"hook_event_name":"SessionStart","source":"startup"}' | CLAUDE_PROJECT_DIR="$1" "$HOOKS/session-laws.sh" | jq -r '.hookSpecificOutput.additionalContext'; }

@test "prints valid SessionStart JSON with the four laws" {
  run bash -c "echo '{}' | CLAUDE_PROJECT_DIR='$WORK' '$HOOKS/session-laws.sh' | jq -e '.hookSpecificOutput.hookEventName == \"SessionStart\"'"
  [ "$status" -eq 0 ]
  run ctx "$WORK"
  [[ "$output" == *"Proof before \"done\""* ]]
  [[ "$output" == *"Branch hygiene"* ]]
  [[ "$output" == *"REVIEW.md"* ]]
  [[ "$output" == *"files it imports with @"* ]] || return 1   # bash 3.2 ignores a failed [[ ]] mid-test
  [[ "$output" == *"4. Root cause before fixes"* ]]
}

@test "suggests init-pipeline in a git repo without REVIEW.md" {
  run ctx "$WORK"
  [[ "$output" == *"/quorum:init-pipeline"* ]]
}

@test "no suggestion once REVIEW.md exists" {
  touch "$WORK/REVIEW.md"
  run ctx "$WORK"
  [[ "$output" != *"/quorum:init-pipeline"* ]]
}

@test "no suggestion outside a git repo" {
  plain="$(mktemp -d)"
  run ctx "$plain"
  [[ "$output" != *"/quorum:init-pipeline"* ]]
  rm -rf "$plain"
}

@test "stays short: under 15 lines" {
  run ctx "$WORK"
  [ "${#lines[@]}" -lt 15 ]
}

@test "hooks.json registers the hook and the script exists" {
  run jq -r '.hooks.SessionStart[0].hooks[0].command' "$HOOKS/hooks.json"
  [[ "$output" == *"/hooks/session-laws.sh"* ]]
  [ -x "$HOOKS/session-laws.sh" ]
}

@test "without jq it says the guards are off, in plain text" {
  dir=$(mktemp -d)
  for t in cat dirname pwd bash git; do ln -s "$(command -v $t)" "$dir/$t"; done
  run env PATH="$dir" "$HOOKS/session-laws.sh" <<< '{}'
  [ "$status" -eq 0 ]
  [[ "$output" == *"jq is not installed"* ]]; [[ "$output" == *"guard hooks"* ]]
  rm -rf "$dir"
}
