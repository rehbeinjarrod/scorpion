import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { cleanEnv } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const helper = new URL("./helpers/temp-folder.ts", import.meta.url).href;
const namesSplitSoThisFileDoesNotMatch = ["mkd" + "temp", "tmp" + "dir"];
const [fsCall = "", osCall = ""] = namesSplitSoThisFileDoesNotMatch;
const useTheHelper =
  "Use makeTempFolder from tests/helpers/temp-folder.ts, which removes the folder when the test ends.";

async function foldersMadeDirectly(tests: string): Promise<string[]> {
  const tempFolderCall = new RegExp(`\\b(${fsCall}|${osCall})`);
  const findings: string[] = [];
  const files = (await readdir(tests, { recursive: true }))
    .filter((file) => file.endsWith(".ts"))
    .map((file) => file.split(sep).join("/"))
    .sort();
  for (const file of files) {
    if (file === "helpers/temp-folder.ts") continue;
    if (tempFolderCall.test(await readFile(join(tests, file), "utf8")))
      findings.push(
        `tests/${file} makes a temporary folder directly. ${useTheHelper}`,
      );
  }
  return findings;
}

async function runTestFile(body: string) {
  const root = await makeTempFolder("helper");
  const temp = join(root, "temp");
  const made = join(root, "made");
  const file = join(root, "child.test.ts");
  await mkdir(temp);
  await writeFile(
    file,
    `import assert from "node:assert/strict";
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { describe, test } from "node:test";
import { makeTempFolder } from ${JSON.stringify(helper)};

async function make() {
  const folder = await makeTempFolder("child");
  writeFileSync(folder + "/file", "");
  appendFileSync(${JSON.stringify(made)}, folder + "\\n");
  return folder;
}

${body}`,
  );
  const env = cleanEnv({ TMPDIR: temp });
  // Set by the runner this test is in; the child would report to it.
  delete env.NODE_TEST_CONTEXT;
  const child = spawnSync(
    process.execPath,
    ["--test", "--test-reporter=tap", file],
    { env, encoding: "utf8" },
  );
  return {
    exitCode: child.status,
    output: child.stdout + child.stderr,
    temp,
    made: (await readFile(made, "utf8")).trimEnd().split("\n"),
    left: await readdir(temp),
  };
}

describe("the temp folder helper", () => {
  test("removes its folder after a passing test", async () => {
    const run = await runTestFile(`
test("passes", async () => {
  assert.ok(existsSync(await make()));
});
`);
    assert.equal(run.exitCode, 0, run.output);
    assert.equal(run.made.length, 1);
    assert.ok(run.made[0]?.startsWith(join(run.temp, "scorpion-child-")));
    assert.deepEqual(run.left, []);
  });

  test("removes its folder after a failing test", async () => {
    const run = await runTestFile(`
test("fails", async () => {
  await make();
  assert.fail("on purpose");
});
`);
    assert.equal(run.exitCode, 1, run.output);
    assert.match(run.output, /on purpose/);
    assert.equal(run.made.length, 1);
    assert.deepEqual(run.left, []);
  });

  test("removes a test's folder when that test ends, not when the file does", async () => {
    const run = await runTestFile(`
let folder = "";
describe("a suite", () => {
  test("makes it", async () => {
    folder = await make();
  });
  test("finds it gone", () => {
    assert.notEqual(folder, "");
    assert.equal(existsSync(folder), false);
  });
});
`);
    assert.equal(run.exitCode, 0, run.output);
  });

  test("keeps a folder made outside any test until the last test that shares it", async () => {
    const run = await runTestFile(`
const folder = await make();
test("first", () => assert.ok(existsSync(folder)));
test("last", () => assert.ok(existsSync(folder)));
`);
    assert.equal(run.exitCode, 0, run.output);
    assert.equal(run.made.length, 1);
    assert.deepEqual(run.left, []);
  });
});

describe("the tests' temp folders", () => {
  test("no test file but the helper makes a temporary folder directly", async () => {
    assert.deepEqual(
      await foldersMadeDirectly(fileURLToPath(new URL(".", import.meta.url))),
      [],
    );
  });

  test("names each test file that makes a temporary folder directly, and says to use the helper", async () => {
    const tests = await makeTempFolder("direct");
    await mkdir(join(tests, "helpers"));
    await mkdir(join(tests, "nested"));
    const call = (name: string) => `await ${name}("x");\n`;
    await writeFile(join(tests, "helpers", "temp-folder.ts"), call(fsCall));
    await writeFile(join(tests, "a.test.ts"), call(fsCall));
    await writeFile(join(tests, "nested", "b.test.ts"), call(osCall));
    await writeFile(join(tests, "c.test.ts"), call("makeTempFolder"));

    assert.deepEqual(await foldersMadeDirectly(tests), [
      `tests/a.test.ts makes a temporary folder directly. ${useTheHelper}`,
      `tests/nested/b.test.ts makes a temporary folder directly. ${useTheHelper}`,
    ]);
  });
});
