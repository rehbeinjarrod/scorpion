import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Finding } from "../src/specs/check.ts";
import { runSpecs } from "../src/specs/cli.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";
import { fillTemplate } from "./helpers/templates.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const mutation = { file: "src/thing.ts", text: "the thing", replacement: "" };
const mutatedFile = { [mutation.file]: "the thing\n" };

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
  const result = await runSpecs({ args: ["check", ...args], repoRoot: cwd });
  const findings: Finding[] = JSON.parse(result.stdout).findings;
  return { ...result, findings };
}

const issue = "https://github.com/rehbeinjarrod/scorpion/issues/99";

type Row = Record<string, unknown>;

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

function ledger(rows: Row[], ledgerIssue = issue): string {
  return `${JSON.stringify({ issue: ledgerIssue, rows }, null, 2)}\n`;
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

const finishBuildHint =
  ". If your diff broke this row, call the `finish-build` skill before you edit it";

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

  test("a test file named by a path that leaves the repo breaks the schema", async () => {
    const outside = [
      "/abs/x.test.ts",
      "C:/x.test.ts",
      "c:\\x.test.ts",
      "..",
      "tests/../../x.test.ts",
      "tests\\..\\..\\x.test.ts",
      "tests/..",
    ];
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [ledgerPath]: ledger(
        outside.map((file, i) =>
          row({ story: i + 1, tests: [{ file, name: "the thing works" }] }),
        ),
      ),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      outside.map((_, i) => ["ledger-schema", `rows.${i}.tests.0.file`]),
    );
  });

  test("an eval-only row's evalCase lists eval case folders, or is null", async () => {
    const cwd = await makeRepo({
      [ledgerPath]: ledger([
        row({
          class: "eval-only",
          clause: 4,
          tests: [],
          evalCase: ["evals/cases/wiki-capture/report", "evals/cases/a/b"],
        }),
        row({ story: 2, class: "eval-only", clause: 4, tests: [] }),
      ]),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("an evalCase that is empty, isn't a case folder, or sits on a row that isn't eval-only breaks the schema", async () => {
    const folder = "evals/cases/wiki-capture/report";
    const rows = [
      row({ ...evalOnly, evalCase: [] }),
      row({ ...evalOnly, story: 2, evalCase: ["evals/cases/report"] }),
      row({ ...evalOnly, story: 3, evalCase: [`${folder}/case.yaml`] }),
      row({ ...evalOnly, story: 4, evalCase: ["tests/cases/a/b"] }),
      row({ ...evalOnly, story: 5, evalCase: ["evals/cases/../a/b"] }),
      row({ story: 6, evalCase: [folder] }),
      row({ story: 7, class: "enforcer", clause: 3, evalCase: [folder] }),
      row({
        story: 8,
        class: "done",
        clause: 0,
        tests: [],
        evalCase: [folder],
      }),
    ];
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [ledgerPath]: ledger(rows),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    const properties = result.findings.map((f) => f.property);
    for (const i of rows.keys()) {
      assert.ok(
        properties.some((p) => p?.startsWith(`rows.${i}.evalCase`)),
        `row ${i}: ${properties.join()}`,
      );
    }
  });

  const evalOnly = { class: "eval-only", clause: 4, tests: [] };
  const waiver = {
    reason: "A run has no tools for it",
    issue: "https://github.com/rehbeinjarrod/scorpion/issues/41",
  };

  test("an eval-only row with no eval case may carry a waiver", async () => {
    const cwd = await makeRepo({
      [ledgerPath]: ledger([row({ ...evalOnly, waiver })]),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a waiver beside an eval case, or on a row that isn't eval-only, breaks the schema", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [ledgerPath]: ledger([
        row({ ...evalOnly, evalCase: ["evals/cases/a/b"], waiver }),
        row({ story: 2, waiver }),
        row({ story: 3, class: "enforcer", clause: 3, waiver }),
        row({ story: 4, class: "done", clause: 0, tests: [], waiver }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    const onlyEvalOnly = "Only an eval-only row carries a waiver";
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property, f.message]),
      [
        [
          "ledger-schema",
          "rows.0.waiver",
          "A row that names an eval case has no waiver",
        ],
        ["ledger-schema", "rows.1.waiver", onlyEvalOnly],
        ["ledger-schema", "rows.2.waiver", onlyEvalOnly],
        ["ledger-schema", "rows.3.waiver", onlyEvalOnly],
      ],
    );
  });

  test("a waiver with no reason, or no link to an issue, breaks the schema", async () => {
    const { reason, issue: waived } = waiver;
    const broken: [string, unknown][] = [
      ["reason", { issue: waived }],
      ["reason", { reason: "", issue: waived }],
      ["reason", { reason: " \n", issue: waived }],
      ["issue", { reason }],
      ["issue", { reason, issue: "#41" }],
      ["issue", { reason, issue: waived.replace("/issues/", "/pull/") }],
    ];
    const cwd = await makeRepo({
      [ledgerPath]: ledger(
        broken.map(([, value], i) =>
          row({ ...evalOnly, story: i + 1, waiver: value }),
        ),
      ),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      broken.map(([field], i) => [
        "ledger-schema",
        `rows.${i}.waiver.${field}`,
      ]),
    );
  });

  test("a waiver linking an issue of another repo than the ledger's spec breaks the schema", async () => {
    const others = [
      "https://github.com/rehbeinjarrod/scorpion-fork/issues/41",
      "https://github.com/someone/scorpion/issues/41",
    ];
    const cwd = await makeRepo({
      [ledgerPath]: ledger(
        others.map((other, i) =>
          row({
            ...evalOnly,
            story: i + 1,
            waiver: { ...waiver, issue: other },
          }),
        ),
      ),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property, f.message]),
      others.map((_, i) => [
        "ledger-schema",
        `rows.${i}.waiver.issue`,
        "Must be an issue of the same repo as the ledger's spec",
      ]),
    );
  });

  test("the JSON Schema also allows a waiver only on an eval-only row, and never beside a case", async () => {
    const schema = JSON.parse(
      await readFile(join(repoRoot, "schemas", "ledger.schema.json"), "utf8"),
    );
    const { oneOf } = schema.properties.rows.items;
    assert.equal(oneOf.length, 4);
    for (const rowSchema of oneOf) {
      const { waiver: waiverSchema } = rowSchema.properties;
      assert.ok(!rowSchema.required.includes("waiver"));
      if (rowSchema.properties.class.const !== "eval-only") {
        assert.deepEqual(waiverSchema, { not: {} });
        continue;
      }
      assert.deepEqual(waiverSchema.required, ["reason", "issue"]);
      assert.equal(waiverSchema.additionalProperties, false);
      assert.deepEqual(rowSchema.if, { required: ["waiver"] });
      assert.deepEqual(rowSchema.then, {
        properties: { evalCase: { type: "null" } },
      });
    }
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

  const classClauses = {
    done: [0],
    test: [1, 2],
    enforcer: [3],
    "eval-only": [4],
  };

  test("a row without one of its columns breaks the schema, whatever its class", async () => {
    const cases = Object.entries(classClauses).flatMap(([cls, [clause]]) => {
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

  test("a row with a column for the reason its class flipped breaks the schema, whatever its class", async () => {
    const cases = Object.entries(classClauses).flatMap(([cls, [clause]]) =>
      ["reason", "flipReason", "classReason"].map((column) => ({
        column,
        flipped: row({
          class: cls,
          clause,
          tests: [],
          [column]: "The behaviour moved into a check",
        }),
      })),
    );
    const cwd = await makeRepo({
      [ledgerPath]: ledger(cases.map(({ flipped }) => flipped)),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      cases.map((_, index) => ["ledger-schema", `rows.${index}`]),
    );
    for (const [index, { column }] of cases.entries())
      assert.ok(result.findings[index]?.message.includes(`"${column}"`));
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
    assert.match(result.findings[0]?.message ?? "", /^Not JSON: ./);
  });

  test("a ledger that isn't an object is a schema finding with no property", async () => {
    const cwd = await makeRepo({ [ledgerPath]: "[]" });
    const [finding, ...rest] = (await check(cwd)).findings;
    assert.deepEqual(rest, []);
    assert.deepEqual(Object.keys(finding ?? {}), ["rule", "file", "message"]);
  });

  test("a named test whose file is missing is a finding", async () => {
    const files = ["tests/gone.test.ts", "src", "src/thing.ts/x.test.ts"];
    const cwd = await makeRepo({
      [ledgerPath]: ledger([
        row({
          tests: files.map((file) => ({ file, name: "the thing works" })),
        }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings,
      files.map((file, index) => ({
        rule: "test-file",
        file: ledgerPath,
        property: `rows.0.tests.${index}.file`,
        message: `Story 1 names a test in ${file}, which doesn't exist${finishBuildHint}`,
      })),
    );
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
            { file: "tests/thing.test.ts", name: "a commented-out title" },
          ],
        }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      [0, 1, 2, 3].map((t) => ["test-title", `rows.0.tests.${t}.name`]),
    );
    assert.match(result.findings[0]?.message ?? "", /"the thing"/);
    for (const { message } of result.findings)
      assert.ok(message.endsWith(finishBuildHint), message);
  });

  test("a named test whose file can't be parsed is a finding with the reason, not a missing title", async () => {
    const file = "tests/thing.test.ts";
    const cwd = await makeRepo({
      [file]: 'test("the thing works", () => {});\nconst = 1;\n',
      [ledgerPath]: ledger([
        row(),
        row({ story: 2, tests: [{ file, name: "gone" }] }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings,
      [1, 2].map((story, index) => ({
        rule: "test-syntax",
        file: ledgerPath,
        property: `rows.${index}.tests.0.file`,
        message: `Story ${story} names a test in ${file}, which can't be parsed: Unexpected token (2:6)`,
      })),
    );
  });

  test("a title is found in a file that parses but breaks a rule of the language", async () => {
    const title = 'test("found", () => {});';
    assert.deepEqual(
      await withoutTitle([
        `const a = 1; const a = 2; ${title}`,
        `${title} return;`,
      ]),
      [],
    );
  });

  async function withoutTitle(sources: string[], title = "found") {
    const files = sources.map((_, index) => `tests/${index}.test.ts`);
    const cwd = await makeRepo({
      ...Object.fromEntries(files.map((file, i) => [file, sources[i] ?? ""])),
      [ledgerPath]: ledger(
        files.map((file) => row({ tests: [{ file, name: title }] })),
      ),
    });
    const { findings } = await check(cwd);
    assert.ok(findings.every((f) => f.rule === "test-title"));
    return sources.filter((_, index) =>
      findings.some((f) => f.property === `rows.${index}.tests.0.name`),
    );
  }

  test("a title is found after code that holds a quote or a slash", async () => {
    const title = 'test("found", () => {});';
    const keywords = "return typeof new delete void throw await";
    const sources = [
      `// it's \`\n${title}`,
      `/* it's \` */ ${title}`,
      `/**/ ${title} /* after */`,
      `/*/ it's \` */ ${title}`,
      `const a = "\\"\`"; ${title}`,
      `const a = '\\'"\`'; ${title}`,
      `const a = '\\n\`'; ${title}`,
      `const a = \`"'\n'"\`; ${title}`,
      `const half = total / 2; const s = "/"; ${title}`,
      `const half = f(x) / 2; const s = "/"; ${title}`,
      `const half = "4" / 2; const s = "/"; ${title}`,
      `/\`/.exec(x); ${title}`,
      `f(/\`/); ${title}`,
      `f(/\\/\`/); ${title}`,
      `f(/[/\`]/); ${title}`,
      `f(/[\\]/\`]/); ${title}`,
      `f(/[a]/, "/"); ${title}`,
      ...keywords.split(" ").map((word) => `${word} /\`/; ${title}`),
      `x instanceof /\`/; ${title}`,
      `x in /\`/; ${title}`,
      `for (const a of /\`/) f(a); ${title}`,
      `switch (x) { case /\`/: } ${title}`,
      `do /\`/; while (x); ${title}`,
      `if (x) f(); else /\`/; ${title}`,
      `function* f() { yield /\`/; } ${title}`,
      `${title} // the last line`,
      "test ( 'found' )",
      "it(`found`)",
      't.test("found");',
    ];
    assert.deepEqual(await withoutTitle(sources), []);
  });

  test("a title is found after a regular expression that follows `)` and holds a quote", async () => {
    const title = 'test("found", () => {});';
    assert.deepEqual(await withoutTitle([`if (x) /'/.exec(x);\n${title}`]), []);
  });

  test("a title in a comment, a string or a regular expression, or in another call, isn't found", async () => {
    const sources = [
      '/* a\n test("found") */',
      "const a = 'test(\"found\")';",
      "const a = \"test('found')\";",
      'const a = `\ntest("found");\n`;',
      'f(/test("found")/);',
      '/re/.test("found");',
      '"re".test("found");',
      '/re/gi.test("found");',
      'assert.it("found");',
      'contest("found");',
      'test; f("found");',
      'test(name, "found");',
      "test(found)",
    ];
    assert.deepEqual(await withoutTitle(sources), sources);
  });

  test("a member call's title is found only when test follows a plain name", async () => {
    const missed = [
      'f().test("found");',
      'a[b].test("found");',
      'a[test]("found");',
      'a.other("found");',
    ];
    assert.deepEqual(
      await withoutTitle(['a.b.test("found");', ...missed]),
      missed,
    );
  });

  test("a title's escapes are decoded", async () => {
    const title = "\n\r\t\b\f\v\0 caf\u00e9 \u{1f600} \u001b \u00fcx '\\";
    const source =
      "test('\\n\\r\\t\\b\\f\\v\\0 \\\ncaf\\u00e9 \\u{1f600} \\x1b \\xfcx \\'\\\\')";
    assert.deepEqual(await withoutTitle([source], title), []);
  });

  test("a title may hold its own quote, escaped", async () => {
    const sources = ['test("a \\"b\\" c")', "test('a \"b\" c')"];
    assert.deepEqual(await withoutTitle(sources, 'a "b" c'), []);
  });

  test("a template literal is a title unless it has a substitution", async () => {
    const title = `costs $5 {a} \${b}`;
    const sources = [
      `test("costs $5 {a} \${b}")`,
      `test(\`costs $5 {a} \\\${b}\`)`,
      `test(\`costs $5 {a} \${b}\`)`,
    ];
    assert.deepEqual(await withoutTitle(sources, title), sources.slice(2));
  });

  test("a call with no title, or with a substitution after the text, has no title to find", async () => {
    const sources = ["test();", `test(\`found\${x}\`);`];
    assert.deepEqual(await withoutTitle(sources), sources);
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
            mutate("once", "src"),
            mutate("once", "src/thing.ts/x"),
          ],
        }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    const text = (how: string) =>
      `Story 1 has a mutation whose text must appear exactly once in src/thing.ts, but it ${how}`;
    const missing = (file: string) =>
      `Story 1 has a mutation of ${file}, which isn't a file in the repo${finishBuildHint}`;
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file, f.property, f.message]),
      [
        [
          "mutation-text",
          1,
          "text",
          `${text("doesn't appear")}${finishBuildHint}`,
        ],
        ["mutation-text", 2, "text", text("appears more than once")],
        ["mutation-text", 3, "text", text("appears more than once")],
        ["mutation-file", 4, "file", missing("src/gone.ts")],
        ["mutation-file", 5, "file", missing("src")],
        ["mutation-file", 6, "file", missing("src/thing.ts/x")],
      ].map(([rule, m, property, message]) => [
        rule,
        ledgerPath,
        `rows.0.mutation.${m}.${property}`,
        message,
      ]),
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

  const successorIssue = "https://github.com/rehbeinjarrod/scorpion/issues/418";
  const successorSpec = "docs/specs/the-successor.md";
  const successorLedger = "docs/specs/the-successor.ledger.json";
  const superseding = { issue: successorIssue, story: 1 };

  const successor = {
    [successorSpec]: landedSpec(2, successorIssue).replace(
      "# A landed spec",
      "# The successor",
    ),
    [successorLedger]: ledger(
      [
        row({ tests: [] }),
        row({ story: 2, part: "a", tests: [] }),
        row({ story: 2, part: "b", tests: [] }),
      ],
      successorIssue,
    ),
  };

  const successorListing = (rows: Row[]) => ({
    ...successor,
    [successorSpec]: withSupersedes(
      successor[successorSpec] ?? "",
      rows.map((r) => {
        const { story, part } = r.supersededBy as {
          story: number;
          part?: string;
        };
        const by = part ? `${story}, part ${part}` : `${story}`;
        return `- [A landed spec](${issue}) story ${r.story}: by story ${by}`;
      }),
    ),
  });

  test("a row of any class may be superseded, naming no tests, mutation or eval case", async () => {
    const rows = Object.entries(classClauses).map(([cls, [clause]], i) =>
      row({
        story: i + 1,
        class: cls,
        clause,
        tests: [],
        supersededBy: superseding,
      }),
    );
    const cwd = await makeRepo({
      ...successorListing(rows),
      [specPath]: landedSpec(rows.length),
      [landedLedgerPath]: ledger(rows),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a supersededBy names the successor's story, and for a split story its part", async () => {
    const successors = [
      { issue: successorIssue, story: 1 },
      { issue: successorIssue, story: 2, part: "a" },
      { issue: successorIssue, story: 2, part: "b" },
    ];
    const rows = successors.map((supersededBy, i) =>
      row({ story: i + 1, tests: [], supersededBy }),
    );
    const cwd = await makeRepo({
      ...successorListing(rows),
      [specPath]: landedSpec(rows.length),
      [landedLedgerPath]: ledger(rows),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a supersededBy that isn't a GitHub issue URL breaks the schema", async () => {
    const notIssues = [
      "#418",
      successorIssue.replace("/issues/", "/pull/"),
      "https://example.com/rehbeinjarrod/scorpion/issues/418",
      "",
    ];
    const cwd = await makeRepo({
      ...successor,
      [ledgerPath]: ledger(
        notIssues.map((issue, i) =>
          row({ story: i + 1, tests: [], supersededBy: { issue, story: 1 } }),
        ),
      ),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      notIssues.map((_, i) => [
        "ledger-schema",
        `rows.${i}.supersededBy.issue`,
      ]),
    );
  });

  test("a supersededBy that is only a URL, or lacks a story, or has a bad story, part or key, breaks the schema", async () => {
    const bad: [unknown, string][] = [
      [successorIssue, "supersededBy"],
      [{ issue: successorIssue }, "supersededBy.story"],
      [{ issue: successorIssue, story: 0 }, "supersededBy.story"],
      [{ issue: successorIssue, story: 1.5 }, "supersededBy.story"],
      [{ issue: successorIssue, story: 2, part: "" }, "supersededBy.part"],
      [{ issue: successorIssue, story: 1, spec: "x" }, "supersededBy"],
    ];
    const cwd = await makeRepo({
      ...successor,
      [ledgerPath]: ledger(
        bad.map(([supersededBy], i) =>
          row({ story: i + 1, tests: [], supersededBy }),
        ),
      ),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      bad.map(([, property], i) => ["ledger-schema", `rows.${i}.${property}`]),
    );
  });

  test("a supersededBy naming a spec with no landed ledger is a finding", async () => {
    const unlanded = "https://github.com/rehbeinjarrod/scorpion/issues/500";
    const cwd = await makeRepo({
      [successorSpec]: successor[successorSpec],
      "docs/specs/in-flight-successor.ledger.json": ledger(
        [row({ tests: [] })],
        unlanded,
      ),
      [ledgerPath]: ledger([
        row({ tests: [], supersededBy: superseding }),
        row({
          story: 2,
          tests: [],
          supersededBy: { issue: unlanded, story: 1 },
        }),
      ]),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file, f.property]),
      [
        ["successor-ledger", ledgerPath, "rows.0.supersededBy.issue"],
        ["successor-ledger", ledgerPath, "rows.1.supersededBy.issue"],
        ["ledger-missing", successorSpec, undefined],
      ],
    );
    assert.match(result.findings[0]?.message ?? "", /the-successor\.md/);
    assert.match(result.findings[1]?.message ?? "", /issues\/500/);
  });

  test("a supersededBy naming a story or part the successor's ledger has no row for is a finding", async () => {
    const missing = [
      { issue: successorIssue, story: 3 },
      { issue: successorIssue, story: 1, part: "a" },
      { issue: successorIssue, story: 2, part: "c" },
      { issue: successorIssue, story: 2 },
    ];
    const cwd = await makeRepo({
      ...successor,
      [ledgerPath]: ledger(
        missing.map((supersededBy, i) =>
          row({ story: i + 1, tests: [], supersededBy }),
        ),
      ),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file, f.property]),
      [
        ["successor-story", ledgerPath, "rows.0.supersededBy.story"],
        ["successor-story", ledgerPath, "rows.1.supersededBy.part"],
        ["successor-story", ledgerPath, "rows.2.supersededBy.part"],
        ["successor-story", ledgerPath, "rows.3.supersededBy.part"],
      ],
    );
    const messages = result.findings.map((f) => f.message);
    assert.match(
      messages[0] ?? "",
      /story 3 of the-successor\.md, whose ledger has no row for it$/,
    );
    assert.match(
      messages[1] ?? "",
      /story 1a of the-successor\.md, whose ledger has no row for it$/,
    );
    assert.match(
      messages[2] ?? "",
      /story 2c of the-successor\.md, whose ledger has no row for it$/,
    );
    assert.match(
      messages[3] ?? "",
      /story 2 of the-successor\.md, which is split/,
    );
  });

  test("a superseded row that names tests or has a mutation, eval case or waiver breaks the schema", async () => {
    const supersededBy = superseding;
    const rows = [
      row({ supersededBy }),
      row({ story: 2, class: "enforcer", clause: 3, supersededBy }),
      row({ story: 3, tests: [], mutation: [mutation], supersededBy }),
      row({
        story: 4,
        class: "eval-only",
        clause: 4,
        tests: [],
        evalCase: ["evals/cases/a/b"],
        supersededBy,
      }),
      row({ ...evalOnly, story: 5, waiver, supersededBy }),
    ];
    const cwd = await makeRepo({
      ...successor,
      "tests/thing.test.ts": testFile,
      [ledgerPath]: ledger(rows),
    });
    const result = await check(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property, f.message]),
      [
        ["rows.0.tests", "A superseded row names no tests"],
        ["rows.0.mutation", "A superseded row has no mutations"],
        ["rows.1.tests", "A superseded row names no tests"],
        ["rows.1.mutation", "A superseded row has no mutations"],
        ["rows.2.mutation", "A superseded row has no mutations"],
        ["rows.3.evalCase", "A superseded row has no eval case"],
        ["rows.4.waiver", "A superseded row has no waiver"],
      ].map(([property, message]) => ["ledger-schema", property, message]),
    );
  });

  test("the JSON Schema also keeps a superseded row to its supersededBy", async () => {
    const schema = JSON.parse(
      await readFile(join(repoRoot, "schemas", "ledger.schema.json"), "utf8"),
    );
    const { oneOf, ...rule } = schema.properties.rows.items;
    for (const { properties } of oneOf) {
      const successorSchema = properties.supersededBy;
      assert.equal(successorSchema.type, "object");
      assert.equal(successorSchema.additionalProperties, false);
      assert.deepEqual(successorSchema.required, ["issue", "story"]);
      assert.equal(
        successorSchema.properties.issue.pattern,
        schema.properties.issue.pattern,
      );
      assert.equal(successorSchema.properties.story.type, "integer");
      assert.equal(successorSchema.properties.part.minLength, 1);
    }
    assert.deepEqual(rule, {
      if: { required: ["supersededBy"] },
      // biome-ignore lint/suspicious/noThenProperty: JSON Schema's keyword
      then: {
        properties: {
          tests: { maxItems: 0 },
          mutation: { type: "null" },
          evalCase: { type: "null" },
          waiver: { not: {} },
        },
      },
    });
  });

  test("a folder with no ledgers has no findings", async () => {
    const cwd = await makeRepo({});
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });
});

function landedSpec(stories: number, specIssue = issue): string {
  const items = Array.from(
    { length: stories },
    (_, i) => `${i + 1}. As the operator, I want story ${i + 1}.`,
  );
  return [
    "---",
    "type: spec",
    "status: built",
    "date: 2026-12-05",
    `issue: "${specIssue}"`,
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
    const message = result.findings[0]?.message ?? "";
    assert.match(message, /rename 99-a-landed-spec\.md to a-landed-spec\.md/);
    assert.match(
      message,
      /with no number, as its issue is its stable identifier/,
    );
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
    assert.deepEqual((await check(cwd)).findings, [
      {
        rule: "spec-name",
        file: specPath,
        message:
          "The landed spec a-landed-spec.md has no # title to be named after",
      },
    ]);
  });

  test("only a Markdown file whose front matter has an issue is a landed spec", async () => {
    const cwd = await makeRepo({
      "docs/specs/AGENTS.md": "# Rules\n",
      "docs/specs/no-issue.md": "---\ntype: note\n---\n\n# Note\n",
      "docs/specs/not-a-mapping.md": "---\njust text\n---\n\n# Note\n",
      "docs/specs/number.md": "---\nissue: 99\n---\n\n# Note\n",
      "docs/specs/copy.txt": landedSpec(1),
      "docs/specs/images/diagram.svg": "<svg/>",
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("when two landed specs carry one issue, its ledger is held to the first", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(1),
      "docs/specs/b-copy.md": landedSpec(2).replace(
        "# A landed spec",
        "# B copy",
      ),
      [landedLedgerPath]: ledger([row()]),
    });
    assert.deepEqual((await check(cwd)).findings, []);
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
    assert.equal(
      result.findings[0]?.message,
      "Story 1 is split over 2 rows, but row 1 has no part label",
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
    assert.equal(
      result.findings[0]?.message,
      'Story 2 has more than one row labelled part "a"',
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

  test("a nested list's items are not stories, and a story number may repeat", async () => {
    const cwd = await makeRepo({
      "tests/thing.test.ts": testFile,
      [specPath]: landedSpec(3)
        .replace("3. As the operator", "2. As the operator")
        .replace(
          "want story 1.",
          "want story 1.\n   1. A step.\n   7. Another step.",
        ),
      [landedLedgerPath]: ledger([row(), row({ story: 2 })]),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("stories with no row are reported in number order, whatever order the spec has them in", async () => {
    const cwd = await makeRepo({
      [specPath]: landedSpec(3).replace(
        "1. As the operator",
        "10. As the operator",
      ),
      [landedLedgerPath]: ledger([]),
    });
    assert.deepEqual(
      (await check(cwd)).findings.map((f) => f.message),
      [2, 3, 10].map((n) => `Story ${n} of a-landed-spec.md has no row`),
    );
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
  test("touched is no longer a command, and exits 2 with a usage that doesn't offer it", async () => {
    const result = await runSpecs({
      args: ["touched", "--base", "HEAD"],
      repoRoot,
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^Usage: specs <command>/);
    assert.doesNotMatch(result.stderr, /^ {2}touched\b/m);
  });

  test("an unknown command prints usage and exits 2", async () => {
    const result = await runSpecs({ args: ["nope"], repoRoot });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^Usage: specs/);
  });

  test("arguments a command can't use exit 2 with the reason, then usage", async () => {
    const cwd = await makeTempFolder("specs");
    const specs = join(cwd, "docs", "specs");
    const cases: [args: string[], reason: string][] = [
      [["check", "--nope"], "Unknown option '--nope'"],
      [["check"], `No specs folder at ${specs}`],
      [["pinned", "--nope"], "Unknown option '--nope'"],
      [
        ["pinned"],
        "pinned needs a ledger, --base <ref>, or --all for every ledger",
      ],
      [["pinned", "--all"], `No specs folder at ${specs}`],
      [["pinned", "a", "b"], "pinned takes only one ledger"],
      [
        ["pinned", "a", "--all"],
        "pinned takes only one of a ledger, --base and --all",
      ],
      [["closure", "--nope"], "Unknown option '--nope'"],
      [["closure"], "closure needs --base <ref>"],
    ];
    for (const [args, reason] of cases) {
      const result = await runSpecs({ args, repoRoot: cwd });
      assert.equal(result.exitCode, 2);
      assert.equal(result.stdout, "");
      assert.ok(result.stderr.startsWith(reason), result.stderr);
      assert.match(result.stderr, /\n\nUsage: specs/);
    }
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

describe("specs check: a spec's Supersedes section", () => {
  const newIssue = "https://github.com/rehbeinjarrod/scorpion/issues/418";
  const newSpecPath = "docs/specs/the-successor.md";
  const newLedgerPath = "docs/specs/the-successor.ledger.json";
  const oldRow = (story: number, overrides: Row = {}) =>
    row({ story, tests: [], ...overrides });
  const by = (story: number, part?: string) => ({
    supersededBy: { issue: newIssue, story, ...(part ? { part } : {}) },
  });
  const line = (claim: string, url = issue) =>
    `- [A landed spec](${url}) ${claim}`;

  async function checkWithSupersedes(
    lines: string[],
    oldRows: Row[],
    { newSpec = (text: string) => text, dropped = [] as string[] } = {},
  ) {
    const files: Record<string, string> = {
      [specPath]: landedSpec(3),
      [landedLedgerPath]: ledger(oldRows),
      [newSpecPath]: newSpec(
        withSupersedes(
          landedSpec(2, newIssue).replace("# A landed spec", "# The successor"),
          lines,
        ),
      ),
      [newLedgerPath]: ledger(
        [oldRow(1), oldRow(2, { part: "a" }), oldRow(2, { part: "late" })],
        newIssue,
      ),
    };
    for (const path of dropped) delete files[path];
    return check(await makeRepo(files));
  }

  const findings = (result: Awaited<ReturnType<typeof check>>) =>
    result.findings.map((f) => [f.rule, f.file, f.property]);

  test("a line and the supersededBy naming it back have no findings", async () => {
    const result = await checkWithSupersedes(
      [
        line("story 1: by story 1"),
        line("story 2, part early: by story 2, part late"),
      ],
      [
        oldRow(1, by(1)),
        oldRow(2, { part: "early", ...by(2, "late") }),
        oldRow(2, { part: "b" }),
        oldRow(3),
      ],
    );
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a spec with no Supersedes section, and no supersededBy naming it, has no findings", async () => {
    const result = await checkWithSupersedes(
      [],
      [oldRow(1), oldRow(2), oldRow(3)],
    );
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a line whose row has no supersededBy, or one naming another story, is a finding", async () => {
    const result = await checkWithSupersedes(
      [line("story 1: by story 1"), line("story 2: by story 1")],
      [oldRow(1), oldRow(2, by(2, "a")), oldRow(3)],
    );
    assert.equal(result.exitCode, 1);
    assert.deepEqual(findings(result), [
      ["successor-unlisted", landedLedgerPath, "rows.1.supersededBy"],
      ["supersedes-unmatched", newSpecPath, undefined],
      ["supersedes-unmatched", newSpecPath, undefined],
    ]);
    assert.match(
      result.findings[1]?.message ?? "",
      /story 1 of a-landed-spec\.md/,
    );
  });

  test("a supersededBy that the spec it names doesn't list is a finding", async () => {
    const unlanded = "https://github.com/rehbeinjarrod/scorpion/issues/500";
    const result = await checkWithSupersedes(
      [line("story 3: by story 1", unlanded), "- Not a line."],
      [oldRow(1), oldRow(2), oldRow(3, by(1))],
    );
    assert.equal(result.exitCode, 1);
    assert.deepEqual(findings(result), [
      ["successor-unlisted", landedLedgerPath, "rows.2.supersededBy"],
      ["supersedes-ledger", newSpecPath, undefined],
      ["supersedes-line", newSpecPath, undefined],
    ]);
    assert.match(
      result.findings[0]?.message ?? "",
      /Story 3 is superseded by story 1 of the-successor\.md, whose Supersedes section doesn't list it/,
    );
  });

  test("a line whose by story or part isn't the spec's own is a finding", async () => {
    const result = await checkWithSupersedes(
      [
        line("story 1: by story 7"),
        line("story 2: by story 1, part c"),
        line("story 3: by story 2, part c"),
      ],
      [oldRow(1, by(7)), oldRow(2, by(1, "c")), oldRow(3, by(2, "c"))],
    );
    assert.equal(result.exitCode, 1);
    const own = result.findings.filter((f) => f.file === newSpecPath);
    assert.deepEqual(
      own.map((f) => f.rule),
      ["supersedes-by", "supersedes-by", "supersedes-by"],
    );
    assert.equal(
      own[0]?.message,
      `The Supersedes line "${line("story 1: by story 7")}" names story 7 as the successor, which isn't one of the-successor.md's own`,
    );
  });

  test("a line naming a landed spec with no ledger, or in a spec with no ledger of its own, is a finding", async () => {
    const result = await checkWithSupersedes(
      [line("story 1: by story 1")],
      [oldRow(1), oldRow(2), oldRow(3)],
      { dropped: [landedLedgerPath, newLedgerPath] },
    );
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [
        ["supersedes-by", newSpecPath],
        ["supersedes-ledger", newSpecPath],
        ["ledger-missing", specPath],
        ["ledger-missing", newSpecPath],
      ],
    );
    assert.equal(
      result.findings[1]?.message,
      `The Supersedes line "${line("story 1: by story 1")}" names a-landed-spec.md, which has no landed ledger`,
    );
  });

  test("a section is read to the next level-two heading or the end of the spec, bullets only, through any subheading", async () => {
    const result = await checkWithSupersedes(
      [],
      [oldRow(1), oldRow(2), oldRow(3)],
      {
        newSpec: (text) =>
          `${text}\n## Supersedes\n\nA note.\n\n### Group\n\n- Not a line.\n`,
      },
    );
    assert.deepEqual(findings(result), [
      ["supersedes-line", newSpecPath, undefined],
    ]);
  });

  test("a line naming a spec with no landed ledger, or a story or part its ledger has no row for, is a finding", async () => {
    const unlanded = "https://github.com/rehbeinjarrod/scorpion/issues/500";
    const result = await checkWithSupersedes(
      [
        line("story 1: by story 1", unlanded),
        line("story 4: by story 1"),
        line("story 2, part z: by story 1"),
      ],
      [oldRow(1), oldRow(2), oldRow(3)],
    );
    assert.equal(result.exitCode, 1);
    assert.deepEqual(findings(result), [
      ["supersedes-ledger", newSpecPath, undefined],
      ["supersedes-story", newSpecPath, undefined],
      ["supersedes-story", newSpecPath, undefined],
    ]);
    assert.match(result.findings[0]?.message ?? "", /issues\/500/);
    assert.equal(
      result.findings[1]?.message,
      `The Supersedes line "${line("story 4: by story 1")}" names story 4 of a-landed-spec.md, whose ledger has no row for it`,
    );
  });

  test("only a plain level-two Supersedes heading after the stories is the section", async () => {
    const prose = [
      "- A spec declares each story it supersedes.",
      "- Closure copies it.",
    ];
    for (const heading of [
      "### Supersedes",
      "## `Supersedes`",
      "# Supersedes",
    ]) {
      const cwd = await makeRepo({
        [specPath]: landedSpec(1).replace(
          "## Implementation Decisions",
          `## Implementation Decisions\n\n${heading}\n\n${prose.join("\n")}\n`,
        ),
        [landedLedgerPath]: ledger([oldRow(1)]),
      });
      const result = await check(cwd);
      assert.deepEqual(result.findings, [], heading);
    }
    const before = landedSpec(1).replace(
      "## User Stories",
      `## Supersedes\n\n${prose.join("\n")}\n\n## User Stories`,
    );
    const cwd = await makeRepo({
      [specPath]: before,
      [landedLedgerPath]: ledger([oldRow(1)]),
    });
    assert.deepEqual((await check(cwd)).findings, []);
  });

  test("a line that doesn't read link, story and by story, in that form, is a finding", async () => {
    const malformed = [
      "- story 1: by story 1",
      line("story 1 by story 1"),
      line("story one: by story 1"),
      line("story 1: by 1"),
      line("story 0: by story 1"),
      `- See [A landed spec](${issue}) story 1: by story 1`,
      `- See ${line("story 1: by story 1")}`,
      `${line("story 1: by story 1")} and more`,
    ];
    const result = await checkWithSupersedes(malformed, [
      oldRow(1),
      oldRow(2),
      oldRow(3),
    ]);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      findings(result),
      malformed.map(() => ["supersedes-line", newSpecPath, undefined]),
    );
    assert.equal(
      result.findings[0]?.message,
      'The Supersedes line "- story 1: by story 1" must read `- [<spec title>](<issue URL>) story <n>[, part <x>]: by story <m>[, part <y>]`',
    );
  });

  test("the spec template's Supersedes line, filled in, lists the row it supersedes", async () => {
    const successorSpec = await fillTemplate("spec.md", {
      title: "The successor",
      issue: newIssue,
      "superseded spec title": "A landed spec",
      "superseded spec issue": issue,
      n: "1",
      m: "1",
    });
    const cwd = await makeRepo({
      [specPath]: landedSpec(1),
      [landedLedgerPath]: ledger([oldRow(1, by(1))]),
      [newSpecPath]: successorSpec,
      [newLedgerPath]: ledger([oldRow(1)], newIssue),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });
});

function withSupersedes(spec: string, lines: string[]): string {
  if (lines.length === 0) return spec;
  return spec.replace(
    "## Implementation Decisions",
    `## Supersedes\n\n${lines.join("\n")}\n\n## Implementation Decisions`,
  );
}
