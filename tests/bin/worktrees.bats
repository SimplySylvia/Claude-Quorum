#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

# A task per git worktree: quorum-branch start --worktree, and how the helpers find the task, the root, and the code
# from inside one.
setup() {
  make_repo
  mkdir -p .claude/hooks
  printf '# Project\n' > CLAUDE.md
  printf '# Review\n' > REVIEW.md
  printf '#!/usr/bin/env bash\nexit 0\n' > .claude/hooks/verify-completion.sh
  echo ".tasks/" > .gitignore
  git add -A && git -c user.name=t -c user.email=t@example.com commit -qm bootstrap
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  "$BIN/quorum-active-task" --set demo
  ROOT_REAL=$(pwd -P)
  ROOT_GIT=$(git_root)
}
# The link one test makes to the repo is taken away first, as a link: nothing is deleted through it.
teardown() {
  if [ -L "$WORK-link" ]; then rm "$WORK-link" 2>/dev/null || rmdir "$WORK-link"; fi
  cleanup_repo
}
commit_in() { (cd "$1" && echo "$2" >> a.txt && git add a.txt && git -c user.name=t -c user.email=t@example.com commit -qm "$2"); }

@test "start --worktree checks the branch out in .claude/worktrees/<slug> and leaves this working tree alone" {
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  wt="$ROOT_GIT/.claude/worktrees/demo"
  [ "$output" = "$(printf 'feat/demo\n%s' "$wt")" ]
  [ "$(git branch --show-current)" = main ]
  [ "$(git -C "$wt" branch --show-current)" = feat/demo ]
  [ "$("$BIN/quorum-state" --task demo get worktree)" = "$wt" ]
  # recorded as `--code` prints it inside, even when the root was reached through a symlink
  [ "$(cd "$wt" && "$BIN/quorum-active-task" --code)" = "$wt" ]
  [ "$("$BIN/quorum-state" --task demo get base_sha)" = "$(git rev-parse main)" ]
  # The task's folder moved into the worktree, and the main tree links to it; git sees neither, nor the worktree.
  [ -d "$wt/.tasks/demo" ] && [ ! -L "$wt/.tasks/demo" ] && [ -f "$wt/.tasks/demo/state.md" ]
  [ -L .tasks/demo ] && [ -f .tasks/demo/state.md ]
  [ -z "$(git status --porcelain)" ]
  [ -z "$(git -C "$wt" status --porcelain)" ]
  # a second start reuses it
  run "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ "$(git worktree list | wc -l | tr -d ' ')" = 2 ]
}

@test "start --worktree refuses with exit 3 when the bootstrap files aren't committed" {
  git rm -q --cached .claude/hooks/verify-completion.sh
  git -c user.name=t -c user.email=t@example.com commit -qm untrack
  run "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 3 ]
  [[ "$output" == *"not committed on main: .claude/hooks/verify-completion.sh"* ]]
  [ "$(git worktree list | wc -l | tr -d ' ')" = 1 ]
}

@test "start --worktree starts when a bootstrap file exists nowhere, and reuses the worktree after one appears" {
  # CLAUDE.md: not on disk, not committed. REVIEW.md: committed, deleted on disk.
  git rm -q CLAUDE.md
  git -c user.name=t -c user.email=t@example.com commit -qm "no CLAUDE.md"
  rm REVIEW.md
  wt="$ROOT_GIT/.claude/worktrees/demo"
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'feat/demo\n%s' "$wt")" ]
  [ "$(git worktree list | wc -l | tr -d ' ')" = 2 ]
  [ -L .tasks/demo ]
  # An uncommitted CLAUDE.md that appears afterwards does not stop the worktree being reused.
  printf '# Project\n' > CLAUDE.md
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
  [ "$output" = "$(printf 'feat/demo\n%s' "$wt")" ]
  [ "$(git worktree list | wc -l | tr -d ' ')" = 2 ]
  [[ "$stderr" != *"can't make a worktree"* ]]
}

