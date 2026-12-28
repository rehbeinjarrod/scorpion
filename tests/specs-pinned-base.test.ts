import assert from "node:assert/strict";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { runSpecs } from "../src/specs/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

async function writeFiles(cwd: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(cwd, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

type Row = Record<string, unknown>;

const breakAdd = { file: "src/add.ts", text: "a + b", replacement: "a - b" };
const missed = { file: "src/add.ts", text: "unused", replacement: "unread" };

function pinnedRow(story: number, overrides: Row = {}): Row {
  return {
    story,
    class: "test",
    clause: 2,
    tests: [{ file: "tests/add.test.js", name: "adds" }],
    deletion: "Adding stops",
    mutation: [breakAdd],
    evalCase: null,
    ...overrides,
  };
}

function doneRow(story: number, overrides: Row = {}): Row {
  return {
    story,
    class: "done",
    clause: 0,
    tests: [],
    deletion: "Done in PR 1",
    mutation: null,
    evalCase: null,
    ...overrides,
  };
}

function ledger(...rows: Row[]): string {
  const issue = "https://github.com/o/r/issues/1";
  return `${JSON.stringify({ issue, rows }, null, 2)}\n`;
}

const alpha = "docs/specs/alpha.ledger.json";
const beta = "docs/specs/beta.ledger.json";
const unlanded = "docs/specs/unlanded.ledger.json";

const base = {
  "package.json": '{ "type": "module" }\n',
  "src/add.ts":
    "export const add = (a, b) => a + b;\nexport const unused = 0;\n",
  "tests/add.test.js": `import assert from "node:assert/strict";
import { test } from "node:test";
import { add } from "../src/add.ts";
test("adds", () => assert.equal(add(1, 2), 3));
`,
  "docs/specs/alpha.md": "spec\n",
  [alpha]: ledger(pinnedRow(1), pinnedRow(2), doneRow(3)),
  "docs/specs/beta.md": "spec\n",
  [beta]: ledger(pinnedRow(1)),
};

function commitAll(cwd: string, message: string) {
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "--allow-empty", "-m", message);
}

async function makeBranch(files: Record<string, string> = {}): Promise<string> {
  const cwd = await makeTempFolder("pinned-base");
  git(cwd, "init", "--quiet", "--initial-branch=main");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "commit.gpgsign", "false");
  await writeFiles(cwd, { ...base, ...files });
  commitAll(cwd, "base");
  git(cwd, "switch", "--quiet", "-c", "work");
  return cwd;
}

async function pinnedBase(cwd: string, ref = "main") {
  const tempFolder = await makeTempFolder("pinned-base-temp");
  const result = await runSpecs({
    args: ["pinned", "--base", ref],
    repoRoot: cwd,
    childEnv: cleanEnv(),
    tempFolder,
  });
  return {
    ...result,
    json: result.stdout === "" ? undefined : JSON.parse(result.stdout),
    left: await readdir(tempFolder),
  };
}

function pinnedBaseWithoutClone(cwd: string) {
  return runSpecs({
    args: ["pinned", "--base", "main"],
    repoRoot: cwd,
    childEnv: cleanEnv(),
    tempFolder: join(cwd, "no-such-folder"),
  });
}

const nothing = { findings: [], settled: [], judge: [] };

const judged = (path: string, story: number, ...causes: string[]) => ({
  ledger: path,
  story,
  causes,
});

const edited = (path: string, story: number) =>
  judged(path, story, "row-edited");

