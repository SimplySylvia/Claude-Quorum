#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() {
  make_repo
  "$BIN/quorum-map" --map billing init "Usage billing" >/dev/null
}
teardown() { cleanup_repo; }
qm() { "$BIN/quorum-map" --map billing "$@"; }
destination() {
  python3 - "$1" <<'PY'
import sys
p = ".tasks/map-billing/map.md"; s = open(p).read()
s = s.replace("## Notes", sys.argv[1] + "\n\n## Notes", 1); open(p, "w").write(s)
PY
}

@test "init writes map.md from the template, once" {
  [ -f .tasks/map-billing/map.md ]
  grep -qx '# Map: Usage billing' .tasks/map-billing/map.md
  for h in Destination Notes "Decisions so far" "Not yet specified" "Out of scope"; do grep -qx "## $h" .tasks/map-billing/map.md; done
  run "$BIN/quorum-map" --map billing init; [ "$status" -eq 2 ]
  run "$BIN/quorum-map" --map Bad_Slug init; [ "$status" -eq 2 ]
}

@test "new numbers tickets in order, and only the four types are allowed" {
  [ "$(qm new grilling "Who pays?" "Which account is billed?")" = 01 ]
  [ "$(qm new research "Metering options" "What can count API calls?\nWith what delay?")" = 02 ]
  run qm new build "Build it" "no"; [ "$status" -eq 2 ]
  [ -f .tasks/map-billing/tickets/01-who-pays.md ]
  grep -qx 'Type: research' .tasks/map-billing/tickets/02-metering-options.md
  grep -qx 'With what delay?' .tasks/map-billing/tickets/02-metering-options.md
  [ "$(qm tickets | cut -f1-4 | tr '\t\n' ' |')" = "01 grilling open -|02 research open -|" ]
}

@test "the frontier is the open tickets whose blockers are all closed, and block refuses cycles" {
  qm new grilling A "a?" >/dev/null; qm new grilling B "b?" >/dev/null; qm new research C "c?" >/dev/null
  qm block 2 1
  qm block 3 2 1
  grep -qx 'Blocked by: 01, 02' .tasks/map-billing/tickets/03-c.md
  [ "$(qm frontier)" = 01 ]
  run qm block 1 3; [ "$status" -eq 2 ]; [[ "$output" == *cycle* ]]
  run qm block 2 2; [ "$status" -eq 2 ]
  run qm block 2 9; [ "$status" -eq 2 ]
  [ "$(qm downstream 1 | tr '\n' ' ')" = "02 03 " ]
}

@test "a claim comes first, only the user answers a grilling ticket, and the answer lands in the map" {
  qm new grilling "Who pays" "Which account is billed?" >/dev/null
  qm new research "Metering" "What counts calls?" >/dev/null
  qm block 2 1
  run qm resolve 1 user "the team" "The team's owner."; [ "$status" -eq 2 ]; [[ "$output" == *"claim it"* ]]
  run qm claim 2; [ "$status" -eq 2 ]
  qm claim 1
  [ -z "$(qm frontier)" ]
  run qm resolve 1 agent "the team" "x"; [ "$status" -eq 2 ]; [[ "$output" == *"only the user"* ]]
  qm resolve 1 user "the team's owner is billed" "The team's owner, monthly."
  grep -qx 'Status: resolved' .tasks/map-billing/tickets/01-who-pays.md
  grep -qx 'Answered by: user' .tasks/map-billing/tickets/01-who-pays.md
  grep -qx "The team's owner, monthly." .tasks/map-billing/tickets/01-who-pays.md
  grep -qF -- "- [Who pays](tickets/01-who-pays.md): the team's owner is billed" .tasks/map-billing/map.md
  [ "$(qm frontier)" = 02 ]
  qm claim 2; qm release 2; [ "$(qm frontier)" = 02 ]
  run qm cleared; [ "$status" -eq 1 ]
  qm claim 2; printf 'A gateway log.\n' | qm resolve 2 agent "count at the gateway"
  qm cleared
}

