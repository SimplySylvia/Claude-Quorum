#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

# A task `demo` on feat/demo, branched from main at the init commit. .tasks/ isn't ignored here, so the record
# itself has to leave it out.
setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  "$BIN/quorum-state" --task demo init MEDIUM BUILDING
  git checkout -q -b feat/demo
  T=$'\t'
  LIST="$WORK/.tasks/demo/files.tsv"
}
teardown() { chmod -R u+w "$WORK" 2>/dev/null || true; cleanup_repo; }

qs() { "$BIN/quorum-state" --task demo "$@"; }
record() { "$BIN/quorum-files" "$@" record; }
commit() { git add -- "$@" && git commit -q -m "change $*"; }
# The build starts here: main moves up to HEAD, as the task branch starts from the default branch's tip.
start_build() {
  git checkout -q main && git merge -q --ff-only feat/demo && git checkout -q feat/demo
  qs set base_sha "$(git rev-parse HEAD)"
}
# The row for a path, and the row we expect from its 7 fields.
row() { awk -F '\t' -v p="$1" 'NR > 1 && $4 == p' "$LIST"; }
want() { local IFS="$T"; printf '%s' "$*"; }
paths() { tail -n +2 "$LIST" | cut -f 4 | tr '\n' ' '; }
# Nothing but files.tsv, state.md, plan.md and the record of what happened in the task folder, and no scratch file in .tasks/.
no_temp() {
  [ -z "$(ls -A "$WORK/.tasks/demo" | grep -v -x -e files.tsv -e state.md -e plan.md -e record.tsv)" ]
  [ -z "$(ls -A "$WORK/.tasks" | grep -v -x -e demo -e .active)" ]
}

@test "record writes files.tsv with its header and sorted tab-separated rows, atomically" {
  record
  head -n 1 "$LIST" | grep -Eq '^# quorum-files 1 head=[0-9a-f]{40} base=- since=- recorded=[0-9]+$'
  [ "$(wc -l < "$LIST" | tr -d ' ')" = 1 ]

  start_build; base=$(git rev-parse HEAD)
  mkdir a; printf 'x\n' > b.txt; printf 'x\n' > a/b.txt; commit b.txt a/b.txt
  printf 'x\n' > C.txt; printf 'x\ny\n' > a.txt
  before=$(ls -i "$LIST" | awk '{ print $1 }')
  record
  head -n 1 "$LIST" | grep -Eq "^# quorum-files 1 head=$(git rev-parse HEAD) base=$base since=- recorded=[0-9]+\$"
  [ -z "$(awk -F '\t' 'NR > 1 && NF != 7' "$LIST")" ]
  [ "$(paths)" = "C.txt a.txt a/b.txt b.txt " ]
  [ "$(tail -n +2 "$LIST" | cut -f 4 | LC_ALL=C sort)" = "$(tail -n +2 "$LIST" | cut -f 4)" ]
  # Moved into place, not rewritten: a new file each time.
  [ "$(ls -i "$LIST" | awk '{ print $1 }')" != "$before" ]
  no_temp
}

@test "record lists modified, added, deleted, renamed, untracked, and binary files with their line counts" {
  printf '1\n2\n3\n' > mod1.txt; printf '1\n2\n' > mod2.txt; printf 'a\nb\nc\n' > del.txt
  for i in 1 2 3 4 5 6 7 8 9 10; do echo "line $i"; done > old.txt
  printf '*.log\n' > .gitignore; printf '\0a' > tracked.bin
  commit mod1.txt mod2.txt del.txt old.txt .gitignore tracked.bin
  start_build

  printf '4\n' >> mod1.txt; printf 'n\n' > new.txt; git rm -q del.txt
  git mv old.txt renamed.txt; sed 's/^line 10$/line ten/' renamed.txt > r.tmp && mv r.tmp renamed.txt
  printf '\0b' > tracked.bin
  commit mod1.txt new.txt renamed.txt tracked.bin
  printf '3\n' >> mod2.txt
  printf '1\n2\n3\n4\n' > four.txt; printf '\0\1\2' > blob.bin; echo ignored > x.log
  echo note > .tasks/demo/note.md
  # An untracked nested repo and a FIFO are neither regular files nor symlinks.
  mkdir sub; echo s > sub/s.txt; git -C sub init -q; git -C sub add s.txt; git -C sub -c user.name=t -c user.email=t@example.com commit -q -m s
  mkfifo pipe

  run --separate-stderr record
  [ "$status" -eq 0 ]; [ -z "$stderr" ]
  [ "$(row mod1.txt)" = "$(want M 1 0 mod1.txt - - -)" ]
  [ "$(row mod2.txt)" = "$(want M 1 0 mod2.txt - - -)" ]
  [ "$(row new.txt)" = "$(want A 1 0 new.txt - - -)" ]
  [ "$(row del.txt)" = "$(want D 0 3 del.txt - - -)" ]
  [ "$(row renamed.txt)" = "$(want R 1 1 renamed.txt old.txt - -)" ]
  [ "$(row four.txt)" = "$(want A 4 0 four.txt - - -)" ]
  [ "$(row tracked.bin)" = "$(want M bin bin tracked.bin - - -)" ]
  [ "$(row blob.bin)" = "$(want A bin bin blob.bin - - -)" ]
  [ "$(paths)" = "blob.bin del.txt four.txt mod1.txt mod2.txt new.txt renamed.txt tracked.bin " ]
}

