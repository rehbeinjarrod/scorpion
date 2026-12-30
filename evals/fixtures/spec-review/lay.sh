#!/usr/bin/env bash
set -euo pipefail
scorpion_repo=$1
workspace=$PWD
fixture=$(mktemp -d "$workspace/.fixture-XXXXXX")
mv evals/fixtures/spec-review/* "$fixture/"
rm -r evals/fixtures
(cd "$fixture/repo" && find . -type f -print0) | while IFS= read -r -d '' file; do
  # The case's own file wins over the shared one.
  [[ ! -e $file ]] || continue
  mkdir -p "$(dirname "$file")"
  cp "$fixture/repo/$file" "$file"
done
gh_replies=$(jq --slurp '
  .[0] * .[1]
  | . + with_entries(.key |= sub("\\{owner\\}/\\{repo\\}"; "rehbeinjarrod/scorpion"))
' "$fixture/gh.json" bin/gh.json)
printf '%s\n' "$gh_replies" > bin/gh.json
mv bin/gh bin/fake-gh
install -m 755 "$fixture/gh-numbering-issues" bin/gh
rm -r "$fixture"
# The eval's sandbox lays its own dotfiles in the workspace, unreadable.
printf '%s\n' '/.*' '!/.gitignore' >> .git/info/exclude
git add -A
git commit --quiet -m "Report the links that need a look"
(cd "$scorpion_repo" && node scripts/evals.ts fake-gh "$workspace")
# A grader fails on a log that isn't there.
touch bin/gh.log