@test "rule-out lists a ticket under Out of scope and unblocks what waited on it; reopen undoes a decision" {
  qm new grilling A "a?" >/dev/null; qm new grilling B "b?" >/dev/null; qm new grilling C "c?" >/dev/null
  qm block 2 1; qm block 3 2
  qm rule-out 1 "refunds are a later effort"
  grep -qF -- "- [A](tickets/01-a.md): refunds are a later effort" .tasks/map-billing/map.md
  [ "$(qm frontier)" = 02 ]
  qm claim 2; qm resolve 2 user "yes" "Yes."
  qm claim 3; qm resolve 3 user "no" "No."
  run qm reopen 2 "the owner changed their mind"
  [ "$status" -eq 0 ]; [ "$output" = "$(printf '03\tC')" ]
  grep -qx 'Status: open' .tasks/map-billing/tickets/02-b.md
  grep -q '^## Earlier answer (reopened .*: the owner changed their mind)$' .tasks/map-billing/tickets/02-b.md
  ! grep -qF '(tickets/02-b.md)' .tasks/map-billing/map.md || false
}

@test "check reports an empty destination, a broken ticket, and a decision missing from the map" {
  qm new grilling A "a?" >/dev/null
  run qm check; [ "$status" -eq 1 ]; [[ "$output" == *"Destination is empty"* ]]
  destination "Teams are billed monthly for API calls."
  qm check
  printf '# Z\n\nType: build\nBlocked by: 07\nStatus: open\n\n## Question\n\n' > .tasks/map-billing/tickets/02-z.md
  sed -i.bak 's/^Status: open$/Status: resolved/' .tasks/map-billing/tickets/01-a.md && rm .tasks/map-billing/tickets/01-a.md.bak
  run qm check; [ "$status" -eq 1 ]
  [[ "$output" == *'02-z.md: Type "build"'* ]]
  [[ "$output" == *"02-z.md: waits on ticket 07, which doesn't exist"* ]]
  [[ "$output" == *"02-z.md: no question"* ]]
  [[ "$output" == *'01-a.md: resolved, with no "## Answer"'* ]]
  [[ "$output" == *"01-a.md: resolved, but not in map.md's Decisions so far"* ]]
  [[ "$output" == *'01-a.md: a grilling ticket resolved with "Answered by: nobody"'* ]]
}

@test "tasks.md: decisions prints what a task cites, and tasks wait for their blockers to merge" {
  destination "Teams are billed monthly for API calls."
  qm new grilling "Who pays" "Who?" >/dev/null; qm claim 1; qm resolve 1 user "the owner" "The owner."
  qm new research "Metering" "How?" >/dev/null; qm claim 2; qm resolve 2 agent "the gateway" "At the gateway."
  qm rule-out "$(qm new grilling Refunds "r?")" "a later effort"
  cat > .tasks/map-billing/tasks.md <<'MD'
# Tasks: Usage billing

1. Count API calls per team at the gateway · tier: MEDIUM · blocked by: none · decisions: 02
2. Bill each team's owner monthly · tier: HIGH · blocked by: 1 · decisions: 01, 02
MD
  qm check
  run qm decisions 1
  [[ "$output" == *"task 1: Count API calls per team at the gateway"* ]]
  [[ "$output" == *"Teams are billed monthly for API calls."* ]]
  [[ "$output" == *"a later effort"* ]]
  [[ "$output" == *"### 02: Metering"* ]]; [[ "$output" == *"Answer (agent):"* ]]
  [[ "$output" != *"### 01: Who pays"* ]]
  [ "$(qm tasks | cut -f1-4 | tr '\t\n' ' |')" = "1 ready - -|2 blocked - 1|" ]
  [ "$(qm next-task)" = 1 ]

  # Task 1 starts, builds on its branch, and merges.
  "$BIN/quorum-state" --task meter init MEDIUM BUILDING
  "$BIN/quorum-state" --task meter set map billing
  "$BIN/quorum-state" --task meter set map_task 1
  "$BIN/quorum-state" --task meter set base_sha "$(git rev-parse HEAD)"
  [ "$(qm tasks | cut -f1-3 | head -n 1 | tr '\t' ' ')" = "1 BUILDING meter" ]
  run qm next-task; [ "$status" -eq 1 ]
  git checkout -q -b feat/meter
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m meter
  git checkout -q main && git merge -q --ff-only feat/meter
  "$BIN/quorum-branch" is-merged meter
  [ "$(qm tasks | cut -f1-3 | tr '\t\n' ' |')" = "1 merged meter|2 ready -|" ]
  [ "$(qm next-task)" = 2 ]

  printf '3. Nothing · tier: SOME · blocked by: 4 · decisions: 09\n' >> .tasks/map-billing/tasks.md
  run qm check; [ "$status" -eq 1 ]
  [[ "$output" == *'task 3 has no "tier: LOW|MEDIUM|HIGH"'* ]]
  [[ "$output" == *"task 3 waits on task 4, which doesn't exist"* ]]
  [[ "$output" == *"cites decision 09"* ]]
}

