import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const casesFolder = join(repoRoot, "evals", "cases");
const gitRepoCases = readdirSync(casesFolder, { recursive: true })
  .map(String)
  .filter((path) => path.endsWith("/scaffold.sh"))
  .filter((path) =>
    /\bgit init\b/.test(readFileSync(join(casesFolder, path), "utf8")),
  )
  .map((path) => path.replace(/\/scaffold\.sh$/, ""));

test("some eval case's scaffold makes its workspace a git repo", () => {
  assert.notDeepEqual(gitRepoCases, []);
});

describe("an eval case's scaffold that makes its workspace a git repo", () => {
  for (const evalCase of gitRepoCases) {
    test(`${evalCase} keeps the sandbox's dotfiles out of git, but commits its own .gitignore`, async () => {
      const workspace = await makeTempFolder("scaffold");
      execFileSync("bash", [join(casesFolder, evalCase, "scaffold.sh")], {
        cwd: workspace,
        env: cleanEnv(),
        stdio: "ignore",
      });
      // The sandbox lays these once the scaffold has run.
      await mkdir(join(workspace, ".claude"));
      await writeFile(join(workspace, ".claude", "settings.json"), "{}");
      await writeFile(join(workspace, ".bashrc"), "");
      await writeFile(join(workspace, ".mcp.json"), "{}");

      assert.equal(git(workspace, "status", "--porcelain"), "");
      assert.ok(git(workspace, "ls-files").split("\n").includes(".gitignore"));
    });
  }
});
