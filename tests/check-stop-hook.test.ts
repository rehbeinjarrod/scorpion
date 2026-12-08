import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runCheck, type Step } from "../src/check/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** Every file the check command loads. */
const checkFiles = [
  "scripts/check.ts",
  ...readdirSync(join(repoRoot, "src", "check")).map(
    (name) => `src/check/${name}`,
  ),
];

/**
 * A fake step: node prints `output` and exits with `exitCode`. `output` is a
 * JavaScript expression, so a long output needn't fit in an argument.
 */
function step(
  name: string,
  exitCode: number,
  output = JSON.stringify(`${name} output`),
): Step {
  return {
    name,
    command: process.execPath,
    args: [
      "-e",
      `process.stdout.write(${output} + "\\n");process.exitCode = ${exitCode};`,
    ],
  };
}

const red = [step("lint", 1), step("test", 0)];
const green = [step("lint", 0), step("test", 0)];

/**
 * A clone of a temporary bare `origin`, on `main`, pushed and clean, with
 * `node_modules` present and ignored, as a working checkout has it.
 */
async function pushedCheckout(): Promise<string> {
  const root = await makeTempFolder("stop");
  const origin = join(root, "origin.git");
  const cwd = join(root, "work");
  git(root, "init", "--quiet", "--bare", "--initial-branch=main", origin);
  git(root, "clone", "--quiet", origin, cwd);
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "commit.gpgsign", "false");
  git(cwd, "checkout", "--quiet", "-B", "main");
  await writeFile(join(cwd, ".gitignore"), "node_modules/\n");
  await mkdir(join(cwd, "node_modules"));
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "first");
  git(cwd, "push", "--quiet", "-u", "origin", "main");
  return cwd;
}

async function commit(cwd: string, file: string): Promise<void> {
  await writeFile(join(cwd, file), `${file}\n`);
  git(cwd, "add", file);
  git(cwd, "commit", "--quiet", "-m", file);
}

/** A red step that leaves a file beside the checkout, and whether it ran. */
function tracedStep(cwd: string): { traced: Step; ran: () => boolean } {
  const marker = join(cwd, "..", "ran");
  const traced: Step = {
    name: "traced",
    command: process.execPath,
    args: [
      "-e",
      `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "");process.exitCode = 1;`,
    ],
  };
  return { traced, ran: () => existsSync(marker) };
}

async function stop(cwd: string, steps: readonly Step[]) {
  return runCheck({ args: ["hook", "stop"], cwd, steps });
}

/** Parses a blocking result, asserting it is the hook's block JSON. */
function block(result: { exitCode: number; stdout: string }): string {
  assert.equal(result.exitCode, 0);
  const json = JSON.parse(result.stdout) as {
    decision: string;
    reason: string;
  };
  assert.equal(json.decision, "block");
  assert.equal(typeof json.reason, "string");
  return json.reason;
}

function silent(result: { exitCode: number; stdout: string; stderr: string }) {
  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
}