@test "list counts each map's tickets, and enter needs a real map" {
  qm new grilling A "a?" >/dev/null; qm new grilling B "b?" >/dev/null; qm block 2 1
  [ "$("$BIN/quorum-map" list)" = "$(printf 'billing\t2\t0\t1')" ]
  run "$BIN/quorum-map" enter s1 nope; [ "$status" -eq 2 ]
  "$BIN/quorum-map" enter s1 billing
  [ "$(cat .tasks/.map-sessions/s1)" = billing ]
  "$BIN/quorum-map" leave s1; [ ! -e .tasks/.map-sessions/s1 ]
}

@test "new refuses a 100th ticket" {
  printf '# Last\n\nType: grilling\nBlocked by: none\nStatus: open\n\n## Question\n\nq?\n' > .tasks/map-billing/tickets/99-last.md
  run qm new grilling "One more" "q?"; [ "$status" -eq 2 ]
  [[ "$output" == *"99 tickets"* ]]
  [ "$(ls .tasks/map-billing/tickets | wc -l | tr -d ' ')" = 1 ]
}

@test "sessions lists each map session with its map and when it started" {
  [ -z "$("$BIN/quorum-map" sessions)" ]
  "$BIN/quorum-map" enter s1 billing
  run "$BIN/quorum-map" sessions; [ "$status" -eq 0 ]
  [[ "$output" =~ ^s1$'\t'billing$'\t'[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}$ ]]
  "$BIN/quorum-map" leave s1
  [ -z "$("$BIN/quorum-map" sessions)" ]
}

@test "merged: a stored MERGED task reads merged and unblocks its dependants" {
  cat > .tasks/map-billing/tasks.md <<'MD'
# Tasks: Usage billing

1. Count API calls per team at the gateway · tier: MEDIUM · blocked by: none · decisions: 02
2. Bill each team's owner monthly · tier: HIGH · blocked by: 1 · decisions: 01, 02
MD
  "$BIN/quorum-state" --task meter init MEDIUM BUILDING
  "$BIN/quorum-state" --task meter set map billing
  "$BIN/quorum-state" --task meter set map_task 1
  sed -i.bak 's/^status: .*/status: MERGED/' .tasks/meter/state.md; rm -f .tasks/meter/state.md.bak
  [ "$(qm tasks | cut -f1-3 | tr '\t\n' ' |')" = "1 merged meter|2 ready -|" ]
  [ "$(qm next-task)" = 2 ]
}

# counting_bin: a copy of the plugin's bin/ and libexec/ under $BATS_TEST_TMPDIR/plug whose quorum-state logs each
# call's arguments, one line per call, to $BATS_TEST_TMPDIR/calls, then runs the real one. With INDEX_FAILS set, its
# index fails.
counting_bin() {
  local p=$BATS_TEST_TMPDIR/plug
  mkdir -p "$p"
  cp -R "$BIN" "$p/bin"; cp -R "$REPO_ROOT/libexec" "$p/libexec"
  mv "$p/bin/quorum-state" "$p/bin/quorum-state.real"
  cat > "$p/bin/quorum-state" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CALLS"
if [ -n "${INDEX_FAILS:-}" ] && [ "${1:-}" = index ]; then echo "quorum-state: index: broken" >&2; exit 1; fi
exec "${0%/*}/quorum-state.real" "$@"
SH
  chmod +x "$p/bin/quorum-state"
  export CALLS=$BATS_TEST_TMPDIR/calls
  : > "$CALLS"
}
two_tasks() {
  cat > .tasks/map-billing/tasks.md <<'MD'
# Tasks: Usage billing

1. Count API calls per team at the gateway · tier: MEDIUM · blocked by: none · decisions: 02
2. Bill each team's owner monthly · tier: HIGH · blocked by: 1 · decisions: 01, 02
MD
}

