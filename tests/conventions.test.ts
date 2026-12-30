import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Nodes, TableCell } from "mdast";
import { toString as textOf } from "mdast-util-to-string";
import { parseMarkdown } from "../src/markdown/parse.ts";
import { hasTest } from "./helpers/has-test.ts";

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

function assertRowsNaming(rulesByEnforcer: Record<string, string[]>): void {
  const rows = readFileSync(
    join(repoRoot, "docs/agents/conventions.md"),
    "utf8",
  )
    .split("\n")
    .map((line) => line.split(" | "));
  for (const [enforcer, rules] of Object.entries(rulesByEnforcer)) {
    for (const rule of rules) {
      const row = rows.find(([cell]) => cell?.startsWith(`| ${rule}`));
      assert.ok(row, `no row for: ${rule}`);
      assert.equal(row[1], enforcer, rule);
    }
  }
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
      if (!hasTest(join(repoRoot, file), title))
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

  test("the rules Verify the tests gave an enforcer each have a row naming it", () => {
    assertRowsNaming({
      "`npm run specs -- check`": [
        "A row that names tests has mutations, and no other row does",
        "A mutation's text appears exactly once in its file",
      ],
      "`npm run specs -- pinned`": [
        "A row's named tests catch each of its mutations, and each test at least one",
      ],
      "`npm run history -- check`": [
        "Bump the plugin's `version` in any PR that changes shipped content",
        "An accepted, rejected or superseded ADR is never renamed, deleted or edited, except for a link's target",
        "Superseding an ADR changes only its `status` line",
        "A new ADR starts as `proposed`",
        "Accepting an ADR changes only its `status` and `spec` lines",
        "An ADR is rejected only while it is proposed, and an accepted one dropped only by superseding it",
        "A promoted ADR starts as `proposed`",
        "A landed spec never changes, except for a link's target",
      ],
      "`npm run mutate -- --all`": [
        "Keep the mutation score of the whole scope at or above its floor",
      ],
      "`npm test`": [
        "The weekly workflow runs `mutate` and `specs pinned` with `--all`, and runs on no pull request or push",
        "List every entry point under exactly one feature",
        "A feature's file names only entry points and tests that exist",
        "A feature's file that names another feature's entry point links to that feature",
        "A feature's file says what the user gets, how they use it and what they should see, under those headings",
      ],
      "`npm run docs -- check`": [
        "Open a feature's file with the feature front matter: its entry points and the tests that pin it",
      ],
    });
  });

  test("the rules Backfill requirements gave an enforcer each have a row naming it", () => {
    assertRowsNaming({
      "`npm run docs -- check`": [
        "Open a requirement with the requirement front matter, and a business rule with the business-rule front matter",
        "A requirement has a `category` exactly when at `solution` or `transition` level, and a `quality` exactly when non-functional",
        "A requirement or business rule has `superseded-by` exactly when it is superseded",
        "Name a requirement or business rule `NNNN-<slug>.md`, with `REQ-NNNN` or `BR-NNNN` as its `id`",
        "A requirement's `derives-from` links to requirements or ADRs, its `depends-on` to requirements and its `rules` to business rules",
        "A record's `superseded-by` names another record of the same kind",
        "A requirement's `depends-on` forms no cycle",
        "A constraint names its source",
        "A requirement or business rule never names a spec",
        "A landed spec names at least one requirement",
      ],
      "`npm run history -- check`": [
        "A new requirement or business rule starts as `draft`, and a settled one is never renamed or deleted",
        "A draft requirement or business rule changes freely, and may be deleted or retired",
        "Approving a requirement or business rule changes only its `status`",
        "An approved requirement changes only its `priority`, `category`, `quality` and `depends-on`, and link targets; an approved business rule only link targets",
        "Superseding an approved record changes only its `status` and adds `superseded-by`; retiring one changes only its `status`",
        "A superseded or retired record changes only link targets",
        "A landed spec never changes, except for a link's target, a `requirements:` list that only grows",
      ],
      "`npm run specs -- check`": [
        "A superseded row's `supersededBy` names a GitHub issue URL and a story, and the row names no tests and has no mutation, eval case or waiver",
      ],
    });
  });

  test("the reminder to call finish-build and the waiver each have a row naming its enforcer", () => {
    assertRowsNaming({
      "`npm test`": [
        "The repo's settings remind an agent building a ticket to call `finish-build` when `code-review` loads, through the Skill tool or as a typed command, with `check hook review`, which blocks nothing",
      ],
      "`npm run specs -- check`": [
        "A `waiver` sits only on an `eval-only` row with no eval case, and gives a reason and the URL of an issue in the same repo as the ledger's spec",
      ],
    });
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

  test("the Stop hook's row carries its record and its time limit, with the tests that prove them", () => {
    const row = parseMarkdown(
      readFileSync(join(repoRoot, "docs/agents/conventions.md"), "utf8"),
    )
      .children.flatMap((node) => (node.type === "table" ? node.children : []))
      .find(({ children }) =>
        codeSpans(children[1]).includes("check hook stop"),
      );
    assert.ok(row, "no row for check hook stop");
    const rule = textOf(row.children[0]);
    assert.match(
      rule,
      /The hook is silent on a clean tree at the commit a full check last passed on, which check and the hook record in the checkout's git folder\./,
    );
    assert.match(
      rule,
      /It has 300 seconds; after 285 it ends its own run and blocks, naming the steps that hadn't finished, and records no pass/,
    );
    const titles = namedTests(row.children[2]).map(({ title }) => title);
    for (const title of [
      "after check passes on a clean tree, is silent without running a step",
      "after its own run passes on a clean tree, is silent without running a step",
      "a check that passes on a dirty tree records nothing",
      "a worktree and a clone at the same commit don't share the record, which is no file in the tree",
      "runs the steps on an uncommitted change or an untracked file, and is silent again once it is gone",
      "runs the steps after a new commit, whose red run leaves the passed commit's record",
      "the repo's settings run hook stop on Stop, with a timeout above check's runtime",
      "hook stop's own limit, which check --help gives, is a little short of the settings' timeout",
      "blocks saying the check timed out and naming each unfinished step, whose process has ended",
      "records nothing when it times out, so the next turn runs the steps again",
    ])
      assert.ok(titles.includes(title), `the row doesn't name: ${title}`);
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
