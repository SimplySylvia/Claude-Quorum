#!/usr/bin/env bash
# The sales app, whose summary crashes on an empty data file. No risky paths are approved.
set -euo pipefail
bash "$(dirname "$0")/../_fixture/make.sh"
