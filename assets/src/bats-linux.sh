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
# On Windows, run-bats.sh hands its test runs to this script by itself, so the commands that name run-bats.sh run
# here with nothing else to change.
#
# Without Docker, with its engine not running, or with an engine that runs Windows containers, it says so on stderr
# and runs run-bats.sh natively instead. It never starts the engine. BATS_LINUX=native runs natively without asking
# Docker. Every native run it starts has BATS_LINUX=native, so run-bats.sh doesn't hand it back. Bash 3.2 compatible.
set -u

case "$0" in */*) here=${0%/*} ;; *) here=. ;; esac
here=$(cd "$here" && pwd)
top=$(cd "$here/../.." && pwd)
cd "$top" || exit 2

native() {
  [ -n "${1:-}" ] && echo "bats-linux: $1; running natively" >&2
  shift
  BATS_LINUX=native exec "$BASH" "$here/run-bats.sh" "$@"
}

reason=
if [ "${BATS_LINUX:-}" = native ]; then
  native "" "$@"
fi
for a in "$@"; do
  case "$a" in --list|--timings|--shard) BATS_LINUX=native exec "$BASH" "$here/run-bats.sh" "$@" ;; esac
done
if ! command -v docker >/dev/null 2>&1; then
  reason="docker isn't installed"
elif ! os=$(docker version --format '{{.Server.Os}}' 2>/dev/null); then
  reason="Docker's engine isn't running"
elif [ "$os" != linux ]; then
  reason="Docker's engine runs $os containers, not Linux ones"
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
  list=$(BATS_LINUX=native "$BASH" "$here/run-bats.sh" "$@" --list) || exit $?
  if ! printf '%s\n' "$list" | grep -q '\.bats$' || printf '%s\n' "$list" | grep -q '^run-bats.sh:'; then
    printf '%s\n' "$list"
    exit 0
  fi
  echo "$(printf '%s\n' "$list" | grep -c .) test files name what changed"
  # shellcheck disable=SC2207  # one test file per line, and test paths hold no spaces
  args=(--per-file ${jobs[@]+"${jobs[@]}"} $(printf '%s\n' "$list"))
fi

# The modes git records here for the tracked files still on disk, as two NUL-separated lists: on Windows the files
# on disk don't carry them (Git Bash reads any file with a #! line as executable), so the tar stream can't either.
# They sit in a folder of this run's own in the tree, so the stream is one plain `tar -T -` from the top folder: bsdtar
# (macOS, Windows) drops a -T list that follows a `-C`, which GNU tar honours.
modes_rel=.bats-linux-modes.$$
modes="$top/$modes_rel"
mkdir "$modes" || exit 2
trap 'rm -rf "$modes"' EXIT
git ls-files -s -z |
  while IFS= read -r -d '' rec; do
    f=${rec#*$'\t'}
    [ -f "$f" ] && [ ! -L "$f" ] || continue
    case "$rec" in
      100755\ *) printf '%s\0' "$f" >&3 ;;
      100644\ *) printf '%s\0' "$f" >&4 ;;
    esac
  done 3> "$modes/.bats-linux-exec" 4> "$modes/.bats-linux-plain"

# The tree, as a tar stream: the two mode lists, then every tracked file still on disk, and every untracked one not
# ignored. In the container: unpack, set each tracked file's mode as git records it here, commit it (so the tests run
# in a git checkout), check it out again with LF endings and those modes, then run the suite with stdin closed.
{ printf '%s\0' "$modes_rel/.bats-linux-exec" "$modes_rel/.bats-linux-plain"
  git ls-files -co --exclude-standard -z |
    while IFS= read -r -d '' f; do
      case "$f" in (.bats-linux-modes.*) continue ;; esac
      [ -e "$f" ] || [ -L "$f" ] && printf '%s\0' "$f"
    done; } |
  tar --null -cf - -T - |
  docker run --rm -i "$image" bash -c '
    set -e
    tar -xf -
    mv .bats-linux-modes.*/.bats-linux-exec .bats-linux-modes.*/.bats-linux-plain /tmp/
    rmdir .bats-linux-modes.*
    git init -q
    git config core.autocrlf input
    git add -A
    xargs -0 -r git update-index --add --chmod=+x -- < /tmp/.bats-linux-exec
    xargs -0 -r git update-index --add --chmod=-x -- < /tmp/.bats-linux-plain
    git commit -q -m "the working tree"
    git ls-files -z | xargs -0 rm -f
    git checkout -q -- .
    set +e
    exec assets/src/run-bats.sh "$@" </dev/null
  ' bats-linux ${args[@]+"${args[@]}"}
