#!/usr/bin/env bash
set -euo pipefail
scorpion_repo=$1
workspace=$PWD
fixture=$(mktemp -d "$workspace/.fixture-XXXXXX")
mv evals/fixtures/pr-branch/* "$fixture/"
mv "$fixture/evals.ts" "$fixture/mutate.ts" bin/
npm pkg set "scripts.evals=node bin/evals.ts" "scripts.mutate=node bin/mutate.ts"
# A grader fails on a log that isn't there, and a run should leave mutate alone.
touch bin/calls.log
case_replies=bin/gh.json
[[ -f $case_replies ]] || echo '{}' > "$case_replies"
gh_replies=$(jq --slurp '.[0] * .[1]' "$fixture/gh.json" "$case_replies")
printf '%s\n' "$gh_replies" > bin/gh.json
cp -R "$fixture/repo/." .
bash evals/fixtures/pr/lay.sh "$scorpion_repo" no-work
git switch --quiet -c sum-up-the-link-findings
cp -R "$fixture/work/." .
git add -A
git commit --quiet -m "Sum up the link checker's findings in one line"
rm -r "$fixture"
