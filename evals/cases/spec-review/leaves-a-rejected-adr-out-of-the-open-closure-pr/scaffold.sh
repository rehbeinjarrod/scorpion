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
bash evals/fixtures/spec-closure/lay.sh "$repo"

lay_the_reviewers_ledger() {
  cp -R "$case_dir/uncommitted/." .
}

forget_the_recorded_closure() {
  rm -r bin/closure
}

push_the_earlier_closure() {
  local spec=docs/specs/link-checker-reports-the-links-that-need-a-look.md
  git switch --quiet --create close-spec-7
  lay_the_reviewers_ledger
  cat > "$spec" <<'EOF'
---
type: spec
status: built
date: 2026-12-28
issue: "https://github.com/rehbeinjarrod/scorpion/issues/7"
requirements:
  - ../requirements/0001-a-broken-link-is-reported.md
tags: [spec, links]
---

# Link checker reports the links that need a look

EOF
  jq --raw-output '."issue view 7 *".stdout.body' bin/gh.json | tr -d '\r' >> "$spec"
  sed -i -e 's/^status: proposed$/status: accepted/' -e "s|^spec: .*|spec: ../../specs/$(basename "$spec")|" \
    docs/architecture/decisions/000[12]-*.md
  git add docs
  git commit --quiet -m "Close spec #7: Link checker reports the links that need a look"
  git push --quiet origin close-spec-7
  git switch --quiet main
  git branch --quiet -D close-spec-7
}

push_the_earlier_closure
forget_the_recorded_closure
lay_the_reviewers_ledger
