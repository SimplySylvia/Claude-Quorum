#!/usr/bin/env bats
# hooks/pre-compact.sh and libexec/compact-note.sh. The fixtures are in compact-fixtures.bash (cf_task, cf_pointer,
# cf_run, cf_map, cf_input, cf_crlf, cr_jq, cf_snap), shared with tests/hooks/session-laws.bats.
load ../helpers
load compact-fixtures
bats_require_minimum_version 1.5.0

setup() { make_repo; IN="$BATS_TEST_TMPDIR/in.json"; SKILL="$REPO_ROOT/skills/pipeline-laws/SKILL.md"; }
teardown() { cleanup_repo; }

# hk: run the hook ($HK, else the repo's) on $IN, stdout and stderr apart.
hk() { run --separate-stderr bash -c '"$1" < "$2"' _ "${HK:-$HOOKS/pre-compact.sh}" "$IN"; }
# inp ID [CWD] [SOURCE]: write the hook's input.
inp() { cf_input "$IN" "$1" "${2:-$WORK}" "${3:-}"; }
# has LINE / lacks TEXT: the output holds the whole LINE / does not hold TEXT. Call them with `|| return 1`: bash 3.2
# doesn't fail a test on a bare failing [[ ]].
has() { printf '%s\n' "$output" | grep -qxF -- "$1"; }
lacks() { ! printf '%s\n' "$output" | grep -qF -- "$1"; }
# cell STATUS: the "Next command" cell of STATUS's row, read from the plugin's SKILL.md.
cell() {
  local line; line=$(grep -m1 -F "| \`$1\` |" "$SKILL"); line=${line%$'\r'}
  line=${line#"| \`$1\` | "}; printf '%s\n' "${line% |}"
}
# quiet: exit 0, nothing on stdout or stderr.
quiet() { [ "$status" -eq 0 ] && [ -z "$output" ] && [ -z "$stderr" ]; }
# last_line: the output's last line.
last_line() { printf '%s\n' "$output" | tail -n 1; }
# one_word: exactly one line holds `word for word`, and it is the last.
one_word() {
  [ "$(printf '%s\n' "$output" | grep -c 'word for word')" -eq 1 ] || return 1
  last_line | grep -q 'word for word'
}

@test "pre-compact: time a session with a task, a run and a map exits 0 within 10 s" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo; cf_run s1 'yes' 'models opus'
  cf_map s1 big 'a-one:claimed' 'b-two:resolved'
  inp s1
  start=$SECONDS
  hk
  elapsed=$((SECONDS - start))
  [ "$status" -eq 0 ]
  [ "$elapsed" -lt 10 ]
  [ -n "$output" ]
}

# ---- silent: exit 0, nothing on stdout or stderr ----

@test "pre-compact: silent no session id" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  inp ''
  hk
  quiet
}

@test "pre-compact: silent a session id of ../x" {
  cf_task demo IN_REVIEW; cf_pointer other demo
  mkdir -p .tasks; printf '%s\n' demo > .tasks/x
  inp '../x'
  hk
  quiet
}

@test "pre-compact: silent input that isn't JSON" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  printf 'not json' > "$IN"
  CLAUDE_CODE_SESSION_ID=s1 hk
  quiet
}

@test "pre-compact: silent input that is a JSON array or empty" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  printf '[]' > "$IN"
  CLAUDE_CODE_SESSION_ID=s1 hk
  quiet || return 1
  : > "$IN"
  CLAUDE_CODE_SESSION_ID=s1 hk
  quiet
}

@test "pre-compact: silent no jq on PATH" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  inp s1
  tool_links "$BATS_TEST_TMPDIR/nojq" bash cat git awk
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=s1 PATH="$BATS_TEST_TMPDIR/nojq" bash -c '"$1" < "$2"' _ "$HOOKS/pre-compact.sh" "$IN"
  quiet
}

@test "pre-compact: silent a cwd in no git repo" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  mkdir -p "$BATS_TEST_TMPDIR/plain"
  inp s1 "$BATS_TEST_TMPDIR/plain"
  GIT_CEILING_DIRECTORIES="$BATS_TEST_TMPDIR" hk
  quiet
}

@test "pre-compact: silent a repo with no .tasks folder" {
  inp s1
  hk
  quiet
}

