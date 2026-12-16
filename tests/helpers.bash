# Shared setup: a throwaway git repo per test, with Quorum's bin/ and hooks/ on hand.
REPO_ROOT="$(cd "$BATS_TEST_DIRNAME/../.." && pwd)"
BIN="$REPO_ROOT/bin"
HOOKS="$REPO_ROOT/hooks"
unset CLAUDE_CODE_SESSION_ID

# Git for Windows turns core.autocrlf on, and git then warns on stderr about files with LF line ends, which a test
# that wants no stderr would take for the script's own output. Every git in the tests runs with it off, as it is
# elsewhere.
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false

make_repo() {
  WORK="$(mktemp -d)"
  cd "$WORK"
  git init -q -b main
  git -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
  unset CLAUDE_PROJECT_DIR
}

cleanup_repo() { rm -rf "$WORK"; }

# nest_repo [NAME]: move the test repo into a non-git folder PARENT=$BATS_TEST_TMPDIR/NAME (default parent), as
# PARENT/repo, the layout of a session opened on a folder above the repo. GIT_CEILING_DIRECTORIES keeps git from
# finding a repository above $BATS_TEST_TMPDIR, so PARENT is in none. Call it before any fixture that stores the
# repo's absolute path (a git worktree, quorum-branch start).
nest_repo() {
  export GIT_CEILING_DIRECTORIES="$BATS_TEST_TMPDIR"
  PARENT="$BATS_TEST_TMPDIR/${1:-parent}"
  mkdir -p "$PARENT"
  cd "$BATS_TEST_TMPDIR"  # Windows can't move the folder a process is in
  mv "$WORK" "$PARENT/repo"
  WORK="$PARENT/repo"
  cd "$WORK"
  unset CLAUDE_PROJECT_DIR
}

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

# on_windows: is this bash on Windows (Git Bash, MSYS2, Cygwin)? NTFS holds no \, ", tab or newline in a name (MSYS
# maps them to other characters, which native git and jq don't name the same), so a step about such a name can't run
# there: the case it checks can't arise. Cached.
on_windows() {
  if [ -z "${ON_WINDOWS_:-}" ]; then
    case "$(uname -s)" in MINGW* | MSYS* | CYGWIN*) ON_WINDOWS_=yes ;; *) ON_WINDOWS_=no ;; esac
  fi
  [ "$ON_WINDOWS_" = yes ]
}

# git_filemode [DIR]: does git track the exec bit in DIR's repository? Git for Windows sets core.filemode false,
# since NTFS has no exec bit for chmod +x to set.
git_filemode() { [ "$(command git -C "${1:-.}" config --get core.filemode)" != false ]; }