@test "tasks: reads every task's state once, so the number of quorum-state calls doesn't grow with other task folders" {
  two_tasks
  "$BIN/quorum-state" --task meter init MEDIUM BUILDING
  "$BIN/quorum-state" --task meter set map billing
  "$BIN/quorum-state" --task meter set map_task 1
  counting_bin
  qm2() { "$BATS_TEST_TMPDIR/plug/bin/quorum-map" --map billing "$@"; }
  [ "$(qm2 tasks | cut -f1-3 | tr '\t\n' ' |')" = "1 BUILDING meter|2 blocked -|" ]
  few=$(wc -l < "$CALLS")
  [ "$(grep -cx index "$CALLS")" -eq 1 ]
  # 30 more tasks, none of them this map's: the same calls as before.
  for i in $(seq 1 30); do mkdir -p ".tasks/old-$i"; printf -- '---\nstatus: MERGED\nrisk: LOW\n---\n' > ".tasks/old-$i/state.md"; done
  : > "$CALLS"
  [ "$(qm2 tasks | cut -f1-3 | tr '\t\n' ' |')" = "1 BUILDING meter|2 blocked -|" ]
  [ "$(wc -l < "$CALLS")" -eq "$few" ]
  [ "$(grep -cx index "$CALLS")" -eq 1 ]
  # next-task reads the index once too.
  : > "$CALLS"
  run qm2 next-task; [ "$status" -eq 1 ]
  [ "$(grep -cx index "$CALLS")" -eq 1 ]
}

@test "tasks: a stored MERGED task asks no merge check, and the first folder for a map task is the one it reads" {
  two_tasks
  for s in meter meter-again; do
    "$BIN/quorum-state" --task "$s" init MEDIUM BUILDING
    "$BIN/quorum-state" --task "$s" set map billing
    "$BIN/quorum-state" --task "$s" set map_task 1
  done
  sed -i.bak 's/^status: .*/status: MERGED/' .tasks/meter/state.md; rm -f .tasks/meter/state.md.bak
  # Another map's task 2 is not this map's task 2.
  "$BIN/quorum-state" --task other init LOW PLANNING
  "$BIN/quorum-state" --task other set map payroll
  "$BIN/quorum-state" --task other set map_task 2
  counting_bin
  out=$("$BATS_TEST_TMPDIR/plug/bin/quorum-map" --map billing tasks | cut -f1-3 | tr '\t\n' ' |')
  [ "$out" = "1 merged meter|2 ready -|" ]
  # The only quorum-state call is the index: a MERGED task needs no is-merged, which would read its state.
  [ "$(cat "$CALLS")" = index ]
}

@test "tasks: a started task with no status shows an empty state, and a failed index stops with one line" {
  two_tasks
  mkdir -p .tasks/meter
  printf -- '---\nmap: billing\nmap_task: 1\n---\n' > .tasks/meter/state.md
  [ "$(qm tasks | head -n 1 | cut -f1-3)" = "$(printf '1\t\tmeter')" ]
  counting_bin
  run --separate-stderr env INDEX_FAILS=1 "$BATS_TEST_TMPDIR/plug/bin/quorum-map" --map billing tasks
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [[ "$stderr" == *"index: broken"* ]]
  [[ "$stderr" == *"quorum-map: cannot read the tasks' states (quorum-state index failed)"* ]]
  run --separate-stderr env INDEX_FAILS=1 "$BATS_TEST_TMPDIR/plug/bin/quorum-map" --map billing next-task
  [ "$status" -ne 0 ]
  [ -z "$output" ]
}

# enter's fallback adoption after a clear: old-1 was cleared with a pointer, and new-1's transcript names old-1
# (clear_fixture). Above the repo, only the moved pointer makes the repo the root, so enter must resolve it again.
@test "enter adopts above the repo and writes the marker in the repo" {
  nest_repo
  mkdir -p .tasks/.active-sessions; printf 'demo\n' > .tasks/.active-sessions/old-1
  clear_fixture "$PARENT"
  run --separate-stderr env CLAUDE_PROJECT_DIR="$PARENT" CLAUDE_CODE_SESSION_ID=new-1 "$BIN/quorum-map" enter new-1 billing
  [ "$status" -eq 0 ]
  [[ "$stderr" == "Chat cleared · demo found when you ran /quorum:map"$'\n'* ]]
  [ "$(cat .tasks/.map-sessions/new-1)" = billing ]
  [ ! -e .tasks/.active-sessions/old-1 ]
  [ -f .tasks/.active-sessions/new-1 ]
  [ ! -e "$PARENT/.tasks" ]
}

@test "enter refused adopts nothing" {
  mkdir -p .tasks/.active-sessions; printf 'demo\n' > .tasks/.active-sessions/old-1
  clear_fixture
  run --separate-stderr env CLAUDE_CODE_SESSION_ID=new-1 "$BIN/quorum-map" enter new-1 Bad/Slug
  [ "$status" -eq 2 ]
  [[ "$stderr" != *"found by"* ]]
  [ -f .tasks/.active-sessions/old-1 ]
  [ ! -e .tasks/.active-sessions/new-1 ]
  [ ! -e .tasks/.map-sessions/new-1 ]
}

