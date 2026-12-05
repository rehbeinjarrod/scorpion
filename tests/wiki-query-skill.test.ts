import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

// Spec #1, stories 23a, 24a, 25a and 26a: what the query skill and the wiki
// rules say about answering from the wiki, pinned in place. An agent
// following them (the b rows) needs an eval.
describe("the wiki-query skill and the rules' Query section", () => {
  const skill = () => read(".claude/skills/wiki-query/SKILL.md");
  const rules = () => read("docs/research/AGENTS.md");
  const query = () => section(rules(), "### Query");
  // The titles of the skill's numbered steps, in order.
  const headings = () =>
    [...skill().matchAll(/^## \d\. (.+)$/gm)].map(([, title]) => title);

  // Story 23a.
  test("a query reads the index, then searches with the folder named, then reads pages", () => {
    const steps = headings();
    const positions = ["Read the index", "Search", "Read and answer"].map((s) =>
      steps.indexOf(s),
    );

    assert.ok(
      positions.every((i) => i !== -1),
      `the query skill is missing a step: ${steps.join(", ")}`,
    );
    assert.deepEqual(
      [...positions].sort((a, b) => a - b),
      positions,
      "the query skill's steps are out of order",
    );
    assert.match(
      section(skill(), "## 2. Read the index"),
      /Read `docs\/research\/index\.md`\./,
    );
    assert.match(
      section(skill(), "## 3. Search"),
      /Search the wiki with its path named explicitly, as the rules' Query section shows/,
    );
    assert.match(
      section(skill(), "## 4. Read and answer"),
      /Read every page from steps 2 and 3/,
    );
  });

  // Story 23a: the rules are the authority the skill defers to.
  test("the wiki rules say a query reads the index, searches the named folder, then reads pages", () => {
    const text = query();
    const steps = [
      /^1\. Read `index\.md`\.$/m,
      /^2\. Search the wiki with its path named explicitly, as in `grep -rn term docs\/research`\./m,
      /^3\. Read the pages, then answer/m,
    ];

    for (const step of steps) assert.match(text, step);
  });

  // Story 24a.
  test("every answer links the pages it used", () => {
    const answer = section(skill(), "## 4. Read and answer");

    assert.match(skill(), /^description: .*with a link to every page used\.$/m);
    assert.match(
      answer,
      /Answer from those pages, linking every page used by its path from the repo root/,
    );
    assert.match(
      answer,
      /Done when every claim in the answer traces to a linked page\./,
    );
    assert.match(query(), /answer with links to every page used\./);
  });

  // Story 25a.
  test("a combining answer is filed as an answer page only with the operator's agreement", () => {
    const offer = section(skill(), "## 5. Offer to file it");

    assert.match(
      offer,
      /When the answer combines or compares two or more pages, offer to file it as an `answer` page, and file it only when the operator agrees\./,
    );
    assert.match(offer, /Only the operator answers this offer\./);
    assert.match(
      offer,
      /Without the operator's yes, file nothing: the answer stays in the conversation/,
    );
    assert.match(offer, /with `kind: answer`/);
    assert.match(offer, /Every other answer stays in the conversation\./);
  });

  // Story 25a: the rules are the authority the skill defers to.
  test("the wiki rules say a combining answer is filed only if the operator agrees", () => {
    assert.match(
      query(),
      /When an answer combines or compares two or more pages, offer to file it as an `answer` page in the PARA folder of the work it serves\. File it only if the operator agrees; otherwise the answer stays in the conversation\./,
    );
  });

  // Story 26a.
  test("a query logs only when it files a page or finds nothing", () => {
    const gap = section(skill(), "## 6. Log a gap");

    assert.match(
      section(skill(), "## 5. Offer to file it"),
      /Append a `query` log entry titled after the answer/,
    );
    assert.match(
      gap,
      /When neither the index nor the search found anything that bears on the question, append a `query` log entry titled after the question/,
    );
    assert.match(gap, /Otherwise a query that filed nothing logs nothing\./);
  });

  // Story 26a: the rules are the authority the skill defers to.
  test("the wiki rules say a query is logged only when it files a page or both lookups came up empty", () => {
    assert.match(
      query(),
      /Log a query only when it files a page, or when the index and the search both came up empty\./,
    );
  });
});
