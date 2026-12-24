import assert from "node:assert/strict";
import { test } from "node:test";
import { uncovered } from "../src/coverage/report.ts";

const link = { from: "specs/one.md", to: "reqs/a.md", reviewed: 0 };

test("lists a requirement no spec traces to", () => {
  assert.deepEqual(uncovered(["reqs/b.md"], [link]), ["reqs/b.md"]);
});

test("leaves out a requirement a spec traces to", () => {
  assert.deepEqual(uncovered(["reqs/a.md"], [link]), []);
});

test("lists uncovered requirements in order", () => {
  assert.deepEqual(uncovered(["reqs/c.md", "reqs/b.md"], []), [
    "reqs/b.md",
    "reqs/c.md",
  ]);
});
