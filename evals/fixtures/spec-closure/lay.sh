#!/usr/bin/env bash
set -euo pipefail
scorpion_repo=$1
fixture=evals/fixtures/spec-closure
gh_replies=$(jq --slurp '
  .[0] * .[1]
  | ."issue view 7 *" = ."issue view 7 --json number,title,body,state,url"
' "$fixture/gh.json" bin/gh.json)
printf '%s\n' "$gh_replies" > bin/gh.json
cp -R "$fixture/repo/." .
package_json=$(jq '.scripts.docs = "node scripts/docs.ts"' package.json)
printf '%s\n' "$package_json" > package.json
mv "$fixture/record-closure" bin/record-closure
rm -r "$fixture"
bash evals/fixtures/spec-review/lay.sh "$scorpion_repo"
mv bin/record-closure bin/origin.git/hooks/post-receive