@test "pre-compact: silent a session with no pointer, run marker or map marker" {
  cf_task demo IN_REVIEW; cf_pointer other demo; cf_run other 'yes'; cf_map other m1
  inp s1
  hk
  quiet
}

@test "pre-compact: silent a pointer naming a missing task folder" {
  mkdir -p .tasks; cf_pointer s1 ghost
  inp s1
  hk
  quiet
}

@test "pre-compact: silent a pointer naming a bad slug" {
  cf_task -bad IN_REVIEW; cf_pointer s1 -bad
  inp s1
  hk
  quiet
}

@test "pre-compact: silent a git stub on PATH that exits 1" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  mkdir -p "$BATS_TEST_TMPDIR/stub"
  printf '#!/bin/sh\nexit 1\n' > "$BATS_TEST_TMPDIR/stub/git"; chmod +x "$BATS_TEST_TMPDIR/stub/git"
  inp s1
  PATH="$BATS_TEST_TMPDIR/stub:$PATH" hk
  quiet
}

# ---- calls ----

@test "pre-compact: calls one git and no quorum helper" {
  local plug="$BATS_TEST_TMPDIR/plugin" n
  mkdir -p "$plug/hooks" "$plug/libexec" "$plug/skills/pipeline-laws" "$plug/bin" "$BATS_TEST_TMPDIR/stubs"
  cp "$HOOKS/pre-compact.sh" "$plug/hooks/"; cp "$REPO_ROOT/libexec/compact-note.sh" "$plug/libexec/"
  cp "$SKILL" "$plug/skills/pipeline-laws/SKILL.md"
  export STUB_LOG="$BATS_TEST_TMPDIR/stub.log" GIT_LOG="$BATS_TEST_TMPDIR/git.log"
  for n in "$BIN"/*; do
    n=${n##*/}
    printf '#!/bin/sh\necho "$0 $*" >> "$STUB_LOG"\n' > "$BATS_TEST_TMPDIR/stubs/$n"
    cp "$BATS_TEST_TMPDIR/stubs/$n" "$plug/bin/$n"
    chmod +x "$BATS_TEST_TMPDIR/stubs/$n" "$plug/bin/$n"
  done
  git_shim "$BATS_TEST_TMPDIR/shim"
  cf_task demo IN_REVIEW; cf_pointer s1 demo; cf_run s1 'yes'; cf_map s1 big 'a-one:claimed'
  inp s1
  HK="$plug/hooks/pre-compact.sh" PATH="$BATS_TEST_TMPDIR/shim:$BATS_TEST_TMPDIR/stubs:$PATH" hk
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
  has 'Also keep: a /quorum:run is in progress; its saved settings: yes.' || return 1
  has "Also keep: the map's claimed tickets: a-one.md." || return 1
  [ "$(wc -l < "$GIT_LOG" | tr -d ' ')" -eq 1 ]
  grep -q 'rev-parse' "$GIT_LOG"
  [ ! -s "$STUB_LOG" ]
}

# ---- task ----

@test "pre-compact: task a pointer at IN_REVIEW prints the whole block" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  inp s1
  hk
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
  has "Also keep: Quorum's next step at IN_REVIEW, from the pipeline laws: $(cell IN_REVIEW)" || return 1
  has 'Also keep: the task'"'"'s state lives in .tasks/demo/ (state.md, rd.md, eval.md, plan.md).' || return 1
  one_word
}

@test "pre-compact: task ESCALATED copies the row's whole second cell" {
  cf_task demo ESCALATED; cf_pointer s1 demo
  inp s1
  hk
  [ "$status" -eq 0 ]
  has "Also keep: Quorum's next step at ESCALATED, from the pipeline laws: $(cell ESCALATED)" || return 1
}

@test "pre-compact: task a status the table has no row for prints no row line" {
  cf_task demo NOT-A-STATUS; cf_pointer s1 demo
  inp s1
  hk
  [ "$status" -eq 0 ]
  has 'Also keep: the Quorum task is demo, at status NOT-A-STATUS.' || return 1
  lacks 'next step' || return 1
  one_word
}

@test "pre-compact: task an unreadable state.md reads unknown" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  rm .tasks/demo/state.md; mkdir .tasks/demo/state.md   # a folder: unreadable even for root
  inp s1
  hk
  [ "$status" -eq 0 ]
  has 'Also keep: the Quorum task is demo, at status unknown.' || return 1
  lacks 'next step' || return 1
}

