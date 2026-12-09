import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { checkSteps, runCheck, type Step } from "../src/check/cli.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** A fake step: node runs `script`. */
function nodeStep(name: string, script: string): Step {
  return { name, command: process.execPath, args: ["-e", script] };
}

/** A fake step: node prints a line to stdout and one to stderr, then exits. */
function step(name: string, exitCode: number): Step {
  return nodeStep(
    name,
    `console.log(${JSON.stringify(`${name} output`)});` +
      `console.error(${JSON.stringify(`${name} errors`)});` +
      `process.exit(${exitCode});`,
  );
}

async function workingFolder(): Promise<string> {
  return makeTempFolder("check");
}

/** Asserts each named step printed its output, in the given order. */
function assertRanInOrder(stdout: string, names: string[]): void {
  const positions = names.map((name) => stdout.indexOf(`${name} output`));
  for (const [i, position] of positions.entries())
    assert.ok(position >= 0, `${names[i]} didn't run`);
  assert.deepEqual(
    positions,
    [...positions].sort((a, b) => a - b),
    "steps ran out of order",
  );
}

/** The summary lines `check` prints after the steps' output. */
function summary(stdout: string): string[] {
  const [, tail] = stdout.split(/^Summary\n/m);
  assert.ok(tail !== undefined, `no summary in:\n${stdout}`);
  return tail.trimEnd().split("\n");
}

describe("check", () => {
  test("runs every step in order and exits 0 when all pass", async () => {
    const cwd = await workingFolder();
    const steps = [step("first", 0), step("second", 0), step("third", 0)];
    const result = await runCheck({ args: [], cwd, steps });
    assert.equal(result.exitCode, 0);
    assertRanInOrder(result.stdout, ["first", "second", "third"]);
    assert.deepEqual(summary(result.stdout), [
      "pass  first",
      "pass  second",
      "pass  third",
    ]);
  });

  test("runs every step after a failure, names each failed step and exits 1", async () => {
    const cwd = await workingFolder();
    const steps = [step("first", 1), step("second", 0), step("third", 2)];
    const result = await runCheck({ args: [], cwd, steps });
    assert.equal(result.exitCode, 1);
    assertRanInOrder(result.stdout, ["first", "second", "third"]);
    assert.deepEqual(summary(result.stdout), [
      "FAIL  first",
      "pass  second",
      "FAIL  third",
    ]);
  });

  test("prints each step's output and errors before the summary", async () => {
    const cwd = await workingFolder();
    const result = await runCheck({
      args: [],
      cwd,
      steps: [step("first", 1), step("second", 0)],
    });
    const [body] = result.stdout.split(/^Summary\n/m);
    for (const text of [
      "first output",
      "first errors",
      "second output",
      "second errors",
    ])
      assert.match(body ?? "", new RegExp(text));
    assert.ok(
      (body ?? "").indexOf("first output") <
        (body ?? "").indexOf("second output"),
    );
  });

  test("prints a step's output and errors in the order they arrive", async () => {
    const result = await runCheck({
      args: [],
      cwd: await workingFolder(),
      steps: [
        nodeStep(
          "mixed",
          `console.error("one");
          setTimeout(() => console.log("two"), 100);
          setTimeout(() => console.error("three"), 200);`,
        ),
      ],
    });
    assert.match(result.stdout, /^== mixed ==\none\ntwo\nthree\n/);
  });

  test("prints a heading, the output and a blank line for each step, then the summary", async () => {
    const prints = (name: string, text: string) =>
      nodeStep(name, `process.stdout.write(${JSON.stringify(text)})`);
    const result = await runCheck({
      args: [],
      cwd: await workingFolder(),
      steps: [prints("ended", "a line\n"), prints("unended", "no newline")],
    });
    assert.deepEqual(result, {
      exitCode: 0,
      stdout:
        "== ended ==\na line\n\n== unended ==\nno newline\n\nSummary\npass  ended\npass  unended\n",
      stderr: "",
    });
  });

  test("runs each step in the working folder", async () => {
    const cwd = await workingFolder();
    await writeFile(join(cwd, "here.txt"), "found here\n");
    const reads = nodeStep(
      "reads",
      'process.stdout.write(require("node:fs").readFileSync("here.txt"))',
    );
    const result = await runCheck({ args: [], cwd, steps: [reads] });
    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /found here/);
  });

  test("gives a step no input to wait for", async () => {
    const waits = nodeStep(
      "waits",
      'process.stdin.resume().on("end", () => process.exit(0));' +
        "setTimeout(() => process.exit(1), 5000);",
    );
    const result = await runCheck({
      args: [],
      cwd: await workingFolder(),
      steps: [waits],
    });
    assert.equal(result.exitCode, 0);
  });

  test("fails a step whose command can't be run, and still runs the rest", async () => {
    const cwd = await workingFolder();
    const missing: Step = {
      name: "missing",
      command: join(cwd, "no-such-command"),
      args: [],
    };
    const result = await runCheck({
      args: [],
      cwd,
      steps: [missing, step("after", 0)],
    });
    assert.equal(result.exitCode, 1);
    assert.match(result.stdout, /== missing ==\n.*no-such-command ENOENT\n/);
    assert.deepEqual(summary(result.stdout), ["FAIL  missing", "pass  after"]);
  });

  test("fails a step killed by a signal", async () => {
    const killed = nodeStep("killed", 'process.kill(process.pid, "SIGKILL")');
    const result = await runCheck({
      args: [],
      cwd: await workingFolder(),
      steps: [killed],
    });
    assert.equal(result.exitCode, 1);
    assert.deepEqual(summary(result.stdout), ["FAIL  killed"]);
  });

  test("rejects an unknown command with usage and exit 2", async () => {
    const cwd = await workingFolder();
    for (const args of [
      ["nonsense"],
      ["nonsense", "stop"],
      ["nonsense", "push"],
      ["hook"],
      ["hook", "nonsense"],
      ["hook", "push", "--skip"],
    ]) {
      const result = await runCheck({ args, cwd, steps: [] });
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /Usage: check/);
    }
  });
});

