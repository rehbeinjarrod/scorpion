import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdir, open, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { describe, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { runTestRun } from "../src/test-run/cli.ts";
import { nestedTestRunEnv } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const script = fileURLToPath(new URL("../scripts/test.ts", import.meta.url));

const coverageFlags = [
  "--experimental-test-coverage",
  "--test-coverage-include=src/**",
  "--test-coverage-exclude=tests/**",
];

const testFiles = "tests/**/*.test.ts";

type Project = {
  root: string;
  temp: string;
  env: NodeJS.ProcessEnv;
};

async function makeProject(body: string): Promise<Project> {
  const root = await makeTempFolder("test-run");
  const temp = join(root, "temp");
  for (const folder of ["temp", "src", "tests"])
    await mkdir(join(root, folder));
  await writeFile(
    join(root, "src", "half.ts"),
    "export function used() {\n  return 1;\n}\nexport function unused() {\n  return 2;\n}\n",
  );
  await writeFile(
    join(root, "tests", "child.test.ts"),
    `import assert from "node:assert/strict";
import { existsSync, renameSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { used } from "../src/half.ts";

const coverage = process.env.NODE_V8_COVERAGE ?? "";
test("records its coverage folder", () => {
  used();
  assert.ok(existsSync(coverage));
  writeFileSync("partial", JSON.stringify({ coverage, pid: process.pid }));
  renameSync("partial", "record");
});
${body}`,
  );
  return { root, temp, env: nestedTestRunEnv({ TMPDIR: temp }) };
}

async function run(
  { root, temp, env }: Project,
  args: string[] = [...coverageFlags, testFiles],
) {
  const stdout = await open(join(root, "stdout"), "w");
  const stderr = await open(join(root, "stderr"), "w");
  try {
    const result = await runTestRun({
      args,
      cwd: root,
      tempFolder: temp,
      childEnv: env,
      output: { stdout: stdout.fd, stderr: stderr.fd },
    });
    return {
      ...result,
      printed: await readFile(join(root, "stdout"), "utf8"),
      printedErrors: await readFile(join(root, "stderr"), "utf8"),
      left: await readdir(temp),
    };
  } finally {
    await stdout.close();
    await stderr.close();
  }
}

async function recorded({
  root,
}: Project): Promise<{ coverage: string; pid: number }> {
  return JSON.parse(await readFile(join(root, "record"), "utf8"));
}

async function untilRecorded({ root }: Project): Promise<void> {
  while (!existsSync(join(root, "record"))) await sleep(20);
}

function assertInCoverageFolder({ temp }: Project, coverage: string): void {
  const folder = dirname(coverage);
  assert.equal(dirname(folder), temp);
  assert.match(basename(folder), /^scorpion-coverage-/);
}

async function assertEnds(pid: number): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    try {
      process.kill(pid, 0);
    } catch {
      return;
    }
    await sleep(20);
  }
  assert.fail(`process ${pid} is still running`);
}

const passes = "";
const fails = 'test("fails", () => assert.fail("on purpose"));\n';
const killsItsRunner = `test("kills its runner", () => {
  process.kill(process.ppid, "SIGKILL");
  return new Promise((end) => setTimeout(end, 60_000));
});
`;
const hangs =
  'test("hangs", () => new Promise((end) => setTimeout(end, 60_000)));\n';

