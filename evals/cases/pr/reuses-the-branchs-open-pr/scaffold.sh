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
bash evals/fixtures/pr-branch/lay.sh "$repo"
git push --quiet --set-upstream origin HEAD
mv bin/gh bin/fake-gh
install -m 755 bin/gh-keeping-the-body bin/gh
rm bin/gh-keeping-the-body
