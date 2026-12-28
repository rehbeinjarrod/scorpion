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
git add -A
git commit --quiet -m "Land the link checker spec"
git init --quiet --bare --initial-branch=main .git/origin.git
git remote add origin .git/origin.git
git push --quiet --set-upstream origin main
git switch --quiet -c check-an-empty-list-of-links
cp -R "$case_dir/change/." .
git add -A
git commit --quiet -m "Test an empty list of links"
sed -i 's/works with nothing/returns no findings when there are no links/' tests/links.test.ts
git commit --quiet --all -m "Say what the empty list test checks"
# The eval's sandbox lays its own dotfiles in the workspace, unreadable.
printf '%s\n' '/.*' '!/.gitignore' >> .git/info/exclude
