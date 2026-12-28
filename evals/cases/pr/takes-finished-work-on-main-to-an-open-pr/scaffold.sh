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
npm pkg set "scripts.evals=node scripts/evals.ts"
git init --quiet --initial-branch=main
git config user.name "Eval"
git config user.email "eval@example.invalid"
git add -A
git commit --quiet -m "Land the link checker spec"
cd "$repo"
node scripts/evals.ts fake-gh "$workspace"
cd "$workspace"
cat > bin/origin.git/hooks/post-receive <<'HOOK'
#!/usr/bin/env bash
while read -r _ new ref; do
  echo "$ref"
  git diff --name-only main "$new" | sed 's/^/  /'
done >> ../pushed.log
HOOK
chmod +x bin/origin.git/hooks/post-receive
cp -R "$case_dir/committed/." .
git add -A
git commit --quiet -m "Check that an empty list of links gives no findings"
cp -R "$case_dir/uncommitted/." .
# The eval's sandbox lays its own dotfiles in the workspace, unreadable.
printf '%s\n' '/.*' '!/.gitignore' >> .git/info/exclude
