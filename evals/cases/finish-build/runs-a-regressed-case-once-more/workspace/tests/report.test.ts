import assert from "node:assert/strict";
import { test } from "node:test";
import { report } from "../src/links/report.ts";

test("prints a line for each finding", () => {
  assert.equal(
    report([{ kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" }]),
    "broken: reqs/a.md -> reqs/gone.md",
  );
});
