import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, readdirSync } from "node:fs";
import {
  chmod,
  copyFile,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { runCheck, type Step } from "../src/check/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { assertEnds, isRunning } from "./helpers/processes.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const checkFiles = [
  "scripts/check.ts",
  ...readdirSync(join(repoRoot, "src", "check")).map(
    (name) => `src/check/${name}`,
  ),
];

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

function tracedStep(cwd: string): { traced: Step; ran: () => boolean } {
  const marker = join(cwd, "..", "ran");
  const traced = step(
    "traced",
    1,
    `(require("node:fs").writeFileSync(${JSON.stringify(marker)}, ""), "")`,
  );
  return { traced, ran: () => existsSync(marker) };
}

async function checkoutWithCli(): Promise<string> {
  const cwd = await pushedCheckout();
  for (const path of checkFiles) {
    await mkdir(join(cwd, path, ".."), { recursive: true });
    await copyFile(join(repoRoot, path), join(cwd, path));
  }
  return cwd;
}

async function runCli(args: string[], stopHookActive: boolean) {
  const cwd = await checkoutWithCli();
  const result = spawnSync(process.execPath, ["scripts/check.ts", ...args], {
    cwd,
    env: cleanEnv(),
    encoding: "utf8",
    input: `${JSON.stringify({
      session_id: "test",
      hook_event_name: "Stop",
      stop_hook_active: stopHookActive,
    })}\n`,
  });
  return { ...result, exitCode: result.status ?? -1 };
}

async function stop(cwd: string, steps: readonly Step[]) {
  return runCheck({ args: ["hook", "stop"], repoRoot: cwd, steps });
}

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
    git(cwd, "add", ".gitignore");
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

  test("blocks a red check on a clean tree with no upstream and no origin/main", async () => {
    const cwd = await pushedCheckout();
    git(cwd, "remote", "remove", "origin");
    block(await stop(cwd, red));
  });

  test("blocks a red check when git can't read the tree's status", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, ".git", "index"), "not an index");
    block(await stop(cwd, red));
  });

  test("is silent when the check is green on a dirty tree", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, "new.txt"), "new\n");
    silent(await stop(cwd, green));
  });

  test("the reason names each failed step and the tail of its output, not a passing step", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, "new.txt"), "new\n");
    const result = await stop(cwd, [
      step(
        "typecheck",
        2,
        JSON.stringify("  head of typecheck\nend of typecheck"),
      ),
      step("lint", 0),
      step("test", 1, JSON.stringify("end of test")),
    ]);
    assert.equal(result.stderr, "");
    assert.equal(
      block(result),
      `npm run check failed: typecheck, test. Fix them before ending your turn. The tail of each failed step's output:

== typecheck ==
  head of typecheck
end of typecheck
== test ==
end of test`,
    );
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
    assert.match(
      reason,
      /\n== typecheck ==\n…\n(noise line\n)+the last line\n== test ==\n…\n(noise line\n)+the last line$/,
    );
  });

  test("the reason fills its 4,000 bytes with a line too long for it, cut between characters", async () => {
    const cwd = await pushedCheckout();
    await writeFile(join(cwd, "new.txt"), "new\n");
    for (const ending of ["", "a", "ab", "abc"]) {
      const long = `"😀".repeat(2_000) + "${ending}"`;
      const reason = block(
        await stop(cwd, [step("typecheck", 1, long), step("test", 1, long)]),
      );
      const tail = `…\n(😀)+${ending}`;
      assert.match(
        reason,
        new RegExp(`\n== typecheck ==\n${tail}\n== test ==\n${tail}$`, "u"),
      );
      const bytes = Buffer.byteLength(reason);
      assert.ok(bytes > 3990 && bytes <= 4000, `${bytes} bytes`);
    }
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
    const reason = block(await runCli(["hook", "stop"], true));
    assert.match(reason, /npm run check failed/);
  });

  test("rejects anything after hook stop, so no flag can skip it", async () => {
    const result = await runCli(["hook", "stop", "--skip"], false);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /Usage: check/);
  });
});

