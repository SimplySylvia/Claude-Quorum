#!/usr/bin/env bats
load ../helpers
bats_require_minimum_version 1.5.0

setup() { make_repo; "$BIN/quorum-render-review" --profile generic > REVIEW.md; cp REVIEW.md before.md; }
teardown() { cleanup_repo; }

@test "a new REVIEW.md has no rules" {
  run "$BIN/quorum-learned-rule" list
  [ "$status" -eq 0 ]
  [ -z "$output" ]
}

@test "add appends to section 6 only, with its source" {
  run "$BIN/quorum-learned-rule" add "All CSV output goes through write_csv()." "csv-export, 2026-10-30"
  [ "$status" -eq 0 ]
  [ "$output" = "- All CSV output goes through write_csv(). (csv-export, 2026-10-30)" ]
  [ "$(tail -n 1 REVIEW.md)" = "- All CSV output goes through write_csv(). (csv-export, 2026-10-30)" ]
  # everything before section 6's last line is unchanged
  n=$(wc -l < before.md)
  [ "$(head -n "$n" REVIEW.md)" = "$(cat before.md)" ]
}

@test "rules keep their order, and a duplicate is refused with exit 3" {
  "$BIN/quorum-learned-rule" add "Rule one."
  "$BIN/quorum-learned-rule" add "Rule two." "t, 2026-10-30"
  run "$BIN/quorum-learned-rule" add "rule ONE."
  [ "$status" -eq 3 ]
  run "$BIN/quorum-learned-rule" list
  [ "${lines[0]}" = "Rule one." ]
  [ "${lines[1]}" = "Rule two. (t, 2026-10-30)" ]
  [ "${#lines[@]}" -eq 2 ]
}

@test "a section after section 6 stays after the rules" {
  printf '\n## 7. Notes\nkeep me\n' >> REVIEW.md
  "$BIN/quorum-learned-rule" add "New rule."
  run awk '/^- New rule\.$/ { r = NR } /^## 7\. Notes/ { n = NR } END { print (r < n) }' REVIEW.md
  [ "$output" = "1" ]
  grep -q '^keep me$' REVIEW.md
}

@test "refuses multi-line rules and a REVIEW.md without section 6" {
  run "$BIN/quorum-learned-rule" add "$(printf 'a\nb')"
  [ "$status" -eq 1 ]
  echo "# empty" > REVIEW.md
  run "$BIN/quorum-learned-rule" add "x"
  [ "$status" -eq 1 ]
}

@test "remove takes a rule out of section 6, with or without its source" {
  "$BIN/quorum-learned-rule" add "Rule one." "t, 2026-01-01"
  "$BIN/quorum-learned-rule" add "Rule two."
  run "$BIN/quorum-learned-rule" remove "rule one."
  [ "$status" -eq 0 ]; [ "$output" = "removed: Rule one. (t, 2026-01-01)" ]
  [ "$("$BIN/quorum-learned-rule" list)" = "Rule two." ]
  run "$BIN/quorum-learned-rule" remove "Rule three."; [ "$status" -eq 1 ]
}

@test "audit dates each rule's last citation, and calls an old uncited rule stale" {
  old=$(date -v-200d +%Y-%m-%d 2>/dev/null || date -d '200 days ago' +%Y-%m-%d)
  recent=$(date -v-10d +%Y-%m-%d 2>/dev/null || date -d '10 days ago' +%Y-%m-%d)
  "$BIN/quorum-learned-rule" add "All CSV output goes through write_csv() in app/report.py." "a, $old"
  "$BIN/quorum-learned-rule" add "Missing-file errors print one line on stderr and exit 1." "b, $old"
  "$BIN/quorum-learned-rule" add "Dates are ISO 8601 in every output." "c, $recent"
  mkdir -p .tasks/t/review/round-1
  echo 'DROP [IMPORTANT] app/report.py:9 — (d) learned rule: "All CSV output goes through write_csv()"' > .tasks/t/review/round-1/votes.md
  touch -t "$(date -v-20d +%Y%m%d0000 2>/dev/null || date -d '20 days ago' +%Y%m%d0000)" .tasks/t/review/round-1/votes.md
  run "$BIN/quorum-learned-rule" audit
  [ "$status" -eq 0 ]
  [ "${#lines[@]}" -eq 3 ]
  [[ "${lines[0]}" == "All CSV output goes through write_csv() in app/report.py. (a, $old)	$old	"*"	kept" ]]
  [[ "${lines[0]}" != *"	never	"* ]]
  [ "${lines[1]}" = "Missing-file errors print one line on stderr and exit 1. (b, $old)	$old	never	stale" ]
  [ "${lines[2]}" = "Dates are ISO 8601 in every output. (c, $recent)	$recent	never	kept" ]
  run "$BIN/quorum-learned-rule" audit --days 300
  [[ "${lines[1]}" == *"	kept" ]]
}

