#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

# The checks below are python3, which on Windows reads and writes text, stdout included, in the ANSI code page
# (cp1252) unless told otherwise; the page and its inputs are UTF-8. quorum-render-plan itself runs no python.
export PYTHONUTF8=1

VENDOR="$REPO_ROOT/skills/plan/templates/vendor"
TEMPLATES="$REPO_ROOT/skills/plan/templates"
FIX="$REPO_ROOT/tests/fixtures/render-plan"
VFIX="$REPO_ROOT/tests/fixtures/render-plan-visuals"
DFIX="$REPO_ROOT/tests/fixtures/render-plan-demo"
SHFIX="$REPO_ROOT/tests/fixtures/render-plan-showcase"
PKFIX="$REPO_ROOT/tests/fixtures/render-plan-plugin-kinds"
SLUG=report-csv

# heredoc NAME: set NAME to the here-document on stdin, less its last newline, as $(cat <<'TAG' ... ) would. The page's
# scripts are set this way because bash 3.2 (macOS) misparses a long here-document inside a command substitution.
heredoc() {
  local _hd
  IFS= read -r -d '' _hd || :
  printf -v "$1" '%s' "${_hd%$'\n'}"
}

setup() {
  make_repo
  T="$WORK/.tasks/$SLUG"
  mkdir -p "$WORK/.tasks"
  cp -R "$FIX" "$T"
  RP="$BIN/quorum-render-plan"
  PAGE="$T/plan.html"
}

# use_visuals: switch the case to the visuals fixture's task, export-jobs, with its charts, contract, matrix and
# file panel inputs.
use_visuals() {
  SLUG=export-jobs
  T="$WORK/.tasks/$SLUG"
  rm -rf "$T"
  cp -R "$VFIX" "$T"
  PAGE="$T/plan.html"
}

# use_demo: switch the case to the demo fixture's task, csv-export: the plan-stage demo task dashboard-demo.sh
# builds, kept equal to it by "the plan-stage fixture matches the demo builder".
use_demo() {
  SLUG=csv-export
  T="$WORK/.tasks/$SLUG"
  rm -rf "$T"
  cp -R "$DFIX" "$T"
  PAGE="$T/plan.html"
}

# use_showcase: switch the case to the showcase fixture's task, stream-report-export: the signed-off mockup's own plan
# (six steps across frontend, backend, data, ci and docs, two reviewed rounds, a contract, a checks change and a
# left-out criterion), for the README screenshot and the fidelity comparison.
use_showcase() {
  SLUG=stream-report-export
  T="$WORK/.tasks/$SLUG"
  rm -rf "$T"
  cp -R "$SHFIX" "$T"
  PAGE="$T/plan.html"
}

# use_plugin_kinds: switch the case to the plugin kinds demo's task, plugin-kinds-demo: steps of agents, skills,
# hooks, scripts, tests, changelog, docs and an unknown kind, and a kindless step on main.tf and package.json. The
# blind test starts from the same folder (rd.md, "User goal for the blind test").
use_plugin_kinds() {
  SLUG=plugin-kinds-demo
  T="$WORK/.tasks/$SLUG"
  rm -rf "$T"
  cp -R "$PKFIX" "$T"
  PAGE="$T/plan.html"
}

# swap_flow FLOW: put FLOW in place of the task plan's Flow section, up to its Contract heading.
swap_flow() {
  python3 - "$T/plan.md" "$1" <<'PY'
import re, sys
path, flow = sys.argv[1], sys.argv[2]
plan = open(path, encoding="utf-8").read()
new, k = re.subn(r"## Flow\n.*?\n## Contract\n", lambda m: "## Flow\n" + flow + "\n## Contract\n", plan, flags=re.S)
assert k == 1
open(path, "w", encoding="utf-8").write(new)
PY
}

# use_eight_stage: the visuals fixture with an eight-column Flow, all in one lane: stage 1 to stage 8, each edge
# labelled `hands off`.
use_eight_stage() {
  local flow="" n
  use_visuals
  for n in 1 2 3 4 5 6 7; do flow="$flow- stage $n (backend, new, step 1) -> stage $((n + 1)) (backend, new, step 1): hands off"$'\n'; done
  swap_flow "$flow"
}

# use_wave_of_four: the visuals fixture with five steps: steps 1 to 4 in wave 1, and step 5 on steps 1 and 2.
use_wave_of_four() {
  use_visuals
  python3 - "$T/plan.md" <<'PY'
import re, sys
path = sys.argv[1]
plan = open(path, encoding="utf-8").read()
steps = "".join("%d. **Build part %d** — `server/p%d.js` · requirements: %d\n   - Why: part %d.\n   - Depends on: %s\n"
                "   - Commit: Build part %d\n" % (n, n, n, min(n, 5), n, "steps 1, 2" if n == 5 else "none", n) for n in range(1, 6))
new, k = re.subn(r"## Steps\n.*?\n## Tests\n", lambda m: "## Steps\n" + steps + "\n## Tests\n", plan, flags=re.S)
assert k == 1
open(path, "w", encoding="utf-8").write(new)
PY
}

# kind_step N TITLE FILES KIND: step N of a Steps section, titled TITLE, on FILES (as the step line writes them), for
# requirement 1, with no dependency, and a `Kind: KIND` line unless KIND is empty.
kind_step() {
  printf '%s. **%s** — %s · requirements: 1\n   - Why: %s.\n   - Depends on: none\n   - Commit: %s\n' "$1" "$2" "$3" "$2" "$2"
  [ -z "$4" ] || printf '   - Kind: %s\n' "$4"
}

# swap_steps STEPS: put STEPS in place of the task plan's Steps section, up to its Tests heading, as use_wave_of_four
# does.
swap_steps() {
  python3 - "$T/plan.md" "$1" <<'PY'
import re, sys
path, steps = sys.argv[1], sys.argv[2]
plan = open(path, encoding="utf-8").read()
new, k = re.subn(r"## Steps\n.*?\n## Tests\n", lambda m: "## Steps\n" + steps.rstrip("\n") + "\n\n## Tests\n", plan, flags=re.S)
assert k == 1
open(path, "w", encoding="utf-8").write(new)
PY
}

# use_visuals_new_kinds: the visuals fixture whose step 4 also holds tests/export.test.js and ui/widget.txt, under
# `Kind: docs, ci, tests, widgets`: its CI file is ci, its test file tests (slot 4), and its other two files docs and
# widgets, a kind the page doesn't know. It adds files and kinds but no step, so the matrix keeps its four step columns.
use_visuals_new_kinds() {
  use_visuals
  python3 - "$T/plan.md" <<'PY'
import sys
path = sys.argv[1]
plan = open(path, encoding="utf-8").read()
for old, new in (("`.github/workflows/ci.yml` · requirements: 4", "`.github/workflows/ci.yml`, `tests/export.test.js`, `ui/widget.txt` · requirements: 4"),
                 ("   - Commit: Document the export\n", "   - Commit: Document the export\n   - Kind: docs, ci, tests, widgets\n")):
    assert plan.count(old) == 1, old
    plan = plan.replace(old, new)
open(path, "w", encoding="utf-8").write(plan)
PY
}

# COLLIDING_FLOW: a Flow whose pills collide where they first land: `one` and `two` on flat parallel arrows 20 px
# apart, the two `d -> c` back edges on one channel, and the two self edges of `z`, a part with no other edge, on one
# channel.
COLLIDING_FLOW='- a (backend, new) -> b (backend, new): one
- a -> b: two
- b -> c (backend, new): p
- c -> d (backend, new): q
- d -> c: sends the retry back
- d -> c: reports a failed row
- z (data, new) -> z: retries the export job
- z -> z: polls the job status'
COLLIDING_LABELS='["one", "two", "p", "q", "sends the retry back", "reports a failed row", "retries the export job", "polls the job status"]'

# ROUTING_FLOW: a Flow for placement, ports and detours: r feeds p1, p2 and p3 and the data part k; s is fed only by
# the back edge m -> s; p2 -> t skips the column of x, which sits in its way, and k -> m skips two columns with
# nothing in its way; t has a self edge, and t -> m carries a label of markup.
ROUTING_FLOW='- r (backend, new) -> p1 (backend, new): a
- r -> p2 (backend, new): b
- r -> p3 (backend, new): c
- p1 -> x (backend, new): d
- p2 -> t (backend, new): over the box
- x -> t: e
- t -> t: again
- r -> k (data, new): f
- k -> m (data, new): skips two columns with no part in its way
- t -> m: <b>x</b>
- s (frontend, new) -> m: g
- m -> s: h'

# use_routing [swapped]: the visuals fixture with ROUTING_FLOW as its Flow; with `swapped`, its x -> t line comes
# before its p2 -> t line (t declared on the first of them), so t takes its in-arrows from x before p2.
use_routing() {
  local flow=$ROUTING_FLOW
  use_visuals
  [ -z "${1:-}" ] || flow=$(printf '%s\n' "$ROUTING_FLOW" | sed -e 's/^- p2 -> t (backend, new): over the box$/- x -> t (backend, new): e/' -e 's/^- x -> t: e$/- p2 -> t: over the box/')
  swap_flow "$flow"$'\n'
}

# use_colliding: the visuals fixture with COLLIDING_FLOW as its Flow.
use_colliding() {
  use_visuals
  swap_flow "$COLLIDING_FLOW"$'\n'
}

teardown() {
  chmod -R u+w "$WORK" 2>/dev/null || true
  cleanup_repo
}

# plugin_copy: a temporary plugin tree holding what the script reads (bin/, libexec/, the templates and plan-md.js),
# for cases that change one of them. Points RP at its script and sets P to its root.
plugin_copy() {
  P="$BATS_TEST_TMPDIR/plugin"
  mkdir -p "$P/skills/plan" "$P/hooks/dashboard/model"
  cp -R "$REPO_ROOT/bin" "$REPO_ROOT/libexec" "$P/"
  cp -R "$TEMPLATES" "$P/skills/plan/"
  cp "$REPO_ROOT/hooks/dashboard/model/plan-md.js" "$P/hooks/dashboard/model/"
  RP="$P/bin/quorum-render-plan"
}

# render [ARGS...]: run the script on the fixture task, stdout and stderr apart.
render() { run --separate-stderr "$RP" --task "$SLUG" "$@"; }

# root: the task root the script resolves, for comparing printed paths and roots.
root() { "$BIN/quorum-active-task" --root; }

# data_json PAGE: the page's plan-data block parsed as JSON, printed back as JSON. Fails unless the page holds
# exactly one such block, inside <head>, whose text holds no <.
data_json() {
  python3 - "$1" <<'PY'
import json, re, sys
page = open(sys.argv[1], "rb").read().decode("utf-8")
blocks = re.findall(r'<script type="application/json" id="plan-data">(.*?)</script>', page, re.S)
if len(blocks) != 1 or page.count('id="plan-data"') != 1:
    sys.exit("want one plan-data block, found %d" % len(blocks))
# The inlined code may spell out </head> in its own text, so the page's own end tag is the last one.
head_end = page.rfind("</head>")
if head_end < 0 or page.find('id="plan-data"') > head_end or page.rfind("<body>") < head_end:
    sys.exit("the plan-data block is not in <head>")
if "<" in blocks[0]:
    sys.exit("the plan-data block holds a <")
print(json.dumps(json.loads(blocks[0]), ensure_ascii=False))
PY
}

# round_trips PAGE DIR: the data block's plan, rd, ticket and files equal DIR's plan.md, rd.md, ticket.md and
# files.tsv byte for byte (null for a missing file), and each survivors entry its round's survivors.md.
round_trips() {
  data_json "$1" > "$BATS_TEST_TMPDIR/data.json" || return 1
  python3 - "$BATS_TEST_TMPDIR/data.json" "$2" <<'PY'
import json, os, sys
data = json.load(open(sys.argv[1], encoding="utf-8"))
d = sys.argv[2]
def raw(path):
    return open(path, "rb").read() if os.path.isfile(path) else None
def same(name, value, want):
    got = None if value is None else value.encode("utf-8")
    if got != want:
        sys.exit("%s: %r != %r" % (name, got if got is None else got[-80:], want if want is None else want[-80:]))
for key, name in (("plan", "plan.md"), ("rd", "rd.md"), ("ticket", "ticket.md"), ("files", "files.tsv")):
    same(key, data[key], raw(os.path.join(d, name)))
rounds = [s["round"] for s in data["survivors"]]
if rounds != list(range(1, data["current"] + 1)):
    sys.exit("survivors rounds %r for current %r" % (rounds, data["current"]))
for s in data["survivors"]:
    same("survivors %d" % s["round"], s["text"], raw(os.path.join(d, "plan-review", "round-%d" % s["round"], "survivors.md")))
PY
}

# script_closers PAGE: the page's case-insensitive count of </script.
script_closers() { python3 -c 'import sys; print(open(sys.argv[1], "rb").read().lower().count(b"</script"))' "$1"; }

# only_files DIR NAME...: DIR holds exactly the NAMEs, so no page or temporary file was left in it.
only_files() {
  local dir=$1; shift
  [ "$(cd "$dir" && ls -A | sort | tr '\n' ' ')" = "$(printf '%s\n' "$@" | sort | tr '\n' ' ')" ]
}

# tools_path DIR [NAME...]: set TOOLS_PATH to a PATH that finds every command PATH finds, in the same order, but the
# NAMEs. A folder on PATH that holds no NAME (or NAME.exe) stays on it as it is. One that holds a NAME is replaced by
# a folder under DIR with an entry for each of its other files: a link where `ln -s` makes one, else, for each
# executable file, a #!/bin/sh script that runs it by its full path. Nothing is copied: Git Bash's `ln -s` copies, and
# linking every command on PATH into one folder copied all of C:\WINDOWS there.
tools_path() {
  local dir=$1 d f b n hit links= i=0 seen=: IFS=:
  local -a files
  shift
  TOOLS_PATH=
  if ln_links; then links=1; fi
  for d in $PATH; do
    # A folder PATH names again finds nothing its first place didn't.
    case $seen in *":$d:"*) continue ;; esac
    seen="$seen$d:"
    [ -d "$d" ] || continue
    hit=
    for n in "$@"; do if [ -e "$d/$n" ] || [ -e "$d/$n.exe" ]; then hit=1; fi; done
    if [ -z "$hit" ]; then TOOLS_PATH="$TOOLS_PATH${TOOLS_PATH:+:}$d"; continue; fi
    i=$((i + 1)); mkdir -p "$dir/$i"; files=()
    for f in "$d"/*; do
      [ -e "$f" ] || [ -L "$f" ] || continue
      b=${f##*/}
      for n in "$@"; do case $b in "$n" | "$n.exe") continue 2 ;; esac; done
      if [ -n "$links" ]; then files+=("$f"); continue; fi
      [ -f "$f" ] && [ -x "$f" ] || continue
      printf '#!/bin/sh\nexec '\''%s'\'' "$@"\n' "${f//\'/\'\\\'\'}" > "$dir/$i/${b%.exe}"
      files+=("$dir/$i/${b%.exe}")
    done
    if [ "${#files[@]}" -gt 0 ]; then
      if [ -n "$links" ]; then ln -s "${files[@]}" "$dir/$i/"; else chmod +x "${files[@]}"; fi
    fi
    TOOLS_PATH="$TOOLS_PATH${TOOLS_PATH:+:}$dir/$i"
  done
}

FIXTURE_FILES="plan.md rd.md ticket.md files.tsv state.md plan-review"

# The highlighter's language files, in the order the render script registers them, and HL_FILES, its ten files
# as paths under the plugin root.
HL_LANGS="bash shell javascript typescript python json yaml diff markdown"
HL_FILES="skills/plan/templates/vendor/highlight/core.min.js"
for l in $HL_LANGS; do HL_FILES="$HL_FILES skills/plan/templates/vendor/highlight/$l.min.js"; done

# hl_wrap VENDOR OUT: the highlighter script the page should hold, rebuilt in python from VENDOR's highlight/ files
# into OUT: the core as const hljs=(()=>{...;return <id>})(); then each language registered, joined by newlines.
hl_wrap() {
  # shellcheck disable=SC2086  # HL_LANGS is a list of plain words
  python3 - "$1" "$2" $HL_LANGS <<'PY'
import os, re, sys
vendor, out, langs = sys.argv[1], sys.argv[2], sys.argv[3:]
def text(name):
    return re.sub(rb"\s+$", b"", open(os.path.join(vendor, "highlight", name + ".min.js"), "rb").read())
core = text("core")
m = re.search(rb"export\{([A-Za-z_$][A-Za-z0-9_$]*) as default\};$", core)
assert m, "the core doesn't end with export{<name> as default};"
pieces = [b"const hljs=(()=>{" + core[:m.start()] + b";return " + m.group(1) + b"})();"]
end = b"export default hljsGrammar;"
for lang in langs:
    t = text(lang)
    assert t.endswith(end), lang
    pieces.append(b'hljs.registerLanguage("' + lang.encode() + b'",(()=>{' + t[:-len(end)] + b";return hljsGrammar})());")
open(out, "wb").write(b"\n".join(pieces))
PY
}

@test "writes plan.html and prints its absolute path" {
  render
  [ "$status" -eq 0 ]
  [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
  [ -s "$PAGE" ]
  only_files "$T" $FIXTURE_FILES plan.html
  # Without --task, the active task: here the one the feat/<slug> branch names.
  rm "$PAGE"
  git checkout -q -b "feat/$SLUG"
  run --separate-stderr "$RP"
  [ "$status" -eq 0 ]
  [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
  [ -s "$PAGE" ]
}

@test "no plan.md exits 1 and writes nothing" {
  rm "$T/plan.md"
  render
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no plan.md for $SLUG in $(root)/.tasks/$SLUG" ]
  [ -z "$output" ]
  [ ! -e "$PAGE" ]
  : > "$T/plan.md"
  render
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no plan.md for $SLUG: $(root)/.tasks/$SLUG/plan.md is empty" ]
  only_files "$T" $FIXTURE_FILES
}

@test "run outside the repo it names the folder it looked in and says where to run it" {
  mkdir "$BATS_TEST_TMPDIR/elsewhere"
  cd "$BATS_TEST_TMPDIR/elsewhere"
  render
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no task folder $(root)/.tasks/$SLUG for $SLUG; check the slug, and cd into the repo that holds the task first: the task is found from the working directory, with or without --out; no task there has a plan.md" ]
  [ -z "$(ls -A)" ]
}

@test "a mistyped slug names the missing task folder, not a missing plan.md" {
  run --separate-stderr "$RP" --task report-cvs
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no task folder $(root)/.tasks/report-cvs for report-cvs; check the slug, and cd into the repo that holds the task first: the task is found from the working directory, with or without --out; tasks there with a plan.md: report-csv" ]
}

@test "a mistyped slug lists the task folders that hold a plan" {
  local head="quorum-render-plan: no task folder $(root)/.tasks/report-cvs for report-cvs; check the slug, and cd into the repo that holds the task first: the task is found from the working directory, with or without --out"
  mkdir "$WORK/.tasks/zeta" "$WORK/.tasks/alpha" "$WORK/.tasks/noplan"
  touch "$WORK/.tasks/zeta/plan.md" "$WORK/.tasks/alpha/plan.md" "$WORK/.tasks/afile"
  run --separate-stderr "$RP" --task report-cvs
  [ "$status" -eq 1 ]
  [ "$(printf '%s\n' "$stderr" | wc -l | tr -d ' ')" = 1 ]
  [ "$stderr" = "$head; tasks there with a plan.md: alpha, report-csv, zeta" ]
  # Ten plan folders in all: every one, with no ellipsis.
  for s in t1 t2 t3 t4 t5 t6 t7; do mkdir "$WORK/.tasks/$s"; touch "$WORK/.tasks/$s/plan.md"; done
  run --separate-stderr "$RP" --task report-cvs
  [ "$status" -eq 1 ]
  [ "$stderr" = "$head; tasks there with a plan.md: alpha, report-csv, t1, t2, t3, t4, t5, t6, t7, zeta" ]
  # Eleven: the first ten, then ", …".
  mkdir "$WORK/.tasks/t8"; touch "$WORK/.tasks/t8/plan.md"
  run --separate-stderr "$RP" --task report-cvs
  [ "$status" -eq 1 ]
  [ "$stderr" = "$head; tasks there with a plan.md: alpha, report-csv, t1, t2, t3, t4, t5, t6, t7, t8, …" ]
  rm "$WORK"/.tasks/*/plan.md
  run --separate-stderr "$RP" --task report-cvs
  [ "$status" -eq 1 ]
  [ "$stderr" = "$head; no task there has a plan.md" ]
}

@test "the task list leaves out folders that aren't slugs and sorts bytewise" {
  local head="quorum-render-plan: no task folder $(root)/.tasks/report-cvs for report-cvs; check the slug, and cd into the repo that holds the task first: the task is found from the working directory, with or without --out"
  mkdir "$WORK/.tasks/alpha" "$WORK/.tasks/bad name" "$WORK/.tasks/Zeta"
  touch "$WORK/.tasks/alpha/plan.md" "$WORK/.tasks/bad name/plan.md" "$WORK/.tasks/Zeta/plan.md"
  # en_US.UTF-8 collates Zeta after the lowercase names, in a glob and in a plain sort, so only the script's
  # bytewise sort puts it first.
  LC_ALL=en_US.UTF-8 run --separate-stderr "$RP" --task report-cvs
  [ "$status" -eq 1 ]
  [[ "$stderr" != *'bad name'* ]] || { echo "the list names 'bad name': $stderr"; return 1; }
  [ "$stderr" = "$head; tasks there with a plan.md: Zeta, alpha, report-csv" ]
}

@test "run from / or with a root ending in / the error names the folder with one slash" {
  run --separate-stderr bash -c 'cd / && "$1" --task "$2"' _ "$RP" "$SLUG"
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no task folder /.tasks/$SLUG for $SLUG; check the slug, and cd into the repo that holds the task first: the task is found from the working directory, with or without --out; no task there has a plan.md" ]
  CLAUDE_PROJECT_DIR="$BATS_TEST_TMPDIR/" run --separate-stderr "$RP" --task "$SLUG"
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no task folder $BATS_TEST_TMPDIR/.tasks/$SLUG for $SLUG; check the slug, and cd into the repo that holds the task first: the task is found from the working directory, with or without --out; no task there has a plan.md" ]
}

@test "optional inputs may be missing" {
  for f in rd.md ticket.md files.tsv plan-review/round-1/survivors.md; do
    rm -rf "$T"; cp -R "$FIX" "$T"
    rm "$T/$f"
    render
    echo "without $f: $stderr"
    [ "$status" -eq 0 ]
    [ -s "$PAGE" ]
    round_trips "$PAGE" "$T"
  done
  rm "$T/rd.md" "$T/ticket.md" "$T/files.tsv"
  render
  [ "$status" -eq 0 ]
  [ "$(data_json "$PAGE" | jq -c '[.rd, .ticket, .files, .survivors, .ticketUrl]')" = '[null,null,null,[{"round":1,"text":null}],null]' ]
}

@test "no state.md gives current 0 no survivors and no worktree root" {
  rm "$T/state.md"
  render
  [ "$status" -eq 0 ]
  data_json "$PAGE" > "$BATS_TEST_TMPDIR/d.json"
  [ "$(jq -c '[.current, .survivors]' "$BATS_TEST_TMPDIR/d.json")" = '[0,[]]' ]
  [ "$(jq -c .roots "$BATS_TEST_TMPDIR/d.json")" = "$(jq -nc --arg r "$(root)" --arg c "$("$BIN/quorum-active-task" --code)" '[$r, $c]')" ]
  # A second render replaces the page: the guarded state.md reads never trip the failure cleanup.
  render
  [ "$status" -eq 0 ]
  [ -s "$PAGE" ]
}

@test "a state.md without plan_rounds gives current 0" {
  grep -v '^plan_rounds:' "$FIX/state.md" > "$T/state.md"
  render
  [ "$status" -eq 0 ]
  [ "$(data_json "$PAGE" | jq -c '[.current, .survivors]')" = '[0,[]]' ]
}

@test "state.md's worktree is added to roots" {
  sed 's|^plan_rounds: 1$|plan_rounds: 1\nworktree: /tmp/wt-x|' "$FIX/state.md" > "$T/state.md"
  grep -qx 'worktree: /tmp/wt-x' "$T/state.md"
  render
  [ "$status" -eq 0 ]
  # The script hands the worktree to jq with --arg, so the expected list does too: Git Bash spells /tmp/wt-x as a
  # Windows path on its way to jq.exe (a real worktree there is already git's C:/... spelling).
  want=$(jq -nc --arg r "$(root)" --arg c "$("$BIN/quorum-active-task" --code)" --arg w /tmp/wt-x '[$r, $c, $w]')
  [ "$(data_json "$PAGE" | jq -c .roots)" = "$want" ]
}

@test "--out writes to the given file" {
  mkdir out
  render --out out/page.html
  [ "$status" -eq 0 ]
  [ "$output" = "$(cd out && pwd)/page.html" ]
  [ -s out/page.html ]
  only_files out page.html
  [ ! -e "$PAGE" ]
  # A failed --out render leaves the task's own page alone.
  render
  [ "$status" -eq 0 ]
  render --out missing-dir/page.html
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no folder missing-dir for missing-dir/page.html; --out doesn't create one" ]
  [ ! -e missing-dir ]
  [ -s "$PAGE" ]
  : > "$T/plan.md"
  render --out out/page.html
  [ "$status" -eq 1 ]
  [ -s "$PAGE" ]
}

@test "the page gets a new file's mode under the umask, with or without --out" {
  mkdir out
  # perms FILE: the file's permission string, such as -rw-r--r--.
  perms() { ls -ld "$1" | cut -c 1-10; }
  umask 022
  render
  [ "$status" -eq 0 ]
  [ "$(perms "$PAGE")" = "-rw-r--r--" ]
  render --out out/page.html
  [ "$status" -eq 0 ]
  [ "$(perms out/page.html)" = "-rw-r--r--" ]
  # A re-render under a stricter umask replaces the page with that mode.
  umask 077
  render
  [ "$status" -eq 0 ]
  [ "$(perms "$PAGE")" = "-rw-------" ]
  render --out out/page.html
  [ "$status" -eq 0 ]
  [ "$(perms out/page.html)" = "-rw-------" ]
}

@test "--help says --out doesn't change where the task is found, and the page's mode" {
  run --separate-stderr "$RP" --help
  [ "$status" -eq 0 ]
  # Bash 3.2 ignores a failed [[ ]] that isn't a test's last command, so these use [ with a substitution.
  want="the task is still found from the working directory, wherever FILE is, so cd into its repo first"
  [ "${output/"$want"/}" != "$output" ]
  want="0666 less the umask"
  [ "${output/"$want"/}" != "$output" ]
  # An example of --task with --out, beside the plain one.
  want="--task report-csv --out "
  [ "${output/"$want"/}" != "$output" ]
  # The wrapped highlighter, the icons in the data block, and the exit-1 cause for a highlighter file.
  want="highlight.js's ES files wrapped into one classic script"
  [ "${output/"$want"/}" != "$output" ]
  want="the vendored Lucide icons in one escaped JSON data block"
  [ "${output/"$want"/}" != "$output" ]
  want="a highlighter file whose exports differ"
  [ "${output/"$want"/}" != "$output" ]
}

@test "--help prints the usage and an unknown argument exits 2" {
  run --separate-stderr "$RP" --help
  [ "$status" -eq 0 ]
  # Bash 3.2 ignores a failed [[ ]] that isn't a test's last command, so these use [ with a substitution, or
  # end with || return 1 where the pattern is # (which ${output/#/} would read as an anchor).
  usage="quorum-render-plan [--task SLUG] [--out FILE] [--open]"
  [ "${output/"$usage"/}" != "$output" ]
  [ -z "$stderr" ]
  # A usage block with an example to run by the script's own path, not the page's internals.
  want="  cd <repo> && $REPO_ROOT/bin/quorum-render-plan --task report-csv"
  [ "${output/"$want"/}" != "$output" ]
  [ "${output/"Content-Security-Policy"/}" = "$output" ]
  [ "${output/"Bash 3.2"/}" = "$output" ]
  # The inlined libraries' mechanics stay in the comment after the help; the help names the wrapped highlighter
  # and the icons in the data block on one line.
  [ "${output/"DOMPurify"/}" = "$output" ]
  [ "${output/"marked"/}" = "$output" ]
  [ "$(printf '%s\n' "$output" | grep -F "highlight.js's ES files wrapped into one classic script" | grep -cF "the vendored Lucide icons in one escaped JSON data block")" -eq 1 ]
  [[ $output != *"#"* ]] || return 1
  run --separate-stderr "$RP" -h
  [ "$status" -eq 0 ]
  [ "${output/"$usage"/}" != "$output" ]
  # A bad argument gives one line naming it and the usage, not the whole help.
  run --separate-stderr "$RP" --bogus
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [ "$stderr" = "quorum-render-plan: unknown argument: --bogus; usage: quorum-render-plan [--task SLUG] [--out FILE] [--open] (--help for more)" ]
  run --separate-stderr "$RP" --task
  [ "$status" -eq 2 ]
  [ "$stderr" = "quorum-render-plan: --task needs a slug; usage: quorum-render-plan [--task SLUG] [--out FILE] [--open] (--help for more)" ]
  run --separate-stderr "$RP" --task "$SLUG" --out
  [ "$status" -eq 2 ]
  [ "$stderr" = "quorum-render-plan: --out needs a file; usage: quorum-render-plan [--task SLUG] [--out FILE] [--open] (--help for more)" ]
  [ ! -e "$PAGE" ]
}

# open_stubs: make STUBS, a folder of stubs for uname, open, cmd and xdg-open, so no --open case reaches a real
# browser. uname prints $STUB_UNAME. Each opener appends "NAME ARG... @ PWD" to $OPENED and exits $STUB_RC (default 0).
open_stubs() {
  STUBS="$BATS_TEST_TMPDIR/stubs"
  OPENED="$BATS_TEST_TMPDIR/opened"
  mkdir -p "$STUBS"
  printf '#!/bin/sh\necho "$STUB_UNAME"\n' > "$STUBS/uname"
  for n in open cmd xdg-open; do
    cat > "$STUBS/$n" <<'SH'
#!/bin/sh
{ printf %s "${0##*/}"; for a in "$@"; do printf ' %s' "$a"; done; printf ' @ %s\n' "$(pwd)"; } >> "$OPENED"
exit "${STUB_RC:-0}"
SH
  done
  chmod +x "$STUBS"/*
}

# open_render UNAME [NAME=VALUE...] -- [ARGS...]: render the fixture task with the stubs first on PATH (before
# $OPEN_PATH when set, else PATH), uname printing UNAME, and none of the variables that stop --open set but the
# NAME=VALUEs given.
open_render() {
  local u=$1
  local -a envs=()
  shift
  while [ $# -gt 0 ] && [ "$1" != -- ]; do envs+=("$1"); shift; done
  shift
  run --separate-stderr env -u CI -u SSH_CONNECTION -u SSH_TTY -u CLAUDE_CODE_REMOTE_SESSION_ID -u DISPLAY \
    -u WAYLAND_DISPLAY PATH="$STUBS:${OPEN_PATH:-$PATH}" STUB_UNAME="$u" OPENED="$OPENED" ${envs[@]+"${envs[@]}"} \
    "$RP" --task "$SLUG" "$@"
}

# task_pwd: the task folder as pwd prints it from inside, as the stubs log it.
task_pwd() { (cd "$(root)/.tasks/$SLUG" && pwd); }

@test "render --open on Darwin calls open with the page path" {
  open_stubs
  open_render Darwin -- --open
  [ "$status" -eq 0 ]
  [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
  [ -z "$stderr" ]
  [ "$(cat "$OPENED")" = "open $output @ $(task_pwd)" ]
}

@test "render --open on Git Bash for Windows runs cmd /c start with the base name from the task folder" {
  open_stubs
  for u in MINGW64_NT-10.0 MSYS_NT-10.0 CYGWIN_NT-10.0; do
    rm -f "$OPENED"
    open_render "$u" -- --open
    echo "$u: $status $stderr"
    [ "$status" -eq 0 ]
    [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
    [ -z "$stderr" ]
    # No absolute path reaches cmd: only the base name, from inside the folder.
    [ "$(cat "$OPENED")" = "cmd /c start plan.html @ $(task_pwd)" ]
  done
}

@test "render --open on Linux with a display calls xdg-open" {
  open_stubs
  for display in DISPLAY=:0 WAYLAND_DISPLAY=wayland-0; do
    rm -f "$OPENED"
    open_render Linux "$display" -- --open
    echo "$display: $status $stderr"
    [ "$status" -eq 0 ]
    [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
    [ -z "$stderr" ]
    [ "$(cat "$OPENED")" = "xdg-open $output @ $(task_pwd)" ]
  done
}

@test "render --open leaves an opener still running after 2 s to run and exits" {
  open_stubs
  # An xdg-open that waits on the browser it starts, as the generic one does.
  cat > "$STUBS/xdg-open" <<'SH'
#!/bin/sh
echo $$ > "$OPENED.pid"
exec sleep 30
SH
  t0=$(now)
  # Bats waits on any process that holds its fd 3, so the render gets none.
  open_render Linux DISPLAY=:0 -- --open 3>&-
  took "$t0" 10 "a render with --open and an opener still running"
  [ -s "$OPENED.pid" ]
  kill "$(cat "$OPENED.pid")" 2>/dev/null || true
  [ "$status" -eq 0 ]
  [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
  [ -z "$stderr" ]
}

@test "render --open on a remote, CI or headless machine opens nothing and says why" {
  open_stubs
  for row in 'Darwin SSH_CONNECTION=10.0.0.1 22 10.0.0.2 22' 'Darwin SSH_TTY=/dev/pts/0' \
    'Darwin CLAUDE_CODE_REMOTE_SESSION_ID=session_1' 'Darwin CI=true' 'Linux'; do
    u=${row%% *}
    set --
    if [ "$u" != "$row" ]; then set -- "${row#* }"; fi
    rm -f "$OPENED"
    open_render "$u" "$@" -- --open
    echo "$row: $status $stderr"
    [ "$status" -eq 0 ]
    [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
    [ ! -e "$OPENED" ]
    [ "${#stderr_lines[@]}" -eq 1 ]
    # The line names the variable that stopped it, or the missing display.
    name=${1%%=*}
    [ "${stderr/"${name:-DISPLAY}"/}" != "$stderr" ]
  done
}

@test "render --open with an opener that fails or is missing prints one line and exits 0" {
  open_stubs
  open_render Darwin STUB_RC=3 -- --open
  [ "$status" -eq 0 ]
  [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
  [ "$(cat "$OPENED")" = "open $output @ $(task_pwd)" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [ "${stderr/3/}" != "$stderr" ]
  # No open, xdg-open or cmd anywhere on PATH: only the uname stub.
  rm "$STUBS/open" "$STUBS/cmd" "$STUBS/xdg-open" "$OPENED"
  tools_path "$BATS_TEST_TMPDIR/path" open xdg-open cmd
  OPEN_PATH=$TOOLS_PATH open_render Darwin -- --open
  [ "$status" -eq 0 ]
  [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [ "${stderr/open/}" != "$stderr" ]
  [ ! -e "$OPENED" ]
}

@test "render --open left out calls no opener" {
  open_stubs
  for u in Darwin MINGW64_NT-10.0 Linux; do
    open_render "$u" DISPLAY=:0 --
    [ "$status" -eq 0 ]
    [ "$output" = "$(root)/.tasks/$SLUG/plan.html" ]
    [ -z "$stderr" ]
  done
  [ ! -e "$OPENED" ]
}

@test "render --open after a failed render opens nothing and exits as the render does" {
  open_stubs
  rm "$T/plan.md"
  open_render Darwin --
  [ "$status" -eq 1 ]
  without_status=$status without_output=$output without_stderr=$stderr
  open_render Darwin -- --open
  [ "$status" -eq "$without_status" ]
  [ "$output" = "$without_output" ]
  [ "$stderr" = "$without_stderr" ]
  [ ! -e "$OPENED" ]
}

@test "render --open with --out opens the given file" {
  open_stubs
  mkdir out
  open_render Darwin -- --out out/page.html --open
  [ "$status" -eq 0 ]
  [ "$output" = "$(cd out && pwd)/page.html" ]
  [ -z "$stderr" ]
  [ "$(cat "$OPENED")" = "open $output @ $(cd out && pwd)" ]
  # On Windows, the file's base name from the file's folder.
  rm "$OPENED"
  open_render MINGW64_NT-10.0 -- --out out/page.html --open
  [ "$status" -eq 0 ]
  [ "$(cat "$OPENED")" = "cmd /c start page.html @ $(cd out && pwd)" ]
}

@test "render --open on Windows opens nothing for a file name cmd would read as a command" {
  open_stubs
  open_render MINGW64_NT-10.0 -- --out "$BATS_TEST_TMPDIR/a&b.html" --open
  [ "$status" -eq 0 ]
  [ "$output" = "$(cd "$BATS_TEST_TMPDIR" && pwd)/a&b.html" ]
  [ -s "$BATS_TEST_TMPDIR/a&b.html" ]
  [ "${#stderr_lines[@]}" -eq 1 ]
  [ ! -e "$OPENED" ]
}

@test "an invalid slug exits 2" {
  for bad in ../x .hidden 'a b' "$(printf 'ok\nbad')" ''; do
    run --separate-stderr "$RP" --task "$bad"
    [ "$status" -eq 2 ]
    [ "${stderr#"quorum-render-plan: "}" != "$stderr" ]
  done
  run --separate-stderr "$RP" --task ../x
  [ "$stderr" = "quorum-render-plan: invalid slug: ../x" ]
  # No --task and no active task (the main branch, no .tasks/.active).
  run --separate-stderr "$RP"
  [ "$status" -eq 2 ]
  [ "$stderr" = "quorum-render-plan: no active task (pass --task SLUG, or run it on a feat/<slug> or fix/<slug> branch)" ]
  [ ! -e "$PAGE" ]
}

@test "a failed re-render removes the earlier plan.html" {
  render
  [ "$status" -eq 0 ]
  [ -s "$PAGE" ]
  : > "$T/plan.md"
  render
  [ "$status" -eq 1 ]
  [ ! -e "$PAGE" ]
  # The same after a failure later on: a missing template part.
  cp "$FIX/plan.md" "$T/plan.md"
  plugin_copy
  render
  [ "$status" -eq 0 ]
  rm "$P/skills/plan/templates/plan-page.js"
  render
  [ "$status" -eq 1 ]
  [ ! -e "$PAGE" ]
  only_files "$T" $FIXTURE_FILES
}

@test "a stale plan.html it can't remove is reported" {
  render
  [ "$status" -eq 0 ]
  : > "$T/plan.md"
  deny_write "$T" "$PAGE" || skip "this user writes through any mode or ACL (root, or an elevated Windows admin)"
  render
  allow_write "$T" "$PAGE"
  [ "$status" -eq 1 ]
  want="quorum-render-plan: no plan.md for $SLUG"
  [ "${stderr/"$want"/}" != "$stderr" ]
  want="quorum-render-plan: could not remove $(root)/.tasks/$SLUG/plan.html"
  [ "${stderr/"$want"/}" != "$stderr" ]
  [ -e "$PAGE" ]
}

@test "an unwritable task folder exits 1 and leaves no file" {
  deny_write "$T" || skip "this user writes through any mode or ACL (root, or an elevated Windows admin)"
  render
  allow_write "$T"
  [ "$status" -eq 1 ]
  [ "${stderr#"quorum-render-plan: "}" != "$stderr" ]
  [ -z "$output" ]
  only_files "$T" $FIXTURE_FILES
}

@test "a missing template or vendored file exits 1 and writes nothing" {
  plugin_copy
  # shellcheck disable=SC2086  # HL_FILES is a list of plain paths
  for f in skills/plan/templates/plan.html skills/plan/templates/vendor/purify.min.js \
    skills/plan/templates/vendor/marked.umd.js $HL_FILES hooks/dashboard/model/plan-md.js skills/plan/templates/plan-page.js; do
    mv "$P/$f" "$P/$f.away"
    render
    mv "$P/$f.away" "$P/$f"
    echo "without $f: $stderr"
    [ "$status" -eq 1 ]
    [ "$stderr" = "quorum-render-plan: missing $P/$f" ]
    [ ! -e "$PAGE" ]
  done
  # A template without one of its marker lines.
  cp "$P/skills/plan/templates/plan.html" "$BATS_TEST_TMPDIR/plan.html"
  grep -v 'quorum:scripts' "$BATS_TEST_TMPDIR/plan.html" > "$P/skills/plan/templates/plan.html"
  render
  [ "$status" -eq 1 ]
  rest=${stderr#"quorum-render-plan: "}
  [ "$rest" != "$stderr" ]
  [ "${rest/"plan.html"/}" != "$rest" ]
  [ ! -e "$PAGE" ]
  only_files "$T" $FIXTURE_FILES
}

@test "an inlined file holding a script tag is refused" {
  plugin_copy
  # shellcheck disable=SC2086  # HL_FILES is a list of plain paths
  for f in hooks/dashboard/model/plan-md.js skills/plan/templates/plan-page.js skills/plan/templates/vendor/purify.min.js \
    skills/plan/templates/vendor/marked.umd.js $HL_FILES; do
    cp "$P/$f" "$BATS_TEST_TMPDIR/orig"
    for s in '<script' '</SCRIPT >' '<!--<script>'; do
      cp "$BATS_TEST_TMPDIR/orig" "$P/$f"
      printf '%s\n' "$s" >> "$P/$f"
      render
      echo "$f with $s: $status $stderr"
      [ "$status" -eq 1 ]
      if [ "$s" = '</SCRIPT >' ]; then
        [ "$stderr" = "quorum-render-plan: $P/$f contains </script" ]
      else
        [ "$stderr" = "quorum-render-plan: $P/$f contains <script" ]
      fi
      [ ! -e "$PAGE" ]
    done
    cp "$BATS_TEST_TMPDIR/orig" "$P/$f"
  done
  render
  [ "$status" -eq 0 ]
}

@test "the data block holds no < and round-trips every input" {
  render
  [ "$status" -eq 0 ]
  round_trips "$PAGE" "$T"
  data_json "$PAGE" > "$BATS_TEST_TMPDIR/d.json"
  [ "$(jq -c 'keys' "$BATS_TEST_TMPDIR/d.json")" = '["copy","current","files","icons","plan","prev","rd","roots","slug","survivors","ticket","ticketUrl"]' ]
  # The vendored icons, sorted by name, each with its file's text.
  # The glob's order for file and file-text depends on the locale's collation, so the names are compared sorted.
  [ "$(jq -c '[.icons[].name] | sort' "$BATS_TEST_TMPDIR/d.json")" = '["anchor","book","bot","circle-check","circle-question-mark","cloud","code","compass","database","external-link","eye","file","file-text","flask-conical","folder","git-branch","git-commit-horizontal","grid-3x3","history","house","layers","lightbulb","link","list-checks","lock","map","message-square","monitor","package","scale","server","shapes","shield","sparkle","target","ticket","triangle-alert","workflow","zap"]' ]
  for name in $(jqb -r '.icons[].name' "$BATS_TEST_TMPDIR/d.json"); do
    jqb -j --arg n "$name" '.icons[] | select(.name == $n) | .text' "$BATS_TEST_TMPDIR/d.json" | cmp - "$VENDOR/lucide/$name.svg"
  done
  [ "$(jq -r .slug "$BATS_TEST_TMPDIR/d.json")" = "$SLUG" ]
  [ "$(jq -r .current "$BATS_TEST_TMPDIR/d.json")" = 1 ]
  [ "$(jq -r '.roots[0]' "$BATS_TEST_TMPDIR/d.json")" = "$(root)" ]
  # The raw text holds < (the fixture's HTML), written as \u003c.
  grep -qF '\u003cpre>\u003ccode>x = 1\u003c/code>' "$PAGE"
  # Two rounds, the second without survivors.md: its text is null.
  sed 's/^plan_rounds: 1$/plan_rounds: 2/' "$FIX/state.md" > "$T/state.md"
  render
  [ "$status" -eq 0 ]
  round_trips "$PAGE" "$T"
  [ "$(data_json "$PAGE" | jq -c '[.current, [.survivors[] | [.round, (.text | type)]]]')" = '[2,[[1,"string"],[2,"null"]]]' ]
  # A plugin copy holding only the original seven icons lists just those, sorted by name.
  plugin_copy
  for f in "$P/skills/plan/templates/vendor/lucide/"*.svg; do
    case $(basename "$f" .svg) in book | database | folder | monitor | server | shapes | zap) ;; *) rm "$f" ;; esac
  done
  render
  [ "$status" -eq 0 ]
  data_json "$PAGE" > "$BATS_TEST_TMPDIR/d.json"
  [ "$(jq -c '[.icons[].name]' "$BATS_TEST_TMPDIR/d.json")" = '["book","database","folder","monitor","server","shapes","zap"]' ]
}

@test "hostile text in each input stays inert" {
  for f in plan.md rd.md ticket.md files.tsv plan-review/round-1/survivors.md; do
    for s in '</script>' '</SCRIPT >' '<!--<script>' '<img src=x onerror=alert(1)>' '[x](javascript:alert(1))'; do
      cp "$FIX/$f" "$T/$f"
      printf '%s\n' "$s" >> "$T/$f"
      render
      echo "$f with $s: $status $stderr"
      [ "$status" -eq 0 ]
      [ "$(script_closers "$PAGE")" -eq 5 ]
      round_trips "$PAGE" "$T"
    done
    cp "$FIX/$f" "$T/$f"
  done
}

@test "unicode text round-trips" {
  for f in plan.md rd.md ticket.md files.tsv plan-review/round-1/survivors.md; do
    printf '🧾 − ‖ مرحبا بالعالم עברית\n' >> "$T/$f"
  done
  render
  [ "$status" -eq 0 ]
  round_trips "$PAGE" "$T"
  data_json "$PAGE" | jq -r .plan | grep -qF '🧾 − ‖ مرحبا بالعالم עברית'
}

@test "invalid UTF-8 becomes U+FFFD" {
  printf 'bad byte: \377 end\n' >> "$T/plan.md"
  render
  [ "$status" -eq 0 ]
  data_json "$PAGE" > "$BATS_TEST_TMPDIR/d.json"
  python3 - "$BATS_TEST_TMPDIR/d.json" "$T/plan.md" <<'PY'
import json, sys
plan = json.load(open(sys.argv[1], encoding="utf-8"))["plan"]
want = open(sys.argv[2], "rb").read().decode("utf-8", "replace")
assert plan == want, (plan[-40:], want[-40:])
assert plan.endswith("bad byte: \ufffd end\n"), plan[-40:]
PY
}

@test "ticketUrl is set only for an https URL of at most 2048 characters" {
  set_url() { awk -v u="$1" 'index($0, "- **URL:** ") == 1 && !done { print "- **URL:** " u; done = 1; next } { print }' "$FIX/ticket.md" > "$T/ticket.md"; }
  url_is() { render; [ "$status" -eq 0 ]; [ "$(data_json "$PAGE" | jq -c .ticketUrl)" = "$1" ]; }
  url_is '"https://github.com/octo/app/issues/12"'
  set_url '  https://example.com/a?b=c#d  '
  url_is '"https://example.com/a?b=c#d"'
  long="https://example.com/$(printf 'a%.0s' $(seq 1 2028))"
  [ "${#long}" -eq 2048 ]
  set_url "$long"
  url_is "\"$long\""
  set_url "${long}b"
  url_is null
  for bad in 'javascript:alert(1)' 'http://example.com/x' 'file:///etc/passwd' 'https://example.com/a b' 'https://' 'none' 'HTTPS://example.com/x'; do
    set_url "$bad"
    url_is null
  done
  # Only the head's URL line counts, not one under a section.
  { grep -v '^- \*\*URL:\*\*' "$FIX/ticket.md"; echo '- **URL:** https://example.com/late'; } > "$T/ticket.md"
  url_is null
  rm "$T/ticket.md"
  url_is null
}

@test "the page inlines the vendored files plan-md.js and the page code byte for byte in order" {
  render
  [ "$status" -eq 0 ]
  hl_wrap "$VENDOR" "$BATS_TEST_TMPDIR/hl.js"
  python3 - "$PAGE" "$VENDOR" "$REPO_ROOT/hooks/dashboard/model/plan-md.js" "$TEMPLATES/plan-page.js" "$BATS_TEST_TMPDIR/hl.js" <<'PY'
import os, re, sys
page = open(sys.argv[1], "rb").read()
vendor = sys.argv[2]
purify = open(os.path.join(vendor, "purify.min.js"), "rb").read()
marked = open(os.path.join(vendor, "marked.umd.js"), "rb").read()
module = open(sys.argv[3], "rb").read() + open(sys.argv[4], "rb").read()
hl = open(sys.argv[5], "rb").read()
assert b'<meta charset="utf-8">' in page[:1024], "no charset meta in the first 1024 bytes"
scripts = re.findall(rb"<script([^>]*)>(.*?)</script>", page, re.S)
assert [a for a, _ in scripts] == [b"", b"", b"", b' type="application/json" id="plan-data"', b' type="module"'], [a for a, _ in scripts]
assert scripts[0][1] == purify, "the first script is not purify.min.js as is"
assert scripts[1][1] == marked, "the second script is not marked.umd.js as is"
assert scripts[2][1] == hl, "the third script is not the highlighter wrapped from its ES files"
assert scripts[4][1] == module, "the module is not plan-md.js then plan-page.js as is"
order = [page.find(b'<meta http-equiv="Content-Security-Policy"'), page.find(b"<style>"), page.find(b"<script>" + purify),
         page.find(b"<script>" + marked), page.find(b"<script>" + hl),
         page.find(b'<script type="application/json" id="plan-data">'),
         page.find(b'<script type="module">' + module)]
assert -1 not in order and order == sorted(order), order
assert page.count(b"<style>") == 1 and page.count(b"<style") == 1
PY
}

@test "the highlighter is wrapped from its ES files and refused when its exports differ" {
  render
  [ "$status" -eq 0 ]
  # The page renders at all, so the real javascript, typescript, python and bash files, which list import and
  # export among their keywords, pass the statement check. The wrap opens with the core, then registers each
  # language in order.
  # shellcheck disable=SC2086  # HL_LANGS is a list of plain words
  python3 - "$PAGE" $HL_LANGS <<'PY'
import re, sys
page = open(sys.argv[1], "rb").read()
scripts = [t for a, t in re.findall(rb"<script([^>]*)>(.*?)</script>", page, re.S) if a == b""]
hl = [t for t in scripts if t.startswith(b"const hljs=(()=>{")]
assert len(hl) == 1, "want one script starting const hljs=(()=>{, found %d" % len(hl)
got = [m.decode() for m in re.findall(rb'hljs\.registerLanguage\("([a-z]+)",', hl[0])]
assert got == sys.argv[2:], got
PY
  plugin_copy
  H="$P/skills/plan/templates/vendor/highlight"
  for f in core bash javascript python; do cp "$H/$f.min.js" "$BATS_TEST_TMPDIR/$f.orig"; done
  core_end=$(LC_ALL=C grep -Eo 'export\{[A-Za-z_$][A-Za-z0-9_$]* as default\};$' "$H/core.min.js")
  [ -n "$core_end" ]
  # refused NAME LINE: the render exits 1, writes nothing and prints LINE about NAME.min.js, which is then put back.
  refused() {
    render
    echo "$1: $status $stderr"
    [ "$status" -eq 1 ]
    [ "$stderr" = "quorum-render-plan: $H/$1.min.js $2" ]
    [ ! -e "$PAGE" ]
    only_files "$T" $FIXTURE_FILES
    cp "$BATS_TEST_TMPDIR/$1.orig" "$H/$1.min.js"
  }
  # A core whose last line ends with its export twice.
  printf '%s\n' "$core_end" >> "$H/core.min.js"
  refused core "doesn't end with one export{<name> as default};"
  # A core with its export removed.
  python3 -c 'import re, sys; p = sys.argv[1]; t = open(p, "rb").read().rstrip(); open(p, "wb").write(re.sub(rb"export\{[^}]*\};$", b"", t))' "$H/core.min.js"
  ! LC_ALL=C grep -q 'as default' "$H/core.min.js" || false
  refused core "doesn't end with one export{<name> as default};"
  # A language file without its export.
  python3 -c 'import sys; p = sys.argv[1]; t = open(p, "rb").read(); e = b"export default hljsGrammar;"; assert t.endswith(e); open(p, "wb").write(t[:-len(e)])' "$H/bash.min.js"
  refused bash "doesn't end with one export default hljsGrammar;"
  # An import statement put before the final export, never appended, so only the statement check can refuse it:
  # as line 1 of javascript.min.js, and in place of python.min.js's first ; (on its second line: its first line is
  # its licence comment, which holds none).
  { printf 'import x from "y";\n'; cat "$BATS_TEST_TMPDIR/javascript.orig"; } > "$H/javascript.min.js"
  refused javascript "has an import or export statement before its final export"
  python3 -c 'import sys; p = sys.argv[1]; t = open(p, "rb").read(); assert b";" in t; open(p, "wb").write(t.replace(b";", b";import x from \"y\";", 1))' "$H/python.min.js"
  LC_ALL=C grep -qF ';import x from "y";' "$H/python.min.js"
  LC_ALL=C grep -q 'export default hljsGrammar;$' "$H/python.min.js"
  refused python "has an import or export statement before its final export"
  render
  [ "$status" -eq 0 ]
}

@test "the CSP meta comes first and hashes every inline script and style" {
  csp_of() {
    python3 - "$1" <<'PY'
import base64, hashlib, re, sys
page = open(sys.argv[1], "rb").read()
m = re.search(rb'<meta http-equiv="Content-Security-Policy" content="([^"]*)">', page)
assert m, "no CSP meta"
assert m.start() < page.lower().find(b"<script"), "a script comes before the CSP meta"
assert page.count(b"Content-Security-Policy") == 1
h = lambda b: "'sha256-%s'" % base64.b64encode(hashlib.sha256(b).digest()).decode()
scripts = [t for a, t in re.findall(rb"<script([^>]*)>(.*?)</script>", page, re.S) if b"application/json" not in a]
styles = re.findall(rb"<style>(.*?)</style>", page, re.S)
assert len(scripts) == 4 and len(styles) == 1, (len(scripts), len(styles))
want = "default-src 'none'; script-src %s; style-src %s; img-src 'none'; base-uri 'none'; form-action 'none'" % (
    " ".join(h(s) for s in scripts), h(styles[0]))
got = m.group(1).decode()
assert got == want, "\n%s\n%s" % (got, want)
print(got)
PY
  }
  render
  [ "$status" -eq 0 ]
  csp_of "$PAGE" > "$BATS_TEST_TMPDIR/openssl.csp"
  # Without openssl the script falls back to shasum, then to sha256sum, and the CSP is the same.
  for gone in openssl 'openssl shasum'; do
    rm -rf "$BATS_TEST_TMPDIR/path"
    # shellcheck disable=SC2086
    tools_path "$BATS_TEST_TMPDIR/path" $gone
    if [ "$gone" = 'openssl shasum' ] && ! (PATH=$TOOLS_PATH; command -v sha256sum >/dev/null); then continue; fi
    rm "$PAGE"
    PATH="$TOOLS_PATH" render
    echo "without $gone: $stderr"
    [ "$status" -eq 0 ]
    [ "$(csp_of "$PAGE")" = "$(cat "$BATS_TEST_TMPDIR/openssl.csp")" ]
  done
}

@test "no sha256 tool exits 1 and writes nothing" {
  tools_path "$BATS_TEST_TMPDIR/path" openssl shasum sha256sum
  PATH="$TOOLS_PATH" render
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no sha256 tool (openssl, shasum or sha256sum)" ]
  [ ! -e "$PAGE" ]
  only_files "$T" $FIXTURE_FILES
}

@test "the template colour pairs meet WCAG AA contrast" {
  run python3 - "$TEMPLATES/plan.html" "$TEMPLATES/plan-page.js" <<'PY'
import re, sys
html = open(sys.argv[1], encoding="utf-8").read()
page_js = open(sys.argv[2], encoding="utf-8").read()
css = re.search(r"<style>\n(.*?)</style>", html, re.S).group(1)
root = re.search(r":root\s*\{(.*?)\}", css, re.S)
assert root, "no :root rule"
assert re.search(r"color-scheme:\s*dark", root.group(1)), "the :root rule doesn't declare a dark color-scheme"
props = dict(re.findall(r"--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;", root.group(1)))
named = re.findall(r"--([^\s:]+)\s*:", root.group(1))
untyped = [n for n in named if n not in props or not re.match(r"(fg|bg|border)-", n)]
assert not untyped, "colour properties must be --fg-*, --bg-* or --border-* with a #rrggbb value: %r" % untyped
outside = css[:root.start()] + css[root.end():]
literal = re.findall(r"#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(", outside)
assert not literal, "colour literals outside :root: %r" % literal
# Every :root colour is read by a rule or the page code, so no colour this case checks goes undrawn.
unread = [n for n in named if not re.search(r"var\(--%s\b(?!-)" % re.escape(n), outside + page_js)]
assert not unread, ":root colours nothing reads: %r" % unread
assert "color-mix(" not in outside, "color-mix outside :root: flatten the tint to a :root colour"
def lum(hexv):
    c = [int(hexv[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)
bgs = [n for n in props if n.startswith("bg-")]
fgs = [n for n in props if n.startswith("fg-")]
borders = [n for n in props if n.startswith("border-")]
assert bgs and fgs and borders, (bgs, fgs, borders)
bad = []
for b in bgs:
    for f in fgs:
        if ratio(props[f], props[b]) < 4.5: bad.append((f, b, round(ratio(props[f], props[b]), 2)))
    for f in borders:
        if ratio(props[f], props[b]) < 3: bad.append((f, b, round(ratio(props[f], props[b]), 2)))
assert not bad, "pairs under AA: %r" % bad
# The ten kind colour slots and other's grey (rd.md requirement 1).
SLOTS = [str(n) for n in range(1, 11)]
kinds = ["fg-kind-" + k for k in SLOTS + ["other"]]
hls = ["fg-hl-" + k for k in ("keyword", "string", "number", "comment", "title", "type", "tag", "meta")]
missing = [n for n in kinds + hls if n not in props]
assert not missing, "no :root colour for %r" % missing
# The mockup's palette (mockup.html:13, :72-215), each colour the page draws as a property of its own: the mockup's
# rgba and color-mix fills flattened over the card, and a colour that fails a pair here replaced by the nearest
# lightness of its hue that passes (rd.md requirement 17).
tints = ["bg-tint-" + k for k in SLOTS + ["other"]]
bands = ["bg-band-" + k for k in SLOTS]
palette = tints + bands + ["bg-pre", "bg-blue", "bg-amber", "bg-red", "bg-green", "bg-badge", "bg-group", "bg-lane-a", "bg-lane-b",
    "bg-wave", "bg-wave-parallel", "fg-blue", "fg-amber", "fg-red", "fg-green",
    "fg-red-soft", "border-line", "border-blue", "border-amber", "border-red", "border-green", "border-dashed",
    "border-ticket", "border-focus-strong", "border-arrow", "border-arrow-cross", "border-pill", "fg-pill", "fg-pill-cross"]
unset = [n for n in palette if n not in props]
assert not unset, "no :root colour for %r" % unset
# The pill edge replaces the mockup colour that fails 3:1, which its line names.
assert re.search(r"--border-pill:\s*#[0-9a-fA-F]{6};\s*/\* mockup #2f353e \*/", root.group(1)), "--border-pill does not name its mockup colour #2f353e"
# Each slot's class gives var(--k) its colour, var(--tint) its flattened 9% tint and var(--band) its 10% band colour;
# k-other gives its grey and tint.
for n in SLOTS:
    assert re.search(r"\.k-s%s \{ --k: var\(--fg-kind-%s\); --tint: var\(--bg-tint-%s\); --band: var\(--bg-band-%s\); \}" % (n, n, n, n), outside), ".k-s%s does not set --k, --tint and --band" % n
assert re.search(r"\.k-other \{[^}]*--tint: var\(--bg-tint-other\);", outside), ".k-other sets no --tint"
# Each rule outside :root that sets both a background and a color: the pair it draws, with var(--k) read as each
# kind's colour.
def resolve(name):
    if name == "tint": return tints
    return kinds if name == "k" else [name]
pairs = []
for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", outside):
    body = m.group(2)
    b = re.search(r"(?<![-\w])background(?:-color)?:\s*var\(--([a-z0-9-]+)\)", body)
    f = re.search(r"(?<![-\w])color:\s*var\(--([a-z0-9-]+)\)", body)
    if not (b and f):
        continue
    for bn in resolve(b.group(1)):
        for fn in resolve(f.group(1)):
            assert bn in props and fn in props, "%s: var(--%s) or var(--%s) is not a :root colour" % (m.group(1).strip(), bn, fn)
            pairs.append((m.group(1).strip(), fn, bn, round(ratio(props[fn], props[bn]), 2)))
assert pairs, "no rule sets both a background and a color"
low = [p for p in pairs if p[3] < 4.5]
assert not low, "rule pairs under AA: %r" % low
print("%d text and %d border colours on %d backgrounds, %d rule pairs" % (len(fgs), len(borders), len(bgs), len(pairs)))
PY
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "the vendored files match vendor/VERSIONS" {
  run python3 - "$VENDOR" <<'PY'
import hashlib, os, sys
vendor = sys.argv[1]
rows = [l.rstrip("\n").split("\t") for l in open(os.path.join(vendor, "VERSIONS"), encoding="utf-8")
        if l.strip() and not l.startswith("#")]
bad = [r for r in rows if len(r) != 6]
if bad:
    sys.exit("rows without 6 tab-separated fields: %r" % bad)
for name, pkg, version, url, path, sha in rows:
    # A scoped package's tarball is named after the part after its last /: @a/b's is .../@a/b/-/b-<version>.tgz.
    if not url.startswith("https://registry.npmjs.org/%s/-/%s-%s.tgz" % (pkg, pkg.rsplit("/", 1)[-1], version)):
        sys.exit("%s: tarball URL %s is not %s %s's" % (name, url, pkg, version))
    got = hashlib.sha256(open(os.path.join(vendor, name), "rb").read()).hexdigest()
    if got != sha:
        sys.exit("%s: sha256 %s, VERSIONS pins %s" % (name, got, sha))
names = [r[0] for r in rows]
for want in ("marked.umd.js", "purify.min.js"):
    if want not in names:
        sys.exit("VERSIONS has no row for " + want)
found = sorted(os.path.relpath(os.path.join(d, f), vendor).replace(os.sep, "/")
               for d, _, files in os.walk(vendor) for f in files)
missing = [f for f in found if f != "VERSIONS" and f not in names]
if missing:
    sys.exit("VERSIONS has no row for %r" % missing)
PY
  echo "$output"
  [ "$status" -eq 0 ]
}

# ---- The page code, read as text

@test "the page code sanitizes Markdown in one helper with the fixed config" {
  run python3 - "$TEMPLATES/plan-page.js" <<'PY'
import re, sys
js = open(sys.argv[1], encoding="utf-8").read()
def need(cond, msg):
    if not cond: sys.exit(msg)
blocks = re.findall(r"^const CONFIG = Object\.freeze\(\{\n(.*?)^\}\)\n", js, re.S | re.M)
need(len(blocks) == 1, "want one `const CONFIG = Object.freeze({ ... })`, found %d" % len(blocks))
lines = [l.strip() for l in blocks[0].splitlines() if l.strip()]
keys = [l.split(":", 1)[0] for l in lines]
need(keys == ["RETURN_DOM_FRAGMENT", "ALLOWED_TAGS", "ALLOWED_ATTR", "ALLOWED_URI_REGEXP", "SANITIZE_NAMED_PROPS"], "CONFIG's keys: %r" % keys)
val = {l.split(":", 1)[0]: l.split(":", 1)[1].strip().rstrip(",") for l in lines}
need(val["RETURN_DOM_FRAGMENT"] == "true", "RETURN_DOM_FRAGMENT: %s" % val["RETURN_DOM_FRAGMENT"])
need(val["SANITIZE_NAMED_PROPS"] == "true", "SANITIZE_NAMED_PROPS: %s" % val["SANITIZE_NAMED_PROPS"])
need(val["ALLOWED_URI_REGEXP"] == "/^(?:https?:|mailto:|#)/i", "ALLOWED_URI_REGEXP: %s" % val["ALLOWED_URI_REGEXP"])
def frozen_list(v):
    m = re.fullmatch(r"Object\.freeze\(\[(.*)\]\)", v)
    need(m, "not a frozen list: %s" % v)
    return [x.strip().strip("'") for x in m.group(1).split(",")]
tags = ["p", "ul", "ol", "li", "a", "em", "strong", "del", "code", "pre", "blockquote", "hr", "br", "table", "thead", "tbody", "tr", "th", "td"]
need(frozen_list(val["ALLOWED_TAGS"]) == tags, "ALLOWED_TAGS: %s" % val["ALLOWED_TAGS"])
need(frozen_list(val["ALLOWED_ATTR"]) == ["href", "title", "align", "start"], "ALLOWED_ATTR: %s" % val["ALLOWED_ATTR"])
for banned in ("setConfig", "addHook", "highlightAuto", "IN_PLACE", "SAFE_FOR_TEMPLATES", "CUSTOM_ELEMENT_HANDLING"):
    need(banned not in js, "the page code names " + banned)
# The highlighter's and the icons' configs: frozen, with exactly these keys.
for decl in ("const HL_CONFIG = Object.freeze({ ALLOWED_TAGS: Object.freeze(['span']), ALLOWED_ATTR: Object.freeze(['class']), RETURN_DOM_FRAGMENT: true })",
             "const ICON_CONFIG = Object.freeze({ USE_PROFILES: Object.freeze({ svg: true }), RETURN_DOM_FRAGMENT: true })"):
    name = decl.split()[1]
    got = re.findall(r"^const %s = .*$" % name, js, re.M)
    need(got == [decl], "%s is declared as %r, want %r" % (name, got, decl))
# The helper: the only place marked is named, the one CONFIG passed, its fragment put in with replaceChildren.
helper = re.findall(r"^function markdown\(el, text, label\) \{\n(.*?)^\}\n", js, re.S | re.M)
need(len(helper) == 1, "want one `function markdown(el, text, label)`, found %d" % len(helper))
body = helper[0]
need(js.count("marked.") == 1 and body.count("marked.parse(text)") == 1, "marked.parse is called other than once, in the helper")
need(js.count("DOMPurify") == 3, "DOMPurify is named other than three times, once per sanitize call")
need(re.search(r"^  const frag = DOMPurify\.sanitize\(marked\.parse\(text\), CONFIG\)$", body, re.M), "the helper doesn't sanitize marked.parse(text) with CONFIG")
need(re.search(r"^  el\.replaceChildren\(frag\)$", body, re.M), "the helper doesn't put its fragment in with el.replaceChildren(frag)")
need(len(re.findall(r"\bCONFIG\b", js)) == 2 and len(re.findall(r"\bCONFIG\b", body)) == 1, "CONFIG is named outside its declaration and the helper")
PY
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "the page code has no HTML sinks and one sanitize call" {
  run python3 - "$TEMPLATES/plan-page.js" <<'PY'
import re, sys
js = open(sys.argv[1], encoding="utf-8").read()
found = [s for s in ("innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "DOMParser", "createContextualFragment",
                     "srcdoc", "eval(", "new Function", "addHook", "highlightAuto") if s in js]
found += re.findall(r"setAttribute\(\s*['\"`]on", js)
if found:
    sys.exit("HTML sinks in the page code: %r" % found)
n = js.count("DOMPurify.sanitize")
if n != 3:
    sys.exit("DOMPurify.sanitize appears %d times" % n)
# Each call's last argument, read to its closing parenthesis: Markdown's CONFIG, HL_CONFIG and ICON_CONFIG, one each.
configs = []
for m in re.finditer(r"DOMPurify\.sanitize\(", js):
    depth, i, last = 1, m.end(), m.end()
    while depth > 0:
        c = js[i]
        if c in "([{": depth += 1
        elif c in ")]}": depth -= 1
        elif c == "," and depth == 1: last = i + 1
        i += 1
    configs.append(js[last:i - 1].strip())
if sorted(configs) != ["CONFIG", "HL_CONFIG", "ICON_CONFIG"]:
    sys.exit("the sanitize calls pass %r" % configs)
# Per-element colour comes from a class or style.setProperty of a custom property or min-width, never a style
# attribute: the CSP allows inline styles only by hash.
if re.search(r"""\bh\(\s*['"`][a-z0-9]+['"`]\s*,\s*\{[^}]*?['"]?\bstyle['"]?\s*:""", js):
    sys.exit("the page code passes a style attribute to h()")
if re.search(r"""setAttribute\(\s*['"`]style""", js) or ".style.cssText" in js:
    sys.exit("the page code sets a style attribute")
props = re.findall(r"\.style\.setProperty\(\s*([^,)]*)", js)
bad = [p for p in props if not re.fullmatch(r"""(['"`])(--[a-z0-9-]+|min-width)\1""", p.strip())]
if bad:
    sys.exit("style.setProperty of %r, not a --property or min-width" % bad)
PY
  echo "$output"
  [ "$status" -eq 0 ]
}

# ---- The page, as headless Chrome draws it

# find_chrome: the path of a headless-capable Chrome, from PATH or the macOS app; fails with none.
find_chrome() {
  local n mac="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  for n in google-chrome chromium chrome-headless-shell; do
    command -v "$n" && return 0
  done
  [ -x "$mac" ] || return 1
  printf '%s\n' "$mac"
}

# needs_chrome: skip the case without one; sets CHROME.
needs_chrome() { CHROME=$(find_chrome) || skip "no headless Chrome"; }

# dump_dom PAGE [#HASH]: the DOM Chrome draws from PAGE, in $DOM, with the plan-data block's text emptied, so a check
# reads only what the page drew. Chrome runs in the background (bounded_stop's shape in tests/hooks/stop-verify.bats),
# its output to files and fd 3 closed so a left-over process can't hold bats; still running after 60 s, it is killed
# and the case fails with `chrome timed out`. DOM_SIZE (such as 800,600) is Chrome's window size, 1440,1100 when
# unset, so a dump reads the wide layout, where every section shows.
dump_dom() {
  local page=$1 hash=${2:-} pid i rc=0
  local args=(--headless --virtual-time-budget=5000 --no-first-run "--user-data-dir=$BATS_TEST_TMPDIR/chrome-profile")
  [ "$(id -u)" -ne 0 ] || args+=(--no-sandbox)
  args+=("--window-size=${DOM_SIZE:-1440,1100}")
  DOM="$BATS_TEST_TMPDIR/dom.html"
  "$CHROME" "${args[@]}" --dump-dom "file://$page$hash" > "$DOM" 2> "$BATS_TEST_TMPDIR/chrome.err" 3>&- &
  pid=$!
  for i in $(seq 1 600); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
  if kill -0 "$pid" 2>/dev/null; then
    pkill -TERM -P "$pid" 2>/dev/null; kill -TERM "$pid" 2>/dev/null
    echo "chrome timed out"
    return 1
  fi
  wait "$pid" || rc=$?
  if [ "$rc" -ne 0 ] || [ ! -s "$DOM" ]; then
    echo "chrome exited $rc"; tail -5 "$BATS_TEST_TMPDIR/chrome.err"
    return 1
  fi
  python3 - "$DOM" <<'PY'
import re, sys
dom = open(sys.argv[1], encoding="utf-8").read()
dom, n = re.subn(r'(<script type="application/json" id="plan-data">).*?(</script>)', r"\1\2", dom, flags=re.S)
if n != 1:
    sys.exit("the dump holds %d plan-data blocks" % n)
open(sys.argv[1], "w", encoding="utf-8").write(dom)
PY
}

# dom_py DUMP: run the python on stdin with the dump parsed into `doc`, a tree of El (tag, attrs, kids, parent), every
# start tag in TAGS, the raw dump in RAW, and the helpers below.
heredoc DOM_PRELUDE <<'PY'
import sys
from html.parser import HTMLParser
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
class El:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent, self.kids = tag, dict(attrs), parent, []
    def text(self):
        return "".join(k if isinstance(k, str) else k.text() for k in self.kids)
    def all(self, tag=None):
        for k in self.kids:
            if isinstance(k, El):
                if tag is None or k.tag == tag:
                    yield k
                yield from k.all(tag)
    def els(self, tag=None):
        return list(self.all(tag))
    def elkids(self):
        return [k for k in self.kids if isinstance(k, El)]
    def within(self, other):
        e = self.parent
        while e is not None and e is not other:
            e = e.parent
        return e is other
class Build(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = El("#doc", [], None)
        self.cur = self.root
        self.tags = []
    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, attrs))
        e = El(tag, attrs, self.cur)
        self.cur.kids.append(e)
        if tag not in VOID:
            self.cur = e
    def handle_startendtag(self, tag, attrs):
        self.tags.append((tag, attrs))
        self.cur.kids.append(El(tag, attrs, self.cur))
    def handle_endtag(self, tag):
        e = self.cur
        while e is not None and e.tag != tag:
            e = e.parent
        if e is not None and e.parent is not None:
            self.cur = e.parent
    def handle_data(self, data):
        self.cur.kids.append(data)
RAW = open(sys.argv[1], encoding="utf-8").read()
_b = Build()
_b.feed(RAW)
_b.close()
doc, TAGS = _b.root, _b.tags
def norm(t):
    return " ".join(t.split())
def need(cond, msg):
    if not cond:
        sys.exit(msg)
def byid(i):
    found = [e for e in doc.all() if e.attrs.get("id") == i]
    need(len(found) == 1, "want one #%s, found %d" % (i, len(found)))
    return found[0]
MAIN = byid("main")
def steps():
    return [d for d in MAIN.els("details") if d.attrs.get("class", "").split()[:1] == ["step"]]
PY
dom_py() { python3 -c "$DOM_PRELUDE"$'\n'"$(cat)" "$@"; }

@test "the header shows coverage criteria questions and checks changes" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  # The fixture's round-1 survivors keep two IMPORTANT findings, and its ticket has three criteria, one left out.
  dom_py "$DOM" <<'PY'
h = byid("top")
need(h.tag == "header" and not h.within(MAIN), "#top is not the header outside main")
h1 = h.els("h1")
need(len(h1) == 1 and norm(h1[0].text()) == "Export the report as CSV", "h1: %r" % [norm(e.text()) for e in h1])
eb = [p for p in h.elkids() if p.tag == "p" and "eyebrow" in p.attrs.get("class", "").split()]
need(len(eb) == 1 and norm(eb[0].text()) == "Implementation plan · report-csv · round 1 of 2", "eyebrow: %r" % [norm(p.text()) for p in eb])
need(h.elkids().index(eb[0]) + 1 == h.elkids().index(h1[0]), "the eyebrow isn't just before the h1")
need("HIGH · 4 steps" not in norm(h.text()), "the old `HIGH · 4 steps` line is still drawn: %r" % norm(h.text()))
pills = [u for u in h.els("ul") if u.attrs.get("aria-label") == "Plan summary"]
need(len(pills) == 1 and "pills" in pills[0].attrs.get("class", "").split(), "want one ul.pills named Plan summary")
items = pills[0].elkids()
need(all(li.tag == "li" for li in items), "a pill that isn't an li")
got = [norm(li.text()) for li in items]
want = ["Risk HIGH", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 1: 2 important · 0 nits, 2 answered in round 2",
        "2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"]
need(got == want, "pills %r, want %r" % (got, want))
links = [[a.attrs.get("href") for a in li.els("a")] for li in items]
need(links == [[], [], [], ["#criteria"], ["#ready"]], "pill links %r" % links)
# The Checks changes list moved to Ready to approve, whose lock line names the path.
need(not [e for e in doc.all() if e.attrs.get("id") == "checks-label"], "the header still draws its Checks changes label")
need([u for u in h.els("ul") if u.attrs.get("aria-labelledby")] == [], "the header still draws a Checks changes list")
locks = [norm(li.text()) for li in byid("ready").els("li") if norm(li.text()).startswith("Checks changes:")]
need(len(locks) == 1 and locks[0].startswith("Checks changes: approving unlocks .github/workflows/ci.yml for the build."), "Checks changes in Ready to approve: %r" % locks)
need(not [e for e in h.all() if e.tag in ("h2", "h3", "h4")], "a heading other than the h1 in the header")
PY
  rm "${T:?}/ticket.md"
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
pills = [u for u in byid("top").els("ul") if u.attrs.get("aria-label") == "Plan summary"][0]
got = [norm(li.text()) for li in pills.elkids()]
need(got == ["Risk HIGH", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 1: 2 important · 0 nits, 2 answered in round 2",
             "1 open question · 1 checks change → Decide"], "pills without a ticket: %r" % got)
PY
}

@test "the ticket card starts closed and draws ticket text as text" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
t = byid("ticket")
need(t.tag == "details" and "open" not in t.attrs and t.within(MAIN), "the ticket card is not a closed details in main")
summary = t.elkids()[0]
need(summary.tag == "summary", "the card's first child is not its summary")
h2s = summary.els("h2")
need([norm(e.text()) for e in h2s] == ["github · octo/app#12 Export the report as CSV"], "the summary's h2 reads %r" % [norm(e.text()) for e in h2s])
need([e.attrs.get("class") for e in h2s[0].elkids()] == ["tid", "ttitle"], "the h2 doesn't hold span.tid then span.ttitle")
closed = norm(summary.text())
for want in ("github", "octo/app#12", "Export the report as CSV", "open", "1 left out"):
    need(want in closed, "the closed row lacks %r: %r" % (want, closed))
links = [a for a in doc.all("a") if norm(a.text()) == "Open in github"]
need(len(links) == 1, "want one Open in github link, found %d" % len(links))
a = links[0]
need(a.attrs.get("href") == "https://github.com/octo/app/issues/12", "href %r" % a.attrs.get("href"))
need(a.attrs.get("rel") == "noopener noreferrer", "rel %r" % a.attrs.get("rel"))
need(not a.within(t) and a.within(t.parent), "the link is not beside the card's details, outside it")
need(t.parent.elkids()[0] is a, "the link does not come before the card's details")
body = norm("".join(k if isinstance(k, str) else k.text() for k in t.kids[1:]))
for want in ("People need the report as a file they can open in a spreadsheet.", "P2", "2026-12-02",
             "AC1", "The report downloads as a CSV file, with commas quoted.", "AC3", "The file opens in Excel without a prompt.",
             "left out · not in this release"):
    need(want in body, "the open card lacks %r: %r" % (want, body))
acs = [e for e in t.all("li") if e.attrs.get("id", "").startswith("ac-")]
need([(e.attrs["id"], e.attrs.get("tabindex")) for e in acs] == [("ac-1", "-1"), ("ac-2", "-1"), ("ac-3", "-1")], "the AC rows %r" % [e.attrs for e in acs])
need([[(a.attrs.get("href"), norm(a.text())) for a in e.all("a")] for e in acs] == [[("#req-1", "R1"), ("#req-2", "R2")], [("#req-3", "R3")], []], "the AC rows' links")
pre = [e for e in t.all() if "summary" in e.attrs.get("class", "").split()]
need(len(pre) == 1 and pre[0].text() == "People need the report as a file\nthey can open in a spreadsheet.", "the summary is not one pre-line text")
PY
  # Ticket text with HTML and Markdown in it, and a javascript: URL.
  python3 - "$FIX/ticket.md" "$T/ticket.md" <<'PY'
import sys
t = open(sys.argv[1], encoding="utf-8").read()
t = t.replace("> they can open in a spreadsheet.", "> they can open in a spreadsheet. <b>x</b> **y**")
t = t.replace("- AC1: The report downloads as a CSV file, with commas quoted.", "- AC1: The report downloads <b>x</b> **y**")
t = t.replace("- **URL:** https://github.com/octo/app/issues/12", "- **URL:** javascript:alert(1)")
open(sys.argv[2], "w", encoding="utf-8").write(t)
PY
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
t = byid("ticket")
need(not [e for e in t.all() if e.tag in ("b", "strong")], "the ticket card holds a b or strong element")
text = t.text()
need("spreadsheet. <b>x</b> **y**" in text and "The report downloads <b>x</b> **y**" in text, "the ticket's HTML isn't shown as text")
need(not [a for a in doc.all("a") if norm(a.text()).startswith("Open in")], "a javascript: ticket URL drew a link")
need(not [a for a in t.parent.els("a") if not a.attrs.get("href", "").startswith("#req-")], "the ticket card holds a link other than its requirement links")
PY
}

@test "a ticketUrl that differs from ticket.md's URL draws no link" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  python3 - "$PAGE" <<'PY'
import json, re, sys
page = open(sys.argv[1], encoding="utf-8").read()
m = re.search(r'<script type="application/json" id="plan-data">(.*?)</script>', page, re.S)
data = json.loads(m.group(1))
assert data["ticketUrl"] == "https://github.com/octo/app/issues/12", data["ticketUrl"]
data["ticketUrl"] = "https://example.invalid/other"
text = json.dumps(data).replace("<", "\\u003c")
open(sys.argv[1], "w", encoding="utf-8").write(page[:m.start(1)] + text + page[m.end(1):])
PY
  [ "$(data_json "$PAGE" | jq -r .ticketUrl)" = https://example.invalid/other ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
byid("ticket")
need(not [a for a in doc.all("a") if norm(a.text()).startswith("Open in")], "a link was drawn for a ticketUrl ticket.md doesn't hold")
hrefs = [a.attrs.get("href") for a in doc.all("a")]
need("https://example.invalid/other" not in hrefs and "https://github.com/octo/app/issues/12" not in hrefs, "a ticket URL link: %r" % hrefs)
PY
}

@test "each step card shows its fields files requirements diff and findings" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
cards = steps()
need([c.attrs["id"] for c in cards] == ["step-1", "step-2", "step-3", "step-4"], "cards: %r" % [c.attrs["id"] for c in cards])
need(all(c.within(byid("steps")) and "open" not in c.attrs for c in cards), "a step card is open or outside Steps")
titles = ["1 Add the CSV route", "2 Use the writer", "3 Name the columns", "4 Document the route step-four-control"]
waits = ["wave 1 · starts first · parallel with step 3 the report needs a route that answers with a file. backend 2 files",
         "wave 2 · after step 1 · parallel with step 4 the csv writer quotes commas. <pre><code>x = 1</code></pre> backend tests 5 files",
         "wave 1 · starts first · parallel with step 1 the first row names the columns. backend 1 file",
         "wave 2 · after step 3 · parallel with step 2 people find the route from the guide. docs 1 file"]
for c, title, wait in zip(cards, titles, waits):
    s = c.elkids()[0]
    need(s.tag == "summary", "%s: no summary first" % c.attrs["id"])
    need([norm(e.text()) for e in s.els("h3")] == [title], "%s: title %r" % (c.attrs["id"], [norm(e.text()) for e in s.els("h3")]))
    need([k.tag + "." + k.attrs.get("class", "") for k in s.elkids()] == ["h3.", "span.waits", "span.first", "span.tags"], "%s: summary holds %r" % (c.attrs["id"], [k.tag for k in s.elkids()]))
    rest = norm(s.text()).replace(title, "", 1).strip()
    need(rest == wait, "%s: summary says %r, want %r" % (c.attrs["id"], rest, wait))
# The card body: no dl; each block a group named by its p.lbl, but the label grid of Reuses, Follows and Files, a
# label and value pair each, and the Code label and the step row, which show below 60rem only.
def blocks(card):
    need(not card.els("dl"), "%s still has a dl" % card.attrs["id"])
    body = [k for k in card.elkids() if k.attrs.get("class") == "sbody"]
    need(len(body) == 1, "%s: want one div.sbody" % card.attrs["id"])
    out = []
    for g in body[0].elkids():
        if g.attrs.get("class") in ("lbl code-lbl", "step-row"):
            continue
        if g.attrs.get("class") == "sec kv":
            pairs = [k.elkids() for k in g.elkids()]
            need(all(k.attrs.get("class") == "pair" for k in g.elkids()) and all(len(p) == 2 and p[0].attrs.get("class") == "k" for p in pairs),
                 "%s: the label grid isn't label, value pairs" % card.attrs["id"])
            out += [(norm(p[0].text()), p[1]) for p in pairs]
            continue
        lbl = g.elkids()[0]
        need(lbl.tag == "p" and lbl.attrs.get("class") == "lbl" and g.attrs.get("role") == "group" and g.attrs.get("aria-labelledby") == lbl.attrs.get("id"),
             "%s: a block not named by its label: %r" % (card.attrs["id"], g.attrs))
        out.append((norm(lbl.text()), g))
    return out
f1, f2, f3, f4 = (blocks(c) for c in cards)
need([n for n, _ in f1] == ["Why", "Trade-offs and risks", "Meets", "Sketch", "Reuses", "Follows", "Files", "Commit"], "step 1 blocks %r" % [n for n, _ in f1])
need([n for n, _ in f2] == ["Why", "Trade-offs and risks", "Meets", "Diff · app/report.py", "Files", "Review, round 1", "Commit"], "step 2 blocks %r" % [n for n, _ in f2])
need([n for n, _ in f4] == ["Why", "Trade-offs and risks", "Meets", "Files", "Commit"], "step 4 blocks %r" % [n for n, _ in f4])
d1, d2, d3, d4 = dict(f1), dict(f2), dict(f3), dict(f4)
def value(g, label):
    return norm(g.text())[len(label):].strip()
for got, want in ((value(d1["Why"], "Why"), "the report needs a route that answers with a file."),
                  (norm(d1["Reuses"].text()), "app/report.py:12 load(path)"), (norm(d1["Follows"].text()), "the standard library csv module, as research.md recommends."),
                  (value(d1["Trade-offs and risks"], "Trade-offs and risks"), "slower on large reports, simpler to read. A large report is slow to build ab.")):
    need(got == want, "a block says %r, want %r" % (got, want))
# The Commit block's message, the Kind as the summary's chips, and the Depends on as the wave line.
for c, message in zip(cards, ("Add the CSV route", "Quote fields with the csv writer", "Name the columns", "Document the CSV route")):
    pre = [p for p in c.all("pre") if p.attrs.get("aria-label") == "Commit, step %s" % c.attrs["id"][5:]]
    need(len(pre) == 1 and pre[0].text().split("\n")[1] == 'git commit -m "%s"' % message, "%s: commit %r" % (c.attrs["id"], [p.text() for p in pre]))
need([norm(e.text()) for e in cards[0].elkids()[0].elkids() if e.attrs.get("class") == "tags"] == ["backend 2 files"] and "· after step 1 ·" in norm(cards[1].text()), "the kind chips or the wave line")
# Reuses and Follows render their Markdown, as Why and Trade-offs do: the backticked path is code, not literal backticks.
codes = [norm(c.text()) for c in d1["Reuses"].els("code")]
need(codes == ["app/report.py:12"], "Reuses code spans %r" % codes)
need("`" not in d1["Reuses"].text() and "`" not in d1["Follows"].text(), "a backtick is left in Reuses or Follows")
def items(g, cls):
    uls = [u for u in [g] + g.els("ul") if u.tag == "ul" and u.attrs.get("class") == cls]
    need(len(uls) == 1 and all(li.tag == "li" for li in uls[0].elkids()), "not one ul.%s of li: %r" % (cls, norm(g.text())))
    return uls[0].elkids()
def file_row(li):
    spans = {s.attrs.get("class"): s for s in li.elkids()}
    need(set(spans) <= {"op new", "op edit", "op delete", "op renamed", "fp", "ea", "ed"}, "a file row's spans: %r" % list(spans))
    op = [s for k, s in spans.items() if k.startswith("op ")]
    return (op[0].text() if op else "", spans["fp"].text(), " ".join(norm(spans[k].text()) for k in ("ea", "ed") if k in spans))
got = [file_row(li) for li in items(d2["Files"], "files")]
want = [("edit", "app/report.py", ""), ("new", "tests/test_report.py", ""), ("delete", "app/legacy.py", "+0 lines added −12 lines removed"),
        ("delete", "assets/logo.png", ""), ("", "docs/unlisted.md", "")]
need(got == want, "step 2 files %r" % got)
need([file_row(li) for li in items(d1["Files"], "files")] == [("edit", "app/report.py", ""), ("new", "app/routes.py", "")], "step 1 files")
need([file_row(li) for li in items(d3["Files"], "files")] == [("renamed", "app/columns.py", "")], "step 3 files")
need([norm(li.text()) for li in items(d2["Meets"], "reqs")] == ["R2 Quoting · from AC1"], "step 2 requirements")
need([norm(li.text()) for li in items(d4["Meets"], "reqs")] == ["R3 Header row · from AC2"], "step 4 requirements")
need([norm(li.text()) for li in items(d2["Review, round 1"], "finds")] == ["important L1 Writer named but not used answered in round 2"], "step 2 findings %r" % norm(d2["Review, round 1"].text()))
need(not [n for c in (f1, f3, f4) for n, _ in c if n.startswith("Review")], "round 1's T2 (outside every step) was drawn in a card")
# A Sketch or Diff is a pre region of its own; step 2's Why holds a pre region too, which code() skips by its label,
# and each card's Commit block is one too.
def code(card):
    return [p for p in card.els("pre") if p.attrs.get("role") == "region" and ", code block " not in p.attrs.get("aria-label", "")
            and not p.attrs.get("aria-label", "").startswith("Commit, ")]
diff = code(cards[1])
need(len(diff) == 1 and diff[0].attrs.get("aria-label") == "Diff, step 2", "step 2: want one Diff pre")
lines = diff[0].els("span")
need([s.text() for s in lines] == [" def export(rows):", "-    return join(rows)", "+    return writer(rows)"], "diff lines %r" % [s.text() for s in lines])
need([s.attrs.get("class") for s in lines] == ["ctx", "del", "add"], "diff line classes %r" % [s.attrs.get("class") for s in lines])
sketch = code(cards[0])
need(len(sketch) == 1 and sketch[0].attrs.get("aria-label") == "Sketch, step 1", "step 1: want one Sketch pre")
need(sketch[0].els("code") and sketch[0].text() == "def export(rows):\n    return rows", "sketch %r" % sketch[0].text())
need(not code(cards[2]) and not code(cards[3]), "steps 3 and 4 have no code")
PY
}

@test "a step card keeps whitespace between each field label and its value" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  # Read as text (the dump with its tags removed), a grid label and its value, or a value and the next label, run
  # together without one.
  dom_py "$DOM" <<'PY'
blank = lambda k: isinstance(k, str) and k.strip() == ""
cards = steps()
need(cards, "no step cards")
for c in cards:
    grids = [d for d in c.all("div") if d.attrs.get("class") == "sec kv"]
    need(len(grids) == 1, "%s: want one label grid" % c.attrs["id"])
    # The grid holds a pair per label, each its label and its value: whitespace between two pairs, and between a label
    # and its value.
    pairs = [k for k in grids[0].kids if isinstance(k, El)]
    need(pairs and all(p.attrs.get("class") == "pair" for p in pairs), "%s: the grid isn't label, value pairs" % c.attrs["id"])
    for kids in [grids[0].kids] + [p.kids for p in pairs]:
        for i, k in enumerate(kids):
            if isinstance(k, str) or i == len(kids) - 1:
                continue
            need(i + 2 < len(kids) and blank(kids[i + 1]) and isinstance(kids[i + 2], El),
                 "%s: %r isn't followed by whitespace then an element: %r" % (c.attrs["id"], norm(k.text()), [x if isinstance(x, str) else x.tag for x in kids[i + 1:i + 3]]))
        need(isinstance(kids[-1], El), "%s: the grid or a pair doesn't end with an element" % c.attrs["id"])
    need(all(len([k for k in p.kids if isinstance(k, El)]) == 2 and p.elkids()[0].attrs.get("class") == "k" for p in pairs), "%s: a pair isn't a label then its value" % c.attrs["id"])
one = norm(cards[0].text())
need("backend 2 files" in one and "Reuses app/report.py:12 load(path)" in one and "Files edit app/report.py new app/routes.py" in one, "step 1 runs its labels and values together: %r" % one)
# Each block's label and its first line apart too.
for part in ("Why the report", "Trade-offs and risks slower", "Meets R1", "Sketch Sketch · python · 2 lines python def",
             "Commit Planned commit · 2 lines planned commit · the builder may deviate git add"):
    need(part in one, "step 1 has no %r: %r" % (part, one))
PY
}

# hl_spans EL: the spans under EL with an hljs- class token (a python helper, for dom_py cases).
heredoc HL_PY <<'PY'
def hl_spans(el):
    return [s for s in el.all("span") if any(c.startswith("hljs-") for c in s.attrs.get("class", "").split())]
def region(name):
    found = [e for e in MAIN.all("pre") if e.attrs.get("aria-label") == name]
    need(len(found) == 1, "want one pre named %r, found %d" % (name, len(found)))
    return found[0]
PY

@test "a sketch in a listed language is coloured and any other language stays plain" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$HL_PY
for name, text in (("Sketch, step 1", "def export(rows):\n    return rows[:10]"),
                   ("Sketch, step 2", "function exportJobs(rows) {\n  return rows.slice(0, 10)\n}")):
    code = region(name).elkids()
    need(len(code) == 1 and code[0].tag == "code", "%s: the pre doesn't hold one code" % name)
    need(hl_spans(code[0]), "%s has no hljs- span" % name)
    need(code[0].text() == text, "%s's text changed: %r" % (name, code[0].text()))
cobol = region("Sketch, step 3")
need(not hl_spans(cobol) and cobol.text() == 'DISPLAY "EXPORT DONE".', "the cobol sketch: %r" % cobol.text())
why = region("Why, step 1, code block 1")
need(not hl_spans(why) and why.text() == "def shown(): return 1", "the Why's raw-HTML code: %r" % why.text())
for n, lang in ((1, "python"), (2, "js"), (3, "cobol")):
    box = region("Sketch, step %d" % n).parent
    labels = [norm(e.text()) for e in box.elkids() if e.attrs.get("class") == "lang"]
    need(box.attrs.get("class") == "codebox" and labels == [lang], "step %d's Sketch label: %r" % (n, labels))
diff = region("Diff, step 1").els("span")
need([s.text() for s in diff] == [" export function ExportButton() {", "-  return null", "+  return <button>Export</button>", " }"],
     "diff lines %r" % [s.text() for s in diff])
need([s.attrs.get("class") for s in diff] == ["ctx", "del", "add", "ctx"], "diff classes %r" % [s.attrs.get("class") for s in diff])
PY
}

@test "a sketch in each of the 14 listed languages, and one with a second word, is coloured" {
  needs_chrome
  use_visuals
  # One Sketch per step: each language HL_LANGS lists, then ts with a second word, each with a line its grammar
  # colours. sketches.json keeps each language and its text for the DOM check.
  python3 - "$T/plan.md" "$BATS_TEST_TMPDIR/sketches.json" <<'PY'
import json, re, sys
SKETCHES = [("bash", 'echo "hi"'), ("sh", 'echo "hi"'), ("shell", "$ echo hi"), ("javascript", "const x = 1"),
            ("js", "const x = 1"), ("typescript", "const x: number = 1"), ("ts", "const x: number = 1"),
            ("python", "def f():\n    return 1"), ("py", "def f():\n    return 1"), ("json", '{"a": 1}'),
            ("yaml", "a: 1"), ("yml", "a: 1"), ("diff", "+added line"), ("markdown", "# Title"),
            ("ts example", 'const y: string = "a"')]
steps = ""
for n, (lang, text) in enumerate(SKETCHES, 1):
    body = "".join("     %s\n" % line for line in text.split("\n"))
    steps += "%d. **Sketch %d** — `src/s%02d.txt` · requirements: 1\n   - Why: part %d.\n   - Depends on: none\n   - Sketch:\n     ```%s\n%s     ```\n" % (
        n, n, n, n, lang, body)
plan = open(sys.argv[1], encoding="utf-8").read()
plan, k = re.subn(r"## Steps\n.*?\n## Tests\n", lambda m: "## Steps\n" + steps + "\n## Tests\n", plan, flags=re.S)
assert k == 1
open(sys.argv[1], "w", encoding="utf-8").write(plan)
open(sys.argv[2], "w", encoding="utf-8").write(json.dumps(SKETCHES))
PY
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
import json
$HL_PY
for n, (lang, text) in enumerate(json.load(open("$BATS_TEST_TMPDIR/sketches.json", encoding="utf-8")), 1):
    code = region("Sketch, step %d" % n).elkids()
    need(len(code) == 1 and code[0].tag == "code", "%s: the pre doesn't hold one code" % lang)
    need(hl_spans(code[0]), "the %s sketch has no hljs- span" % lang)
    need(code[0].text() == text, "the %s sketch's text changed: %r" % (lang, code[0].text()))
PY
}

@test "highlighted code keeps only spans with hljs classes" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
import re
$HL_PY
ok = re.compile(r"^hljs-|^[a-z]+_+\$")
coloured = [c for c in MAIN.all("code") if hl_spans(c)]
names = sorted(c.parent.attrs.get("aria-label", "") for c in coloured)
need(names == ["Commit, step %d" % n for n in (1, 2, 3, 4)] + ["Sketch, step 1", "Sketch, step 2"],
     "want the python and js sketches and the four commit blocks coloured, found %r" % names)
tokens = []
for c in coloured:
    for e in c.els():
        need(e.tag == "span" and set(e.attrs) <= {"class"}, "under coloured code: %s %r" % (e.tag, e.attrs))
        cls = e.attrs.get("class", "").split()
        need(all(ok.match(t) for t in cls), "a class token outside hljs-* and word_: %r" % cls)
        tokens += cls
need("function_" in tokens, "no function_ token: %r" % sorted(set(tokens)))
PY
  # A grammar scope with a token of each kind the filter drops: the render script checks only <script and the
  # exports, so it takes the edit, and the page must drop both tokens while keeping hljs-number.
  plugin_copy
  python3 - "$P/skills/plan/templates/vendor/highlight/javascript.min.js" <<'PY'
import sys
path = sys.argv[1]
text = open(path, encoding="utf-8").read()
assert text.count('className:"number"') == 1
open(path, "w", encoding="utf-8").write(text.replace('className:"number"', 'className:"number Evil_ evil-x"'))
PY
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$HL_PY
tens = [s for s in region("Sketch, step 2").all("span") if s.text() == "10"]
need(tens and all("hljs-number" in s.attrs.get("class", "").split() for s in tens), "the 10 isn't hljs-number: %r" % [s.attrs for s in tens])
planted = [v for _, attrs in TAGS for k, v in attrs if k == "class" and ("Evil_" in (v or "") or "evil-x" in (v or ""))]
need(not planted, "planted class tokens kept: %r" % planted)
PY
}

@test "icons come from the vendored Lucide files and are hidden from assistive tech" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" "$VENDOR/lucide" <<'PY'
import os
import xml.etree.ElementTree as ET
GEOM = ("d", "x", "y", "x1", "x2", "y1", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "points")
def vendored(name):
    root = ET.parse(os.path.join(sys.argv[2], name + ".svg")).getroot()
    return [(c.tag.split("}")[-1], [(a, c.get(a)) for a in GEOM if c.get(a) is not None]) for c in root]
icons = [s for s in doc.all("svg") if s.attrs.get("id") not in ("flow-chart", "waves-chart")]
need(icons, "no icon drawn")
names = sorted(f[:-4] for f in os.listdir(sys.argv[2]) if f.endswith(".svg"))
for svg in icons:
    box = svg.parent
    name = box.attrs.get("data-icon")
    need(name in names, "an icon svg whose parent isn't a vendored [data-icon]: %r" % box.attrs)
    need(box.elkids() == [svg], "%s: its [data-icon] holds more than the svg" % name)
    need(svg.attrs.get("aria-hidden") == "true" and svg.attrs.get("focusable") == "false", "%s: %r" % (name, svg.attrs))
    need(svg.attrs.get("stroke") == "currentColor", "%s: stroke %r" % (name, svg.attrs.get("stroke")))
    need(norm(box.parent.text()) != "", "%s: no text label beside it" % name)
    kids = svg.elkids()
    need(kids, "%s: an empty svg" % name)
    got = [(k.tag, [(a, k.attrs[a]) for a in GEOM if a in k.attrs]) for k in kids]
    need(got == vendored(name), "%s: %r, the vendored file has %r" % (name, got, vendored(name)))
# The criteria matrix's step headers draw monitor (its rect and lines) and database (its ellipse).
drawn = {svg.parent.attrs.get("data-icon") for svg in icons}
need({"monitor", "database", "server"} <= drawn, "icons drawn %r" % sorted(drawn))
PY
}

# ---- The charts and the contract card

# PATH_PY: the arrow path grammar every chart check reads. PATH_RE is an absolute path of M, then H, V and C
# segments, each number an integer or a half and a C's points maybe comma-separated; path_segments(d) gives its
# segments, each the points it runs through (a C keeps its two control points).
heredoc PATH_PY <<'PY'
import re
N = r"-?\d+(?:\.5)?"
PATH_RE = r"M {0} {0}(?: H {0}| V {0}| C {0} {0},? {0} {0},? {0} {0})+".format(N)
def num(v):
    f = float(v.rstrip(","))
    return int(f) if f == int(f) else f
def path_segments(d):
    need(re.fullmatch(PATH_RE, d), "a path not absolute M/H/V/C with integers and halves: %r" % d)
    t = d.split()
    x, y = num(t[1]), num(t[2])
    segs = []
    i = 3
    while i < len(t):
        if t[i] == "C":
            c = [num(v) for v in t[i + 1:i + 7]]
            segs.append([(x, y), (c[0], c[1]), (c[2], c[3]), (c[4], c[5])])
            x, y = c[4], c[5]
            i += 7
        else:
            nx, ny = (num(t[i + 1]), y) if t[i] == "H" else (x, num(t[i + 1]))
            segs.append([(x, y), (nx, ny)])
            x, y = nx, ny
            i += 2
    return segs
PY

# CHART_PY: chart(ID) reads svg#ID from the dump: its lanes' text, its node boxes (each g.node's rect.box geometry and
# its texts, in order) and its arrows (each g.edge's path, points and segments, its tip, and its label and pill: the
# k-th g.edge.labelled has the k-th g.label-pill's title as its label). An arrow's tip is where its marker-end's head
# points: the path's end moved along its last segment by the marker path's far x past refX, scaled by markerWidth over
# the viewBox width and the stroke width (2 across lanes, 1.6 otherwise); None with no marker. A path's points are
# where each segment ends. box(boxes, NAME) finds a box by its name text. clean(), starts_on()/ends_on() and
# arrow_kind() are the layout checks, which take any page's chart.
heredoc CHART_PY <<'PY'
def classes(e):
    return e.attrs.get("class", "").split()
def path_points(d):
    segs = path_segments(d)
    return [segs[0][0]] + [s[-1] for s in segs]
def tip_of(svg, g, path, segs):
    m = re.fullmatch(r"url\(#([^)]+)\)", path.attrs.get("marker-end", ""))
    if not m:
        return None
    found = [k for k in svg.els("marker") if k.attrs.get("id") == m.group(1)]
    need(len(found) == 1, "want one marker #%s, found %d" % (m.group(1), len(found)))
    # The dump parser lower-cases attribute names.
    mk = found[0].attrs
    mp = [k for k in found[0].elkids() if k.tag == "path"]
    need(len(mp) == 1, "marker #%s holds %d paths" % (m.group(1), len(mp)))
    px = max(float(v) for v in re.findall(r"[ML]\s*(-?[\d.]+)", mp[0].attrs.get("d", "")))
    vbw = float(mk["viewbox"].split()[2])
    sw = 2 if "cross" in classes(g) else 1.6
    (ax, ay), (bx, by) = segs[-1][-2], segs[-1][-1]
    ln = ((bx - ax) ** 2 + (by - ay) ** 2) ** 0.5
    need(ln > 0, "a path whose last segment has no length: %r" % segs[-1])
    k = (px - float(mk["refx"])) * float(mk["markerwidth"]) / vbw * sw / ln
    return (bx + (bx - ax) * k, by + (by - ay) * k)
def chart(i):
    svg = byid(i)
    need(svg.tag == "svg", "#%s is a %s" % (i, svg.tag))
    lanes = [norm(g.text()) for g in svg.els("g") if "lane" in classes(g)]
    boxes = []
    for g in [g for g in svg.els("g") if "node" in classes(g)]:
        rects = [r for r in g.elkids() if r.tag == "rect" and "box" in classes(r)]
        need(len(rects) == 1, "a node with %d rect.box" % len(rects))
        r = rects[0].attrs
        boxes.append({"x": num(r["x"]), "y": num(r["y"]), "w": num(r["width"]), "h": num(r["height"]),
                      "texts": [norm(t.text()) for t in g.elkids() if t.tag == "text"]})
    pills = []
    for g in [g for g in svg.els("g") if "label-pill" in classes(g)]:
        t, r, x = ([k for k in g.elkids() if k.tag == tag] for tag in ("title", "rect", "text"))
        need(len(t) == 1 and len(r) == 1 and len(x) == 1, "a pill with %d titles %d rects %d texts" % (len(t), len(r), len(x)))
        a = r[0].attrs
        pills.append({"label": t[0].text(), "x": num(a["x"]), "y": num(a["y"]), "w": num(a["width"]), "h": num(a["height"])})
    edges = []
    labelled = 0
    for g in [g for g in svg.els("g") if "edge" in classes(g)]:
        paths = [k for k in g.elkids() if k.tag == "path"]
        need(len(paths) == 1, "an edge with %d paths" % len(paths))
        d = paths[0].attrs["d"]
        segs = path_segments(d)
        pill = None
        if "labelled" in classes(g):
            need(labelled < len(pills), "labelled edge %d has no pill" % (labelled + 1))
            pill = pills[labelled]
            labelled += 1
        edges.append({"d": d, "points": path_points(d), "segs": segs, "tip": tip_of(svg, g, paths[0], segs), "vb": [num(v) for v in svg.attrs["viewbox"].split()],
                      "label": pill["label"] if pill else "", "pill": pill})
    need(labelled == len(pills), "%d pills for %d labelled edges" % (len(pills), labelled))
    return lanes, boxes, edges
def box(boxes, name):
    found = [b for b in boxes if b["texts"][:1] == [name]]
    need(len(found) == 1, "want one box named %r, found %d" % (name, len(found)))
    return found[0]
def inside(b, y):
    return b["y"] < y < b["y"] + b["h"]
def starts_on(e, b):
    x, y = e["points"][0]
    return x == b["x"] + b["w"] and inside(b, y)
def ends_on(e, b):
    x, y = e["points"][-1]
    t = e["tip"]
    return x == b["x"] and inside(b, y) and t is not None and abs(t[0] - x) <= 0.5 and abs(t[1] - y) <= 0.5
# arrow_kind(e, boxes): the kind of the arrow, worked out from the boxes alone as rd.md requirement 5 gives it: `back`
# when the column (left x) of its target box is at or before that of its source, `detour` when a box in a column
# strictly between meets the band from its start y to its end y with 6 px of room, else `direct`.
def arrow_kind(e, boxes):
    (x1, y1), (x2, y2) = e["points"][0], e["points"][-1]
    src = [b for b in boxes if starts_on(e, b)]
    dst = [b for b in boxes if b["x"] == x2 and inside(b, y2)]
    need(len(src) == 1 and len(dst) == 1, "an arrow %r with %d source and %d target boxes" % (e["d"], len(src), len(dst)))
    a, b = src[0]["x"], dst[0]["x"]
    if b <= a:
        return "back"
    lo, hi = min(y1, y2), max(y1, y2)
    between = [o for o in boxes if a < o["x"] < b]
    return "detour" if any(o["y"] - 6 < hi and o["y"] + o["h"] + 6 > lo for o in between) else "direct"
# The visuals fixture's drawn Flow edges: label, source, target.
FLOW_EDGES = [("POST /export", "web form", "export api"), ("enqueue", "export api", "job queue"),
              ("job done", "job queue", "audit log"), ("send link", "export api", "mailer"),
              ("delivers", "mailer", "inbox"), ("status", "job queue", "export api")]
# The drawn Flow edges of the demo and the showcase, written from the Flow of each fixture.
DEMO_EDGES = [("report.py export", "shell", "export command"),
              ("GET /export.csv while report.py export --serve runs", "spreadsheet", "export command"),
              ("load(DATA_FILE)", "export command", "sales data"), ("quotes every field", "export command", "csv writer")]
SHOWCASE_EDGES = [("click", "Toolbar", "ExportButton"), ("HTTP GET", "ExportButton", "GET /export.csv"),
                  ("canView, then open", "GET /export.csv", "reportRows()"), ("SELECT", "report_rows table", "reportRows()"),
                  ("row stream", "reportRows()", "toCsvStream()"), ("text/csv stream", "toCsvStream()", "Browser download")]
# The visuals fixture's waves arrows, in waveSummary's order: source and target step numbers.
WAVE_EDGES = [(1, 2), (2, 3)]
def step_box(boxes, n):
    found = [b for b in boxes if b["texts"][:1] and b["texts"][0].startswith("%d " % n)]
    need(len(found) == 1, "want one box for step %d, found %d" % (n, len(found)))
    return found[0]
# clean(NAME, boxes, edges): fails unless no two of a chart's node boxes overlap, no arrow segment enters a box, and
# every point of an arrow, its control points too, is inside its chart's viewBox. A C segment is checked by the box
# around its end and control points, which holds the curve, so this is stricter than checking the curve.
def clean(name, boxes, edges):
    for i, a in enumerate(boxes):
        for b in boxes[i + 1:]:
            apart = a["x"] + a["w"] <= b["x"] or b["x"] + b["w"] <= a["x"] or a["y"] + a["h"] <= b["y"] or b["y"] + b["h"] <= a["y"]
            need(apart, "%s: %s and %s overlap" % (name, a["texts"][0], b["texts"][0]))
    # The span lo..hi meets the open span b0..b1; a span of one value meets it when the value is inside.
    def meets(lo, hi, b0, b1):
        return b0 < lo < b1 if lo == hi else max(lo, b0) < min(hi, b1)
    for e in edges:
        for seg in e["segs"]:
            xs, ys = [p[0] for p in seg], [p[1] for p in seg]
            vb = e["vb"]
            need(vb[0] <= min(xs) and max(xs) <= vb[2] and vb[1] <= min(ys) and max(ys) <= vb[3], "%s: the arrow %r has a point of %r outside the viewBox %r" % (name, e["label"], seg, vb))
            for b in boxes:
                enters = meets(min(xs), max(xs), b["x"], b["x"] + b["w"]) and meets(min(ys), max(ys), b["y"], b["y"] + b["h"])
                need(not enters, "%s: the arrow %r has a segment %r that crosses %s" % (name, e["label"], seg, b["texts"][0]))
PY
CHART_PY="$PATH_PY"$'\n'"$CHART_PY"

@test "the flow chart draws a lane per kind a node per Flow node and an arrow per edge" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
lanes, boxes, edges = chart("flow-chart")
need(lanes == ["Frontend", "Backend", "Data", "Client", "Other"], "lanes %r" % lanes)
# rd.md requirement 4: the legend gives each lane its kind's icon, sparkle for a kind the page doesn't know (client)
# and shapes for the Other lane.
card = byid("flow-chart").parent
while card is not None and "chart-card" not in (card.attrs.get("class") or "").split():
    card = card.parent
need(card is not None, "the flow chart has no chart card")
legend = [(norm(li.text()), [i.attrs["data-icon"] for i in li.all("span") if "data-icon" in i.attrs])
          for u in card.all("ul") if "legend" in (u.attrs.get("class") or "").split()
          for li in u.elkids() if "kind" in (li.attrs.get("class") or "").split()]
need(legend == [("Frontend", ["monitor"]), ("Backend", ["server"]), ("Data", ["database"]), ("Client", ["sparkle"]), ("Other", ["shapes"])],
     "the flow legend's lanes and icons %r" % legend)
texts = [b["texts"] for b in boxes]
need(texts == [["web form", "existing · step 1"], ["export api", "new · step 2"], ["job queue", "new · step 3"],
               ["audit log", "existing"], ["mailer", "new"], ["inbox"]], "node texts %r" % texts)
need([e["label"] for e in edges] == [l for l, _, _ in FLOW_EDGES], "arrows %r" % [e["label"] for e in edges])
PY
}

@test "the flow chart drops an implied edge spreads edge ends and draws a cycle" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
lanes, boxes, edges = chart("flow-chart")
need("log request" not in [e["label"] for e in edges], "the implied edge is drawn")
flow = [u for u in byid("design").els("ul") if u.attrs.get("aria-labelledby") == "flow-label"]
need(len(flow) == 1 and "export api → audit log: log request" in [norm(li.text()) for li in flow[0].elkids()], "the Flow list lost the implied edge")
api = box(boxes, "export api")
out = [e for e in edges if starts_on(e, api)]
need(sorted(e["label"] for e in out) == ["enqueue", "send link"], "export api's outgoing paths %r" % [e["label"] for e in out])
need(len({e["points"][0][1] for e in out}) == 2, "export api's two outgoing paths start at one y")
ins = [e for e in edges if ends_on(e, api)]
need(sorted(e["label"] for e in ins) == ["POST /export", "status"], "export api's incoming paths %r" % [e["label"] for e in ins])
need(len({e["points"][-1][1] for e in ins}) == 2, "POST /export and status arrive at one y")
status = [e for e in edges if e["label"] == "status"]
need(len(status) == 1 and starts_on(status[0], box(boxes, "job queue")) and ends_on(status[0], api),
     "the status path %r doesn't run from job queue's right border to export api's left" % [e["points"] for e in status])
PY
}

@test "a contract item shows a backticked name as code and the rest as text" {
  needs_chrome
  use_visuals
  sed -e 's|^- \*\*Request (frontend):\*\* the filters the form holds|- **Request (frontend):** the `filters` the form holds, `<b>x</b>`|' "$VFIX/plan.md" > "$T/plan.md"
  [ "$(grep -c '`filters`' "$T/plan.md")" -eq 1 ]
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
card = [e for e in doc.all("div") if e.attrs.get("aria-labelledby") == "contract-label"][0]
li = [l for l in card.all("li") if norm(l.text()).startswith("Request:")][0]
need(norm(li.text()) == "Request: the filters the form holds, <b>x</b>", "the item reads %r" % norm(li.text()))
need([norm(c.text()) for c in li.els("code")] == ["filters", "<b>x</b>"], "code spans %r" % [norm(c.text()) for c in li.els("code")])
need(not li.els("b"), "markup in a code span became an element")
PY
}

@test "the contract card shows the endpoint and the items by side" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
cards = [e for e in doc.all("div") if e.attrs.get("role") == "group" and e.attrs.get("aria-labelledby") == "contract-label"]
need(len(cards) == 1, "want one contract card, found %d" % len(cards))
card = cards[0]
need(card.attrs.get("class") == "contract k-s1", "the contract card's class %r" % card.attrs.get("class"))
label = byid("contract-label")
need(norm(label.text()) == "Contract" and label.tag == "p" and label.attrs.get("class") == "subh" and not label.within(card), "the card's label")
need([e for e in doc.all() if e is label or e is card] == [label, card], "the label isn't before the card")
kids = card.elkids()
need([(k.tag, k.attrs.get("class")) for k in kids] == [("div", "ep k-s3"), ("ul", None)], "the card holds %r" % [(k.tag, k.attrs.get("class")) for k in kids])
need(norm(kids[0].text()) == "POST /export", "the endpoint %r" % norm(kids[0].text()))
need([(s.tag, s.attrs.get("class"), norm(s.text())) for s in kids[0].elkids()] == [("span", "verb", "POST")], "the method chip")
# One list in the plan's order, each label classed by its side and any other side as side-other.
items = [(li.elkids()[0].attrs.get("class"), norm(li.text())) for li in kids[1].elkids()]
need(items == [("k side-frontend k-s1", "Request: the filters the form holds"), ("k side-backend k-s3", "Job: the job id and its status"),
               ("k side-shared", "Export row: one row of the export, with its columns"), ("k side-other", "Rate limit: one export a minute per person")],
     "items %r" % items)
need(not [e for e in card.all() if e.tag in ("h1", "h2", "h3", "h4", "h5", "h6")], "a heading in the contract card")
order = [e for e in doc.all() if e is card or e.attrs.get("id") == "flow-chart"]
need([e.tag for e in order] == ["svg", "div"], "the card doesn't follow the flow chart")
PY
  # The old fixture with its Contract removed draws no card.
  python3 - "$FIX/plan.md" > "$BATS_TEST_TMPDIR/plan.md" <<'PY'
import re, sys
text = open(sys.argv[1], encoding="utf-8").read()
cut, n = re.subn(r"^## Contract\n.*?(?=^## )", "", text, flags=re.S | re.M)
assert n == 1, n
sys.stdout.write(cut)
PY
  SLUG=report-csv; T="$WORK/.tasks/$SLUG"; PAGE="$T/plan.html"
  cp "$BATS_TEST_TMPDIR/plan.md" "$T/plan.md"
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
# A step card's blocks are groups too, so the card is found by its label and class.
need(not [e for e in doc.all() if (e.attrs.get("role") == "group" and e.attrs.get("aria-labelledby") == "contract-label") or e.attrs.get("id") == "contract-label"
          or "contract" in (e.attrs.get("class") or "").split()], "a contract card without a Contract")
need([e for e in doc.all("svg") if e.attrs.get("id") == "flow-chart"], "the Flow chart went with the Contract")
PY
}

@test "each kind has its own icon and an unknown kind the sparkle" {
  needs_chrome
  use_visuals
  local steps="" n=0 k
  for k in frontend backend data tests build infra ci docs changelog agents skills hooks scripts widgets; do
    n=$((n + 1))
    steps="$steps$(kind_step "$n" "Build the $k part" "\`src/$k.txt\`" "$k")"$'\n'
  done
  swap_steps "$steps$(kind_step 15 'Build the shared part' '`lib/a.ts`' '')"
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
# rd.md requirement 4: each kind's Lucide icon, sparkle for a kind the page doesn't know (widgets), and shapes for a
# kindless step, whose chip reads other.
want = [("frontend", "monitor"), ("backend", "server"), ("data", "database"), ("tests", "flask-conical"), ("build", "package"),
        ("infra", "cloud"), ("ci", "zap"), ("docs", "book"), ("changelog", "history"), ("agents", "bot"), ("skills", "workflow"),
        ("hooks", "anchor"), ("scripts", "code"), ("widgets", "sparkle"), ("other", "shapes")]
got = []
for d in steps():
    chips = [s for s in d.elkids()[0].all("span") if {"kind", "tag"} <= set((s.attrs.get("class") or "").split())]
    for c in chips:
        icons = [i.attrs["data-icon"] for i in c.all("span") if "data-icon" in i.attrs]
        got.append((norm(c.text()), icons[0] if len(icons) == 1 else icons))
need(got == want, "the step chips' kinds and icons %r" % got)
PY
}

@test "the build waves chart draws a band per wave and a summary line" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
lanes, boxes, edges = chart("waves-chart")
svg = byid("waves-chart")
bands = [g for g in svg.els("g") if "band" in classes(g)]
need([norm(g.text()) for g in bands] == ["Wave 1 · 2 in parallel", "Wave 2", "Wave 3"], "bands %r" % [norm(g.text()) for g in bands])
need(["parallel" in classes(g) for g in bands] == [True, False, False], "parallel bands %r" % [classes(g) for g in bands])
texts = [b["texts"] for b in boxes]
need(texts == [["1 Add the export button", "frontend + backend · 2 files"], ["4 Document the export", "docs + ci · 2 files"],
               ["2 Serve the export api", "backend · 1 file"], ["3 Queue the export jobs", "data · 3 files"]], "step boxes %r" % texts)
need(len(edges) == 2 and all(e["label"] == "" for e in edges), "arrows %r" % [e["label"] for e in edges])
# Each step's arrow into the next wave is a stub, one cubic in the gap and a stub into its target; each box has its
# 6px stripe.
need([[len(s) for s in e["segs"]] for e in edges] == [[2, 4, 2], [2, 4, 2]], "waves arrows %r" % [e["segs"] for e in edges])
stripes = [r for g in svg.els("g") if "node" in classes(g) for r in g.elkids() if r.tag == "rect" and "stripe" in classes(r)]
need(len(stripes) == 4 and all(r.attrs.get("width") == "6" for r in stripes), "waves stripes %r" % [r.attrs for r in stripes])
wave = byid("waves")
lines = [norm(e.text()) for e in wave.elkids()[0].elkids() if "count" in classes(e)]
need(lines == ["4 steps in 3 waves · 2 can run in parallel"], "summary %r" % lines)
need(svg.within(wave), "the waves chart is outside the Build waves fold")
PY
}

@test "a file two steps name reads its step links apart in the panel" {
  needs_chrome
  use_visuals
  sed -e 's|^4\. \*\*Document the export\*\* — `docs/export.md`,|4. **Document the export** — `docs/export.md`, `shared/export.ts`,|' "$VFIX/plan.md" > "$T/plan.md"
  [ "$(grep -c '`docs/export.md`, `shared/export.ts`' "$T/plan.md")" -eq 1 ]
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$PANEL_PY
p = panel()
rows = [e for e in p.all("li") if "file" in classes(e) and norm("".join(n.text() for n in e.all() if "name" in classes(n))) == "export.ts"]
need(len(rows) == 1, "want one export.ts row, found %d" % len(rows))
links = [e for e in rows[0].all("span") if "schips" in classes(e)]
need(len(links) == 1 and norm(links[0].text()) == "S1 S4", "export.ts's step chips read as %r" % [e.text() for e in links])
need([a.attrs.get("aria-label") for a in links[0].els("a")] == ["S1, step 1", "S4, step 4"], "export.ts's step chip names %r" % [a.attrs for a in links[0].els("a")])
PY
}

@test "a long step title is cut to 22 in its waves box and drawn whole in the waves list and step card" {
  needs_chrome
  use_visuals
  long="Replace the legacy writer with an export command that streams every row"
  sed -e "s|^1\. \*\*Add the export button\*\*|1. **$long**|" "$VFIX/plan.md" > "$T/plan.md"
  [ "$(grep -c "$long" "$T/plan.md")" -eq 1 ]
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
lanes, boxes, edges = chart("waves-chart")
b = step_box(boxes, 1)
# Cut at the last space at or before index 20 (rd.md requirement 7, mockup.html:1087): "Replace the legacy" ends at 18.
need(b["texts"] == ["1 Replace the legacy…", "frontend + backend · 2 files"], "step 1's box reads %r" % b["texts"])
svg = byid("waves-chart")
names = [t for g in svg.els("g") if "node" in classes(g) for t in g.elkids() if t.tag == "text" and "name" in classes(t)]
need(len(names) == 4, "want one name text per step box, found %d" % len(names))
spans = [(t.attrs.get("class"), norm(t.text())) for t in names[0].elkids() if t.tag == "tspan"]
need(spans == [("n", "1"), (None, "Replace the legacy…")], "step 1's name tspans %r" % spans)
need("$long" not in svg.text(), "the waves chart draws the whole title")
# The whole title stays where it's read: the step card's heading and the nav's step link. The waves list names the
# steps by number, as before.
h3 = [norm(e.text()) for e in byid("step-1").elkids()[0].elkids() if e.tag == "h3"]
need(h3 == ["1 $long"], "step 1's card heading %r" % h3)
nav = [norm(e.text()) for a in doc.els("nav")[0].els("a") if a.attrs.get("href") == "#step-1" for e in a.elkids() if e.attrs.get("class") == "st"]
need(nav == ["$long"], "step 1's nav link title %r" % nav)
waves = [norm(li.text()) for u in byid("waves").elkids() if u.tag == "ul" for li in u.elkids()]
need(waves == ["wave 1: steps 1 and 4", "wave 2: step 2", "wave 3: step 3"], "the waves list %r" % waves)
clean("waves", boxes, edges)
PY
}

@test "a fold summary keeps a space between its heading and its facts with the same gap" {
  needs_chrome
  needs_node
  use_visuals
  long="Replace the legacy writer with an export command"
  sed -e "s|^1\. \*\*Add the export button\*\*|1. **$long**|" "$VFIX/plan.md" > "$T/plan.md"
  [ "$(grep -c "$long" "$T/plan.md")" -eq 1 ]
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
def check(summary, head, span, name):
    kids = summary.kids
    hs = [n for n, k in enumerate(kids) if not isinstance(k, str) and k.tag == head]
    ss = [n for n, k in enumerate(kids) if not isinstance(k, str) and k.tag == "span" and k.attrs.get("class") == span]
    need(len(hs) == 1 and len(ss) == 1 and hs[0] < ss[0], "%s: want one %s then one span.%s" % (name, head, span))
    between = kids[hs[0] + 1:ss[0]]
    need(len(between) == 1 and isinstance(between[0], str) and between[0] != "" and between[0].strip() == "",
         "%s: %r between the %s and the span" % (name, between, head))
cards = steps()
need(len(cards) == 4, "want 4 step cards, found %d" % len(cards))
for c in cards:
    check(c.elkids()[0], "h3", "waits", c.attrs["id"])
s1 = norm(cards[0].elkids()[0].text())
need("export command wave 1" in s1, "step 1's summary reads %r" % s1)
t = byid("ticket").elkids()[0]
need(t.tag == "summary", "#ticket's first child is a %s" % t.tag)
check(t, "h2", "tag blue", "#ticket")
facts = norm([k for k in t.elkids() if k.tag == "span"][0].text())
need(facts == "open" and norm(t.text()) == "github · octo/app#34 Export jobs open 1 left out", "the Ticket summary reads %r" % norm(t.text()))
PY
  run live gap
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "each step card names its wave and the steps it runs beside" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
want = ["wave 1 · starts first · parallel with step 4", "wave 2 · after step 1", "wave 3 · after step 2", "wave 1 · starts first · parallel with step 1"]
got = []
for c in steps():
    w = [e for e in c.elkids()[0].els("span") if e.attrs.get("class") == "waits"]
    need(len(w) == 1, "%s: want one waits span" % c.attrs["id"])
    got.append(norm(w[0].text()))
need(got == want, "waits %r" % got)
PY
}

# MATRIX_PY: matrix() reads #criteria's table from the dump: its column headers' text, and each tbody as a band
# (title, rows), its title the text of the group row's rowgroup th spanning every column (None for a band with no
# group row), and each row (Req, row header, [cell text], [cell], Verified by): a requirement row's cells are its step
# cells, a left-out row's its one reason cell, with Verified by None; a cell's text leaves out its Step link, which
# only the narrow cards show (pilltext). totals(t) is each tfoot row's text. pills(td) is a cell's pills as (text,
# classes).
heredoc MATRIX_PY <<'PY'
def classes(e):
    return e.attrs.get("class", "").split()
def pilltext(td):
    return norm("".join(k if isinstance(k, str) else k.text() for k in td.kids if not (isinstance(k, El) and "cell-step" in classes(k))))
def matrix():
    crit = byid("criteria")
    tables = crit.els("table")
    need(len(tables) == 1, "want one criteria table, found %d" % len(tables))
    t = tables[0]
    heads = t.els("thead")
    need(len(heads) == 1, "want one thead")
    cols = heads[0].els("th")
    need(cols and all(th.attrs.get("scope") == "col" for th in cols), "a column header without scope=col")
    need([norm(th.text()) for th in cols[:2]] == ["Req", "Requirement"] and norm(cols[-1].text()) == "Verified by", "columns %r" % [norm(th.text()) for th in cols])
    bands = []
    for body in t.elkids():
        if body.tag != "tbody":
            continue
        trs = body.elkids()
        need(trs and all(tr.tag == "tr" for tr in trs), "a band that is not rows")
        title = None
        first = trs[0].elkids()
        if "grp" in classes(trs[0]):
            need(len(first) == 1 and first[0].tag == "th" and first[0].attrs.get("scope") == "rowgroup"
                 and first[0].attrs.get("colspan") == str(len(cols)), "a group row is not one rowgroup th spanning %d columns" % len(cols))
            title = norm(first[0].text())
            trs = trs[1:]
        rows = []
        for tr in trs:
            ks = tr.elkids()
            need(len(ks) >= 3 and ks[0].tag == "td" and classes(ks[0]) == ["req"] and ks[1].tag == "th" and ks[1].attrs.get("scope") == "row"
                 and all(k.tag == "td" for k in ks[2:]), "a row that is not its Req, a scope=row th and its cells: %r" % norm(tr.text()))
            left = "colspan" in ks[2].attrs
            cells = ks[2:] if left else ks[2:-1]
            need(left or classes(ks[-1]) == ["chk"], "a row without its Verified by: %r" % norm(tr.text()))
            rows.append((norm(ks[0].text()), norm(ks[1].text()), [pilltext(k) for k in cells], cells, None if left else norm(ks[-1].text())))
        bands.append((title, rows))
    return t, [norm(th.text()) for th in cols[2:-1]], bands
def totals(t):
    return [[norm(c.text()) for c in tr.elkids()] for f in t.els("tfoot") for tr in f.elkids()]
def pills(td):
    return [(norm(e.text()), classes(e)) for e in td.all("span") if "pill" in classes(e)]
PY

@test "the criteria matrix shows builds enables and test pills by step" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$MATRIX_PY
t, cols, bands = matrix()
need(cols == ["Step 1 Add the export… frontend, backend", "Step 2 Serve the… backend", "Step 3 Queue the… data", "Step 4 Document the… docs, ci"], "columns %r" % cols)
rows = {req: (cells, tds) for _, rs in bands for req, th, cells, tds, chk in rs if chk is not None}
need(sorted(rows) == ["R1", "R2", "R3", "R4", "R5"], "requirement rows %r" % sorted(rows))
want = {"R1": ["builds ✓ test", "builds ✓ test", "", ""],
        "R2": ["enables", "builds", "", ""],
        "R3": ["enables", "enables", "builds ✓ test", ""],
        "R4": ["", "", "", "builds"],
        "R5": ["", "", "", ""]}
got = {n: rows[n][0] for n in rows}
need(got == want, "cells %r" % got)
# Each pill is its own span in a cell classed by its step's first kind: builds in a built cell, ✓ test after it,
# enables outlined; a blank cell is empty.
first = ["k-s1", "k-s3", "k-s6", "k-s9"]
for n, (cells, tds) in rows.items():
    for i, (text, td) in enumerate(zip(cells, tds)):
        ps = pills(td)
        need(classes(td) == ["cell", first[i]] + (["b"] if text.startswith("builds") else ["blank"] if text == "" else []), "row %s step %d: classes %r" % (n, i + 1, classes(td)))
        if text != "":
            steps = [(norm(a.text()), a.attrs.get("href")) for a in td.els("a") if "cell-step" in classes(a)]
            need(steps == [("Step %d" % (i + 1), "#step-%d" % (i + 1))], "row %s step %d: Step link %r" % (n, i + 1, steps))
        if text == "":
            need(not td.kids, "row %s step %d: a blank cell holds %r" % (n, i + 1, td.kids))
        elif text == "enables":
            need(ps == [("enables", ["pill", "enables"])], "row %s step %d: enables %r" % (n, i + 1, ps))
        else:
            want_ps = [("builds", ["pill", "builds"])] + ([("✓ test", ["pill", "test"])] if "test" in text else [])
            need(ps == want_ps, "row %s step %d: pills %r" % (n, i + 1, ps))
PY
}

@test "the criteria matrix bands by criterion and gives left-out criteria their reasons" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$MATRIX_PY
t, cols, bands = matrix()
got = [(title, [r[:2] for r in rows]) for title, rows in bands]
want = [("AC1 A button starts an export through the api. → R1, R2", [("R1", "An export button"), ("R2", "An export api")]),
        ("AC2 The api queues the export as a job. · also met by R2, above → R2, R3", [("R3", "A job queue")]),
        ("Left out Ticket criteria the plan does not build, each with its reason", [("AC3", "The export is emailed as a spreadsheet.")]),
        ("Plan The plan\u0027s own requirements · no ticket criterion asked for these", [("R4", "Docs"), ("R5", "A size limit")])]
need(got == want, "bands %r" % got)
left = bands[2][1][0]
need(left[2] == ["left out · not in this release"] and left[3][0].attrs.get("colspan") == "5", "the left-out reason %r" % left[2])
PY
  # Without a ticket: one band of every requirement.
  rm "${T:?}/ticket.md"
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$MATRIX_PY
t, cols, bands = matrix()
got = [(title, [r[:2] for r in rows]) for title, rows in bands]
need(got == [(None, [("R1", "An export button"), ("R2", "An export api"), ("R3", "A job queue"), ("R4", "Docs"), ("R5", "A size limit")])], "bands %r" % got)
PY
}

# PANEL_PY: readers for the file panel, aside#file-panel after main. panel() finds it; count(p) is its heading's file
# count and stats(p) its stats line; chips(p) is each filter chip's text, with the button; bar(p) is each bar
# segment's k- classes and --n; tree_rows(p) is the tree in order, a folder as ("dir", its full path, its count text,
# its button, its ul) and a file as ("file", its full path, its row's kinds, name, strike, badge, from, line counts
# as shown and step chips).
heredoc PANEL_PY <<'PY'
import re
def classes(e):
    return e.attrs.get("class", "").split()
def panel():
    p = byid("file-panel")
    need(p.tag == "aside" and p.attrs.get("aria-labelledby") == "files-title", "#file-panel is not an aside labelled by files-title")
    t = byid("files-title")
    need(t.tag == "h2" and t.parent.parent is p and "head" in classes(t.parent) and norm(t.text()) == "File changes", "the panel's heading is not an h2 File changes in its div.head")
    return p
def count(p):
    heads = [e for e in p.elkids() if "head" in classes(e)]
    need(len(heads) == 1, "want one div.head in the panel")
    n = [norm(e.text()) for e in heads[0].elkids() if "count" in classes(e)]
    need(len(n) == 1, "want one count beside the panel heading, found %r" % n)
    return n[0]
def stats(p):
    lines = [norm(e.text()) for e in p.elkids() if e.tag == "p" and "stats" in classes(e)]
    need(len(lines) == 1, "want one stats line in the panel, found %r" % lines)
    return lines[0]
def chips(p):
    out = []
    for b in p.all("button"):
        if "aria-pressed" not in b.attrs:
            continue
        out.append((norm(b.text()), b))
    return out
def bar(p):
    bars = [e for e in p.all("div") if "bar" in classes(e)]
    need(len(bars) == 1 and bars[0].attrs.get("aria-hidden") == "true", "want one aria-hidden div.bar in the panel")
    segs = bars[0].elkids()
    need(all(u.tag == "span" and re.fullmatch(r"--n: [0-9]+;", u.attrs.get("style", "")) for u in segs), "a bar child that isn't a span with only its --n: %r" % [u.attrs for u in segs])
    return [([c for c in classes(u) if c.startswith("k-")], int(u.attrs["style"][5:-1])) for u in segs]
def tree_rows(p):
    trees = [e for e in p.all("ul") if "tree" in classes(e)]
    need(len(trees) == 1, "want one ul.tree in the panel, found %d" % len(trees))
    out = []
    def walk(ul, prefix):
        for li in ul.elkids():
            kids = li.elkids()
            if kids and kids[0].tag == "button":
                b = kids[0]
                need(len(kids) == 2 and kids[1].tag == "ul", "a folder row isn't its button then its ul")
                name = norm("".join(e.text() for e in b.all("span") if "dir" in classes(e)))
                count = norm("".join(e.text() for e in b.all("span") if "dcount" in classes(e)))
                out.append(("dir", prefix + name, count, b, kids[1]))
                walk(kids[1], prefix + name)
                continue
            names = [e for e in li.all() if "name" in classes(e)]
            need(len(names) == 1, "a file row without one name: %r" % norm(li.text()))
            pick = lambda c: " ".join(norm(e.text()) for e in li.all() if c in classes(e))
            shown = lambda e: "".join(k for k in e.kids if isinstance(k, str))
            out.append(("file", prefix + norm(names[0].text()), {
                "kinds": [norm(k.text()) for k in li.all() if "kind" in classes(k)],
                "gone": "gone" in classes(names[0]),
                "badge": pick("badge"),
                "from": pick("from"),
                "est": " ".join(shown(e) for s in li.all() if "est" in classes(s) for e in s.elkids()),
                "steps": [(norm(a.text()), a.attrs.get("href"), a.attrs.get("aria-label")) for a in li.all("a")],
            }))
    walk(trees[0], "")
    return out
def files_of(rows):
    return {r[1]: r[2] for r in rows if r[0] == "file"}
PY

@test "the file panel counts files and shows a tree with badges kinds and step chips" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$PANEL_PY
p = panel()
need((count(p), stats(p)) == ("8 files", "2 new 3 edited 2 deleted"), "counts %r" % [count(p), stats(p)])
cs = chips(p)
need([t for t, _ in cs] == ["All", "frontend", "backend", "data", "ci", "docs", "other"], "chips %r" % [t for t, _ in cs])
# Read as text (a dump, or a screen reader's reading of the row), each chip is its own phrase, not run into the next.
row = cs[0][1].parent
need(row.attrs.get("role") == "group" and row.attrs.get("aria-label") == "Show files by kind", "the chips' group %r" % row.attrs)
need(norm(row.text()) == " ".join(t for t, _ in cs), "the chips read as %r" % row.text())
# So does each file row: its kinds, name, line counts, badge, from and step chips, and each kind, count and step chip
# inside them.
spaced = 0
for li in [e for e in p.all("li") if "file" in classes(e)]:
    for e in [li] + [k for k in li.all("span") if set(classes(k)) & {"kinds", "est", "schips"}]:
        parts = [norm(k.text()) for k in e.elkids() if norm(k.text())]
        need(norm(e.text()) == " ".join(parts), "a file row's %s reads as %r, not %r" % (e.attrs.get("class"), e.text(), " ".join(parts)))
        spaced += len(parts) > 1
need(spaced >= 8, "only %d file row parts with more than one piece to space" % spaced)
for t, b in cs:
    need(b.attrs.get("type") == "button" and b.attrs.get("aria-pressed") == ("true" if t == "All" else "false"), "chip %s isn't a button pressed only for All" % t)
    need(not [e for e in b.all("span") if "tick" in classes(e)], "chip %s has a tick" % t)
segs = bar(p)
need(all(len(c) == 1 for c, _ in segs), "a bar segment without exactly one kind class: %r" % segs)
got = [(c[0], n) for c, n in segs]
need(got == [("k-s1", 2), ("k-s3", 2), ("k-s6", 1), ("k-s5", 1), ("k-s9", 1), ("k-other", 2)], "bar segments %r" % got)
rows = tree_rows(p)
need([(r[0], r[1]) for r in rows] == [
    ("dir", ".github/workflows/"), ("file", ".github/workflows/ci.yml"), ("dir", "app/"), ("file", "app/old.py"),
    ("dir", "assets/"), ("file", "assets/logo.png"), ("dir", "docs/"), ("file", "docs/export.md"),
    ("dir", "server/"), ("dir", "server/queries/"), ("file", "server/queries/jobs.js"), ("file", "server/export.js"),
    ("dir", "shared/"), ("file", "shared/export.ts"), ("dir", "web/"), ("file", "web/ExportButton.tsx")], "tree %r" % [(r[0], r[1]) for r in rows])
dirs = [r for r in rows if r[0] == "dir"]
need([d[2] for d in dirs] == ["1 file", "1 file", "1 file", "1 file", "2 files", "1 file", "1 file", "1 file"], "folder counts %r" % [d[2] for d in dirs])
ids = []
for d in dirs:
    b, ul = d[3], d[4]
    need(b.attrs.get("type") == "button" and b.attrs.get("aria-expanded") == "true", "%s isn't an expanded button" % d[1])
    need(b.attrs.get("aria-controls") == ul.attrs.get("id") and re.fullmatch(r"panel-dir-[0-9]+", ul.attrs.get("id", "")), "%s's aria-controls %r" % (d[1], b.attrs.get("aria-controls")))
    need([e for e in b.all("span") if e.attrs.get("data-icon") == "folder"], "%s has no folder icon" % d[1])
    ids.append(ul.attrs["id"])
need(len(set(ids)) == len(ids), "folder ids repeat: %r" % ids)
step = lambda n: [("S%d" % n, "#step-%d" % n, "S%d, step %d" % (n, n))]
want = {".github/workflows/ci.yml": (["ci"], "", "", step(4)), "app/old.py": (["other"], "del", "", step(3)),
        "assets/logo.png": (["other"], "del", "", step(3)), "docs/export.md": (["docs"], "edit", "", step(4)),
        "server/queries/jobs.js": (["data"], "new", "", step(3)), "server/export.js": (["backend"], "renamed", "from server/exports.js", step(2)),
        "shared/export.ts": (["frontend", "backend"], "edit", "", step(1)), "web/ExportButton.tsx": (["frontend"], "new", "", step(1))}
got = {path: (r["kinds"], r["badge"], r["from"], r["steps"]) for path, r in files_of(rows).items()}
need(got == want, "file rows %r" % got)
need(len(files_of(rows)) == int(count(p).split()[0]), "the tree and the heading count draw different files")
PY
  needs_node
  run live panel filter
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "the file panel shows renames binary deletes and unlisted paths" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$PANEL_PY
f = files_of(tree_rows(panel()))
need(f["server/export.js"]["badge"] == "renamed" and f["server/export.js"]["from"] == "from server/exports.js" and not f["server/export.js"]["gone"], "the rename %r" % f["server/export.js"])
need(f["app/old.py"]["badge"] == "del" and f["app/old.py"]["est"] == "+0 −12" and f["app/old.py"]["gone"], "the text delete %r" % f["app/old.py"])
need(f["assets/logo.png"]["badge"] == "del" and f["assets/logo.png"]["est"] == "" and f["assets/logo.png"]["gone"], "the bin delete %r" % f["assets/logo.png"])
need(f[".github/workflows/ci.yml"]["badge"] == "" and f[".github/workflows/ci.yml"]["est"] == "", "the unlisted path %r" % f[".github/workflows/ci.yml"])
need([p for p, r in f.items() if r["gone"]] == ["app/old.py", "assets/logo.png"], "struck names %r" % [p for p, r in f.items() if r["gone"]])
PY
  rm "${T:?}/files.tsv"
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$PANEL_PY
p = panel()
need((count(p), stats(p)) == ("8 files", "no change record"), "counts %r" % [count(p), stats(p)])
f = files_of(tree_rows(p))
need(len(f) == 8 and not [r for r in f.values() if r["badge"] or r["from"] or r["est"] or r["gone"]], "a badge or count without files.tsv: %r" % f)
PY
}

@test "focusing a step card marks its files in the panel" {
  needs_chrome
  needs_node
  use_visuals
  render
  [ "$status" -eq 0 ]
  run live panel focus
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "the File changes fold is gone and the panel follows the plan below 900 pixels" {
  needs_chrome
  needs_node
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
ids = {e.attrs.get("id") for e in doc.all()}
need("files" not in ids, "a #files fold is drawn")
need(not [a for a in doc.all("a") if a.attrs.get("href") == "#files"], "a link to #files")
need(not [e for e in (MAIN, doc.els("nav")[0]) if "File changes" in norm(e.text())], "File changes is still in main or the nav")
need(norm(byid("files-title").text()) == "File changes", "the panel heading isn't File changes")
body = [e for e in doc.els("body")[0].elkids() if "page-top" not in (e.attrs.get("class") or "").split()]
at = body.index(MAIN)
need(at + 1 < len(body) and body[at + 1].attrs.get("id") == "file-panel" and body[at + 1].tag == "aside", "the panel isn't the element right after main")
PY
  run live narrow
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "filter chips folders and step chips work from the keyboard with visible focus" {
  needs_chrome
  needs_node
  use_visuals_new_kinds
  render
  [ "$status" -eq 0 ]
  run live keys
  echo "$output"
  [ "$status" -eq 0 ]
  # A window too short for the nav and the file panel, so each scrolls and Tab scrolls controls to their edges.
  run live keys 480
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "under forced colours, light or dark, every chart colour comes from the system palette" {
  needs_chrome
  needs_node
  use_visuals_new_kinds
  render
  [ "$status" -eq 0 ]
  run live forced
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "chart nodes never overlap and arrows never cross a node" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
lanes, boxes, edges = chart("flow-chart")
need(len(boxes) == 6 and len(edges) == 6, "flow: %d boxes %d arrows" % (len(boxes), len(edges)))
clean("flow", boxes, edges)
# Every arrow curves: one cubic between its stubs, or one into and one out of its channel.
need(all(any(len(s) == 4 for s in e["segs"]) for e in edges), "a flow arrow with no curve: %r" % [e["segs"] for e in edges])
lanes, boxes, edges = chart("waves-chart")
need(len(boxes) == 4 and len(edges) == 2, "waves: %d boxes %d arrows" % (len(boxes), len(edges)))
clean("waves", boxes, edges)
need(all(any(len(s) == 4 for s in e["segs"]) for e in edges), "a waves arrow with no curve: %r" % [e["segs"] for e in edges])
PY
  # The demo, the showcase and the eight-stage plan draw clean too.
  for fixture in use_demo use_showcase use_eight_stage; do
    "$fixture"
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$fixture" <<PY
$CHART_PY
for i in ("flow-chart", "waves-chart"):
    lanes, boxes, edges = chart(i)
    need(boxes and edges, "%s %s: %d boxes %d arrows" % (sys.argv[2], i, len(boxes), len(edges)))
    clean("%s %s" % (sys.argv[2], i), boxes, edges)
    need(all(any(len(s) == 4 for s in e["segs"]) for e in edges), "%s %s: an arrow with no curve" % (sys.argv[2], i))
PY
  done
}

@test "every arrow ends on a node edge" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
lanes, boxes, edges = chart("flow-chart")
need(len(edges) == len(FLOW_EDGES), "%d arrows" % len(edges))
for label, src, dst in FLOW_EDGES:
    e = [e for e in edges if e["label"] == label]
    need(len(e) == 1, "want one %r arrow" % label)
    need(starts_on(e[0], box(boxes, src)), "%s doesn't start on %s's right border: %r" % (label, src, e[0]["points"][0]))
    need(ends_on(e[0], box(boxes, dst)), "%s doesn't end, with its tip, on %s's left border: %r %r" % (label, dst, e[0]["points"][-1], e[0]["tip"]))
lanes, boxes, edges = chart("waves-chart")
need(len(edges) == len(WAVE_EDGES), "%d waves arrows" % len(edges))
for e, (src, dst) in zip(edges, WAVE_EDGES):
    need(starts_on(e, step_box(boxes, src)), "the step %d → %d arrow doesn't start on step %d's right border: %r" % (src, dst, src, e["points"][0]))
    need(ends_on(e, step_box(boxes, dst)), "the step %d → %d arrow doesn't end, with its tip, on step %d's left border: %r %r" % (src, dst, dst, e["points"][-1], e["tip"]))
PY
  # On the demo, the showcase and the eight-stage plan, each arrow starts on a box right edge and ends, with its tip,
  # on a box left edge.
  for fixture in use_demo use_showcase use_eight_stage; do
    "$fixture"
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$fixture" <<PY
$CHART_PY
for i in ("flow-chart", "waves-chart"):
    lanes, boxes, edges = chart(i)
    for e in edges:
        need(any(starts_on(e, b) for b in boxes), "%s %s: the arrow %r starts on no right edge" % (sys.argv[2], i, e["d"]))
        need(any(ends_on(e, b) for b in boxes), "%s %s: the arrow %r ends, with its tip %r, on no left edge" % (sys.argv[2], i, e["d"], e["tip"]))
PY
  done
}

# FORM_PY: forms(ID) checks every arrow of svg#ID against the path rd.md requirements 4 and 5 give its kind, which
# arrow_kind works out from the boxes alone, and returns the kinds in order. x1 is the source box's right edge, sx the
# right edge of the source column (its band less 8 in the waves chart, its widest box in How it works), which must be
# x1, since every box fills its column, x2 the target left edge, and mx the middle of sx and x2 to the half. Every
# arrow leaves its box with a 14 px stub, to x1+14: a direct arrow is exactly
# `M x1 y1 H x1+14 C mx y1, mx y2, x2-14 y2 H x2`, a detour
# `M x1 y1 H x1+14 C sx+44 y1, sx+44 ch, sx+74 ch H x2-74 C x2-44 ch, x2-44 y2, x2-14 y2 H x2` and a back edge the same
# with its curves bulging to sx+60 and x2-60 and meeting its channel at sx+14 and x2-14.
heredoc FORM_PY <<'PY'
import math
def fmt(v):
    return str(int(v)) if v == int(v) else str(v)
def half(v):
    return math.floor(2 * v + 0.5) / 2
def col_right(svg, boxes, b):
    bands = [r for g in svg.els("g") if "band" in classes(g) for r in g.elkids() if r.tag == "rect"]
    if bands:
        found = [num(r.attrs["x"]) + num(r.attrs["width"]) - 8 for r in bands if num(r.attrs["x"]) + 8 == b["x"]]
        need(len(found) == 1, "the box at x %r is in %d bands" % (b["x"], len(found)))
        return found[0]
    return max(o["x"] + o["w"] for o in boxes if o["x"] == b["x"])
def forms(i):
    svg = byid(i)
    lanes, boxes, edges = chart(i)
    kinds = []
    for e in edges:
        kind = arrow_kind(e, boxes)
        (x1, y1), (x2, y2) = e["points"][0], e["points"][-1]
        sx = col_right(svg, boxes, [b for b in boxes if starts_on(e, b)][0])
        need(x1 == sx, "%s: the arrow %r leaves a box whose right edge %r is not its column's %r" % (i, e["label"], x1, sx))
        f = {k: fmt(v) for k, v in dict(x1=x1, y1=y1, x2=x2, y2=y2, h14=x1 + 14, s14=sx + 14, mx=half((sx + x2) / 2), s44=sx + 44, s74=sx + 74,
             t74=x2 - 74, t44=x2 - 44, t14=x2 - 14, s60=sx + 60, t60=x2 - 60).items()}
        N = r"(-?\d+(?:\.5)?)"
        want = {
            "direct": re.escape("M {x1} {y1} H {h14} C {mx} {y1}, {mx} {y2}, {t14} {y2} H {x2}".format(**f)),
            "detour": re.escape("M {x1} {y1} H {h14} C {s44} {y1}, {s44} ".format(**f)) + N + re.escape(", {s74} ".format(**f)) + r"\1" +
                re.escape(" H {t74} C {t44} ".format(**f)) + r"\1" + re.escape(", {t44} {y2}, {t14} {y2} H {x2}".format(**f)),
            "back": re.escape("M {x1} {y1} H {h14} C {s60} {y1}, {s60} ".format(**f)) + N + re.escape(", {s14} ".format(**f)) + r"\1" +
                re.escape(" H {t14} C {t60} ".format(**f)) + r"\1" + re.escape(", {t60} {y2}, {t14} {y2} H {x2}".format(**f)),
        }
        got = [k for k, rx in want.items() if re.fullmatch(rx, e["d"])]
        need(got == [kind], "%s: the %s arrow %r (%r) has the form of %r" % (i, kind, e["label"], e["d"], got))
        kinds.append(kind)
    return kinds
PY

@test "an unblocked chart arrow is a stub and one s curve through the gap middle" {
  needs_chrome
  for fixture in use_demo use_visuals use_showcase use_eight_stage use_wave_of_four use_routing; do
    "$fixture"
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$fixture" <<PY
$CHART_PY
$FORM_PY
f = sys.argv[2]
flow, waves = forms("flow-chart"), forms("waves-chart")
# Each fixture holds the kinds it is here for: the visuals back edge; the showcase's waves draw no implied arrow, so
# none skips a wave (a waves detour is pinned by "the build waves chart leaves out an arrow another of the step's
# dependencies implies").
if f == "use_visuals":
    need(flow == ["direct"] * 5 + ["back"], "the visuals flow arrows are %r" % flow)
if f == "use_showcase":
    need(waves == ["direct"] * 5, "the showcase waves arrows are %r" % waves)
if f in ("use_demo", "use_eight_stage"):
    need(set(flow + waves) == {"direct"}, "%s arrows %r %r" % (f, flow, waves))
if f == "use_routing":
    # p2 -> t is blocked by x, the back edges take channels, and k -> m skips two columns with nothing in its way.
    lanes, boxes, edges = chart("flow-chart")
    got = dict((e["label"], k) for e, k in zip(edges, flow))
    need((got["over the box"], got["again"], got["h"], got["skips two columns with no part in its way"]) == ("detour", "back", "back", "direct"), "use_routing arrows %r" % got)
if f == "use_wave_of_four":
    need(flow == ["direct"] * 5 + ["back"] and set(waves) == {"direct"}, "%s arrows %r %r" % (f, flow, waves))
PY
  done
}

# PILL_PY: pills_clear(ID, LABELS) checks the label pills of svg#ID: their whole labels (titles) are LABELS in edge
# order; each lies inside the viewBox, right of the lane names (8 px a code point from their x), and meets no box and
# no other pill; each is centred on its own arrow, at one of its candidates B(t) (t = .5, .4, .6, .3, .7, .2, .8, to the
# half) on a single curve, or on the H run of its channel; clean() passes; and each arrow starts on a box right edge
# and ends, with its tip, on a box left edge.
heredoc PILL_PY <<'PY'
import math
def half(v):
    return math.floor(2 * v + 0.5) / 2
def bez(t, p):
    u = 1 - t
    return tuple(half(u ** 3 * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t ** 3 * p[3][k]) for k in (0, 1))
def meets(a, b):
    return a["x"] < b["x"] + b["w"] and b["x"] < a["x"] + a["w"] and a["y"] < b["y"] + b["h"] and b["y"] < a["y"] + a["h"]
def pills_clear(i, labels):
    svg = byid(i)
    lanes, boxes, edges = chart(i)
    vb = [num(v) for v in svg.attrs["viewbox"].split()]
    names = [t for t in svg.els("text") if "lane-name" in classes(t)]
    left = max([num(t.attrs["x"]) + 8 * len(norm(t.text())) for t in names] or [0])
    pills = [e["pill"] for e in edges if e["pill"]]
    need([p["label"] for p in pills] == labels, "%s: pill labels %r, want %r" % (i, [p["label"] for p in pills], labels))
    for k, p in enumerate(pills):
        need(vb[0] <= p["x"] and p["x"] + p["w"] <= vb[2] and vb[1] <= p["y"] and p["y"] + p["h"] <= vb[3], "%s: the %r pill %r leaves the viewBox %r" % (i, p["label"], p, vb))
        need(p["x"] >= left, "%s: the %r pill at x %r is over the lane names, which end at %r" % (i, p["label"], p["x"], left))
        hit = [b["texts"][0] for b in boxes if meets(p, b)]
        need(not hit, "%s: the %r pill overlaps %r" % (i, p["label"], hit))
        hit = [q["label"] for q in pills[k + 1:] if meets(p, q)]
        need(not hit, "%s: the %r pill overlaps the pills %r" % (i, p["label"], hit))
    for e in edges:
        need(any(starts_on(e, b) for b in boxes) and any(ends_on(e, b) for b in boxes), "%s: the arrow %r does not run from a right edge to a left edge, tip %r" % (i, e["d"], e["tip"]))
        p = e["pill"]
        if p is None:
            continue
        c = (p["x"] + p["w"] / 2, p["y"] + p["h"] / 2)
        curves = [s for s in e["segs"] if len(s) == 4]
        if len(curves) == 1:
            ok = c in [bez(t, curves[0]) for t in (.5, .4, .6, .3, .7, .2, .8)]
        else:
            run = e["segs"][2]
            ok = len(run) == 2 and run[0][1] == run[1][1] == c[1] and min(run[0][0], run[1][0]) <= c[0] <= max(run[0][0], run[1][0])
        need(ok, "%s: the %r pill centred at %r is not on its arrow %r" % (i, p["label"], c, e["d"]))
    clean(i, boxes, edges)
    return boxes
PY

@test "no arrow label pill overlaps a box or another pill" {
  needs_chrome
  for fixture in use_demo use_visuals use_showcase use_eight_stage use_wave_of_four use_colliding; do
    "$fixture"
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$fixture" "$COLLIDING_LABELS" <<PY
$CHART_PY
$PILL_PY
import json
f = sys.argv[2]
labels = {"use_demo": [l for l, _, _ in DEMO_EDGES], "use_visuals": [l for l, _, _ in FLOW_EDGES],
          "use_showcase": [l for l, _, _ in SHOWCASE_EDGES], "use_eight_stage": ["hands off"] * 7,
          "use_wave_of_four": [l for l, _, _ in FLOW_EDGES], "use_colliding": json.loads(sys.argv[3])}[f]
boxes = pills_clear("flow-chart", labels)
pills_clear("waves-chart", [])
if f == "use_colliding":
    # Each widen branch ran: gap 1 (two, a direct arrow) past its base of 74, gap 3 (a d -> c back edge) past its
    # base of 70, and column 0 (a self edge of z) past its 54 px boxes.
    a, b, c, d, z = (box(boxes, n) for n in "abcdz")
    need(b["x"] - (a["x"] + a["w"]) > 74 and d["x"] - (c["x"] + c["w"]) > 70 and a["w"] > 54 and z["w"] > 54,
         "gap 1 %r, gap 3 %r, column 0 %r and %r" % (b["x"] - (a["x"] + a["w"]), d["x"] - (c["x"] + c["w"]), a["w"], z["w"]))
PY
  done
}

@test "no arrow label pill covers another arrow" {
  needs_chrome
  for fixture in use_demo use_visuals use_showcase use_eight_stage use_wave_of_four use_routing use_colliding; do
    "$fixture"
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$fixture" <<PY
$CHART_PY
import math
# A pill may cross another arrow only when none of its own candidates clears every box, every pill placed before it
# and every other arrow, each by 4 px (CH.pillClear), inside the view box and right of the lane names: the candidates
# are its curve's points at t = .5, .4, .6, .3, .7, .2, .8, or its channel run's middle and then 24 px steps either way
# while on the run, each rounded to a half. Another arrow is sampled along its path: every cubic at 400 points (its
# control points are not on it), and every H run as a line, less the part the pill's own arrow runs along too (two
# back edges share a channel, so a pill on one lies on both).
def half(v):
    return math.floor(2 * v + 0.5) / 2
def grown(p, r):
    return {"x": p["x"] - r, "y": p["y"] - r, "w": p["w"] + 2 * r, "h": p["h"] + 2 * r}
def covers(p, seg, own):
    need(seg[0][1] == seg[1][1], "a straight run that is not an H run: %r" % seg)
    y = seg[0][1]
    if not p["y"] < y < p["y"] + p["h"]:
        return False
    parts = [(max(min(seg[0][0], seg[1][0]), p["x"]), min(max(seg[0][0], seg[1][0]), p["x"] + p["w"]))]
    for o in own:
        if len(o) == 2 and o[0][1] == y:
            a, b = min(o[0][0], o[1][0]), max(o[0][0], o[1][0])
            parts = [r for lo, hi in parts for r in ((lo, min(hi, a)), (max(lo, b), hi))]
    return any(hi > lo for lo, hi in parts)
def at(s, t):
    u = 1 - t
    return tuple(u ** 3 * s[0][j] + 3 * u * u * t * s[1][j] + 3 * u * t * t * s[2][j] + t ** 3 * s[3][j] for j in (0, 1))
def hidden(p, segs, own):
    for s in segs:
        if len(s) == 4:
            if any(p["x"] < x < p["x"] + p["w"] and p["y"] < y < p["y"] + p["h"] for x, y in (at(s, k / 400) for k in range(401))):
                return True
        elif covers(p, s, own):
            return True
    return False
def meets(a, b):
    return a["x"] < b["x"] + b["w"] and b["x"] < a["x"] + a["w"] and a["y"] < b["y"] + b["h"] and b["y"] < a["y"] + a["h"]
def candidates(e):
    curves = [s for s in e["segs"] if len(s) == 4]
    if len(curves) == 1:
        return [tuple(half(v) for v in at(curves[0], t)) for t in (.5, .4, .6, .3, .7, .2, .8)]
    run = e["segs"][2]
    lo, hi, y = min(run[0][0], run[1][0]), max(run[0][0], run[1][0]), run[0][1]
    mid = half((lo + hi) / 2)
    out = [(mid, y)]
    k = 24
    while mid - k >= lo or mid + k <= hi:
        out += [(x, y) for x in (mid - k, mid + k) if lo <= x <= hi]
        k += 24
    return out
f = sys.argv[2]
svg = byid("flow-chart")
vb = [num(v) for v in svg.attrs["viewbox"].split()]
left = max([num(t.attrs["x"]) + 8 * len(norm(t.text())) for t in svg.els("text") if "lane-name" in classes(t)] or [0])
lanes, boxes, edges = chart("flow-chart")
pilled = [e for e in edges if e["pill"]]
need(len(pilled) >= 2, "%s: only %d pills" % (f, len(pilled)))
def others(e, p):
    return [o["d"] for o in edges if o is not e and hidden(p, o["segs"], e["segs"])]
def free(e, before, c):
    p = e["pill"]
    r = {"x": c[0] - p["w"] / 2, "y": c[1] - p["h"] / 2, "w": p["w"], "h": p["h"]}
    return (vb[0] <= r["x"] and r["x"] + r["w"] <= vb[2] and vb[1] <= r["y"] and r["y"] + r["h"] <= vb[3] and r["x"] >= left
            and not any(meets(grown(r, 4), b) for b in boxes) and not any(meets(grown(r, 4), q) for q in before)
            and not others(e, grown(r, 4)))
if f == "use_demo":
    # The chart keeps the width it had before pills were kept off other arrows: no gap widens for one.
    need(vb[2] <= 897, "%s: the How it works view box is %r wide, wider than 897" % (f, vb[2]))
for k, e in enumerate(pilled):
    p = e["pill"]
    hit = others(e, p)
    better = [c for c in candidates(e) if free(e, [q["pill"] for q in pilled[:k]], c)]
    need(not hit or not better, "%s: the %r pill %r covers the arrows %r, though its candidates %r clear them" % (f, p["label"], p, hit, better))
    # The two Frontend -> Backend pills: report.py export has a candidate off the GET arrow and takes it; the GET pill,
    # 175 px wide on a curve beside it, has none at this width, so it is drawn across the report.py export arrow.
    if f == "use_demo" and p["label"] == "report.py export":
        need(better and not hit, "%s: the %r pill %r crosses the arrows %r, candidates clear of them %r" % (f, p["label"], p, hit, better))
    if f == "use_demo" and p["label"].startswith("GET "):
        need(not better, "%s: the %r pill has candidates %r clear of every other arrow" % (f, p["label"], better))
PY
  done
}

# LAYOUT_PY: the How it works layout checks. columns(boxes, WANT) fails unless the boxes WANT gives one column share
# their x and x rises with the column; lane_band(NAME) is a lane band as (top, height); centred(boxes, NAME, LANE)
# fails unless the box is centred in its lane within 0.5 px; gap_after(boxes, X) and gap_before(boxes, X) are the gaps
# from the column edge X to the next box on its right or left, or to LIMIT (the viewBox edge, or the end of the lane
# names) where there is none.
heredoc LAYOUT_PY <<'PY'
def columns(boxes, want):
    xs = {}
    for name, c in want.items():
        xs.setdefault(c, set()).add(box(boxes, name)["x"])
    need(all(len(v) == 1 for v in xs.values()), "boxes of one column at different x: %r" % {c: sorted(v) for c, v in xs.items()})
    order = [min(xs[c]) for c in sorted(xs)]
    need(order == sorted(set(order)), "columns %r at x %r" % (sorted(xs), order))
def lane_band(name):
    found = [g for g in byid("flow-chart").els("g") if "lane" in classes(g) and norm(g.text()) == name]
    need(len(found) == 1, "want one %r lane, found %d" % (name, len(found)))
    r = [k for k in found[0].elkids() if k.tag == "rect" and "band" in classes(k)][0].attrs
    return num(r["y"]), num(r["height"])
def centred(boxes, name, lane):
    b = box(boxes, name)
    top, h = lane_band(lane)
    need(abs(b["y"] + b["h"] / 2 - (top + h / 2)) <= 0.5, "%s centred at %r in the %s lane centred at %r" % (name, b["y"] + b["h"] / 2, lane, top + h / 2))
def gap_after(boxes, x, limit):
    return min([b["x"] for b in boxes if b["x"] > x] + [limit]) - x
def gap_before(boxes, x, limit):
    return x - max([b["x"] + b["w"] for b in boxes if b["x"] + b["w"] < x] + [limit])
PY

@test "the how it works chart places a part nothing points at just before the first part it feeds" {
  needs_chrome
  for fixture in use_showcase use_visuals use_routing use_colliding; do
    "$fixture"
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$fixture" <<PY
$CHART_PY
$LAYOUT_PY
f = sys.argv[2]
lanes, boxes, edges = chart("flow-chart")
if f == "use_showcase":
    # report_rows table feeds only reportRows() (column 3), so it sits in column 2, not 0.
    columns(boxes, {"Toolbar": 0, "ExportButton": 1, "GET /export.csv": 2, "report_rows table": 2, "reportRows()": 3, "toCsvStream()": 4, "Browser download": 5})
if f == "use_visuals":
    columns(boxes, {"web form": 0, "export api": 1, "job queue": 2, "mailer": 2, "audit log": 3, "inbox": 3})
if f == "use_routing":
    # s has only the back edge m -> s into it, so it moves to just before m; t keeps the column after x despite t -> t.
    columns(boxes, {"r": 0, "p1": 1, "p2": 1, "p3": 1, "k": 1, "x": 2, "s": 3, "t": 3, "m": 4})
    for n in ("r", "x", "t"):
        centred(boxes, n, "Backend")
if f == "use_colliding":
    # z has only self edges, so it keeps column 0.
    need(box(boxes, "z")["x"] == box(boxes, "a")["x"], "z at x %r, a at %r" % (box(boxes, "z")["x"], box(boxes, "a")["x"]))
PY
  done
}

@test "chart arrows leave and arrive at ports ordered by the other end" {
  needs_chrome
  for fixture in use_demo use_visuals use_showcase use_routing "use_routing swapped"; do
    $fixture
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$fixture" <<PY
$CHART_PY
import math
f = sys.argv[2]
def centre(b):
    return b["y"] + b["h"] / 2
for cid in ("flow-chart", "waves-chart"):
    lanes, boxes, edges = chart(cid)
    for b in boxes:
        name = b["texts"][0]
        for side, end, on in (("out", 0, lambda e, b: starts_on(e, b)), ("in", -1, lambda e, b: e["points"][-1][0] == b["x"] and inside(b, e["points"][-1][1]))):
            mine = sorted([(e["points"][end][1], k, e) for k, e in enumerate(edges) if on(e, b)], key=lambda t: t[0])
            n = len(mine)
            ys = [y for y, _, _ in mine]
            need(ys == [b["y"] + math.floor(b["h"] * (i + 1) / (n + 1) + 0.5) for i in range(n)], "%s: %s %s-ports at %r, box %r" % (cid, name, side, ys, b))
            other = [[o for o in boxes if (starts_on(e, o) if side == "in" else e["points"][-1][0] == o["x"] and inside(o, e["points"][-1][1]))] for _, _, e in mine]
            need(all(len(o) == 1 for o in other), "%s: an arrow of %s with no one box at its other end" % (cid, name))
            keys = [(centre(o[0]), k) for o, (_, k, _) in zip(other, mine)]
            need(keys == sorted(keys), "%s: the %s-ports of %s are not in the order of their other ends, ties in edge order: %r" % (cid, side, name, keys))
lanes, boxes, edges = chart("flow-chart")
def ins(name):
    b = box(boxes, name)
    return [e["label"] for e in sorted([e for e in edges if e["points"][-1][0] == b["x"] and inside(b, e["points"][-1][1])], key=lambda e: e["points"][-1][1])]
if f == "use_showcase":
    need(ins("reportRows()") == ["canView, then open", "SELECT"], "reportRows() takes %r" % ins("reportRows()"))
if f == "use_routing":
    need(ins("t") == ["over the box", "e", "again"], "t takes %r" % ins("t"))
if f == "use_routing swapped":
    need(ins("t") == ["e", "over the box", "again"], "t takes %r" % ins("t"))
PY
  done
}

@test "a chart arrow detours over or under only when a box between blocks it and a back edge takes a channel" {
  needs_chrome
  for fixture in use_routing "use_routing swapped" use_visuals; do
    $fixture
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$fixture" <<PY
$CHART_PY
$LAYOUT_PY
f = sys.argv[2]
lanes, boxes, edges = chart("flow-chart")
def arrow(label):
    found = [e for e in edges if e["label"] == label]
    need(len(found) == 1, "want one %r arrow, found %d" % (label, len(found)))
    return found[0]
def channel(e, lens):
    need([len(s) for s in e["segs"]] == lens, "the %r arrow %r is not %r" % (e["label"], e["d"], lens))
    run = e["segs"][2]
    need(run[0][1] == run[1][1], "the %r arrow runs %r, not along a channel" % (e["label"], run))
    return run[0][1]
names = [t for t in byid("flow-chart").els("text") if "lane-name" in classes(t)]
left = max(num(t.attrs["x"]) + 8 * len(norm(t.text())) for t in names)
def gaps(e):
    src = [b for b in boxes if starts_on(e, b)][0]
    sx, x2 = src["x"] + src["w"], e["points"][-1][0]
    a, b = gap_after(boxes, sx, e["vb"][2]), gap_before(boxes, x2, left)
    need(a >= 74 and b >= 74, "the %r arrow curves in gaps of %r and %r" % (e["label"], a, b))
bottom = lambda b: b["y"] + b["h"]
if f.startswith("use_routing"):
    x = box(boxes, "x")
    e = arrow("over the box")
    y1, y2 = e["points"][0][1], e["points"][-1][1]
    if f == "use_routing":
        # Its middle is above the middle of x, so its channel runs above x.
        need((y1 + y2) / 2 < x["y"] + x["h"] / 2, "p2 -> t runs %r to %r, x %r" % (y1, y2, x))
        need(channel(e, [2, 4, 2, 4, 2]) == x["y"] - 17, "p2 -> t runs at %r, x at %r" % (channel(e, [2, 4, 2, 4, 2]), x))
    else:
        # Its middle ties with the middle of x, so its channel runs below x.
        need((y1 + y2) / 2 == x["y"] + x["h"] / 2, "p2 -> t runs %r to %r, x %r" % (y1, y2, x))
        need(channel(e, [2, 4, 2, 4, 2]) == bottom(x) + 17, "p2 -> t runs at %r, x at %r" % (channel(e, [2, 4, 2, 4, 2]), x))
    gaps(e)
    k = arrow("skips two columns with no part in its way")
    need([len(s) for s in k["segs"]] == [2, 4, 2], "k -> m %r is not one S-curve" % k["d"])
    for label, b in (("again", "t"), ("h", "m")):
        a = arrow(label)
        need(channel(a, [2, 4, 2, 4, 2]) == bottom(box(boxes, b)) + 17, "the %r back edge runs at %r, %s ends at %r" % (label, a["segs"][2], b, bottom(box(boxes, b))))
        gaps(a)
else:
    # The status back edge runs below every box in the columns from export api to job queue.
    a = arrow("status")
    lo, hi = box(boxes, "export api")["x"], box(boxes, "job queue")["x"]
    deep = max(bottom(b) for b in boxes if lo <= b["x"] <= hi)
    need(channel(a, [2, 4, 2, 4, 2]) == deep + 17, "status runs at %r, the boxes it passes end at %r" % (a["segs"][2], deep))
    gaps(a)
for e in edges:
    xs = [p[0] for s in e["segs"] for p in s]
    need(min(xs) >= left, "the %r arrow reaches x %r, over the lane names, which end at %r" % (e["label"], min(xs), left))
clean(f, boxes, edges)
PY
  done
}

@test "two renders give the same charts" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  for size in 800,600 1400,900; do
    DOM_SIZE=$size dump_dom "$PAGE"
    python3 - "$DOM" > "$BATS_TEST_TMPDIR/charts-$size.svg" <<'PY'
import re, sys
dom = open(sys.argv[1], encoding="utf-8").read()
for i in ("flow-chart", "waves-chart"):
    found = re.findall(r'<svg[^>]* id="%s".*?</svg>' % i, dom, re.S)
    assert len(found) == 1, (i, len(found))
    # The waves chart's two-kind boxes hold counted gradient ids, and its arrows a counted marker id, which must come
    # out the same too.
    assert i == "flow-chart" or 'id="waves-chart-grad-1"' in found[0], (i, "no gradient")
    assert i == "flow-chart" or 'id="waves-chart-arrow-1"' in found[0], (i, "no marker")
    # Below 60rem (800) the page marks each svg aria-hidden (rd.md requirement 8): the drawing is what must match.
    head, rest = found[0].split(">", 1)
    print(head.replace(' aria-hidden="true"', "") + ">" + rest)
PY
  done
  cmp "$BATS_TEST_TMPDIR/charts-800,600.svg" "$BATS_TEST_TMPDIR/charts-1400,900.svg"
  # The chart code measures nothing and reads no clock or randomness.
  run python3 - "$TEMPLATES/plan-page.js" <<'PY'
import re, sys
js = open(sys.argv[1], encoding="utf-8").read()
heads = re.findall(r"^// ---- Charts", js, re.M)
if len(heads) != 1:
    sys.exit("want one // ---- Charts section, found %d" % len(heads))
start = re.search(r"^// ---- Charts", js, re.M).end()
end = re.search(r"^// ---- ", js[start:], re.M)
section = js[start:start + end.start()] if end else js[start:]
banned = re.findall(r"getBBox|getComputedTextLength|getBoundingClientRect|getClientRects|(?:offset|client|scroll)(?:Width|Height)|innerWidth|measureText|Math\.random|\bDate\b", section)
if banned:
    sys.exit("the chart code measures or reads the clock: %r" % banned)
PY
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "each chart is a named image with its content also as text" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
def named(i, title, desc, region_name):
    svg = byid(i)
    need(svg.attrs.get("role") == "img", "#%s's role %r" % (i, svg.attrs.get("role")))
    for attr, tag in (("aria-labelledby", "title"), ("aria-describedby", "desc")):
        el = byid(svg.attrs.get(attr, ""))
        need(el.tag == tag and el.parent is svg and norm(el.text()) != "", "#%s's %s isn't a non-empty %s in it" % (i, attr, tag))
    need(norm(byid(svg.attrs["aria-labelledby"]).text()) == title, "#%s's title %r" % (i, norm(byid(svg.attrs["aria-labelledby"]).text())))
    need(norm(byid(svg.attrs["aria-describedby"]).text()) == desc, "#%s's description %r" % (i, norm(byid(svg.attrs["aria-describedby"]).text())))
    region = svg.parent
    need(region.tag == "div" and region.attrs.get("role") == "region" and region.attrs.get("tabindex") == "0"
         and region.attrs.get("aria-label") == region_name, "#%s's region %r" % (i, region.attrs))
    return svg
svg = named("flow-chart", "How it works", "6 parts in 5 lanes, 6 arrows; every part and connection is listed below", "How it works, chart")
# Each part's lane, new or existing, and step, as the chart's boxes show them.
parts = [u for u in byid("design").els("ul") if u.attrs.get("aria-labelledby") == "parts-label"]
need(len(parts) == 1 and norm(byid("parts-label").text()) == "Parts", "no Parts list labelled Parts")
need([norm(li.text()) for li in parts[0].elkids()] == ["web form: frontend, existing, step 1", "export api: backend, new, step 2",
     "job queue: data, new, step 3", "audit log: data, existing", "mailer: client, new", "inbox: Other"],
     "the Parts list %r" % [norm(li.text()) for li in parts[0].elkids()])
flow = [u for u in byid("design").els("ul") if u.attrs.get("aria-labelledby") == "flow-label"]
need(len(flow) == 1 and len(flow[0].elkids()) == 7, "the Flow list doesn't list all 7 edges")
order = [e for e in doc.all() if e is svg or e is parts[0] or e is flow[0]]
need(order == [svg, parts[0], flow[0]], "the Parts and Flow lists aren't after the chart, in that order")
svg = named("waves-chart", "Steps by wave", "2 arrows; every wave is listed below", "Build waves, chart")
waves = [u for u in byid("waves").elkids() if u.tag == "ul"]
need(len(waves) == 1 and [norm(li.text()) for li in waves[0].elkids()] == ["wave 1: steps 1 and 4", "wave 2: step 2", "wave 3: step 3"],
     "the waves list %r" % [[norm(li.text()) for li in u.elkids()] for u in waves])
order = [e for e in doc.all() if e is svg or e is waves[0]]
need(order == [svg, waves[0]], "the waves list isn't after the chart")
PY
}

@test "the waves chart description gives the arrows and points to the list" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
import re
d = norm(byid("waves-chart-desc").text())
need(d == "2 arrows; every wave is listed below", "the waves description %r" % d)
need(re.match(r"\d+ arrows?; ", d) and d.endswith("every wave is listed below") and "steps in" not in d, "the waves description %r" % d)
PY
  # With step 3 depending on none, one arrow is left: step 2's on step 1.
  awk '/^3\. /{ f = 1 } f && /^   - Depends on: step 2$/ { sub(/step 2$/, "none"); f = 0 } { print }' "$VFIX/plan.md" > "$T/plan.md"
  ! cmp -s "$VFIX/plan.md" "$T/plan.md" || false
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
d = norm(byid("waves-chart-desc").text())
need(d == "1 arrow; every wave is listed below", "the waves description %r" % d)
PY
}

# WAVE_ENDS_PY: ends(N) lists the waves chart's arrows, in drawn order, as (source, target) step numbers of steps 1 to N.
# fill_columns() fails unless every waves box is as wide as its column, its band less 8 each side, as the mockup's wave
# boxes are (mockup.html:1091), so each arrow's 14 px stub leaves the column.
heredoc WAVE_ENDS_PY <<'PY'
def fill_columns():
    bands = [r for g in byid("waves-chart").els("g") if "band" in classes(g) for r in g.elkids() if r.tag == "rect"]
    for b in chart("waves-chart")[1]:
        col = [num(r.attrs["width"]) - 16 for r in bands if num(r.attrs["x"]) + 8 == b["x"]]
        need(col == [b["w"]], "the waves box %r is %r wide in a column %r wide" % (b["texts"][0], b["w"], col))
def ends(n):
    lanes, boxes, edges = chart("waves-chart")
    out = []
    for e in edges:
        src = [k for k in range(1, n + 1) if starts_on(e, step_box(boxes, k))]
        dst = [k for k in range(1, n + 1) if ends_on(e, step_box(boxes, k))]
        need(len(src) == 1 and len(dst) == 1, "the waves arrow %r joins steps %r and %r" % (e["d"], src, dst))
        out.append((src[0], dst[0]))
    return out
PY

@test "the build waves chart leaves out an arrow another of the step's dependencies implies" {
  needs_chrome
  # The showcase (mockup.html:1091): step 5 depends on steps 2, 3 and 4, and step 6 on 3 and 4, but 4 already comes
  # after 3 and 3 after 2, so each draws only its arrow from step 4. The text keeps every dependency.
  use_showcase
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
$WAVE_ENDS_PY
need(ends(6) == [(1, 3), (2, 3), (3, 4), (4, 5), (4, 6)], "the showcase waves arrows %r" % ends(6))
h5 = step_box(chart("waves-chart")[1], 5)["h"]
need(h5 == 80, "step 5's box is %r high, not the CH.port * 4 its three dependencies size it to" % h5)
# Step 1's text is shorter than step 2's below it, and its box is as wide.
fill_columns()
d = norm(byid("waves-chart-desc").text())
need(d == "5 arrows; every wave is listed below", "the waves description %r" % d)
waits = [norm(w.text()) for c in steps() for w in c.elkids()[0].els("span") if w.attrs.get("class") == "waits"]
need(waits[4:] == ["wave 4 · after steps 2, 3, 4 · parallel with step 6", "wave 4 · after steps 3, 4 · parallel with step 5"], "waits %r" % waits)
PY
  # A chain 1 → 2 → 3 with step 4 on steps 1 and 3: step 1 is three arrows back from step 4, so its own arrow is left
  # out too, not only one that two drawn arrows join. With step 4 on steps 1 and 3 and step 3 on step 2 alone, no
  # dependency implies 1 → 4, so it stays, and detours past step 3. In the third plan step 1's arrow to step 7 detours
  # below steps 3 and 4, from a box whose text is shorter than step 2's below it: the box fills its column, so its stub
  # and first curve start past the column, clear of step 2's box. Step 2 is named wider than the rest in every plan.
  local plan deps want kinds
  for plan in '{"1": "none", "2": "step 1", "3": "step 2", "4": "steps 1, 3"}|[(1, 2), (2, 3), (3, 4)]|["direct"] * 3' \
              '{"1": "none", "2": "none", "3": "step 2", "4": "steps 1, 3"}|[(2, 3), (1, 4), (3, 4)]|["direct", "detour", "direct"]' \
              '{"1": "none", "2": "none", "3": "step 2", "4": "step 2", "5": "steps 3, 4", "6": "step 3", "7": "steps 1, 4"}|[(2, 3), (2, 4), (3, 5), (4, 5), (3, 6), (1, 7), (4, 7)]|["direct"] * 5 + ["detour", "direct"]'; do
    deps=${plan%%|*} want=${plan#*|} kinds=${want#*|} want=${want%%|*}
    use_visuals
    python3 - "$T/plan.md" "$deps" <<'PY'
import json, re, sys
path, deps = sys.argv[1], {int(k): v for k, v in json.loads(sys.argv[2]).items()}
plan = open(path, encoding="utf-8").read()
steps = "".join("%d. **%s** — `server/p%d.js` · requirements: 1\n   - Why: part %d.\n   - Depends on: %s\n"
                "   - Commit: Build part %d\n" % (n, "Build the wider part 2" if n == 2 else "Build part %d" % n, n, n, deps[n], n)
                for n in sorted(deps))
new, k = re.subn(r"## Steps\n.*?\n## Tests\n", lambda m: "## Steps\n" + steps + "\n## Tests\n", plan, flags=re.S)
assert k == 1
open(path, "w", encoding="utf-8").write(new)
PY
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" "$deps" <<PY
$CHART_PY
$FORM_PY
$WAVE_ENDS_PY
import json
n = len(json.loads(sys.argv[2]))
lanes, boxes, edges = chart("waves-chart")
need(ends(n) == $want, "the waves arrows %r, want %r" % (ends(n), $want))
need(norm(byid("waves-chart-desc").text()) == "%d arrows; every wave is listed below" % len($want), "the waves description %r" % norm(byid("waves-chart-desc").text()))
kinds = [arrow_kind(e, boxes) for e in edges]
need(kinds == $kinds, "the waves arrow kinds %r" % kinds)
need(forms("waves-chart") == kinds, "the waves arrow forms")
fill_columns()
clean("waves", boxes, edges)
PY
  done
}

@test "chart text keeps a space between its labels" {
  needs_chrome
  use_visuals
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
# The svg in document order as its labelled elements (each text, title and desc, as a pill's whole label is a title
# beside its cut text) and the loose strings between them.
def walk(e, out):
    for k in e.kids:
        if isinstance(k, str):
            out.append(k)
        elif k.tag in ("text", "title", "desc"):
            out.append(k)
        else:
            walk(k, out)
    return out
for i in ("flow-chart", "waves-chart"):
    seq = walk(byid(i), [])
    texts = [k for k in seq if not isinstance(k, str)]
    need(len(texts) > 1, "#%s has %d text elements" % (i, len(texts)))
    for t in texts:
        c = t.text()
        need(c != "" and c == c.strip(), "#%s: a text element reads %r" % (i, c))
    at = [n for n, k in enumerate(seq) if not isinstance(k, str)]
    for a, b in zip(at, at[1:]):
        between = "".join(seq[a + 1:b])
        need(between.strip() == "" and between != "", "#%s: %r and %r have %r between them" % (i, seq[a].text(), seq[b].text(), between))
w = norm(byid("waves-chart").text())
need("Wave 1 · 2 in parallel Wave 2 Wave 3" in w, "the waves chart reads %r" % w)
PY
}

@test "every http link carries rel noopener noreferrer" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
docs = [a for a in byid("plan").all("a") if a.attrs.get("href") == "https://example.com/docs"]
need(len(docs) == 1 and norm(docs[0].text()) == "docs", "no approach link to https://example.com/docs")
web = [a for a in doc.all("a") if a.attrs.get("href", "").strip().lower().startswith("http")]
need(len(web) >= 2, "want the approach's and the ticket's links, found %d" % len(web))
bad = [a.attrs.get("href") for a in web if a.attrs.get("rel") != "noopener noreferrer"]
need(not bad, "links without rel noopener noreferrer: %r" % bad)
PY
}

@test "a code block or table in Markdown scrolls in its own named region" {
  needs_chrome
  # A raw table in the approach too, so the helper's table wrap is drawn by a field this page draws.
  python3 - "$T/plan.md" <<'PY'
import sys
p = open(sys.argv[1], encoding="utf-8").read()
old = "The writer follows the [docs](https://example.com/docs)."
assert old in p
p = p.replace(old, old + " <table><tr><td>t</td></tr></table>", 1)
open(sys.argv[1], "w", encoding="utf-8").write(p)
PY
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
def region(name):
    found = [e for e in doc.all() if e.attrs.get("aria-label") == name]
    need(len(found) == 1, "want one region named %r, found %d" % (name, len(found)))
    e = found[0]
    need(e.attrs.get("role") == "region" and e.attrs.get("tabindex") == "0", "%r: role %r tabindex %r" % (name, e.attrs.get("role"), e.attrs.get("tabindex")))
    return e
why = region("Why, step 2, code block 1")
need(why.tag == "pre" and why.text() == "x = 1", "the code block's region isn't the pre itself: %r %r" % (why.tag, why.text()))
need(why.within(byid("step-2")), "the code block's region isn't in step 2's card")
table = region("Approach, table 1")
need(table.tag == "div" and [k.tag for k in table.elkids()] == ["table"], "the table's region doesn't hold the table")
risk = region("Risk 1, table 1")
need(risk.tag == "div" and [k.tag for k in risk.elkids()] == ["table"] and risk.within(byid("risks")), "the first risk's table isn't in its region")
need(not [p for p in MAIN.all("pre") if p.parent.attrs.get("role") != "region" and p.attrs.get("role") != "region"], "a pre outside a region")
need(not [t for t in MAIN.all("table") if t.parent.attrs.get("role") != "region"], "a table outside a region")
for name in ("Sketch, step 1", "Diff, step 2"):
    need(region(name).tag == "pre", "%s is not a pre region" % name)
PY
}

@test "the page draws with files.tsv rd.md or survivors.md missing" {
  needs_chrome
  for gone in files.tsv rd.md plan-review/round-1/survivors.md 'files.tsv rd.md plan-review/round-1/survivors.md'; do
    rm -rf "${T:?}"; cp -R "$FIX" "$T"
    for f in $gone; do rm "${T:?}/${f:?}"; done
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    echo "without $gone"
    dom_py "$DOM" <<'PY'
need([norm(e.text()) for e in byid("top").els("h1")] == ["Export the report as CSV"], "no h1")
need("approach-positive-control" in MAIN.text(), "no approach")
cards = steps()
need(len(cards) == 4, "%d step cards" % len(cards))
need("step-four-control" in norm(cards[3].elkids()[0].text()), "step 4's card title lacks step-four-control")
need("history-positive-control" in MAIN.text(), "no history")
PY
  done
}

@test "the page draws with rd.md ticket.md and files.tsv empty" {
  needs_chrome
  : > "$T/rd.md"; : > "$T/ticket.md"; : > "$T/files.tsv"
  render
  [ "$status" -eq 0 ]
  # A zero-byte file reaches the page as "", not null as a missing one does.
  [ "$(data_json "$PAGE" | jq -c '[.rd, .ticket, .files, .ticketUrl]')" = '["","","",null]' ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
need([norm(e.text()) for e in byid("top").els("h1")] == ["Export the report as CSV"], "no h1")
ids = {e.attrs.get("id") for e in doc.all()}
need("ticket" not in ids, "a ticket card from an empty ticket.md")
need("criteria" not in ids, "a criteria section from an empty rd.md")
panel = [norm(e.text()) for e in byid("file-panel").elkids() if e.tag == "p" and "stats" in e.attrs.get("class", "").split()]
need(panel == ["no change record"], "the panel's stats from an empty files.tsv: %r" % panel)
need(not [a for a in doc.all("a") if a.attrs.get("href") in ("#ticket", "#criteria")], "the nav links an absent section")
cards = steps()
need(len(cards) == 4 and "step-four-control" in norm(cards[3].elkids()[0].text()), "the step cards aren't drawn")
need("history-positive-control" in MAIN.text(), "no history")
PY
}

@test "a 600-line plan and a 900-character ticket summary render" {
  needs_chrome
  python3 - "$T" <<'PY'
import sys
d = sys.argv[1]
path = d + "/plan.md"
plan = open(path, encoding="utf-8").read()
steps = "".join("%d. **Step %d%s** — `docs/s%d.md` · requirements: 4\n   - Why: step %d of many.\n   - Depends on: none\n"
                "   - Commit: Step %d\n   - Kind: docs\n   - Trade-off: none.\n"
                % (n, n, " last-step-control" if n == 95 else "", n, n, n) for n in range(5, 96))
assert plan.count("\n## Docs\n") == 1
open(path, "w", encoding="utf-8").write(plan.replace("\n## Docs\n", "\n" + steps + "\n## Docs\n"))
summary = ("summary-start-control " + "a long ticket summary " * 50)[:879] + "x summary-end-control"
assert len(summary) == 900
path = d + "/ticket.md"
ticket = open(path, encoding="utf-8").read()
old = "> People need the report as a file\n> they can open in a spreadsheet.\n"
assert ticket.count(old) == 1
open(path, "w", encoding="utf-8").write(ticket.replace(old, "> " + summary + "\n"))
open(d + "/summary.txt", "w", encoding="utf-8").write(summary)
PY
  [ "$(wc -l < "$T/plan.md")" -ge 600 ]
  render
  [ "$status" -eq 0 ]
  [ -z "$stderr" ]
  round_trips "$PAGE" "$T"
  dump_dom "$PAGE"
  dom_py "$DOM" "$T/summary.txt" <<'PY'
cards = steps()
need(len(cards) == 95, "%d step cards" % len(cards))
need("95 Step 95 last-step-control" in norm(cards[-1].elkids()[0].text()), "the last card is %r" % norm(cards[-1].elkids()[0].text()))
summary = open(sys.argv[2], encoding="utf-8").read()
got = [norm(p.text()) for p in byid("ticket").all("p") if p.attrs.get("class") == "summary"]
need(got == [summary], "the ticket summary is %r" % [len(g) for g in got])
need("history-positive-control" in MAIN.text(), "no history")
PY
}

# HOSTILE_PY: the checks every hostile page passes, with and without the CSP: no handler ran, no hostile element or
# javascript: or data: link was drawn, and an svg only as a chart's root or inside an icon's [data-icon], with no
# handler or link on it or under it.
heredoc HOSTILE_PY <<'PY'
need("PWNED" not in RAW, "a handler ran: PWNED is in the page")
bad = [t for t, _ in TAGS if t in ("iframe", "form", "img")]
need(not bad, "hostile elements in the page: %r" % bad)
handlers = [(t, k) for t, attrs in TAGS for k, _ in attrs if k.lower().startswith("on")]
need(not handlers, "handler attributes: %r" % handlers)
links = [v for _, attrs in TAGS for k, v in attrs if k == "href" and "".join((v or "").split()).lower().startswith(("javascript:", "data:"))]
need(not links, "javascript: or data: links: %r" % links)
def ancestors(e):
    a = e.parent
    while a is not None:
        yield a
        a = a.parent
for svg in doc.all("svg"):
    up = list(ancestors(svg))
    chart = svg.attrs.get("id") in ("flow-chart", "waves-chart") and not [a for a in up if a.tag == "svg"]
    icon = [a for a in up if "data-icon" in a.attrs]
    need(chart or icon, "an svg outside the charts' roots and [data-icon]: %r" % svg.attrs)
    for e in [svg] + svg.els():
        bad = [k for k in e.attrs if k.lower().startswith("on") or k.lower() in ("href", "xlink:href")]
        need(not bad, "an svg element with %r" % bad)
PY

@test "hostile input never runs in the page with or without the CSP" {
  needs_chrome
  python3 - "$T" <<'PY'
import sys
d = sys.argv[1]
on = "document.body.append('PW'+'NED')"
payload = ('<img src=x onerror="%s"> <svg onload="%s"></svg> [x](javascript:%s) [y](data:text/html;base64,PHA+eDwvcD4=) '
           '<iframe srcdoc="<p>x</p>"></iframe> <form action="javascript:%s"><button>go</button></form>') % (on, on, on, on)
def edit(name, pairs):
    path = "%s/%s" % (d, name)
    text = open(path, encoding="utf-8").read()
    for old, new in pairs:
        assert text.count(old) == 1, (name, old)
        text = text.replace(old, new)
    open(path, "w", encoding="utf-8").write(text)
edit("plan.md", [
    ("[docs](https://example.com/docs).", "[docs](https://example.com/docs). ok-approach " + payload),
    ("answers with a file.", "answers with a file. ok-why " + payload),
    ("simpler to read.", "simpler to read. ok-tradeoff " + payload),
    ("flag? (recommended:", "flag? ok-decide %s (recommended:" % payload),
    ("slow to build", "slow to build ok-risk " + payload + " </noscript> </script>"),
    ("the CSV route and its columns.", "the CSV route and its columns. ok-docs " + payload),
    ("history-positive-control (answers", "history-positive-control ok-history %s (answers" % payload),
    ("1. **Add the CSV route**", "1. **ok-st <b>x</b> Add the CSV route ok-title " + payload + "**"),
    ("   - Commit: Add the CSV route\n", "   - Commit: Add the CSV route ok-commit %s\n" % payload),
])
edit("plan-review/round-1/survivors.md", [("Pattern Category: Writer named but not used\n", "Pattern Category: Writer named but not used ok-finding %s\n" % payload)])
edit("rd.md", [("1. **A CSV route.**", "1. **A CSV route ok-req " + payload + ".**")])
edit("ticket.md", [("> they can open in a spreadsheet.", "> they can open in a spreadsheet. ok-ticket " + payload),
    ("- **Status:** open\n", "- **Status:** open ok-status %s\n" % payload),
    ("- **Priority:** P2\n", "- **Priority:** P2 ok-priority %s\n" % payload),
    ("- **Title:** Export the report as CSV\n", "- **Title:** Export the report as CSV ok-ttitle %s\n" % payload)])
PY
  render
  [ "$status" -eq 0 ]
  # plan.md's </noscript> is written as text, so the page holds only the no-script block's own end tag.
  [ "$(python3 -c 'import sys; print(open(sys.argv[1], "rb").read().lower().count(b"</noscript"))' "$PAGE")" -eq 1 ]
  python3 - "$PAGE" "$T/no-csp.html" <<'PY'
import re, sys
page = open(sys.argv[1], encoding="utf-8").read()
page, n = re.subn(r'<meta http-equiv="Content-Security-Policy" content="[^"]*">\n', "", page)
assert n == 1, n
open(sys.argv[2], "w", encoding="utf-8").write(page)
PY
  for p in "$PAGE" "$T/no-csp.html"; do
    dump_dom "$p"
    echo "page: $p"
    run dom_py "$DOM" <<PY
$HOSTILE_PY
text = MAIN.text()
for word in ("approach-positive-control", "history-positive-control", "ok-approach", "ok-why", "ok-tradeoff", "ok-decide",
             "ok-risk", "ok-docs", "ok-history", "ok-ticket", "ok-status", "ok-priority", "ok-ttitle", "ok-title",
             "ok-commit", "ok-finding", "ok-req"):
    need(word in text, "the page didn't draw %s" % word)
# Step 1's title in its waves box: cut at 22, at the space at index 18, as text, with no b element in the chart.
waves = byid("waves-chart")
title = [norm(t.text()) for g in waves.els("g") if "node" in g.attrs.get("class", "").split()
         for n in g.elkids() if n.tag == "text" for t in n.elkids() if t.tag == "tspan" and t.attrs.get("class") is None]
need(title[:1] == ["ok-st <b>x</b> Add…"], "step 1's waves title reads %r" % title[:1])
need(not waves.els("b"), "a b element in the waves chart")
print("inert: waves-title")
# Step 1's row: its summary line cut at 110, at the last space at index 108 or before (68), as text alone; its title
# whole, as the plain text plan-md gives (the payload's Markdown links read as their text), with no element in it.
row = byid("step-1").elkids()[0]
first = [e for e in row.elkids() if e.attrs.get("class") == "first"]
need(len(first) == 1 and first[0].text() == "the report needs a route that answers with a file. ok-why <img src=x…" and not first[0].elkids(),
     "step 1's span.first %r" % [(e.text(), e.elkids()) for e in first])
print("inert: step-first")
on = "document.body.append('PW'+'NED')"
payload = ('<img src=x onerror="%s"> <svg onload="%s"></svg> x) y '
           '<iframe srcdoc="<p>x</p>"></iframe> <form action="javascript:%s"><button>go</button></form>') % (on, on, on)
title = [e for e in row.all("span") if e.attrs.get("class") == "title"]
need(len(title) == 1 and title[0].text() == "ok-st <b>x</b> Add the CSV route ok-title " + payload and not title[0].elkids(),
     "step 1's span.title %r" % [e.text() for e in title])
print("inert: step-title")
card = byid("ticket").parent
def one(cls, tag="span"):
    got = [norm(e.text()) for e in card.all(tag) if e.attrs.get("class") == cls]
    need(len(got) == 1, "want one %s.%s in the ticket card, found %r" % (tag, cls, got))
    return got[0]
for cls, want in (("tag blue", "open ok-status <img src=x onerror="), ("tag amber", "P2 ok-priority <img src=x onerror="),
                  ("ttitle", "Export the report as CSV ok-ttitle <img src=x onerror=")):
    need(one(cls).startswith(want), "the ticket's span.%s reads %r" % (cls, one(cls)))
    print("inert: ticket-" + cls.split()[-1])
# Step 1's Commit block, step 2's finding and step 1's Meets line: each marker as text, with no element in the text.
pre = [e for e in MAIN.all("pre") if e.attrs.get("aria-label") == "Commit, step 1"]
need(len(pre) == 1 and "ok-commit <img src=x onerror=" in pre[0].text() and not [e for e in pre[0].els() if e.tag != "code" and e.tag != "span"],
     "step 1's Commit block: %r" % [e.text() for e in pre])
print("inert: commit")
review = [g for g in byid("step-2").all("div") if g.attrs.get("role") == "group" and norm(g.elkids()[0].text()) == "Review, round 1"]
need(len(review) == 1, "step 2 has no Review, round 1 block")
finds = [norm(li.elkids()[1].text()) for li in review[0].all("li")]
need(len(finds) == 1 and finds[0].startswith("Writer named but not used ok-finding <img src=x onerror=") and not review[0].all("li").__next__().elkids()[1].elkids(),
     "step 2's finding reads %r" % finds)
print("inert: finding")
meets = [li for ul in byid("step-1").all("ul") if ul.attrs.get("class") == "reqs" for li in ul.elkids()]
rt = [e for li in meets for e in li.all("span") if e.attrs.get("class") == "rt"]
need(len(meets) == 1 and norm(meets[0].text()).startswith("R1 A CSV route ok-req <img src=x onerror=") and len(rt) == 1 and not rt[0].elkids(),
     "step 1's Meets line reads %r" % [norm(li.text()) for li in meets])
print("inert: req-title")
# The matrix: step 1's header title cut at 16, at the space at index 14, and R1's row header, each as text alone.
stt = [e for e in byid("criteria").all("span") if e.attrs.get("class") == "stt"]
need(stt and stt[0].text() == "ok-st <b>x</b>…" and not stt[0].elkids(), "step 1's matrix header title %r" % [e.text() for e in stt[:1]])
print("inert: matrix-step-title")
th = [e for e in byid("req-1").elkids() if e.tag == "th"]
need(len(th) == 1 and norm(th[0].text()).startswith("A CSV route ok-req <img src=x onerror=") and not th[0].elkids(),
     "R1's matrix row header %r" % [norm(e.text()) for e in th])
print("inert: matrix-req-title")
# Plan history: round 1 still open after review, its first finding title as text alone.
open_ = [b for b in byid("history").all("div") if b.attrs.get("class") == "hblock" and norm(b.elkids()[0].text()) == "Still open after review"]
items = [li for b in open_ for u in b.elkids() if u.tag == "ul" for li in u.elkids()]
spans = [e for li in items[:1] for e in li.elkids() if e.tag == "span" and e.attrs.get("class") is None]
need(len(open_) == 1 and len(spans) == 1 and norm(spans[0].text()).startswith("Writer named but not used ok-finding <img src=x onerror=") and not spans[0].elkids(),
     "round 1's open finding reads %r" % [norm(li.text()) for li in items])
print("inert: history-finding")
# The nav, outside main: step 1's item in the steps sub-list reads its number, then its title as text alone, with no
# b or img element anywhere in the nav.
nav = doc.els("nav")[0]
sub = [u for u in nav.all("ul") if u.attrs.get("class") == "sub"]
links = [a for u in sub for li in u.elkids() for a in li.elkids() if a.tag == "a" and a.attrs.get("href") == "#step-1"]
kn = [e for a in links for e in a.elkids() if e.attrs.get("class", "").split()[:1] == ["kn"]]
st = [e for a in links for e in a.elkids() if e.attrs.get("class") == "st"]
need(len(sub) == 1 and len(links) == 1 and [e.text() for e in kn] == ["1"] and len(st) == 1
     and st[0].text().startswith("ok-st <b>x</b> Add the CSV route ok-title <img src=x onerror=") and not st[0].elkids(),
     "step 1's nav item reads %r" % [norm(a.text()) for a in links])
need(not nav.els("b") and not nav.els("img"), "a b or img element in the nav")
print("inert: nav-step-title")
PY
    echo "$output"
    [ "$status" -eq 0 ]
    [ "$(grep '^inert: ' <<< "$output" | tr '\n' ' ')" = "inert: waves-title inert: step-first inert: step-title inert: ticket-blue inert: ticket-amber inert: ticket-ttitle inert: commit inert: finding inert: req-title inert: matrix-step-title inert: matrix-req-title inert: history-finding inert: nav-step-title " ]
    grep '^inert: ' <<< "$output" | sed 's/^/# /' >&3
  done

  # The visuals fixture: hostile text in a step's Kind and a Sketch's language (with no comma, which would split a
  # Kind), in a Flow node's name and an edge's label (with no `: `, which would end a Flow node), in the Contract's
  # endpoint and an item, markup in the js sketch's code, and a step 4 path of markup and quote breaks (with no space
  # or tab, which would leave it out of the step's files). Each `inert:` line is printed only where its marker is drawn as text in
  # its own view, and echoed to fd 3 so bats shows it on a pass.
  use_visuals
  python3 - "$T/plan.md" <<'PY'
import sys
path = sys.argv[1]
on = "document.body.append('PW'+'NED')"
plain = ('<img src=x onerror="%s"> <svg onload="%s"></svg> [x](javascript:%s) <iframe srcdoc="<p>x</p>"></iframe>') % (on, on, on)
assert "," not in plain and ": " not in plain
text = open(path, encoding="utf-8").read()
for old, new in (("   - Kind: backend\n", "   - Kind: ok-kind %s\n" % plain),
                 ("```cobol\n", "```ok-lang %s\n" % plain),
                 ("function exportJobs(rows) {\n", "function exportJobs(rows) {\n       const s = 'ok-js</span><img src=x onerror=\"%s\">'\n" % on),
                 ("- mailer -> inbox: delivers\n", "- mailer -> inbox ok-node %s: delivers ok-label %s\n" % (plain, plain)),
                 ("- **Endpoint:** POST /export\n", "- **Endpoint:** POST /export ok-endpoint %s\n" % plain),
                 ("- **Rate limit:** one export a minute per person\n", "- **Rate limit:** one export a minute per person ok-item %s\n" % plain),
                 ("`.github/workflows/ci.yml` · requirements: 4", "`.github/workflows/ci.yml`, `docs/ok-path<script>\"'<img/src=x/onerror=%s>` · requirements: 4" % on),
                 ("| A click posts to the export api. | There is no button. |", "| A click posts to the export api. ok-asserts %s | There is no button. ok-whyfails %s |" % (plain, plain))):
    assert text.count(old) == 1, old
    text = text.replace(old, new)
open(path, "w", encoding="utf-8").write(text)
PY
  render
  [ "$status" -eq 0 ]
  python3 - "$PAGE" "$T/no-csp.html" <<'PY'
import re, sys
page = open(sys.argv[1], encoding="utf-8").read()
page, n = re.subn(r'<meta http-equiv="Content-Security-Policy" content="[^"]*">\n', "", page)
assert n == 1, n
open(sys.argv[2], "w", encoding="utf-8").write(page)
PY
  for p in "$PAGE" "$T/no-csp.html"; do
    dump_dom "$p"
    echo "page: $p"
    run dom_py "$DOM" <<PY
$HOSTILE_PY
$PANEL_PY
for i in ("flow-chart", "waves-chart", "file-panel"):
    byid(i)
kinds = [norm(e.text()) for e in byid("step-2").elkids()[0].all("span") if {"tag", "kind"} <= set(e.attrs.get("class", "").split())]
need(len(kinds) == 1 and kinds[0].startswith("ok-kind <img src=x onerror=") and "<svg onload=" in kinds[0], "step 2's kind chip: %r" % kinds)
kind = kinds[0]
chip = [t for t, _ in chips(panel()) if t.startswith("ok-kind <img src=x onerror=") and "<svg onload=" in t]
need(len(chip) == 1, "the panel's kind chips: %r" % [t for t, _ in chips(panel())])
print("inert: kind")
labels = [norm(e.text()) for e in byid("step-3").all("span") if e.attrs.get("class") == "lang" and e.parent.elkids()[-1].attrs.get("aria-label") == "Sketch, step 3"]
need(len(labels) == 1 and labels[0].startswith("ok-lang <img src=x onerror=") and "<iframe srcdoc=" in labels[0], "step 3's Sketch label: %r" % labels)
print("inert: sketch-lang")
runs = [norm(d.text()) for d in byid("step-1").all("div") if d.attrs.get("class") == "run"]
need(len(runs) == 1 and "A click posts to the export api. ok-asserts <img src=x onerror=" in runs[0], "step 1's tests: %r" % runs)
print("inert: test-asserts")
need("There is no button. ok-whyfails <img src=x onerror=" in runs[0], "step 1's tests: %r" % runs)
print("inert: test-whyfails")
pre = [e for e in MAIN.all("pre") if e.attrs.get("aria-label") == "Sketch, step 2"]
need(len(pre) == 1, "no Sketch, step 2 region")
code = pre[0].elkids()
need(len(code) == 1 and code[0].tag == "code", "the js sketch's pre doesn't hold one code")
spans = [s for s in code[0].all("span") if any(c.startswith("hljs-") for c in s.attrs.get("class", "").split())]
need(spans and "ok-js</span><img src=x onerror=" in code[0].text(), "the js sketch isn't coloured with its markup as text: %r" % code[0].text())
print("inert: sketch-js")
flow = [norm(t.text()) for t in byid("flow-chart").all("text")]
need([t for t in flow if t.startswith("inbox ok-node <img src=x onerror=") and "<svg onload=" in t], "the flow chart's node names: %r" % flow)
print("inert: flow-node")
# A label is cut to 24 in its pill and whole in the pill's title, both as text.
titles = [norm(t.text()) for t in byid("flow-chart").all("title")]
need([t for t in titles if t.startswith("delivers ok-label <img src=x onerror=") and "<iframe srcdoc=" in t], "the flow chart's label titles: %r" % titles)
need("delivers ok-label <img…" in flow, "the flow chart's labels: %r" % flow)
print("inert: flow-label")
card = [e for e in MAIN.all("div") if e.attrs.get("role") == "group" and e.attrs.get("aria-labelledby") == "contract-label"]
need(len(card) == 1, "no contract card")
eps = [e for e in card[0].els("div") if "ep" in (e.attrs.get("class") or "").split()]
need([e.attrs.get("class") for e in eps] == ["ep k-s3"], "the card's endpoint class: %r" % [e.attrs.get("class") for e in eps])
ep = [norm(e.text()) for e in eps]
need(len(ep) == 1 and ep[0].startswith("POST /export ok-endpoint <img src=x onerror=") and "<svg onload=" in ep[0], "the card's endpoint: %r" % ep)
parts = [norm(e.text()) for e in card[0].all("li")]
print("inert: contract-endpoint")
need([t for t in parts if t.startswith("Rate limit: one export a minute per person ok-item <img src=x onerror=")], "the card's items: %r" % parts)
print("inert: contract-item")
rows = tree_rows(panel())
path = "docs/ok-path<script>\"'<img/src=x/onerror=document.body.append('PW'+'NED')>"
need([r for r in rows if r[0] == "dir" and r[1] == "docs/ok-path<script>\"'<img/src=x/"], "the panel's folders: %r" % [r[1] for r in rows if r[0] == "dir"])
need(path in files_of(rows), "the panel's files: %r" % list(files_of(rows)))
print("inert: path")
PY
    echo "$output"
    [ "$status" -eq 0 ]
    [ "$(grep '^inert: ' <<< "$output" | tr '\n' ' ')" = "inert: kind inert: sketch-lang inert: test-asserts inert: test-whyfails inert: sketch-js inert: flow-node inert: flow-label inert: contract-endpoint inert: contract-item inert: path " ]
    grep '^inert: ' <<< "$output" | sed 's/^/# /' >&3
  done
}

@test "the page draws its sections in the reviewed order" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
heads = [(e.tag, norm(e.text())) for e in doc.all() if e.tag in ("h1", "h2", "h3", "h4", "h5", "h6")]
want = [("h1", "Export the report as CSV"), ("h2", "Ready to approve"), ("h2", "github · octo/app#12 Export the report as CSV"), ("h2", "The plan"),
        ("h3", "Design"), ("h3", "Build waves"),
        ("h3", "Steps"), ("h3", "1 Add the CSV route"), ("h3", "2 Use the writer"), ("h3", "3 Name the columns"),
        ("h3", "4 Document the route step-four-control"), ("h2", "Ticket criteria → requirements → steps"),
        ("h2", "Top risks 3"), ("h2", "The rest of the plan docs · accessibility · security · lessons · checks changes"),
        ("h3", "Docs"), ("h3", "Accessibility"), ("h3", "Security"), ("h3", "Lessons"), ("h3", "Checks changes"),
        ("h2", "Plan history 1 round of review"), ("h3", "Round 1"), ("h3", "Round 2"), ("h2", "File changes")]
need(heads == want, "headings %r" % heads)
# The sections themselves, in main in that order, then the file panel after main.
order = [e.attrs.get("id") for e in MAIN.all() if e.attrs.get("id") in ("ready", "ticket", "plan", "steps", "criteria", "decide", "risks", "files", "rest", "history")]
need(order == ["ready", "ticket", "plan", "steps", "criteria", "risks", "rest", "history"], "sections %r" % order)
files = byid("files-title")
need(not files.within(MAIN) and [e for e in doc.all() if e is MAIN or e is files] == [MAIN, files], "the File changes heading isn't after main")
design = byid("design")
lists = {u.attrs.get("aria-labelledby"): [norm(li.text()) for li in u.elkids()] for u in design.els("ul")}
need(lists.get("flow-label") == ["browser → report route: GET /report.csv", "report route → csv writer: writes the rows"], "flow %r" % lists.get("flow-label"))
card = [e for e in design.els("div") if e.attrs.get("role") == "group" and e.attrs.get("aria-labelledby") == "contract-label"]
need(len(card) == 1, "no contract card")
label = [e for e in design.elkids() if e.attrs.get("id") == "contract-label"]
need(len(label) == 1 and norm(label[0].text()) == "Contract" and design.elkids().index(label[0]) + 1 == design.elkids().index(card[0]), "the contract label")
kids = card[0].elkids()
items = [(li.elkids()[0].attrs.get("class"), norm(li.text())) for li in kids[1].elkids()] if len(kids) == 2 else None
need([norm(k.text()) for k in kids[:1]] == ["GET /report.csv"] and items == [("k side-backend k-s3", "Response: the rows as CSV, with a header row")],
     "contract %r %r" % ([norm(k.text()) for k in kids[:1]], items))
waves = [u for u in byid("waves").elkids() if u.tag == "ul"]
need(len(waves) == 1 and [norm(li.text()) for li in waves[0].elkids()] == ["wave 1: steps 1 and 3", "wave 2: steps 2 and 4"], "waves")
PY
}

@test "the page waves list reads the steps of each wave in words" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
waves = byid("waves")
lists = [u for u in waves.elkids() if u.tag == "ul"]
need(len(lists) == 1, "want one list under #waves")
rows = [norm(li.text()) for li in lists[0].elkids()]
need(rows == ["wave 1: steps 1 and 3", "wave 2: steps 2 and 4"], "waves %r" % rows)
need("\u2016" not in waves.text(), "#waves still holds a \u2016: %r" % norm(waves.text()))
PY
}

@test "a wrapped Approach is drawn whole, its continuation line included" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  # The fixture's Approach goes on to an indented second line; the page draws both lines as one paragraph, in the
  # plain callout.
  dom_py "$DOM" <<'PY'
plan = byid("plan")
md = [k for k in plan.elkids() if k.tag == "div" and {"callout", "plain"} <= set(k.attrs.get("class", "").split())]
need(len(md) == 1, "want one approach div.callout.plain in #plan, found %d" % len(md))
want = ("Four steps: the route first, then the writer, the column names and the docs. approach-positive-control. "
        "The writer follows the docs. The wrapped line ends approach-continuation-control.")
need(norm(md[0].text()) == want, "approach %r" % norm(md[0].text()))
PY
}

@test "the criteria decide risks files rest and history sections show their rows" {
  needs_chrome
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$MATRIX_PY
$PANEL_PY
crit = byid("criteria")
need(crit.tag == "section" and crit.within(MAIN), "#criteria is not a section in main")
need([norm(e.text()) for e in crit.els("h2")] == ["Ticket criteria → requirements → steps"], "criteria heading")
need([norm(e.text()) for e in crit.elkids() if e.tag == "span" and classes(e) == ["count"]] == ["2 of 3 criteria mapped · 4 requirements"], "criteria count")
t, cols, bands = matrix()
box = t.parent
need(box.tag == "div" and box.attrs.get("role") == "region" and box.attrs.get("tabindex") == "0"
     and box.attrs.get("aria-labelledby") == "criteria-caption" and "scroll" in box.attrs.get("class", "").split(), "the table is not in its named region")
caps = t.els("caption")
need(len(caps) == 1 and caps[0].attrs.get("id") == "criteria-caption" and norm(caps[0].text()), "no criteria caption")
need(cols == ["Step 1 Add the CSV… backend", "Step 2 Use the writer backend, tests", "Step 3 Name the columns backend", "Step 4 Document the… docs"], "columns %r" % cols)
got = [(title, [(req, th, cells, chk) for req, th, cells, _, chk in rows]) for title, rows in bands]
want = [("AC1 The report downloads as a CSV file, with commas quoted. → R1, R2",
         [("R1", "A CSV route", ["builds", "", "", ""], "—"), ("R2", "Quoting", ["enables", "builds", "", ""], "—")]),
        ("AC2 The header row names every column. → R3", [("R3", "Header row", ["", "", "builds", "builds"], "—")]),
        ("Left out Ticket criteria the plan does not build, each with its reason", [("AC3", "The file opens in Excel without a prompt.", ["left out · not in this release"], None)]),
        ("Plan The plan\u0027s own requirements · no ticket criterion asked for these", [("R4", "Encoding", ["", "", "", ""], "—")])]
need(got == want, "criteria bands %r" % got)
need(totals(t) == [["requirements this step builds", "1", "1", "1", "1", ""], ["tests this step adds", "0", "0", "0", "0", ""]], "totals %r" % totals(t))
dec = byid("ready")
need(dec.tag == "section" and dec.within(MAIN), "#ready is not a section in main")
need([norm(li.text()) for li in dec.els("li")] == ["Open question: Ship the route behind a flag? (recommended: yes, off by default)",
     "Findings left: 2 important, 0 nits",
     "Checks changes: approving unlocks .github/workflows/ci.yml for the build. Checks files (CI, test and lint config) are locked during the build unless the approved plan names them."],
     "ready %r" % norm(dec.text()))
risks = byid("risks")
need(risks.tag == "details" and "open" in risks.attrs, "#risks is not an open details")
items = [li for d in risks.elkids() if d.tag == "div" for o in d.elkids() if o.tag == "ol" for li in o.elkids()]
need(len(items) == 3, "want three risks, found %d" % len(items))
got = [norm(li.text()) for li in items]
need(got == ["A large report is slow to build ab. (step 1)", "The docs may drift from the tests. (step 2) (step 4)", "A renamed column breaks old imports. (step 3)"], "risks %r" % got)
need([[a.attrs.get("href") for a in li.els("a")] for li in items] == [["#step-1"], ["#step-2", "#step-4"], ["#step-3"]], "risk links")
need("fourth risk" not in risks.text(), "a fourth risk was drawn")
p = panel()
need((count(p), stats(p)) == ("8 files", "3 new 2 edited 2 deleted"), "panel counts %r" % [count(p), stats(p)])
got = [(path, r["kinds"], r["badge"], r["from"], r["est"], r["gone"], [a for a, _, _ in r["steps"]]) for path, r in files_of(tree_rows(p)).items()]
b = ["backend"]
want = [("app/columns.py", b, "renamed", "from app/cols.py", "", False, ["S3"]),
        ("app/legacy.py", b, "del", "", "+0 −12", True, ["S2"]), ("app/report.py", b, "edit", "", "", False, ["S1", "S2"]),
        ("app/routes.py", b, "new", "", "", False, ["S1"]), ("assets/logo.png", b, "del", "", "", True, ["S2"]),
        ("docs/export.md", ["docs"], "new", "", "", False, ["S4"]), ("docs/unlisted.md", b, "", "", "", False, ["S2"]),
        ("tests/test_report.py", ["tests"], "new", "", "", False, ["S2"])]
need(got == want, "panel rows %r" % got)
rest = byid("rest")
sub = {}
cur = None
for e in rest.all():
    if e.tag == "h3": cur = norm(e.text()); sub[cur] = []
    elif e.tag == "li" and cur: sub[cur].append(norm(e.text()))
need(sub == {"Docs": ["docs/export.md: the CSV route and its columns."],
             "Accessibility": ["The download link is a native link with its file name as its text."],
             "Security": ["report rows: written as CSV, never run."],
             "Lessons": ["A writer that joined fields by hand broke on commas (history.md)."],
             "Checks changes": [".github/workflows/ci.yml: runs the new test file."]}, "rest %r" % sub)
hist = byid("history")
need([norm(e.text()) for e in hist.all("h3")] == ["Round 1", "Round 2"], "history rounds %r" % [norm(e.text()) for e in hist.all("h3")])
rounds = [r for o in hist.elkids() if o.tag == "ol" for r in o.elkids()]
got = [[norm(b.elkids()[0].text())] + [norm(li.text()) for u in b.elkids() if u.tag == "ul" for li in u.elkids()]
       for r in rounds for b in r.elkids() if b.attrs.get("class") == "hblock"]
need(got == [["Still open after review", "important L1 Writer named but not used answered in round 2", "important T2 Empty report untested answered in round 2"],
             ["What changed", "Step 2: the writer quotes every field (answers L1) Answers important L1",
              "Tests: the empty report is covered, history-positive-control (answers T2) Answers important T2"], ["Not reviewed yet"]],
     "history blocks %r" % got)
PY
  # Without a ticket: one band of every requirement.
  rm "${T:?}/ticket.md"
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$MATRIX_PY
crit = byid("criteria")
need([norm(e.text()) for e in crit.els("h2")] == ["Requirements → steps"], "no-ticket heading %r" % [norm(e.text()) for e in crit.els("h2")])
t, cols, bands = matrix()
got = [(title, [(req, th, cells) for req, th, cells, _, _ in rows]) for title, rows in bands]
want = [(None, [("R1", "A CSV route", ["builds", "", "", ""]), ("R2", "Quoting", ["enables", "builds", "", ""]),
                ("R3", "Header row", ["", "", "builds", "builds"]), ("R4", "Encoding", ["", "", "", ""])])]
need(got == want, "no-ticket bands %r" % got)
# rd.md still holds its Ticket criteria (AC1 → 1, 2 and AC2 → 3), but with no ticket every Meets line is the plan's own.
froms = [norm(s.text()) for s in MAIN.all("span") if s.attrs.get("class") == "from"]
need(len(froms) == 4 and all(f == "· the plan's own" for f in froms), "no-ticket Meets lines %r" % froms)
PY
  # Nothing to show: no Decide, risks or the rest's sections, no rd.md and no ticket. Those sections aren't drawn, and
  # Ready to approve, always drawn, still is.
  rm "${T:?}/rd.md"
  python3 - "$T/plan.md" <<'PY'
import re, sys
p = open(sys.argv[1], encoding="utf-8").read()
p = p.replace("- **Decide:** Ship the route behind a flag? (recommended: yes, off by default)", "- **Decide:** none")
p, n = re.subn(r"^## Docs\n.*?(?=^## Flow\n)", "", p, flags=re.S | re.M)
assert n == 1
p, n = re.subn(r"^## Risks and open questions\n.*?(?=^## Changes)", "", p, flags=re.S | re.M)
assert n == 1
open(sys.argv[1], "w", encoding="utf-8").write(p)
PY
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
ids = {e.attrs.get("id") for e in doc.all()}
for gone in ("criteria", "decide", "risks", "rest"):
    need(gone not in ids, "#%s is drawn with nothing to show" % gone)
for kept in ("ready", "plan", "file-panel", "history"):
    need(kept in ids, "#%s is missing" % kept)
nav = [a.attrs.get("href") for a in doc.all("a") if a.within(doc.els("nav")[0])]
need(not [h for h in nav if h in ("#criteria", "#decide", "#risks", "#rest")], "the nav links a section that isn't drawn: %r" % nav)
PY
}

# answered_marks: from $DOM, each finding in step 2's Review block and in each Plan history review block, as its text
# and whether it ends with a span.answered.
answered_marks() {
  dom_py "$DOM" <<'PY'
import json
def finds(root):
    return [[norm(li.text()), any(s.attrs.get("class") == "answered" for s in li.elkids())] for u in root.all("ul") for li in u.elkids()]
card = byid("step-2")
review = [g for g in card.all("div") if g.attrs.get("role") == "group" and norm(g.text()).startswith("Review, round")]
need(len(review) == 1, "step 2 has %d Review blocks" % len(review))
hist = [[norm(b.elkids()[0].text()), finds(b)] for b in byid("history").all("div") if b.attrs.get("class") == "hblock"
        and not norm(b.elkids()[0].text()).startswith("What changed")]
print(json.dumps({"card": finds(review[0]), "history": hist}))
PY
}

@test "only the findings a pending revision answers are marked answered" {
  needs_chrome
  # Round 1 also kept X9, which the round 2 Changes never name, and a finding with no ID line, both on step 2.
  cat >> "$T/plan-review/round-1/survivors.md" <<'MD'

[IMPORTANT] .tasks/report-csv/plan.md:27 — Pattern Category: Unanswered by the revision
Confidence: 80
ID: X9
Mechanism: the Changes never name this one.

[IMPORTANT] .tasks/report-csv/plan.md:28 — Pattern Category: No finding ID
Confidence: 80
Mechanism: this finding has no ID line.
MD
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  run answered_marks
  [ "$status" -eq 0 ]
  python3 - "$output" <<'PY'
import json, sys
R = json.loads(sys.argv[1])
want = [["important L1 Writer named but not used answered in round 2", True],
        ["important X9 Unanswered by the revision", False], ["important No finding ID", False]]
assert R["card"] == want, "step 2 findings %r" % R["card"]
assert R["history"] == [["Still open after review", [["important L1 Writer named but not used answered in round 2", True],
    ["important T2 Empty report untested answered in round 2", True]] + want[1:]], ["Not reviewed yet", []]], "history %r" % R["history"]
PY
  # Round 1 reviewed (found), round 2 open with its own R7, and a round 3 revision answering round 1's L1: no
  # round 1 finding is marked, since only the open round's findings can be answered, and R7 isn't among the answers.
  mkdir -p "$T/plan-review/round-2"
  cat > "$T/plan-review/round-2/survivors.md" <<'MD'
Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/report-csv/plan.md:26 — Pattern Category: Round two finding
Confidence: 80
ID: R7
Mechanism: round 2 kept this one.
MD
  printf '\n## Changes in round 3\n- Step 2: the writer is named again (answers L1)\n' >> "$T/plan.md"
  "$BIN/quorum-state" --task "$SLUG" set plan_rounds 2
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  run answered_marks
  [ "$status" -eq 0 ]
  python3 - "$output" <<'PY'
import json, sys
R = json.loads(sys.argv[1])
assert R["card"] == [["important R7 Round two finding", False]], "step 2 findings %r" % R["card"]
got = R["history"]
assert [b[0] for b in got] == ["What the reviewers found", "Still open after review", "Not reviewed yet"], "history blocks %r" % got
assert got[0][1] and not [f for f in got[0][1] if f[1]], "a round 1 finding is marked answered: %r" % got[0][1]
assert got[1][1] == [["important R7 Round two finding", False]], "round 2 findings %r" % got[1][1]
PY
}

@test "a finding stays on its step when a revision adds a step before it" {
  needs_chrome
  # Round 1 read this plan, with L1 on step 2's line 26. The revision puts a step before it, so line 26 is now in
  # another step. First from plan-prev.md, then from the round's own copy.
  cp "$T/plan.md" "$BATS_TEST_TMPDIR/read.md"
  awk '/^2\. \*\*Use the writer/ { print "2. **Add a setting** — `app/settings.py` · requirements: 1"; for (i = 0; i < 12; i++) print "   - Why: line " i } { print }' \
    "$BATS_TEST_TMPDIR/read.md" | sed 's/^2\. \*\*Use the writer/3. **Use the writer/; s/^3\. \*\*Name/4. **Name/; s/^4\. \*\*Doc/5. **Doc/' > "$T/plan.md"
  for from in plan-prev.md plan-review/round-1/plan.md; do
    rm -f "$T/plan-prev.md" "$T/plan-review/round-1/plan.md"
    cp "$BATS_TEST_TMPDIR/read.md" "$T/$from"
    render
    [ "$status" -eq 0 ]
    dump_dom "$PAGE"
    dom_py "$DOM" <<'PY'
need("Writer named but not used" in norm(byid("step-3").text()), "the finding isn't on step 3, Use the writer")
need("Writer named but not used" not in norm(byid("step-2").text()), "the finding is on step 2, Add a setting")
PY
  done
}

@test "folds start as specified and the nav lists every section and step" {
  needs_chrome
  grep -qE '^\.skip:focus-visible \{[^}]*left: ' "$TEMPLATES/plan.html"
  grep -qE '^\.skip \{[^}]*position: absolute; left: -10000px' "$TEMPLATES/plan.html"
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
body = doc.els("body")[0]
first = body.elkids()[0]
need(first.tag == "a" and first.attrs.get("class") == "skip" and first.attrs.get("href") == "#main"
     and norm(first.text()) == "Skip to the plan", "the body's first element is not the skip link: %r" % first.tag)
mains = doc.els("main")
need(len(mains) == 1 and mains[0].attrs.get("id") == "main" and mains[0].attrs.get("tabindex") == "-1", "want one main#main tabindex=-1")
folds = doc.els("details")
need(all(d.elkids() and d.elkids()[0].tag == "summary" for d in folds), "a details without its summary first")
state = {d.attrs.get("id"): "open" in d.attrs for d in folds}
want = {"ticket": False, "design": True, "waves": True, "step-1": False, "step-2": False, "step-3": False, "step-4": False,
        "risks": True, "rest": False, "history": False}
# Each Diff, Sketch and Commit in a step body is a code fold of its own, open in the wide layout (rd.md requirement 8b).
want.update({"step-%s-code" % f: True for f in ("1-sketch", "1-commit", "2-diff", "2-commit", "3-commit", "4-commit")})
need(state == want, "folds %r" % state)
navs = [n for n in doc.els("nav") if n.attrs.get("aria-label") == "Plan sections"]
need(len(navs) == 1, "want one nav named Plan sections")
nav = navs[0]
hrefs = [a.attrs.get("href") for a in nav.els("a")]
need(hrefs == ["#top", "#ready", "#ticket", "#plan", "#design", "#waves", "#steps", "#step-1", "#step-2", "#step-3", "#step-4", "#criteria",
               "#risks", "#rest", "#history"], "nav links %r" % hrefs)
# A link's focus goes to its target's first child: a fold's summary, left in the Tab order (no tabindex on the
# details), or a section's h2 (h3 for the steps) with tabindex -1; the header (#top) is focused itself, with tabindex -1.
for h in hrefs:
    t = byid(h[1:])
    f = t.elkids()[0]
    if t.tag == "details":
        need("tabindex" not in t.attrs and f.tag == "summary" and "tabindex" not in f.attrs, "%s's summary is out of the Tab order" % h)
    elif t.tag == "header":
        need(h == "#top" and t.attrs.get("tabindex") == "-1", "%s is not focusable as a target" % h)
    else:
        need(f.tag == ("h3" if h == "#steps" else "h2") and f.attrs.get("tabindex") == "-1", "%s's heading is not focusable as a target" % h)
texts = [norm(a.text()) for a in nav.els("a")]
need(texts[7] == "1 Add the CSV route backend" and texts[3] == "The plan" and texts[1] == "Ready to approve" and texts[0] == "Overview", "nav link texts %r" % texts)
need(norm(byid("step-1").elkids()[0].els("h3")[0].text()) == "1 Add the CSV route", "step 1's h3 reads %r" % norm(byid("step-1").elkids()[0].els("h3")[0].text()))
buttons = nav.els("button")
need([(b.attrs.get("type"), norm(b.text())) for b in buttons] == [("button", "Expand all"), ("button", "Collapse all")], "buttons")
status = byid("fold-status")
need(status.attrs.get("role") == "status" and status.parent.tag == "body" and not [n for n in doc.els("nav") if status.within(n)], "the status element is not in body outside the navs")
levels = [int(e.tag[1]) for e in doc.all() if e.tag in ("h1", "h2", "h3", "h4", "h5", "h6")]
need(levels[0] == 1 and all(b <= a + 1 for a, b in zip(levels, levels[1:])), "a heading level skips: %r" % levels)
PY
  # Opened at #step-3, its card and every fold around it are open; the other cards stay closed.
  dump_dom "$PAGE" "#step-3"
  dom_py "$DOM" <<'PY'
s3 = byid("step-3")
need("open" in s3.attrs, "#step-3 is closed")
e = s3.parent
while e is not None:
    need(e.tag != "details" or "open" in e.attrs, "a fold around #step-3 is closed")
    e = e.parent
need(not ["open" in d.attrs for d in steps() if d is not s3].count(True), "another step card opened")
PY
}

# ---- The page in a live headless Chrome, driven over the DevTools protocol by node (keys and scrolling, which a
# --dump-dom run can't do)

# needs_node: skip the case without a node that has the global WebSocket and fetch CDP_JS uses (node 22 and later).
needs_node() {
  command -v node >/dev/null || skip "no node"
  node -e 'process.exit(typeof WebSocket === "function" && typeof fetch === "function" ? 0 : 1)' ||
    skip "node $(node --version) has no global WebSocket or fetch; the live cases need node 22 or later"
}

# live MODE [ARG]: run CDP_JS's MODE checks on $PAGE in a headless Chrome with its own profile. ARG is the spy mode's
# width (1280 or 320), the panel mode's run (focus or filter, on the visuals fixture), or the aria-label of a region
# the reflow mode finds scrolling inside itself (optional); tab, scroll, narrow, keys and gap ignore it. The script kills Chrome when it ends, and after 60 s fails with
# `chrome timed out`; fd 3 is closed so a left-over process can't hold bats.
heredoc CDP_JS <<'JS'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
const [chrome, profile, url, mode, arg] = process.argv.slice(1)
const args = ['--headless', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank']
if (process.getuid?.() === 0) args.push('--no-sandbox')
const proc = spawn(chrome, args, { stdio: 'ignore' })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const end = (code, msg) => { if (msg) console.log(msg); proc.kill('SIGKILL'); process.exit(code) }
// What it was waiting for, so a hang on a machine we can't reach says where it was.
let waiting = 'DevToolsActivePort'
setTimeout(() => end(1, `chrome timed out (waiting for ${waiting})`), 60000)
let port = null
// Each loop waits between tries whether the read failed or found nothing yet: Chrome may write the file before its
// port line, and answer /json/list before it has opened its page.
for (let i = 0; i < 200 && port === null; i++) {
  try { port = readFileSync(`${profile}/DevToolsActivePort`, 'utf8').split('\n')[0] || null } catch {}
  if (port === null) await sleep(100)
}
if (port === null) end(1, 'chrome wrote no DevToolsActivePort')
let page
waiting = '/json/list'
for (let i = 0; i < 100 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page') } catch {}
  if (!page) await sleep(100)
}
if (!page) end(1, 'chrome listed no page target in /json/list')
waiting = 'the WebSocket to open'
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise(r => ws.addEventListener('open', r))
let id = 0
const pending = new Map()
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
})
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++id
  waiting = `the answer to ${method}`
  pending.set(i, m => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)))
  ws.send(JSON.stringify({ id: i, method, params }))
})
const js = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) end(1, `page threw: ${JSON.stringify(r.exceptionDetails).slice(0, 300)}`)
  return r.result.value
}
// size(w, h, mobile): a mobile viewport applies the page's viewport meta, as a phone does.
const size = (w, h, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile })
// arrived: wait until the tab is on about:blank (`blank`) or off it, fully loaded. It asks the page, since a load event
// does not say whose it is: on a slow machine about:blank's can come after the next page was asked for. A read made
// while the tab changes page can fail, or never be answered, so it is tried again after 2 s; the 60 s limit above ends
// a wait that never does.
const arrived = async blank => {
  for (;;) {
    try {
      const r = await Promise.race([
        send('Runtime.evaluate', { expression: `(location.href === 'about:blank') === ${blank} && document.readyState === 'complete'`, returnByValue: true }),
        sleep(2000)])
      if (r?.result?.value === true) return
    } catch {}
    await sleep(20)
  }
}
const go = async (hash = '') => {
  await send('Page.navigate', { url: 'about:blank' })
  await arrived(true)
  await send('Page.navigate', { url: url + hash })
  await arrived(false)
  await sleep(300)
}
const key = async (key, code, vk, text) => {
  await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, text })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk })
  await sleep(60)
}
const tab = () => key('Tab', 'Tab', 9)
const enter = () => key('Enter', 'Enter', 13, '\r')
await send('Page.enable')
const fails = []
// The nav links marked current, joined, so two marked links never read as one.
const current = () => js(`[...document.querySelectorAll('nav[aria-label="Plan sections"] a[aria-current="true"]')].map(a => a.getAttribute('href')).join(' ')`)
// until: poll the marked link every 50 ms for up to 3 s; false, with a failure, if it never reads `want`.
const until = async (want, label) => {
  let got = ''
  for (const t0 = Date.now(); Date.now() - t0 < 3000; await sleep(50)) {
    got = await current()
    if (got === want) return true
  }
  fails.push(`${label}: ${got || 'nothing'} is current, not ${want}`)
  return false
}
// settle: wait until two reads of scrollY 100 ms apart agree, for up to 3 s.
const settle = async () => {
  let was = await js('scrollY')
  for (const t0 = Date.now(); Date.now() - t0 < 3000;) {
    await sleep(100)
    const now = await js('scrollY')
    if (now === was) return
    was = now
  }
}

if (mode === 'tab') {
  await size(1280, 800)
  await go()
  const held = await js(`[...document.querySelectorAll('details[tabindex]')].map(d => d.id)`)
  if (held.length > 0) fails.push(`folds with a tabindex, which takes their summary out of the Tab order: ${held}`)
  // Tab through the page once, noting each summary that takes focus. The code folds of a step body draw no summary in
  // the wide layout (rd.md requirement 8b), so theirs are left out.
  await js(`window.qSum = [...document.querySelectorAll('summary:not(.codefold > summary)')]; window.qSeen = new Set(); 0`)
  const total = await js('qSum.length')
  for (let i = 0; i < 300; i++) {
    await tab()
    const wrapped = await js(`(() => { const e = document.activeElement; if (qSeen.has(e)) return true; qSeen.add(e); return false })()`)
    if (wrapped) break
  }
  const missed = await js(`qSum.filter(s => !qSeen.has(s)).map(s => s.parentElement.id)`)
  if (total === 0) fails.push('no summary on the page')
  if (missed.length > 0) fails.push(`summaries Tab never reaches: ${missed}`)
  // The ticket card (WCAG 2.4.3): its link comes before its details, so with the card open Tab goes from the link to
  // the summary, then through each criterion's requirement link in order, then out of the card.
  const tk = await js(`(() => { const a = document.querySelector('a.ticket-open'), d = document.getElementById('ticket')
    if (a === null || d === null) return null
    d.open = true
    window.qStops = [d.querySelector(':scope > summary'), ...d.querySelectorAll('ol.ac a.tag')]
    a.focus()
    return { before: (a.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0, stops: qStops.length } })()`)
  if (tk === null) fails.push('no a.ticket-open and details#ticket')
  else {
    if (!tk.before) fails.push('a.ticket-open does not come before details#ticket')
    if (tk.stops < 2) fails.push(`the open ticket card has ${tk.stops - 1} criterion links`)
    for (let i = 0; i < tk.stops; i++) {
      await tab()
      const ok = await js(`document.activeElement === qStops[${i}]`)
      if (!ok) { fails.push(`Tab ${i + 1} from the ticket link focuses ${await js('document.activeElement.outerHTML.slice(0, 80)')}, not stop ${i + 1}`); break }
    }
    await tab()
    const out = await js(`!document.activeElement.closest('.ticket-card') && document.activeElement !== document.body`)
    if (!out) fails.push(`Tab after the last criterion link stays in the ticket card or reaches nothing: ${await js('document.activeElement.outerHTML.slice(0, 80)')}`)
  }
  // Following each nav link by keyboard focuses something named, in its target, and marks exactly that link: the
  // innermost target for the links inside #plan.
  const hrefs = await js(`[...document.querySelectorAll('nav[aria-label="Plan sections"] a')].map(a => a.getAttribute('href'))`)
  for (const href of hrefs) {
    await js(`document.querySelector('nav[aria-label="Plan sections"] a[href="${href}"]').focus(); 0`)
    await enter()
    const got = await js(`(() => { const e = document.activeElement, t = document.getElementById(${JSON.stringify(href.slice(1))})
      const name = (e.getAttribute('aria-label') || e.textContent || '').trim()
      return { tag: e.localName, name: name.slice(0, 40), inTarget: t !== null && t.contains(e) } })()`)
    if (got.tag === 'body' || got.name === '' || !got.inTarget) fails.push(`${href} focuses ${got.tag} "${got.name}"${got.inTarget ? '' : ', outside its target'}`)
    await until(href, `following ${href} by Enter`)
  }
  // The skip link focuses main itself through the page's own handler, which Chrome's focus on a focusable fragment
  // target would otherwise hide: Enter on it with the browser's navigation prevented, and the page opened at #main read
  // at DOMContentLoaded, once the page code has run and before Chrome focuses the target.
  await js(`addEventListener('click', e => e.preventDefault(), { once: true }); document.querySelector('a.skip').focus(); 0`)
  await enter()
  let at = await js('document.activeElement.localName')
  if (at !== 'main') fails.push(`Enter on the skip link focuses ${at}, not main`)
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `addEventListener('DOMContentLoaded', () => { window.qReady = document.activeElement.localName })` })
  await go('#main')
  at = await js('window.qReady')
  if (at !== 'main') fails.push(`opening the page at #main focuses ${at}, not main`)
} else if (mode === 'spy' && arg === '320') {
  // At 320 the section nav is not shown, and the tab bar alone marks the current place: at load, opened at a
  // fragment, and after a follow.
  await size(320, 640, true)
  for (const hash of ['', '#rest', '#risks', '#step-2']) {
    await go(hash)
    const r = await js(`[[...document.querySelectorAll('[aria-current]')].map(e => (e.closest('nav')?.getAttribute('aria-label') ?? e.localName) + ' ' + e.getAttribute('aria-current')),
      document.querySelector('nav[aria-label="Plan sections"]').getClientRects().length]`)
    if (r[0].join() !== 'Plan pages page' || r[1] !== 0) fails.push(`320 at ${hash || 'load'}: aria-current on ${r[0].join(', ') || 'nothing'}, the section nav ${r[1] ? 'drawn' : 'not drawn'}`)
  }
} else if (mode === 'spy') {
  // At one size (ARG), with the folds as they load. A distinguishing check fails unless the Scrolled rule gives a
  // link other than the followed one; a smoke check is one where both rules agree. The resize holds stay in the wide
  // layout, where the section nav marks a link.
  const sizes = { 1280: [1280, 800] }
  if (sizes[arg] === undefined) end(1, `unknown spy size ${arg}`)
  const [w, h] = sizes[arg]
  const other = [1024, 700]
  const L = s => `${w}: ${s}`
  const link = href => `document.querySelector('nav[aria-label="Plan sections"] a[href="${href}"]')`
  // The Scrolled rule, as this test computes it: the first link at the top, the last at the end, else the last whose
  // target starts at or above a line a tenth of the way down the window.
  const scrolled = () => js(`(() => { const a = [...document.querySelectorAll('nav[aria-label="Plan sections"] a')].map(x => x.getAttribute('href'))
    if (scrollY === 0) return a[0]
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) return a[a.length - 1]
    let at = a[0]
    for (const x of a) if (document.getElementById(x.slice(1)).getBoundingClientRect().top <= innerHeight / 10) at = x
    return at })()`)
  const atEnd = () => js('scrollY + innerHeight >= document.documentElement.scrollHeight - 2')
  const where = () => js('`scrollY ${scrollY}, innerHeight ${innerHeight}, scrollHeight ${document.documentElement.scrollHeight}`')
  // hold: add a one-shot listener for `event` (on window, or on document with capture), then run `action`, wait for
  // the event and one frame after it, and read the marked link once; null, with a failure, if the event never comes.
  const hold = async (event, onWindow, action, label) => {
    await js(`window.qFired = false; ${onWindow ? 'window' : 'document'}.addEventListener('${event}', () => requestAnimationFrame(() => { window.qFired = true }), { once: true, capture: ${!onWindow} }); 0`)
    await action()
    for (const t0 = Date.now(); !(await js('window.qFired')); await sleep(50)) {
      if (Date.now() - t0 > 3000) { fails.push(`${label}: no ${event} event`); return null }
    }
    return current()
  }
  const holds = async (label, got, want) => {
    if (got !== null && got !== want) fails.push(`${label}: ${got || 'nothing'} is current, not ${want}`)
  }
  const distinct = async (label, followed) => {
    const s = await scrolled()
    if (s === followed) fails.push(`${label}: the Scrolled rule also gives ${s}, so this check cannot tell the rules apart (${await where()})`)
  }
  const followEnter = async href => { await js(`${link(href)}.focus(); 0`); await enter() }
  const followClick = async href => {
    const [x, y] = await js(`(() => { const a = ${link(href)}
      if (a.getBoundingClientRect().top < 0 || a.getBoundingClientRect().bottom > innerHeight) a.scrollIntoView({ block: 'center' })
      const r = a.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2] })()`)
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
    await sleep(60)
  }
  // fromRest: a fresh page with #rest followed by Enter and the scroll settled, focus on its summary and, when
  // `end` is set, the page at its end, so the key fires no scroll and only the page itself can redraw the marker.
  const fromRest = async (label, end) => {
    await go()
    await followEnter('#rest')
    await settle()
    if (!(await js(`document.activeElement === document.querySelector('#rest > summary')`))) {
      fails.push(`${label}: focus is on ${await js('document.activeElement.localName')}, not the summary of #rest`)
      return false
    }
    if (end && !(await atEnd())) {
      fails.push(`${label}: following #rest does not leave the page at its end (${await where()})`)
      return false
    }
    return true
  }

  await size(w, h)
  await go()
  const [first, last] = await js(`(() => { const a = [...document.querySelectorAll('nav[aria-label="Plan sections"] a')]; return [a[0].getAttribute('href'), a[a.length - 1].getAttribute('href')] })()`)

  // Distinguishing: opening the page at a fragment, and following its link by Enter and by click, marks that link.
  for (const hash of ['#rest', '#risks']) {
    await go(hash)
    if (await until(hash, L(`opened at ${hash}`))) await distinct(L(`opened at ${hash}`), hash)
    await go()
    await followEnter(hash)
    if (await until(hash, L(`after following ${hash} by Enter`))) await distinct(L(`after following ${hash} by Enter`), hash)
    await go()
    await followClick(hash)
    if (await until(hash, L(`after following ${hash} by click`))) await distinct(L(`after following ${hash} by click`), hash)
  }
  await go()
  await js(`location.hash = '#rest'; 0`)
  if (await until('#rest', L('after a bare hashchange to #rest'))) await distinct(L('after a bare hashchange to #rest'), '#rest')

  // Distinguishing holds: after following #rest, a fold toggled above it, a resize each way and a scroll to the top
  // each leave #rest marked.
  await go()
  await followEnter('#rest')
  if (await until('#rest', L('after following #rest'))) {
    if (await js(`document.getElementById('step-1').open`)) fails.push(L('#step-1 is open before the toggle holds'))
    for (const open of [true, false]) {
      const label = L(`after following #rest and setting #step-1 open to ${open}`)
      await holds(label, await hold('toggle', false, () => js(`document.getElementById('step-1').open = ${open}; 0`), label), '#rest')
      await distinct(label, '#rest')
    }
    for (const [sw, sh] of [other, [w, h]]) {
      const label = L(`after following #rest and a resize to ${sw}x${sh}`)
      await holds(label, await hold('resize', true, () => size(sw, sh), label), '#rest')
      await distinct(label, '#rest')
    }
    await settle()
    if (await js('scrollY > 0')) {
      const label = L('after following #rest and scrollTo(0, 0)')
      await holds(label, await hold('scroll', true, () => js('scrollTo(0, 0); 0'), label), '#rest')
      await distinct(label, '#rest')
    } else fails.push(L(`the page is at the top after following #rest, so scrollTo(0, 0) fires no scroll (${await where()})`))
  }

  // Distinguishing releases, each from a fresh follow of #rest by Enter, with #rest still marked just before.
  let label = L('Page Down after following #rest')
  if (await fromRest(label, true) && await until('#rest', `${label}, before the key`)) {
    await key('PageDown', 'PageDown', 34)
    if (await until('#history', label)) {
      const s = await scrolled()
      if (s !== '#history') fails.push(`${label}: the Scrolled rule gives ${s}, not #history`)
    }
  }
  label = L('Home after following #rest')
  if (await fromRest(label, false) && await until('#rest', `${label}, before the key`)) {
    await key('Home', 'Home', 36)
    if (await until(first, label)) await distinct(label, '#rest')
  }
  label = L('Space on the summary of #rest after following it')
  if (await fromRest(label, false) && await until('#rest', `${label}, before the key`)) {
    const was = await js(`document.getElementById('rest').open`)
    await holds(label, await hold('toggle', false, () => key(' ', 'Space', 32, ' '), label), '#rest')
    if (await js(`document.getElementById('rest').open`) === was) fails.push(`${label}: the fold of #rest did not toggle`)
    await distinct(label, '#rest')
  }
  label = L('Space on the body after following #rest')
  if (await fromRest(label, true)) {
    await js('document.activeElement.blur(); 0')
    const on = await js('document.activeElement.localName')
    if (on !== 'body') fails.push(`${label}: focus is on ${on}, not body`)
    else if (await until('#rest', `${label}, before the key`)) {
      await key(' ', 'Space', 32, ' ')
      if (await until('#history', label)) await distinct(label, '#rest')
    }
  }
  label = L('a touchmove after following #rest')
  if (await fromRest(label, false) && await until('#rest', `${label}, before the touchmove`)) {
    await js(`document.querySelector('main').dispatchEvent(new Event('touchmove', { bubbles: true })); 0`)
    if (await until(await scrolled(), label)) await distinct(label, '#rest')
  }
  label = L('a hashchange to #nowhere after following #rest')
  if (await fromRest(label, false) && await until('#rest', `${label}, before the hashchange`)) {
    await js(`location.hash = '#nowhere'; 0`)
    if (await until(await scrolled(), label)) await distinct(label, '#rest')
  }
  // A wheel up half a window over main, after following #rest, releases it.
  label = L('a wheel up half a window after following #rest')
  await go()
  await followEnter('#rest')
  await settle()
  if (await until('#rest', `${label}, before the wheel`)) {
    if (await js('scrollY < innerHeight / 2')) fails.push(`${label}: the page cannot scroll up half a window (${await where()})`)
    else {
      const [x, y, inMain] = await js(`(() => { const x = document.querySelector('main').getBoundingClientRect().left + 10, y = innerHeight / 2
        return [x, y, document.querySelector('main').contains(document.elementFromPoint(x, y))] })()`)
      if (!inMain) fails.push(`${label}: the point ${x},${y} is not inside main`)
      else {
        const before = await js('scrollY')
        await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: -Math.round(h / 2) })
        // On a slow runner the scroll from the wheel can start after the first sample settle takes, which then reads
        // the page still at its end; wait for the scroll to start before settling.
        for (const t0 = Date.now(); await js('scrollY') === before && Date.now() - t0 < 3000;) await sleep(50)
        if (await js('scrollY') === before) fails.push(`${label}: the wheel did not scroll the page (${await where()})`)
        await settle()
        const s = await scrolled()
        if (s === '#rest') fails.push(`${label}: the Scrolled rule also gives #rest, so this check cannot tell the rules apart (${await where()})`)
        else await until(s, label)
      }
    }
  }

  // Smoke checks, where both rules agree.
  await go()
  await until(first, L('smoke: on load'))
  await js(`document.getElementById('expand-all').click(); 0`)
  if (await js('document.documentElement.scrollHeight <= innerHeight')) fails.push(L('smoke: the page does not scroll with every fold open'))
  await js('scrollTo(0, document.documentElement.scrollHeight); 0')
  await until(last, L('smoke: at the bottom with every fold open'))
  await go('#step-2')
  await until('#step-2', L('smoke: opened at #step-2'))
  if (!(await js(`[...document.querySelectorAll('details')].filter(d => d.contains(document.getElementById('step-2'))).every(d => d.open)`))) {
    fails.push(L('smoke: opened at #step-2, a fold around it is closed'))
  }
  await followEnter('#history')
  await until('#history', L('smoke: after following #history'))
  // Following the skip link scrolls main, which opens with Ready to approve, into view: no target holds main, so the
  // Scrolled rule gives #ready, the first link inside main.
  await js(`document.querySelector('a.skip').focus(); 0`)
  await enter()
  await settle()
  if (await until('#ready', L('smoke: after following the skip link to #main'))) {
    const s = await scrolled()
    if (s !== '#ready') fails.push(L(`smoke: after following the skip link to #main, the Scrolled rule gives ${s}, not #ready (${await where()})`))
  }
} else if (mode === 'scroll') {
  // Every named region in main whose content is wider than it is the element that scrolls: nothing inside it scrolls
  // instead, and with focus on it ArrowRight moves its own scrollLeft.
  await size(1280, 800)
  await go()
  await js(`document.getElementById('expand-all').click(); 0`)
  const wide = await js(`(() => {
    const scrolls = e => /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth
    return [...document.querySelectorAll('main [role="region"]')].map((r, i) => {
      r.dataset.q = i
      const inner = [...r.querySelectorAll('*')].filter(scrolls).map(e => e.tagName.toLowerCase())
      return { i, name: r.getAttribute('aria-label') || r.getAttribute('aria-labelledby'), self: scrolls(r), inner, over: inner.length > 0 || r.scrollWidth > r.clientWidth }
    }).filter(r => r.over)
  })()`)
  if (!wide.some(r => r.name === 'Why, step 2, code block 1')) fails.push(`no wide region named Why, step 2, code block 1: ${JSON.stringify(wide)}`)
  for (const r of wide) {
    if (!r.self || r.inner.length > 0) {
      fails.push(`${r.name}: the region scrolls ${r.self}, and inside it ${r.inner.join(', ') || 'nothing'} scrolls`)
      continue
    }
    await js(`(() => { const e = document.querySelector('[data-q="${r.i}"]'); e.scrollLeft = 0; e.scrollIntoView({ block: 'center' }); e.focus(); return 0 })()`)
    for (let k = 0; k < 5; k++) await key('ArrowRight', 'ArrowRight', 39)
    await sleep(200)
    const left = await js(`document.querySelector('[data-q="${r.i}"]').scrollLeft`)
    if (!(left > 0)) fails.push(`${r.name}: ArrowRight with focus on it left its scrollLeft at ${left}`)
  }
} else if (mode === 'reflow') {
  // At 320 CSS px on a mobile viewport with every fold open, on each of the five pages, no element makes the page
  // wider than the viewport (WCAG 1.4.10).
  await size(320, 640, true)
  await go()
  await js(`document.getElementById('expand-all').click(); 0`)
  let region = null
  for (const page of ['approve', 'plan', 'steps', 'review', 'files']) {
    await js(`document.querySelector('nav[aria-label="Plan pages"] a[href="#page-${page}"]').click(); 0`)
    const wide = await js(`[document.documentElement.scrollWidth, innerWidth]`)
    if (wide[0] > wide[1]) fails.push(`${page}: the page is ${wide[0]} px wide at a ${wide[1]} px viewport`)
    // Content wider than its box, outside the screen-reader-only text, is only in or inside a named region.
    const spill = await js(`[...document.body.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth && e.closest('.sr-only') === null
        && e.closest('[role="region"][aria-label], [role="region"][aria-labelledby]') === null)
      .map(e => e.localName + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ').join('.') : '') + ' ' + e.scrollWidth + '>' + e.clientWidth)`)
    if (spill.length > 0) fails.push(`${page}: content overflows outside a named region: ${spill.slice(0, 10).join(', ')}`)
    // ARG, when set, names a region whose content is wider than it, so it scrolls inside itself, on the page it is on.
    if (arg) {
      const r = await js(`(() => { const e = document.querySelector('[role="region"][aria-label=' + ${JSON.stringify(JSON.stringify(arg))} + ']')
        return e === null || e.getClientRects().length === 0 ? null : [e.scrollWidth, e.clientWidth] })()`)
      if (r !== null) region = r
    }
  }
  if (arg && region === null) fails.push(`no region named ${arg} is drawn on any page`)
  else if (arg && region[0] <= region[1]) fails.push(`${arg} does not scroll: its content is ${region[0]} px in a ${region[1]} px box`)
} else if (mode === 'narrow') {
  // At 800 px the file panel comes below the plan; at 1280 px it is a column to the right of the plan.
  for (const [w, h] of [[800, 600], [1280, 800]]) {
    await size(w, h)
    await go()
    // At 800 the panel is on the Files page.
    if (w === 800) await js(`document.querySelector('nav[aria-label="Plan pages"] a[href="#page-files"]').click(); 0`)
    const r = await js(`(() => { const m = document.querySelector('main').getBoundingClientRect(), p = document.getElementById('file-panel')
      if (p === null) return null
      const b = p.getBoundingClientRect()
      return { mainBottom: m.bottom, mainRight: m.right, top: b.top, left: b.left } })()`)
    if (r === null) fails.push(`${w}: no #file-panel`)
    else if (w === 800 && r.top < r.mainBottom) fails.push(`800: the panel's top ${r.top} is above main's bottom ${r.mainBottom}`)
    else if (w === 1280 && r.left < r.mainRight) fails.push(`1280: the panel's left ${r.left} is left of main's right ${r.mainRight}`)
  }
} else if (mode === 'panel' || mode === 'keys') {
  // A headless page without focus emulation never has focus, so focus() fires no focusin or focusout.
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  // keys takes an optional window height: a short one makes the sticky nav and file panel scroll, so Tab scrolls
  // each control into a scrolling box, where an edge would clip its focus ring.
  await size(1280, mode === 'keys' && arg ? Number(arg) : 800)
  await go()
  // qPath(li): a panel row's path, its folders' merged names then its own name; qShown(): the shown files' paths,
  // sorted, and each shown folder's path with its count. Shown means drawn (the row has a box), not only free of a
  // hidden attribute: a stylesheet display rule can draw a row the filter marked hidden.
  await js(`(() => {
    const up = e => { const out = []; for (let f = e.parentElement.closest('li.folder'); f !== null; f = f.parentElement.closest('li.folder')) out.unshift(f.querySelector(':scope > button .dir').textContent); return out.join('') }
    window.qPath = li => up(li) + (li.classList.contains('folder') ? li.querySelector(':scope > button .dir').textContent : li.querySelector('.name').textContent)
    const shown = e => e.getClientRects().length > 0
    window.qShown = () => { const p = document.getElementById('file-panel')
      return { files: [...p.querySelectorAll('li.file')].filter(shown).map(qPath).sort().join(' '),
        dirs: [...p.querySelectorAll('li.folder')].filter(shown).map(f => qPath(f) + ' ' + f.querySelector(':scope > button .dcount').textContent).join(', ') } }
    window.qChip = kind => [...document.querySelectorAll('#file-panel .chips button')].find(b => (kind === 'All' ? b.textContent : b.querySelector('.kind')?.textContent ?? '').trim() === kind)
    return 0 })()`)
  const lit = () => js(`[...document.querySelectorAll('#file-panel li.file.lit')].map(qPath).sort().join(' ')`)
  const step3 = 'app/old.py assets/logo.png server/queries/jobs.js'
  const step4 = '.github/workflows/ci.yml docs/export.md'
  if (mode === 'panel' && arg === 'focus') {
    await js(`document.querySelector('#step-3 > summary').focus(); 0`)
    let got = await lit()
    if (got !== step3) fails.push(`focusing #step-3's summary marks ${got || 'nothing'}, not ${step3}`)
    // Inside the card: with it open and its three rows' class watched from before the move, focus its Sketch region.
    // A handler that clears on every focusout and relights on the focusin after it leaves the rows lit, but the
    // observer still sees lit removed.
    await js(`(() => { document.getElementById('step-3').open = true
      window.qDrops = []
      window.qObs = new MutationObserver(rs => { for (const r of rs) if ((r.oldValue ?? '').split(' ').includes('lit')) qDrops.push(qPath(r.target)) })
      for (const li of document.querySelectorAll('#file-panel li.file.lit')) qObs.observe(li, { attributes: true, attributeFilter: ['class'], attributeOldValue: true })
      return 0 })()`)
    await js(`document.querySelector('#step-3 pre[aria-label="Sketch, step 3"]').focus(); 0`)
    await sleep(50)
    if (!(await js(`document.activeElement === document.querySelector('#step-3 pre[aria-label="Sketch, step 3"]')`))) {
      fails.push(`focusing step 3's Sketch region leaves focus on ${await js('document.activeElement.localName')}`)
    }
    const drops = await js('qDrops.splice(0)')
    if (drops.length > 0) fails.push(`moving focus inside #step-3 removed lit from ${drops.join(', ')}`)
    got = await lit()
    if (got !== step3) fails.push(`with focus on step 3's Sketch region, ${got || 'nothing'} is marked, not ${step3}`)
    // Outside every card, nothing is marked; then step 4's summary marks only its two rows.
    await js(`document.getElementById('expand-all').focus(); qObs.disconnect(); 0`)
    got = await lit()
    if (got !== '') fails.push(`with focus outside every card, ${got} is still marked`)
    await js(`document.querySelector('#step-4 > summary').focus(); 0`)
    got = await lit()
    if (got !== step4) fails.push(`focusing #step-4's summary marks ${got || 'nothing'}, not ${step4}`)
    await js(`document.getElementById('expand-all').focus(); 0`)
    // The pointer onto step 2's card marks its row, and off every card clears it.
    const [x, y] = await js(`(() => { const s = document.querySelector('#step-2 > summary'); s.scrollIntoView({ block: 'center' })
      const r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })()`)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    await sleep(60)
    got = await lit()
    if (got !== 'server/export.js') fails.push(`the pointer over step 2's card marks ${got || 'nothing'}, not server/export.js`)
    if (!(await js(`document.elementFromPoint(4, 400).closest('details.step') === null`))) fails.push('the point 4,400 is inside a step card')
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 4, y: 400 })
    await sleep(60)
    got = await lit()
    if (got !== '') fails.push(`with the pointer off every card, ${got} is still marked`)
    // A row's lit bar fades in, and not at all for a reader who asked for reduced motion. Both preferences are set
    // here, not read from the host: a macOS CI runner has Reduce Motion on, which Chrome reports as reduce.
    const fade = () => js(`getComputedStyle(document.querySelector('#file-panel li.file')).transitionDuration`)
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    if (await fade() !== '0.15s') fails.push(`a file row's transition is ${await fade()}, not 0.15s`)
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    if (await fade() !== '0s') fails.push(`under prefers-reduced-motion: reduce, a file row's transition is ${await fade()}, not 0s`)
  } else if (mode === 'panel' && arg === 'filter') {
    const all = { files: '.github/workflows/ci.yml app/old.py assets/logo.png docs/export.md server/export.js server/queries/jobs.js shared/export.ts web/ExportButton.tsx',
      dirs: '.github/workflows/ 1 file, app/ 1 file, assets/ 1 file, docs/ 1 file, server/ 2 files, server/queries/ 1 file, shared/ 1 file, web/ 1 file' }
    const line = await js(`document.querySelector('#file-panel p.stats').textContent`)
    const status = () => js(`(() => { const s = document.querySelectorAll('#file-panel p.sr-only[role="status"]'); return s.length === 1 ? s[0].textContent : 'want one status line, found ' + s.length })()`)
    const check = async (label, press, want, said) => {
      for (const k of press) await js(`qChip(${JSON.stringify(k)}).click(); 0`)
      const got = await js('qShown()')
      if (got.files !== want.files) fails.push(`${label}: files ${got.files}, not ${want.files}`)
      if (got.dirs !== want.dirs) fails.push(`${label}: folders ${got.dirs}, not ${want.dirs}`)
      const now = await js(`document.querySelector('#file-panel p.stats').textContent`)
      if (now !== line) fails.push(`${label}: the stats line reads ${now}, not ${line}`)
      const allOn = await js(`qChip('All').getAttribute('aria-pressed')`)
      if (allOn !== String(said.startsWith('Showing all'))) fails.push(`${label}: All is aria-pressed ${allOn}`)
      const s = await status()
      if (s !== said) fails.push(`${label}: the status line reads ${s}, not ${said}`)
    }
    await check('pressing data', ['data'], { files: 'server/queries/jobs.js', dirs: 'server/ 1 file, server/queries/ 1 file' }, 'Showing 1 of 8 files: data')
    if (await js(`qChip('data').getAttribute('aria-pressed')`) !== 'true') fails.push('pressing data leaves it unpressed')
    await check('adding backend', ['backend'], { files: 'server/export.js server/queries/jobs.js shared/export.ts', dirs: 'server/ 2 files, server/queries/ 1 file, shared/ 1 file' }, 'Showing 3 of 8 files: backend, data')
    await check('releasing both and pressing other', ['data', 'backend', 'other'], { files: 'app/old.py assets/logo.png', dirs: 'app/ 1 file, assets/ 1 file' }, 'Showing 2 of 8 files: other')
    const pressed = await js(`[...document.querySelectorAll('#file-panel .chips button[aria-pressed="true"]')].map(b => b.textContent.trim()).join(' ')`)
    if (pressed !== 'other') fails.push(`after releasing both and pressing other, the pressed chips are ${pressed}`)
    await check('releasing other', ['other'], all, 'Showing all 8 files')
    // All clears every pressed kind, and pressing it again changes nothing.
    await check('pressing ci and docs', ['ci', 'docs'], { files: '.github/workflows/ci.yml docs/export.md', dirs: '.github/workflows/ 1 file, docs/ 1 file' }, 'Showing 2 of 8 files: ci, docs')
    await check('pressing All', ['All'], all, 'Showing all 8 files')
    const left = await js(`[...document.querySelectorAll('#file-panel .chips button[aria-pressed="true"]')].map(b => b.textContent.trim()).join(' ')`)
    if (left !== 'All') fails.push(`after pressing All, the pressed chips are ${left}`)
    await check('pressing All again', ['All'], all, 'Showing all 8 files')
  } else if (mode === 'keys') {
    // Tab through the page once; each panel control must be reached, with a visible focus outline when it is. Each
    // focused element's ring (its box grown by outline-offset and outline-width) must lie inside every ancestor whose
    // overflow is hidden, clip, auto or scroll, which would cut it off (WCAG 2.4.7): qClipOf names the first that does,
    // or null.
    await js(`window.qCtl = [...document.querySelectorAll('#file-panel button, #file-panel a')]; window.qSeen = new Map(); window.qClip = []
      window.qClipOf = e => { const cs = getComputedStyle(e)
        if (cs.outlineStyle === 'none') return null
        const o = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth), r = e.getBoundingClientRect()
        for (let a = e.parentElement; a !== null && a !== document.documentElement; a = a.parentElement) {
          const s = getComputedStyle(a)
          if (!/hidden|clip|auto|scroll/.test(s.overflowX + ' ' + s.overflowY)) continue
          const b = a.getBoundingClientRect(), l = b.left + a.clientLeft, t = b.top + a.clientTop
          if (r.left - o < l - 0.5 || r.top - o < t - 0.5 || r.right + o > l + a.clientWidth + 0.5 || r.bottom + o > t + a.clientHeight + 0.5) return a.id ? '#' + a.id : a.localName + '.' + a.className
        }
        return null }
      0`)
    for (let i = 0; i < 400; i++) {
      await tab()
      const wrapped = await js(`(() => { const e = document.activeElement; if (qSeen.has(e)) return true; qSeen.set(e, getComputedStyle(e).outlineStyle)
        const c = qClipOf(e); if (c !== null) qClip.push((e.id || e.localName) + ' "' + e.textContent.trim().slice(0, 30) + '" in ' + c); return false })()`)
      if (wrapped) break
    }
    const summaries = await js(`[...document.querySelectorAll('details.step > summary')].filter(s => qSeen.has(s)).length`)
    if (summaries === 0) fails.push('Tab reaches no step card summary')
    for (const c of await js('qClip')) fails.push(`the focus ring of ${c} is clipped`)
    // Enter on the R<n> link of a criterion focuses its matrix row, whose ring the rounded table must not clip. A row
    // wider than the matrix region, which then scrolls sideways (Verified by keeps its 14rem), can't show its whole
    // ring there, so only that region may cut it.
    await js(`document.querySelector('.matrix .gmeta a').focus(); 0`)
    await enter()
    await sleep(100)
    const row = await js(`(() => { const e = document.activeElement, reg = e.closest('.scroll')
      return { tag: e.localName, id: e.id, outline: getComputedStyle(e).outlineStyle, clip: qClipOf(e), wide: reg !== null && e.getBoundingClientRect().width > reg.clientWidth } })()`)
    if (row.tag !== 'tr' || row.outline === 'none') fails.push(`Enter on the R link of a group row focuses ${row.tag}#${row.id} with outline ${row.outline}`)
    else if (row.clip !== null && !(row.wide && row.clip === 'div.scroll')) fails.push(`the focus ring of ${row.id} is clipped by ${row.clip}`)
    const reach = await js(`qCtl.map(c => ({ name: c.textContent.trim(), seen: qSeen.has(c), outline: qSeen.get(c) ?? '', w: c.getBoundingClientRect().width, h: c.getBoundingClientRect().height }))`)
    // use_visuals_new_kinds' plan: its ten files in ten folders, of today's six kinds and tests and widgets.
    if (reach.length !== 29) fails.push(`want All and 8 kind chips, 10 folders and 10 step chips in the panel, found ${reach.length} controls`)
    for (const k of ['tests', 'widgets']) if (!reach.some(c => c.name === k)) fails.push(`the panel has no ${k} chip`)
    for (const c of reach) {
      if (!c.seen) fails.push(`Tab never reaches ${c.name}`)
      else if (c.outline === 'none' || c.outline === '') fails.push(`${c.name} has no focus outline`)
      if (c.w < 24 || c.h < 24) fails.push(`${c.name} measures ${c.w}x${c.h}, under 24x24`)
    }
    // Enter and Space toggle a chip; Enter toggles a folder and its list.
    const pressedOf = k => js(`qChip(${JSON.stringify(k)}).getAttribute('aria-pressed')`)
    await js(`qChip('data').focus(); 0`)
    await enter()
    if (await pressedOf('data') !== 'true') fails.push('Enter on the data chip leaves it unpressed')
    await key(' ', 'Space', 32, ' ')
    if (await pressedOf('data') !== 'false') fails.push('Space on the pressed data chip leaves it pressed')
    await key(' ', 'Space', 32, ' ')
    if (await pressedOf('data') !== 'true') fails.push('Space on the data chip leaves it unpressed')
    // Enter on All releases the pressed data chip and presses All.
    await js(`qChip('All').focus(); 0`)
    await enter()
    if (await pressedOf('data') !== 'false' || await pressedOf('All') !== 'true') fails.push(`Enter on All leaves data ${await pressedOf('data')} and All ${await pressedOf('All')}`)
    // The new kinds' chips, tests (slot 4) and widgets (a kind the page doesn't know), toggle the same way.
    for (const k of ['tests', 'widgets']) {
      if (!(await js(`qChip(${JSON.stringify(k)}) !== undefined`))) continue
      await js(`qChip(${JSON.stringify(k)}).focus(); 0`)
      await enter()
      if (await pressedOf(k) !== 'true') fails.push(`Enter on the ${k} chip leaves it unpressed`)
      await key(' ', 'Space', 32, ' ')
      if (await pressedOf(k) !== 'false') fails.push(`Space on the pressed ${k} chip leaves it pressed`)
    }
    const folder = `document.querySelector('#file-panel li.folder > button')`
    const folderState = () => js(`(() => { const b = ${folder}; return b.getAttribute('aria-expanded') + ' ' + document.getElementById(b.getAttribute('aria-controls')).hidden })()`)
    await js(`${folder}.focus(); 0`)
    await enter()
    if (await folderState() !== 'false true') fails.push(`Enter on a folder gives aria-expanded and hidden ${await folderState()}, not false true`)
    await enter()
    if (await folderState() !== 'true false') fails.push(`Enter again on a folder gives aria-expanded and hidden ${await folderState()}, not true false`)
    // Enter on a step chip opens the card and focuses its summary.
    await js(`document.querySelector('#file-panel .schips a[href="#step-3"]').focus(); 0`)
    await enter()
    await sleep(100)
    if (!(await js(`document.activeElement === document.querySelector('#step-3 > summary')`))) {
      fails.push(`Enter on the step 3 chip focuses ${await js('document.activeElement.localName')}, not #step-3's summary`)
    }
    // No chip holds a tick. A pressed chip differs from an unpressed one by its border width, with and without forced
    // colours, and keeps its size.
    const ticks = await js(`document.querySelectorAll('#file-panel .chips .tick').length`)
    if (ticks !== 0) fails.push(`the chips hold ${ticks} ticks`)
    await js(`qChip('frontend').click(); 0`)
    for (const forced of [false, true]) {
      if (forced) await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
      const [on, off] = await js(`[qChip('frontend'), qChip('backend')].map(b => [getComputedStyle(b).borderTopWidth, b.getBoundingClientRect().height])`)
      const label = forced ? 'with forced colours' : 'without forced colours'
      if (on[0] === off[0]) fails.push(`${label}, a pressed chip's border is ${on[0]} like an unpressed one's`)
      if (on[1] !== off[1]) fails.push(`${label}, a pressed chip is ${on[1]} px tall and an unpressed one ${off[1]}`)
    }
  } else fails.push(`unknown panel run ${arg}`)
} else if (mode === 'forced') {
  // Under forced colours, in a light and a dark system palette, every chart colour is a system one: each rect but a
  // stripe fills Canvas (a label pill too), each stripe, text and arrowhead marker fills CanvasText, and each stroke
  // drawn is CanvasText (a label pill edge too), even over the gradient that --paint names. Chrome does not force an SVG fill, so an author fill left in place sits
  // under CanvasText strokes in one of the two palettes.
  await size(1280, 800)
  await go()
  // The plan from use_visuals_new_kinds: the panel has a tests and a widgets chip, and no kind icon keeps a slot colour.
  const chipKinds = await js(`[...document.querySelectorAll('#file-panel .chips button .kind')].map(c => c.textContent.trim())`)
  for (const k of ['tests', 'widgets']) if (!chipKinds.includes(k)) fails.push(`the panel has no ${k} chip, only ${chipKinds.join(', ')}`)
  const SLOTS = ['#c58af9', '#7aa2f7', '#56b6c2', '#7ee787', '#e8b04b', '#f78c6c', '#ff7eb6', '#d4b483', '#9aa4ae', '#c3e88d']
    .map(x => `rgb(${[1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)).join(', ')})`)
  for (const scheme of ['light', 'dark']) {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-color-scheme', value: scheme }] })
    const kept = await js(`[...document.querySelectorAll('.kind [data-icon]')].map(i => [i.closest('.kind').textContent.trim(), getComputedStyle(i).color])`)
    if (kept.length === 0) fails.push(`${scheme}: no kind icon to check`)
    for (const [kind, colour] of kept.filter(([, c]) => SLOTS.includes(c)).slice(0, 6)) fails.push(`${scheme}: the ${kind} icon keeps the slot colour ${colour}`)
    const r = await js(`(() => {
      const probe = document.createElement('div')
      probe.style.cssText = 'forced-color-adjust: none; background-color: Canvas; color: CanvasText'
      document.body.append(probe)
      const canvas = getComputedStyle(probe).backgroundColor, text = getComputedStyle(probe).color
      probe.remove()
      const bad = []
      const want = (sel, prop, value) => { for (const e of document.querySelectorAll(sel)) {
        const got = getComputedStyle(e)[prop]
        if (got !== value) bad.push(sel + ' ' + (e.getAttribute('class') ?? e.localName) + ' ' + prop + ' ' + got) } }
      want('.chart rect:not(.stripe)', 'fill', canvas)
      want('.chart .stripe', 'fill', text)
      want('.chart text, .chart tspan', 'fill', text)
      want('.chart marker path', 'fill', text)
      want('.chart .box, .chart .edge path, .chart .band.parallel rect', 'stroke', text)
      want('.chart .label-pill rect', 'stroke', text)
      return { canvas, text, n: document.querySelectorAll('.chart rect').length, stripes: document.querySelectorAll('.chart .stripe').length,
        painted: document.querySelectorAll('.chart .node[style*="--paint"]').length, markers: document.querySelectorAll('.chart marker path').length,
        pills: document.querySelectorAll('.chart .label-pill').length, bad: bad.slice(0, 6) } })()`)
    if (r.canvas === r.text) fails.push(`${scheme}: Canvas and CanvasText are both ${r.canvas}`)
    if (r.n === 0) fails.push(`${scheme}: no chart rects to check`)
    if (r.stripes === 0 || r.painted === 0) fails.push(`${scheme}: ${r.stripes} stripes and ${r.painted} gradient boxes to check`)
    if (r.markers === 0 || r.pills === 0) fails.push(`${scheme}: ${r.markers} arrowhead markers and ${r.pills} label pills to check`)
    for (const b of r.bad) fails.push(`${scheme} (Canvas ${r.canvas}, CanvasText ${r.text}): ${b}`)
  }
} else if (mode === 'gap') {
  // At 1280 px the Ticket summary keeps its heading and its facts on one line (their boxes overlap vertically, as the
  // heading is the larger font), 0.75rem apart within 1 px: the margin of the span allows for the space between them.
  // Each step summary keeps its badge and title 12 px apart, the grid gap (mockup.html:132), with its wave line under
  // the last line of the title and starting where the title does, within 1 px.
  await size(1280, 800)
  await go()
  const st = await js(`[...document.querySelectorAll('details.step > summary')].map(s => {
    const n = s.querySelector(':scope > h3 > span.num'), t = s.querySelector(':scope > h3 > span.title'), w = s.querySelector(':scope > span.waits')
    if (n === null || t === null || w === null) return { name: s.parentElement.id, missing: true }
    const a = n.getBoundingClientRect(), b = t.getClientRects()[0], last = [...t.getClientRects()].pop(), c = w.getBoundingClientRect()
    return { name: s.parentElement.id, gap: b.left - a.right, under: c.top >= last.bottom - 1, off: c.left - b.left }
  })`)
  if (st.length === 0) fails.push('no step summary')
  for (const row of st) {
    if (row.missing) fails.push(`${row.name}: no badge, title or wave line in its summary`)
    else if (Math.abs(row.gap - 12) > 1) fails.push(`${row.name}: the badge and title are ${row.gap} px apart, not 12 within 1 px`)
    else if (!row.under || Math.abs(row.off) > 1) fails.push(`${row.name}: the wave line is not under the title (${row.under ? '' : 'above its last line, '}${row.off} px from its start)`)
  }
  const r = await js(`(() => { const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    return { rem, rows: [...document.querySelectorAll('#ticket > summary')].map(s => {
      const hd = s.querySelector(':scope > h3, :scope > h2'), sp = s.querySelector(':scope > span.waits, :scope > span.tag')
      if (hd === null || sp === null) return { name: s.parentElement.id, missing: true }
      const a = [...hd.getClientRects()].pop(), b = sp.getClientRects()[0]
      return { name: s.parentElement.id, same: a.top < b.bottom && b.top < a.bottom, gap: b.left - a.right }
    }) } })()`)
  if (r.rows.length === 0) fails.push('no Ticket summary')
  for (const row of r.rows) {
    if (row.missing) fails.push(`${row.name}: no heading or span in its summary`)
    else if (!row.same) fails.push(`${row.name}: the heading and its span are not on one line at 1280 px`)
    else if (Math.abs(row.gap - 0.75 * r.rem) > 1) fails.push(`${row.name}: the gap is ${row.gap} px, not ${0.75 * r.rem} within 1 px`)
  }
} else if (mode === 'probe') {
  // ARG is a function body: run at 1440×1100, or at PROBE_SIZE when set (such as 2560,1440), once the page has drawn,
  // it returns the computed styles and DOM facts a case checks, printed here as JSON.
  const [pw, ph] = (process.env.PROBE_SIZE || '1440,1100').split(',').map(Number)
  await size(pw, ph)
  await go()
  console.log(JSON.stringify(await js(`(() => {\n${arg}\n})()`)))
} else if (mode === 'noscript') {
  // As probe, but at 390×844 on a mobile viewport with the page's own scripts disabled before it loads.
  await size(390, 844, true)
  await send('Emulation.setScriptExecutionDisabled', { value: true })
  await go()
  console.log(JSON.stringify(await js(`(() => {\n${arg}\n})()`)))
} else if (mode === 'phone') {
  // As probe, but at 390×844, or at PHONE_SIZE when set (such as 320,844), on a mobile viewport, and ARG may await.
  const [fw, fh] = (process.env.PHONE_SIZE || '390,844').split(',').map(Number)
  await size(fw, fh, true)
  await go()
  console.log(JSON.stringify(await js(`(async () => {\n${arg}\n})()`)))
} else if (mode === 'tabs' || mode === 'pages' || mode === 'layout' || mode === 'under') {
  // The pages below 60rem (rd.md requirements 1 to 4), on the showcase fixture. The parts each page shows, as rd.md
  // requirement 1 names them; qState() reads which pages have every part drawn (all), any part drawn (any), the tabs
  // marked aria-current="page", the hash, history.length, scrollY and what holds focus.
  const PARTS = { Approve: ['header#top', '#ready', '.ticket-card'], Plan: ['#plan', '#design', '#waves'], Steps: ['#steps'],
    Review: ['#criteria', '#risks', '#rest', '#history'], Files: ['#file-panel'] }
  const TABS = 'nav[aria-label="Plan pages"]'
  const tabOf = name => `document.querySelector('${TABS} a[href="#page-${name.toLowerCase()}"]')`
  const setup = () => js(`(() => { window.qParts = ${JSON.stringify(PARTS)}
    const on = e => e !== null && e.getClientRects().length > 0
    window.qDescribe = e => e === null ? 'nothing' : e.id ? e.id : e.localName === 'summary' ? e.parentElement.id + ' summary' : e.localName + ' in ' + (e.parentElement.closest('[id]')?.id ?? 'body')
    window.qState = () => { const pages = Object.entries(qParts).map(([n, sels]) => [n, sels.map(s => on(document.querySelector(s)))])
      return { all: pages.filter(([, b]) => b.every(x => x)).map(([n]) => n).join(' '), any: pages.filter(([, b]) => b.some(x => x)).map(([n]) => n).join(' '),
        current: [...document.querySelectorAll('${TABS} a')].filter(a => a.getAttribute('aria-current') === 'page').map(a => a.textContent.trim()).join(' '),
        hash: location.hash, len: history.length, y: scrollY, focus: qDescribe(document.activeElement) } }
    return 0 })()`)
  const load = async (hash = '') => { await go(hash); await setup() }
  const state = () => js('qState()')
  // shows: a failure unless page `name` alone is drawn, in full, with its tab alone current.
  const shows = (label, s, name) => {
    if (s.all !== name || s.any !== name || s.current !== name) fails.push(`${label}: drawn ${s.any || 'nothing'} (in full ${s.all || 'nothing'}), current tab ${s.current || 'none'}, not ${name} alone`)
  }
  const press = async sel => { await js(`${sel}.focus(); 0`); await enter(); await sleep(150) }
  if (mode === 'tabs') {
    // Row 1: at each width, the bar, its five links, Approve alone at load, and each tab showing its page alone.
    for (const w of [320, 390, 430, 920]) {
      const L = s => `${w}: ${s}`
      await size(w, 844, w < 768)
      await load()
      const bar = await js(`(() => { const n = document.querySelector('${TABS}'); if (n === null) return null
        const r = n.getBoundingClientRect(), sec = document.querySelector('nav[aria-label="Plan sections"]')
        return { bottom: r.bottom, height: r.height, inner: innerHeight, pos: getComputedStyle(n).position,
          links: [...n.querySelectorAll('a')].map(a => [a.textContent.trim(), a.getAttribute('href'), a.querySelector('[data-icon] svg') !== null]),
          section: [...sec.querySelectorAll('a')].map(a => a.getAttribute('href')), sectionBox: sec.getClientRects().length } })()`)
      if (bar === null) { fails.push(L('no nav labelled Plan pages')); continue }
      if (bar.pos !== 'fixed' || Math.abs(bar.bottom - bar.inner) > 0.5) fails.push(L(`the tab bar is ${bar.pos} with its bottom at ${bar.bottom}, not fixed at the window bottom ${bar.inner}`))
      if (bar.height < 56) fails.push(L(`the tab bar is ${bar.height} px tall, under 56`))
      const want = [['Approve', '#page-approve'], ['Plan', '#page-plan'], ['Steps', '#page-steps'], ['Review', '#page-review'], ['Files', '#page-files']]
      if (JSON.stringify(bar.links.map(l => l.slice(0, 2))) !== JSON.stringify(want)) fails.push(L(`the tab links are ${JSON.stringify(bar.links)}`))
      if (!bar.links.every(l => l[2])) fails.push(L('a tab link has no icon'))
      if (bar.sectionBox !== 0) fails.push(L('the Plan sections nav has a box'))
      const shared = bar.links.filter(l => bar.section.includes(l[1]))
      if (shared.length > 0) fails.push(L(`tab links ${shared.map(l => l[1])} are section nav links too`))
      shows(L('at load'), await state(), 'Approve')
      for (const [name] of want) {
        await js(`${tabOf(name)}.click(); 0`)
        await sleep(100)
        shows(L(`after choosing ${name}`), await state(), name)
        // The current tab alone has a 3px top bar that is not transparent.
        const bars = await js(`[...document.querySelectorAll('${TABS} a')].map(a => [a.textContent.trim(), getComputedStyle(a).borderTopWidth, getComputedStyle(a).borderTopColor])`)
        for (const [t, bw, bc] of bars) {
          const seen = bw === '3px' && bc !== 'rgba(0, 0, 0, 0)'
          if (seen !== (t === name)) fails.push(L(`on ${name}, the top bar of the ${t} tab is ${bw} ${bc}`))
        }
        // One column: no part of the page starts left of main or ends past its right edge.
        const off = await js(`(() => { const m = document.getElementById('main').getBoundingClientRect()
          return [...document.querySelectorAll(qParts[${JSON.stringify(name)}].join(', '))].map(e => [e.id || e.className, e.getBoundingClientRect()])
            .filter(([, r]) => r.left < m.left - 1 || r.right > m.right + 1).map(([n, r]) => n + ' ' + r.left + '-' + r.right + ' beside main ' + m.left + '-' + m.right) })()`)
        if (off.length > 0) fails.push(L(`on ${name}: ${off.join(', ')}`))
        if (name === 'Steps') {
          const sib = await js(`(() => { const s = document.getElementById('steps'), kids = [...document.getElementById('main').children]
            return s.parentElement.id === 'main' && kids.indexOf(s) > kids.indexOf(document.getElementById('plan')) })()`)
          if (!sib) fails.push(L('#steps is not a child of main after #plan'))
          if (w === 390) {
            // Open all is heard: its status line is drawn on the Steps page.
            await js(`[...document.querySelectorAll('#steps > button')].find(b => b.textContent.trim() === 'Open all').click(); 0`)
            const st = await js(`(() => { const s = document.getElementById('fold-status'); return [s.textContent, s.offsetParent !== null] })()`)
            if (st[0] !== 'Every step open' || !st[1]) fails.push(L(`after Open all, #fold-status reads ${JSON.stringify(st[0])} and is ${st[1] ? '' : 'not '}drawn`))
          }
        }
      }
    }
  } else if (mode === 'pages') {
    // Row 2: at 390×844, keys only, each change of page one history entry, Back and Forward, and loads with a hash.
    await size(390, 844, true)
    await load()
    let s0 = await state()
    await press(tabOf('Steps'))
    let s = await state()
    shows('Enter on Steps', s, 'Steps')
    if (s.focus !== 'steps-title' || s.y !== 0 || s.len !== s0.len + 1) fails.push(`Enter on Steps: focus on ${s.focus}, scrollY ${s.y}, history.length ${s0.len} to ${s.len}`)
    // Scrolled to the end of the Steps page, Enter on Steps again goes back to its top.
    const down = await js('scrollTo(0, document.documentElement.scrollHeight); scrollY')
    if (!(down > 0)) fails.push(`the Steps page does not scroll: scrollY ${down}`)
    s0 = await state()
    await press(tabOf('Steps'))
    s = await state()
    if (s.focus !== 'steps-title' || s.y !== 0 || s.len !== s0.len) fails.push(`Enter on Steps again from scrollY ${s0.y}: focus on ${s.focus}, scrollY ${s.y}, history.length ${s0.len} to ${s.len}`)
    await press(tabOf('Review'))
    s0 = await state()
    shows('Enter on Review', s0, 'Review')
    await press(`document.querySelector('#risks a[href="#step-2"]')`)
    s = await state()
    shows('Enter on a Step 2 link on Review', s, 'Steps')
    if (s.focus !== 'step-2 summary' || s.len !== s0.len + 1 || !(await js(`document.getElementById('step-2').open`))) fails.push(`Enter on a Step 2 link on Review: focus on ${s.focus}, history.length ${s0.len} to ${s.len}, step 2 open ${await js(`document.getElementById('step-2').open`)}`)
    await js('history.back(); 0')
    await sleep(400)
    shows('Back from step 2', await state(), 'Review')
    await js('history.forward(); 0')
    await sleep(400)
    shows('Forward to step 2', await state(), 'Steps')
    // The skip link keeps the page shown and adds no entry.
    await press(tabOf('Review'))
    s0 = await state()
    await press(`document.querySelector('a.skip')`)
    s = await state()
    shows('Enter on the skip link on Review', s, 'Review')
    if (s.focus !== 'main' || s.len !== s0.len) fails.push(`Enter on the skip link on Review: focus on ${s.focus}, history.length ${s0.len} to ${s.len}`)
    // Steps, the skip link, Files, then Back: the entry on main shows the page it recorded.
    await load()
    await press(tabOf('Steps'))
    await press(`document.querySelector('a.skip')`)
    await press(tabOf('Files'))
    await js('history.back(); 0')
    await sleep(400)
    s = await state()
    shows('Steps, the skip link, Files, then Back', s, 'Steps')
    if (s.hash !== '#main') fails.push(`Steps, the skip link, Files, then Back: the hash is ${s.hash}, not #main`)
    // From Approve at load, Steps then Back shows Approve.
    await load()
    await press(tabOf('Steps'))
    await js('history.back(); 0')
    await sleep(400)
    shows('Steps then Back from a load', await state(), 'Approve')
    // A file panel step chip shows Steps and focuses that step.
    await load()
    await press(tabOf('Files'))
    await press(`document.querySelector('#file-panel a.schip[href="#step-3"]')`)
    s = await state()
    shows('Enter on the S3 chip', s, 'Steps')
    if (s.focus !== 'step-3 summary') fails.push(`Enter on the S3 chip focuses ${s.focus}`)
    // Loads with a hash.
    for (const [hash, page, focus] of [['#req-2', 'Review', 'req-2'], ['#file-panel', 'Files', null], ['#ready', 'Approve', 'h2 in ready'],
      ['#decide', 'Approve', 'title'], ['#nothing', 'Approve', 'title'], ['#main', 'Approve', null]]) {
      await load(hash)
      s = await state()
      shows(`loading ${hash}`, s, page)
      if (focus !== null && s.focus !== focus) fails.push(`loading ${hash} focuses ${s.focus}, not ${focus}`)
    }
  } else if (mode === 'layout') {
    // Row 3: from 60rem every part shows beside the section nav with no tab bar; a resize across 60rem keeps the
    // page, the focus and the history as requirement 3 says.
    const all = Object.values(PARTS).flat()
    const wideState = () => js(`(() => { const sec = document.querySelector('nav[aria-label="Plan sections"]'), n = sec.getBoundingClientRect(), m = document.getElementById('main').getBoundingClientRect()
      return { tabs: document.querySelector('${TABS}').getClientRects().length, missing: ${JSON.stringify(all)}.filter(s => { const e = document.querySelector(s); return e === null || e.getClientRects().length === 0 }),
        navRight: n.right, mainLeft: m.left, pos: getComputedStyle(sec).position } })()`)
    for (const w of [960, 1280, 1440]) {
      await size(w, 844)
      await load()
      const r = await wideState()
      if (r.tabs !== 0) fails.push(`${w}: the Plan pages nav has a box`)
      if (r.missing.length > 0) fails.push(`${w}: not drawn: ${r.missing.join(', ')}`)
      if (!(r.navRight <= r.mainLeft) || r.pos !== 'sticky') fails.push(`${w}: the section nav ends at ${r.navRight}, main starts at ${r.mainLeft}, and the nav is ${r.pos}`)
    }
    // Narrow on Steps, then wide: every part drawn, the Steps heading at the top.
    await size(390, 844, true)
    await load()
    await press(tabOf('Steps'))
    let s0 = await state()
    await size(1280, 844)
    await sleep(400)
    let r = await wideState()
    let s = await state()
    if (r.missing.length > 0) fails.push(`390 on Steps to 1280: not drawn: ${r.missing.join(', ')}`)
    // -1, not 0: a scroll to the heading can land a fraction of a pixel past it (CI measured -0.3125).
    const top = await js(`document.getElementById('steps-title').getBoundingClientRect().top`)
    if (!(top >= -1 && top <= 84.4)) fails.push(`390 on Steps to 1280: the top of the Steps heading is ${top}, not between 0 and 84`)
    if (s.len !== s0.len || s.hash !== s0.hash) fails.push(`390 on Steps to 1280: history.length ${s0.len} to ${s.len}, hash ${s0.hash} to ${s.hash}`)
    // Wide, scrolled so the section nav marks Top risks, then narrow: Review.
    await size(1280, 844)
    await load()
    await js(`document.getElementById('rest').open = true; document.getElementById('history').open = true; document.getElementById('risks').scrollIntoView(); 0`)
    if (await until('#risks', '1280 scrolled to Top risks')) {
      s0 = await state()
      await size(390, 844, true)
      await sleep(400)
      s = await state()
      shows('1280 on Top risks to 390', s, 'Review')
      if (s.len !== s0.len || s.hash !== s0.hash) fails.push(`1280 on Top risks to 390: history.length ${s0.len} to ${s.len}, hash ${s0.hash} to ${s.hash}`)
    }
    // A focused file panel step chip, hidden by narrowing, hands focus to the heading of the page shown.
    await size(1280, 844)
    await load()
    await js(`document.querySelector('#file-panel a.schip').focus(); 0`)
    await size(390, 844, true)
    await sleep(400)
    s = await state()
    shows('1280 with a step chip focused to 390', s, 'Approve')
    if (s.focus !== 'title') fails.push(`1280 with a step chip focused to 390: focus on ${s.focus}, not the Approve heading`)
    // Narrow with step 2 open, its Sketch and Commit folds closed, on Review, then wide: the folds open above the
    // Review heading before the page scrolls to it, so its top still ends between 0 and 84 px. Scroll anchoring is
    // off, as in Safari before 18, since in Chrome it would hold the heading in place whatever the order.
    await size(390, 844, true)
    await load()
    await js(`document.documentElement.style.overflowAnchor = 'none'; document.getElementById('step-2').open = true; 0`)
    await press(tabOf('Review'))
    await size(1280, 844)
    await sleep(400)
    const rtop = await js(`document.querySelector('#criteria h2').getBoundingClientRect().top`)
    if (!(rtop >= -1 && rtop <= 84.4)) fails.push(`390 on Review with step 2 open to 1280: the top of the Review heading is ${rtop}, not between 0 and 84`)
    // Narrow on Review, a Step 2 link followed, then the Review tab, then wide: the tab released the followed link, so
    // the section nav marks the section in view, Criteria, and narrowing again shows Review.
    await size(390, 844, true)
    await load()
    await press(tabOf('Review'))
    await press(`document.querySelector('#risks a[href="#step-2"]')`)
    await press(tabOf('Review'))
    await size(1280, 844)
    await sleep(400)
    const marked = await js(`[...document.querySelectorAll('nav[aria-label="Plan sections"] a[aria-current="true"]')].map(a => a.getAttribute('href')).join(' ')`)
    if (marked !== '#criteria') fails.push(`390 on Review after a Step 2 link and the Review tab to 1280: the section nav marks ${marked || 'nothing'}, not #criteria`)
    await size(390, 844, true)
    await sleep(400)
    shows('390 on Review after a Step 2 link and the Review tab to 1280 and back', await state(), 'Review')
    // Narrow on Steps with step 3 open and the first link of its Meets band focused, then wide: the body is rebuilt in
    // the wide order, and that link keeps focus.
    await size(390, 844, true)
    await load()
    await press(tabOf('Steps'))
    await js(`document.getElementById('step-3').open = true; window.qMeets = document.querySelector('#step-3 ul.reqs a'); qMeets.focus(); 0`)
    await size(1280, 844)
    await sleep(400)
    if (!(await js('document.activeElement === qMeets'))) fails.push(`390 on Steps with a Meets link of step 3 focused to 1280: focus on ${await js('qDescribe(document.activeElement)')}`)
  } else {
    // Row 4: at width ARG, on each page, the end of the page scrolls above the bar, each control Tab reaches lands above it,
    // and each link to another page leaves its focused target above it.
    const w = Number(arg)
    await size(w, 844, true)
    await load()
    const barTop = await js(`document.querySelector('${TABS}').getBoundingClientRect().top`)
    for (const name of Object.keys(PARTS)) {
      const L = s => `${w}, ${name}: ${s}`
      await js(`${tabOf(name)}.click(); 0`)
      await sleep(100)
      const end = await js(`(() => { scrollTo(0, document.documentElement.scrollHeight)
        const drawn = [...document.querySelectorAll('body *')].filter(e => e.checkVisibility() && e.closest('${TABS}, .sr-only, .skip') === null)
        return Math.max(...drawn.map(e => e.getBoundingClientRect().bottom)) })()`)
      if (end > barTop + 0.5) fails.push(L(`scrolled to the end, the page ends at ${end}, below the top of the bar, ${barTop}`))
      // The Tab order from the heading of the page to the bar.
      const n = await js(`(() => { window.qOrder = []; scrollTo(0, 0); ${tabOf(name)}.click(); return 0 })()`)
      for (let i = 0; i < 200; i++) {
        await tab()
        const done = await js(`(() => { const e = document.activeElement
          if (e === document.body || e.closest('${TABS}') !== null || qOrder.includes(e)) return true
          if (!e.classList.contains('skip')) qOrder.push(e)
          return false })()`)
        if (done) break
      }
      const count = await js('qOrder.length')
      if (count === 0) fails.push(L('Tab reaches no control on the page'))
      // Each control, from the one before it, with the page scrolled so its top is 40 px above the window bottom,
      // inside the bar: Tab must scroll it clear of the bar. A control taller than the room above the bar is left out.
      for (let i = 0; i < count; i++) {
        const ready = await js(`(() => { const e = qOrder[${i}], r = e.getBoundingClientRect()
          if (r.height > ${barTop} - 16) return false
          ;(${i} === 0 ? document.querySelector('${TABS} a[aria-current="page"]') : qOrder[${i - 1}]).focus({ preventScroll: true })
          scrollBy(0, e.getBoundingClientRect().top - (innerHeight - 40))
          return true })()`)
        if (!ready) continue
        await tab()
        const got = await js(`(() => { const e = document.activeElement, r = e.getBoundingClientRect()
          return { same: e === qOrder[${i}], what: qDescribe(e) + ' ' + (e.textContent || '').trim().slice(0, 30), top: r.top, bottom: r.bottom } })()`)
        if (!got.same) continue
        if (got.bottom > barTop + 0.5) fails.push(L(`Tab to ${got.what} leaves its bottom at ${got.bottom}, below the top of the bar, ${barTop}`))
      }
      // Each link on the page to a part of another page.
      const hrefs = await js(`(() => { const page = Object.entries(qParts).find(([n]) => n === ${JSON.stringify(name)})[1]
        const mine = e => page.some(s => document.querySelector(s)?.contains(e))
        return [...new Set([...document.querySelectorAll('a[href^="#"]')].filter(a => a.getClientRects().length > 0 && a.closest('${TABS}, .skip') === null)
          .map(a => a.getAttribute('href')).filter(h => { const t = document.getElementById(h.slice(1)); return t !== null && !mine(t) }))] })()`)
      for (const href of hrefs) {
        await js(`${tabOf(name)}.click(); 0`)
        await js(`[...document.querySelectorAll('a[href="${href}"]')].find(a => a.getClientRects().length > 0 && a.closest('${TABS}') === null).click(); 0`)
        await sleep(100)
        const got = await js(`(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return { what: qDescribe(e), top: r.top, bottom: r.bottom } })()`)
        if (got.what === 'body' || got.bottom > barTop + 0.5 || got.top < -0.5) fails.push(L(`following ${href} focuses ${got.what} at ${got.top} to ${got.bottom}, not above the top of the bar, ${barTop}`))
      }
    }
  }
} else if (mode === 'cards') {
  // Row 8b: the step cards below 60rem on the Steps page of the showcase fixture (mockup.html:337-357), then at 1280.
  const toSteps = `document.querySelector('nav[aria-label="Plan pages"] a[href="#page-steps"]').click()`
  const openFrom3 = `for (const n of [3, 4, 5, 6]) document.getElementById('step-' + n).open = true`
  const click = async (x, y) => {
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
    await sleep(150)
  }
  const backTab = async () => {
    for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 })
    await sleep(80)
  }
  await size(390, 844, true)
  await go()
  await js(`${toSteps}; 0`)
  await sleep(100)
  // Each closed summary is at least 56 px tall, and its summary line two lines at most.
  const closed = await js(`[...document.querySelectorAll('details.step')].map(d => { const s = d.firstElementChild, f = s.querySelector('.first')
    return [d.id, s.getBoundingClientRect().height, f === null ? 0 : f.getBoundingClientRect().height / parseFloat(getComputedStyle(f).lineHeight)] })`)
  if (closed.length !== 6) fails.push(`${closed.length} step cards, not 6`)
  for (const [id, tall, lines] of closed) {
    if (tall < 56) fails.push(`${id}: the closed summary is ${tall} px tall, under 56`)
    if (!(lines <= 2.05)) fails.push(`${id}: the summary line runs ${lines} lines, more than two`)
  }
  // Step 3 open, and steps 4 to 6 so the page runs on below it: 600 px into its body, its summary is pinned at the top.
  await js(`${openFrom3}; 0`)
  await sleep(200)
  const scrollIn = `(() => { const s = document.querySelector('#step-3 > summary'); scrollTo(0, s.getBoundingClientRect().bottom + scrollY + 600)
    const r = s.getBoundingClientRect(); return [r.top, r.left + r.width / 2, r.top + 20] })()`
  let at = await js(scrollIn)
  if (Math.abs(at[0]) > 0.5) fails.push(`600 px into the body of step 3, its summary has its top at ${at[0]}, not pinned at 0`)
  // The bands draw no border inside the card, but the code folds and the test blocks.
  const boxed = await js(`[...document.querySelectorAll('#step-3 > .sbody *')].filter(e => e.closest('.codefold, .test') === null && e.getClientRects().length > 0)
    .filter(e => { const c = getComputedStyle(e); return ['Top', 'Right', 'Bottom', 'Left'].some(k => parseFloat(c['border' + k + 'Width']) > 0 && c['border' + k + 'Style'] !== 'none' && c['border' + k + 'Color'] !== 'rgba(0, 0, 0, 0)') })
    .map(e => e.localName + '.' + e.className)`)
  if (boxed.length > 0) fails.push(`the body of step 3 draws a border on ${boxed.join(', ')}`)
  // The Diff fold open, the Sketch and Commit folds closed, each summary at least 44 px tall.
  const folds = await js(`['diff', 'sketch', 'commit'].map(p => { const f = document.getElementById('step-3-' + p + '-code'); return f && [p, f.open, f.firstElementChild.getBoundingClientRect().height] })`)
  for (const [i, p] of ['diff', 'sketch', 'commit'].entries()) {
    const f = folds[i]
    if (f === null) { fails.push(`no step-3-${p}-code fold`); continue }
    if (f[1] !== (p === 'diff') || f[2] < 44) fails.push(`the ${p} fold of step 3 is ${f[1] ? 'open' : 'closed'} with a ${f[2]} px summary`)
  }
  // The row last in the body: the previous step, Close and the next step, each at least 44 px; none before step 1 or after step 6.
  const rows = await js(`[1, 3, 6].map(n => { const r = document.querySelector('#step-' + n + ' > .sbody > .step-row')
    return r && { last: r === r.parentElement.lastElementChild, items: [...r.children].map(e => [e.localName, e.textContent.trim(), e.getAttribute('href'), e.getBoundingClientRect().width, e.getBoundingClientRect().height]) } })`)
  const wantRows = [[['button', 'Close', null], ['a', 'Step 2 ›', '#step-2']],
    [['a', '‹ Step 2', '#step-2'], ['button', 'Close', null], ['a', 'Step 4 ›', '#step-4']],
    [['a', '‹ Step 5', '#step-5'], ['button', 'Close', null]]]
  for (const [i, n] of [1, 3, 6].entries()) {
    const r = rows[i]
    if (r === null || !r.last || JSON.stringify(r.items.map(x => x.slice(0, 3))) !== JSON.stringify(wantRows[i])) fails.push(`step ${n} ends with ${JSON.stringify(r)}`)
    else if (n === 3) for (const x of r.items) if (x[3] < 44 || x[4] < 44) fails.push(`${x[1]} in the row of step 3 is ${x[3]} by ${x[4]} px`)
  }
  // A click on the pinned summary closes step 3, focuses its summary and shows it between the top and the tab bar.
  at = await js(scrollIn)
  await click(at[1], at[2])
  const shut = await js(`(() => { const d = document.getElementById('step-3'), s = d.firstElementChild, r = s.getBoundingClientRect()
    return { open: d.open, focused: document.activeElement === s, top: r.top, bottom: r.bottom, bar: document.querySelector('nav[aria-label="Plan pages"]').getBoundingClientRect().top } })()`)
  if (shut.open || !shut.focused || shut.top < -0.5 || shut.bottom > shut.bar + 0.5) fails.push(`the click on the pinned summary of step 3 leaves it ${shut.open ? 'open' : 'closed'}, ${shut.focused ? '' : 'not '}focused, at ${shut.top} to ${shut.bottom} with the bar at ${shut.bar}`)
  // Following Step 4 › opens step 4 and focuses its summary, with no history entry.
  await js(`document.getElementById('step-3').open = true; document.getElementById('step-4').open = false; 0`)
  await sleep(100)
  const len = await js('history.length')
  // focusOn: focus the element `sel` names and say whether there is one.
  const focusOn = sel => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (e !== null) e.focus(); return e !== null })()`)
  if (await focusOn('#step-3 .step-row a.next')) {
    await enter()
    await sleep(150)
    const next = await js(`[document.getElementById('step-4').open, document.activeElement === document.querySelector('#step-4 > summary'), history.length]`)
    if (!next[0] || !next[1] || next[2] !== len) fails.push(`Step 4 › leaves step 4 ${next[0] ? 'open' : 'closed'}, its summary ${next[1] ? '' : 'not '}focused, history.length ${len} to ${next[2]}`)
  } else fails.push('step 3 has no Step 4 › link')
  // Close closes step 3 and focuses its summary.
  if (await focusOn('#step-3 .step-row button')) {
    await enter()
    await sleep(150)
    const closedBy = await js(`[document.getElementById('step-3').open, document.activeElement === document.querySelector('#step-3 > summary')]`)
    if (closedBy[0] || !closedBy[1]) fails.push(`Close leaves step 3 ${closedBy[0] ? 'open' : 'closed'}, its summary ${closedBy[1] ? '' : 'not '}focused`)
  } else fails.push('step 3 has no Close button')
  // At 320, from Step 4 › at the end of step 3 back to its summary by Shift+Tab: each control comes in from above, where
  // only its scroll margin keeps it clear of the pinned summary, and the Tab order runs up the page.
  await size(320, 844, true)
  await go()
  await js(`${toSteps}; ${openFrom3}; 0`)
  await sleep(200)
  const ready = await js(`(() => { const r = document.querySelector('#step-3 .step-row'); if (r === null) return false
    scrollTo(0, r.getBoundingClientRect().bottom + scrollY - innerHeight + 100); r.querySelector('a.next').focus(); return true })()`)
  if (!ready) fails.push('320: step 3 has no step row to start from')
  let last = Infinity
  let reached = !ready
  for (let i = 0; i < 80 && !reached; i++) {
    await backTab()
    const f = await js(`(() => { const e = document.activeElement, s = document.querySelector('#step-3 > summary'), r = e.getBoundingClientRect()
      return { head: e === s, inCard: document.getElementById('step-3').contains(e), what: e.localName + ' ' + (e.textContent || '').trim().slice(0, 30), top: r.top, docTop: r.top + scrollY, pin: s.getBoundingClientRect().bottom } })()`)
    if (f.head) { reached = true; break }
    if (!f.inCard) { fails.push(`320: Shift+Tab leaves step 3 for ${f.what}`); break }
    if (f.top < f.pin - 0.5) fails.push(`320: Shift+Tab to ${f.what} puts its top at ${f.top}, above the bottom of the pinned summary, ${f.pin}`)
    if (f.docTop > last + 0.5) fails.push(`320: Shift+Tab to ${f.what} goes down the page, to ${f.docTop} from ${last}`)
    last = f.docTop
  }
  if (!reached) fails.push('320: Shift+Tab from Step 4 › never reaches the summary of step 3')
  // At 320×256, a 1280×1024 window at 400% zoom, an open card's summary is not pinned, so each control in the body of
  // step 3, focused from 300 px into that body, shows whole between the bottom of the summary and the top of the tab bar.
  await size(320, 256, true)
  await go()
  await js(`${toSteps}; ${openFrom3}; 0`)
  await sleep(200)
  const hidden = await js(`(() => { const s = document.querySelector('#step-3 > summary'), bar = document.querySelector('nav[aria-label="Plan pages"]').getBoundingClientRect().top
    scrollTo(0, s.getBoundingClientRect().bottom + scrollY + 300)
    return [...document.querySelectorAll('#step-3 > .sbody :is(a, button, summary)')].filter(e => e.getClientRects().length > 0).map(e => { e.focus()
      const r = e.getBoundingClientRect(), pin = Math.max(0, s.getBoundingClientRect().bottom)
      return r.top < pin - 0.5 || r.bottom > bar + 0.5 ? e.localName + ' ' + e.textContent.trim().slice(0, 20) + ' at ' + r.top + ' to ' + r.bottom + ', the summary ending at ' + pin + ' and the bar at ' + bar : null }).filter(x => x !== null) })()`)
  if (hidden.length > 0) fails.push(`320×256: focused controls in step 3 are not whole between its summary and the bar: ${hidden.join('; ')}`)
  // At 1280 the bodies draw no fold summary, Code label or step row.
  await size(1280, 844)
  await go()
  const wide = await js(`(() => { document.querySelectorAll('details.step').forEach(d => { d.open = true })
    return [...document.querySelectorAll('details.codefold > summary, .sbody .code-lbl, .step-row')].filter(e => e.getClientRects().length > 0).map(e => e.closest('details.step').id + ' ' + e.localName + '.' + e.className) })()`)
  if (wide.length > 0) fails.push(`1280 draws ${wide.join(', ')}`)
} else if (mode === 'embedded') {
  // The page in an iframe's srcdoc, as a chat viewer shows it: its URL is about:srcdoc, its base the viewer's. A tab
  // (narrow) or a section link (wide), clicked with the mouse, changes the page's own hash with one history entry and
  // no error, the frame never loads the viewer, and Back returns.
  const inFrame = body => js(`(() => { const w = document.querySelector('iframe').contentWindow; let d = null; try { d = w.document } catch {} ${body} })()`)
  // A frame that left the page for the viewer may not be read at all.
  const state = () => inFrame(`if (d === null) return { url: 'another page', len: 0, main: false, current: '', errs: [], focus: 'nothing' }
    return { url: w.location.href, len: w.history.length, main: d.getElementById('main') !== null,
    current: d.querySelector('nav.tabs a[aria-current="page"]')?.textContent.trim() ?? '', errs: w.qErrs ?? ['the frame was reloaded'],
    focus: d.activeElement.id || d.activeElement.parentElement?.id || d.activeElement.localName }`)
  for (const [w, narrow, steps] of [
    [390, true, [['nav.tabs a[href="#page-plan"]', 'page-plan', 'Plan', 'plan'], ['nav.tabs a[href="#page-steps"]', 'page-steps', 'Steps', 'steps-title']]],
    [1280, false, [['nav[aria-label="Plan sections"] a[href="#risks"]', 'risks', null, null], ['nav[aria-label="Plan sections"] a[href="#rest"]', 'rest', null, null]]]]) {
    await size(w, 844, narrow)
    await go()
    await inFrame(`w.qErrs = []; w.addEventListener('error', e => w.qErrs.push(e.message)); return 0`)
    let len = (await state()).len
    const check = (label, s, id, tab, focus) => {
      if (s.errs.length > 0) fails.push(`${w}: ${label}: ${s.errs.join('; ')}`)
      if (!s.main || s.url !== `about:srcdoc#${id}`) fails.push(`${w}: ${label}: the frame is at ${s.url}, not about:srcdoc#${id}`)
      if (tab !== null && s.current !== tab) fails.push(`${w}: ${label}: the current tab is ${s.current || 'none'}, not ${tab}`)
      if (focus !== null && s.focus !== focus) fails.push(`${w}: ${label}: focus is on ${s.focus}, not ${focus}`)
    }
    for (const [sel, id, tab, focus] of steps) {
      const [x, y] = await inFrame(`const a = d.querySelector(${JSON.stringify(sel)}); a.scrollIntoView({ block: 'nearest' })
        const r = a.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]`)
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
      await sleep(300)
      const s = await state()
      check(`after clicking #${id}`, s, id, tab, focus)
      if (s.len !== len + 1) fails.push(`${w}: after clicking #${id}: history.length went from ${len} to ${s.len}`)
      len = s.len
      if (fails.length > 0) break
    }
    // With no entry of the page's own to go back to, Back would leave the viewer.
    if (fails.length > 0) continue
    await js('history.back(); 0')
    await sleep(300)
    check('after Back', await state(), steps[0][1], steps[0][2], steps[0][3])
  }
} else fails.push(`unknown mode ${mode}`)

end(fails.length > 0 ? 1 : 0, fails.join('\n'))
JS
live() { cdp "$@"; }

# cdp MODE [ARG]: run CDP_JS on $PAGE in a Chrome with a new profile. On GitHub's Macs Chrome now and then stops
# answering, in a different test each time. One that did gets one fresh Chrome, and the log says so; a page that hangs
# Chrome by itself hangs that one too, and fails.
cdp() {
  local o rc=0 try
  for try in 1 2; do
    rc=0
    o=$(node --input-type=module -e "$CDP_JS" "$CHROME" "$(mktemp -d "$BATS_TEST_TMPDIR/cdp.XXXXXX")" "file://$PAGE" "$@" 3>&-) || rc=$?
    case "$rc:$try:$o" in
      1:1:*'chrome timed out'*) printf '# retried: %s: %s\n' "$o" "$BATS_TEST_DESCRIPTION" >&3 ;;
      *) break ;;
    esac
  done
  [ -z "$o" ] || printf '%s\n' "$o"
  return "$rc"
}

# probe JS: CDP_JS's probe mode on $PAGE, printing as JSON what the function body JS returns. Each call gets a new
# profile (see cdp), so a killed Chrome's DevToolsActivePort is never read again. PROBE_SIZE, when set (such as 2560,1440), is
# the window size in place of 1440×1100.
# A failed probe says why on stderr too, since its stdout is usually sent to a file.
probe() {
  local o rc=0
  o=$(cdp probe "$1") || rc=$?
  printf '%s\n' "$o"
  [ "$rc" -eq 0 ] || { printf 'probe failed (exit %s): %s\n' "$rc" "$o" >&2; return "$rc"; }
}

# phone_probe JS: as probe, in CDP_JS's phone mode: 390x844 (or PHONE_SIZE, such as 320,844), mobile, and JS may await.
phone_probe() { cdp phone "$1"; }

# noscript_probe JS: as probe, in CDP_JS's noscript mode: 390×844, mobile, with the page's scripts disabled.
noscript_probe() { cdp noscript "$1"; }

# PROBE_JS: the helpers a probe body starts with: st(el, prop...) is el's computed values of the props (null for no
# el), and tx(el) its text with whitespace runs as one space.
heredoc PROBE_JS <<'JS'
const st = (e, ...props) => (e === null || e === undefined ? null : Object.fromEntries(props.map(p => [p, getComputedStyle(e)[p]])))
const tx = e => (e === null || e === undefined ? null : e.textContent.replace(/\s+/g, ' ').trim())
JS

# probe_py JSON: run the python on stdin with the probe's JSON in R, need() as in dom_py, and hexof(), a computed
# `rgb(r, g, b)` as #rrggbb (`rgba(0, 0, 0, 0)` as transparent).
heredoc PROBE_PRELUDE <<'PY'
import json, re, sys
R = json.load(open(sys.argv[1], encoding="utf-8"))
def need(cond, msg):
    if not cond:
        sys.exit(msg)
def hexof(c):
    if c == "rgba(0, 0, 0, 0)":
        return "transparent"
    m = re.fullmatch(r"rgb\((\d+), (\d+), (\d+)\)", c or "")
    need(m, "not an opaque rgb colour: %r" % c)
    return "#%02x%02x%02x" % tuple(int(x) for x in m.groups())
PY
probe_py() { python3 -c "$PROBE_PRELUDE"$'\n'"$(cat)" "$@"; }

# HEADER_JS: the frame's and the header's facts: the body's grid, the eyebrow, the h1, and each Plan summary pill.
heredoc HEADER_JS <<'JS'
const top = document.getElementById('top')
const h1 = top.querySelector('h1')
const eb = top.querySelector('p.eyebrow')
const ul = top.querySelector('ul.pills[aria-label="Plan summary"]')
return {
  body: st(document.body, 'fontSize', 'lineHeight', 'gridTemplateColumns', 'columnGap', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'),
  eyebrow: eb && { text: tx(eb), beforeH1: eb.nextElementSibling === h1, ...st(eb, 'fontSize', 'textTransform', 'letterSpacing', 'color') },
  h1: st(h1, 'fontSize'),
  h2: st(document.querySelector('#plan > h2'), 'fontSize', 'fontWeight'),
  lines: top.querySelectorAll('p.line').length,
  revised: [...top.querySelectorAll('p.revised')].map(p => ({ text: tx(p), afterH1: p.previousElementSibling === h1, beforePills: p.nextElementSibling === ul, ...st(p, 'fontSize', 'color') })),
  pills: ul && [...ul.children].map(li => {
    const ic = li.querySelector('[data-icon]'), b = li.querySelector('b'), a = li.querySelector('a')
    return {
      tag: li.localName, text: tx(li), warn: li.classList.contains('warn'),
      icon: ic && ic.getAttribute('data-icon'), iconFirst: ic !== null && (li.firstElementChild === ic || li.firstElementChild === a && a.firstElementChild === ic),
      iconColor: ic && getComputedStyle(ic).color,
      href: a && a.getAttribute('href'), linkColor: a && getComputedStyle(a).color,
      b: b && { text: tx(b), cls: b.getAttribute('class'), ...st(b, 'color', 'fontWeight') },
      ...st(li, 'borderTopLeftRadius', 'fontSize', 'backgroundColor', 'borderTopColor', 'color'),
    }
  }),
}
JS
HEADER_JS="$PROBE_JS"$'\n'"$HEADER_JS"

# HEADER_CHECK: python for probe_py on HEADER_JS's JSON, given the eyebrow, the pill texts, the risk word's colour
# (None for no tier class), which pills are warn links and the revision line (None for none), as argv 2 on as JSON.
heredoc HEADER_CHECK <<'PY'
eyebrow, texts, risk, warns, revised = json.loads(sys.argv[2])
# The frame: body 15px/1.6, at 1440 the 220px, 1fr and 320px grid with 32px gaps, padded 32px 32px 48px (mockup.html:76,
# :240). h1 30px (:84), h2 18px 600 (:89).
b = R["body"]
need((b["fontSize"], b["lineHeight"]) == ("15px", "24px"), "body font %r" % b)
cols = b["gridTemplateColumns"].split()
need(len(cols) == 3 and cols[0] == "220px" and cols[2] == "320px" and b["columnGap"] == "32px", "body grid %r" % b)
need((b["paddingTop"], b["paddingRight"], b["paddingBottom"], b["paddingLeft"]) == ("32px", "32px", "48px", "32px"), "body padding %r" % b)
need(R["h1"]["fontSize"] == "30px", "h1 %r" % R["h1"])
need(R["h2"] == {"fontSize": "18px", "fontWeight": "600"}, "h2 %r" % R["h2"])
# The eyebrow: before the h1, 12px uppercase .08em (0.96px at 12px) in the muted #a3aab3 (mockup.html:83).
e = R["eyebrow"]
need(e is not None and e["beforeH1"], "no p.eyebrow just before the h1: %r" % e)
need(e["text"] == eyebrow, "eyebrow %r, want %r" % (e["text"], eyebrow))
need((e["fontSize"], e["textTransform"], e["letterSpacing"], hexof(e["color"])) == ("12px", "uppercase", "0.96px", "#a3aab3"), "eyebrow style %r" % e)
need(R["lines"] == 0, "the old header line is still drawn")
# While a revision awaits review, one muted 13.5px line between the h1 and the pills says the page shows it.
rv = R["revised"]
if revised is None:
    need(rv == [], "a revision line with no revision: %r" % rv)
else:
    need(len(rv) == 1 and rv[0]["text"] == revised, "revision line %r, want %r" % (rv, revised))
    need(rv[0]["afterH1"] and rv[0]["beforePills"] and (rv[0]["fontSize"], hexof(rv[0]["color"])) == ("13.5px", "#a3aab3"), "revision line %r" % rv[0])
# The pills: li, 13px, radius 999px, the card #171a20 behind, muted #a3aab3 text, bold #e6e8eb values (mockup.html:86-87),
# edged in #687488: the mockup's #2a2f37 fails 3:1 on the page's backgrounds, so its hue lightened (rd.md requirement 17).
ps = R["pills"]
need(ps is not None, "no ul.pills named Plan summary in the header")
need([p["text"] for p in ps] == texts, "pills %r, want %r" % ([p["text"] for p in ps], texts))
# Risk, Scope and Review, then the coverage pill with a ticket, then the pill to Ready to approve (each case here has a
# question).
coverage = any("criteria mapped" in t for t in texts)
icons = ["shield", "layers", "eye"] + (["circle-check"] if coverage else []) + ["circle-question-mark"]
need([p["icon"] for p in ps] == icons, "icons %r, want %r" % ([p["icon"] for p in ps], icons))
for p in ps:
    need(p["tag"] == "li" and p["iconFirst"], "%s: not an li led by its icon" % p["text"])
    need((p["borderTopLeftRadius"], p["fontSize"]) == ("999px", "13px"), "%s: %r" % (p["text"], p))
    if p["warn"]:
        # The warn style: #241d10 behind, #f2cc8f text and icon, edged in #92712c for the mockup's #6b5320 (mockup.html:255, :337).
        need((hexof(p["backgroundColor"]), hexof(p["borderTopColor"]), hexof(p["linkColor"]), hexof(p["iconColor"])) == ("#241d10", "#92712c", "#f2cc8f", "#f2cc8f"), "%s: warn %r" % (p["text"], p))
        need(hexof(p["b"]["color"]) == "#f2cc8f", "%s: warn value %r" % (p["text"], p["b"]))
    else:
        need((hexof(p["backgroundColor"]), hexof(p["borderTopColor"]), hexof(p["color"]), hexof(p["iconColor"])) == ("#171a20", "#687488", "#a3aab3", "#a3aab3"), "%s: %r" % (p["text"], p))
    need(p["b"] is not None and p["b"]["fontWeight"] == "600", "%s: no 600 value %r" % (p["text"], p["b"]))
need([p["text"] for p in ps if p["warn"]] == warns, "warn pills %r, want %r" % ([p["text"] for p in ps if p["warn"]], warns))
hrefs = [p["href"] for p in ps]
need(hrefs == [None, None, None] + (["#criteria"] if coverage else []) + ["#ready"], "pill links %r" % hrefs)
# The risk word: as written, in its tier's colour (mockup.html:88), or the plain #e6e8eb with no tier class.
rb = ps[0]["b"]
want = {"#8fe39a": "risk-low", "#f2cc8f": "risk-medium", "#ff8a80": "risk-high", None: None}[risk]
need(rb["cls"] == want, "risk class %r, want %r" % (rb["cls"], want))
need(hexof(rb["color"]) == (risk or "#e6e8eb"), "risk colour %r, want %r" % (rb["color"], risk))
for p in ps[1:]:
    if not p["warn"]:
        need(hexof(p["b"]["color"]) == "#e6e8eb", "%s: value %r" % (p["text"], p["b"]))
print("ok")
PY

@test "the header has the eyebrow round line and icon pills with the risk in its tier colour" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · csv-export · round 1 of 2",
    ["Risk MEDIUM", "Scope 4 steps · 5 files: 1 new, 1 deleted", "Review round 1: 2 important · 0 nits, 2 answered in round 2",
     "2 of 3 criteria mapped, 1 left out", "1 open question → Decide"], "#f2cc8f",
    ["2 of 3 criteria mapped, 1 left out", "1 open question → Decide"],
    "This draft is round 2\u0027s revision, after round 1\u0027s review, and is not reviewed yet."]' <<< "$HEADER_CHECK"
  # render-plan: plan_rounds 1, its round-1 survivors' two IMPORTANT findings, HIGH, one Checks changes bullet.
  SLUG=report-csv T="$WORK/.tasks/report-csv" PAGE="$WORK/.tasks/report-csv/plan.html"
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · report-csv · round 1 of 2",
    ["Risk HIGH", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 1: 2 important · 0 nits, 2 answered in round 2",
     "2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"], "#ff8a80",
    ["2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"],
    "This draft is round 2\u0027s revision, after round 1\u0027s review, and is not reviewed yet."]' <<< "$HEADER_CHECK"
  # plan_rounds 0: round 1 of 2 and no findings; a LOW tier.
  sed -i.bak 's/^plan_rounds: 1$/plan_rounds: 0/' "$T/state.md"
  sed -i.bak 's/^- \*\*Risk tier:\*\* HIGH$/- **Risk tier:** LOW/' "$T/plan.md"
  grep -qx 'plan_rounds: 0' "$T/state.md"
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · report-csv · round 1 of 2",
    ["Risk LOW", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review none yet",
     "2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"], "#8fe39a",
    ["2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"], null]' <<< "$HEADER_CHECK"
  # plan_rounds 2, with no round-2 survivors: round 2 of 2, not voted yet; no ticket, so no coverage pill.
  sed -i.bak 's/^plan_rounds: 0$/plan_rounds: 2/' "$T/state.md"
  rm "$T/ticket.md"
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · report-csv · round 2 of 2",
    ["Risk LOW", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 2: not voted yet",
     "1 open question · 1 checks change → Decide"], "#8fe39a",
    ["1 open question · 1 checks change → Decide"], null]' <<< "$HEADER_CHECK"
  # plan_rounds 3: round 3, with no `of 2`; a tier no class names shows as written, in the text colour.
  sed -i.bak 's/^plan_rounds: 2$/plan_rounds: 3/' "$T/state.md"
  sed -i.bak 's/^- \*\*Risk tier:\*\* LOW$/- **Risk tier:** HIGH sr-only/' "$T/plan.md"
  grep -qx -- '- \*\*Risk tier:\*\* HIGH sr-only' "$T/plan.md"
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · report-csv · round 3",
    ["Risk HIGH sr-only", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 3: not voted yet",
     "1 open question · 1 checks change → Decide"], null,
    ["1 open question · 1 checks change → Decide"], null]' <<< "$HEADER_CHECK"
  # No open question: the Decide pill names only the checks change, never `0 open questions`.
  sed -i.bak 's/^- \*\*Decide:\*\* Ship the route behind a flag? (recommended: yes, off by default)$/- **Decide:** none/' "$T/plan.md"
  grep -qx -- '- \*\*Decide:\*\* none' "$T/plan.md"
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · report-csv · round 3",
    ["Risk HIGH sr-only", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 3: not voted yet",
     "1 checks change → Decide"], null, ["1 checks change → Decide"], null]' <<< "$HEADER_CHECK"
}

@test "the Review pill counts only the findings of its round that a pending revision answers" {
  needs_chrome
  needs_node
  # Round 1 also kept X9, which the round 2 Changes never name, and a finding with no ID line: of its four findings
  # the revision answers L1 and T2.
  cat >> "$T/plan-review/round-1/survivors.md" <<'MD'

[IMPORTANT] .tasks/report-csv/plan.md:27 — Pattern Category: Unanswered by the revision
Confidence: 80
ID: X9
Mechanism: the Changes never name this one.

[IMPORTANT] .tasks/report-csv/plan.md:28 — Pattern Category: No finding ID
Confidence: 80
Mechanism: this finding has no ID line.
MD
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · report-csv · round 1 of 2",
    ["Risk HIGH", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 1: 4 important · 0 nits, 2 answered in round 2",
     "2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"], "#ff8a80",
    ["2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"],
    "This draft is round 2\u0027s revision, after round 1\u0027s review, and is not reviewed yet."]' <<< "$HEADER_CHECK"
  # Round 2 reviewed with its own R7 open, and a round 3 revision answering round 1's L1: none of round 2's findings
  # is answered, so the pill gives no answered count.
  mkdir -p "$T/plan-review/round-2"
  cat > "$T/plan-review/round-2/survivors.md" <<'MD'
Summary: 1 IMPORTANT, 0 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/report-csv/plan.md:26 — Pattern Category: Round two finding
Confidence: 80
ID: R7
Mechanism: round 2 kept this one.
MD
  printf '\n## Changes in round 3\n- Step 2: the writer is named again (answers L1)\n' >> "$T/plan.md"
  "$BIN/quorum-state" --task "$SLUG" set plan_rounds 2
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · report-csv · round 2 of 2",
    ["Risk HIGH", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 2: 1 important · 0 nits",
     "2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"], "#ff8a80",
    ["2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"],
    "This draft is round 3\u0027s revision, after round 2\u0027s review, and is not reviewed yet."]' <<< "$HEADER_CHECK"
  # Round 2 found nothing: no answered count either.
  printf 'Summary: 0 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n' > "$T/plan-review/round-2/survivors.md"
  render
  [ "$status" -eq 0 ]
  probe "$HEADER_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["Implementation plan · report-csv · round 2 of 2",
    ["Risk HIGH", "Scope 4 steps · 8 files: 3 new, 2 deleted", "Review round 2: 0 important · 0 nits",
     "2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"], "#ff8a80",
    ["2 of 3 criteria mapped, 1 left out", "1 open question · 1 checks change → Decide"],
    "This draft is round 3\u0027s revision, after round 2\u0027s review, and is not reviewed yet."]' <<< "$HEADER_CHECK"
}

# APPROACH_JS: The plan's h2 and the callout after it.
heredoc APPROACH_JS <<'JS'
const plan = document.getElementById('plan')
const h2 = plan.querySelector(':scope > h2')
const box = plan.querySelector(':scope > div.callout.plain')
return {
  h2: h2 && { text: tx(h2), icon: h2.firstElementChild && h2.firstElementChild.getAttribute('data-icon'), iconColor: h2.firstElementChild && getComputedStyle(h2.firstElementChild).color },
  box: box && { text: tx(box), afterH2: box.previousElementSibling === h2, ...st(box, 'backgroundColor', 'borderTopLeftRadius', 'borderBottomRightRadius', 'borderTopColor', 'borderTopWidth', 'paddingTop', 'paddingLeft') },
  md: plan.querySelectorAll(':scope > div.md').length,
}
JS
APPROACH_JS="$PROBE_JS"$'\n'"$APPROACH_JS"

# APPROACH_CHECK: python for probe_py on APPROACH_JS's JSON, given the approach text as argv 2.
heredoc APPROACH_CHECK <<'PY'
h2, box = R["h2"], R["box"]
need(h2 is not None and h2["text"] == "The plan" and h2["icon"] == "map", "The plan heading %r" % h2)
need(hexof(h2["iconColor"]) == "#a3aab3", "heading icon colour %r" % h2)
need(box is not None and box["afterH2"], "no div.callout.plain right after The plan's h2: %r" % box)
need(box["text"] == sys.argv[2], "approach %r" % box["text"])
# A plain callout: the card #171a20, radius 10px, padded 16px 20px (mockup.html:94, :97), edged in #687488 for the
# mockup's #2a2f37 (rd.md requirement 17).
need((hexof(box["backgroundColor"]), box["borderTopLeftRadius"], box["borderBottomRightRadius"], box["paddingTop"], box["paddingLeft"]) == ("#171a20", "10px", "10px", "16px", "20px"), "callout %r" % box)
need((hexof(box["borderTopColor"]), box["borderTopWidth"]) == ("#687488", "1px"), "callout border %r" % box)
need(R["md"] == 0, "a bare div.md is still drawn in #plan")
print("ok")
PY

@test "the plan approach sits in a callout under its icon heading" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$APPROACH_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "Research's recommendation, the standard library's csv.writer. The export command replaces the unquoted writer in app/legacy_csv.py, then quotes every field; the tests and the README follow." <<< "$APPROACH_CHECK"
  # The section spacing (mockup.html:89, :221, :256, :283): The plan 32px under the header, its h2 16px above its
  # callout; Design 32px below, Build waves right under it; the matrix, Top risks, the rest and the history each 32px
  # below what comes before. Ready to approve, first in main, sits right under the header.
  probe "$SPACING_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["callout"] == "callout plain" and R["h2ToCallout"] == 16, "The plan h2 to its callout %r" % R)
need(R["margins"] == {"ready": "0px", "plan": "32px", "design": "32px", "waves": "0px", "criteria": "32px", "risks": "32px", "rest": "32px", "history": "32px"}, "section margins %r" % R["margins"])
need(all(g is not None and g >= 32 for g in R["above"].values()), "space above each section %r" % R["above"])
print("ok")
PY
  SLUG=report-csv PAGE="$WORK/.tasks/report-csv/plan.html"
  render
  [ "$status" -eq 0 ]
  probe "$APPROACH_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "Four steps: the route first, then the writer, the column names and the docs. approach-positive-control. The writer follows the docs. The wrapped line ends approach-continuation-control." <<< "$APPROACH_CHECK"
}

# SPACING_JS: the space under The plan's h2 to its callout, each section's top margin, and the space from the element
# before each later section to it, past a page anchor (span.page-top), which draws nothing.
heredoc SPACING_JS <<'JS'
const g = id => document.getElementById(id)
const before = e => { let p = e.previousElementSibling; while (p !== null && p.classList.contains('page-top')) p = p.previousElementSibling; return p }
const h2 = document.querySelector('#plan > h2'), call = h2 && h2.nextElementSibling
const gap = (a, b) => Math.round(b.getBoundingClientRect().top - a.getBoundingClientRect().bottom)
return { callout: call && call.className, h2ToCallout: call && gap(h2, call),
  margins: Object.fromEntries(['ready', 'plan', 'design', 'waves', 'criteria', 'risks', 'rest', 'history'].map(id => [id, g(id) && getComputedStyle(g(id)).marginTop])),
  above: Object.fromEntries(['criteria', 'risks', 'rest', 'history'].map(id => { const e = g(id), p = e && before(e); return [id, e && p && gap(p, e)] })) }
JS
SPACING_JS="$PROBE_JS"$'\n'"$SPACING_JS"

# TICKET_JS: the ticket card's facts, closed and then opened: its edge and grid, the closed row's h2, tags and link,
# and the opened row's meta line, summary and criteria.
heredoc TICKET_JS <<'JS'
const card = document.querySelector('#main > div.card.ticket-card')
if (card === null) return { card: null, ticket: document.getElementById('ticket') !== null }
const d = card.querySelector(':scope > details#ticket')
const sum = d && d.querySelector(':scope > summary')
const h2 = sum && sum.querySelector(':scope > h2')
const tid = h2 && h2.querySelector(':scope > span.tid'), tt = h2 && h2.querySelector(':scope > span.ttitle')
const a = card.querySelector(':scope > a.ticket-open')
const closed = { open: d && d.open, h2: tx(h2), tags: sum && [...sum.querySelectorAll(':scope > span.tag')].map(t => ({ cls: t.getAttribute('class'), text: tx(t), ...st(t, 'color', 'backgroundColor', 'borderTopColor') })) }
// The link focus ring, from its :focus-visible rule (a script focus in a probe does not match :focus-visible), with the
// colour resolved through a probe element.
const rule = [...document.styleSheets].flatMap(x => [...x.cssRules]).find(r => r.selectorText === '.ticket-card > .ticket-open:focus-visible')
let ring = null
if (rule !== undefined) {
  const q = document.body.appendChild(document.createElement('i'))
  q.style.setProperty('color', rule.style.outlineColor)
  ring = { outlineStyle: rule.style.outlineStyle, outlineWidth: rule.style.outlineWidth, outlineOffset: rule.style.outlineOffset, outlineColor: getComputedStyle(q).color }
  q.remove()
}
const ar = a && a.getBoundingClientRect(), dr = d && d.getBoundingClientRect(), sr = sum && sum.getBoundingClientRect()
if (d !== null) d.open = true
const body = d && d.querySelector(':scope > div.tbody')
const meta = body && body.querySelector(':scope > div.tmeta')
const ol = body && body.querySelector(':scope > ol.ac')
// Opened, the criteria list reaches the card's right padding edge, under the link, as the mockup's table does.
const cr = card.getBoundingClientRect(), olr = ol && ol.getBoundingClientRect()
const fullWidth = ol !== null && a !== null && olr.top >= a.getBoundingClientRect().bottom && Math.abs((cr.right - parseFloat(getComputedStyle(card).paddingRight) - parseFloat(getComputedStyle(card).borderRightWidth)) - olr.right) < 1.5
return {
  card: st(card, 'borderLeftWidth', 'borderLeftStyle', 'borderLeftColor', 'borderTopLeftRadius', 'display'),
  ticket: d !== null, firstIsLink: a !== null && card.firstElementChild === a, closed, fullWidth,
  tid: tid && { text: tx(tid), icon: tid.firstElementChild && tid.firstElementChild.getAttribute('data-icon'), ...st(tid, 'fontWeight', 'fontSize', 'fontFamily', 'color') },
  ttitle: tt && { text: tx(tt), ...st(tt, 'fontSize', 'fontWeight') },
  link: a && { text: tx(a), href: a.getAttribute('href'), rel: a.getAttribute('rel'), icon: a.lastElementChild && a.lastElementChild.getAttribute('data-icon'),
    topRight: ar.left >= sr.right && Math.abs(ar.right - dr.right) < 1.5 && ar.top < sr.bottom && ar.bottom > sr.top, ring,
    ...st(a, 'color', 'backgroundColor', 'borderTopLeftRadius', 'fontSize', 'fontWeight', 'textDecorationLine') },
  meta: meta && { text: tx(meta), code: tx(meta.querySelector('code')), first: meta.firstElementChild && { cls: meta.firstElementChild.getAttribute('class'), text: tx(meta.firstElementChild), ...st(meta.firstElementChild, 'color', 'backgroundColor') } },
  summary: body && (p => p && { text: p.textContent, ...st(p, 'whiteSpace') })(body.querySelector(':scope > p.summary')),
  ac: ol && { label: ol.getAttribute('aria-label'), rows: [...ol.children].map(li => {
    const n = li.querySelector(':scope > span.acn'), out = li.querySelector('.left-out')
    return { tag: li.localName, id: li.id, tabindex: li.getAttribute('tabindex'), acn: n && { text: tx(n), ...st(n, 'fontWeight', 'fontSize', 'fontFamily', 'color') },
      text: tx(li), links: [...li.querySelectorAll('a')].map(l => [l.getAttribute('class'), l.getAttribute('href'), tx(l)]),
      out: out && { text: tx(out), ...st(out, 'color') } }
  }) },
}
JS
TICKET_JS="$PROBE_JS"$'\n'"$TICKET_JS"

# TICKET_CHECK: python for probe_py on TICKET_JS's JSON, given as argv 2 on as JSON the h2's ID and title, the meta
# line, the summary, and each criterion's row text, links and left-out text (or None).
heredoc TICKET_CHECK <<'PY'
tid, title, meta, summary, rows = json.loads(sys.argv[2])
# The card: a 4px left edge in #8ab4f8 (mockup.html:180), radius 12px, a flow-root holding the floated link and the details.
c = R["card"]
need(c is not None and R["ticket"], "no div.card.ticket-card holding details#ticket in main")
need((c["borderLeftWidth"], c["borderLeftStyle"], hexof(c["borderLeftColor"]), c["borderTopLeftRadius"]) == ("4px", "solid", "#8ab4f8", "12px"), "card edge %r" % c)
need(R["fullWidth"], "the opened criteria list does not span the card under the link")
need(c["display"] == "flow-root", "card display %r" % c)
need(R["closed"]["open"] is False, "the ticket card starts open")
# The closed row: the h2 holds the tracker badge with its ticket icon, 600 13px mono in #8ab4f8 (mockup.html:182, :338),
# then the title, 17px 600 (mockup.html:183); then the blue status tag and the muted left-out count (rd.md requirement 2).
t = R["tid"]
need(t is not None and t["text"] == tid and t["icon"] == "ticket", "span.tid %r" % t)
need((t["fontWeight"], t["fontSize"], hexof(t["color"])) == ("600", "13px", "#8ab4f8") and "monospace" in t["fontFamily"], "span.tid style %r" % t)
tt = R["ttitle"]
need(tt is not None and tt["text"] == title and (tt["fontSize"], tt["fontWeight"]) == ("17px", "600"), "span.ttitle %r" % tt)
need(R["closed"]["h2"] == tid + " " + title, "the h2 reads %r" % R["closed"]["h2"])
tags = [(g["cls"], g["text"], hexof(g["color"]), hexof(g["backgroundColor"]), hexof(g["borderTopColor"])) for g in R["closed"]["tags"]]
# The blue tag #9cc3ff on #111b2a, edged #4574ba for the mockup's #2f4f7f; the plain tag muted on #1d2128, edged #687488
# for #2a2f37 (mockup.html:41-42, rd.md requirement 17).
need(tags == [("tag blue", "open", "#9cc3ff", "#111b2a", "#4574ba"), ("tag", "1 left out", "#a3aab3", "#1d2128", "#687488")], "closed row tags %r" % tags)
# The link: first in the card (so Tab reaches it before the summary), drawn top right, `Open in github` with the
# external icon, #0f1115 on #8ab4f8, radius 6px, 13px 600, no underline, a 2px #ffffff ring (mockup.html:184-185).
a = R["link"]
need(R["firstIsLink"] and a is not None, "the card doesn't start with a.ticket-open")
need((a["text"], a["icon"], a["rel"]) == ("Open in github", "external-link", "noopener noreferrer"), "link %r" % a)
need(a["topRight"], "the link is not at the top right of the card")
need((hexof(a["color"]), hexof(a["backgroundColor"]), a["borderTopLeftRadius"], a["fontSize"], a["fontWeight"], a["textDecorationLine"]) == ("#0f1115", "#8ab4f8", "6px", "13px", "600", "none"), "link style %r" % a)
r = a["ring"]
need(r is not None and (r["outlineStyle"], r["outlineWidth"], r["outlineOffset"], hexof(r["outlineColor"])) == ("solid", "2px", "2px", "#ffffff"), "link focus ring %r" % r)
# Opened: the amber priority tag then the snapshot line naming ticket.md (mockup.html:1067); the summary as pre-line
# text; an ol of AC rows, each li#ac-<n> focusable by script, `AC<n>` in muted 600 12px mono (mockup.html:190).
m = R["meta"]
need(m is not None and m["text"] == meta, "tmeta %r, want %r" % (m and m["text"], meta))
need(m["code"] == ".tasks/csv-export/ticket.md", "tmeta code %r" % m["code"])
f = m["first"]
need(f["cls"] == "tag amber" and (hexof(f["color"]), hexof(f["backgroundColor"])) == ("#f2cc8f", "#241d10"), "priority tag %r" % f)
s = R["summary"]
need(s is not None and s["text"] == summary and s["whiteSpace"] == "pre-line", "summary %r" % s)
ac = R["ac"]
need(ac is not None and ac["label"] == "Acceptance criteria", "no ol.ac named Acceptance criteria: %r" % ac)
need(len(ac["rows"]) == len(rows), "want %d AC rows, found %d" % (len(rows), len(ac["rows"])))
for n, (got, (text, links, out)) in enumerate(zip(ac["rows"], rows), 1):
    need((got["tag"], got["id"], got["tabindex"]) == ("li", "ac-%d" % n, "-1"), "AC%d row %r" % (n, got))
    acn = got["acn"]
    need(acn["text"] == "AC%d" % n and (acn["fontWeight"], acn["fontSize"], hexof(acn["color"])) == ("600", "12px", "#a3aab3") and "monospace" in acn["fontFamily"], "AC%d label %r" % (n, acn))
    need(got["text"] == text, "AC%d reads %r, want %r" % (n, got["text"], text))
    need(got["links"] == [["tag", "#req-%s" % q, "R%s" % q] for q in links], "AC%d links %r" % (n, got["links"]))
    if out is None:
        need(got["out"] is None, "AC%d is marked left out" % n)
    else:
        # Left out: muted #a3aab3 with its reason, never red (rd.md requirement 2).
        need(got["out"] is not None and got["out"]["text"] == out and hexof(got["out"]["color"]) == "#a3aab3", "AC%d left out %r" % (n, got["out"]))
print("ok")
PY

@test "the ticket card row has a tracker badge a status pill and an open button" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$TICKET_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["github · acme/sales-report#12", "Export the sales rows as CSV",
    "P2 priority Snapshot from 2026-11-07 · .tasks/csv-export/ticket.md · the live ticket may have changed",
    "People copy numbers out of the summary table by hand. A CSV export would let them open the rows in a spreadsheet.",
    [["AC1 `report.py export` prints the rows as CSV with a header row R1 R3", ["1", "3"], null],
     ["AC2 A customer name with a comma stays one column R2", ["2"], null],
     ["AC3 The export runs every night on its own left out · a nightly run is a scheduler'"'"'s job, not the CLI'"'"'s; SALES-15", [],
      "left out · a nightly run is a scheduler'"'"'s job, not the CLI'"'"'s; SALES-15"]]]' <<< "$TICKET_CHECK"
  # Requirement tokens as bin/quorum-validate accepts them: 3a and 3b are requirement 3, linked once to its matrix row
  # as R3, and 9, which no requirement holds, is R9 as text with no link to a row that isn't there.
  sed -i.bak -e 's/^- AC1 → 1, 3$/- AC1 → 1, 3a, 3b/' -e 's/^- AC2 → 2$/- AC2 → 2, 9/' "$T/rd.md"
  grep -qx -- '- AC1 → 1, 3a, 3b' "$T/rd.md" && grep -qx -- '- AC2 → 2, 9' "$T/rd.md"
  render
  [ "$status" -eq 0 ]
  probe "$TICKET_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
rows = R["ac"]["rows"]
need([(r["text"], r["links"]) for r in rows[:2]] == [
    ("AC1 `report.py export` prints the rows as CSV with a header row R1 R3", [["tag", "#req-1", "R1"], ["tag", "#req-3", "R3"]]),
    ("AC2 A customer name with a comma stays one column R2 R9", [["tag", "#req-2", "R2"]])], "AC rows with requirement tokens %r" % rows[:2])
print("ok")
PY
  # The showcase's longer title and status: the summary narrows beside the link and never runs under it, and the
  # opened criteria list still spans the card.
  use_showcase
  render
  [ "$status" -eq 0 ]
  probe "$TICKET_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["link"] is not None and R["link"]["topRight"] and R["fullWidth"], "the showcase ticket card %r" % {k: R[k] for k in ("link", "fullWidth")})
print("ok")
PY
  # render-plan with no ticket: no card and no #ticket.
  SLUG=report-csv T="$WORK/.tasks/report-csv" PAGE="$WORK/.tasks/report-csv/plan.html"
  rm "$T/ticket.md"
  render
  [ "$status" -eq 0 ]
  probe "$TICKET_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R == {"card": None, "ticket": False}, "a ticket card with no ticket.md: %r" % R)
print("ok")
PY
}

# NAV_JS: the nav card, each group label and its list (links with their icons, or the kinds legend), the steps
# sub-list, the marked link and an unmarked one, and the order of the nav's children.
heredoc NAV_JS <<'JS'
const nav = document.querySelector('nav[aria-label="Plan sections"]')
const ic = e => (e === null ? null : e.getAttribute('data-icon'))
const linkOf = a => [a.getAttribute('href'), tx(a), ic(a.querySelector(':scope > [data-icon]')), document.getElementById(a.getAttribute('href').slice(1)) !== null]
const plain = a => a && st(a, 'borderLeftWidth', 'borderLeftStyle', 'borderLeftColor', 'backgroundColor', 'color', 'paddingTop', 'paddingLeft', 'borderTopRightRadius', 'borderTopLeftRadius', 'textDecorationLine', 'display')
return {
  card: st(nav, 'backgroundColor', 'borderTopLeftRadius', 'borderBottomRightRadius', 'borderTopColor', 'borderTopWidth', 'paddingTop', 'paddingLeft', 'fontSize'),
  order: [...nav.children].map(e => e.localName + (e.className ? '.' + e.className.split(' ').join('.') : '')),
  groups: [...nav.querySelectorAll(':scope > p.lbl')].map(p => {
    const ul = p.nextElementSibling
    const lg = ul !== null && ul.classList.contains('lg')
    return { id: p.id, text: tx(p), ...st(p, 'fontSize', 'textTransform', 'letterSpacing', 'color'),
      list: ul && ul.localName, labelledBy: ul && ul.getAttribute('aria-labelledby'),
      links: lg ? null : [...ul.querySelectorAll(':scope > li > a')].map(linkOf),
      kinds: lg ? [...ul.querySelectorAll(':scope > li')].map(li => { const i = li.querySelector('[data-icon]')
        return [tx(li), ic(i), i && getComputedStyle(i).color, li.querySelector('a') !== null, getComputedStyle(li).color] }) : null }
  }),
  subIn: [...nav.querySelectorAll('ul.sub')].map(u => u.parentElement.querySelector(':scope > a').getAttribute('href')),
  sub: [...nav.querySelectorAll('ul.sub > li > a')].map(a => {
    const kn = a.querySelector(':scope > span.kn'), t = a.querySelector(':scope > span.st')
    return { href: a.getAttribute('href'), text: tx(a), kn: tx(kn), knCls: kn && kn.className, knColor: kn && getComputedStyle(kn).color, knWeight: kn && getComputedStyle(kn).fontWeight,
      title: t && t.textContent, titleKids: t && t.children.length, fontSize: getComputedStyle(a).fontSize, grid: getComputedStyle(a).gridTemplateColumns.split(' ').length,
      kinds: [...a.querySelectorAll(':scope > span.kinds > span.kind')].map(k => [k.className, ic(k.querySelector('[data-icon]')), tx(k.querySelector('.sr-only')), getComputedStyle(k.querySelector('[data-icon]')).color]) }
  }),
  current: [...nav.querySelectorAll('a[aria-current="true"]')].map(a => { const i = a.querySelector('[data-icon]'); return [a.getAttribute('href'), plain(a), i && getComputedStyle(i).color] }),
  other: plain(nav.querySelector('a[href="#design"]')),
  buttons: [...nav.querySelectorAll(':scope > .nav-buttons > button')].map(b => tx(b)),
  status: (s => s && [s.parentElement.localName, s.closest('nav') !== null])(document.getElementById('fold-status')),
}
JS
NAV_JS="$PROBE_JS"$'\n'"$NAV_JS"

# NAV_CHECK: python for probe_py on NAV_JS JSON, given the groups as JSON in argv 2: each [label, [[href, text,
# icon], ...]], the kinds legend as [label, [[name, icon, kind colour], ...]], and in argv 3 the steps sub-list as
# [[href, number, class, colour, title, [[class, icon, name], ...]], ...].
heredoc NAV_CHECK <<'PY'
want, sub = json.loads(sys.argv[2]), json.loads(sys.argv[3])
# A card (mockup.html:241): the card #171a20, radius 12px, padded 14px 8px, 14px text, edged in #687488 for the
# mockup #2a2f37 (rd.md requirement 17).
c = R["card"]
need((hexof(c["backgroundColor"]), c["borderTopLeftRadius"], c["borderBottomRightRadius"], c["paddingTop"], c["paddingLeft"], c["fontSize"]) == ("#171a20", "12px", "12px", "14px", "8px", "14px"), "nav card %r" % c)
need((hexof(c["borderTopColor"]), c["borderTopWidth"]) == ("#687488", "1px"), "nav card border %r" % c)
got = []
for g in R["groups"]:
    # Each label uppercase 11.5px, .07em apart, muted (mockup.html:243), naming the list after it.
    need((g["fontSize"], g["textTransform"], g["letterSpacing"], hexof(g["color"])) == ("11.5px", "uppercase", "0.805px", "#a3aab3"), "label %r" % g)
    need(g["id"] and g["list"] == "ul" and g["labelledBy"] == g["id"], "label %r does not name the list after it" % g)
    if g["kinds"] is None:
        need(all(l[3] for l in g["links"]), "a link to an absent target in %r" % g)
        got.append([g["text"], [l[:3] for l in g["links"]]])
    else:
        # Kinds of work: each kind as text, not a link, muted, its icon in its colour.
        need(not [k for k in g["kinds"] if k[3] or hexof(k[4]) != "#a3aab3"], "a kind is a link or not muted: %r" % g["kinds"])
        got.append([g["text"], [[k[0], k[1], hexof(k[2])] for k in g["kinds"]]])
need(got == want, "nav groups %r" % got)
kinds = [g for g in R["groups"] if g["kinds"] is not None]
lists = [o for o in R["order"] if o.startswith("ul")]
need(R["order"][:2 * len(want)] == [x for g in want for x in (("p.lbl.kinds-lbl", "ul.lg") if g[0] == "Kinds of work" else ("p.lbl", "ul"))], "nav children %r" % R["order"])
need(R["order"][2 * len(want):] == ["div.nav-buttons"] and R["buttons"] == ["Expand all", "Collapse all"], "after the groups %r, buttons %r" % (R["order"], R["buttons"]))
# The fold status line is a child of body outside both navs, so it is heard at every width.
need(R["status"] == ["body", False], "the fold status line sits in %r" % R["status"])
# The steps sub-list under the Steps link: the number in its first kind colour, bold; the whole title; the kind icons
# with their names; 13px in three grid columns (mockup.html:247-248).
need(R["subIn"] == ["#steps"], "the sub-list sits under %r" % R["subIn"])
rows = [[s["href"], s["kn"], s["knCls"], hexof(s["knColor"]), s["title"], [k[:3] for k in s["kinds"]]] for s in R["sub"]]
need(rows == sub, "steps sub-list %r" % rows)
need(not [s for s in R["sub"] if s["titleKids"] != 0 or s["knWeight"] != "700" or s["fontSize"] != "13px" or s["grid"] != 3], "a step link %r" % R["sub"])
KIND = {"k-s1": "#c58af9", "k-s3": "#56b6c2", "k-s6": "#f78c6c", "k-s5": "#e8b04b", "k-s9": "#9aa4ae", "k-s4": "#7ee787", "k-other": "#b0b7c3"}
need(not [s for s in R["sub"] for k in s["kinds"] if hexof(k[3]) != KIND[k[0].split()[-1]]], "a step kind icon not in its colour %r" % R["sub"])
# The current link on load is Overview: a 2px #8ab4f8 left border on the card2 #1d2128, text #e6e8eb and its icon in
# the link colour (mockup.html:244-246, :345); another link keeps a transparent 2px border, muted, unfilled.
need(len(R["current"]) == 1 and R["current"][0][0] == "#top", "current %r" % R["current"])
cur = R["current"][0][1]
need((cur["borderLeftWidth"], cur["borderLeftStyle"], hexof(cur["borderLeftColor"]), hexof(cur["backgroundColor"]), hexof(cur["color"]), hexof(R["current"][0][2]))
     == ("2px", "solid", "#8ab4f8", "#1d2128", "#e6e8eb", "#8ab4f8"), "the current link %r" % R["current"])
o = R["other"]
need((o["borderLeftWidth"], o["borderLeftStyle"], hexof(o["borderLeftColor"]), hexof(o["backgroundColor"]), hexof(o["color"])) == ("2px", "solid", "transparent", "transparent", "#a3aab3"), "a link not current %r" % o)
need((o["paddingTop"], o["paddingLeft"], o["borderTopLeftRadius"], o["borderTopRightRadius"], o["textDecorationLine"], o["display"]) == ("4px", "10px", "0px", "6px", "none", "block"), "a link %r" % o)
print("ok")
PY

@test "the nav is grouped why plan review detail with a kinds of work legend" {
  needs_chrome
  needs_node
  # The demo: every section, with a ticket; kinds backend, tests (k-s4) and docs.
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$NAV_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '[["Why", [["#top", "Overview", "house"], ["#ready", "Ready to approve", "circle-question-mark"], ["#ticket", "Ticket", "ticket"]]],
    ["Plan", [["#plan", "The plan", "map"], ["#design", "Design", "layers"], ["#waves", "Build waves", "git-branch"],
      ["#steps", "Steps", "list-checks"], ["#criteria", "Criteria → steps", "grid-3x3"]]],
    ["Review", [["#risks", "Top risks", "triangle-alert"]]],
    ["Detail", [["#rest", "The rest of the plan", "file-text"], ["#history", "Plan history", "history"]]],
    ["Kinds of work", [["backend", "server", "#56b6c2"], ["tests", "flask-conical", "#7ee787"], ["docs", "book", "#9aa4ae"]]]]' \
    '[["#step-1", "1", "kn k-s3", "#56b6c2", "Replace the legacy writer with an export command", [["kind k-s3", "server", "backend"]]],
      ["#step-2", "2", "kn k-s3", "#56b6c2", "Quote every field", [["kind k-s3", "server", "backend"]]],
      ["#step-3", "3", "kn k-s4", "#7ee787", "Tests for quoting and the empty file", [["kind k-s4", "flask-conical", "tests"]]],
      ["#step-4", "4", "kn k-s9", "#9aa4ae", "The README names export", [["kind k-s9", "book", "docs"]]]]' <<< "$NAV_CHECK"
  # The visuals fixture: a two-kind step numbered in its first kind with both icons; no Top risks, so no Review group,
  # and six kinds.
  use_visuals
  render
  [ "$status" -eq 0 ]
  probe "$NAV_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
groups = [g["text"] for g in R["groups"]]
need("Review" not in groups and groups[:2] == ["Why", "Plan"] and groups[-1] == "Kinds of work", "visuals groups %r" % groups)
k = [x[0] for x in R["groups"][-1]["kinds"]]
need(k == ["frontend", "backend", "data", "ci", "docs", "other"], "visuals kinds %r" % k)
s1 = R["sub"][0]
need((s1["kn"], s1["knCls"], [x[:3] for x in s1["kinds"]]) == ("1", "kn k-s1", [["kind k-s1", "monitor", "frontend"], ["kind k-s3", "server", "backend"]]), "step 1 %r" % s1)
print("ok")
PY
  # render-plan with no ticket: Why holds Overview and Ready to approve.
  SLUG=report-csv T="$WORK/.tasks/report-csv" PAGE="$WORK/.tasks/report-csv/plan.html"
  rm "$T/ticket.md"
  render
  [ "$status" -eq 0 ]
  probe "$NAV_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
g = R["groups"][0]
need((g["text"], [l[:3] for l in g["links"]]) == ("Why", [["#top", "Overview", "house"], ["#ready", "Ready to approve", "circle-question-mark"]]), "Why with no ticket %r" % g)
need(not [l for x in R["groups"] if x["links"] for l in x["links"] if l[0] == "#ticket"], "a Ticket link with no ticket")
print("ok")
PY
}

# FLOW_JS: the How it works chart's facts: the p.subh heading and the chart card before and around its region, the
# svg's sizing, each box's and stripe's paint, its name's lines (each tspan's text and baseline) and the name's box,
# each mark line's text, baseline and box, each arrow's path, stroke, arrowhead marker fill, source box and label pill
# (the k-th labelled arrow's is the k-th g.label-pill: its title, its text elements and the boxes its rect overlaps),
# each lane's band, stripe and name, and the legend.
heredoc FLOW_JS <<'JS'
const svg = document.getElementById('flow-chart')
if (svg === null) return { svg: null }
const region = svg.parentElement, card = region.parentElement, subh = card.previousElementSibling
const bb = e => { const b = e.getBBox(); return { x: b.x, y: b.y, width: b.width, height: b.height } }
const over = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
const nodes = [...svg.querySelectorAll('g.node')].map(g => {
  const box = g.querySelector(':scope > rect.box'), stripe = g.querySelector(':scope > rect.stripe'), name = g.querySelector(':scope > text.name')
  return { name: tx(name), cls: g.getAttribute('class'), bb: bb(box),
    nameLines: [...name.querySelectorAll(':scope > tspan')].map(t => ({ text: tx(t), y: Number(t.getAttribute('y')) })), nameBB: bb(name),
    marks: [...g.querySelectorAll(':scope > text.mark')].map(t => ({ text: tx(t), y: Number(t.getAttribute('y')), bb: bb(t) })),
    box: { rx: box.getAttribute('rx'), ...st(box, 'fill', 'stroke', 'strokeWidth', 'strokeDasharray') },
    stripe: stripe && { width: stripe.getAttribute('width'), height: Number(stripe.getAttribute('height')), ...st(stripe, 'fill') } }
})
const pills = [...svg.querySelectorAll('g.label-pill')]
let labelled = 0
const edges = [...svg.querySelectorAll('g.edge')].map(g => {
  const p = g.querySelector(':scope > path'), m = /^url\(#(.+)\)$/.exec(p.getAttribute('marker-end') ?? '')
  const head = m && svg.querySelector(`marker[id="${m[1]}"] > path`)
  const pill = g.classList.contains('labelled') ? pills[labelled++] ?? null : null
  const d = p.getAttribute('d'), [sx, sy] = d.split(' ').slice(1, 3).map(Number)
  const from = nodes.find(n => n.bb.x + n.bb.width === sx && n.bb.y < sy && sy < n.bb.y + n.bb.height)
  const r = pill && pill.querySelector(':scope > rect'), texts = pill ? [...pill.querySelectorAll(':scope > text')] : []
  return { d, cross: g.classList.contains('cross'), from: from === undefined ? null : from.name, ...st(p, 'stroke', 'fill', 'strokeWidth'),
    head: head && st(head, 'fill').fill,
    label: pill && { title: tx(pill.querySelector(':scope > title')), text: tx(texts[0]), texts: texts.length, fontSize: st(texts[0], 'fontSize').fontSize,
      crosses: nodes.filter(n => over(bb(r), n.bb)).map(n => n.name) } }
})
const lanes = [...svg.querySelectorAll('g.lane')].map(g => {
  const band = g.querySelector(':scope > rect.band'), stripe = g.querySelector(':scope > rect.stripe'), name = g.querySelector(':scope > text.lane-name')
  return { name: tx(name), nameFill: st(name, 'fill').fill, band: st(band, 'fill').fill,
    stripe: stripe && { width: stripe.getAttribute('width'), ...st(stripe, 'fill') } }
})
const legend = card.querySelector(':scope > ul.legend')
const ic = e => e && e.querySelector('[data-icon]')
return {
  svg: { viewBox: svg.getAttribute('viewBox'), width: Number(svg.getAttribute('width')), drawn: svg.getBoundingClientRect().width,
    ...st(svg, 'minWidth', 'maxWidth') },
  region: { role: region.getAttribute('role'), tabindex: region.getAttribute('tabindex'), label: region.getAttribute('aria-label'),
    cls: region.getAttribute('class'), scrolls: region.scrollWidth > region.clientWidth },
  card: { cls: card.getAttribute('class'), ...st(card, 'backgroundColor', 'borderTopLeftRadius', 'paddingTop', 'paddingLeft') },
  subh: subh && { tag: subh.localName, cls: subh.getAttribute('class'), text: tx(subh), icon: ic(subh) && ic(subh).getAttribute('data-icon'),
    ...st(subh, 'textTransform', 'color', 'fontWeight') },
  nodes, edges, lanes, pills: pills.length, labelled,
  legend: legend && [...legend.children].map(li => ({ text: tx(li), icon: ic(li) && ic(li).getAttribute('data-icon'), iconColor: ic(li) && getComputedStyle(ic(li)).color })),
}
JS
FLOW_JS="$PROBE_JS"$'\n'"$FLOW_JS"

# FLOW_CHECK: python for probe_py on FLOW_JS's JSON, given the chart's line pitch (CH_LINE) as argv 2: the parts every
# How it works chart shares (rd.md requirement 5).
# CH_LINE: the chart's line pitch, CH.line in plan-page.js.
CH_LINE=$(sed -n 's/^const CH = Object.freeze({.* line: \([0-9][0-9]*\),.*/\1/p' "$TEMPLATES/plan-page.js")
heredoc FLOW_CHECK <<'PY'
line = float(sys.argv[2])
KIND = {"k-s1": "#c58af9", "k-s2": "#7aa2f7", "k-s3": "#56b6c2", "k-s6": "#f78c6c", "k-other": "#b0b7c3"}
need(R.get("svg") is not None, "no svg#flow-chart")
# A muted uppercase heading with the workflow icon, then the chart card: card background, radius 12px, padding 16px
# (mockup.html:118, :281, :1079).
h = R["subh"]
need(h is not None and (h["tag"], h["cls"], h["text"], h["icon"]) == ("p", "subh", "How it works", "workflow"), "the heading before the card %r" % h)
need((h["textTransform"], hexof(h["color"]), h["fontWeight"]) == ("uppercase", "#a3aab3", "600"), "p.subh style %r" % h)
c = R["card"]
need(c["cls"] == "chart-card" and (hexof(c["backgroundColor"]), c["borderTopLeftRadius"], c["paddingTop"], c["paddingLeft"]) == ("#171a20", "12px", "16px", "16px"), "the chart card %r" % c)
r = R["region"]
need((r["role"], r["tabindex"], r["label"], r["cls"]) == ("region", "0", "How it works, chart", "scroll"), "the chart's region %r" % r)
s = R["svg"]
need(s["viewBox"] == "0 0 %d " % s["width"] + s["viewBox"].split()[-1], "viewBox %r for width %r" % (s["viewBox"], s["width"]))
need(s["maxWidth"] == "100%" and s["minWidth"] == "%dpx" % int(0.5 * s["width"] + 0.5), "the svg's sizing %r" % s)
# Each box filled #1d2128 and edged 1.5px in its kind colour, rx 10, with a 6px stripe in that colour (mockup.html:1004-1005).
for n in R["nodes"]:
    b, st = n["box"], n["stripe"]
    kind = [k for k in KIND if k in n["cls"].split()]
    need(len(kind) == 1, "%s: classes %r" % (n["name"], n["cls"]))
    col = KIND[kind[0]]
    need((hexof(b["fill"]), hexof(b["stroke"]), b["strokeWidth"], b["rx"]) == ("#1d2128", col, "1.5px", "10"), "%s's box %r" % (n["name"], b))
    need(st is not None and st["width"] == "6" and hexof(st["fill"]) == col and st["height"] == n["bb"]["height"] - 2, "%s's stripe %r" % (n["name"], st))
    need(b["strokeDasharray"] == ("5px, 4px" if "existing" in n["cls"].split() else "none"), "%s's dashes %r" % (n["name"], b["strokeDasharray"]))
    # The name a tspan per wrapped line, each the line pitch below the last, each mark line below its last one and
    # inside the box.
    ys = [t["y"] for t in n["nameLines"]]
    need(ys and " ".join(t["text"] for t in n["nameLines"]) == n["name"] and all(b2 - a2 == line for a2, b2 in zip(ys, ys[1:])), "the name lines of %s %r, not %r apart" % (n["name"], n["nameLines"], line))
    nb, bx = n["nameBB"], n["bb"]
    for m in n["marks"]:
        mb = m["bb"]
        need(m["y"] > ys[-1] and mb["y"] >= nb["y"] + nb["height"] - 1, "a mark of %s, %r, is not below its name %r" % (n["name"], m, n["nameLines"]))
        need(bx["x"] <= mb["x"] and mb["x"] + mb["width"] <= bx["x"] + bx["width"] and bx["y"] <= mb["y"] and mb["y"] + mb["height"] <= bx["y"] + bx["height"], "a mark of %s, %r, is outside its box %r" % (n["name"], m, bx))
# Each arrow a path of integers and halves with a cubic, from a box, grey at 1.6px within a lane and light at 2px
# across lanes, its arrowhead marker filled to match; its label one line of 11px text in a pill that overlaps no box.
need(R["pills"] == R["labelled"], "%d pills for %d labelled arrows" % (R["pills"], R["labelled"]))
for e in R["edges"]:
    need(re.fullmatch(PATH_RE, e["d"]) and " C " in e["d"], "an arrow that is not a path of integers and halves with a curve: %r" % e["d"])
    want = ("#d7dce2", "2px") if e["cross"] else ("#7d8590", "1.6px")
    need(e["from"] is not None and e["head"] is not None and (hexof(e["stroke"]), e["strokeWidth"], e["fill"], hexof(e["head"])) == (want[0], want[1], "none", want[0]), "arrow %r: %r" % (e["d"], e))
    l = e["label"]
    if l is not None:
        need(l["fontSize"] == "11px" and l["texts"] == 1, "label %r" % l)
        need(l["crosses"] == [], "the label %r overlaps %r" % (l["text"], l["crosses"]))
# Lane bands alternate #1a1e24 and #15181d, each with a 4px stripe and its capitalised name in its kind colour, each
# fixture's lanes in their kinds' home slots.
for i, ln in enumerate(R["lanes"]):
    col = KIND[{"frontend": "k-s1", "backend": "k-s3", "data": "k-s6"}.get(ln["name"].lower(), "k-other")]
    need(hexof(ln["band"]) == ("#1a1e24", "#15181d")[i % 2], "lane %s's band %r" % (ln["name"], ln["band"]))
    need(ln["stripe"] is not None and ln["stripe"]["width"] == "4" and hexof(ln["stripe"]["fill"]) == col and hexof(ln["nameFill"]) == col, "lane %r" % ln)
PY
FLOW_CHECK="$PATH_PY"$'\n'"$FLOW_CHECK"

@test "the how it works chart has kind coloured boxes curved arrows lanes and a legend and fits its column" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$FLOW_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$CH_LINE" <<PY
$FLOW_CHECK
need([n["name"] for n in R["nodes"]] == ["shell", "export command", "spreadsheet", "sales data", "csv writer"], "boxes %r" % [n["name"] for n in R["nodes"]])
# A name over 12 characters wraps at 12, a tspan per line; each box has its new or existing mark.
need([[t["text"] for t in n["nameLines"]] for n in R["nodes"]] == [["shell"], ["export", "command"], ["spreadsheet"], ["sales data"], ["csv writer"]], "box name lines %r" % [n["nameLines"] for n in R["nodes"]])
need(all(len(n["marks"]) == 1 for n in R["nodes"]), "box marks %r" % [n["marks"] for n in R["nodes"]])
need([n["cls"] for n in R["nodes"]] == ["node k-s1 existing", "node k-s3", "node k-s1 existing", "node k-s6 existing", "node k-s3 existing"], "box classes %r" % [n["cls"] for n in R["nodes"]])
need([(e["from"], e["label"]["title"], e["label"]["text"]) for e in R["edges"]] == [("shell", "report.py export", "report.py export"),
     ("spreadsheet", "GET /export.csv while report.py export --serve runs", "GET /export.csv while…"),
     ("export command", "load(DATA_FILE)", "load(DATA_FILE)"), ("export command", "quotes every field", "quotes every field")],
     "arrows %r" % [(e["from"], e["label"]) for e in R["edges"]])
need([l["name"] for l in R["lanes"]] == ["Frontend", "Backend", "Data"], "lanes %r" % [l["name"] for l in R["lanes"]])
need([(l["text"], l["icon"], hexof(l["iconColor"]) if l["iconColor"] else None) for l in R["legend"]] == [("Frontend", "monitor", "#c58af9"),
     ("Backend", "server", "#56b6c2"), ("Data", "database", "#f78c6c"), ("dashed = existing code", None, None),
     ("lighter arrow = crosses lanes", None, None)], "legend %r" % R["legend"])
# At 1440 the demo's chart fits its column: drawn narrower than its width, no narrower than half, with no scroll.
s = R["svg"]
need(0.5 * s["width"] - 0.5 <= s["drawn"] <= s["width"] and not R["region"]["scrolls"], "the chart at 1440: %r, scrolls %r" % (s, R["region"]["scrolls"]))
print("ok")
PY
  # Design's heading (mockup.html:1078, :333): the layers icon, muted at 18px 8px before the title, then a count
  # naming its parts; the Parts and Flow lists after the chart stay in the DOM but are hidden on screen.
  probe "$HEADS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" design "how it works · the frontend ↔ backend contract" layers <<< "$HEADS_CHECK"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need([l["id"] for l in R["design"]["lists"]] == ["parts-label", "", "flow-label", ""] and all(l["text"] for l in R["design"]["lists"]), "the Parts and Flow lists %r" % R["design"]["lists"])
print("ok")
PY
  # The showcase's six-column Flow, the mockup's own, fits its column at 1440 too, its box names wrapped.
  use_showcase
  render
  [ "$status" -eq 0 ]
  probe "$CHART_FIT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" flow-chart <<< "$CHART_FIT_CHECK"
  # With no Contract, Design's count reads only `how it works`.
  python3 - "$T/plan.md" <<'PY'
import re, sys
plan = open(sys.argv[1], encoding="utf-8").read()
new, k = re.subn(r"^## Contract\n.*?(?=^## )", "", plan, flags=re.S | re.M)
assert k == 1
open(sys.argv[1], "w", encoding="utf-8").write(new)
PY
  render
  [ "$status" -eq 0 ]
  probe "$HEADS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" design "how it works" layers <<< "$HEADS_CHECK"
  # An eight-column Flow is drawn at its 50% floor and scrolls in its named, focusable region.
  use_eight_stage
  render
  [ "$status" -eq 0 ]
  probe "$FLOW_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$CH_LINE" <<PY
$FLOW_CHECK
need([n["name"] for n in R["nodes"]] == ["stage %d" % n for n in range(1, 9)], "boxes %r" % [n["name"] for n in R["nodes"]])
need([l["name"] for l in R["lanes"]] == ["Backend"], "lanes %r" % [l["name"] for l in R["lanes"]])
# All in one lane, no arrow crosses lanes, so the legend has no lighter-arrow item.
need([l["text"] for l in R["legend"]] == ["Backend", "dashed = existing code"], "legend %r" % R["legend"])
s = R["svg"]
need(abs(s["drawn"] - int(0.5 * s["width"] + 0.5)) <= 0.5 and R["region"]["scrolls"], "the wide chart: %r, scrolls %r" % (s, R["region"]["scrolls"]))
print("ok")
PY
}

# CHART_FIT_JS: each chart's drawn width against its viewBox width and its region's, and whether the region scrolls.
heredoc CHART_FIT_JS <<'JS'
return Object.fromEntries(['flow-chart', 'waves-chart'].map(id => { const s = document.getElementById(id), r = s && s.parentElement
  return [id, s && { width: Number(s.getAttribute('width')), drawn: s.getBoundingClientRect().width, region: r.clientWidth, scrolls: r.scrollWidth > r.clientWidth }] }))
JS

# CHART_FIT_CHECK: python for probe_py on CHART_FIT_JS's JSON: the chart named in argv 2 fits its column at 1440,
# scaled to no less than half its width, with nothing to scroll.
heredoc CHART_FIT_CHECK <<'PY'
c = R[sys.argv[2]]
need(c is not None and 0.5 * c["width"] - 0.5 <= c["drawn"] <= c["region"] + 0.5 and not c["scrolls"], "%s at 1440: %r" % (sys.argv[2], c))
print("ok")
PY

# ARROWS_JS: each chart, by id: its boxes (name and geometry), its arrows (path, class, marker-end and computed stroke)
# with the marker each names (its attributes, its path and that path's fill), and its label pills (title, rect
# attributes and colours, each text element with its position, colour, size and weight), with the number of b elements
# anywhere in it.
heredoc ARROWS_JS <<'JS'
const at = (e, ...names) => Object.fromEntries(names.map(n => [n, e.getAttribute(n)]))
return Object.fromEntries([...document.querySelectorAll('svg.chart')].map(svg => [svg.id, {
  boxes: [...svg.querySelectorAll('g.node')].map(g => ({ name: tx(g.querySelector(':scope > text.name')),
    ...Object.fromEntries(Object.entries(at(g.querySelector(':scope > rect.box'), 'x', 'y', 'width', 'height')).map(([k, v]) => [k, Number(v)])) })),
  edges: [...svg.querySelectorAll('g.edge')].map(g => {
    const p = g.querySelector(':scope > path'), m = /^url\(#(.+)\)$/.exec(p.getAttribute('marker-end') ?? '')
    const mk = m && svg.querySelector(`marker[id="${m[1]}"]`), mp = mk && mk.querySelector(':scope > path')
    return { d: p.getAttribute('d'), cls: g.getAttribute('class'), ...st(p, 'stroke', 'strokeWidth', 'strokeLinecap', 'fill'),
      marker: mk && { ...at(mk, 'viewBox', 'refX', 'refY', 'markerWidth', 'markerHeight', 'orient'), d: mp && mp.getAttribute('d'), fill: mp && st(mp, 'fill').fill } }
  }),
  pills: [...svg.querySelectorAll('g.label-pill')].map(g => {
    const r = g.querySelector(':scope > rect')
    return { cls: g.getAttribute('class'), title: g.querySelector(':scope > title')?.textContent ?? null,
      rect: r && { ...at(r, 'x', 'y', 'width', 'height', 'rx'), ...st(r, 'fill', 'stroke') },
      texts: [...g.querySelectorAll(':scope > text')].map(t => ({ text: t.textContent, ...at(t, 'x', 'y'), ...st(t, 'fill', 'fontSize', 'fontWeight') })) }
  }),
  b: svg.querySelectorAll('b').length,
}]))
JS
ARROWS_JS="$PROBE_JS"$'\n'"$ARROWS_JS"

@test "chart arrows are neutral strokes with marker heads grey within a lane and light across" {
  needs_chrome
  needs_node
  for fixture in use_demo use_visuals; do
    "$fixture"
    render
    [ "$status" -eq 0 ]
    probe "$ARROWS_JS" > "$BATS_TEST_TMPDIR/p.json"
    probe_py "$BATS_TEST_TMPDIR/p.json" "$fixture" <<PY
$PATH_PY
# Each part's lane, from the fixture's Flow.
LANE = {"use_demo": {"shell": "frontend", "export command": "backend", "spreadsheet": "frontend", "sales data": "data", "csv writer": "backend"},
        "use_visuals": {"web form": "frontend", "export api": "backend", "job queue": "data", "audit log": "data", "mailer": "client", "inbox": ""}}[sys.argv[2]]
KINDS = {"#c58af9", "#7aa2f7", "#56b6c2", "#7ee787", "#e8b04b", "#f78c6c", "#ff7eb6", "#d4b483", "#9aa4ae", "#c3e88d", "#b0b7c3"}
seen = set()
for cid in ("flow-chart", "waves-chart"):
    c = R[cid]
    for e in c["edges"]:
        segs = path_segments(e["d"])
        (x1, y1), (x2, y2) = segs[0][0], segs[-1][-1]
        src = [b["name"] for b in c["boxes"] if b["x"] + b["width"] == x1 and b["y"] < y1 < b["y"] + b["height"]]
        dst = [b["name"] for b in c["boxes"] if b["x"] == x2 and b["y"] < y2 < b["y"] + b["height"]]
        need(len(src) == 1 and len(dst) == 1, "%s: the arrow %r runs from %r to %r" % (cid, e["d"], src, dst))
        cross = cid == "flow-chart" and LANE[src[0]] != LANE[dst[0]]
        seen.add((cid, cross))
        name = "%s: %s -> %s" % (cid, src[0], dst[0])
        stroke = hexof(e["stroke"])
        need(stroke not in KINDS, "%s is stroked in the kind colour %s" % (name, stroke))
        want = ("#d7dce2", "2px") if cross else ("#7d8590", "1.6px")
        need((stroke, e["strokeWidth"], e["strokeLinecap"], e["fill"]) == want + ("round", "none"), "%s: stroke %r, want %r" % (name, (stroke, e["strokeWidth"], e["strokeLinecap"], e["fill"]), want))
        m = e["marker"]
        need(m is not None, "%s has no marker-end naming a marker in its chart" % name)
        need((m["viewBox"], m["refX"], m["refY"], m["markerWidth"], m["markerHeight"], m["orient"], m["d"]) == ("0 0 10 10", "10", "5", "6", "6", "auto", "M0 1 L10 5 L0 9 z"), "%s: marker %r" % (name, m))
        need(hexof(m["fill"]) == want[0], "%s: its head fills %s, not its stroke %s" % (name, hexof(m["fill"]), want[0]))
need(("flow-chart", True) in seen and ("flow-chart", False) in seen and ("waves-chart", False) in seen, "the fixture lacks an arrow kind: %r" % seen)
print("ok")
PY
  done
}

@test "an arrow label is a one line pill centred on its curve" {
  needs_chrome
  needs_node
  use_demo
  sed -e 's|: quotes every field$|: <b>x</b>|' "$DFIX/plan.md" > "$T/plan.md"
  [ "$(grep -c ': <b>x</b>$' "$T/plan.md")" -eq 1 ]
  render
  [ "$status" -eq 0 ]
  probe "$ARROWS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<PY
$PATH_PY
import math
c = R["flow-chart"]
# The labels, the text each pill shows (cut at 24 with an ellipsis) and whether the arrow crosses lanes, from the
# demo Flow.
want = [("report.py export", "report.py export", True), ("GET /export.csv while report.py export --serve runs", "GET /export.csv while…", True),
        ("load(DATA_FILE)", "load(DATA_FILE)", True), ("<b>x</b>", "<b>x</b>", False)]
need([p["title"] for p in c["pills"]] == [w[0] for w in want], "pill titles %r" % [p["title"] for p in c["pills"]])
need(c["b"] == 0, "the chart holds %d b elements" % c["b"])
labelled = [e for e in c["edges"] if "labelled" in e["cls"].split()]
need(len(labelled) == len(c["pills"]), "%d labelled arrows for %d pills" % (len(labelled), len(c["pills"])))
def width(t):
    return sum(14 if ord(ch) >= 0x1100 else 7 for ch in t) + 14
for p, e, (label, text, cross) in zip(c["pills"], labelled, want):
    r, ts = p["rect"], p["texts"]
    need(len(ts) == 1 and ts[0]["text"] == text, "the %r pill reads %r, want one line %r" % (label, [t["text"] for t in ts], text))
    t = ts[0]
    need(("cross" in p["cls"].split()) == cross, "the %r pill class %r" % (label, p["cls"]))
    edge, fg, weight = ("#d7dce2", "#ffffff", "600") if cross else ("#677588", "#c3c9d1", "400")
    need((r["rx"], r["height"], hexof(r["fill"]), hexof(r["stroke"])) == ("10", "20", "#0f1115", edge), "the %r pill rect %r" % (label, r))
    need((hexof(t["fill"]), t["fontSize"], t["fontWeight"]) == (fg, "11px", weight), "the %r pill text %r" % (label, t))
    need(float(r["width"]) == width(text), "the %r pill is %s wide, want %d" % (label, r["width"], width(text)))
    # Centred on its curve: at (mx, (y1 + y2) / 2), mx being the x of both control points; but the report.py export
    # pill, which there would sit across the GET arrow, at the next point of its curve clear of it (t = .4, .6, .3,
    # .7, .2 or .8, each rounded to a half).
    curves = [s for s in path_segments(e["d"]) if len(s) == 4]
    need(len(curves) == 1, "the %r arrow %r is not a single curve" % (label, e["d"]))
    (_, (mx, y1), (_, y2), _) = curves[0]
    cx, cy = float(r["x"]) + float(r["width"]) / 2, float(r["y"]) + 10
    on = [tuple(math.floor(2 * ((1 - u) ** 3 * curves[0][0][k] + 3 * (1 - u) ** 2 * u * curves[0][1][k] + 3 * (1 - u) * u * u * curves[0][2][k] + u ** 3 * curves[0][3][k]) + 0.5) / 2 for k in (0, 1))
          for u in (.4, .6, .3, .7, .2, .8)]
    moved = label == "report.py export"
    ok = (cx, cy) in on if moved else (cx, cy) == (mx, (y1 + y2) / 2)
    need(ok and (float(t["x"]), float(t["y"])) == (cx, cy + 4), "the %r pill centred at %r, text at %r, want %r" % (label, (cx, cy), (t["x"], t["y"]), on if moved else (mx, (y1 + y2) / 2)))
need(R["waves-chart"]["pills"] == [], "the waves chart draws pills %r" % R["waves-chart"]["pills"])
print("ok")
PY
  # The visuals status back edge: its pill sits at the middle of its channel run.
  use_visuals
  render
  [ "$status" -eq 0 ]
  probe "$ARROWS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<PY
$PATH_PY
import math
c = R["flow-chart"]
k = [i for i, p in enumerate(c["pills"]) if p["title"] == "status"]
need(len(k) == 1, "pill titles %r" % [p["title"] for p in c["pills"]])
p = c["pills"][k[0]]
e = [e for e in c["edges"] if "labelled" in e["cls"].split()][k[0]]
segs = path_segments(e["d"])
need(len(segs) == 5 and len(segs[2]) == 2 and segs[2][0][1] == segs[2][1][1], "the status arrow %r is not stub, curve, channel, curve, stub" % e["d"])
sx, x2, ch = segs[0][1][0] - 14, segs[-1][-1][0], segs[2][0][1]
mid = math.floor(sx + x2 + 0.5) / 2
r = p["rect"]
need((float(r["x"]) + float(r["width"]) / 2, float(r["y"]) + 10) == (mid, ch), "the status pill rect %r, want it centred at %r" % (r, (mid, ch)))
print("ok")
PY
}

# CONTRACT_JS: the Contract card's facts: the p.subh label before it, the card, the endpoint row and its method chip,
# and each item's label cell (its side class, colour and hidden `: `) and text cell.
heredoc CONTRACT_JS <<'JS'
const label = document.getElementById('contract-label')
const card = document.querySelector('div.contract')
if (card === null) return { card: null, label: label !== null }
const ic = label && label.querySelector('[data-icon]')
const ep = card.querySelector(':scope > div.ep'), verb = ep && ep.querySelector(':scope > span.verb')
const ul = card.querySelector(':scope > ul')
return {
  label: label && { tag: label.localName, cls: label.getAttribute('class'), text: tx(label), icon: ic && ic.getAttribute('data-icon'),
    beforeCard: label.nextElementSibling === card },
  card: { cls: card.getAttribute('class'), role: card.getAttribute('role'), labelledby: card.getAttribute('aria-labelledby'), kids: [...card.children].map(e => e.localName + '.' + (e.getAttribute('class') || '')),
    ...st(card, 'borderTopLeftRadius', 'backgroundColor', 'borderTopColor', 'borderTopWidth', 'overflow') },
  ep: ep && { text: tx(ep), verbFirst: ep.firstElementChild === verb,
    ...st(ep, 'backgroundImage', 'fontWeight', 'fontSize', 'fontFamily', 'paddingTop', 'paddingLeft', 'borderBottomColor', 'borderBottomWidth') },
  verb: verb && { text: tx(verb), ...st(verb, 'backgroundColor', 'color', 'borderTopLeftRadius', 'fontSize', 'paddingLeft') },
  items: ul && [...ul.children].map(li => {
    const k = li.children[0], v = li.children[1], sr = k && k.querySelector('.sr-only')
    return { tag: li.localName, text: tx(li), cells: li.children.length, ...st(li, 'display', 'gridTemplateColumns', 'fontSize'),
      k: k && { tag: k.localName, cls: k.getAttribute('class'), text: tx(k), sr: sr && sr.textContent, ...st(k, 'color', 'fontWeight') },
      v: v && { text: tx(v), code: [...v.querySelectorAll('code')].map(tx) } }
  }),
}
JS
CONTRACT_JS="$PROBE_JS"$'\n'"$CONTRACT_JS"

# CONTRACT_CHECK: python for probe_py on CONTRACT_JS's JSON, given the endpoint's text, its method, the card's slot
# class (frontend's), the endpoint row's slot class (backend's), and each item as [text, side class, slot class (""
# for a shared or other side), label text, colour, code spans], as argv 2 on as JSON (rd.md requirements 6 and 8).
heredoc CONTRACT_CHECK <<'PY'
endpoint, method, card_slot, ep_slot, items = json.loads(sys.argv[2])
# The label: a muted uppercase p.subh `Contract` with the link icon, just before the card.
l = R["label"]
need(l is not None and (l["tag"], l["cls"], l["text"], l["icon"], l["beforeCard"]) == ("p", "subh", "Contract", "link", True), "the card's label %r" % l)
# The card: a group named by that label, the card colour #171a20, radius 12px (mockup.html:206), edged 1px in #687488
# for the mockup's #2a2f37 (rd.md requirement 17), its endpoint row then its list.
c = R["card"]
need(c is not None and (c["cls"], c["role"], c["labelledby"], c["kids"]) == ("contract " + card_slot, "group", "contract-label", ["div.ep " + ep_slot, "ul."]), "the card %r" % c)
need((c["borderTopLeftRadius"], hexof(c["backgroundColor"]), hexof(c["borderTopColor"]), c["borderTopWidth"], c["overflow"]) == ("12px", "#171a20", "#687488", "1px", "hidden"), "the card's style %r" % c)
# The top row: 600 15px mono, padded 14px 20px, on the frontend to backend band (the mockup's .10 tints flattened over
# the card, mockup.html:207), the method chip first: #56b6c2 behind #0f1115, radius 4px, 12px, padded 0 8px (:208).
e = R["ep"]
need(e is not None and e["text"] == endpoint and e["verbFirst"], "the endpoint row %r" % e)
need((e["fontWeight"], e["fontSize"], e["paddingTop"], e["paddingLeft"], hexof(e["borderBottomColor"]), e["borderBottomWidth"]) == ("600", "15px", "14px", "20px", "#687488", "1px"), "the endpoint row's style %r" % e)
need("monospace" in e["fontFamily"], "the endpoint row's font %r" % e["fontFamily"])
need(e["backgroundImage"] == "linear-gradient(90deg, rgb(40, 37, 54), rgb(29, 42, 48))", "the endpoint row's band %r" % e["backgroundImage"])
v = R["verb"]
need(v is not None and v["text"] == method, "the method chip %r" % v)
need((hexof(v["backgroundColor"]), hexof(v["color"]), v["borderTopLeftRadius"], v["fontSize"], v["paddingLeft"]) == ("#56b6c2", "#0f1115", "4px", "12px", "8px"), "the method chip's style %r" % v)
# The items: one li each, in the plan's order, a 112px label column and the rest at 14px (mockup.html:149); the label
# in its side's colour, 600 for frontend #c58af9 and backend #56b6c2, muted #a3aab3 for shared and any other
# (mockup.html:150, :210), its `: ` hidden for screen readers; the text a cell of its own with code spans as code.
its = R["items"]
need(its is not None and len(its) == len(items), "items %r" % its)
for got, (text, cls, slot, label, colour, code) in zip(its, items):
    need((got["tag"], got["text"], got["cells"], got["display"], got["fontSize"]) == ("li", text, 2, "grid", "14px"), "item %r" % got)
    need(got["gridTemplateColumns"].split()[0] == "112px" and len(got["gridTemplateColumns"].split()) == 2, "item %r's columns %r" % (text, got["gridTemplateColumns"]))
    k = got["k"]
    need((k["tag"], k["cls"], k["text"], k["sr"]) == ("span", "k " + cls + (" " + slot if slot else ""), label, ": "), "item %r's label %r" % (text, k))
    need(hexof(k["color"]) == colour and k["fontWeight"] == ("600" if colour != "#a3aab3" else "400"), "item %r's label colour %r" % (text, k))
    need(got["v"]["code"] == code, "item %r's code spans %r" % (text, got["v"]))
print("ok")
PY

@test "the contract card is a method chip a path and a two column table with side coloured labels" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$CONTRACT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["GET /export.csv", "GET", "k-s1", "k-s3",
    [["Request: a spreadsheet'"'"'s import from URL, while report.py export --serve runs", "side-frontend", "k-s1", "Request:", "#c58af9", ["report.py export --serve"]],
     ["Response: the rows as CSV with a header row", "side-backend", "k-s3", "Response:", "#56b6c2", []]]]' <<< "$CONTRACT_CHECK"
  # The visuals fixture: a shared item, one with no side and one with a side of its own, which reads ` (ops)` after its
  # label in the muted colour, as no side does.
  use_visuals
  python3 - "$VFIX/plan.md" > "$T/plan.md" <<'PY'
import sys
text = open(sys.argv[1], encoding="utf-8").read()
old = "- **Rate limit:**"
assert text.count(old) == 1, old
sys.stdout.write(text.replace(old, "- **Retries (ops):** three, a minute apart\n" + old))
PY
  [ "$(grep -c '^- \*\*Retries (ops):\*\*' "$T/plan.md")" -eq 1 ]
  render
  [ "$status" -eq 0 ]
  probe "$CONTRACT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["POST /export", "POST", "k-s1", "k-s3",
    [["Request: the filters the form holds", "side-frontend", "k-s1", "Request:", "#c58af9", []],
     ["Job: the job id and its status", "side-backend", "k-s3", "Job:", "#56b6c2", []],
     ["Export row: one row of the export, with its columns", "side-shared", "", "Export row:", "#a3aab3", []],
     ["Retries (ops): three, a minute apart", "side-other", "", "Retries (ops):", "#a3aab3", []],
     ["Rate limit: one export a minute per person", "side-other", "", "Rate limit:", "#a3aab3", []]]]' <<< "$CONTRACT_CHECK"
}

@test "the contract card takes frontend's and backend's home slots when the plan has neither" {
  needs_chrome
  needs_node
  use_visuals
  # The plan's only kind is skills, whose home is frontend's slot 1; without files.tsv no file names a step it drops.
  rm "$T/files.tsv"
  swap_steps "$(kind_step 1 'Write the export skill' '`skills/export/SKILL.md`' skills)"
  swap_flow '- planner (skills, new, step 1) -> runner (skills, new, step 1): hands off'
  render
  [ "$status" -eq 0 ]
  probe "$CONTRACT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '["POST /export", "POST", "k-s1", "k-s3",
    [["Request: the filters the form holds", "side-frontend", "k-s1", "Request:", "#c58af9", []],
     ["Job: the job id and its status", "side-backend", "k-s3", "Job:", "#56b6c2", []],
     ["Export row: one row of the export, with its columns", "side-shared", "", "Export row:", "#a3aab3", []],
     ["Rate limit: one export a minute per person", "side-other", "", "Rate limit:", "#a3aab3", []]]]' <<< "$CONTRACT_CHECK"
}

# MOVED_JS: each place the page colours a kind, as [place, kind, colour] in `recs`: every kind chip's and icon's
# colour (kindLabel's text and icon, kindIcon's icon, the legends' icons), each step's stripe or --kbar blend, each
# chart box's edge and stripe or its gradient's stops, each How it works lane's stripe and name, the file panel's step
# chips, bar and filter chips, the nav's step numbers, each matrix header's border and each built cell's pill, and the
# contract card's verb chip and side labels; each built matrix cell's tint by its column's first kind in `tints`; a
# place whose kinds and colours don't pair one to one in `odd`; the contract card's and endpoint row's classes and the
# band's colours. A place's kind is the name it shows, or its step's kinds (from the step card's chips), or for a How
# it works box the kind its Flow line gives that part.
heredoc MOVED_JS <<'JS'
const recs = [], tints = [], odd = []
const css = (e, p, pseudo) => getComputedStyle(e, pseudo)[p]
const cols = v => [...(v || '').matchAll(/rgba?\x28[^\x29]*\x29/g)].map(m => m[0]).filter((c, i, a) => i === 0 || a[i - 1] !== c)
const add = (place, kinds, colours) => {
  if (kinds === undefined || colours.length !== kinds.length) odd.push(`${place}: kinds ${kinds}, colours ${colours.join(' ')}`)
  else kinds.forEach((k, i) => recs.push([place, k, colours[i]]))
}
const stepKinds = new Map([...document.querySelectorAll('details.step')].map(d => [d.id.slice(5), [...d.querySelectorAll(':scope > summary span.kind.tag')].map(tx)]))
const card = e => e.closest('.chart-card')
const where = e => e.closest('#file-panel .chips') ? 'filter chip' : e.closest('#file-panel') ? 'file row' : e.closest('nav .sub') ? 'nav step'
  : e.closest('nav') ? 'nav kinds' : e.closest('.matrix') ? 'matrix header' : e.closest('details.step > summary') ? 'step chip'
  : e.closest('details.step') ? 'step body' : card(e)?.querySelector('#flow-chart') ? 'flow legend' : card(e)?.querySelector('#waves-chart') ? 'waves legend' : 'elsewhere'
for (const e of document.querySelectorAll('span.kind, li.kind')) {
  const i = e.querySelector(':scope > [data-icon]')
  add(where(e) + ' icon', [tx(e).toLowerCase()], i === null ? [] : [css(i, 'color')])
  if (e.matches('.tag, .matrix th.sc .kind')) add(where(e) + ' text', [tx(e).toLowerCase()], [css(e, 'color')])
}
for (const d of document.querySelectorAll('details.step')) {
  const img = css(d, 'backgroundImage', '::before')
  add(img === 'none' ? 'step stripe' : 'step --kbar', stepKinds.get(d.id.slice(5)), img === 'none' ? [css(d, 'backgroundColor', '::before')] : cols(img))
}
const paint = (place, g, kinds) => {
  const ref = g.style.getPropertyValue('--paint').match(/#([^\x29\x22\x27]+)/)
  if (ref !== null) return add(place + ' gradient', kinds, cols([...document.getElementById(ref[1]).querySelectorAll('stop')].map(s => css(s, 'stopColor')).join(' ')))
  add(place + ' box', kinds, [css(g.querySelector(':scope > rect.box'), 'stroke')])
  add(place + ' stripe', kinds, [css(g.querySelector(':scope > rect.stripe'), 'fill')])
}
for (const g of document.querySelectorAll('#waves-chart .node')) paint('waves', g, stepKinds.get(tx(g.querySelector('tspan.n'))))
const FLOW = new Map([['web form', 'frontend'], ['export api', 'backend'], ['planner', 'skills'], ['widget', 'widgets']])
for (const g of document.querySelectorAll('#flow-chart .node')) paint('flow', g, [FLOW.get(tx(g.querySelector('text.name')))])
for (const l of document.querySelectorAll('#flow-chart .lane')) {
  const kind = tx(l.querySelector('.lane-name')).toLowerCase()
  add('flow lane stripe', [kind], [css(l.querySelector('rect.stripe'), 'fill')])
  add('flow lane name', [kind], [css(l.querySelector('.lane-name'), 'fill')])
}
for (const a of document.querySelectorAll('#file-panel a.schip')) add('file panel step chip', (stepKinds.get(tx(a).slice(1)) ?? []).slice(0, 1), [css(a, 'color')])
for (const s of document.querySelectorAll('nav .sub .kn')) add('nav step number', (stepKinds.get(tx(s)) ?? []).slice(0, 1), [css(s, 'color')])
add('file panel bar', [...document.querySelectorAll('#file-panel .chips button span.kind')].map(tx),
  [...document.querySelectorAll('#file-panel .bar > span')].map(s => css(s, 'backgroundColor')))
const heads = [...document.querySelectorAll('.matrix thead th.sc')].map(th => ({ th, kinds: [...th.querySelectorAll('span.kind')].map(tx) }))
for (const { th, kinds } of heads) add('matrix header border', kinds, cols(css(th, 'borderImageSource')))
for (const tr of document.querySelectorAll('.matrix tbody tr[id^="req-"]')) {
  [...tr.querySelectorAll('td.cell')].forEach((td, i) => {
    if (!td.classList.contains('b')) return
    tints.push([heads[i].kinds[0], css(td, 'backgroundColor')])
    add('matrix builds pill', heads[i].kinds.slice(0, 1), [css(td.querySelector('.pill.builds'), 'backgroundColor')])
  })
}
const contract = document.querySelector('div.contract'), ep = contract.querySelector(':scope > div.ep')
add('contract verb chip', ['backend'], [css(ep.querySelector('.verb'), 'backgroundColor')])
for (const k of contract.querySelectorAll('.side-frontend')) add('contract request label', ['frontend'], [css(k, 'color')])
for (const k of contract.querySelectorAll('.side-backend')) add('contract job label', ['backend'], [css(k, 'color')])
return { recs, tints, odd, card: contract.getAttribute('class'), ep: ep.getAttribute('class'), band: cols(css(ep, 'backgroundImage')) }
JS
MOVED_JS="$PROBE_JS"$'\n'"$MOVED_JS"

# MOVED_CHECK: python for probe_py on MOVED_JS's JSON, for the plan of "a kind moved off its home slot shows one colour
# everywhere on the page". rd.md requirements 1 to 3: skills and scripts come first and take their home slots, 1 and 3;
# frontend and backend, whose homes those hold, take 2 and 4, the lowest slots that no kind holds and that are no
# known kind's home; widgets, a kind the page doesn't know, takes 5. Requirement 8: each kind shows its slot's colour
# in every place, and the contract card follows frontend's and backend's slots.
heredoc MOVED_CHECK <<'PY'
want = {"skills": "#c58af9", "scripts": "#56b6c2", "frontend": "#7aa2f7", "backend": "#7ee787", "widgets": "#e8b04b"}
tint = {"skills": "#272434", "scripts": "#1d282f", "frontend": "#202633", "backend": "#202c29", "widgets": "#2a2824"}
need(R["odd"] == [], "kinds and colours that do not pair: %r" % R["odd"])
seen = {}
for place, kind, colour in R["recs"]:
    need(kind in want, "%s shows the kind %r" % (place, kind))
    need(hexof(colour) == want[kind], "%s: %s is %s, not %s" % (place, kind, hexof(colour), want[kind]))
    seen.setdefault(place, set()).add(kind)
for kind, colour in R["tints"]:
    need(kind in tint and hexof(colour) == tint[kind], "a built matrix cell of %s is %s, not %s" % (kind, hexof(colour), tint.get(kind)))
every, firsts, flow = set(want), {"skills", "scripts", "frontend", "widgets"}, {"frontend", "backend", "skills", "widgets"}
places = {
    "step chip icon": every, "step chip text": every, "step stripe": {"skills", "scripts", "widgets"}, "step --kbar": {"frontend", "backend"},
    "waves box": {"skills", "scripts", "widgets"}, "waves stripe": {"skills", "scripts", "widgets"}, "waves gradient": {"frontend", "backend"},
    "waves legend icon": every, "flow box": flow, "flow stripe": flow, "flow lane stripe": flow, "flow lane name": flow, "flow legend icon": flow,
    "file panel step chip": firsts, "file row icon": every, "file panel bar": every, "filter chip icon": every,
    "nav step number": firsts, "nav step icon": every, "nav kinds icon": every,
    "matrix header icon": every, "matrix header text": every, "matrix header border": every, "matrix builds pill": firsts,
    "contract verb chip": {"backend"}, "contract request label": {"frontend"}, "contract job label": {"backend"},
}
for place, kinds in places.items():
    need(seen.get(place, set()) == kinds, "%s shows %r, want %r" % (place, sorted(seen.get(place, set())), sorted(kinds)))
need({k for k, _ in R["tints"]} == firsts, "built matrix cells in the columns of %r" % sorted({k for k, _ in R["tints"]}))
need((R["card"], R["ep"]) == ("contract k-s2", "ep k-s4"), "the contract card %r and its endpoint row %r" % (R["card"], R["ep"]))
need([hexof(c) for c in R["band"]] == ["#212836", "#1f2c27"], "the contract band %r" % R["band"])
print("ok")
PY

@test "a kind moved off its home slot shows one colour everywhere on the page" {
  needs_chrome
  needs_node
  use_visuals
  # Without files.tsv the file panel lists only the plan's files, each in its step's kinds.
  rm "$T/files.tsv"
  swap_steps "$(kind_step 1 'Write the export skill' '`skills/export/SKILL.md`' skills)
$(kind_step 2 'Script the export' '`bin/export`' scripts)
$(kind_step 3 'Add the export button and api' '`web/ExportButton.tsx`, `server/export.js`' 'frontend, backend')
$(kind_step 4 'Draw the export widget' '`ui/widget.txt`' widgets)"
  swap_flow '- web form (frontend, existing, step 3) -> export api (backend, new, step 3): POST /export
- export api -> planner (skills, new, step 1): hands off
- planner -> widget (widgets, new, step 4): draws'
  render
  [ "$status" -eq 0 ]
  probe "$MOVED_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<< "$MOVED_CHECK"
}

# FIVE_JS: the file panel's kind chips in order, each with its icon's name and colour, and the colour of each built
# cell in the matrix's R1 row, in column order.
heredoc FIVE_JS <<'JS'
const chips = [...document.querySelectorAll('#file-panel .chips button span.kind')].map(c => {
  const i = c.querySelector(':scope > [data-icon]')
  return { kind: tx(c), icon: i && i.getAttribute('data-icon'), colour: i && getComputedStyle(i).color }
})
const row = document.getElementById('req-1')
return { chips, tints: row && [...row.querySelectorAll('td.cell.b')].map(td => getComputedStyle(td).backgroundColor) }
JS
FIVE_JS="$PROBE_JS"$'\n'"$FIVE_JS"

@test "a plan of today's five kinds renders with today's colours icons and tints" {
  needs_chrome
  needs_node
  use_visuals
  # A step for each of today's five kinds and a kindless one, each on one file no rule of rd.md requirement 7 matches,
  # all building requirement 1, and a Flow of frontend, backend and data parts.
  rm "$T/files.tsv"
  swap_steps "$(kind_step 1 'Add the export button' '`src/button.txt`' frontend)
$(kind_step 2 'Serve the export api' '`src/api.txt`' backend)
$(kind_step 3 'Queue the export jobs' '`src/jobs.txt`' data)
$(kind_step 4 'Check the export' '`src/check.txt`' ci)
$(kind_step 5 'Document the export' '`src/guide.txt`' docs)
$(kind_step 6 'Share the export types' '`lib/a.ts`' '')"
  swap_flow '- web form (frontend, existing, step 1) -> export api (backend, new, step 2): POST /export
- export api -> job queue (data, new, step 3): enqueue'
  render
  [ "$status" -eq 0 ]
  probe "$FIVE_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
# rd.md requirement 9: today's chip order, icons, colours and tints for frontend, backend, data, ci, docs and other.
want = [("frontend", "monitor", "#c58af9", "#272434"), ("backend", "server", "#56b6c2", "#1d282f"), ("data", "database", "#f78c6c", "#2b2427"),
        ("ci", "zap", "#e8b04b", "#2a2824"), ("docs", "book", "#9aa4ae", "#23262d"), ("other", "shapes", "#b0b7c3", "#25282f")]
got = [(c["kind"], c["icon"], c["colour"] and hexof(c["colour"])) for c in R["chips"]]
need(got == [w[:3] for w in want], "the file panel's kind chips %r" % got)
need([hexof(c) for c in R["tints"] or []] == [w[3] for w in want], "the built cells of R1 %r" % R["tints"])
print("ok")
PY
}

# PLUGIN_JS: the file panel's kind chips, each with its kind, its class, its icon and its icon's colour.
heredoc PLUGIN_JS <<'JS'
return { chips: [...document.querySelectorAll('#file-panel .chips button span.kind')].map(c => {
  const i = c.querySelector(':scope > [data-icon]')
  return { kind: tx(c), cls: c.getAttribute('class'), icon: i && i.getAttribute('data-icon'), colour: i && getComputedStyle(i).color }
}) }
JS
PLUGIN_JS="$PROBE_JS"$'\n'"$PLUGIN_JS"

@test "the plugin kinds demo plan renders each kind in its slot with its icon" {
  needs_chrome
  needs_node
  use_plugin_kinds
  render
  [ "$status" -eq 0 ]
  probe "$PLUGIN_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
# rd.md requirements 2 to 5 and 11: each kind in chip order, in the slot kindSlots gives it, with its icon. Plan order
# is agents, skills, hooks, tests, scripts, changelog, docs, i18n, infra, build: i18n, a kind the page doesn't know,
# takes 5, the lowest slot no known kind of the plan has as its home, and infra, whose home 7 agents holds, takes 10.
want = [("tests", "k-s4", "flask-conical", "#7ee787"), ("build", "k-s2", "package", "#7aa2f7"), ("infra", "k-s10", "cloud", "#c3e88d"),
        ("docs", "k-s9", "book", "#9aa4ae"), ("changelog", "k-s8", "history", "#d4b483"), ("agents", "k-s7", "bot", "#ff7eb6"),
        ("skills", "k-s1", "workflow", "#c58af9"), ("hooks", "k-s6", "anchor", "#f78c6c"), ("scripts", "k-s3", "code", "#56b6c2"),
        ("i18n", "k-s5", "sparkle", "#e8b04b")]
got = [(c["kind"], c["cls"], c["icon"], c["colour"] and hexof(c["colour"])) for c in R["chips"]]
need(got == [(k, "kind " + c, i, h) for k, c, i, h in want], "the file panel's kind chips %r" % got)
print("ok")
PY
}

# WAVES_JS: the Build waves fold's facts: its summary, the gloss, the chart card, each box with its number, title,
# mark line and paint, each gradient's stops, each band, each arrow (its path, stroke and arrowhead marker fill), the
# number of label pills, the legend and the waves list.
heredoc WAVES_JS <<'JS'
const fold = document.getElementById('waves')
const svg = document.getElementById('waves-chart')
if (fold === null || svg === null) return { svg: null }
const region = svg.parentElement, card = region.parentElement, summary = fold.querySelector(':scope > summary')
const kids = [...fold.children].map(e => e.localName + (e.getAttribute('class') ? '.' + e.getAttribute('class') : ''))
const count = summary.querySelector(':scope > span.count'), gloss = fold.querySelector(':scope > p.gloss')
const nodes = [...svg.querySelectorAll('g.node')].map(g => {
  const box = g.querySelector(':scope > rect.box'), stripe = g.querySelector(':scope > rect.stripe')
  const name = g.querySelector(':scope > text.name'), spans = [...name.querySelectorAll(':scope > tspan')], mark = g.querySelector(':scope > text.mark')
  return { cls: g.getAttribute('class'), paint: g.style.getPropertyValue('--paint'), x: Number(box.getAttribute('x')),
    name: tx(name), spans: spans.map(t => ({ cls: t.getAttribute('class'), text: t.textContent, x: Number(t.getAttribute('x')), ...st(t, 'fontWeight') })),
    mark: mark && { text: tx(mark), ...st(mark, 'fill', 'fontSize') },
    box: { rx: box.getAttribute('rx'), ...st(box, 'fill', 'stroke', 'strokeWidth') },
    stripe: stripe && { width: stripe.getAttribute('width'), ...st(stripe, 'fill') } }
})
const gradients = [...svg.querySelectorAll('linearGradient')].map(l => ({ id: l.id,
  stops: [...l.querySelectorAll('stop')].map(s => [s.getAttribute('class'), s.getAttribute('offset'), getComputedStyle(s).stopColor]) }))
const bands = [...svg.querySelectorAll('g.band')].map(g => {
  const r = g.querySelector(':scope > rect'), t = g.querySelector(':scope > text.band-name'), par = t.querySelector(':scope > tspan.par')
  return { cls: g.getAttribute('class'), text: tx(t), rx: r.getAttribute('rx'), ...st(r, 'fill', 'stroke', 'strokeDasharray'),
    name: st(t, 'fill', 'fontSize', 'fontWeight'), par: par && { text: tx(par), ...st(par, 'fill') } }
})
const edges = [...svg.querySelectorAll('g.edge')].map(g => {
  const p = g.querySelector(':scope > path'), m = /^url\(#(.+)\)$/.exec(p.getAttribute('marker-end') ?? '')
  const head = m && svg.querySelector(`marker[id="${m[1]}"] > path`)
  const d = p.getAttribute('d'), sx = Number(d.split(' ')[1])
  return { d, sx, ...st(p, 'stroke', 'strokeWidth'), head: head && st(head, 'fill').fill }
})
const ends = [...svg.querySelectorAll('g.node')].map(g => { const b = g.querySelector(':scope > rect.box'); return Number(b.getAttribute('x')) + Number(b.getAttribute('width')) })
const legend = card.querySelector(':scope > ul.legend')
const ic = e => e && e.querySelector('[data-icon]')
const list = fold.querySelector(':scope > ul')
return {
  svg: true, kids,
  summary: { h3: tx(summary.querySelector(':scope > h3')), text: tx(summary), count: count && { text: tx(count), ...st(count, 'color', 'fontSize', 'fontWeight') } },
  gloss: gloss && { text: tx(gloss), ...st(gloss, 'color', 'fontSize', 'maxWidth') },
  card: { cls: card.getAttribute('class'), ...st(card, 'backgroundColor', 'borderTopLeftRadius') },
  region: { role: region.getAttribute('role'), label: region.getAttribute('aria-label') },
  nodes, gradients, bands, edges, ends, pills: svg.querySelectorAll('g.label-pill').length,
  legend: legend && [...legend.children].map(li => ({ text: tx(li), icon: ic(li) && ic(li).getAttribute('data-icon'),
    iconColor: ic(li) && getComputedStyle(ic(li)).color, color: getComputedStyle(li).color })),
  list: list && [...list.children].map(tx),
}
JS
WAVES_JS="$PROBE_JS"$'\n'"$WAVES_JS"

# WAVES_CHECK: python for probe_py on WAVES_JS's JSON: the parts every Build waves chart shares (rd.md requirement 7),
# given the boxes as [number, title, mark line, kind classes], the bands as [label, parallel], the legend's kinds as
# [name, icon, colour] and the summary line, as argv 2 on as JSON.
heredoc WAVES_CHECK <<'PY'
want_boxes, want_bands, want_legend, line = json.loads(sys.argv[2])
KIND = {"k-s1": "#c58af9", "k-s3": "#56b6c2", "k-s6": "#f78c6c", "k-s5": "#e8b04b", "k-s9": "#9aa4ae", "k-s4": "#7ee787", "k-other": "#b0b7c3"}
need(R.get("svg") is not None, "no svg#waves-chart in a #waves fold")
# The fold: the summary's h3 with waveSummary's line as its muted 14px 400 count (mockup.html:90, :1089), then the
# mockup's gloss (:1090) in the muted 13.5px of .gloss, 90ch wide (:138, :279), then the chart card, then the waves list.
need(R["kids"] == ["summary", "p.gloss", "div.chart-card", "ul.chart-list"], "the Build waves fold holds %r" % R["kids"])
c = R["summary"]["count"]
need(R["summary"]["h3"] == "Build waves" and c is not None and c["text"] == line and R["summary"]["text"] == "Build waves " + line, "the summary %r" % R["summary"])
need((hexof(c["color"]), c["fontSize"], c["fontWeight"]) == ("#a3aab3", "14px", "400"), "the count's style %r" % c)
g = R["gloss"]
need(g["text"] == "A step joins the earliest wave after every step it depends on. Steps in the same wave don't depend on each "
     "other and touch no file in common, so they could be built at the same time. Today Quorum builds them one after another.", "the gloss %r" % g["text"])
need((hexof(g["color"]), g["fontSize"]) == ("#a3aab3", "13.5px") and g["maxWidth"].endswith("px"), "the gloss's style %r" % g)
need(R["card"]["cls"] == "chart-card" and (hexof(R["card"]["backgroundColor"]), R["card"]["borderTopLeftRadius"]) == ("#171a20", "12px"), "the chart card %r" % R["card"])
need(R["region"] == {"role": "region", "label": "Build waves, chart"}, "the chart's region %r" % R["region"])
# Each box: `<n>` in a 600 tspan.n, then the title cut to 22 at 18 + the number's width + 10 (mockup.html:1087,
# :1006), and `<kinds joined " + "> · <n> file(s)` in the first kind's colour at 11.5px (:1007); filled #1d2128, edged
# 1.5px with rx 10 and a 6px stripe in its kind colour, or in a counted gradient of two kinds (:1004-1005, :955-956).
ns = R["nodes"]
need([[int(n["spans"][0]["text"]), n["spans"][1]["text"], n["mark"]["text"], n["cls"].split()[1:2]] for n in ns] ==
     [[b[0], b[1], b[2], b[3][:1]] for b in want_boxes], "boxes %r" % [(n["name"], n["mark"]["text"], n["cls"]) for n in ns])
grads = {"url(#%s)" % gr["id"]: gr for gr in R["gradients"]}
for n, b in zip(ns, want_boxes):
    sp = n["spans"]
    need(len(sp) == 2 and sp[0]["cls"] == "n" and sp[0]["fontWeight"] == "600" and sp[1]["cls"] is None, "box %d's tspans %r" % (b[0], sp))
    need(sp[0]["x"] == n["x"] + 18 and sp[1]["x"] == n["x"] + 18 + 8 * len(sp[0]["text"]) + 10, "box %d's tspans at %r for x %d" % (b[0], [s["x"] for s in sp], n["x"]))
    need(n["name"] == "%d %s" % (b[0], b[1]), "box %d's name reads %r" % (b[0], n["name"]))
    first = KIND[b[3][0]]
    need((hexof(n["mark"]["fill"]), n["mark"]["fontSize"]) == (first, "11.5px"), "box %d's mark %r" % (b[0], n["mark"]))
    bx, s = n["box"], n["stripe"]
    need((hexof(bx["fill"]), bx["strokeWidth"], bx["rx"], s["width"]) == ("#1d2128", "1.5px", "10", "6"), "box %d %r %r" % (b[0], bx, s))
    if len(b[3]) == 1:
        need(n["paint"] == "" and hexof(bx["stroke"]) == first and hexof(s["fill"]) == first, "box %d's paint %r %r" % (b[0], bx, s))
    else:
        gr = grads.get(n["paint"])
        need(gr is not None and bx["stroke"] == s["fill"] == 'url("#%s")' % gr["id"], "box %d's gradient %r %r %r" % (b[0], n["paint"], bx, s))
        k = len(b[3])
        want = [[cls, "%g%%" % round(100 * o, 2), None] for i, cls in enumerate(b[3])
                for o in (max(0, i / k + (0.15 if i else 0)), min(1, (i + 1) / k - (0.15 if i < k - 1 else 0)))]
        need([[cl, off] for cl, off, _ in gr["stops"]] == [w[:2] for w in want], "box %d's stops %r" % (b[0], gr["stops"]))
        need([hexof(col) for _, _, col in gr["stops"]] == [KIND[w[0]] for w in want], "box %d's stop colours %r" % (b[0], gr["stops"]))
need(len(R["gradients"]) == len([b for b in want_boxes if len(b[3]) > 1]), "gradients %r" % R["gradients"])
# Each band: `Wave <n>` in 600 12px muted, filled #1c1f25 (the mockup's rgba(255,255,255,.02) flattened, :961), rx 12;
# a parallel one ` · <k> in parallel` in #9cc3ff, filled #1d242f (rgba(110,162,255,.07)) and outlined dashed 4 4 in
# #6cb6ff (:961-962).
bs = R["bands"]
need([[b["text"], "parallel" in b["cls"].split()] for b in bs] == want_bands, "bands %r" % [(b["text"], b["cls"]) for b in bs])
for b in bs:
    need((hexof(b["name"]["fill"]), b["name"]["fontSize"], b["name"]["fontWeight"], b["rx"]) == ("#a3aab3", "12px", "600", "12"), "band %r" % b)
    if "parallel" in b["cls"].split():
        need(b["par"] is not None and b["text"] == b["text"].split(" · ")[0] + " " + b["par"]["text"] and hexof(b["par"]["fill"]) == "#9cc3ff", "band %r's count %r" % (b["text"], b["par"]))
        need((hexof(b["fill"]), hexof(b["stroke"]), b["strokeDasharray"]) == ("#1d242f", "#6cb6ff", "4px, 4px"), "parallel band %r" % b)
    else:
        need(b["par"] is None and hexof(b["fill"]) == "#1c1f25" and b["stroke"] == "none", "band %r" % b)
# Each arrow a path of integers and halves with a cubic, from a box, grey at 1.6px with a grey arrowhead marker, and
# no label pill.
for e in R["edges"]:
    need(re.fullmatch(PATH_RE, e["d"]) and " C " in e["d"], "an arrow that is not a path of integers and halves with a curve: %r" % e["d"])
    src = [n for n, end in zip(ns, R["ends"]) if end == e["sx"]]
    need(src, "arrow %r starts on no box" % e["d"])
    need(e["head"] is not None and (hexof(e["stroke"]), e["strokeWidth"], hexof(e["head"])) == ("#7d8590", "1.6px", "#7d8590"), "arrow %r: %r" % (e["d"], e))
need(R["pills"] == 0, "the waves chart draws %d label pills" % R["pills"])
# The legend: each kind present with its icon in its colour, then the dashed band in #9cc3ff (mockup.html:1092).
lg = R["legend"]
need([[l["text"], l["icon"], hexof(l["iconColor"]) if l["icon"] else None] for l in lg] ==
     want_legend + [["dashed band = steps that can build in parallel", None, None]], "legend %r" % lg)
need(hexof(lg[-1]["color"]) == "#9cc3ff", "the legend's dashed band %r" % lg[-1])
PY
WAVES_CHECK="$PATH_PY"$'\n'"$WAVES_CHECK"

@test "the build waves chart has kind coloured boxes curved arrows labelled bands and a legend" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$WAVES_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
[[[1, "Replace the legacy…", "backend · 3 files", ["k-s3"]], [3, "Tests for quoting…", "tests · 1 file", ["k-s4"]],
  [4, "The README names…", "docs · 1 file", ["k-s9"]], [2, "Quote every field", "backend · 1 file", ["k-s3"]]],
 [["Wave 1 · 3 in parallel", true], ["Wave 2", false]],
 [["backend", "server", "#56b6c2"], ["tests", "flask-conical", "#7ee787"], ["docs", "book", "#9aa4ae"]],
 "4 steps in 2 waves · 3 can run in parallel"]
J
)" <<PY
$WAVES_CHECK
need(len(R["edges"]) == 1, "the demo's arrows %r" % R["edges"])
need(R["list"] == ["wave 1: steps 1, 3 and 4", "wave 2: step 2"], "the waves list %r" % R["list"])
print("ok")
PY
  # The visuals fixture: two two-kind steps, each box edged and striped in a gradient of its kinds.
  use_visuals
  render
  [ "$status" -eq 0 ]
  probe "$WAVES_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
[[[1, "Add the export button", "frontend + backend · 2 files", ["k-s1", "k-s3"]],
  [4, "Document the export", "docs + ci · 2 files", ["k-s9", "k-s5"]],
  [2, "Serve the export api", "backend · 1 file", ["k-s3"]], [3, "Queue the export jobs", "data · 3 files", ["k-s6"]]],
 [["Wave 1 · 2 in parallel", true], ["Wave 2", false], ["Wave 3", false]],
 [["frontend", "monitor", "#c58af9"], ["backend", "server", "#56b6c2"], ["data", "database", "#f78c6c"], ["docs", "book", "#9aa4ae"], ["ci", "zap", "#e8b04b"]],
 "4 steps in 3 waves · 2 can run in parallel"]
J
)" <<PY
$WAVES_CHECK
need(len(R["edges"]) == 2, "the visuals arrows %r" % R["edges"])
need([g["id"] for g in R["gradients"]] == ["waves-chart-grad-1", "waves-chart-grad-2"], "gradient ids %r" % R["gradients"])
print("ok")
PY
  # The showcase's six steps in four waves fit their column at 1440. Build waves' heading has the branch icon
  # (mockup.html:1089) and its waves list stays in the DOM, hidden on screen.
  use_showcase
  render
  [ "$status" -eq 0 ]
  probe "$CHART_FIT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" waves-chart <<< "$CHART_FIT_CHECK"
  probe "$HEADS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" waves "6 steps in 4 waves · 4 can run in parallel" git-branch <<< "$HEADS_CHECK"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need([l["text"] for l in R["waves"]["lists"]] == ["wave 1: steps 1 and 2 wave 2: step 3 wave 3: step 4 wave 4: steps 5 and 6"], "the waves list %r" % R["waves"]["lists"])
need(R["waves"]["gloss"], "the waves gloss is hidden")
print("ok")
PY
}

# HEADS_JS: Design's and Build waves' summary heading (its icon, the icon's colour, size and gap, the title and the
# count), and each of their text lists and labels after the chart, with the computed styles that hide one on screen.
heredoc HEADS_JS <<'JS'
const of = id => {
  const d = document.getElementById(id)
  if (d === null) return null
  const h3 = d.querySelector(':scope > summary > h3'), ic = h3 && h3.querySelector(':scope > [data-icon]'), svg = ic && ic.querySelector('svg')
  const count = d.querySelector(':scope > summary > span.count')
  const hidden = e => { const s = getComputedStyle(e); return s.position === 'absolute' && s.width === '1px' && s.height === '1px' && s.overflow === 'hidden' && s.clip === 'rect(0px, 0px, 0px, 0px)' }
  const text = e => (e.localName === 'ul' ? [...e.children].map(li => li.textContent).join(' ') : e.textContent).replace(/\s+/g, ' ').trim()
  const lists = [...d.querySelectorAll(':scope > p.label, :scope > ul')].map(e => ({ id: e.id, text: text(e), hidden: hidden(e) }))
  const gloss = d.querySelector(':scope > p.gloss')
  return { icon: ic && ic.getAttribute('data-icon'), iconFirst: h3 !== null && h3.firstElementChild === ic, title: h3 && h3.textContent.trim(),
    iconColor: ic && getComputedStyle(ic).color, iconGap: ic && getComputedStyle(ic).marginRight, svg: svg && [getComputedStyle(svg).width, getComputedStyle(svg).height],
    count: count && count.textContent, lists, gloss: gloss !== null && !hidden(gloss) && gloss.getBoundingClientRect().height > 0 }
}
return { design: of('design'), waves: of('waves') }
JS

# HEADS_CHECK: python for probe_py on HEADS_JS's JSON, given the fold (design or waves), its count and its icon as
# argv 2 to 4: the icon first in the h3, muted #a3aab3, 18px and 8px before the title; the count; every list hidden.
heredoc HEADS_CHECK <<'PY'
fold, count, icon = sys.argv[2:5]
f = R[fold]
need(f is not None and f["icon"] == icon and f["iconFirst"], "%s heading icon %r" % (fold, f))
need(hexof(f["iconColor"]) == "#a3aab3" and f["iconGap"] == "8px" and f["svg"] == ["18px", "18px"], "%s icon style %r" % (fold, f))
need(f["title"] == {"design": "Design", "waves": "Build waves"}[fold] and f["count"] == count, "%s title and count %r" % (fold, f))
need(f["lists"] and all(l["hidden"] for l in f["lists"]), "%s lists shown on screen %r" % (fold, f["lists"]))
print("ok")
PY

# STEPS_JS: the Steps section's facts: where it sits, its heading, count and buttons, and each step card's stripe,
# number badge, title, wave line, summary line and chips, read while every card is closed; then what Open all and
# Close all do to every fold and the status line.
heredoc STEPS_JS <<'JS'
const sec = document.getElementById('steps')
if (sec === null) return { section: null }
const ic = e => { const i = e && e.querySelector('[data-icon]'); return i && i.getAttribute('data-icon') }
const h3 = sec.querySelector(':scope > h3'), count = sec.querySelector(':scope > span.count')
const buttons = [...sec.querySelectorAll(':scope > button')]
const cards = [...sec.querySelectorAll(':scope > details.step')].map(d => {
  const sm = d.querySelector(':scope > summary'), hd = sm.querySelector(':scope > h3')
  const num = hd && hd.querySelector(':scope > span.num'), title = hd && hd.querySelector(':scope > span.title')
  const waits = sm.querySelector(':scope > span.waits'), wv = waits && waits.querySelector(':scope > span.wv'), parw = waits && waits.querySelector(':scope > span.parw')
  const first = sm.querySelector(':scope > span.first'), tags = sm.querySelector(':scope > span.tags')
  const nb = num && num.getBoundingClientRect(), left = e => e && Math.round(e.getBoundingClientRect().left - sm.getBoundingClientRect().left)
  return { id: d.id, cls: d.getAttribute('class'), open: d.open, ...st(d, 'borderTopLeftRadius', 'borderTopColor', 'backgroundColor', 'position', 'overflow'),
    stripe: (({ content, width, left, top, bottom, position, backgroundColor, backgroundImage }) => ({ content, width, left, top, bottom, position, backgroundColor, backgroundImage }))(getComputedStyle(d, '::before')),
    summary: { text: tx(sm), kids: [...sm.children].map(e => e.localName + (e.getAttribute('class') ? '.' + e.getAttribute('class') : '')),
      lefts: [num, title, waits, first].map(left), ...st(sm, 'display', 'gridTemplateColumns', 'paddingTop', 'paddingLeft') },
    h3: hd && { text: tx(hd), kids: [...hd.children].map(e => e.localName + '.' + e.getAttribute('class')), ...st(hd, 'display', 'gridTemplateColumns') },
    num: num && { text: tx(num), w: nb.width, h: nb.height, ...st(num, 'borderTopLeftRadius', 'backgroundColor', 'color', 'fontWeight', 'fontSize', 'fontFamily') },
    title: title && { text: tx(title), ...st(title, 'fontWeight', 'fontSize') },
    waits: waits && { text: tx(waits), ...st(waits, 'fontSize', 'color', 'fontWeight') },
    wv: wv && { cls: wv.getAttribute('class'), text: tx(wv), ...st(wv, 'fontWeight', 'color') },
    parw: parw && { text: tx(parw), ...st(parw, 'color') },
    first: first && { text: tx(first), elements: first.children.length, ...st(first, 'display', 'fontSize', 'color') },
    tags: tags && [...tags.children].map(t => ({ cls: t.getAttribute('class'), text: tx(t), icon: ic(t),
      iconColor: t.querySelector('[data-icon]') && getComputedStyle(t.querySelector('[data-icon]')).color, ...st(t, 'color', 'borderTopColor', 'backgroundColor') })),
    tagsNodes: tags && [...tags.childNodes].map(n => (n.nodeType === 1 ? 'el' : n.textContent)) }
})
// The buttons, then the state of every fold before and after each click, and the status line after it.
const folds = () => Object.fromEntries([...document.querySelectorAll('details')].map(d => [d.id, d.open]))
const status = document.getElementById('fold-status')
const before = folds()
const clicks = buttons.map(b => { b.click(); return { folds: folds(), said: status.textContent } })
return {
  section: { parent: sec.parentElement.id, after: (p => p && p.id)([...sec.parentElement.children].slice(0, [...sec.parentElement.children].indexOf(sec)).filter(e => !e.classList.contains('page-top')).pop()),
    kids: [...sec.children].map(e => e.localName + (e.id ? '#' + e.id : '') + (e.getAttribute('class') ? '.' + e.getAttribute('class') : '')) },
  h3: h3 && { id: h3.id, text: tx(h3), icon: ic(h3), ...st(h3, 'fontSize', 'fontWeight') },
  count: count && { text: tx(count), ...st(count, 'color', 'fontSize') },
  buttons: buttons.map(b => ({ type: b.getAttribute('type'), text: tx(b), ...st(b, 'fontSize', 'borderTopLeftRadius', 'borderTopColor', 'backgroundColor') })),
  cards, before, clicks,
}
JS
STEPS_JS="$PROBE_JS"$'\n'"$STEPS_JS"

# STEPS_CHECK: python for probe_py on STEPS_JS's JSON (rd.md requirement 9), given each card as [n, kind classes, title,
# wave line, parallel, summary line or null, chips as [text, classes, colour, icon or null]], as argv 2 on as JSON.
heredoc STEPS_CHECK <<'PY'
want = json.loads(sys.argv[2])
KIND = {"k-s1": "#c58af9", "k-s3": "#56b6c2", "k-s6": "#f78c6c", "k-s5": "#e8b04b", "k-s9": "#9aa4ae", "k-s4": "#7ee787", "k-other": "#b0b7c3"}
def rgb(h):
    return "rgb(%d, %d, %d)" % tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
need(R["section"] is not None, "no section#steps")
cards = R["cards"]
need([c["id"] for c in cards] == ["step-%d" % w[0] for w in want], "cards %r" % [c["id"] for c in cards])
for c, (n, kinds, title, wave, par, first, chips) in zip(cards, want):
    name = c["id"]
    # The card: closed, radius 12px (mockup.html:130), the card colour, edged in #687488 for the mockup's #2a2f37.
    need(not c["open"] and c["cls"] == "step " + kinds[0], "%s: classes %r, open %r" % (name, c["cls"], c["open"]))
    need((c["borderTopLeftRadius"], hexof(c["backgroundColor"]), hexof(c["borderTopColor"]), c["position"], c["overflow"]) == ("12px", "#171a20", "#687488", "relative", "hidden"), "%s's card %r" % (name, c))
    # The stripe: a 5px ::before down the left edge in the kind colour, or a 180deg blend of each kind's colour at
    # kindStops' offsets (mockup.html:131, :955-956).
    s = c["stripe"]
    need((s["content"], s["width"], s["left"], s["top"], s["bottom"], s["position"]) == ('""', "5px", "0px", "0px", "0px", "absolute"), "%s's stripe %r" % (name, s))
    if len(kinds) == 1:
        need(hexof(s["backgroundColor"]) == KIND[kinds[0]] and s["backgroundImage"] == "none", "%s's stripe colour %r" % (name, s))
    else:
        k = len(kinds)
        stops = ["%s %g%%" % (rgb(KIND[cls]), round(100 * o, 2)) for i, cls in enumerate(kinds)
                 for o in (max(0, i / k + (0.15 if i else 0)), min(1, (i + 1) / k - (0.15 if i < k - 1 else 0)))]
        need(s["backgroundImage"] == "linear-gradient(%s)" % ", ".join(stops) and s["backgroundColor"] == "rgba(0, 0, 0, 0)", "%s's stripe gradient %r" % (name, s))
    # The summary: a grid of the chevron's 14px column, the badge's 28px, the title and the chips (mockup.html:132),
    # padded 14px 24px 14px 18px; its h3 a subgrid of the badge and the title, read `<n> <title>`.
    sm = c["summary"]
    need(sm["kids"][:2] == ["h3", "span.waits"] and sm["kids"][-1] == "span.tags" and sm["kids"][2:-1] == (["span.first"] if first is not None else []), "%s's summary holds %r" % (name, sm["kids"]))
    need(sm["display"] == "grid" and sm["gridTemplateColumns"].split()[:2] == ["14px", "28px"] and len(sm["gridTemplateColumns"].split()) == 4, "%s's summary grid %r" % (name, sm))
    need((sm["paddingTop"], sm["paddingLeft"]) == ("14px", "18px"), "%s's summary padding %r" % (name, sm))
    hd = c["h3"]
    need(hd["kids"] == ["span.num", "span.title"] and hd["text"] == "%d %s" % (n, title) and hd["display"] == "grid", "%s's h3 %r" % (name, hd))
    need(hd["gridTemplateColumns"].startswith("subgrid"), "%s's h3 isn't a subgrid: %r" % (name, hd))
    # The badge 18 + 14 + 12 px in, the title 28 + 12 after it, and the wave and summary lines under the title.
    need(sm["lefts"] == [44, 84, 84] + ([84] if first is not None else [None]), "%s's columns start at %r" % (name, sm["lefts"]))
    # The badge: 28×28, radius 6px, #272b33 for the mockup's #2b3039 (rd.md requirement 17), 600 13px mono
    # (mockup.html:109); the title 600 16px (:134).
    b = c["num"]
    need((b["text"], b["w"], b["h"], b["borderTopLeftRadius"], hexof(b["backgroundColor"]), b["fontWeight"], b["fontSize"]) == (str(n), 28, 28, "6px", "#272b33", "600", "13px"), "%s's badge %r" % (name, b))
    need("monospace" in b["fontFamily"] and hexof(b["color"]) == "#e6e8eb", "%s's badge font %r" % (name, b))
    t = c["title"]
    need((t["text"], t["fontWeight"], t["fontSize"]) == (title, "600", "16px"), "%s's title %r" % (name, t))
    # The wave line: 12.5px muted, `wave <n>` 600 in the text colour or #9cc3ff with steps beside it, and the
    # ` · parallel with …` part in #9cc3ff (mockup.html:137-139).
    w = c["waits"]
    need((w["text"], w["fontSize"], hexof(w["color"]), w["fontWeight"]) == (wave, "12.5px", "#a3aab3", "400"), "%s's wave line %r" % (name, w))
    v = c["wv"]
    need((v["cls"], v["text"], v["fontWeight"], hexof(v["color"])) == ("wv par" if par else "wv", wave.split(" · ")[0], "600", "#9cc3ff" if par else "#e6e8eb"), "%s's wave %r" % (name, v))
    p = c["parw"]
    need((p is None) if not par else (p is not None and p["text"] == "· " + wave.split(" · ")[-1] and hexof(p["color"]) == "#9cc3ff"), "%s's parallel part %r" % (name, p))
    # The summary line: stepSummary as text alone, 14px muted, shown while the card is closed (mockup.html:135-136).
    f = c["first"]
    if first is None:
        need(f is None, "%s has a summary line %r" % (name, f))
    else:
        need((f["text"], f["elements"], f["display"], f["fontSize"], hexof(f["color"])) == (first, 0, "block", "14px", "#a3aab3"), "%s's summary line %r" % (name, f))
    # The chips: each kind with its icon, its colour as text and border on no fill (mockup.html:117); a red checks
    # change, mechanical and the file count in the plain tag style (:112, :115); apart as phrases in a text dump.
    got = [[x["text"], x["cls"], hexof(x["color"]), x["icon"]] for x in c["tags"]]
    need(got == chips, "%s's chips %r" % (name, got))
    for x, (_, cls, colour, icon) in zip(c["tags"], chips):
        border, fill = {"#ffb4ab": ("#bf5353", "#2a1414"), "#a3aab3": ("#687488", "#1d2128")}.get(colour, (colour, "transparent"))
        need((hexof(x["borderTopColor"]), hexof(x["backgroundColor"])) == (border, fill), "%s's chip %r" % (name, x))
        need(icon is None or hexof(x["iconColor"]) == colour, "%s's chip icon %r" % (name, x))
    need(c["tagsNodes"] == " ".join(["el"] * len(chips)).replace(" ", "| |").split("|"), "%s's chips are not apart: %r" % (name, c["tagsNodes"]))
    need(sm["text"] == " ".join([hd["text"], wave] + ([first] if first is not None else []) + [x[0] for x in chips]), "%s's summary reads %r" % (name, sm["text"]))
PY

@test "the steps section has its heading count and open all and close all" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$STEPS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
# The section: in main after The plan, its heading, count and buttons first, then a card per step.
sec = R["section"]
need(sec is not None, "no section#steps")
need((sec["parent"], sec["after"]) == ("main", "plan"), "section#steps sits in #%s after #%s" % (sec["parent"], sec["after"]))
need(sec["kids"] == ["h3#steps-title", "span.count", "button", "button"] + ["details#step-%d.step %s" % (n, k) for n, k in
     ((1, "k-s3"), (2, "k-s3"), (3, "k-s4"), (4, "k-s9"))], "section#steps holds %r" % sec["kids"])
# The heading `Steps` with the list-checks icon, 600 15px, and the count in the muted 14px (mockup.html:140-141, :1119).
h = R["h3"]
need((h["id"], h["text"], h["icon"], h["fontSize"], h["fontWeight"]) == ("steps-title", "Steps", "list-checks", "15px", "600"), "the heading %r" % h)
c = R["count"]
need((c["text"], hexof(c["color"]), c["fontSize"]) == ("4 · in build order · click a step to open it", "#a3aab3", "14px"), "the count %r" % c)
# The buttons: type button, 13px, radius 6px, the card colour edged in #687488 (mockup.html:143).
need([(b["type"], b["text"], b["fontSize"], b["borderTopLeftRadius"], hexof(b["borderTopColor"]), hexof(b["backgroundColor"])) for b in R["buttons"]] ==
     [("button", "Open all", "13px", "6px", "#687488", "#171a20"), ("button", "Close all", "13px", "6px", "#687488", "#171a20")], "the buttons %r" % R["buttons"])
# Open all opens every step card and Close all closes them; no other fold changes, and each says so in #fold-status.
before = R["before"]
steps = [k for k in before if re.match(r"step-\d+$", k)]
need(len(steps) == 4 and not any(before[k] for k in steps), "the folds before %r" % before)
# The code folds inside the step cards, step-<n>-<part>-code, aren't other folds.
others = {k: v for k, v in before.items() if not k.startswith("step-")}
need(others == {"ticket": False, "design": True, "waves": True, "risks": True, "rest": False, "history": False}, "the other folds %r" % others)
for click, isOpen, said in zip(R["clicks"], (True, False), ("Every step open", "Every step closed")):
    need(all(click["folds"][k] is isOpen for k in steps), "after %r the step cards are %r" % (said, click["folds"]))
    need({k: v for k, v in click["folds"].items() if not k.startswith("step-")} == others, "%r changed another fold: %r" % (said, click["folds"]))
    need(click["said"] == said, "the status line reads %r, not %r" % (click["said"], said))
print("ok")
PY
}

@test "a collapsed step row has a kind stripe a number badge the wave line a summary and chips" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  # The demo: a single-kind stripe, step 3's `tests` kind in slot 4 with its flask icon, and two Whys over 110 cut at
  # a space.
  probe "$STEPS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
[[1, ["k-s3"], "Replace the legacy writer with an export command", "wave 1 · starts first · parallel with steps 3, 4", true,
  "app/legacy_csv.py never quotes a field and nothing imports it; the command reads DATA_FILE through load()…",
  [["backend", "kind k-s3 tag", "#56b6c2", "server"], ["3 files", "tag", "#a3aab3", null]]],
 [2, ["k-s3"], "Quote every field", "wave 2 · after step 1", false, "a customer name with a comma or a quote must stay one column.",
  [["backend", "kind k-s3 tag", "#56b6c2", "server"], ["1 file", "tag", "#a3aab3", null]]],
 [3, ["k-s4"], "Tests for quoting and the empty file", "wave 1 · starts first · parallel with steps 1, 4", true,
  "eval rows 2 and 3 need a test each, for a name with a comma, one with a quote, and an empty file. It only…",
  [["tests", "kind k-s4 tag", "#7ee787", "flask-conical"], ["1 file", "tag", "#a3aab3", null]]],
 [4, ["k-s9"], "The README names export", "wave 1 · starts first · parallel with steps 1, 3", true, "users look for a command in the README\u0027s list.",
  [["docs", "kind k-s9 tag", "#9aa4ae", "book"], ["1 file", "tag", "#a3aab3", null]]]]
J
)" <<PY
$STEPS_CHECK
print("ok")
PY
  # The visuals fixture: steps 1 and 4 have two kinds each, so their stripes blend both colours.
  use_visuals
  render
  [ "$status" -eq 0 ]
  probe "$STEPS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
[[1, ["k-s1", "k-s3"], "Add the export button", "wave 1 · starts first · parallel with step 4", true,
  "<pre><code>def shown(): return 1</code></pre> the button starts an export.",
  [["frontend", "kind k-s1 tag", "#c58af9", "monitor"], ["backend", "kind k-s3 tag", "#56b6c2", "server"], ["2 files", "tag", "#a3aab3", null]]],
 [2, ["k-s3"], "Serve the export api", "wave 2 · after step 1", false, "the api takes the button\u0027s request and starts a job.",
  [["backend", "kind k-s3 tag", "#56b6c2", "server"], ["1 file", "tag", "#a3aab3", null]]],
 [3, ["k-s6"], "Queue the export jobs", "wave 3 · after step 2", false, "a long export runs as a job, and the old exporter goes.",
  [["data", "kind k-s6 tag", "#f78c6c", "database"], ["3 files", "tag", "#a3aab3", null]]],
 [4, ["k-s9", "k-s5"], "Document the export", "wave 1 · starts first · parallel with step 1", true, "people find the export from the guide, and CI checks the guide.",
  [["docs", "kind k-s9 tag", "#9aa4ae", "book"], ["ci", "kind k-s5 tag", "#e8b04b", "zap"], ["2 files", "tag", "#a3aab3", null]]]]
J
)" <<PY
$STEPS_CHECK
print("ok")
PY
  # A copy of render-plan with step 3's Kind line removed, so its one file, app/columns.py, matching no path rule,
  # leaves it kindless (`other`), and step 2's Why a 120-code-point first word, cut at 109 with `…`; step 2's `tests`
  # kind is a k-s4 chip with its flask icon, its stripe a blend of backend and tests.
  SLUG=report-csv
  T="$WORK/.tasks/$SLUG"
  PAGE="$T/plan.html"
  word=$(printf 'w%.0s' $(seq 1 120))
  python3 - "$FIX/plan.md" "$word" > "$T/plan.md" <<'PY'
import sys
text = open(sys.argv[1], encoding="utf-8").read()
for old, new in (("   - Commit: Name the columns\n   - Kind: backend\n", "   - Commit: Name the columns\n"),
                 ("   - Why: the csv writer quotes commas.", "   - Why: %s the csv writer quotes commas." % sys.argv[2])):
    assert text.count(old) == 1, old
    text = text.replace(old, new)
sys.stdout.write(text)
PY
  render
  [ "$status" -eq 0 ]
  probe "$STEPS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<J
[[1, ["k-s3"], "Add the CSV route", "wave 1 · starts first · parallel with step 3", true, "the report needs a route that answers with a file.",
  [["backend", "kind k-s3 tag", "#56b6c2", "server"], ["2 files", "tag", "#a3aab3", null]]],
 [2, ["k-s3", "k-s4"], "Use the writer", "wave 2 · after step 1 · parallel with step 4", true, "${word:0:109}…",
  [["backend", "kind k-s3 tag", "#56b6c2", "server"], ["tests", "kind k-s4 tag", "#7ee787", "flask-conical"], ["5 files", "tag", "#a3aab3", null]]],
 [3, ["k-other"], "Name the columns", "wave 1 · starts first · parallel with step 1", true, "the first row names the columns.",
  [["other", "kind k-other tag", "#b0b7c3", "shapes"], ["1 file", "tag", "#a3aab3", null]]],
 [4, ["k-s9"], "Document the route step-four-control", "wave 2 · after step 3 · parallel with step 2", true, "people find the route from the guide.",
  [["docs", "kind k-s9 tag", "#9aa4ae", "book"], ["1 file", "tag", "#a3aab3", null]]]]
J
)" <<PY
$STEPS_CHECK
print("ok")
PY
  # A copy whose step 3 Files list also holds the Checks changes path, .github/workflows/ci.yml, and whose step 4 is
  # mechanical: only step 3 has the red checks change chip, and only step 4 the mechanical one.
  python3 - "$FIX/plan.md" > "$T/plan.md" <<'PY'
import sys
text = open(sys.argv[1], encoding="utf-8").read()
for old, new in (("`app/columns.py` · requirements: 3", "`app/columns.py`, `.github/workflows/ci.yml` · requirements: 3"),
                 ("`docs/export.md` · requirements: 3", "`docs/export.md` · requirements: 3 · mechanical")):
    assert text.count(old) == 1, old
    text = text.replace(old, new)
sys.stdout.write(text)
PY
  render
  [ "$status" -eq 0 ]
  probe "$STEPS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
[[1, ["k-s3"], "Add the CSV route", "wave 1 · starts first · parallel with step 3", true, "the report needs a route that answers with a file.",
  [["backend", "kind k-s3 tag", "#56b6c2", "server"], ["2 files", "tag", "#a3aab3", null]]],
 [2, ["k-s3", "k-s4"], "Use the writer", "wave 2 · after step 1 · parallel with step 4", true, "the csv writer quotes commas. <pre><code>x = 1</code></pre>",
  [["backend", "kind k-s3 tag", "#56b6c2", "server"], ["tests", "kind k-s4 tag", "#7ee787", "flask-conical"], ["5 files", "tag", "#a3aab3", null]]],
 [3, ["k-s3"], "Name the columns", "wave 1 · starts first · parallel with step 1", true, "the first row names the columns.",
  [["backend", "kind k-s3 tag", "#56b6c2", "server"], ["checks change", "tag red", "#ffb4ab", null], ["2 files", "tag", "#a3aab3", null]]],
 [4, ["k-s9"], "Document the route step-four-control", "wave 2 · after step 3 · parallel with step 2", true, "people find the route from the guide.",
  [["docs", "kind k-s9 tag", "#9aa4ae", "book"], ["mechanical", "tag", "#a3aab3", null], ["1 file", "tag", "#a3aab3", null]]]]
J
)" <<PY
$STEPS_CHECK
print("ok")
PY
}

# CARD_JS: each step card opened, and its body's facts: each block's class, label, icon and colours, the Meets lines,
# the code boxes, the label grid, the file rows, the tests by file and the findings.
heredoc CARD_JS <<'JS'
const ic = e => { const i = e && e.querySelector('[data-icon]'); return i && i.getAttribute('data-icon') }
const cards = [...document.querySelectorAll('details.step')].map(d => {
  d.open = true
  const first = d.querySelector(':scope > summary > span.first'), body = d.querySelector(':scope > div.sbody')
  const q = sel => (body === null ? [] : [...body.querySelectorAll(sel)])
  return {
    id: d.id, first: first && st(first, 'display'), dls: d.querySelectorAll('dl').length,
    blocks: body && [...body.children].map(g => {
      const l = g.querySelector(':scope > p.lbl')
      return { cls: g.getAttribute('class'), role: g.getAttribute('role'), named: l !== null && l.id !== '' && g.getAttribute('aria-labelledby') === l.id,
        label: tx(l), icon: ic(l), lbl: st(l, 'color', 'fontSize', 'textTransform'), ...st(g, 'backgroundColor', 'borderTopColor', 'borderTopLeftRadius') }
    }),
    meets: q('ul.reqs > li').map(li => {
      const a = li.querySelector(':scope > a'), rt = li.querySelector('span.rt'), from = li.querySelector('span.from')
      return { text: tx(li), href: a && a.getAttribute('href'), strong: a && tx(a.querySelector(':scope > strong')), title: tx(rt), titleEls: rt && rt.children.length,
        from: tx(from), fromColor: from && getComputedStyle(from).color }
    }),
    boxes: q('div.codebox').map(b => {
      const lang = b.querySelector(':scope > span.lang'), pre = b.querySelector(':scope > pre')
      return { lang: lang && { text: tx(lang), ...st(lang, 'fontSize', 'textTransform', 'color') },
        pre: pre && { label: pre.getAttribute('aria-label'), role: pre.getAttribute('role'), tabindex: pre.getAttribute('tabindex'), text: pre.textContent },
        ...st(b, 'backgroundColor', 'borderTopLeftRadius') }
    }),
    kv: q('div.kv > div.pair > span.k').map(k => [tx(k), ic(k)]),
    kvCols: body && body.querySelector('div.kv') && getComputedStyle(body.querySelector('div.kv')).gridTemplateColumns.split(' ')[0],
    files: q('ul.files > li').map(li => {
      const op = li.querySelector('span.op')
      return { op: op && [tx(op), getComputedStyle(op).color], path: tx(li.querySelector('span.fp')),
        counts: [...li.querySelectorAll('span.ea, span.ed')].map(c => [c.getAttribute('class'), tx(c), tx(c.querySelector('.sr-only')), getComputedStyle(c).color]) }
    }),
    runs: q('div.run').map(r => ({ file: tx(r.querySelector(':scope > div.test > p.file')), bg: getComputedStyle(r).backgroundColor,
      tests: [...r.querySelectorAll(':scope > div.test > p.name')].map(n => ({ text: tx(n), raw: n.textContent, links: [...n.querySelectorAll('a.tag')].map(a => [tx(a), a.getAttribute('href')]),
        before: getComputedStyle(n, '::before').content, ...st(n, 'fontWeight', 'fontSize', 'fontFamily', 'color'),
        why: n.nextElementSibling && n.nextElementSibling.matches('p.why') ? tx(n.nextElementSibling) : null })) })),
    finds: q('ul.finds > li').map(li => {
      const t = li.querySelector('span.tag'), a = li.querySelector('span.answered')
      return { text: tx(li), tag: t && [t.getAttribute('class'), tx(t), getComputedStyle(t).color, getComputedStyle(t).backgroundColor],
        answered: a && [tx(a), getComputedStyle(a).color, a === li.lastElementChild] }
    }),
  }
})
return { cards }
JS
CARD_JS="$PROBE_JS"$'\n'"$CARD_JS"

# CARD_CHECK: python for probe_py on CARD_JS's JSON (rd.md requirement 10), given each card as [n, blocks as
# [class, label, icon], Meets lines as [text, href], label grid rows as [name, icon], files as [badge or null, path,
# counts as [text, words]], tests as [file, [[name line, links, Asserts line]]], findings as [tag classes, tag text,
# title], commit text or null], as argv 2 on as JSON.
heredoc CARD_CHECK <<'PY'
want = json.loads(sys.argv[2])
BADGE = {"new": "#8fe39a", "edit": "#f2cc8f", "delete": "#ff8a80", "renamed": "#9cc3ff"}
COUNT = {"ea": "#8fe39a", "ed": "#ff8a80"}
cards = {c["id"]: c for c in R["cards"]}
need(sorted(cards) == sorted("step-%d" % w[0] for w in want), "cards %r" % sorted(cards))
for n, blocks, meets, kv, files, tests, finds, commit in want:
    c = cards["step-%d" % n]
    name = c["id"]
    # Opened: the summary line hides (mockup.html:136), and the dl fields are gone.
    need(c["first"] is None or c["first"]["display"] == "none", "%s: span.first shows when open: %r" % (name, c["first"]))
    need(c["dls"] == 0, "%s still has a dl" % name)
    # The blocks in order, each a group named by its p.lbl, but the label grid, which names its own rows.
    got = [[b["cls"], b["label"], b["icon"]] for b in c["blocks"]]
    need(got == blocks, "%s, blocks %r, want %r" % (name, got, blocks))
    for b in c["blocks"]:
        if b["cls"] in ("sec kv", "lbl code-lbl", "step-row"):
            continue
        need(b["role"] == "group" and b["named"], "%s: %r is not a group named by its label" % (name, b["label"]))
        # Why on #111b2a and Trade-offs on #241d10 (mockup.html:161-162), radius 8px, edged in the blue and amber borders
        # that pass 3:1, each label in its callout colour; every other label muted. All 12px uppercase (:147, :163-164).
        colours = {"callout blue": ("#111b2a", "#4574ba", "8px", "#9cc3ff"), "callout amber": ("#241d10", "#92712c", "8px", "#f2cc8f")}.get(b["cls"])
        if colours:
            need((hexof(b["backgroundColor"]), hexof(b["borderTopColor"]), b["borderTopLeftRadius"], hexof(b["lbl"]["color"])) == colours, "%s, %s callout %r" % (name, b["label"], b))
        else:
            need(hexof(b["lbl"]["color"]) == "#a3aab3", "%s, %s label %r" % (name, b["label"], b["lbl"]))
        need((b["lbl"]["fontSize"], b["lbl"]["textTransform"]) == ("12px", "uppercase"), "%s, %s label %r" % (name, b["label"], b["lbl"]))
    # Meets: R<n> in a strong linking to its matrix row, the title as text alone, then the muted from line (mockup.html:1105).
    got = [[m["text"], m["href"]] for m in c["meets"]]
    need(got == meets, "%s, Meets %r, want %r" % (name, got, meets))
    for m, (_, href) in zip(c["meets"], meets):
        need(m["strong"] == "R" + href.split("-")[1] and m["titleEls"] == 0 and hexof(m["fromColor"]) == "#a3aab3", "%s, Meets line %r" % (name, m))
    # The code boxes: #0b0d10, radius 8px, each led by its 11px uppercase label in #8b949e (mockup.html:155-156).
    for b in c["boxes"]:
        need((hexof(b["backgroundColor"]), b["borderTopLeftRadius"]) == ("#0b0d10", "8px"), "%s, code box %r" % (name, b))
        need(b["lang"] is None or (b["lang"]["fontSize"], b["lang"]["textTransform"], hexof(b["lang"]["color"])) == ("11px", "uppercase", "#8b949e"), "%s, code label %r" % (name, b["lang"]))
        need((b["pre"]["role"], b["pre"]["tabindex"]) == ("region", "0"), "%s, %s is not a region" % (name, b["pre"]["label"]))
    diff = [b for b in c["boxes"] if b["pre"]["label"] == "Diff, step %d" % n]
    need(all(b["lang"]["text"] == "planned change · removed lines in red" for b in diff), "%s, Diff label %r" % (name, diff))
    # Reuses, Follows and Files in the 112px label grid (mockup.html:149), each label with its icon.
    need(c["kv"] == kv, "%s, label grid %r, want %r" % (name, c["kv"], kv))
    need(not kv or c["kvCols"] == "112px", "%s, label column %r" % (name, c["kvCols"]))
    # Files: the badge from the files.tsv letter in its colour (mockup.html:153), the path, and +N −M from files.tsv only.
    got = [[f["op"][0] if f["op"] else None, f["path"], [[x[1], x[2]] for x in f["counts"]]] for f in c["files"]]
    need(got == files, "%s, files %r, want %r" % (name, got, files))
    for f in c["files"]:
        need(f["op"] is None or hexof(f["op"][1]) == BADGE[f["op"][0]], "%s, badge %r" % (name, f["op"]))
        need(all(hexof(x[3]) == COUNT[x[0]] for x in f["counts"]), "%s, counts %r" % (name, f["counts"]))
    # Tests by file, each on #1d2128: its name 600 13px mono in #8fe39a after a CSS › with empty alt text, then its
    # requirement links, then the Asserts line (mockup.html:157-159).
    got = [[r["file"], [[t["text"], t["links"], t["why"]] for t in r["tests"]]] for r in c["runs"]]
    need(got == tests, "%s, tests %r, want %r" % (name, got, tests))
    for r in c["runs"]:
        need(hexof(r["bg"]) == "#1d2128", "%s, test run %r" % (name, r["bg"]))
        for t in r["tests"]:
            need((t["fontWeight"], t["fontSize"], hexof(t["color"]), t["before"]) == ("600", "13px", "#8fe39a", '"›" / ""') and "monospace" in t["fontFamily"], "%s, test name %r" % (name, t))
            need("›" not in t["raw"], "%s, test name holds the glyph as text: %r" % (name, t["raw"]))
    # Review: each finding: its tag, red important or amber nit with its ID, then its title as text, and last, when the
    # revision awaiting review answers it, a muted `answered in round <n>`.
    got = [[f["tag"][0], f["tag"][1], f["text"][len(f["tag"][1]) + 1:]] for f in c["finds"]]
    need(got == finds, "%s, findings %r, want %r" % (name, got, finds))
    for f in c["finds"]:
        a = f["answered"]
        need(a is None or (a[0].startswith("answered in round ") and f["text"].endswith(" " + a[0]) and hexof(a[1]) == "#a3aab3" and a[2]), "%s, answered %r" % (name, a))
        need((hexof(f["tag"][2]), hexof(f["tag"][3])) == {"tag red": ("#ffb4ab", "#2a1414"), "tag amber": ("#f2cc8f", "#241d10")}[f["tag"][0]], "%s, tag %r" % (name, f["tag"]))
    # Commit: the last box, labelled `planned commit · the builder may deviate`, its pre named `Commit, step <n>`.
    got = [b for b in c["boxes"] if b["pre"]["label"] == "Commit, step %d" % n]
    if commit is None:
        need(not got, "%s has a commit box" % name)
    else:
        need(len(got) == 1 and got[0] is c["boxes"][-1] and got[0]["lang"]["text"] == "planned commit · the builder may deviate", "%s, commit box %r" % (name, got))
        need(got[0]["pre"]["text"] == commit, "%s, commit %r, want %r" % (name, got[0]["pre"]["text"], commit))
print("ok")
PY

@test "an opened step card has why trade offs meets files tests review and commit blocks" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  # The demo: step 1 holds new, edit and delete badges, two top risks and a finding; step 3 its tests, whose file it
  # lists; steps 1 and 2 build R3 and R2 but list no test file, so they show no Tests block.
  probe "$CARD_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
[[1, [["callout blue", "Why", "lightbulb"], ["callout amber", "Trade-offs and risks", "scale"], ["sec", "Meets", "target"], ["lbl code-lbl", null, null],
      ["sec", "Diff · app/report.py", "code"], ["sec kv", null, null], ["sec", "Review, round 1", "message-square"], ["sec", "Commit", "git-commit-horizontal"], ["step-row", null, null]],
  [["R1 Export prints CSV · from AC1", "#req-1"], ["R3 An empty file still has a header · from AC1", "#req-3"]],
  [["Reuses", "link"], ["Files", "file"]],
  [["edit", "app/report.py", []], ["new", "app/export_cli.py", []], ["delete", "app/legacy_csv.py", [["+0 lines added", "lines added"], ["−12 lines removed", "lines removed"]]]],
  [], [["tag red", "important L1", "Ignored argument answered in round 2"]],
  "git add app/report.py app/export_cli.py app/legacy_csv.py\ngit commit -m \"Add the export command and delete the legacy CSV writer\""],
 [2, [["callout blue", "Why", "lightbulb"], ["callout amber", "Trade-offs and risks", "scale"], ["sec", "Meets", "target"], ["lbl code-lbl", null, null], ["sec kv", null, null],
      ["sec", "Review, round 1", "message-square"], ["sec", "Commit", "git-commit-horizontal"], ["step-row", null, null]],
  [["R2 Fields are quoted · from AC2", "#req-2"]], [["Follows", "compass"], ["Files", "file"]], [["edit", "app/report.py", []]], [],
  [["tag red", "important T2", "Untested quote character answered in round 2"]],
  "git add app/report.py\ngit commit -m \"Quote export fields with csv.writer\""],
 [3, [["callout blue", "Why", "lightbulb"], ["sec", "Meets", "target"], ["lbl code-lbl", null, null], ["sec kv", null, null], ["sec", "Tests", "flask-conical"],
      ["sec", "Commit", "git-commit-horizontal"], ["step-row", null, null]],
  [["R2 Fields are quoted · from AC2", "#req-2"], ["R3 An empty file still has a header · from AC1", "#req-3"]],
  [["Reuses", "link"], ["Files", "file"]], [["edit", "tests/test_report.py", []]],
  [["tests/test_report.py", [["test_export_quotes R2", [["R2", "#req-2"]], "Asserts A name with a comma and one with a quote each stay one column. Fails without the change: There is no export command."],
                             ["test_export_empty R3", [["R3", "#req-3"]], "Asserts An empty file exports only the header row. Fails without the change: There is no export command."]]]],
  [], "git add tests/test_report.py\ngit commit -m \"Test export quoting and the empty file\""],
 [4, [["callout blue", "Why", "lightbulb"], ["sec", "Meets", "target"], ["lbl code-lbl", null, null], ["sec kv", null, null], ["sec", "Commit", "git-commit-horizontal"], ["step-row", null, null]],
  [["R4 Docs: add export to the commands in README.md. · the plan\u0027s own", "#req-4"]], [["Files", "file"]], [["edit", "README.md", []]], [], [],
  "git add README.md\ngit commit -m \"Name export in the README\""]]
J
)" <<< "$CARD_CHECK"
  # The text dump: no test name draws its › as text.
  dump_dom "$PAGE"
  dom_py "$DOM" <<'PY'
names = [p for p in MAIN.all("p") if p.attrs.get("class") == "name"]
need(len(names) == 2 and not [p for p in names if "›" in p.text()], "the test names in the dump: %r" % [p.text() for p in names])
PY
  # The visuals fixture: a renamed file, a Sketch in a box labelled by its language, and tests whose files no step
  # lists, each given to the steps that name its requirement.
  use_visuals
  render
  [ "$status" -eq 0 ]
  probe "$CARD_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
[[1, [["callout blue", "Why", "lightbulb"], ["sec", "Meets", "target"], ["lbl code-lbl", null, null], ["sec", "Diff · web/ExportButton.tsx", "code"], ["sec", "Sketch", "code"],
      ["sec kv", null, null], ["sec", "Tests", "flask-conical"], ["sec", "Commit", "git-commit-horizontal"], ["step-row", null, null]],
  [["R1 An export button · from AC1", "#req-1"]], [["Files", "file"]], [["new", "web/ExportButton.tsx", []], ["edit", "shared/export.ts", []]],
  [["web/ExportButton.test.tsx", [["the button starts an export R1", [["R1", "#req-1"]], "Asserts A click posts to the export api. Fails without the change: There is no button."]]]],
  [], "git add web/ExportButton.tsx shared/export.ts\ngit commit -m \"Add the export button\""],
 [2, [["callout blue", "Why", "lightbulb"], ["sec", "Meets", "target"], ["lbl code-lbl", null, null], ["sec", "Sketch", "code"], ["sec kv", null, null], ["sec", "Tests", "flask-conical"],
      ["sec", "Commit", "git-commit-horizontal"], ["step-row", null, null]],
  [["R1 An export button · from AC1", "#req-1"], ["R2 An export api · from AC1, AC2", "#req-2"]], [["Files", "file"]], [["renamed", "server/export.js", []]],
  [["web/ExportButton.test.tsx", [["the button starts an export R1", [["R1", "#req-1"]], "Asserts A click posts to the export api. Fails without the change: There is no button."]]]],
  [], "git add server/export.js\ngit commit -m \"Serve the export api\""],
 [3, [["callout blue", "Why", "lightbulb"], ["sec", "Meets", "target"], ["lbl code-lbl", null, null], ["sec", "Sketch", "code"], ["sec kv", null, null], ["sec", "Tests", "flask-conical"],
      ["sec", "Commit", "git-commit-horizontal"], ["step-row", null, null]],
  [["R3 A job queue · from AC2", "#req-3"]], [["Files", "file"]],
  [["new", "server/queries/jobs.js", []], ["delete", "app/old.py", [["+0 lines added", "lines added"], ["−12 lines removed", "lines removed"]]], ["delete", "assets/logo.png", []]],
  [["server/queries/jobs.test.js", [["a job is queued R3", [["R3", "#req-3"]], "Asserts The export is queued as one job. Fails without the change: There is no queue."]]]],
  [], "git add server/queries/jobs.js app/old.py assets/logo.png\ngit commit -m \"Queue the export jobs\""],
 [4, [["callout blue", "Why", "lightbulb"], ["sec", "Meets", "target"], ["lbl code-lbl", null, null], ["sec kv", null, null], ["sec", "Commit", "git-commit-horizontal"], ["step-row", null, null]],
  [["R4 Docs · the plan\u0027s own", "#req-4"]], [["Files", "file"]], [["edit", "docs/export.md", []], [null, ".github/workflows/ci.yml", []]], [], [],
  "git add docs/export.md .github/workflows/ci.yml\ngit commit -m \"Document the export\""]]
J
)" <<< "$CARD_CHECK"
}

@test "the planned commit block passes the commit and paths to git literally" {
  needs_chrome
  # Step 1's Commit holds a backtick span, $(id), a quote, double quotes and a backslash, and its Files a path with a
  # semicolon; step 2's Commit holds !, a quote and $(id). Unquoted, $(id) and the backticks would expand, the ;
  # would split the command, and the quote would open one that never closes.
  python3 - "$T/plan.md" <<'PY'
import sys
path = sys.argv[1]
text = open(path, encoding="utf-8").read()
for old, new in (("   - Commit: Add the CSV route\n", "   - Commit: Quote `x` $(id) it's \"done\" \\ ok\n"),
                 ("`app/routes.py` · requirements: 1", "`app/routes.py`, `app/a;b.py` · requirements: 1"),
                 ("   - Commit: Quote fields with the csv writer\n", "   - Commit: Fix it! it's $(id)\n")):
    assert text.count(old) == 1, old
    text = text.replace(old, new)
open(path, "w", encoding="utf-8").write(text)
PY
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  # Each block run in bash with a git that prints its arguments, one per line in <>: they arrive exactly as written.
  dom_py "$DOM" <<'PY'
import subprocess
stub = "git() { printf '<%s>\\n' \"$@\"; }\n"
for n, paths, message in ((1, ["app/report.py", "app/routes.py", "app/a;b.py"], "Quote `x` $(id) it's \"done\" \\ ok"),
                          (2, ["app/report.py", "tests/test_report.py", "app/legacy.py", "assets/logo.png", "docs/unlisted.md"], "Fix it! it's $(id)")):
    pre = [p for p in MAIN.all("pre") if p.attrs.get("aria-label") == "Commit, step %d" % n]
    need(len(pre) == 1, "want one Commit, step %d pre, found %d" % (n, len(pre)))
    block = pre[0].text()
    run = subprocess.run(["bash", "-c", stub + block], capture_output=True, text=True)
    need(run.returncode == 0, "step %d: the block exits %d: %s" % (n, run.returncode, run.stderr))
    want = "".join("<%s>\n" % a for a in ["add"] + paths + ["commit", "-m", message])
    need(run.stdout == want, "step %d: git got %r, want %r" % (n, run.stdout, want))
    # Pasted at an interactive prompt, history expansion reads a ! in double quotes: each ! sits in single quotes.
    line = block.split("\n")[1]
    need(line.count("!") == message.count("!") == line.count("\"'!'\""), "step %d: a ! outside single quotes: %r" % (n, line))
PY
}

# MATRIX_JS: the criteria matrix's facts: its section's heading and count, the table frame, each column header (a step
# header with its link, cut title, kind names, width rule and 3px kind border), each tbody band with its group row and
# its rows (Req, row header, each cell with its class, tint and pills, Verified by), the totals and the legend.
heredoc MATRIX_JS <<'JS'
const sec = document.getElementById("criteria")
const h2 = sec && sec.querySelector(":scope > h2")
const t = sec && sec.querySelector("table.matrix")
const rule = sel => { for (const s of document.styleSheets) for (const r of s.cssRules) if (r.selectorText === sel) return r.style; return null }
const pill = p => ({ cls: p.getAttribute("class"), text: tx(p), ...st(p, "backgroundColor", "color", "borderTopStyle", "borderTopColor", "borderTopLeftRadius", "fontSize", "fontWeight") })
const bare = c => { const k = c.cloneNode(true); k.querySelectorAll("a.cell-step").forEach(a => a.remove()); return tx(k) }
const cell = c => ({ tag: c.localName, cls: c.getAttribute("class"), scope: c.getAttribute("scope"), colspan: c.getAttribute("colspan"), text: bare(c),
  pills: [...c.querySelectorAll("span.pill")].map(pill), links: [...c.querySelectorAll("a")].map(a => [tx(a), a.getAttribute("href")]),
  ...st(c, "backgroundColor", "color") })
return {
  first: sec && sec.firstElementChild === h2,
  h2: h2 && { text: tx(h2), icon: h2.firstElementChild && h2.firstElementChild.getAttribute("data-icon") },
  count: sec && tx(sec.querySelector(":scope > span.count")),
  region: t && t.parentElement.getAttribute("role"),
  caption: t && tx(t.querySelector("caption")),
  table: st(t, "borderTopLeftRadius", "backgroundColor", "borderTopColor", "borderCollapse"),
  scWidth: rule(".matrix thead th.sc") && rule(".matrix thead th.sc").width,
  cols: t && [...t.querySelectorAll("thead th")].map(th => {
    const a = th.querySelector(":scope > a"), stt = th.querySelector(":scope > span.stt")
    return { cls: th.getAttribute("class"), scope: th.getAttribute("scope"), text: tx(th),
      link: a && { text: tx(a), href: a.getAttribute("href"), ...st(a, "fontWeight", "fontSize", "fontFamily") }, stt: tx(stt), sttEls: stt && stt.children.length,
      kinds: [...th.querySelectorAll(":scope > span.kinds .kind")].map(k => [tx(k), getComputedStyle(k).color]),
      ...st(th, "borderTopWidth", "borderTopStyle", "borderImageSource", "backgroundColor") }
  }),
  bands: t && [...t.tBodies].map(b => ({ cls: b.getAttribute("class"), rows: [...b.rows].map(r => ({ id: r.id, cls: r.getAttribute("class"), tabindex: r.getAttribute("tabindex"),
    cells: [...r.cells].map(cell), acl: r.querySelector("span.acl") && st(r.querySelector("span.acl"), "backgroundColor", "color", "fontFamily", "fontWeight") })) })),
  foot: t && t.tFoot && [...t.tFoot.rows].map(r => [...r.cells].map(cell)),
  legend: sec && [...sec.querySelectorAll(":scope > ul.legend > li")].map(li => ({ text: tx(li), pills: [...li.querySelectorAll("span.pill")].map(pill) })),
}
JS
MATRIX_JS="$PROBE_JS"$'\n'"$MATRIX_JS"

# MATRIX_CHECK: python for probe_py on MATRIX_JS's JSON (rd.md requirement 11), given as argv 2 on as JSON the h2, the
# count, the step headers as [text, kind classes, kind names], the bands as [group row text or null, its kind, rows as
# [id, Req, row header, cells as "B" builds / "Bt" builds and test / "e" enables / "" blank, Verified by, its links]],
# and the two totals rows.
heredoc MATRIX_CHECK <<'PY'
h2, count, heads, bands, totals = json.loads(sys.argv[2])
KIND = {"k-s1": "#c58af9", "k-s3": "#56b6c2", "k-s6": "#f78c6c", "k-s5": "#e8b04b", "k-s9": "#9aa4ae", "k-s4": "#7ee787", "k-other": "#b0b7c3"}
TINT = {"k-s1": "#272434", "k-s3": "#1d282f", "k-s6": "#2b2427", "k-s5": "#2a2824", "k-s9": "#23262d", "k-s4": "#202c29", "k-other": "#25282f"}
def rgb(h):
    return "rgb(%d, %d, %d)" % tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
# The section: the h2 first with the grid icon and the title, then the muted count; the table in its named region.
need(R["first"] and R["h2"] == {"text": h2, "icon": "grid-3x3"}, "the h2 %r" % R["h2"])
need(R["count"] == count, "the count %r" % R["count"])
need(R["region"] == "region" and R["caption"], "the table is not in its region with a caption")
# The card table (mockup.html:191): radius 10px on the card colour, edged in the line colour that passes 3:1.
need((R["table"]["borderTopLeftRadius"], hexof(R["table"]["backgroundColor"]), hexof(R["table"]["borderTopColor"]), R["table"]["borderCollapse"])
     == ("10px", "#171a20", "#687488", "separate"), "the table %r" % R["table"])
# The columns: Req, Requirement, a 76px header per step (mockup.html:195-197), Verified by.
cols = R["cols"]
need([c["text"] for c in cols] == ["Req", "Requirement"] + [h[0] for h in heads] + ["Verified by"], "columns %r" % [c["text"] for c in cols])
need(all(c["scope"] == "col" for c in cols), "a column header without scope=col")
need(R["scWidth"] == "76px", "the step header width rule %r" % R["scWidth"])
for c, (text, classes, kinds) in zip(cols[2:-1], heads):
    n = text.split()[1]
    need(c["cls"] == "sc " + classes[0], "step %s header class %r" % (n, c["cls"]))
    need(c["link"]["text"] == "Step " + n and c["link"]["href"] == "#step-" + n and (c["link"]["fontWeight"], c["link"]["fontSize"]) == ("600", "13px")
         and "monospace" in c["link"]["fontFamily"], "step %s header link %r" % (n, c["link"]))
    need(c["sttEls"] == 0, "step %s cut title holds an element" % n)
    # The 3px top border in the kind colour, or a 90deg blend of each kind for two or more (mockup.html:195, :1124).
    need((c["borderTopWidth"], c["borderTopStyle"]) == ("3px", "solid"), "step %s header border %r" % (n, c))
    src = c["borderImageSource"]
    need(src.startswith("linear-gradient(") and all(rgb(KIND[k]) in src for k in classes), "step %s border image %r" % (n, src))
    need(len(classes) == 1 or src.startswith("linear-gradient(90deg"), "step %s blend %r" % (n, src))
    need(rgb("#7d8590") not in src, "step %s border is the control colour" % n)
    need([k[0] for k in c["kinds"]] == kinds and len(kinds) == len(classes) and all(hexof(k[1]) == KIND[kc] for k, kc in zip(c["kinds"], classes)),
         "step %s kind names %r" % (n, c["kinds"]))
# The bands: each opens with its group row (on #161b23, its label chip in blue, mockup.html:262-265) but the one band of
# a plan with no ticket; the left-out band muted, never red; then the requirement rows.
got = []
for b in R["bands"]:
    rows = b["rows"]
    g = None
    if rows and rows[0]["cls"] == "grp":
        g = rows.pop(0)
        c = g["cells"]
        need(len(c) == 1 and c[0]["tag"] == "th" and c[0]["scope"] == "rowgroup" and c[0]["colspan"] == str(len(cols)), "a group row %r" % c)
        need(hexof(c[0]["backgroundColor"]) == "#161b23", "group row %r background" % c[0]["text"])
        need((hexof(g["acl"]["backgroundColor"]), hexof(g["acl"]["color"]), g["acl"]["fontWeight"]) == ("#111b2a", "#9cc3ff", "700") and "monospace" in g["acl"]["fontFamily"],
             "group label %r" % g["acl"])
        need(all(h.startswith("#req-") for _, h in c[0]["links"]), "group links %r" % c[0]["links"])
    out = []
    for r in rows:
        cs = r["cells"]
        need(cs[0]["tag"] == "td" and cs[0]["cls"] == "req" and cs[1]["tag"] == "th" and cs[1]["scope"] == "row", "row %r" % [x["text"] for x in cs])
        if b["cls"] == "left-out":
            need(len(cs) == 3 and cs[2]["colspan"] == str(len(cols) - 2), "left-out row %r" % [x["text"] for x in cs])
            for x in cs:
                need(hexof(x["color"]) == "#a3aab3", "left-out %r is not muted: %r" % (x["text"], x["color"]))
            out.append([r["id"], cs[0]["text"], cs[1]["text"], cs[2]["text"]])
            continue
        need(r["id"] == "req-" + cs[0]["text"][1:] and r["tabindex"] == "-1", "row %r id %r tabindex %r" % (cs[0]["text"], r["id"], r["tabindex"]))
        steps = cs[2:-1]
        need(len(steps) == len(heads) and cs[-1]["cls"] == "chk", "row %s cells %r" % (r["id"], [x["cls"] for x in cs]))
        marks = []
        for i, x in enumerate(steps):
            k = heads[i][1][0]
            p = x["pills"]
            mark = ""
            # A built cell tinted 9% of its kind (mockup.html:199), flattened; builds filled in the kind, ✓ test in green,
            # enables outlined dashed in muted (:268-270).
            need(x["cls"] in ("cell " + k, "cell %s b" % k, "cell %s blank" % k), "row %s step %d class %r" % (r["id"], i + 1, x["cls"]))
            if "b" in x["cls"].split():
                need(hexof(x["backgroundColor"]) == TINT[k], "row %s step %d tint %r" % (r["id"], i + 1, x["backgroundColor"]))
                need(p[0]["text"] == "builds" and (hexof(p[0]["backgroundColor"]), hexof(p[0]["color"]), p[0]["borderTopLeftRadius"], p[0]["fontWeight"]) == (KIND[k], "#0f1115", "999px", "600"),
                     "row %s step %d builds %r" % (r["id"], i + 1, p[0]))
                mark = "B"
                if len(p) == 2:
                    need(p[1]["text"] == "✓ test" and hexof(p[1]["color"]) == "#8fe39a" and p[1]["backgroundColor"] == "rgba(0, 0, 0, 0)", "row %s step %d test %r" % (r["id"], i + 1, p[1]))
                    mark = "Bt"
                need(len(p) <= 2, "row %s step %d pills %r" % (r["id"], i + 1, p))
            else:
                need(x["backgroundColor"] == "rgba(0, 0, 0, 0)", "row %s step %d is tinted" % (r["id"], i + 1))
                if p:
                    need(len(p) == 1 and p[0]["text"] == "enables" and (hexof(p[0]["color"]), p[0]["borderTopStyle"], hexof(p[0]["borderTopColor"])) == ("#a3aab3", "dashed", "#6a7484"),
                         "row %s step %d enables %r" % (r["id"], i + 1, p))
                    mark = "e"
                else:
                    need(x["text"] == "" and x["cls"] == "cell %s blank" % k, "row %s step %d blank cell %r %r" % (r["id"], i + 1, x["text"], x["cls"]))
            marks.append(mark)
        out.append([r["id"], cs[0]["text"], cs[1]["text"], marks, cs[-1]["text"], cs[-1]["links"]])
    got.append([g["cells"][0]["text"] if g else None, b["cls"], out])
need(got == bands, "bands %r, want %r" % (got, bands))
# The totals (mockup.html:1152-1153): a row header across Req and Requirement, a count per step, Verified by blank.
foot = R["foot"]
need(foot and [[c["text"] for c in r] for r in foot] == [[t[0]] + [str(n) for n in t[1]] + [""] for t in totals], "totals %r" % [[c["text"] for c in r] for r in foot])
need(all(r[0]["tag"] == "th" and r[0]["scope"] == "row" and r[0]["colspan"] == "2" for r in foot), "a totals row without its row header")
need(all(hexof(c["backgroundColor"]) == "#1d2128" for r in foot for c in r), "totals background")
# The legend under the table (mockup.html:1155): each pill named, each in its style.
lg = R["legend"]
# A Verified by cell with no test link falls back to the checks of its coverage row (`rows 1, 1b`), so when one such
# cell starts with `row` or `rows` the legend says what those rows are; with none it does not.
fallback = any(r[4] != "—" and r[5] == [] and re.match(r"rows?\b", r[4]) for b in bands if b[1] != "left-out" for r in b[2])
keys = ["builds the step names the requirement", "enables a step the builder depends on", "✓ test the step adds its test"]
rows = ["rows eval.md checks, from Requirement coverage in plan.md, where no test names the requirement"] if fallback else []
need([l["text"] for l in lg] == keys + rows, "legend %r, want %r" % ([l["text"] for l in lg], keys + rows))
need([[p["cls"] for p in l["pills"]] for l in lg] == [["pill builds"], ["pill enables"], ["pill test"]] + [[] for _ in rows], "legend pills %r" % lg)
need(hexof(lg[0]["pills"][0]["backgroundColor"]) == "#8ab4f8", "legend builds %r" % lg[0]["pills"][0])
print("ok")
PY

@test "the matrix has kind coloured headers and pills a verified by column group rows and totals" {
  needs_chrome
  needs_node
  # The render-plan fixture with no ticket: `Requirements → steps`, one band of every requirement with no group row,
  # and each single-kind header bordered in its kind colour, not the control border.
  rm "${T:?}/ticket.md"
  render
  [ "$status" -eq 0 ]
  probe "$MATRIX_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
["Requirements → steps", "4 requirements",
 [["Step 1 Add the CSV… backend", ["k-s3"], ["backend"]], ["Step 2 Use the writer backend, tests", ["k-s3", "k-s4"], ["backend", "tests"]],
  ["Step 3 Name the columns backend", ["k-s3"], ["backend"]], ["Step 4 Document the… docs", ["k-s9"], ["docs"]]],
 [[null, "all",
   [["req-1", "R1", "A CSV route", ["B", "", "", ""], "—", []], ["req-2", "R2", "Quoting", ["e", "B", "", ""], "—", []],
    ["req-3", "R3", "Header row", ["", "", "B", "B"], "—", []], ["req-4", "R4", "Encoding", ["", "", "", ""], "—", []]]]],
 [["requirements this step builds", [1, 1, 1, 1]], ["tests this step adds", [0, 0, 0, 0]]]]
J
)" <<< "$MATRIX_CHECK"
  use_demo
  render
  [ "$status" -eq 0 ]
  # The demo: step 1 builds R1 and R3 and step 2 R2 with no test file of their own, so only step 3, which lists
  # tests/test_report.py, has a test pill; R1 and R4 name no test, so Verified by shows their coverage checks.
  probe "$MATRIX_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
["Ticket criteria → requirements → steps", "2 of 3 criteria mapped · 4 requirements",
 [["Step 1 Replace the… backend", ["k-s3"], ["backend"]], ["Step 2 Quote every… backend", ["k-s3"], ["backend"]],
  ["Step 3 Tests for… tests", ["k-s4"], ["tests"]], ["Step 4 The README… docs", ["k-s9"], ["docs"]]],
 [["AC1 `report.py export` prints the rows as CSV with a header row → R1, R3", "criterion",
   [["req-1", "R1", "Export prints CSV", ["B", "", "", ""], "rows 1, 1b", []],
    ["req-3", "R3", "An empty file still has a header", ["B", "", "Bt", ""], "test_export_empty", [["test_export_empty", "#step-3"]]]]],
  ["AC2 A customer name with a comma stays one column → R2", "criterion",
   [["req-2", "R2", "Fields are quoted", ["e", "B", "Bt", ""], "test_export_quotes", [["test_export_quotes", "#step-3"]]]]],
  ["Left out Ticket criteria the plan does not build, each with its reason", "left-out",
   [["", "AC3", "The export runs every night on its own", "left out · a nightly run is a scheduler\u0027s job, not the CLI\u0027s; SALES-15"]]],
  ["Plan The plan\u0027s own requirements · no ticket criterion asked for these", "plan",
   [["req-4", "R4", "Docs: add export to the commands in README.md.", ["", "", "", "B"], "row 4", []]]]],
 [["requirements this step builds", [2, 1, 2, 1]], ["tests this step adds", [0, 0, 2, 0]]]]
J
)" <<< "$MATRIX_CHECK"
  # The demo with R1 and R4 checked by `manual` and `eval row 4`: their Verified by cells show those words, none
  # starts with `row` or `rows`, so the legend glosses no `rows`.
  sed -i.bak -e 's/^| 1 | 1 | rows 1, 1b |$/| 1 | 1 | manual |/' -e 's/^| 4 | 4 | row 4 |$/| 4 | 4 | eval row 4 |/' "$T/plan.md"
  grep -qx '| 1 | 1 | manual |' "$T/plan.md"
  grep -qx '| 4 | 4 | eval row 4 |' "$T/plan.md"
  render
  [ "$status" -eq 0 ]
  probe "$MATRIX_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
cells = [[c["text"] for c in r["cells"]][-1] for b in R["bands"] for r in b["rows"] if r["id"] in ("req-1", "req-4")]
need(cells == ["manual", "eval row 4"], "Verified by cells %r" % cells)
lg = [l["text"] for l in R["legend"]]
need(lg == ["builds the step names the requirement", "enables a step the builder depends on", "✓ test the step adds its test"], "legend %r" % lg)
PY
  # The visuals fixture: two two-kind steps, whose headers blend their kinds, and an AC2 that R2 also meets under AC1.
  use_visuals
  render
  [ "$status" -eq 0 ]
  probe "$MATRIX_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "$(cat <<'J'
["Ticket criteria → requirements → steps", "2 of 3 criteria mapped · 5 requirements",
 [["Step 1 Add the export… frontend, backend", ["k-s1", "k-s3"], ["frontend", "backend"]], ["Step 2 Serve the… backend", ["k-s3"], ["backend"]],
  ["Step 3 Queue the… data", ["k-s6"], ["data"]], ["Step 4 Document the… docs, ci", ["k-s9", "k-s5"], ["docs", "ci"]]],
 [["AC1 A button starts an export through the api. → R1, R2", "criterion",
   [["req-1", "R1", "An export button", ["Bt", "Bt", "", ""], "the button starts an export", [["the button starts an export", "#step-1"]]],
    ["req-2", "R2", "An export api", ["e", "B", "", ""], "—", []]]],
  ["AC2 The api queues the export as a job. · also met by R2, above → R2, R3", "criterion",
   [["req-3", "R3", "A job queue", ["e", "e", "Bt", ""], "a job is queued", [["a job is queued", "#step-3"]]]]],
  ["Left out Ticket criteria the plan does not build, each with its reason", "left-out",
   [["", "AC3", "The export is emailed as a spreadsheet.", "left out · not in this release"]]],
  ["Plan The plan\u0027s own requirements · no ticket criterion asked for these", "plan",
   [["req-4", "R4", "Docs", ["", "", "", "B"], "—", []], ["req-5", "R5", "A size limit", ["", "", "", ""], "—", []]]]],
 [["requirements this step builds", [1, 2, 1, 1]], ["tests this step adds", [1, 1, 1, 0]]]]
J
)" <<< "$MATRIX_CHECK"
  # The demo's four steps and the showcase's six (mockup.html:191-200): each step column at most 90px, the Requirement
  # column at least its 8rem minimum (128px), no test name broken inside a word, and every link in a group row or
  # Verified by underlined, and no step header wider than its 76px column at the table's narrowest, whatever the font,
  # since a header's title and kinds break anywhere. At 1440 the showcase's table, its Verified by column 14rem, is
  # wider than its named region, which scrolls sideways inside itself with no page-wide horizontal scroll.
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$MATRIX_FIT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" 4 128 <<< "$MATRIX_FIT_CHECK"
  use_showcase
  render
  [ "$status" -eq 0 ]
  probe "$MATRIX_FIT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" 6 128 <<< "$MATRIX_FIT_CHECK"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need((R["region"]["role"], R["region"]["labelledby"]) == ("region", "criteria-caption"), "the showcase matrix region %r" % R["region"])
# Verified by at 14rem makes the six-step table wider than its region at 1440 (rd.md requirement 7 over the fit): the
# region scrolls sideways inside itself, and the page itself has no horizontal scroll.
need(R["overflow"] > 0, "the showcase matrix fits its %r px region; this case expects the 14rem Verified by column to overflow it" % R["regionWidth"])
need(R["page"] <= 0, "the page scrolls sideways by %r px" % R["page"])
print("ok")
PY
  # A step whose cut title is one word, wider than the column in any font, so only the title breaking inside a word
  # keeps its header inside 76px.
  use_showcase
  sed "s/^1\. \*\*Read report rows through a server-side cursor\*\*/1. **Internationalisation**/" "$T/plan.md" > "$BATS_TEST_TMPDIR/plan.md"
  mv "$BATS_TEST_TMPDIR/plan.md" "$T/plan.md"
  grep -q '^1\. \*\*Internationalisation\*\*' "$T/plan.md"
  render
  [ "$status" -eq 0 ]
  probe "$MATRIX_FIT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" 6 128 <<< "$MATRIX_FIT_CHECK"
}

# MATRIX_FIT_JS: the matrix's step column widths and Requirement column width at 1440, the words of each Verified by
# name drawn across two lines, each group row and Verified by link's text decoration, each step column's width at the
# table's narrowest with the pills set aside, its region and how far the table overflows it, and how far the page
# scrolls sideways.
heredoc MATRIX_FIT_JS <<'JS'
const t = document.querySelector('table.matrix'), reg = t.parentElement
const ths = [...t.querySelectorAll('thead th')]
const broken = [...t.querySelectorAll('td.chk a, td.chk span')].flatMap(e => {
  const node = e.firstChild
  if (node === null || node.nodeType !== 3) return []
  const out = []
  let i = 0
  for (const w of node.data.split(' ')) {
    const r = document.createRange()
    r.setStart(node, i)
    r.setEnd(node, i + w.length)
    if (w !== '' && r.getClientRects().length > 1) out.push(w)
    i += w.length + 1
  }
  return out
})
return { steps: ths.filter(th => th.classList.contains('sc')).map(th => th.getBoundingClientRect().width),
  requirement: ths[1].getBoundingClientRect().width, requirementText: ths[1].textContent.trim(), broken,
  links: [...t.querySelectorAll('.gmeta a, td.chk a')].map(a => getComputedStyle(a).textDecorationLine),
  regionWidth: reg.clientWidth, overflow: reg.scrollWidth - reg.clientWidth, headers: headers(),
  page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  region: { role: reg.getAttribute('role'), labelledby: reg.getAttribute('aria-labelledby') } }
// Each step column at the narrowest the table can be with its pills set aside, so the step headers alone set it:
// measured with width min-content and the pills hidden for a moment.
function headers() {
  const was = t.style.width, pills = [...t.querySelectorAll('td.cell .pill')]
  t.style.width = 'min-content'
  pills.forEach(p => p.style.setProperty('display', 'none'))
  const w = ths.filter(th => th.classList.contains('sc')).map(th => th.getBoundingClientRect().width)
  pills.forEach(p => p.style.removeProperty('display'))
  t.style.width = was
  return w
}
JS

# MATRIX_FIT_CHECK: python for probe_py on MATRIX_FIT_JS's JSON, given the number of steps as argv 2 and the least
# Requirement column width in px as argv 3.
heredoc MATRIX_FIT_CHECK <<'PY'
n, least = int(sys.argv[2]), float(sys.argv[3])
need(len(R["steps"]) == n and all(w <= 90 for w in R["steps"]), "step columns %r" % R["steps"])
need(R["requirementText"] == "Requirement" and R["requirement"] >= least, "the Requirement column is %r px, under %r" % (R["requirement"], least))
need(R["broken"] == [], "test names broken inside a word: %r" % R["broken"])
need(len(R["headers"]) == n and all(w <= 76 for w in R["headers"]), "step headers wider than 76px at the narrowest: %r" % R["headers"])
need(R["links"] and all(d == "underline" for d in R["links"]), "matrix links without an underline: %r" % R["links"])
print("ok")
PY

# VERIFIED_JS: the Verified by header's text and width, and each piece of a Verified by name between spaces and
# slashes that the browser draws across more than one line.
heredoc VERIFIED_JS <<'JS'
const th = document.querySelector("table.matrix thead tr:first-child th:last-child")
const broken = [...document.querySelectorAll("table.matrix td.chk a, table.matrix td.chk span")].flatMap(e => {
  const node = e.firstChild
  if (node === null || node.nodeType !== 3) return []
  return [...node.data.matchAll(/[^ \/]+/g)].filter(m => {
    const r = document.createRange()
    r.setStart(node, m.index)
    r.setEnd(node, m.index + m[0].length)
    return r.getClientRects().length > 1
  }).map(m => m[0])
})
return { text: th && th.textContent.trim(), width: th && th.getBoundingClientRect().width, names: document.querySelectorAll("table.matrix td.chk a, table.matrix td.chk span").length, broken }
JS

@test "the Verified by column is at least 14rem and its test names never break inside a word" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  for size in 1280,800 1440,1100; do
    PROBE_SIZE=$size probe "$VERIFIED_JS" > "$BATS_TEST_TMPDIR/p.json"
    probe_py "$BATS_TEST_TMPDIR/p.json" "$size" <<'PY'
need(R["text"] == "Verified by", "%s: the last header is %r" % (sys.argv[2], R["text"]))
need(R["width"] >= 224, "%s: the Verified by column is %r px, under 14rem" % (sys.argv[2], R["width"]))
need(R["names"] > 0 and R["broken"] == [], "%s: of %r test names, broken inside a word: %r" % (sys.argv[2], R["names"], R["broken"]))
print("ok")
PY
  done
}

@test "a followed requirement or criterion link focuses its target" {
  needs_chrome
  needs_node
  use_demo
  render
  [ "$status" -eq 0 ]
  # Step 3 Meets R2 link, AC1 R3 tag in the ticket card, then a #ac-1 hash: each moves focus to its row.
  probe "$(cat <<'JS'
const out = []
document.querySelector("#step-3 ul.reqs a[href=\"#req-2\"]").click()
out.push(document.activeElement.id)
document.querySelector("#ac-1 a.tag[href=\"#req-3\"]").click()
out.push(document.activeElement.id)
location.hash = "#ac-1"
return new Promise(r => setTimeout(() => { out.push(document.activeElement.id, document.getElementById("ticket").open); r(out) }, 200))
JS
)" > "$BATS_TEST_TMPDIR/p.json"
  cat "$BATS_TEST_TMPDIR/p.json"
  [ "$(cat "$BATS_TEST_TMPDIR/p.json")" = '["req-2","req-3","ac-1",true]' ]
}

# DECIDE_JS: the Ready to approve callout, its heading, and each li: its lead, lock icon, code, links and gloss; and
# whether the header still draws a Checks changes list.
heredoc DECIDE_JS <<'JS'
const d = document.getElementById("ready")
const h2 = d && d.querySelector(":scope > h2")
const ic = h2 && h2.querySelector(":scope > [data-icon]")
const ul = d && d.querySelector(":scope > ul")
return {
  decide: d && { tag: d.localName, cls: d.getAttribute("class"), inMain: d.parentElement.id === "main", h2First: d.firstElementChild === h2,
    ...st(d, "backgroundColor", "borderTopColor", "borderTopWidth", "borderTopStyle", "borderTopLeftRadius", "paddingTop", "paddingLeft", "marginTop") },
  h2: h2 && { text: tx(h2), icon: ic && ic.getAttribute("data-icon"), iconFirst: h2.firstElementChild === ic, iconColor: ic && getComputedStyle(ic).color, ...st(h2, "color", "fontSize", "fontWeight") },
  rows: ul && [...ul.children].map(li => {
    const s = li.querySelector("strong"), lock = li.querySelector(":scope > [data-icon]"), g = li.querySelector(".gloss")
    return { tag: li.localName, text: tx(li), strong: s && { text: tx(s), fontWeight: getComputedStyle(s).fontWeight },
      lock: lock && { name: lock.getAttribute("data-icon"), first: li.firstElementChild === lock, hidden: lock.querySelector("svg").getAttribute("aria-hidden"), ...st(lock, "color") },
      code: [...li.querySelectorAll("code")].map(tx), links: [...li.querySelectorAll("a")].map(a => [a.getAttribute("href"), tx(a)]),
      gloss: g && { text: tx(g), ...st(g, "color", "fontSize") }, ...st(li, "color") }
  }),
  headerChecks: document.querySelectorAll("#checks-label, #top ul[aria-labelledby]").length,
}
JS
DECIDE_JS="$PROBE_JS"$'\n'"$DECIDE_JS"

# DECIDE_CHECK: python for probe_py on DECIDE_JS's JSON, given as argv 2 on as JSON each row: its text, its code
# spans and its links (an open question row has no lock).
heredoc DECIDE_CHECK <<'PY'
rows = json.loads(sys.argv[2])
d = R["decide"]
need(d is not None and (d["tag"], d["inMain"], d["h2First"]) == ("section", True, True), "no section#ready in main led by its h2: %r" % d)
# The amber callout (mockup.html:94-95, :335): #241d10 behind, edged 1px in #92712c for the mockup #6b5320 (rd.md
# requirement 17), radius 10px, padded 16px 20px, first in main with no space above.
need(set((d["cls"] or "").split()) == {"callout", "amber"}, "decide class %r" % d["cls"])
need((hexof(d["backgroundColor"]), hexof(d["borderTopColor"]), d["borderTopWidth"], d["borderTopStyle"]) == ("#241d10", "#92712c", "1px", "solid"), "decide colours %r" % d)
need((d["borderTopLeftRadius"], d["paddingTop"], d["paddingLeft"], d["marginTop"]) == ("10px", "16px", "20px", "0px"), "decide box %r" % d)
# The heading: the circle-question-mark icon then the title, 15px 600 in #f2cc8f, the icon too (mockup.html:98-99, :334).
h = R["h2"]
need(h is not None and h["text"] == "Ready to approve" and h["icon"] == "circle-question-mark" and h["iconFirst"], "decide heading %r" % h)
need((hexof(h["color"]), hexof(h["iconColor"]), h["fontSize"], h["fontWeight"]) == ("#f2cc8f", "#f2cc8f", "15px", "600"), "decide heading style %r" % h)
got = R["rows"]
need(got is not None and len(got) == len(rows), "decide rows %r, want %d" % (got and [g["text"] for g in got], len(rows)))
gloss = "Checks files (CI, test and lint config) are locked during the build unless the approved plan names them."
seen = False
for g, (text, code, links) in zip(got, rows):
    need(g["tag"] == "li" and g["text"] == text, "decide row %r, want %r" % (g["text"], text))
    need(hexof(g["color"]) == "#e6e8eb", "%s: colour %r" % (text, g["color"]))
    need(g["code"] == code and g["links"] == links, "%s: code %r links %r" % (text, g["code"], g["links"]))
    s = g["strong"]
    lead = "Checks changes:" if text.startswith("Checks changes:") else "Findings left:" if text.startswith("Findings left:") else "Open question:"
    need(s is not None and s["text"] == lead and int(s["fontWeight"]) >= 600, "%s: lead %r" % (text, s))
    if lead != "Checks changes:":
        need(g["lock"] is None, "%s: a line with an icon %r" % (text, g["lock"]))
        need(g["gloss"] is None, "%s: a line with the gloss" % text)
        continue
    # A checks change: led by the hidden lock icon in #f2cc8f (mockup.html:344), the first such row ending with the
    # muted 13.5px gloss (mockup.html:279, :1160).
    k = g["lock"]
    need(k is not None and (k["name"], k["first"], k["hidden"], hexof(k["color"])) == ("lock", True, "true", "#f2cc8f"), "%s: lock %r" % (text, k))
    if not seen:
        need(g["gloss"] is not None and g["gloss"]["text"] == gloss and (hexof(g["gloss"]["color"]), g["gloss"]["fontSize"]) == ("#a3aab3", "13.5px"), "%s: gloss %r" % (text, g["gloss"]))
    else:
        need(g["gloss"] is None, "%s: a second gloss" % text)
    seen = True
need(R["headerChecks"] == 0, "the header still draws a Checks changes list")
print("ok")
PY

@test "the decide callout has an amber border and the checks change line" {
  needs_chrome
  needs_node
  gloss="Checks files (CI, test and lint config) are locked during the build unless the approved plan names them."
  # render-plan: no step lists .github/workflows/ci.yml, so the line unlocks it for the build. Its last round keeps two
  # important findings.
  render
  [ "$status" -eq 0 ]
  probe "$DECIDE_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "[[\"Open question: Ship the route behind a flag? (recommended: yes, off by default)\", [], []],
    [\"Findings left: 2 important, 0 nits\", [], []],
    [\"Checks changes: approving unlocks .github/workflows/ci.yml for the build. $gloss\", [\".github/workflows/ci.yml\"], []]]" <<< "$DECIDE_CHECK"
  # A copy whose step 3 Files list holds the path: the line ends `for step 3.`, linking to the step.
  python3 - "$FIX/plan.md" > "$T/plan.md" <<'PY'
import sys
text = open(sys.argv[1], encoding="utf-8").read()
old = "`app/columns.py` · requirements: 3"
assert text.count(old) == 1, old
sys.stdout.write(text.replace(old, "`app/columns.py`, `.github/workflows/ci.yml` · requirements: 3"))
PY
  render
  [ "$status" -eq 0 ]
  probe "$DECIDE_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "[[\"Open question: Ship the route behind a flag? (recommended: yes, off by default)\", [], []],
    [\"Findings left: 2 important, 0 nits\", [], []],
    [\"Checks changes: approving unlocks .github/workflows/ci.yml for step 3. $gloss\", [\".github/workflows/ci.yml\"], [[\"#step-3\", \"step 3\"]]]]" <<< "$DECIDE_CHECK"
  # No open question and two Checks changes bullets, one with no code span: the callout lists them after the findings,
  # the second line's path as text with no gloss.
  python3 - "$FIX/plan.md" > "$T/plan.md" <<'PY'
import sys
text = open(sys.argv[1], encoding="utf-8").read()
for old, new in (("- **Decide:** Ship the route behind a flag? (recommended: yes, off by default)", "- **Decide:** none"),
                 ("- `.github/workflows/ci.yml`: runs the new test file.\n", "- `.github/workflows/ci.yml`: runs the new test file.\n- lint.toml\n")):
    assert text.count(old) == 1, old
    text = text.replace(old, new)
sys.stdout.write(text)
PY
  render
  [ "$status" -eq 0 ]
  probe "$DECIDE_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "[[\"Findings left: 2 important, 0 nits\", [], []],
    [\"Checks changes: approving unlocks .github/workflows/ci.yml for the build. $gloss\", [\".github/workflows/ci.yml\"], []],
    [\"Checks changes: approving unlocks lint.toml for the build.\", [], []]]" <<< "$DECIDE_CHECK"
  # The demo: one open question with a code span, two important findings, and no Checks changes.
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$DECIDE_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" "[[\"Open question: Should export print to stdout or take an --out FILE? (recommended: stdout, so it pipes like summary)\", [\"export\", \"--out FILE\", \"summary\"], []],
    [\"Findings left: 2 important, 0 nits\", [], []]]" <<< "$DECIDE_CHECK"
}

# READY_JS: main's first child, the places of #ready and #plan among main's children, the callout's tag and heading,
# the text of each of its list items and paragraphs, its controls, and whether any element keeps the id decide.
heredoc READY_JS <<'JS'
const main = document.getElementById("main"), r = document.getElementById("ready"), kids = [...main.children]
return { first: main.firstElementChild && main.firstElementChild.id, ready: kids.indexOf(r), plan: kids.indexOf(document.getElementById("plan")),
  tag: r && r.localName, heading: r && tx(r.querySelector(":scope > h2")),
  rows: r && [...r.querySelectorAll(":scope > ul > li")].map(tx), paras: r && [...r.querySelectorAll(":scope > p")].map(tx),
  controls: r && r.querySelectorAll("button, form, input, select, textarea").length, decide: document.getElementById("decide") !== null }
JS
READY_JS="$PROBE_JS"$'\n'"$READY_JS"

# READY_CHECK: python for probe_py on READY_JS's JSON, defining ready(rows, paras): the callout is a section, first in
# main and before #plan, headed Ready to approve, with these list items and paragraphs and no control.
heredoc READY_CHECK <<'PY'
GLOSS = "Checks files (CI, test and lint config) are locked during the build unless the approved plan names them."
def ready(rows, paras):
    need(R["first"] == "ready" and R["tag"] == "section", "main starts with %r, a %r, not section#ready" % (R["first"], R["tag"]))
    need(0 <= R["ready"] < R["plan"], "#ready is child %r of main and #plan child %r" % (R["ready"], R["plan"]))
    need(R["heading"] == "Ready to approve", "heading %r" % R["heading"])
    need(R["rows"] == rows, "rows %r, want %r" % (R["rows"], rows))
    need(R["paras"] == paras, "paragraphs %r, want %r" % (R["paras"], paras))
    need(R["controls"] == 0, "%r controls in the callout" % R["controls"])
    need(not R["decide"], "an element keeps the id decide")
    print("ok")
PY

@test "Ready to approve is the first section and lists decide findings and checks" {
  needs_chrome
  needs_node
  use_showcase
  # The last round keeps one important and one nit finding: the rd's own example line.
  cat > "$T/plan-review/round-2/survivors.md" <<'MD'
Summary: 1 IMPORTANT, 1 NIT, 0 PRE-EXISTING

[IMPORTANT] .tasks/stream-report-export/plan.md:62 — Pattern Category: Cursor left open
Confidence: 80
ID: L1
Mechanism: step 1 opens a cursor that no step closes when the download stops early.

[NIT] .tasks/stream-report-export/plan.md:137 — Pattern Category: Error responses undocumented
Confidence: 55
ID: D1
Mechanism: step 6 should list the 403 and 400 responses.
MD
  render
  [ "$status" -eq 0 ]
  probe "$READY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<PY
$READY_CHECK
ready(["Open question: Include the report's comments? The plan leaves them out: they need a second query per row (ticket AC7). (recommended: leave them out, as REP-150)",
       "Findings left: 1 important, 1 nit",
       "Checks changes: approving unlocks .github/workflows/ci.yml for step 5. " + GLOSS], [])
PY
}

# ready_row CHECKS FINDING ROWS PARAS [DECIDE]: render the base fixture with its Decide line's text DECIDE (none when
# not given), CHECKS in place of its Checks changes bullet, and a last round holding FINDING (printf %b text, or none);
# then check that Ready to approve holds the list items ROWS and the paragraphs PARAS, each a python list.
ready_row() {
  python3 - "$FIX/plan.md" "$1" "${5:-none}" > "$T/plan.md" <<'PY'
import sys
text = open(sys.argv[1], encoding="utf-8").read()
for old, new in (("- **Decide:** Ship the route behind a flag? (recommended: yes, off by default)", "- **Decide:** " + sys.argv[3]),
                 ("- `.github/workflows/ci.yml`: runs the new test file.\n", sys.argv[2] + "\n")):
    assert text.count(old) == 1, old
    text = text.replace(old, new)
sys.stdout.write(text)
PY
  printf 'Summary: 0 IMPORTANT, 0 NIT, 0 PRE-EXISTING\n%b' "$2" > "$T/plan-review/round-1/survivors.md"
  render
  [ "$status" -eq 0 ]
  probe "$READY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<PY
$READY_CHECK
ready($3, $4)
PY
}

@test "Ready to approve says nothing is open when nothing is" {
  needs_chrome
  needs_node
  # No Decide line, no finding and no checks change: only the Nothing open line.
  ready_row '- None' '' '[]' '["Nothing open: the plan is ready to approve."]'
  # The same plan with its round not voted yet: not ready, and no count.
  rm "$T/plan-review/round-1/survivors.md"
  render
  [ "$status" -eq 0 ]
  probe "$READY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<PY
$READY_CHECK
ready(["Findings left: round 1 is not voted yet"], [])
PY
  # A nit left and nothing else: its count, and no Nothing open line.
  ready_row '- None' '\n[NIT] .tasks/report-csv/plan.md:50 — Pattern Category: Column order unstated\nConfidence: 60\nID: P5\nMechanism: no step names the column order.\n' \
    '["Findings left: 0 important, 1 nit"]' '[]'
  # A checks change and nothing else: its line, and no Nothing open line.
  ready_row '- `.github/workflows/ci.yml`: runs the new test file.' '' \
    '["Findings left: 0 important, 0 nits", "Checks changes: approving unlocks .github/workflows/ci.yml for the build. " + GLOSS]' '[]'
  # An open question and nothing else: its line, and no Nothing open line.
  ready_row '- None' '' \
    '["Open question: Ship the route behind a flag? (recommended: yes, off by default)", "Findings left: 0 important, 0 nits"]' '[]' \
    'Ship the route behind a flag? (recommended: yes, off by default)'
  # An important finding and nothing else: its count, and no Nothing open line.
  ready_row '- None' '\n[IMPORTANT] .tasks/report-csv/plan.md:50 — Pattern Category: Cursor left open\nConfidence: 80\nID: L1\nMechanism: no step closes the cursor.\n' \
    '["Findings left: 1 important, 0 nits"]' '[]'
}

# RISKS_JS: the Top risks fold, its heading and count, the plain callout and each numbered risk with its links.
heredoc RISKS_JS <<'JS'
const d = document.getElementById("risks")
const sum = d && d.querySelector(":scope > summary")
const h2 = sum && sum.querySelector(":scope > h2")
const ic = h2 && h2.querySelector(":scope > [data-icon]")
const n = h2 && h2.querySelector(":scope > span.count")
const box = d && d.querySelector(":scope > div.callout.plain")
const ol = box && box.querySelector(":scope > ol")
return {
  risks: d && { tag: d.localName, open: d.open, inMain: d.parentElement.id === "main", kids: [...d.children].map(k => k.localName + (k.className ? "." + k.className.split(" ").join(".") : "")), ...st(d, "marginTop") },
  h2: h2 && { text: tx(h2), icon: ic && ic.getAttribute("data-icon"), iconFirst: h2.firstElementChild === ic, iconColor: ic && getComputedStyle(ic).color, ...st(h2, "fontSize", "fontWeight") },
  count: n && { text: tx(n), ...st(n, "fontSize", "fontWeight", "color") },
  box: box && { kids: box.children.length, ...st(box, "backgroundColor", "borderTopColor", "borderTopWidth", "borderTopLeftRadius", "paddingTop", "paddingLeft") },
  ol: ol && { ...st(ol, "listStyleType", "paddingLeft"), rows: [...ol.children].map(li => ({ tag: li.localName, text: tx(li), links: [...li.querySelectorAll("a")].map(a => [a.getAttribute("href"), tx(a)]) })) },
}
JS
RISKS_JS="$PROBE_JS"$'\n'"$RISKS_JS"

# RISKS_CHECK: python for probe_py on RISKS_JS's JSON, given as argv 2 on as JSON each risk: its text and links.
heredoc RISKS_CHECK <<'PY'
rows = json.loads(sys.argv[2])
d = R["risks"]
need(d is not None and (d["tag"], d["open"], d["inMain"]) == ("details", True, True), "no open details#risks in main: %r" % d)
need(d["kids"] == ["summary", "div.callout.plain"], "risks children %r" % d["kids"])
need(d["marginTop"] == "32px", "risks margin %r" % d)
# The heading: the triangle-alert icon, muted, then `Top risks` and the count, 14px 400 muted (mockup.html:89-90, :333, :1163).
h = R["h2"]
need(h is not None and h["text"] == "Top risks %d" % len(rows) and h["icon"] == "triangle-alert" and h["iconFirst"], "risks heading %r" % h)
need((hexof(h["iconColor"]), h["fontSize"], h["fontWeight"]) == ("#a3aab3", "18px", "600"), "risks heading style %r" % h)
c = R["count"]
need(c is not None and c["text"] == str(len(rows)) and (c["fontSize"], c["fontWeight"], hexof(c["color"])) == ("14px", "400", "#a3aab3"), "risks count %r" % c)
# The plain callout: the card #171a20, edged 1px in #687488 for the mockup #2a2f37, radius 10px, padded 16px 20px
# (mockup.html:94, :97), holding one numbered list (mockup.html:100, :1164).
b = R["box"]
need(b is not None and b["kids"] == 1, "risks callout %r" % b)
need((hexof(b["backgroundColor"]), hexof(b["borderTopColor"]), b["borderTopWidth"], b["borderTopLeftRadius"], b["paddingTop"], b["paddingLeft"]) == ("#171a20", "#687488", "1px", "10px", "16px", "20px"), "risks callout style %r" % b)
o = R["ol"]
need(o is not None and (o["listStyleType"], o["paddingLeft"]) == ("decimal", "20px"), "risks list %r" % o)
got = [(r["tag"], r["text"], r["links"]) for r in o["rows"]]
want = [("li", t, l) for t, l in rows]
need(got == want, "risks %r, want %r" % (got, want))
print("ok")
PY

@test "the top risks are numbered in a callout with step links" {
  needs_chrome
  needs_node
  # render-plan: the top three of four risks, one holding a table, one on two steps.
  render
  [ "$status" -eq 0 ]
  probe "$RISKS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '[["A large report is slow to build ab. (step 1)", [["#step-1", "(step 1)"]]],
    ["The docs may drift from the tests. (step 2) (step 4)", [["#step-2", "(step 2)"], ["#step-4", "(step 4)"]]],
    ["A renamed column breaks old imports. (step 3)", [["#step-3", "(step 3)"]]]]' <<< "$RISKS_CHECK"
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$RISKS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '[["A large data file is read into memory at once. (step 1)", [["#step-1", "(step 1)"]]],
    ["A script outside the repo that imports app/legacy_csv.py would break. (step 1) (step 2)", [["#step-1", "(step 1)"], ["#step-2", "(step 2)"]]]]' <<< "$RISKS_CHECK"
}

# HISTORY_JS: the rest fold, its heading, count and grid of callouts; the history fold, its heading and count, the
# timeline and each round: its marker, heading, gloss and blocks with their tags; and the footer.
heredoc HISTORY_JS <<'JS'
const kids = e => [...e.children].map(k => k.localName + (k.className ? "." + k.className.split(" ").join(".") : ""))
const fold = id => {
  const d = document.getElementById(id)
  const h2 = d && d.querySelector(":scope > summary > h2")
  const ic = h2 && h2.querySelector(":scope > [data-icon]")
  const n = h2 && h2.querySelector(":scope > span.count")
  return d && { tag: d.localName, open: d.open, inMain: d.parentElement.id === "main", kids: kids(d), ...st(d, "marginTop"),
    h2: h2 && { text: tx(h2), icon: ic && ic.getAttribute("data-icon"), iconFirst: h2.firstElementChild === ic, ...st(h2, "fontSize", "fontWeight") },
    count: n && { text: tx(n), ...st(n, "fontSize", "color") } }
}
const tag = t => ({ cls: t.className, text: tx(t), ...st(t, "color", "borderTopColor", "backgroundColor") })
const grid = document.querySelector("#rest > div.grid2")
const ol = document.querySelector("#history > ol.history")
const main = document.getElementById("main")
const foot = main.querySelector(":scope > p.foot")
return {
  rest: fold("rest"),
  grid: grid && { ...st(grid, "display", "gridTemplateColumns", "columnGap", "rowGap"), parts: [...grid.children].map(c => ({
    cls: c.className, h3: tx(c.querySelector(":scope > h3")), items: [...c.querySelectorAll(":scope > ul > li")].map(tx),
    ...st(c, "backgroundColor", "borderTopColor", "borderTopWidth", "borderTopLeftRadius", "paddingTop", "paddingLeft", "marginTop", "marginBottom") })) },
  history: fold("history"),
  ol: ol && { ...st(ol, "listStyleType", "marginTop", "marginLeft", "paddingLeft", "borderLeftWidth", "borderLeftStyle", "borderLeftColor"),
    rounds: [...ol.children].map(li => {
      const hr = li.querySelector(":scope > div.hr")
      const h3 = hr && hr.querySelector(":scope > h3")
      const gl = hr && hr.querySelector(":scope > span.count")
      const dot = getComputedStyle(li, "::before")
      return { tag: li.localName, cls: li.className, ...st(li, "paddingLeft", "paddingBottom"),
        dot: { content: dot.content, width: dot.width, height: dot.height, radius: dot.borderTopLeftRadius, border: dot.borderTopWidth, borderColor: dot.borderTopColor, bg: dot.backgroundColor },
        hr: hr && st(hr, "display"), h3: h3 && { text: tx(h3), ...st(h3, "fontSize", "fontWeight") }, gloss: gl && { text: tx(gl), ...st(gl, "color") },
        blocks: [...li.querySelectorAll(":scope > div.hblock")].map(b => {
          const lbl = b.querySelector(":scope > p.lbl"), none = b.querySelector(":scope > p.gloss")
          return { kids: kids(b), lbl: lbl && { text: tx(lbl), ...st(lbl, "fontSize", "textTransform", "letterSpacing", "color") },
            items: [...b.querySelectorAll(":scope > ul > li")].map(i => ({ text: tx(i), tags: [...i.querySelectorAll("span.tag")].map(tag) })),
            none: none && tx(none) }
        }) }
    }) },
  foot: foot && { last: main.lastElementChild === foot, text: tx(foot), ...st(foot, "color", "fontSize", "marginTop", "borderTopWidth", "borderTopStyle", "borderTopColor", "paddingTop") },
}
JS
HISTORY_JS="$PROBE_JS"$'\n'"$HISTORY_JS"

# HISTORY_CHECK: python for probe_py on HISTORY_JS JSON, given as argv 2 on as JSON the expected rest parts, grid
# columns, history count, rounds and footer.
heredoc HISTORY_CHECK <<'PY'
want = json.loads(sys.argv[2])
# Each fold: closed, in main, 32px below the section before it, its h2 18px 600 led by its icon, the count 14px muted
# (mockup.html:221-224, :1047, :1167, :1180).
def fold(name, icon, title, count, body):
    d = R[name]
    need(d is not None and (d["tag"], d["open"], d["inMain"], d["kids"], d["marginTop"]) == ("details", False, True, ["summary", body], "32px"), "%s fold %r" % (name, d))
    h = d["h2"]
    need(h is not None and (h["text"], h["icon"], h["iconFirst"], h["fontSize"], h["fontWeight"]) == ("%s %s" % (title, count), icon, True, "18px", "600"), "%s heading %r" % (name, h))
    c = d["count"]
    need(c is not None and (c["text"], c["fontSize"], hexof(c["color"])) == (count, "14px", "#a3aab3"), "%s count %r" % (name, c))
# The count names the parts the rest holds, never one it leaves out.
need(want["restCount"] == " · ".join(name.lower() for name, _ in want["rest"]), "rest count %r for parts %r" % (want["restCount"], want["rest"]))
fold("rest", "file-text", "The rest of the plan", want["restCount"], "div.grid2")
# The rest: a grid of auto-fit 320px columns 16px apart (mockup.html:175), each part a plain callout with no margin:
# the card #171a20 edged 1px in #687488 for the mockup #2a2f37, radius 10px, padded 16px 20px (mockup.html:94, :97, :176).
g = R["grid"]
need(g is not None and (g["display"], g["columnGap"], g["rowGap"]) == ("grid", "16px", "16px"), "rest grid %r" % g)
cols = [c for c in g["gridTemplateColumns"].split() if c != "0px"]
need(len(cols) == want["cols"] and len(set(cols)) == 1 and float(cols[0][:-2]) >= 320, "rest columns %r, want %d" % (g["gridTemplateColumns"], want["cols"]))
for p in g["parts"]:
    need(p["cls"] == "callout plain", "rest part class %r" % p["cls"])
    need((hexof(p["backgroundColor"]), hexof(p["borderTopColor"]), p["borderTopWidth"], p["borderTopLeftRadius"], p["paddingTop"], p["paddingLeft"], p["marginTop"], p["marginBottom"])
         == ("#171a20", "#687488", "1px", "10px", "16px", "20px", "0px", "0px"), "rest part style %r" % p)
need([[p["h3"], p["items"]] for p in g["parts"]] == want["rest"], "rest parts %r" % [[p["h3"], p["items"]] for p in g["parts"]])
fold("history", "history", "Plan history", want["count"], "ol.history")
# The timeline: no markers, 4px above, 10px in, a 2px #687488 line on its left (mockup.html:284).
o = R["ol"]
need(o is not None and (o["listStyleType"], o["marginTop"], o["marginLeft"], o["paddingLeft"], o["borderLeftWidth"], o["borderLeftStyle"], hexof(o["borderLeftColor"]))
     == ("none", "4px", "10px", "0px", "2px", "solid", "#687488"), "history list %r" % o)
# A severity tag in its colours: important red, a nit amber, an unknown tag blue (mockup.html:1176-1178).
TAGS = {"tag red": ("#ffb4ab", "#bf5353", "#2a1414"), "tag amber": ("#f2cc8f", "#92712c", "#241d10"), "tag blue": ("#9cc3ff", "#4574ba", "#111b2a")}
got = []
for r in o["rounds"]:
    # Each round: padded 22px in and 20px below, its marker a 16px circle edged 2px in #6cb6ff, the mockup #6ea2ff,
    # on the page; the heading 600 15px beside its muted gloss (mockup.html:285-289).
    need((r["tag"], r["cls"], r["paddingLeft"], r["paddingBottom"]) == ("li", "hround", "22px", "20px"), "round %r" % r)
    d = r["dot"]
    need((d["width"], d["height"], d["radius"], d["border"], hexof(d["borderColor"]), hexof(d["bg"])) == ("16px", "16px", "50%", "2px", "#6cb6ff", "#0f1115"), "round marker %r" % d)
    need(r["hr"] == {"display": "flex"} and r["h3"] is not None and (r["h3"]["fontSize"], r["h3"]["fontWeight"]) == ("15px", "600"), "round heading %r" % r["h3"])
    need(r["gloss"] is not None and hexof(r["gloss"]["color"]) == "#a3aab3", "round gloss %r" % r["gloss"])
    blocks = []
    for b in r["blocks"]:
        l = b["lbl"]
        need(l is not None and (l["fontSize"], l["textTransform"], l["letterSpacing"], hexof(l["color"])) == ("12px", "uppercase", "0.72px", "#a3aab3"), "block label %r" % l)
        for i in b["items"]:
            for t in i["tags"]:
                need(t["cls"] in TAGS and (hexof(t["color"]), hexof(t["borderTopColor"]), hexof(t["backgroundColor"])) == TAGS[t["cls"]], "tag %r" % t)
        blocks.append([l["text"], [[i["text"], [[t["cls"].split()[1], t["text"]] for t in i["tags"]]] for i in b["items"]], b["none"]])
    got.append([r["h3"]["text"], r["gloss"]["text"], blocks])
need(got == want["rounds"], "rounds %r" % got)
# The footer: the last of main, muted 13px, 48px below, over a 1px #687488 line and 16px of padding (mockup.html:179, :1181).
f = R["foot"]
need(f is not None and f["last"] and f["text"] == want["foot"], "footer %r" % f)
need((hexof(f["color"]), f["fontSize"], f["marginTop"], f["borderTopWidth"], f["borderTopStyle"], hexof(f["borderTopColor"]), f["paddingTop"])
     == ("#a3aab3", "13px", "48px", "1px", "solid", "#687488", "16px"), "footer style %r" % f)
print("ok")
PY

@test "the rest is a grid of callouts and the history has a block per round" {
  needs_chrome
  needs_node
  # render-plan: five parts in two columns; round 2 answers L1 and T2, each tag with its severity word.
  render
  [ "$status" -eq 0 ]
  rest='[["Docs", ["docs/export.md: the CSV route and its columns."]], ["Accessibility", ["The download link is a native link with its file name as its text."]],
    ["Security", ["report rows: written as CSV, never run."]], ["Lessons", ["A writer that joined fields by hand broke on commas (history.md)."]],
    ["Checks changes", [".github/workflows/ci.yml: runs the new test file."]]]'
  probe "$HISTORY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '{"cols": 2, "rest": '"$rest"', "restCount": "docs · accessibility · security · lessons · checks changes", "count": "1 round of review",
    "rounds": [["Round 1", "the planner\u0027s first draft", [["Still open after review", [["important L1 Writer named but not used answered in round 2", [["red", "important L1"]]], ["important T2 Empty report untested answered in round 2", [["red", "important T2"]]]], null]]],
               ["Round 2", "revised to answer round 1", [["What changed", [["Step 2: the writer quotes every field (answers L1) Answers important L1", [["red", "important L1"]]],
                 ["Tests: the empty report is covered, history-positive-control (answers T2) Answers important T2", [["red", "important T2"]]]], null], ["Not reviewed yet", [], null]]]],
    "foot": "Read-only. Generated from .tasks/report-csv/plan.md when it was saved (round 1, revised, not reviewed yet). Notes and approval happen in Claude Code."}' <<< "$HISTORY_CHECK"
  # Two rounds reviewed: round 1 found L1, T2 and a nit P5; round 2 answers P5 and an ID no review gave (X9, blue,
  # bare), and its review found nothing.
  sed 's/^plan_rounds: 1$/plan_rounds: 2/' "$FIX/state.md" > "$T/state.md"
  printf '\n[NIT] .tasks/report-csv/plan.md:50 — Pattern Category: Column order unstated\nConfidence: 60\nID: P5\nMechanism: no step names the column order.\n' >> "$T/plan-review/round-1/survivors.md"
  mkdir -p "$T/plan-review/round-2"
  printf 'Summary: 0 issues found. Ready to land.\n' > "$T/plan-review/round-2/survivors.md"
  python3 - "$T/plan.md" <<'PY'
import sys
path = sys.argv[1]
text = open(path, encoding="utf-8").read()
for old, new in (("(answers L1)", "(answers L1, P5)"), ("(answers T2)", "(answers T2, X9)")):
    assert text.count(old) == 1, old
    text = text.replace(old, new)
open(path, "w", encoding="utf-8").write(text)
PY
  render
  [ "$status" -eq 0 ]
  probe "$HISTORY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '{"cols": 2, "rest": '"$rest"', "restCount": "docs · accessibility · security · lessons · checks changes", "count": "2 rounds of review",
    "rounds": [["Round 1", "the planner\u0027s first draft", [["What the reviewers found", [["important L1 Writer named but not used", [["red", "important L1"]]], ["important T2 Empty report untested", [["red", "important T2"]]],
                 ["nit P5 Column order unstated", [["amber", "nit P5"]]]], null]]],
               ["Round 2", "revised to answer round 1", [["What changed", [["Step 2: the writer quotes every field (answers L1, P5) Answers important L1 nit P5", [["red", "important L1"], ["amber", "nit P5"]]],
                 ["Tests: the empty report is covered, history-positive-control (answers T2, X9) Answers important T2 X9", [["red", "important T2"], ["blue", "X9"]]]], null],
                 ["Still open after review", [], "Nothing."]]]],
    "foot": "Read-only. Generated from .tasks/report-csv/plan.md when it was saved (round 2). Notes and approval happen in Claude Code."}' <<< "$HISTORY_CHECK"
  # The demo: its one Docs part; round 1 still open with its two findings, and round 2 revised to answer them with
  # no review yet.
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$HISTORY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '{"cols": 1, "rest": [["Docs", ["README.md: the export command."]]], "restCount": "docs", "count": "1 round of review",
    "rounds": [["Round 1", "the planner\u0027s first draft", [["Still open after review", [["important L1 Ignored argument answered in round 2", [["red", "important L1"]]], ["important T2 Untested quote character answered in round 2", [["red", "important T2"]]]], null]]],
               ["Round 2", "revised to answer round 1", [["What changed", [["Step 1: export calls load() with DATA_FILE instead of opening the file itself (answers L1) Answers important L1", [["red", "important L1"]]],
                 ["Step 3: the tests cover a name with a quote, not only one with a comma (answers T2) Answers important T2", [["red", "important T2"]]]], null], ["Not reviewed yet", [], null]]]],
    "foot": "Read-only. Generated from .tasks/csv-export/plan.md when it was saved (round 1, revised, not reviewed yet). Notes and approval happen in Claude Code."}' <<< "$HISTORY_CHECK"
}

# FILES_JS: the file panel's facts: its frame, heading and count, stats, kind bar, filter chips (as drawn, then with
# the first kind pressed, then with All pressed again), folder buttons, file rows and hint.
heredoc FILES_JS <<'JS'
const p = document.getElementById("file-panel")
if (p === null) return { panel: null }
const vis = e => { const c = e.cloneNode(true); c.querySelectorAll(".sr-only").forEach(x => x.remove()); return tx(c) }
const sr = e => [...e.querySelectorAll(".sr-only")].map(x => x.textContent)
const head = p.querySelector(":scope > div.head")
const h2 = head && head.querySelector(":scope > h2#files-title")
const count = head && head.querySelector(":scope > span.count")
const stats = p.querySelector(":scope > p.stats")
const bar = p.querySelector(":scope > div.bar")
const row = p.querySelector(":scope > div.chip-row")
const group = row && row.querySelector(":scope > div.chips")
const chip = b => { const ic = b.querySelector("[data-icon]")
  return { text: tx(b), pressed: b.getAttribute("aria-pressed"), icon: ic && ic.getAttribute("data-icon"), iconColor: ic && getComputedStyle(ic).color, ticks: b.querySelectorAll(".tick").length,
    ...st(b, "color", "backgroundColor", "borderTopWidth", "borderTopColor", "borderTopLeftRadius", "fontSize") } }
const chips = () => [...group.querySelectorAll(":scope > button")].map(chip)
const drawn = group && chips()
const buttons = group && [...group.querySelectorAll(":scope > button")]
if (buttons) buttons[1].click()
const one = group && chips()
if (buttons) buttons[0].click()
const all = group && chips()
const tree = p.querySelector(":scope > ul.tree")
const hint = p.querySelector(":scope > p.hint")
return {
  panel: { ...st(p, "backgroundColor", "borderTopColor", "borderTopLeftRadius", "paddingTop", "paddingRight", "paddingBottom") },
  kids: [...p.children].map(k => k.localName + (k.className ? "." + k.className.split(" ").join(".") : "")),
  head: head && { ...st(head, "display", "columnGap"), h2: h2 && { text: tx(h2), icon: h2.firstElementChild && h2.firstElementChild.getAttribute("data-icon"), ...st(h2, "fontSize", "fontWeight") },
    count: count && { text: tx(count), ...st(count, "color") } },
  stats: stats && { text: tx(stats), ...st(stats, "fontSize", "color"), bs: [...stats.querySelectorAll("b")].map(b => [b.parentElement.className, tx(b), getComputedStyle(b).color]) },
  bar: bar && { hidden: bar.getAttribute("aria-hidden"), ...st(bar, "height", "borderTopLeftRadius", "columnGap", "backgroundColor"),
    segs: [...bar.children].map(s => [s.className, getComputedStyle(s).flexGrow, getComputedStyle(s).backgroundColor]) },
  region: row && { role: row.getAttribute("role"), label: row.getAttribute("aria-label") },
  group: group && { role: group.getAttribute("role"), label: group.getAttribute("aria-label") }, drawn, one, all,
  dirs: tree && [...tree.querySelectorAll("li.folder > button")].map(b => { const ic = b.querySelector("[data-icon]"), d = b.querySelector("span.dir"), n = b.querySelector("span.dcount")
    return { text: vis(b), icon: ic && ic.getAttribute("data-icon"), iconColor: ic && getComputedStyle(ic).color, dir: d && st(d, "fontSize", "fontWeight", "fontFamily"),
      n: n && { vis: vis(n), sr: sr(n), ...st(n, "fontSize", "color", "backgroundColor", "borderTopLeftRadius") } } }),
  files: tree && [...tree.querySelectorAll("li.file")].map(li => {
    const name = li.querySelector("span.name"), badge = li.querySelector("span.badge"), from = li.querySelector("span.from")
    return {
      kinds: [...li.querySelectorAll("span.kinds > span.kind")].map(k => { const ic = k.querySelector("[data-icon]"); return [k.className, ic && ic.getAttribute("data-icon"), ic && getComputedStyle(ic).color, sr(k).join("")] }),
      name: name && { text: tx(name), cls: name.className, ...st(name, "fontSize", "fontFamily", "textDecorationLine") },
      est: [...li.querySelectorAll("span.est > span")].map(e => [vis(e), sr(e).join(""), getComputedStyle(e).color, getComputedStyle(e).fontSize]),
      badge: badge && { text: tx(badge), cls: badge.className, ...st(badge, "color", "backgroundColor", "borderTopColor", "borderTopLeftRadius", "textTransform", "fontSize", "fontWeight") },
      from: from && { text: tx(from), ...st(from, "color") },
      steps: [...li.querySelectorAll("span.schips > a")].map(a => { const r = a.getBoundingClientRect(); return [a.className, tx(a), a.getAttribute("aria-label"), a.getAttribute("href"),
        getComputedStyle(a).color, getComputedStyle(a).borderTopColor, getComputedStyle(a).fontSize, getComputedStyle(a).fontWeight, r.width >= 24 && r.height >= 24] }),
    }
  }),
  hint: hint && { text: tx(hint), ...st(hint, "fontSize", "color") },
}
JS
FILES_JS="$PROBE_JS"$'\n'"$FILES_JS"

# FILES_CHECK: python for probe_py on FILES_JS JSON, given as argv 2 on as JSON the expected count, stats, bar
# segments and chips, and the folders and file rows when given (each row checked for its style either way).
heredoc FILES_CHECK <<'PY'
want = json.loads(sys.argv[2])
KC = {"k-s1": "#c58af9", "k-s3": "#56b6c2", "k-s6": "#f78c6c", "k-s5": "#e8b04b", "k-s9": "#9aa4ae", "k-s4": "#7ee787", "k-other": "#b0b7c3"}
# The frame: the card #171a20 edged in #687488 for the mockup #2a2f37, radius 12px, padded 16px 14px 12px (mockup.html:292).
pn = R["panel"]
need(pn is not None and (hexof(pn["backgroundColor"]), hexof(pn["borderTopColor"]), pn["borderTopLeftRadius"], pn["paddingTop"], pn["paddingRight"], pn["paddingBottom"])
     == ("#171a20", "#687488", "12px", "16px", "14px", "12px"), "panel frame %r" % pn)
need(R["kids"] == ["div.head", "p.stats", "div.bar", "div.chip-row", "p.sr-only", "ul.tree", "p.hint"], "panel parts %r" % R["kids"])
# The heading: the file icon and File changes at 650 15px, then the muted count beside it (mockup.html:293-294, :1216).
hd = R["head"]
need(hd is not None and (hd["display"], hd["columnGap"]) == ("flex", "10px"), "panel head %r" % hd)
need(hd["h2"] is not None and (hd["h2"]["text"], hd["h2"]["icon"], hd["h2"]["fontSize"], hd["h2"]["fontWeight"]) == ("File changes", "file", "15px", "650"), "panel heading %r" % hd["h2"])
need(hd["count"] is not None and (hd["count"]["text"], hexof(hd["count"]["color"])) == (want["count"], "#a3aab3"), "panel count %r" % hd["count"])
# The stats: 13px muted, each number bold in its colour: new #8fe39a, edited #9cc3ff, deleted #ff8a80 (mockup.html:295-297, :323).
s = R["stats"]
need(s is not None and (s["text"], s["fontSize"], hexof(s["color"])) == (want["stats"], "13px", "#a3aab3"), "stats %r" % s)
need([[c, t, hexof(col)] for c, t, col in s["bs"]] == want["bs"], "stat numbers %r" % s["bs"])
# The kind bar: hidden from assistive tech, 8px tall, radius 999px, 2px gaps on #1d2128, a segment per kind in its
# colour growing by its file count (mockup.html:298-299).
b = R["bar"]
need(b is not None and (b["hidden"], b["height"], b["borderTopLeftRadius"], b["columnGap"], hexof(b["backgroundColor"])) == ("true", "8px", "999px", "2px", "#1d2128"), "kind bar %r" % b)
need([[c, g, hexof(col)] for c, g, col in b["segs"]] == [[c, str(n), KC[c]] for c, n in want["segs"]], "bar segments %r" % b["segs"])
# The chips: a group named Show files by kind of All and each kind with its icon in its colour, no tick; unpressed
# muted and transparent, edged 1px in #687488 (mockup #2a2f37); pressed 2px edged in #6a7484 (mockup #4a515c) on
# #1d2128 in #e6e8eb; 12px, radius 999px (mockup.html:300-304). All is pressed while no kind is.
# The chips sit in a row region named Kinds of work, which scrolls sideways on a phone (rd.md requirement 8c).
need(R["region"] == {"role": "region", "label": "Kinds of work"}, "chip row %r" % R["region"])
need(R["group"] == {"role": "group", "label": "Show files by kind"}, "chip group %r" % R["group"])
def chips(cs, pressed):
    got = []
    for c in cs:
        need(c["ticks"] == 0 and (c["borderTopLeftRadius"], c["fontSize"]) == ("999px", "12px"), "chip %r" % c)
        on = c["pressed"] == "true"
        need(on == (c["text"] == pressed), "chip %s pressed %r, want only %s" % (c["text"], c["pressed"], pressed))
        style = (c["borderTopWidth"], hexof(c["borderTopColor"]), hexof(c["backgroundColor"]), hexof(c["color"]))
        need(style == (("2px", "#6a7484", "#1d2128", "#e6e8eb") if on else ("1px", "#687488", "transparent", "#a3aab3")), "chip %s style %r" % (c["text"], style))
        got.append([c["text"], c["icon"], c["iconColor"] and hexof(c["iconColor"])])
    return got
want_chips = [["All", None, None]] + [[k, i, KC[c]] for k, i, c in want["chips"]]
need(chips(R["drawn"], "All") == want_chips, "chips %r" % chips(R["drawn"], "All"))
chips(R["one"], want["chips"][0][0])
chips(R["all"], "All")
# Each folder: the folder icon in #8ab4f8, its merged name 600 12.5px mono, and a count pill: the number, then its
# word for a screen reader, 11.5px muted on #1d2128 at radius 999px (mockup.html:312, :314, :348).
dirs = []
for d in R["dirs"]:
    need(d["icon"] == "folder" and hexof(d["iconColor"]) == "#8ab4f8", "folder icon %r" % d)
    need((d["dir"]["fontSize"], d["dir"]["fontWeight"]) == ("12.5px", "600") and "monospace" in d["dir"]["fontFamily"], "folder name %r" % d["dir"])
    n = d["n"]
    need((n["fontSize"], hexof(n["color"]), hexof(n["backgroundColor"]), n["borderTopLeftRadius"]) == ("11.5px", "#a3aab3", "#1d2128", "999px"), "folder count %r" % n)
    dirs.append([d["text"], n["vis"], n["sr"]])
need(want.get("dirs") is None or dirs == want["dirs"], "folders %r" % dirs)
# Each file row: its kind icons in their colours with their names for a screen reader; its name 12.5px mono, struck
# for a delete; +N in #8fe39a and −M in #ff8a80 at 11.5px, each with its words (mockup.html:315-321); the badge in its
# tag colours, 600 10px uppercase at radius 4px, with a muted from for a rename (mockup.html:318-319, :324); and a step
# chip per step in its first kind colour, 600 10.5px mono, at least 24 by 24 (mockup.html:325-326).
BADGE = {"new": ("#8fe39a", "#11221a", "#3d8449"), "edit": ("#f2cc8f", "#241d10", "#92712c"), "delete": ("#ffb4ab", "#2a1414", "#bf5353"), "renamed": ("#9cc3ff", "#111b2a", "#4574ba")}
files = []
for f in R["files"]:
    kinds = []
    for cls, ic, col, name in f["kinds"]:
        k = cls.split()[1]
        need(cls.split()[0] == "kind" and hexof(col) == KC[k], "kind icon %r" % [cls, ic, col])
        kinds.append([k, ic, name])
    nm = f["name"]
    need((nm["fontSize"], "monospace" in nm["fontFamily"]) == ("12.5px", True), "file name %r" % nm)
    est = []
    for text, words, col, size in f["est"]:
        need(size == "11.5px" and hexof(col) == ("#8fe39a" if text[0] == "+" else "#ff8a80") and words == (" lines added" if text[0] == "+" else " lines removed"), "line count %r" % [text, words, col, size])
        est.append(text)
    bd = f["badge"]
    badge = None
    if bd is not None:
        w = bd["cls"].split()[1]
        need((hexof(bd["color"]), hexof(bd["backgroundColor"]), hexof(bd["borderTopColor"])) == BADGE[w] and (bd["borderTopLeftRadius"], bd["textTransform"], bd["fontSize"], bd["fontWeight"]) == ("4px", "uppercase", "10px", "600"), "badge %r" % bd)
        badge = [w, bd["text"]]
    fr = f["from"]
    need(fr is None or hexof(fr["color"]) == "#a3aab3", "rename from %r" % fr)
    steps = []
    for cls, text, label, href, col, border, size, weight, big in f["steps"]:
        k = cls.split()[1]
        need(cls.split()[0] == "schip" and hexof(col) == KC[k] and hexof(border) == KC[k] and (size, weight, big) == ("10.5px", "600", True), "step chip %r" % [cls, text, col, border, size, weight, big])
        steps.append([text, label, href, k])
    files.append([nm["text"], "gone" in nm["cls"].split(), nm["textDecorationLine"], kinds, est, badge, fr and fr["text"], steps])
need(want.get("files") is None or files == want["files"], "file rows %r" % files)
# The hint: where the counts come from, why a planned delete has one before the build and why another file has none,
# 12px muted (mockup.html:330).
h = R["hint"]
need(h is not None and (h["text"], h["fontSize"], hexof(h["color"])) == ("+N −M are the lines changed so far, from files.tsv; a planned delete shows the lines it will remove, and any other file shows none until it changes.", "12px", "#a3aab3"), "hint %r" % h)
print("ok")
PY

@test "the file panel header has coloured stats a kind bar and icon filter chips" {
  needs_chrome
  needs_node
  # The demo: 5 files, 1 new, 3 edited and 1 deleted, of backend, tests (k-s4) and docs kinds.
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$FILES_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '{"count": "5 files", "stats": "1 new 3 edited 1 deleted",
    "bs": [["st-new", "1", "#8fe39a"], ["st-edit", "3", "#9cc3ff"], ["st-del", "1", "#ff8a80"]],
    "segs": [["k-s3", 3], ["k-s4", 1], ["k-s9", 1]],
    "chips": [["backend", "server", "k-s3"], ["tests", "flask-conical", "k-s4"], ["docs", "book", "k-s9"]],
    "dirs": [["app/ 3", "3", [" files"]], ["tests/ 1", "1", [" file"]]]}' <<< "$FILES_CHECK"
  # The visuals fixture: six kinds, a file of two kinds counted under each, and the merged .github/workflows/ folder.
  use_visuals
  render
  [ "$status" -eq 0 ]
  probe "$FILES_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '{"count": "8 files", "stats": "2 new 3 edited 2 deleted",
    "bs": [["st-new", "2", "#8fe39a"], ["st-edit", "3", "#9cc3ff"], ["st-del", "2", "#ff8a80"]],
    "segs": [["k-s1", 2], ["k-s3", 2], ["k-s6", 1], ["k-s5", 1], ["k-s9", 1], ["k-other", 2]],
    "chips": [["frontend", "monitor", "k-s1"], ["backend", "server", "k-s3"], ["data", "database", "k-s6"], ["ci", "zap", "k-s5"], ["docs", "book", "k-s9"], ["other", "shapes", "k-other"]],
    "dirs": [[".github/workflows/ 1", "1", [" file"]], ["app/ 1", "1", [" file"]], ["assets/ 1", "1", [" file"]], ["docs/ 1", "1", [" file"]], ["server/ 2", "2", [" files"]], ["queries/ 1", "1", [" file"]], ["shared/ 1", "1", [" file"]], ["web/ 1", "1", [" file"]]]}' <<< "$FILES_CHECK"
  # Without files.tsv: no stats but the words no change record.
  rm "$T/files.tsv"
  render
  [ "$status" -eq 0 ]
  probe "$FILES_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["stats"] is not None and R["stats"]["text"] == "no change record" and R["stats"]["bs"] == [], "stats with no files.tsv %r" % R["stats"])
need(R["head"]["count"]["text"] == "8 files", "count with no files.tsv %r" % R["head"]["count"])
print("ok")
PY
  # The showcase scrolled: the nav and the panel both stick 16px from the top, at most the window less 32px tall
  # (mockup.html:241, :292), so their tops stay level.
  use_showcase
  render
  [ "$status" -eq 0 ]
  probe "$STICKY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["nav"]["top"] == R["aside"]["top"] == "16px" and R["nav"]["maxHeight"] == R["aside"]["maxHeight"] == "1068px", "sticky nav and panel %r" % R)
need(R["atTop"][0] == R["atTop"][1] == 32, "at the top of the page the nav and panel start at %r" % R["atTop"])
need(R["scrolled"] >= 1500 and R["nav"]["rect"] == R["aside"]["rect"] == 16, "after a scroll the tops are %r and %r" % (R["nav"]["rect"], R["aside"]["rect"]))
print("ok")
PY
}

# LIT_JS: a file row's background, edge, radius and weight, plain and then lit.
heredoc LIT_JS <<'JS'
const li = document.querySelector('#file-panel li.file')
const of = () => Object.fromEntries(['backgroundColor', 'boxShadow', 'borderTopLeftRadius', 'fontWeight'].map(p => [p, getComputedStyle(li)[p]]))
li.style.transition = 'none'
const off = of()
li.classList.add('lit')
return { off, on: of() }
JS

# STICKY_JS: the nav's and the file panel's tops at the top of the page, their sticky top and max height, and their
# tops after scrolling 1500px.
heredoc STICKY_JS <<'JS'
const nav = document.querySelector('body > nav'), aside = document.querySelector('body > aside')
const atTop = [nav, aside].map(e => Math.round(e.getBoundingClientRect().top))
scrollTo(0, 1500)
const of = e => ({ top: getComputedStyle(e).top, maxHeight: getComputedStyle(e).maxHeight, rect: Math.round(e.getBoundingClientRect().top) })
return { atTop, scrolled: scrollY, nav: of(nav), aside: of(aside) }
JS

@test "a file row has kind icons the name line counts from files tsv a coloured badge and step chips" {
  needs_chrome
  needs_node
  # A lit row (mockup.html:308, :329): rounded 7px, filled #172235 with a 2px inset edge in the link colour, its text
  # weight unchanged; a plain row is clear.
  use_demo
  render
  [ "$status" -eq 0 ]
  probe "$LIT_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
off, on = R["off"], R["on"]
need((off["backgroundColor"], off["boxShadow"], off["borderTopLeftRadius"]) == ("rgba(0, 0, 0, 0)", "none", "7px"), "a plain row %r" % off)
need(hexof(on["backgroundColor"]) == "#172235" and on["boxShadow"] == "rgb(138, 180, 248) 2px 0px 0px 0px inset", "a lit row %r" % on)
need(on["fontWeight"] == off["fontWeight"] == "400", "a lit row's weight %r, a plain one's %r" % (on["fontWeight"], off["fontWeight"]))
print("ok")
PY
  # The demo with numeric counts for two files, bin for the test file and - for the README: +N −M only where
  # files.tsv gives numbers, a delete struck, and a step chip per step in its kind colour.
  use_demo
  awk -F '\t' 'BEGIN { OFS = "\t" } $4 == "app/export_cli.py" { $2 = 40; $3 = 0 } $4 == "app/report.py" { $2 = 14; $3 = 3 } $4 == "tests/test_report.py" { $2 = "bin"; $3 = "bin" } { print }' "$DFIX/files.tsv" > "$T/files.tsv"
  [ "$(grep -c "$(printf '\t')bin$(printf '\t')bin$(printf '\t')tests/test_report.py" "$T/files.tsv")" -eq 1 ]
  render
  [ "$status" -eq 0 ]
  probe "$FILES_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '{"count": "5 files", "stats": "1 new 3 edited 1 deleted",
    "bs": [["st-new", "1", "#8fe39a"], ["st-edit", "3", "#9cc3ff"], ["st-del", "1", "#ff8a80"]],
    "segs": [["k-s3", 3], ["k-s4", 1], ["k-s9", 1]],
    "chips": [["backend", "server", "k-s3"], ["tests", "flask-conical", "k-s4"], ["docs", "book", "k-s9"]],
    "files": [
      ["export_cli.py", false, "none", [["k-s3", "server", "backend"]], ["+40", "−0"], ["new", "new"], null, [["S1", "S1, step 1", "#step-1", "k-s3"]]],
      ["legacy_csv.py", true, "line-through", [["k-s3", "server", "backend"]], ["+0", "−12"], ["delete", "del"], null, [["S1", "S1, step 1", "#step-1", "k-s3"]]],
      ["report.py", false, "none", [["k-s3", "server", "backend"]], ["+14", "−3"], ["edit", "edit"], null, [["S1", "S1, step 1", "#step-1", "k-s3"], ["S2", "S2, step 2", "#step-2", "k-s3"]]],
      ["test_report.py", false, "none", [["k-s4", "flask-conical", "tests"]], [], ["edit", "edit"], null, [["S3", "S3, step 3", "#step-3", "k-s4"]]],
      ["README.md", false, "none", [["k-s9", "book", "docs"]], [], ["edit", "edit"], null, [["S4", "S4, step 4", "#step-4", "k-s9"]]]]}' <<< "$FILES_CHECK"
  # The visuals fixture: a rename with its old path, a bin delete with no count, a two-kind file, a path files.tsv
  # does not list (no badge), and a two-kind step whose chip takes its first kind.
  use_visuals
  render
  [ "$status" -eq 0 ]
  probe "$FILES_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" '{"count": "8 files", "stats": "2 new 3 edited 2 deleted",
    "bs": [["st-new", "2", "#8fe39a"], ["st-edit", "3", "#9cc3ff"], ["st-del", "2", "#ff8a80"]],
    "segs": [["k-s1", 2], ["k-s3", 2], ["k-s6", 1], ["k-s5", 1], ["k-s9", 1], ["k-other", 2]],
    "chips": [["frontend", "monitor", "k-s1"], ["backend", "server", "k-s3"], ["data", "database", "k-s6"], ["ci", "zap", "k-s5"], ["docs", "book", "k-s9"], ["other", "shapes", "k-other"]],
    "files": [
      ["ci.yml", false, "none", [["k-s5", "zap", "ci"]], [], null, null, [["S4", "S4, step 4", "#step-4", "k-s9"]]],
      ["old.py", true, "line-through", [["k-other", "shapes", "other"]], ["+0", "−12"], ["delete", "del"], null, [["S3", "S3, step 3", "#step-3", "k-s6"]]],
      ["logo.png", true, "line-through", [["k-other", "shapes", "other"]], [], ["delete", "del"], null, [["S3", "S3, step 3", "#step-3", "k-s6"]]],
      ["export.md", false, "none", [["k-s9", "book", "docs"]], [], ["edit", "edit"], null, [["S4", "S4, step 4", "#step-4", "k-s9"]]],
      ["jobs.js", false, "none", [["k-s6", "database", "data"]], [], ["new", "new"], null, [["S3", "S3, step 3", "#step-3", "k-s6"]]],
      ["export.js", false, "none", [["k-s3", "server", "backend"]], [], ["renamed", "renamed"], "from server/exports.js", [["S2", "S2, step 2", "#step-2", "k-s3"]]],
      ["export.ts", false, "none", [["k-s1", "monitor", "frontend"], ["k-s3", "server", "backend"]], [], ["edit", "edit"], null, [["S1", "S1, step 1", "#step-1", "k-s1"]]],
      ["ExportButton.tsx", false, "none", [["k-s1", "monitor", "frontend"]], [], ["new", "new"], null, [["S1", "S1, step 1", "#step-1", "k-s1"]]]]}' <<< "$FILES_CHECK"
  # Without files.tsv: no counts and no badges, and the hint still says why.
  use_demo
  rm "$T/files.tsv"
  render
  [ "$status" -eq 0 ]
  probe "$FILES_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(len(R["files"]) == 5 and all(f["est"] == [] and f["badge"] is None and f["from"] is None for f in R["files"]), "a count or badge with no files.tsv: %r" % R["files"])
need(not [f for f in R["files"] if f["name"]["textDecorationLine"] != "none"], "a struck name with no files.tsv")
need(R["hint"] is not None and R["hint"]["text"].startswith("+N −M are the lines changed so far, from files.tsv"), "hint %r" % R["hint"])
print("ok")
PY
}

@test "every fold's summary is in the Tab order and each nav link focuses a named target" {
  needs_chrome
  needs_node
  render
  [ "$status" -eq 0 ]
  run live tab
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "a long unbroken token in the plan's title and a step title wraps at 320 wide, in the header and the nav too" {
  needs_chrome
  needs_node
  long=src/a/very/long/unbroken/path/that/names/one/file/deep/inside/the/report/package/writer.py
  sed -e "s|^# Plan: Export the report as CSV|# Plan: Export $long|" -e "s|^1\. \*\*Add the CSV route\*\*|1. **Add $long**|" \
    "$FIX/plan.md" > "$T/plan.md"
  [ "$(grep -c "$long" "$T/plan.md")" -eq 2 ]
  render
  [ "$status" -eq 0 ]
  run live reflow
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "a wide code block in Markdown is a named region that scrolls itself by keyboard" {
  needs_chrome
  needs_node
  wide=$(printf 'w%.0s' $(seq 1 400))
  sed -e "s|<pre><code>x = 1</code></pre>|<pre><code>x = $wide</code></pre>|" "$FIX/plan.md" > "$T/plan.md"
  [ "$(grep -c "x = $wide" "$T/plan.md")" -eq 1 ]
  render
  [ "$status" -eq 0 ]
  run live scroll
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "the nav marks the followed link until the reader scrolls and the section in view otherwise" {
  needs_chrome
  needs_node
  # The rest keeps one part, Docs, so following #rest at 1280 by 800 still leaves the page at its end, which the checks
  # from #rest need; Top risks keeps one risk. At 320 by 640 the run checks only that the tab bar alone marks the
  # current place.
  python3 - "$T/plan.md" <<'PY'
import re, sys
p = open(sys.argv[1], encoding="utf-8").read()
p, n = re.subn(r"^## Accessibility\n.*?(?=^## Flow\n)", "", p, flags=re.S | re.M)
assert n == 1
for risk in ("- The docs may drift from the tests (steps 2, 4).\n", "- A renamed column breaks old imports (step 3).\n",
             "- A fourth risk the top three leave out (step 4).\n"):
    assert p.count(risk) == 1, risk
    p = p.replace(risk, "")
open(sys.argv[1], "w", encoding="utf-8").write(p)
PY
  render
  [ "$status" -eq 0 ]
  run live spy 1280
  echo "$output"
  [ "$status" -eq 0 ]
  run live spy 320
  echo "$output"
  [ "$status" -eq 0 ]
}

# ---- The pages below 60rem: a bottom tab bar over five pages (rd.md requirements 1 to 5b)

@test "below 60rem a bottom tab bar shows one of five pages" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  run live tabs
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "tabs R links and hashes change pages and Back returns" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  run live pages
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "tabs and section links work when a viewer shows the page in an iframe's srcdoc" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  python3 - "$PAGE" "$BATS_TEST_TMPDIR/viewer.html" <<'PY'
import html, sys
page = open(sys.argv[1], encoding="utf-8").read()
open(sys.argv[2], "w", encoding="utf-8").write(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    '<style>body { margin: 0 } iframe { display: block; border: 0; width: 100vw; height: 100vh }</style>'
    '<iframe srcdoc="' + html.escape(page) + '"></iframe>')
PY
  PAGE="$BATS_TEST_TMPDIR/viewer.html"
  run live embedded
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "from 60rem every section shows with the nav on the left and no tab bar" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  run live layout
  echo "$output"
  [ "$status" -eq 0 ]
}

@test "below 60rem nothing is hidden under the tab bar" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  for w in 320 390 430; do
    run live under "$w"
    echo "$output"
    [ "$status" -eq 0 ]
  done
}

# EMPTY_JS: after `const page = <name>`, follow that tab and return the tab count, what holds focus (its tag, text and
# whether it is drawn), how many drawn elements read the empty line, and whether the header is drawn.
heredoc EMPTY_JS <<'JS'
const tabs = [...document.querySelectorAll('nav[aria-label="Plan pages"] a')]
tabs.find(a => a.getAttribute('href') === '#page-' + page).click()
const f = document.activeElement
const drawn = e => e.getClientRects().length > 0
return { tabs: tabs.length, focus: [f.localName, f.textContent.trim(), drawn(f)],
  lines: [...document.querySelectorAll('body *')].filter(e => drawn(e) && e.children.length === 0 && e.textContent.trim() === 'Nothing on this page for this plan.').length,
  header: drawn(document.getElementById('top')) }
JS

@test "a page with nothing to show keeps its tab and says so" {
  needs_chrome
  needs_node
  # Files: the base fixture with no file path in plan.md (no Diff either), and no risks, rest or history.
  python3 - "$T/plan.md" <<'PY'
import re, sys
p = open(sys.argv[1], encoding="utf-8").read()
p = p[:p.index("## Docs\n")]
p, n = re.subn(r" — `[^\n]*? · requirements:", " · requirements:", p)
assert n == 4, n
p, n = re.subn(r"   - Diff: `app/report.py`\n     ```diff\n(?:[^\n]*\n)*?     ```\n", "", p)
assert n == 1, n
open(sys.argv[1], "w", encoding="utf-8").write(p)
PY
  rm -rf "$T/plan-review"
  render
  [ "$status" -eq 0 ]
  phone_probe "const page = 'files'"$'\n'"$EMPTY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["tabs"] == 5, "%r tabs" % R["tabs"])
need(R["focus"] == ["h2", "File changes", True], "following Files focuses %r" % R["focus"])
need(R["lines"] == 1 and not R["header"], "Files shows %r empty lines, the header drawn %r" % (R["lines"], R["header"]))
print("ok")
PY
  # Review: a fresh copy with no requirements in rd.md, no ticket, no risks or rest, and no review rounds.
  cp -R "$FIX/." "$T"
  rm -rf "$T/plan-review" "$T/ticket.md" "$T/state.md"
  python3 - "$T/plan.md" "$T/rd.md" <<'PY'
import re, sys
p = open(sys.argv[1], encoding="utf-8").read()
p, n = re.subn(r"^## (Docs|Accessibility|Lessons|Checks changes|Security|Risks and open questions|Changes in round 2)\n(?:- [^\n]*\n)*\n?", "", p, flags=re.M)
assert n == 7, n
open(sys.argv[1], "w", encoding="utf-8").write(p)
r = open(sys.argv[2], encoding="utf-8").read()
r, n = re.subn(r"^## Requirements\n.*?(?=^## )", "", r, flags=re.S | re.M)
assert n == 1, n
open(sys.argv[2], "w", encoding="utf-8").write(r)
PY
  render
  [ "$status" -eq 0 ]
  phone_probe "const page = 'review'"$'\n'"$EMPTY_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["tabs"] == 5, "%r tabs" % R["tabs"])
need(R["focus"] == ["h2", "Review", True], "following Review focuses %r" % R["focus"])
need(R["lines"] == 1 and not R["header"], "Review shows %r empty lines, the header drawn %r" % (R["lines"], R["header"]))
print("ok")
PY
}

# ---- The matrix and the charts below 60rem (rd.md requirements 6 and 8)

# CARDS_JS: on the Review page, the matrix region's widths, the page's sideways overflow, the header row's box and
# its step links' tabindex, each group row's box, and each requirement row: its display, its Req and title when
# drawn, each step cell (its pills, its box, its Step link with the href of its column's header link), and its
# Verified by cell; then each totals row's step cells, and the zero colour.
heredoc CARDS_JS <<'JS'
document.querySelector('nav[aria-label="Plan pages"] a[href="#page-review"]').click()
await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
const box = e => e !== null && e.getClientRects().length > 0
const before = e => getComputedStyle(e, '::before').content
const t = document.querySelector('#criteria table.matrix'), reg = t.parentElement
const heads = [...t.querySelectorAll('thead th.sc')].map(th => th.querySelector('a'))
const hr = t.tHead.getBoundingClientRect()
return {
  region: [reg.scrollWidth, reg.clientWidth],
  page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  head: { display: getComputedStyle(t.tHead).display, w: hr.width, h: hr.height, tabindex: heads.map(a => a.getAttribute('tabindex')) },
  groups: [...t.querySelectorAll('tr.grp')].map(tr => box(tr) && tr.getBoundingClientRect().height > 1),
  rows: [...t.querySelectorAll('tbody tr[id^="req-"]')].map(tr => ({
    id: tr.id, display: getComputedStyle(tr).display,
    req: box(tr.cells[0]) ? tx(tr.cells[0]) : null, title: box(tr.cells[1]) ? tx(tr.cells[1]) : null,
    cells: [...tr.querySelectorAll('td.cell')].map((td, i) => {
      const a = td.querySelector('a.cell-step')
      return { box: box(td), pills: [...td.querySelectorAll('.pill')].map(p => [tx(p), box(p)]),
        link: a && { text: tx(a), href: a.getAttribute('href'), head: heads[i].getAttribute('href'), box: box(a),
          target: document.getElementById(a.getAttribute('href').slice(1)) !== null, h: a.getBoundingClientRect().height } }
    }),
    chk: (() => { const c = tr.querySelector('td.chk'); return { box: box(c), before: before(c), names: [...c.querySelectorAll('a, span')].map(e => [tx(e), box(e)]) } })(),
  })),
  totals: [...t.tFoot.rows].map(r => ({ head: box(r.cells[0]) ? tx(r.cells[0]) : null,
    cells: [...r.querySelectorAll('td[data-step]')].map(td => ({ step: td.dataset.step, before: before(td), text: tx(td), box: box(td),
      zero: td.classList.contains('zero'), color: getComputedStyle(td).color })) })),
  heads: heads.map(a => a.getAttribute('href')),
  zero: getComputedStyle(document.documentElement).getPropertyValue('--fg-red-soft').trim(),
}
JS
CARDS_JS="$PROBE_JS"$'\n'"$CARDS_JS"

@test "below 60rem each requirement is a card with a line per step and its tests" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  for w in 320 390 430; do
    PHONE_SIZE=$w,844 phone_probe "$CARDS_JS" > "$BATS_TEST_TMPDIR/p.json"
    probe_py "$BATS_TEST_TMPDIR/p.json" "$w" <<'PY'
w = sys.argv[2]
need(R["region"][0] == R["region"][1] and R["page"] <= 0, "%s: the matrix region %r scrolls sideways, the page by %r" % (w, R["region"], R["page"]))
# The header row: hidden visually but not display none, its step links out of the Tab order.
hd = R["head"]
need(hd["display"] != "none" and hd["w"] <= 1 and hd["h"] <= 1, "%s: the header row %r" % (w, hd))
need(hd["tabindex"] and all(x == "-1" for x in hd["tabindex"]), "%s: header link tabindex %r" % (w, hd["tabindex"]))
need(R["groups"] and all(R["groups"]), "%s: group rows drawn %r" % (w, R["groups"]))
need(R["rows"], "%s: no requirement rows" % w)
for r in R["rows"]:
    n = r["id"]
    need(r["display"] != "table-row" and r["req"] == "R" + n[4:] and r["title"], "%s %s: the card %r" % (w, n, (r["display"], r["req"], r["title"])))
    for i, c in enumerate(r["cells"]):
        if not c["pills"]:
            need(not c["box"], "%s %s step column %d: an empty cell is drawn" % (w, n, i + 1))
            continue
        # A step line: its Step link, to the step its column's header names, at least 44 px tall, then its pills.
        k = c["link"]
        need(c["box"] and k is not None and k["box"], "%s %s step column %d: no drawn Step link in %r" % (w, n, i + 1, c))
        need(k["href"] == k["head"] and k["text"] == "Step " + k["head"].split("-")[-1] and k["target"],
             "%s %s step column %d: link %r" % (w, n, i + 1, k))
        need(k["h"] >= 44, "%s %s step column %d: the Step link is %r px tall" % (w, n, i + 1, k["h"]))
        need(all(b for _, b in c["pills"]), "%s %s step column %d: a pill not drawn %r" % (w, n, i + 1, c["pills"]))
    ch = r["chk"]
    need(ch["box"] and "Verified by" in ch["before"] and all(b for _, b in ch["names"]), "%s %s: Verified by %r" % (w, n, ch))
# The totals: each step's count, labelled with its step, on both rows; a zero test count keeps the zero colour.
need(len(R["totals"]) == 2, "%s: totals %r" % (w, R["totals"]))
zeros = 0
for row in R["totals"]:
    need(row["head"] and [c["step"] for c in row["cells"]] == ["Step " + h.split("-")[-1] for h in R["heads"]], "%s: totals row %r" % (w, row))
    for c in row["cells"]:
        need(c["box"] and c["step"] in c["before"] and re.fullmatch(r"\d+", c["text"]), "%s: total %r" % (w, c))
        if row["head"] == "tests this step adds" and c["text"] == "0":
            need(c["zero"] and hexof(c["color"]) == R["zero"].lower(), "%s: a zero test count %r, want %s" % (w, c, R["zero"]))
            zeros += 1
need(zeros > 0, "%s: the showcase has no zero test count to check" % w)
print("ok")
PY
  done
  # From 60rem the matrix is today's table: rows are table rows, no Step line, the header links in the Tab order.
  PROBE_SIZE=1280,800 probe "const t = document.querySelector('#criteria table.matrix')
return { rows: [...t.querySelectorAll('tbody tr')].map(tr => getComputedStyle(tr).display),
  steps: [...t.querySelectorAll('a.cell-step')].filter(a => a.getClientRects().length > 0).length,
  tabindex: [...t.querySelectorAll('thead a')].map(a => a.getAttribute('tabindex')) }" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["rows"] and all(d == "table-row" for d in R["rows"]), "at 1280 rows %r" % R["rows"])
need(R["steps"] == 0 and all(x is None for x in R["tabindex"]), "at 1280: %r Step lines drawn, header tabindex %r" % (R["steps"], R["tabindex"]))
print("ok")
PY
}

# CHARTS_JS: on the Plan page, each chart svg's box and aria-hidden, the Parts, Flow and waves lists and the labels
# (drawn, not clipped, and their sideways overflow), the page's sideways overflow, each lane's colour from the How it
# works legend, each step's kind colour from the section nav, and each list item's text, border and spans.
heredoc CHARTS_JS <<'JS'
const tabs = document.querySelector('nav[aria-label="Plan pages"]')
if (tabs !== null) tabs.querySelector('a[href="#page-plan"]').click()
await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
const box = e => e !== null && e.getClientRects().length > 0
const parts = document.querySelector('#design ul[aria-labelledby="parts-label"]')
const flow = document.querySelector('#design ul[aria-labelledby="flow-label"]')
const waves = document.querySelector('#waves > ul')
const lists = [parts, document.getElementById('parts-label'), flow, document.getElementById('flow-label'), waves]
const item = li => ({ text: tx(li), border: getComputedStyle(li).borderLeftColor, spans: [...li.querySelectorAll('span')].map(s => [tx(s), getComputedStyle(s).color]) })
return {
  svgs: ['flow-chart', 'waves-chart'].map(id => { const s = document.getElementById(id); return [box(s), s.getAttribute('aria-hidden')] }),
  lists: lists.map(e => ({ id: e.id, shown: box(e) && e.getBoundingClientRect().width > 1 && getComputedStyle(e).clip === 'auto', over: e.scrollWidth - e.clientWidth })),
  page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  lanes: Object.fromEntries([...document.querySelectorAll('#design .chart-card .legend li.kind')].map(li => [tx(li).toLowerCase(), getComputedStyle(li.querySelector('[data-icon]')).color])),
  steps: Object.fromEntries([...document.querySelectorAll('nav[aria-label="Plan sections"] .sub .kn')].map(s => [tx(s), getComputedStyle(s).color])),
  parts: [...parts.children].map(item), flow: [...flow.children].map(item), waves: [...waves.children].map(item),
}
JS
CHARTS_JS="$PROBE_JS"$'\n'"$CHARTS_JS"

@test "below 60rem the charts show their parts flow and waves as lists" {
  needs_chrome
  needs_node
  use_visuals
  render
  [ "$status" -eq 0 ]
  phone_probe "$CHARTS_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["svgs"] == [[False, "true"], [False, "true"]], "the chart svgs at 390 %r" % R["svgs"])
need(all(l["shown"] and l["over"] <= 0 for l in R["lists"]) and R["page"] <= 0, "the lists at 390 %r, the page overflows by %r" % (R["lists"], R["page"]))
lanes = R["lanes"]
need(len(lanes) >= 2, "lanes %r" % lanes)
# Each part in its kind's colour, as the chart's lane for that kind; each Flow item in its source part's.
kind = {}
for p in R["parts"]:
    name, facts = p["text"].split(": ", 1)
    kind[name] = facts.split(", ")[0].lower()
    need(p["border"] == lanes.get(kind[name]), "part %r: border %r, want the %s lane's %r" % (p["text"], p["border"], kind[name], lanes.get(kind[name])))
need(len(kind) >= 2 and R["flow"], "parts %r, flow %r" % (R["parts"], R["flow"]))
for f in R["flow"]:
    src = f["text"].split(" → ")[0]
    need(f["border"] == lanes.get(kind.get(src)), "flow %r: border %r, want %s's %r" % (f["text"], f["border"], src, lanes.get(kind.get(src))))
# Each wave: one span per step it names, each in that step's kind colour.
need(R["waves"], "no waves")
for wv in R["waves"]:
    ns = re.findall(r"\d+", wv["text"].split(": ", 1)[1])
    need([s for s, _ in wv["spans"]] == ns, "wave %r: spans %r" % (wv["text"], wv["spans"]))
    need(all(c == R["steps"][s] for s, c in wv["spans"]), "wave %r: span colours %r, want %r" % (wv["text"], wv["spans"], R["steps"]))
print("ok")
PY
  # From 60rem the svgs are drawn and named, and the lists are screen-reader only.
  for size in 1280,800 1440,1100; do
    PROBE_SIZE=$size probe "const box = e => e !== null && e.getClientRects().length > 0
const sr = e => { const s = getComputedStyle(e); return s.position === 'absolute' && s.width === '1px' && s.height === '1px' && s.clip === 'rect(0px, 0px, 0px, 0px)' }
return { svgs: ['flow-chart', 'waves-chart'].map(id => { const s = document.getElementById(id); return [box(s), s.getAttribute('aria-hidden')] }),
  lists: [...document.querySelectorAll('#design > p.label, #design > ul, #waves > ul')].map(sr) }" > "$BATS_TEST_TMPDIR/p.json"
    probe_py "$BATS_TEST_TMPDIR/p.json" "$size" <<'PY'
need(R["svgs"] == [[True, None], [True, None]], "the chart svgs at %s %r" % (sys.argv[2], R["svgs"]))
need(len(R["lists"]) == 5 and all(R["lists"]), "the lists at %s are not screen-reader only %r" % (sys.argv[2], R["lists"]))
print("ok")
PY
  done
}

# ---- Edge-case plans, size and scale

# now: the wall-clock time in seconds, for timing a render or a dump.
now() { python3 -c 'import time; print(time.time())'; }

# took T0 LIMIT: fails, naming what took how long, unless less than LIMIT seconds have passed since T0.
took() { python3 -c 'import sys, time; t = time.time() - float(sys.argv[1]); sys.exit(0 if t < float(sys.argv[2]) else "%s took %.2f s, not under %s s" % (sys.argv[3], t, sys.argv[2]))' "$@"; }

@test "below 60rem a step card pins its summary folds its code and links its neighbours" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  run live cards
  echo "$output"
  [ "$status" -eq 0 ]
}

# COLLAPSED_JS: Collapse all in the wide layout, then step 3 opened: whether its Diff, Sketch and Commit code each show.
# checkVisibility, since Chrome gives a pre in a closed fold whose summary has no box a client rect all the same.
heredoc COLLAPSED_JS <<'JS'
document.getElementById("collapse-all").click()
document.getElementById("step-3").open = true
return ["Diff", "Sketch", "Commit"].map(p => { const e = document.querySelector("pre[aria-label=\"" + p + ", step 3\"]"); return [p, e !== null && e.checkVisibility()] })
JS

@test "in the wide layout Collapse all leaves each step code box shown" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  # The code folds draw no summary while wide, so a fold Collapse all closed could not be opened again.
  PROBE_SIZE=1280,844 probe "$COLLAPSED_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R == [["Diff", True], ["Sketch", True], ["Commit", True]], "after Collapse all, the code of step 3 draws %r" % R)
PY
}

# ---- The file panel below 60rem (rd.md requirement 8c)

# TREE_JS: on the Files page, each folder button and its height; each file row: its box, its name and badge boxes, the
# name decoration, each kind icon with its width, its colour and the colour of var(--k) on its kind, and each step
# chip box; the kind chip row: its role, name, tabindex, overflow, widths and each chip top; the page sideways
# overflow; then, after pressing backend, each file row with its kinds and whether it is drawn, and each folder
# with whether it is drawn and whether a file under it is.
heredoc TREE_JS <<'JS'
document.querySelector('nav[aria-label="Plan pages"] a[href="#page-files"]').click()
await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
const p = document.getElementById('file-panel')
const box = e => e !== null && e.getClientRects().length > 0
const rc = e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, right: r.right, w: r.width, h: r.height } }
const kcol = k => { const s = document.createElement('span'); s.style.color = 'var(--k)'; k.append(s); const c = getComputedStyle(s).color; s.remove(); return c }
const kinds = li => [...li.querySelectorAll('.kinds .sr-only')].map(tx)
const row = p.querySelector('.chip-row')
const drawn = {
  folders: [...p.querySelectorAll('li.folder > button')].map(b => [tx(b.querySelector('.dir')), rc(b).h]),
  files: [...p.querySelectorAll('li.file')].map(li => {
    const name = li.querySelector('.name'), badge = li.querySelector('.badge')
    return { name: tx(name), row: rc(li), nm: rc(name), badge: badge && rc(badge), deco: getComputedStyle(name).textDecorationLine, gone: name.classList.contains('gone'),
      kinds: [...li.querySelectorAll('.kinds > .kind')].map(k => { const svg = k.querySelector('svg')
        return [tx(k), svg && svg.getBoundingClientRect().width, svg && getComputedStyle(svg).color, kcol(k)] }),
      chips: [...li.querySelectorAll('a.schip')].map(a => [tx(a), rc(a)]) }
  }),
  row: row && { role: row.getAttribute('role'), label: row.getAttribute('aria-label'), tabindex: row.getAttribute('tabindex'), overflowX: getComputedStyle(row).overflowX,
    sw: row.scrollWidth, cw: row.clientWidth, tops: [...row.querySelectorAll('button')].map(b => Math.round(rc(b).top)) },
  page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
}
const backend = [...p.querySelectorAll('.chips button')].find(b => tx(b.querySelector('.kind')) === 'backend')
backend.click()
return { ...drawn,
  pressed: [...p.querySelectorAll('li.file')].map(li => [tx(li.querySelector('.name')), kinds(li), box(li)]),
  dirs: [...p.querySelectorAll('li.folder')].map(f => [tx(f.querySelector(':scope > button .dir')), box(f), [...f.querySelectorAll('li.file')].some(box)]) }
JS
TREE_JS="$PROBE_JS"$'\n'"$TREE_JS"

@test "below 60rem each file is two lines with its step chips at the right" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  for w in 320 390 430; do
    PHONE_SIZE=$w,844 phone_probe "$TREE_JS" > "$BATS_TEST_TMPDIR/p.json"
    probe_py "$BATS_TEST_TMPDIR/p.json" "$w" <<'PY'
w = sys.argv[2]
need(R["folders"] and all(h >= 48 for _, h in R["folders"]), "%s: folder buttons under 48 px: %r" % (w, R["folders"]))
fs = R["files"]
need(len(fs) == 13, "%s: %d file rows, not the 13 of files.tsv" % (w, len(fs)))
for f in fs:
    n = f["name"]
    # Line one is the kinds and the name, line two the change and the line counts.
    need(f["badge"] is not None and f["badge"]["top"] >= f["nm"]["bottom"] - 0.5, "%s: %s has its badge %r beside its name %r, not below" % (w, n, f["badge"], f["nm"]))
    need((f["deco"] == "line-through") == f["gone"], "%s: %s is drawn %r, a delete %r" % (w, n, f["deco"], f["gone"]))
    # Each kind is its 14 px icon in the colour of its kind, not a dot.
    need(f["kinds"] and all(k[1] == 14 and k[2] == k[3] for k in f["kinds"]), "%s: %s kind icons %r" % (w, n, f["kinds"]))
    # Each step chip is a 44 px target at the row end.
    need(f["chips"] and all(c["w"] >= 44 and c["h"] >= 44 and f["row"]["right"] - c["right"] <= 16 for _, c in f["chips"]),
         "%s: %s step chips %r in a row ending at %r" % (w, n, f["chips"], f["row"]["right"]))
need(len([f for f in fs if f["gone"]]) == 2, "%s: the two deletes are not struck: %r" % (w, [f["name"] for f in fs if f["gone"]]))
r = R["row"]
need(r is not None and (r["role"], r["label"], r["tabindex"]) == ("region", "Kinds of work", None), "%s: the kind chip row %r" % (w, r))
need(r["overflowX"] in ("auto", "scroll") and len(set(r["tops"])) == 1, "%s: the kind chips are not one row that scrolls: %r" % (w, r))
need(R["page"] <= 0, "%s: the page scrolls sideways by %r" % (w, R["page"]))
# Pressing backend shows only the backend files and the folders that hold one.
shown = [n for n, k, b in R["pressed"] if b]
need(shown and all(("backend" in k) == b for n, k, b in R["pressed"]), "%s: after backend, the files drawn %r" % (w, R["pressed"]))
need(all(d == any_ for _, d, any_ in R["dirs"]) and not all(d for _, d, _ in R["dirs"]), "%s: after backend, the folders drawn %r" % (w, R["dirs"]))
print("ok")
PY
  done
}

# CROWDED_JS: the file row of tests/dashboard/dashboard.test.tsx: its box, its name's box, the width of 12ch and of
# the whole name on one line in the name's font, its badge, line counts and rename's from line boxes, each step chip's
# text and box, and the page's sideways overflow. CROWDED_PHONE_JS opens the Files page first.
heredoc CROWDED_JS <<'JS'
const rc = e => { if (e === null) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height } }
const li = [...document.querySelectorAll('#file-panel li.file')].find(e => tx(e.querySelector('.name')) === 'dashboard.test.tsx')
if (li === undefined) return null
const name = li.querySelector('.name')
const measure = (text, css) => { const s = document.createElement('span'); s.style.cssText = 'position: absolute; white-space: nowrap; ' + css; s.style.font = getComputedStyle(name).font; s.textContent = text; document.body.append(s); const w = s.getBoundingClientRect().width; s.remove(); return w }
return { row: rc(li), nm: rc(name), ch12: measure('', 'width: 12ch'), line: measure(name.textContent, ''),
  badge: rc(li.querySelector('.badge')), est: rc(li.querySelector('.est')), from: rc(li.querySelector('.from')),
  chips: [...li.querySelectorAll('a.schip')].map(a => [tx(a), rc(a)]),
  page: document.documentElement.scrollWidth - document.documentElement.clientWidth }
JS
CROWDED_JS="$PROBE_JS"$'\n'"$CROWDED_JS"
CROWDED_PHONE_JS="$PROBE_JS"$'\n'"document.querySelector('nav[aria-label=\"Plan pages\"] a[href=\"#page-files\"]').click()
await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"$'\n'"${CROWDED_JS#"$PROBE_JS"}"

# CROWDED_PY: the checks on CROWDED_JS's row at the size in argv 2 (wide, or a phone width) (rd.md requirements 1 and
# 2 of plan-file-row-chips): six chips S2 to S7; the name's box at least 12ch wide, or its one-line width when that is
# shorter; no chip over the name (or, below 60rem, the badge, line counts or from line, each of which must be drawn);
# every chip inside the row; when wide, a
# chip not beside the name starts below it; below 60rem, each chip at least 44 x 44 and no sideways page scroll.
heredoc CROWDED_PY <<'PY'
w = sys.argv[2]
need(R is not None, "%s: no dashboard.test.tsx row" % w)
need([t for t, _ in R["chips"]] == ["S2", "S3", "S4", "S5", "S6", "S7"], "%s: the step chips read %r" % (w, [t for t, _ in R["chips"]]))
nm, row = R["nm"], R["row"]
need(nm["w"] >= min(R["ch12"], R["line"]) - 0.5, "%s: the name's box is %.1f px wide, under 12ch (%.1f) and its one-line width (%.1f)" % (w, nm["w"], R["ch12"], R["line"]))
meets = lambda a, b: a["left"] < b["right"] - 0.5 and b["left"] < a["right"] - 0.5 and a["top"] < b["bottom"] - 0.5 and b["top"] < a["bottom"] - 0.5
if w != "wide":
    need(all(R[k] is not None for k in ("badge", "est", "from")), "%s: the row lacks its badge, line counts or from line: %r" % (w, {k: R[k] for k in ("badge", "est", "from")}))
others = [("name", nm)] + ([] if w == "wide" else [(k, R[k]) for k in ("badge", "est", "from")])
for t, c in R["chips"]:
    for k, b in others:
        need(not meets(c, b), "%s: chip %s %r overlaps the %s %r" % (w, t, c, k, b))
    need(c["left"] >= row["left"] - 0.5 and c["right"] <= row["right"] + 0.5 and c["top"] >= row["top"] - 0.5 and c["bottom"] <= row["bottom"] + 0.5,
         "%s: chip %s %r is not inside the row %r" % (w, t, c, row))
    if w == "wide":
        need(c["left"] >= nm["right"] - 0.5 or c["top"] >= nm["bottom"] - 0.5, "%s: chip %s %r is neither beside the name %r nor below it" % (w, t, c, nm))
    else:
        need(c["w"] >= 44 and c["h"] >= 44, "%s: chip %s is %.1f x %.1f, under 44 x 44" % (w, t, c["w"], c["h"]))
need(w == "wide" or R["page"] <= 0, "%s: the page scrolls sideways by %r" % (w, R["page"]))
print("ok")
PY

@test "a file six steps name keeps a readable name and wraps its step chips" {
  needs_chrome
  needs_node
  use_visuals
  local steps n
  steps="$(kind_step 1 'Add the route' '`app/report.py`' backend)"$'\n'
  for n in 2 3 4 5 6 7; do steps="$steps$(kind_step "$n" "Test part $n" '`tests/dashboard/dashboard.test.tsx`' tests)"$'\n'; done
  swap_steps "$steps"
  printf '# quorum-files 1 head=%s base=- since=- recorded=1764720000\nM\t4\t1\tapp/report.py\t-\t1\t-\nR\t12\t3\ttests/dashboard/dashboard.test.tsx\ttests/old/dashboard.test.tsx\t2,3,4,5,6,7\t-\n' \
    aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa > "$T/files.tsv"
  render
  [ "$status" -eq 0 ]
  probe "$CROWDED_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" wide <<<"$CROWDED_PY"
  for w in 320 390; do
    PHONE_SIZE=$w,844 phone_probe "$CROWDED_PHONE_JS" > "$BATS_TEST_TMPDIR/p.json"
    probe_py "$BATS_TEST_TMPDIR/p.json" "$w" <<<"$CROWDED_PY"
  done
}

# ---- Targets and type below 60rem (rd.md requirements 10 and 11)

# PAGES_JS: the start of a phone probe that visits each page: each(fn) follows each tab of the Plan pages nav in turn,
# opens every fold, and calls fn with the tab text; desc(e) names an element for a message.
heredoc PAGES_JS <<'JS'
const wait = ms => new Promise(r => setTimeout(r, ms))
const desc = e => `${e.localName}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : ""} "${(tx(e) || "").slice(0, 40)}" in ${e.parentElement.closest("[id]")?.id ?? "body"}`
const each = async fn => {
  for (const tab of document.querySelectorAll(`nav[aria-label="Plan pages"] a`)) {
    tab.click()
    await wait(100)
    document.querySelectorAll("details").forEach(d => { d.open = true })
    await wait(150)
    fn(tx(tab))
  }
}
JS
PAGES_JS="$PROBE_JS"$'\n'"$PAGES_JS"

# TARGETS_JS: each drawn a, button and summary under 44 px on each page or the tab bar, as [tab, element, width,
# height, why], where why is the exception rd.md requirement 10 gives it, or null: inline (an a in a p or li of a
# Markdown block whose line holds other text), header (a matrix header link) or skip (the skip link off-screen).
heredoc TARGETS_JS <<'JS'
const rows = []
await each(page => {
  for (const e of document.querySelectorAll("a, button, summary")) {
    if (e.getClientRects().length === 0) continue
    const r = e.getBoundingClientRect()
    if (r.width >= 44 && r.height >= 44) continue
    const line = e.localName === "a" ? e.closest("p, li") : null
    let why = null
    if (line !== null && line.closest(".md, [data-md]") !== null && tx(line) !== tx(e)) why = "inline"
    else if (e.localName === "a" && e.closest(".matrix thead") !== null) why = "header"
    else if (e.classList.contains("skip") && (r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight)) why = "skip"
    rows.push([page, desc(e), Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10, why])
  }
})
return rows
JS
TARGETS_JS="$PAGES_JS"$'\n'"$TARGETS_JS"

@test "at phone widths every control is at least 44 pixels" {
  needs_chrome
  needs_node
  use_showcase
  # A Docs bullet that is only a link: its line holds no other text, so it is no inline exception.
  python3 - "$T/plan.md" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
assert s.count("## Docs\n") == 1
open(p, "w", encoding="utf-8").write(s.replace("## Docs\n", "## Docs\n- [step 3](#step-3)\n"))
PY
  render
  [ "$status" -eq 0 ]
  for w in 320 390 430; do
    PHONE_SIZE=$w,844 phone_probe "$TARGETS_JS" > "$BATS_TEST_TMPDIR/p.json"
    probe_py "$BATS_TEST_TMPDIR/p.json" "$w" <<'PY'
w = sys.argv[2]
need({r[0] for r in R} <= {"Approve", "Plan", "Steps", "Review", "Files"}, "%s: rows from %r" % (w, {r[0] for r in R}))
small = [r[:4] for r in R if r[4] is None]
need(not small, "%s: %d controls under 44 px: %r" % (w, len(small), small[:25]))
print("ok")
PY
  done
  # The wide panel keeps its 24 px chips.
  chips="$PROBE_JS"$'\n'$(cat <<'JS'
return [...document.querySelectorAll("#file-panel .chips button, #file-panel a.schip")].map(e => [tx(e), getComputedStyle(e).minHeight, e.getBoundingClientRect().height])
JS
)
  probe "$chips" > "$BATS_TEST_TMPDIR/w.json"
  probe_py "$BATS_TEST_TMPDIR/w.json" <<'PY'
need(len(R) > 10, "only %d panel chips at 1440" % len(R))
grown = [r for r in R if r[1] != "24px" or not 24 <= r[2] < 44]
need(not grown, "panel chips at 1440 not kept at 24 px: %r" % grown)
print("ok")
PY
}

# TYPE_JS: the body font size and line height, and each drawn element on each page that holds text in a font under
# 12 px, as [tab, element, size].
heredoc TYPE_JS <<'JS'
const b = getComputedStyle(document.body)
const small = new Map()
await each(page => {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n !== null; n = walk.nextNode()) {
    const e = n.parentElement
    if (n.textContent.trim() === "" || e.getClientRects().length === 0) continue
    const fs = parseFloat(getComputedStyle(e).fontSize)
    if (fs < 12) small.set(`${page} ${desc(e)}`, fs)
  }
})
return { size: parseFloat(b.fontSize), lh: parseFloat(b.lineHeight), small: [...small] }
JS
TYPE_JS="$PAGES_JS"$'\n'"$TYPE_JS"

@test "below 60rem body text is 16 pixels and no text is under 12" {
  needs_chrome
  needs_node
  use_showcase
  render
  [ "$status" -eq 0 ]
  phone_probe "$TYPE_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["size"] >= 16 and R["lh"] >= 1.5 * R["size"], "the body is %r px with a %r px line height" % (R["size"], R["lh"]))
need(not R["small"], "%d texts under 12 px at 390: %r" % (len(R["small"]), R["small"][:25]))
print("ok")
PY
}

@test "a plan with no Flow Contract Kind or criteria draws one waves band and one matrix band" {
  needs_chrome
  use_visuals
  rm "$T/ticket.md" "$T/files.tsv"
  python3 - "$T" <<'PY'
import sys
d = sys.argv[1]
open(d + "/plan.md", "w", encoding="utf-8").write("""# Plan: One step

- **Slug:** `export-jobs`
- **Risk tier:** HIGH
- **Approach:** One step.

## Steps
1. **Add the page** — `web/a.tsx`, `notes/b.txt` · requirements: 1
   - Why: the page is the whole change.
   - Depends on: none
   - Commit: Add the page
""")
open(d + "/rd.md", "w", encoding="utf-8").write("""# One step

- **Slug:** `export-jobs`
- **Risk tier:** HIGH

## Requirements
1. **A page.** There is a page.
""")
PY
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
$MATRIX_PY
$PANEL_PY
ids = {e.attrs.get("id") for e in doc.all()}
need("flow-chart" not in ids, "a flow chart from a plan with no Flow")
need(not [e for e in doc.all() if "contract" in classes(e)], "a contract card from a plan with no Contract")
svg = byid("waves-chart")
bands = [g for g in svg.els("g") if "band" in classes(g)]
need([(norm(g.text()), "parallel" in classes(g)) for g in bands] == [("Wave 1", False)], "bands %r" % [(norm(g.text()), classes(g)) for g in bands])
import re
need(re.search(r"Wave 1\s+1\s+Add the page", svg.text()), "the waves chart reads %r" % svg.text())
need(norm(byid("waves-chart-desc").text()) == "every wave is listed below", "the waves description %r" % norm(byid("waves-chart-desc").text()))
lines = [norm(e.text()) for e in byid("waves").elkids()[0].elkids() if "count" in classes(e)]
need(lines == ["1 step in 1 wave · none can run in parallel"], "summary %r" % lines)
w = [norm(e.text()) for e in steps()[0].elkids()[0].els("span") if e.attrs.get("class") == "waits"]
need(w == ["wave 1 · starts first"], "the card's waits %r" % w)
t, cols, bands = matrix()
got = [(title, [r[:2] for r in rows]) for title, rows in bands]
need(got == [(None, [("R1", "A page")])], "matrix bands %r" % got)
p = panel()
got = {path: r["kinds"] for path, r in files_of(tree_rows(p)).items()}
need(got == {"web/a.tsx": ["frontend"], "notes/b.txt": ["other"]}, "file rows %r" % got)
need((count(p), stats(p)) == ("2 files", "no change record"), "counts %r" % [count(p), stats(p)])
PY
}

@test "a wave of four steps and a step on two steps are drawn and routed cleanly" {
  needs_chrome
  use_wave_of_four
  render
  [ "$status" -eq 0 ]
  dump_dom "$PAGE"
  dom_py "$DOM" <<PY
$CHART_PY
lanes, boxes, edges = chart("waves-chart")
svg = byid("waves-chart")
bands = [g for g in svg.els("g") if "band" in classes(g)]
need([(norm(g.text()), "parallel" in classes(g)) for g in bands] == [("Wave 1 · 4 in parallel", True), ("Wave 2", False)], "bands %r" % [(norm(g.text()), classes(g)) for g in bands])
need([b["texts"][0] for b in boxes] == ["1 Build part 1", "2 Build part 2", "3 Build part 3", "4 Build part 4", "5 Build part 5"], "boxes %r" % [b["texts"] for b in boxes])
lines = [norm(e.text()) for e in byid("waves").elkids()[0].elkids() if "count" in classes(e)]
need(lines == ["5 steps in 2 waves · 4 can run in parallel"], "summary %r" % lines)
waits = [[norm(e.text()) for e in c.elkids()[0].els("span") if e.attrs.get("class") == "waits"] for c in steps()]
need(waits[0] == ["wave 1 · starts first · parallel with steps 2, 3, 4"] and waits[4] == ["wave 2 · after steps 1, 2"], "waits %r" % waits)
need(len(edges) == 2, "%d arrows" % len(edges))
clean("waves", boxes, edges)
for e, (src, dst) in zip(edges, [(1, 5), (2, 5)]):
    need(starts_on(e, step_box(boxes, src)), "the step %d → %d arrow doesn't start on step %d's right border: %r" % (src, dst, src, e["points"][0]))
    need(ends_on(e, step_box(boxes, dst)), "the step %d → %d arrow doesn't end, with its tip, on step %d's left border: %r %r" % (src, dst, dst, e["points"][-1], e["tip"]))
PY
}

@test "the page stays under 600 KB and renders in under 2 seconds" {
  local limit=2
  # Git Bash starts each program far slower, and GitHub's Windows runners share the machine between four tests.
  case "$(uname -s)" in MINGW*|MSYS*) limit=3 ;; esac
  use_visuals
  t0=$(now)
  render
  [ "$status" -eq 0 ]
  took "$t0" "$limit" "the render"
  size=$(wc -c < "$PAGE" | tr -d " ")
  echo "the page is $size bytes"
  [ "$size" -lt 614400 ]
  # A plan.md of 600 lines, which the page holds twice (in its data and as its no-script text), stays under it too.
  python3 - "$T/plan.md" <<'PY'
import sys
path = sys.argv[1]
n = len(open(path, encoding="utf-8").read().splitlines())
pad = "".join("- note %d: a line of padding about as long as a line of a real plan\n" % k for k in range(1, 600 - n))
open(path, "a", encoding="utf-8").write("\n## Notes\n" + pad)
PY
  [ "$(wc -l < "$T/plan.md")" -ge 600 ]
  render
  [ "$status" -eq 0 ]
  size=$(wc -c < "$PAGE" | tr -d " ")
  echo "the page of a 600-line plan is $size bytes"
  [ "$size" -lt 614400 ]
}

@test "a plan.md of blank lines gives an empty noscript text" {
  printf '\n\n\n' > "$T/plan.md"
  render
  [ "$status" -eq 0 ]
  python3 - "$PAGE" <<'PY'
import re, sys
page = open(sys.argv[1], encoding="utf-8").read()
got = re.findall(r'<pre class="noscript-text">(.*?)</pre>', page, re.S)
assert got == [""], "the no-script text is %r" % [g[:80] for g in got]
PY
}

@test "a long plan.md renders in about the time of a short one" {
  use_visuals
  t0=$(now)
  render
  [ "$status" -eq 0 ]
  # The plain render's time plus 2 s, so a machine whose plain render is slow still passes.
  limit=$(python3 -c 'import sys, time; print(time.time() - float(sys.argv[1]) + 2)' "$t0")
  python3 - "$T/plan.md" <<'PY'
import sys
pad = "".join("- note %d: a line of padding that reads about as long as a line of a real plan does\n" % n for n in range(1, 1800))
open(sys.argv[1], "a", encoding="utf-8").write("\n## Notes\n" + pad)
PY
  [ "$(wc -c < "$T/plan.md")" -ge 150000 ]
  t0=$(now)
  render
  [ "$status" -eq 0 ]
  took "$t0" "$limit" "the long render"
}

# NOSCRIPT_JS: a probe body giving the body children in order, the no-script block, its lead line and text, the
# text box and its widths, the page widths, and the box of the Plan pages nav.
heredoc NOSCRIPT_JS <<'JS'
const kids = [...document.body.children]
const ns = kids.filter(e => e.tagName === `NOSCRIPT`)
const pre = document.querySelector(`noscript pre.noscript-text`)
const tabs = document.querySelector(`nav[aria-label="Plan pages"]`)
return {
  order: kids.map(e => e.tagName.toLowerCase()),
  noscripts: ns.length,
  blockRects: ns.length === 1 ? ns[0].getClientRects().length : null,
  lead: tx(document.querySelector(`noscript p.noscript-lead`)),
  text: pre === null ? null : pre.textContent,
  textRects: pre === null ? 0 : pre.getClientRects().length,
  textWidths: pre === null ? null : [pre.scrollWidth, pre.clientWidth],
  pageWidths: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
  tabRects: tabs === null ? 0 : tabs.getClientRects().length,
}
JS
NOSCRIPT_JS="$PROBE_JS"$'\n'"$NOSCRIPT_JS"

@test "with scripts off the page shows plan.md as wrapped text" {
  needs_chrome
  needs_node
  use_showcase
  python3 - "$T/plan.md" <<'PY'
import sys
path = sys.argv[1]
plan = open(path, encoding="utf-8").read()
assert max(len(l) for l in plan.splitlines()) >= 200, "no line of 200 characters, which only wrapping keeps in the window"
old = "2. **Stream rows out as CSV lines**"
assert plan.count(old) == 1
open(path, "w", encoding="utf-8").write(plan.replace(old, "2. **Stream rows out as CSV lines, café 報告**"))
PY
  render
  [ "$status" -eq 0 ]
  noscript_probe "$NOSCRIPT_JS" > "$BATS_TEST_TMPDIR/off.json"
  probe "$NOSCRIPT_JS" > "$BATS_TEST_TMPDIR/on.json"
  probe_py "$BATS_TEST_TMPDIR/off.json" "$BATS_TEST_TMPDIR/on.json" "$T/plan.md" <<'PY'
off = R
on = json.load(open(sys.argv[2], encoding="utf-8"))
plan = open(sys.argv[3], encoding="utf-8").read()
# Scripts off, at 390 px on a phone viewport: the lead line, then plan.md as text that wraps in the window.
need(off["noscripts"] == 1, "scripts off: %r noscript blocks in body" % off["noscripts"])
need(off["lead"] == "This page needs scripts to draw the plan. Here is plan.md as text.", "scripts off: the lead line reads %r" % off["lead"])
titles = re.findall(r"^\d+\. \*\*(.+?)\*\*", plan, re.M)
need(len(titles) == 6 and "Stream rows out as CSV lines, café 報告" in titles, "the copy's step titles %r" % titles)
for t in titles:
    need(t in (off["text"] or ""), "scripts off: the no-script text lacks the step title %r" % t)
need(off["textRects"] > 0, "scripts off: the no-script text has no box")
need(off["textWidths"][0] == off["textWidths"][1], "scripts off: the no-script text scrolls sideways (scrollWidth, clientWidth) %r" % off["textWidths"])
need(off["pageWidths"][0] <= off["pageWidths"][1], "scripts off: the page scrolls sideways (scrollWidth, clientWidth) %r" % off["pageWidths"])
need(off["tabRects"] == 0, "scripts off: the Plan pages nav has a box")
# Scripts on: the block draws nothing, and it comes after main, so a DOM dump reads the drawn page first.
need(on["noscripts"] == 1 and on["blockRects"] == 0, "scripts on: noscript blocks %r, with %r boxes" % (on["noscripts"], on["blockRects"]))
o = on["order"]
need("main" in o and "noscript" in o and o.index("noscript") > o.index("main"), "scripts on: the body children are %r" % o)
PY
}

@test "a 20-step 300-file plan renders and draws in time" {
  needs_chrome
  use_visuals
  python3 - "$T" <<'PY'
import re, sys
d = sys.argv[1]
kinds = ["frontend", "backend", "data", "docs"]
chain = "a/b/c/d/e/f/g/h/i/j/"
rows, steps = [], ""
for n in range(1, 21):
    files = ["%ss%02d/f%02d.ts" % (chain, n, k) for k in range(1, 16)]
    rows += ["A\t-\t-\t%s\t-\t%d\t-" % (f, n) for f in files]
    steps += "%d. **Build part %d** — %s · requirements: %d\n   - Why: part %d.\n   - Depends on: %s\n   - Commit: Build part %d\n   - Kind: %s\n" % (
        n, n, ", ".join("`%s`" % f for f in files), (n - 1) % 5 + 1, n, "step %d" % (n - 2) if n > 2 else "none", n, kinds[n % 4])
path = d + "/plan.md"
plan = open(path, encoding="utf-8").read()
plan, k = re.subn(r"## Steps\n.*?\n## Tests\n", lambda m: "## Steps\n" + steps + "\n## Tests\n", plan, flags=re.S)
assert k == 1
flow = "".join("- node %d%s -> node %d (%s, new, step %d): call %d\n" % (n, " (%s, new, step 1)" % kinds[1] if n == 1 else "", n + 1, kinds[(n + 1) % 4], n + 1, n)
               for n in range(1, 20))
plan, k = re.subn(r"## Flow\n.*?\n## Contract\n", lambda m: "## Flow\n" + flow + "\n## Contract\n", plan, flags=re.S)
assert k == 1
open(path, "w", encoding="utf-8").write(plan)
tsv = open(d + "/files.tsv", encoding="utf-8").read().splitlines()[0]
open(d + "/files.tsv", "w", encoding="utf-8").write("\n".join([tsv] + sorted(rows)) + "\n")
PY
  [ "$(grep -c '^   - Kind:' "$T/plan.md")" -eq 20 ]
  t0=$(now)
  render
  [ "$status" -eq 0 ]
  took "$t0" 5 "the render"
  t0=$(now)
  dump_dom "$PAGE"
  took "$t0" 5 "dump_dom"
  dom_py "$DOM" <<PY
$PANEL_PY
for i in ("flow-chart", "waves-chart", "file-panel"):
    byid(i)
need(byid("flow-chart").tag == "svg" and byid("waves-chart").tag == "svg", "a chart that isn't an svg")
p = panel()
need(len(files_of(tree_rows(p))) == 300, "%d file rows" % len(files_of(tree_rows(p))))
need((count(p), stats(p)) == ("300 files", "300 new 0 edited 0 deleted"), "counts %r" % [count(p), stats(p)])
need(len(steps()) == 20, "%d step cards" % len(steps()))
PY
}

# WIDE_JS: the span from main's left edge to the file panel's right edge, and the computed max-width of each prose
# block (a Markdown paragraph or list, a callout paragraph or list, a gloss, the ticket summary) beside 90ch measured
# in its own font.
heredoc WIDE_JS <<'JS'
const main = document.getElementById("main"), panel = document.getElementById("file-panel")
const prose = [...document.querySelectorAll(".md p, .md ul, .md ol, .callout p, .callout ul, .callout ol, .gloss, #ticket .summary")]
// Measured in body with the block's own font, since a block in a closed fold draws no box of its own.
const ch90 = e => {
  const s = document.createElement("span")
  s.style.cssText = "position: absolute; display: block; width: 90ch; visibility: hidden"
  s.style.font = getComputedStyle(e).font
  document.body.append(s)
  const w = s.getBoundingClientRect().width
  s.remove()
  return w
}
return { span: panel.getBoundingClientRect().right - main.getBoundingClientRect().left,
  prose: prose.map(e => ({ what: e.localName + "." + e.className + " in " + (e.closest("[id]") || document.body).id, max: getComputedStyle(e).maxWidth, ch90: ch90(e) })) }
JS

@test "the page uses the full window and keeps prose under 90ch" {
  needs_chrome
  needs_node
  # The template caps no body rule at 90rem.
  run python3 - "$TEMPLATES/plan.html" <<'PY'
import re, sys
css = open(sys.argv[1], encoding="utf-8").read()
capped = [m.group(0) for m in re.finditer(r"(?m)^\s*body\s*\{[^}]*\}", css) if re.search(r"max-width:\s*90rem", m.group(0))]
sys.exit("body capped: %r" % capped if capped else 0)
PY
  [ "$status" -eq 0 ]
  use_showcase
  render
  [ "$status" -eq 0 ]
  PROBE_SIZE=2560,1440 probe "$WIDE_JS" > "$BATS_TEST_TMPDIR/p.json"
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["span"] > 2000, "main to the file panel spans %r px at 2560, not over 2000" % R["span"])
need(len(R["prose"]) > 0, "no prose block")
over = [(p["what"], p["max"], round(p["ch90"], 1)) for p in R["prose"] if not (p["max"].endswith("px") and float(p["max"][:-2]) <= p["ch90"] + 0.5)]
need(over == [], "prose blocks wider than 90ch: %r" % over[:8])
print("ok")
PY
}

@test "the page reflows at 320 pixels with no page-wide horizontal scroll" {
  needs_chrome
  needs_node
  use_visuals
  python3 - "$T/plan.md" <<'PY'
import sys
path = sys.argv[1]
plan = open(path, encoding="utf-8").read()
long = "web/" + "é" * 192 + ".tsx"
assert len(long) == 200 and " " not in long
old = "4. **Document the export** — `docs/export.md`, `.github/workflows/ci.yml`"
assert plan.count(old) == 1
plan = plan.replace(old, old + ", `%s`" % long)
old = '     DISPLAY "EXPORT DONE".\n'
assert plan.count(old) == 1
line = ('DISPLAY "EXPORT DONE". ' * 100)[:2000]
assert len(line) == 2000
plan = plan.replace(old, "     " + line + "\n")
open(path, "w", encoding="utf-8").write(plan)
PY
  render
  [ "$status" -eq 0 ]
  run live reflow "Sketch, step 3"
  echo "$output"
  [ "$status" -eq 0 ]
  grep -q "prefers-reduced-motion" "$TEMPLATES/plan.html"
}

@test "code blocks draw the mockup token colours and diff bands" {
  needs_chrome
  needs_node
  use_showcase
  # The showcase's Diffs hold no @@ line: the routes Diff gains one, so a hunk line is drawn and measured.
  python3 - "$T/plan.md" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
old = "     ```diff\n      router.get("
assert s.count(old) == 1, "no routes Diff to give a hunk line"
open(p, "w", encoding="utf-8").write(s.replace(old, "     ```diff\n     @@ -1,2 +1,3 @@\n      router.get("))
PY
  render
  [ "$status" -eq 0 ]
  probe "$TOKENS_JS" > "$BATS_TEST_TMPDIR/p.json"
  # mockup.html:60-63, :155, :580-583: base #e6edf3 on #0b0d10; keyword #ff7b72, type #ffa657, function #d2a8ff; an
  # added line #aff5b4 and a removed one #ffd8d3 on their flattened 18% tints, a hunk #79c0ff and context #c9d1d9,
  # each a band across its box from edge to edge, drawn inside its pre's clip box, which never scrolls sideways.
  probe_py "$BATS_TEST_TMPDIR/p.json" <<'PY'
need(R["box"] is not None and (hexof(R["box"]["color"]), hexof(R["box"]["backgroundColor"])) == ("#e6edf3", "#0b0d10"), "code box %r" % R["box"])
for k, want in (("keyword", "#ff7b72"), ("type", "#ffa657"), ("function", "#d2a8ff")):
    need(R[k] is not None and hexof(R[k]["color"]) == want, "%s %r, want %s" % (k, R[k], want))
for k, fg, bg in (("add", "#aff5b4", "#112719"), ("del", "#ffd8d3", "#36191a"), ("hunk", "#79c0ff", None), ("ctx", "#c9d1d9", None)):
    d = R[k]
    need(d is not None and hexof(d["color"]) == fg and (bg is None or hexof(d["backgroundColor"]) == bg), "%s line %r" % (k, d))
    need(d["display"] == "inline-block" and abs(d["left"] - d["boxLeft"]) <= 1 and abs(d["right"] - d["boxRight"]) <= 1, "%s line is no band across its box %r" % (k, d))
    need(d["clipLeft"] - 1 <= d["left"] and d["right"] <= d["clipRight"] + 1, "%s line's band is clipped by its pre %r" % (k, d))
    need(d["preScroll"] <= d["preClient"], "%s line's pre scrolls sideways: %r" % (k, d))
need(R["hunk"]["text"] == "@@ -1,2 +1,3 @@", "the hunk line %r" % R["hunk"])
need(R["params"] == [] or all(hexof(c) == "#e6edf3" for c in R["params"]), "params, variables or properties coloured %r" % R["params"])
print("ok")
PY
}

# TOKENS_JS: with every step card open, the computed colours of the first code box, a keyword, a type or built-in, a
# function name, the first diff line of each kind (with its box's inner edges and its pre's clip box), and any params,
# variables and properties.
heredoc TOKENS_JS <<'JS'
document.querySelectorAll('details.step').forEach(d => { d.open = true })
const st = (e, ...p) => (e === null ? null : Object.fromEntries(p.map(k => [k, getComputedStyle(e)[k]])))
const q = sel => document.querySelector(sel)
// A diff line: its colours and edges, the inner edges of its code box, the clip box of its pre, and whether that pre scrolls.
const line = sel => {
  const e = q('.codebox pre ' + sel)
  if (e === null) return null
  const r = e.getBoundingClientRect(), pre = e.closest('pre'), p = pre.getBoundingClientRect(), box = e.closest('.codebox'), b = box.getBoundingClientRect()
  return { ...st(e, 'color', 'backgroundColor', 'display'), text: e.textContent, left: r.left, right: r.right,
    boxLeft: b.left + box.clientLeft, boxRight: b.left + box.clientLeft + box.clientWidth,
    clipLeft: p.left + pre.clientLeft, clipRight: p.left + pre.clientLeft + pre.clientWidth, preScroll: pre.scrollWidth, preClient: pre.clientWidth }
}
return { box: st(q('.codebox'), 'color', 'backgroundColor'), keyword: st(q('.codebox .hljs-keyword'), 'color'),
  type: st(q('.codebox .hljs-built_in, .codebox .hljs-type, .codebox .hljs-title.class_'), 'color'),
  function: st(q('.codebox .hljs-title.function_'), 'color'),
  add: line('.add'), del: line('.del'), hunk: line('.hunk'), ctx: line('.ctx'),
  params: [...document.querySelectorAll('.codebox .hljs-params, .codebox .hljs-variable, .codebox .hljs-property')].map(e => getComputedStyle(e).color) }
JS

@test "the showcase fixture is a valid plan the page draws in full" {
  use_showcase
  run "$BIN/quorum-validate" --task "$SLUG" plan
  [ "$status" -eq 0 ]
  render
  [ "$status" -eq 0 ]
  [ -s "$PAGE" ]
  # Every part the mockup shows has its data: six steps, a ticket with a left-out criterion, a contract, a checks
  # change, two reviewed rounds and a files.tsv with line counts.
  [ "$(grep -c '^[0-9]\. \*\*' "$T/plan.md")" -eq 6 ]
  [ "$(data_json "$PAGE" | jq -c '[.current, (.survivors | length)]')" = '[2,2]' ]
  grep -q 'AC7 → left out' "$T/rd.md"
  grep -q '^## Contract' "$T/plan.md"
  grep -q '^## Checks changes' "$T/plan.md"
  [ -s "$T/plan-review/round-1/survivors.md" ] && [ -s "$T/plan-review/round-2/survivors.md" ]
  grep -q $'^D\t0\t64\t' "$T/files.tsv"
}
