#!/usr/bin/env bats
load ../helpers

# A repo with a map; the hook acts only for the session quorum-map enter named.
setup() {
  make_repo
  mkdir -p app && echo 'print(1)' > app/report.py
  "$BIN/quorum-map" --map billing init "Usage billing" >/dev/null
  "$BIN/quorum-map" enter s1 billing
  export CLAUDE_PROJECT_DIR="$WORK"
}
teardown() { cleanup_repo; }

edit() { jq -n --arg s "${3:-s1}" --arg t "${2:-Edit}" --arg p "$1" '{session_id: $s, tool_name: $t, tool_input: {file_path: $p}}' | "$HOOKS/map-guard.sh"; }
bash_cmd() { jq -n --arg s "${2:-s1}" --arg c "$1" '{session_id: $s, tool_name: "Bash", tool_input: {command: $c}}' | "$HOOKS/map-guard.sh"; }

@test "in a map session, the repo's files can't be edited, but the map's can" {
  run edit app/report.py;                   [ "$status" -eq 2 ]
  [[ "$output" == *"BLOCKED BY QUORUM"* ]]; [[ "$output" == *"plans and never builds"* ]]; [[ "$output" == *"quorum-map leave s1"* ]]
  run edit "$WORK/README.md" Write;         [ "$status" -eq 2 ]
  run edit .tasks/map-billing/map.md;       [ "$status" -eq 0 ]
  run edit "$WORK/.tasks/map-billing/prototypes/01-plans.html" Write; [ "$status" -eq 0 ]
  run edit "$BATS_TEST_TMPDIR/notes.md" Write; [ "$status" -eq 0 ]
}

@test "a Windows path, with backslashes or a drive letter, is placed like any other" {
  win() { printf '%s' "${1//\//\\}"; }
  run edit "$(win "$WORK/app/report.py")";                     [ "$status" -eq 2 ]
  run edit 'app\report.py';                                    [ "$status" -eq 2 ]
  run edit "$(win "$WORK/.tasks/map-billing/map.md")" Write;   [ "$status" -eq 0 ]
  run edit 'C:\Users\me\notes.md' Write;                       [ "$status" -eq 0 ]
  run edit 'C:/Users/me/notes.md' Write;                       [ "$status" -eq 0 ]
}

@test "Bash writes into the repo, commits, and starting a build are blocked; reading and .tasks/ writes aren't" {
  run bash_cmd 'echo x > app/new.py';                [ "$status" -eq 2 ]
  run bash_cmd "sed -i '' s/a/b/ app/report.py";     [ "$status" -eq 2 ]
  run bash_cmd 'git add -A && git commit -m wip';    [ "$status" -eq 2 ]
  run bash_cmd 'git -C . push origin HEAD';          [ "$status" -eq 2 ]
  run bash_cmd 'quorum-branch start billing-api';    [ "$status" -eq 2 ]
  run bash_cmd 'git log --oneline | head -5';        [ "$status" -eq 0 ]
  run bash_cmd 'cat app/report.py';                  [ "$status" -eq 0 ]
  run bash_cmd 'echo q > .tasks/map-billing/research/01.md'; [ "$status" -eq 0 ]
  run bash_cmd 'git commit-tree --help >/dev/null';  [ "$status" -eq 0 ]
}

@test "Bash running quorum-branch merge is blocked in a map session, by name or by path" {
  run bash_cmd 'quorum-branch merge billing-api';    [ "$status" -eq 2 ]; [[ "$output" == *"quorum-branch merge"* ]]
  run bash_cmd '"$BIN/quorum-branch" merge x';       [ "$status" -eq 2 ]
  run bash_cmd '"C:\Users\First Last\q\bin\quorum-branch" merge x'; [ "$status" -eq 2 ]
  run bash_cmd 'env quorum-branch merge x';          [ "$status" -eq 2 ]
  run bash_cmd 'FOO=1 quorum-branch merge x';        [ "$status" -eq 2 ]
  run bash_cmd 'quorum-branch merge x' s2;           [ "$status" -eq 0 ]
  run bash_cmd 'echo quorum-branch merge';           [ "$status" -eq 0 ]
  run bash_cmd "rg -n 'quorum-branch start|quorum-branch merge' bin"; [ "$status" -eq 0 ]
  run bash_cmd 'echo "a; quorum-branch merge x"';    [ "$status" -eq 0 ]
}

@test "a backslash-escaped quote doesn't hide a later quorum-branch merge or start stage" {
  run bash_cmd "echo it\\'s; quorum-branch merge x";       [ "$status" -eq 2 ]
  [[ "$output" == *"quorum-branch merge"* ]]
  run bash_cmd 'echo \"; quorum-branch start x';           [ "$status" -eq 2 ]
  run bash_cmd 'echo "x\" " ; quorum-branch merge y';      [ "$status" -eq 2 ]
  run bash_cmd 'quorum-branch \
merge x';                                                  [ "$status" -eq 2 ]
  run bash_cmd 'echo "a\"; quorum-branch merge x; \""';    [ "$status" -eq 0 ]
  run bash_cmd "echo 'a\\'; quorum-branch merge x";        [ "$status" -eq 2 ]
  run bash_cmd "ls 'C:\\tmp\\'; quorum-branch merge x";    [ "$status" -eq 2 ]
}

@test "other sessions, and the session after quorum-map leave, aren't affected" {
  run edit app/report.py Edit s2;           [ "$status" -eq 0 ]
  run bash_cmd 'git commit -m x' s2;        [ "$status" -eq 0 ]
  "$BIN/quorum-map" leave s1
  run edit app/report.py;                   [ "$status" -eq 0 ]
}

@test "a write a cd puts in the map's folder, or that names a variable, isn't blocked; a cd into the code still is" {
  mkdir -p .tasks/map-billing/research
  run bash_cmd 'cd .tasks/map-billing/research && cat > 01.md <<EOF2
notes
EOF2';                                                     [ "$status" -eq 0 ]
  run bash_cmd 'echo x > $TMPDIR/scratch.txt';            [ "$status" -eq 0 ]
  run bash_cmd 'cd app && echo x > report.py';            [ "$status" -eq 2 ]
}
