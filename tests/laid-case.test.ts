import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { cleanEnv, git } from "./helpers/git.ts";
import { copyOfLaidCase } from "./helpers/laid-case.ts";

const worktreeCase = "evals/cases/clean-up/removes-the-branchs-clean-worktree";
const worktree = ".worktrees/say-what-no-links-gives";
const guide = "docs/guides/checking-links.md";

describe("a laid eval case", () => {
  test("is a folder of its own each time, whose git remote and worktrees are in it", async () => {
    const [one, other] = await Promise.all([
      copyOfLaidCase(worktreeCase),
      copyOfLaidCase(worktreeCase),
    ]);
    assert.notEqual(one, other);
    for (const workspace of [one, other]) {
      assert.equal(
        git(workspace, "remote", "get-url", "origin").trim(),
        join(workspace, "bin/origin.git"),
      );
      assert.deepEqual(
        git(workspace, "worktree", "list", "--porcelain")
          .split("\n")
          .filter((line) => line.startsWith("worktree ")),
        [`worktree ${workspace}`, `worktree ${join(workspace, worktree)}`],
      );
      assert.equal(
        git(join(workspace, worktree), "rev-parse", "--show-toplevel").trim(),
        join(workspace, worktree),
      );
    }
  });

  test("names no workspace but its own in any file", async () => {
    for (const evalCase of [
      worktreeCase,
      "evals/cases/finish-build/follows-reworded-text",
    ]) {
      const workspace = await copyOfLaidCase(evalCase);
      const named = execFileSync(
        "grep",
        [
          "-rhoE",
          `${dirname(workspace)}/scorpion-[a-z-]+-[A-Za-z0-9]{6}`,
          workspace,
        ],
        { encoding: "utf8" },
      );
      assert.deepEqual([...new Set(named.trim().split("\n"))], [workspace]);
    }
  });

  test("shows no change another one's commands, commits or pushes made", async () => {
    const [changed, existing] = await Promise.all([
      copyOfLaidCase(worktreeCase),
      copyOfLaidCase(worktreeCase),
    ]);
    const laid = await readFile(join(changed, guide), "utf8");
    await writeFile(join(changed, guide), "changed\n");
    git(changed, "commit", "--quiet", "-am", "Change the guide");
    git(changed, "push", "--quiet", "origin", "HEAD:refs/heads/changed");
    await writeFile(join(changed, worktree, guide), "changed there\n");
    git(join(changed, worktree), "commit", "--quiet", "-am", "Change it there");
    git(changed, "worktree", "remove", worktree);

    for (const other of [existing, await copyOfLaidCase(worktreeCase)]) {
      assert.equal(await readFile(join(other, guide), "utf8"), laid);
      assert.equal(git(other, "status", "--porcelain"), "");
      assert.equal(git(other, "ls-remote", "origin", "changed"), "");
      assert.equal(git(join(other, worktree), "status", "--porcelain"), "");
      assert.equal(await readFile(join(other, worktree, guide), "utf8"), laid);
    }
  });

  test("keeps the ages and modes its scaffold gave its files", async () => {
    const workspace = await copyOfLaidCase(worktreeCase);
    const old = await stat(join(workspace, "bin/temp/scorpion-clone-Zt81aB"));
    assert.ok(Date.now() - old.mtimeMs > 24 * 60 * 60 * 1000);
    execFileSync(join(workspace, "bin/record-left"), { env: cleanEnv() });
  });

  test("lasts as long as the test that asked for it, whichever test the scaffold ran for", {
    concurrency: true,
  }, async (t) => {
    const evalCase = "evals/cases/clean-up/tidies-the-merged-branch-it-is-on";
    const workspaces: string[] = [];
    const first = t.test("asks first", async () => {
      workspaces.push(await copyOfLaidCase(evalCase));
    });
    const second = t.test("asks while the scaffold runs", async () => {
      const workspace = await copyOfLaidCase(evalCase);
      workspaces.push(workspace);
      await first;
      assert.ok(existsSync(workspace));
    });
    await Promise.all([first, second]);
    assert.equal(workspaces.length, 2);
    assert.deepEqual(workspaces.filter(existsSync), []);
  });
});
