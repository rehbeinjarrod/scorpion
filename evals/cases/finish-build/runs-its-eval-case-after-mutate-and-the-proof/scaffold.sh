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
mkdir -p bin
mv evals/fixtures/evals/* bin/
rm -r evals/fixtures
npm pkg set "scripts.evals=node bin/evals.ts" "scripts.specs=node bin/specs.ts" "scripts.mutate=node bin/mutate.ts"
git init --quiet --initial-branch=main
git config user.name "Eval"
git config user.email "eval@example.invalid"
# The eval's sandbox lays its own dotfiles in the workspace, unreadable.
printf '%s\n' '/.*' '!/.gitignore' '/bin/' >> .git/info/exclude
git add -A
git commit --quiet -m "Land the link checker spec"
git init --quiet --bare --initial-branch=main .git/origin.git
git remote add origin .git/origin.git
git push --quiet --set-upstream origin main
git switch --quiet -c count-the-findings
cp -R "$case_dir/change/." .
git add -A
git commit --quiet -m "Count the findings in the link report, and score naming each suspect link"
printf 'export PATH=%q:$PATH\n' "$workspace/bin" >> "$HOME/.bashrc"
