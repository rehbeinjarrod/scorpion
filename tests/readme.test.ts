import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

describe("README", () => {
  test("states that the repo takes no outside contributions, and where to report a security problem", async () => {
    const readme = await readFile(join(repoRoot, "README.md"), "utf8");
    assert.ok(
      readme.includes(
        "This repo doesn't take outside contributions: issues and pull requests are limited to collaborators. Report a security problem through GitHub's private vulnerability reporting.",
      ),
    );
  });
});
