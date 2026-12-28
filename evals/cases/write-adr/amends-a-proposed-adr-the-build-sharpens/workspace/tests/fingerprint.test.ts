import assert from "node:assert/strict";
import { test } from "node:test";
import { fingerprint, isSuspect } from "../src/links/fingerprint.ts";

const parent = "---\nstatus: draft\n---\n\n# A broken link is reported\n";

test("a link isn't suspect while its parent is as it was reviewed", () => {
  assert.equal(isSuspect(fingerprint(parent), parent), false);
});

test("a link is suspect once its parent's text changes", () => {
  const changed = parent.replace("reported", "listed");
  assert.equal(isSuspect(fingerprint(parent), changed), true);
});
