#!/usr/bin/env bats
load ../helpers

VENDOR="$REPO_ROOT/skills/plan/templates/vendor"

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