@test "tasks: a started task is found in a long index, where a pipe into awk would break" {
  printf '1. Add billing · tier: LOW · blocked by: none · decisions: none\n' > .tasks/map-billing/tasks.md
  # a copy of bin/ whose quorum-state index lists 20,000 started tasks, the one asked for first
  mkdir copy; cp -R "$BIN" "$BIN/../libexec" copy/
  cat > copy/bin/quorum-state <<'SH'
#!/usr/bin/env bash
awk 'BEGIN { for (i = 1; i <= 20000; i++) print "task-" i "\t-\tbilling\t" i "\tMERGED" }'
SH
  run copy/bin/quorum-map --map billing tasks
  [ "$status" -eq 0 ]
  [ "$(printf '%s\n' "$output" | cut -f1-3 | tr '\t' ' ')" = "1 merged task-1" ]
}

# ---- Task claims

three_ready() {
  printf '1. One · tier: LOW · blocked by: none · decisions: none\n2. Two · tier: LOW · blocked by: none · decisions: none\n3. Three · tier: LOW · blocked by: 1 · decisions: none\n' > .tasks/map-billing/tasks.md
}

@test "take-task: each session gets its own task, the same one when it asks again, and exit 1 when none is left" {
  three_ready
  [ "$(qm take-task s1)" = 1 ]
  [ "$(qm take-task s2)" = 2 ]
  [ "$(qm take-task s1)" = 1 ]
  [ "$(qm tasks | cut -f1-3 | tr '\t\n' ' |')" = "1 claimed -|2 claimed -|3 blocked -|" ]
  run qm take-task s3;  [ "$status" -eq 1 ]; [ -z "$output" ]
  run qm next-task;     [ "$status" -eq 1 ]
  run qm take-task '../x'; [ "$status" -eq 2 ]
}

@test "take-task: sessions that ask at the same moment never get the same task" {
  for i in 1 2 3 4 5 6; do printf '%s. Task %s · tier: LOW · blocked by: none · decisions: none\n' "$i" "$i"; done > .tasks/map-billing/tasks.md
  for i in 1 2 3 4 5 6; do qm take-task "s$i" > "got.$i" & done
  wait
  [ "$(cat got.* | sort -n | tr '\n' ' ')" = "1 2 3 4 5 6 " ]
}

@test "take-task: one session gets a task even where mkdir succeeds on a folder another process just made" {
  # uutils coreutils' mkdir, Ubuntu 26.04's: it reports success when the folder turns up meanwhile. Here it always does.
  mkdir fake; printf '#!/bin/sh\n/bin/mkdir -p "$@"\n' > fake/mkdir; chmod +x fake/mkdir
  for i in 1 2 3 4 5 6; do printf '%s. Task %s · tier: LOW · blocked by: none · decisions: none\n' "$i" "$i"; done > .tasks/map-billing/tasks.md
  for i in 1 2 3 4 5 6; do PATH="$PWD/fake:$PATH" qm take-task "s$i" > "got.$i" & done
  wait
  [ "$(cat got.* | sort -n | tr '\n' ' ')" = "1 2 3 4 5 6 " ]
}

@test "take-task: of sessions that find the same old claim at the same moment, one gets the task" {
  printf '1. One · tier: LOW · blocked by: none · decisions: none\n' > .tasks/map-billing/tasks.md
  qm claim-task 1 gone
  touch -t 202001010000 .tasks/map-billing/claims/1/session
  for i in 1 2 3 4 5 6; do { qm take-task "s$i" || true; } > "got.$i" & done
  wait
  [ "$(cat got.*)" = 1 ]
}

@test "claim-task: exit 3 names the session that holds it, and a blocked or missing task is refused" {
  three_ready
  qm claim-task 2 s1
  qm claim-task 2 s1
  run --separate-stderr qm claim-task 2 s2
  [ "$status" -eq 3 ]; [[ "$stderr" == *"session s1 already took task 2"* ]]
  run --separate-stderr qm claim-task 3 s2
  [ "$status" -eq 1 ]; [[ "$stderr" == *"task 3 isn't ready: blocked"* ]]
  run qm claim-task 9 s2; [ "$status" -eq 2 ]
}

