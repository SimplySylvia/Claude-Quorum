#!/usr/bin/env bats
load ../helpers

# plan.html inlines hooks/dashboard/model/plan-md.js as is, so it must be plain JavaScript. The engine's loader may accept
# a typed .js file, so `claude plugin test` alone wouldn't catch type syntax; `node --check` on a .mjs copy does.
@test "plan-md.js parses as plain JavaScript" {
  command -v node >/dev/null || skip "node isn't installed"
  cp "$REPO_ROOT/hooks/dashboard/model/plan-md.js" "$BATS_TEST_TMPDIR/plan-md.mjs"
  run node --check "$BATS_TEST_TMPDIR/plan-md.mjs"
  [ "$status" -eq 0 ]
}