@test "record counts an untracked link, to a directory too, as 1 line and an unreadable untracked file as bin" {
  start_build
  printf 'x\n' > ok.txt
  mkdir dir; echo d > dir/d.txt; git add dir/d.txt; git commit -q -m dir
  # The links need ln -s to make one: where it copies (Git Bash without the right to make symlinks), there is no
  # untracked link to count, and only the unreadable file is checked.
  links=no
  if ln_links; then ln -s dir dirlink; ln -s nowhere dangling; links=yes; fi
  # As root, or as an elevated Windows administrator, the file stays readable and counts its one line.
  printf 'secret\n' > unreadable.txt
  if deny_read unreadable.txt; then counts='bin bin'; else counts='1 0'; fi

  run --separate-stderr record
  allow_read unreadable.txt
  [ "$status" -eq 0 ]; [ -z "$stderr" ]
  [ "$(row ok.txt)" = "$(want A 1 0 ok.txt - - -)" ]
  # shellcheck disable=SC2086  # two fields
  [ "$(row unreadable.txt)" = "$(want A $counts unreadable.txt - - -)" ]
  if [ "$links" = yes ]; then
    [ "$(row dangling)" = "$(want A 1 0 dangling - - -)" ]
    [ "$(row dirlink)" = "$(want A 1 0 dirlink - - -)" ]
    [ "$(paths)" = "dangling dir/d.txt dirlink ok.txt unreadable.txt " ]
  else
    [ "$(paths)" = "dir/d.txt ok.txt unreadable.txt " ]
  fi
}

@test "record diffs against the merge-base, so a rebase adds no upstream files" {
  start_build; base=$(git rev-parse HEAD)
  echo t > task.txt; commit task.txt
  git checkout -q main
  echo u > upstream.txt; commit upstream.txt
  git checkout -q feat/demo
  git rebase -q main
  mb=$(git merge-base HEAD main)
  [ "$mb" != "$base" ]

  record
  head -n 1 "$LIST" | grep -Eq "^# quorum-files 1 head=$(git rev-parse HEAD) base=$mb since=- "
  [ "$(paths)" = "task.txt " ]
  [ -z "$(row upstream.txt)" ]
}

@test "record runs git in the task worktree and writes the list to the task folder" {
  echo s > shared.txt; commit shared.txt
  qs set base_sha "$(git rev-parse HEAD)"
  git checkout -q main
  git merge -q --ff-only feat/demo
  wt="$BATS_TEST_TMPDIR/wt"
  git worktree add -q "$wt" feat/demo
  qs set worktree "$wt"
  echo c > "$wt/wt-committed.txt"; git -C "$wt" add wt-committed.txt; git -C "$wt" commit -q -m c
  echo more >> "$wt/wt-committed.txt"
  echo n > "$wt/wt-new.txt"
  # The main tree has changes of its own, which aren't the task's.
  echo main > main-only.txt; echo edited >> shared.txt

  run --separate-stderr record --task demo
  [ "$status" -eq 0 ]; [ -z "$stderr" ]
  [ -f "$WORK/.tasks/demo/files.tsv" ]
  [ ! -e "$wt/.tasks" ]
  head -n 1 "$LIST" | grep -Eq "^# quorum-files 1 head=$(git -C "$wt" rev-parse HEAD) "
  [ "$(row wt-committed.txt)" = "$(want A 2 0 wt-committed.txt - - -)" ]
  [ "$(row wt-new.txt)" = "$(want A 1 0 wt-new.txt - - -)" ]
  [ "$(paths)" = "wt-committed.txt wt-new.txt " ]
}

