#!/usr/bin/env bats
bats_require_minimum_version 1.5.0
load ../helpers

# imports FIXTURE: pipe FIXTURE, a printf format (\n, \r and \t expand), into the helper, so $status is its exit code.
imports() { run bash -c 'printf "$1" | "$2"' _ "$1" "$BIN/quorum-imports-agents"; }

@test "counts an @AGENTS.md import outside code" {
  local f
  for f in \
    '@AGENTS.md\n' \
    '@./AGENTS.md\n' \
    '@AGENTS.md\r' \
    '@./AGENTS.md   ' \
    'Read\t@AGENTS.md\n' \
    'Follow @AGENTS.md.\n' \
    '```\ncode\n```\n@AGENTS.md\n' \
    '~~~\ncode\n~~~\n@AGENTS.md\n' \
    '```\n~~~\n```\n@AGENTS.md\n' \
    '````\n```\n````\n@AGENTS.md\n' \
    '```\ncode\n```   \n@AGENTS.md\n' \
    '  ```\ncode\n  ```\n@AGENTS.md\n' \
    '```x```\n@AGENTS.md\n' \
    '# Repo\r\n```\r\ncode\r\n```\r\n@AGENTS.md\r\n' \
    '`x` see @AGENTS.md\n' \
    'Run `make` first; see @AGENTS.md for `lint`.\n' \
    'Press ` then read @AGENTS.md\n' \
    'Run ``a @AGENTS.md ` first\n'; do
    imports "$f"
    [ "$status" -eq 0 ] || { echo "expected 0, got $status: $f"; return 1; }
  done
}

@test "ignores @AGENTS.md inside code or inside a longer name" {
  local f
  for f in \
    '```\n @AGENTS.md\n```\n' \
    '```\n @AGENTS.md\n' \
    '~~~\n @AGENTS.md\n~~~\n' \
    '~~~\n @AGENTS.md\n' \
    '   ```\n @AGENTS.md\n   ```\n' \
    '   ```\n @AGENTS.md\n' \
    '```\n```x\n @AGENTS.md\n```\n' \
    'Run `cat @AGENTS.md` first\n' \
    'Run ``cat @AGENTS.md`` first\n' \
    '@AGENTS.md.bak\n' \
    '@AGENTS.mdx\n' \
    'x@AGENTS.md\n' \
    ''; do
    imports "$f"
    [ "$status" -eq 1 ] || { echo "expected 1, got $status: $f"; return 1; }
  done
}

@test "reads a file argument, and exits 2 on a missing one" {
  local dir; dir=$(mktemp -d)
  printf '@AGENTS.md\n' > "$dir/CLAUDE.md"
  run "$BIN/quorum-imports-agents" "$dir/CLAUDE.md"
  [ "$status" -eq 0 ]
  run --separate-stderr "$BIN/quorum-imports-agents" "$dir/missing.md"
  [ "$status" -eq 2 ]
  [ -n "$stderr" ]
  rm -rf "$dir"
}