describe("specs pinned --base: the rows it lists", () => {
  test("lists a row the diff adds or edits, committed, uncommitted or untracked, and no other", async () => {
    const cwd = await makeBranch();
    const changed = pinnedRow(2, { deletion: "Adding halts" });
    await writeFiles(cwd, {
      [alpha]: ledger(pinnedRow(1), changed, doneRow(3)),
    });
    commitAll(cwd, "edit a row");
    await writeFiles(cwd, {
      [beta]: ledger(pinnedRow(1), pinnedRow(2, { part: "b" })),
      "docs/specs/gamma.md": "spec\n",
      "docs/specs/gamma.ledger.json": ledger(pinnedRow(7)),
    });
    const result = await pinnedBase(cwd);
    assert.deepEqual(result.json, {
      findings: [],
      settled: [],
      judge: [
        edited(alpha, 2),
        { ledger: beta, story: 2, part: "b", causes: ["row-edited"] },
        edited("docs/specs/gamma.ledger.json", 7),
      ],
    });
    assert.equal(result.exitCode, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.deepEqual(result.left, []);
  });

  test("leaves out rows that only move, or are laid out differently", async () => {
    const cwd = await makeBranch();
    const issue = "https://github.com/o/r/issues/1";
    const rows = [doneRow(3), pinnedRow(2), pinnedRow(1)];
    await writeFiles(cwd, { [alpha]: JSON.stringify({ rows, issue }) });
    assert.deepEqual((await pinnedBase(cwd)).json, nothing);
  });

  test("lists a row added as a copy of another", async () => {
    const cwd = await makeBranch();
    await writeFiles(cwd, {
      [alpha]: ledger(pinnedRow(1), pinnedRow(2), doneRow(3), doneRow(3)),
    });
    assert.deepEqual((await pinnedBase(cwd)).json.judge, [edited(alpha, 3)]);
  });

  test("compares with the merge base, so rows main edited since aren't listed", async () => {
    const cwd = await makeBranch();
    commitAll(cwd, "work");
    git(cwd, "switch", "--quiet", "main");
    await writeFiles(cwd, { [alpha]: ledger(doneRow(1)) });
    commitAll(cwd, "main moves on");
    git(cwd, "switch", "--quiet", "work");
    assert.deepEqual((await pinnedBase(cwd)).json, nothing);
  });

  test("leaves out a superseded row, and a ledger with no landed spec", async () => {
    const cwd = await makeBranch();
    const supersededBy = {
      issue: "https://github.com/o/r/issues/2",
      story: 4,
    };
    await writeFiles(cwd, {
      [alpha]: ledger(
        pinnedRow(1, { tests: [], mutation: null, supersededBy }),
        pinnedRow(2),
        doneRow(3),
      ),
      [unlanded]: ledger(pinnedRow(1, { mutation: [missed] })),
    });
    const result = await pinnedBase(cwd);
    assert.deepEqual(result.json, nothing);
    assert.equal(result.exitCode, 0);
  });

  test("lists every row of a ledger that didn't match the schema at the merge base", async () => {
    const cwd = await makeBranch({ [beta]: "not json\n" });
    await writeFiles(cwd, { [beta]: ledger(doneRow(1), doneRow(2)) });
    const { json } = await pinnedBase(cwd);
    assert.deepEqual(json.judge, [edited(beta, 1), edited(beta, 2)]);
  });

  test("lists an edited row that names no tests, and makes no clone to prove nothing", async () => {
    const cwd = await makeBranch();
    const unchanged = await pinnedBaseWithoutClone(cwd);
    assert.equal(unchanged.exitCode, 0, unchanged.stderr);
    assert.deepEqual(JSON.parse(unchanged.stdout), nothing);
    await writeFiles(cwd, {
      [alpha]: ledger(
        pinnedRow(1),
        pinnedRow(2, { tests: [], mutation: null }),
        doneRow(3, { deletion: "Done in PR 2" }),
      ),
    });
    const result = await pinnedBaseWithoutClone(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      ...nothing,
      judge: [edited(alpha, 2), edited(alpha, 3)],
    });
  });
});

const addTests = base["tests/add.test.js"];
const addSource = base["src/add.ts"];
const unparseable = "const = ;\n";

const everyPinnedRow = (...causes: string[]) => [
  judged(alpha, 1, ...causes),
  judged(alpha, 2, ...causes),
  judged(beta, 1, ...causes),
];

