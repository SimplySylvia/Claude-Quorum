#!/usr/bin/env bats
load ../helpers

@test "the dashboard's copy of the resume card matches the run skill's block" {
  md() { awk '/^\*\*What the card holds\.\*\*/ { s = 1 } s && /^```markdown$/ { f = 1; next } f && /^```$/ { exit } f' "$REPO_ROOT/skills/run/SKILL.md"; }
  copy() { awk '/String\.raw`$/ { f = 1; next } /^`/ { f = 0 } f' "$REPO_ROOT/tests/dashboard/fixtures/resume-card.ts" | tr '~' '`'; }
  run diff <(md) <(copy)
  [ "$status" -eq 0 ] || { echo "$output"; return 1; }
  [ "$(md | wc -l)" -eq 8 ]
}
