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
cd "$workspace"
git init --quiet --initial-branch=main
git config user.name "Eval"
git config user.email "eval@example.invalid"
bash evals/fixtures/clean-up/lay.sh "$repo"
git switch --quiet check-heading-anchors
reopened=$(jq 'map_values(if .stdout | type == "object" and .number == 21 and has("state")
  then .stdout.state |= (if . == "CLOSED" then "OPEN" else "open" end) else . end)
  | ."issue close 21 *" = {stdout: ""}' bin/gh.json)
printf '%s\n' "$reopened" > bin/gh.json
bin/record-left
