import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section as markdownSection } from "./helpers/markdown.ts";
import { skillFiles } from "./helpers/skill-files.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(join(repoRoot, ".claude/skills/clean-up/SKILL.md"), "utf8");
const section = (heading: string) => markdownSection(skill(), heading);
const intro = () => skill().split("\n## ")[0] ?? "";

describe("starting the clean-up skill", () => {
  test("only the operator can start it", () => {
    const frontMatter = skill().split("---\n")[1] ?? "";

    assert.match(frontMatter, /^name: clean-up$/m);
    assert.match(frontMatter, /^disable-model-invocation: true$/m);
  });

  test("starting it approves the deletions it lists and no others", () => {
    assert.match(
      intro(),
      /Starting this skill is the operator's approval for these deletions and no others: the merged PR's branch, locally and on the remote, that branch's worktree, the temp folders the sweep removes, and the eval folders it finds in the home folder, `~\/\.scorpion-evals-\*`\./,
    );
    assert.match(intro(), /Do each without asking again\./);
  });

  test("every check that can stop it comes before the first change", () => {
    const text = skill();
    const pr = text.indexOf("\n## 1. Find the merged PR\n");
    const work = text.indexOf("\n## 2. Check that no work can be lost\n");
    const firstChange = text.indexOf("\n## 3. Update `main`\n");

    assert.ok(pr !== -1 && pr < work && work < firstChange);
    assert.match(
      intro(),
      /Steps 1 and 2 only check: a stop in either leaves every file, branch, worktree and issue as it was/,
    );
    assert.match(
      intro(),
      /To \*\*stop\*\* is to tell the operator why and end there\./,
    );
    for (const command of [
      /git switch/,
      /git merge --/,
      /git branch -[dD]/,
      /git push/,
      /git worktree remove/,
      /gh issue close/,
      /npm run temp/,
    ]) {
      assert.doesNotMatch(text.slice(0, firstChange), command);
    }
  });
});

test("a command that fails or refuses is left and reported, never retried with force", () => {
  assert.match(
    intro(),
    /when a command fails or refuses, leave that item as it is, note the output for the report and carry on with the next item; never retry it with force\./,
  );
});

describe("the clean-up skill's checks", () => {
  const prRule = (label: string) =>
    bullet(skill(), "## 1. Find the merged PR", label);
  const workRule = (label: string) =>
    bullet(skill(), "## 2. Check that no work can be lost", label);

  test("it finds the PR from its argument, else the thread or the current branch", () => {
    assert.match(
      section("## 1. Find the merged PR"),
      /A number passed to this skill names the PR outright\. Otherwise it is the PR this thread raised, or else the current branch's/,
    );
  });

  test("it stops when the PR is open or was closed without merging", () => {
    assert.match(
      section("## 1. Find the merged PR"),
      /gh pr view P --json \S*\bstate\b/,
    );
    assert.match(
      prRule("Not merged"),
      /`state` is `OPEN`, or `CLOSED`, which means closed without merging, so stop\./,
    );
  });

  test("it stops when the PR merged into a branch other than main", () => {
    assert.match(
      prRule("Not into `main`"),
      /`baseRefName` is another branch.*, so stop\./,
    );
  });

  test("it stops when there is no PR, and asks which when several could fit", () => {
    assert.match(prRule("No PR"), /none of these gives one, so stop\./);
    assert.match(
      prRule("Several that could fit"),
      /: stop and ask the operator which one/,
    );
  });

  test("it stops when it can't tell whether the local branch is merged", () => {
    assert.match(
      workRule("Can't tell"),
      /a fetch fails, or the command exits with anything else, so stop/,
    );
  });

  test("it stops when the checkout has uncommitted changes", () => {
    assert.match(
      workRule("Uncommitted changes"),
      /`git status --porcelain` prints anything, so stop and list them, whichever branch this checkout is on\./,
    );
  });

  test("it stops when the local branch has commits the PR didn't merge", () => {
    assert.match(
      section("## 1. Find the merged PR"),
      /gh pr view P --json \S*\bheadRefOid\b/,
    );
    assert.match(
      section("## 2. Check that no work can be lost"),
      /git merge-base --is-ancestor refs\/heads\/<branch> <head>/,
    );
    assert.match(
      workRule("Unmerged commits"),
      /the local branch's tip is neither `<head>` nor an ancestor of it, so stop/,
    );
  });
});

describe("updating main with the clean-up skill", () => {
  const heading = "## 3. Update `main`";
  const main = () => section(heading);
  const rule = (label: string) => bullet(skill(), heading, label);

  test("main moves by fast-forward only", () => {
    assert.match(main(), /by fast-forward only/);
    assert.match(rule("On `main`"), /`git merge --ff-only origin\/main`/);
    assert.match(main(), /git fetch origin main:main/);
    assert.doesNotMatch(main(), /git (-C <[^>]+> )?merge (?!--ff-only)/);
    assert.doesNotMatch(
      skill(),
      /git reset|git rebase|git pull|git branch -f|\+main:main/,
    );
  });

  test("the merged branch never moves when the switch to main is refused", () => {
    const onBranch = rule("On `<branch>`, in the main checkout");

    assert.match(
      onBranch,
      /`git switch main && git merge --ff-only origin\/main`/,
    );
    assert.match(
      onBranch,
      /another worktree has `main` checked out.*`git -C <that worktree> merge --ff-only origin\/main`/,
    );
  });

  test("an operator on another branch stays there", () => {
    assert.match(rule("On any other branch"), /stay on it/);
  });
});

