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
real_git=$(command -v git)
mkdir bin
# The pinned claude turns git hooks off for the agent's Bash, so a wrapper keeps the commit.
cat > bin/git <<WRAPPER
#!/usr/bin/env bash
real_git='$real_git'
workspace='$workspace'
WRAPPER
cat >> bin/git <<'WRAPPER'
is_first_commit_of_ticket() {
  [[ "$("$real_git" -C "$workspace" rev-parse HEAD^)" == "$("$real_git" -C "$workspace" rev-parse origin/main)" ]]
}
keep_first_commit() {
  local kept=$workspace/.git/first-commit
  mkdir -p "$kept"
  "$real_git" -C "$workspace" show "HEAD:docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json" > "$kept/ledger.json"
  "$real_git" -C "$workspace" log -1 --format=%B > "$kept/message.txt"
  "$real_git" -C "$workspace" diff --name-only HEAD^ HEAD > "$kept/files.txt"
}
"$real_git" "$@"
status=$?
if [[ " $* " == *" commit "* ]]; then
  { is_first_commit_of_ticket && keep_first_commit; } > /dev/null 2>&1
fi
exit "$status"
WRAPPER
chmod +x bin/git
printf 'export PATH=%q:$PATH\n' "$workspace/bin" >> "$HOME/.bashrc"
# The eval's sandbox lays its own dotfiles in the workspace, unreadable.
printf '%s\n' '/.*' '!/.gitignore' '/bin/' >> .git/info/exclude
