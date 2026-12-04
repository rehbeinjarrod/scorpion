import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

function git(...args: string[]) {
  return spawnSync("git", args, { cwd: repoRoot, encoding: "utf8" });
}

describe("committed docs", () => {
  // The glossary and the wiki's rules must be the same in every clone, so
  // neither can share the research wiki's local-only fate.
  for (const path of ["CONTEXT.md", "docs/research/AGENTS.md"]) {
    test(`${path} exists, git tracks it and doesn't ignore it`, () => {
      assert.ok(existsSync(join(repoRoot, path)), `${path} is missing`);
      assert.equal(
        git("ls-files", "--error-unmatch", path).status,
        0,
        `git doesn't track ${path}`,
      );
      const ignored = git("check-ignore", "--no-index", "--quiet", path);
      assert.equal(ignored.status, 1, `git check-ignore: ${ignored.status}`);
    });
  }

  test("the root AGENTS.md says research output is a report to capture, then ingest, by the wiki's rules", () => {
    const agents = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");
    const rule = agents
      .split("\n")
      .find((line) => /research output is a report/i.test(line));

    assert.ok(rule, "AGENTS.md has no line saying research output is a report");
    assert.match(rule, /capture it, then ingest it/i);
    assert.match(rule, /\]\(docs\/research\/AGENTS\.md\)/);
  });
});
