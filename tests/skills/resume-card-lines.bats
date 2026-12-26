#!/usr/bin/env bats
load ../helpers

setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  echo .tasks/ > .gitignore; git add -A; git commit -qm setup; git switch -qc feat/csv-export
  "$BIN/quorum-state" --task csv-export init MEDIUM BUILDING
  st set base_sha "$(git rev-parse HEAD)"; st push built_steps 1; st push built_steps 2
  printf '# Plan\n\n## Steps\n1. **One** — `a`\n2. **Two** — `b`\n3. **Three** — `c`\n4. **Four** — `d`\n' > .tasks/csv-export/plan.md
}
teardown() { cleanup_repo; }
st() { "$BIN/quorum-state" --task csv-export "$@"; }
copy() { awk -v n="$1" '$0 ~ "export const " n " = " { f = 1; next } /^`/ { f = 0 } f' "$REPO_ROOT/tests/dashboard/fixtures/resume-card.ts" | tr '~' '`'; }

# The dashboard reads the card a run printed. Its tests can't run the script, so a changed word or row has to fail here.
@test "the dashboard's copies of the stop card are what quorum-say prints" {
  st set status ESCALATED; st set escalated_from BUILDING; st set escalated_cause failed
  for _ in 1 2 3; do st incr stop_blocks >/dev/null; done
  run diff <("$BIN/quorum-say" --task csv-export stop chosen) <(copy CHECKS_CARD)
  [ "$status" -eq 0 ] || { echo "$output"; return 1; }

  st set status HALTED; st set round 3; st push pending_findings 'a.py:1 one'
  printf '## Post-mortem\n### Option 1: Make every cell safe in one place\n- **Risk:** low\n- **Adds:** 1 step\n### Option 2: Write files instead of printing\n- **Adds:** a new plan\n' | st log
  run diff <("$BIN/quorum-say" --task csv-export stop chosen --why 'Formulas slipped through in a new place each time') <(copy RETHINK_CARD)
  [ "$status" -eq 0 ] || { echo "$output"; return 1; }
}
