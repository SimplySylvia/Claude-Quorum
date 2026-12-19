#!/usr/bin/env bats
load ../helpers

# assets/src/bats-linux.sh runs in a throwaway repo holding a copy of it, run-bats.sh and the Dockerfile. $FAKE holds
# a fake docker, which logs each call to $DOCKER_LOG and, for `run`, the names in the tar stream it is sent to
# $TAR_LIST (and the stream itself to $TAR_FILE); `version` prints the engine's OS from $DOCKER_OS, or fails when $DOCKER_DOWN exists, and `image inspect`
# fails when $NO_IMAGE does. A fake bats logs its
# arguments to $BATS_LOG, so a native run shows up there, and prints an empty TAP plan. A fake parallel that isn't GNU
# parallel keeps run-bats.sh from adding --jobs on a machine that has GNU parallel (GitHub's Ubuntu runners do).
setup() {
  unset BATS_LINUX
  make_repo
  mkdir -p assets/src tests
  cp "$REPO_ROOT/assets/src/bats-linux.sh" "$REPO_ROOT/assets/src/run-bats.sh" \
     "$REPO_ROOT/assets/src/bats-linux.Dockerfile" assets/src/
  FAKE="$BATS_TEST_TMPDIR/fake"
  mkdir -p "$FAKE"
  DOCKER_LOG="$BATS_TEST_TMPDIR/docker.log" TAR_LIST="$BATS_TEST_TMPDIR/tar.list" BATS_LOG="$BATS_TEST_TMPDIR/bats.log"
  TAR_FILE="$BATS_TEST_TMPDIR/tree.tar"
  DOCKER_DOWN="$BATS_TEST_TMPDIR/down" NO_IMAGE="$BATS_TEST_TMPDIR/noimage" DOCKER_OS="$BATS_TEST_TMPDIR/os"
  echo linux > "$DOCKER_OS"
  cat > "$FAKE/docker" <<FAKE
#!/bin/sh
echo "\$*" >> "$DOCKER_LOG"
case "\$1" in
  version) [ ! -e "$DOCKER_DOWN" ] && cat "$DOCKER_OS" ;;
  image) [ ! -e "$NO_IMAGE" ] ;;
  build) cat > /dev/null; rm -f "$NO_IMAGE" ;;
  run) tee "$TAR_FILE" | tar -tf - | LC_ALL=C sort > "$TAR_LIST" ;;
esac
FAKE
  printf '#!/bin/sh\nfor a in "$@"; do printf "%%s\\n" "$a"; done > "%s"\necho 1..0\n' "$BATS_LOG" > "$FAKE/bats"
  printf '#!/bin/sh\nexec "%s" "$@"\n' "$(command -v grep)" > "$FAKE/grep"
  printf '#!/bin/sh\nexit 1\n' > "$FAKE/parallel"
  chmod +x "$FAKE/docker" "$FAKE/bats" "$FAKE/grep" "$FAKE/parallel"
  printf 'ignored.txt\n' > .gitignore
  echo '@test x { :; }' > tests/x.bats
  git add -A && git -c user.name=t -c user.email=t@example.com commit -q -m tree
}

teardown() { cd "$BATS_TEST_TMPDIR" && cleanup_repo; }

linux() { PATH="$FAKE:$PATH" "$BASH" assets/src/bats-linux.sh "$@"; }

@test "without docker it says so and runs run-bats.sh natively" {
  rm "$FAKE/docker"
  run env PATH="$FAKE" "$BASH" assets/src/bats-linux.sh -r tests/
  [ "$status" -eq 0 ]
  [[ "$output" == *"bats-linux: docker isn't installed; running natively"* ]]
  [ "$(cat "$BATS_LOG")" = $'-r\ntests/' ]
}

@test "with Docker's engine down it says so, runs natively, and never starts it" {
  touch "$DOCKER_DOWN"
  run linux -r tests/
  [ "$status" -eq 0 ]
  [[ "$output" == *"bats-linux: Docker's engine isn't running; running natively"* ]]
  [ "$(cat "$DOCKER_LOG")" = "version --format {{.Server.Os}}" ]
  [ "$(cat "$BATS_LOG")" = $'-r\ntests/' ]
}

@test "BATS_LINUX=native, --list, --shard and --timings run natively without asking Docker" {
  BATS_LINUX=native run linux -r tests/
  [ "$status" -eq 0 ]; [ "$(cat "$BATS_LOG")" = $'-r\ntests/' ]
  run linux --per-file --shard 1/1 tests/
  [ "$status" -eq 0 ]
  run linux --changed --base main --list
  [ "$status" -eq 0 ]
  [ ! -e "$DOCKER_LOG" ]
}

@test "it builds the image once, tagged by the Dockerfile's hash, and runs run-bats.sh there with the arguments" {
  touch "$NO_IMAGE"
  tag="quorum-bats:$(git hash-object assets/src/bats-linux.Dockerfile | cut -c1-12)"
  run linux --per-file -j 2 tests/
  [ "$status" -eq 0 ]
  [[ "$output" == *"bats-linux: building $tag"* ]]
  grep -qx "build -q -t $tag -" "$DOCKER_LOG"
  grep -qx "run --rm -i $tag bash -c " "$DOCKER_LOG"
  [[ "$(tail -1 "$DOCKER_LOG")" == *" bats-linux --per-file -j 2 tests/" ]]
  : > "$DOCKER_LOG"
  run linux --per-file tests/
  ! grep -q '^build' "$DOCKER_LOG" || false
}

