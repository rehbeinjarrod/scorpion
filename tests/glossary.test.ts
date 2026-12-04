import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

function git(...args: string[]) {
  return spawnSync("git", args, { cwd: repoRoot, encoding: "utf8" });
}

describe("glossary", () => {
  // The vocabulary must be the same in every clone, so it can't share the
  // research wiki's local-only fate.
  test("CONTEXT.md exists, git tracks it and doesn't ignore it", () => {
    assert.ok(
      existsSync(join(repoRoot, "CONTEXT.md")),
      "CONTEXT.md is missing",
    );
    assert.equal(
      git("ls-files", "--error-unmatch", "CONTEXT.md").status,
      0,
      "git doesn't track CONTEXT.md",
    );
    const ignored = git("check-ignore", "--no-index", "--quiet", "CONTEXT.md");
    assert.equal(ignored.status, 1, `git check-ignore: ${ignored.status}`);
  });
});
