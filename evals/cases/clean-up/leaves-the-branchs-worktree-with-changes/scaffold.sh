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
git worktree add --quiet .worktrees/say-what-no-links-gives say-what-no-links-gives
echo "Ask whether an empty file counts." >> .worktrees/say-what-no-links-gives/docs/guides/requirements-with-no-links.md
echo "# Empty files" > .worktrees/say-what-no-links-gives/docs/guides/empty-files.md
bin/record-left
