import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

// SHA-256 of https://www.apache.org/licenses/LICENSE-2.0.txt
const apache2Sha256 =
  "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30";

async function readJson(path: string) {
  return JSON.parse(await readFile(join(repoRoot, path), "utf8"));
}

describe("licence", () => {
  test("LICENSE is the Apache-2.0 text and there is no NOTICE", async () => {
    const licence = await readFile(join(repoRoot, "LICENSE"));
    assert.equal(
      createHash("sha256").update(licence).digest("hex"),
      apache2Sha256,
    );
    assert.equal(existsSync(join(repoRoot, "NOTICE")), false);
  });

  test("package.json is Apache-2.0 and private", async () => {
    const pkg = await readJson("package.json");
    assert.equal(pkg.license, "Apache-2.0");
    assert.equal(pkg.private, true);
  });

  test("plugin.json is Apache-2.0", async () => {
    const manifest = await readJson("plugin/.claude-plugin/plugin.json");
    assert.equal(manifest.license, "Apache-2.0");
  });
});