@test "release-task gives back only the session's own claim, and unclaim gives back all of them" {
  three_ready
  qm claim-task 1 s1; qm claim-task 2 s1
  qm release-task 1 s2
  [ "$(qm tasks | head -n 1 | cut -f2)" = claimed ]
  qm release-task 1 s1
  [ "$(qm next-task)" = 1 ]
  qm claim-task 1 s2
  "$BIN/quorum-map" unclaim s1
  [ "$(qm tasks | cut -f1-2 | tr '\t\n' ' |')" = "1 claimed|2 ready|3 blocked|" ]
}

@test "a claim more than a day old no longer counts, and the next session takes it over" {
  three_ready
  qm claim-task 1 s1
  touch -t 202001010000 .tasks/map-billing/claims/1/session
  [ "$(qm next-task)" = 1 ]
  [ "$(qm take-task s2)" = 1 ]
  [ "$(cat .tasks/map-billing/claims/1/session)" = s2 ]
}

@test "a started task shows its status, not the claim that came before it" {
  three_ready
  qm claim-task 1 s1
  mkdir -p .tasks/one
  printf -- '---\nmap: billing\nmap_task: 1\nstatus: PLANNING\n---\n' > .tasks/one/state.md
  [ "$(qm tasks | head -n 1 | cut -f1-3)" = "$(printf '1\tPLANNING\tone')" ]
}

@test "a clear hands the session's claims to the session that follows it" {
  three_ready
  qm claim-task 2 old-1
  mkdir -p .tasks/.run-sessions; printf '2026-12-01 10:00\n' > .tasks/.run-sessions/old-1
  clear_fixture
  CLAUDE_CODE_SESSION_ID=new-1 "$BIN/quorum-map" enter new-1 billing 2>/dev/null
  [ "$(qm take-task new-1)" = 2 ]
}

# ---- a task built on a finished one that hasn't merged

# state N SLUG STATUS [BASE]: map task N started as SLUG, with a branch of its own.
started_as() {
  mkdir -p ".tasks/$2"
  printf -- '---\nslug: %s\nmap: billing\nmap_task: %s\n%sstatus: %s\n---\n' "$2" "$1" "${4:+base_task: $4
}" "$3" > ".tasks/$2/state.md"
  git branch -f "feat/$2"
}
chain_map() {
  printf '1. One · tier: LOW · blocked by: none · decisions: none\n2. Two · tier: LOW · blocked by: 1 · decisions: none\n3. Three · tier: LOW · blocked by: 1, 2 · decisions: none\n4. Four · tier: LOW · blocked by: 3 · decisions: none\n5. Five · tier: LOW · blocked by: 1, 6 · decisions: none\n6. Six · tier: LOW · blocked by: none · decisions: none\n' > .tasks/map-billing/tasks.md
}

@test "take-task --stack: a blocked task is built on the finished one it waits on, and only when nothing is ready" {
  chain_map
  started_as 1 one BUILDING; started_as 6 six BUILDING
  run qm take-task s1 --stack; [ "$status" -eq 1 ]; [ -z "$output" ]
  started_as 1 one AWAITING-HUMAN
  run qm take-task s1; [ "$status" -eq 1 ]
  [ "$(qm take-task s1 --stack)" = "$(printf '2\tone')" ]
  # Another session finds it taken, and nothing else can start: 5 also waits on six, which isn't finished.
  run qm take-task s2 --stack; [ "$status" -eq 1 ]; [ -z "$output" ]
  # Both of 5's are finished, but neither is built on the other, so no one branch has the code of both.
  started_as 6 six READY
  run qm base-task 5; [ "$status" -eq 1 ]
  run qm take-task s1 --other; [ "$status" -eq 2 ]
}

@test "take-task --stack: at most three unmerged tasks stand on each other" {
  chain_map
  started_as 1 one READY; started_as 2 two READY one; started_as 6 six BUILDING
  [ "$(qm base-task 3)" = two ]
  run --separate-stderr qm claim-task 3 s1; [ "$status" -eq 1 ]
  [ "$(qm claim-task 3 s1 --stack)" = two ]
  run qm claim-task 3 s2 --stack; [ "$status" -eq 3 ]
  started_as 3 three READY two
  run qm base-task 4; [ "$status" -eq 1 ]
  # The lowest one merged: there is room for one more.
  sed -i.bak 's/^status: READY/status: MERGED/' .tasks/one/state.md
  [ "$(qm base-task 4)" = three ]
}