@test "audit dates a rule by its newest citation, whatever order the files are read in" {
  "$BIN/quorum-learned-rule" add "All CSV output goes through write_csv() in app/report.py." "a, 2026-01-01"
  for t in a b c; do
    mkdir -p ".tasks/$t/review/round-1"
    echo 'DROP [IMPORTANT] app/report.py:9 — (d) learned rule: "All CSV output goes through write_csv()"' > ".tasks/$t/review/round-1/votes.md"
  done
  touch -t "$(date -v-50d +%Y%m%d0000 2>/dev/null || date -d '50 days ago' +%Y%m%d0000)" .tasks/a/review/round-1/votes.md
  touch -t "$(date -v-10d +%Y%m%d0000 2>/dev/null || date -d '10 days ago' +%Y%m%d0000)" .tasks/b/review/round-1/votes.md
  touch -t "$(date -v-30d +%Y%m%d0000 2>/dev/null || date -d '30 days ago' +%Y%m%d0000)" .tasks/c/review/round-1/votes.md
  newest=$(date -v-10d +%Y-%m-%d 2>/dev/null || date -d '10 days ago' +%Y-%m-%d)
  run "$BIN/quorum-learned-rule" audit
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == *"	$newest	"* ]]
}

@test "pattern rules go in .claude/quorum.json, once each" {
  run "$BIN/quorum-learned-rule" pattern add "app/*.py" "','\.join\(" "Use write_csv(); never join fields by hand." "csv, 2026-11-11"
  [ "$status" -eq 0 ]
  jq -e '.pattern_rules[0].glob == "app/*.py" and .pattern_rules[0].source == "csv, 2026-11-11"' .claude/quorum.json
  [ "$("$BIN/quorum-learned-rule" pattern list)" = "$(printf 'app/*.py\t%s\t%s' "','\.join\(" "Use write_csv(); never join fields by hand.")" ]
  run "$BIN/quorum-learned-rule" pattern add "app/*.py" "','\.join\(" "again"; [ "$status" -eq 3 ]
  run "$BIN/quorum-learned-rule" pattern add "*.py" "(" "bad regex"; [ "$status" -eq 1 ]
}

# cited: two rules as `list` prints them (L1, L2) and the words a vote file quotes from each (Q1, Q2).
add_two_rules() {
  R1="All CSV output goes through write_csv()."; R2="Missing-file errors print one line on stderr."
  "$BIN/quorum-learned-rule" add "$R1" "a, 2026-10-01"; "$BIN/quorum-learned-rule" add "$R2" "b, 2026-10-02"
  L1="$R1 (a, 2026-10-01)"; L2="$R2 (b, 2026-10-02)"
  Q1="All CSV output goes through write_csv()"; Q2="Missing-file errors print one line"
  T=$'\t'
}
# put FILE of ROUND under .tasks/t/review/round-ROUND/ from stdin
vote_file() { mkdir -p ".tasks/t/review/round-$1"; cat > ".tasks/t/review/round-$1/$2"; }
want() { local o=""; while [ $# -gt 0 ]; do o="$o$1"$'\t'"$2"$'\t'"$3"$'\t'"$4"$'\n'; shift 4; done; printf '%s' "${o%$'\n'}"; }

@test "cited prints a KEEP for a kept finding and a DROP for a dropped line" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — bad thing
  (a) learned rule: "$Q1"

## Dropped
DROP [IMPORTANT] b.py:9 — (d) learned rule: "$Q2"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:3" 1 DROP "$L2" "[IMPORTANT] b.py:9")" ]
}

@test "cited reads a quote on a line continuing a DROP line as that DROP" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — bad thing
## Dropped
DROP [IMPORTANT] b.py:9 — (d) the reason, with:
- learned rule: "$Q2"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 DROP "$L2" "[IMPORTANT] b.py:9")" ]
}

@test "cited names a finding located by a label" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] blind test: the export hangs — (a) learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] blind test: the export hangs")" ]
}

@test "cited takes the rest of a DROP line with no dash as its finding" {
  add_two_rules
  vote_file 1 votes.md <<EOT
## Dropped
DROP [NIT] c.py:4 learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 DROP "$L1" "[NIT] c.py:4 learned rule: \"$Q1\"")" ]
}

