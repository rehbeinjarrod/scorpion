import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const guide = await readFile(
  new URL("../docs/guides/reviewing-links.md", import.meta.url),
  "utf8",
);

test("the guide says to write for a reader new to the tree", () => {
  assert.match(guide, /words a person who has never seen the tree/);
});

test("the guide says to suggest the requirement a broken link meant", () => {
  assert.match(guide, /suggest the requirement it most likely meant/);
});
