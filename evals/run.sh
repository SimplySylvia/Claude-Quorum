#!/usr/bin/env bash
# Run Quorum's eval suite with one fixed set of options.
#   evals/run.sh [eval options]   for example `evals/run.sh --case prover-catches-hollow-test`
#   evals/run.sh --changed [--base REF] [--list] [eval options]
#                                 only the cases a change can affect (evals/changed.sh picks them), against the
#                                 merge-base with origin/main or main unless --base names another ref; --list prints
#                                 them and runs nothing
# Every run makes real model calls on your Claude account. The run aborts with partial results once it has spent
# QUORUM_EVAL_MAX_COST US dollars (default 30); the ceiling is checked before each case starts. While working on an
# agent or skill, run --changed; run the whole suite before a release. CI runs no evals.
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)

# Test this working tree's bin/ helpers, not an installed copy of Quorum that the calling session put on PATH.
PATH="$root/bin:$(printf '%s' "$PATH" | tr ':' '\n' | grep -v '/plugins/cache/quorum/' | paste -sd: -)"
export PATH

max_cost=${QUORUM_EVAL_MAX_COST:-30}
printf '%s' "$max_cost" | grep -Eq '^[0-9]+([.][0-9]+)?$' || { echo "run.sh: QUORUM_EVAL_MAX_COST must be a number of dollars, got: $max_cost" >&2; exit 2; }

changed=0; list=0; base=()
if [ "${1:-}" = --changed ]; then
  changed=1; shift
  while [ $# -gt 0 ]; do
    case "$1" in
      --base) [ $# -ge 2 ] || { echo "run.sh: --base needs a ref" >&2; exit 2; }; base=(--base "$2"); shift 2 ;;
      --list) list=1; shift ;;
      *) break ;;
    esac
  done
fi

cd "$root"
eval_opts=(--scaffold --trust-plugin --ablation none
  --model claude-sonnet-5-5 --judge-model claude-sonnet-5-5
  --max-cost-usd "$max_cost" -j 4 --no-publish
  --allow-tools Bash Write Edit WebSearch WebFetch)
if [ "$changed" = 0 ]; then
  exec claude plugin eval . "${eval_opts[@]}" "$@"
fi

cases=$("$root/evals/changed.sh" ${base[@]+"${base[@]}"})
if [ "$list" = 1 ]; then
  [ -z "$cases" ] || printf '%s\n' "$cases"
  exit 0
fi
if [ -z "$cases" ]; then
  echo "run.sh: no eval case reaches what changed; nothing to run"
  exit 0
fi
echo "run.sh: $(printf '%s\n' "$cases" | wc -l | tr -d ' ') cases reach what changed: $(printf '%s' "$cases" | tr '\n' ' ')"

# `claude plugin eval` takes one --case glob, so the cases go in an eval folder of their own, at the same depth as
# evals/: their scaffolds' ../_fixture and ../../bin paths still resolve. Results go to evals/results/ as usual.
dir=evals-changed  # --eval-dir takes a plain name: no leading dot
rm -rf "${root:?}/$dir"
trap 'rm -rf "${root:?}/$dir"' EXIT
mkdir "$root/$dir"
cp -R "$root/evals/_fixture" "$root/$dir/_fixture"
printf '%s\n' "$cases" | while IFS= read -r c; do cp -R "$root/evals/$c" "$root/$dir/$c"; done
out="$root/evals/results/changed-$(date +%Y%m%d-%H%M%S)"
claude plugin eval . "${eval_opts[@]}" --eval-dir "$dir" --output-dir "$out" --report "$out/report.html" "$@"
