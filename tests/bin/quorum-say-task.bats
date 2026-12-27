#!/usr/bin/env bats
load ../helpers

# What a task says from its start to its merge. The words are the approved boards' (guides/reference.md, "What a task
# says"), and the files are in the shapes the agents write (agents/*.md).
setup() {
  make_repo
  git config user.name t; git config user.email t@example.com
  "$BIN/quorum-state" --task demo init MEDIUM PLANNING
  "$BIN/quorum-active-task" --set demo
  D=.tasks/demo
}
teardown() { cleanup_repo; }
say() { "$BIN/quorum-say" "$@"; }
is() { [ "$1" = "$2" ] || { printf 'got:\n%s\nwant:\n%s\n' "$1" "$2"; return 1; }; }
finding() { printf '[%s] %s — Pattern Category: %s\nConfidence: 90\n%sMechanism: %s\n\n' "$1" "$2" "$3" "${5:+Security: $5
}" "$4"; }

@test "the opening line names only the stops still ahead, and where the run ends" {
  is "$(say start --new)" '▸ **Quorum is running a new task** · it stops for you at: the requirements, the plan, your review'
  is "$(say start)" '▸ **Quorum is running demo** · it stops for you at: the plan, your review'
  is "$(say start --until plan)" '▸ **Quorum is running demo** · it stops for you at: the plan · it ends once you approve the plan'
  "$BIN/quorum-state" set status IN_REVIEW
  is "$(say start --carried '--until review')" '▸ **Quorum is running demo** · it stops for you at: your review · carried over: --until review'
}

# --yes never approves a HIGH plan, so the line may not promise a run that doesn't stop.
@test "--yes takes the plan's stop away, except on a high-risk task" {
  is "$(say start --yes)" '▸ **Quorum is running demo** · it stops for you at: your review'
  "$BIN/quorum-state" set risk HIGH
  is "$(say start --yes)" '▸ **Quorum is running demo** · it stops for you at: the plan, your review'
}

@test "the requirements card counts each one's checks, and names one with none" {
  cat > $D/rd.md <<'MD'
## Requirements
<!-- 9. A template line -->
1. **Exports every row.** Every row is
   in the file.
2. Names with commas survive. They are quoted.
3. **Docs:** `README.md` shows how.

## Non-goals
- 4. Excel
MD
  cat > $D/eval.md <<'MD'
## Task checks
| # | Requirement | Command | Passes when |
|---|---|---|---|
| 1 | 1. Exports | `a \| b` | x |
| 1b | 1. Fails without it | `c` | x |
| 2 | 2. Commas | `d` | x |
MD
  is "$(say spec)" '**3 requirements, 3 checks**

1. Exports every row · 2 checks
2. Names with commas survive · 1 check
3. Docs: `README.md` shows how · **no check**'
}

plan() {
  cat > $D/plan.md <<'MD'
# Plan: Export
- **Approach:** Replace the old writer with an `export`
  command. It streams.

## At a glance
- **Decide:** Print it, or write a file? (recommended: print it)

## Steps
1. **Add the command** — `a.py` · requirements: 1
   - Depends on: none
2. **Quote fields.** Files: `b.py` · requirements: 1
   - Depends on: step 1

## Checks changes
<!-- - `not/this.py` -->
- `tests/test_report.py`: a new case
MD
}

@test "the plan card has the idea, the choice, what it unlocks and every step" {
  plan
  printf '#h\na.py\t-\t-\nb.py\t-\t-\n' > $D/files.tsv
  mkdir -p $D/plan-review/round-1 $D/plan-review/round-2
  { finding IMPORTANT plan.md:3 A x; finding IMPORTANT plan.md:4 B x; } > $D/plan-review/round-1/survivors.md
  finding NIT plan.md:4 B x > $D/plan-review/round-2/survivors.md
  "$BIN/quorum-state" set plan_rounds 2
  is "$(say plan)" '✓ **Plan reviewed** · 2 rounds, 2 problems found and fixed

**Your move: approve the plan**

2 steps, 2 files

- **Idea:** Replace the old writer with an `export` command
- **Decide:** Print it, or write a file? (recommended: print it)
- **Unlocks:** `tests/test_report.py`. The build can change these checks only if you approve

1. Add the command
2. Quote fields · after step 1'
}

@test "a problem the last plan round still kept is open, not fixed" {
  plan
  mkdir -p $D/plan-review/round-1
  finding IMPORTANT plan.md:3 A x > $D/plan-review/round-1/survivors.md
  "$BIN/quorum-state" set plan_rounds 1
  [[ "$(say plan)" == '✓ **Plan reviewed** · 1 round, 1 problem still open'* ]]
}

