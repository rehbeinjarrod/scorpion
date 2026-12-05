import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const hook = join(repoRoot, ".githooks", "pre-push");

/**
 * The environment with any `GIT_*` variable a calling git hook exported
 * removed, so git reaches the folder it runs in, not the repo pushing.
 */
function cleanEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
    ),
    ...extra,
  };
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    env: cleanEnv(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

/** The package's `prepare` script. */
async function prepareScript(): Promise<string> {
  const pkg = JSON.parse(
    await readFile(join(repoRoot, "package.json"), "utf8"),
  );
  const script = pkg.scripts.prepare;
  assert.equal(typeof script, "string", "package.json has no prepare script");
  return script;
}

/** Runs `prepare` in `cwd` through `sh`, as npm does on POSIX. */
async function runPrepare(cwd: string) {
  return spawnSync("sh", ["-c", await prepareScript()], {
    cwd,
    env: cleanEnv(),
    encoding: "utf8",
  });
}

/**
 * A clone of a temporary bare `origin` with one commit pushed, the repo's
 * `pre-push` installed, and a fake `npm` on `PATH` exiting with `npmExit`
 * and recording its arguments in `npm-args`.
 */
async function checkoutWithHook(npmExit: number) {
  const root = await mkdtemp(join(tmpdir(), "scorpion-pre-push-"));
  const origin = join(root, "origin.git");
  const cwd = join(root, "work");
  const bin = join(root, "bin");
  git(root, "init", "--quiet", "--bare", "--initial-branch=main", origin);
  git(root, "clone", "--quiet", origin, cwd);
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "commit.gpgsign", "false");
  git(cwd, "checkout", "--quiet", "-B", "main");
  await writeFile(join(cwd, "first"), "first\n");
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "first");
  git(cwd, "push", "--quiet", "-u", "origin", "main");

  await mkdir(join(cwd, ".githooks"));
  await copyFile(hook, join(cwd, ".githooks", "pre-push"));
  git(cwd, "config", "core.hooksPath", ".githooks");

  await mkdir(bin);
  const npm = join(bin, "npm");
  await writeFile(
    npm,
    `#!/bin/sh\necho "$@" > "${join(root, "npm-args")}"\nexit ${npmExit}\n`,
  );
  await chmod(npm, 0o755);

  await writeFile(join(cwd, "second"), "second\n");
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "second");
  return { root, origin, cwd, bin };
}

function push(cwd: string, bin: string) {
  return spawnSync("git", ["push", "--quiet", "origin", "main"], {
    cwd,
    env: cleanEnv({ PATH: `${bin}${delimiter}${process.env.PATH}` }),
    encoding: "utf8",
  });
}

describe("pre-push", () => {
  test("is a POSIX sh script committed as executable", async () => {
    assert.match(await readFile(hook, "utf8"), /^#!\/bin\/sh\n/);
    const [mode] = git(repoRoot, "ls-files", "--stage", ".githooks/pre-push")
      .trim()
      .split(" ");
    assert.equal(mode, "100755");
  });

  test("aborts the push while npm run check fails", async () => {
    const { root, origin, cwd, bin } = await checkoutWithHook(1);
    const before = git(origin, "rev-parse", "main");
    const result = push(cwd, bin);
    assert.notEqual(result.status, 0);
    assert.equal(git(origin, "rev-parse", "main"), before);
    assert.equal(await readFile(join(root, "npm-args"), "utf8"), "run check\n");
  });

  test("lets the push through when npm run check passes", async () => {
    const { root, origin, cwd, bin } = await checkoutWithHook(0);
    const result = push(cwd, bin);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(
      git(origin, "rev-parse", "main"),
      git(cwd, "rev-parse", "HEAD"),
    );
    assert.equal(await readFile(join(root, "npm-args"), "utf8"), "run check\n");
  });
});

describe("prepare", () => {
  test("points core.hooksPath at .githooks in a git checkout", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "scorpion-prepare-"));
    git(cwd, "init", "--quiet");
    const result = await runPrepare(cwd);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(git(cwd, "config", "core.hooksPath").trim(), ".githooks");
  });

  test("exits 0 and changes nothing outside a git checkout", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "scorpion-prepare-"));
    const result = await runPrepare(cwd);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "");
    assert.deepEqual(await readdir(cwd), []);
  });
});
