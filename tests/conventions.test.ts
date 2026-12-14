import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Nodes, TableCell } from "mdast";
import { toString as textOf } from "mdast-util-to-string";
import { parseMarkdown } from "../src/markdown/parse.ts";
import { testTitles } from "../src/specs/test-titles.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

function codeSpans(node: Nodes | undefined): string[] {
  if (!node) return [];
  if (node.type === "inlineCode") return [node.value];
  return "children" in node ? node.children.flatMap(codeSpans) : [];
}

function namedTests(
  cell: TableCell | undefined,
): { file: string; title: string }[] {
  const tests: string[][] = [[]];
  for (const node of cell?.children ?? []) {
    if (node.type === "html" && node.value === "<br>") tests.push([]);
    else tests.at(-1)?.push(...codeSpans(node));
  }
  return tests
    .filter((spans) => spans.length > 0)
    .map(([file = "", ...title]) => ({ file, title: title.join(" ") }));
}

const issueComment =
  /^https:\/\/github\.com\/rehbeinjarrod\/scorpion\/issues\/\d+#issuecomment-\d+$/;

function citesIssueComment(node: Nodes | undefined): boolean {
  if (!node) return false;
  if (node.type === "link") return issueComment.test(node.url);
  return "children" in node && node.children.some(citesIssueComment);
}

function titlesIn(file: string): Set<string> {
  const path = join(repoRoot, file);
  return existsSync(path)
    ? testTitles(readFileSync(path, "utf8"))
    : new Set<string>();
}

const header = ["Rule", "Enforcer", "Test"];

function checkConventions(text: string): { rows: number; problems: string[] } {
  const problems: string[] = [];
  let rows = 0;
  const checkRow = (cells: TableCell[]) => {
    rows++;
    const rule = textOf(cells[0]).trim();
    const tests = namedTests(cells[2]);
    if (rule === "") problems.push(`row ${rows}: no rule`);
    if (textOf(cells[1]).trim() === "judgement") {
      problems.push(
        `${rule}: a judgement row; put its rule in the nearest rules file instead`,
      );
      return;
    }
    if (codeSpans(cells[1]).length === 0) problems.push(`${rule}: no enforcer`);
    if (tests.length === 0 && !citesIssueComment(cells[2]))
      problems.push(`${rule}: no test`);
    for (const { file, title } of tests) {
      if (!titlesIn(file).has(title))
        problems.push(`${rule}: no test "${title}" in ${file}`);
    }
  };
  for (const node of parseMarkdown(text).children) {
    if (node.type !== "table") continue;
    const [head, ...body] = node.children;
    assert.deepEqual(
      head?.children.map((cell) => textOf(cell)),
      header,
    );
    for (const row of body) checkRow(row.children);
  }
  return { rows, problems };
}

describe("the conventions table", () => {
  const problemsIn = (...rows: string[]) =>
    checkConventions(
      ["| Rule | Enforcer | Test |", "|---|---|---|", ...rows].join("\n"),
    ).problems;
  const thisFile = "`tests/conventions.test.ts`";
  const existingTest = `${thisFile} \`a row with no enforcer fails\``;
  const evidence =
    "https://github.com/rehbeinjarrod/scorpion/issues/1#issuecomment-1";

  test("every row names an enforcer and tests that exist", () => {
    const { rows, problems } = checkConventions(
      readFileSync(join(repoRoot, "docs/agents/conventions.md"), "utf8"),
    );
    assert.notEqual(rows, 0);
    assert.deepEqual(problems, []);
  });

  test("the rows on a project's objective name objective, not goal", () => {
    const table = readFileSync(
      join(repoRoot, "docs/agents/conventions.md"),
      "utf8",
    );
    assert.match(
      table,
      /^\| A project has an `objective`, and an archived page an `archived` date \|/m,
    );
    assert.match(
      table,
      /^\| An `objective` is one fixed link to a spec's issue, a requirement, an ADR or a landed spec \|/m,
    );
  });

  test("a row with an enforcer and its tests passes", () => {
    assert.deepEqual(
      problemsIn(
        `| A | \`lint\` | ${existingTest} |`,
        `| B | \`lint\` | ${existingTest}<br>${existingTest} |`,
      ),
      [],
    );
  });

  test("a row with no enforcer fails", () => {
    for (const enforcer of ["", "to be decided"]) {
      assert.deepEqual(problemsIn(`| A | ${enforcer} | ${existingTest} |`), [
        "A: no enforcer",
      ]);
    }
  });

  test("a judgement row fails", () => {
    for (const cell of ["", existingTest, `[the run](${evidence})`]) {
      assert.deepEqual(problemsIn(`| A | judgement | ${cell} |`), [
        "A: a judgement row; put its rule in the nearest rules file instead",
      ]);
    }
  });

  test("a row with an enforcer and no test fails", () => {
    assert.deepEqual(problemsIn("| A | `lint` | |"), ["A: no test"]);
  });

  test("a row whose enforcer is a GitHub setting passes with an issue comment as its evidence", () => {
    assert.deepEqual(
      problemsIn(
        `| A | \`ruleset\` | [the run](${evidence}) |`,
        `| B | \`ruleset\` | ${existingTest}<br>[the run](${evidence}) |`,
      ),
      [],
    );
  });

  test("a link that isn't to an issue comment on this repo is no evidence", () => {
    for (const url of [
      "https://github.com/rehbeinjarrod/scorpion/issues/326",
      "https://github.com/someone/else/issues/1#issuecomment-1",
      "https://github.com/rehbeinjarrod/scorpion/pull/327#issuecomment-1",
      "https://example.com/rehbeinjarrod/scorpion/issues/326#issuecomment-1",
      "../../tests/conventions.test.ts",
    ]) {
      assert.deepEqual(problemsIn(`| A | \`ruleset\` | [the run](${url}) |`), [
        "A: no test",
      ]);
    }
  });

  test("a row naming a test that doesn't exist fails", () => {
    assert.deepEqual(
      problemsIn(
        `| A | \`lint\` | ${thisFile} \`gone\` |`,
        "| B | `lint` | `tests/gone.test.ts` `gone` |",
        `| C | \`lint\` | ${existingTest}<br>${thisFile} |`,
        `| D | \`lint\` | ${existingTest} ${thisFile} \`gone\` |`,
      ),
      [
        'A: no test "gone" in tests/conventions.test.ts',
        'B: no test "gone" in tests/gone.test.ts',
        'C: no test "" in tests/conventions.test.ts',
        'D: no test "a row with no enforcer fails tests/conventions.test.ts gone" in tests/conventions.test.ts',
      ],
    );
  });
});