@test "start --worktree refuses a bootstrap file that is on disk and not committed, and names only that file" {
  # CLAUDE.md: on disk, untracked. The check script: nowhere.
  git rm -q --cached CLAUDE.md
  git rm -q .claude/hooks/verify-completion.sh
  git -c user.name=t -c user.email=t@example.com commit -qm "untrack CLAUDE.md, no check script"
  msg="quorum-branch: can't make a worktree: in this working tree but not committed on main: CLAUDE.md. A worktree only gets committed files; commit them on main, or build in this working tree."
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 3 ]
  [ -z "$output" ]
  [ "$stderr" = "$msg" ]
  [ "$(git worktree list | wc -l | tr -d ' ')" = 1 ]
  [ -d .tasks/demo ]
  [ ! -L .tasks/demo ]
  [ -z "$(git for-each-ref refs/heads/feat/demo)" ]
  [ -z "$("$BIN/quorum-state" --task demo get worktree)" ]
  [ -z "$("$BIN/quorum-state" --task demo get base_sha)" ]
  # A file .gitignore lists is on disk and not committed too. And the branch that counts is the one the worktree
  # starts from: feat/demo now exists, at the repo's first commit, so REVIEW.md, committed on main, is not on it.
  echo CLAUDE.md >> .gitignore
  git branch feat/demo "$(git rev-list --max-parents=0 main)"
  run --separate-stderr "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 3 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-branch: can't make a worktree: in this working tree but not committed on feat/demo: REVIEW.md CLAUDE.md. A worktree only gets committed files; commit them on feat/demo, or build in this working tree." ]
  [ "$(git worktree list | wc -l | tr -d ' ')" = 1 ]
}

# commit_claude TEXT: commit CLAUDE.md holding TEXT (printf format) on main.
commit_claude() {
  # shellcheck disable=SC2059
  printf "$1" > CLAUDE.md
  git add CLAUDE.md && git -c user.name=t -c user.email=t@example.com commit -qm "claude: $1"
}

# commit_link TARGET: commit CLAUDE.md on main as a symlink to TARGET. The link is made in the index (git's mode
# 120000), so it is a link on every platform, also where `ln -s` copies; CLAUDE.md is left off the disk.
commit_link() {
  rm -f CLAUDE.md
  h=$(printf '%s' "$1" | git hash-object -w --stdin)
  git update-index --add --cacheinfo "120000,$h,CLAUDE.md"
  git -c user.name=t -c user.email=t@example.com commit -qm "link CLAUDE.md to $1"
}

@test "start --worktree refuses with exit 3 when CLAUDE.md imports an uncommitted AGENTS.md" {
  printf '# Agents\n' > AGENTS.md
  for text in '@AGENTS.md\n' '@./AGENTS.md\r\n' 'Follow @AGENTS.md.\n' '```\ncode\n```\n@AGENTS.md\n'; do
    commit_claude "$text"
    run "$BIN/quorum-branch" start demo --worktree
    [ "$status" -eq 3 ]
    [[ "$output" == *"not committed on main: AGENTS.md"* ]] || return 1   # bash 3.2 ignores a failed [[ ]] mid-test
    [ "$(git worktree list | wc -l | tr -d ' ')" = 1 ]
  done
}

@test "start --worktree accepts a CLAUDE.md that imports a committed AGENTS.md" {
  [ -z "$(git ls-tree main AGENTS.md)" ]
  n=0
  for text in '```\n@AGENTS.md\n```\n' '~~~\n@AGENTS.md\n~~~\n' 'Run `cat @AGENTS.md` first\n' '@AGENTS.md.bak\n'; do
    n=$((n + 1))
    commit_claude "$text"
    "$BIN/quorum-state" --task "v$n" init MEDIUM BUILDING
    run "$BIN/quorum-branch" start "v$n" --worktree
    [ "$status" -eq 0 ]
  done
  printf '# Agents\n' > AGENTS.md
  git add AGENTS.md
  commit_claude '@AGENTS.md\n'
  "$BIN/quorum-state" --task v9 init MEDIUM BUILDING
  run "$BIN/quorum-branch" start v9 --worktree
  [ "$status" -eq 0 ]
}

@test "start --worktree refuses with exit 3 when a symlinked CLAUDE.md has an uncommitted target" {
  mkdir -p docs
  printf '# AI\n' > docs/ai.md
  rm CLAUDE.md && ln -s docs/ai.md CLAUDE.md
  git add CLAUDE.md && git -c user.name=t -c user.email=t@example.com commit -qm "link CLAUDE.md"
  # Where `ln -s` copies (Git Bash without native symlinks), git commits a plain file: there is no link to test.
  if [ "$(git ls-tree main CLAUDE.md | cut -c1-6)" != 120000 ]; then skip "ln -s copies here"; fi
  run "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 3 ]
  [[ "$output" == *"not committed on main: docs/ai.md"* ]] || return 1   # bash 3.2 ignores a failed [[ ]] mid-test
  git add docs/ai.md && git -c user.name=t -c user.email=t@example.com commit -qm "add target"
  run "$BIN/quorum-branch" start demo --worktree
  [ "$status" -eq 0 ]
}

