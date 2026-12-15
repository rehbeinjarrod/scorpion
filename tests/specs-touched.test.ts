import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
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

function ledger(testFile: string, mutationFile: string): string {
  return `${JSON.stringify(
    {
      issue: "https://github.com/o/r/issues/1",
      rows: [
        {
          story: 1,
          class: "test",
          clause: 1,
          deletion: "The thing stops",
          tests: [{ file: testFile, name: "the thing works" }],
          mutation: [
            { file: mutationFile, text: "thing", replacement: "nothing" },
          ],
          evalCase: null,
        },
      ],
    },
    null,
    2,
  )}\n`;
}

const base = {
  "docs/specs/alpha.md": "spec\n",
  "docs/specs/alpha.ledger.json": ledger("tests/alpha.test.ts", "src/alpha.ts"),
  "docs/specs/beta.md": "spec\n",
  "docs/specs/beta.ledger.json": ledger("tests/beta.test.ts", "src/beta.ts"),
  "tests/alpha.test.ts": "alpha test\n",
  "tests/beta.test.ts": "beta test\n",
  "src/alpha.ts": "alpha thing\n",
  "src/beta.ts": "beta thing\n",
  "src/other.ts": "other\n",
  "docs/specs/gamma.md": "spec\n",
  "docs/specs/gamma.ledger.json": "not json\n",
  "src/gamma.ts": "gamma\n",
};

async function touchedRepo(
  changes: Record<string, string>,
  mainLater: Record<string, string> = { "src/later.ts": "later\n" },
): Promise<string> {
  const cwd = await makeTempFolder("touched");
  git(cwd, "init", "--quiet", "--initial-branch=main");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "commit.gpgsign", "false");
  await writeFiles(cwd, base);
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "base");
  git(cwd, "switch", "--quiet", "-c", "work");
  await writeFiles(cwd, changes);
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "--allow-empty", "-m", "work");
  git(cwd, "switch", "--quiet", "main");
  await writeFiles(cwd, mainLater);
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "main moves on");
  git(cwd, "switch", "--quiet", "work");
  return cwd;
}

async function touched(cwd: string, ...args: string[]) {
  const result = await runSpecs({
    args: ["touched", ...args],
    repoRoot: cwd,
    childEnv: cleanEnv(),
  });
  const ledgers: string[] | undefined =
    result.stdout === "" ? undefined : JSON.parse(result.stdout).touched;
  return { ...result, ledgers };
}

describe("specs touched", () => {
  test("lists a landed ledger the diff changes", async () => {
    const cwd = await touchedRepo({
      "docs/specs/alpha.ledger.json": ledger(
        "tests/alpha.test.ts",
        "src/other.ts",
      ),
    });
    const result = await touched(cwd, "--base", "main");
    assert.deepEqual(result.ledgers, ["docs/specs/alpha.ledger.json"]);
    assert.equal(result.exitCode, 0);
    assert.equal(result.stderr, "");
  });

  test("lists a landed ledger one of whose rows names a test file the diff changes", async () => {
    const cwd = await touchedRepo({ "tests/beta.test.ts": "changed\n" });
    const result = await touched(cwd, "--base", "main");
    assert.deepEqual(result.ledgers, ["docs/specs/beta.ledger.json"]);
  });

  test("lists a landed ledger one of whose rows names a mutation file the diff changes", async () => {
    const cwd = await touchedRepo({ "src/alpha.ts": "alpha thing changed\n" });
    const result = await touched(cwd, "--base", "main");
    assert.deepEqual(result.ledgers, ["docs/specs/alpha.ledger.json"]);
  });

  test("lists each touched ledger once, in name order", async () => {
    const cwd = await touchedRepo({
      "src/beta.ts": "beta thing changed\n",
      "tests/beta.test.ts": "changed\n",
      "docs/specs/beta.ledger.json": ledger(
        "tests/beta.test.ts",
        "src/beta.ts",
      ).replace("The thing stops", "The thing halts"),
      "src/alpha.ts": "alpha thing changed\n",
    });
    const result = await touched(cwd, "--base", "main");
    assert.deepEqual(result.ledgers, [
      "docs/specs/alpha.ledger.json",
      "docs/specs/beta.ledger.json",
    ]);
  });

  test("lists nothing and exits 0 when the diff touches no ledger", async () => {
    const cwd = await touchedRepo({
      "src/other.ts": "changed\n",
      "docs/specs/alpha.md": "spec changed\n",
    });
    const result = await touched(cwd, "--base", "main");
    assert.deepEqual(result.ledgers, []);
    assert.equal(result.exitCode, 0);
  });

  test("diffs against the merge base, so changes main made since are not the branch's", async () => {
    const cwd = await touchedRepo(
      {},
      {
        "tests/alpha.test.ts": "changed on main\n",
        "docs/specs/beta.ledger.json": "{}\n",
      },
    );
    const result = await touched(cwd, "--base", "main");
    assert.deepEqual(result.ledgers, []);
  });

  test("a ledger that doesn't parse is listed only when the diff changes it", async () => {
    const cwd = await touchedRepo({
      "docs/specs/alpha.ledger.json": "not json\n",
      "src/beta.ts": "beta thing changed\n",
    });
    const result = await touched(cwd, "--base", "main");
    assert.deepEqual(result.ledgers, [
      "docs/specs/alpha.ledger.json",
      "docs/specs/beta.ledger.json",
    ]);
    const unchanged = await touchedRepo({ "src/gamma.ts": "changed\n" });
    assert.deepEqual((await touched(unchanged, "--base", "main")).ledgers, []);
  });

  test("exits 2 with usage when --base is missing or an argument is unknown", async () => {
    const cwd = await touchedRepo({});
    for (const args of [[], ["--base", "main", "--bogus"], ["--base"]]) {
      const result = await touched(cwd, ...args);
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /touched --base <ref>/);
    }
    const missing = await touched(cwd);
    assert.match(missing.stderr, /^touched needs --base <ref>\n/);
  });

  test("exits 2 saying why when git can't be started", async () => {
    const cwd = await touchedRepo({});
    const result = await runSpecs({
      args: ["touched", "--base", "main"],
      repoRoot: cwd,
      childEnv: { PATH: await makeTempFolder("no-git") },
    });
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /ENOENT/);
  });

  test("exits 2 when the repo has no specs folder", async () => {
    const cwd = await touchedRepo({});
    git(cwd, "rm", "-r", "--quiet", "docs/specs");
    git(cwd, "commit", "--quiet", "-m", "no specs");
    const result = await touched(cwd, "--base", "main");
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /No specs folder/);
  });

  test("exits 2 naming the ref when git cannot find a merge base", async () => {
    const cwd = await touchedRepo({});
    const result = await touched(cwd, "--base", "origin/nope");
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /origin\/nope/);
  });
});
