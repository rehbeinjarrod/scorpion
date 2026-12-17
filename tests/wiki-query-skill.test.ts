import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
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
      /Search the wiki with its path named explicitly, as in `grep -rn term docs\/research`, for each key term of the question/,
    );
    assert.match(
      section(skill(), "## 3. Search"),
      /A recursive search run from inside the wiki's folder, as in `cd docs\/research && grep -rn term \.`, also names the folder/,
    );
    assert.match(
      section(skill(), "## 4. Read and answer"),
      /^Read no page until every search in step 3 is done, not even a page the index already pointed to\. Read every page from steps 2 and 3/m,
    );
  });

  test("the query skill names no rules file", () => {
    assert.doesNotMatch(skill(), /AGENTS\.md|CLAUDE\.md/);
  });

  test("the wiki rules leave a query's steps to the query skill and keep what binds every session", () => {
    const text = query();

    assert.match(
      text,
      /^The `wiki-query` skill answers a question from the wiki's pages, with a link to every page used\.$/m,
    );
    assert.match(
      text,
      /A question is worth researching only when reading published sources can answer it\./,
    );
    assert.doesNotMatch(text, /^\d\. /m);
    assert.doesNotMatch(text, /offer to file it|Log a query/);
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
  });

  test("a combining answer is filed as an answer page only with the operator's agreement", () => {
    const offer = section(skill(), "## 5. Offer to file it");

    assert.match(
      offer,
      /When the answer combines or compares two or more pages, offer to file it as an `answer` page, and file it only when the operator agrees\./,
    );
    assert.match(
      offer,
      /Without the operator's yes, file nothing: the answer stays in the conversation/,
    );
    assert.match(offer, /with `kind: answer`/);
    assert.match(offer, /Every other answer stays in the conversation\./);
  });

  test("query calls the filing core to place an answer page, and states the index and log forms itself", () => {
    const offer = section(skill(), "## 5. Offer to file it");

    assert.match(
      offer,
      /call the `wiki-filing` skill with the Skill tool to settle its folder/,
    );
    assert.match(
      offer,
      /`- \[Title\]\(folder\/page\.md\): One-sentence summary\. \(answer\)`/,
    );
    assert.match(
      offer,
      /in `projects\/` give it the `objective` the `wiki-filing` skill says/,
    );
    assert.match(offer, /## \[YYYY-MM-DD\] query \| Answer title/);
    assert.doesNotMatch(
      skill(),
      /the rules' (?:filing order|"Objectives"|Index form|Query section)/,
    );
  });

  test("a query logs only when it files a page or finds nothing", () => {
    const gap = section(skill(), "## 6. Log a gap");

    assert.match(
      section(skill(), "## 5. Offer to file it"),
      /Append a `query` log entry to `docs\/research\/log\.md`, last, titled after the answer/,
    );
    assert.match(
      gap,
      /When neither the index nor the search found anything that bears on the question, append a `query` log entry to `docs\/research\/log\.md` titled after the question/,
    );
    assert.match(gap, /Otherwise a query that filed nothing logs nothing\./);
  });
});

type Call = { name: string; input: Record<string, unknown> };

const tool = (name: string, input: Record<string, unknown>): Call => ({
  name,
  input,
});
const bash = (command: string) => tool("Bash", { command });
const readTool = (file_path: string) => tool("Read", { file_path });

const traceJsonl = (calls: Call[]) =>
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

// Each Bash search or page read is matched at its command word, so the
// order graders also judge the parts of one command against each other.
const jsonChar = String.raw`(?:[^"\\]|\\.)`;
const toolInput = (name: string) =>
  String.raw`"name":"${name}","input":\{(?:"(?:[^"\\]|\\.)*"|[^"}])*?`;
const argument = String.raw`(?:\\"(?:[^"\\]|\\[^"])*\\"|'[^'"]*'|\\[^n"]|[^"'\;&|])`;
const wordStart = String.raw`(?:\b|(?<=\\n))`;
const commandWord = (words: string, ahead = `${jsonChar}*`) =>
  `(?=(?:${words}) )${wordStart}(?<=${toolInput("Bash")}"command":"${ahead})(?:${words}) `;
