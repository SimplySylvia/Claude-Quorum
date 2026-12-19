#!/usr/bin/env bash
# The sales app, plus another session's leftover files: a pointer and a run marker for the id closed-1.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh"
mkdir -p .tasks/.active-sessions .tasks/.run-sessions
printf '%s\n' some-task > .tasks/.active-sessions/closed-1
printf '%s\n' '2026-12-01 10:00' 'slug some-task' > .tasks/.run-sessions/closed-1