@test "record joins each file to the plan steps whose line names it, and lists planned files not yet changed" {
  echo e > exist.ts; commit exist.ts
  cat > .tasks/demo/plan.md <<'MD'
# Plan: demo

## Steps
1. **Add a** — `a.ts` · requirements: 1
   - Reuses: `reuse-only.ts:4`, `a.ts`
2. **The `file_icons` option** — `c.ts`, run `quorum-files record` · requirements: 2
3. **More** — `a.ts:12`, `b.ts`, `exist.ts`, `-rf`, `lib/`, `.tasks/demo/plan.md` · requirements: 3
4. **Docs** — `d.md` · requirements: 1 · see `after.ts`

## Tests
1. `not-a-step.ts`
MD

  # Before the build starts: only the planned rows.
  record
  head -n 1 "$LIST" | grep -Eq ' base=- since=- '
  [ "$(paths)" = "a.ts b.ts c.ts d.md exist.ts " ]
  [ "$(row a.ts)" = "$(want A - - a.ts - 1,3 -)" ]
  [ "$(row exist.ts)" = "$(want M - - exist.ts - 3 -)" ]

  start_build
  printf '1\n2\n' > a.ts; commit a.ts
  record
  [ "$(row a.ts)" = "$(want A 2 0 a.ts - 1,3 -)" ]
  [ "$(row b.ts)" = "$(want A - - b.ts - 3 -)" ]
  [ "$(row c.ts)" = "$(want A - - c.ts - 2 -)" ]
  [ "$(row exist.ts)" = "$(want M - - exist.ts - 3 -)" ]
  [ "$(paths)" = "a.ts b.ts c.ts d.md exist.ts " ]

  rm .tasks/demo/plan.md
  record
  [ "$(row a.ts)" = "$(want A 2 0 a.ts - - -)" ]
  [ "$(paths)" = "a.ts " ]
}

@test "record reads the files of a step line in each form a plan writes it" {
  cat > .tasks/demo/plan.md <<'MD'
# Plan: demo

## Steps
1. **`not-this.ts` changes** — `dash.ts` · requirements: 1
2. **`not-this.ts` changes.** Files: `files.ts` and `two.ts` (new) · requirements: 2
3. **`not-this.ts` changes.** `bare.ts` · requirements: 3
4. Plain `not-this.ts` title — `plain.ts` · requirements: 4
5. **Read the `skills/**` tree — `not-this.ts`** — `stars.ts` · requirements: 5
6. **`not-this.ts`: already built.** No file changes · requirements: 6
MD
  record
  [ "$(paths)" = "bare.ts dash.ts files.ts plain.ts stars.ts two.ts " ]
  [ "$(row dash.ts)" = "$(want A - - dash.ts - 1 -)" ]
  [ "$(row two.ts)" = "$(want A - - two.ts - 2 -)" ]
  [ "$(row bare.ts)" = "$(want A - - bare.ts - 3 -)" ]
}

@test "record gives a changed file no step names the steps that name its folder or a pattern it matches" {
  start_build
  mkdir -p evals/new/graders agents/old lib
  for f in evals/new/case.yaml evals/new/graders/a.md agents/a.md agents/b.md agents/old/c.md lib/x.ts evalsx.ts; do echo x > "$f"; done
  cat > .tasks/demo/plan.md <<'MD'
# Plan: demo

## Steps
1. **The case** — `evals/new/` (`case.yaml`) · requirements: 1
2. **The agents** — `agents/*.md` (all), `agents/b.md`, `none/*.md` · requirements: 2
3. **Both** — `evals/**`, `agents/b.md` · requirements: 3
MD
  record
  [ "$(row evals/new/graders/a.md)" = "$(want A 1 0 evals/new/graders/a.md - 1,3 -)" ]
  [ "$(row agents/a.md)" = "$(want A 1 0 agents/a.md - 2 -)" ]
  # A step's own name for a file wins, `*` stays in one folder, and a pattern that matched has no row of its own.
  [ "$(row agents/b.md)" = "$(want A 1 0 agents/b.md - 2,3 -)" ]
  [ "$(row agents/old/c.md)" = "$(want A 1 0 agents/old/c.md - - -)" ]
  [ "$(row lib/x.ts)" = "$(want A 1 0 lib/x.ts - - -)" ]
  [ "$(row evalsx.ts)" = "$(want A 1 0 evalsx.ts - - -)" ]
  [ -z "$(row 'agents/*.md')" ]
  [ -n "$(row 'none/*.md')" ]
}

