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

test("says so when no link needs a look", () => {
  assert.equal(formatReport([]), "No links need a look.\n");
});

test("gives the date a suspect link's parent changed", () => {
  assert.match(
    formatReport([
      {
        kind: "suspect",
        from: "reqs/a.md",
        to: "reqs/b.md",
        changed: "2026-12-10",
      },
    ]),
    /^reqs\/a\.md -> reqs\/b\.md: changed on 2026-12-10\n/,
  );
});