@test "cited skips a quote with no finding header above it" {
  add_two_rules
  vote_file 1 votes.md <<EOT
learned rule: "$Q2"
[IMPORTANT] a.py:3 — bad thing
  learned rule: "$Q1"
## Dropped
learned rule: "$Q2"
DROP [NIT] c.py:4 — (d) learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:3" 1 DROP "$L1" "[NIT] c.py:4")" ]
}

@test "cited reads disputes.md after the round's votes.md" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
EOT
  vote_file 1 disputes.md <<EOT
[IMPORTANT] b.py:9 — y
  learned rule: "$Q2"
EOT
  vote_file 2 votes.md <<EOT
[IMPORTANT] c.py:1 — z
  learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:3" 1 KEEP "$L2" "[IMPORTANT] b.py:9" 2 KEEP "$L1" "[IMPORTANT] c.py:1")" ]
}

@test "cited --disputes leaves out a line the round's votes.md gives" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
EOT
  vote_file 1 disputes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
## Dropped
DROP [IMPORTANT] b.py:9 — (d) learned rule: "$Q2"
EOT
  run "$BIN/quorum-learned-rule" cited t --round 1
  [ "${#lines[@]}" -eq 2 ]
  run "$BIN/quorum-learned-rule" cited t --round 1 --disputes
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 DROP "$L2" "[IMPORTANT] b.py:9")" ]
}

@test "cited --disputes compares each round only with its own votes.md" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
EOT
  vote_file 2 disputes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t --disputes
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 2 KEEP "$L1" "[IMPORTANT] a.py:3")" ]
}

@test "cited --round prints only that round" {
  add_two_rules
  for n in 1 2; do vote_file $n votes.md <<EOT
[IMPORTANT] a.py:$n — x
  learned rule: "$Q1"
EOT
  done
  run "$BIN/quorum-learned-rule" cited t --round 2
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 2 KEEP "$L1" "[IMPORTANT] a.py:2")" ]
}

@test "cited puts round 2 before round 10" {
  add_two_rules
  for n in 10 2; do vote_file $n votes.md <<EOT
[IMPORTANT] a.py:$n — x
  learned rule: "$Q1"
EOT
  done
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 2 KEEP "$L1" "[IMPORTANT] a.py:2" 10 KEEP "$L1" "[IMPORTANT] a.py:10")" ]
}

@test "cited skips a round folder whose suffix is not a number" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:1 — x
  learned rule: "$Q1"
EOT
  vote_file x votes.md <<EOT
[IMPORTANT] a.py:9 — x
  learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:1")" ]
}

@test "cited reads the other rounds when one round has no votes.md" {
  add_two_rules
  for n in 1 3; do vote_file $n votes.md <<EOT
[IMPORTANT] a.py:$n — x
  learned rule: "$Q1"
EOT
  done
  mkdir -p .tasks/t/review/round-2
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:1" 3 KEEP "$L1" "[IMPORTANT] a.py:3")" ]
}

@test "cited reads a votes.md with CRLF line ends" {
  add_two_rules
  printf '[IMPORTANT] a.py:3 — x\r\n  learned rule: "%s"\r\n## Dropped\r\nDROP [NIT] b.py:9 — (d) learned rule: "%s"\r\n' "$Q1" "$Q2" | vote_file 1 votes.md
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:3" 1 DROP "$L2" "[NIT] b.py:9")" ]
  [[ "$output" != *$'\r'* ]]
}

@test "cited prints one line for a rule quoted twice on one finding" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
  again, learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:3")" ]
}

@test "cited prints a line per finding for one rule on two findings" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
[NIT] b.py:4 — y
  learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:3" 1 KEEP "$L1" "[NIT] b.py:4")" ]
}

@test "cited prints a line per round for one rule on one finding in two rounds" {
  add_two_rules
  for n in 1 2; do vote_file $n votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
EOT
  done
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:3" 2 KEEP "$L1" "[IMPORTANT] a.py:3")" ]
}

@test "cited keys a rule holding a tab on its whole text" {
  T=$'\t'
  "$BIN/quorum-learned-rule" add $'Tabs\tsplit this learned rule.' "a, 2026-10-01"
  L="Tabs${T}split this learned rule. (a, 2026-10-01)"
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "Tabs${T}split this learned rule."
[IMPORTANT] b.py:4 — y
  learned rule: "Tabs${T}split this learned rule."
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L" "[IMPORTANT] a.py:3" 1 KEEP "$L" "[IMPORTANT] b.py:4")" ]
}