# deny_write DIR [FILE...]: make DIR refuse new entries, renames and deletions, as chmod a-w does. Where chmod a-w
# doesn't stop a write (NTFS under Git Bash), a deny entry in DIR's ACL does instead; there each FILE named, in DIR,
# also gets a deny on its deletion, since a Windows file's own ACL lets it be deleted (a deny on every file in DIR
# would also stop MSYS opening them, unlike chmod). allow_write DIR [FILE...] undoes either. Run allow_write before
# any assertion, so a failing test doesn't leave a folder its cleanup can't remove.
# It returns 1, with DIR writable again, when neither stops a write: as root, or as an elevated Windows administrator
# (Git Bash then holds the backup and restore privileges, which pass every ACL check, as on GitHub's Windows runners).
# A step that needs the folder unwritable runs only when it returns 0.
deny_write() {
  local dir=$1 f; shift
  chmod a-w "$dir"
  if ( : > "$dir/.deny-probe" ) 2>/dev/null; then
    rm -f "$dir/.deny-probe"; chmod u+w "$dir"
    command -v icacls >/dev/null 2>&1 && on_windows || return 1
    acl_deny "$dir" '(WD,AD,DC)'
    for f in "$@"; do acl_deny "$f" '(D)'; done
    if ( : > "$dir/.deny-probe" ) 2>/dev/null; then
      rm -f "$dir/.deny-probe"; allow_write "$dir" "$@"; return 1
    fi
  fi
}
allow_write() {
  local dir=$1 f; shift
  if command -v icacls >/dev/null 2>&1 && on_windows; then
    for f in "$@"; do acl_allow "$f"; done
    acl_allow "$dir"
  fi
  chmod u+w "$dir"
}
# deny_read FILE / allow_read FILE: make FILE unreadable, as chmod 000 does, or readable again (mode 600); on NTFS,
# where chmod doesn't stop a read, through a deny entry in its ACL. readable FILE: can FILE be opened for reading?
# (Under Git Bash [ -r ] goes by the mode bits, not by the ACL.) deny_read returns 1, with FILE readable again, when
# neither stops a read (root, or an elevated Windows administrator, as deny_write says).
deny_read() {
  chmod 000 "$1"
  if readable "$1"; then
    chmod 600 "$1"
    command -v icacls >/dev/null 2>&1 && on_windows || return 1
    acl_deny "$1" '(R)'
    if readable "$1"; then allow_read "$1"; return 1; fi
  fi
}
allow_read() {
  if command -v icacls >/dev/null 2>&1 && on_windows; then acl_allow "$1"; fi
  chmod 600 "$1"
}
readable() { { : < "$1"; } 2>/dev/null; }
# acl_deny PATH RIGHTS / acl_allow PATH: add, or remove, a deny entry for Everyone (S-1-1-0) in PATH's ACL. The
# arguments go to icacls as they are, not turned into Windows paths by MSYS.
acl_deny() {
  MSYS2_ARG_CONV_EXCL='*' icacls "$(cygpath -w "$1")" /deny "*S-1-1-0:$2" >/dev/null ||
    { echo "acl_deny: icacls failed on $1" >&2; return 1; }
}
acl_allow() { MSYS2_ARG_CONV_EXCL='*' icacls "$(cygpath -w "$1")" /remove:d '*S-1-1-0' >/dev/null; }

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

# Session transcripts for the adoption after a clear (libexec/adopt.sh), shared by the hook and helper tests.
# clear_log FILE OLD [LINE] [VIA]: a new session's transcript, as Claude Code 2.1.348 writes it: mode and
# session-owner records, then the derived-from record naming OLD with VIA (clear) on LINE (3), then one more record.
clear_log() {
  local i=3
  {
    printf '%s\n' '{"type":"mode","mode":"default"}' '{"type":"session-owner","owner":"t"}'
    while [ "$i" -lt "${3:-3}" ]; do printf '{"type":"meta","n":%d}\n' "$i"; i=$((i + 1)); done
    printf '{"type":"derived-from","v":1,"sessionId":"new-1","sessions":[{"type":"claude_code_session","id":"%s","via":"%s"}]}\n' "$2" "${4:-clear}"
    printf '%s\n' '{"type":"api-request-route"}'
  } > "$1"
}
# old_log ID [DIR]: the old session's transcript in DIR (default $LOGS, the test's projects folder), with 2 requests
# (3 assistant lines, one repeated).
old_log() {
  local dir=${2:-$LOGS}
  mkdir -p "$dir"
  {
    printf '%s\n' '{"type":"user","timestamp":"2026-01-02T03:04:05.000Z","uuid":"u1","message":{"content":"hi"}}'
    printf '{"type":"assistant","timestamp":"2026-01-02T03:04:%s.000Z","requestId":"%s","uuid":"%s","message":{"model":"claude-opus-5-5","usage":{"input_tokens":1,"cache_creation_input_tokens":0,"cache_read_input_tokens":10,"output_tokens":5}}}\n' \
      10 req_A a1 11 req_A a2 12 req_B a3
  } > "$dir/$1.jsonl"
}
# clear_fixture [PROJECT]: the transcripts of a clear: old-1's, with 2 requests, and new-1's, whose line 3 names old-1,
# both in the folder Claude Code keeps for PROJECT (default: the repo's root, as git spells it) under a test
# CLAUDE_CONFIG_DIR. Sets LOGS to that folder.
clear_fixture() {
  export CLAUDE_CONFIG_DIR="$BATS_TEST_TMPDIR/claude-config"
  LOGS="$CLAUDE_CONFIG_DIR/projects/$(printf '%s' "${1:-$(git_root)}" | sed 's/[^A-Za-z0-9]/-/g')"
  old_log old-1
  clear_log "$LOGS/new-1.jsonl" old-1
}
