import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Finding } from "../src/specs/check.ts";
import { runSpecs } from "../src/specs/cli.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** The mutation `row` gives each row that names tests, and the file it changes. */
const mutation = { file: "src/thing.ts", text: "the thing", replacement: "" };
const mutatedFile = { [mutation.file]: "the thing\n" };

/**
 * Builds a throwaway working folder with the given files, from its root, and
 * the file `row`'s mutation changes.
 */
async function makeRepo(files: Record<string, string>): Promise<string> {
  const cwd = await makeTempFolder("specs");
  await mkdir(join(cwd, "docs", "specs"), { recursive: true });
  for (const [path, content] of Object.entries({ ...mutatedFile, ...files })) {
    const target = join(cwd, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  return cwd;
}

async function check(cwd: string, ...args: string[]) {
  const result = await runSpecs({ args: ["check", ...args], cwd });
  const findings: Finding[] = JSON.parse(result.stdout).findings;
  return { ...result, findings };
}

const issue = "https://github.com/rehbeinjarrod/scorpion/issues/99";

type Row = Record<string, unknown>;

/** A row, with a mutation unless the overrides leave it no tests. */
function row(overrides: Row = {}): Row {
  const tests = overrides.tests ?? [
    { file: "tests/thing.test.ts", name: "the thing works" },
  ];
  return {
    story: 1,
    class: "test",
    clause: 2,
    tests,
    deletion: "Removing the thing",
    mutation: Array.isArray(tests) && tests.length === 0 ? null : [mutation],
    evalCase: null,
    ...overrides,
  };
}

function ledger(rows: Row[]): string {
  return `${JSON.stringify({ issue, rows }, null, 2)}\n`;
}

const testFile = [
  'import { test, it } from "node:test";',
  "",
  'test("the thing works", () => {});',
  "it('handles \\'quoted\\' input', () => {});",
  "test(`a template title`, async () => {});",
  'test("outer", async (t) => {',
  '  await t.test("a subtest title", () => {});',
  "});",
  "function f() {",
  "  return /it's/.test(x);",
  "}",
  'test("a title after a regex with a quote", () => {});',
  "",
].join("\n");

const ledgerPath = "docs/specs/in-flight.ledger.json";

describe("specs check: every ledger", () => {
  test("a ledger matching the schema, naming tests that exist, has no findings and exits 0", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [ledgerPath]: ledger([
        row(),
        row({
          story: 2,
          part: "a",
          clause: 1,
          tests: [
            { file: "tests/thing.test.ts", name: "handles 'quoted' input" },
            { file: "tests/thing.test.ts", name: "a template title" },
            { file: "tests/thing.test.ts", name: "a subtest title" },
            {
              file: "tests/thing.test.ts",
              name: "a title after a regex with a quote",
            },
          ],
        }),
        row({ story: 2, part: "b", class: "eval-only", clause: 4, tests: [] }),
        row({ story: 3, class: "done", clause: 0, tests: [], deletion: "#42" }),
        row({ story: 4, class: "enforcer", clause: 3 }),
      ]),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a test or enforcer row with no tests is not a finding", async () => {
    const cwd = await makeRepo({
      [ledgerPath]: ledger([
        row({ tests: [] }),
        row({ story: 2, class: "enforcer", clause: 3, tests: [] }),
      ]),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a ledger that breaks the schema is a finding and exits 1", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [ledgerPath]: ledger([
        row({ class: "test", clause: 3 }),
        row({ story: 2, class: "eval-only", clause: 4 }),
        row({ story: 3, class: "done", clause: 0, tests: [], mutation: "x" }),
        row({ story: 4, tests: [{ file: "../outside.test.ts", name: "x" }] }),
        row({ story: 5, tests: [{ file: "/abs/x.test.ts", name: "x" }] }),
        row({ story: 6, tests: [{ file: "tests/thing.test.ts" }] }),
        row({ story: 7, tests: [{ name: "the thing works" }] }),
        row({ story: 8, evalCase: "x" }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    for (const f of result.findings) {
      assert.equal(f.rule, "ledger-schema");
      assert.equal(f.file, ledgerPath);
    }
    const properties = result.findings.map((f) => f.property);
    assert.ok(properties.includes("rows.0.clause"), properties.join());
    assert.ok(properties.includes("rows.1.tests"), properties.join());
    assert.ok(properties.includes("rows.2.mutation"), properties.join());
    assert.ok(properties.includes("rows.3.tests.0.file"), properties.join());
    assert.ok(properties.includes("rows.4.tests.0.file"), properties.join());
    assert.ok(properties.includes("rows.5.tests.0.name"), properties.join());
    assert.ok(properties.includes("rows.6.tests.0.file"), properties.join());
    assert.ok(properties.includes("rows.7.evalCase"), properties.join());
  });

  test("a ledger that doesn't name its spec issue's URL breaks the schema", async () => {
    const cwd = await makeRepo({
      "docs/specs/a-missing.ledger.json": JSON.stringify({ rows: [] }),
      "docs/specs/b-number.ledger.json": JSON.stringify({
        issue: "#99",
        rows: [],
      }),
      "docs/specs/c-pr.ledger.json": JSON.stringify({
        issue: issue.replace("/issues/", "/pull/"),
        rows: [],
      }),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file, f.property]),
      [
        ["ledger-schema", "docs/specs/a-missing.ledger.json", "issue"],
        ["ledger-schema", "docs/specs/b-number.ledger.json", "issue"],
        ["ledger-schema", "docs/specs/c-pr.ledger.json", "issue"],
      ],
    );
  });

  /** The clauses each class allows. */
  const classClauses = {
    done: [0],
    test: [1, 2],
    enforcer: [3],
    "eval-only": [4],
  };

  test("a row without one of its columns breaks the schema, whatever its class", async () => {
    // Every column but `part`, which only a split story's rows carry.
    const cases = Object.entries(classClauses).flatMap(([cls, [clause]]) => {
      // Naming a test where the class allows it, so no other rule covers for a
      // missing `mutation`.
      const namesTests = cls === "test" || cls === "enforcer";
      const whole = row({
        class: cls,
        clause,
        ...(namesTests ? {} : { tests: [] }),
      });
      return Object.keys(whole).map((column) => {
        const { [column]: _, ...without } = whole;
        return { column, without };
      });
    });
    const cwd = await makeRepo({
      [ledgerPath]: ledger(cases.map(({ without }) => without)),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      cases.map(({ column }, index) => [
        "ledger-schema",
        `rows.${index}.${column}`,
      ]),
    );
  });

  test("a row whose clause isn't one of its class's breaks the schema", async () => {
    const cases = Object.entries(classClauses).flatMap(([cls, allowed]) =>
      [0, 1, 2, 3, 4].map((clause) => ({ cls, clause, allowed })),
    );
    const cwd = await makeRepo({
      [ledgerPath]: ledger(
        cases.map(({ cls, clause }) => row({ class: cls, clause, tests: [] })),
      ),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      cases.flatMap(({ clause, allowed }, index) =>
        allowed.includes(clause)
          ? []
          : [["ledger-schema", `rows.${index}.clause`]],
      ),
    );
  });

  test("every ledger in the folder is checked", async () => {
    const names = ["a", "b", "c"].map((n) => `docs/specs/${n}.ledger.json`);
    const cwd = await makeRepo(
      Object.fromEntries(names.map((name) => [name, "{ not json"])),
    );
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => f.file),
      names,
    );
  });

  test("a ledger that isn't JSON is a schema finding", async () => {
    const cwd = await makeRepo({ [ledgerPath]: "{ not json" });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [["ledger-schema", ledgerPath]],
    );
  });

  test("a named test whose file is missing is a finding", async () => {
    const cwd = await makeRepo({
      [ledgerPath]: ledger([
        row({
          tests: [{ file: "tests/gone.test.ts", name: "the thing works" }],
        }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0]?.rule, "test-file");
    assert.equal(result.findings[0]?.file, ledgerPath);
    assert.match(result.findings[0]?.message ?? "", /tests\/gone\.test\.ts/);
  });

  test("a named test whose title isn't a test( or it( title in its file is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": [
        testFile,
        'describe("a describe title", () => {});',
        '// test("a commented-out title")',
        'const note = "a plain string";',
      ].join("\n"),
      [ledgerPath]: ledger([
        row({
          tests: [
            { file: "tests/thing.test.ts", name: "the thing" },
            { file: "tests/thing.test.ts", name: "a describe title" },
            { file: "tests/thing.test.ts", name: "a plain string" },
          ],
        }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => f.rule),
      ["test-title", "test-title", "test-title"],
    );
    assert.match(result.findings[0]?.message ?? "", /"the thing"/);
  });

  test("a mutation whose text doesn't appear exactly once in its file is a finding", async () => {
    const mutate = (text: string, file = "src/thing.ts") => ({
      file,
      text,
      replacement: "",
    });
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      "src/thing.ts": "once twice twice aaa",
      [ledgerPath]: ledger([
        row({
          mutation: [
            mutate("once"),
            mutate("never"),
            mutate("twice"),
            mutate("aa"),
            mutate("once", "src/gone.ts"),
          ],
        }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file, f.property]),
      [
        ["mutation-text", ledgerPath, "rows.0.mutation.1.text"],
        ["mutation-text", ledgerPath, "rows.0.mutation.2.text"],
        ["mutation-text", ledgerPath, "rows.0.mutation.3.text"],
        ["mutation-file", ledgerPath, "rows.0.mutation.4.file"],
      ],
    );
  });

  test("mutations on a row that names no tests, or malformed ones, break the schema", async () => {
    const good = { file: "src/thing.ts", text: "a", replacement: "" };
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      "src/thing.ts": "a",
      [ledgerPath]: ledger([
        row({ mutation: [good] }),
        row({ tests: [], mutation: [good] }),
        row({ class: "enforcer", clause: 3, tests: [], mutation: [good] }),
        row({ class: "done", clause: 0, tests: [], mutation: [good] }),
        row({ class: "eval-only", clause: 4, tests: [], mutation: [good] }),
        row({ mutation: [] }),
        row({ mutation: [{ ...good, text: "", replacement: "b" }] }),
        row({ mutation: [{ ...good, replacement: "a" }] }),
        row({ mutation: [{ ...good, file: "../thing.ts" }] }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      [
        ["ledger-schema", "rows.1.mutation"],
        ["ledger-schema", "rows.2.mutation"],
        ["ledger-schema", "rows.3.mutation"],
        ["ledger-schema", "rows.4.mutation"],
        ["ledger-schema", "rows.5.mutation"],
        ["ledger-schema", "rows.6.mutation.0.text"],
        ["ledger-schema", "rows.7.mutation.0.replacement"],
        ["ledger-schema", "rows.8.mutation.0.file"],
      ],
    );
  });

  test("a row that names tests and has no mutations breaks the schema", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [ledgerPath]: ledger([
        row({ mutation: null }),
        row({ story: 2, class: "enforcer", clause: 3, mutation: null }),
        row({ story: 3 }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property, f.message]),
      [0, 1].map((index) => [
        "ledger-schema",
        `rows.${index}.mutation`,
        "A row that names tests has at least one mutation",
      ]),
    );
  });

  test("the JSON Schema also requires mutations on rows that name tests, and allows them on no other", async () => {
    const schema = JSON.parse(
      await readFile(join(repoRoot, "schemas", "ledger.schema.json"), "utf8"),
    );
    const rows: {
      properties: { class: { const: string }; mutation: { type?: string } };
      if?: unknown;
      then?: unknown;
      else?: unknown;
    }[] = schema.properties.rows.items.oneOf;
    assert.equal(rows.length, 4);
    for (const { properties, ...rest } of rows) {
      if (["done", "eval-only"].includes(properties.class.const)) {
        assert.equal(properties.mutation.type, "null");
        continue;
      }
      assert.deepEqual(
        [rest.if, rest.then, rest.else],
        [
          { properties: { tests: { minItems: 1 } } },
          { properties: { mutation: { type: "array" } } },
          { properties: { mutation: { type: "null" } } },
        ],
      );
    }
  });

  test("a folder with no ledgers has no findings", async () => {
    const cwd = await makeRepo({});
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });
});

/** A landed spec for `issue`, with stories numbered 1 to `stories`. */
function landedSpec(stories: number): string {
  const items = Array.from(
    { length: stories },
    (_, i) => `${i + 1}. As the operator, I want story ${i + 1}.`,
  );
  return [
    "---",
    "type: spec",
    "status: built",
    "date: 2026-12-05",
    `issue: "${issue}"`,
    "tags: [spec]",
    "---",
    "",
    "# A landed spec",
    "",
    "## Problem Statement",
    "",
    "1. A numbered list outside the stories.",
    "2. Its items are not stories.",
    "3. Nor is this one.",
    "4. Or this.",
    "5. Or this.",
    "",
    "## User Stories",
    "",
    "### First group",
    "",
    ...items.slice(0, 2),
    "",
    "### Second group",
    "",
    ...items.slice(2),
    "",
    "## Implementation Decisions",
    "",
    "9. A numbered list after the stories.",
    "",
  ].join("\n");
}

const specPath = "docs/specs/a-landed-spec.md";
const landedLedgerPath = "docs/specs/a-landed-spec.ledger.json";

describe("specs check: a landed spec's ledger", () => {
  test("a ledger named after its landed spec, with a row for every story, has no findings", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(3),
      [landedLedgerPath]: ledger([
        row(),
        row({ story: 2, part: "a", clause: 1 }),
        row({ story: 2, part: "b", class: "eval-only", clause: 4, tests: [] }),
        row({ story: 3, tests: [] }),
      ]),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a ledger not named after the landed spec carrying its issue is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(1),
      "docs/specs/another-name.ledger.json": ledger([row()]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [["ledger-name", "docs/specs/another-name.ledger.json"]],
    );
    assert.match(
      result.findings[0]?.message ?? "",
      /a-landed-spec\.ledger\.json/,
    );
  });

  test("a landed spec not named in kebab-case after its title is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      "docs/specs/99-a-landed-spec.md": landedSpec(1),
      "docs/specs/99-a-landed-spec.ledger.json": ledger([row()]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [["spec-name", "docs/specs/99-a-landed-spec.md"]],
    );
    assert.match(result.findings[0]?.message ?? "", / a-landed-spec\.md/);
  });

  test("a landed spec's title makes its name with each run of other characters as one hyphen", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      "docs/specs/docs-check-links-anchors-2.md": landedSpec(1).replace(
        "# A landed spec",
        "# `docs check`: links & anchors (2)",
      ),
      "docs/specs/docs-check-links-anchors-2.ledger.json": ledger([row()]),
    });
    assert.deepEqual((await check(cwd)).findings, []);
  });

  test("a landed spec with no title is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(1).replace("# A landed spec\n", ""),
      [landedLedgerPath]: ledger([row()]),
    });
    assert.deepEqual(
      (await check(cwd)).findings.map((f) => [f.rule, f.file]),
      [["spec-name", specPath]],
    );
  });

  test("a landed spec story with no row is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(4),
      [landedLedgerPath]: ledger([row(), row({ story: 3 })]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [
        ["story-missing", landedLedgerPath],
        ["story-missing", landedLedgerPath],
      ],
    );
    assert.match(result.findings[0]?.message ?? "", /Story 2\b/);
    assert.match(result.findings[1]?.message ?? "", /Story 4\b/);
  });

  test("a row naming a story number the landed spec doesn't have is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(2),
      [landedLedgerPath]: ledger([row(), row({ story: 2 }), row({ story: 7 })]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file, f.property]),
      [["story-unknown", landedLedgerPath, "rows.2.story"]],
    );
    assert.match(result.findings[0]?.message ?? "", /\b7\b/);
  });

  test("a split story mixing labelled and unlabelled rows is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(2),
      [landedLedgerPath]: ledger([
        row({ part: "a" }),
        row(),
        row({ story: 2 }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file, f.property]),
      [["story-part", landedLedgerPath, "rows.1.part"]],
    );
  });

  test("a split story repeating a part label is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(2),
      [landedLedgerPath]: ledger([
        row(),
        row({ story: 2, part: "a" }),
        row({ story: 2, part: "a" }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file, f.property]),
      [["story-part", landedLedgerPath, "rows.2.part"]],
    );
  });

  test("stories are numbered as written, not by their place in the list", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(3).replace(
        "3. As the operator",
        "5. As the operator",
      ),
      [landedLedgerPath]: ledger([row(), row({ story: 2 }), row({ story: 5 })]),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a landed spec with no ledger beside it is a finding", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(1),
      "docs/specs/other-spec.md": landedSpec(1)
        .replace("/issues/99", "/issues/98")
        .replace("# A landed spec", "# Other spec"),
      [landedLedgerPath]: ledger([row()]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [["ledger-missing", "docs/specs/other-spec.md"]],
    );
    assert.match(result.findings[0]?.message ?? "", /other-spec\.ledger\.json/);
  });

  test("a landed spec whose ledger breaks the schema is not also missing its ledger", async () => {
    const cwd = await makeRepo({
      [specPath]: landedSpec(1),
      [landedLedgerPath]: "{ not json",
    });
    const result = await check(cwd);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [["ledger-schema", landedLedgerPath]],
    );
  });

  test("an in-flight ledger, whose issue no landed spec carries, passes with rows no spec can verify", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(2).replace("/issues/99", "/issues/98"),
      [landedLedgerPath]: ledger([row(), row({ story: 2 })]).replace(
        "/issues/99",
        "/issues/98",
      ),
      "docs/specs/any-name.ledger.json": ledger([
        row({ story: 40 }),
        row({ story: 41, part: "a" }),
        row({ story: 41 }),
        row({ story: 42, part: "b" }),
        row({ story: 42, part: "b" }),
      ]),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });
});

describe("specs check: the command", () => {
  test("an unknown command prints usage and exits 2", async () => {
    const result = await runSpecs({ args: ["nope"], cwd: repoRoot });
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /Usage: specs/);
  });

  test("--specs points the check at another folder", async () => {
    const cwd = await makeRepo({
      "elsewhere/x.ledger.json": "{}",
    });
    const result = await check(cwd, "--specs", "elsewhere");
    assert.equal(result.exitCode, 1);
    assert.ok(
      result.findings.every((f) => f.file === "elsewhere/x.ledger.json"),
    );
  });
});

describe("specs check: this repo", () => {
  test("the repo's own specs folder has no findings", async () => {
    const result = await check(repoRoot);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });
});
