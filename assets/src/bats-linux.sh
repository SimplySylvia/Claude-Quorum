#!/usr/bin/env bash
# Run this repo's bats suite in a Linux container, from the working tree as it is.
#
#   assets/src/bats-linux.sh [run-bats.sh args]     e.g. assets/src/bats-linux.sh --per-file tests/
#   assets/src/bats-linux.sh --changed [-j N]       only the test files your change can affect
#
# It takes run-bats.sh's arguments and runs run-bats.sh inside the image assets/src/bats-linux.Dockerfile defines,
# built the first time and again whenever that file changes. On Windows the suite takes over two hours; in the
# container, about a minute. The working tree goes in as it is, uncommitted and untracked files included (what
# `git ls-files -co --exclude-standard` lists), with LF line endings, and the run writes nothing back.
#
# --changed works out the test files here, where the branch's history is, and runs those in the container.
# --changed --list, --timings and --shard run here as run-bats.sh does.
#
# Without Docker, or with its engine not running, it says so on stderr and runs run-bats.sh natively instead. It
# never starts the engine. BATS_LINUX=native runs natively without asking Docker. Bash 3.2 compatible.
set -u

case "$0" in */*) here=${0%/*} ;; *) here=. ;; esac
here=$(cd "$here" && pwd)
top=$(cd "$here/../.." && pwd)
cd "$top" || exit 2

native() {
  [ -n "${1:-}" ] && echo "bats-linux: $1; running natively" >&2
  shift
  exec "$BASH" "$here/run-bats.sh" "$@"
}

reason=
if [ "${BATS_LINUX:-}" = native ]; then
  native "" "$@"
fi
for a in "$@"; do
  case "$a" in --list|--timings|--shard) exec "$BASH" "$here/run-bats.sh" "$@" ;; esac
done
if ! command -v docker >/dev/null 2>&1; then
  reason="docker isn't installed"
elif ! docker version --format '{{.Server.Version}}' >/dev/null 2>&1; then
  reason="Docker's engine isn't running"
fi
[ -z "$reason" ] || native "$reason" "$@"

# Git Bash turns an argument that looks like a path (/w) into a Windows one; docker needs them as they are.
export MSYS_NO_PATHCONV=1

image="quorum-bats:$(git hash-object assets/src/bats-linux.Dockerfile | cut -c1-12)"
if ! docker image inspect "$image" >/dev/null 2>&1; then
  echo "bats-linux: building $image (once per change to assets/src/bats-linux.Dockerfile)" >&2
  docker build -q -t "$image" - < assets/src/bats-linux.Dockerfile >/dev/null || {
    echo "bats-linux: the image didn't build" >&2; exit 2; }
fi

# --changed: pick the files here, then run them as --per-file there.
args=("$@")
if [ "${1:-}" = --changed ]; then
  jobs=()
  i=2
  while [ "$i" -le $# ]; do
    if [ "${!i}" = -j ]; then n=$((i + 1)); jobs=(-j "${!n}"); fi
    i=$((i + 1))
  done
  list=$("$BASH" "$here/run-bats.sh" "$@" --list) || exit $?
  if ! printf '%s\n' "$list" | grep -q '\.bats$' || printf '%s\n' "$list" | grep -q '^run-bats.sh:'; then
    printf '%s\n' "$list"
    exit 0
  fi
  echo "$(printf '%s\n' "$list" | grep -c .) test files name what changed"
  # shellcheck disable=SC2207  # one test file per line, and test paths hold no spaces
  args=(--per-file ${jobs[@]+"${jobs[@]}"} $(printf '%s\n' "$list"))
fi

# The tree, as a tar stream: every tracked file still on disk, and every untracked one not ignored.
# In the container: unpack, commit it (so the tests run in a git checkout), check it out again with LF endings,
# then run the suite with stdin closed.
git ls-files -co --exclude-standard -z |
  while IFS= read -r -d '' f; do [ -e "$f" ] || [ -L "$f" ] && printf '%s\0' "$f"; done |
  tar --null -T - -cf - |
  docker run --rm -i "$image" bash -c '
    set -e
    tar -xf -
    git init -q
    git config core.autocrlf input
    git add -A
    git commit -q -m "the working tree"
    git ls-files -z | xargs -0 rm -f
    git checkout -q -- .
    set +e
    exec assets/src/run-bats.sh "$@" </dev/null
  ' bats-linux ${args[@]+"${args[@]}"}
