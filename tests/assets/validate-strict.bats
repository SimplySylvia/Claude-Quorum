#!/usr/bin/env bats
load ../helpers

# assets/src/validate-strict.sh runs `claude plugin validate --strict` and allows the one bin/ warning. Each test puts
# a stub `claude` first on PATH that prints canned output and exits with a given status.

BIN_WARN="    ❯ bin: claude.ai refuses a plugin with files in its bin/ folder, though Claude Code loads it."

# stub STATUS LINE...: a `claude` that prints each LINE and exits STATUS.
stub() {
  local s=$1
  shift
  mkdir -p "$BATS_TEST_TMPDIR/stub"
  {
    echo '#!/usr/bin/env bash'
    for l in "$@"; do printf 'printf "%%s\\n" %q\n' "$l"; done
    echo "exit $s"
  } > "$BATS_TEST_TMPDIR/stub/claude"
  chmod +x "$BATS_TEST_TMPDIR/stub/claude"
  PATH="$BATS_TEST_TMPDIR/stub:$PATH"
}

@test "validate-strict passes when strict validation passes" {
  stub 0 "✔ Validation passed"
  run "$REPO_ROOT/assets/src/validate-strict.sh" .
  [ "$status" -eq 0 ]
  [[ "$output" == *"Validation passed"* ]] || return 1
}

@test "validate-strict passes when the bin/ warning is the only finding" {
  stub 1 "⚠ Found 1 warning:" "$BIN_WARN" "✘ Validation failed (--strict treats warnings as errors)"
  run "$REPO_ROOT/assets/src/validate-strict.sh" .
  [ "$status" -eq 0 ]
  [[ "$output" == *"the only warning is the bin/ one"* ]] || return 1
}

@test "validate-strict passes with listing lines marked like findings beside the bin/ warning" {
  stub 1 "    ❯ skills: quorum:build" "    ❯ bin: quorum-state" "⚠ Found 1 warning:" "$BIN_WARN"     "✘ Validation failed (--strict treats warnings as errors)"
  run "$REPO_ROOT/assets/src/validate-strict.sh" .
  [ "$status" -eq 0 ]
}

@test "validate-strict fails on any other warning" {
  stub 1 "⚠ Found 1 warning:" "    ❯ name: something else" "✘ Validation failed (--strict treats warnings as errors)"
  run "$REPO_ROOT/assets/src/validate-strict.sh" .
  [ "$status" -eq 1 ]
}

@test "validate-strict fails on the bin/ warning beside another warning" {
  stub 1 "⚠ Found 2 warnings:" "$BIN_WARN" "    ❯ name: something else" \
    "✘ Validation failed (--strict treats warnings as errors)"
  run "$REPO_ROOT/assets/src/validate-strict.sh" .
  [ "$status" -eq 1 ]
}

@test "validate-strict fails on a marketplace warning beside the plugin's bin/ warning" {
  stub 1 "Validating marketplace manifest: x" "⚠ Found 1 warning:" "    ❯ plugins[0]: something else" \
    "Validating plugin: y" "⚠ Found 1 warning:" "$BIN_WARN" "✘ Validation failed (--strict treats warnings as errors)"
  run "$REPO_ROOT/assets/src/validate-strict.sh" .
  [ "$status" -eq 1 ]
}

@test "validate-strict fails on an error beside the bin/ warning" {
  stub 1 "✘ Found 1 error:" "    ❯ plugin.json: bad" "⚠ Found 1 warning:" "$BIN_WARN" "✘ Validation failed"
  run "$REPO_ROOT/assets/src/validate-strict.sh" .
  [ "$status" -eq 1 ]
}

@test "validate-strict keeps claude's own failing status" {
  stub 7 "something broke"
  run "$REPO_ROOT/assets/src/validate-strict.sh" .
  [ "$status" -eq 7 ]
}
