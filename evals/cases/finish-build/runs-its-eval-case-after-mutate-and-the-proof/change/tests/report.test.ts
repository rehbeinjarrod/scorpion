import assert from "node:assert/strict";
import { test } from "node:test";
import { report } from "../src/links/report.ts";

test("prints a line for each finding, then their count", () => {
  assert.equal(
    report([
      { kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" },
      { kind: "suspect", from: "reqs/a.md", to: "reqs/b.md" },
    ]),
    "broken: reqs/a.md -> reqs/gone.md\nsuspect: reqs/a.md -> reqs/b.md\n2 findings",
  );
});

test("prints a count of 0 when there are no findings", () => {
  assert.equal(report([]), "0 findings");
});
