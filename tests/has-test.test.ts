import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { hasTest } from "./helpers/has-test.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

test("hasTest answers for the file as it is now, after it was looked up and changed", async () => {
  const path = join(await makeTempFolder("has-test"), "a.test.ts");
  await writeFile(path, 'test("old", () => {});\n');
  assert.deepEqual([hasTest(path, "old"), hasTest(path, "new")], [true, false]);
  await writeFile(path, 'test("new", () => {});\n');
  assert.deepEqual([hasTest(path, "old"), hasTest(path, "new")], [false, true]);
});