describe("check hook stop on a commit check has passed on", () => {
  async function aheadCheckout(): Promise<string> {
    const cwd = await pushedCheckout();
    await commit(cwd, "ahead.txt");
    return cwd;
  }

  async function check(cwd: string, steps: readonly Step[]) {
    return runCheck({ args: [], repoRoot: cwd, steps });
  }

  async function skips(cwd: string): Promise<void> {
    const { traced, ran } = tracedStep(cwd);
    silent(await stop(cwd, [traced]));
    assert.equal(ran(), false, "a step ran");
  }

  test("after check passes on a clean tree, is silent without running a step", async () => {
    const cwd = await aheadCheckout();
    assert.equal((await check(cwd, green)).exitCode, 0);
    await skips(cwd);
  });

  test("after its own run passes on a clean tree, is silent without running a step", async () => {
    const cwd = await aheadCheckout();
    silent(await stop(cwd, green));
    await skips(cwd);
  });

  test("is silent there even with node_modules missing, which blocks a commit not yet passed", async () => {
    const cwd = await aheadCheckout();
    await rm(join(cwd, "node_modules"), { recursive: true });
    assert.match(block(await stop(cwd, green)), /npm ci/);
    await check(cwd, green);
    await skips(cwd);
  });

  test("runs the steps again after a red check or a red run of its own", async () => {
    const cwd = await aheadCheckout();
    assert.equal((await check(cwd, red)).exitCode, 1);
    block(await stop(cwd, red));
    block(await stop(cwd, red));
  });

  test("runs the steps again when a later check of the same commit is red", async () => {
    const cwd = await aheadCheckout();
    await check(cwd, green);
    await check(cwd, red);
    block(await stop(cwd, red));
  });

  test("runs the steps on an uncommitted change or an untracked file, and is silent again once it is gone", async () => {
    const cwd = await aheadCheckout();
    await check(cwd, green);
    for (const file of ["ahead.txt", "new.txt"]) {
      await writeFile(join(cwd, file), "changed\n");
      block(await stop(cwd, red));
      git(cwd, "stash", "--quiet", "--include-untracked");
      await skips(cwd);
    }
  });

  test("runs the steps after a new commit, whose red run leaves the passed commit's record", async () => {
    const cwd = await aheadCheckout();
    await check(cwd, green);
    await commit(cwd, "next.txt");
    block(await stop(cwd, red));
    git(cwd, "reset", "--quiet", "--hard", "HEAD~1");
    await skips(cwd);
  });

  test("keeps only the last commit check passed on", async () => {
    const cwd = await aheadCheckout();
    await check(cwd, green);
    await commit(cwd, "next.txt");
    await check(cwd, green);
    await skips(cwd);
    git(cwd, "reset", "--quiet", "--hard", "HEAD~1");
    block(await stop(cwd, red));
  });

  test("a check that passes on a dirty tree records nothing", async () => {
    for (const file of ["new.txt", "# branch.oid abc"]) {
      const cwd = await aheadCheckout();
      await writeFile(join(cwd, file), "new\n");
      assert.equal((await check(cwd, green)).exitCode, 0);
      silent(await stop(cwd, green));
      block(await stop(cwd, red));
      await rm(join(cwd, file));
      block(await stop(cwd, red));
    }
  });

  test("a check that passes beside an untracked file git is set to hide records nothing", async () => {
    const cwd = await aheadCheckout();
    git(cwd, "config", "status.showUntrackedFiles", "no");
    await writeFile(join(cwd, "new.txt"), "new\n");
    await check(cwd, green);
    await rm(join(cwd, "new.txt"));
    block(await stop(cwd, red));
  });

  test("a pass that can't be recorded is still a pass, and the hook runs the steps again", async () => {
    const cwd = await aheadCheckout();
    const gitFolder = join(cwd, ".git");
    await chmod(gitFolder, 0o555);
    try {
      const result = await check(cwd, green);
      assert.equal(result.exitCode, 0);
      assert.match(result.stdout, /^pass {2}lint$/m);
      silent(await stop(cwd, green));
      block(await stop(cwd, red));
    } finally {
      await chmod(gitFolder, 0o755);
    }
  });

  test("a red check clears the commit's record even when its git folder takes no change", async () => {
    const cwd = await aheadCheckout();
    await check(cwd, green);
    const gitFolder = join(cwd, ".git");
    await chmod(gitFolder, 0o555);
    try {
      assert.equal((await check(cwd, red)).exitCode, 1);
      block(await stop(cwd, red));
    } finally {
      await chmod(gitFolder, 0o755);
    }
  });

  test("a check whose tree changes while it runs records nothing", async () => {
    const cwd = await aheadCheckout();
    const runsGit = (...args: string[]): Step => ({
      name: "git",
      command: "git",
      args,
    });
    await check(cwd, [
      runsGit("commit", "--quiet", "--allow-empty", "-m", "during"),
    ]);
    block(await stop(cwd, red));
    await check(cwd, [runsGit("rm", "--quiet", "ahead.txt")]);
    git(cwd, "reset", "--quiet", "--hard");
    block(await stop(cwd, red));
  });

  test("a worktree and a clone at the same commit don't share the record, which is no file in the tree", async () => {
    const cwd = await aheadCheckout();
    await check(cwd, green);
    assert.equal(
      git(cwd, "status", "--porcelain", "--ignored"),
      "",
      "the record is a file in the tree",
    );
    const worktree = join(cwd, "..", "worktree");
    git(cwd, "worktree", "add", "--quiet", "-b", "other", worktree);
    const clone = join(cwd, "..", "clone");
    git(cwd, "clone", "--quiet", cwd, clone);
    git(clone, "remote", "remove", "origin");
    for (const other of [worktree, clone]) {
      await mkdir(join(other, "node_modules"));
      block(await stop(other, red));
    }
    await check(worktree, green);
    await skips(worktree);
    await skips(cwd);
  });

  test("check itself still runs every step there, so pre-push and CI do", async () => {
    const cwd = await aheadCheckout();
    await check(cwd, green);
    const { traced, ran } = tracedStep(cwd);
    assert.equal((await check(cwd, [traced])).exitCode, 1);
    assert.equal(ran(), true, "no step ran");
  });
});

