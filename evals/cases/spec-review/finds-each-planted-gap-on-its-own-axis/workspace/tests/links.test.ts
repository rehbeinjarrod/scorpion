import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLinks } from "../src/links/check.ts";

test("reports a link as suspect once its parent changes after its last review", () => {
  assert.deepEqual(
    checkLinks(
      [{ from: "reqs/a.md", to: "reqs/b.md", reviewed: 7 }],
      new Map([["reqs/b.md", 10]]),
    ),
    [{ kind: "suspect", from: "reqs/a.md", to: "reqs/b.md" }],
  );
});

test("reports a requirement holding too many links, with their number", () => {
  const targets = Array.from({ length: 12 }, (_, i) => `reqs/p${i}.md`);
  const links = [
    ...targets.map((to) => ({ from: "reqs/busy.md", to, reviewed: 7 })),
    { from: "reqs/calm.md", to: "reqs/p0.md", reviewed: 7 },
  ];
  assert.deepEqual(
    checkLinks(links, new Map(targets.map((to) => [to, 10]))).filter(
      (finding) => finding.kind === "overloaded",
    ),
    [{ kind: "overloaded", from: "reqs/busy.md", links: 12 }],
  );
});