@test "the tree it sends holds untracked files and leaves out ignored and deleted ones" {
  echo new > new.txt
  echo no > ignored.txt
  git rm -q --cached .gitignore && rm .gitignore && printf 'ignored.txt\n' > .git/info/exclude
  rm tests/x.bats
  run linux --per-file tests/
  [ "$status" -eq 0 ]
  grep -qx new.txt "$TAR_LIST"
  grep -qx assets/src/bats-linux.sh "$TAR_LIST"
  ! grep -qx ignored.txt "$TAR_LIST" || false
  ! grep -qx tests/x.bats "$TAR_LIST" || false
}

@test "the tree it sends carries the modes git records, not the ones on disk, for the files still there" {
  printf '#!/bin/sh\n' > sourced.sh; printf '#!/bin/sh\n' > run.sh; printf '#!/bin/sh\n' > gone.sh
  git add sourced.sh run.sh gone.sh
  git update-index --chmod=-x sourced.sh gone.sh; git update-index --chmod=+x run.sh
  chmod +x sourced.sh; rm gone.sh
  run linux --per-file tests/
  [ "$status" -eq 0 ]
  # The lists travel in a folder of the run's own, .bats-linux-modes.<pid>: only once, and gone from the tree after.
  m=$(grep '^\.bats-linux-modes\.[0-9]*/\.bats-linux-exec$' "$TAR_LIST")
  [ -n "$m" ]
  [ "$(grep -c '^\.bats-linux-modes\.' "$TAR_LIST")" -eq 2 ]
  [ ! -e "${m%/*}" ]
  exec_list=$(tar -xOf "$TAR_FILE" "$m" | tr '\0' '\n')
  plain_list=$(tar -xOf "$TAR_FILE" "${m%/*}/.bats-linux-plain" | tr '\0' '\n')
  printf '%s\n' "$exec_list" | grep -qx run.sh
  printf '%s\n' "$plain_list" | grep -qx sourced.sh
  printf '%s\n' "$plain_list" | grep -qx tests/x.bats
  ! printf '%s\n' "$exec_list" "$plain_list" | grep -qx gone.sh || false
  ! printf '%s\n' "$exec_list" | grep -qx sourced.sh || false
}

@test "--changed picks the test files here and runs them as --per-file in the container" {
  git checkout -q -b feat
  echo '@test y { :; }' > tests/y.bats
  run linux --changed --base main -j 3
  [ "$status" -eq 0 ]
  [[ "$output" == *"1 test files name what changed"* ]]
  [[ "$(tail -1 "$DOCKER_LOG")" == *" bats-linux --per-file -j 3 tests/y.bats" ]]
}

@test "--changed with nothing to run says so and starts no container" {
  git checkout -q -b feat
  run linux --changed --base main
  [ "$status" -eq 0 ]
  [[ "$output" == *"nothing changed since main"* ]]
  ! grep -q '^run' "$DOCKER_LOG" || false
}

@test "an engine that runs Windows containers is said and skipped: the run is native" {
  echo windows > "$DOCKER_OS"
  run linux -r tests/
  [ "$status" -eq 0 ]
  [[ "$output" == *"bats-linux: Docker's engine runs windows containers, not Linux ones; running natively"* ]]
  ! grep -q '^run' "$DOCKER_LOG" || false
  [ "$(cat "$BATS_LOG")" = $'-r\ntests/' ]
}

# On Windows (a fake uname says MINGW64), run-bats.sh hands a test run to bats-linux.sh, which runs it in the
# container; --shard, --list and BATS_LINUX=native stay native, and a native fallback doesn't come back to it.
@test "on Windows run-bats.sh hands its test runs to the container, and keeps --shard, --list and native runs" {
  printf '#!/bin/sh\necho MINGW64_NT-10.0\n' > "$FAKE/uname"; chmod +x "$FAKE/uname"
  run env PATH="$FAKE:$PATH" "$BASH" assets/src/run-bats.sh --per-file -j 2 tests/
  [ "$status" -eq 0 ]
  [[ "$(tail -1 "$DOCKER_LOG")" == *" bats-linux --per-file -j 2 tests/" ]]
  : > "$DOCKER_LOG"
  run env PATH="$FAKE:$PATH" "$BASH" assets/src/run-bats.sh --per-file --shard 1/1 tests/
  run env PATH="$FAKE:$PATH" "$BASH" assets/src/run-bats.sh --changed --base main --list
  run env PATH="$FAKE:$PATH" BATS_LINUX=native "$BASH" assets/src/run-bats.sh -r tests/
  [ "$status" -eq 0 ]; [ "$(cat "$BATS_LOG")" = $'-r\ntests/' ]
  [ ! -s "$DOCKER_LOG" ]
  touch "$DOCKER_DOWN"
  run env PATH="$FAKE:$PATH" "$BASH" assets/src/run-bats.sh -r tests/
  [ "$status" -eq 0 ]
  [[ "$output" == *"Docker's engine isn't running; running natively"* ]]
  [ "$(cat "$BATS_LOG")" = $'-r\ntests/' ]
}
