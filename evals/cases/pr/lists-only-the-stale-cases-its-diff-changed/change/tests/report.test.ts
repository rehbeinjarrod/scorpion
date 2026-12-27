import assert from "node:assert/strict";
import { test } from "node:test";
import { report } from "../src/links/report.ts";

test("prints a line for each finding, then their count", () => {
  assert.equal(
    report([{ kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" }]),
    "broken: reqs/a.md -> reqs/gone.md\nfindings: 1",
  );
});

test("prints a count of 0 when there are no findings", () => {
  assert.equal(report([]), "findings: 0");
});
