#!/usr/bin/env bash
# Runs from evals/plugin/evals/<skill>/<case>/ in the generated eval plugin.
set -euo pipefail
case_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
repo=$(cd "$case_dir/../../../../.." && pwd)
skill=$(basename "$(dirname "$case_dir")")
workspace=$PWD
cd "$repo"
node scripts/evals.ts scaffold "evals/cases/$skill/$(basename "$case_dir")" "$workspace"
