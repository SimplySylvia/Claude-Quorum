#!/usr/bin/env bats
load ../helpers

setup() {
  make_repo
  export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
  mkdir -p src/Auth src/ui
  echo a > src/Auth/login.ts; echo b > src/ui/label.ts; echo c > src/ui/menu.ts
  git add -A; git commit -qm files
  BASE=$(git rev-parse HEAD)
}
teardown() { cleanup_repo; }
qr() { "$BIN/quorum-risky" "$@"; }

@test "with no approved list, check and list exit 3, so nothing counts as not risky" {
  run qr check src/ui/label.ts; [ "$status" -eq 3 ]
  run qr list;                  [ "$status" -eq 3 ]
  mkdir -p .claude; echo '{"risky_paths": []}' > .claude/quorum.json
  run qr check src/ui/label.ts; [ "$status" -eq 3 ]
}

@test "approve saves the list beside the user's other keys, and list prints it" {
  mkdir -p .claude; echo '{"protected_paths": "Makefile"}' > .claude/quorum.json
  qr approve '*auth*' 'db/*'
  [ "$(jq -c . .claude/quorum.json)" = '{"protected_paths":"Makefile","risky_paths":["*auth*","db/*"]}' ]
  run qr list; [ "$output" = $'*auth*\ndb/*' ]
  run qr approve;       [ "$status" -eq 2 ]
  run qr approve 'a b'; [ "$status" -eq 2 ]
  [ "$(ls .claude)" = quorum.json ]
}

@test "check names each risky path with its glob, in any folder and any case" {
  qr approve '*auth*' 'db/*'
  run qr check src/ui/label.ts src/db/x.ts; [ "$status" -eq 0 ]; [ -z "$output" ]
  run qr check src/ui/label.ts src/Auth/login.ts db/a/b.txt
  [ "$status" -eq 1 ]
  [ "$output" = $'src/Auth/login.ts\t*auth*\ndb/a/b.txt\tdb/*' ]
}

@test "check --since sees committed, uncommitted, new, deleted and moved files, from any folder" {
  qr approve '*auth*' '.claude/*'
  run qr check --since "$BASE"; [ "$status" -eq 0 ]
  git add -A; git commit -qm list; BASE=$(git rev-parse HEAD)
  echo x >> src/ui/label.ts; git commit -qam label
  run qr check --since "$BASE"; [ "$status" -eq 0 ]
  git mv src/Auth/login.ts src/ui/enter.ts; git commit -qm move
  cd src/ui
  run qr check --since "$BASE"; [ "$status" -eq 1 ]; [[ "$output" == "src/Auth/login.ts"* ]]
  cd ../..; git reset -q --hard "$BASE"
  mkdir lib; echo n > lib/authz.ts
  run qr check --since "$BASE"; [ "$status" -eq 1 ]; [[ "$output" == "lib/authz.ts"* ]]
}

@test "a failure is never read as not risky" {
  qr approve '*auth*'
  run qr check --since nosuchcommit;  [ "$status" -eq 2 ]
  run qr check;                       [ "$status" -eq 2 ]
  echo '{"risky_paths": "auth"}' > .claude/quorum.json
  run qr check src/ui/label.ts;       [ "$status" -eq 2 ]
  echo 'not json' > .claude/quorum.json
  run qr check src/ui/label.ts;       [ "$status" -eq 2 ]
}

@test "propose lists each glob with how many files it matches and one of them" {
  run qr propose
  [ "$status" -eq 0 ]
  [[ "$output" == *$'*auth*\t1\tsrc/Auth/login.ts'* ]]
  [[ "$output" == *$'*payment*\t0\t-'* ]]
  [ ! -e .claude/quorum.json ]
}
