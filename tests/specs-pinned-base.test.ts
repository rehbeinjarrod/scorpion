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

const breakAdd = { file: "src/add.js", text: "a + b", replacement: "a - b" };
const missed = { file: "src/add.js", text: "unused", replacement: "unread" };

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
  "src/add.js":
    "export const add = (a, b) => a + b;\nexport const unused = 0;\n",
  "tests/add.test.js": `import assert from "node:assert/strict";
import { test } from "node:test";
import { add } from "../src/add.js";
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

const edited = (path: string, story: number) => ({
  ledger: path,
  story,
  causes: ["row-edited"],
});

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
            "Story 2 has a mutation of src/add.js that none of its named tests catches",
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
