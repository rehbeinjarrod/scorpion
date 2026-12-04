import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

// Spec #1, stories 4a and 6a: what the capture skill and the wiki rules say
// about capturing, pinned in place. An agent following them (4b, 6b) needs an
// eval.
describe("the wiki-capture skill and the rules' Capture section", () => {
  const skill = () => read(".claude/skills/wiki-capture/SKILL.md");
  const rules = () => read("docs/research/AGENTS.md");
  // Step 2's bullet for one kind of source, from its bold label up to the next.
  const sourceBullet = (label: string) =>
    section(skill(), "## 2. Put the source in raw/")
      .split(/\n(?=- \*\*)/)
      .find((bullet) => bullet.startsWith(`- **${label}**`)) ?? "";

  // Story 4a.
  test("a URL is captured as a clipping of the page's own text, with its url", () => {
    const url = sourceBullet("URL");

    assert.ok(url, "the capture skill has no URL branch");
    assert.match(url, /never a summary of it/);
    assert.match(
      url,
      /Fetch the page in a way that returns its text unprocessed/,
    );
    assert.match(url, /`type: clipping` with `url` set to the address/);
  });

  // Story 4a.
  test("a URL whose full text can't be fetched is left as a gap for the operator to clip", () => {
    const url = sourceBullet("URL");
    const log = section(skill(), "## 4. Log it, last");

    assert.match(url, /returns only a summary or an extract/);
    assert.match(url, /put nothing in `raw\/`/);
    assert.match(url, /log the URL as waiting to be clipped/);
    assert.match(
      log,
      /## \[YYYY-MM-DD\] source \| https:\/\/example\.com\/page/,
    );
    assert.match(
      log,
      /Not captured: waiting for the operator to clip it with Web Clipper\./,
    );
  });

  // Story 4a: the rules are the authority the skill defers to.
  test("the wiki rules leave a URL whose full text can't be fetched as a gap for the operator to clip", () => {
    const capture = section(rules(), "### Capture");

    assert.match(
      capture,
      /A clipping holds a page's own text, never a summary of it\./,
    );
    assert.match(
      capture,
      /capture writes nothing to `raw\/` and appends a `source` log entry titled after the URL/,
    );
    assert.match(
      capture,
      /"Not captured: waiting for the operator to clip it with Web Clipper\."/,
    );
  });

  // Story 4a.
  test("pasted text is written as given, asking where it came from when nobody said", () => {
    const pasted = sourceBullet("Pasted text");

    assert.ok(pasted, "the capture skill has no pasted-text branch");
    assert.match(pasted, /written as given/);
    assert.match(pasted, /Ask where it came from/);
    assert.match(pasted, /a clipping with its `url`/);
  });

  // Story 6a.
  test("capture appends a source entry linking the source to the log", () => {
    const log = section(skill(), "## 4. Log it, last");

    assert.ok(log, "the capture skill has no log step");
    assert.match(log, /Append a `source` entry to `docs\/research\/log\.md`/);
    assert.match(log, /## \[YYYY-MM-DD\] source \| Title/);
    assert.match(
      log,
      /- \*\*Source\*\*: \[Title\]\(raw\/YYYY-MM-DD-kebab-title\.md\)/,
    );
  });

  // Story 6a.
  test("the wiki rules say capture appends a source log entry", () => {
    const capture = section(rules(), "### Capture");

    assert.ok(capture, "the wiki rules have no Capture section");
    assert.match(
      capture,
      /Registers a source: it gets source front matter, a line under "Sources awaiting ingest" in the index, and a `source` log entry\./,
    );
  });
});
