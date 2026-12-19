#!/usr/bin/env bats
load ../helpers

# The dashboard's test of its command skills list reads a copy of each skill's `disable-model-invocation:` line
# (tests/dashboard/fixtures/skill-frontmatter.ts), since the test kit can't read files. This keeps that copy true.
@test "the dashboard's copy of the skills' disable-model-invocation lines matches skills/*/SKILL.md" {
  cd "$REPO_ROOT"
  run diff <(grep -H '^disable-model-invocation:' skills/*/SKILL.md | LC_ALL=C sort) \
    <(grep -E '^skills/' tests/dashboard/fixtures/skill-frontmatter.ts)
  [ "$status" -eq 0 ] || { echo "$output"; return 1; }
}
