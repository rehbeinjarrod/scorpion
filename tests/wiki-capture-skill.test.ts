import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

describe("the wiki-capture skill", () => {
  const skill = () => read(".claude/skills/wiki-capture/SKILL.md");
  const sourceBullet = (label: string) =>
    bullet(skill(), "## 2. Put the source in raw/", label);

  test("a URL is captured as a clipping of the page's text, fetched unprocessed, with its url", () => {
    const url = sourceBullet("URL");

    assert.ok(url, "the capture skill has no URL branch");
    assert.match(
      url,
      /a clipping holds a page's own text, never a summary of it\./,
    );
    assert.match(
      url,
      /fetch the page in a way that returns its text unprocessed/i,
    );
    assert.match(url, /`type: clipping` with `url` set to the address/);
  });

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

  test("pasted text is written as given, asking where it came from when nobody said", () => {
    const pasted = sourceBullet("Pasted text");

    assert.ok(pasted, "the capture skill has no pasted-text branch");
    assert.match(pasted, /written as given/);
    assert.match(pasted, /Ask where it came from/);
    assert.match(pasted, /a clipping with its `url`/);
  });

  test("the capture skill says a file already in raw/ keeps a name that fits the pattern, whatever its date", () => {
    const step = section(skill(), "## 2. Put the source in raw/");
    const uncaptured = sourceBullet("Uncaptured source");

    assert.match(
      step,
      /A source that capture writes, or moves in from outside `raw\/`, is dated today\./,
    );
    assert.match(
      uncaptured,
      /A file is misnamed only when its name doesn't fit the pattern `YYYY-MM-DD-kebab-title\.md`, whatever its title words\./,
    );
    assert.match(
      uncaptured,
      /A name that fits keeps its date, even one before today, such as the day Web Clipper clipped it\./,
    );
    assert.doesNotMatch(step, /A new source is named [^.]*, dated today\./);
  });

  test("the rules file dates a source capture writes by its capture, and keeps a fitting name's date", () => {
    const rules = read("docs/research/AGENTS.md");

    assert.doesNotMatch(
      rules,
      /Name it `raw\/YYYY-MM-DD-kebab-title\.md`, dated the day it was captured\./,
    );
    assert.match(
      rules,
      /a source that capture writes is dated the day it was captured, and a file already in `raw\/` whose name fits keeps its date, such as a Web Clipper file dated the day it was clipped\./,
    );
  });

  test("capture appends a source entry linking the source to the log", () => {
    const log = section(skill(), "## 4. Log it, last");

    assert.ok(log, "the capture skill has no log step");
    assert.match(
      skill(),
      /It registers a source: it gets source front matter, a line under "Sources awaiting ingest" in the index, and a `source` log entry\./,
    );
    assert.match(log, /Append a `source` entry to `docs\/research\/log\.md`/);
    assert.match(log, /## \[YYYY-MM-DD\] source \| Title/);
    assert.match(
      log,
      /- \*\*Source\*\*: \[Title\]\(raw\/YYYY-MM-DD-kebab-title\.md\)/,
    );
  });
});