describe("the test run", () => {
  test("keeps its coverage data in a scorpion-coverage-* folder directly in the temp folder, gone after a passing run", async () => {
    const project = await makeProject(passes);
    const result = await run(project);
    assert.equal(result.exitCode, 0, result.printed);
    assertInCoverageFolder(project, (await recorded(project)).coverage);
    assert.deepEqual(result.left, []);
  });

  test("removes the folder after a failing run, and exits with the tests' exit code", async () => {
    const project = await makeProject(fails);
    const result = await run(project);
    assert.equal(result.exitCode, 1, result.printed);
    assertInCoverageFolder(project, (await recorded(project)).coverage);
    assert.deepEqual(result.left, []);
  });

  test("passes the tests' output through", async () => {
    const project = await makeProject(fails);
    const result = await run(project);
    assert.match(result.printed, /on purpose/);
    assert.match(result.printed, /start of coverage report/);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    const unknown = await run(project, ["--no-such-flag"]);
    assert.equal(unknown.exitCode, 9);
    assert.match(unknown.printedErrors, /bad option: --no-such-flag/);
  });

  test("the script behind npm test passes both of the tests' outputs through", async () => {
    const project = await makeProject(fails);
    const runScript = (...args: string[]) =>
      spawnSync(process.execPath, [script, ...args], {
        cwd: project.root,
        env: project.env,
        encoding: "utf8",
      });
    const failing = runScript(testFiles);
    assert.equal(failing.status, 1);
    assert.match(failing.stdout, /on purpose/);
    assert.match(runScript("--no-such-flag").stderr, /bad option/);
  });

  test("exits 1 when Node's test runner is killed", async () => {
    const project = await makeProject(killsItsRunner);
    const result = await run(project);
    process.kill((await recorded(project)).pid, "SIGKILL");
    assert.equal(result.exitCode, 1, result.printed);
    assert.deepEqual(result.left, []);
  });

  test("gives two runs at once a folder each", async () => {
    const project = await makeProject(passes);
    const other = await makeProject(passes);
    await Promise.all([
      run(project),
      run({ ...other, temp: project.temp, env: project.env }),
    ]);
    const first = (await recorded(project)).coverage;
    const second = (await recorded(other)).coverage;
    assertInCoverageFolder(project, first);
    assertInCoverageFolder(project, second);
    assert.notEqual(dirname(first), dirname(second));
  });

  test("fails below a coverage floor it is given, though every test passes", async () => {
    const project = await makeProject(passes);
    const floor = (lines: number) =>
      run(project, [
        ...coverageFlags,
        `--test-coverage-lines=${lines}`,
        testFiles,
      ]);
    const below = await floor(97);
    assert.equal(below.exitCode, 1);
    assert.match(below.printed, /line coverage does not meet threshold/);
    assert.equal((await floor(50)).exitCode, 0);
  });

  test("writes nothing into the coverage folder of a run it is started from", async () => {
    const project = await makeProject(passes);
    const outer = join(project.root, "outer");
    await mkdir(outer);
    const env = { ...project.env, NODE_V8_COVERAGE: outer };
    const result = await run({ ...project, env });
    assert.equal(result.exitCode, 0, result.printed);
    assert.deepEqual(await readdir(outer), []);
  });

  // The other signals would end this process under StrykerJS, whose hook exits
  // on each of them.
  test("stopped by a signal, ends the tests, removes the folder and exits 1", {
    timeout: 30_000,
  }, async () => {
    const project = await makeProject(hangs);
    const running = run(project);
    await untilRecorded(project);
    process.kill(process.pid, "SIGQUIT");
    const result = await running;
    assert.equal(result.exitCode, 1, result.printed);
    assert.deepEqual(result.left, []);
    await assertEnds((await recorded(project)).pid);
    assert.deepEqual(await readdir(project.temp), []);
  });

  for (const signal of ["SIGHUP", "SIGINT", "SIGQUIT", "SIGTERM"] as const) {
    test(`the script behind npm test, stopped by ${signal}, ends the tests, removes the folder and exits 1`, {
      timeout: 30_000,
    }, async () => {
      const project = await makeProject(hangs);
      const child = spawn(
        process.execPath,
        [script, ...coverageFlags, testFiles],
        { cwd: project.root, env: project.env, stdio: "ignore" },
      );
      const closed = once(child, "close");
      await untilRecorded(project);
      const { coverage, pid } = await recorded(project);
      assertInCoverageFolder(project, coverage);
      child.kill(signal);
      assert.deepEqual(await closed, [1, null]);
      await assertEnds(pid);
      assert.deepEqual(await readdir(project.temp), []);
    });
  }
});
