import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLinks } from "../src/links/check.ts";

const changedAt = new Map([
  ["reqs/a.md", 5],
  ["reqs/b.md", 10],
]);

test("names each link whose target doesn't exist, with its file", () => {
  assert.deepEqual(
    checkLinks([{ from: "reqs/a.md", to: "reqs/gone.md", reviewed: 0 }], changedAt),
    [{ kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" }],
  );
});

test("reports a link as suspect once its parent changes after its last review", () => {
  assert.deepEqual(
    checkLinks([{ from: "reqs/a.md", to: "reqs/b.md", reviewed: 7 }], changedAt),
    [{ kind: "suspect", from: "reqs/a.md", to: "reqs/b.md" }],
  );
});

test("leaves out a link whose parent hasn't changed since its last review", () => {
  assert.deepEqual(
    checkLinks([{ from: "reqs/b.md", to: "reqs/a.md", reviewed: 7 }], changedAt),
    [],
  );
});

test("reports a link from a requirement to itself", () => {
  assert.deepEqual(
    checkLinks([{ from: "reqs/a.md", to: "reqs/a.md", reviewed: 7 }], changedAt),
    [{ kind: "self", from: "reqs/a.md", to: "reqs/a.md" }],
  );
});

test("reports a self-link even when its target is missing", () => {
  assert.deepEqual(
    checkLinks([{ from: "reqs/gone.md", to: "reqs/gone.md", reviewed: 7 }], changedAt),
    [{ kind: "self", from: "reqs/gone.md", to: "reqs/gone.md" }],
  );
});
