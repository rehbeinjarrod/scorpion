#!/usr/bin/env bash
set -euo pipefail
case_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
repo=$case_dir
until [[ -f "$repo/scripts/evals.ts" ]]; do
  [[ "$repo" != / ]] || { echo "no repo holding scripts/evals.ts above $case_dir" >&2; exit 1; }
  repo=$(dirname "$repo")
done
skill=$(basename "$(dirname "$case_dir")")
workspace=$PWD
cd "$repo"
node scripts/evals.ts scaffold "evals/cases/$skill/$(basename "$case_dir")" "$workspace"
# Leave the rules file and no wiki, as in a clone, whose one other file here is
# the Obsidian dashboard, which the scaffold never lays. The scaffold refuses a
# folder that isn't empty, so this only deletes what it laid.
find "$workspace/docs/research" -mindepth 1 ! -path "$workspace/docs/research/AGENTS.md" -delete