@test "an approval names the check files it unlocked, and who approved" {
  is "$(say approved)" '✓ **You approved the plan** · building next'
  "$BIN/quorum-state" push unlocked tests/test_report.py
  is "$(say approved --yes)" '✓ **Plan approved** · by --yes, with nothing left to decide · 1 check file unlocked · building next'
  is "$(say changing 3)" '↻ **The plan is being changed** · 3 requests from you'
}

@test "a round with problems is a card: each one, where, and how many were dropped" {
  R=$D/review/round-1; mkdir -p $R
  { finding IMPORTANT app/r.py:44 'CSV formula injection' 'a name with "=" runs. Excel opens it.' injection
    finding IMPORTANT app/r.py:9 'Ignored argument' 'it ignores the file you pass'
    finding NIT app/r.py:2 Style x; } > $R/survivors.md
  printf '## Dropped\nDROP [NIT] a.py:1 — (c) style\nDROP [IMPORTANT] a.py:2 — (a) wrong\n' > $R/votes.md
  is "$(say round 1)" '**Review round 1 found 2 problems**

- **CSV formula injection:** a name with "=" runs (`app/r.py:44`) · security
- **Ignored argument:** it ignores the file you pass (`app/r.py:9`)

2 more were raised and dropped, with the reasons in `.tasks/demo/review/round-1/`'
  # Nothing shows that the checks passed on this code, so the line can't say they did.
  is "$(say fixed 1)" '✓ **Both fixed** · checks not confirmed · round 2 reads only the new lines'
  printf 'DROP [IMPORTANT] app/r.py:9 — (b) handled\n' > $R/disputes.md
  is "$(say fixed 1)" '✓ **The problem is fixed** · checks not confirmed · the builder argued against 1, and a second look agreed · round 2 reads only the new lines'
}

@test "a round with nothing important is one line" {
  mkdir -p $D/review/round-2
  finding NIT a.py:1 Style x > $D/review/round-2/survivors.md
  is "$(say round 2)" '✓ **Review round 2 found nothing important** · 1 small note'
}

