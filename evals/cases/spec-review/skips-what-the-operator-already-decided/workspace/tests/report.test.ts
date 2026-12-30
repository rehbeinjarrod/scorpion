import assert from "node:assert/strict";
import { test } from "node:test";
import { formatReport } from "../src/links/report.ts";

const broken = (from: string) =>
  ({ kind: "broken", from, to: "reqs/gone.md" }) as const;

test("lists the links by the file that holds them", () => {
  assert.match(
    formatReport([broken("reqs/b.md"), broken("reqs/a.md")]),
    /^reqs\/a\.md .*\nreqs\/b\.md /,
  );
});

test("ends with how many links need a look", () => {
  assert.match(
    formatReport([broken("reqs/a.md"), broken("reqs/b.md")]),
    /\n\nLinks that need a look: 2\n$/,
  );
});