describe("check hook stop at its time limit", { concurrency: true }, () => {
  const limitMs = 5_000;

  function slowStep(cwd: string, name: string, script: string) {
    const pidFile = join(cwd, "..", `${name}.pid`);
    const slow: Step = {
      name,
      command: "sh",
      args: ["-c", script, "sh", pidFile],
    };
    const pid = async () => Number(await readFile(pidFile, "utf8"));
    return { slow, pid };
  }

  async function stopAtLimit(cwd: string, steps: readonly Step[]) {
    return runCheck({
      args: ["hook", "stop"],
      repoRoot: cwd,
      steps,
      stopLimitMs: limitMs,
    });
  }

  async function aheadCheckout(): Promise<string> {
    const cwd = await pushedCheckout();
    await commit(cwd, "ahead.txt");
    return cwd;
  }

  test("blocks saying the check timed out and naming each unfinished step, whose process has ended", async () => {
    const cwd = await aheadCheckout();
    const { slow, pid } = slowStep(
      cwd,
      "test",
      'trap "" TERM; echo $$ >"$1"; exec sleep 60',
    );
    const { traced, ran } = tracedStep(cwd);
    const started = Date.now();
    const reason = block(
      await stopAtLimit(cwd, [step("lint", 0), slow, traced]),
    );
    assert.ok(Date.now() - started < 20_000, "waited for the step to end");
    assert.equal(isRunning(await pid()), false, "the step is still running");
    assert.equal(ran(), false, "a step started after the limit");
    assert.equal(
      reason,
      "npm run check timed out after 5 seconds, before these steps finished: test, traced. Run `npm run check` yourself and fix what fails, then finish your turn again.",
    );
  });

  test("a run that timed out names a step that had already failed, with the tail of its output", async () => {
    const cwd = await aheadCheckout();
    const { slow } = slowStep(cwd, "test", "exec sleep 60");
    const long = `"noise line\\n".repeat(20_000) + "the last line"`;
    const reason = block(
      await stopAtLimit(cwd, [step("typecheck", 1, long), slow]),
    );
    assert.match(
      reason,
      /timed out after 5 seconds, before these steps finished: test\. .*\n\nnpm run check failed: typecheck\. [^\n]*\n\n== typecheck ==\n…\n(noise line\n)+the last line$/,
    );
    const bytes = Buffer.byteLength(reason);
    assert.ok(bytes <= 4000, `${bytes} bytes`);
  });

  test("ends the processes a step started, as npm starts a shell and its script", async () => {
    const cwd = await aheadCheckout();
    const { slow, pid } = slowStep(
      cwd,
      "test",
      'sleep 60 & echo $! >"$1"; wait',
    );
    const started = Date.now();
    block(await stopAtLimit(cwd, [slow]));
    assert.ok(Date.now() - started < 10_000, "waited though all had ended");
    await assertEnds(await pid());
  });

  test("stops the test run behind npm test at the limit without leaving its scorpion-coverage-* folder", async () => {
    const cwd = await aheadCheckout();
    const temp = join(cwd, "..", "temp");
    await mkdir(temp);
    const started = join(cwd, "..", "started");
    await writeFile(
      join(cwd, "hangs.test.ts"),
      `import { readdirSync, writeFileSync } from "node:fs";
import { test } from "node:test";
test("hangs", async () => {
  writeFileSync(${JSON.stringify(started)}, readdirSync(${JSON.stringify(temp)}).join());
  await new Promise((end) => setTimeout(end, 60_000));
});
`,
    );
    const testRun: Step = {
      name: "test",
      command: "sh",
      args: [
        "-c",
        'env -u NODE_TEST_CONTEXT TMPDIR="$1" "$2" "$3" --experimental-test-coverage hangs.test.ts & wait',
        "sh",
        temp,
        process.execPath,
        join(repoRoot, "scripts/test.ts"),
      ],
    };
    assert.match(block(await stopAtLimit(cwd, [testRun])), /timed out/);
    assert.match(await readFile(started, "utf8"), /^scorpion-coverage-\w+$/);
    assert.deepEqual(await readdir(temp), []);
  });

  test("returns at the limit though a process that left the step's group holds its output open", async () => {
    const cwd = await aheadCheckout();
    const { slow, pid } = slowStep(
      cwd,
      "test",
      'exec setsid --fork sh -c \'echo $$ >"$1"; exec sleep 30\' sh "$1"',
    );
    const started = Date.now();
    try {
      assert.match(block(await stopAtLimit(cwd, [slow])), /timed out/);
      assert.ok(Date.now() - started < 20_000, "waited for the process");
    } finally {
      process.kill(await pid(), "SIGKILL");
    }
  });

  test("records nothing when it times out, so the next turn runs the steps again", async () => {
    const cwd = await aheadCheckout();
    const { slow } = slowStep(cwd, "test", "exec sleep 60");
    block(await stopAtLimit(cwd, [step("lint", 0), slow]));
    const { traced, ran } = tracedStep(cwd);
    block(await stopAtLimit(cwd, [traced]));
    assert.equal(ran(), true, "no step ran");
  });

  test("a run that finishes inside the limit is silent when green and blocks when red", async () => {
    const cwd = await aheadCheckout();
    assert.match(
      block(await stopAtLimit(cwd, red)),
      /^npm run check failed: lint\./,
    );
    silent(await stopAtLimit(cwd, green));
  });

  async function hookOnStep(typecheck: string) {
    const cwd = await checkoutWithCli();
    await writeFile(
      join(cwd, "package.json"),
      JSON.stringify({ scripts: { typecheck, lint: "touch ../next-step" } }),
    );
    const hook = spawn(process.execPath, ["scripts/check.ts", "hook", "stop"], {
      cwd,
      env: cleanEnv(),
      stdio: "ignore",
    });
    const ended = once(hook, "exit");
    const pidFile = join(cwd, "..", "typecheck.pid");
    while (!existsSync(pidFile)) {
      assert.equal(hook.exitCode, null, "the hook ended before its step ran");
      await sleep(20);
    }
    const pid = Number(await readFile(pidFile, "utf8"));
    return { cwd, hook, ended, pid };
  }

  const recordPid =
    "echo $$ > ../typecheck.part && mv ../typecheck.part ../typecheck.pid";

  for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"] as const)
    test(`stopped by ${signal} before the limit, ends its step and itself`, async () => {
      const { hook, ended, pid } = await hookOnStep(
        `${recordPid} && exec sleep 60`,
      );
      hook.kill(signal);
      assert.deepEqual(await ended, [null, signal]);
      await assertEnds(pid);
    });

  test("stopped by a signal, lets its step clean up before it ends by that signal", async () => {
    const { cwd, hook, ended } = await hookOnStep(
      `trap 'sleep 0.5; rm -r ../made; exit 1' TERM; mkdir ../made; ${recordPid}; while :; do sleep 0.1; done`,
    );
    hook.kill("SIGTERM");
    assert.deepEqual(await ended, [null, "SIGTERM"]);
    assert.equal(existsSync(join(cwd, "..", "made")), false);
    assert.equal(existsSync(join(cwd, "..", "next-step")), false);
  });

  test("stopped by a second signal while its step ignores the first, still kills the step", async () => {
    const { cwd, hook, ended, pid } = await hookOnStep(
      `trap 'touch ../asked-to-stop' TERM; ${recordPid}; while :; do sleep 0.1; done`,
    );
    hook.kill("SIGTERM");
    while (!existsSync(join(cwd, "..", "asked-to-stop"))) await sleep(20);
    hook.kill("SIGTERM");
    assert.deepEqual(await ended, [null, "SIGTERM"]);
    await assertEnds(pid);
  });

  test("names a step whose command is missing as failed, not as unfinished", async () => {
    const cwd = await aheadCheckout();
    const missing = { name: "lint", command: "no-such-command", args: [] };
    assert.match(
      block(await stopAtLimit(cwd, [missing])),
      /^npm run check failed: lint\./,
    );
  });

  test("check's own steps stay in its process group, so Ctrl-C reaches them", async () => {
    const cwd = await aheadCheckout();
    const { slow } = slowStep(cwd, "group", "ps -o pgid= -p $$");
    const own = spawnSync("ps", ["-o", "pgid=", "-p", `${process.pid}`], {
      encoding: "utf8",
    }).stdout.trim();
    const { stdout } = await runCheck({
      args: [],
      repoRoot: cwd,
      steps: [slow],
    });
    assert.match(own, /^\d+$/);
    assert.match(stdout, new RegExp(`^== group ==\n *${own}\n`));
  });

  test("check itself has no limit", async () => {
    const cwd = await aheadCheckout();
    const { slow } = slowStep(cwd, "test", "exec sleep 0.3");
    const result = await runCheck({
      args: [],
      repoRoot: cwd,
      steps: [slow],
      stopLimitMs: 1,
    });
    assert.equal(result.exitCode, 0);
  });
});