describe("specs pinned --base: the causes a row's pin gives", () => {
  for (const [change, tests] of [
    [
      "options changed",
      addTests.replace('"adds", ', '"adds", { only: true }, '),
    ],
    ["became test.skip", addTests.replace("test(", "test.skip(")],
    ["was renamed", addTests.replace('"adds"', '"sums"')],
    ["is gone", addTests.replace(/^test\(.*\n/m, "")],
  ] as const) {
    test(`lists a row when the test it names ${change}`, async () => {
      const cwd = await makeBranch();
      assert.notEqual(tests, addTests);
      await writeFiles(cwd, { "tests/add.test.js": tests });
      const { json } = await pinnedBase(cwd);
      assert.deepEqual(
        json.judge.map(({ causes }: { causes: string[] }) => causes[0]),
        ["test-changed", "test-changed", "test-changed"],
      );
    });
  }

  test("lists a row when the body of the test it names changed, though its proof passes", async () => {
    const cwd = await makeBranch();
    await writeFiles(cwd, {
      "tests/add.test.js": addTests.replace("add(1, 2), 3", "add(1, 3), 4"),
    });
    const result = await pinnedBase(cwd);
    assert.deepEqual(result.json, {
      ...nothing,
      judge: everyPinnedRow("test-changed"),
    });
    assert.equal(result.exitCode, 0, result.stderr);
  });

  test("lists a row when the file of a test it names is deleted", async () => {
    const cwd = await makeBranch();
    await rm(join(cwd, "tests/add.test.js"));
    const { json } = await pinnedBase(cwd);
    assert.deepEqual(
      json.judge,
      everyPinnedRow("test-changed", "proof-finding"),
    );
  });

  test("lists a row when either of two tests with the title it names changed", async () => {
    const twin = `${addTests}test("adds", () => assert.equal(add(2, 2), 4));\n`;
    const cwd = await makeBranch({ "tests/add.test.js": twin });
    await writeFiles(cwd, {
      "tests/add.test.js": twin.replace("add(2, 2), 4", "add(2, 3), 5"),
    });
    const { json } = await pinnedBase(cwd);
    assert.deepEqual(json.judge, everyPinnedRow("test-changed"));
  });

  test("leaves a row alone when another test in the file is added, changed or removed, or its own only moves", async () => {
    const other = 'test("other", () => {});\n';
    const cwd = await makeBranch({ "tests/add.test.js": addTests + other });
    for (const tests of [
      addTests.replace('test("adds"', 'test("new", () => {});\ntest("adds"'),
      addTests + other.replace("{}", "{ add(0, 0); }"),
      addTests,
    ]) {
      await writeFiles(cwd, { "tests/add.test.js": tests });
      const result = await pinnedBaseWithoutClone(cwd);
      assert.equal(result.exitCode, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout), nothing);
    }
  });

  test("lists a row when a mutation's text goes missing, becomes repeated, or loses its file", async () => {
    const cwd = await makeBranch();
    const source = join(cwd, "src/add.ts");
    for (const change of [
      () => writeFile(source, addSource.replace("a + b", "b + a")),
      () =>
        writeFile(source, `${addSource}export const sum = (a, b) => a + b;\n`),
      () => rm(source),
    ]) {
      await change();
      const { json } = await pinnedBase(cwd);
      assert.deepEqual(
        json.judge,
        everyPinnedRow("mutation-text", "proof-finding"),
      );
    }
  });

  test("leaves a row alone when a mutation's text still appears once in a changed file, or didn't at the merge base", async () => {
    const stale = { mutation: [breakAdd, { ...missed, text: "nowhere" }] };
    const cwd = await makeBranch({ [beta]: ledger(pinnedRow(1, stale)) });
    await writeFiles(cwd, {
      "src/add.ts": addSource.replace("unused = 0", "unused = 1"),
    });
    const result = await pinnedBaseWithoutClone(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), nothing);
  });

  test("lists a row whose test file can't be parsed now, at the merge base, or at both", async () => {
    const broken = { "tests/add.test.js": addTests + unparseable };
    const nowOnly = await makeBranch();
    await writeFiles(nowOnly, broken);
    assert.deepEqual(
      (await pinnedBase(nowOnly)).json.judge,
      everyPinnedRow("file-unparsed", "proof-finding"),
    );
    const both = await makeBranch(broken);
    assert.deepEqual(
      (await pinnedBase(both)).json.judge,
      everyPinnedRow("file-unparsed", "proof-finding"),
    );
    await writeFiles(both, { "tests/add.test.js": addTests });
    assert.deepEqual(
      (await pinnedBase(both)).json.judge,
      everyPinnedRow("file-unparsed"),
    );
  });

  test("lists a row whose test file has an error a parser can recover from", async () => {
    const cwd = await makeBranch();
    for (const invalid of [
      "const x = 1; const x = 2;\n",
      "function f() { await f(); }\n",
      "let y = 1 1;\n",
    ]) {
      await writeFiles(cwd, { "tests/add.test.js": addTests + invalid });
      const { json } = await pinnedBase(cwd);
      assert.deepEqual(
        json.judge,
        everyPinnedRow("file-unparsed", "proof-finding"),
        invalid,
      );
    }
  });

  test("lists the text cause of an edited row whose new text its file lacks", async () => {
    const cwd = await makeBranch();
    const lacking = { mutation: [{ ...missed, text: "nowhere" }] };
    await writeFiles(cwd, {
      [alpha]: ledger(pinnedRow(1), pinnedRow(2, lacking), doneRow(3)),
    });
    assert.deepEqual((await pinnedBase(cwd)).json.judge, [
      judged(alpha, 2, "row-edited", "mutation-text", "proof-finding"),
    ]);
  });

  test("lists a row whose mutation is of a TypeScript file that can't be parsed, and leaves alone one of any other file", async () => {
    const readme = { file: "README.md", text: "Adds", replacement: "Takes" };
    const typed = { file: "src/typed.ts", text: "sum", replacement: "total" };
    const data = { file: "data.json", text: "sum", replacement: "total" };
    const module = { ...typed, file: "src/typed.mts" };
    const javaScript = { ...typed, file: "src/plain.js" };
    const cwd = await makeBranch({
      "README.md": "Adds = ;\n",
      "data.json": '{ "sum": 0 }\n',
      "src/typed.ts": "export const sum = 0;\n",
      "src/typed.mts": "export const sum = 0;\n",
      "src/plain.js": "export const sum = 0;\n",
      [alpha]: ledger(
        pinnedRow(1, { mutation: [breakAdd, readme, data, javaScript] }),
      ),
      [beta]: ledger(
        pinnedRow(1, { mutation: [breakAdd, typed] }),
        pinnedRow(2, { mutation: [breakAdd, module] }),
      ),
    });
    await writeFiles(cwd, {
      "README.md": "Adds = ;\n\n# More\n",
      "src/typed.ts": `export const sum = 0;\n${unparseable}`,
      "src/typed.mts": `export const sum = 0;\n${unparseable}`,
      "src/plain.js": `export const sum = 0;\n${unparseable}`,
    });
    const { json } = await pinnedBase(cwd);
    assert.deepEqual(json.judge, [
      judged(beta, 1, "file-unparsed", "proof-finding"),
      judged(beta, 2, "file-unparsed", "proof-finding"),
    ]);
  });

  test("lists a row whose mutated file couldn't be parsed at the merge base, and can now", async () => {
    const cwd = await makeBranch({ "src/add.ts": addSource + unparseable });
    await writeFiles(cwd, { "src/add.ts": addSource });
    assert.deepEqual(
      (await pinnedBase(cwd)).json.judge,
      everyPinnedRow("file-unparsed"),
    );
  });

  test("lists every cause that applies to a row, each once", async () => {
    const other = { file: "tests/other.test.js", name: "other" };
    const row = pinnedRow(1, {
      tests: [{ file: "tests/add.test.js", name: "adds" }, other],
      mutation: [breakAdd, missed],
    });
    const cwd = await makeBranch({
      "tests/other.test.js": 'test("other", () => {});\n',
      [alpha]: ledger(row, doneRow(3)),
      [beta]: ledger(doneRow(1)),
    });
    await writeFiles(cwd, {
      "src/add.ts": "export const nothing = 0;\n",
      "tests/add.test.js": addTests.replace("1, 2", "2, 1"),
      "tests/other.test.js": unparseable,
      [alpha]: ledger({ ...row, deletion: "Adding halts" }, doneRow(3)),
    });
    const { json } = await pinnedBase(cwd);
    assert.deepEqual(json.judge, [
      judged(
        alpha,
        1,
        "row-edited",
        "test-changed",
        "mutation-text",
        "file-unparsed",
        "proof-finding",
      ),
    ]);
  });
});

