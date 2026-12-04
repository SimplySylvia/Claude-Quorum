#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

VENDOR="$REPO_ROOT/skills/plan/templates/vendor"
TEMPLATES="$REPO_ROOT/skills/plan/templates"
FIX="$REPO_ROOT/tests/fixtures/render-plan"
SLUG=report-csv

setup() {
  make_repo
  T="$WORK/.tasks/$SLUG"
  mkdir -p "$WORK/.tasks"
  cp -R "$FIX" "$T"
  RP="$BIN/quorum-render-plan"
  PAGE="$T/plan.html"
}

teardown() {
  chmod -R u+w "$WORK" 2>/dev/null || true
  cleanup_repo
}

# plugin_copy: a temporary plugin tree holding what the script reads (bin/, libexec/, the templates and plan-md.js),
# for cases that change one of them. Points RP at its script and sets P to its root.
plugin_copy() {
  P="$BATS_TEST_TMPDIR/plugin"
  mkdir -p "$P/skills/plan" "$P/hooks/dashboard"
  cp -R "$REPO_ROOT/bin" "$REPO_ROOT/libexec" "$P/"
  cp -R "$TEMPLATES" "$P/skills/plan/"
  cp "$REPO_ROOT/hooks/dashboard/plan-md.js" "$P/hooks/dashboard/"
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

# tools_path DIR [NAME...]: DIR holding a link to every command on PATH but the NAMEs, the first of each name
# winning as on PATH.
tools_path() {
  local dir=$1 d n; shift
  mkdir -p "$dir"
  local IFS=:
  for d in $PATH; do
    [ -d "$d" ] || continue
    ln -s "$d"/* "$dir"/ 2>/dev/null || true
  done
  for n in "$@"; do rm -f "$dir/$n"; done
}

FIXTURE_FILES="plan.md rd.md ticket.md files.tsv state.md plan-review"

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
  [ "$stderr" = "quorum-render-plan: no plan.md for $SLUG" ]
  [ -z "$output" ]
  [ ! -e "$PAGE" ]
  : > "$T/plan.md"
  render
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no plan.md for $SLUG" ]
  only_files "$T" $FIXTURE_FILES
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
  [ "$(data_json "$PAGE" | jq -c .roots)" = "$(jq -nc --arg r "$(root)" --arg c "$("$BIN/quorum-active-task" --code)" '[$r, $c, "/tmp/wt-x"]')" ]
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
  [ -s "$PAGE" ]
  : > "$T/plan.md"
  render --out out/page.html
  [ "$status" -eq 1 ]
  [ -s "$PAGE" ]
}

@test "--help prints the usage and an unknown argument exits 2" {
  run --separate-stderr "$RP" --help
  [ "$status" -eq 0 ]
  [[ $output == *"quorum-render-plan [--task SLUG] [--out FILE]"* ]]
  [ -z "$stderr" ]
  run --separate-stderr "$RP" -h
  [ "$status" -eq 0 ]
  [[ $output == *"quorum-render-plan [--task SLUG] [--out FILE]"* ]]
  run --separate-stderr "$RP" --bogus
  [ "$status" -eq 2 ]
  [ -z "$output" ]
  [[ $stderr == *"quorum-render-plan [--task SLUG] [--out FILE]"* ]]
  run --separate-stderr "$RP" --task
  [ "$status" -eq 2 ]
  run --separate-stderr "$RP" --task "$SLUG" --out
  [ "$status" -eq 2 ]
  [ ! -e "$PAGE" ]
}

@test "an invalid slug exits 2" {
  for bad in ../x .hidden 'a b' "$(printf 'ok\nbad')" ''; do
    run --separate-stderr "$RP" --task "$bad"
    [ "$status" -eq 2 ]
    [[ $stderr == "quorum-render-plan: "* ]]
  done
  run --separate-stderr "$RP" --task ../x
  [ "$stderr" = "quorum-render-plan: invalid slug: ../x" ]
  # No --task and no active task (the main branch, no .tasks/.active).
  run --separate-stderr "$RP"
  [ "$status" -eq 2 ]
  [ "$stderr" = "quorum-render-plan: no active task" ]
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
  [ "$(id -u)" -ne 0 ] || skip "root writes through any mode"
  render
  [ "$status" -eq 0 ]
  : > "$T/plan.md"
  chmod a-w "$T"
  render
  chmod u+w "$T"
  [ "$status" -eq 1 ]
  [[ $stderr == *"quorum-render-plan: no plan.md for $SLUG"* ]]
  [[ $stderr == *"quorum-render-plan: could not remove $(root)/.tasks/$SLUG/plan.html"* ]]
  [ -e "$PAGE" ]
}

@test "an unwritable task folder exits 1 and leaves no file" {
  [ "$(id -u)" -ne 0 ] || skip "root writes through any mode"
  chmod a-w "$T"
  render
  chmod u+w "$T"
  [ "$status" -eq 1 ]
  [[ $stderr == "quorum-render-plan: "* ]]
  [ -z "$output" ]
  only_files "$T" $FIXTURE_FILES
}

@test "a missing template or vendored file exits 1 and writes nothing" {
  plugin_copy
  for f in skills/plan/templates/plan.html skills/plan/templates/vendor/purify.min.js \
    skills/plan/templates/vendor/marked.umd.js hooks/dashboard/plan-md.js skills/plan/templates/plan-page.js; do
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
  [[ $stderr == "quorum-render-plan: "*"plan.html"* ]]
  [ ! -e "$PAGE" ]
  only_files "$T" $FIXTURE_FILES
}

@test "an inlined file holding a script tag is refused" {
  plugin_copy
  for f in hooks/dashboard/plan-md.js skills/plan/templates/plan-page.js skills/plan/templates/vendor/purify.min.js \
    skills/plan/templates/vendor/marked.umd.js; do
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
  [ "$(jq -c 'keys' "$BATS_TEST_TMPDIR/d.json")" = '["current","files","plan","rd","roots","slug","survivors","ticket","ticketUrl"]' ]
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
}

@test "hostile text in each input stays inert" {
  for f in plan.md rd.md ticket.md files.tsv plan-review/round-1/survivors.md; do
    for s in '</script>' '</SCRIPT >' '<!--<script>' '<img src=x onerror=alert(1)>' '[x](javascript:alert(1))'; do
      cp "$FIX/$f" "$T/$f"
      printf '%s\n' "$s" >> "$T/$f"
      render
      echo "$f with $s: $status $stderr"
      [ "$status" -eq 0 ]
      [ "$(script_closers "$PAGE")" -eq 4 ]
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
  python3 - "$PAGE" "$VENDOR" "$REPO_ROOT/hooks/dashboard/plan-md.js" "$TEMPLATES/plan-page.js" <<'PY'
import os, re, sys
page = open(sys.argv[1], "rb").read()
vendor = sys.argv[2]
purify = open(os.path.join(vendor, "purify.min.js"), "rb").read()
marked = open(os.path.join(vendor, "marked.umd.js"), "rb").read()
module = open(sys.argv[3], "rb").read() + open(sys.argv[4], "rb").read()
assert b'<meta charset="utf-8">' in page[:1024], "no charset meta in the first 1024 bytes"
scripts = re.findall(rb"<script([^>]*)>(.*?)</script>", page, re.S)
assert [a for a, _ in scripts] == [b"", b"", b' type="application/json" id="plan-data"', b' type="module"'], [a for a, _ in scripts]
assert scripts[0][1] == purify, "the first script is not purify.min.js as is"
assert scripts[1][1] == marked, "the second script is not marked.umd.js as is"
assert scripts[3][1] == module, "the module is not plan-md.js then plan-page.js as is"
order = [page.find(b'<meta http-equiv="Content-Security-Policy"'), page.find(b"<style>"), page.find(b"<script>" + purify),
         page.find(b"<script>" + marked), page.find(b'<script type="application/json" id="plan-data">'),
         page.find(b'<script type="module">' + module)]
assert -1 not in order and order == sorted(order), order
assert page.count(b"<style>") == 1 and page.count(b"<style") == 1
PY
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
assert len(scripts) == 3 and len(styles) == 1, (len(scripts), len(styles))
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
    if [ "$gone" = 'openssl shasum' ] && [ ! -e "$BATS_TEST_TMPDIR/path/sha256sum" ]; then continue; fi
    rm "$PAGE"
    PATH="$BATS_TEST_TMPDIR/path" render
    echo "without $gone: $stderr"
    [ "$status" -eq 0 ]
    [ "$(csp_of "$PAGE")" = "$(cat "$BATS_TEST_TMPDIR/openssl.csp")" ]
  done
}

@test "no sha256 tool exits 1 and writes nothing" {
  tools_path "$BATS_TEST_TMPDIR/path" openssl shasum sha256sum
  PATH="$BATS_TEST_TMPDIR/path" render
  [ "$status" -eq 1 ]
  [ "$stderr" = "quorum-render-plan: no sha256 tool (openssl, shasum or sha256sum)" ]
  [ ! -e "$PAGE" ]
  only_files "$T" $FIXTURE_FILES
}

@test "the template colour pairs meet WCAG AA contrast" {
  run python3 - "$TEMPLATES/plan.html" <<'PY'
import re, sys
html = open(sys.argv[1], encoding="utf-8").read()
css = re.search(r"<style>\n(.*?)</style>", html, re.S).group(1)
root = re.search(r":root\s*\{(.*?)\}", css, re.S)
assert root, "no :root rule"
assert re.search(r"color-scheme:\s*dark", root.group(1)), "the :root rule doesn't declare a dark color-scheme"
props = dict(re.findall(r"--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;", root.group(1)))
named = re.findall(r"--([a-z0-9-]+):", root.group(1))
untyped = [n for n in named if n not in props or not re.match(r"(fg|bg|border)-", n)]
assert not untyped, "colour properties must be --fg-*, --bg-* or --border-* with a #rrggbb value: %r" % untyped
outside = css[:root.start()] + css[root.end():]
literal = re.findall(r"#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(", outside)
assert not literal, "colour literals outside :root: %r" % literal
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
print("%d text and %d border colours on %d backgrounds" % (len(fgs), len(borders), len(bgs)))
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
    if not url.startswith("https://registry.npmjs.org/%s/-/%s-%s.tgz" % (pkg, pkg, version)):
        sys.exit("%s: tarball URL %s is not %s %s's" % (name, url, pkg, version))
    got = hashlib.sha256(open(os.path.join(vendor, name), "rb").read()).hexdigest()
    if got != sha:
        sys.exit("%s: sha256 %s, VERSIONS pins %s" % (name, got, sha))
names = [r[0] for r in rows]
for want in ("marked.umd.js", "purify.min.js"):
    if want not in names:
        sys.exit("VERSIONS has no row for " + want)
PY
  echo "$output"
  [ "$status" -eq 0 ]
}