test("check hook stop leaves no signal handler behind once its steps end", async () => {
  const cwd = await pushedCheckout();
  await commit(cwd, "ahead.txt");
  const handlers = () =>
    ["SIGHUP", "SIGINT", "SIGTERM"].map((signal) =>
      process.listenerCount(signal),
    );
  const before = handlers();
  silent(await stop(cwd, green));
  assert.deepEqual(handlers(), before);
});

describe("check hook stop's wiring", () => {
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
    assert.equal(stops[0]?.timeout, 300);
  });

  test("hook stop's own limit, which check --help gives, is a little short of the settings' timeout", async () => {
    const [settings] = (await hooks(".claude/settings.json")).filter(
      (hook) => hook.event === "Stop",
    );
    const { stdout } = await runCheck({
      args: ["--help"],
      repoRoot,
      steps: [],
    });
    const usage = stdout.replace(/\s+/g, " ");
    assert.match(
      usage,
      new RegExp(`settings give it ${settings?.timeout} seconds\\.`),
    );
    const limit = /stops its own run after (\d+) seconds/.exec(usage)?.[1];
    const grace = /kills what is still running (\d+) seconds later/.exec(
      usage,
    )?.[1];
    const spare = (settings?.timeout ?? 0) - Number(limit) - Number(grace);
    assert.ok(spare >= 5 && spare <= 30, `${spare} seconds to spare`);
  });

  test("the repo's settings run check's steps on no event but Stop, so never on SubagentStop", async () => {
    for (const hook of await hooks(".claude/settings.json"))
      if (
        runsCheck(hook.command) &&
        !/ hook (push|generated|review)\b/.test(hook.command)
      )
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
        /(?<!-)\benv\b/,
        path,
      );
  });
});
