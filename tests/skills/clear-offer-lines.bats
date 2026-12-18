#!/usr/bin/env bats
load ../helpers

@test "the dashboard's copy of the offer lines matches clear-offer.md's block" {
  md() { awk '/^```text$/ { f = 1; next } /^```$/ { f = 0 } f' "$REPO_ROOT/skills/pipeline-laws/clear-offer.md"; }
  copy() { awk '/String\.raw`$/ { f = 1; next } /^`$/ { f = 0 } f' "$REPO_ROOT/tests/dashboard/fixtures/clear-offer.ts"; }
  run diff <(md) <(copy)
  [ "$status" -eq 0 ] || { echo "$output"; return 1; }
  [ "$(md | wc -l)" -eq 3 ]
}
