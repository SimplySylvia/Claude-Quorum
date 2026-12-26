#!/usr/bin/env bats
load ../helpers

# The lines and cards of a build. The words are the approved boards' (docs in guides/reference.md, "What a build says").
setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-active-task" --set demo
  D=.tasks/demo
  cat > $D/plan.md <<'MD'
# Plan: Export CSV

## Steps
1. **Add the export command** — `a.py` · requirements: 1
   - Why: one writer.
2. **Quote every field.** Files: `b.py` · requirements: 1
3. **Write the tests** — `t.py` · requirements: 1
4. Say how — `README.md` · requirements: 2

## Deviations
<!-- The builder adds a line here:
- Step 1: not a deviation -->
MD
}
teardown() { cleanup_repo; }
say() { "$BIN/quorum-say" "$@"; }
# report NOT-VERIFIED FILE...: one commit per FILE, and the report of the builder that made them.
report() {
  local not=$1 f n=0; shift
  for f in "$@"; do echo "$f" > "$f"; git add "$f"; git commit -q -m "$f"; n=$((n + 1)); done
  printf 'Built: %s commits, last %s; Not verified: %s\n\n1. **Changes:** x\n' "$n" "$(git rev-parse --short HEAD)" "$not" > $D/build-report.md
}
# passing: a pass of the checks on exactly this code, stamped as the Stop hook does.
passing() {
  mkdir -p .claude/hooks; printf '#!/bin/bash\nexit 0\n' > .claude/hooks/verify-completion.sh
  "$BIN/quorum-checks" --task demo --changed >/dev/null
}
proof() { { printf 'Proof: demo at abc\nResult: x\n\n| # | Check | Result | Evidence |\n|---|---|---|---|\n'; cat; } > $D/proof-build.md; }

@test "a step is one line: its number, its title, its files, and that the checks pass" {
  report nothing a.py b.py c.py
  passing
  [ "$(say step 1)" = '✓ **Step 1 of 4: Add the export command** · 3 files · checks pass' ]
  [ ! -e $D/not-checked.tsv ]
}

@test "the title is read from every form a plan's step takes" {
  report nothing a.py
  [[ "$(say step 2)" == '✓ **Step 2 of 4: Quote every field** · 1 file · '* ]]
  [[ "$(say step 4)" == '✓ **Step 4 of 4: Say how** · '* ]]
}

# Without a stamp nothing shows that the checks passed on this code, so the line must not say they did.
@test "with no pass on record for this code, the line says the checks aren't confirmed" {
  report nothing a.py
  passing
  echo more >> a.py
  [ "$(say step 1)" = '✓ **Step 1 of 4: Add the export command** · 1 file · checks not confirmed' ]
}

@test "--since gives the time the step took" {
  report nothing a.py
  now=$(date +%s)
  [[ "$(say step 1 --since $((now - 245)))" == *' · 4m' ]]
  [[ "$(say step 1 --since $((now - 3700)))" == *' · 1h 1m' ]]
}

@test "what a step didn't check is on its line, and the finished build names it with its step" {
  report 'the address on Windows' a.py
  [[ "$(say step 1)" == *' · **not checked:** the address on Windows' ]]
  report nothing b.py
  say step 2 >/dev/null
  for n in 1 2 3 4; do "$BIN/quorum-state" --task demo push built_steps "$n"; done
  [[ "$(say built)" == *'- **Not checked:** the address on Windows (step 1)'* ]]
  # The step built again, with everything checked: the row goes.
  report nothing c.py
  say step 1 >/dev/null
  [[ "$(say built)" != *'Not checked'* ]]
}

@test "a step that went off the plan is a card with its own changes, not another step's" {
  printf -- '- Step 1: kept the old name.\n- **Step 2:** also edited `f.py`,\n  since the summary had its own quoting\n- Renamed a test\n' >> $D/plan.md
  report nothing b.py f.py
  passing
  want='**Step 2 of 4 went off the plan: Quote every field**

2 files · checks pass

- **Changed:** also edited `f.py`, since the summary had its own quoting'
  [ "$(say step 2)" = "$want" ]
  [[ "$(say step 3)" == '✓ '* ]]
}

@test "a finished build with nothing to read is one line" {
  for n in 1 2 3 4; do "$BIN/quorum-state" --task demo push built_steps "$n"; done
  printf '# quorum-files 1\nM\t1\t0\ta.py\t-\t1\t-\nA\t3\t0\tb.py\t-\t2\t-\nM\t-\t-\tREADME.md\t-\t4\t-\n' > $D/files.tsv
  printf '| fast | quorum-checks | PASS | ok |\n| 1 | a \\| b | PASS | ok |\n' | proof
  [ "$(say built)" = '✓ **Build → Review** · 4 of 4 steps, 2 files · 2 of 2 checks pass' ]
}

@test "a check left for the final proof is counted apart, and one that couldn't run is named" {
  printf '| 1 | exports | PASS | ok |\n| 2 | the whole suite | SKIPPED | final proof only |\n| 3 | opens in Excel | SKIPPED | no Excel here |\n' | proof
  run say built
  [[ "$output" == *'1 of 1 checks pass, 1 left for the final proof'* ]]
  [[ "$output" == *"- **Couldn't run:** opens in Excel" ]]
}

@test "a failing check is in the build card's title and named under it" {
  for n in 1 2 3 4; do "$BIN/quorum-state" --task demo push built_steps "$n"; done
  printf '| 1 | exports | PASS | ok |\n| 2 | a name with a \\| in it | FAIL | no |\n' | proof
  run say built
  [ "${lines[0]}" = '**Built, but 1 of 2 checks fails**' ]
  [[ "$output" == *'- **Failing:** a name with a | in it' ]]
}

@test "one builder for a short plan: the report's own list of what it didn't check, and no step count claimed as built" {
  "$BIN/quorum-state" --task demo set fast true
  report 'Safari' a.py
  run say built
  [[ "$output" == *'checks not proven yet'* ]]
  [[ "$output" == *'- **Not checked:** Safari' ]]
}

@test "a build report with Windows line ends reads the same" {
  report nothing a.py
  sed 's/$/\r/' $D/build-report.md > $D/x && mv $D/x $D/build-report.md
  [ "$(say step 1)" = '✓ **Step 1 of 4: Add the export command** · 1 file · checks not confirmed' ]
}

@test "a step that isn't in the plan exits 1, and a wrong word exits 2" {
  run say step 9; [ "$status" -eq 1 ]
  run say step two; [ "$status" -eq 2 ]
  run say; [ "$status" -eq 2 ]
  run say built --since 5; [ "$status" -eq 2 ]
}