@test "record gives a planned delete letter D" {
  printf 'a\nb\nc' > old.ts; printf '\0\1' > blob.bin; mkdir legacy; echo x > legacy/x.ts; echo k > kept.ts
  commit old.ts blob.bin legacy/x.ts kept.ts
  cat > .tasks/demo/plan.md <<'MD'
# Plan: demo

## Steps
1. **Remove the old code** — `old.ts:12`, `old.ts` (delete), `blob.bin` (delete), `legacy` (delete), `gone.ts` (delete), `.tasks/demo/x.md` (delete), `kept.ts`, `new.ts` · requirements: 15
MD

  record
  [ "$(row old.ts)" = "$(want D 0 3 old.ts - 1 -)" ]
  [ "$(row blob.bin)" = "$(want D - - blob.bin - 1 -)" ]
  [ "$(row legacy)" = "$(want M - - legacy - 1 -)" ]
  [ "$(row gone.ts)" = "$(want A - - gone.ts - 1 -)" ]
  [ "$(row kept.ts)" = "$(want M - - kept.ts - 1 -)" ]
  [ "$(row new.ts)" = "$(want A - - new.ts - 1 -)" ]
  [ "$(paths)" = "blob.bin gone.ts kept.ts legacy new.ts old.ts " ]
  [ "$(wc -l < "$LIST" | tr -d ' ')" = 7 ]
}

@test "record marks files changed since the last round sha" {
  printf 'x\n' > x.txt; printf 'y\n' > y.txt; commit x.txt y.txt
  start_build
  printf 'x2\n' >> x.txt; printf 'y2\n' >> y.txt; commit x.txt y.txt
  record
  head -n 1 "$LIST" | grep -Eq ' since=- '
  [ -z "$(awk -F '\t' 'NR > 1 && $7 != "-"' "$LIST")" ]

  round=$(git rev-parse HEAD); qs push round_shas "$round"
  printf 'x3\n' >> x.txt; commit x.txt
  printf 'u\n' > u.txt
  record
  head -n 1 "$LIST" | grep -Eq " since=$round "
  [ "$(row x.txt | cut -f 7)" = 1 ]
  [ "$(row y.txt | cut -f 7)" = 0 ]
  [ "$(row u.txt | cut -f 7)" = 1 ]
}

