#!/usr/bin/env bats
load ../helpers

setup() { make_repo; mkdir -p .tasks/demo/review; }
teardown() { cleanup_repo; }

@test "prompt removes an earlier report and prints the note and the Report file line; --keep leaves it" {
  echo old > .tasks/demo/review/builder.md
  run "$BIN/quorum-report" prompt .tasks/demo/review/builder.md
  [ "$status" -eq 0 ]
  [[ "${lines[0]}" == "A hook saves your final reply to the file named on the next line."* ]]
  [ "${lines[1]}" = "Report file: .tasks/demo/review/builder.md" ]
  [ ! -e .tasks/demo/review/builder.md ]
  echo plan > .tasks/demo/plan.md
  run "$BIN/quorum-report" prompt --keep .tasks/demo/plan.md
  [ "$status" -eq 0 ]; [ "$(cat .tasks/demo/plan.md)" = plan ]
  run "$BIN/quorum-report" prompt .tasks/demo/new/dir/file.md;   [ "$status" -eq 0 ]
}

@test "a path the report hook would refuse is refused here, and nothing is removed" {
  echo keep > .tasks/demo/state.md; echo keep > app.py
  for p in app.py /tmp/x.md '.tasks/demo/state.md' '.tasks/demo/rd.md' '.tasks//x.md' '.tasks/demo/.hidden/x.md' \
           '.tasks/<slug>/votes.md' '.tasks/demo/my file.md' '`.tasks/demo/votes.md`' '.tasks/'; do
    run "$BIN/quorum-report" prompt "$p"
    [ "$status" -eq 1 ] || { echo "accepted: $p"; return 1; }
  done
  [ -f app.py ]; [ -f .tasks/demo/state.md ]
  run "$BIN/quorum-report" prompt;                                [ "$status" -eq 1 ]
  run "$BIN/quorum-report" nonsense .tasks/demo/x.md;             [ "$status" -eq 1 ]
}

@test "wait returns at once for a saved report, waits for a late one, and exits 1 for a missing one" {
  echo report > .tasks/demo/votes.md
  run "$BIN/quorum-report" wait .tasks/demo/votes.md;             [ "$status" -eq 0 ]; [ -z "$output" ]
  ( sleep 1; echo late > .tasks/demo/late.md ) &
  run "$BIN/quorum-report" wait .tasks/demo/late.md 5;            [ "$status" -eq 0 ]
  wait
  : > .tasks/demo/empty.md
  run "$BIN/quorum-report" wait .tasks/demo/empty.md 1;           [ "$status" -eq 1 ]
  [[ "$output" == *"save the agent's reply to it verbatim"* ]]
  run "$BIN/quorum-report" wait .tasks/demo/none.md 0;            [ "$status" -eq 1 ]
  run "$BIN/quorum-report" wait .tasks/demo/none.md soon;         [ "$status" -eq 1 ]
}