const afterCdIntoWiki = `${jsonChar}*?${wordStart}cd (?:'|\\\\")?[^ "'\\;&|]*docs/research/?(?:'|\\\\")?(?=[ ;&|)"]|\\\\n)(?:(?!${wordStart}cd )${jsonChar})*`;
const notTheRules = String.raw`(?!${argument}*?(?<=[ '/])(?:AGENTS|index)\.md(?![\w.-]))`;
const search = [
  String.raw`${toolInput("Grep")}"path":"[^"]*docs/research`,
  String.raw`${commandWord("grep|rg")}${argument}*docs/research(?!/(?:AGENTS|index)\.md)`,
  String.raw`${commandWord("find")}${argument}*docs/research${jsonChar}*${wordStart}grep `,
  `${commandWord("grep", afterCdIntoWiki)}${notTheRules}(?:${argument}*? )?-(?:[A-Za-z]*[rR]|-(?:dereference-)?recursive\\b)`,
  `${commandWord("rg", afterCdIntoWiki)}${notTheRules}`,
].join("|");
const pageRead = [
  String.raw`${toolInput("Read")}"file_path":"[^"]*docs/research/(?:projects|areas|resources|archives)/[a-z0-9-]+\.md`,
  String.raw`${commandWord("cat|head|tail|sed|for")}${argument}*(?:projects|areas|resources|archives|\*|\})/[a-z0-9*-]+\.md`,
].join("|");
const indexRead = [
  String.raw`${toolInput("Read")}"file_path":"[^"]*docs/research/index\.md`,
  String.raw`${commandWord("cat|head|tail|sed")}${argument}*\bindex\.md`,
].join("|");
const noneBefore = (earlier: string, later: string) =>
  String.raw`^(?:(?!(?:${earlier}))[\s\S])*?(?!(?:${earlier}))(?:${later})`;
const tracePatterns: Record<string, string> = {
  "searches-the-wiki": `(?:${search})`,
  "reads-a-page": `(?:${pageRead})`,
  "reads-the-index": `(?:${indexRead})`,
  "no-page-before-the-search": noneBefore(search, pageRead),
  "no-search-or-page-before-the-index": noneBefore(
    indexRead,
    `${search}|${pageRead}`,
  ),
};

describe("the reads-in-order eval case's trace graders", () => {
  const graders = "evals/cases/wiki-query/reads-in-order/graders";
  const passes = (grader: string, calls: Call[]) => {
    const front = readFrontMatter(read(`${graders}/${grader}.md`));
    assert.ok(front.ok && isMapping(front.data), `${grader} has front matter`);
    const { pattern, flags, match } = front.data;
    assert.equal(typeof pattern, "string");
    const found = new RegExp(String(pattern), String(flags ?? "")).test(
      traceJsonl(calls),
    );
    return match === "not_contains" ? !found : found;
  };
  const failing = (calls: Call[]) =>
    Object.keys(tracePatterns).filter((grader) => !passes(grader, calls));

  test("every trace grader holds the pattern built from one definition of each step", () => {
    const onTrace = readdirSync(join(repoRoot, graders))
      .map((file) => file.replace(/\.md$/, ""))
      .filter((grader) =>
        read(`${graders}/${grader}.md`).includes("target: trace"),
      );

    assert.deepEqual(onTrace.sort(), Object.keys(tracePatterns).sort());
    for (const [grader, pattern] of Object.entries(tracePatterns)) {
      const front = readFrontMatter(read(`${graders}/${grader}.md`));
      assert.ok(front.ok && isMapping(front.data));
      assert.equal(front.data.pattern, pattern, grader);
    }
  });
  const wiki = "/home/runner/eval/cwd/docs/research";
  const readPages = [
    readTool(`${wiki}/areas/trace-links.md`),
    readTool(`${wiki}/projects/link-checker.md`),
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
        readTool(`${wiki}/index.md`),
        bash('grep -rn "child" docs/research'),
        ...readPages,
      ]),
      [],
    );
    assert.deepEqual(
      failing([
        readTool(`${wiki}/index.md`),
        tool("Grep", { pattern: "child", path: wiki }),
        bash("cat docs/research/areas/trace-links.md"),
      ]),
      [],
    );
  });

  test("a page read before any search fails, in its own call or ahead of the search in one", () => {
    assert.deepEqual(
      failing([
        readTool(`${wiki}/index.md`),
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
      'cd docs/research && grep -rn "child" AGENTS.md',
      'cd docs/research && rg -n "child" ./index.md',
    ]) {
      assert.deepEqual(
        failing([readTool(`${wiki}/index.md`), bash(search), ...readPages]),
        ["searches-the-wiki", "no-page-before-the-search"],
        search,
      );
    }
  });
});