describe("check hook stop", () => {
  test("is silent on a clean tree pushed to its upstream, without running a step", async () => {
    const cwd = await pushedCheckout();
    const { traced, ran } = tracedStep(cwd);
    silent(await stop(cwd, [traced]));
    assert.equal(ran(), false, "a step ran");
  });

  test("is silent on a branch pushed to its own upstream, though ahead of origin/main", async () => {
    const cwd = await pushedCheckout();
    git(cwd, "checkout", "--quiet", "-b", "feature");
    await commit(cwd, "feature.txt");
    git(cwd, "push", "--quiet", "-u", "origin", "feature");
    silent(await stop(cwd, red));
  });

  test("blocks a red check on a tree with an untracked file", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, "new.txt"), "new\n");
    block(await stop(cwd, red));
  });

  test("blocks a red check on a tree with an uncommitted change", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, ".gitignore"), "node_modules/\nmore/\n");
    block(await stop(cwd, red));
  });

  test("blocks a red check on a clean tree with commits ahead of its upstream", async () => {
    const cwd = await pushedCheckout();
    await commit(cwd, "ahead.txt");
    block(await stop(cwd, red));
  });

  test("blocks a red check on a branch with no upstream ahead of origin/main", async () => {
    const cwd = await pushedCheckout();
    git(cwd, "checkout", "--quiet", "-b", "feature");
    await commit(cwd, "feature.txt");
    block(await stop(cwd, red));
  });

  test("is silent on a branch with no upstream that is not ahead of origin/main", async () => {
    const cwd = await pushedCheckout();
    git(cwd, "checkout", "--quiet", "-b", "feature");
    silent(await stop(cwd, red));
  });

  test("is silent when the check is green on a dirty tree", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, "new.txt"), "new\n");
    silent(await stop(cwd, green));
  });

  test("the reason names each failed step and the tail of its output, not a passing step", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, "new.txt"), "new\n");
    const reason = block(
      await stop(cwd, [
        step(
          "typecheck",
          2,
          JSON.stringify("head of typecheck\nend of typecheck"),
        ),
        step("lint", 0),
        step("test", 1, JSON.stringify("end of test")),
      ]),
    );
    assert.match(reason, /typecheck/);
    assert.match(reason, /end of typecheck/);
    assert.match(reason, /\btest\b/);
    assert.match(reason, /end of test/);
    assert.doesNotMatch(reason, /lint/);
  });

  test("the reason stays under about 4 KB, keeping the tail of long output", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, "new.txt"), "new\n");
    const long = `"noise line\\n".repeat(20_000) + "the last line"`;
    const reason = block(
      await stop(cwd, [step("typecheck", 1, long), step("test", 1, long)]),
    );
    assert.ok(
      Buffer.byteLength(reason) <= 4096,
      `${Buffer.byteLength(reason)} bytes`,
    );
    assert.match(reason, /typecheck/);
    assert.match(reason, /\btest\b/);
    assert.equal(reason.match(/the last line/g)?.length, 2);
  });

  test("with node_modules missing, blocks telling the agent to run npm ci, without running a step", async () => {
    const cwd = await pushedCheckout();
    await rm(join(cwd, "node_modules"), { recursive: true });
    await writeFile(join(cwd, "new.txt"), "new\n");
    const { traced, ran } = tracedStep(cwd);
    const reason = block(await stop(cwd, [traced]));
    assert.match(reason, /npm ci/);
    assert.equal(ran(), false, "a step ran");
  });

  test("blocks a red check when Claude Code's input says stop_hook_active is true", async () => {
    // Drives the real CLI, as Claude Code runs it, with the Stop input on
    // stdin. The repo's check files are copied into a checkout with no
    // package.json, so every npm step fails and the check is red.
    const cwd = await pushedCheckout();
    for (const path of checkFiles) {
      await mkdir(join(cwd, path, ".."), { recursive: true });
      await copyFile(join(repoRoot, path), join(cwd, path));
    }
    const result = spawnSync(
      process.execPath,
      ["scripts/check.ts", "hook", "stop"],
      {
        cwd,
        env: cleanEnv(),
        encoding: "utf8",
        input: `${JSON.stringify({
          session_id: "test",
          hook_event_name: "Stop",
          stop_hook_active: true,
        })}\n`,
      },
    );
    const reason = block({
      exitCode: result.status ?? -1,
      stdout: result.stdout,
    });
    assert.match(reason, /npm run check failed/);
  });

  test("rejects anything after hook stop, so no flag can skip it", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, "new.txt"), "new\n");
    const result = await runCheck({
      args: ["hook", "stop", "--skip"],
      cwd,
      steps: red,
    });
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /Usage: check/);
  });
});

describe("check hook stop's wiring", () => {
  /** Every command hook in a hooks file, with its event and timeout. */
  async function hooks(path: string) {
    const settings = JSON.parse(
      await readFile(join(repoRoot, path), "utf8"),
    ) as {
      hooks: Record<
        string,
        { hooks: { type: string; command: string; timeout?: number }[] }[]
      >;
    };
    return Object.entries(settings.hooks).flatMap(([event, groups]) =>
      groups.flatMap((group) =>
        group.hooks.map((hook) => ({ event, ...hook })),
      ),
    );
  }

  const runsCheck = (command: string) =>
    /scripts\/check\.ts|npm run check\b/.test(command);

  test("the repo's settings run hook stop on Stop, with a timeout above check's runtime", async () => {
    const stops = (await hooks(".claude/settings.json")).filter(
      (hook) => hook.event === "Stop",
    );
    assert.deepEqual(
      stops.map(({ type, command }) => ({ type, command })),
      [
        {
          type: "command",
          command:
            'cd "$CLAUDE_PROJECT_DIR" && node scripts/check.ts hook stop',
        },
      ],
    );
    assert.ok((stops[0]?.timeout ?? 0) >= 120, `timeout ${stops[0]?.timeout}`);
  });

  test("the repo's settings run check's steps on no event but Stop, so never on SubagentStop", async () => {
    // `hook push` is the one mode that runs no step.
    for (const hook of await hooks(".claude/settings.json"))
      if (runsCheck(hook.command) && !/ hook push\b/.test(hook.command))
        assert.equal(hook.event, "Stop");
  });

  test("the shipped plugin's hooks never run check", async () => {
    for (const hook of await hooks("plugin/hooks/hooks.json"))
      assert.ok(!runsCheck(hook.command), hook.command);
  });

  test("the check command reads no environment variable, so none can skip the hook", async () => {
    for (const path of checkFiles)
      assert.doesNotMatch(
        await readFile(join(repoRoot, path), "utf8"),
        /process\.env|node:process/,
        path,
      );
  });
});
