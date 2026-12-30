import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const guide = await readFile(
  new URL("../docs/guides/writing-links.md", import.meta.url),
  "utf8",
);

test("the guide says to give each link its review date", () => {
  assert.match(guide, /Give each link the date it was last reviewed/);
});
