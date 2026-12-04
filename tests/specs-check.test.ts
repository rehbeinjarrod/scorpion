import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Finding } from "../src/specs/check.ts";
import { runSpecs } from "../src/specs/cli.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** Builds a throwaway working folder with the given files, from its root. */
async function makeRepo(files: Record<string, string>): Promise<string> {
  const cwd = await mkdtemp(join(tmpdir(), "scorpion-specs-"));
  await mkdir(join(cwd, "docs", "specs"), { recursive: true });
  for (const [path, content] of Object.entries(files)) {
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

function row(overrides: Row = {}): Row {
  return {
    story: 1,
    class: "test",
    clause: 2,
    tests: [{ file: "tests/thing.test.ts", name: "the thing works" }],
    deletion: "Removing the thing",
    mutation: null,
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

  test("a folder with no ledgers has no findings", async () => {
    const cwd = await makeRepo({});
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