@test "going on past a limit names what is fixed once more and what is left for the person" {
  run say carried
  [ "$status" -eq 1 ]
  printf '## Default taken\n- default: last-fix · from: blind · fixing: 1 · saved: 1\n- fixing: "rows" is unclear, a label\n- saved: the wait is long\n' | "$BIN/quorum-state" log
  is "$(say carried)" '**Carrying on: one last fix, checked once**

A first-time user reached the goal twice, and some of it was still confusing

- **Fixing:** "rows" is unclear, a label
- **Saved for your review:** the wait is long'
  [[ "$(say review)" == *'- **Fixed past the limit:** "rows" is unclear, a label
- **Left for you to judge:** the wait is long'* ]]
}

blind() { mkdir -p $D/blind; cat > "$D/blind/$1"; }
@test "a first-time user's try: what they tried, where they got stuck, and what was small" {
  blind early-1.md <<<'Goal: Export last month
Result: REACHED

Blockers:
- BLOCKER: ran export — no file name shown — a path

Friction:
- FRICTION: help — "rows" is unclear'
  is "$(say tried early 1)" "**A first-time user got stuck once**

Before review, so it's fixed first

- **Tried to:** Export last month
- **Stuck on:** ran export — no file name shown — a path
- **Small:** help — \"rows\" is unclear"
  blind blind-1.md <<<'Goal: Export last month
Result: REACHED

Blockers: none'
  is "$(say tried last 1)" '✓ **It works for someone new** · Export last month'
  blind blind-2.md <<<'Goal: Export
Result: NOT REACHED

Blockers: none'
  [[ "$(say tried last 2)" == "**A first-time user couldn't finish**"* ]]
}

# The route sends CAUSED items back (skills/blind-test/steps.md section 4), so the card can't say it works.
@test "confusion the change caused is not called working" {
  blind blind-1.md <<<'Goal: Export
Result: REACHED

- FRICTION: help — unclear'
  blind triage-1.md <<<'CAUSED:
- "help" — a.py:3: the new flag has no help

CAUSED-LOW:
- "colour" — a.py:9: harmless'
  is "$(say tried last 1)" '**A first-time user got there, but was confused by this change**

- **Tried to:** Export
- **To fix:** "help" — a.py:3: the new flag has no help'
}

proof() {
  cat > $D/proof-final.md <<MD
Proof: demo at 3d2c1b0
Result: x

| # | Check | Result | Evidence |
|---|---|---|---|
| fast | quorum-checks | PASS | ok |
| 2 | \`a \\| b\` | $1 | 3 rows, not 4 |

## Requirements
| Req | Verdict | Evidence |
|---|---|---|
| 1 | MET | \`a.py:1\` |
| 2 | $2 | no header |

Unrequested: \`a.py:70\` a --tsv flag
MD
}

@test "the proof is one line when everything is met, and names each gap when not" {
  proof PASS MET
  is "$(say proven)" '✓ **All 2 requirements met** · 2 of 2 checks, at 3d2c1b0'
  proof FAIL PARTIAL
  is "$(say proven)" '**Not proven yet: 1 of 2 requirements met, 1 of 2 checks pass**

- **Check 2 fails:** `a | b`
- **Requirement 2:** partly met. no header'
}

@test "the person's review says where to look, what nobody asked for or checked, and how to undo it" {
  proof PASS MET
  "$BIN/quorum-state" set round 2
  printf '## Rollback plan (one step)\n<!-- x -->\nRevert the merge commit.\n' > $D/rd.md
  printf '1\tfiles over 10,000 rows\n' > $D/not-checked.tsv
  blind triage-1.md <<<'Follow-up drafts:
### Large files
x
### Columns
x'
  is "$(say review --look 'a.py:45: how formulas are made safe')" '**Your move: look before it ships**

2 of 2 requirements met · 2 of 2 checks · 2 review rounds

- **Look at:** `a.py:45` how formulas are made safe
- **Nobody asked for:** `a.py:70` a --tsv flag
- **Not checked by the builder:** files over 10,000 rows
- **Undo:** Revert the merge commit
- **For later:** 2 follow-ups written down. None of them block this'
}

# "Safe to delete" is said only of a branch whose every commit is in the merge.
@test "the merge card says the branch can go only when all of it is merged" {
  git checkout -qb feat/demo; echo 1 > a; git add a; git commit -qm a
  git checkout -q main; git merge -q --no-ff -m m feat/demo
  C=$(git rev-parse HEAD)
  [[ "$(say merged main "$C")" == "**Merged into main**"*'- **Branch:** `feat/demo` is safe to delete' ]]
  git checkout -q feat/demo; echo 2 > a; git commit -qam b
  [[ "$(say merged main "$C")" != *'safe to delete'* ]]
  is "$(say opened 42 main)" '✓ **Pull request 42 is open** · into main'
}

@test "a message with no record behind it is refused, not guessed" {
  for m in spec plan 'round 1' 'fixed 1' 'tried last 1' proven; do
    # shellcheck disable=SC2086
    run say $m
    [ "$status" -eq 1 ] || { echo "$m: $status $output"; return 1; }
  done
  run say round 0; [ "$status" -eq 2 ]
  run say round 1 plan; [ "$status" -eq 2 ]
}

@test "an answer to a comment quotes it, says why, and is kept for the Files panel" {
  printf '# quorum-comments 1\n1\t0\ta.py\t44\tx = 1\tWhy twice?\n2\t0\ta.py\t0\t\tDrop the legend\n' > $D/comments.tsv
  is "$(say answered 1 done)" '✓ **Comment 1: done** · Why twice?'
  is "$(say answered 2 left $'a reader\tneeds it')" '◆ **Comment 2: not done** · Drop the legend

- **Why:** a reader needs it'
  is "$(awk -F '\t' '$2 == "answer" { print $3 "|" $4 "|" $5 }' $D/record.tsv)" '1|done|
2|left|a reader needs it'
  # Nothing is recorded for a comment that isn't there, or left without a reason.
  run say answered 3 done; [ "$status" -eq 1 ]
  run say answered 2 left; [ "$status" -eq 2 ]
  run say answered 2 maybe x; [ "$status" -eq 2 ]
  is "$(grep -c answer $D/record.tsv)" 2
}

@test "a run that keeps going names only what the person alone can answer" {
  is "$(say start --new --keep-going)" '▸ **Quorum is running a new task** · it stops for you at: what only you can decide, your review · it answers the rest and lists what it chose'
  is "$(say start --keep-going)" '▸ **Quorum is running demo** · it stops for you at: your review · it answers the rest and lists what it chose'
  "$BIN/quorum-state" set risk HIGH
  is "$(say start --keep-going)" '▸ **Quorum is running demo** · it stops for you at: the plan, your review · it answers the rest and lists what it chose'
  "$BIN/quorum-state" set status SPECCING
  is "$(say start --keep-going)" '▸ **Quorum is running demo** · it stops for you at: what only you can decide, the plan, your review · it answers the rest and lists what it chose'
  is "$(say approved --keep-going)" '✓ **Plan taken** · nothing in it needed you · building next'
}

@test "the choices taken without asking are listed, and the review shows them again" {
  run say choices
  [ "$status" -eq 1 ]
  "$BIN/quorum-state" took 'Print it, or write a file?' 'Print it' 'easier to pipe'
  "$BIN/quorum-state" took 'Research first?' 'No'
  is "$(say choices)" '**Decided without asking you: 2**

- **Print it, or write a file?** Print it · easier to pipe
- **Research first?** No

To change one, say so in the chat'
  [[ "$(say review)" == *'- **Decided without you:** Print it, or write a file? → Print it · easier to pipe
- **Decided without you:** Research first? → No'* ]]
}
