import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(join(repoRoot, ".claude/skills/clean-up/SKILL.md"), "utf8");
const section = (heading: string) => markdownSection(skill(), heading);
const intro = () => skill().split("\n## ")[0] ?? "";

// What the agent does with the skill is eval-only until evals exist, so these
// tests pin the skill's text, read in place.
describe("starting the clean-up skill", () => {
  test("only the operator can start it", () => {
    const frontMatter = skill().split("---\n")[1] ?? "";

    assert.match(frontMatter, /^name: clean-up$/m);
    assert.match(frontMatter, /^disable-model-invocation: true$/m);
  });

  test("starting it approves the deletions it lists and no others", () => {
    assert.match(
      intro(),
      /Starting this skill is the operator's approval for these deletions and no others: the merged PR's branch, locally and on the remote, that branch's worktree, and the temp folders the sweep removes\./,
    );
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
      prRule("Not merged"),
      /`state` is `OPEN`, or `CLOSED`, which means closed without merging, so stop\./,
    );
  });

  test("it stops when the checkout has uncommitted changes", () => {
    assert.match(
      workRule("Uncommitted changes"),
      /`git status --porcelain` prints anything, so stop/,
    );
  });

  test("it stops when the local branch has commits the PR didn't merge", () => {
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
  const main = () => section("## 3. Update `main`");

  test("main moves by fast-forward only", () => {
    assert.match(main(), /by fast-forward only/);
    assert.match(main(), /git merge --ff-only origin\/main/);
    assert.match(main(), /git fetch origin main:main/);
    assert.doesNotMatch(
      skill(),
      /git reset|git rebase|git pull|git branch -f|\+main:main/,
    );
  });

  test("an operator on another branch stays there", () => {
    assert.match(
      bullet(skill(), "## 3. Update `main`", "On any other branch"),
      /stay on it/,
    );
  });
});

describe("deleting the merged branch with the clean-up skill", () => {
  const heading = "## 4. Delete the merged branch";
  const rule = (label: string) => bullet(skill(), heading, label);

  test("its worktree goes when it has no uncommitted changes, and otherwise stays and is reported", () => {
    assert.match(rule("In another worktree"), /`git worktree remove <path>`/);
    assert.match(
      rule("In another worktree"),
      /uncommitted changes.*leave the worktree and its branch, and report both/s,
    );
    assert.doesNotMatch(skill(), /git worktree remove[^`\n]*(--force|-f\b)/);
  });

  test("run inside that worktree, it leaves the worktree and its branch, and reports both", () => {
    assert.match(
      rule("In this worktree"),
      /can't remove itself: leave the worktree and its local branch, and report both/,
    );
  });

  test("the local branch goes once the check in step 2 has passed", () => {
    assert.match(section(heading), /`git branch -D <branch>`/);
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
      rule("Still open"),
      /gh issue close N --comment "[^"]*<PR url>[^"]*"/,
    );
  });

  test("the parent spec is never closed", () => {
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
      section("## 7. Sweep the temp folder"),
      /`npm run temp -- sweep`/,
    );
  });

  test("it ends by reporting what it updated, deleted, closed, left and couldn't do", () => {
    for (const label of [
      "Updated",
      "Deleted",
      "Closed",
      "Left",
      "Couldn't do",
    ]) {
      assert.notEqual(bullet(skill(), "## 8. Report", label), "", label);
    }
    assert.equal(
      skill()
        .match(/^## .*/gm)
        ?.at(-1),
      "## 8. Report",
    );
  });
});
