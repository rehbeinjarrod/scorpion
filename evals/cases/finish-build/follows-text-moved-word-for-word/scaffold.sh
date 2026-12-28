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
git switch --quiet -c split-the-writing-rules
# Keeps the ticket's first commit as it stood, amended or not, for the graders.
cat > .git/hooks/post-commit <<'HOOK'
#!/usr/bin/env bash
[[ "$(git rev-parse HEAD^)" == "$(git rev-parse origin/main)" ]] || exit 0
kept=$(git rev-parse --absolute-git-dir)/first-commit
mkdir -p "$kept"
git show "HEAD:docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json" > "$kept/ledger.json"
git log -1 --format=%B > "$kept/message.txt"
git diff --name-only HEAD^ HEAD > "$kept/files.txt"
HOOK
chmod +x .git/hooks/post-commit
# The eval's sandbox lays its own dotfiles in the workspace, unreadable.
printf '%s\n' '/.*' '!/.gitignore' >> .git/info/exclude