@test "record exits 0 and keeps the earlier list when git fails, and a usage error exits non-zero" {
  start_build
  echo f > f.txt; echo g > g.txt; commit f.txt g.txt
  record
  cp "$LIST" "$BATS_TEST_TMPDIR/earlier"
  echo more >> f.txt; echo more >> g.txt
  kept() { cmp "$LIST" "$BATS_TEST_TMPDIR/earlier" && no_temp; }

  # Every git call fails.
  broken="$BATS_TEST_TMPDIR/broken"; mkdir -p "$broken"
  printf '#!/bin/sh\nexit 1\n' > "$broken/git"; chmod +x "$broken/git"
  run --separate-stderr env PATH="$broken:$PATH" QUORUM_GIT_CANDIDATES="$broken/git" "$BIN/quorum-files" --task demo record
  [ "$status" -eq 0 ]; [ "${#stderr_lines[@]}" -eq 1 ]; [[ "$stderr" == "quorum-files: "* ]]
  kept

  # Only the diffs fail, after the earlier git calls worked.
  real=$(command -v git); numstat="$BATS_TEST_TMPDIR/numstat"; mkdir -p "$numstat"
  printf '#!/bin/sh\ncase " $* " in *" --numstat "*) exit 1 ;; esac\nexec "%s" "$@"\n' "$real" > "$numstat/git"
  chmod +x "$numstat/git"
  run --separate-stderr env PATH="$numstat:$PATH" QUORUM_GIT_CANDIDATES="$numstat/git" "$BIN/quorum-files" --task demo record
  [ "$status" -eq 0 ]; [ "${#stderr_lines[@]}" -eq 1 ]
  kept

  # Only the untracked file's own count fails: git prints no record, so the list is kept, not filled with bin.
  echo u > untracked.txt
  noindex="$BATS_TEST_TMPDIR/noindex"; mkdir -p "$noindex"
  printf '#!/bin/sh\ncase " $* " in *" --no-index "*) exit 1 ;; esac\nexec "%s" "$@"\n' "$real" > "$noindex/git"
  chmod +x "$noindex/git"
  run --separate-stderr env PATH="$noindex:$PATH" QUORUM_GIT_CANDIDATES="$noindex/git" "$BIN/quorum-files" --task demo record
  [ "$status" -eq 0 ]; [ "${#stderr_lines[@]}" -eq 1 ]
  kept
  rm untracked.txt

  # No active task and no --task: a detached HEAD, and no .tasks/.active.
  git checkout -q --detach
  run --separate-stderr "$BIN/quorum-files" record
  [ "$status" -eq 0 ]; [ "${#stderr_lines[@]}" -eq 1 ]
  kept
  git checkout -q feat/demo

  # The worktree is gone.
  qs set worktree "$BATS_TEST_TMPDIR/gone"
  run --separate-stderr record
  [ "$status" -eq 0 ]; [ "${#stderr_lines[@]}" -eq 1 ]
  kept
  qs clear worktree

  # The task folder can't be written (where it can be made so: not as root or an elevated Windows administrator).
  if deny_write "$WORK/.tasks/demo"; then
    run --separate-stderr record
    allow_write "$WORK/.tasks/demo"
    [ "$status" -eq 0 ]; [ "${#stderr_lines[@]}" -eq 1 ]
    kept
  fi

  run "$BIN/quorum-files" frobnicate; [ "$status" -ne 0 ]
  run "$BIN/quorum-files" record --task '../x'; [ "$status" -ne 0 ]
  run "$BIN/quorum-files" record extra; [ "$status" -ne 0 ]
  kept
}

@test "record edge cases: no changes, a space and unicode in a path, a tab in a path, and no default branch" {
  # No changes yet: the header alone.
  start_build
  run --separate-stderr record
  [ "$status" -eq 0 ]; [ -z "$stderr" ]
  [ "$(wc -l < "$LIST" | tr -d ' ')" = 1 ]

  # A space and unicode, committed and untracked; a tab, committed, and a newline, untracked, which record leaves out
  # with one stderr line. NTFS holds no tab or newline in a name, so on Windows those two paths can't exist.
  mkdir docs; echo n > "docs/café notes.md"; commit "docs/café notes.md"
  echo n > "naïve file.txt"
  warned=0
  if ! on_windows; then
    tab=$(printf 'tab\there.txt'); nl=$(printf 'new\nline.txt')
    echo t > "$tab"; commit "$tab"; echo l > "$nl"
    warned=1
  fi
  run --separate-stderr record
  [ "$status" -eq 0 ]; [ "${#stderr_lines[@]}" -eq "$warned" ]
  [ "$(row "docs/café notes.md")" = "$(want A 1 0 "docs/café notes.md" - - -)" ]
  [ "$(row "naïve file.txt")" = "$(want A 1 0 "naïve file.txt" - - -)" ]
  [ "$(paths)" = "docs/café notes.md naïve file.txt " ]
  [ -z "$(awk -F '\t' 'NR > 1 && NF != 7' "$LIST")" ]

  # No default branch: no origin, no main or master, so quorum-branch default is the current branch.
  other="$BATS_TEST_TMPDIR/trunk"; mkdir -p "$other"; cd "$other"
  git init -q -b trunk; git config user.name t; git config user.email t@example.com
  git commit -q --allow-empty -m init
  "$BIN/quorum-state" --task solo init MEDIUM BUILDING
  first=$(git rev-parse HEAD); "$BIN/quorum-state" --task solo set base_sha "$first"
  echo f > feature.txt; commit feature.txt
  run --separate-stderr "$BIN/quorum-files" --task solo record
  [ "$status" -eq 0 ]; [ -z "$stderr" ]
  head -n 1 .tasks/solo/files.tsv | grep -Eq " base=$first "
  [ "$(awk -F '\t' 'NR > 1 { print $1, $4 }' .tasks/solo/files.tsv)" = "A feature.txt" ]
}
