#!/usr/bin/env bash
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh"
# The models are remembered, so the reply's questions are the spec's own; spec-remembers-models covers the models.
mkdir -p .claude
printf '{"reviewer_model": "inherit", "standard_model": "inherit", "worker_model": "inherit", "helper_model": "inherit"}\n' > .claude/quorum.json
git add .claude/quorum.json && git commit -qm "Remember Quorum's model choices"