@test "start --worktree accepts a symlinked CLAUDE.md whose .. cancels a committed folder" {
  mkdir -p docs/sub docs/a/b
  printf '# Agents\n' > AGENTS.md
  printf '# Docs agents\n' > docs/AGENTS.md
  printf 'd\n' > docs/keep.md
  printf 'd\n' > docs/sub/keep.md
  printf 'd\n' > docs/a/b/keep.md
  git add AGENTS.md docs/AGENTS.md docs/keep.md docs/sub/keep.md docs/a/b/keep.md
  git -c user.name=t -c user.email=t@example.com commit -qm "agents and docs"
  n=0
  # Each pair is a link target and the text written above to the file it names.
  for pair in 'docs/sub/../AGENTS.md:# Docs agents' 'docs/../AGENTS.md:# Agents' './docs/./../AGENTS.md:# Agents'; do
    n=$((n + 1))
    target=${pair%%:*}
    text=${pair#*:}
    commit_link "$target"
    "$BIN/quorum-state" --task "v$n" init MEDIUM BUILDING
    run "$BIN/quorum-branch" start "v$n" --worktree
    [ "$status" -eq 0 ]
    # The worktree's CLAUDE.md reads that text, so a missing or wrong file fails. The OS follows the link, not
    # resolve_target, so this checks the pair, not the resolver: the refuse steps below cover it. Where `ln -s`
    # copies, git checks the link out as a text file holding the target, so only a real link is read.
    wt="$ROOT_REAL/.claude/worktrees/v$n"
    if [ -L "$wt/CLAUDE.md" ]; then
      [ "$(cat "$wt/CLAUDE.md")" = "$text" ]
    fi
  done
  # Three parts: docs/a/b/../AGENTS.md is docs/a/AGENTS.md, on disk and not committed, so the committed
  # docs/AGENTS.md (where a .. that dropped two parts would land) does not let it through.
  printf '# A agents\n' > docs/a/AGENTS.md
  commit_link docs/a/b/../AGENTS.md
  "$BIN/quorum-state" --task v4 init MEDIUM BUILDING
  run "$BIN/quorum-branch" start v4 --worktree
  [ "$status" -eq 3 ]
  # bash 3.2 ignores a failed [[ ]] mid-test
  [[ "$output" == *"not committed on main: docs/a/b/../AGENTS.md."* ]] || return 1
  # The resolved target is checked like any other bootstrap file: here it is on disk and not committed.
  # docs/sub/../AGENTS.md is docs/AGENTS.md, so the committed AGENTS.md does not let it through.
  git rm -q --cached docs/AGENTS.md
  git -c user.name=t -c user.email=t@example.com commit -qm "untrack docs/AGENTS.md"
  commit_link docs/sub/../AGENTS.md
  "$BIN/quorum-state" --task v5 init MEDIUM BUILDING
  run "$BIN/quorum-branch" start v5 --worktree
  [ "$status" -eq 3 ]
  # bash 3.2 ignores a failed [[ ]] mid-test
  [[ "$output" == *"not committed on main: docs/sub/../AGENTS.md."* ]] || return 1
  git rm -q --cached AGENTS.md
  git -c user.name=t -c user.email=t@example.com commit -qm "untrack AGENTS.md"
  commit_link docs/../AGENTS.md
  "$BIN/quorum-state" --task v6 init MEDIUM BUILDING
  run "$BIN/quorum-branch" start v6 --worktree
  [ "$status" -eq 3 ]
  # bash 3.2 ignores a failed [[ ]] mid-test
  [[ "$output" == *"not committed on main: docs/../AGENTS.md."* ]] || return 1
  [ "$(git worktree list | wc -l | tr -d ' ')" = 4 ]
}

@test "start --worktree refuses a .. target through a folder with no committed file" {
  printf '# Agents\n' > AGENTS.md
  git add AGENTS.md
  git -c user.name=t -c user.email=t@example.com commit -qm "agents"
  # docs/ is on disk but holds no committed file, so docs/../AGENTS.md would dangle in the worktree. AGENTS.md is a
  # committed file, not a folder, so AGENTS.md/../AGENTS.md would dangle too.
  mkdir -p docs
  for target in docs/../AGENTS.md AGENTS.md/../AGENTS.md docs/..; do
    if [ "$target" = docs/.. ]; then
      printf 'd\n' > docs/keep.md
      git add docs/keep.md
      git -c user.name=t -c user.email=t@example.com commit -qm "docs"
    fi
    commit_link "$target"
    run "$BIN/quorum-branch" start demo --worktree
    [ "$status" -eq 3 ]
    [[ "$output" == *"not committed on main: $target."* ]] || return 1   # bash 3.2 ignores a failed [[ ]] mid-test
    [ "$(git worktree list | wc -l | tr -d ' ')" = 1 ]
  done
  # Through start, git also rejects the empty path need would get, so resolve_target's own refusal of an empty
  # result is checked here: it returns 1 and prints nothing.
  eval "$(sed -n '/^resolve_target() {$/,/^}$/p' "$BIN/quorum-branch")"
  run resolve_target docs/.. main
  [ "$status" -eq 1 ]
  [ -z "$output" ]
}

@test "start --worktree refuses a symlinked CLAUDE.md whose target is empty" {
  printf '# Agents\n' > AGENTS.md
  git add AGENTS.md
  git -c user.name=t -c user.email=t@example.com commit -qm "agents"
  # An empty link blob, and one whose first line is empty: the target is that first line.
  for text in '' '\nAGENTS.md'; do
    commit_link "$(printf "$text")"
    run "$BIN/quorum-branch" start demo --worktree
    [ "$status" -eq 3 ]
    # bash 3.2 ignores a failed [[ ]] mid-test
    [[ "$output" == *"not committed on main: CLAUDE.md's target (empty)."* ]] || return 1
    [ "$(git worktree list | wc -l | tr -d ' ')" = 1 ]
  done
}

@test "start --worktree refuses a .. target outside the repo root" {
  mkdir -p docs
  printf '# Agents\n' > AGENTS.md
  printf 'd\n' > docs/keep.md
  git add AGENTS.md docs/keep.md
  git -c user.name=t -c user.email=t@example.com commit -qm "agents and docs"
  for target in docs/../../AGENTS.md "../$(basename "$ROOT_REAL")/AGENTS.md" "$ROOT_REAL/AGENTS.md" C:/x/AGENTS.md; do
    commit_link "$target"
    run "$BIN/quorum-branch" start demo --worktree
    [ "$status" -eq 3 ]
    [[ "$output" == *"not committed on main: $target."* ]] || return 1   # bash 3.2 ignores a failed [[ ]] mid-test
    [ "$(git worktree list | wc -l | tr -d ' ')" = 1 ]
  done
}

@test "inside a worktree, the task comes from its branch, and the worktree is its root and its code" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  "$BIN/quorum-state" --task other init LOW PLANNING
  "$BIN/quorum-active-task" --set other
  wt="$ROOT_GIT/.claude/worktrees/demo"
  # The session stays rooted at the main tree (CLAUDE_PROJECT_DIR) while its directory moves into the worktree.
  cd "$wt"
  export CLAUDE_PROJECT_DIR=$ROOT_REAL
  [ "$("$BIN/quorum-active-task")" = demo ]
  [ "$("$BIN/quorum-active-task" --root)" = "$wt" ]
  [ "$("$BIN/quorum-active-task" --code)" = "$wt" ]
  [ "$("$BIN/quorum-active-task" --main)" = "$CLAUDE_PROJECT_DIR" ]
  # Writes from there stay inside the worktree, and show in the main tree through its link.
  "$BIN/quorum-state" set round 2
  [ "$(cd "$ROOT_REAL" && "$BIN/quorum-state" --task demo get round)" = 2 ]
  # A session started inside the worktree finds the same.
  export CLAUDE_PROJECT_DIR=$wt
  [ "$("$BIN/quorum-active-task" --root)" = "$wt" ]
  [ "$("$BIN/quorum-active-task" --main)" = "$ROOT_GIT" ]
  [ "$("$BIN/quorum-active-task")" = demo ]
  # The main working tree keeps its own active task.
  cd "$ROOT_REAL"; unset CLAUDE_PROJECT_DIR
  [ "$("$BIN/quorum-active-task")" = other ]
  [ "$("$BIN/quorum-active-task" --code)" = "$ROOT_GIT" ]
  [ "$("$BIN/quorum-active-task" --list | sort)" = "$(printf 'demo\tBUILDING\t%s\nother\tPLANNING\t' "$wt")" ]
}