describe("check's steps", () => {
  test("are typecheck, lint, test, check:generated, check:plugin, specs check and docs check, in that order", () => {
    assert.deepEqual(
      checkSteps.map((s) => [s.name, s.command, ...s.args].join(" ")),
      [
        "typecheck npm run typecheck",
        "lint npm run lint",
        "test npm test",
        "check:generated npm run check:generated",
        "check:plugin npm run check:plugin",
        "specs check npm run specs -- check",
        "docs check npm run docs -- check",
      ],
    );
  });

  test("leave out wiki lint and build, so check gives the same answer everywhere and changes no file", () => {
    for (const s of checkSteps) {
      const line = [s.command, ...s.args].join(" ");
      assert.doesNotMatch(line, /\bwiki\b/, `${s.name} runs the wiki`);
      assert.doesNotMatch(line, /\bbuild\b/, `${s.name} runs the build`);
    }
  });
});

describe("CI", () => {
  test("runs npm ci, npm run check and npm run build on Node 22.18 and 24", async () => {
    const workflow = parse(
      await readFile(join(repoRoot, ".github", "workflows", "ci.yml"), "utf8"),
    );
    const job = workflow.jobs.check;
    const steps: {
      uses?: string;
      with?: Record<string, unknown>;
      run?: string;
      if?: string;
    }[] = job.steps;
    assert.deepEqual(job.strategy.matrix.node, ["22.18", "24"]);
    const setup = steps.find((s) => s.uses?.startsWith("actions/setup-node"));
    assert.match(
      String(setup?.with?.["node-version"]),
      /^\$\{\{ matrix\.node \}\}$/,
    );
    // Conditional steps, such as the closure check, are pinned where they live.
    const runs = steps
      .filter((s) => s.if === undefined)
      .map((s) => s.run)
      .filter((run) => run !== undefined);
    assert.deepEqual(runs, ["npm ci", "npm run check", "npm run build"]);
  });
});

describe("check's binding places", () => {
  /** A file's lines, trimmed, without blanks or `#` comments. */
  async function commandLines(path: string): Promise<string[]> {
    return (await readFile(join(repoRoot, path), "utf8"))
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"));
  }

  test("the Stop hook, pre-push and CI each run check, and check runs specs check and docs check", async () => {
    // check itself: the npm script runs the entry point, which runs checkSteps,
    // and those include specs check and docs check.
    const pkg = JSON.parse(
      await readFile(join(repoRoot, "package.json"), "utf8"),
    );
    assert.equal(pkg.scripts.check, "node scripts/check.ts");
    assert.match(
      await readFile(join(repoRoot, "scripts", "check.ts"), "utf8"),
      /\bsteps: checkSteps,/,
      "scripts/check.ts doesn't run checkSteps",
    );
    assert.ok(
      checkSteps.some(
        (s) => [s.command, ...s.args].join(" ") === "npm run specs -- check",
      ),
      "check doesn't run specs check",
    );
    assert.equal(pkg.scripts.docs, "node scripts/docs.ts");
    assert.ok(
      checkSteps.some(
        (s) => [s.command, ...s.args].join(" ") === "npm run docs -- check",
      ),
      "check doesn't run docs check",
    );

    // The Stop hook: an agent's turn ending.
    const settings = JSON.parse(
      await readFile(join(repoRoot, ".claude", "settings.json"), "utf8"),
    ) as { hooks: Record<string, { hooks: { command: string }[] }[]> };
    const stopCommands = (settings.hooks.Stop ?? []).flatMap((group) =>
      group.hooks.map((hook) => hook.command),
    );
    assert.ok(
      stopCommands.some((command) =>
        /(^|&& )node scripts\/check\.ts hook stop$/.test(command),
      ),
      `no Stop hook runs check: ${JSON.stringify(stopCommands)}`,
    );

    // pre-push: a push. Its only command, so nothing exits before it.
    assert.deepEqual(
      await commandLines(".githooks/pre-push"),
      ["exec npm run check"],
      "pre-push doesn't run npm run check",
    );

    // CI: a merge. Unconditional, so it runs on every push and PR.
    const workflow = parse(
      await readFile(join(repoRoot, ".github", "workflows", "ci.yml"), "utf8"),
    );
    assert.deepEqual(workflow.on, {
      push: { branches: ["main"] },
      pull_request: null,
    });
    assert.equal(workflow.jobs.check.if, undefined);
    const steps = workflow.jobs.check.steps as { run?: string; if?: string }[];
    assert.ok(
      steps.some((s) => s.if === undefined && s.run === "npm run check"),
      "CI doesn't run npm run check on every run",
    );
  });
});