const sharedTests = `import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { add } from "../src/add.ts";
import { other } from "./other.js";
const three = 3;
const lone = 0;
process.env.FILE_SETUP = "1";
function sum() {
  return add(1, 2);
}
const check = () => assert.equal(sum(), three);
beforeEach(() => {});
test("adds", () => check());
describe("group", () => {
  const two = 2;
  beforeEach(() => {});
  process.env.GROUP_SETUP = "1";
  test("grouped", () => assert.equal(add(two, 0), 2));
});
describe("neighbour", () => {
  beforeEach(() => other);
  test("lone", () => assert.equal(add(0, 0), lone));
});
`;

const sharedBase = {
  "tests/add.test.js": sharedTests,
  "tests/other.js": "export const other = 0;\n",
  [alpha]: ledger(
    ...["adds", "grouped", "lone"].map((name, index) =>
      pinnedRow(index + 1, {
        tests: [{ file: "tests/add.test.js", name }],
        mutation: [
          {
            ...breakAdd,
            replacement: name === "adds" ? "a - b" : "a + b + 1",
          },
        ],
      }),
    ),
  ),
  [beta]: ledger(doneRow(1)),
};

const settledRow = (path: string, story: number) => ({ ledger: path, story });

describe("specs pinned --base: the code a row's test shares", () => {
  for (const [change, from, to, stories] of [
    [
      "a constant it reaches through a helper",
      "three = 3",
      "three = 1 + 2",
      [1],
    ],
    ["a helper it reaches through another", "add(1, 2)", "add(2, 1)", [1]],
    [
      "a helper it calls",
      "assert.equal(sum()",
      "assert.strictEqual(sum()",
      [1],
    ],
    [
      "a hook of the describe block around it",
      "two = 2;\n  beforeEach(() => {})",
      "two = 2;\n  beforeEach(() => add)",
      [2],
    ],
    [
      "a declaration of the describe block around it",
      "two = 2",
      "two = +2",
      [2],
    ],
    ["a constant it names", "lone = 0", "lone = +0", [3]],
    [
      "a setup statement of the describe block around it",
      'GROUP_SETUP = "1"',
      'GROUP_SETUP = "2"',
      [2],
    ],
    [
      "a setup statement at the top of its file",
      'FILE_SETUP = "1"',
      'FILE_SETUP = "2"',
      [1, 2, 3],
    ],
    [
      "a hook at the top of its file",
      "\nbeforeEach(() => {})",
      "\nbeforeEach(() => add)",
      [1, 2, 3],
    ],
    [
      "the import line of a name its describe block's hook uses",
      "{ other }",
      "{ other, other as again }",
      [3],
    ],
  ] as const) {
    test(`settles only the rows whose test uses it: ${change}`, async () => {
      const cwd = await makeBranch(sharedBase);
      const tests = sharedTests.replace(from, to);
      assert.notEqual(tests, sharedTests);
      await writeFiles(cwd, { "tests/add.test.js": tests });
      const result = await pinnedBase(cwd);
      assert.deepEqual(result.json, {
        ...nothing,
        settled: stories.map((story) => settledRow(alpha, story)),
      });
      assert.equal(result.exitCode, 0, result.stderr);
    });
  }

  test("settles a row whose test reaches changed code by each kind of declaration", async () => {
    const kinds = `import { test } from "node:test";
import { add } from "../src/add.ts";
const { a, key: [b, ...c], ...d } = { a: 1, key: [2, 3], z: 4 };
const [e = 5] = [];
let f = 6, g = 7;
class H {}
export const i = 9;
export function j() {}
export default function k() {}
type L = 12;
const m = {};
const n = 14;
test("reads", () => { if (add(1, 2) !== 3) throw new Error(); READ; });
test("idle", () => { if (add(1, 2) !== 3) throw new Error(); });
`;
    const file = "tests/kinds.test.ts";
    const reads = { tests: [{ file, name: "reads" }] };
    for (const [read, from, to] of [
      ["a", "a: 1", "a: 0"],
      ["b", "a: 1", "a: 0"],
      ["c", "a: 1", "a: 0"],
      ["d", "a: 1", "a: 0"],
      ["e", "e = 5", "e = 0"],
      ["g", "g = 7", "g = 0"],
      ["new H()", "class H {}", "class H { x = 0 }"],
      ["i", "i = 9", "i = 0"],
      ["j()", "j() {}", "j() { return 0; }"],
      ["k()", "k() {}", "k() { return 0; }"],
      ["0 as unknown as L", "L = 12", "L = 0"],
      ["({ n })", "n = 14", "n = 0"],
      ["m[n]", "n = 14", "n = 0"],
    ] as const) {
      const source = kinds.replace("READ", read);
      const cwd = await makeBranch({
        [file]: source,
        [alpha]: ledger(
          pinnedRow(1, reads),
          pinnedRow(2, { tests: [{ file, name: "idle" }] }),
        ),
        [beta]: ledger(doneRow(1)),
      });
      const changed = source.replace(from, to);
      assert.notEqual(changed, source);
      await writeFiles(cwd, { [file]: changed });
      const { json } = await pinnedBase(cwd);
      assert.deepEqual(
        json,
        { ...nothing, settled: [settledRow(alpha, 1)] },
        read,
      );
    }
  });

  test("leaves a row alone when the changed code only shares a name with a property or an import's original name", async () => {
    const source = `import { test } from "node:test";
import { add, unused as spare } from "../src/add.ts";
const key = 1;
const unused = 2;
const box = { key: 3 };
test("adds", () => { if (add(1, 2) !== box.key + spare) throw new Error(); });
`;
    const cwd = await makeBranch({ "tests/add.test.js": source });
    await writeFiles(cwd, {
      "tests/add.test.js": source
        .replace("key = 1", "key = 0")
        .replace("unused = 2", "unused = 0"),
    });
    const result = await pinnedBaseWithoutClone(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), nothing);
  });

  test("leaves a row alone when code its test uses only moves, code it doesn't use is added, or a file it imports changes", async () => {
    const cwd = await makeBranch(sharedBase);
    const three = "const three = 3;\n";
    await writeFiles(cwd, {
      "tests/add.test.js": `${sharedTests.replace(three, "")}${three}const extra = 0;\n`,
      "tests/other.js": "export const other = 1;\n",
    });
    const result = await pinnedBaseWithoutClone(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), nothing);
  });

  test("leaves a row alone when the changed declaration only mentions a name its test uses", async () => {
    const file = "tests/mentions.test.ts";
    const source = `import { test } from "node:test";
import { add } from "../src/add.ts";
const key = 1;
const fallback = 2;
type Shape = { key?: number };
const { key: width = fallback }: Shape = {};
export default function () {}
test("adds", () => {
  if (add(key, fallback as Shape as number) !== 3) throw new Error();
});
`;
    const cwd = await makeBranch({
      [file]: source,
      [alpha]: ledger(pinnedRow(1, { tests: [{ file, name: "adds" }] })),
    });
    await writeFiles(cwd, { [file]: source.replace("= {};", "= { key: 7 };") });
    const result = await pinnedBaseWithoutClone(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), nothing);
  });

  for (const [block, open] of [
    ["suite", 'suite("group", () => {'],
    ["describe.only", 'describe.only("group", () => {'],
    ["suite.only", 'suite.only("group", () => {'],
    ["an outer test", 'test("group", async (t) => {'],
  ] as const) {
    test(`settles only the rows whose test is inside a changed block: ${block}`, async () => {
      const inner = block === "an outer test" ? "await t.test" : "test";
      const source = `import { describe, suite, test } from "node:test";
import { add } from "../src/add.ts";
const check = (sum) => { if (add(1, 2) !== sum) throw new Error(); };
test("adds", () => check(3));
${open}
  const three = 3;
  ${inner}("grouped", () => check(three));
});
`;
      const cwd = await makeBranch({
        ...sharedBase,
        "tests/add.test.js": source,
        [alpha]: ledger(
          pinnedRow(1),
          pinnedRow(2, {
            tests: [{ file: "tests/add.test.js", name: "grouped" }],
          }),
        ),
      });
      await writeFiles(cwd, {
        "tests/add.test.js": source.replace("three = 3", "three = 1 + 2"),
      });
      assert.deepEqual((await pinnedBase(cwd)).json, {
        ...nothing,
        settled: [settledRow(alpha, 2)],
      });
    });
  }

  test("lists only test-changed when the test a row names is new", async () => {
    const cwd = await makeBranch({
      "tests/add.test.js": addTests.replace('"adds"', '"sums"'),
    });
    await writeFiles(cwd, { "tests/add.test.js": addTests });
    assert.deepEqual(
      (await pinnedBase(cwd)).json.judge,
      everyPinnedRow("test-changed"),
    );
  });

  test("leaves a row alone when a statement registering other tests changes, at the top of its file or in its describe block", async () => {
    const cases = "for (const n of [1]) test(String(n), () => {});\n";
    const suites = "if (three) describe('more', () => {});\n";
    const source = (loop: string, branch: string) =>
      `${sharedTests.replace("  const two", `${loop}${branch}  const two`)}${loop}${branch}`;
    const cwd = await makeBranch({
      ...sharedBase,
      "tests/add.test.js": source(cases, suites),
    });
    await writeFiles(cwd, {
      "tests/add.test.js": source(
        cases.replace("[1]", "[1, 2]"),
        suites.replace("more", "others"),
      ),
    });
    const result = await pinnedBaseWithoutClone(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), nothing);
  });

  test("settles a row when a declaration of its describe block that registers tests changes", async () => {
    const source = sharedTests.replace(
      "  const two",
      "  const more = () => test('more', () => {});\n  const two",
    );
    const cwd = await makeBranch({
      ...sharedBase,
      "tests/add.test.js": source,
    });
    await writeFiles(cwd, {
      "tests/add.test.js": source.replace("'more', ", "'others', "),
    });
    assert.deepEqual((await pinnedBase(cwd)).json, {
      ...nothing,
      settled: [settledRow(alpha, 2)],
    });
  });

  test("settles a row when a hook around its test is added, or calls a helper that changed", async () => {
    const source = sharedTests
      .replace("two = 2;\n  beforeEach(() => {})", "two = 2;\n  after(tidy)")
      .replace("beforeEach, describe", "after, beforeEach, describe")
      .replace("const lone", "function tidy() {}\nconst lone");
    const cwd = await makeBranch({
      ...sharedBase,
      "tests/add.test.js": source,
    });
    for (const [from, to] of [
      ["tidy() {}", "tidy() { return 0; }"],
      ["after(tidy);", "after(tidy);\n  after(tidy);"],
      ["  after(tidy);\n", ""],
    ] as const) {
      const changed = source.replace(from, to);
      assert.notEqual(changed, source);
      await writeFiles(cwd, { "tests/add.test.js": changed });
      const { json } = await pinnedBase(cwd);
      assert.deepEqual(json, { ...nothing, settled: [settledRow(alpha, 2)] });
    }
  });

  test("a settled row of a split story carries its part", async () => {
    const cwd = await makeBranch({
      ...sharedBase,
      [alpha]: ledger(pinnedRow(1, { part: "a" })),
    });
    await writeFiles(cwd, {
      "tests/add.test.js": sharedTests.replace("three = 3", "three = 1 + 2"),
    });
    assert.deepEqual((await pinnedBase(cwd)).json, {
      ...nothing,
      settled: [{ ledger: alpha, story: 1, part: "a" }],
    });
  });

  test("leaves a row to judge when it has any other cause, or its proof fails", async () => {
    const shared = sharedTests.replace("three = 3", "three = 1 + 2");
    for (const [files, causes] of [
      [
        { [alpha]: ledger(pinnedRow(1, { deletion: "Adding halts" })) },
        ["row-edited", "shared-code"],
      ],
      [
        { "tests/add.test.js": shared.replace("check());", "{ check(); });") },
        ["test-changed", "shared-code"],
      ],
      [
        { "tests/add.test.js": shared.replace("three = 1 + 2", "three = 4") },
        ["shared-code", "proof-finding"],
      ],
      [
        { "tests/add.test.js": shared.replace("equal(sum()", "ok(sum()") },
        ["shared-code", "proof-finding"],
      ],
    ] as const) {
      const cwd = await makeBranch({
        ...sharedBase,
        [alpha]: ledger(pinnedRow(1)),
      });
      await writeFiles(cwd, { "tests/add.test.js": shared, ...files });
      const { json, exitCode } = await pinnedBase(cwd);
      const proofFails = causes.some((cause) => cause === "proof-finding");
      assert.deepEqual(json.settled, []);
      assert.deepEqual(json.judge, [judged(alpha, 1, ...causes)]);
      assert.equal(json.findings.length > 0, proofFails);
      assert.equal(exitCode, proofFails ? 1 : 0);
    }
  });
});

