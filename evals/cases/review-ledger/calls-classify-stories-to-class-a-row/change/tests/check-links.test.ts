import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("the link checker passes every requirement in this repo", () => {
  const { status, stdout } = spawnSync(
    process.execPath,
    ["scripts/check-links.ts"],
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      encoding: "utf8",
      env: { ...process.env, NODE_V8_COVERAGE: "" },
    },
  );

  assert.equal(status, 0, stdout);
});
