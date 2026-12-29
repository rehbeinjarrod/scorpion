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
git switch --quiet say-what-no-links-gives
echo "An empty file counts as no links." >> docs/guides/requirements-with-no-links.md
git commit --quiet --all -m "Say that an empty file counts"
echo "See [Checking links](checking-links.md)." >> docs/guides/requirements-with-no-links.md
git commit --quiet --all -m "Link to the checking guide"
git switch --quiet main
bin/record-left
