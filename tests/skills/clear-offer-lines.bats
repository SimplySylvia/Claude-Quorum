#!/usr/bin/env bats
load ../helpers

@test "the dashboard's copy of the offer lines matches clear-offer.md's block" {
  md() { awk '/^```text$/ { f = 1; next } /^```$/ { f = 0 } f' "$REPO_ROOT/skills/pipeline-laws/clear-offer.md"; }
  copy() { awk '/String\.raw`$/ { f = 1; next } /^`$/ { f = 0 } f' "$REPO_ROOT/tests/dashboard/fixtures/clear-offer.ts"; }
  run diff <(md) <(copy)
  [ "$status" -eq 0 ] || { echo "$output"; return 1; }
  [ "$(md | wc -l)" -eq 3 ]
}

@test "the run sends its opening line before the first stage, with the /clear and carried-over parts" {
  # Section 1's last bullet, before section 2's loop: a message of its own, sent by every run (hands-on test,
  # 2026-12-18: three runs of three skipped a line worded as a passing remark).
  sec=$(awk '/^## 1\. Before the first stage/ { f = 1 } /^## 2\. The loop/ { exit } f' "$REPO_ROOT/skills/run/SKILL.md")
  last=$(printf '%s\n' "$sec" | awk '/^- \*\*/ { b = "" } { b = b $0 "\n" } END { printf "%s", b }')
  [[ "$last" == "- **The opening line.**"* ]] || { echo "the opening line isn't section 1's last bullet"; return 1; }
  flat=$(printf '%s' "$last" | tr '\n' ' ' | tr -s ' ')
  for want in 'Before you follow the first stage, and before any question it asks' 'a message of its own' \
    'never skip it' '`quorum-say --task <slug> start`' '`quorum-say start --new`' '`--offers-clear`, with `--step`, unless' \
    "\`--carried '<settings>'\`" '`<clear_gate>` is `0`'; do
    [[ "$flat" == *"$want"* ]] || { echo "the opening line doesn't say: $want"; return 1; }
  done
}
