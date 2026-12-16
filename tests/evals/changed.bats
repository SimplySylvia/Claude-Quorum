#!/usr/bin/env bats
load ../helpers

# evals/changed.sh picks the eval cases a change can reach. A small plugin: case-a starts agent a, case-sk runs
# skill sk (which starts a and reads the law w.md by its path), case-b starts agent b. The law lists b and b names
# the skill that starts it, and neither of those starts anything.
setup() {
  P="$BATS_TEST_TMPDIR/plugin"
  mkdir -p "$P/agents" "$P/skills/sk/templates" "$P/skills/laws" "$P/bin" "$P/hooks" "$P/guides" "$P/evals/_fixture"
  printf 'You are a. Run quorum-x first. Use the quorum:debugging skill.\n' > "$P/agents/a.md"
  printf 'You are b. Started by /quorum:sk.\n' > "$P/agents/b.md"
  printf 'Start `quorum:a`. Apply `<plugin root>/skills/laws/w.md`.\n' > "$P/skills/sk/SKILL.md"
  printf 'a template\n' > "$P/skills/sk/templates/t.md"
  printf 'The agents: quorum:a, quorum:b.\n' > "$P/skills/laws/w.md"
  printf 'guide\n' > "$P/guides/g.md"
  for c in case-a case-sk case-b; do mkdir -p "$P/evals/$c/graders"; done
  printf 'Start the quorum:a agent.\n' > "$P/evals/case-a/prompt.md"
  printf 'Run /quorum:sk.\n' > "$P/evals/case-sk/prompt.md"
  printf 'Start the quorum:b agent.\n' > "$P/evals/case-b/prompt.md"
  printf 'grader\n' > "$P/evals/case-b/graders/g.md"
}

picks() { "$REPO_ROOT/evals/changed.sh" --root "$P" "$@" | tr '\n' ' '; }

@test "an agent's file picks the cases that start it, directly or through a skill" {
  [ "$(picks agents/a.md)" = "case-a case-sk " ]
}

@test "a file that lists an agent, or an agent naming its caller, doesn't make a case start it" {
  [ "$(picks agents/b.md)" = "case-b " ]
}

@test "a file a skill reads by its path, and any file in a skill a case runs, pick that case" {
  [ "$(picks skills/laws/w.md)" = "case-sk " ]
  [ "$(picks skills/sk/templates/t.md)" = "case-sk " ]
}

@test "a bin helper picks the cases whose text names it" {
  [ "$(picks bin/quorum-x)" = "case-a case-sk " ]
}

@test "a case's own file picks it; hooks pick every case; a guide picks none" {
  [ "$(picks evals/case-b/graders/g.md)" = "case-b " ]
  [ "$(picks hooks/stop.sh)" = "case-a case-b case-sk " ]
  [ "$(picks evals/_fixture/make.sh)" = "case-a case-b case-sk " ]
  [ "$(picks guides/g.md)" = "" ]
}

@test "with no files it reads the change from git: committed, unstaged and untracked since --base" {
  cd "$P" && git init -q && git add -A && git -c user.email=t@t -c user.name=t commit -qm base
  [ "$(picks --base HEAD)" = "" ]
  echo more >> agents/b.md
  [ "$(picks --base HEAD)" = "case-b " ]
  git checkout -q -- agents/b.md
  echo new > skills/laws/new.md
  printf 'Read skills/laws/new.md.\n' >> evals/case-a/prompt.md
  [ "$(picks --base HEAD)" = "case-a " ]
}

@test "evals/run.sh --changed --list prints the cases and runs nothing" {
  run "$REPO_ROOT/evals/run.sh" --changed --list --base HEAD
  [ "$status" -eq 0 ]
  [[ "$output" != *"Plugin under test"* ]]
}
