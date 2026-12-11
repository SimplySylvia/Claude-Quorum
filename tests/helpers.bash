# Shared setup: a throwaway git repo per test, with Quorum's bin/ and hooks/ on hand.
REPO_ROOT="$(cd "$BATS_TEST_DIRNAME/../.." && pwd)"
BIN="$REPO_ROOT/bin"
HOOKS="$REPO_ROOT/hooks"
unset CLAUDE_CODE_SESSION_ID

make_repo() {
  WORK="$(mktemp -d)"
  cd "$WORK"
  git init -q -b main
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
  unset CLAUDE_PROJECT_DIR
}

cleanup_repo() { rm -rf "$WORK"; }

# git_root [DIR]: print the root of the working tree DIR (default: the current folder) is in, as git spells it. This
# is the spelling quorum-active-task prints: C:/… under Git Bash, the text of `pwd -P` on Linux and macOS.
git_root() { git -C "${1:-.}" rev-parse --show-toplevel; }

# Does `ln -s` make a link on this machine? (Git Bash without native symlinks copies.)
ln_links() {
  local d="$BATS_TEST_TMPDIR/lnprobe"
  rm -rf "$d"; mkdir -p "$d/target"
  ln -s "$d/target" "$d/link" 2>/dev/null || true
  [ -L "$d/link" ]
}

# jqb ARG...: jq with --binary where the jq on PATH accepts it, so jq.exe on Windows writes LF, not CRLF, as the
# scripts' own jq calls do (macOS's /usr/bin/jq rejects the option).
jqb() {
  if [ -z "${JQB_FLAG+x}" ]; then
    JQB_FLAG=
    if jq --binary -n empty >/dev/null 2>&1; then JQB_FLAG=--binary; fi
  fi
  jq ${JQB_FLAG:+"$JQB_FLAG"} "$@"
}

# tool_links DIR NAME...: put each NAME, as `type -P` finds it, in DIR: a link where `ln -s` makes one, else a
# #!/bin/sh script that runs it by its full path. Git Bash's `ln -s` copies, and a copied .exe can't load its DLLs
# when PATH holds only DIR.
tool_links() {
  local dir=$1 t p links=; shift
  mkdir -p "$dir"
  if ln_links; then links=1; fi
  for t in "$@"; do
    p=$(type -P "$t") || { echo "tool_links: no $t on PATH" >&2; return 1; }
    if [ -n "$links" ]; then ln -s "$p" "$dir/$t"; continue; fi
    printf '#!/bin/sh\nexec '\''%s'\'' "$@"\n' "${p//\'/\'\\\'\'}" > "$dir/$t"
    chmod +x "$dir/$t"
  done
}

# git_shim DIR: write DIR/git, a counting git that appends its arguments to $GIT_LOG as one line, then runs the git
# that was on PATH when the shim was made. Put DIR first on PATH (and in QUORUM_GIT_CANDIDATES) to count git calls.
git_shim() {
  local real; real=$(command -v git)
  mkdir -p "$1"
  printf '#!/bin/sh\nprintf "%%s\\n" "$*" >> "${GIT_LOG:-/dev/null}"\nexec "%s" "$@"\n' "$real" > "$1/git"
  chmod +x "$1/git"
}
