import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { cleanEnv } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const helper = new URL("./helpers/temp-folder.ts", import.meta.url).href;

/**
 * Runs `body` as a test file in a child process whose temp folder is empty to
 * start with. `body` can call `make()`, which makes a folder holding a file
 * and records its path. Returns the run's exit code and output, the folders
 * made, and what is left in the temp folder.
 */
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
    const tests = fileURLToPath(new URL(".", import.meta.url));
    const files = (await readdir(tests, { recursive: true })).filter((file) =>
      file.endsWith(".ts"),
    );
    const direct: string[] = [];
    for (const file of files) {
      // Any use of either name counts: a folder can also be made by hand in
      // the system's. Written so that the pattern doesn't match itself.
      if (/\bmkdtemp|\btmpdir/.test(await readFile(join(tests, file), "utf8")))
        direct.push(file);
    }
    assert.deepEqual(direct, [join("helpers", "temp-folder.ts")]);
  });
});