@test "pre-compact: task a status of bad value! reads unknown" {
  cf_task demo 'bad value!'; cf_pointer s1 demo
  inp s1
  hk
  has 'Also keep: the Quorum task is demo, at status unknown.' || return 1
}

@test "pre-compact: task a status line in the body is ignored and a quoted value reads unquoted" {
  cf_task demo X; cf_pointer s1 demo
  printf -- '---\nslug: demo\nstatus: "PLANNING"\n---\n\nstatus: DONE\n' > .tasks/demo/state.md
  inp s1
  hk
  has 'Also keep: the Quorum task is demo, at status PLANNING.' || return 1
  printf -- '---\nslug: demo\n---\n\nstatus: DONE\n' > .tasks/demo/state.md
  hk
  has 'Also keep: the Quorum task is demo, at status unknown.' || return 1
}

@test "pre-compact: task a linked worktree on feat/<slug> prints the branch's task, not the pointer's" {
  cf_task alpha IN_REVIEW; cf_task beta PLANNING; cf_pointer s1 alpha
  git worktree add -q -b feat/beta "$BATS_TEST_TMPDIR/wt"
  inp s1 "$BATS_TEST_TMPDIR/wt"
  hk
  [ "$status" -eq 0 ]
  has 'Also keep: the Quorum task is beta, at status PLANNING.' || return 1
  lacks 'task is alpha' || return 1
}

@test "pre-compact: task a repo whose HEAD has no commit yet prints the task" {
  rm -rf .git; git init -q -b main
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  inp s1
  hk
  [ "$status" -eq 0 ]
  has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
}

@test "pre-compact: task input with no session_id and no cwd falls back to CLAUDE_CODE_SESSION_ID and the current folder" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  printf '%s' '{"hook_event_name":"PreCompact"}' > "$IN"
  CLAUDE_CODE_SESSION_ID=s1 hk
  [ "$status" -eq 0 ]
  has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
}

@test "pre-compact: task input with no cwd falls back to CLAUDE_PROJECT_DIR before the current folder" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  printf '%s' '{"session_id":"s1","hook_event_name":"PreCompact"}' > "$IN"
  mkdir -p "$BATS_TEST_TMPDIR/plain"
  cd "$BATS_TEST_TMPDIR/plain" || return 1
  CLAUDE_PROJECT_DIR="$WORK" hk
  [ "$status" -eq 0 ]
  has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
}

@test "pre-compact: task a CLAUDE_PROJECT_DIR that is a non-git folder above the repo prints the task" {
  nest_repo
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  inp s1 "$WORK"
  CLAUDE_PROJECT_DIR="$PARENT" hk
  [ "$status" -eq 0 ]
  has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
}

@test "pre-compact: task a pointer, run marker and state.md with CRLF line ends print the same block as LF ones" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo; cf_run s1 'until review' 'yes' 'escalated'
  inp s1
  hk
  [ "$status" -eq 0 ]
  lf=$output
  [ -n "$lf" ]
  cf_crlf .tasks/.active-sessions/s1; cf_crlf .tasks/.run-sessions/s1; cf_crlf .tasks/demo/state.md
  hk
  [ "$status" -eq 0 ]
  [ "$output" = "$lf" ]
}

@test "pre-compact: task a cwd with backslashes prints the same block (Windows only)" {
  on_windows || skip "backslash paths arise on Windows only"
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  inp s1
  hk
  lf=$output
  inp s1 "$(cygpath -w "$WORK")"
  hk
  [ "$status" -eq 0 ]
  [ -n "$lf" ]
  [ "$output" = "$lf" ]
}

@test "pre-compact: task a jq that ends each line with CR LF prints the same block" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  inp s1
  hk
  lf=$output
  cr_jq
  PATH="$BATS_TEST_TMPDIR/crshim:$PATH" hk
  [ "$status" -eq 0 ]
  [ -n "$lf" ]
  [ "$output" = "$lf" ]
}