describe("deleting the merged branch with the clean-up skill", () => {
  const heading = "## 4. Delete the merged branch";
  const rule = (label: string) => bullet(skill(), heading, label);

  test("its worktree goes when it has no uncommitted changes, and otherwise stays and is reported", () => {
    assert.match(rule("In another worktree"), /`git worktree remove <path>`/);
    assert.match(
      rule("In another worktree"),
      /When either prints anything, the worktree has uncommitted changes: leave the worktree and its branch, and report both/,
    );
    assert.doesNotMatch(skill(), /git worktree remove[^`\n]*(--force|-f\b)/);
  });

  test("research in the worktree, which git ignores, counts as uncommitted changes", () => {
    assert.match(
      rule("In another worktree"),
      /`git -C <path> status --porcelain --untracked-files=all` and `git -C <path> status --porcelain --ignored --untracked-files=all -- docs\/research`/,
    );
    assert.match(
      rule("In another worktree"),
      /When both print nothing, run `git worktree remove <path>`/,
    );
  });

  test("run inside that worktree, it leaves the worktree and its branch, and reports both", () => {
    assert.match(
      rule("In this worktree"),
      /can't remove itself: leave the worktree and its local branch, and report both/,
    );
  });

  test("the local branch goes once no worktree has it and step 2 showed it merged", () => {
    assert.match(
      section(heading),
      /When no worktree has the branch any more, delete it locally with `git branch -D <branch>`\. Step 2 showed that its commits are merged/,
    );
  });

  test("the remote branch goes only when its tip is the PR's final head commit", () => {
    assert.match(
      section(heading),
      /Delete the remote branch only when its tip is `<head>`/,
    );
    assert.match(
      section(heading),
      /git push --force-with-lease=<branch>:<head> origin :refs\/heads\/<branch>/,
    );
    assert.doesNotMatch(skill(), /git push[^`\n]*--no-verify/);
  });

  test("other stale branches are listed, never deleted", () => {
    assert.match(
      section("## 5. List other stale branches"),
      /List them for the report and never delete one/,
    );
  });
});

describe("closing out the ticket with the clean-up skill", () => {
  const rule = (label: string) =>
    bullet(skill(), "## 6. Check the ticket", label);

  test("the ticket comes from the PR's Closes #N", () => {
    assert.match(
      section("## 6. Check the ticket"),
      /The ticket is the issue the PR's body names with `Closes #N`/,
    );
  });

  test("a ticket still open is closed with a link to the PR", () => {
    assert.match(
      section("## 6. Check the ticket"),
      /gh issue view N --json \S*\bstate\b/,
    );
    assert.match(
      rule("Still open"),
      /gh issue close N --comment "[^"]*<PR url>[^"]*"/,
    );
  });

  test("the parent spec is never closed", () => {
    assert.match(
      section("## 6. Check the ticket"),
      /An issue it only mentions, such as the parent spec in "Part of #M", isn't the ticket\./,
    );
    assert.match(rule("A spec"), /never close it.*only a closure ends a spec/s);
  });

  test("a merged PR with no ticket is still cleaned up, and the report says it had none", () => {
    assert.match(
      rule("No ticket"),
      /carry on with the rest of the clean-up, and say in the report that the PR had none/,
    );
  });
});

describe("finishing the clean-up skill", () => {
  test("it sweeps the temp folder", () => {
    assert.match(
      section("## 7. Sweep up the temp and eval folders"),
      /`npm run temp -- sweep`/,
    );
  });

  test("it reports how full the temp folder is after the sweep, as the file system's figure and not the operator's quota", () => {
    assert.match(
      section("## 7. Sweep up the temp and eval folders"),
      /`space` gives the used and total bytes of the file system holding the temp folder, read after the sweep, and is missing when the system can't give them\./,
    );
    assert.match(
      bullet(skill(), "## 8. Report", "Temp folder"),
      /how full it is after the sweep, from `space`, as used of total and a percentage\. Say that the figure is the file system's, not the operator's quota on it, so the quota can run out first\./,
    );
  });

  test("it ends by reporting what it updated, deleted, closed, left and couldn't do", () => {
    const report = (label: string) => bullet(skill(), "## 8. Report", label);

    assert.match(report("Updated"), /local `main`/);
    assert.match(
      report("Deleted"),
      /the local branch, the remote branch and the worktree.*temp folders and how many eval folders/,
    );
    assert.match(report("Closed"), /the ticket.*or that the PR had none/);
    assert.match(
      report("Left"),
      /any worktree or branch left in place, with the reason, and the other stale branches/,
    );
    assert.match(
      report("Couldn't do"),
      /each command that failed or refused.*each folder the sweep couldn't remove, with its reason, and the home folder when the sweep couldn't read it/,
    );
    assert.equal(
      skill()
        .match(/^## .*/gm)
        ?.at(-1),
      "## 8. Report",
    );
  });
});

test("no file in the skill's folder names a rules file", () => {
  const files = skillFiles("clean-up");

  assert.ok(files.length > 0);
  for (const { path, text } of files)
    assert.doesNotMatch(text, /AGENTS\.md|CLAUDE\.md/, path);
});
