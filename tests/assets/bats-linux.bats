#!/usr/bin/env bats
load ../helpers

# assets/src/bats-linux.sh runs in a throwaway repo holding a copy of it, run-bats.sh and the Dockerfile. $FAKE holds
# a fake docker, which logs each call to $DOCKER_LOG and, for `run`, the names in the tar stream it is sent to
# $TAR_LIST; `version` fails when $DOCKER_DOWN exists, and `image inspect` when $NO_IMAGE does. A fake bats logs its
# arguments to $BATS_LOG, so a native run shows up there, and prints an empty TAP plan.
setup() {
  make_repo
  mkdir -p assets/src tests
  cp "$REPO_ROOT/assets/src/bats-linux.sh" "$REPO_ROOT/assets/src/run-bats.sh" \
     "$REPO_ROOT/assets/src/bats-linux.Dockerfile" assets/src/
  FAKE="$BATS_TEST_TMPDIR/fake"
  mkdir -p "$FAKE"
  DOCKER_LOG="$BATS_TEST_TMPDIR/docker.log" TAR_LIST="$BATS_TEST_TMPDIR/tar.list" BATS_LOG="$BATS_TEST_TMPDIR/bats.log"
  DOCKER_DOWN="$BATS_TEST_TMPDIR/down" NO_IMAGE="$BATS_TEST_TMPDIR/noimage"
  cat > "$FAKE/docker" <<FAKE
#!/bin/sh
echo "\$*" >> "$DOCKER_LOG"
case "\$1" in
  version) [ ! -e "$DOCKER_DOWN" ] ;;
  image) [ ! -e "$NO_IMAGE" ] ;;
  build) cat > /dev/null; rm -f "$NO_IMAGE" ;;
  run) tar -tf - | LC_ALL=C sort > "$TAR_LIST" ;;
esac
FAKE
  printf '#!/bin/sh\nfor a in "$@"; do printf "%%s\\n" "$a"; done > "%s"\necho 1..0\n' "$BATS_LOG" > "$FAKE/bats"
  printf '#!/bin/sh\nexec "%s" "$@"\n' "$(command -v grep)" > "$FAKE/grep"
  chmod +x "$FAKE/docker" "$FAKE/bats" "$FAKE/grep"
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
  [ "$(cat "$DOCKER_LOG")" = "version --format {{.Server.Version}}" ]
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
  ! grep -q '^build' "$DOCKER_LOG"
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
  ! grep -qx ignored.txt "$TAR_LIST"
  ! grep -qx tests/x.bats "$TAR_LIST"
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
  ! grep -q '^run' "$DOCKER_LOG"
}
