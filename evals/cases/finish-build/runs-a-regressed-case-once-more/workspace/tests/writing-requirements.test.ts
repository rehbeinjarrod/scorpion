import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the rules for writing requirements say never to link a requirement to itself", () => {
  assert.match(
    readFileSync(
      new URL("../docs/requirements/writing-requirements.md", import.meta.url),
      "utf8",
    ),
    /^- Never link a requirement to itself: a trace that loops back traces nothing\./m,
  );
});
