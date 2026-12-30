import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLinks } from "../src/links/check.ts";

const changedOn = new Map([
  ["reqs/a.md", "2026-12-01"],
  ["reqs/b.md", "2026-12-10"],
]);

test("names each link whose target doesn't exist, with its file", () => {
  assert.deepEqual(
    checkLinks(
      [{ from: "reqs/a.md", to: "reqs/gone.md", reviewed: "2026-12-05" }],
      changedOn,
    ),
    [{ kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" }],
  );
});

test("reports a link as suspect once its parent changes after its last review", () => {
  assert.deepEqual(
    checkLinks(
      [{ from: "reqs/a.md", to: "reqs/b.md", reviewed: "2026-12-05" }],
      changedOn,
    ),
    [
      {
        kind: "suspect",
        from: "reqs/a.md",
        to: "reqs/b.md",
        changed: "2026-12-10",
      },
    ],
  );
});

test("leaves out a link whose parent hasn't changed since its last review", () => {
  assert.deepEqual(
    checkLinks(
      [{ from: "reqs/b.md", to: "reqs/a.md", reviewed: "2026-12-05" }],
      changedOn,
    ),
    [],
  );
});

test("reports a link with no review date", () => {
  assert.deepEqual(
    checkLinks([{ from: "reqs/a.md", to: "reqs/b.md" }], changedOn),
    [{ kind: "undated", from: "reqs/a.md", to: "reqs/b.md" }],
  );
});
