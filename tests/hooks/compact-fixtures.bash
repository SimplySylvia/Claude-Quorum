# Shared fixtures for the compaction hooks' tests: tests/hooks/pre-compact.bats and tests/hooks/session-laws.bats load
# this file (compact-fixtures.bash). They are not in tests/helpers.bash: a change to that file runs every test file
# (assets/src/run-bats.sh), and these two files alone need them. Every function writes in the current folder, $WORK.

# cf_task SLUG STATUS: .tasks/SLUG/state.md with a --- front matter.
cf_task() {
  mkdir -p ".tasks/$1"
  printf -- '---\nslug: %s\nstatus: %s\n---\n\nbody\n' "$1" "$2" > ".tasks/$1/state.md"
}

# cf_pointer ID SLUG: session ID's task pointer.
cf_pointer() {
  mkdir -p .tasks/.active-sessions
  printf '%s\n' "$2" > ".tasks/.active-sessions/$1"
}

# cf_run ID LINE...: session ID's run marker, whose line 1 is the start time, then one line per argument.
cf_run() {
  local id=$1; shift
  mkdir -p .tasks/.run-sessions
  { printf '%s\n' '2026-12-16 10:00'; if [ "$#" -gt 0 ]; then printf '%s\n' "$@"; fi; } > ".tasks/.run-sessions/$id"
}

# cf_map ID MAP [NAME:STATUS...]: session ID's map marker, .tasks/map-MAP/map.md and one ticket file per argument,
# with its Status: line.
cf_map() {
  local id=$1 map=$2 t; shift 2
  mkdir -p .tasks/.map-sessions ".tasks/map-$map"
  printf '%s\n' "$map" > ".tasks/.map-sessions/$id"
  printf '# %s\n' "$map" > ".tasks/map-$map/map.md"
  for t in "$@"; do
    mkdir -p ".tasks/map-$map/tickets"
    printf '# %s\n\nStatus: %s\n' "${t%%:*}" "${t#*:}" > ".tasks/map-$map/tickets/${t%%:*}.md"
  done
}

# cf_input FILE ID CWD [SOURCE]: the hook's input JSON.
cf_input() {
  jq -n --arg id "$2" --arg cwd "$3" --arg src "${4:-}" \
    '{session_id: $id, cwd: $cwd, hook_event_name: "PreCompact"} + (if $src == "" then {} else {source: $src} end)' > "$1"
}

# cf_crlf FILE: FILE with CR LF line ends. awk and a temp file, not sed: BSD sed reads \r as a plain r.
cf_crlf() { awk '{ sub(/\r$/, ""); printf "%s\r\n", $0 }' "$1" > "$1.tmp" && mv "$1.tmp" "$1"; }

# cr_jq: a jq first on PATH that ends each line it prints with CR LF, as jq does on Windows. awk, not sed: BSD sed
# reads \r as a plain r. The shim is in $BATS_TEST_TMPDIR/crshim.
cr_jq() {
  local real; real=$(command -v jq); mkdir -p "$BATS_TEST_TMPDIR/crshim"
  # shellcheck disable=SC2016  # $0 and $@ are the shim's, not this shell's
  { printf '#!/bin/sh\n"%s" "$@" | ' "$real"; printf '%s\n' 'awk '\''{ sub(/\r+$/, ""); printf "%s\r\n", $0 }'\'; } \
    > "$BATS_TEST_TMPDIR/crshim/jq"
  chmod +x "$BATS_TEST_TMPDIR/crshim/jq"
}

# cf_snap: every path under .tasks, then each session file's text.
cf_snap() {
  local f
  find .tasks | LC_ALL=C sort
  for f in .tasks/.active-sessions/* .tasks/.run-sessions/* .tasks/.map-sessions/*; do
    [ -f "$f" ] || continue
    printf '== %s\n' "$f"; cat "$f"
  done
}