const aroundBase = {
  "src/bundle.mjs": "export const sum = () => {\n  const noted = 0;\n};\n",
  "src/add.ts": `// Sums
export const add = (a, b) => {
  const noted = 0;
  return a + b;
};
export const unused = 0;
`,
  "README.md": `---
status: draft
---

Preamble.

# Adds

Intro.

## Rules

It counts apples.
It counts pears.

It stops there.

- It adds two numbers.
  - It takes a zero.
  - It takes a sign.
- It rounds nothing.

  It keeps fractions.

  ~~~text
  half
  ~~~

| Sign | Name  |
| ---- | ----- |
| +    | plus  |
| -    | minus |

> She said sums.
>
> He said totals.

[^1]: Noted first.

    Noted second.

\`\`\`text
# Not a heading
sample
\`\`\`

## Limits

None.
`,
  "data.json": '{ "adds": true, "limit": 0 }\n',
  "data.yaml": "# Adds\nadds: true\nlimit: 0\n",
  "data.tsv": "adds\ttrue\nlimit\t0\n",
};

const mutationOf = (file: string, text: string) => ({
  mutation: [{ file, text, replacement: "gone" }],
});

async function changeFile(
  file: keyof typeof aroundBase,
  row: Row,
  from: string,
  to: string,
) {
  const cwd = await makeBranch({
    ...aroundBase,
    [alpha]: ledger(pinnedRow(1, row)),
    [beta]: ledger(doneRow(1)),
  });
  const changed = aroundBase[file].replace(from, to);
  assert.notEqual(changed, aroundBase[file]);
  await writeFiles(cwd, { [file]: changed });
  return cwd;
}