# a task folder with one quoting votes.md, and a control that a working call exits 0
cited_fixture() {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
}

@test "cited exits 1 without a slug" {
  cited_fixture
  run --separate-stderr "$BIN/quorum-learned-rule" cited
  [ "$status" -eq 1 ]; [ -n "$stderr" ]; [ -z "$output" ]
}

@test "cited exits 1 for a missing task folder" {
  cited_fixture
  run --separate-stderr "$BIN/quorum-learned-rule" cited nope
  [ "$status" -eq 1 ]; [ -n "$stderr" ]; [ -z "$output" ]
}

@test "cited exits 1 for a slug outside .tasks" {
  cited_fixture
  run --separate-stderr "$BIN/quorum-learned-rule" cited ../.tasks/t
  [ "$status" -eq 1 ]; [ -n "$stderr" ]; [ -z "$output" ]
}

@test "cited exits 1 when --round has no whole number" {
  cited_fixture
  run "$BIN/quorum-learned-rule" cited t --round 1
  [ "$status" -eq 0 ]
  run --separate-stderr "$BIN/quorum-learned-rule" cited t --round x
  [ "$status" -eq 1 ]; [ -n "$stderr" ]; [ -z "$output" ]
  run --separate-stderr "$BIN/quorum-learned-rule" cited t --round
  [ "$status" -eq 1 ]; [ -n "$stderr" ]; [ -z "$output" ]
}

@test "cited exits 1 for an unknown option or a second slug" {
  cited_fixture
  run "$BIN/quorum-learned-rule" cited t --round 1
  [ "$status" -eq 0 ]
  run --separate-stderr "$BIN/quorum-learned-rule" cited t --round 1 --dispute
  [ "$status" -eq 1 ]; [ -n "$stderr" ]; [ -z "$output" ]
  run --separate-stderr "$BIN/quorum-learned-rule" cited t u
  [ "$status" -eq 1 ]; [ -n "$stderr" ]; [ -z "$output" ]
}

@test "cited exits 1 when REVIEW.md or its section 6 is missing" {
  cited_fixture
  echo "# empty" > REVIEW.md
  run --separate-stderr "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 1 ]; [ -n "$stderr" ]
  rm REVIEW.md
  run --separate-stderr "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 1 ]; [ -n "$stderr" ]
}

@test "cited prints nothing for a task with no review rounds" {
  "$BIN/quorum-learned-rule" add "Rule one is here." "a, 2026-10-01"
  mkdir -p .tasks/t
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "cited prints nothing when no vote file quotes a rule" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  no quote here
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "cited prints nothing when section 6 has no rules" {
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "All CSV output goes through write_csv()"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]; [ -z "$output" ]
}

@test "cited match needs a quote of at least 10 characters" {
  "$BIN/quorum-learned-rule" add "Missing-file errors print one line on stderr." "b, 2026-10-02"
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "Missing-f"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]; [ -z "$output" ]
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "Missing-fi"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "Missing-file errors print one line on stderr. (b, 2026-10-02)" "[IMPORTANT] a.py:3")" ]
}

@test "cited match skips a quote no rule starts with" {
  add_two_rules
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "errors print one line on"
  learned rule: "$Q1"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "$L1" "[IMPORTANT] a.py:3")" ]
}

@test "cited match prints a line for each rule a quote starts" {
  "$BIN/quorum-learned-rule" add "Dates are ISO 8601 in every output." "a, 2026-10-01"
  "$BIN/quorum-learned-rule" add "Dates are ISO 8601 in every log line." "b, 2026-10-02"
  vote_file 1 votes.md <<EOT
[IMPORTANT] a.py:3 — x
  learned rule: "Dates are ISO 8601 in every"
EOT
  run "$BIN/quorum-learned-rule" cited t
  [ "$status" -eq 0 ]
  [ "$output" = "$(want 1 KEEP "Dates are ISO 8601 in every output. (a, 2026-10-01)" "[IMPORTANT] a.py:3" 1 KEEP "Dates are ISO 8601 in every log line. (b, 2026-10-02)" "[IMPORTANT] a.py:3")" ]
}

@test "--help prints the cited columns and the votes.md layout it reads, and exits 0" {
  run "$BIN/quorum-learned-rule" --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"ROUND<TAB>KEEP|DROP<TAB>RULE<TAB>FINDING"* ]]
  run "$BIN/quorum-learned-rule" cited --help
  [ "$status" -eq 0 ]
  [[ "$output" == *"ROUND<TAB>KEEP|DROP"* ]]
}