@test "a worktree on a branch with no task never falls back to .tasks/.active" {
  git worktree add -q "$ROOT_REAL/../side-$$" -b feat/unrelated
  cd "$ROOT_REAL/../side-$$"
  run "$BIN/quorum-active-task"
  [ "$status" -eq 1 ]
  cd "$ROOT_REAL"; git worktree remove "$ROOT_REAL/../side-$$"
}

@test "range, record, and the proof check use the worktree's HEAD" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  wt="$ROOT_REAL/.claude/worktrees/demo"
  commit_in "$wt" one
  cd "$wt"
  [ "$("$BIN/quorum-branch" range)" = "$(git rev-parse main)..HEAD" ]
  [ "$("$BIN/quorum-branch" record)" = "$(git rev-parse HEAD)" ]
  printf 'Proof: demo at %s\nResult: ALL PASS\n' "$(git rev-parse --short HEAD)" > .tasks/demo/proof-final.md
  # from the main tree too: the proof is checked against the task's worktree, not main's HEAD
  cd "$ROOT_REAL"
  run "$BIN/quorum-state" --task demo set status READY
  [ "$status" -eq 0 ]
}

@test "remove deletes a clean worktree and keeps the branch; refuses a dirty one, or from inside it" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  wt="$ROOT_REAL/.claude/worktrees/demo"
  echo wip > "$wt/wip.txt"
  run "$BIN/quorum-branch" remove demo
  [ "$status" -eq 3 ]
  [[ "$output" == *"wip.txt"* ]]
  rm "$wt/wip.txt"
  (cd "$wt" && run "$BIN/quorum-branch" remove demo && [ "$status" -eq 1 ])
  "$BIN/quorum-state" --task demo log <<< "## Round 1"
  run "$BIN/quorum-branch" remove demo
  [ "$status" -eq 0 ]
  [ ! -d "$wt" ]
  # the task's folder came back first, with its history
  [ -d .tasks/demo ] && [ ! -L .tasks/demo ]
  grep -q '^## Round 1$' .tasks/demo/state.md
  git show-ref --verify --quiet refs/heads/feat/demo
  [ -z "$("$BIN/quorum-state" --task demo get worktree)" ]
}

