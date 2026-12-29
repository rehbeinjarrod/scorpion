import assert from "node:assert/strict";
import { test } from "node:test";
import { summarise } from "../src/links/summary.ts";

test("counts the broken and the suspect links", () => {
  assert.match(
    summarise([
      { kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" },
      { kind: "suspect", from: "reqs/a.md", to: "reqs/b.md" },
      { kind: "broken", from: "reqs/a.md", to: "reqs/lost.md" },
    ]),
    /^2 broken and 1 suspect in /,
  );
});

test("names each file once, in order", () => {
  assert.match(
    summarise([
      { kind: "broken", from: "reqs/b.md", to: "reqs/gone.md" },
      { kind: "broken", from: "reqs/c.md", to: "reqs/gone.md" },
      { kind: "suspect", from: "reqs/a.md", to: "reqs/b.md" },
      { kind: "suspect", from: "reqs/b.md", to: "reqs/c.md" },
    ]),
    / in reqs\/a\.md\W*reqs\/b\.md\W*reqs\/c\.md\.$/,
  );
});

test("says so when no link is broken or suspect", () => {
  assert.equal(summarise([]), "No broken or suspect links.");
});
