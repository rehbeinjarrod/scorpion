import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(
    join(repoRoot, ".claude/skills/classify-stories/SKILL.md"),
    "utf8",
  );
const section = (heading: string) => markdownSection(skill(), heading);

describe("the classify-stories core", () => {
  test("it is model-invocable and hidden from the operator's menu", () => {
    const frontMatter = parse(skill().split(/^---$/m)[1] ?? "");

    assert.equal(frontMatter.name, "classify-stories");
    assert.equal(frontMatter["user-invocable"], false);
    assert.notEqual(frontMatter["disable-model-invocation"], true);
  });

  test("it takes a landed spec's path or a spec issue's body", () => {
    const [intro = ""] = skill().split("\n## Classifying a story\n");

    assert.match(
      intro,
      /^- \*\*The spec\*\*: a landed spec's path, `docs\/specs\/<slug>\.md`, or a spec issue's body\.$/m,
    );
  });

  test("it hands back one entry per story or part, with its story, part, class and clause", () => {
    const entries = section("## The entries");

    assert.match(
      entries,
      /^Hand back one entry per story, in story order, or one per part of a split story/m,
    );
    for (const field of [
      /^- `story`: the story's number\.$/m,
      /^- `part`: the part's letter, or `null` for a story not split\.$/m,
      /^- `class`: `done`, `test`, `enforcer` or `eval-only`\.$/m,
      /^- `clause`: the number of the clause that decides it, `0` to `4`\.$/m,
    ])
      assert.match(entries, field);
  });

  test("it writes the entries as one JSON array to the file its caller names", () => {
    assert.match(
      section("## The entries"),
      /^With an entries file named, write the entries there as one JSON array and nothing else, and say the path\. Otherwise give them as one JSON array in your reply\./m,
    );
  });
});

describe("the review-ledger core's call to classify-stories", () => {
  const reviewLedger = () =>
    readFileSync(
      join(repoRoot, ".claude/skills/review-ledger/SKILL.md"),
      "utf8",
    );

  test("it classes a row again by calling classify-stories by its bare name", () => {
    const judge = markdownSection(reviewLedger(), "## 2. Judge each row");

    assert.match(
      judge,
      /^- \*\*Its class\*\*: call the `classify-stories` skill with the Skill tool, giving it the landed spec and the diff,/m,
    );
    assert.doesNotMatch(reviewLedger(), /Classifying a story/);
  });
});
