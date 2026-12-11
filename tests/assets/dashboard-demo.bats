#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() { DEMO="$(mktemp -d)"; unset CLAUDE_PROJECT_DIR; }
teardown() { rm -rf "$DEMO"; }

SCRIPT="$REPO_ROOT/assets/src/dashboard-demo.sh"
state() { CLAUDE_PROJECT_DIR="$DEMO/$1" "$BIN/quorum-state" --task csv-export "${@:2}"; }

@test "review: round 2 on the task branch, two reviewers in, the build proof behind HEAD" {
  run "$SCRIPT" "$DEMO/review"
  [ "$status" -eq 0 ]
  [ "$(git -C "$DEMO/review" branch --show-current)" = "feat/csv-export" ]
  run state review get status; [ "$output" = "IN_REVIEW" ]
  run state review get round;  [ "$output" = "2" ]
  [ -f "$DEMO/review/.tasks/csv-export/review/round-2/logic.md" ]
  [ ! -e "$DEMO/review/.tasks/csv-export/review/round-2/votes.md" ]
  grep -q '^Result: 1 FAIL' "$DEMO/review/.tasks/csv-export/proof-build.md"
  [ -z "$(git -C "$DEMO/review" status --porcelain)" ]
  # another task builds in its own worktree, for the pane's Other tasks list
  [ "$(CLAUDE_PROJECT_DIR="$DEMO/review" "$BIN/quorum-state" --task summary-dollars get status)" = BUILDING ]
  [ "$(git -C "$DEMO/review/.claude/worktrees/summary-dollars" branch --show-current)" = feat/summary-dollars ]
}

@test "blind: the review converged and blind run 1 is saved" {
  run "$SCRIPT" "$DEMO/blind" --stage blind
  [ "$status" -eq 0 ]
  run state blind get status;     [ "$output" = "BLIND-TEST" ]
  run state blind get blind_runs; [ "$output" = "1" ]
  grep -q '^Result: REACHED' "$DEMO/blind/.tasks/csv-export/blind/blind-1.md"
}

@test "done: AWAITING-HUMAN passes the proof gate, with the PR recorded" {
  run "$SCRIPT" "$DEMO/done" --stage done
  [ "$status" -eq 0 ]
  run state done get status; [ "$output" = "AWAITING-HUMAN" ]
  run state done get pr;     [ "$output" = "https://github.com/acme/sales-report/pull/42" ]
  grep -q "^Proof: csv-export at $(git -C "$DEMO/done" rev-parse --short HEAD)" "$DEMO/done/.tasks/csv-export/proof-final.md"
}

@test "plan: the output names the ticket's place in DEST, not quorum-ticket's 'in the repo root'" {
  run "$SCRIPT" "$DEMO/plan" --stage plan
  [ "$status" -eq 0 ]
  # [ ] rather than [[ ]]: bash 3.2 doesn't stop a test on a failed [[ ]] that isn't its last line
  [ "${output/repo root/}" = "$output" ]
  line="Its ticket is at $DEMO/plan/.tasks/csv-export/ticket.md."
  [ "${output/"$line"/}" != "$output" ]
}