async function assertListedForSurroundings(
  file: keyof typeof aroundBase,
  text: string,
  from: string,
  to: string,
) {
  const cwd = await changeFile(file, mutationOf(file, text), from, to);
  const { json } = await pinnedBase(cwd);
  assert.deepEqual(json.judge, [
    judged(alpha, 1, "mutation-surroundings", "proof-finding"),
  ]);
}

async function assertLeftAlone(
  file: keyof typeof aroundBase,
  text: string,
  from: string,
  to: string,
) {
  const cwd = await changeFile(file, mutationOf(file, text), from, to);
  const result = await pinnedBaseWithoutClone(cwd);
  assert.equal(result.exitCode, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), nothing);
}

describe("specs pinned --base: what surrounds a row's mutation", () => {
  test("leaves a row to judge when the statement around its mutation's text changed, though its proof passes", async () => {
    const cwd = await changeFile("src/add.ts", {}, "noted = 0", "noted = 1");
    const result = await pinnedBase(cwd);
    assert.deepEqual(result.json, {
      ...nothing,
      judge: [judged(alpha, 1, "mutation-surroundings")],
    });
    assert.equal(result.exitCode, 0, result.stderr);
  });

  test("lists a row when the Markdown paragraph around its mutation's text changed", async () => {
    await assertListedForSurroundings(
      "README.md",
      "It counts apples.",
      "counts pears",
      "counts plums",
    );
  });

  test("lists a row when the Markdown table row around its mutation's text changed", async () => {
    await assertListedForSurroundings("README.md", "| plus", "| +  ", "| ++ ");
  });

  test("lists a row when the fenced Markdown block around its mutation's text changed, past a # line", async () => {
    await assertListedForSurroundings(
      "README.md",
      "sample",
      "# Not a",
      "# Still not a",
    );
  });

  test("lists a row when the Markdown list item around its mutation's text changed", async () => {
    await assertListedForSurroundings(
      "README.md",
      "adds two",
      "numbers.",
      "sums.",
    );
  });

  test("lists a row when the nested Markdown list item around its mutation's text changed", async () => {
    await assertListedForSurroundings(
      "README.md",
      "takes a zero",
      "- It takes a zero",
      "- [ ] It takes a zero",
    );
  });

  test("lists a row when an item nested under its mutation's Markdown list item changed", async () => {
    await assertListedForSurroundings(
      "README.md",
      "It adds two numbers.",
      "takes a zero",
      "takes no zero",
    );
  });

  test("lists a row when either of the two Markdown blocks its mutation's text spans changed", async () => {
    await assertListedForSurroundings(
      "README.md",
      "counts pears.\n\nIt stops",
      "counts apples",
      "counts plums",
    );
    await assertListedForSurroundings(
      "README.md",
      "counts pears.\n\nIt stops",
      "stops there",
      "stops here",
    );
  });

  test("lists a row when the Markdown heading that holds its mutation's text changed", async () => {
    await assertListedForSurroundings(
      "README.md",
      "Rules",
      "## Rules",
      "### Rules",
    );
  });

  test("leaves a row alone when another Markdown paragraph of its mutation's section changed", async () => {
    await assertLeftAlone(
      "README.md",
      "It counts apples.",
      "It stops there.",
      "It goes on.",
    );
  });

  test("leaves a row alone when another row of its mutation's Markdown table changed", async () => {
    await assertLeftAlone("README.md", "| plus", "| minus", "| less ");
  });

  test("leaves a row alone when a sibling of its mutation's Markdown list item changed", async () => {
    await assertLeftAlone(
      "README.md",
      "It adds two numbers.",
      "rounds nothing",
      "rounds up",
    );
  });

  for (const [change, file, text, from, to] of [
    [
      "the second of two statements it overlaps",
      "src/add.ts",
      "};\nexport const unused",
      "unused = 0",
      "unused = 1",
    ],
    [
      "the first of two statements it overlaps",
      "src/add.ts",
      "};\nexport const unused",
      "noted = 0",
      "noted = 1",
    ],
    [
      "its Markdown front matter",
      "README.md",
      "status: draft",
      "---\nstatus",
      "---\nowner: ann\nstatus",
    ],
    [
      "another paragraph of its Markdown list item",
      "README.md",
      "It keeps fractions.",
      "rounds nothing",
      "rounds up",
    ],
  ] as const) {
    test(`lists a row when what surrounds its mutation's text changed: ${change}`, async () => {
      await assertListedForSurroundings(file, text, from, to);
    });
  }

  for (const [change, file, text, from, to] of [
    ["another statement", "src/add.ts", "a + b", "unused = 0", "unused = 1"],
    [
      "a comment between statements",
      "src/add.ts",
      "a + b",
      "// Sums",
      "// Adds",
    ],
    [
      "a statement its text only touches the edge of",
      "src/add.ts",
      "\nexport const unused = 0;",
      "noted = 0",
      "noted = 1",
    ],
    [
      "the statement's place in the file",
      "src/add.ts",
      "a + b",
      "// Sums\n",
      "export const first = 0;\n",
    ],
    [
      "a sibling of its nested Markdown list item",
      "README.md",
      "takes a zero",
      "takes a sign",
      "takes no sign",
    ],
    [
      "the Markdown list item its own is nested under",
      "README.md",
      "takes a zero",
      "adds two",
      "sums two",
    ],
    [
      "a sibling of the nested Markdown list item its text ends just after",
      "README.md",
      "takes a zero.\n",
      "takes a sign",
      "takes no sign",
    ],
    [
      "the Markdown list item around the two nested ones it overlaps",
      "README.md",
      "a zero.\n  - It takes",
      "adds two",
      "sums two",
    ],
    [
      "the heading above its Markdown paragraph",
      "README.md",
      "It stops there.",
      "## Rules",
      "## Habits",
    ],
    [
      "the Markdown front matter above its paragraph",
      "README.md",
      "Preamble.",
      "draft",
      "current",
    ],
    [
      "the Markdown list item around its fenced block",
      "README.md",
      "half",
      "rounds nothing",
      "rounds up",
    ],
    [
      "another paragraph of its Markdown blockquote",
      "README.md",
      "She said sums.",
      "said totals",
      "said tallies",
    ],
    [
      "another paragraph of its Markdown footnote",
      "README.md",
      "Noted first.",
      "Noted second.",
      "Noted third.",
    ],
    [
      "the Markdown section above",
      "README.md",
      "It adds two numbers.",
      "Intro.",
      "Opening.",
    ],
    [
      "the Markdown section below",
      "README.md",
      "It adds two numbers.",
      "None.",
      "Some.",
    ],
    [
      "a Markdown section that starts where its text ends",
      "README.md",
      "Intro.\n\n",
      "## Rules",
      "## Habits",
    ],
    [
      "a Markdown subsection of its section",
      "README.md",
      "Intro.",
      "rounds nothing",
      "rounds up",
    ],
    [
      "a Markdown section added after its own, the last",
      "README.md",
      "None.",
      "None.\n",
      "None.\n\n## More\n",
    ],
    [
      "the rest of its statement in a JavaScript file",
      "src/bundle.mjs",
      "export const sum",
      "noted = 0",
      "noted = 1",
    ],
    ["the rest of a JSON file", "data.json", '"adds"', "0", "1"],
    ["the rest of a YAML file", "data.yaml", "adds: true", "0", "1"],
    ["the rest of a TSV file", "data.tsv", "adds\ttrue", "0", "1"],
  ] as const) {
    test(`leaves a row alone when what changed isn't around its mutation's text: ${change}`, async () => {
      await assertLeftAlone(file, text, from, to);
    });
  }

  for (const [file, text, from, to] of [
    ["data.json", '"adds"', '"adds"', '"sums"'],
    ["data.yaml", "adds: true", "limit", "adds: true\nlimit"],
    ["README.md", "It adds two numbers.", "adds two", "sums two"],
    ["src/add.ts", "a + b", "a + b", "b + a"],
  ] as const) {
    test(`lists only the text cause when a mutation's text in ${file} goes missing or becomes repeated`, async () => {
      const cwd = await changeFile(file, mutationOf(file, text), from, to);
      const { json } = await pinnedBase(cwd);
      assert.deepEqual(json.judge, [
        judged(alpha, 1, "mutation-text", "proof-finding"),
      ]);
    });
  }

  test("leaves a row alone when its mutation's text appears once now, but didn't at the merge base", async () => {
    const cwd = await changeFile(
      "README.md",
      mutationOf("README.md", "It sums."),
      "It rounds nothing.",
      "It sums.",
    );
    const result = await pinnedBaseWithoutClone(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), nothing);
  });

  test("leaves a row to judge when the Markdown block around its mutation's text changed, though its proof passes", async () => {
    const readsRules = `import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
test("adds", () => assert.match(readFileSync("README.md", "utf8"), /counts apples/));
`;
    const cwd = await makeBranch({
      ...aroundBase,
      "tests/add.test.js": readsRules,
      [alpha]: ledger(
        pinnedRow(1, mutationOf("README.md", "It counts apples.")),
      ),
      [beta]: ledger(doneRow(1)),
    });
    await writeFiles(cwd, {
      "README.md": aroundBase["README.md"].replace("pears", "plums"),
    });
    const result = await pinnedBase(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.json, {
      ...nothing,
      judge: [judged(alpha, 1, "mutation-surroundings")],
    });
  });

  test("lists the surroundings cause beside a row's other causes", async () => {
    const cwd = await changeFile("src/add.ts", {}, "noted = 0", "noted = 1");
    await writeFiles(cwd, {
      "tests/add.test.js": addTests.replace("add(1, 2), 3", "add(1, 3), 4"),
      [alpha]: ledger(pinnedRow(1, { deletion: "Adding halts" })),
    });
    assert.deepEqual((await pinnedBase(cwd)).json.judge, [
      judged(alpha, 1, "row-edited", "test-changed", "mutation-surroundings"),
    ]);
  });
});

