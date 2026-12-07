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

/** The text of each code span in a cell, in order. */
function codeSpans(node: Nodes | undefined): string[] {
  if (!node) return [];
  if (node.type === "inlineCode") return [node.value];
  return "children" in node ? node.children.flatMap(codeSpans) : [];
}

/** The tests a cell names, each a file and a title, with `<br>` between them. */
function namedTests(
  cell: TableCell | undefined,
): { file: string; title: string }[] {
  const tests: string[][] = [[]];
  for (const node of cell?.children ?? []) {
    if (node.type === "html" && node.value === "<br>") tests.push([]);
    else tests.at(-1)?.push(...codeSpans(node));
  }
  return (
    tests
      .filter((spans) => spans.length > 0)
      // A missing `<br>` runs two tests together, into a title no test has.
      .map(([file = "", ...title]) => ({ file, title: title.join(" ") }))
  );
}

/** The titles in a test file, named from the repo root, or none when it's missing. */
function titlesIn(file: string): Set<string> {
  const path = join(repoRoot, file);
  return existsSync(path)
    ? testTitles(readFileSync(path, "utf8"))
    : new Set<string>();
}

const header = ["Rule", "Enforcer", "Test"];

/**
 * What is wrong with the rows of every conventions table in `text`. An
 * enforcer is named in a code span, so a vague phrase isn't one; a test is two
 * code spans, its file and its title.
 */
function checkConventions(text: string): { rows: number; problems: string[] } {
  const problems: string[] = [];
  let rows = 0;
  const checkRow = (cells: TableCell[]) => {
    rows++;
    const rule = textOf(cells[0]).trim();
    const tests = namedTests(cells[2]);
    if (rule === "") problems.push(`row ${rows}: no rule`);
    if (textOf(cells[1]).trim() === "judgement") {
      if (textOf(cells[2]).trim() !== "")
        problems.push(`${rule}: a judgement row names a test`);
      return;
    }
    if (codeSpans(cells[1]).length === 0)
      problems.push(`${rule}: neither an enforcer nor "judgement"`);
    if (tests.length === 0) problems.push(`${rule}: no test`);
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
  const existingTest = `${thisFile} \`a row naming neither an enforcer nor judgement fails\``;

  test("every row names judgement, or an enforcer and tests that exist", () => {
    const { rows, problems } = checkConventions(
      readFileSync(join(repoRoot, "docs/agents/conventions.md"), "utf8"),
    );
    assert.notEqual(rows, 0);
    assert.deepEqual(problems, []);
  });

  test("a row with an enforcer and its tests passes, and so does a judgement row", () => {
    assert.deepEqual(
      problemsIn(
        `| A | \`lint\` | ${existingTest} |`,
        `| B | \`lint\` | ${existingTest}<br>${existingTest} |`,
        "| C | judgement | |",
      ),
      [],
    );
  });

  test("a row naming neither an enforcer nor judgement fails", () => {
    for (const enforcer of ["", "to be decided"]) {
      assert.deepEqual(problemsIn(`| A | ${enforcer} | ${existingTest} |`), [
        'A: neither an enforcer nor "judgement"',
      ]);
    }
  });

  test("a row with an enforcer and no test fails", () => {
    assert.deepEqual(problemsIn("| A | `lint` | |"), ["A: no test"]);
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
        'D: no test "a row naming neither an enforcer nor judgement fails tests/conventions.test.ts gone" in tests/conventions.test.ts',
      ],
    );
  });

  test("a judgement row naming a test fails", () => {
    assert.deepEqual(problemsIn(`| A | judgement | ${existingTest} |`), [
      "A: a judgement row names a test",
    ]);
  });
});