@test "pre-compact: task order: branch, then the pointer outside a worktree, then the run's slug" {
  cf_task alpha IN_REVIEW; cf_task beta PLANNING
  local a='Also keep: the Quorum task is alpha, at status IN_REVIEW.' b='Also keep: the Quorum task is beta, at status PLANNING.'
  # 1: on main, a pointer to alpha and a run marker with slug beta: the pointer wins
  cf_pointer s1 alpha; cf_run s1 'slug beta'
  inp s1; hk
  has "$a" || return 1; lacks "$b" || return 1
  # 2: a linked worktree on branch other, a pointer and nothing else: no task
  cf_pointer s2 alpha
  git worktree add -q -b other "$BATS_TEST_TMPDIR/wt"
  inp s2 "$BATS_TEST_TMPDIR/wt"; hk
  quiet || return 1
  # 3: on feat/missing (no folder), a pointer to alpha: the search goes on
  git checkout -q -b feat/missing
  cf_pointer s3 alpha
  inp s3; hk
  has "$a" || return 1; lacks "$b" || return 1
  # 4: on fix/beta, a pointer to alpha: the branch's task
  git checkout -q -b fix/beta
  cf_pointer s4 alpha
  inp s4; hk
  has "$b" || return 1; lacks "$a" || return 1
}

# ---- run ----

@test "pre-compact: run a marker with a slug and no pointer names the task and the allowed settings only" {
  cf_task demo IN_REVIEW
  cf_run s1 'slug demo' 'stages 3' 'adopted' 'until review' 'yes' 'models opus'
  inp s1
  hk
  [ "$status" -eq 0 ]
  has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
  has 'Also keep: a /quorum:run is in progress; its saved settings: until review; yes; models opus.' || return 1
  lacks 'stages' || return 1; lacks 'adopted' || return 1; lacks '10:00' || return 1; lacks 'slug demo' || return 1
  one_word
}

@test "pre-compact: run a marker with no slug and no pointer prints the run block alone" {
  cf_run s1 'until review' 'yes'
  inp s1
  hk
  [ "$status" -eq 0 ]
  has 'Also keep: a /quorum:run is in progress; its saved settings: until review; yes.' || return 1
  lacks 'the Quorum task is' || return 1
  one_word
}

@test "pre-compact: run a marker with no settings says so, and escalated says the run stopped" {
  cf_run s1 'escalated'
  inp s1
  hk
  has 'Also keep: a /quorum:run is in progress; it has no saved settings.' || return 1
  has 'Also keep: the run stopped on an escalated task.' || return 1
}

@test "pre-compact: run every marker line kind, LF and CRLF, keeps the six settings" {
  cf_task demo IN_REVIEW
  cf_run s1 'slug demo' 'stages 3' 'adopted' 'carried' 'escalated' 'until review' 'yes' 'research' 'no-research' \
    'deep-research' 'models opus'
  inp s1
  local row
  for row in LF CRLF; do
    if [ "$row" = CRLF ]; then cf_crlf .tasks/.run-sessions/s1; fi
    hk
    [ "$status" -eq 0 ] || return 1
    has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
    has 'Also keep: a /quorum:run is in progress; its saved settings: until review; yes; research; no-research; deep-research; models opus.' || return 1
    has 'Also keep: the run stopped on an escalated task.' || return 1
  done
}

# ---- map ----

@test "pre-compact: map claimed tickets are named in byte order, LF and CRLF" {
  cf_map s1 big 'ax:claimed' 'Bx:claimed' 'cx:resolved'
  inp s1
  hk
  [ "$status" -eq 0 ]
  has 'Also keep: this session works on the Quorum map big; its files live in .tasks/map-big/.' || return 1
  has "Also keep: the map's claimed tickets: Bx.md, ax.md." || return 1
  lacks 'cx' || return 1
  one_word
  # a third claimed ticket with CRLF line ends
  cf_map s1 big 'ax:claimed' 'Bx:claimed' 'cx:resolved' 'dx:claimed'
  cf_crlf .tasks/map-big/tickets/dx.md
  hk
  has "Also keep: the map's claimed tickets: Bx.md, ax.md, dx.md." || return 1
}

@test "pre-compact: map claimed tickets stay in byte order under a collating locale" {
  local loc
  loc=$(locale -a 2>/dev/null | grep -i -m1 '^en_US\.utf-\?8$') || skip "no en_US UTF-8 locale"
  cf_map s1 big 'ax:claimed' 'Bx:claimed'
  inp s1
  LC_ALL=$loc hk
  [ "$status" -eq 0 ]
  has "Also keep: the map's claimed tickets: Bx.md, ax.md." || return 1
}

