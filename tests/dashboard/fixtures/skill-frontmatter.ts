// Each skill's `disable-model-invocation:` line, as `grep -H '^disable-model-invocation:' skills/*/SKILL.md | LC_ALL=C
// sort` prints it from the repo root: the test kit can't read the repo's files, so tests/skills/command-skills.bats
// checks this copy against the skills.
export const MODEL_INVOCATION_LINES = String.raw`
skills/blind-test/SKILL.md:disable-model-invocation: true
skills/build/SKILL.md:disable-model-invocation: true
skills/codify-lesson/SKILL.md:disable-model-invocation: true
skills/init-pipeline/SKILL.md:disable-model-invocation: true
skills/map/SKILL.md:disable-model-invocation: true
skills/plan/SKILL.md:disable-model-invocation: true
skills/pr-draft/SKILL.md:disable-model-invocation: true
skills/research/SKILL.md:disable-model-invocation: true
skills/retro/SKILL.md:disable-model-invocation: true
skills/review-loop/SKILL.md:disable-model-invocation: true
skills/review/SKILL.md:disable-model-invocation: true
skills/run/SKILL.md:disable-model-invocation: true
skills/simplify-diff/SKILL.md:disable-model-invocation: true
skills/simplify/SKILL.md:disable-model-invocation: true
skills/spec-and-eval/SKILL.md:disable-model-invocation: true
`
