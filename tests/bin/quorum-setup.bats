#!/usr/bin/env bats
load ../helpers

setup() { make_repo; }
teardown() { cleanup_repo; }

status() { "$BIN/quorum-setup" status | jq -r "$1" | tr -d '\r'; }
# ci [ARGS]: the workflow alone, without the guesses on stderr.
ci() { "$BIN/quorum-setup" ci "$@" 2>/dev/null; }

@test "status: a bare repo is missing all three" {
  [ "$(status '[.ci.state, .run.state, .deny.state] | join(" ")')" = "missing missing missing" ]
  [ "$(status .ci.github)" = false ]
  git remote add origin https://github.com/acme/shop.git
  [ "$(status .ci.github)" = true ]
}

@test "status: CI that doesn't run the check script is other, and one that does is ready" {
  mkdir -p .github/workflows
  echo 'run: npm test' > .github/workflows/test.yml
  [ "$(status .ci.state)" = other ]
  [ "$(status '.ci.files[0]')" = .github/workflows/test.yml ]
  echo 'run: bash .claude/hooks/verify-completion.sh' > .github/workflows/a.yml
  [ "$(status .ci.state)" = ready ]
}

@test "status: a saved run recipe is ready, and a verify skill doesn't count" {
  mkdir -p .claude/skills/verify; echo x > .claude/skills/verify/SKILL.md
  [ "$(status .run.state)" = missing ]
  mkdir -p .claude/skills/run-shop; echo x > .claude/skills/run-shop/SKILL.md
  [ "$(status .run.state)" = ready ]
}

@test "deny: adds the rules, keeps every other setting, and adds nothing the second time" {
  mkdir -p .claude
  echo '{"model":"m","permissions":{"allow":["Bash(ls *)"],"deny":["Read(.env)","Bash(git stash clear)"]}}' > .claude/settings.json
  [ "$(status .deny.state)" = partial ]
  "$BIN/quorum-setup" deny > new.json
  [ "$(jq -r '[.model, .permissions.allow[0], .permissions.deny[0]] | join(" ")' new.json | tr -d '\r')" = "m Bash(ls *) Read(.env)" ]
  [ "$(jq '[.permissions.deny[] | select(. == "Bash(git stash clear)")] | length' new.json | tr -d '\r')" = 1 ]
  jq -e '.permissions.deny | index("Bash(git push --force *)")' new.json
  # It only prints: the file is as it was.
  [ "$(status .deny.state)" = partial ]
  cp new.json .claude/settings.json
  [ "$(status .deny.state)" = ready ]
  "$BIN/quorum-setup" deny | cmp - new.json
}

@test "deny: settings it can't read are left alone" {
  mkdir -p .claude
  for bad in '// a comment' '[]' '{"permissions":{"deny":"all"}}'; do
    echo "$bad" > .claude/settings.json
    [ "$(status .deny.state)" = unreadable ]
    run "$BIN/quorum-setup" deny
    [ "$status" -eq 1 ]; [[ "$output" == *"can't add to it"* ]]
  done
}

@test "deny --list: rules for a tool come only with that tool, and none stops what Quorum's agents run" {
  run "$BIN/quorum-setup" deny --list
  [[ "$output" != *terraform* ]]; [[ "$output" != *prisma* ]]
  [[ "$output" != *"Bash(rm"* ]]; [[ "$output" != *worktree* ]]; [[ "$output" != *force-with-lease* ]]
  touch main.tf; mkdir prisma
  run "$BIN/quorum-setup" deny --list
  [[ "$output" == *"terraform destroy"* ]]; [[ "$output" == *"prisma migrate reset"* ]]
}

@test "ci: runs the setup command, then the check script, on the default branch" {
  git branch -m trunk 2>/dev/null; git update-ref refs/remotes/origin/trunk HEAD
  git symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/trunk
  run ci --setup "make deps && echo 'a: b' # done"
  [ "$status" -eq 0 ]
  [[ "$output" == *"branches: ['trunk']"* ]]
  [[ "$output" == *"          make deps && echo 'a: b' # done"*"run: bash .claude/hooks/verify-completion.sh"* ]]
  run ci
  [[ "$output" != *"Set up"* ]]
}

@test "ci: takes the language's version from the repo, and says when it had to guess" {
  echo '{"scripts":{"test":"vitest"}}' > package.json; touch package-lock.json
  run "$BIN/quorum-setup" ci
  [[ "$output" == *"no version file for Node"* ]]; [[ "$output" == *"node-version: 'lts/*'"* ]]
  echo 22 > .nvmrc
  run "$BIN/quorum-setup" ci
  [[ "$output" != *"no version file"* ]]; [[ "$output" == *"node-version-file: .nvmrc"* ]]
}

@test "ci: pnpm is installed before Node, with a version only when package.json names none" {
  echo '{"packageManager":"pnpm@10.1.0","engines":{"node":">=22"}}' > package.json; touch pnpm-lock.yaml
  run ci
  [[ "$output" == *"pnpm/action-setup"*"actions/setup-node"*"node-version-file: package.json"* ]]
  [[ "$output" != *"version: latest"* ]]
  echo '{}' > package.json
  run ci
  [[ "$output" == *"version: latest"* ]]
}

@test "ci: a step for each language in the repo" {
  echo '{}' > package.json; touch bun.lock go.mod uv.lock pom.xml Cargo.toml
  echo '[project]' > pyproject.toml
  run ci
  for want in oven-sh/setup-bun astral-sh/setup-uv actions/setup-go actions/setup-java; do [[ "$output" == *"$want"* ]]; done
  [[ "$output" != *setup-node* ]]; [[ "$output" != *setup-python* ]]
}

@test "ci: is valid YAML with one job" {
  python3 -c 'import yaml' 2>/dev/null || skip "PyYAML not installed"
  echo '{"packageManager":"yarn@4.0.0"}' > package.json; touch yarn.lock go.mod poetry.lock; echo '[project]' > pyproject.toml
  ci --setup 'echo "x: y" | cat' > wf.yml
  python3 -c '
import yaml
steps = yaml.safe_load(open("wf.yml"))["jobs"]["checks"]["steps"]
assert all(("uses" in s) != ("run" in s) for s in steps), steps
assert steps[-2]["run"].strip() == "echo \"x: y\" | cat", steps[-2]'
}

@test "refuses what it doesn't know, and a setup command GitHub would fill in" {
  run "$BIN/quorum-setup"; [ "$status" -eq 2 ]
  run "$BIN/quorum-setup" write; [ "$status" -eq 2 ]
  run "$BIN/quorum-setup" ci --setup; [ "$status" -eq 2 ]
  run "$BIN/quorum-setup" ci --setup 'echo ${{ secrets.X }}'; [ "$status" -eq 1 ]
}