@test "pre-compact: map a map with no tickets folder prints the block without a ticket list" {
  cf_map s1 big
  inp s1
  hk
  [ "$status" -eq 0 ]
  has 'Also keep: this session works on the Quorum map big; its files live in .tasks/map-big/.' || return 1
  lacks 'claimed tickets' || return 1
  one_word
}

@test "pre-compact: map a marker whose map folder is missing prints nothing" {
  mkdir -p .tasks/.map-sessions; printf 'gone\n' > .tasks/.map-sessions/s1
  inp s1
  hk
  quiet
}

@test "pre-compact: map a marker whose line 1 is Bad/Map prints nothing" {
  mkdir -p .tasks/.map-sessions .tasks/map-Bad/Map; printf 'Bad/Map\n' > .tasks/.map-sessions/s1
  inp s1
  hk
  quiet
}

@test "pre-compact: map a pointer and a map marker print both blocks, task first, with one word for word line" {
  cf_task demo IN_REVIEW; cf_pointer s1 demo; cf_map s1 big 'ax:claimed'
  inp s1
  hk
  [ "$status" -eq 0 ]
  t=$(printf '%s\n' "$output" | grep -n 'the Quorum task is' | head -n 1 | cut -d: -f1)
  m=$(printf '%s\n' "$output" | grep -n 'the Quorum map' | head -n 1 | cut -d: -f1)
  [ -n "$t" ] && [ -n "$m" ] && [ "$t" -lt "$m" ]
  one_word
}

# ---- cap ----

@test "pre-compact: cap a task, a long run and 300 claimed tickets stay under 10,000 characters" {
  local i names=() long
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  long=$(awk 'BEGIN { for (i = 0; i < 12000; i++) printf "m" }')
  cf_run s1 'until review' 'yes' 'research' 'no-research' 'deep-research' "models $long"
  for i in $(seq 0 299); do names+=("$(printf 'ticket-%03d-%s' "$i" "$(printf '%048d' 0)"):claimed"); done
  cf_map s1 big "${names[@]}"
  inp s1
  hk
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ "${#output}" -lt 10000 ]
  has 'Also keep: the Quorum task is demo, at status IN_REVIEW.' || return 1
  printf '%s\n' "$output" | grep -q 'ticket-000-0*\.md, ticket-001-' || return 1
  printf '%s\n' "$output" | grep -q 'ticket-019-0*\.md and 280 more\.' || return 1
  lacks 'ticket-020' || return 1
  [ "$(printf '%s\n' "$output" | grep 'saved settings' | awk '{ print length($0) }')" -lt 1100 ]
  one_word
}

@test "pre-compact: cap a pipeline-laws row over 10,000 characters stays under 10,000" {
  local plug="$BATS_TEST_TMPDIR/plugin"
  mkdir -p "$plug/hooks" "$plug/libexec" "$plug/skills/pipeline-laws"
  cp "$HOOKS/pre-compact.sh" "$plug/hooks/"; cp "$REPO_ROOT/libexec/compact-note.sh" "$plug/libexec/"
  awk 'BEGIN { for (i = 0; i < 12000; i++) pad = pad "x" } /^\| `IN_REVIEW` \|/ { print "| `IN_REVIEW` | " pad " |"; next } { print }' \
    "$SKILL" > "$plug/skills/pipeline-laws/SKILL.md"
  cf_task demo IN_REVIEW; cf_pointer s1 demo
  inp s1
  HK="$plug/hooks/pre-compact.sh" hk
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  [ "${#output}" -lt 10000 ]
}

# ---- a subagent's own compaction ----

# Fails if a subagent's compaction gets the main session's lines, which would tell the builder to start the next stage.
@test "pre-compact: a builder keeps what its report needs, and another agent gets nothing" {
  cf_task demo BUILDING; cf_pointer s1 demo; cf_run s1 'yes'
  inp s1
  jq '. + {agent_id: "a1", agent_type: "quorum:builder"}' "$IN" > "$IN.b" && mv "$IN.b" "$IN"
  hk
  [ "$status" -eq 0 ]
  printf '%s\n' "$output" | grep -qF 'failing run' || return 1
  lacks '/quorum:' || return 1
  jq '.agent_type = "quorum:planner"' "$IN" > "$IN.b" && mv "$IN.b" "$IN"
  hk
  quiet
}