@test "merged lists a worktree whose commits are all on the default branch" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  wt="$ROOT_GIT/.claude/worktrees/demo"
  [ -z "$("$BIN/quorum-branch" merged)" ]
  commit_in "$wt" one
  [ -z "$("$BIN/quorum-branch" merged)" ]
  git merge -q --ff-only feat/demo
  [ "$("$BIN/quorum-branch" merged)" = "$(printf 'demo\t%s' "$wt")" ]
}

@test "the worktree is recorded with symlinks resolved, as --code prints it" {
  # A symlink to the repo where `ln -s` makes one; a directory junction where it copies (Git Bash on Windows).
  if ln_links; then
    ln -s "$ROOT_REAL" "$WORK-link"
  else
    (cd "$WORK/.." && MSYS2_ARG_CONV_EXCL='*' cmd /c "mklink /J ${WORK##*/}-link ${WORK##*/}") >/dev/null
  fi
  [ -L "$WORK-link" ]
  cd "$WORK-link"
  export CLAUDE_PROJECT_DIR="$WORK-link"
  path=$("$BIN/quorum-branch" start demo --worktree | sed -n 2p)
  [ "$path" = "$ROOT_GIT/.claude/worktrees/demo" ]
  [ "$("$BIN/quorum-state" --task demo get worktree)" = "$(cd "$path" && "$BIN/quorum-active-task" --code)" ]
}

@test "falling back: remove the new worktree, then start checks the same branch out in place" {
  "$BIN/quorum-branch" start demo --worktree >/dev/null
  base=$("$BIN/quorum-state" --task demo get base_sha)
  "$BIN/quorum-branch" remove demo >/dev/null
  run "$BIN/quorum-branch" start demo
  [ "$status" -eq 0 ]; [ "$output" = feat/demo ]
  [ "$(git branch --show-current)" = feat/demo ]
  [ "$("$BIN/quorum-state" --task demo get base_sha)" = "$base" ]
  [ -z "$("$BIN/quorum-state" --task demo get worktree)" ]
  [ -z "$(git status --porcelain)" ]
}