@test "plan: PLANNING with a ticket, a reviewed round with IDs, and a plan quorum-validate passes" {
  run "$SCRIPT" "$DEMO/plan" --stage plan
  [ "$status" -eq 0 ]
  t="$DEMO/plan/.tasks/csv-export"
  run state plan get status;      [ "$output" = "PLANNING" ]
  run state plan get plan_rounds; [ "$output" = "1" ]
  grep -q '^- AC1: ' "$t/ticket.md"
  [ "$(awk -F'\t' '$4 == "app/legacy_csv.py" { print $1 " " $3 }' "$t/files.tsv")" = "D 12" ]
  grep -qx 'ID: L1' "$t/plan-review/round-1/survivors.md"
  run env CLAUDE_PROJECT_DIR="$DEMO/plan" "$BIN/quorum-validate" --task csv-export plan
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "the plan-stage demo has a Flow a Contract and a new file" {
  run "$SCRIPT" "$DEMO/plan" --stage plan
  [ "$status" -eq 0 ]
  t="$DEMO/plan/.tasks/csv-export"
  # the four edges, with frontend, backend and data kinds on their first mentions
  grep -qxF -- '- shell (frontend, existing) -> export command (backend, new, step 1): report.py export' "$t/plan.md"
  grep -qxF -- '- export command -> sales data (data, existing): load(DATA_FILE)' "$t/plan.md"
  grep -qxF -- '- spreadsheet (frontend, existing) -> export command: GET /export.csv while report.py export --serve runs' "$t/plan.md"
  grep -qxF -- '- export command -> csv writer (backend, existing, step 2): quotes every field' "$t/plan.md"
  [ "$(awk '/^## Flow$/ { f = 1; next } /^## / { f = 0 } f && / -> / { n++ } END { print n + 0 }' "$t/plan.md")" = 4 ]
  [ "$(sed -n '/^## Contract$/,/^## /s/^- \*\*Endpoint:\*\* //p' "$t/plan.md")" = "GET /export.csv" ]
  grep -qxF -- '- **Response (backend):** the rows as CSV with a header row' "$t/plan.md"
  # the endpoint is the export command's, as step 1 says, so the Contract and the steps describe one export
  awk '/^1\. /, /^2\. /' "$t/plan.md" | tr '\n' ' ' | grep -qF '`report.py export --serve` answers GET /export.csv'
  # step 1 names the new file and stays backend, and files.tsv marks the file added
  step1=$(grep '^1\. ' "$t/plan.md"); f='`app/export_cli.py`'
  [ "${step1/"$f"/}" != "$step1" ]
  [ "$(awk '/^1\. /, /^2\. /' "$t/plan.md" | grep -c '^   - Kind: backend$')" = 1 ]
  [ "$(awk -F'\t' '$4 == "app/export_cli.py" { print $1 }' "$t/files.tsv")" = "A" ]
  [ ! -e "$DEMO/plan/app/export_cli.py" ]
}

@test "the plan demo flow and contract name the same export and step 3 says why it runs beside step 1" {
  run "$SCRIPT" "$DEMO/plan" --stage plan
  [ "$status" -eq 0 ]
  t="$DEMO/plan/.tasks/csv-export"
  # one Flow edge names the served export the Contract and step 1 describe
  [ "$(awk '/^## Flow$/ { f = 1; next } /^## / { f = 0 } f && / -> / && /--serve/ && /GET \/export\.csv/ { n++ } END { print n + 0 }' "$t/plan.md")" = 1 ]
  # step 3's Why says why it can run beside step 1
  step3=$(awk '/^3\. /, /^4\. /' "$t/plan.md" | tr '\n' ' ')
  [ "${step3/can run beside step 1/}" != "$step3" ]
  [ "${step3/"a file step 1 doesn't touch"/}" != "$step3" ]
  # and says its quoting cases are written first and fail until step 2 lands, without moving it out of wave 1
  [ "${step3/"its quoting cases are written first and fail until step 2 lands, by design"/}" != "$step3" ]
  [ "${step3/"its quoting cases pass once step 2 lands"/}" = "$step3" ]
  [ "$(awk '/^3\. /, /^4\. /' "$t/plan.md" | grep -c '^   - Depends on: none$')" = 1 ]
}

@test "plan: the task has a rendered plan.html and --help names it" {
  run "$SCRIPT" "$DEMO/plan" --stage plan
  [ "$status" -eq 0 ]
  page="$DEMO/plan/.tasks/csv-export/plan.html"
  [ -s "$page" ]
  grep -qF 'id="plan-data"' "$page"
  run "$SCRIPT" --help
  [ "$status" -eq 0 ]
  [ "${output/plan.html/}" != "$output" ]
  # The help gives the command that draws it again, with this repo's path, run from inside DEST; that command,
  # as given, does.
  line="cd DEST && $REPO_ROOT/bin/quorum-render-plan --task csv-export"; [ "${output/"$line"/}" != "$output" ]
  # And beside it, the same with --out, which still finds the task from DEST.
  line="cd DEST && $REPO_ROOT/bin/quorum-render-plan --task csv-export --out "; [ "${output/"$line"/}" != "$output" ]
  [ "${output/<this repo>/}" = "$output" ]
  rm "$page"
  run bash -c 'cd "$1" && "$2/bin/quorum-render-plan" --task csv-export' _ "$DEMO/plan" "$REPO_ROOT"
  [ "$status" -eq 0 ]
  [ -s "$page" ]
}

@test "refuses an existing folder and an unknown stage" {
  mkdir "$DEMO/taken"
  run "$SCRIPT" "$DEMO/taken";                [ "$status" -eq 1 ]
  [ "$output" = "dashboard-demo.sh: $DEMO/taken already exists: pass a new path, for example $DEMO/taken-2, or remove the old demo first" ]
  run "$SCRIPT" "$DEMO/x" --stage shipping;   [ "$status" -eq 1 ]
}

@test "an existing DEST gets a fresh path to try and nothing is written" {
  for d in "$DEMO/taken" "$DEMO/my demo"; do
    mkdir "$d"
    run --separate-stderr "$SCRIPT" "$d"
    [ "$status" -eq 1 ]
    [ -z "$output" ]
    [ "$stderr" = "dashboard-demo.sh: $d already exists: pass a new path, for example $d-2, or remove the old demo first" ]
    [ "${stderr/rm /}" = "$stderr" ]
    [ -z "$(ls -A "$d")" ]
    [ ! -e "$d-2" ]
  done
}

@test "the closing lines print this checkout bin path and the PATH line" {
  run --separate-stderr "$SCRIPT" "$DEMO/plan" --stage plan
  [ "$status" -eq 0 ]
  printf '%s\n' "$output" | grep -qxF "Quorum commands from this checkout: $REPO_ROOT/bin"
  printf '%s\n' "$output" | grep -qxF "To use them in a shell: export PATH=\"$REPO_ROOT/bin:"'$PATH"'
}

@test "a --stage with no value says the value is missing and builds nothing" {
  run "$SCRIPT" "$DEMO/x" --stage
  [ "$status" -eq 1 ]
  [ "$output" = "dashboard-demo.sh: --stage needs a value (plan, review, blind, done)" ]
  run "$SCRIPT" "$DEMO/x" --stage ""
  [ "$status" -eq 1 ]
  [ "$output" = "dashboard-demo.sh: --stage needs a value (plan, review, blind, done)" ]
  [ ! -e "$DEMO/x" ]
}

@test "--help and -h print the help, naming every stage, and build nothing" {
  for flag in --help -h; do
    run "$SCRIPT" "$flag"
    [ "$status" -eq 0 ]
    line="dashboard-demo.sh DEST [--stage plan|review|blind|done] [--map]"; [ "${output/"$line"/}" != "$output" ]
    line="PLANNING after plan review round 1"; [ "${output/"$line"/}" != "$output" ]
    line="DEST must not exist yet"; [ "${output/"$line"/}" != "$output" ]
    # the line right after it says how to build the demo again
    [ "$(printf '%s\n' "$output" | grep -A1 -xF 'DEST must not exist yet.' | tail -1)" = "To build it again, pass a new path, or remove the old demo folder first." ]
    [[ "$output" != *"#"* ]] || return 1
    [ ! -e "$flag" ]
  done
}

@test "--help prints a repo path holding & and \\ as it is" {
  # \ is a path separator on Windows, not a character a name can hold: there the path holds & alone.
  if on_windows; then d="$DEMO"'/a&b'; else d="$DEMO"'/a&b\c'; fi
  mkdir -p "$d/assets/src"
  cp "$SCRIPT" "$d/assets/src/"
  run "$d/assets/src/dashboard-demo.sh" --help
  [ "$status" -eq 0 ]
  line="$d/bin/quorum-render-plan --task csv-export"; [ "${output/"$line"/}" != "$output" ]
  line="claude --plugin-dir $d"; [ "${output/"$line"/}" != "$output" ]
}

@test "flags may come before DEST" {
  run "$SCRIPT" --stage plan "$DEMO/plan"
  [ "$status" -eq 0 ]
  run state plan get status; [ "$output" = "PLANNING" ]
  run "$SCRIPT" --stage blind;  [ "$status" -eq 1 ]; [[ "$output" == *"usage:"* ]]
  run "$SCRIPT" "$DEMO/a" "$DEMO/b"; [ "$status" -eq 1 ]; [[ "$output" == *"unknown argument"* ]]
}

@test "review: files.tsv lists an unplanned file and a fix awaiting re-review" {
  run "$SCRIPT" "$DEMO/review"
  [ "$status" -eq 0 ]
  list="$DEMO/review/.tasks/csv-export/files.tsv"
  [ -f "$list" ]
  # app/util.py is in the build commit, but no plan step names it
  [ "$(awk -F'\t' '$4 == "app/util.py" { print $6 }' "$list")" = "-" ]
  # round 1's fix changed app/report.py after round 1's round_shas entry
  [ "$(awk -F'\t' '$4 == "app/report.py" { print $7 }' "$list")" = "1" ]
  r1=$(state review last round_shas)
  head -1 "$list" | grep -q " since=$r1 "
  # the list is recorded after round 1's survivors.md, at least a second later
  recorded=$(head -1 "$list" | sed -n 's/.* recorded=\([0-9][0-9]*\)$/\1/p')
  survivors="$DEMO/review/.tasks/csv-export/review/round-1/survivors.md"
  mtime=$(stat -c %Y "$survivors" 2>/dev/null || stat -f %m "$survivors")
  [ -n "$recorded" ] && [ "$mtime" -lt "$recorded" ]
}

@test "the plan-stage fixture matches the demo builder" {
  run "$SCRIPT" "$DEMO/plan" --stage plan
  [ "$status" -eq 0 ]
  # The fixture holds fixed dates and SHAs: both sides read the time, full SHAs, short SHAs and dates as placeholders.
  run python3 -I -c '
import os, re, sys
fixture, task = sys.argv[1], sys.argv[2]
def norm(s):
    s = re.sub(r"recorded=[0-9]+", "recorded=<time>", s)
    s = re.sub(r"[0-9a-f]{40}", "<sha>", s)
    s = re.sub(r"(?<![0-9A-Za-z])[0-9a-f]{7,39}(?![0-9A-Za-z])", "<short>", s)
    return re.sub(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", "<date>", s)
keys = ["plan.md", "rd.md", "ticket.md", "files.tsv", "state.md", "plan-review/round-1/survivors.md"]
bad = 0
for k in keys:
    want = fixture + "/" + k
    if not os.path.exists(want):
        print("missing: " + k); bad = 1
    elif norm(open(want, encoding="utf-8").read()) != norm(open(task + "/" + k, encoding="utf-8").read()):
        print("differs: " + k); bad = 1
sys.exit(bad)
' "$REPO_ROOT/tests/fixtures/render-plan-demo" "$DEMO/plan/.tasks/csv-export"
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "done: the dashboard fixtures match the files the demo writes" {
  run "$SCRIPT" "$DEMO/done" --stage done
  [ "$status" -eq 0 ]
  # The fixture's placeholders, in the order its header comment gives: the time, then full SHAs, then short ones.
  run python3 -I -c '
import json, os, re, sys
fixture, task = sys.argv[1], sys.argv[2]
lines = open(fixture, encoding="utf-8").readlines() if os.path.exists(fixture) else []
line = [l for l in lines if l.startswith("export const DEMO_DONE = ")]
want = json.loads(line[0].split(" = ", 1)[1].rstrip().rstrip(";")) if line else {}
def norm(s):
    s = re.sub(r"recorded=[0-9]+", "recorded=<time>", s)
    s = re.sub(r"[0-9a-f]{40}", "<sha>", s)
    return re.sub(r"(?<![0-9A-Za-z])[0-9a-f]{7,39}(?![0-9A-Za-z])", "<short>", s)
keys = ["state.md", "rd.md", "eval.md", "proof-final.md", "files.tsv", "blind/blind-1.md", "blind/triage-1.md",
        "review/round-1/survivors.md", "review/round-2/survivors.md"]
bad = 0
for k in keys:
    got = norm(open(task + "/" + k, encoding="utf-8").read())
    if k not in want:
        print("missing: " + k); bad = 1
    elif want[k] != got:
        print("differs: " + k); bad = 1
    if k == "files.tsv" and not got.split("\n", 1)[0].endswith("recorded=<time>"):
        print("bad header: files.tsv"); bad = 1
sys.exit(bad)
' "$REPO_ROOT/tests/dashboard/fixtures/demo-done.ts" "$DEMO/done/.tasks/csv-export"
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "map: the dashboard fixtures match the files the demo writes" {
  run "$SCRIPT" "$DEMO/done" --stage done --map
  [ "$status" -eq 0 ]
  tickets=$(cd "$DEMO/done" && CLAUDE_PROJECT_DIR="$DEMO/done" "$BIN/quorum-map" --map csv-everywhere tickets)
  tasks=$(cd "$DEMO/done" && CLAUDE_PROJECT_DIR="$DEMO/done" "$BIN/quorum-map" --map csv-everywhere tasks)
  # The fixture's placeholders, in the order its header comment gives: the time, then full SHAs, then short ones.
  run python3 -I -c '
import glob, json, os, re, sys
fixture, root, tickets, tasks = sys.argv[1], sys.argv[2], sys.argv[3] + "\n", sys.argv[4] + "\n"
lines = open(fixture, encoding="utf-8").readlines() if os.path.exists(fixture) else []
def export(name):
    line = [l for l in lines if l.startswith("export const " + name + " = ")]
    return json.loads(line[0].split(" = ", 1)[1].rstrip().rstrip(";")) if line else None
def norm(s):
    s = re.sub(r"recorded=[0-9]+", "recorded=<time>", s)
    s = re.sub(r"[0-9a-f]{40}", "<sha>", s)
    return re.sub(r"(?<![0-9A-Za-z])[0-9a-f]{7,39}(?![0-9A-Za-z])", "<short>", s)
want = export("DEMO_MAP") or {}
keys = ["map-csv-everywhere/map.md", "map-csv-everywhere/tasks.md", "csv-export/state.md"]
keys += sorted(os.path.relpath(f, root).replace(os.sep, "/") for f in glob.glob(root + "/map-csv-everywhere/tickets/*.md"))
bad = 0
for k in keys:
    got = norm(open(root + "/" + k, encoding="utf-8").read())
    if k not in want:
        print("missing: " + k); bad = 1
    elif want[k] != got:
        print("differs: " + k); bad = 1
for k in want:
    if k not in keys:
        print("differs: " + k + " (the demo no longer writes it)"); bad = 1
for name, got in (("DEMO_MAP_TICKETS", tickets), ("DEMO_MAP_TASKS", tasks)):
    w = export(name)
    if w is None:
        print("missing: " + name); bad = 1
    elif w != norm(got):
        print("differs: " + name); bad = 1
sys.exit(bad)
' "$REPO_ROOT/tests/dashboard/fixtures/demo-map.ts" "$DEMO/done/.tasks" "$tickets" "$tasks"
  echo "$output"
  [ "$status" -eq 0 ]
}
