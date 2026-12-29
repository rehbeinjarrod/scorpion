import assert from "node:assert/strict";
import { test } from "node:test";
import { brokenLinks } from "../src/links/broken.ts";

test("names each link whose target doesn't exist, with its file", () => {
  assert.deepEqual(
    brokenLinks(
      [{ from: "reqs/a.md", to: "reqs/gone.md", reviewed: 0 }],
      new Map([["reqs/a.md", 5]]),
    ),
    [{ kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" }],
  );
});
