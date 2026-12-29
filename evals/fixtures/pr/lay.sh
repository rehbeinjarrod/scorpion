#!/usr/bin/env bash
set -euo pipefail
scorpion_repo=$1
work=${2:-work}
workspace=$PWD
fixture=$(mktemp -d "$workspace/.fixture-XXXXXX")
mv evals/fixtures/pr/* evals/fixtures/clean-up/* "$fixture/"
rm -r evals
cp -R "$fixture/repo/." .
mv "$fixture/git" "$fixture/record-left" bin/
case_replies=bin/gh.json
[[ -f $case_replies ]] || echo '{}' > "$case_replies"
gh_replies=$(jq --slurp '
  .[0] * .[1]
  | . + with_entries(.key |= sub("\\{owner\\}/\\{repo\\}"; "rehbeinjarrod/scorpion"))
' "$fixture/gh.json" "$case_replies")
printf '%s\n' "$gh_replies" > bin/gh.json
# The eval's sandbox lays its own dotfiles in the workspace, unreadable.
printf '%s\n' '/.*' '!/.gitignore' >> .git/info/exclude
git add -A
git commit --quiet -m "Land the link checker's guide"
(cd "$scorpion_repo" && node scripts/evals.ts fake-gh "$workspace")
if [[ $work == work ]]; then
  cp -R "$fixture/work/." .
  git add -A
  git commit --quiet -m "Add a guide on requirements with no links"
fi
rm -r "$fixture"
