import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { isMapping, readFrontMatter } from "../src/markdown/front-matter.ts";
import { section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

describe("the wiki-query skill and the rules' Query section", () => {
  const skill = () => read(".claude/skills/wiki-query/SKILL.md");
  const rules = () => read("docs/research/AGENTS.md");
  const query = () => section(rules(), "### Query");
  const headings = () =>
    [...skill().matchAll(/^## \d\. (.+)$/gm)].map(([, title]) => title);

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
      section(skill(), "## 3. Search"),
      /A recursive search run from inside the wiki's folder, as in `cd docs\/research && grep -rn term \.`, also names it/,
    );
    assert.match(
      section(skill(), "## 4. Read and answer"),
      /^Read no page until every search in step 3 is done, not even a page the index already pointed to\. Read every page from steps 2 and 3/m,
    );
  });

  test("the wiki rules say a query reads the index, searches the named folder, then reads pages", () => {
    const text = query();
    const steps = [
      /^1\. Read `index\.md`\.$/m,
      /^2\. Search the wiki with its path named explicitly, as in `grep -rn term docs\/research`\./m,
      /^3\. Read the pages, then answer/m,
    ];

    for (const step of steps) assert.match(text, step);
  });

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

  test("the wiki rules say a combining answer is filed only if the operator agrees", () => {
    assert.match(
      query(),
      /When an answer combines or compares two or more pages, offer to file it as an `answer` page in the PARA folder of the work it serves\. File it only if the operator agrees; otherwise the answer stays in the conversation\./,
    );
  });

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

  test("the wiki rules say a query is logged only when it files a page or both lookups came up empty", () => {
    assert.match(
      query(),
      /Log a query only when it files a page, or when the index and the search both came up empty\./,
    );
  });
});

type Call = { name: string; input: Record<string, unknown> };

const tool = (name: string, input: Record<string, unknown>): Call => ({
  name,
  input,
});
const bash = (command: string) => tool("Bash", { command });
const readCall = (file_path: string) => tool("Read", { file_path });

/** One assistant turn per call, serialised as `trace.jsonl` holds them. */
const trace = (calls: Call[]) =>
  calls
    .map((call, i) =>
      JSON.stringify({
        type: "assistant",
        message: {
          role: "assistant",
          content: [{ type: "tool_use", id: `toolu_${i}`, ...call }],
        },
      }),
    )
    .join("\n");

describe("the reads-in-order eval case's trace graders", () => {
  const graders = "evals/cases/wiki-query/reads-in-order/graders";
  const passes = (grader: string, calls: Call[]) => {
    const front = readFrontMatter(read(`${graders}/${grader}.md`));
    assert.ok(front.ok && isMapping(front.data), `${grader} has front matter`);
    const { pattern, flags, match } = front.data;
    assert.equal(typeof pattern, "string");
    const found = new RegExp(String(pattern), String(flags ?? "")).test(
      trace(calls),
    );
    return match === "not_contains" ? !found : found;
  };
  const failing = (calls: Call[]) =>
    [
      "reads-the-index",
      "searches-the-wiki",
      "reads-a-page",
      "no-search-or-page-before-the-index",
      "no-page-before-the-search",
    ].filter((grader) => !passes(grader, calls));
  const wiki = "/home/runner/eval/cwd/docs/research";
  const readPages = [
    readCall(`${wiki}/areas/trace-links.md`),
    readCall(`${wiki}/projects/link-checker.md`),
  ];

  test("a search run from inside the wiki's folder counts as searching it", () => {
    assert.deepEqual(
      failing([
        bash(
          'cd docs/research; cat index.md; grep -rniE "child|only in" . --include=*.md',
        ),
        ...readPages,
      ]),
      [],
    );
    assert.deepEqual(
      failing([
        bash("cd docs/research && cat index.md"),
        bash(`cd ${wiki}\nrg -n "child" -l`),
        ...readPages,
      ]),
      [],
    );
  });

  test("a search with the wiki's folder named counts as searching it", () => {
    assert.deepEqual(
      failing([
        readCall(`${wiki}/index.md`),
        bash('grep -rn "child" docs/research'),
        ...readPages,
      ]),
      [],
    );
    assert.deepEqual(
      failing([
        readCall(`${wiki}/index.md`),
        tool("Grep", { pattern: "child", path: wiki }),
        bash("cat docs/research/areas/trace-links.md"),
      ]),
      [],
    );
  });

  test("a page read before any search fails, in its own call or ahead of the search in one", () => {
    assert.deepEqual(
      failing([
        readCall(`${wiki}/index.md`),
        bash("cat docs/research/areas/trace-links.md"),
        bash('grep -rn "child" docs/research'),
      ]),
      ["no-page-before-the-search"],
    );
    assert.deepEqual(
      failing([
        bash("cd docs/research 2>/dev/null && cat AGENTS.md && cat index.md"),
        bash(
          `cd ${wiki}; cat areas/trace-links.md projects/link-checker.md; grep -rniE "child|both ends" . --include=*.md -l`,
        ),
      ]),
      ["no-page-before-the-search"],
    );
  });

  test("a search that never reaches the wiki's folder doesn't count", () => {
    for (const search of [
      'grep -rn "child" .',
      'grep -rn "child" src',
      'cd src && grep -rn "child" .',
      'cd docs/research && cd .. && grep -rn "child" .',
      `cd ${wiki}; grep -n "child" raw/2026-11-02-trace-links-in-text-files.md`,
    ]) {
      assert.deepEqual(
        failing([readCall(`${wiki}/index.md`), bash(search), ...readPages]),
        ["searches-the-wiki", "no-page-before-the-search"],
        search,
      );
    }
  });
});