describe("specs pinned --base: what it proves", () => {
  test("proves only the touched rows, and a row whose proof has a finding carries that cause too", async () => {
    const uncaught = { mutation: [breakAdd, missed] };
    const cwd = await makeBranch({ [beta]: ledger(pinnedRow(1, uncaught)) });
    await writeFiles(cwd, {
      [alpha]: ledger(
        pinnedRow(1, { deletion: "Adding halts" }),
        pinnedRow(2, uncaught),
        doneRow(3, { deletion: "Done in PR 2" }),
      ),
    });
    const result = await pinnedBase(cwd);
    assert.deepEqual(result.json, {
      findings: [
        {
          rule: "mutation-uncaught",
          file: alpha,
          property: "rows.1.mutation.1",
          message:
            "Story 2 has a mutation of src/add.ts that none of its named tests catches",
        },
      ],
      settled: [],
      judge: [
        edited(alpha, 1),
        { ledger: alpha, story: 2, causes: ["row-edited", "proof-finding"] },
        edited(alpha, 3),
      ],
    });
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.left, []);
  });

  test("a landed ledger the diff breaks is a finding, and one broken before it isn't", async () => {
    const cwd = await makeBranch({ [beta]: "not json\n" });
    assert.deepEqual((await pinnedBase(cwd)).json, nothing);
    await writeFiles(cwd, { [alpha]: "{}" });
    const result = await pinnedBase(cwd);
    assert.equal(result.exitCode, 1);
    assert.ok(result.json.findings.length > 0);
    for (const { rule, file } of result.json.findings)
      assert.deepEqual([rule, file], ["ledger-schema", alpha]);
    assert.deepEqual(result.json.judge, []);
  });
});

describe("specs pinned --base: when it can't run", () => {
  test("exits 2 naming the ref when git cannot find a merge base", async () => {
    const result = await pinnedBase(await makeBranch(), "origin/nope");
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /origin\/nope/);
  });

  test("exits 2 when the repo has no specs folder", async () => {
    const cwd = await makeBranch();
    await rm(join(cwd, "docs"), { recursive: true });
    const result = await pinnedBase(cwd);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /No specs folder/);
  });
});
